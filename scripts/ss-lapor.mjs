/**
 * Perekam tangkapan layar halaman lapor.
 *
 *   LABEL=sebelum BASIS_UJI=https://telusur.hubina.net node scripts/ss-lapor.mjs
 *
 * Menyimpan banyak keadaan halaman lapor (formulir kosong, proyek terpilih,
 * daftar pilihan proyek, kolom foto, cuplikan peta, dan ringkasan di ponsel)
 * pada empat lebar dan dua tema. Semua tangkapan masuk ke
 * /tmp/review-lapor/<LABEL>_<keadaan>_<lebar>_<tema>.png
 */
import { mkdirSync } from "node:fs";
import { BASIS, muatChromium } from "./uji-alat.mjs";

const CHROME = process.env.CHROME_PATH ?? "/root/.cache/ms-playwright/chromium-1234/chrome-linux64/chrome";
const LABEL = process.env.LABEL ?? "sebelum";
const KELUARAN = "/tmp/review-lapor";
mkdirSync(KELUARAN, { recursive: true });
const SLUG = process.env.SLUG_UJI ?? "peningkatan-jalan-akses-canggu-shortcut";

const chromium = await muatChromium();
const peramban = await chromium.launch({ executablePath: CHROME, args: ["--no-sandbox"] });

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
      viewport: { width: lebar, height: 900 },
      colorScheme: tema,
      hasTouch: lebar < 700,
    });
    const halaman = await konteks.newPage();
    const simpan = (keadaan, penuh = false) =>
      halaman.screenshot({ path: `${KELUARAN}/${LABEL}_${keadaan}_${lebar}_${tema}.png`, fullPage: penuh });

    // 1. Formulir kosong tanpa proyek terpilih.
    await halaman.goto(`${BASIS}/lapor`, { waitUntil: "domcontentloaded" });
    await halaman.waitForTimeout(2500);
    await simpan("kosong-atas");
    await simpan("kosong-penuh", true);

    // 2. Proyek terpilih lewat URL.
    await halaman.goto(`${BASIS}/lapor?proyek=${SLUG}`, { waitUntil: "domcontentloaded" });
    await halaman.waitForTimeout(2500);
    await simpan("terpilih-atas");
    await simpan("terpilih-penuh", true);

    // 3. Daftar pilihan proyek (kalau ada kendali pencarian).
    const pemilih = halaman.locator(".lapor-cari, [role='combobox'], input[type='search']").first();
    if ((await pemilih.count()) > 0) {
      try {
        await pemilih.click({ timeout: 3000 });
        await pemilih.type("jalan", { delay: 40 });
        await halaman.waitForTimeout(1200);
        await simpan("pemilih-proyek");
        await halaman.keyboard.press("Escape");
      } catch {}
    }

    // 4. Area unggah foto.
    const foto = halaman.locator(".lapor-foto, .lapor-bukti, input[type='file']").first();
    if ((await foto.count()) > 0) {
      await halaman.locator("text=Bukti").first().scrollIntoViewIfNeeded().catch(() => {});
      await halaman.waitForTimeout(600);
      await simpan("kolom-foto");
    }

    // 5. Bagian bawah: lokasi, progres, pernyataan, kirim.
    await halaman.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await halaman.waitForTimeout(900);
    await simpan("bawah");

    const angka = await halaman.evaluate(() => ({
      luasHalaman: document.documentElement.scrollWidth,
      tinggiHalaman: document.documentElement.scrollHeight,
      overflow: document.documentElement.scrollWidth > window.innerWidth + 1,
      wadah: (() => {
        const w = document.querySelector(".lapor-isi, .lapor, main .layout, main > div");
        if (w === null) return null;
        const g = getComputedStyle(w);
        return { lebar: Math.round(w.getBoundingClientRect().width), pad: g.paddingLeft };
      })(),
    }));
    console.log(`  [${lebar} ${tema}] tinggi=${angka.tinggiHalaman}px overflow=${angka.overflow} wadah=${JSON.stringify(angka.wadah)}`);
    await konteks.close();
  }
} finally {
  await peramban.close();
}
console.log(`  tersimpan di ${KELUARAN} (awalan ${LABEL}_)`);
