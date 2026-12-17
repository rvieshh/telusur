/**
 * Bukti perbaikan bug peta detail yang kosong saat zoom maksimum.
 *
 *   BASIS_UJI=https://telusur.hubina.net node scripts/uji-zoom-peta-detail.mjs
 *
 * Yang dibuktikan BUKAN "peta terlihat": melainkan bahwa Leaflet tidak pernah
 * lagi meminta tingkat zoom yang tidak didukung rute ubin sendiri
 * (`/api/map-tiles` hanya melayani z=10..17; z=18 ke atas dijawab HTTP 400).
 * Karena itu setiap respons ubin direkam dan diperiksa statusnya.
 */
import { mkdirSync } from "node:fs";
import { BASIS, muatChromium } from "./uji-alat.mjs";

const CHROME = process.env.CHROME_PATH ?? "/root/.cache/ms-playwright/chromium-1234/chrome-linux64/chrome";
const KELUARAN = "/tmp/review-09-detail";
mkdirSync(KELUARAN, { recursive: true });
const SLUG = process.env.SLUG_UJI ?? "peningkatan-jalan-akses-canggu-shortcut";

const chromium = await muatChromium();
const peramban = await chromium.launch({ executablePath: CHROME, args: ["--no-sandbox"] });
let gagal = 0;
const periksa = (syarat, pesan) => {
  console.log(`  ${syarat ? "✓" : "✗"} ${pesan}`);
  if (!syarat) gagal += 1;
};

/** Tingkat zoom yang sedang ditampilkan, dibaca dari src ubin di DOM. */
const zoomDariDom = (halaman) =>
  halaman.evaluate(() => {
    let z = 0;
    for (const img of document.querySelectorAll(".proyek-map-canvas img.leaflet-tile")) {
      const m = /\/map-tiles\/(\d+)\//.exec(img.getAttribute("src") ?? "");
      if (m !== null) z = Math.max(z, Number(m[1]));
    }
    return z;
  });

const ukurPeta = (halaman) =>
  halaman.evaluate(() => {
    const gambar = [...document.querySelectorAll(".proyek-map-canvas img.leaflet-tile")];
    const termuat = gambar.filter((g) => g.naturalWidth > 0);
    const kanvas = document.querySelector(".proyek-map-canvas");
    const penanda = document.querySelector(".proyek-map-canvas .leaflet-interactive");
    const k = kanvas === null ? null : kanvas.getBoundingClientRect();
    const p = penanda === null || penanda === undefined ? null : penanda.getBoundingClientRect();
    return {
      ubinDiminta: gambar.length,
      ubinTermuat: termuat.length,
      penandaTerlihat: p !== null && k !== null && p.width > 0 && p.top >= k.top - 1 && p.bottom <= k.bottom + 1,
      tinggiKanvas: k === null ? null : Math.round(k.height),
    };
  });

/**
 * Tingkat zoom dibaca dari URL ubin TERAKHIR yang dimuat — bukan dari transform
 * pane, karena transform itu menunjukkan posisi, bukan tingkat zoom.
 */
const zoomSaatIni = (daftar) => {
  let z = 0;
  for (const u of daftar) {
    const m = /\/map-tiles\/(\d+)\//.exec(u.url);
    if (m !== null) z = Math.max(z, Number(m[1]));
  }
  return z;
};

try {
  for (const tema of ["dark", "light"]) {
    const konteks = await peramban.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: tema });
    const halaman = await konteks.newPage();
    const ubin = [];
    halaman.on("response", (r) => {
      if (r.url().includes("/api/map-tiles/")) ubin.push({ url: r.url(), status: r.status() });
    });
    const galatKonsol = [];
    halaman.on("console", (m) => m.type() === "error" && galatKonsol.push(m.text().slice(0, 100)));
    halaman.on("pageerror", (e) => galatKonsol.push(String(e).slice(0, 100)));

    await halaman.goto(`${BASIS}/proyek/${SLUG}`, { waitUntil: "domcontentloaded" });
    await halaman.waitForSelector(".proyek-map-canvas .leaflet-tile", { timeout: 30_000 });
    await halaman.locator(".proyek-map-canvas").scrollIntoViewIfNeeded();
    await halaman.waitForTimeout(2000);

    console.log(`\n[${tema}]`);
    const awal = await ukurPeta(halaman);
    periksa(awal.ubinTermuat > 0, `ubin tampil di zoom awal (${awal.ubinTermuat}/${awal.ubinDiminta} ubin)`);

    // Klik tombol zoom-in jauh lebih banyak daripada rentang zoom: setelah
    // batas atas tercapai, klik tambahan tidak boleh meminta ubin z>17.
    const tombolZoom = halaman.locator(".proyek-map-canvas .leaflet-control-zoom-in");
    for (let i = 0; i < 12; i += 1) {
      await tombolZoom.click({ force: true });
      await halaman.waitForTimeout(120);
    }
    await halaman.waitForTimeout(2000);

    const maks = await ukurPeta(halaman);
    const zoomTerakhir = zoomSaatIni(ubin);
    const statusBuruk = ubin.filter((u) => u.status >= 400);
    const zoomDiminta = [...new Set(ubin.map((u) => Number(/\/map-tiles\/(\d+)\//.exec(u.url)?.[1] ?? 0)))].sort((a, b) => a - b);

    periksa(
      maks.ubinDiminta > 0 && maks.ubinTermuat === maks.ubinDiminta,
      `ZOOM MAKSIMUM: SEMUA ubin benar-benar terpasang (${maks.ubinTermuat}/${maks.ubinDiminta})`,
    );
    periksa(maks.penandaTerlihat, "penanda proyek tetap terlihat dan berada di dalam kanvas");
    periksa(statusBuruk.length === 0, `tidak ada permintaan ubin yang gagal${statusBuruk.length > 0 ? ` (${statusBuruk[0].status} pada ${statusBuruk[0].url.slice(-40)})` : ""}`);
    periksa(Math.max(...zoomDiminta, 0) <= 17, `zoom ubin tertinggi yang diminta: z=${Math.max(...zoomDiminta, 0)} (batas dukung 17)`);
    console.log(`  · zoom yang diminta: ${zoomDiminta.join(", ")} · total ${ubin.length} permintaan ubin`);
    await halaman.screenshot({ path: `${KELUARAN}/peta-zoom-maks_${tema}.png` });

    // Zoom keluar lagi, lalu periksa ubinnya kembali normal.
    const tombolKeluar = halaman.locator(".proyek-map-canvas .leaflet-control-zoom-out");
    for (let i = 0; i < 5; i += 1) {
      await tombolKeluar.click({ force: true });
      await halaman.waitForTimeout(120);
    }
    await halaman.waitForTimeout(1200);
    const keluar = await ukurPeta(halaman);
    periksa(keluar.ubinTermuat > 0, `setelah zoom keluar, ubin tetap tampil (${keluar.ubinTermuat} ubin)`);
    // Dibaca dari src ubin yang benar-benar terpasang, bukan dari permintaan
    // jaringan: saat zoom keluar, ubin tingkat sebelumnya sudah ada di cache
    // sehingga tidak memicu permintaan baru.
    const zDomKeluar = await zoomDariDom(halaman);
    periksa(zDomKeluar < zoomTerakhir, `zoom keluar benar-benar menurunkan tingkat ubin (${zoomTerakhir} → ${zDomKeluar})`);

    // Ganti tema saat berada di zoom maksimum.
    for (let i = 0; i < 12; i += 1) await tombolZoom.click({ force: true });
    await halaman.waitForTimeout(1500);
    await halaman.locator(".theme-toggle").first().click({ force: true });
    await halaman.waitForTimeout(1800);
    const pascaTema = await ukurPeta(halaman);
    periksa(pascaTema.ubinTermuat > 0, `setelah ganti tema di zoom maksimum, ubin tetap tampil (${pascaTema.ubinTermuat} ubin)`);
    periksa(galatKonsol.length === 0, `tanpa galat konsol${galatKonsol.length > 0 ? ": " + galatKonsol[0] : ""}`);

    await konteks.close();
  }

  // Pindah ke proyek lain: konfigurasi zoom harus tetap benar.
  const konteks = await peramban.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: "dark" });
  const halaman = await konteks.newPage();
  const ubin2 = [];
  halaman.on("response", (r) => {
    if (r.url().includes("/api/map-tiles/")) ubin2.push(r.status());
  });
  await halaman.goto(`${BASIS}/proyek/pembangunan-talud-tukad-badung`, { waitUntil: "domcontentloaded" });
  await halaman.waitForSelector(".proyek-map-canvas .leaflet-tile", { timeout: 30_000 });
  await halaman.locator(".proyek-map-canvas").scrollIntoViewIfNeeded();
  await halaman.waitForTimeout(1500);
  for (let i = 0; i < 12; i += 1) await halaman.locator(".leaflet-control-zoom-in").click({ force: true });
  await halaman.waitForTimeout(2000);
  const lain = await ukurPeta(halaman);
  console.log("\n[proyek lain]");
  periksa(lain.ubinTermuat > 0, `proyek lain: ubin tampil di zoom maksimum (${lain.ubinTermuat} ubin)`);
  periksa(ubin2.every((s) => s < 400), "proyek lain: tidak ada permintaan ubin yang gagal");
  await konteks.close();
} finally {
  await peramban.close();
}

console.log(`\nRingkasan: ${gagal === 0 ? "SEMUA LULUS ✓" : gagal + " PEMERIKSAAN GAGAL ✗"} · tangkapan layar di ${KELUARAN}`);
if (gagal > 0) process.exitCode = 1;
