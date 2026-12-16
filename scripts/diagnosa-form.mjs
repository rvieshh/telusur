/**
 * Diagnostik alur formulir panel: apa yang sebenarnya dikirim peramban.
 *
 *   BASIS_UJI=http://127.0.0.1:3100 node scripts/diagnosa-form.mjs
 *
 * ⛔ Tidak pernah mencetak nilai cookie/token — hanya nama dan penandanya,
 * karena itu yang dibutuhkan untuk memahami jalurnya.
 */
import { BASIS, CHROME, masuk, muatChromium } from "./uji-alat.mjs";

const chromium = await muatChromium();
const peramban = await chromium.launch({ executablePath: CHROME, args: ["--no-sandbox"] });
const konteks = await peramban.newContext();
const halaman = await konteks.newPage();

halaman.on("request", (r) => {
  if (r.method() === "POST") {
    console.log(`  → POST ${r.url()}`);
  }
});
halaman.on("response", async (r) => {
  if (r.request().method() === "POST") {
    const h = r.headers();
    console.log(`  ← ${r.status()} location=${h.location ?? "-"}`);
  }
});
halaman.on("console", (m) => {
  if (m.type() === "error") {
    console.log(`  konsol galat: ${m.text().slice(0, 160)}`);
  }
});
halaman.on("pageerror", (e) => console.log(`  galat halaman: ${String(e).slice(0, 200)}`));

console.log("— Masuk —");
console.log(`  berhasil: ${await masuk(halaman)}`);
console.log(`  url: ${halaman.url()}`);

const kuki = await konteks.cookies();
console.log(`— Cookie (${kuki.length}) —`);
for (const k of kuki) {
  console.log(`  ${k.name} · httpOnly=${k.httpOnly} · secure=${k.secure} · sameSite=${k.sameSite} · path=${k.path}`);
}

console.log("— Buka formulir —");
await halaman.goto(`${BASIS}/admin/proyek/baru`, { waitUntil: "domcontentloaded" });
console.log(`  url: ${halaman.url()}`);
const tagForm = await halaman.getAttribute("form.admin-form", "action");
console.log(`  action formulir yang dirender: "${tagForm}"`);
const aksiTersembunyi = await halaman.getAttribute('input[name="aksi"]', "value").catch(() => null);
console.log(`  field aksi tersembunyi: ${aksiTersembunyi}`);
const kukiSekarang = await konteks.cookies();
console.log(`  cookie saat di formulir: ${kukiSekarang.map((k) => k.name).join(", ") || "(tidak ada)"}`);

console.log("— Kirim formulir —");
await halaman.fill('input[name="nama"]', "Diagnosa Formulir");
await halaman.check('input[name="kategori"][value="JALAN"]');
await halaman.fill('input[name="kecamatan"]', "Kuta Utara");
await halaman.fill('input[name="desa"]', "Canggu");
await halaman.fill('input[name="instansi"]', "Dinas Diagnosa");
await halaman.fill('input[name="pelaksana"]', "Pelaksana Diagnosa");
await halaman.fill('textarea[name="deskripsi"]', "Proyek untuk diagnosa alur formulir panel admin Telusur.");
await halaman.fill('input[name="anggaran"]', "1000000000");
await halaman.fill('input[name="realisasi"]', "250000000");
await halaman.fill('input[name="progres"]', "20");
await halaman.fill('input[name="lintang"]', "-8.647");
await halaman.fill('input[name="bujur"]', "115.138");
await halaman.fill('input[name="mulai"]', "2026-10-01");
await halaman.fill('input[name="selesai"]', "2027-03-31");
await halaman.click('form.admin-form button[type="submit"]');
await halaman.waitForTimeout(2500);
console.log(`  url akhir: ${halaman.url()}`);
const pesanTampil = (await halaman.textContent(".admin-pesan, .admin-galat").catch(() => "")) ?? "";
console.log(`  pesan di halaman: ${pesanTampil.trim().slice(0, 160) || "(tidak ada)"}`);

await peramban.close();
