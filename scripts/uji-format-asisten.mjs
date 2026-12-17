/**
 * Verifikasi perenderan jawaban asisten (Fase 09 — perbaikan format bocor).
 *
 *   BASIS_UJI=https://telusur.hubina.net node scripts/uji-format-asisten.mjs
 *
 * Membuka panel asisten sungguhan, mengirim satu pertanyaan, lalu memeriksa
 * DOM-nya: penanda Markdown mentah tidak boleh terlihat, struktur daftar harus
 * terbentuk, dan TIDAK boleh ada elemen di luar daftar putih (jadi jawaban model
 * tidak pernah bisa menyelipkan HTML).
 */
import { mkdirSync } from "node:fs";
import { BASIS, muatChromium } from "./uji-alat.mjs";

const CHROME = process.env.CHROME_PATH ?? "/root/.cache/ms-playwright/chromium-1234/chrome-linux64/chrome";
const KELUARAN = "/tmp/review-09-asisten";
mkdirSync(KELUARAN, { recursive: true });

/** Elemen yang boleh muncul di dalam wadah jawaban. */
const DAFTAR_PUTIH = new Set(["STRONG", "EM", "CODE", "P", "UL", "OL", "LI", "BR"]);

const chromium = await muatChromium();
const peramban = await chromium.launch({ executablePath: CHROME, args: ["--no-sandbox"] });
let gagal = 0;
const periksa = (syarat, pesan) => {
  console.log(`  ${syarat ? "✓" : "✗"} ${pesan}`);
  if (!syarat) gagal += 1;
};

try {
  const konteks = await peramban.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: "dark" });
  const halaman = await konteks.newPage();
  await halaman.goto(BASIS, { waitUntil: "domcontentloaded" });
  await halaman.waitForTimeout(800);

  await halaman.click(".asisten-pemicu");
  await halaman.waitForTimeout(300);
  periksa(await halaman.locator("#asisten-pesan").isVisible(), "panel asisten terbuka");

  await halaman.click(".asisten-saran button >> nth=0");
  // Menunggu gelembung jawaban SUNGGUHAN, bukan gelembung sapaan: sapaan juga
  // dirender lewat perender yang sama sehingga penunggu yang terlalu longgar
  // langsung puas dan mengukur gelembung yang salah.
  const tungguJawaban = (jumlahMinimal) =>
    halaman.waitForFunction(
      (min) => {
        const balon = [...document.querySelectorAll(".asisten-asisten")];
        const terakhir = balon.at(-1);
        return (
          balon.length >= min &&
          terakhir !== undefined &&
          terakhir.querySelector("strong, ol, code") !== null &&
          (terakhir.textContent ?? "").length > 80
        );
      },
      jumlahMinimal,
      { timeout: 120_000 },
    );

  await tungguJawaban(1);
  await halaman.waitForTimeout(400);

  const hasil = await halaman.evaluate((daftarPutih) => {
    const gelembung = [...document.querySelectorAll(".asisten-asisten")].at(-1);
    const wadah = gelembung?.querySelector(".asisten-format") ?? null;
    const elemen = wadah === null ? [] : [...wadah.querySelectorAll("*")].map((e) => e.tagName);
    const luar = wadah === null ? [] : [...wadah.querySelectorAll("*")].filter((e, i, a) => a.indexOf(e) === i);
    return {
      teks: (gelembung?.textContent ?? "").slice(0, 400),
      tebal: wadah?.querySelectorAll("strong").length ?? 0,
      daftarBerurut: wadah?.querySelectorAll("ol").length ?? 0,
      butir: wadah?.querySelectorAll("li").length ?? 0,
      paragraf: wadah?.querySelectorAll("p").length ?? 0,
      elemenTakDikenal: [...new Set(elemen)].filter((t) => !daftarPutih.includes(t)),
      jumlahElemen: luar.length,
    };
  }, [...DAFTAR_PUTIH]);

  console.log("\n[jawaban pertama]");
  periksa(!hasil.teks.includes("**"), `penanda ** tidak lagi terlihat mentah`);
  periksa(!hasil.teks.includes("__"), "penanda __ tidak terlihat");
  periksa(hasil.tebal > 0, `teks tebal benar-benar dirender (${hasil.tebal} elemen <strong>)`);
  periksa(hasil.daftarBerurut > 0, `daftar bernomor dirender (${hasil.daftarBerurut} <ol>)`);
  periksa(hasil.butir >= 2, `butir daftar terbentuk (${hasil.butir} <li>)`);
  periksa(hasil.paragraf >= 1, `paragraf terbentuk (${hasil.paragraf} <p>)`);
  periksa(hasil.elemenTakDikenal.length === 0, `tidak ada elemen di luar daftar putih${hasil.elemenTakDikenal.length > 0 ? ": " + hasil.elemenTakDikenal.join(", ") : ""}`);
  periksa(!/\*\*[^*]+\*\*/.test(hasil.teks), "tidak ada penanda tebal yang tersisa di teks");

  await halaman.screenshot({ path: `${KELUARAN}/asisten_jawaban.png` });

  // Pertanyaan kedua yang biasanya memakai daftar butir dan istilah teknis.
  await halaman.fill("#asisten-pesan", "Apa saja ambang batas penentuan status pemantauan?");
  await halaman.press("#asisten-pesan", "Enter");
  await halaman.waitForTimeout(1000);
  await tungguJawaban(2);
  await halaman.waitForTimeout(400);

  const kedua = await halaman.evaluate(() => {
    const gelembung = [...document.querySelectorAll(".asisten-asisten")].at(-1);
    return { teks: (gelembung?.textContent ?? "").slice(0, 300), kode: gelembung?.querySelectorAll("code").length ?? 0 };
  });
  console.log("\n[jawaban kedua]");
  periksa(!kedua.teks.includes("**"), "tanpa penanda mentah pada jawaban kedua");
  console.log(`  · cuplikan: ${kedua.teks.slice(0, 130).replace(/\n+/g, " ")}`);
  console.log(`  · elemen <code> pada jawaban kedua: ${kedua.kode}`);

  await halaman.screenshot({ path: `${KELUARAN}/asisten_jawaban2.png` });
  await konteks.close();
} finally {
  await peramban.close();
}

console.log(`\nRingkasan: ${gagal === 0 ? "SEMUA LULUS ✓" : gagal + " PEMERIKSAAN GAGAL ✗"} · tangkapan layar di ${KELUARAN}`);
if (gagal > 0) process.exitCode = 1;
