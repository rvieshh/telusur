#!/usr/bin/env bash
# Menyiapkan lingkungan uji TERISOLASI untuk Telusur (Fase 08).
#
#   bash scripts/lingkungan-uji.sh
#
# ⛔ Tidak menyentuh basis data produksi (Supabase) maupun direktori bukti
# produksi. Semua yang dibuat di sini berakhir di klaster PostgreSQL LOKAL dan
# direktori bukti terpisah, supaya dataset demonstrasi yang disetujui tetap utuh.
set -euo pipefail

DB_UJI="telusur_uji08"
PERAN_UJI="uji08"
BERKAS_KREDENSIAL="/etc/telusur/uji08.env"
EVIDENCE_UJI="/var/lib/telusur/evidence-uji08"
PORT=3102
NODE="${NODE_BIN:-/opt/node-v22.23.4-linux-x64/bin/node}"

umask 077
if [ ! -f "$BERKAS_KREDENSIAL" ]; then
  printf 'PW_UJI08=%s\n' "$(openssl rand -hex 24)" > "$BERKAS_KREDENSIAL"
  chmod 600 "$BERKAS_KREDENSIAL"
fi
# shellcheck disable=SC1090
. "$BERKAS_KREDENSIAL"

echo "1. peran + basis data uji"
sudo -u postgres psql -q -v ON_ERROR_STOP=1 <<SQL
DO \$\$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = '$PERAN_UJI') THEN
    CREATE ROLE $PERAN_UJI LOGIN PASSWORD '$PW_UJI08';
  ELSE
    ALTER ROLE $PERAN_UJI LOGIN PASSWORD '$PW_UJI08';
  END IF;
END \$\$;
SQL

sudo -u postgres psql -tAc "select 1 from pg_database where datname='$DB_UJI'" | grep -q 1 \
  && { sudo -u postgres psql -q -c "select pg_terminate_backend(pid) from pg_stat_activity where datname='$DB_UJI';" >/dev/null; sudo -u postgres psql -q -c "DROP DATABASE $DB_UJI;" ; } || true
sudo -u postgres psql -q -c "CREATE DATABASE $DB_UJI OWNER $PERAN_UJI;"

echo "2. salin data dari klaster lokal (versi klien sama, jadi aman)"
sudo -u postgres /usr/lib/postgresql/16/bin/pg_dump -Fc telusur -f /tmp/telusur-uji08.dump
sudo -u postgres /usr/lib/postgresql/16/bin/pg_restore -d "$DB_UJI" --no-owner --role="$PERAN_UJI" /tmp/telusur-uji08.dump || true   # peringatan ALTER DEFAULT PRIVILEGES milik peran lain bisa diabaikan
rm -f /tmp/telusur-uji08.dump
sudo -u postgres psql -q -d "$DB_UJI" -c "ALTER SCHEMA public OWNER TO $PERAN_UJI;" -c "GRANT ALL ON ALL TABLES IN SCHEMA public TO $PERAN_UJI;" -c "GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO $PERAN_UJI;"

echo "3. direktori bukti terpisah"
install -d -m 750 -o telusur -g telusur "$EVIDENCE_UJI"

echo "4. aplikasi uji di port $PORT"
install -d -m 755 /opt/telusur-uji08
rsync -a --delete --exclude node_modules --exclude .git --chown=telusur:telusur /root/telusur/ /opt/telusur-uji08/
# Lingkungan uji disusun dari app.env produksi, lalu ditimpa ke arah klaster lokal.
{
  grep -vE '^(DATABASE_URL|DATABASE_CA_CERT|EVIDENCE_STORAGE_DIRECTORY|PORT|PROXY_HEADER_SECRET)=' /etc/telusur/app.env
  printf 'DATABASE_URL=postgres://%s:%s@127.0.0.1:5432/%s?sslmode=disable\n' "$PERAN_UJI" "$PW_UJI08" "$DB_UJI"
  printf 'EVIDENCE_STORAGE_DIRECTORY=%s\n' "$EVIDENCE_UJI"
} > /opt/telusur-uji08/.env.uji
# Dependensi tidak ikut ter-rsync (sengaja): disambungkan ke milik aplikasi
# produksi. /root tidak terjangkau akun telusur, jadi sasarannya harus /opt.
# rsync ikut menyalin symlink .env -> /etc/telusur/app.env, dan Next memuat
# .env otomatis: CA Supabase lalu masuk ke koneksi LOKAL dan aplikasi uji mati
# dengan DEPTH_ZERO_SELF_SIGNED_CERT. Karena itu symlink itu dibuang.
rm -f /opt/telusur-uji08/.env

ln -sfn /opt/telusur/node_modules /opt/telusur-uji08/node_modules

chmod 600 /opt/telusur-uji08/.env.uji
chown telusur:telusur /opt/telusur-uji08/.env.uji

cat > /etc/systemd/system/telusur-uji08.service <<UNIT
[Unit]
Description=Telusur — aplikasi UJI terisolasi (Fase 08)
After=network.target postgresql.service

[Service]
Type=simple
User=telusur
Group=telusur
WorkingDirectory=/opt/telusur-uji08
EnvironmentFile=/opt/telusur-uji08/.env.uji
ExecStart=$NODE /opt/telusur-uji08/node_modules/next/dist/bin/next start -p $PORT -H 127.0.0.1
Restart=on-failure
NoNewPrivileges=true
PrivateTmp=true
ProtectSystem=full
ReadWritePaths=/var/lib/telusur

[Install]
WantedBy=multi-user.target
UNIT
systemctl daemon-reload
systemctl restart telusur-uji08
sleep 7

echo "5. pemeriksaan kesiapan"
KODE=$(curl -s -o /dev/null -w '%{http_code}' "http://127.0.0.1:$PORT/" || echo 000)
printf '  aplikasi uji http://127.0.0.1:%s → %s\n' "$PORT" "$KODE"
[ "$KODE" = "200" ] || { echo "  GAGAL: aplikasi uji tidak balas 200" >&2; journalctl -u telusur-uji08 -n 12 --no-pager >&2; exit 1; }
echo "  jumlah proyek di db uji: $(sudo -u postgres psql -tAc "select count(*) from projects;" -d "$DB_UJI")"
echo "Siap. Basis data uji: $DB_UJI · bukti: $EVIDENCE_UJI · port: $PORT"
