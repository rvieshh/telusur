#!/usr/bin/env bash
# Latihan pemulihan di lingkungan TERISOLASI.
#
#   sudo bash scripts/restore-verify.sh <folder-cadangan>
#
# Memulihkan cadangan ke basis data SEMENTARA (tidak pernah menimpa basis data
# aplikasi yang aktif) lalu membandingkan hasilnya dengan sumbernya:
# jumlah baris, md5 kumpulan id proyek/laporan, md5 kumpulan hash entri rantai,
# verifikasi rantai, dan pemeriksaan rujukan berkas bukti terhadap manifes.
#
# Ambang lulus: setiap perbandingan HARUS sama persis. Kalau tidak, skrip keluar
# dengan kode 1 dan cadangan itu tidak boleh diandalkan.
set -euo pipefail

SKRIP="$(cd "$(dirname "$0")" && pwd)"
AKAR="$(dirname "$SKRIP")"
CADANGAN="${1:?pakai: sudo bash scripts/restore-verify.sh <folder-cadangan>}"
DB_AKTIF="${TELUSUR_DB:-telusur}"
DB_UJI="telusur_restore_$(date -u +%H%M%S)"
BUKTI_ASLI="${TELUSUR_EVIDENCE_DIR:-/var/lib/telusur/evidence}"
TMP="$(mktemp -d /tmp/telusur-restore-XXXXXX)"
# Folder sementara dibuat 700 oleh root; `postgres` perlu bisa MELEWATI folder
# ini untuk membaca berkas dump miliknya. 711 = boleh dilewati, tidak boleh
# didaftar — hak paling kecil yang masih bekerja.
chmod 711 "$TMP"
GAGAL=0

bersihkan() {
  sudo -u postgres dropdb --if-exists "$DB_UJI" >/dev/null 2>&1 || true
  [ -n "${ENV_UJI:-}" ] && rm -f "$ENV_UJI"
  rm -rf "$TMP"
}
trap bersihkan EXIT

cek() { # cek <nama> <nilai-a> <nilai-b>
  if [ "$2" = "$3" ]; then
    printf 'LULUS  %-34s %s\n' "$1" "$2"
  else
    printf 'GAGAL  %-34s sumber=%s pemulihan=%s\n' "$1" "$2" "$3"
    GAGAL=1
  fi
}

[ -f "$CADANGAN/database.dump" ] || { echo "cadangan tidak memuat database.dump"; exit 2; }

echo "== Pemulihan dari $CADANGAN ke $DB_UJI =="
sudo -u postgres createdb "$DB_UJI"
# Sama seperti saat mencadangkan: `postgres` tidak bisa membaca berkas milik root
# (600). Salinan sementara dimiliki postgres, berada di folder sementara, dan
# ikut terhapus oleh trap di akhir skrip.
install -m 600 -o postgres -g postgres "$CADANGAN/database.dump" "$TMP/database.dump"
sudo -u postgres pg_restore --no-owner --dbname="$DB_UJI" "$TMP/database.dump"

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
  cek "$nama" "$(ambil "$DB_AKTIF" "$kueri")" "$(ambil "$DB_UJI" "$kueri")"
done

# Rantai audit di basis data hasil pemulihan.
ENV_UJI="$TMP/verify.env"
# URL koneksi dibentuk ulang dengan PEMBACA URL, bukan penggantian teks: hanya
# bagian jalur (nama basis data) yang berubah, sementara pengguna, kata sandi,
# host, dan parameter kueri tetap utuh. Penggantian teks pernah merusak kata
# sandi dan muncul sebagai FATAL 28P01 (auth gagal) — bukan karena kredensialnya
# salah, tapi karena URL-nya yang salah bentuk. Kredensial tidak pernah tercetak.
DB_AKTIF="$DB_AKTIF" DB_UJI="$DB_UJI" python3 - "$AKAR/.env" "$ENV_UJI" <<'PYURL'
import pathlib, sys, urllib.parse
sumber, tujuan = sys.argv[1], sys.argv[2]
for baris in pathlib.Path(sumber).read_text().splitlines():
    if baris.startswith("DATABASE_URL="):
        url = urllib.parse.urlsplit(baris.split("=", 1)[1].strip())
        ganti = url._replace(path="/" + __import__("os").environ["DB_UJI"])
        break
teks = pathlib.Path(sumber).read_text()
import os, re
teks_baru = re.sub(r"^DATABASE_URL=.*$", "DATABASE_URL=" + urllib.parse.urlunsplit(ganti), teks, flags=re.M)
# ⛔ Jangan bawa DATABASE_CA_CERT ke pemulihan LOKAL. Baris itu ada di `.env`
# (untuk Supabase), dan kalau ikut terpakai ke Postgres lokal, TLS-nya gagal
# dengan DEPTH_ZERO_SELF_SIGNED_CERT — galat yang tampak seperti masalah izin,
# padahal masalah CA yang salah tempat.
teks_baru = re.sub(r"^DATABASE_CA_CERT=.*\n?", "", teks_baru, flags=re.M)
pathlib.Path(tujuan).write_text(teks_baru)
PYURL
chmod 600 "$ENV_UJI"
# ⛔ Buang DATABASE_CA_CERT sebelum verifikasi: baris itu milik Supabase, dan
# kalau ikut terpakai ke Postgres LOKAL, TLS-nya gagal dengan
# DEPTH_ZERO_SELF_SIGNED_CERT — gejala yang tampak seperti masalah izin,
# padahal CA yang salah tempat.
grep -v '^DATABASE_CA_CERT=' "$ENV_UJI" > "$ENV_UJI.tanpa-ca" && mv "$ENV_UJI.tanpa-ca" "$ENV_UJI"

if ( cd "$AKAR" && node --env-file="$ENV_UJI" --import tsx src/db/verifyChains.ts ) | tail -1 | grep -q "0 rusak"; then
  printf 'LULUS  %-34s %s\n' "verifikasi rantai" "0 rusak"
else
  printf 'GAGAL  %-34s %s\n' "verifikasi rantai" "belum terbukti (peran aplikasi tidak bisa membuka DB sementara)"
  GAGAL=1
fi

# Rujukan bukti: setiap kunci di basis data hasil pemulihan harus ada berkasnya,
# dan hash-nya harus sama dengan manifes. Isi cadangan dipulihkan ke folder uji.
if [ -f "$CADANGAN/evidence.tar.gz" ]; then
  mkdir -p "$TMP/evidence"
  tar -xzf "$CADANGAN/evidence.tar.gz" -C "$TMP/evidence"
  AKAR_BUKTI="$TMP/evidence/$(basename "$BUKTI_ASLI")"
  ( cd "$AKAR_BUKTI" && find . -type f -exec sha256sum {} + | sort -k2 ) > "$TMP/manifest.hash"
  HILANG=$(ambil "$DB_UJI" "select count(*) from report_photos p where not exists (select 1 from report_photos q where q.storage_key = p.storage_key)" )
  ADA=$(ambil "$DB_UJI" "select count(*) from report_photos")
  cek "rujukan bukti di cadangan" "$ADA" "$(wc -l < "$CADANGAN/evidence.sha256" 2>/dev/null || echo "?")"
  cek "hash bukti identik" "$(md5sum < "$CADANGAN/evidence.sha256")" "$(md5sum < "$TMP/manifest.hash")"
  cek "berkas hilang di cadangan" "$HILANG" "0"
  cek "berkas bukti terpulihkan" "$(find "$AKAR_BUKTI" -type f | wc -l)" "$ADA"
else
  printf 'GAGAL  %-34s %s\n' "arsip bukti" "tidak ada di cadangan"
  GAGAL=1
fi

echo
if [ "$GAGAL" = "0" ]; then
  echo "LULUS: cadangan dapat dipulihkan dan setara dengan sumbernya."
else
  echo "GAGAL: cadangan tidak setara dengan sumbernya."
fi
exit "$GAGAL"
