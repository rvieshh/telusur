"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { periksaCsrf, wajibAdminAksi } from "@/admin/auth";
import { ModerasiTidakSah, setujuiLaporan, tolakLaporan } from "@/moderation/operations";

/**
 * Aksi moderasi dari panel admin.
 *
 * Setiap aksi memeriksa ulang, di server: sesi admin yang sah, token CSRF
 * sesi itu, dan keadaan laporan yang berlaku. Operasi sebenarnya ada di
 * `src/moderation/operations.ts` (Fase 04) — panel ini hanya antarmuka.
 *
 * ⛔ Peramban tidak pernah mengirim "laporan ini disetujui"; yang dikirim hanya
 * identitas laporan dan keputusan, lalu server yang memutuskan.
 */

function pesanGalat(galat: unknown): string {
  if (galat instanceof ModerasiTidakSah) {
    return galat.message;
  }
  return "Tindakan gagal diproses. Coba lagi sebentar lagi.";
}

export async function setujuiAction(formData: FormData): Promise<void> {
  const sesi = await wajibAdminAksi();
  const id = String(formData.get("id") ?? "");

  if (!periksaCsrf(sesi, formData.get("csrf"))) {
    redirect(`/admin/laporan/${id}?pesan=${encodeURIComponent("Sesi tidak sah. Muat ulang halaman lalu coba lagi.")}`);
  }

  let tujuan = `/admin/laporan/${id}?pesan=`;
  try {
    const hasil = await setujuiLaporan(id, { oleh: sesi.admin.email });
    const tambahan =
      hasil.hitungUlang?.berubah === true
        ? `Laporan disetujui dan pemantauan proyek dihitung ulang (status: ${hasil.hitungUlang.sekarang.status}).`
        : "Laporan disetujui, tetapi tidak mengubah angka pemantauan karena buktinya belum memenuhi syarat kontribusi.";
    tujuan += encodeURIComponent(tambahan);
  } catch (galat) {
    tujuan += encodeURIComponent(pesanGalat(galat));
  }

  revalidatePath("/admin/laporan");
  revalidatePath(`/admin/laporan/${id}`);
  revalidatePath("/admin");
  revalidatePath("/");
  redirect(tujuan);
}

export async function tolakAction(formData: FormData): Promise<void> {
  const sesi = await wajibAdminAksi();
  const id = String(formData.get("id") ?? "");
  const alasanDipilih = String(formData.get("alasan") ?? "").trim();
  const alasanLain = String(formData.get("alasanLain") ?? "").trim();
  const alasan = alasanDipilih === "Alasan lainnya" ? alasanLain : alasanDipilih;

  if (!periksaCsrf(sesi, formData.get("csrf"))) {
    redirect(`/admin/laporan/${id}?pesan=${encodeURIComponent("Sesi tidak sah. Muat ulang halaman lalu coba lagi.")}`);
  }

  let tujuan = `/admin/laporan/${id}?pesan=`;
  try {
    await tolakLaporan(id, { oleh: sesi.admin.email, alasan });
    tujuan += encodeURIComponent("Laporan ditolak. Buktinya tetap privat dan tidak dihapus.");
  } catch (galat) {
    tujuan += encodeURIComponent(pesanGalat(galat));
  }

  revalidatePath("/admin/laporan");
  revalidatePath(`/admin/laporan/${id}`);
  revalidatePath("/admin");
  redirect(tujuan);
}
