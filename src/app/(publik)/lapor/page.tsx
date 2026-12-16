import type { Metadata } from "next";
import Link from "next/link";

import { ReportForm, type ProjectOption } from "@/components/lapor/ReportForm";
import { kunciSitus } from "@/reports/turnstile";
import { listProjects } from "@/projects/queries";
import { categoryLabel, statusPresentation } from "@/projects/presentation";

/**
 * Halaman pelaporan warga.
 *
 * Daftar proyek diambil di server dari basis data yang sama dengan beranda dan
 * halaman detail, jadi nama, lokasi, progress resmi, dan status yang tampil di
 * formulir tidak mungkin berbeda dari yang tampil di tempat lain.
 *
 * Proyek bisa dibawa lewat URL (`/lapor?proyek=slug`) — dari tombol di halaman
 * detail. Slug yang tidak dikenal TIDAK diam-diam diabaikan: formulirnya tetap
 * tampil dalam keadaan belum memilih proyek, disertai keterangan bahwa proyek
 * di tautan itu tidak ditemukan.
 */
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Laporkan Kondisi Proyek — Telusur",
  description:
    "Kirimkan foto, lokasi, dan perkiraan progress kondisi pembangunan di lapangan. Laporan diperiksa sebelum memengaruhi hasil pemantauan publik.",
};

export default async function LaporPage({
  searchParams,
}: {
  searchParams: Promise<{ proyek?: string }>;
}) {
  const { proyek } = await searchParams;
  const semua = await listProjects();

  const opsi: ProjectOption[] = semua.map((item) => ({
    slug: item.slug,
    name: item.name,
    kecamatan: item.kecamatan,
    desa: item.desa,
    categoryLabel: categoryLabel[item.category],
    officialProgress: item.officialProgress,
    communityProgress: item.communityProgress,
    status: item.status,
    latitude: item.latitude,
    longitude: item.longitude,
    statusLabel: statusPresentation[item.status].label,
    statusClass: statusPresentation[item.status].textClass,
    statusDotClass: statusPresentation[item.status].dotClass,
  }));

  const diminta = typeof proyek === "string" ? proyek.trim() : "";
  const ditemukan = opsi.find((item) => item.slug === diminta);
  const peringatan =
    diminta !== "" && ditemukan === undefined
      ? `Proyek dengan tautan “${diminta}” tidak ditemukan. Silakan pilih proyek di bawah ini.`
      : null;

  return (
    <article className="lapor">
      <header className="lapor-header">
        <nav className="proyek-remah" aria-label="Remah navigasi">
          <ol>
            <li>
              <Link href="/">Beranda</Link>
            </li>
            <li>
              <Link href="/#peta">Peta proyek</Link>
            </li>
            <li aria-current="page">Laporkan kondisi</li>
          </ol>
        </nav>

        <h1 className="lapor-judul">Laporkan Kondisi Proyek</h1>
        <p className="lapor-lede">
          Bantu masyarakat memantau pembangunan dengan mengirimkan bukti kondisi proyek di lapangan.
        </p>
        <p className="lapor-catatan-awal">
          Setiap laporan diperiksa lebih dulu. Laporan yang masuk tidak langsung mengubah hasil
          pemantauan publik — ia menunggu tinjauan, dan bisa perlu pemeriksaan lanjutan. Waktu
          pengiriman dicatat oleh server, bukan oleh perangkat Anda.
        </p>
        <p className="proyek-disclosure">
          Data proyek di halaman ini adalah data simulasi untuk keperluan demonstrasi.
        </p>
      </header>

      <div className="lapor-isi">
        <ReportForm
          opsi={opsi}
          proyekAwal={ditemukan?.slug ?? null}
          peringatanAwal={peringatan}
          kunciTurnstile={kunciSitus()}
        />
      </div>
    </article>
  );
}
