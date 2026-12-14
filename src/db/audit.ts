import { sql } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";

import type { CanonicalJson } from "@/audit/chain";
import { computeEntryHash, GENESIS_HASH } from "@/audit/chain";
import type { AuditEventType } from "@/domain/types";

import * as schema from "./schema";
import { statusLog } from "./schema";

export type AuditEntryInput = {
  projectId: string;
  eventType: AuditEventType;
  payload: CanonicalJson;
  createdAt: Date;
};

export type AppendedAuditEntry = {
  sequence: number;
  entryHash: string;
};

/**
 * Appends one event to a project's hash chain. The advisory lock is what keeps
 * the chain a chain: without it two submissions arriving together would both
 * read the same previous hash and the history would fork.
 */
export async function appendAuditEntry(
  transaction: PostgresJsDatabase<typeof schema>,
  entry: AuditEntryInput,
): Promise<AppendedAuditEntry> {
  await transaction.execute(sql`select pg_advisory_xact_lock(hashtext(${entry.projectId}))`);

  const [latestEntry] = await transaction
    .select({ sequence: statusLog.sequence, entryHash: statusLog.entryHash })
    .from(statusLog)
    .where(sql`${statusLog.projectId} = ${entry.projectId}`)
    .orderBy(sql`${statusLog.sequence} desc`)
    .limit(1);

  const previousHash = latestEntry?.entryHash ?? GENESIS_HASH;
  const sequence = (latestEntry?.sequence ?? 0) + 1;
  const entryHash = computeEntryHash(previousHash, entry.payload, entry.createdAt);

  await transaction.insert(statusLog).values({
    projectId: entry.projectId,
    sequence,
    eventType: entry.eventType,
    payload: entry.payload,
    previousHash,
    entryHash,
    createdAt: entry.createdAt,
  });

  return { sequence, entryHash };
}
