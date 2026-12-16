#!/usr/bin/env bash
# Skenario demonstrasi Fase 04 di BASIS DATA TERISOLASI.
#
# Alasan memakai basis data terpisah: skenario ini benar-benar menyetujui laporan
# dan menghitung ulang pemantauan, jadi kalau dijalankan di basis data aktif ia
# akan mengubah angka publik yang sudah disetujui (18 proyek, 7/5/3/3). Di sini
# semua kejadian terjadi di salinan terpisah yang tidak dilayani publik.
#
# Alur: salin basis data aktif -> jalankan aplikasi kedua di port 3102 dengan
# penyimpanan bukti terpisah -> jalankan skenario -> bersihkan.
set -euo pipefail

AKAR="$(cd "$(dirname "$0")/.." && pwd)"
DB_UJI="telusur_uji_fase04"
PORT_UJI=3102
BUKTI_UJI="/var/lib/telusur/evidence-uji"
LOG_UJI="/tmp/telusur-uji-3102.log"

bersihkan() {
  if [ -n "${PID_APP:-}" ]; then kill "$PID_APP" 2>/dev/null || true; sleep 2; fi
  sudo rm -rf /opt/telusur-uji 2>/dev/null || true
  sudo -u postgres dropdb --if-exists --force "$DB_UJI" >/dev/null 2>&1 || true
  sudo rm -rf "$BUKTI_UJI" 2>/dev/null || true
  rm -f /tmp/telusur-uji.pg.env
}
trap bersihkan EXIT

echo "== 1. Menyalin basis data aktif ke basis data uji (terisolasi) =="
# --force: koneksi sisa dari jalannya skrip sebelumnya bisa menahan dropdb,
# dan basis data uji yang tertinggal membuat createdb gagal.
sudo -u postgres psql -q -d postgres -c "SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname='$DB_UJI';" >/dev/null 2>&1 || true
sudo -u postgres dropdb --if-exists --force "$DB_UJI" >/dev/null 2>&1 || true
sudo -u postgres createdb "$DB_UJI"

# Dump dari basis data terkelola memakai klien 17 (server 17); pemulihan ke
# klaster lokal 16 memakai format teks supaya tidak ada ketidakcocokan arsip.
ENV_PG="$(mktemp /tmp/telusur-uji-pg-XXXXXX.env)"
chmod 600 "$ENV_PG"
python3 "$AKAR/scripts/pg-env-admin.py" "$ENV_PG" >/dev/null
set -a; . "$ENV_PG"; set +a
/usr/lib/postgresql/17/bin/pg_dump --format=plain --schema=public --no-owner \
  --file=/tmp/telusur-uji.sql
set +a
rm -f "$ENV_PG"
# Dua penyaringan, keduanya tentang PERBEDAAN LINGKUNGAN, bukan tentang skema:
#   1. pg_dump 17 menyisipkan SET transaction_timeout, yang tidak dikenal klaster 16;
#   2. basis data terkelola punya baris kepemilikan/hak untuk peran platform
#      (supabase_admin, anon, authenticated, service_role) yang tidak ada di sini —
#      dan memang tidak boleh ada, karena peran runtime telusur_app yang membatasi.
# Baris seperti itu dibuang supaya pemulihan berhenti hanya pada galat yang nyata.
grep -v -E '^SET transaction_timeout|^CREATE SCHEMA public;|^ALTER SCHEMA public OWNER TO|^ALTER DEFAULT PRIVILEGES|^REVOKE |^GRANT |^ALTER .* OWNER TO (supabase_admin|anon|authenticated|service_role)' \
  /tmp/telusur-uji.sql > /tmp/telusur-uji-bersih.sql
sudo -u postgres psql -q -v ON_ERROR_STOP=1 -f /tmp/telusur-uji-bersih.sql -d "$DB_UJI" >/dev/null
rm -f /tmp/telusur-uji.sql /tmp/telusur-uji-bersih.sql
# Akses ke basis data uji memakai PERAN LOKAL yang sudah dikenali soket (peer
# auth), jadi TIDAK ADA kata sandi yang perlu disimpan, diteruskan, atau bisa
# salah sinkron. Peran `root` dibuat bila belum ada (identitas OS di box ini),
# dan HAKNYA HANYA DIBERIKAN DI BASIS DATA UJI — bukan superuser, bukan cluster.
sudo -u postgres psql -q -d postgres -c "DO \$\$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='root') THEN CREATE ROLE root LOGIN; END IF; END \$\$;" >/dev/null
sudo -u postgres psql -q -d "$DB_UJI" -c "GRANT USAGE ON SCHEMA public TO root; GRANT ALL ON ALL TABLES IN SCHEMA public TO root; GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO root;" >/dev/null
# host=/var/run/postgresql: postgres.js defaultnya menyambung lewat TCP, dan di
# TCP klaster ini meminta kata sandi. Soket UNIX memakai peer auth, jadi tidak
# ada kata sandi yang perlu disimpan atau diteruskan ke mana pun.
URL_UJI="postgresql:///telusur_uji_fase04?host=/var/run/postgresql"
env -u PGHOST -u PGPORT -u PGUSER -u PGDATABASE -u PGPASSWORD -u PGSSLMODE -u PGSSLROOTCERT \
  psql -q -d "$DB_UJI" -tAc "select '  peran uji tersambung: '||current_user;"
printf "  proyek tersalin: %s\n" "$(sudo -u postgres psql -tAc "select count(*) from projects" -d "$DB_UJI")"

echo "== 2. Menjalankan aplikasi uji di port $PORT_UJI (bukti terpisah) =="
AKAR_UJI="/opt/telusur-uji"
sudo rm -rf "$AKAR_UJI"
sudo mkdir -p "$AKAR_UJI"
for berkas in node_modules .next public; do
  [ -e "/opt/telusur/$berkas" ] && sudo ln -sfn "/opt/telusur/$berkas" "$AKAR_UJI/$berkas"
done
for berkas in package.json next.config.js next.config.mjs next.config.ts next.config.cjs; do
  [ -e "/opt/telusur/$berkas" ] && sudo ln -sfn "/opt/telusur/$berkas" "$AKAR_UJI/$berkas"
done
sudo chown -R telusur:telusur "$AKAR_UJI"
mkdir -p "$BUKTI_UJI"
sudo chown telusur:telusur "$BUKTI_UJI"

export PATH=/opt/node-v22.23.4-linux-x64/bin:$PATH
export NODE_ENV=production
export PUBLIC_BASE_URL="http://127.0.0.1:$PORT_UJI"
export DEVICE_TOKEN_SECRET="uji-terisolasi-fase-04-rahasia-panjang"
export DATABASE_URL="$URL_UJI"
unset DATABASE_CA_CERT
export EVIDENCE_STORAGE_DRIVER=local
export EVIDENCE_STORAGE_DIRECTORY="$BUKTI_UJI"
export ADMIN_EMAIL="uji@telusur.local"
export ADMIN_PASSWORD="uji-terisolasi-fase-04"
export CARTO_API_KEY="${CARTO_API_KEY:-kunci-uji-tidak-dipakai}"
unset PGHOST PGPORT PGUSER PGPASSWORD PGDATABASE PGSSLMODE PGSSLROOTCERT PGSSLKEY PGSSLCERT PGPASSFILE

cd "$AKAR_UJI"
# setsid + ketiga fd dialihkan: proses latar tidak boleh mewarisi pipa keluaran
# pemanggil, karena `bash skrip | tail` akan menunggu selamanya kalau begitu.
setsid /opt/node-v22.23.4-linux-x64/bin/node /opt/telusur/node_modules/next/dist/bin/next start \
  -p "$PORT_UJI" < /dev/null > "$LOG_UJI" 2>&1 &
cd "$AKAR"
PID_APP=$!
for _ in $(seq 1 30); do
  if curl -s -o /dev/null -m 2 "http://127.0.0.1:$PORT_UJI/"; then break; fi
  sleep 1
done
printf "  aplikasi uji: %s\n" "$(curl -s -o /dev/null -w '%{http_code}' "http://127.0.0.1:$PORT_UJI/")"

echo "== 3. Menjalankan skenario demonstrasi =="
cd "$AKAR"
DATABASE_URL="$URL_UJI" \
PUBLIC_BASE_URL="http://127.0.0.1:$PORT_UJI" \
DEVICE_TOKEN_SECRET="uji-terisolasi-fase-04-rahasia-panjang" \
EVIDENCE_STORAGE_DIRECTORY="$BUKTI_UJI" \
EVIDENCE_STORAGE_DRIVER=local \
ADMIN_EMAIL="uji@telusur.local" \
ADMIN_PASSWORD="uji-terisolasi-fase-04" \
CARTO_API_KEY="kunci-uji-tidak-dipakai" \
DASAR="http://127.0.0.1:$PORT_UJI" \
node --import tsx scripts/uji-monitoring.ts
