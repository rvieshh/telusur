#!/usr/bin/env bash
# Membuat atau mengganti kata sandi administrator Telusur — SATU perintah.
#
#   bash scripts/buat-admin.sh
#
# Skrip ini menyembunyikan seluruh kerumitan identitas basis data: kredensial
# pemilik dibaca dari berkas (/etc/telusur/*.env + scripts/pg-env-admin.py),
# disusun di dalam proses, dan berkas sementara dihapus baik saat berhasil
# maupun saat gagal (trap). Pemanggil TIDAK pernah menyusun URL basis data
# sendiri dan TIDAK pernah mengetik kata sandi sebagai argumen perintah.
#
# ⛔ Kata sandi hanya masuk lewat masukan standar program provisioning, tidak
# pernah lewat argumen (systemd & riwayat shell mencatat command line), dan
# tidak pernah dicetak oleh skrip mana pun di sini.
#
# Kenapa identitas pemilik dan bukan peran runtime: tabel `admin_users` dimiliki
# `postgres`, sedangkan `telusur_app` sengaja hanya diberi SELECT + UPDATE.
set -euo pipefail

AKAR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$AKAR"

NODE="${NODE_BIN:-/opt/node-v22.23.4-linux-x64/bin/node}"
[ -x "$NODE" ] || { echo "Node tidak ditemukan di $NODE. Setel NODE_BIN." >&2; exit 1; }

BERKAS_ENV=""
bersihkan() {
  # Selalu bersihkan, termasuk saat gagal atau Ctrl-C.
  [ -n "$BERKAS_ENV" ] && [ -f "$BERKAS_ENV" ] && rm -f "$BERKAS_ENV"
  unset PGPASSWORD DATABASE_URL DATABASE_CA_CERT 2>/dev/null || true
}
trap bersihkan EXIT INT TERM

umask 077
BERKAS_ENV="$(mktemp /tmp/telusur-admin.XXXXXX)"
python3 scripts/pg-env-admin.py "$BERKAS_ENV" >/dev/null

set -a
# app.env memberi DATABASE_CA_CERT + DEVICE_TOKEN_SECRET; berkas pemilik memberi PG*.
. /etc/telusur/app.env
. "$BERKAS_ENV"
set +a

# URL disusun di dalam shell: tidak pernah muncul di layar maupun di riwayat.
export DATABASE_URL="postgres://${PGUSER}:${PGPASSWORD}@${PGHOST}:${PGPORT}/${PGDATABASE}?sslmode=${PGSSLMODE:-verify-full}"
# ⛔ DATABASE_CA_CERT berisi JALUR berkas sertifikat, bukan isi PEM-nya. Mengisinya
# dengan isi berkas membuat aplikasi mencoba membuka berkas bernama PEM itu dan
# gagal dengan ENAMETOOLONG.
if [ -n "${PGSSLROOTCERT:-}" ]; then
  export DATABASE_CA_CERT="$PGSSLROOTCERT"
fi

echo "Membuat/mengganti administrator Telusur."
echo "Kata sandi minimal 12 karakter dan tidak akan terlihat saat diketik."
echo

exec "$NODE" --import tsx src/admin/provision.ts
