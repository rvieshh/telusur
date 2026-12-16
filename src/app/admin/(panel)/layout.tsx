import type { ReactNode } from "react";
import { eq, sql } from "drizzle-orm";

import { AdminNav, type ItemNav } from "@/components/admin/AdminNav";
import { wajibAdmin } from "@/admin/auth";
import { db } from "@/db/client";
import { reports } from "@/db/schema";

/**
 * Shell panel admin.
 *
 * ⛔ Otorisasi diperiksa DI SINI, di server, untuk seluruh halaman panel:
 * `wajibAdmin()` membaca cookie sesi, mencocokkannya dengan baris sesi di basis
 * data, dan mengalihkan ke halaman masuk kalau tidak ada. Menyembunyikan tautan
 * di peramban tidak pernah dianggap otorisasi.
 *
 * Panel admin tidak memakai header/footer publik: kelompok ini berada di luar
 * rute `(publik)`, jadi tidak ada satu pun elemen situs publik yang terbawa.
 * Tema tetap satu karena ThemeProvider disediakan akar aplikasi.
 */
export const dynamic = "force-dynamic";

export default async function AdminPanelLayout({ children }: { children: ReactNode }) {
  const sesi = await wajibAdmin();

  const [hitung] = await db
    .select({
      menunggu: sql<number>`count(*) filter (where ${reports.reviewStatus} = 'MENUNGGU_TINJAUAN')::int`,
    })
    .from(reports)
    .where(eq(reports.origin, "DEMO_SUBMISSION"));

  const item: ItemNav[] = [
    { href: "/admin", label: "Ringkasan" },
    { href: "/admin/proyek", label: "Kelola Proyek" },
    { href: "/admin/laporan", label: "Laporan Warga", lencana: hitung?.menunggu ?? 0 },
    { href: "/admin/aktivitas", label: "Riwayat Aktivitas" },
  ];

  return (
    <div className="admin-shell">
      <AdminNav item={item} email={sesi.admin.email} />
      <main className="admin-isi">{children}</main>
    </div>
  );
}
