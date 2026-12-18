import Link from "next/link";

import { notFound } from "next/navigation";

import { DatePicker } from "@/components/admin/DatePicker";
import { tanggalKeStringJakarta } from "@/util/tanggal";

import { wajibAdmin } from "@/admin/auth";
import { formatDateShort, formatPercentPlain, formatRupiah } from "@/projects/format";
import { categoryLabel, statusPresentation } from "@/projects/presentation";
import { listProjectsAdmin } from "@/projects/queries";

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

  const proyek = (await listProjectsAdmin()).find((p) => p.slug === slug);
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

        <div className="admin-tinjau-utama">
          <section className="admin-panel" aria-labelledby="sunting">
            <h2 id="sunting">Sunting informasi proyek</h2>
            <p className="admin-catatan">
              Slug publik <code>/{proyek.slug}</code> tidak ikut berubah: itu rujukan tetap untuk
              tautan, laporan, dan catatan audit yang sudah ada. Perubahan dicatat lengkap
              (sebelum → sesudah) di riwayat aktivitas.
            </p>
            <form method="POST" action="/admin/api/proyek" className="admin-form">
              <input type="hidden" name="aksi" value="sunting" />
              <input type="hidden" name="csrf" value={sesi.csrfToken} />
              <input type="hidden" name="slug" value={proyek.slug} />
              <div className="admin-form-kisi">
                <label className="admin-bidang admin-bidang-lebar">
                  <span>Nama proyek</span>
                  <input type="text" name="nama" defaultValue={proyek.name} required minLength={5} maxLength={160} />
                </label>
                <label className="admin-bidang">
                  <span>Kecamatan</span>
                  <input type="text" name="kecamatan" defaultValue={proyek.kecamatan} required maxLength={80} />
                </label>
                <label className="admin-bidang">
                  <span>Desa / kelurahan</span>
                  <input type="text" name="desa" defaultValue={proyek.desa} required maxLength={80} />
                </label>
                <label className="admin-bidang">
                  <span>Instansi penanggung jawab</span>
                  <input type="text" name="instansi" defaultValue={proyek.fundingSource} required maxLength={120} />
                </label>
                <label className="admin-bidang">
                  <span>Pelaksana proyek</span>
                  <input type="text" name="pelaksana" defaultValue={proyek.contractor} required maxLength={120} />
                </label>
                <label className="admin-bidang">
                  <span>Pagu anggaran (rupiah)</span>
                  <input type="number" name="anggaran" defaultValue={proyek.budgetAllocation} min={1} step={1} required />
                </label>
                <label className="admin-bidang">
                  <span>Realisasi pembayaran (rupiah)</span>
                  <input type="number" name="realisasi" defaultValue={proyek.paymentRealization} min={0} step={1} required />
                </label>
                <div className="admin-bidang">
                  <span>Target selesai</span>
                  {/* Dulu memakai toISOString().slice(0,10) — untuk nilai
                      T00:00+08:00 itu hari SEBELUMNYA, jadi tanggalnya meleset
                      sehari tiap kali form disimpan tanpa diubah. */}
                  <DatePicker
                    name="selesai"
                    defaultValue={tanggalKeStringJakarta(proyek.endDate)}
                    required
                    label="Target selesai"
                  />
                </div>
                <label className="admin-bidang admin-bidang-lebar">
                  <span>Deskripsi</span>
                  <textarea name="deskripsi" rows={4} defaultValue={proyek.description} required minLength={20} maxLength={1200} />
                </label>
                <label className="admin-bidang admin-bidang-lebar">
                  <span>Alasan penyuntingan (wajib)</span>
                  <input type="text" name="alasan" required minLength={8} maxLength={240} placeholder="mis. Koreksi nilai kontrak hasil audit internal" />
                </label>
              </div>
              <div className="admin-form-aksi">
                <button type="submit" className="btn btn-primary">
                  Simpan Perubahan
                </button>
              </div>
            </form>
          </section>

          <section className="admin-panel" aria-labelledby="arsip">
            <h2 id="arsip">{proyek.archivedAt === null ? "Arsipkan proyek" : "Proyek diarsipkan"}</h2>
            <p className="admin-catatan">
              {proyek.archivedAt === null
                ? "Mengarsipkan menyembunyikan proyek dari daftar & statistik publik dan menutupnya dari laporan baru. Laporan, foto, dan catatan auditnya TIDAK dihapus, dan Anda bisa memulihkannya kapan saja."
                : `Proyek ini diarsipkan dan tidak tampil di publik. Laporan, foto, dan catatannya masih utuh dan bisa Anda tinjau lewat menu Laporan Warga.`}
            </p>
            <details className="admin-konfirmasi">
              <summary>
                {proyek.archivedAt === null ? "Konfirmasi pengarsipan" : "Konfirmasi pemulihan"}
              </summary>
              <form method="POST" action="/admin/api/proyek" className="admin-form">
                <input type="hidden" name="csrf" value={sesi.csrfToken} />
                <input type="hidden" name="slug" value={proyek.slug} />
                <input type="hidden" name="aksi" value={proyek.archivedAt === null ? "arsipkan" : "pulihkan"} />
                <label className="admin-bidang">
                  <span>Alasan (wajib, minimal 8 karakter)</span>
                  <input
                    type="text"
                    name="alasan"
                    required
                    minLength={8}
                    maxLength={240}
                    placeholder={proyek.archivedAt === null ? "mis. Proyek dihentikan sementara oleh instansi" : "mis. Pekerjaan dilanjutkan kembali"}
                  />
                </label>
                <div className="admin-form-aksi">
                  <button type="submit" className="btn btn-secondary">
                    {proyek.archivedAt === null ? "Arsipkan proyek ini" : "Pulihkan proyek ini"}
                  </button>
                </div>
              </form>
            </details>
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

            <form method="POST" action="/admin/api/proyek" className="admin-keputusan-form">
              <input type="hidden" name="aksi" value="progres" />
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
