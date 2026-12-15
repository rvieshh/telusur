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
DUMP_TMP="/tmp/telusur-dump-$CAP.dump"
sudo -u postgres pg_dump --format=custom --no-owner --dbname="$DB" --file="$DUMP_TMP" \
  || keluar "pg_dump gagal"
mv "$DUMP_TMP" "$RUMAH/database.dump"
chmod 600 "$RUMAH/database.dump"
info "  basis data: $(du -h "$RUMAH/database.dump" | cut -f1)"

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
