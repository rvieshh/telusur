import Link from "next/link";
import { notFound } from "next/navigation";

import { setujuiAction, tolakAction } from "@/app/admin/(panel)/laporan/actions";
import { wajibAdmin } from "@/admin/auth";
import { detailLaporan } from "@/moderation/operations";
import { formatDateShort, formatPercentPlain } from "@/projects/format";
import { categoryLabel, statusPresentation } from "@/projects/presentation";
import { listProjects } from "@/projects/queries";

/**
 * Tinjauan satu laporan warga.
 *
 * Yang ditampilkan: informasi proyek, isi laporan, bukti foto (lewat rute admin
 * yang butuh sesi), dan hasil validasi otomatis dalam bahasa Indonesia. Yang
 * TIDAK ditampilkan: hash, token perangkat, koordinat presisi warga, dan lokasi
 * direktori penyimpanan.
 */
export const dynamic = "force-dynamic";

const labelStatus: Record<string, string> = {
  MENUNGGU_TINJAUAN: "Menunggu tinjauan",
  DISETUJUI: "Disetujui",
  DITOLAK: "Ditolak",
};

const labelKelas: Record<string, string> = {
  LAYAK: "Layak berkontribusi pada pemantauan",
  PERLU_TINJAUAN: "Belum memenuhi syarat kontribusi",
  LEMAH: "Bukti lemah",
};

const ALASAN_SARAN = [
  "Bukti tidak relevan.",
  "Foto tidak sesuai kondisi proyek.",
  "Bukti terindikasi duplikat.",
  "Informasi laporan tidak memadai.",
  "Alasan lainnya",
];

export default async function AdminTinjauLaporanPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ pesan?: string }>;
}) {
  const sesi = await wajibAdmin();
  const { id } = await params;
  const { pesan } = await searchParams;

  const laporan = await detailLaporan(id);
  if (laporan === null) {
    notFound();
  }

  const proyek = (await listProjects()).find((p) => p.slug === laporan.projectSlug);
  const validasi = laporan.validation as
    | { alasan?: string[]; peringatan?: string[]; jumlahFoto?: number; distanceMeters?: number | null; dasarWaktu?: string; umurHari?: number }
    | null;

  const layakBerkontribusi = laporan.evidenceClass === "LAYAK" && laporan.evidenceWeight > 0;

  return (
    <>
      <nav className="admin-remah" aria-label="Remah navigasi">
        <Link href="/admin/laporan">← Laporan Warga</Link>
      </nav>

      <header className="admin-judul-halaman">
        <h1>Tinjau laporan {laporan.publicRef ?? "(tanpa rujukan)"}</h1>
        <p>
          Dikirim {formatDateShort(laporan.submittedAt)} · proyek {laporan.projectName} ·{" "}
          {laporan.isAnonymous ? "anonim" : `nama tampil: ${laporan.pseudonym ?? "—"}`}
        </p>
      </header>

      {typeof pesan === "string" && pesan !== "" && (
        <p className="admin-pesan" role="status">
          {pesan}
        </p>
      )}

      <div className="admin-tinjau">
        <div className="admin-tinjau-utama">
          <section className="admin-panel" aria-labelledby="info-proyek">
            <h2 id="info-proyek">Informasi proyek</h2>
            <dl className="admin-fakta">
              <div>
                <dt>Proyek</dt>
                <dd>
                  <Link href={`/admin/proyek/${laporan.projectSlug}`}>{laporan.projectName}</Link>
                </dd>
              </div>
              <div>
                <dt>Kategori</dt>
                <dd>{proyek === undefined ? "—" : categoryLabel[proyek.category]}</dd>
              </div>
              <div>
                <dt>Lokasi proyek</dt>
                <dd>
                  {proyek?.desa ?? "—"}, Kecamatan {proyek?.kecamatan ?? "—"}
                </dd>
              </div>
              <div>
                <dt>Progres resmi</dt>
                <dd>{proyek === undefined ? "—" : formatPercentPlain(proyek.officialProgress)}</dd>
              </div>
              <div>
                <dt>Status pemantauan</dt>
                <dd className={proyek === undefined ? undefined : statusPresentation[proyek.status].textClass}>
                  {proyek === undefined ? "—" : statusPresentation[proyek.status].label}
                </dd>
              </div>
              <div>
                <dt>Estimasi warga saat ini</dt>
                <dd>{proyek?.communityProgress == null ? "belum ada data" : formatPercentPlain(proyek.communityProgress)}</dd>
              </div>
            </dl>
          </section>

          <section className="admin-panel" aria-labelledby="isi-laporan">
            <h2 id="isi-laporan">Isi laporan</h2>
            <dl className="admin-fakta">
              <div>
                <dt>Progres dilaporkan</dt>
                <dd>{formatPercentPlain(laporan.claimedProgress)}</dd>
              </div>
              <div>
                <dt>Waktu diterima server</dt>
                <dd>{formatDateShort(laporan.submittedAt)}</dd>
              </div>
              <div>
                <dt>Asal laporan</dt>
                <dd>
                  {laporan.origin === "SIMULASI" ? "Data simulasi (seed)" : "Kiriman warga (demonstrasi)"}
                </dd>
              </div>
              <div>
                <dt>Status peninjauan</dt>
                <dd>{labelStatus[laporan.reviewStatus] ?? laporan.reviewStatus}</dd>
              </div>
              {laporan.moderatedAt !== null && (
                <div>
                  <dt>Dimoderasi</dt>
                  <dd>
                    {formatDateShort(laporan.moderatedAt)} oleh {laporan.moderatedBy ?? "—"}
                  </dd>
                </div>
              )}
            </dl>

            {laporan.note !== null && laporan.note.trim() !== "" && (
              <div className="admin-catatan-warga">
                <h3>Catatan pelapor</h3>
                {/* Ditampilkan sebagai teks biasa; tidak pernah dirender sebagai HTML. */}
                <p>{laporan.note}</p>
              </div>
            )}
          </section>

          <section className="admin-panel" aria-labelledby="bukti">
            <h2 id="bukti">Bukti foto</h2>
            {laporan.foto.length === 0 ? (
              <p className="admin-kosong">Laporan ini tidak menyertakan foto.</p>
            ) : (
              <>
                <ul className="admin-bukti">
                  {laporan.foto.map((foto, urutan) => (
                    <li key={foto.storageKey}>
                      <a href={`/admin/bukti/${foto.storageKey}`} target="_blank" rel="noreferrer">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={`/admin/bukti/${foto.storageKey}`}
                          alt={`Bukti foto ${urutan + 1} pada laporan ${laporan.publicRef ?? ""}`}
                          width={280}
                          height={210}
                          loading="lazy"
                        />
                        <span>Buka ukuran penuh ↗</span>
                      </a>
                      <span className="admin-sel-kecil">{Math.round(foto.byteSize / 1024)} KB</span>
                    </li>
                  ))}
                </ul>
                <p className="admin-catatan">
                  Foto di sini adalah berkas yang sudah dibersihkan metadata pribadinya (termasuk GPS
                  di dalam foto) dan hanya bisa dibuka oleh administrator yang masuk.
                </p>
              </>
            )}
          </section>

          <section className="admin-panel" aria-labelledby="validasi">
            <h2 id="validasi">Hasil validasi otomatis</h2>
            <p className="admin-catatan">
              Validasi otomatis menilai kelayakan BUKTI, bukan kejujuran orang. Ia bukan bukti bahwa
              laporan ini benar atau salah.
            </p>

            <dl className="admin-fakta">
              <div>
                <dt>Kelas bukti</dt>
                <dd>{labelKelas[laporan.evidenceClass] ?? laporan.evidenceClass}</dd>
              </div>
              <div>
                <dt>Bobot bukti</dt>
                <dd>{laporan.evidenceWeight.toFixed(3).replace(".", ",")}</dd>
              </div>
              <div>
                <dt>Jarak dari titik proyek</dt>
                <dd>{laporan.distanceMeters === null ? "tidak tersedia" : `${Math.round(laporan.distanceMeters)} meter`}</dd>
              </div>
              <div>
                <dt>Ketelitian lokasi dilaporkan</dt>
                <dd>
                  {laporan.locationAccuracyMeters === null
                    ? "tidak dilaporkan perangkat"
                    : `± ${Math.round(laporan.locationAccuracyMeters)} meter`}
                </dd>
              </div>
              <div>
                <dt>Jumlah foto</dt>
                <dd>{validasi?.jumlahFoto ?? laporan.foto.length}</dd>
              </div>
              <div>
                <dt>Indikasi duplikat</dt>
                <dd>{laporan.duplicateOfReportId === null ? "tidak ada" : "ada — foto mirip/identik dengan bukti laporan lain"}</dd>
              </div>
            </dl>

            {validasi?.alasan !== undefined && validasi.alasan.length > 0 && (
              <ul className="admin-alasan">
                {validasi.alasan.map((alasan) => (
                  <li key={alasan}>{alasan}</li>
                ))}
              </ul>
            )}
            {validasi?.peringatan !== undefined &&
              validasi.peringatan.map((peringatan) => (
                <p className="admin-peringatan" key={peringatan}>
                  {peringatan}
                </p>
              ))}
          </section>
        </div>

        <aside className="admin-tinjau-samping">
          <section className="admin-panel" aria-labelledby="keputusan">
            <h2 id="keputusan">Keputusan</h2>

            {laporan.reviewStatus !== "MENUNGGU_TINJAUAN" ? (
              <p className="admin-kosong">
                Laporan ini sudah diputuskan: {labelStatus[laporan.reviewStatus] ?? laporan.reviewStatus}.
                {laporan.moderationReason !== null && ` Alasan: ${laporan.moderationReason}`}
              </p>
            ) : (
              <>
                <p className={`admin-ringkas-kelayakan${layakBerkontribusi ? " is-layak" : ""}`}>
                  {layakBerkontribusi
                    ? "Bukti laporan ini MEMENUHI syarat kontribusi. Setelah disetujui, estimasi warga akan dihitung ulang."
                    : `Bukti laporan ini BELUM memenuhi syarat kontribusi (kelas ${laporan.evidenceClass}). Menyetujui tetap boleh, tetapi angka pemantauan TIDAK berubah — persetujuan admin tidak bisa menembus syarat kelayakan bukti.`}
                </p>

                <form action={setujuiAction} className="admin-keputusan-form">
                  <input type="hidden" name="id" value={laporan.id} />
                  <input type="hidden" name="csrf" value={sesi.csrfToken} />
                  <button type="submit" className="btn btn-primary">
                    Setujui Laporan
                  </button>
                  <span className="admin-catatan">
                    Bukti yang disetujui menjadi tayang di halaman publik proyek.
                  </span>
                </form>

                <form action={tolakAction} className="admin-keputusan-form admin-tolak">
                  <input type="hidden" name="id" value={laporan.id} />
                  <input type="hidden" name="csrf" value={sesi.csrfToken} />
                  <fieldset>
                    <legend>Alasan penolakan (wajib)</legend>
                    {ALASAN_SARAN.map((alasan) => (
                      <label key={alasan}>
                        <input type="radio" name="alasan" value={alasan} required />
                        <span>{alasan}</span>
                      </label>
                    ))}
                    <label className="admin-bidang">
                      <span>Penjelasan tambahan bila memilih “Alasan lainnya”</span>
                      <textarea name="alasanLain" rows={3} maxLength={500} />
                    </label>
                  </fieldset>
                  <button type="submit" className="btn btn-secondary">
                    Tolak Laporan
                  </button>
                  <span className="admin-catatan">
                    Laporan dan fotonya TIDAK dihapus; hanya tidak lagi dianggap bukti.
                  </span>
                </form>
              </>
            )}
          </section>

          <section className="admin-panel">
            <h2>Akses publik</h2>
            <p className="admin-catatan">
              {laporan.isPubliclyVisible
                ? "Bukti laporan ini sedang tayang di halaman publik proyek."
                : "Bukti laporan ini belum tayang di publik."}
            </p>
            <Link className="admin-aksi" href={`/proyek/${laporan.projectSlug}`} target="_blank">
              Buka halaman proyek publik ↗
            </Link>
          </section>
        </aside>
      </div>
    </>
  );
}
