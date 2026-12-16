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
 */
export const dynamic = "force-dynamic";

const NAMA_COOKIE = "telusur_perangkat";
/** Batas kasar ukuran permintaan, diperiksa sebelum badannya dibaca. */
const BATAS_PERMINTAAN_BYTES = 24 * 1024 * 1024;

function jawab(pesan: string, status: number, tambahan?: Record<string, unknown>) {
  return Response.json({ pesan, ...tambahan }, { status });
}

export async function POST(request: Request) {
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

  const slug = form.get("projectSlug");
  if (typeof slug !== "string" || slug.trim() === "") {
    return jawab("Pilih proyek yang dilaporkan terlebih dahulu.", 400);
  }

  const [proyek] = await db
    .select({ id: projects.id, slug: projects.slug, name: projects.name, latitude: projects.latitude, longitude: projects.longitude })
    .from(projects)
    .where(eq(projects.slug, slug.trim()))
    .limit(1);
  if (proyek === undefined) {
    return jawab("Proyek yang dipilih tidak ditemukan.", 404);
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
        new URL(request.url).protocol === "https:" ? "; Secure" : ""
      }`,
    );
    return respons;
  } catch (galat) {
    if (galat instanceof LaporanDitolak) {
      return jawab(galat.message, galat.kode === "GAGAL_SIMPAN" ? 500 : 429);
    }
    console.error("Pengiriman laporan gagal:", galat);
    return jawab(
      "Laporan gagal disimpan karena gangguan di server. Data yang Anda isi masih ada — silakan coba lagi.",
      500,
    );
  }
}
