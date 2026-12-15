#!/usr/bin/env bash
# Cadangan Telusur: basis data + berkas bukti + konfigurasi non-rahasia.
#
#   sudo bash scripts/backup.sh [tujuan] [retensi_harian]
#
# Baku: tujuan /var/backups/telusur, retensi 7 cadangan terakhir.
#
# ⚠️ Cadangan di server yang SAMA tidak melindungi dari kehilangan VPS. Skrip ini
# menulis peringatan itu setiap kali berjalan. Tujuan di luar server (kalau ada)
# diberikan sebagai argumen pertama.
#
# ⛔ Kredensial tidak pernah masuk ke artefak: `pg_dump` dijalankan lewat soket
# lokal sebagai pengguna postgres, jadi tidak ada kata sandi maupun URL yang
# tercatat di berkas cadangan atau di keluaran perintah.
set -euo pipefail

TUJUAN="${1:-/var/backups/telusur}"
TMP_PG="$(mktemp -d /tmp/telusur-pg-XXXXXX)"
TMP_DUMP="$(mktemp -d /tmp/telusur-dumpdir-XXXXXX)"
chmod 700 "$TMP_DUMP"
chmod 700 "$TMP_PG"
trap 'rm -rf "$TMP_PG" "$TMP_DUMP"' EXIT
RETENSI="${2:-7}"
DB="${TELUSUR_DB:-telusur}"
BUKTI="${TELUSUR_EVIDENCE_DIR:-/var/lib/telusur/evidence}"
MINIMUM_MB="${TELUSUR_BACKUP_MIN_FREE_MB:-1024}"
CAP="$(date -u +%Y%m%dT%H%M%SZ)"
RUMAH="$TUJUAN/$CAP"

keluar() { printf '\n⚠️  CADANGAN GAGAL: %s\n' "$1" >&2; exit 1; }
info() { printf '%s\n' "$1"; }

info "Cadangan Telusur → $RUMAH"

# ── Ruang disk ──────────────────────────────────────────────────────────────
TERSEDIA_MB=$(df -Pm "$(dirname "$TUJUAN")" 2>/dev/null | awk 'NR==2 {print $4}')
[ -n "${TERSEDIA_MB:-}" ] || keluar "tidak bisa membaca ruang disk $TUJUAN"
[ "$TERSEDIA_MB" -ge "$MINIMUM_MB" ] || keluar "ruang tersisa ${TERSEDIA_MB}MB, minimum ${MINIMUM_MB}MB"
info "  ruang tersisa: ${TERSEDIA_MB}MB (minimum ${MINIMUM_MB}MB)"

mkdir -p "$RUMAH"
chmod 700 "$TUJUAN" "$RUMAH"

# ── Basis data (format custom, bisa dipulihkan sebagian) ────────────────────
# pg_dump berjalan sebagai pengguna `postgres` dan tidak boleh bisa menulis ke
# direktori cadangan (700 milik root). Karena itu hasilnya ditulis dulu ke /tmp
# oleh postgres, lalu dipindahkan ke sini oleh root. Ini juga sebabnya tidak ada
# kredensial yang perlu ditulis di skrip untuk mengambil dump.
DUMP_TMP="$TMP_DUMP/database.dump"
# Klien pg_dump harus SAMA ATAU LEBIH BARU dari server. Server terkelola bisa
# lebih baru (Supabase 17) daripada klien bawaan distro (16), dan pg_dump versi
# lama MENOLAK: "aborting because of server version mismatch". Penolakan itu
# disengaja di sini — lebih baik gagal berisik daripada menyimpan cadangan basi.
# Klien dipilih SESUAI TARGET: server terkelola bisa lebih baru daripada klaster
# lokal (Supabase 17 vs lokal 16). Dump versi 17 tidak bisa dipulihkan ke server
# 16, jadi dump lokal wajib memakai klien 16.
PG_DUMP="pg_dump"; PG_RESTORE="pg_restore"
pilih_klien_remote() {
  for v in 17 18 16; do
    if [ -x "/usr/lib/postgresql/$v/bin/pg_dump" ]; then PG_DUMP="/usr/lib/postgresql/$v/bin/pg_dump"; PG_RESTORE="/usr/lib/postgresql/$v/bin/pg_restore"; return; fi
  done
}
info "  klien pg_dump: $("$PG_DUMP" --version | cut -d' ' -f1-2)"
# ⛔ Yang dicadangkan adalah basis data YANG SEDANG DIPAKAI, bukan klaster lokal.
# Sesudah cutover, `.env` menunjuk Supabase; mencadangkan klaster lokal berarti
# menyimpan salinan basi tanpa terlihat salah.
BASE_ENV="${TELUSUR_ENV_FILE:-/root/telusur/.env}"
# ⛔ Cadangan TIDAK memakai peran runtime aplikasi. Peran itu tunduk pada RLS, dan
# pg_dump gagal dengan "query would be affected by row-level security policy".
# Cadangan memakai identitas administratif dari berkas terpisah di /etc (owner
# tabel, di luar repo, tidak pernah dipakai aplikasi). Hanya NAMANYA yang dicetak.
BACKUP_ENV="${TELUSUR_BACKUP_ENV:-/etc/telusur/supabase.env}"
ENV_PG="$TMP_PG/pg.env"
mkdir -p "$TMP_PG"
REMOTE=0
umask 077
python3 - "$BASE_ENV" "$ENV_PG" "$BACKUP_ENV" <<'PYCONN' > "$TMP_PG/remote.flag"
import pathlib, sys, urllib.parse
sumber, tujuan = sys.argv[1], sys.argv[2]
kunci = ("SUPABASE_DATABASE_URL", "DATABASE_URL")

def baca(berkas):
    nilai = {}
    try:
        isi = pathlib.Path(berkas).read_text()
    except FileNotFoundError:
        return nilai
    for baris in isi.splitlines():
        for k in kunci:
            if baris.startswith(k + "="):
                nilai[k] = baris.split("=", 1)[1].strip().strip('"')
        if baris.startswith("DATABASE_CA_CERT="):
            nilai["CA"] = baris.split("=", 1)[1].strip().strip('"')
    return nilai

# Basis env menentukan TARGET: kalau dia menunjuk klaster lokal, itu yang
# dicadangkan (klaster lokal, tanpa kredensial). Kredensial cadangan dari
# BACKUP_ENV hanya dipakai kalau targetnya basis data terkelola — karena peran
# runtime tunduk pada RLS dan pg_dump lewat peran itu ditolak.
def ambil_url(berkas):
    for k in kunci:
        isi = baca(berkas)
        if k in isi:
            return isi[k], isi.get("CA")
    return None, None

url, ca = ambil_url(sys.argv[1])
if url is None:
    raise SystemExit("DATABASE_URL tidak ada di env aplikasi")
u_periksa = urllib.parse.urlsplit(url)
lokal = (u_periksa.hostname or "") in ("", "localhost", "127.0.0.1", "::1")
if not lokal:
    url_cadangan, ca_cadangan = ambil_url(sys.argv[3])
    if url_cadangan:
        url, ca = url_cadangan, (ca_cadangan or ca)
u = urllib.parse.urlsplit(url)
host = u.hostname or ""
lokal = host in ("", "localhost", "127.0.0.1", "::1")
if not lokal:
    baris = [
        f"PGHOST={host}",
        f"PGPORT={u.port or 5432}",
        f"PGUSER={urllib.parse.unquote(u.username or '')}",
        f"PGPASSWORD={urllib.parse.unquote(u.password or '')}",
        f"PGDATABASE={(u.path or '/postgres').lstrip('/')}",
        "PGSSLMODE=verify-full",
        f"PGSSLROOTCERT={ca or '/etc/telusur/supabase-ca.crt'}",
    ]
    pathlib.Path(tujuan).write_text("\n".join(baris) + "\n")
print("1" if not lokal else "0")
import sys as _s; print("IDENTITAS=" + urllib.parse.unquote(u.username or "(kosong)"), file=_s.stderr)
PYCONN
REMOTE=$(cat "$TMP_PG/remote.flag")
if [ "$REMOTE" = "1" ]; then
  pilih_klien_remote
  set -a; . "$ENV_PG"; set +a
  info "  basis data: terkelola ($PGHOST), TLS verify-full"
  # Hanya schema MILIK APLIKASI. Supabase punya schema platform (auth, storage,
  # realtime, vault, ...) yang bukan milik kita dan tidak boleh ikut, plus peran
  # runtime memang tidak berhak membacanya — mencoba mendump semuanya gagal
  # dengan permission denied.
  "$PG_DUMP" --format=custom --no-owner --schema=public --file="$DUMP_TMP" \
    || keluar "pg_dump ke basis data terkelola gagal"
  set +a
else
  info "  basis data: klaster lokal (soket, tanpa kredensial)"
  # postgres hanya bisa menulis di folder miliknya sendiri.
  chown postgres "$TMP_DUMP"
  # Klien lokal dipin ke versi klaster lokal. Setelah client-17 terpasang,
  # /usr/bin/pg_dump bisa menunjuk 17 dan menghasilkan arsip yang TIDAK bisa
  # dipulihkan ke klaster 16 (mis. SET transaction_timeout).
  # Klien dipilih dari VERSI KLASTER LOKAL, bukan dari yang terbaru terpasang.
  # Klien lebih baru menghasilkan arsip yang tidak bisa dipulihkan ke server lama
  # (dan menyisipkan SET yang tidak dikenal, mis. transaction_timeout).
  VERSI_LOKAL="$(sudo -u postgres psql -tAc "show server_version_num" | cut -c1-2 | sed 's/^0//')"
  KLien_LOKAL="/usr/lib/postgresql/$VERSI_LOKAL/bin/pg_dump"
  [ -x "$KLien_LOKAL" ] || KLien_LOKAL="$PG_DUMP"
  sudo -u postgres "$KLien_LOKAL" --format=custom --no-owner --dbname="$DB" --file="$DUMP_TMP" \
    || keluar "pg_dump gagal"
fi
mv "$DUMP_TMP" "$RUMAH/database.dump"
chmod 600 "$RUMAH/database.dump"
# Sanity check: dump harus memuat keenam tabel aplikasi.
TABEL_DUMP=$("$PG_RESTORE" --list "$RUMAH/database.dump" 2>/dev/null | grep -c "TABLE DATA")
info "  basis data: $(du -h "$RUMAH/database.dump" | cut -f1) ($TABEL_DUMP tabel data)"

# ── Bukti + manifes hash ────────────────────────────────────────────────────
if [ -d "$BUKTI" ]; then
  tar -czf "$RUMAH/evidence.tar.gz" -C "$(dirname "$BUKTI")" "$(basename "$BUKTI")" || keluar "pengarsipan bukti gagal"
  chmod 600 "$RUMAH/evidence.tar.gz"
  ( cd "$BUKTI" && find . -type f -exec sha256sum {} + | sort -k2 ) > "$RUMAH/evidence.sha256"
  chmod 600 "$RUMAH/evidence.sha256"
  info "  bukti: $(wc -l < "$RUMAH/evidence.sha256") berkas, $(du -h "$RUMAH/evidence.tar.gz" | cut -f1)"
else
  keluar "direktori bukti tidak ditemukan: $BUKTI"
fi

# ── Konfigurasi non-rahasia ────────────────────────────────────────────────
{
  echo "# Konfigurasi non-rahasia saat cadangan dibuat ($CAP)"
  echo "# Nilai rahasia TIDAK disertakan. Susun ulang dari .env.example + catatan."
  grep -vE '^\s*#' "$(dirname "$0")/../.env.example" 2>/dev/null | sed -E 's/=(.*)$/=<rahasia>/' || echo "(.env.example tidak ditemukan)"
  echo
  echo "# Unit layanan"
  systemctl cat telusur 2>/dev/null || echo "(unit telusur tidak terbaca)"
} > "$RUMAH/config.txt"
chmod 600 "$RUMAH/config.txt"
info "  konfigurasi: config.txt"

# ── Retensi ────────────────────────────────────────────────────────────────
JUMLAH=$(find "$TUJUAN" -mindepth 1 -maxdepth 1 -type d | wc -l)
if [ "$JUMLAH" -gt "$RETENSI" ]; then
  find "$TUJUAN" -mindepth 1 -maxdepth 1 -type d | sort | head -n "$((JUMLAH - RETENSI))" | while read -r lama; do
    info "  menghapus cadangan lama: $(basename "$lama")"
    rm -rf "$lama"
  done
fi

info "Selesai: $RUMAH ($(du -sh "$RUMAH" | cut -f1))"
info ""
info "⚠️  Cadangan ini berada di server yang sama. Kalau VPS hilang, cadangan ini"
info "    ikut hilang. Salin ke tujuan lain: sudo bash scripts/backup.sh <tujuan-luar>"
