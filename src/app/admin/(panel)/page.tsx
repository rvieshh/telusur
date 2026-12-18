import Link from "next/link";
import { desc, eq, sql } from "drizzle-orm";

import { db } from "@/db/client";
import { projects, reports } from "@/db/schema";
import { formatDateShort, formatPercentPlain } from "@/projects/format";
import { categoryLabel, statusPresentation, statusDisplayOrder } from "@/projects/presentation";
import { listProjects } from "@/projects/queries";

/**
 * Ringkasan panel admin.
 *
 * Semua angka dibaca dari basis data pada saat halaman diminta — tidak ada
 * statistik contoh yang ditulis di kode. Halaman ini `force-dynamic`, jadi
 * perubahan apa pun dari panel langsung terlihat tanpa memulai ulang server.
 */
export const dynamic = "force-dynamic";

const labelStatusTinjauan: Record<string, string> = {
  MENUNGGU_TINJAUAN: "Menunggu tinjauan",
  DISETUJUI: "Disetujui",
  DITOLAK: "Ditolak",
};

export default async function AdminRingkasanPage() {
  const semua = await listProjects();

  const [hitungan] = await db
    .select({
      menunggu: sql<number>`count(*) filter (where ${reports.reviewStatus} = 'MENUNGGU_TINJAUAN')::int`,
      disetujui: sql<number>`count(*) filter (where ${reports.reviewStatus} = 'DISETUJUI')::int`,
      ditolak: sql<number>`count(*) filter (where ${reports.reviewStatus} = 'DITOLAK')::int`,
      kirimanWarga: sql<number>`count(*) filter (where ${reports.origin} = 'DEMO_SUBMISSION')::int`,
    })
    .from(reports);

  const terbaru = await db
    .select({
      id: reports.id,
      publicRef: reports.publicRef,
      proyek: projects.name,
      slug: projects.slug,
      progress: reports.claimedProgress,
      status: reports.reviewStatus,
      kelas: reports.evidenceClass,
      asal: reports.origin,
      waktu: reports.submittedAt,
    })
    .from(reports)
    .innerJoin(projects, eq(projects.id, reports.projectId))
    .where(eq(reports.origin, "DEMO_SUBMISSION"))
    .orderBy(desc(reports.submittedAt))
    .limit(6);

  const perluPerhatian = semua
    .filter((p) => p.status === "ANOMALI" || p.status === "WASPADA")
    .sort((a, b) => Math.abs(b.progressGap ?? 0) - Math.abs(a.progressGap ?? 0))
    .slice(0, 6);

  const sebaran = statusDisplayOrder.map((status) => ({
    status,
    jumlah: semua.filter((p) => p.status === status).length,
  }));

  const anomali = semua.filter((p) => p.status === "ANOMALI").length;

  return (
    <>
      <header className="admin-judul-halaman">
        <h1>Ringkasan</h1>
        <p>Keadaan pemantauan dan antrean tinjauan laporan warga saat ini.</p>
      </header>

      <section className="admin-metrik" aria-label="Angka utama">
        <Kotak label="Total Proyek" nilai={semua.length} href="/admin/proyek" />
        <Kotak label="Laporan Menunggu Peninjauan" nilai={hitungan?.menunggu ?? 0} href="/admin/laporan?status=MENUNGGU_TINJAUAN" />
        <Kotak label="Laporan Disetujui" nilai={hitungan?.disetujui ?? 0} href="/admin/laporan?status=DISETUJUI" />
        <Kotak label="Proyek Berstatus Anomali" nilai={anomali} href="/admin/proyek?status=ANOMALI" nada="anomali" />
      </section>

      <section className="admin-sebaran" aria-label="Sebaran status pemantauan">
        <h2>Sebaran status pemantauan</h2>
        <ul>
          {sebaran.map(({ status, jumlah }) => (
            <li key={status}>
              <span className={`admin-titik ${statusPresentation[status].dotClass}`} aria-hidden="true" />
              <span>{statusPresentation[status].label}</span>
              <strong>{jumlah}</strong>
            </li>
          ))}
        </ul>
        <p className="admin-catatan">
          {hitungan?.kirimanWarga ?? 0} kiriman warga tercatat; {hitungan?.ditolak ?? 0} di antaranya
          ditolak.
        </p>
      </section>

      <section className="admin-panel" aria-labelledby="laporan-terbaru">
        <div className="admin-panel-kepala">
          <h2 id="laporan-terbaru">Laporan warga terbaru</h2>
          <Link href="/admin/laporan">Lihat semua</Link>
        </div>
        {terbaru.length === 0 ? (
          <p className="admin-kosong">
            Belum ada kiriman warga. Laporan yang dikirim lewat halaman publik akan muncul di sini.
          </p>
        ) : (
          <table className="admin-tabel">
            <thead>
              <tr>
                <th scope="col">Proyek</th>
                <th scope="col">Tanggal laporan</th>
                <th scope="col">Progres dilaporkan</th>
                <th scope="col">Status peninjauan</th>
                <th scope="col">Aksi</th>
              </tr>
            </thead>
            <tbody>
              {terbaru.map((baris) => (
                <tr key={baris.id}>
                  <td data-label="Proyek">
                    <span className="admin-sel-utama">{baris.proyek}</span>
                    <span className="admin-sel-kecil">{baris.publicRef ?? "—"}</span>
                  </td>
                  <td data-label="Tanggal">{formatDateShort(baris.waktu)}</td>
                  <td data-label="Progres">{formatPercentPlain(baris.progress)}</td>
                  <td data-label="Status">
                    <span className="admin-lencana-status">{labelStatusTinjauan[baris.status] ?? baris.status}</span>
                    <span className="admin-sel-kecil">Bukti: {baris.kelas.toLowerCase().replace("_", " ")}</span>
                  </td>
                  <td data-label="Aksi">
                    <Link
                      className={`admin-aksi${baris.status === "MENUNGGU_TINJAUAN" ? " is-utama" : ""}`}
                      href={`/admin/laporan/${baris.id}`}
                    >
                      {baris.status === "MENUNGGU_TINJAUAN" ? "Tinjau" : "Lihat"}
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <section className="admin-panel" aria-labelledby="perlu-perhatian">
        <div className="admin-panel-kepala">
          <h2 id="perlu-perhatian">Proyek yang perlu perhatian</h2>
          <Link href="/admin/proyek">Kelola proyek</Link>
        </div>
        {perluPerhatian.length === 0 ? (
          <p className="admin-kosong">Tidak ada proyek berstatus waspada atau anomali saat ini.</p>
        ) : (
          <table className="admin-tabel">
            <thead>
              <tr>
                <th scope="col">Proyek</th>
                <th scope="col">Progres resmi</th>
                <th scope="col">Estimasi warga</th>
                <th scope="col">Selisih</th>
                <th scope="col">Status</th>
              </tr>
            </thead>
            <tbody>
              {perluPerhatian.map((proyek) => (
                <tr key={proyek.id}>
                  <td data-label="Proyek">
                    <Link className="admin-sel-utama" href={`/admin/proyek/${proyek.slug}`}>
                      {proyek.name}
                    </Link>
                    <span className="admin-sel-kecil">
                      {categoryLabel[proyek.category]} · {proyek.kecamatan}
                    </span>
                  </td>
                  <td data-label="Resmi">{formatPercentPlain(proyek.officialProgress)}</td>
                  <td data-label="Warga">
                    {proyek.communityProgress === null ? "belum ada" : formatPercentPlain(proyek.communityProgress)}
                  </td>
                  <td data-label="Selisih">
                    {proyek.progressGap === null ? "—" : `${Math.abs(proyek.progressGap).toFixed(1).replace(".", ",")} poin`}
                  </td>
                  <td data-label="Status">
                    <span className={statusPresentation[proyek.status].textClass}>
                      {statusPresentation[proyek.status].label}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <section className="admin-panel" aria-labelledby="aksi-cepat">
        <h2 id="aksi-cepat">Aksi cepat</h2>
        <div className="admin-aksi-cepat">
          <Link className="btn btn-primary" href="/admin/proyek/baru">
            Tambah Proyek
          </Link>
          <Link className="btn btn-secondary" href="/admin/laporan?status=MENUNGGU_TINJAUAN">
            Tinjau Laporan
          </Link>
          <a className="btn btn-secondary" href="/" target="_blank" rel="noreferrer">
            Lihat Situs Publik ↗
          </a>
        </div>
      </section>
    </>
  );
}

function Kotak({
  label,
  nilai,
  href,
  nada,
}: {
  label: string;
  nilai: number;
  href: string;
  nada?: "anomali";
}) {
  return (
    <Link className={`admin-metrik-kotak${nada === "anomali" ? " is-anomali" : ""}`} href={href}>
      <span className="admin-metrik-nilai">{nilai}</span>
      <span className="admin-metrik-label">{label}</span>
    </Link>
  );
}
