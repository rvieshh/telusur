import { sql } from "drizzle-orm";

import { db } from "./client";

/**
 * Ordered so the foreign keys stay satisfied: children before parents. The
 * status_log is emptied last on purpose, because it is the record of
 * everything else that happened.
 */
export async function truncateDemoData(): Promise<void> {
  await db.execute(sql`
    truncate table report_photos, reports, monitoring_snapshots, project_sources, status_log, projects
    restart identity cascade
  `);
}

if (process.argv[1]?.endsWith("reset.ts")) {
  truncateDemoData()
    .then(() => {
      console.log("Tabel demo dikosongkan.");
    })
    .catch((error: unknown) => {
      console.error("Reset gagal:", error);
      process.exitCode = 1;
    });
}
