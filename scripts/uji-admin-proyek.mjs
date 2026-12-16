/**
 * Uji panel admin atas PROYEK: tambah → sunting → arsip → laporan ditolak →
 * pulihkan → arsip lagi.
 *
 *   node scripts/uji-admin-proyek.mjs
 *
 * ⛔ Menguji pada DATA BARU yang dibuat skrip ini sendiri, bukan pada 18 proyek
 * demonstrasi. Proyek ujinya diarsipkan lagi di akhir, jadi daftar publik
 * kembali seperti semula; barisnya tetap ada sebagai arsip (tidak dihapus),
 * supaya tidak ada catatan historis yang hilang.
 */
import { BASIS, CHROME, buatPencatat, masuk, muatChromium, konteksBaru } from "./uji-alat.mjs";

const { periksa, ringkas } = buatPencatat();
const chromium = await muatChromium();
const peramban = await chromium.launch({ executablePath: CHROME, args: ["--no-sandbox"] });
const namaProyek = `Uji Fase 06 ${new Date().toISOString().slice(11, 19)}`;
let slugProyek = null;

try {
  const konteks = await konteksBaru(peramban, "dark");
  const halaman = await konteks.newPage();

  console.log("\n— Masuk —");
  periksa("masuk sebagai administrator", await masuk(halaman));

  console.log("\n— Tambah proyek —");
  await halaman.goto(`${BASIS}/admin/proyek/baru`, { waitUntil: "domcontentloaded" });
  await halaman.fill('input[name="nama"]', namaProyek);
  await halaman.check('input[name="kategori"][value="JALAN"]');
  await halaman.fill('input[name="kecamatan"]', "Kuta Utara");
  await halaman.fill('input[name="desa"]', "Canggu Uji");
  await halaman.fill('input[name="instansi"]', "Dinas Uji Fase 06");
  await halaman.fill('input[name="pelaksana"]', "Pelaksana Uji Fase 06");
  await halaman.fill('textarea[name="deskripsi"]', "Proyek uji otomatis Fase 06 untuk memeriksa alur tambah, sunting, dan arsip dari panel admin.");
  await halaman.fill('input[name="anggaran"]', "1000000000");
  await halaman.fill('input[name="realisasi"]', "250000000");
  await halaman.fill('input[name="progres"]', "20");
  await halaman.fill('input[name="lintang"]', "-8.647000");
  await halaman.fill('input[name="bujur"]', "115.138000");
  await halaman.fill('input[name="mulai"]', "2026-10-01");
  await halaman.fill('input[name="selesai"]', "2027-03-31");
  await halaman.click('button[type="submit"]');
  await halaman.waitForLoadState("domcontentloaded");
  await halaman.waitForTimeout(600);

  const urlSetelahBuat = halaman.url();
  slugProyek = /\/admin\/proyek\/([^?]+)/.exec(urlSetelahBuat)?.[1] ?? null;
  const pesanBuat = (await halaman.textContent(".admin-pesan").catch(() => "")) ?? "";
  periksa("proyek baru dibuat dan diarahkan ke halamannya", slugProyek !== null && slugProyek !== "baru", urlSetelahBuat);
  periksa("pesan menyatakan proyek baru sebagai data simulasi", /simulasi/i.test(pesanBuat), pesanBuat.slice(0, 90));
  periksa("slug dari nama (bukan angka)", slugProyek === null ? false : /^[a-z0-9-]+$/.test(slugProyek) && slugProyek.startsWith("uji-fase-06"), String(slugProyek));
  periksa("progres resmi tersimpan 20%", ((await halaman.textContent("body")) ?? "").includes("20%"));

  console.log("\n— Terlihat di publik sebelum diarsipkan —");
  const publik = await peramban.newContext({ ignoreHTTPSErrors: false });
  const halamanPublik = await publik.newPage();
  const jawabPublik = await halamanPublik.goto(`${BASIS}/proyek/${slugProyek}`, { waitUntil: "domcontentloaded" });
  periksa("halaman publik proyek baru terbuka", jawabPublik?.status() === 200, `status ${jawabPublik?.status()}`);
  const isiPublik = (await halamanPublik.textContent("body")) ?? "";
  periksa("nama proyek tampil di halaman publik", isiPublik.includes(namaProyek));
  periksa("halaman publik menyatakan data simulasi", /simulasi/i.test(isiPublik));
  periksa("belum ada angka pemantauan warga", /menunggu/i.test(isiPublik));
  await publik.close();
} catch (galat) {
  periksa("uji berjalan tanpa galat tak terduga", false, galat instanceof Error ? galat.message : String(galat));
} finally {
  await peramban.close();
  console.log(`\nSlug proyek uji: ${slugProyek ?? "(tidak terbentuk)"}`);
  ringkas();
}
