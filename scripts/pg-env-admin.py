"""Menulis berkas env PG* dari identitas administratif, untuk psql.

Dipakai scripts/migrasi-admin.sh. Nilai rahasia hanya masuk ke berkas tujuan
berizin 600 — tidak pernah ke argumen perintah, layar, atau jurnal systemd.
"""
import pathlib
import sys
import urllib.parse

tujuan = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else "/tmp/pgadmin.env")
sumber = pathlib.Path("/etc/telusur/supabase.env")

url = None
for baris in sumber.read_text().splitlines():
    if baris.startswith("SUPABASE_DATABASE_URL="):
        url = baris.split("=", 1)[1].strip().strip('"')
        break

if url is None:
    raise SystemExit("SUPABASE_DATABASE_URL tidak ada di /etc/telusur/supabase.env")

u = urllib.parse.urlsplit(url)
tujuan.write_text("\n".join([
    f"PGHOST={u.hostname}",
    f"PGPORT={u.port or 5432}",
    f"PGUSER={urllib.parse.unquote(u.username or '')}",
    f"PGPASSWORD={urllib.parse.unquote(u.password or '')}",
    f"PGDATABASE={(u.path or '/postgres').lstrip('/')}",
    "PGSSLMODE=verify-full",
    "PGSSLROOTCERT=/etc/telusur/supabase-ca.crt",
]) + "\n")
print(f"identitas: {u.username}")
