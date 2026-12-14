import { describe, expect, it } from "vitest";

import {
  canonicalJson,
  computeEntryHash,
  GENESIS_HASH,
  verifyChain,
  type AuditEntry,
  type CanonicalJson,
} from "./chain";

function appendEntry(
  entries: AuditEntry[],
  payload: CanonicalJson,
  createdAt: Date,
): AuditEntry {
  const previousHash = entries.at(-1)?.entryHash ?? GENESIS_HASH;
  return {
    sequence: entries.length + 1,
    previousHash,
    payload,
    entryHash: computeEntryHash(previousHash, payload, createdAt),
    createdAt,
  };
}

const firstTimestamp = new Date("2026-12-13T02:00:00.000Z");

describe("canonicalJson", () => {
  it("menghasilkan string yang sama walau urutan kunci berbeda", () => {
    const writtenOneWay = canonicalJson({ projectId: "p-1", eventType: "REPORT_SUBMITTED" });
    const writtenAnotherWay = canonicalJson({ eventType: "REPORT_SUBMITTED", projectId: "p-1" });

    expect(writtenOneWay).toBe(writtenAnotherWay);
  });

  it("menyortir kunci bersarang dan membuang spasi", () => {
    expect(canonicalJson({ b: 1, a: { d: [2, { c: true }] } })).toBe('{"a":{"d":[2,{"c":true}]},"b":1}');
  });

  it("menolak angka yang tidak terhingga", () => {
    expect(() => canonicalJson({ progress: Number.POSITIVE_INFINITY })).toThrow(/non-finite/);
  });
});

describe("verifyChain", () => {
  it("menyetujui rantai yang utuh", () => {
    const entries: AuditEntry[] = [];
    entries.push(appendEntry(entries, { eventType: "PROJECT_CREATED" }, firstTimestamp));
    entries.push(
      appendEntry(entries, { eventType: "REPORT_SUBMITTED", reportId: "r-1" }, firstTimestamp),
    );
    entries.push(
      appendEntry(entries, { eventType: "STATUS_CHANGED", status: "ANOMALI" }, firstTimestamp),
    );

    expect(verifyChain(entries)).toEqual({ isValid: true, verifiedEntryCount: 3 });
  });

  it("menunjuk entri pertama yang isinya diubah setelah dicatat", () => {
    const entries: AuditEntry[] = [];
    entries.push(appendEntry(entries, { eventType: "PROJECT_CREATED" }, firstTimestamp));
    const tampered = appendEntry(
      entries,
      { eventType: "REPORT_SUBMITTED", claimedProgress: 30 },
      firstTimestamp,
    );
    entries.push(tampered);
    entries.push(appendEntry(entries, { eventType: "STATUS_CHANGED" }, firstTimestamp));

    const rewrittenEntries = entries.map((entry) =>
      entry.sequence === 2
        ? { ...entry, payload: { eventType: "REPORT_SUBMITTED", claimedProgress: 90 } }
        : entry,
    );

    expect(verifyChain(rewrittenEntries)).toEqual({
      isValid: false,
      firstInvalidSequence: 2,
      reason: "Isi entri berubah setelah dicatat, hash tidak cocok",
    });
  });

  it("menunjuk entri yang menyambung ke hash sebelumnya yang salah", () => {
    const entries: AuditEntry[] = [];
    entries.push(appendEntry(entries, { eventType: "PROJECT_CREATED" }, firstTimestamp));
    const secondEntry = appendEntry(entries, { eventType: "REPORT_SUBMITTED" }, firstTimestamp);
    entries.push(secondEntry);
    entries.push(appendEntry(entries, { eventType: "STATUS_CHANGED" }, firstTimestamp));

    const detachedEntries = entries.map((entry) =>
      entry.sequence === 3 ? { ...entry, previousHash: "f".repeat(64) } : entry,
    );

    expect(verifyChain(detachedEntries)).toEqual({
      isValid: false,
      firstInvalidSequence: 3,
      reason: "Hash entri sebelumnya tidak cocok dengan entri di depannya",
    });
  });

  it("menunjuk entri yang urutannya melompat", () => {
    const entries: AuditEntry[] = [];
    entries.push(appendEntry(entries, { eventType: "PROJECT_CREATED" }, firstTimestamp));
    entries.push(appendEntry(entries, { eventType: "REPORT_SUBMITTED" }, firstTimestamp));

    const entriesWithGap = [entries[0], { ...entries[1], sequence: 5 }] as AuditEntry[];
    const verified = verifyChain(entriesWithGap);

    expect(verified.isValid).toBe(false);
    if (verified.isValid) {
      throw new Error("Rantai dengan urutan melompat seharusnya ditolak");
    }
    expect(verified.firstInvalidSequence).toBe(5);
  });
});

describe("computeEntryHash", () => {
  it("menghasilkan hash berbeda untuk isi yang berbeda", () => {
    const firstHash = computeEntryHash(GENESIS_HASH, { progress: 30 }, firstTimestamp);
    const secondHash = computeEntryHash(GENESIS_HASH, { progress: 31 }, firstTimestamp);

    expect(firstHash).not.toBe(secondHash);
    expect(firstHash).toHaveLength(64);
  });
});
