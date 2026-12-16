import { randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { and, eq } from "drizzle-orm";

import { db } from "@/db/client";
import { projects } from "@/db/schema";
import { distanceMeters } from "@/lib/geo";
import { hashDeviceToken } from "@/privacy/deviceToken";
import { configuration } from "@/config";
import { periksaBerkasUnggahan } from "@/storage/policy";
import { kirimLaporan, LaporanDitolak, type BerkasSah } from "@/reports/submit";
import { alamatIpPermintaan, catatPeristiwaIp, periksaBatasLaju } from "@/reports/limits";
import { turnstileAktif, verifikasiTurnstile } from "@/reports/turnstile";
import {
  asalDiizinkan,
  periksaCatatan,
  periksaJumlahFoto,
  periksaKetelitian,
  periksaKoordinat,
  periksaNamaTampilan,
  periksaPernyataan,
  periksaProgress,
} from "@/reports/validate";

/**
 * Penerimaan laporan warga.
 *
 * Server TIDAK mempercayai satu pun nilai dari peramban. Setiap angka, teks,
 * dan berkas diperiksa ulang di sini: rentang progress, rentang koordinat,
 * panjang catatan, jumlah foto, jenis berkas dari ISI berkasnya, ukuran, dan
 * dimensi setelah didekode. Nama berkas kiriman tidak pernah dipakai sebagai
 * jalur penyimpanan — kunci penyimpanan dibuat server.
 *
 * Urutan pemeriksaan disengaja: yang MURAH lebih dulu, yang MAHAL belakangan.
 * Jebakan, batas laju, dan Turnstile semuanya diperiksa sebelum satu byte pun
 * gambar didekode, sehingga kiriman bot tidak pernah menghasilkan baris laporan
 * maupun berkas bukti.
 */
export const dynamic = "force-dynamic";

const NAMA_COOKIE = "telusur_perangkat";
/** Batas kasar ukuran permintaan, diperiksa sebelum badannya dibaca. */
const BATAS_PERMINTAAN_BYTES = 24 * 1024 * 1024;

/**
 * Nama kolom jebakan (honeypot).
 *
 * Sengaja bukan nama yang lazim diisi pengelola kata sandi peramban ("name",
 * "email", "url"), supaya pengisian otomatis yang sah tidak ikut terisi dan
 * pengguna sungguhan tidak terkena.
 */
const KOLOM_JEBAKAN = "situs_web";

function jawab(pesan: string, status: number, tambahan?: Record<string, unknown>) {
  return Response.json({ pesan, ...tambahan }, { status });
}

/**
 * Apakah permintaan ini sampai lewat HTTPS.
 *
 * Di belakang proksi balik, `request.url` di aplikasi masih `http` — jadi header
 * `X-Forwarded-Proto` dari nginx ikut diperiksa. Tanpa ini, cookie perangkat
 * tidak pernah mendapat penanda `Secure` walau situsnya sudah HTTPS.
 */
function protokolAman(request: Request): boolean {
  const dariProksi = request.headers.get("x-forwarded-proto");
  if (dariProksi !== null && dariProksi !== "") {
    return (dariProksi.split(",")[0] ?? "").trim().toLowerCase() === "https";
  }
  return new URL(request.url).protocol === "https:";
}

export async function POST(request: Request) {
  // Alamat IP dibaca sekali di awal supaya jalur gagal pun bisa dicatat.
  const { ip, tepercaya } = alamatIpPermintaan(request.headers);

  const respons = await tangani(request, ip, tepercaya);

  // Percobaan gagal ikut dihitung supaya percobaan berulang bisa dibatasi.
  // Percobaan yang berhasil dicatat di dalam `tangani`.
  if (respons.status >= 400) {
    await catatPeristiwaIp(db, ip, tepercaya, false).catch(() => {});
  }

  return respons;
}

async function tangani(request: Request, ip: string | null, tepercaya: boolean): Promise<Response> {
  const panjang = Number(request.headers.get("content-length") ?? "0");
  if (Number.isFinite(panjang) && panjang > BATAS_PERMINTAAN_BYTES) {
    return jawab("Ukuran kiriman melebihi batas yang diizinkan.", 413);
  }

  const host = request.headers.get("host");
  if (
    !asalDiizinkan(request.headers.get("origin"), request.headers.get("sec-fetch-site"), host)
  ) {
    return jawab("Permintaan berasal dari situs yang tidak diizinkan.", 403);
  }

  /*
   * Identitas perangkat: token acak yang dibuat server, disimpan di cookie
   * httpOnly, dan HANYA disimpan sebagai HMAC di basis data. Token mentahnya
   * tidak pernah masuk basis data, dan hash-nya tidak pernah tampil di publik.
   */
  const jar = await cookies();
  const tokenAda = jar.get(NAMA_COOKIE)?.value;
  const token = tokenAda !== undefined && tokenAda.length >= 32 ? tokenAda : randomBytes(24).toString("hex");
  const deviceTokenHash = hashDeviceToken(token);

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return jawab("Format kiriman tidak dikenali.", 400);
  }

  /*
   * Lapisan A — jebakan.
   *
   * Kolomnya tidak terlihat manusia, tidak bisa dijangkau Tab, dan disembunyikan
   * dari teknologi bantu. Yang mengisinya hampir pasti skrip. Kiriman seperti itu
   * dibalas seperti kiriman tidak sah biasa — tanpa menjelaskan kolom mana yang
   * menipu, dan ⛔ tanpa membuat baris laporan atau berkas bukti apa pun.
   */
  const jebakan = form.get(KOLOM_JEBAKAN);
  if (typeof jebakan === "string" && jebakan.trim() !== "") {
    return jawab("Laporan tidak dapat diproses. Silakan muat ulang halaman dan coba lagi.", 400);
  }

  const slug = form.get("projectSlug");
  if (typeof slug !== "string" || slug.trim() === "") {
    return jawab("Pilih proyek yang dilaporkan terlebih dahulu.", 400);
  }

  /*
   * Lapisan C — batas laju, diperiksa sebelum pekerjaan mahal apa pun.
   * Batas perangkat selalu berlaku; batas per-IP hanya berlaku kalau alamatnya
   * benar-benar datang lewat proksi balik kita (lihat `alamatIpPermintaan`).
   */
  const batas = await periksaBatasLaju({ ip, ipTepercaya: tepercaya, deviceTokenHash });
  if (!batas.ok) {
    const respons = jawab(batas.pesan, 429);
    respons.headers.set("Retry-After", String(batas.retryAfterDetik));
    return respons;
  }

  /*
   * Lapisan B — Cloudflare Turnstile.
   *
   * Kalau kuncinya sudah dipasang, pemeriksaan ini WAJIB dan tidak ada jalan
   * melewatinya dari peramban. Kalau kuncinya belum ada, lapisan ini belum aktif
   * — dan itu dinyatakan terbuka di halaman pelaporan, bukan diam-diam dianggap
   * aman.
   */
  if (turnstileAktif()) {
    const tokenTurnstile = form.get("cf-turnstile-response");
    const hasil = await verifikasiTurnstile(typeof tokenTurnstile === "string" ? tokenTurnstile : null, ip);
    if (!hasil.ok) {
      return jawab(hasil.pesan, 403);
    }
  }

  const [proyek] = await db
    .select({
      id: projects.id,
      slug: projects.slug,
      name: projects.name,
      latitude: projects.latitude,
      longitude: projects.longitude,
      archivedAt: projects.archivedAt,
    })
    .from(projects)
    .where(eq(projects.slug, slug.trim()))
    .limit(1);
  if (proyek === undefined) {
    return jawab("Proyek yang dipilih tidak ditemukan.", 404);
  }
  // Proyek yang diarsipkan tidak menerima laporan baru — tetapi laporan lamanya
  // tetap tersimpan dan tetap bisa ditinjau administrator.
  if (proyek.archivedAt !== null) {
    return jawab("Proyek ini sudah diarsipkan dan tidak menerima laporan baru.", 409);
  }

  const progress = periksaProgress(form.get("claimedProgress"));
  if (!progress.sah) {
    return jawab(progress.pesan, 400);
  }

  const koordinat = periksaKoordinat(form.get("latitude"), form.get("longitude"));
  if (!koordinat.sah) {
    return jawab(koordinat.pesan, 400);
  }

  const ketelitian = periksaKetelitian(form.get("accuracyMeters"));
  if (!ketelitian.sah) {
    return jawab(ketelitian.pesan, 400);
  }

  const catatan = periksaCatatan(form.get("note"));
  if (!catatan.sah) {
    return jawab(catatan.pesan, 400);
  }

  const anonim = form.get("isAnonymous") !== "tidak";
  const namaTampilan = periksaNamaTampilan(form.get("displayName"), anonim);
  if (!namaTampilan.sah) {
    return jawab(namaTampilan.pesan, 400);
  }

  const pernyataan = periksaPernyataan(form.get("pernyataan"));
  if (!pernyataan.sah) {
    return jawab(pernyataan.pesan, 400);
  }

  const berkasMentah = form.getAll("photos").filter((item): item is File => item instanceof File);
  const jumlah = periksaJumlahFoto(berkasMentah.length, configuration.EVIDENCE_MAX_PER_REPORT);
  if (!jumlah.sah) {
    return jawab(jumlah.pesan, 400);
  }

  // Baru di sini pekerjaan mahal dimulai: setiap gambar didekode dan diperiksa.
  const berkas: BerkasSah[] = [];
  for (const item of berkasMentah) {
    const bytes = Buffer.from(await item.arrayBuffer());
    const periksa = await periksaBerkasUnggahan(bytes, berkas.length);
    if (!periksa.sah) {
      return jawab(`Foto ditolak: ${periksa.alasan}.`, 400);
    }
    berkas.push({ bytes, format: periksa.format, lebar: periksa.lebar, tinggi: periksa.tinggi });
  }

  // Jarak dihitung di server dari koordinat yang sudah divalidasi, bukan
  // diterima dari klien. Kebijakan jarak yang berlaku tidak diubah di sini.
  const jarak = distanceMeters(
    { latitude: koordinat.nilai.latitude, longitude: koordinat.nilai.longitude },
    { latitude: proyek.latitude, longitude: proyek.longitude },
  );

  try {
    const hasil = await kirimLaporan({
      projectId: proyek.id,
      projectSlug: proyek.slug,
      claimedProgress: progress.nilai,
      latitude: koordinat.nilai.latitude,
      longitude: koordinat.nilai.longitude,
      accuracyMeters: ketelitian.nilai,
      distanceMeters: jarak,
      note: catatan.nilai,
      isAnonymous: anonim,
      pseudonym: namaTampilan.nilai,
      deviceTokenHash,
      berkas,
    });

    // Kiriman yang berhasil ikut dihitung untuk batas per-IP.
    await catatPeristiwaIp(db, ip, tepercaya, true).catch(() => {});

    const respons = Response.json({
      pesan: "Laporan Berhasil Dikirim",
      rujukan: hasil.rujukan,
      waktu: hasil.waktu.toISOString(),
      status: hasil.status,
      statusLabel: "Menunggu tinjauan",
      proyek: { nama: proyek.name, slug: proyek.slug },
    });
    respons.headers.append(
      "Set-Cookie",
      `${NAMA_COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=31536000${
        protokolAman(request) ? "; Secure" : ""
      }`,
    );
    return respons;
  } catch (galat) {
    if (galat instanceof LaporanDitolak) {
      const respons = jawab(galat.message, galat.kode === "GAGAL_SIMPAN" ? 500 : 429);
      if (respons.status === 429) {
        respons.headers.set("Retry-After", String(24 * 3600));
      }
      return respons;
    }
    console.error("Pengiriman laporan gagal:", galat);
    return jawab(
      "Laporan gagal disimpan karena gangguan di server. Data yang Anda isi masih ada — silakan coba lagi.",
      500,
    );
  }
}
