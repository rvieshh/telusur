import { createHash } from "node:crypto";

import sharp from "sharp";

/**
 * SHA-256 identifies the exact same file. Perceptual hashing identifies the
 * same picture after resizing or re-encoding. Neither one proves when or where
 * a photograph was taken, and the interface must not imply that it does.
 *
 * sharp drops EXIF metadata unless asked to keep it, so re-encoding is also
 * what strips the personal metadata the privacy policy promises to remove.
 */
export function sha256Hex(bytes: Buffer): string {
  return createHash("sha256").update(bytes).digest("hex");
}

export async function perceptualHashHex(bytes: Buffer): Promise<string> {
  const { data } = await sharp(bytes)
    .greyscale()
    .resize(9, 8, { fit: "fill" })
    .raw()
    .toBuffer({ resolveWithObject: true });

  const brightness: number[] = [];
  for (let index = 0; index < data.length; index += 1) {
    brightness.push(data[index] ?? 0);
  }

  const bits: number[] = [];
  for (let row = 0; row < 8; row += 1) {
    for (let column = 0; column < 8; column += 1) {
      const left = brightness[row * 9 + column] ?? 0;
      const right = brightness[row * 9 + column + 1] ?? 0;
      bits.push(left > right ? 1 : 0);
    }
  }

  let hash = "";
  for (let index = 0; index < 64; index += 4) {
    const nibble =
      ((bits[index] ?? 0) << 3) |
      ((bits[index + 1] ?? 0) << 2) |
      ((bits[index + 2] ?? 0) << 1) |
      (bits[index + 3] ?? 0);
    hash += nibble.toString(16);
  }
  return hash;
}
