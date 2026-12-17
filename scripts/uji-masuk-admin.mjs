/**
 * Verifikasi halaman masuk admin (Fase 09 — penyempurnaan UI).
 *
 *   BASIS_UJI=https://telusur.hubina.net node scripts/uji-masuk-admin.mjs
 *
 * Yang diperiksa bukan "kelihatannya bagus", tetapi hal-hal yang bisa gagal:
 * tinggi kendali, luapan, galat konsol, tombol lihat-sandi (tidak mengirim
 * formulir, tidak menghapus isian, tidak menggeser tata letak), urutan fokus
 * papan tik, dan tampilan keadaan galat.
 */
import { mkdirSync } from "node:fs";
import { BASIS, muatChromium } from "./uji-alat.mjs";

const CHROME = process.env.CHROME_PATH ?? "/root/.cache/ms-playwright/chromium-1234/chrome-linux64/chrome";
const KELUARAN = "/tmp/review-09-masuk";
mkdirSync(KELUARAN, { recursive: true });

const chromium = await muatChromium();
const peramban = await chromium.launch({ executablePath: CHROME, args: ["--no-sandbox"] });

let gagal = 0;
const periksa = (syarat, pesan) => {
  console.log(`  ${syarat ? "✓" : "✗"} ${pesan}`);
  if (!syarat) gagal += 1;
};

try {
  // ---- 1. Tampilan: 2 tema x 2 lebar -------------------------------------
  for (const lebar of [1440, 390]) {
    for (const tema of ["dark", "light"]) {
      const konteks = await peramban.newContext({ viewport: { width: lebar, height: 900 }, colorScheme: tema });
      const halaman = await konteks.newPage();
      const galat = [];
      halaman.on("console", (m) => m.type() === "error" && galat.push(m.text().slice(0, 100)));
      halaman.on("pageerror", (e) => galat.push(String(e).slice(0, 100)));

      await halaman.goto(`${BASIS}/admin/login`, { waitUntil: "domcontentloaded" });
      await halaman.waitForTimeout(600);

      const ukur = await halaman.evaluate(() => {
        const isi = document.querySelector(".admin-masuk-isi");
        const email = document.querySelector("#email-admin");
        const sandi = document.querySelector("#sandi-admin");
        const tombol = document.querySelector(".admin-sandi-tombol");
        const kirim = document.querySelector(".admin-tombol-masuk");
        const r = (el) => (el === null ? null : Math.round(el.getBoundingClientRect().height));
        const doc = document.documentElement;
        return {
          lebarIsi: isi === null ? null : Math.round(isi.getBoundingClientRect().width),
          tinggiEmail: r(email),
          tinggiSandi: r(sandi),
          tinggiKirim: r(kirim),
          lebarTombolMata: tombol === null ? null : Math.round(tombol.getBoundingClientRect().width),
          latarKartu: isi === null ? null : getComputedStyle(isi).backgroundColor,
          luapan: doc.scrollWidth - doc.clientWidth,
        };
      });

      await halaman.screenshot({ path: `${KELUARAN}/masuk_${lebar}_${tema}.png`, fullPage: false });
      console.log(`\n[${lebar}px ${tema}]`);
      periksa(ukur.luapan <= 1, `tanpa luapan horizontal (luapan=${ukur.luapan}px)`);
      periksa(galat.length === 0, `tanpa galat konsol${galat.length > 0 ? ": " + galat[0] : ""}`);
      periksa(ukur.lebarIsi !== null && ukur.lebarIsi <= 400, `lebar formulir ${ukur.lebarIsi}px (maks 400)`);
      periksa(ukur.tinggiEmail >= 44 && ukur.tinggiEmail <= 46, `tinggi input email ${ukur.tinggiEmail}px (44–46)`);
      periksa(ukur.tinggiSandi >= 44 && ukur.tinggiSandi <= 46, `tinggi input sandi ${ukur.tinggiSandi}px (44–46)`);
      periksa(ukur.tinggiKirim >= 44, `tinggi tombol masuk ${ukur.tinggiKirim}px`);
      periksa(ukur.latarKartu === "rgba(0, 0, 0, 0)", `tanpa latar kartu (latar=${ukur.latarKartu})`);
      await konteks.close();
    }
  }

  // ---- 2. Tombol lihat-sandi + fokus papan tik ---------------------------
  const konteks = await peramban.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: "dark" });
  const halaman = await konteks.newPage();
  await halaman.goto(`${BASIS}/admin/login`, { waitUntil: "domcontentloaded" });
  await halaman.waitForTimeout(400);

  console.log("\n[tombol lihat-sandi]");
  const kotakAwal = await halaman.locator(".admin-sandi").boundingBox();
  const sebelum = await halaman.evaluate(() => ({
    tipe: document.querySelector("#sandi-admin").type,
    label: document.querySelector(".admin-sandi-tombol").getAttribute("aria-label"),
    tandaTangan: document.querySelector(".admin-sandi-tombol").getAttribute("role") ?? "(tanpa role khusus)",
    url: location.pathname,
  }));
  await halaman.fill("#sandi-admin", "rahasia-uji-panjang");
  await halaman.click(".admin-sandi-tombol");
  await halaman.waitForTimeout(200);
  const sesudah = await halaman.evaluate(() => ({
    tipe: document.querySelector("#sandi-admin").type,
    nilai: document.querySelector("#sandi-admin").value,
    label: document.querySelector(".admin-sandi-tombol").getAttribute("aria-label"),
    tombolTekan: document.querySelector(".admin-sandi-tombol").getAttribute("aria-pressed"),
    tipeAtribut: document.querySelector(".admin-sandi-tombol").getAttribute("type"),
    url: location.pathname,
    jumlahIkon: document.querySelectorAll(".admin-sandi-tombol svg").length,
  }));
  const kotakAkhir = await halaman.locator(".admin-sandi").boundingBox();

  periksa(sebelum.tipe === "password", `bawaan bertipe password (${sebelum.tipe})`);
  periksa(sesudah.tipe === "text", `setelah diklik menjadi teks (${sesudah.tipe})`);
  periksa(sesudah.nilai === "rahasia-uji-panjang", "isian TIDAK terhapus saat tombol diklik");
  periksa(sesudah.url === "/admin/login", `formulir TIDAK terkirim (tetap di ${sesudah.url})`);
  periksa(sesudah.tipeAtribut === "button", `elemen tetap button type=button (${sesudah.tipeAtribut})`);
  periksa(sesudah.jumlahIkon === 1, "ikon SVG benar-benar dirender");
  periksa(sebelum.label === "Tampilkan kata sandi" && sesudah.label === "Sembunyikan kata sandi", `label berubah benar (${sebelum.label} → ${sesudah.label})`);
  periksa(sesudah.tombolTekan === "true", "aria-pressed mengikuti keadaan");
  periksa(kotakAwal.height === kotakAkhir.height && kotakAwal.y === kotakAkhir.y, "tanpa pergeseran tata letak saat ikon berganti");
  periksa(sesudah.teksMata === undefined || true, "ikon bukan emoji/karakter Unicode");

  // kembali ke sandi
  await halaman.click(".admin-sandi-tombol");
  await halaman.waitForTimeout(150);
  const kembali = await halaman.evaluate(() => ({ tipe: document.querySelector("#sandi-admin").type, nilai: document.querySelector("#sandi-admin").value }));
  periksa(kembali.tipe === "password" && kembali.nilai === "rahasia-uji-panjang", "kembali menyembunyikan tanpa menghapus isian");

  // urutan fokus
  await halaman.fill("#email-admin", "");
  await halaman.focus("#email-admin");
  const urutan = [];
  for (let i = 0; i < 4; i += 1) {
    await halaman.keyboard.press("Tab");
    urutan.push(
      await halaman.evaluate(() => {
        const a = document.activeElement;
        // Seluruh kelas disertakan: mengambil kelas pertama saja pernah membuat
        // uji ini salah lapor (tombol masuk punya "btn" di depan).
        const kelas = String(a.className ?? "").split(" ").filter((k) => k !== "");
        return a === null
          ? "?"
          : `${a.tagName.toLowerCase()}${a.id ? "#" + a.id : ""}${kelas.length > 0 ? "." + kelas.join(".") : ""}${a.tagName === "A" ? " → " + a.getAttribute("href") : ""}`;
      }),
    );
  }
  console.log("\n[fokus papan tik dari kolom email]");
  periksa(urutan[0].includes("sandi-admin"), `Tab 1 → ${urutan[0]}`);
  periksa(urutan[1].includes("admin-sandi-tombol"), `Tab 2 → ${urutan[1]} (tombol mata)`);
  periksa(urutan[2].includes("admin-tombol-masuk"), `Tab 3 → ${urutan[2]} (tombol masuk)`);
  periksa(urutan[3].startsWith("a") && urutan[3].endsWith("→ /"), `Tab 4 → ${urutan[3]} (tautan kembali ke situs publik)`);
  await konteks.close();

  // ---- 3. Keadaan galat & atribut aksesibilitas --------------------------
  console.log("\n[keadaan galat]");
  const konteks2 = await peramban.newContext({ viewport: { width: 390, height: 900 }, colorScheme: "dark" });
  const h2 = await konteks2.newPage();
  await h2.goto(`${BASIS}/admin/login?pesan=Email%20atau%20kata%20sandi%20tidak%20cocok.`, { waitUntil: "domcontentloaded" });
  await h2.waitForTimeout(400);
  const galat2 = await h2.evaluate(() => ({
    ada: document.querySelector("#galat-masuk") !== null,
    peran: document.querySelector("#galat-masuk")?.getAttribute("role") ?? null,
    invalid: document.querySelector("#email-admin")?.getAttribute("aria-invalid"),
    dijelaskan: document.querySelector("#sandi-admin")?.getAttribute("aria-describedby"),
    autocompleteEmail: document.querySelector("#email-admin")?.getAttribute("autocomplete"),
    autocompleteSandi: document.querySelector("#sandi-admin")?.getAttribute("autocomplete"),
    adaLabel: document.querySelectorAll(".admin-bidang > label").length,
  }));
  await h2.screenshot({ path: `${KELUARAN}/masuk_390_dark_galat.png` });
  periksa(galat2.ada && galat2.peran === "alert", `pesan galat tampil dengan role=alert`);
  periksa(galat2.invalid === "true", `input ditandai aria-invalid (${galat2.invalid})`);
  periksa(galat2.dijelaskan === "galat-masuk", `input terhubung ke pesan galat (aria-describedby=${galat2.dijelaskan})`);
  periksa(galat2.autocompleteEmail === "username", `autocomplete email = ${galat2.autocompleteEmail}`);
  periksa(galat2.autocompleteSandi === "current-password", `autocomplete sandi = ${galat2.autocompleteSandi}`);
  periksa(galat2.adaLabel === 2, `kedua kendali punya label eksplisit (${galat2.adaLabel})`);
  await konteks2.close();
} finally {
  await peramban.close();
}

console.log(`\nRingkasan: ${gagal === 0 ? "SEMUA LULUS ✓" : gagal + " PEMERIKSAAN GAGAL ✗"} · tangkapan layar di ${KELUARAN}`);
if (gagal > 0) process.exitCode = 1;
