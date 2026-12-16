"""Menerapkan migrasi Drizzle yang belum tercatat, lewat psql dan identitas administratif.

Hash pembukuan dihitung dengan rumus yang SAMA seperti Drizzle: sha256 atas isi
berkas migrasi. Untuk migrasi 0001 dan 0002 rumus ini sudah diverifikasi cocok
dengan baris yang sudah ada di `drizzle.__drizzle_migrations`, jadi migrasi
berikutnya tidak akan dianggap "belum diterapkan" oleh `npm run db:migrate`.

Kredensial diambil dari lingkungan yang dipasang scripts/migrasi-admin.sh
(berkas 600), sehingga tidak ada kata sandi di argumen perintah.
"""
import hashlib
import json
import pathlib
import subprocess
import sys

akar = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else ".")
folder = akar / "src/db/migrations"
journal = json.loads((folder / "meta/_journal.json").read_text())

hasil = subprocess.run(
    ["psql", "-tAc", "select hash from drizzle.__drizzle_migrations"],
    capture_output=True,
    text=True,
    check=True,
)
sudah = {baris.strip() for baris in hasil.stdout.splitlines() if baris.strip()}

diterapkan = 0
for entri in journal["entries"]:
    berkas = folder / f"{entri['tag']}.sql"
    teks = berkas.read_text()
    hash_migrasi = hashlib.sha256(teks.encode("utf-8")).hexdigest()

    if hash_migrasi in sudah:
        print(f"  dilewati (sudah tercatat): {entri['tag']}")
        continue

    pernyataan = [b.strip() for b in teks.split("--> statement-breakpoint") if b.strip()]
    sementara = pathlib.Path(f"/tmp/telusur-migrasi-{entri['tag']}.sql")
    sementara.write_text("\n\n".join(pernyataan) + "\n")

    print(f"  menerapkan: {entri['tag']} ({len(pernyataan)} pernyataan)")
    subprocess.run(
        ["psql", "-v", "ON_ERROR_STOP=1", "-q", "-f", str(sementara)],
        check=True,
    )
    sementara.unlink(missing_ok=True)

    query = (
        "insert into drizzle.__drizzle_migrations (hash, created_at) "
        f"values ('{hash_migrasi}', {int(entri['when'])}) "
        f"on conflict do nothing;"
    )
    subprocess.run(["psql", "-q", "-c", query], check=True)
    diterapkan += 1

print(f"Migrasi selesai: {diterapkan} diterapkan, {len(journal['entries']) - diterapkan} sudah ada.")
