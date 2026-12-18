/**
 * Perekam tangkapan layar dasbor admin.
 *
 *   LABEL=sebelum BASIS_UJI=https://telusur.hubina.net node scripts/ss-admin.mjs
 *
 * Memakai sesi admin sementara yang disisipkan lewat basis data (token dibaca
 * dari berkas 600, tidak pernah dicetak dan tidak pernah ditulis di repo).
 * Sesi itu dibuat khusus untuk pengujian dan dihapus lagi sesudahnya.
 *
 * Rekaman disimpan di /tmp/review-admin/<LABEL>_<bagian>_<lebar>_<tema>.png
 */
import { mkdirSync, readFileSync } from "node:fs";
import { BASIS, muatChromium } from "./uji-alat.mjs";

const CHROME = process.env.CHROME_PATH ?? "/root/.cache/ms-playwright/chromium-1234/chrome-linux64/chrome";
const LABEL = process.env.LABEL ?? "sebelum";
const BERKAS_SESI = "/root/.telusur-sesi-uji";
const KELUARAN = "/tmp/review-admin";
mkdirSync(KELUARAN, { recursive: true });

const token = readFileSync(BERKAS_SESI, "utf-8").split("\n")[0]?.trim() ?? "";
if (token === "") throw new Error("token sesi tidak terbaca");

/** Bagian dasbor yang direkam. */
const BAGIAN = [
  { nama: "ringkasan", rute: "/admin" },
  { nama: "proyek", rute: "/admin/proyek" },
  { nama: "proyek-baru", rute: "/admin/proyek/baru" },
  { nama: "laporan", rute: "/admin/laporan" },
  { nama: "aktivitas", rute: "/admin/aktivitas" },
];

const chromium = await muatChromium();
const peramban = await chromium.launch({ executablePath: CHROME, args: ["--no-sandbox"] });
let masalah = 0;

try {
  for (const [lebar, tema] of [
    [1440, "dark"],
    [1440, "light"],
    [1024, "dark"],
    [768, "light"],
    [390, "dark"],
    [390, "light"],
  ]) {
    const konteks = await peramban.newContext({
      viewport: { width: lebar, height: 950 },
      colorScheme: tema,
      hasTouch: lebar < 700,
    });
    await konteks.addCookies([
      { name: "telusur_admin", value: token, domain: "telusur.hubina.net", path: "/", httpOnly: true, secure: true, sameSite: "Lax" },
    ]);
    const halaman = await konteks.newPage();
    const galat = [];
    halaman.on("console", (m) => m.type() === "error" && galat.push(m.text().slice(0, 80)));
    halaman.on("pageerror", (e) => galat.push(String(e).slice(0, 80)));

    for (const { nama, rute } of BAGIAN) {
      await halaman.goto(`${BASIS}${rute}`, { waitUntil: "domcontentloaded" });
      await halaman.waitForTimeout(2400);
      const di = new URL(halaman.url()).pathname;
      if (di.startsWith("/admin/login")) {
        console.log(`  ✗ ${nama}: dipantulkan ke halaman masuk (sesi tidak diterima)`);
        masalah += 1;
        continue;
      }
      await halaman.screenshot({ path: `${KELUARAN}/${LABEL}_${nama}_${lebar}_${tema}.png`, fullPage: nama === "ringkasan" });
      const u = await halaman.evaluate(() => ({
        luapan: document.documentElement.scrollWidth > window.innerWidth + 1,
        sidebarAda: document.querySelector("aside, .admin-sidebar, nav") !== null,
        judul: document.querySelector("h1")?.textContent?.slice(0, 46) ?? "(tanpa h1)",
        tabel: document.querySelectorAll("table").length,
      }));
      console.log(
        `  [${nama} ${lebar} ${tema}] h1="${u.judul}" tabel=${u.tabel} luapan=${u.luapan ? "ADA ✗" : "tidak"}` + (galat.length > 0 ? ` galat=${galat[0]}` : ""),
      );
      if (u.luapan) masalah += 1;
    }

    // Detail laporan pertama (kalau ada) — untuk pratinjau bukti.
    await halaman.goto(`${BASIS}/admin/laporan`, { waitUntil: "domcontentloaded" });
    await halaman.waitForTimeout(2000);
    const tautan = await halaman.evaluate(() => {
      const a = [...document.querySelectorAll("a[href*='/admin/laporan/']")].find((x) => /\/admin\/laporan\/[0-9a-f-]{8,}/.test(x.getAttribute("href") ?? ""));
      return a?.getAttribute("href") ?? null;
    });
    if (tautan !== null) {
      await halaman.goto(`${BASIS}${tautan}`, { waitUntil: "domcontentloaded" });
      await halaman.waitForTimeout(2400);
      await halaman.screenshot({ path: `${KELUARAN}/${LABEL}_laporan-detail_${lebar}_${tema}.png`, fullPage: true });
      console.log(`  [laporan-detail ${lebar} ${tema}] direkam dari ${tautan.slice(0, 30)}…`);
    }

    await konteks.close();
  }
} finally {
  await peramban.close();
}
console.log(`\nRingkasan: ${masalah === 0 ? "SEMUA TERKAMERA ✓" : masalah + " MASALAH ✗"} · tersimpan di ${KELUARAN}`);
