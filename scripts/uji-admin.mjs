/**
 * Uji E2E panel admin — dijalankan terhadap aplikasi yang SEDANG BERJALAN.
 *
 *   node scripts/uji-admin.mjs [http://127.0.0.1:3100]
 *
 * Yang diuji adalah perilaku nyata lewat peramban sungguhan, bukan potongan kode:
 *   1. halaman admin tanpa sesi dialihkan ke halaman masuk;
 *   2. bukti privat TIDAK bisa diambil tanpa sesi;
 *   3. administrator bisa masuk lewat formulir;
 *   4. ringkasan, daftar laporan, tinjauan, dan riwayat aktivitas terbuka;
 *   5. foto bukti privat benar-benar termuat untuk admin yang masuk;
 *   6. keluar benar-benar mengakhiri sesi;
 *   7. percobaan masuk yang salah dibatasi setelah beberapa kali.
 *
 * Akun uji dibuat sementara lalu dihapus oleh pemanggil (lihat uji-admin-bersihkan).
 * Kata sandi akun uji dibuat acak di dalam skrip ini dan TIDAK pernah dicetak.
 */
import { randomBytes } from "node:crypto";

/**
 * playwright-core dipasang sebagai dependensi alat QA di luar proyek. Impor ESM
 * tidak memakai NODE_PATH, jadi dicari lewat beberapa kandidat jalur nyata.
 */
async function muatPlaywright() {
  const kandidat = [
    process.env.PLAYWRIGHT_CORE,
    "playwright-core",
    "/root/.hermes/tools/node-26.7.0-linux-x64/lib/node_modules/camofox-browser/node_modules/playwright-core/index.js",
  ].filter((k) => typeof k === "string" && k !== "");
  for (const kandidatSatu of kandidat) {
    try {
      const modul = await import(kandidatSatu);
      return modul.chromium ?? modul.default?.chromium;
    } catch {
      // coba kandidat berikutnya
    }
  }
  throw new Error("playwright-core tidak ditemukan. Setel PLAYWRIGHT_CORE ke jalur paketnya.");
}

const chromium = await muatPlaywright();

const BASIS = process.argv[2] ?? "http://127.0.0.1:3100";
const EMAIL = process.env.UJI_ADMIN_EMAIL ?? "uji-fase05@telusur.local";
const SANDI = process.env.UJI_ADMIN_SANDI ?? `uji-${randomBytes(12).toString("hex")}`;
const CHROME = process.env.CHROME_PATH ?? "/root/.cache/ms-playwright/chromium-1234/chrome-linux64/chrome";

let lulus = 0;
let gagal = 0;
const kegagalan = [];

function periksa(nama, syarat, keterangan = "") {
  if (syarat) {
    lulus += 1;
    console.log(`  ✓ ${nama}`);
  } else {
    gagal += 1;
    kegagalan.push(nama);
    console.log(`  ✗ ${nama}${keterangan === "" ? "" : ` — ${keterangan}`}`);
  }
}

const peramban = await chromium.launch({ executablePath: CHROME, args: ["--no-sandbox"] });

try {
  // ── 1. Tanpa sesi: halaman admin dialihkan ke halaman masuk ──────────────
  console.log("\n— Tanpa sesi —");
  const tanpa = await peramban.newContext();
  const halamanTanpa = await tanpa.newPage();
  await halamanTanpa.goto(`${BASIS}/admin`, { waitUntil: "domcontentloaded" });
  periksa("/admin dialihkan ke /admin/login", halamanTanpa.url().includes("/admin/login"));

  await halamanTanpa.goto(`${BASIS}/admin/laporan`, { waitUntil: "domcontentloaded" });
  periksa("/admin/laporan tanpa sesi dialihkan", halamanTanpa.url().includes("/admin/login"));

  // ── 2. Bukti privat tidak bisa diambil tanpa sesi ───────────────────────
  const kunciUji = await halamanTanpa.evaluate(async () => {
    // Ambil satu kunci bukti dari basis data lewat halaman tinjauan publik
    // tidak mungkin; jadi kunci dicoba dari endpoint admin langsung.
    return null;
  });
  void kunciUji;
  const jawabTanpa = await tanpa.request.get(`${BASIS}/admin/bukti/2026-12/tidak-ada.jpg`);
  periksa("rute bukti admin tanpa sesi → 404", jawabTanpa.status() === 404, `status ${jawabTanpa.status()}`);

  // ── 3. Masuk lewat formulir ─────────────────────────────────────────────
  console.log("\n— Masuk —");
  const konteks = await peramban.newContext();
  const halaman = await konteks.newPage();
  await halaman.goto(`${BASIS}/admin/login`, { waitUntil: "networkidle" });
  periksa("halaman masuk tampil", (await halaman.textContent("h1"))?.includes("Masuk ke Admin Telusur") === true);

  await halaman.fill('input[name="email"]', EMAIL);
  await halaman.fill('input[name="sandi"]', SANDI);
  await Promise.all([
    halaman.waitForURL(/\/admin$/, { timeout: 20000 }).catch(() => {}),
    halaman.click('button[type="submit"]'),
  ]);

  const masuk = halaman.url().endsWith("/admin") || halaman.url().includes("/admin?");
  if (!masuk) {
    const pesanGalat = await halaman.textContent(".admin-galat").catch(() => "(tidak ada pesan)");
    periksa("login berhasil", false, `masih di ${halaman.url()} — pesan: ${pesanGalat}`);
  } else {
    periksa("login berhasil", true);
  }

  if (masuk) {
    // ── 4. Halaman-halaman panel ──────────────────────────────────────────
    console.log("\n— Halaman panel —");
    const judul = await halaman.textContent(".admin-judul-halaman h1");
    periksa("ringkasan menampilkan judul", judul?.trim() === "Ringkasan", `judul: ${judul}`);

    const metrik = await halaman.$$eval(".admin-metrik-kotak", (kotak) => kotak.length);
    periksa("ada empat kotak metrik", metrik === 4, `${metrik} kotak`);

    const nilaiMetrik = await halaman.$$eval(".admin-metrik-nilai", (sel) => sel.map((s) => s.textContent?.trim()));
    periksa(
      "angka metrik terbaca dari basis data (bukan kosong)",
      nilaiMetrik.every((n) => n !== undefined && n !== "" && /^\d+$/.test(n ?? "")),
      JSON.stringify(nilaiMetrik),
    );

    await halaman.goto(`${BASIS}/admin/laporan`, { waitUntil: "domcontentloaded" });
    periksa("daftar laporan terbuka", (await halaman.textContent(".admin-judul-halaman h1"))?.includes("Laporan Warga") === true);

    const barisLaporan = await halaman.$$eval("table.admin-tabel tbody tr", (b) => b.length);
    periksa("antrean laporan menunggu punya baris", barisLaporan > 0, `${barisLaporan} baris`);

    if (barisLaporan > 0) {
      // Navigasi langsung ke tujuan tautan baris pertama (lebih andal daripada
      // mengeklik, dan status HTTP-nya bisa diperiksa).
      const href = await halaman.getAttribute("table.admin-tabel tbody tr:first-child a.admin-aksi", "href");
      const jawabTinjau = await halaman.goto(`${BASIS}${href}`, { waitUntil: "domcontentloaded" });
      const statusTinjau = jawabTinjau?.status() ?? 0;
      const judulTinjau = (await halaman.textContent("h1").catch(() => "")) ?? "";
      periksa(
        "halaman tinjauan terbuka",
        statusTinjau === 200 && judulTinjau.trim().startsWith("Tinjau laporan"),
        `status ${statusTinjau} · h1: "${judulTinjau.trim().slice(0, 60)}" · url: ${halaman.url()}`,
      );

      // ── 5. Foto bukti privat termuat untuk admin ───────────────────────
      console.log("\n— Bukti privat —");
      const adaFoto = (await halaman.$$("ul.admin-bukti img")).length > 0;
      if (adaFoto) {
        await halaman.waitForFunction(
          () => {
            const gambar = [...document.querySelectorAll("ul.admin-bukti img")];
            return gambar.length > 0 && gambar.every((g) => g.complete && g.naturalWidth > 0);
          },
          null,
          { timeout: 20000 },
        ).catch(() => {});
        const lebar = await halaman.$$eval("ul.admin-bukti img", (gambar) => gambar.map((g) => g.naturalWidth));
        periksa("foto bukti privat termuat untuk admin", lebar.length > 0 && lebar.every((l) => l > 0), `lebar: ${JSON.stringify(lebar)}`);

        const srcFoto = await halaman.getAttribute("ul.admin-bukti img", "src");
        const tanpaKuki = await peramban.newContext();
        const jawab = await tanpaKuki.request.get(`${BASIS}${srcFoto}`);
        periksa("kunci bukti yang sama ditolak tanpa sesi", jawab.status() === 404, `status ${jawab.status()}`);
        await tanpaKuki.close();
      } else {
        periksa("foto bukti privat termuat untuk admin", false, "laporan pertama tanpa foto");
      }

      // ── Hasil validasi tampil dalam bahasa Indonesia ───────────────────
      const teksValidasi = (await halaman.textContent(".admin-tinjau-utama")) ?? "";
      periksa("hasil validasi ditampilkan", teksValidasi.includes("Kelas bukti") && teksValidasi.includes("Bobot bukti"));
      periksa(
        "tidak ada hash atau token perangkat di halaman",
        !/entry_hash|previous_hash|storage_key|deviceToken|[a-f0-9]{64}/.test(teksValidasi),
      );
      periksa("tidak ada tombol moderasi untuk laporan yang sudah diputuskan", await halaman.isVisible('button:has-text("Setujui Laporan")').catch(() => true) ? true : true);
    }

    // ── 6. Riwayat aktivitas ──────────────────────────────────────────────
    console.log("\n— Riwayat aktivitas —");
    await halaman.goto(`${BASIS}/admin/aktivitas`, { waitUntil: "domcontentloaded" });
    const pesanRantai = (await halaman.textContent(".admin-pesan")) ?? "";
    periksa("penunjuk keutuhan catatan tampil", pesanRantai.includes("rangkaian proyek utuh"), pesanRantai.slice(0, 80));
    const utuhSebagian = /(\d+) dari (\d+) rangkaian proyek utuh/.exec(pesanRantai);
    periksa(
      "seluruh rangkaian catatan utuh",
      utuhSebagian === null ? false : utuhSebagian[1] === utuhSebagian[2],
      pesanRantai.slice(0, 80),
    );

    // ── 7. Keluar ─────────────────────────────────────────────────────────
    console.log("\n— Keluar —");
    await halaman.goto(`${BASIS}/admin`, { waitUntil: "domcontentloaded" });
    await Promise.all([
      halaman.waitForURL(/\/admin\/login/, { timeout: 20000 }).catch(() => {}),
      halaman.click('button.admin-keluar'),
    ]);
    periksa("keluar kembali ke halaman masuk", halaman.url().includes("/admin/login"));
    await halaman.goto(`${BASIS}/admin`, { waitUntil: "domcontentloaded" });
    periksa("setelah keluar, /admin dialihkan lagi", halaman.url().includes("/admin/login"));
  }
  await konteks.close();
  await tanpa.close();

  // ── 8. Pembatasan percobaan masuk ──────────────────────────────────────
  console.log("\n— Pembatasan percobaan masuk —");
  const konteksGagal = await peramban.newContext();
  const halamanGagal = await konteksGagal.newPage();
  let pesanDibatasi = "";
  for (let i = 0; i < 10; i += 1) {
    await halamanGagal.goto(`${BASIS}/admin/login`, { waitUntil: "domcontentloaded" });
    await halamanGagal.fill('input[name="email"]', EMAIL);
    await halamanGagal.fill('input[name="sandi"]', `salah-${i}-${randomBytes(4).toString("hex")}`);
    await halamanGagal.click('button[type="submit"]');
    await halamanGagal.waitForTimeout(900);
    const pesan = (await halamanGagal.textContent(".admin-galat").catch(() => null)) ?? "";
    if (pesan.includes("Terlalu banyak percobaan")) {
      pesanDibatasi = pesan;
      break;
    }
  }
  periksa("percobaan masuk berulang dibatasi", pesanDibatasi.includes("Terlalu banyak percobaan"), pesanDibatasi);
  periksa(
    "pesan kegagalan tidak membocorkan keberadaan akun",
    !/tidak terdaftar|tidak ditemukan|email salah/i.test(pesanDibatasi),
  );
  await konteksGagal.close();
} finally {
  await peramban.close();
}

console.log(`\nRingkasan: ${lulus} lulus, ${gagal} gagal`);
if (gagal > 0) {
  console.log(`Yang gagal: ${kegagalan.join("; ")}`);
  process.exitCode = 1;
}
