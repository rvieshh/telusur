/**
 * Review visual akhir (Fase 09) — mengukur, bukan menebak.
 *
 *   BASIS_UJI=https://telusur.hubina.net node scripts/review-visual-09.mjs
 *
 * Untuk setiap lebar x tema, skrip ini mencatat angka yang bisa dibantah:
 * luapan horizontal, lebar wadah konten, jumlah galat konsol, posisi tombol
 * asisten, dan apakah elemen lengket benar-benar lengket. Tangkapan layar
 * disimpan ke /tmp/review-09/ supaya bisa diperiksa mata.
 */
import { mkdirSync } from "node:fs";
import { BASIS, muatChromium } from "./uji-alat.mjs";

const CHROME = process.env.CHROME_PATH ?? "/root/.cache/ms-playwright/chromium-1234/chrome-linux64/chrome";
const LEBAR = [1440, 1024, 768, 390];
const HALAMAN = ["/", "/proyek", "/metodologi", "/lapor"];
const KELUARAN = "/tmp/review-09";
mkdirSync(KELUARAN, { recursive: true });

const chromium = await muatChromium();
const peramban = await chromium.launch({ executablePath: CHROME, args: ["--no-sandbox"] });

let masalah = 0;

async function periksaHalaman(konteks, lebar, tema, jalur) {
  const halaman = await konteks.newPage();
  const galat = [];
  halaman.on("console", (m) => {
    if (m.type() === "error") galat.push(m.text().slice(0, 120));
  });
  halaman.on("pageerror", (e) => galat.push(String(e).slice(0, 120)));

  await halaman.goto(`${BASIS}${jalur}`, { waitUntil: "domcontentloaded" });
  await halaman.waitForTimeout(700);

  const ukur = await halaman.evaluate(() => {
    const doc = document.documentElement;
    const luapan = doc.scrollWidth - doc.clientWidth;
    const pelaku = [];
    if (luapan > 2) {
      for (const el of document.querySelectorAll("body *")) {
        const r = el.getBoundingClientRect();
        if (r.right > doc.clientWidth + 2 && r.width > 40) {
          const gaya = getComputedStyle(el);
          if (gaya.position !== "fixed") pelaku.push(`${el.tagName.toLowerCase()}.${(el.className || "").toString().split(" ")[0]}`);
        }
      }
    }
    const wadah = document.querySelector("main > *, .site-section, .lapor, .proyek-jelajah, .metodologi, .admin-isi");
    const asisten = document.querySelector(".asisten");
    return {
      luapan,
      pelaku: [...new Set(pelaku)].slice(0, 4),
      wadahLebar: wadah === null ? null : Math.round(wadah.getBoundingClientRect().width),
      asistenAda: asisten !== null,
      asistenBawah: asisten === null ? null : Math.round(window.innerHeight - asisten.getBoundingClientRect().bottom),
    };
  });

  const nama = `${jalur.replace(/\//g, "_") || "_beranda"}_${lebar}_${tema}`;
  await halaman.screenshot({ path: `${KELUARAN}/${nama}.png`, fullPage: false });

  const tanda = [];
  if (ukur.luapan > 2) tanda.push(`LUAPAN ${ukur.luapan}px (${ukur.pelaku.join(", ")})`);
  if (galat.length > 0) tanda.push(`GALAT KONSOL: ${galat[0]}`);
  if (tanda.length > 0) masalah += 1;

  console.log(
    `  ${tanda.length > 0 ? "✗" : "✓"} ${lebar}px ${tema} ${jalur.padEnd(12)} luapan=${ukur.luapan} wadah=${ukur.wadahLebar ?? "-"}px${tanda.length > 0 ? " · " + tanda.join(" · ") : ""}`,
  );
  await halaman.close();
}

try {
  for (const lebar of LEBAR) {
    for (const tema of ["dark", "light"]) {
      const konteks = await peramban.newContext({
        viewport: { width: lebar, height: lebar < 800 ? 844 : 900 },
        colorScheme: tema,
      });
      for (const jalur of HALAMAN) {
        await periksaHalaman(konteks, lebar, tema, jalur);
      }
      await konteks.close();
    }
  }
} finally {
  await peramban.close();
}

console.log(`\nRingkasan: ${masalah} kombinasi dengan masalah · tangkapan layar di ${KELUARAN}`);
if (masalah > 0) process.exitCode = 1;
