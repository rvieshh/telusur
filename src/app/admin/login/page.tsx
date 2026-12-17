import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { LoginForm } from "@/components/admin/LoginForm";
import { LogoMark } from "@/components/site/SiteHeader";
import { IkonPanahKiri } from "@/components/ui/Ikon";
import { ambilSesi } from "@/admin/auth";

/**
 * Halaman masuk administrator.
 *
 * Dirender di server: kalau sesinya masih berlaku, langsung dialihkan ke
 * ringkasan. Tidak ada kredensial contoh, tidak ada fungsi masuk palsu, dan
 * tidak ada jalan untuk mendaftar sendiri.
 *
 * Tampilannya mengikuti halaman publik: penanda Telusur yang sama, latar halaman
 * apa adanya (tanpa kartu), dan aksen limau yang sama. Skrip tema di layout akar
 * menyetel tema sebelum render pertama, jadi tidak ada kedipan tema.
 */
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Masuk — Telusur",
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
      <div className="admin-masuk-isi">
        <p className="admin-masuk-merek">
          <LogoMark />
          <span className="admin-masuk-merek-nama">Telusur</span>
        </p>

        <h1>Masuk ke Telusur</h1>
        <p className="admin-masuk-lede">Masuk untuk mengelola proyek dan laporan masyarakat.</p>

        <LoginForm pesanAwal={typeof pesan === "string" ? pesan : null} />

        <p className="admin-masuk-kaki">
          <Link href="/">
            <IkonPanahKiri />
            Kembali ke situs publik
          </Link>
        </p>
      </div>
    </main>
  );
}
