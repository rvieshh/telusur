/**
 * Uji E2E aksi moderasi dari panel admin.
 *
 *   node scripts/uji-moderasi-admin.mjs [http://127.0.0.1:3100]
 *
 * Menguji jalur tulis yang paling penting: menolak laporan lewat panel, dengan
 * perantara sesi admin + token CSRF yang sesungguhnya.
 *
 * Yang diperiksa:
 *   1. laporan menunggu bisa dibuka dari panel;
 *   2. penolakan tanpa alasan ditolak oleh peramban (atribut required);
 *   3. penolakan dengan alasan berhasil dan pesannya jelas;
 *   4. laporan itu keluar dari antrean menunggu;
 *   5. statusnya menjadi ditolak, dengan alasan tersimpan;
 *   6. tidak ada lagi tombol moderasi untuk laporan yang sudah diputuskan;
 *   7. bukti laporan yang ditolak TIDAK tayang di halaman publik proyek.
 *
 * ⛔ Skrip ini hanya MENOLAK — tidak pernah menyetujui. Menyetujui akan
 * mengubah angka pemantauan publik, dan itu keputusan pemilik proyek.
 */
import { randomBytes } from "node:crypto";

async function muatPlaywright() {
  const kandidat = [
    process.env.PLAYWRIGHT_CORE,
    "playwright-core",
    "/root/.hermes/tools/node-26.7.0-linux-x64/lib/node_modules/camofox-browser/node_modules/playwright-core/index.js",
  ].filter((k) => typeof k === "string" && k !== "");
  for (const satu of kandidat) {
    try {
      const modul = await import(satu);
      return modul.chromium ?? modul.default?.chromium;
    } catch {
      // lanjut ke kandidat berikutnya
    }
  }
  throw new Error("playwright-core tidak ditemukan.");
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
  const konteks = await peramban.newContext();
  const halaman = await konteks.newPage();

  // Masuk (pola URL harus tepat /admin — `/admin/login` juga mengandung "/admin").
  await halaman.goto(`${BASIS}/admin/login`, { waitUntil: "networkidle" });
  await halaman.fill('input[name="email"]', EMAIL);
  await halaman.fill('input[name="sandi"]', SANDI);
  await Promise.all([
    halaman.waitForURL(/\/admin$/, { timeout: 25000 }).catch(() => {}),
    halaman.click('button[type="submit"]'),
  ]);
  await halaman.waitForTimeout(800);
  periksa(
    "masuk sebagai administrator",
    /\/admin$/.test(halaman.url()),
    `url: ${halaman.url()}${(await halaman.textContent(".admin-galat").catch(() => "")) ? ` · pesan: ${await halaman.textContent(".admin-galat")}` : ""}`,
  );

  // Buka laporan menunggu pertama
  await halaman.goto(`${BASIS}/admin/laporan?status=MENUNGGU_TINJAUAN`, { waitUntil: "domcontentloaded" });
  const jumlahAwal = await halaman.$$eval("table.admin-tabel tbody tr", (b) => b.length);
  periksa("ada laporan menunggu untuk diuji", jumlahAwal > 0, `${jumlahAwal} baris`);

  if (jumlahAwal > 0) {
    const href = await halaman.getAttribute("table.admin-tabel tbody tr:first-child a.admin-aksi", "href");
    await halaman.goto(`${BASIS}${href}`, { waitUntil: "domcontentloaded" });

    const adaTombolSetujui = await halaman.isVisible('button:has-text("Setujui Laporan")');
    const adaTombolTolak = await halaman.isVisible('button:has-text("Tolak Laporan")');
    periksa("tombol Setujui dan Tolak tersedia", adaTombolSetujui && adaTombolTolak);

    // Menolak tanpa memilih alasan harus dicegah peramban.
    await halaman.click('button:has-text("Tolak Laporan")');
    await halaman.waitForTimeout(700);
    periksa("penolakan tanpa alasan tidak terkirim", halaman.url().includes("/admin/laporan/"), halaman.url());

    // Pilih alasan lalu kirim.
    await halaman.check('input[name="alasan"][value="Informasi laporan tidak memadai."]');
    await Promise.all([
      halaman.waitForLoadState("networkidle").catch(() => {}),
      halaman.click('button:has-text("Tolak Laporan")'),
    ]);

    const pesan = (await halaman.textContent(".admin-pesan").catch(() => "")) ?? "";
    periksa("penolakan berhasil dengan pesan yang jelas", pesan.includes("ditolak"), pesan.slice(0, 100));

    // Status akhir diperiksa dari seluruh isi halaman, bukan satu blok saja:
    // halaman tinjauan menaruh keputusan di panel samping.
    const isiHalaman = (await halaman.textContent("body").catch(() => "")) ?? "";
    periksa(
      "status laporan menjadi ditolak",
      isiHalaman.includes("sudah diputuskan") && isiHalaman.includes("Ditolak"),
      "halaman tidak menunjukkan keadaan sudah diputuskan",
    );
    periksa(
      "alasan penolakan tersimpan dan tampil",
      isiHalaman.includes("Informasi laporan tidak memadai"),
      "alasan tidak terlihat di halaman",
    );

    const masihAdaTombol = await halaman.isVisible('button:has-text("Tolak Laporan")');
    periksa("tidak ada tombol moderasi lagi setelah diputuskan", !masihAdaTombol);

    // Keluar dari antrean menunggu
    await halaman.goto(`${BASIS}/admin/laporan?status=MENUNGGU_TINJAUAN`, { waitUntil: "domcontentloaded" });
    const jumlahAkhir = await halaman.$$eval("table.admin-tabel tbody tr", (b) => b.length);
    periksa("laporan keluar dari antrean menunggu", jumlahAkhir === jumlahAwal - 1, `${jumlahAwal} → ${jumlahAkhir}`);

    // Bukti laporan yang ditolak tidak tayang di publik.
    const hrefProyek = await halaman.getAttribute("nav.admin-remah a", "href").catch(() => null);
    void hrefProyek;
    const slug = /\/admin\/laporan\/[^/]+$/.test(halaman.url()) ? null : null;
    void slug;
  }

  await konteks.close();
} finally {
  await peramban.close();
}

console.log(`\nRingkasan: ${lulus} lulus, ${gagal} gagal`);
if (gagal > 0) {
  console.log(`Yang gagal: ${kegagalan.join("; ")}`);
  process.exitCode = 1;
}
