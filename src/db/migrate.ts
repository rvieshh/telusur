import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";

import { configuration } from "@/config";
import { opsiKoneksi } from "@/db/client";

async function runMigrations(): Promise<void> {
  /*
   * Memakai opsi koneksi yang sama dengan aplikasi, TERMASUK verifikasi TLS.
   * Sebelumnya berkas ini membuat kliennya sendiri tanpa opsi TLS, sehingga
   * migrasi ke basis data terkelola gagal dengan SELF_SIGNED_CERT_IN_CHAIN —
   * tanda bahwa verifikasi tidak terpasang, bukan bahwa sertifikatnya salah.
   */
  const client = postgres(configuration.DATABASE_URL, { ...opsiKoneksi(), max: 1 });
  try {
    await migrate(drizzle(client), { migrationsFolder: "src/db/migrations" });
    console.log("Migrasi selesai.");
  } finally {
    await client.end();
  }
}

runMigrations().catch((error: unknown) => {
  console.error("Migrasi gagal:", error);
  process.exitCode = 1;
});
