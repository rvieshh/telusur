import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";

import { configuration } from "@/config";

async function runMigrations(): Promise<void> {
  const client = postgres(configuration.DATABASE_URL, { max: 1 });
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
