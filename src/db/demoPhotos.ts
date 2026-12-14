import sharp from "sharp";

import { writeEvidenceFile } from "@/storage/localEvidence";

export type DemoPhotoRequest = {
  projectName: string;
  claimedProgress: number;
  capturedAt: Date;
  variant: number;
};

const PHOTO_WIDTH = 900;
const PHOTO_HEIGHT = 675;
const SKY_RATIO = 0.42;

/**
 * Draws a clearly fictional field photograph. Everything about it is
 * synthetic: the grain, the surface, and the label burned into the corner that
 * says so, so no screenshot can be mistaken for a real project site.
 */
export async function renderDemoPhoto(request: DemoPhotoRequest): Promise<Buffer> {
  const pixels = Buffer.alloc(PHOTO_WIDTH * PHOTO_HEIGHT * 3);
  const random = mulberry32(request.variant * 7919 + request.claimedProgress);

  for (let y = 0; y < PHOTO_HEIGHT; y += 1) {
    const inSky = y < PHOTO_HEIGHT * SKY_RATIO;
    for (let x = 0; x < PHOTO_WIDTH; x += 1) {
      const grain = Math.round((random() - 0.5) * 18);
      const offset = (y * PHOTO_WIDTH + x) * 3;
      const surfaceShade = inSky
        ? 150 + Math.round((y / PHOTO_HEIGHT) * 40)
        : 104 + Math.round(Math.sin((x + request.variant * 31) / 90) * 10);
      const red = clampByte(surfaceShade + grain + (inSky ? 0 : 12));
      const green = clampByte(surfaceShade + grain + (inSky ? 6 : 4));
      const blue = clampByte(surfaceShade + grain + (inSky ? 22 : -6));
      pixels[offset] = red;
      pixels[offset + 1] = green;
      pixels[offset + 2] = blue;
    }
  }

  const label = escapeXml(
    `DATA SIMULASI — ${request.claimedProgress}% — ${formatDemoDate(request.capturedAt)}`,
  );
  const title = escapeXml(request.projectName);
  const overlay = Buffer.from(
    `<svg width="${PHOTO_WIDTH}" height="${PHOTO_HEIGHT}" xmlns="http://www.w3.org/2000/svg">
       <rect x="0" y="${PHOTO_HEIGHT - 118}" width="${PHOTO_WIDTH}" height="118" fill="#101418" opacity="0.82"/>
       <text x="28" y="${PHOTO_HEIGHT - 72}" font-family="DejaVu Sans, sans-serif" font-size="26" fill="#f4f6f8">${title}</text>
       <text x="28" y="${PHOTO_HEIGHT - 34}" font-family="DejaVu Sans, sans-serif" font-size="20" fill="#f6c445">${label}</text>
     </svg>`,
  );

  return sharp(pixels, { raw: { width: PHOTO_WIDTH, height: PHOTO_HEIGHT, channels: 3 } })
    .composite([{ input: overlay, top: 0, left: 0 }])
    .jpeg({ quality: 82 })
    .toBuffer();
}

/** Same picture, different bytes: SHA-256 stops matching while the perceptual hash still does. */
export async function reEncodePhoto(bytes: Buffer): Promise<Buffer> {
  return sharp(bytes).jpeg({ quality: 55 }).toBuffer();
}

export async function writeDemoPhoto(storageKey: string, bytes: Buffer): Promise<void> {
  await writeEvidenceFile(storageKey, bytes);
}

function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

function clampByte(value: number): number {
  return Math.max(0, Math.min(255, value));
}

function formatDemoDate(value: Date): string {
  return value.toISOString().slice(0, 10);
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}
