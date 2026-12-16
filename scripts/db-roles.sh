#!/usr/bin/env bash
# Menyiapkan peran basis data: hak migrasi dipisah dari hak runtime.
#
# Peran runtime (telusur_app) boleh membaca dan menambah, tetapi TIDAK boleh
# mengubah atau menghapus entri rantai audit (status_log). Rantai hash membuat
# perubahan terlihat setelah terjadi; pembatasan ini mencegahnya terjadi.
#
# Dibuat NOLOGIN: mengaktifkan LOGIN butuh kata sandi, dan kata sandi tidak
# pernah dibuat otomatis oleh skrip. Lihat docs/roadmap.md (tindakan manusia).
#
# Pemakaian:  sudo bash scripts/db-roles.sh [nama_database]
set -euo pipefail
DB="${1:-telusur}"
psql_db() { sudo -u postgres psql -d "$DB" -v ON_ERROR_STOP=1 "$@"; }

psql_db <<'SQL'
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'telusur_migrator') THEN
    CREATE ROLE telusur_migrator NOLOGIN;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'telusur_app') THEN
    CREATE ROLE telusur_app NOLOGIN;
  END IF;
END
$$;
GRANT USAGE ON SCHEMA public TO telusur_migrator, telusur_app;
GRANT ALL ON ALL TABLES IN SCHEMA public TO telusur_migrator;
GRANT CREATE ON SCHEMA public TO telusur_migrator;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO telusur_migrator;
GRANT SELECT, INSERT, UPDATE ON projects, project_sources, reports, monitoring_snapshots TO telusur_app;
GRANT SELECT, INSERT, DELETE ON report_photos TO telusur_app;
GRANT SELECT, INSERT ON status_log TO telusur_app;
REVOKE UPDATE, DELETE ON status_log FROM telusur_app;

-- Tabel panel admin (Fase 05). Izinnya sesempit mungkin:
--   admin_users            : aplikasi hanya membaca dan memperbarui waktu masuk
--                            terakhir; kata sandi hanya ditulis oleh perintah
--                            `npm run admin:buat` memakai identitas migrasi.
--   admin_sessions         : dibuat saat masuk, dibaca saat memeriksa, dihapus
--                            saat keluar atau kedaluwarsa.
--   admin_login_attempts   : dicatat untuk membatasi serangan tebak kata sandi.
-- Tidak ada DELETE pada admin_users: akun admin tidak dihapus oleh aplikasi.
GRANT SELECT, UPDATE ON admin_users TO telusur_app;
GRANT SELECT, INSERT, DELETE ON admin_sessions TO telusur_app;
GRANT SELECT, INSERT, DELETE ON admin_login_attempts TO telusur_app;
SQL

echo "Peran siap. Uji:"
psql_db -tAc "select rolname || ' login=' || rolcanlogin from pg_roles where rolname like 'telusur_%' order by 1;"
