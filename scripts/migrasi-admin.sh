#!/usr/bin/env bash
# Menerapkan migrasi Drizzle yang belum tercatat, memakai IDENTITAS ADMINISTRATIF.
#
# Kenapa bukan `npm run db:migrate`:
#   1. Peran runtime `telusur_app` memang tidak punya hak DDL (itu yang diinginkan).
#   2. Drizzle selalu menjalankan `CREATE SCHEMA IF NOT EXISTS "drizzle"` walau
#      skemanya sudah ada, dan Postgres tetap memeriksa izin CREATE pada database —
#      jadi peran `postgres` di basis data terkelola ditolak dengan aclcheck_error.
#
# Skrip ini menerapkan berkas SQL yang belum punya baris pembukuan di
# `drizzle.__drizzle_migrations`, lalu mencatatnya dengan hash yang SAMA dengan
# yang dihitung Drizzle (sha256 isi berkas migrasi — diverifikasi cocok dengan
# migrasi 0001 dan 0002 yang sudah tercatat).
#
# ⛔ Kredensial tidak pernah lewat argumen perintah: dibaca dari
# /etc/telusur/supabase.env ke berkas env sementara berizin 600.
set -euo pipefail

AKAR="$(cd "$(dirname "$0")/.." && pwd)"
PEMBANTU="$AKAR/scripts/pg-env-admin.py"
ENV_PG="$(mktemp /tmp/telusur-migrasi-XXXXXX.env)"
chmod 600 "$ENV_PG"

bersihkan() {
  rm -f "$ENV_PG"
  rm -f /tmp/telusur-migrasi-*.sql
}
trap bersihkan EXIT

umask 077
python3 "$PEMBANTU" "$ENV_PG" >/dev/null
set -a
# shellcheck disable=SC1090
. "$ENV_PG"
set +a

python3 "$AKAR/scripts/migrasi-terapkan.py" "$AKAR"
