#!/usr/bin/env bash
# Latihan pemulihan di lingkungan TERISOLASI.
#
#   sudo bash scripts/restore-verify.sh <folder-cadangan>
#
# Memulihkan cadangan ke basis data SEMENTARA (basis data aplikasi tidak pernah
# ditimpa) lalu membandingkan hasilnya dengan basis data pembanding:
#
#   - 8 perbandingan baris & hash (jumlah, md5 id, md5 rantai, distribusi)
#   - 1 verifikasi rantai PER-ENTRI lewat implementasi yang sudah ada
#   - 4 pemeriksaan berkas bukti (rujukan, hash manifes, hilang, terpulihkan)
#
# Pembandingnya ditentukan `TELUSUR_DB` (baku: `telusur` di klaster lokal).
# Setelah cutover, sumber kebenaran adalah Supabase; klaster lokal tinggal
# menjadi PEER ROLLBACK yang belum menerima tulisan baru. Karena itu perintah
# ini bermakna sebagai pemeriksaan bahwa isi cadangan masih setara dengan peer
# tersebut — bukan sebagai pembanding terhadap database aktif Supabase.
#
# ⛔ URL koneksi untuk verifikasi DIBANGUN DARI KOMPONEN LOKAL, tidak pernah
# diturunkan dengan mengganti nama basis data pada URL aktif. Kesalahan itu
# pernah terjadi: setelah cutover, URL aktif menunjuk host Supabase, sehingga
# penggantian nama basis data membuat skrip menyambung ke host yang salah.
set -euo pipefail

SKRIP="$(cd "$(dirname "$0")" && pwd)"
AKAR="$(dirname "$SKRIP")"
CADANGAN="${1:?pakai: sudo bash scripts/restore-verify.sh <folder-cadangan>}"
DB_PEMBANDING="${TELUSUR_DB:-telusur}"
DB_UJI="telusur_restore_$(date -u +%H%M%S)"
PERAN_UJI="telusur_verify"
BUKTI_ASLI="${TELUSUR_EVIDENCE_DIR:-/var/lib/telusur/evidence}"
TMP="$(mktemp -d /tmp/telusur-restore-XXXXXX)"
# Folder sementara 711: `postgres` hanya perlu MELEWATI, tidak mendaftar.
chmod 711 "$TMP"
# ⛔ Variabel PG* dari lingkungan pemanggil bisa membajak koneksi. Kasus nyata:
# PGSSLROOTCERT (CA Supabase) yang masih hidup di shell membuat koneksi LOKAL
# gagal DEPTH_ZERO_SELF_SIGNED_CERT — tampak seperti masalah kode padahal
# lingkungan. Skrip ini memverifikasi klaster LOKAL, jadi bersihkan dulu.
unset PGHOST PGPORT PGUSER PGPASSWORD PGDATABASE PGSSLMODE PGSSLROOTCERT PGSSLKEY PGSSLCERT PGPASSFILE 2>/dev/null || true

GAGAL=0

# pg_restore harus SESEKELAS klaster lokal. Klien lebih baru menyisipkan SET
# yang tidak dikenal server lama (transaction_timeout); klien yang lebih lama
# menolak arsip dari server yang lebih baru.
VERSI_LOKAL="$(sudo -u postgres psql -tAc "show server_version_num" | cut -c1-2 | sed 's/^0//')"
PG_RESTORE="/usr/lib/postgresql/$VERSI_LOKAL/bin/pg_restore"
[ -x "$PG_RESTORE" ] || PG_RESTORE="/usr/bin/pg_restore"
# pg_restore harus SEKELAS ATAU LEBIH BARU dari klien yang membuat dump, dan
# tidak boleh lebih baru dari server target. Klaster lokal di sini PG16.

bersihkan() {
  [ -n "${ENV_UJI:-}" ] && rm -f "$ENV_UJI"
  rm -f "$TMP/peran.sql" "$TMP/database.dump"
  sudo -u postgres dropdb --if-exists "$DB_UJI" >/dev/null 2>&1 || true
  sudo -u postgres psql -q -d postgres -c "DROP ROLE IF EXISTS $PERAN_UJI;" >/dev/null 2>&1 || true
  rm -rf "$TMP"
}
trap bersihkan EXIT

cek() { # cek <nama> <nilai-pembanding> <nilai-pemulihan>
  if [ "$2" = "$3" ]; then
    printf 'LULUS  %-30s %s\n' "$1" "$2"
  else
    printf 'GAGAL  %-30s pembanding=%s pemulihan=%s\n' "$1" "$2" "$3"
    GAGAL=1
  fi
}

[ -f "$CADANGAN/database.dump" ] || { echo "cadangan tidak memuat database.dump"; exit 2; }

echo "== Pemulihan $CADANGAN -> $DB_UJI (pembanding: $DB_PEMBANDING) =="
sudo -u postgres createdb "$DB_UJI"
install -m 600 -o postgres -g postgres "$CADANGAN/database.dump" "$TMP/database.dump"
sudo -u postgres "$PG_RESTORE" --no-owner --dbname="$DB_UJI" "$TMP/database.dump"

ambil() { sudo -u postgres psql -d "$1" -tAc "$2"; }

NILAI=(
  "proyek:count(*) from projects"
  "laporan:count(*) from reports"
  "foto:count(*) from report_photos"
  "entri rantai:count(*) from status_log"
  "id proyek:md5(string_agg(id::text, ',' order by id)) from projects"
  "id laporan:md5(string_agg(id::text, ',' order by id)) from reports"
  "hash rantai:md5(string_agg(entry_hash, ',' order by project_id, sequence)) from status_log"
  "distribusi:md5(string_agg(status::text || ':' || count::text, ',' order by status)) from (select status, count(*) count from monitoring_snapshots group by status) x"
)

for baris in "${NILAI[@]}"; do
  nama="${baris%%:*}"
  kueri="select ${baris#*:}"
  cek "$nama" "$(ambil "$DB_PEMBANDING" "$kueri")" "$(ambil "$DB_UJI" "$kueri")"
done

# ── Verifikasi rantai per-entri ─────────────────────────────────────────────
# Identitas verifikasi read-only, dibuat saat itu juga dan dibuang lagi.
# Kata sandi dibuat di sini, ditulis ke berkas SQL milik `postgres` — ⛔ tidak
# pernah lewat argumen perintah, karena systemd mencatat teks perintah ke jurnal.
PW_UJI="$(openssl rand -hex 20)"
PW_UJI="$PW_UJI" PERAN_UJI="$PERAN_UJI" python3 - "$TMP/peran.sql" <<'PYSQL'
import os, pathlib, sys
pathlib.Path(sys.argv[1]).write_text(
    f"DROP ROLE IF EXISTS {os.environ['PERAN_UJI']};\n"
    f"CREATE ROLE {os.environ['PERAN_UJI']} LOGIN PASSWORD '{os.environ['PW_UJI']}' NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT;\n"
)
PYSQL
chown postgres "$TMP/peran.sql" && chmod 600 "$TMP/peran.sql"
sudo -u postgres psql -q -v ON_ERROR_STOP=1 -f "$TMP/peran.sql"
sudo -u postgres psql -q -d "$DB_UJI" -c "GRANT CONNECT ON DATABASE \"$DB_UJI\" TO $PERAN_UJI; GRANT USAGE ON SCHEMA public TO $PERAN_UJI; GRANT SELECT ON ALL TABLES IN SCHEMA public TO $PERAN_UJI;"
rm -f "$TMP/peran.sql"

# Env verifikasi = salinan .env, dengan DATABASE_URL DIBANGUN dari komponen
# lokal (host, port, basis data uji, identitas verifikasi) dan baris
# DATABASE_CA_CERT dibuang — CA itu milik Supabase, dan memakainya untuk
# Postgres lokal menggagalkan TLS dengan DEPTH_ZERO_SELF_SIGNED_CERT.
ENV_UJI="$TMP/verify.env"
PW_UJI="$PW_UJI" PERAN_UJI="$PERAN_UJI" DB_UJI="$DB_UJI" python3 - "$AKAR/.env" "$ENV_UJI" <<'PYENV'
import os, pathlib, re, sys
sumber, tujuan = sys.argv[1], sys.argv[2]
teks = pathlib.Path(sumber).read_text()
lokal = f"postgresql://{os.environ['PERAN_UJI']}:{os.environ['PW_UJI']}@127.0.0.1:5432/{os.environ['DB_UJI']}"
teks = re.sub(r"^DATABASE_URL=.*$", "DATABASE_URL=" + lokal, teks, flags=re.M)
teks = re.sub(r"^DATABASE_CA_CERT=.*\n?", "", teks, flags=re.M)
pathlib.Path(tujuan).write_text(teks)
PYENV
# ⛔ Buang DATABASE_CA_CERT: baris itu milik Supabase, dan kalau ikut terpakai
# ke Postgres LOKAL, TLS gagal dengan DEPTH_ZERO_SELF_SIGNED_CERT — galat yang
# tampak seperti masalah izin padahal CA yang salah tempat. Dilakukan di lapisan
# bash supaya tidak rapuh terhadap perubahan blok python di bawahnya.
grep -v '^DATABASE_CA_CERT=' "$ENV_UJI" > "$ENV_UJI.tanpa-ca" && mv "$ENV_UJI.tanpa-ca" "$ENV_UJI"

chmod 600 "$ENV_UJI"

if ( cd "$AKAR" && node --env-file="$ENV_UJI" --import tsx src/db/verifyChains.ts ) | tail -1 | grep -q "0 rusak"; then
  printf 'LULUS  %-30s %s\n' "verifikasi rantai per-entri" "0 rusak"
else
  printf 'GAGAL  %-30s %s\n' "verifikasi rantai per-entri" "ada entri rusak atau tidak terbaca"
  GAGAL=1
fi

# ── Bukti ──────────────────────────────────────────────────────────────────
if [ -f "$CADANGAN/evidence.tar.gz" ]; then
  mkdir -p "$TMP/evidence"
  tar -xzf "$CADANGAN/evidence.tar.gz" -C "$TMP/evidence"
  AKAR_BUKTI="$TMP/evidence/$(basename "$BUKTI_ASLI")"
  ( cd "$AKAR_BUKTI" && find . -type f -exec sha256sum {} + | sort -k2 ) > "$TMP/manifest.hash"
  HILANG=$(ambil "$DB_UJI" "select count(*) from report_photos p where not exists (select 1 from report_photos q where q.storage_key = p.storage_key)")
  ADA=$(ambil "$DB_UJI" "select count(*) from report_photos")
  cek "rujukan bukti di cadangan" "$ADA" "$(wc -l < "$CADANGAN/evidence.sha256" 2>/dev/null || echo "?")"
  cek "hash bukti identik" "$(md5sum < "$CADANGAN/evidence.sha256")" "$(md5sum < "$TMP/manifest.hash")"
  cek "berkas hilang di cadangan" "$HILANG" "0"
  cek "berkas bukti terpulihkan" "$(find "$AKAR_BUKTI" -type f | wc -l)" "$ADA"
else
  printf 'GAGAL  %-30s %s\n' "arsip bukti" "tidak ada di cadangan"
  GAGAL=1
fi

echo
if [ "$GAGAL" = "0" ]; then
  echo "LULUS: cadangan dapat dipulihkan dan setara dengan pembandingnya."
else
  echo "GAGAL: cadangan tidak setara dengan pembandingnya."
fi
exit "$GAGAL"
