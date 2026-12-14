import { createHash } from "node:crypto";

export type CanonicalJson =
  | string
  | number
  | boolean
  | null
  | CanonicalJson[]
  | { [key: string]: CanonicalJson };

/** The first entry of a project's chain has no predecessor. */
export const GENESIS_HASH = "";

export type AuditEntry = {
  sequence: number;
  previousHash: string;
  payload: CanonicalJson;
  entryHash: string;
  createdAt: Date;
};

export type ChainVerification =
  | { isValid: true; verifiedEntryCount: number }
  | { isValid: false; firstInvalidSequence: number; reason: string };

/**
 * Object keys are sorted and whitespace removed so the same payload always
 * produces the same string. Without this, two identical events could hash
 * differently and the chain would look broken for no reason.
 */
export function canonicalJson(value: CanonicalJson): string {
  if (value === null || typeof value === "string" || typeof value === "boolean") {
    return JSON.stringify(value);
  }
  if (typeof value === "number") {
    if (!Number.isFinite(value)) {
      throw new Error(`Audit payload contains a non-finite number: ${value}`);
    }
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map(canonicalJson).join(",")}]`;
  }

  const entries = Object.keys(value)
    .sort()
    .map((key) => `${JSON.stringify(key)}:${canonicalJson(value[key] ?? null)}`);
  return `{${entries.join(",")}}`;
}

export function computeEntryHash(
  previousHash: string,
  payload: CanonicalJson,
  createdAt: Date,
): string {
  const hashedValue = `${previousHash}${canonicalJson(payload)}${createdAt.toISOString()}`;
  return createHash("sha256").update(hashedValue, "utf8").digest("hex");
}

export function verifyChain(entries: AuditEntry[]): ChainVerification {
  let expectedPreviousHash = GENESIS_HASH;
  let expectedSequence = 1;

  for (const entry of entries) {
    if (entry.sequence !== expectedSequence) {
      return {
        isValid: false,
        firstInvalidSequence: entry.sequence,
        reason: `Urutan entri melompat: diharapkan ${expectedSequence}, ditemukan ${entry.sequence}`,
      };
    }
    if (entry.previousHash !== expectedPreviousHash) {
      return {
        isValid: false,
        firstInvalidSequence: entry.sequence,
        reason: "Hash entri sebelumnya tidak cocok dengan entri di depannya",
      };
    }

    const recomputedHash = computeEntryHash(entry.previousHash, entry.payload, entry.createdAt);
    if (recomputedHash !== entry.entryHash) {
      return {
        isValid: false,
        firstInvalidSequence: entry.sequence,
        reason: "Isi entri berubah setelah dicatat, hash tidak cocok",
      };
    }

    expectedPreviousHash = entry.entryHash;
    expectedSequence += 1;
  }

  return { isValid: true, verifiedEntryCount: entries.length };
}
