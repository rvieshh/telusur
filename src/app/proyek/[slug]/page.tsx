import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { EvidenceGallery } from "@/components/proyek/EvidenceGallery";
import { ProjectLocationMap } from "@/components/proyek/ProjectLocationMap";
import { formatBudgetShort, formatDateShort, formatPercent, formatProgressPointDifference, formatRupiah } from "@/projects/format";
import { loadProjectDetail, type ProjectDetail } from "@/projects/detail";
import { flagLabel, statusPresentation, categoryLabel } from "@/projects/presentation";
import { timelineHintFor, timelineLabelFor } from "@/projects/timeline";

/**
 * Halaman detail proyek.
 *
 * Dirender di server dari basis data yang sama dengan beranda, memakai mesin
 * pemantauan yang sama: estimasi warga dan status di sini dibaca dari snapshot
 * pemantauan, tidak dihitung ulang. Karena itu angka di halaman ini tidak bisa
 * berbeda dari angka di peta dan ringkasan beranda.
 */
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { slug } = await params;
  const detail = await loadProjectDetail(slug);
  if (detail === null) {
    return { title: "Proyek tidak ditemukan — Telusur" };
  }
  const { project } = detail;
  return {
    title: `${project.name} — Telusur`,
    description: `${categoryLabel[project.category]} di ${project.desa}, ${project.kecamatan}. Progres resmi ${project.officialProgress}%, estimasi warga ${formatPercent(project.communityProgress)}, status ${statusPresentation[project.status].label}.`,
  };
}

export default async function ProjectDetailPage({ params }: Params) {
  const { slug } = await params;
  const detail = await loadProjectDetail(slug);
  if (detail === null) {
    notFound();
  }

  const { project } = detail;
  const presentation = statusPresentation[project.status];
  const punyaEstimasi = project.communityProgress !== null;

  return (
    <article className="proyek">
      {/* ── A. Identitas proyek ─────────────────────────────────────────── */}
      <header className="proyek-header">
        <nav className="proyek-remah" aria-label="Remah navigasi">
          <ol>
            <li>
              <Link href="/">Beranda</Link>
            </li>
            <li>
              <Link href="/#peta">Peta proyek</Link>
            </li>
            <li aria-current="page">{project.name}</li>
          </ol>
        </nav>

        <p className="proyek-kategori">{categoryLabel[project.category]}</p>
        <h1 className="proyek-judul">{project.name}</h1>

        <div className="proyek-header-meta">
          <p className={`proyek-status ${presentation.textClass}`}>
            <span className={`proyek-status-dot ${presentation.dotClass}`} aria-hidden="true" />
            <span className="proyek-status-label">Status: {presentation.label}</span>
            <span className="proyek-status-arti">— {presentation.meaning}</span>
          </p>
          <p className="proyek-lokasi">
            {project.desa}, Kecamatan {project.kecamatan}
          </p>
          <p className="proyek-diperbarui">
            Terakhir diperbarui {formatDateShort(detail.computedAt)}
          </p>
        </div>

        <div className="proyek-header-aksi">
          <button type="button" className="btn btn-primary" disabled aria-describedby="alasan-belum-bisa">
            Laporkan Kondisi
          </button>
          <p id="alasan-belum-bisa" className="proyek-aksi-catatan">
            Pelaporan warga dibuka pada tahap berikutnya. Tombol ini belum aktif supaya tidak ada
            laporan yang hilang tanpa diproses.
          </p>
        </div>

        <p className="proyek-disclosure">
          Data simulasi untuk keperluan demonstrasi. Proyek ini bukan proyek pemerintah yang sudah
          diverifikasi.
        </p>
      </header>

      <div className="proyek-isi">
        <div className="proyek-utama">
          {/* ── B. Ikhtisar proyek ─────────────────────────────────────────── */}
          <section aria-labelledby="ikhtisar" className="proyek-bagian">
            <h2 id="ikhtisar">Ikhtisar proyek</h2>
            <p className="proyek-deskripsi">{project.description}</p>

            <dl className="proyek-fakta">
              <div>
                <dt>Pagu anggaran</dt>
                <dd>{formatRupiah(project.budgetAllocation)}</dd>
              </div>
              <div>
                <dt>Realisasi pembayaran</dt>
                <dd>
                  {formatRupiah(project.paymentRealization)}{" "}
                  <span className="proyek-fakta-catatan">
                    ({Math.round((project.paymentRealization / project.budgetAllocation) * 100)}% dari pagu)
                  </span>
                </dd>
              </div>
              <div>
                <dt>Sumber dana</dt>
                <dd>{project.fundingSource}</dd>
              </div>
              <div>
                <dt>Pelaksana</dt>
                <dd>{project.contractor}</dd>
              </div>
              <div>
                <dt>Instansi pelaksana</dt>
                <dd className="proyek-belum">Belum tercatat pada data simulasi ini.</dd>
              </div>
              <div>
                <dt>Mulai</dt>
                <dd>{formatDateShort(project.startDate)}</dd>
              </div>
              <div>
                <dt>Target selesai</dt>
                <dd>{formatDateShort(project.endDate)}</dd>
              </div>
              <div>
                <dt>Lokasi</dt>
                <dd>
                  {project.desa}, Kecamatan {project.kecamatan}
                </dd>
              </div>
            </dl>

            {detail.sources.length > 0 && (
              <div className="proyek-sumber">
                <h3>Sumber data</h3>
                <ul>
                  {detail.sources.map((sumber) => (
                    <li key={sumber.url}>
                      <a href={sumber.url} rel="noreferrer noopener" target="_blank">
                        {sumber.name}
                      </a>
                      <span className="proyek-sumber-status">
                        {sumber.status === "SIMULASI" ? "data simulasi" : "terverifikasi"} · dicek{" "}
                        {formatDateShort(sumber.verifiedAt)}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </section>

          {/* ── C. Perbandingan progress ───────────────────────────────────── */}
          <section aria-labelledby="perbandingan" className="proyek-bagian">
            <h2 id="perbandingan">Perbandingan progress</h2>
            <p className="proyek-lede">
              Dua angka di bawah memakai skala yang sama (0–100%), jadi bisa dibandingkan langsung.
            </p>

            <div className="banding">
              <SatuBatang label="Progres resmi" nilai={project.officialProgress} tone="netral" />
              {punyaEstimasi ? (
                <SatuBatang
                  label="Estimasi progres warga"
                  nilai={project.communityProgress ?? 0}
                  tone="aksen"
                />
              ) : (
                <div className="banding-batang banding-kosong">
                  <div className="banding-head">
                    <span className="banding-label">Estimasi progres warga</span>
                    <span className="banding-nilai">belum bisa dihitung</span>
                  </div>
                  <p className="banding-alasan">
                    Bukti warga belum mencukupi untuk menaksir progress. Angka ini tidak ditampilkan
                    sebagai 0% karena 0% berarti “tidak ada kemajuan”, bukan “belum ada data”.
                  </p>
                </div>
              )}
              <div className="banding-skala" aria-hidden="true">
                {[0, 25, 50, 75, 100].map((tanda) => (
                  <span key={tanda}>{tanda}%</span>
                ))}
              </div>
            </div>

            <dl className="banding-ringkas">
              <div>
                <dt>Selisih progress</dt>
                <dd className="banding-selisih">{formatProgressPointDifference(project.progressGap)}</dd>
              </div>
              <div>
                <dt>Klasifikasi pemantauan</dt>
                <dd className={presentation.textClass}>{presentation.label}</dd>
              </div>
              <div>
                <dt>Laporan layak</dt>
                <dd>
                  {project.eligibleReportCount}{" "}
                  <span className="proyek-fakta-catatan">
                    dari {project.eligibleDeviceCount} perangkat berbeda
                  </span>
                </dd>
              </div>
            </dl>

            <div className="banding-penjelasan">
              <h3>Mengapa statusnya {presentation.label.toLowerCase()}</h3>
              <p>{project.explanation}</p>
              {project.flags.length > 0 && (
                <ul className="banding-bendera">
                  {project.flags.map((flag) => (
                    <li key={flag}>{flagLabel[flag]}</li>
                  ))}
                </ul>
              )}
              <p className="banding-catatan">
                Selisih dinyatakan dalam poin persentase, bukan persen relatif: 60 poin berarti
                jarak angka yang sebenarnya, bukan “60% lebih tinggi”.
              </p>
            </div>
          </section>

          {/* ── E. Bukti warga ────────────────────────────────────────────── */}
          <section aria-labelledby="bukti" className="proyek-bagian">
            <h2 id="bukti">Bukti warga</h2>
            <p className="proyek-lede">
              Foto yang dikirim warga beserta estimasi progress yang mereka laporkan.
            </p>
            <EvidenceGallery items={detail.evidence} />
            <p className="proyek-disclosure proyek-disclosure-kecil">
              Semua foto di galeri ini berasal dari data simulasi untuk demonstrasi lomba.
            </p>
          </section>

          {/* ── F. Linimasa ───────────────────────────────────────────────── */}
          <section aria-labelledby="linimasa" className="proyek-bagian">
            <h2 id="linimasa">Linimasa proyek</h2>
            <p className="proyek-lede">
              Kejadian yang benar-benar tercatat pada log audit proyek ini, dari yang paling lama.
            </p>
            <ol className="linimasa">
              {detail.timeline.map((kejadian) => (
                <li key={kejadian.id}>
                  <p className="linimasa-judul">{timelineLabelFor(kejadian.eventType)}</p>
                  <p className="linimasa-waktu">{formatDateShort(kejadian.occurredAt)}</p>
                  {(kejadian.detail ?? timelineHintFor(kejadian.eventType)) !== null && (
                    <p className="linimasa-detail">
                      {[timelineHintFor(kejadian.eventType), kejadian.detail]
                        .filter((bagian) => bagian !== null)
                        .join(" ")}
                    </p>
                  )}
                </li>
              ))}
            </ol>
          </section>
        </div>

        {/* ── D. Lokasi ─────────────────────────────────────────────────────── */}
        <aside className="proyek-samping" aria-labelledby="lokasi">
          <h2 id="lokasi">Lokasi proyek</h2>
          <div className="proyek-map-bingkai">
            <ProjectLocationMap
              latitude={project.latitude}
              longitude={project.longitude}
              status={project.status}
              label={project.name}
            />
          </div>
          <p className="proyek-map-alamat">
            {project.desa}, Kecamatan {project.kecamatan}
          </p>
          <p className="proyek-map-koordinat">
            {project.latitude.toFixed(5)}, {project.longitude.toFixed(5)}
          </p>
        </aside>
      </div>

      {/* ── G. Ajakan melapor ─────────────────────────────────────────────── */}
      <section className="proyek-ajakan" aria-labelledby="ajakan">
        <h2 id="ajakan">Mengetahui kondisi proyek ini di lapangan?</h2>
        <p>
          Aktualisasi informasi proyek dengan mengirimkan laporan dan bukti kondisi pembangunan.
        </p>
        <button type="button" className="btn btn-primary" disabled aria-describedby="alasan-ajakan">
          Laporkan Kondisi
        </button>
        <p id="alasan-ajakan" className="proyek-aksi-catatan">
          Tahap pelaporan warga sedang disiapkan. Sampai itu aktif, halaman ini menampilkan data
          yang sudah tercatat tanpa menerima kiriman baru.
        </p>
        <p className="proyek-ajakan-pagu">
          Pagu proyek ini {formatBudgetShort(project.budgetAllocation)} · status pemantauan{" "}
          {presentation.label.toLowerCase()}
        </p>
      </section>
    </article>
  );
}

/** Satu batang progress pada skala 0–100%. Angkanya juga ditulis, bukan hanya digambar. */
function SatuBatang({
  label,
  nilai,
  tone,
}: {
  label: string;
  nilai: number;
  tone: "netral" | "aksen";
}) {
  const aman = Math.min(100, Math.max(0, nilai));
  return (
    <div className="banding-batang">
      <div className="banding-head">
        <span className="banding-label">{label}</span>
        <span className="banding-nilai">{nilai}%</span>
      </div>
      <div className="banding-track">
        <div className={`banding-fill banding-fill-${tone}`} style={{ width: `${aman}%` }} />
      </div>
    </div>
  );
}

/** Dipakai halaman "tidak ditemukan" untuk menautkan balik ke peta. */
export type { ProjectDetail };
