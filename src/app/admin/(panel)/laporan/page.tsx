import Link from "next/link";
import { desc, eq, sql } from "drizzle-orm";

import { db } from "@/db/client";
import { projects, reports } from "@/db/schema";
import { formatDateShort, formatPercentPlain } from "@/projects/format";

/**
 * Daftar laporan warga.
 *
 * Menampilkan HANYA kiriman warga (`origin = DEMO_SUBMISSION`): data simulasi
 * yang sudah disetujui adalah riwayat tayang, bukan antrean tinjauan. Antrean
 * yang menunggu tinjauan ditampilkan lebih dulu.
 */
export const dynamic = "force-dynamic";

const TAB = [
  { nilai: "MENUNGGU_TINJAUAN", label: "Menunggu" },
  { nilai: "DISETUJUI", label: "Disetujui" },
  { nilai: "DITOLAK", label: "Ditolak" },
  { nilai: "SEMUA", label: "Semua" },
] as const;

const labelStatus: Record<string, string> = {
  MENUNGGU_TINJAUAN: "Menunggu tinjauan",
  DISETUJUI: "Disetujui",
  DITOLAK: "Ditolak",
};

const labelKelas: Record<string, string> = {
  LAYAK: "Layak berkontribusi",
  PERLU_TINJAUAN: "Perlu tinjauan",
  LEMAH: "Bukti lemah",
};

export default async function AdminLaporanPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; q?: string }>;
}) {
  const { status, q } = await searchParams;
  const statusAktif = TAB.some((t) => t.nilai === status) ? (status as string) : "MENUNGGU_TINJAUAN";
  const cari = (q ?? "").trim().toLowerCase();

  const baris = await db
    .select({
      id: reports.id,
      publicRef: reports.publicRef,
      proyek: projects.name,
      kecamatan: projects.kecamatan,
      progress: reports.claimedProgress,
      status: reports.reviewStatus,
      kelas: reports.evidenceClass,
      bobot: reports.evidenceWeight,
      jarak: reports.distanceMeters,
      waktu: reports.submittedAt,
      anonim: reports.isAnonymous,
      catatan: reports.note,
      jumlahFoto: sql<number>`(select count(*)::int from report_photos p where p.report_id = ${reports.id})`,
      duplikat: reports.duplicateOfReportId,
    })
    .from(reports)
    .innerJoin(projects, eq(projects.id, reports.projectId))
    .where(
      statusAktif === "SEMUA"
        ? eq(reports.origin, "DEMO_SUBMISSION")
        : sql`${reports.origin} = 'DEMO_SUBMISSION' and ${reports.reviewStatus} = ${statusAktif}`,
    )
    .orderBy(desc(reports.submittedAt))
    .limit(100);

  const tersaring = cari === ""
    ? baris
    : baris.filter((b) =>
        [b.proyek, b.kecamatan, b.publicRef ?? "", b.catatan ?? ""].join(" ").toLowerCase().includes(cari),
      );

  return (
    <>
      <header className="admin-judul-halaman">
        <h1>Laporan Warga</h1>
        <p>
          Tinjau bukti lapangan, lihat hasil validasi otomatis, lalu putuskan apakah laporan ini
          berkontribusi pada estimasi progress proyek.
        </p>
      </header>

      <div className="admin-tab" role="tablist" aria-label="Saring menurut status peninjauan">
        {TAB.map((tab) => (
          <Link
            key={tab.nilai}
            href={`/admin/laporan?status=${tab.nilai}`}
            role="tab"
            aria-selected={statusAktif === tab.nilai}
            className={statusAktif === tab.nilai ? "is-aktif" : undefined}
          >
            {tab.label}
          </Link>
        ))}
      </div>

      <form className="admin-saring" method="get" action="/admin/laporan">
        <input type="hidden" name="status" value={statusAktif} />
        <label className="admin-bidang">
          <span className="visually-hidden">Cari laporan</span>
          <input type="search" name="q" defaultValue={q ?? ""} placeholder="Cari proyek, kecamatan, atau rujukan" />
        </label>
        <button type="submit" className="btn btn-secondary">
          Cari
        </button>
      </form>

      {tersaring.length === 0 ? (
        <p className="admin-kosong">
          {statusAktif === "MENUNGGU_TINJAUAN"
            ? "Tidak ada laporan yang menunggu tinjauan. Antreannya kosong."
            : "Tidak ada laporan pada saringan ini."}
        </p>
      ) : (
        <table className="admin-tabel">
          <thead>
            <tr>
              <th scope="col">Rujukan</th>
              <th scope="col">Proyek</th>
              <th scope="col">Tanggal</th>
              <th scope="col">Progres dilaporkan</th>
              <th scope="col">Hasil validasi otomatis</th>
              <th scope="col">Status</th>
              <th scope="col">Aksi</th>
            </tr>
          </thead>
          <tbody>
            {tersaring.map((laporan) => (
              <tr key={laporan.id}>
                <td data-label="Rujukan">
                  <span className="admin-sel-utama">{laporan.publicRef ?? "—"}</span>
                  <span className="admin-sel-kecil">
                    {laporan.anonim ? "anonim" : "nama tampil"} · {laporan.jumlahFoto} foto
                  </span>
                </td>
                <td data-label="Proyek">
                  <span className="admin-sel-utama">{laporan.proyek}</span>
                  <span className="admin-sel-kecil">{laporan.kecamatan}</span>
                </td>
                <td data-label="Tanggal">{formatDateShort(laporan.waktu)}</td>
                <td data-label="Progres">{formatPercentPlain(laporan.progress)}</td>
                <td data-label="Validasi">
                  <span className="admin-sel-utama">{labelKelas[laporan.kelas] ?? laporan.kelas}</span>
                  <span className="admin-sel-kecil">
                    bobot {laporan.bobot.toFixed(2).replace(".", ",")}
                    {laporan.jarak === null ? "" : ` · ${Math.round(laporan.jarak)} m`}
                    {laporan.duplikat === null ? "" : " · indikasi duplikat"}
                  </span>
                </td>
                <td data-label="Status">
                  <span className="admin-lencana-status">{labelStatus[laporan.status] ?? laporan.status}</span>
                </td>
                <td data-label="Aksi">
                  <Link
                    className={`admin-aksi${laporan.status === "MENUNGGU_TINJAUAN" ? " is-utama" : ""}`}
                    href={`/admin/laporan/${laporan.id}`}
                  >
                    {laporan.status === "MENUNGGU_TINJAUAN" ? "Tinjau" : "Lihat"}
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      <p className="admin-catatan">
        Riwayat data simulasi (18 proyek demo) tidak ikut ditampilkan di sini: laporan itu sudah
        disetujui sejak awal dan bukan antrean tinjauan.
      </p>
    </>
  );
}
