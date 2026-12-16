import Link from "next/link";
import { notFound } from "next/navigation";

import { perbaruiProgresAction } from "@/app/admin/(panel)/proyek/actions";
import { wajibAdmin } from "@/admin/auth";
import { formatDateShort, formatPercentPlain, formatRupiah } from "@/projects/format";
import { categoryLabel, statusPresentation } from "@/projects/presentation";
import { listProjects } from "@/projects/queries";

/**
 * Kelola satu proyek.
 *
 * Aksi utamanya "Perbarui Progres Resmi": perubahan wajib disertai alasan,
 * dibandingkan sebelum-sesudah, lalu server menyimpan perubahan, mencatat
 * peristiwa audit, dan menghitung ulang pemantauan proyek itu. Angka pemantauan
 * TIDAK pernah dihitung di peramban.
 */
export const dynamic = "force-dynamic";

export default async function AdminProyekDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ pesan?: string }>;
}) {
  const sesi = await wajibAdmin();
  const { slug } = await params;
  const { pesan } = await searchParams;

  const proyek = (await listProjects()).find((p) => p.slug === slug);
  if (proyek === undefined) {
    notFound();
  }

  return (
    <>
      <nav className="admin-remah" aria-label="Remah navigasi">
        <Link href="/admin/proyek">← Kelola Proyek</Link>
      </nav>

      <header className="admin-judul-halaman">
        <h1>{proyek.name}</h1>
        <p>
          {categoryLabel[proyek.category]} · {proyek.desa}, Kecamatan {proyek.kecamatan}
        </p>
      </header>

      {typeof pesan === "string" && pesan !== "" && (
        <p className="admin-pesan" role="status">
          {pesan}
        </p>
      )}

      <div className="admin-tinjau">
        <div className="admin-tinjau-utama">
          <section className="admin-panel" aria-labelledby="rincian">
            <h2 id="rincian">Rincian proyek</h2>
            <dl className="admin-fakta">
              <div>
                <dt>Pagu anggaran</dt>
                <dd>{formatRupiah(proyek.budgetAllocation)}</dd>
              </div>
              <div>
                <dt>Realisasi pembayaran</dt>
                <dd>{formatRupiah(proyek.paymentRealization)}</dd>
              </div>
              <div>
                <dt>Pelaksana</dt>
                <dd>{proyek.contractor}</dd>
              </div>
              <div>
                <dt>Alamat internal</dt>
                <dd>
                  {proyek.latitude.toFixed(5)}, {proyek.longitude.toFixed(5)}
                </dd>
              </div>
              <div>
                <dt>Mulai</dt>
                <dd>{formatDateShort(proyek.startDate)}</dd>
              </div>
              <div>
                <dt>Target selesai</dt>
                <dd>{formatDateShort(proyek.endDate)}</dd>
              </div>
              <div>
                <dt>Status pemantauan</dt>
                <dd className={statusPresentation[proyek.status].textClass}>
                  {statusPresentation[proyek.status].label}
                </dd>
              </div>
              <div>
                <dt>Estimasi warga</dt>
                <dd>{proyek.communityProgress === null ? "belum ada data" : formatPercentPlain(proyek.communityProgress)}</dd>
              </div>
              <div>
                <dt>Selisih progres</dt>
                <dd>{proyek.progressGap === null ? "—" : `${Math.abs(proyek.progressGap).toFixed(1).replace(".", ",")} poin`}</dd>
              </div>
              <div>
                <dt>Laporan layak</dt>
                <dd>
                  {proyek.eligibleReportCount} dari {proyek.eligibleDeviceCount} perangkat
                </dd>
              </div>
            </dl>
            <p className="admin-catatan">{proyek.explanation}</p>
            <p className="admin-catatan">
              <Link className="admin-aksi" href={`/proyek/${proyek.slug}`} target="_blank">
                Buka halaman publik proyek ↗
              </Link>
            </p>
          </section>
        </div>

        <aside className="admin-tinjau-samping">
          <section className="admin-panel" aria-labelledby="progres">
            <h2 id="progres">Perbarui Progres Resmi</h2>
            <p className="admin-catatan">
              Progres resmi saat ini <strong>{formatPercentPlain(proyek.officialProgress)}</strong>.
              Perubahan akan menghitung ulang status pemantauan proyek ini dan tercatat di riwayat
              aktivitas.
            </p>

            <form action={perbaruiProgresAction} className="admin-keputusan-form">
              <input type="hidden" name="slug" value={proyek.slug} />
              <input type="hidden" name="csrf" value={sesi.csrfToken} />
              <label className="admin-bidang">
                <span>Progres baru (0–100)</span>
                <input
                  type="number"
                  name="progres"
                  min={0}
                  max={100}
                  step={1}
                  required
                  defaultValue={proyek.officialProgress}
                />
              </label>
              <label className="admin-bidang">
                <span>Alasan atau catatan pembaruan (wajib)</span>
                <textarea
                  name="alasan"
                  rows={3}
                  maxLength={300}
                  required
                  placeholder="mis. Laporan mingguan pelaksana: pengecoran selesai"
                />
              </label>
              <button type="submit" className="btn btn-primary">
                Simpan &amp; Hitung Ulang
              </button>
              <span className="admin-catatan">
                Angka pemantauan tidak pernah dihitung di peramban: server menyimpan, mencatat jejak
                audit, lalu menghitung ulang.
              </span>
            </form>
          </section>
        </aside>
      </div>
    </>
  );
}
