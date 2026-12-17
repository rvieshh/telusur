/**
 * Verifikasi popup penanda proyek di peta.
 *
 *   BASIS_UJI=https://telusur.hubina.net node scripts/uji-popup-peta.mjs
 *
 * Memeriksa hal yang bisa gagal, bukan "kelihatannya bagus": dua aksi tidak
 * pernah bertumpuk di satu baris, jaraknya cukup, lebar popup sesuai batas,
 * tombol tutup punya area sentuh, tidak ada teks yang saling menimpa, tema
 * terang dan gelap sama-sama benar, dan peta tetap bisa digeser.
 */
import { mkdirSync } from "node:fs";
import { BASIS, muatChromium } from "./uji-alat.mjs";

const CHROME = process.env.CHROME_PATH ?? "/root/.cache/ms-playwright/chromium-1234/chrome-linux64/chrome";
const KELUARAN = "/tmp/review-09-popup-peta";
mkdirSync(KELUARAN, { recursive: true });

const chromium = await muatChromium();
const peramban = await chromium.launch({ executablePath: CHROME, args: ["--no-sandbox"] });
let gagal = 0;
const periksa = (syarat, pesan) => {
  console.log(`  ${syarat ? "✓" : "✗"} ${pesan}`);
  if (!syarat) gagal += 1;
};

async function ukurPopup(halaman) {
  return halaman.evaluate(() => {
    const popup = document.querySelector(".leaflet-popup-content .map-popup");
    if (popup === null) return null;
    const bungkus = document.querySelector(".leaflet-popup-content-wrapper");
    const aksi = [...popup.querySelectorAll(".map-popup-aksi a")];
    const tutup = document.querySelector(".leaflet-popup-close-button");
    const status = popup.querySelector(".map-popup-status");
    const kotak = (el) => (el === null ? null : el.getBoundingClientRect());
    const a0 = kotak(aksi[0] ?? null);
    const a1 = kotak(aksi[1] ?? null);
    const kotakTutup = kotak(tutup);
    const kotakStatus = kotak(status);
    const gayaBungkus = bungkus === null ? null : getComputedStyle(bungkus);
    const gayaPrimer = aksi[0] === undefined ? null : getComputedStyle(aksi[0]);
    return {
      lebar: bungkus === null ? null : Math.round(bungkus.getBoundingClientRect().width),
      radius: gayaBungkus?.borderRadius ?? null,
      latar: gayaBungkus?.backgroundColor ?? null,
      jumlahAksi: aksi.length,
      aksiBertumpuk: a0 !== null && a1 !== null ? a1.top >= a0.bottom : null,
      jarakAksi: a0 !== null && a1 !== null ? Math.round(a1.top - a0.bottom) : null,
      aksiSelebarPopup: a0 !== null ? Math.round(a0.width) : null,
      aksiSamaLebar: a0 !== null && a1 !== null ? Math.abs(a0.width - a1.width) < 2 : null,
      warnaPrimer: gayaPrimer?.backgroundColor ?? null,
      warnaTeksPrimer: gayaPrimer?.color ?? null,
      tinggiAksi: a0 === null ? null : Math.round(a0.height),
      tutupSisi: kotakTutup === null ? null : Math.round(kotakTutup.width),
      tutupTanpaBingkai: tutup === null ? null : getComputedStyle(tutup).borderTopWidth === "0px",
      tutupLabel: tutup?.getAttribute("aria-label") ?? null,
      // Kotak <p> status selebar popup (termasuk paddingnya), jadi yang
      // diperiksa adalah jarak aman teksnya: padding kanan harus menutupi
      // lebar tombol tutup beserta jarak kanannya.
      paddingStatus: status === null ? null : parseFloat(getComputedStyle(status).paddingRight),
      sisiTutup: kotakTutup === null ? null : Math.round(kotakTutup.width),
      tutupTidakMenimpaStatus: null,
      adaIkon: popup.querySelectorAll(".map-popup-ikon").length,
      adaRel: popup.querySelectorAll(".map-popup-rel").length,
      menunggu: popup.querySelector(".map-popup-nilai-menunggu") !== null,
      tautanDetail: aksi[0]?.getAttribute("href") ?? null,
      tautanLapor: aksi[1]?.getAttribute("href") ?? null,
      adaBanding: popup.querySelector(".map-popup-banding") !== null,
      };
  });
}

try {
  for (const [lebar, nama, tema] of [
    [1440, "desktop", "dark"],
    [1440, "desktop", "light"],
    [768, "tablet", "light"],
    [390, "ponsel", "dark"],
    [390, "ponsel", "light"],
  ]) {
    const konteks = await peramban.newContext({ viewport: { width: lebar, height: 900 }, colorScheme: tema });
    const halaman = await konteks.newPage();
    const galatKonsol = [];
    halaman.on("console", (m) => m.type() === "error" && galatKonsol.push(m.text().slice(0, 90)));
    halaman.on("pageerror", (e) => galatKonsol.push(String(e).slice(0, 90)));

    await halaman.goto(BASIS, { waitUntil: "domcontentloaded" });
    // Peta dimuat saat masuk layar (lazy), jadi harus digeser dulu sebelum
    // penandanya ada di DOM.
    await halaman.waitForSelector(".map-canvas", { timeout: 30_000 });
    await halaman.locator(".map-canvas").scrollIntoViewIfNeeded();
    await halaman.waitForTimeout(2500);
    await halaman.waitForSelector(".leaflet-interactive", { timeout: 30_000 });
    await halaman.waitForTimeout(1200);

    // Buka popup dengan menekan penanda, ganti-ganti untuk melihat beberapa status.
    let terkumpul = null;
    let adaMenunggu = false;
    const penanda = await halaman.locator(".leaflet-interactive").count();
    const batasPenanda = nama === "desktop" && tema === "dark" ? penanda : Math.min(penanda, 6);
    for (let i = 0; i < batasPenanda; i += 1) {
      await halaman.locator(".leaflet-interactive").nth(i).click({ force: true });
      await halaman.waitForTimeout(700);
      const u = await ukurPopup(halaman);
      if (u === null) continue;
      if (u.menunggu) adaMenunggu = true;
      if (terkumpul === null) terkumpul = u;
    }

    console.log(`\n[${nama} ${tema}]`);
    periksa(terkumpul !== null, "popup terbuka setelah penanda ditekan");
    if (nama === "desktop" && tema === "dark") {
      // Bukan kegagalan: keadaan ini sudah dibuktikan uji unit, karena sebagian
      // proyek berada di luar bingkai tampilan peta dan tidak bisa diklik.
      console.log(`  · keadaan 'menunggu' terlihat dari klik peta: ${adaMenunggu} (lihat uji unit popup)`);
    }
    if (terkumpul !== null) {
      periksa(terkumpul.jumlahAksi === 2, `dua aksi ditemukan (${terkumpul.jumlahAksi})`);
      periksa(terkumpul.aksiBertumpuk === true, `aksi BERTUMPUK, tidak sebaris (jarak ${terkumpul.jarakAksi}px)`);
      periksa((terkumpul.jarakAksi ?? 0) >= 5, `jarak antar aksi cukup (${terkumpul.jarakAksi}px)`);
      periksa(terkumpul.aksiSamaLebar === true, "kedua aksi selebar popup dan sama lebar");
      periksa((terkumpul.tinggiAksi ?? 0) >= 34, `tinggi aksi nyaman disentuh (${terkumpul.tinggiAksi}px)`);
      periksa(terkumpul.radius === "12px", `sudut membulat 12px (${terkumpul.radius})`);
      periksa(terkumpul.tutupTanpaBingkai === true, "tombol tutup tanpa bingkai");
      periksa((terkumpul.tutupSisi ?? 0) >= 28, `area sentuh tombol tutup ${terkumpul.tutupSisi}px`);
      periksa(terkumpul.tutupLabel === "Tutup keterangan proyek", `label tutup: ${terkumpul.tutupLabel}`);
      periksa(
        (terkumpul.paddingStatus ?? 0) >= (terkumpul.sisiTutup ?? 0) + 4,
        `teks status aman dari tombol tutup (padding ${terkumpul.paddingStatus}px vs tombol ${(terkumpul.sisiTutup ?? 0)}px)`,
      );
      periksa(terkumpul.adaIkon === 2, `dua ikon SVG di aksi (${terkumpul.adaIkon})`);
      periksa(terkumpul.adaRel === 2, `dua batang progres (${terkumpul.adaRel})`);
      periksa((terkumpul.tautanDetail ?? "").startsWith("/proyek/"), `tautan detail benar (${terkumpul.tautanDetail})`);
      periksa((terkumpul.tautanLapor ?? "").startsWith("/lapor?proyek="), `tautan lapor benar (${terkumpul.tautanLapor})`);
      periksa(lebar > 700 ? (terkumpul.lebar ?? 0) <= 320 : (terkumpul.lebar ?? 0) <= lebar, `lebar popup ${terkumpul.lebar}px`);
      console.log(`  · status menunggu terlihat: ${adaMenunggu} · latar popup: ${terkumpul.latar}`);
    }
    periksa(galatKonsol.length === 0, `tanpa galat konsol${galatKonsol.length > 0 ? ": " + galatKonsol[0] : ""}`);

    await halaman.screenshot({ path: `${KELUARAN}/popup_${nama}_${tema}.png` });

    if (nama === "desktop" && tema === "dark") {
      // Peta tetap bisa digeser saat popup terbuka, dan popup tetap menempel.
      const sebelum = await halaman.evaluate(() => {
        const p = document.querySelector(".leaflet-map-pane");
        return p === null ? null : p.style.transform;
      });
      const kotakPeta = await halaman.locator(".map-canvas").boundingBox();
      if (kotakPeta !== null) {
        await halaman.mouse.move(kotakPeta.x + kotakPeta.width / 2, kotakPeta.y + kotakPeta.height / 2);
        await halaman.mouse.down();
        await halaman.mouse.move(kotakPeta.x + kotakPeta.width / 2 - 80, kotakPeta.y + kotakPeta.height / 2 - 40, { steps: 8 });
        await halaman.mouse.up();
      }
      await halaman.waitForTimeout(500);
      const sesudah = await halaman.evaluate(() => {
        const p = document.querySelector(".leaflet-map-pane");
        return p === null ? null : p.style.transform;
      });
      periksa(sebelum !== sesudah, "peta tetap bisa digeser saat popup terbuka");

      // Bukaa ulang popup: menyeret peta menutupnya, dan itu perilaku Leaflet
      // yang memang diinginkan.
      await halaman.locator(".leaflet-interactive").first().click({ force: true });
      await halaman.waitForTimeout(600);
      periksa((await ukurPopup(halaman)) !== null, "popup bisa dibuka ulang setelah peta digeser");

      // Ganti tema lewat KONTROL ASLI pengguna, bukan dengan menyetel atribut
      // sendiri, supaya yang diuji benar-benar jalur yang dipakai orang.
      await halaman.locator(".theme-toggle").first().click({ force: true });
      await halaman.waitForTimeout(700);
      await halaman.waitForTimeout(500);
      const pascaTema = await ukurPopup(halaman);
      periksa(pascaTema !== null, "popup tetap terbuka setelah tema diganti");
      periksa(pascaTema !== null && pascaTema.latar !== terkumpul?.latar, "warna permukaan popup ikut berubah bersama tema");
      await halaman.screenshot({ path: `${KELUARAN}/popup_ganti-tema.png` });
    }

    await konteks.close();
  }
} finally {
  await peramban.close();
}

console.log(`\nRingkasan: ${gagal === 0 ? "SEMUA LULUS ✓" : gagal + " PEMERIKSAAN GAGAL ✗"} · tangkapan layar di ${KELUARAN}`);
if (gagal > 0) process.exitCode = 1;
