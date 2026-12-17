/**
 * Verifikasi navigasi komponen bersama (header, footer, bar pemberitahuan).
 *
 *   BASIS_UJI=https://telusur.hubina.net node scripts/uji-navigasi-bersama.mjs
 *
 * Latar belakang: header dan footer dipasang di SEMUA halaman, tetapi beberapa
 * tautannya memakai fragmen lokal (`#peta`, `#ringkasan`, `#cara-kerja`,
 * `#metodologi`, `#batasan`, `#atas`) yang bagiannya hanya ada di beranda.
 * Di halaman lain tautan itu mati — diklik pun tidak terjadi apa pun.
 *
 * Uji ini menekan tautannya dari halaman NON-beranda (lapor dan detail proyek)
 * lalu memeriksa pathname, hash, dan apakah bagian tujuannya benar-benar
 * terlihat di layar.
 */
import { BASIS, muatChromium } from "./uji-alat.mjs";

const CHROME = process.env.CHROME_PATH ?? "/root/.cache/ms-playwright/chromium-1234/chrome-linux64/chrome";
const SLUG = process.env.SLUG_UJI ?? "peningkatan-jalan-akses-canggu-shortcut";

const chromium = await muatChromium();
const peramban = await chromium.launch({ executablePath: CHROME, args: ["--no-sandbox"] });
let gagal = 0;
const periksa = (syarat, pesan) => {
  console.log(`  ${syarat ? "✓" : "✗"} ${pesan}`);
  if (!syarat) gagal += 1;
};

/** Menekan sesuatu dari `dari`, lalu melaporkan hasil navigasinya. */
async function tekan(halaman, dari, pemilih, nama) {
  await halaman.goto(`${BASIS}${dari}`, { waitUntil: "domcontentloaded" });
  await halaman.waitForTimeout(1200);
  const sasaran = halaman.locator(pemilih).first();
  const ada = (await sasaran.count()) > 0;
  if (!ada) {
    periksa(false, `${nama}: elemen "${pemilih}" tidak ditemukan di ${dari}`);
    return null;
  }
  await sasaran.click({ force: true });
  await halaman.waitForTimeout(2200);
  const hasil = await halaman.evaluate((hashDiharapkan) => {
    const target = hashDiharapkan === "" ? null : document.querySelector(hashDiharapkan);
    const kotak = target === null ? null : target.getBoundingClientRect();
    return {
      pathname: location.pathname,
      hash: location.hash,
      targetTerlihat: kotak === null ? null : kotak.top < window.innerHeight && kotak.bottom > 0,
    };
  }, pemilih.includes("#peta") ? "#peta" : pemilih.includes("#ringkasan") ? "#ringkasan" : "");
  return hasil;
}

try {
  const konteks = await peramban.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: "dark" });
  const halaman = await konteks.newPage();

  console.log("\n[dari halaman lapor — kasus yang dilaporkan]");
  const logo = await tekan(halaman, `/lapor?proyek=rehabilitasi-jalan-usaha-tani-subak-sembung`, ".brand.brand-group", "logo header");
  periksa(logo !== null && logo.pathname === "/", `logo header menuju beranda (pathname=${logo?.pathname})`);
  periksa(logo !== null && logo.hash !== "#atas", `logo tidak lagi memakai fragmen #atas (hash=${logo?.hash})`);

  console.log("\n[nav header dari halaman lapor]");
  const peta = await tekan(halaman, `/lapor?proyek=${SLUG}`, '.nav-link[href="/#peta"]', "Peta Proyek");
  periksa(peta !== null && peta.pathname === "/", `Peta Proyek menuju beranda (pathname=${peta?.pathname})`);
  periksa(peta !== null && peta.hash === "#peta", `langsung ke bagian #peta (hash=${peta?.hash})`);
  periksa(peta !== null && peta.targetTerlihat === true, "bagian #peta benar-benar terlihat di layar");

  console.log("\n[nav header dari halaman detail proyek]");
  const ringkas = await tekan(halaman, `/proyek/${SLUG}`, '.nav-link[href="/#ringkasan"]', "Ringkasan");
  periksa(ringkas !== null && ringkas.pathname === "/", `Ringkasan menuju beranda (pathname=${ringkas?.pathname})`);
  periksa(ringkas !== null && ringkas.hash === "#ringkasan", `langsung ke bagian #ringkasan (hash=${ringkas?.hash})`);
  periksa(ringkas !== null && ringkas.targetTerlihat === true, "bagian #ringkasan benar-benar terlihat di layar");

  const cta = await tekan(halaman, `/proyek/${SLUG}`, ".header-cta", "tombol Jelajahi Peta");
  periksa(cta !== null && cta.pathname === "/" && cta.hash === "#peta", `tombol Jelajahi Peta menuju beranda bagian peta (${cta?.pathname}${cta?.hash})`);

  console.log("\n[footer dari halaman lapor]");
  const footerLogo = await tekan(halaman, `/lapor?proyek=${SLUG}`, 'footer .brand, .site-footer .brand, .brand[aria-label="Telusur, ke beranda"]', "logo footer");
  periksa(footerLogo === null || footerLogo.pathname === "/", `logo footer menuju beranda (pathname=${footerLogo?.pathname})`);

  // Tautan daftar di footer ikut harus hidup dari halaman non-beranda.
  console.log("\n[tautan daftar footer dari halaman lapor]");
  for (const [href, nama] of [["/#transparansi", "Transparansi"], ["/#sumber-data", "Sumber data"], ["/proyek", "Jelajahi Proyek"]]) {
    const hasil = await tekan(halaman, `/lapor?proyek=${SLUG}`, `footer a[href="${href}"]`, nama);
    const diharapkan = href.startsWith("/#") ? "/" : href;
    periksa(hasil !== null && hasil.pathname === diharapkan, `${nama}: menuju ${diharapkan} (pathname=${hasil?.pathname})`);
  }

  console.log("\n[bar pemberitahuan]");
  const banner = await tekan(halaman, `/lapor?proyek=${SLUG}`, ".announcement a", "Pelajari metodologi");
  periksa(banner !== null && banner.pathname === "/metodologi", `bar pemberitahuan menuju /metodologi (pathname=${banner?.pathname})`);

  console.log("\n[tidak ada fragmen mati di komponen bersama]");
  for (const dari of [`/lapor?proyek=${SLUG}`, `/proyek/${SLUG}`, "/proyek", "/metodologi"]) {
    await halaman.goto(`${BASIS}${dari}`, { waitUntil: "domcontentloaded" });
    await halaman.waitForTimeout(900);
    const mati = await halaman.evaluate(() =>
      [...document.querySelectorAll("header a, footer a, .announcement a")]
        .map((a) => a.getAttribute("href") ?? "")
        .filter((h) => h.startsWith("#")),
    );
    periksa(mati.length === 0, `${dari}: tanpa tautan fragmen lokal${mati.length > 0 ? ` (${mati.join(", ")})` : ""}`);
  }

  await konteks.close();
} finally {
  await peramban.close();
}

console.log(`\nRingkasan: ${gagal === 0 ? "SEMUA LULUS ✓" : gagal + " PEMERIKSAAN GAGAL ✗"}`);
if (gagal > 0) process.exitCode = 1;
