import Link from "next/link";

import { formatDateShort, formatPercentPlain } from "@/projects/format";
import { categoryLabel, statusPresentation, statusDisplayOrder } from "@/projects/presentation";
import { listProjectsAdmin } from "@/projects/queries";

/**
 * Kelola proyek.
 *
 * Daftar proyek memakai util kueri yang sudah ada (`listProjects`), jadi status
 * dan estimasi warga di sini identik dengan yang tampil di situs publik — tidak
 * ada perhitungan ulang di sisi admin.
 */
export const dynamic = "force-dynamic";

export default async function AdminProyekPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; q?: string }>;
}) {
  const { status, q } = await searchParams;
  const cari = (q ?? "").trim().toLowerCase();
  const semua = await listProjectsAdmin();

  const tersaring = semua.filter((proyek) => {
    const cocokStatus = status === undefined || status === "SEMUA" || proyek.status === status;
    const cocokCari =
      cari === "" ||
      [proyek.name, proyek.kecamatan, proyek.desa, proyek.slug].join(" ").toLowerCase().includes(cari);
    return cocokStatus && cocokCari;
  });

  return (
    <>
      <header className="admin-judul-halaman admin-judul-dengan-aksi">
        <div>
          <h1>Kelola Proyek</h1>
        <p>
          {semua.length} proyek dipantau. Status dan estimasi warga di bawah dibaca dari mesin
            pemantauan yang sama dengan situs publik.
          </p>
        </div>
        <Link className="btn btn-primary" href="/admin/proyek/baru">
          Tambah Proyek
        </Link>
      </header>

      {/* Saringan status memakai tautan, bukan <select> bawaan: daftar pilihan
          bawaan digambar sistem operasi dan tidak ikut tema (aturan AGENTS.md). */}
      <div className="admin-tab" role="group" aria-label="Saring menurut status pemantauan">
        {[{ nilai: "SEMUA", label: "Semua" }, ...statusDisplayOrder.map((satu) => ({ nilai: satu, label: statusPresentation[satu].label }))].map(
          (tab) => {
            const aktif = (status ?? "SEMUA") === tab.nilai;
            return (
              <Link
                key={tab.nilai}
                href={`/admin/proyek?status=${tab.nilai}${cari === "" ? "" : `&q=${encodeURIComponent(cari)}`}`}
                aria-current={aktif ? "true" : undefined}
                className={aktif ? "is-aktif" : undefined}
              >
                {tab.label}
              </Link>
            );
          },
        )}
      </div>

      <form className="admin-saring" method="get" action="/admin/proyek">
        <input type="hidden" name="status" value={status ?? "SEMUA"} />
        <label className="admin-bidang">
          <span className="visually-hidden">Cari proyek</span>
          <input type="search" name="q" defaultValue={q ?? ""} placeholder="Cari nama proyek, desa, atau kecamatan" />
        </label>
        <button type="submit" className="btn btn-secondary">
          Cari
        </button>
      </form>

      {tersaring.length === 0 ? (
        <p className="admin-kosong">Tidak ada proyek yang cocok dengan saringan ini.</p>
      ) : (
        <table className="admin-tabel">
          <thead>
            <tr>
              <th scope="col">Nama proyek</th>
              <th scope="col">Kecamatan</th>
              <th scope="col">Kategori</th>
              <th scope="col">Progres resmi</th>
              <th scope="col">Status</th>
              <th scope="col">Diperbarui</th>
              <th scope="col">Aksi</th>
            </tr>
          </thead>
          <tbody>
            {tersaring.map((proyek) => (
              <tr key={proyek.id}>
                <td data-label="Proyek">
                  <Link className="admin-sel-utama" href={`/admin/proyek/${proyek.slug}`}>
                    {proyek.name}
                  </Link>
                  <span className="admin-sel-kecil">
                    {proyek.desa}
                    {proyek.archivedAt !== null && <span className="admin-lencana-arsip">diarsipkan</span>}
                  </span>
                </td>
                <td data-label="Kecamatan">{proyek.kecamatan}</td>
                <td data-label="Kategori">{categoryLabel[proyek.category]}</td>
                <td data-label="Progres resmi">{formatPercentPlain(proyek.officialProgress)}</td>
                <td data-label="Status">
                  <span className={statusPresentation[proyek.status].textClass}>
                    {statusPresentation[proyek.status].label}
                  </span>
                </td>
                <td data-label="Diperbarui">{formatDateShort(proyek.computedAt)}</td>
                <td data-label="Aksi">
                  <Link className="admin-aksi" href={`/admin/proyek/${proyek.slug}`}>
                    Kelola
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      <p className="admin-catatan">
        Seluruh proyek di sini adalah <strong>data simulasi</strong> untuk demonstrasi lomba. Proyek
        baru yang ditambahkan lewat panel juga ditandai sebagai data simulasi.
      </p>
    </>
  );
}
