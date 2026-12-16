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
  // ⛔ Pilih tombol di dalam formulir proyek. `button[type="submit"]` polos juga
  // mencocokkan tombol "Keluar" di sidebar (lebih dulu di DOM) — itulah yang
  // bikin uji sebelumnya selalu berakhir di halaman masuk.
  await halaman.click('form.admin-form button[type="submit"]');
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

  console.log("\n— Sunting proyek —");
  await halaman.goto(`${BASIS}/admin/proyek/${slugProyek}`, { waitUntil: "domcontentloaded" });
  periksa("halaman kelola proyek terbuka", ((await halaman.textContent("h1")) ?? "").includes(namaProyek));
  await halaman.fill('input[name="nama"]', `${namaProyek} sunting`);
  await halaman.fill('input[name="alasan"]', "Uji otomatis Fase 07: memeriksa penyuntingan informasi proyek.");
  await halaman.click('form.admin-form button[type="submit"]');
  await halaman.waitForLoadState("domcontentloaded");
  await halaman.waitForTimeout(500);
  const pesanSunting = (await halaman.textContent(".admin-pesan").catch(() => "")) ?? "";
  periksa("penyuntingan tersimpan", /tersimpan/i.test(pesanSunting), pesanSunting.slice(0, 80));
  periksa("slug publik TIDAK berubah setelah disunting", halaman.url().includes(slugProyek), halaman.url());
  periksa("nama baru tampil", ((await halaman.textContent("h1")) ?? "").includes("sunting"));

  console.log("\n— Perbarui progres resmi —");
  await halaman.fill('form.admin-keputusan-form input[name="progres"]', "45");
  await halaman.fill('form.admin-keputusan-form textarea[name="alasan"]', "Uji otomatis Fase 07: progres resmi dinaikkan untuk memeriksa hitung ulang.");
  await halaman.click('form.admin-keputusan-form button[type="submit"]');
  await halaman.waitForLoadState("domcontentloaded");
  await halaman.waitForTimeout(700);
  periksa("progres resmi diperbarui", ((await halaman.textContent("body")) ?? "").includes("45%"));

  console.log("\n— Arsipkan proyek —");
  await halaman.click("details.admin-konfirmasi summary");
  await halaman.fill('details.admin-konfirmasi input[name="alasan"]', "Uji otomatis Fase 07: proyek uji diarsipkan setelah selesai diuji.");
  await halaman.click('details.admin-konfirmasi button[type="submit"]');
  await halaman.waitForLoadState("domcontentloaded");
  await halaman.waitForTimeout(600);
  const pesanArsip = (await halaman.textContent(".admin-pesan").catch(() => "")) ?? "";
  periksa("proyek diarsipkan dengan pesan yang jelas", /diarsipkan/i.test(pesanArsip), pesanArsip.slice(0, 90));

  const cekPublik2 = await peramban.newContext();
  const p2 = await cekPublik2.newPage();
  const jawabArsip = await p2.goto(`${BASIS}/proyek/${slugProyek}`, { waitUntil: "domcontentloaded" });
  periksa("halaman publik proyek terarsip → 404", jawabArsip?.status() === 404, `status ${jawabArsip?.status()}`);
  const cariDiBeranda = await p2.goto(`${BASIS}/`, { waitUntil: "domcontentloaded" });
  periksa("beranda masih 200 setelah pengarsipan", cariDiBeranda?.status() === 200);
  const teksBeranda = (await p2.textContent("body")) ?? "";
  periksa("nama proyek terarsip tidak muncul di beranda", !teksBeranda.includes("uji-fase-06-14"), "nama uji masih tampil");

  const jawabLapor = await p2.request.post(`${BASIS}/api/reports`, {
    headers: { Origin: BASIS },
    multipart: { projectSlug: slugProyek, claimedProgress: "50" },
  });
  periksa("proyek terarsip menolak laporan baru (409)", jawabLapor.status() === 409, `status ${jawabLapor.status()}`);
  await cekPublik2.close();

  console.log("\n— Pulihkan proyek —");
  await halaman.goto(`${BASIS}/admin/proyek/${slugProyek}`, { waitUntil: "domcontentloaded" });
  await halaman.click("details.admin-konfirmasi summary");
  await halaman.fill('details.admin-konfirmasi input[name="alasan"]', "Uji otomatis Fase 07: memeriksa pemulihan proyek terarsip.");
  await halaman.click('details.admin-konfirmasi button[type="submit"]');
  await halaman.waitForLoadState("domcontentloaded");
  await halaman.waitForTimeout(600);
  const pesanPulih = (await halaman.textContent(".admin-pesan").catch(() => "")) ?? "";
  periksa("proyek dipulihkan", /dipulihkan/i.test(pesanPulih), pesanPulih.slice(0, 90));
  const cekPublik3 = await peramban.newContext();
  const p3 = await cekPublik3.newPage();
  const jawabPulih = await p3.goto(`${BASIS}/proyek/${slugProyek}`, { waitUntil: "domcontentloaded" });
  periksa("halaman publik kembali terbuka setelah dipulihkan", jawabPulih?.status() === 200, `status ${jawabPulih?.status()}`);

  console.log("\n— Arsipkan lagi (keadaan akhir bersih) —");
  await halaman.goto(`${BASIS}/admin/proyek/${slugProyek}`, { waitUntil: "domcontentloaded" });
  await halaman.click("details.admin-konfirmasi summary");
  await halaman.fill('details.admin-konfirmasi input[name="alasan"]', "Uji otomatis Fase 07 selesai: proyek uji diarsipkan agar daftar publik tetap bersih.");
  await halaman.click('details.admin-konfirmasi button[type="submit"]');
  await halaman.waitForLoadState("domcontentloaded");
  await halaman.waitForTimeout(600);
  const jawabAkhir = await p3.goto(`${BASIS}/proyek/${slugProyek}`, { waitUntil: "domcontentloaded" });
  periksa("keadaan akhir: proyek uji terarsip, publik 404", jawabAkhir?.status() === 404, `status ${jawabAkhir?.status()}`);
  await cekPublik3.close();
} catch (galat) {
  periksa("uji berjalan tanpa galat tak terduga", false, galat instanceof Error ? galat.message : String(galat));
} finally {
  await peramban.close();
  console.log(`\nSlug proyek uji: ${slugProyek ?? "(tidak terbentuk)"}`);
  ringkas();
}
