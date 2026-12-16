"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";

import { periksaCsrf, wajibAdminAksi } from "@/admin/auth";
import { db } from "@/db/client";
import { projects } from "@/db/schema";
import { appendAuditEntry } from "@/db/audit";
import { hitungUlangDalamTransaksi } from "@/engine/recalculate";

/**
 * Memperbarui progres resmi sebuah proyek.
 *
 * Urutannya disengaja dan penting:
 *   1. sesi admin + token CSRF diperiksa di server;
 *   2. masukan divalidasi (bilangan bulat 0–100, alasan wajib);
 *   3. dalam SATU transaksi: progres resmi disimpan, peristiwa audit ditulis,
 *      lalu pemantauan proyek dihitung ulang. Kalau salah satu gagal, tidak ada
 *      yang tersimpan — tidak ada progres "setengah jalan";
 *   4. halaman publik yang terpengaruh diminta menggambar ulang.
 *
 * ⛔ Angka pemantauan tidak pernah diterima dari peramban. Yang datang dari
 * peramban hanya progres resmi dan alasannya.
 */
export async function perbaruiProgresAction(formData: FormData): Promise<void> {
  const sesi = await wajibAdminAksi();
  const slug = String(formData.get("slug") ?? "");
  const progresMentah = String(formData.get("progres") ?? "");
  const alasan = String(formData.get("alasan") ?? "").trim();

  const kembali = (pesan: string) =>
    `/admin/proyek/${encodeURIComponent(slug)}?pesan=${encodeURIComponent(pesan)}`;

  if (!periksaCsrf(sesi, formData.get("csrf"))) {
    redirect(kembali("Sesi tidak sah. Muat ulang halaman lalu coba lagi."));
  }

  const progres = Number(progresMentah);
  if (!Number.isInteger(progres) || progres < 0 || progres > 100) {
    redirect(kembali("Progres harus bilangan bulat antara 0 dan 100."));
  }
  if (alasan.length < 8) {
    redirect(kembali("Alasan pembaruan wajib diisi, minimal 8 karakter, supaya perubahan bisa dipertanggungjawabkan."));
  }

  let hasil: string;
  try {
    hasil = await db.transaction(async (tx) => {
      const [baris] = await tx
        .select({ id: projects.id, officialProgress: projects.officialProgress, name: projects.name })
        .from(projects)
        .where(eq(projects.slug, slug))
        .limit(1)
        .for("update");

      if (baris === undefined) {
        return "Proyek tidak ditemukan.";
      }
      if (baris.officialProgress === progres) {
        return `Progres resmi ${baris.name} sudah ${progres}%. Tidak ada yang diubah.`;
      }

      const waktu = new Date();
      await tx
        .update(projects)
        .set({ officialProgress: progres, updatedAt: waktu })
        .where(eq(projects.id, baris.id));

      await appendAuditEntry(tx, {
        projectId: baris.id,
        eventType: "SOURCE_UPDATED",
        payload: {
          perubahan: "progres_resmi",
          dari: baris.officialProgress,
          ke: progres,
          alasan,
          admin: sesi.admin.email,
        },
        createdAt: waktu,
      });

      // Hitung ulang di dalam transaksi yang sama: status pemantauan dan
      // jejak auditnya tidak bisa berpisah dari perubahan progresnya.
      const ulang = await hitungUlangDalamTransaksi(tx, baris.id, waktu);

      return `Progres resmi ${baris.name} diperbarui ${baris.officialProgress}% → ${progres}%. Status pemantauan: ${ulang.sekarang.status}${ulang.berubah ? " (berubah)" : ""}.`;
    });
  } catch (galat) {
    console.error("Gagal memperbarui progres:", galat instanceof Error ? galat.message : galat);
    redirect(kembali("Pembaruan gagal disimpan. Tidak ada perubahan yang berlaku."));
  }

  revalidatePath("/admin/proyek");
  revalidatePath(`/admin/proyek/${slug}`);
  revalidatePath("/admin");
  revalidatePath("/");
  revalidatePath(`/proyek/${slug}`);
  redirect(kembali(hasil));
}
