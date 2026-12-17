/**
 * Uji regresi tata letak halaman detail proyek.
 *
 *   BASIS_UJI=https://telusur.hubina.net node scripts/uji-regresi-layout-detail.mjs
 *
 * Latar belakang: satu aturan wadah bersama (.proyek-header, .proyek-isi,
 * .proyek-ajakan) pernah terhapus tidak sengaja, sehingga seluruh isi halaman
 * kehilangan batas lebar, jarak tepi, dan penengahan — konten menempel ke tepi
 * viewport. Uji ini mengunci nilainya supaya regresi sejenis langsung ketahuan,
 * dan memastikan lightbox tidak mengubah tata letak halaman di sekitarnya.
 */
import { mkdirSync } from "node:fs";
import { BASIS, muatChromium } from "./uji-alat.mjs";

const CHROME = process.env.CHROME_PATH ?? "/root/.cache/ms-playwright/chromium-1234/chrome-linux64/chrome";
const KELUARAN = "/tmp/review-09-detail";
mkdirSync(KELUARAN, { recursive: true });
const SLUG = process.env.SLUG_UJI ?? "peningkatan-jalan-akses-canggu-shortcut";

/**
 * Jarak tepi yang diharapkan per lebar, dibaca dari token tata letak yang
 * memang dipakai aplikasi: `--layout-gutter` bernilai 96px, lalu 32px pada
 * lebar <= 1024px, dan 20px pada lebar <= 700px.
 */
const GUTTER = { 1440: 96, 1024: 32, 768: 32, 390: 20 };

const chromium = await muatChromium();
const peramban = await chromium.launch({ executablePath: CHROME, args: ["--no-sandbox"] });
let gagal = 0;
const periksa = (syarat, pesan) => {
  console.log(`  ${syarat ? "✓" : "✗"} ${pesan}`);
  if (!syarat) gagal += 1;
};

const ukurKontainer = (halaman) =>
  halaman.evaluate(() => {
    const ambil = (sel) => {
      const e = document.querySelector(sel);
      if (e === null) return null;
      const r = e.getBoundingClientRect();
      const g = getComputedStyle(e);
      return {
        kiri: Math.round(r.left),
        kanan: Math.round(r.right),
        lebar: Math.round(r.width),
        pad: parseFloat(g.paddingLeft),
        maxW: g.maxWidth,
        tengah: Math.abs(r.left - (window.innerWidth - r.right)) <= 1,
      };
    };
    return {
      viewport: window.innerWidth,
      header: ambil(".proyek-header"),
      isi: ambil(".proyek-isi"),
      ajakan: ambil(".proyek-ajakan"),
      remah: ambil(".proyek-remah"),
      judulHalaman: ambil(".proyek-header h1"),
      judulAjakan: (() => {
        const h = document.querySelector(".proyek-ajakan h2");
        return h === null ? null : { ukuran: getComputedStyle(h).fontSize, bobot: getComputedStyle(h).fontWeight };
      })(),
      galeri: ambil(".bukti-grid"),
      peta: ambil(".proyek-map-canvas"),
      scrollY: window.scrollY,
      docWidth: document.documentElement.scrollWidth,
    };
  });

try {
  for (const [lebar, tema] of [
    [1440, "dark"],
    [1440, "light"],
    [1024, "dark"],
    [768, "light"],
    [390, "dark"],
    [390, "light"],
  ]) {
    const konteks = await peramban.newContext({ viewport: { width: lebar, height: 900 }, colorScheme: tema });
    const halaman = await konteks.newPage();
    const galatKonsol = [];
    halaman.on("console", (m) => m.type() === "error" && galatKonsol.push(m.text().slice(0, 90)));
    halaman.on("pageerror", (e) => galatKonsol.push(String(e).slice(0, 90)));

    await halaman.goto(`${BASIS}/proyek/${SLUG}`, { waitUntil: "domcontentloaded" });
    await halaman.waitForSelector(".proyek-header h1", { timeout: 30_000 });
    await halaman.waitForTimeout(1200);
    const u = await ukurKontainer(halaman);

    console.log(`\n[${lebar}px ${tema}]`);
    periksa(u.docWidth <= u.viewport + 1, `tanpa luapan halaman (docWidth ${u.docWidth} vs ${u.viewport})`);
    for (const nama of ["header", "isi", "ajakan"]) {
      const k = u[nama];
      periksa(k !== null, `${nama} ada`);
      if (k !== null) {
        periksa(k.pad === GUTTER[lebar], `${nama}: jarak tepi ${k.pad}px (harap ${GUTTER[lebar]}px)`);
        periksa(k.maxW === "1920px", `${nama}: batas lebar ${k.maxW}`);
        periksa(k.tengah, `${nama}: wadah terentang penuh dan seimbang (kiri ${k.kiri} / kanan ${u.viewport - k.kanan})`);
      }
    }
    // Ketiga bagian harus berbagi batas isi yang sama (setelah jarak tepi).
    if (u.header !== null && u.isi !== null && u.ajakan !== null) {
      periksa(
        u.header.pad === u.isi.pad && u.isi.pad === u.ajakan.pad,
        "kepala, isi, dan ajakan memakai jarak tepi yang sama",
      );
      periksa(
        u.header.kanan - u.header.pad === u.isi.kanan - u.isi.pad,
        "batas kanan isi sejajar dengan kepala",
      );
    }
    if (u.remah !== null && u.header !== null) {
      periksa(u.remah.kiri === u.header.pad, `remah sejajar dengan batas isi (remah kiri ${u.remah.kiri}, jarak tepi ${u.header.pad})`);
    }
    periksa(u.judulHalaman !== null, "judul proyek (hero) ada");
    periksa(u.judulAjakan !== null && u.judulAjakan.bobot === "600", `bobot judul bagian ajakan ${u.judulAjakan?.bobot} (600 = bobot alami)`);
    periksa(galatKonsol.length === 0, `tanpa galat konsol${galatKonsol.length > 0 ? ": " + galatKonsol[0] : ""}`);
    console.log(`  · peta ${u.peta === null ? "-" : u.peta.lebar + "px"} · galeri ${u.galeri === null ? "-" : u.galeri.lebar + "px"} · judul ajakan ${u.judulAjakan?.ukuran}`);

    await halaman.evaluate(() => window.scrollTo(0, 0));
    await halaman.waitForTimeout(300);
    await halaman.screenshot({ path: `${KELUARAN}/pulih_${lebar}_${tema}.png` });
    await halaman.screenshot({ path: `${KELUARAN}/pulih-penuh_${lebar}_${tema}.png`, fullPage: true });

    // Isolasi: membuka dan menutup lightbox tidak boleh mengubah tata letak,
    // jarak tepi, maupun posisi gulir halaman.
    const sebelum = await halaman.evaluate(() => ({
      lebar: Math.round(document.querySelector(".proyek-isi").getBoundingClientRect().width),
      pad: parseFloat(getComputedStyle(document.querySelector(".proyek-isi")).paddingLeft),
      docWidth: document.documentElement.scrollWidth,
    }));
    await halaman.locator(".bukti-item").first().scrollIntoViewIfNeeded();
    await halaman.waitForTimeout(400);
    const scrollSebelum = await halaman.evaluate(() => window.scrollY);
    await halaman.locator(".bukti-item").first().click();
    await halaman.waitForSelector(".bukti-lightbox[open]", { timeout: 10_000 });
    await halaman.waitForTimeout(600);
    const saatTerbuka = await halaman.evaluate(() => ({
      lebar: Math.round(document.querySelector(".proyek-isi").getBoundingClientRect().width),
      pad: parseFloat(getComputedStyle(document.querySelector(".proyek-isi")).paddingLeft),
      docWidth: document.documentElement.scrollWidth,
    }));
    await halaman.keyboard.press("Escape");
    await halaman.waitForTimeout(500);
    const sesudah = await halaman.evaluate(() => ({
      lebar: Math.round(document.querySelector(".proyek-isi").getBoundingClientRect().width),
      pad: parseFloat(getComputedStyle(document.querySelector(".proyek-isi")).paddingLeft),
      docWidth: document.documentElement.scrollWidth,
      scrollY: window.scrollY,
    }));
    periksa(
      sebelum.lebar === saatTerbuka.lebar && sebelum.pad === saatTerbuka.pad && sebelum.docWidth === saatTerbuka.docWidth,
      `lightbox tidak mengubah lebar/jarak tepi halaman (${sebelum.lebar}px pad ${sebelum.pad} → ${saatTerbuka.lebar}px pad ${saatTerbuka.pad})`,
    );
    periksa(
      sebelum.lebar === sesudah.lebar && sebelum.pad === sesudah.pad,
      "setelah lightbox ditutup, lebar dan jarak tepi tetap sama",
    );
    periksa(Math.abs(scrollSebelum - sesudah.scrollY) <= 2, `posisi gulir halaman dipertahankan (${scrollSebelum} → ${sesudah.scrollY})`);

    await konteks.close();
  }

  // Tautan pemberitahuan harus menuju halaman metodologi, bukan fragmen mati.
  const konteks = await peramban.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: "dark" });
  const halaman = await konteks.newPage();
  await halaman.goto(`${BASIS}/proyek/${SLUG}`, { waitUntil: "domcontentloaded" });
  await halaman.waitForSelector(".announcement", { timeout: 20_000 });
  const tautan = await halaman.evaluate(() => {
    const a = document.querySelector(".announcement a");
    return { href: a?.getAttribute("href") ?? null, teks: a?.textContent?.trim() ?? null };
  });
  console.log("\n[tautan pemberitahuan]");
  periksa(tautan.href === "/metodologi", `tautan "Pelajari metodologi" menuju halaman nyata (${tautan.href})`);
  await halaman.click(".announcement a");
  await halaman.waitForTimeout(1500);
  const pindah = await halaman.evaluate(() => ({ url: location.pathname, adaJudul: document.body.textContent?.includes("Metodologi") ?? false }));
  periksa(pindah.url === "/metodologi", `benar-benar berpindah ke ${pindah.url}`);
  periksa(pindah.adaJudul, "halaman metodologi termuat");
  await konteks.close();
} finally {
  await peramban.close();
}

console.log(`\nRingkasan: ${gagal === 0 ? "SEMUA LULUS ✓" : gagal + " PEMERIKSAAN GAGAL ✗"} · tangkapan layar di ${KELUARAN}`);
if (gagal > 0) process.exitCode = 1;
