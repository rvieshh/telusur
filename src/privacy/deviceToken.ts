import { createHmac } from "node:crypto";

import { configuration } from "@/config";

/**
 * Plain SHA-256 of a device token is a fingerprint anyone can brute-force, so
 * the token is keyed with a server secret instead. The same device reports as
 * the same hash, and nobody holding the database can turn the hash back into a
 * device without the secret.
 */
export function hashDeviceToken(deviceToken: string): string {
  return createHmac("sha256", configuration.DEVICE_TOKEN_SECRET)
    .update(deviceToken)
    .digest("hex");
}
