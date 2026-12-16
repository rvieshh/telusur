import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { LoginForm } from "@/components/admin/LoginForm";
import { ambilSesi } from "@/admin/auth";

/**
 * Halaman masuk administrator.
 *
 * Dirender di server: kalau sesinya masih berlaku, langsung dialihkan ke
 * ringkasan. Tidak ada kredensial contoh, tidak ada fungsi masuk palsu, dan
 * tidak ada jalan untuk mendaftar sendiri.
 */
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Masuk Admin — Telusur",
  robots: { index: false, follow: false },
};

export default async function AdminLoginPage({
  searchParams,
}: {
  searchParams: Promise<{ pesan?: string }>;
}) {
  const sesi = await ambilSesi();
  if (sesi !== null) {
    redirect("/admin");
  }

  const { pesan } = await searchParams;

  return (
    <main className="admin-masuk">
      <div className="admin-masuk-kotak">
        <p className="admin-masuk-merek">Telusur</p>
        <h1>Masuk ke Admin Telusur</h1>
        <p className="admin-masuk-lede">Kelola informasi proyek dan tinjau laporan masyarakat.</p>

        <LoginForm pesanAwal={typeof pesan === "string" ? pesan : null} />

        <p className="admin-masuk-kaki">
          <Link href="/">← Kembali ke situs publik</Link>
        </p>
      </div>
    </main>
  );
}
