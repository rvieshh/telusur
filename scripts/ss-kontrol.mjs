/**
 * Tangkapan layar penyempurnaan kontrol formulir.
 *
 *   LABEL=sesudah BASIS_UJI=https://telusur.hubina.net node scripts/ss-kontrol.mjs
 *
 * Merekam keadaan yang benar-benar dipersoalkan: kotak cari proyek dengan
 * ikonnya, daftar hasil yang terbuka (termasuk nama panjang), kartu proyek
 * terpilih, komposer asisten (kosong + berisi banyak baris), kotak cari
 * penjelajah proyek, dan isian halaman masuk admin — semuanya di dua tema.
 */
import { mkdirSync } from "node:fs";
import { BASIS, muatChromium } from "./uji-alat.mjs";

const CHROME = process.env.CHROME_PATH ?? "/root/.cache/ms-playwright/chromium-1234/chrome-linux64/chrome";
const LABEL = process.env.LABEL ?? "sesudah";
const KELUARAN = "/tmp/review-kontrol";
mkdirSync(KELUARAN, { recursive: true });

const chromium = await muatChromium();
const peramban = await chromium.launch({ executablePath: CHROME, args: ["--no-sandbox"] });

try {
  for (const tema of ["dark", "light"]) {
    // ── Halaman lapor: kotak cari, daftar hasil, kartu terpilih ──────────────
    for (const [lebar, namaLebar] of [
      [1440, "desktop"],
      [390, "ponsel"],
    ]) {
      const konteks = await peramban.newContext({
        viewport: { width: lebar, height: 900 },
        colorScheme: tema,
        hasTouch: lebar < 700,
      });
      const halaman = await konteks.newPage();
      await halaman.goto(`${BASIS}/lapor`, { waitUntil: "domcontentloaded" });
      await halaman.waitForSelector(".lapor-cari", { timeout: 30_000 });
      await halaman.waitForTimeout(1800);

      // Kotak cari + daftar hasil terbuka (nama proyek Bali memang panjang).
      await halaman.locator(".lapor-cari input").click();
      await halaman.waitForTimeout(500);
      await halaman.locator(".lapor-cari input").type("jalan", { delay: 30 });
      await halaman.waitForTimeout(1100);
      await halaman.locator(".lapor-hasil-wadah").screenshot({ path: `${KELUARAN}/${LABEL}_hasil_${namaLebar}_${tema}.png` });
      await halaman.locator(".lapor-pemilih").screenshot({ path: `${KELUARAN}/${LABEL}_cari_${namaLebar}_${tema}.png` });

      // Sorot baris ketiga dengan panah, lalu pilih lewat Enter.
      await halaman.keyboard.press("ArrowDown");
      await halaman.keyboard.press("ArrowDown");
      await halaman.waitForTimeout(400);
      await halaman.keyboard.press("Enter");
      await halaman.waitForTimeout(1200);
      await halaman.locator(".lapor-proyek-terpilih").screenshot({ path: `${KELUARAN}/${LABEL}_terpilih_${namaLebar}_${tema}.png` });
      console.log(`  [lapor ${namaLebar} ${tema}] kartu terpilih direkam · nama: ${(await halaman.locator(".lapor-proyek-nama").textContent())?.slice(0, 46)}`);
      await konteks.close();
    }

    // ── Komposer asisten ────────────────────────────────────────────────────
    const konteks = await peramban.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: tema });
    const halaman = await konteks.newPage();
    await halaman.goto(BASIS, { waitUntil: "domcontentloaded" });
    await halaman.waitForTimeout(2200);
    await halaman.locator(".asisten-pemicu").click();
    await halaman.waitForSelector(".asisten-kotak", { timeout: 20_000 });
    await halaman.waitForTimeout(900);
    await halaman.locator(".asisten-kotak").screenshot({ path: `${KELUARAN}/${LABEL}_komposer-kosong_${tema}.png` });
    await halaman.locator(".asisten-kotak textarea").fill("Proyek mana yang selisihnya paling besar di Bali?");
    await halaman.waitForTimeout(500);
    await halaman.locator(".asisten-kotak").screenshot({ path: `${KELUARAN}/${LABEL}_komposer-pendek_${tema}.png` });
    await halaman.locator(".asisten-kotak textarea").fill(
      "Bandingkan progress resmi dan estimasi warga untuk proyek di Kecamatan Kuta Utara.\nJelaskan juga apa arti status waspada.\nLalu sebutkan proyek mana saja yang perlu perhatian.",
    );
    await halaman.waitForTimeout(700);
    await halaman.locator(".asisten-kotak").screenshot({ path: `${KELUARAN}/${LABEL}_komposer-panjang_${tema}.png` });
    const ukur = await halaman.evaluate(() => {
      const t = document.querySelector(".asisten-kotak textarea");
      const b = document.querySelector(".asisten-kirim");
      const g = getComputedStyle(t);
      const gb = getComputedStyle(b);
      const rt = t.getBoundingClientRect();
      const rb = b.getBoundingClientRect();
      const wadah = document.querySelector(".asisten-kotak").getBoundingClientRect();
      return {
        tinggiTextarea: Math.round(rt.height),
        garisTextarea: g.borderTopWidth,
        garisTombol: gb.borderTopWidth,
        latarTombol: gb.backgroundColor,
        tombolDiDalam: rb.bottom <= wadah.bottom + 1 && rb.right <= wadah.right + 1,
        tombolRataBawah: Math.round(wadah.bottom - rb.bottom),
      };
    });
    console.log(`  [komposer ${tema}] tinggi=${ukur.tinggiTextarea}px garisTextarea=${ukur.garisTextarea} garisTombol=${ukur.garisTombol} tombolDiDalam=${ukur.tombolDiDalam} jarakBawah=${ukur.tombolRataBawah}px latarTombol=${ukur.latarTombol}`);
    await konteks.close();

    // ── Penjelajah proyek + halaman masuk admin ────────────────────────────
    const konteks2 = await peramban.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: tema });
    const h2 = await konteks2.newPage();
    await h2.goto(`${BASIS}/proyek`, { waitUntil: "domcontentloaded" });
    await h2.waitForTimeout(4000);
    const bilah = h2.locator(".filter-toolbar, .proyek-bilah, form").first();
    if ((await bilah.count()) > 0) {
      await bilah.screenshot({ path: `${KELUARAN}/${LABEL}_saring-proyek_${tema}.png` }).catch(() => {});
      console.log(`  [penjelajah ${tema}] bilah saring direkam`);
    } else {
      console.log(`  [penjelajah ${tema}] bilah saring tidak ditemukan — dilewati`);
    }

    await h2.goto(`${BASIS}/admin/login`, { waitUntil: "domcontentloaded" });
    await h2.waitForTimeout(1500);
    const masuk = h2.locator(".admin-masuk");
    if ((await masuk.count()) > 0) {
      await masuk.screenshot({ path: `${KELUARAN}/${LABEL}_masuk-admin_${tema}.png` });
    }
    await konteks2.close();
  }
} finally {
  await peramban.close();
}
console.log(`  tersimpan di ${KELUARAN} (awalan ${LABEL}_)`);
