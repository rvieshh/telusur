"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { and, eq, isNull, not } from "drizzle-orm";

import { periksaCsrf, wajibAdminAksi } from "@/admin/auth";
import { db } from "@/db/client";
import { appendAuditEntry } from "@/db/audit";
import { projects } from "@/db/schema";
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

/* ── Menambah, menyunting, mengarsipkan, dan memulihkan proyek (Fase 06) ──── */

const KATEGORI = ["JALAN", "DRAINASE", "SEKOLAH", "DANA_DESA"] as const;
type Kategori = (typeof KATEGORI)[number];

function teks(form: FormData, nama: string): string {
  const nilai = form.get(nama);
  return typeof nilai === "string" ? nilai.trim() : "";
}

/**
 * Angka rupiah: titik/koma/spasi diperlakukan sebagai pemisah ribuan.
 * Dipakai hanya untuk pagu, realisasi, dan progres.
 */
function rupiah(form: FormData, nama: string): number | null {
  const mentah = teks(form, nama).replace(/[^0-9-]/g, "");
  if (mentah === "") {
    return null;
  }
  const nilai = Number(mentah);
  return Number.isFinite(nilai) ? nilai : null;
}

/**
 * Angka desimal: ⛔ TIDAK menghapus titik, karena titik adalah pemisah desimal.
 * Sebelumnya fungsi ini membuang titik sehingga lintang -8.647 menjadi -8647 dan
 * ditolak sebagai di luar rentang — bug yang membuat formulir tidak pernah lolos.
 */
function desimal(form: FormData, nama: string): number | null {
  const mentah = teks(form, nama).replace(",", ".").replace(/\s/g, "");
  if (mentah === "") {
    return null;
  }
  const nilai = Number(mentah);
  return Number.isFinite(nilai) ? nilai : null;
}

/** Slug dari nama: huruf kecil, angka, dan tanda hubung saja. */
function slugDari(nama: string): string {
  return nama
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
}

/** Memastikan slug tidak bertabrakan dengan proyek mana pun, termasuk arsip. */
async function slugUnik(dasar: string): Promise<string> {
  const akar = dasar === "" ? "proyek" : dasar;
  for (let urutan = 0; urutan < 50; urutan += 1) {
    const calon = urutan === 0 ? akar : `${akar}-${urutan + 1}`;
    const [ada] = await db.select({ id: projects.id }).from(projects).where(eq(projects.slug, calon)).limit(1);
    if (ada === undefined) {
      return calon;
    }
  }
  return `${akar}-${Date.now().toString(36)}`;
}

/**
 * Menambah proyek baru.
 *
 * Proyek yang dibuat dari panel DITANDAI sebagai data simulasi di riwayat
 * aktivitasnya: tidak ada informasi resmi pemerintah yang dikarang-karang.
 */
export async function buatProyekAction(formData: FormData): Promise<void> {
  const sesi = await wajibAdminAksi();
  const kembali = (pesan: string) => `/admin/proyek/baru?pesan=${encodeURIComponent(pesan)}`;

  if (!periksaCsrf(sesi, formData.get("csrf"))) {
    redirect(kembali("Sesi tidak sah. Muat ulang halaman lalu coba lagi."));
  }

  const nama = teks(formData, "nama");
  const kategori = teks(formData, "kategori");
  const kecamatan = teks(formData, "kecamatan");
  const desa = teks(formData, "desa");
  const deskripsi = teks(formData, "deskripsi");
  const instansi = teks(formData, "instansi");
  const pelaksana = teks(formData, "pelaksana");
  const anggaran = rupiah(formData, "anggaran");
  const realisasi = rupiah(formData, "realisasi");
  const progres = rupiah(formData, "progres");
  const lintang = desimal(formData, "lintang");
  const bujur = desimal(formData, "bujur");
  const mulai = teks(formData, "mulai");
  const selesai = teks(formData, "selesai");

  if (nama.length < 5) redirect(kembali("Nama proyek minimal 5 karakter."));
  if (!KATEGORI.includes(kategori as Kategori)) redirect(kembali("Kategori wajib dipilih."));
  if (kecamatan === "" || desa === "") redirect(kembali("Kecamatan dan desa wajib diisi."));
  if (deskripsi.length < 20) redirect(kembali("Deskripsi minimal 20 karakter supaya bisa dipertanggungjawabkan."));
  if (instansi === "" || pelaksana === "") redirect(kembali("Instansi dan pelaksana wajib diisi."));
  if (anggaran === null || anggaran <= 0) redirect(kembali("Pagu anggaran harus angka lebih dari nol."));
  if (realisasi === null || realisasi < 0 || realisasi > anggaran)
    redirect(kembali("Realisasi pembayaran harus antara nol dan pagu anggaran."));
  if (progres === null || !Number.isInteger(progres) || progres < 0 || progres > 100)
    redirect(kembali("Progres resmi harus bilangan bulat 0–100."));
  if (lintang === null || lintang < -90 || lintang > 90) redirect(kembali("Lintang harus antara -90 dan 90."));
  if (bujur === null || bujur < -180 || bujur > 180) redirect(kembali("Bujur harus antara -180 dan 180."));

  const tanggalMulai = new Date(`${mulai}T00:00:00+08:00`);
  const tanggalSelesai = new Date(`${selesai}T00:00:00+08:00`);
  if (Number.isNaN(tanggalMulai.getTime()) || Number.isNaN(tanggalSelesai.getTime()))
    redirect(kembali("Tanggal mulai dan target selesai wajib diisi."));
  if (tanggalSelesai <= tanggalMulai) redirect(kembali("Target selesai harus setelah tanggal mulai."));

  const slug = await slugUnik(slugDari(nama));

  try {
    await db.transaction(async (tx) => {
      const [baris] = await tx
        .insert(projects)
        .values({
          slug,
          name: nama,
          category: kategori as Kategori,
          kecamatan,
          desa,
          latitude: lintang,
          longitude: bujur,
          budgetAllocation: anggaran,
          paymentRealization: realisasi,
          contractor: pelaksana,
          fundingSource: instansi,
          startDate: tanggalMulai,
          endDate: tanggalSelesai,
          officialProgress: progres,
          description: deskripsi,
        })
        .returning({ id: projects.id });

      if (baris !== undefined) {
        await appendAuditEntry(tx, {
          projectId: baris.id,
          eventType: "PROJECT_CREATED",
          payload: { slug, name: nama, admin: sesi.admin.email, asal: "data simulasi dari panel" },
          createdAt: new Date(),
        });
      }
    });
  } catch (galat) {
    console.error("Gagal membuat proyek:", galat instanceof Error ? galat.message : galat);
    redirect(kembali("Proyek gagal disimpan. Tidak ada yang berubah."));
  }

  revalidatePath("/admin/proyek");
  revalidatePath("/admin");
  revalidatePath("/");
  redirect(
    `/admin/proyek/${slug}?pesan=${encodeURIComponent(
      "Proyek baru dibuat sebagai data simulasi. Angka pemantauan pertamanya muncul setelah ada laporan warga yang layak dan disetujui.",
    )}`,
  );
}

/**
 * Menyunting informasi proyek.
 *
 * ⛔ `slug` dan `id` internal TIDAK pernah diubah: keduanya rujukan stabil untuk
 * tautan publik, laporan, bukti, dan rantai audit yang sudah ada. Perubahan
 * dicatat lengkap (sebelum → sesudah) di riwayat aktivitas.
 */
export async function suntingProyekAction(formData: FormData): Promise<void> {
  const sesi = await wajibAdminAksi();
  const slug = teks(formData, "slug");
  const kembali = (pesan: string) =>
    `/admin/proyek/${encodeURIComponent(slug)}?pesan=${encodeURIComponent(pesan)}`;

  if (!periksaCsrf(sesi, formData.get("csrf"))) {
    redirect(kembali("Sesi tidak sah. Muat ulang halaman lalu coba lagi."));
  }

  const nama = teks(formData, "nama");
  const kecamatan = teks(formData, "kecamatan");
  const desa = teks(formData, "desa");
  const deskripsi = teks(formData, "deskripsi");
  const instansi = teks(formData, "instansi");
  const pelaksana = teks(formData, "pelaksana");
  const anggaran = rupiah(formData, "anggaran");
  const realisasi = rupiah(formData, "realisasi");
  const target = teks(formData, "selesai");
  const alasan = teks(formData, "alasan");

  if (nama.length < 5) redirect(kembali("Nama proyek minimal 5 karakter."));
  if (kecamatan === "" || desa === "") redirect(kembali("Kecamatan dan desa wajib diisi."));
  if (deskripsi.length < 20) redirect(kembali("Deskripsi minimal 20 karakter."));
  if (instansi === "" || pelaksana === "") redirect(kembali("Instansi dan pelaksana wajib diisi."));
  if (anggaran === null || anggaran <= 0) redirect(kembali("Pagu anggaran harus angka lebih dari nol."));
  if (realisasi === null || realisasi < 0 || realisasi > anggaran)
    redirect(kembali("Realisasi harus antara nol dan pagu."));
  if (alasan.length < 8) redirect(kembali("Alasan penyuntingan wajib diisi, minimal 8 karakter."));

  const tanggalSelesai = new Date(`${target}T00:00:00+08:00`);
  if (Number.isNaN(tanggalSelesai.getTime())) redirect(kembali("Target selesai wajib berupa tanggal yang sah."));

  try {
    await db.transaction(async (tx) => {
      const [sebelum] = await tx
        .select({
          id: projects.id,
          name: projects.name,
          kecamatan: projects.kecamatan,
          desa: projects.desa,
          budgetAllocation: projects.budgetAllocation,
          paymentRealization: projects.paymentRealization,
          contractor: projects.contractor,
          fundingSource: projects.fundingSource,
        })
        .from(projects)
        .where(eq(projects.slug, slug))
        .limit(1)
        .for("update");

      if (sebelum === undefined) {
        throw new Error("Proyek tidak ditemukan.");
      }

      await tx
        .update(projects)
        .set({
          name: nama,
          kecamatan,
          desa,
          description: deskripsi,
          fundingSource: instansi,
          contractor: pelaksana,
          budgetAllocation: anggaran,
          paymentRealization: realisasi,
          endDate: tanggalSelesai,
          updatedAt: new Date(),
        })
        .where(eq(projects.id, sebelum.id));

      await appendAuditEntry(tx, {
        projectId: sebelum.id,
        eventType: "SOURCE_UPDATED",
        payload: {
          perubahan: "informasi_proyek",
          alasan,
          admin: sesi.admin.email,
          sebelum: {
            name: sebelum.name,
            kecamatan: sebelum.kecamatan,
            desa: sebelum.desa,
            budgetAllocation: sebelum.budgetAllocation,
            paymentRealization: sebelum.paymentRealization,
            contractor: sebelum.contractor,
            fundingSource: sebelum.fundingSource,
          },
          sesudah: {
            name: nama,
            kecamatan,
            desa,
            budgetAllocation: anggaran,
            paymentRealization: realisasi,
            contractor: pelaksana,
            fundingSource: instansi,
          },
        },
        createdAt: new Date(),
      });
    });
  } catch (galat) {
    console.error("Gagal menyunting proyek:", galat instanceof Error ? galat.message : galat);
    redirect(kembali("Penyuntingan gagal disimpan. Tidak ada yang berubah."));
  }

  revalidatePath("/admin/proyek");
  revalidatePath(`/admin/proyek/${slug}`);
  revalidatePath("/");
  revalidatePath(`/proyek/${slug}`);
  redirect(kembali("Perubahan informasi proyek tersimpan dan tercatat di riwayat aktivitas."));
}

/**
 * Mengarsipkan atau memulihkan proyek.
 *
 * Satu jalur untuk keduanya karena keduanya kebalikan yang sama. Mengarsipkan
 * hanya mengisi `archived_at`: tidak ada DELETE, sehingga laporan, foto, dan
 * rantai audit proyek tetap utuh dan tetap bisa dibuka administrator.
 */
export async function arsipProyekAction(formData: FormData): Promise<void> {
  const sesi = await wajibAdminAksi();
  const slug = teks(formData, "slug");
  const aksi = teks(formData, "aksi");
  const alasan = teks(formData, "alasan");
  const arsipkan = aksi !== "pulihkan";
  const kembali = (pesan: string) =>
    `/admin/proyek/${encodeURIComponent(slug)}?pesan=${encodeURIComponent(pesan)}`;

  if (!periksaCsrf(sesi, formData.get("csrf"))) {
    redirect(kembali("Sesi tidak sah. Muat ulang halaman lalu coba lagi."));
  }
  if (alasan.length < 8) {
    redirect(kembali("Alasan wajib diisi, minimal 8 karakter, supaya perubahan bisa dipertanggungjawabkan."));
  }

  try {
    await db.transaction(async (tx) => {
      const [baris] = await tx
        .select({ id: projects.id, name: projects.name })
        .from(projects)
        .where(
          and(
            eq(projects.slug, slug),
            arsipkan ? isNull(projects.archivedAt) : not(isNull(projects.archivedAt)),
          ),
        )
        .limit(1)
        .for("update");

      if (baris === undefined) {
        throw new Error(arsipkan ? "Proyek ini sudah diarsipkan." : "Proyek ini tidak sedang diarsipkan.");
      }

      await tx
        .update(projects)
        .set({ archivedAt: arsipkan ? new Date() : null, updatedAt: new Date() })
        .where(eq(projects.id, baris.id));

      await appendAuditEntry(tx, {
        projectId: baris.id,
        eventType: "SOURCE_UPDATED",
        payload: {
          perubahan: arsipkan ? "proyek_diarsipkan" : "proyek_dipulihkan",
          alasan,
          admin: sesi.admin.email,
        },
        createdAt: new Date(),
      });
    });
  } catch (galat) {
    console.error("Gagal mengubah status arsip:", galat instanceof Error ? galat.message : galat);
    redirect(kembali(galat instanceof Error ? galat.message : "Tindakan gagal diproses."));
  }

  revalidatePath("/admin/proyek");
  revalidatePath(`/admin/proyek/${slug}`);
  revalidatePath("/admin");
  revalidatePath("/");
  revalidatePath(`/proyek/${slug}`);
  redirect(
    kembali(
      arsipkan
        ? "Proyek diarsipkan: tidak lagi tampil di publik dan tidak menerima laporan baru. Laporan, foto, dan catatannya tetap tersimpan."
        : "Proyek dipulihkan dan kembali tampil di publik.",
    ),
  );
}
