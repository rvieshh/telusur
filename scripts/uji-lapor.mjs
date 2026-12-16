/**
 * Uji ujung-ke-ujung pengiriman laporan warga.
 *
 * Semuanya lewat HTTP ke aplikasi yang benar-benar jalan — bukan memanggil
 * fungsi internal. Yang diperiksa termasuk skenario gagal, karena rute yang
 * hanya diuji dengan kiriman benar akan lolos walau validasinya mati.
 *
 * Kiriman uji diberi catatan bertanda "UJI OTOMATIS" supaya jelas bukan data
 * demonstrasi yang disetujui, dan karena rantai audit bersifat append-only,
 * barisnya TIDAK dihapus setelah uji — hanya ditandai.
 */
import { createHash } from "node:crypto";
import sharp from "sharp";

const DASAR = process.env.DASAR ?? "http://127.0.0.1:3100";
const SLUG = process.env.SLUG ?? "rehabilitasi-jalan-gatot-subroto-barat";
let gagal = 0;

function cek(nama, lulus, detail) {
  if (!lulus) gagal += 1;
  console.log(`${lulus ? "LULUS" : "GAGAL"}  ${nama} — ${detail}`);
}

const jar = new Map();
function simpanCookie(respons) {
  for (const item of respons.headers.getSetCookie?.() ?? []) {
    const [pasangan] = item.split(";");
    const [nama, nilai] = pasangan.split("=");
    if (nama && nilai) jar.set(nama.trim(), nilai);
  }
}
function cookieHeader() {
  return [...jar.entries()].map(([k, v]) => `${k}=${v}`).join("; ");
}

async function foto(warna, lebar = 320, tinggi = 240) {
  const bytes = await sharp({
    create: { width: lebar, height: tinggi, channels: 3, background: warna },
  })
    .jpeg({ quality: 80 })
    .toBuffer();
  return new Blob([new Uint8Array(bytes)], { type: "image/jpeg" });
}

async function kirim({ slug = SLUG, progress, lat, lon, akurasi, catatan, anonim = "ya", nama, foto: daftarFoto = [], pernyataan = "ya", jenisFoto }) {
  const data = new FormData();
  data.set("projectSlug", slug);
  if (progress !== undefined) data.set("claimedProgress", progress);
  if (lat !== undefined) data.set("latitude", lat);
  if (lon !== undefined) data.set("longitude", lon);
  if (akurasi !== undefined) data.set("accuracyMeters", akurasi);
  if (catatan !== undefined) data.set("note", catatan);
  data.set("isAnonymous", anonim);
  if (nama !== undefined) data.set("displayName", nama);
  data.set("pernyataan", pernyataan);
  for (const item of daftarFoto) {
    data.append("photos", item, "foto.jpg");
  }
  if (jenisFoto === "bukan-gambar") {
    data.append("photos", new Blob([new Uint8Array([0x68, 0x65, 0x6c, 0x6c, 0x6f])], { type: "image/jpeg" }), "palsu.jpg");
  }
  const respons = await fetch(`${DASAR}/api/reports`, {
    method: "POST",
    body: data,
    headers: jar.size > 0 ? { cookie: cookieHeader() } : {},
  });
  simpanCookie(respons);
  const isi = await respons.json().catch(() => ({}));
  return { status: respons.status, isi };
}

const dasar = {
  progress: "44",
  lat: "-8.65830",
  lon: "115.18780",
  akurasi: "22",
  catatan: "UJI OTOMATIS — permukaan jalan berlubang di sisi utara.",
};

console.log("== kiriman yang harus DITERIMA ==");
const sah = await kirim({ ...dasar, foto: [await foto({ r: 120, g: 90, b: 60 })] });
cek("kiriman sah diterima", sah.status === 200, `status=${sah.status} rujukan=${sah.isi.rujukan ?? "-"}`);
cek("rujukan publik berformat TLR-", /^TLR-[0-9A-F]{8}$/.test(sah.isi.rujukan ?? ""), sah.isi.rujukan ?? "-");
cek("status awal menunggu tinjauan", sah.isi.status === "MENUNGGU_TINJAUAN", sah.isi.status ?? "-");
cek("server mencatat waktunya sendiri", typeof sah.isi.waktu === "string" && sah.isi.waktu.endsWith("Z"), sah.isi.waktu ?? "-");
cek("identitas proyek ikut dikembalikan", sah.isi.proyek?.slug === SLUG, sah.isi.proyek?.slug ?? "-");

console.log("\n== kiriman yang harus DITOLAK ==");
const tanpaLokasi = await kirim({ ...dasar, lat: undefined, lon: undefined, foto: [await foto({ r: 10, g: 200, b: 10 })], catatan: "UJI OTOMATIS tanpa lokasi" });
cek("tanpa lokasi ditolak", tanpaLokasi.status === 400, `status=${tanpaLokasi.status}: ${tanpaLokasi.isi.pesan ?? "-"}`);

const tanpaProgress = await kirim({ ...dasar, progress: undefined, foto: [await foto({ r: 10, g: 10, b: 200 })], catatan: "UJI OTOMATIS tanpa progress" });
cek("tanpa progress ditolak", tanpaProgress.status === 400, `status=${tanpaProgress.status}: ${tanpaProgress.isi.pesan ?? "-"}`);

const progressKosong = await kirim({ ...dasar, progress: "", foto: [await foto({ r: 200, g: 10, b: 10 })], catatan: "UJI OTOMATIS progress kosong" });
cek("progress kosong tidak dianggap 0", progressKosong.status === 400, `status=${progressKosong.status}: ${progressKosong.isi.pesan ?? "-"}`);

const tanpaFoto = await kirim({ ...dasar, catatan: "UJI OTOMATIS tanpa foto" });
cek("tanpa foto ditolak", tanpaFoto.status === 400, `status=${tanpaFoto.status}: ${tanpaFoto.isi.pesan ?? "-"}`);

const bukanGambar = await kirim({ ...dasar, jenisFoto: "bukan-gambar", catatan: "UJI OTOMATIS berkas palsu" });
cek("berkas yang isinya bukan gambar ditolak", bukanGambar.status === 400, `status=${bukanGambar.status}: ${bukanGambar.isi.pesan ?? "-"}`);

const slugSalah = await kirim({ ...dasar, slug: "proyek-yang-tidak-ada", foto: [await foto({ r: 90, g: 90, b: 90 })], catatan: "UJI OTOMATIS slug salah" });
cek("proyek tidak dikenal ditolak", slugSalah.status === 404, `status=${slugSalah.status}: ${slugSalah.isi.pesan ?? "-"}`);

const catatanPanjang = await kirim({ ...dasar, catatan: "UJI OTOMATIS " + "x".repeat(600), foto: [await foto({ r: 60, g: 60, b: 60 })] });
cek("catatan melebihi batas ditolak", catatanPanjang.status === 400, `status=${catatanPanjang.status}: ${catatanPanjang.isi.pesan ?? "-"}`);

const tanpaPernyataan = await kirim({ ...dasar, pernyataan: "tidak", foto: [await foto({ r: 61, g: 61, b: 61 })], catatan: "UJI OTOMATIS tanpa pernyataan" });
cek("tanpa pernyataan ditolak", tanpaPernyataan.status === 400, `status=${tanpaPernyataan.status}: ${tanpaPernyataan.isi.pesan ?? "-"}`);

console.log("\n== pengiriman berulang (perangkat yang sama) ==");
const cepat = await kirim({ ...dasar, catatan: "UJI OTOMATIS kiriman cepat", foto: [await foto({ r: 30, g: 30, b: 30 })] });
cek("kiriman kedua dari perangkat sama ditolak", cepat.status === 429, `status=${cepat.status}: ${cepat.isi.pesan ?? "-"}`);

console.log(`\n${gagal === 0 ? "SEMUA LULUS" : `${gagal} GAGAL`}`);
process.exit(gagal === 0 ? 0 : 1);
