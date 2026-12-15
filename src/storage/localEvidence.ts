import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

import { configuration } from "@/config";

/**
 * Storage keys are produced by this application, never by a visitor, and the
 * shape check keeps a crafted key from walking out of the evidence directory.
 */
export function evidenceFilePath(storageKey: string): string {
  if (!/^[a-zA-Z0-9][a-zA-Z0-9/_.-]*$/.test(storageKey) || storageKey.includes("..")) {
    throw new Error(`Storage key is not safe to resolve: ${storageKey}`);
  }
  return path.join(configuration.EVIDENCE_STORAGE_DIRECTORY, storageKey);
}

export async function writeEvidenceFile(storageKey: string, bytes: Buffer): Promise<void> {
  const filePath = evidenceFilePath(storageKey);
  await mkdir(path.dirname(filePath), { recursive: true });
  await writeFile(filePath, bytes);
}

export async function readEvidenceFile(storageKey: string): Promise<Buffer> {
  return readFile(evidenceFilePath(storageKey));
}
