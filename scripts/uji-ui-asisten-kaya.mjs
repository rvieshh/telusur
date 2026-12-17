/**
 * Tangkapan + pemeriksaan UI asisten setelah penambahan Markdown kaya.
 *
 *   BASIS_UJI=https://telusur.hubina.net node scripts/uji-ui-asisten-kaya.mjs
 *
 * Memakai pertanyaan perbandingan supaya jawabannya memuat TABEL, lalu memeriksa
 * hal yang bisa gagal: tabel menggulir di dalam panel (bukan melebarkan halaman),
 * tombol aksi jawaban ada dan bisa dipakai, penyusun pesan tidak bergeser saat
 * memuat, dan tidak ada luapan horizontal di lebar mana pun.
 */
import { mkdirSync } from "node:fs";
import { BASIS, muatChromium } from "./uji-alat.mjs";

const CHROME = process.env.CHROME_PATH ?? "/root/.cache/ms-playwright/chromium-1234/chrome-linux64/chrome";
const KELUARAN = "/tmp/review-09-asisten-kaya";
mkdirSync(KELUARAN, { recursive: true });

const chromium = await muatChromium();
const peramban = await chromium.launch({ executablePath: CHROME, args: ["--no-sandbox"] });
let gagal = 0;
const periksa = (syarat, pesan) => {
  console.log(`  ${syarat ? "✓" : "✗"} ${pesan}`);
  if (!syarat) gagal += 1;
};

const PERTANYAAN = "Bandingkan proyek Talud Tukad Badung dan Gedung Serbaguna Desa Adat Canggu dalam tabel.";

try {
  for (const [lebar, nama, tema] of [
    [1440, "desktop", "dark"],
    [1440, "desktop", "light"],
    [390, "ponsel", "dark"],
  ]) {
    const konteks = await peramban.newContext({ viewport: { width: lebar, height: 900 }, colorScheme: tema });
    const halaman = await konteks.newPage();
    const galat = [];
    halaman.on("console", (m) => m.type() === "error" && galat.push(m.text().slice(0, 90)));
    halaman.on("pageerror", (e) => galat.push(String(e).slice(0, 90)));

    await halaman.goto(BASIS, { waitUntil: "domcontentloaded" });
    await halaman.waitForSelector(".asisten-pemicu");
    await halaman.waitForTimeout(900);
    await halaman.screenshot({ path: `${KELUARAN}/0-tertutup_${nama}_${tema}.png` });

    await halaman.click(".asisten-pemicu");
    await halaman.waitForSelector(".asisten-panel");
    await halaman.waitForTimeout(400);
    await halaman.screenshot({ path: `${KELUARAN}/1-sambutan_${nama}_${tema}.png` });

    await halaman.fill("#asisten-pesan", PERTANYAAN);
    await halaman.press("#asisten-pesan", "Enter");

    // Selagi memuat: penyusun pesan tidak boleh bergeser.
    await halaman.waitForTimeout(500);
    const posisiMemuat = await halaman.evaluate(() => {
      const tulis = document.querySelector(".asisten-tulis");
      const isi = document.querySelector(".asisten-isi");
      return {
        tulis: tulis === null ? null : Math.round(tulis.getBoundingClientRect().top),
        titik: document.querySelectorAll(".asisten-titik").length,
        gulirAtas: isi === null ? null : isi.scrollTop,
        tinggiTulis: tulis === null ? null : Math.round(tulis.getBoundingClientRect().height),
      };
    });
    await halaman.screenshot({ path: `${KELUARAN}/2-memuat_${nama}_${tema}.png` });

    await halaman.waitForFunction(
      () => {
        const terakhir = [...document.querySelectorAll(".asisten-baris-asisten")].at(-1);
        return terakhir !== undefined && (terakhir.textContent ?? "").length > 120;
      },
      null,
      { timeout: 120_000 },
    );
    await halaman.waitForTimeout(600);

    const hasil = await halaman.evaluate(() => {
      const panel = document.querySelector(".asisten-panel");
      const balon = [...document.querySelectorAll(".asisten-baris-asisten")].at(-1);
      const bungkus = panel?.querySelector(".asisten-tabel-bungkus");
      const tabel = panel?.querySelector(".asisten-format table");
      const tulis = panel?.querySelector(".asisten-tulis");
      const doc = document.documentElement;
      return {
        adaTabel: tabel !== null && tabel !== undefined,
        bungkusBisaGulir: bungkus === null || bungkus === undefined ? null : bungkus.scrollWidth > bungkus.clientWidth,
        tabelDiDalamPanel: bungkus === null || bungkus === undefined ? null : bungkus.getBoundingClientRect().width <= (panel?.getBoundingClientRect().width ?? 0) + 1,
        luapanHalaman: doc.scrollWidth - doc.clientWidth,
        aksi: panel?.querySelectorAll(".asisten-aksi-jawaban button").length ?? 0,
        labelSalin: panel?.querySelector('button[aria-label="Salin jawaban"]') !== null,
        labelUlang: panel?.querySelector('button[aria-label="Minta jawaban baru"]') !== null,
        sumber: panel?.querySelector(".asisten-sumber") !== null,
        tautanSumber: panel?.querySelectorAll(".asisten-sumber a").length ?? 0,
        tulisAtas: tulis === null || tulis === undefined ? null : Math.round(tulis.getBoundingClientRect().top),
        teksMentah: (balon?.textContent ?? "").includes("|"),
        heading: panel?.querySelectorAll(".asisten-format h2, .asisten-format h3").length ?? 0,
        tebal: panel?.querySelectorAll(".asisten-format strong").length ?? 0,
        daftar: panel?.querySelectorAll(".asisten-format ul, .asisten-format ol").length ?? 0,
      };
    });
    await halaman.screenshot({ path: `${KELUARAN}/3-jawaban_${nama}_${tema}.png` });

    console.log(`\n[${nama} ${tema}]`);
    periksa(posisiMemuat.titik === 3, `penunjuk memuat tampil (${posisiMemuat.titik} titik)`);
    periksa(galat.length === 0, `tanpa galat konsol${galat.length > 0 ? ": " + galat[0] : ""}`);
    periksa(hasil.luapanHalaman <= 1, `tanpa luapan horizontal halaman (${hasil.luapanHalaman}px)`);
    periksa(hasil.tabelDiDalamPanel !== false, "tabel tetap di dalam panel");
    periksa(hasil.aksi === 2, `dua tombol aksi jawaban (${hasil.aksi})`);
    periksa(hasil.labelSalin && hasil.labelUlang, "keduanya punya label aksesibilitas");
    periksa(hasil.sumber, "baris sumber tampil");
    periksa(!hasil.teksMentah, "isi tabel tidak bocor sebagai teks mentah dengan pipa");
    periksa(hasil.tulisAtas === posisiMemuat.tulis, "penyusun pesan tidak bergeser saat memuat");
    console.log(
      `  · tabel=${hasil.adaTabel} bisa-gulir=${hasil.bungkusBisaGulir} · heading=${hasil.heading} tebal=${hasil.tebal} daftar=${hasil.daftar} · tautan-sumber=${hasil.tautanSumber}`,
    );

    if (nama === "desktop" && tema === "dark") {
      // Uji aksi: salin lalu minta ulang.
      await halaman.click('button[aria-label="Salin jawaban"]');
      await halaman.waitForTimeout(400);
      const tersalinTampil = await halaman.evaluate(() => document.body.textContent.includes("tersalin"));
      periksa(tersalinTampil, "umpan balik 'tersalin' muncul setelah menyalin");

      const sebelumBaris = await halaman.evaluate(() => document.querySelectorAll(".asisten-baris").length);
      await halaman.click('button[aria-label="Minta jawaban baru"]');
      await halaman.waitForTimeout(700);
      const sesudah = await halaman.evaluate(() => ({
        baris: document.querySelectorAll(".asisten-baris").length,
        pengguna: document.querySelectorAll(".asisten-baris-pengguna").length,
        memuat: document.querySelectorAll(".asisten-titik").length,
      }));
      periksa(sesudah.pengguna === 1, `minta ulang TIDAK menggandakan pesan pengguna (${sesudah.pengguna})`);
      periksa(sesudah.baris <= sebelumBaris, `jumlah baris tidak bertambah (${sebelumBaris} → ${sesudah.baris})`);

      await halaman.waitForFunction(
        () => {
          const terakhir = [...document.querySelectorAll(".asisten-baris-asisten")].at(-1);
          return terakhir !== undefined && (terakhir.textContent ?? "").length > 120;
        },
        null,
        { timeout: 120_000 },
      );
      await halaman.screenshot({ path: `${KELUARAN}/4-setelah-ulang_desktop_dark.png` });
    }

    await konteks.close();
  }
} finally {
  await peramban.close();
}

console.log(`\nRingkasan: ${gagal === 0 ? "SEMUA LULUS ✓" : gagal + " PEMERIKSAAN GAGAL ✗"} · tangkapan layar di ${KELUARAN}`);
if (gagal > 0) process.exitCode = 1;
