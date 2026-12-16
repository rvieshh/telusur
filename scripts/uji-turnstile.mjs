/**
 * Uji nyata Cloudflare Turnstile lewat aplikasi yang sedang berjalan.
 *
 *   BASIS_UJI=https://telusur.hubina.net SLUG_ARSIP=<slug> node scripts/uji-turnstile.mjs
 *
 * Semua kiriman diarahkan ke proyek yang SUDAH DIARSIPKAN: pemeriksaan proyek
 * terarsip (409) berjalan SETELAH Turnstile, jadi jawaban 409 membuktikan token
 * diterima — tanpa membuat satu baris laporan pun.
 *
 * ⛔ Tidak mencetak nilai token atau kunci; hanya statusnya.
 */
import { BASIS, CHROME, muatChromium } from "./uji-alat.mjs";

const { buatPencatat } = await import("./uji-alat.mjs");
const { periksa, ringkas } = buatPencatat();
const slug = process.env.SLUG_ARSIP ?? "";
if (slug === "") {
  console.error("Setel SLUG_ARSIP ke slug proyek yang sudah diarsipkan.");
  process.exit(1);
}

const chromium = await muatChromium();
const peramban = await chromium.launch({ executablePath: CHROME, args: ["--no-sandbox"] });
const konteks = await peramban.newContext();
const halaman = await konteks.newPage();

const kirim = async (token) => {
  const badan = { projectSlug: slug, claimedProgress: "50" };
  if (token !== null) badan["cf-turnstile-response"] = token;
  const jawab = await halaman.request.post(`${BASIS}/api/reports`, {
    headers: { Origin: BASIS },
    multipart: badan,
  });
  const isi = await jawab.json().catch(() => ({}));
  return { status: jawab.status(), pesan: String(isi.pesan ?? "").slice(0, 110) };
};

try {
  console.log("\n— Widget tampil? —");
  await halaman.goto(`${BASIS}/lapor`, { waitUntil: "domcontentloaded" });
  await halaman.waitForSelector('iframe[src*="challenges.cloudflare.com"]', { timeout: 25000 }).catch(() => {});
  const adaWidget = (await halaman.$$('iframe[src*="challenges.cloudflare.com"]')).length > 0;
  periksa("widget Turnstile termuat di halaman lapor", adaWidget);
  periksa("halaman menyatakan pemeriksaan keamanan aktif", !((await halaman.textContent("body")) ?? "").includes("belum aktif"));

  console.log("\n— Tanpa token —");
  const tanpaToken = await kirim(null);
  periksa("kiriman tanpa token ditolak (403)", tanpaToken.status === 403, `status ${tanpaToken.status} · ${tanpaToken.pesan}`);

  console.log("\n— Token palsu —");
  const palsu = await kirim("token-palsu-uji-fase07");
  periksa("token tidak sah ditolak (403)", palsu.status === 403, `status ${palsu.status} · ${palsu.pesan}`);
  periksa("pesan penolakan berbahasa Indonesia", /keamanan/i.test(palsu.pesan), palsu.pesan);

  console.log("\n— Token sah dari widget —");
  let token = "";
  for (let i = 0; i < 40; i += 1) {
    token = await halaman.evaluate(() => window.turnstile?.getResponse?.() ?? "");
    if (token.length > 20) break;
    await halaman.waitForTimeout(1000);
  }
  if (token.length <= 20) {
    periksa("token diperoleh dari widget", false, "widget tidak menghasilkan token dalam 40 detik");
  } else {
    periksa("token diperoleh dari widget", true);
    const sekali = await kirim(token);
    periksa("token sah LOLOS pemeriksaan (ditolak 409 karena proyek terarsip, bukan 403)", sekali.status === 409, `status ${sekali.status} · ${sekali.pesan}`);
    const ulang = await kirim(token);
    periksa("token yang SAMA dipakai ulang ditolak (403)", ulang.status === 403, `status ${ulang.status} · ${ulang.pesan}`);
  }
} catch (galat) {
  periksa("uji berjalan tanpa galat tak terduga", false, galat instanceof Error ? galat.message : String(galat));
} finally {
  await peramban.close();
  ringkas();
}
