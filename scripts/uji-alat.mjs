/**
 * Alat bantu untuk uji peramban Telusur.
 *
 * Berisi hal-hal yang dipakai beberapa skrip uji sekaligus: memuat playwright,
 * mencatat hasil lulus/gagal, dan masuk sebagai administrator.
 */
import { randomBytes } from "node:crypto";

export async function muatChromium() {
  const kandidat = [
    process.env.PLAYWRIGHT_CORE,
    "playwright-core",
    "/root/.hermes/tools/node-26.7.0-linux-x64/lib/node_modules/camofox-browser/node_modules/playwright-core/index.js",
  ].filter((k) => typeof k === "string" && k !== "");
  for (const satu of kandidat) {
    try {
      const modul = await import(satu);
      return modul.chromium ?? modul.default?.chromium;
    } catch {
      // coba berikutnya
    }
  }
  throw new Error("playwright-core tidak ditemukan. Setel PLAYWRIGHT_CORE.");
}

export function buatPencatat() {
  const keadaan = { lulus: 0, gagal: 0, daftar: [] };
  const periksa = (nama, syarat, keterangan = "") => {
    if (syarat) {
      keadaan.lulus += 1;
      console.log(`  ✓ ${nama}`);
    } else {
      keadaan.gagal += 1;
      keadaan.daftar.push(nama);
      console.log(`  ✗ ${nama}${keterangan === "" ? "" : ` — ${keterangan}`}`);
    }
  };
  const ringkas = () => {
    console.log(`\nRingkasan: ${keadaan.lulus} lulus, ${keadaan.gagal} gagal`);
    if (keadaan.gagal > 0) {
      console.log(`Yang gagal: ${keadaan.daftar.join("; ")}`);
      process.exitCode = 1;
    }
  };
  return { periksa, ringkas };
}

export const BASIS = process.env.BASIS_UJI ?? "https://telusur.hubina.net";
export const EMAIL = process.env.UJI_ADMIN_EMAIL ?? "uji-fase06@telusur.local";
export const SANDI = process.env.UJI_ADMIN_SANDI ?? `uji-${randomBytes(12).toString("hex")}`;
export const CHROME = process.env.CHROME_PATH ?? "/root/.cache/ms-playwright/chromium-1234/chrome-linux64/chrome";

/** Buka halaman masuk dan kirim kredensial; mengembalikan apakah berhasil. */
export async function masuk(halaman, basis = BASIS, email = EMAIL, sandi = SANDI) {
  await halaman.goto(`${basis}/admin/login`, { waitUntil: "domcontentloaded" });
  await halaman.fill('input[name="email"]', email);
  await halaman.fill('input[name="sandi"]', sandi);
  await Promise.all([
    halaman.waitForURL(/\/admin$/, { timeout: 25000 }).catch(() => {}),
    halaman.click('button[type="submit"]'),
  ]);
  await halaman.waitForTimeout(500);
  return /\/admin$/.test(halaman.url());
}

/** Membuat konteks peramban baru dengan tema yang diminta. */
export async function konteksBaru(peramban, warna = "dark") {
  return peramban.newContext({ colorScheme: warna, ignoreHTTPSErrors: false });
}
