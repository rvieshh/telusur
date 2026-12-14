import { eq } from "drizzle-orm";

import type { CanonicalJson } from "@/audit/chain";
import { verifyChain, type AuditEntry } from "@/audit/chain";

import { db, queryClient } from "./client";
import { projects, statusLog } from "./schema";

/**
 * Walks every project's audit chain and reports the first entry that no longer
 * matches its own hash. Read-only: it never repairs anything.
 */
async function verifyAllChains(): Promise<void> {
  const rows = await db
    .select({
      projectId: statusLog.projectId,
      projectName: projects.name,
      sequence: statusLog.sequence,
      payload: statusLog.payload,
      previousHash: statusLog.previousHash,
      entryHash: statusLog.entryHash,
      createdAt: statusLog.createdAt,
    })
    .from(statusLog)
    .innerJoin(projects, eq(statusLog.projectId, projects.id))
    .orderBy(projects.name, statusLog.sequence);

  const entriesByProject = new Map<string, { name: string; entries: AuditEntry[] }>();
  for (const row of rows) {
    const group = entriesByProject.get(row.projectId) ?? { name: row.projectName, entries: [] };
    group.entries.push({
      sequence: row.sequence,
      previousHash: row.previousHash,
      payload: row.payload as CanonicalJson,
      entryHash: row.entryHash,
      createdAt: row.createdAt,
    });
    entriesByProject.set(row.projectId, group);
  }

  let brokenChainCount = 0;
  for (const [projectId, group] of entriesByProject) {
    const verification = verifyChain(group.entries);
    if (!verification.isValid) {
      brokenChainCount += 1;
      console.log(
        `RUSAK  ${group.name} (${projectId}) entri #${verification.firstInvalidSequence}: ${verification.reason}`,
      );
    }
  }

  console.log(
    `Verifikasi selesai: ${entriesByProject.size} rantai audit, ${rows.length} entri, ${brokenChainCount} rusak.`,
  );
  await queryClient.end();
  if (brokenChainCount > 0) {
    process.exitCode = 1;
  }
}

verifyAllChains().catch(async (error: unknown) => {
  console.error("Verifikasi gagal:", error);
  await queryClient.end();
  process.exitCode = 1;
});
