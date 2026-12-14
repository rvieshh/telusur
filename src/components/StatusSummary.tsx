"use client";

import { Tooltip } from "@/components/ui/Tooltip";
import {
  formatBudgetShort,
  formatProgressPointDifference,
  formatRupiah,
} from "@/projects/format";
import { statusDisplayOrder, statusPresentation } from "@/projects/presentation";
import type { ProjectListItem } from "@/projects/queries";
import type { MonitoringStatus } from "@/domain/types";

/**
 * Ringkasan pemantauan.
 *
 * Seluruh angka di sini diturunkan dari daftar proyek yang sama dengan yang
 * dipakai peta, jadi tidak mungkin ada dua angka berbeda untuk hal yang sama.
 * Tidak ada data baru, tren, atau perbandingan historis di sini — hanya yang
 * memang ada di himpunan data.
 */

/** Status yang dihitung "perlu perhatian", sama seperti di mesin pantau. */
const ATTENTION_STATUSES: MonitoringStatus[] = ["ANOMALI", "WASPADA"];

/** Berapa proyek dengan selisih terbesar yang ditampilkan. */
const LARGEST_GAP_COUNT = 5;

/**
 * Berpindah ke penjelajah peta. Bagian itu sudah punya identitas `#peta` untuk
 * tautan lain di halaman, jadi tidak perlu id baru.
 */
function goToExplorer() {
  const target = document.getElementById("peta");
  if (target === null) {
    return;
  }
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  target.scrollIntoView({ behavior: reducedMotion ? "auto" : "smooth", block: "start" });
}

/**
 * Meminta penyaring status dipasang di penjelajah peta.
 *
 * Dipakai jalur yang sudah ada untuk bagian lain halaman ini (peristiwa khusus
 * di window), jadi tidak ada sistem penyaring kedua: penjelajah tetap
 * satu-satunya pemilik keadaan penyaring.
 */
function requestStatusFilter(statuses: MonitoringStatus[]) {
  window.dispatchEvent(new CustomEvent("telusur:filter-status", { detail: { statuses } }));
  goToExplorer();
}

/** Memilih satu proyek di penjelajah, memakai mekanisme pemilihan yang sudah ada. */
function requestProject(projectId: string) {
  window.dispatchEvent(new CustomEvent("telusur:select-project", { detail: { projectId } }));
  goToExplorer();
}

export function StatusSummary({ projects }: { projects: ProjectListItem[] }) {
  const countsByStatus = new Map<MonitoringStatus, number>();
  for (const status of statusDisplayOrder) {
    countsByStatus.set(status, 0);
  }
  for (const project of projects) {
    countsByStatus.set(project.status, (countsByStatus.get(project.status) ?? 0) + 1);
  }

  const totalBudget = projects.reduce((sum, project) => sum + project.budgetAllocation, 0);
  const totalReports = projects.reduce((sum, project) => sum + project.eligibleReportCount, 0);

  const largestGaps = [...projects]
    .filter((project) => project.progressGap !== null)
    .sort((left, right) => Math.abs(right.progressGap ?? 0) - Math.abs(left.progressGap ?? 0))
    .slice(0, LARGEST_GAP_COUNT);

  return (
    <div className="monitor">
      <MonitoringMetrics
        totalProjects={projects.length}
        totalReports={totalReports}
        totalBudget={totalBudget}
      />

      <div className="monitor-columns">
        <StatusDistribution countsByStatus={countsByStatus} total={projects.length} />
        <LargestGaps projects={largestGaps} />
      </div>
    </div>
  );
}

/**
 * Tiga angka pokok, disajikan sebagai satu deret mendatar.
 *
 * Sengaja TANPA kartu masing-masing: tiga angka besar yang dipisahkan jarak
 * sudah cukup jadi satu blok, dan membungkusnya jadi tiga kotak hanya menambah
 * tiga garis yang tidak menjelaskan apa pun.
 */
function MonitoringMetrics({
  totalProjects,
  totalReports,
  totalBudget,
}: {
  totalProjects: number;
  totalReports: number;
  totalBudget: number;
}) {
  return (
    <ul className="monitor-metrics">
      <li className="monitor-metric">
        <span className="monitor-metric-value">{totalProjects}</span>
        <span className="monitor-metric-label">Proyek dipantau</span>
      </li>
      <li className="monitor-metric">
        <Tooltip label="Laporan warga yang sudah memenuhi syarat dan ikut dihitung dalam penilaian.">
          <span className="monitor-metric-value">{totalReports}</span>
          <span className="monitor-metric-label">Laporan warga dihitung</span>
        </Tooltip>
      </li>
      <li className="monitor-metric">
        {/*
          Angka yang tampil disingkat karena ruangnya terbatas; nilai penuhnya
          tetap bisa dibaca lewat keterangan ini.
        */}
        <Tooltip label={`Nilai penuh: ${formatRupiah(totalBudget)}`}>
          <span className="monitor-metric-value">{formatBudgetShort(totalBudget)}</span>
          <span className="monitor-metric-label">Pagu dipantau</span>
        </Tooltip>
      </li>
    </ul>
  );
}

/**
 * Sebaran status sebagai satu batang bersegmen.
 *
 * Menggantikan empat batang progres terpisah: empat batang dengan skala
 * masing-masing membuat pembaca menghitung sendiri perbandingan antarstatus,
 * sedangkan satu batang bersegmen menunjukkan proporsinya sekaligus.
 */
function StatusDistribution({
  countsByStatus,
  total,
}: {
  countsByStatus: Map<MonitoringStatus, number>;
  total: number;
}) {
  // Status tanpa proyek tidak digambar sebagai segmen, tetapi tetap muncul di
  // legenda dengan angka nol supaya keempat statusnya selalu terbaca.
  const rendered = statusDisplayOrder.filter((status) => (countsByStatus.get(status) ?? 0) > 0);

  return (
    <section className="monitor-block monitor-sticky" aria-labelledby="sebaran-status-judul">
      <h3 className="monitor-block-title" id="sebaran-status-judul">
        Sebaran status
      </h3>
      <p className="monitor-block-note">
        Bagian tiap status dari {total} proyek yang dipantau. Tekan salah satu untuk menyaring peta.
      </p>

      {rendered.length === 0 ? (
        <p className="monitor-block-note">Belum ada proyek untuk ditampilkan.</p>
      ) : (
        <div className="distribution" role="img" aria-label={`Sebaran status dari ${total} proyek`}>
          {rendered.map((status) => {
            const count = countsByStatus.get(status) ?? 0;
            const share = (count / total) * 100;
            const presentation = statusPresentation[status];
            return (
              <button
                key={status}
                type="button"
                className="distribution-segment"
                style={{ flexGrow: count, flexBasis: 0 }}
                data-status={status}
                aria-label={`${presentation.label}: ${count} proyek, ${Math.round(share)} persen`}
                onClick={() => requestStatusFilter([status])}
              >
                <Tooltip label={`${presentation.label}: ${count} proyek (${Math.round(share)}%)`}>
                  <span className={`distribution-segment-fill ${presentation.dotClass}`} />
                </Tooltip>
              </button>
            );
          })}
        </div>
      )}

      <ul className="distribution-legend">
        {statusDisplayOrder.map((status) => {
          const count = countsByStatus.get(status) ?? 0;
          const share = total === 0 ? 0 : (count / total) * 100;
          const presentation = statusPresentation[status];
          const isEmpty = count === 0;

          return (
            <li key={status}>
              <button
                type="button"
                className="distribution-item"
                data-status={status}
                disabled={isEmpty}
                aria-label={`${presentation.label}: ${count} proyek, ${Math.round(share)} persen`}
                onClick={() => requestStatusFilter([status])}
              >
                <Tooltip
                  label={`${presentation.meaning} Tekan untuk menampilkan proyek dengan status ini di peta.`}
                >
                  <span className={`distribution-dot ${presentation.dotClass}`} aria-hidden="true" />
                  <span className="distribution-name">{presentation.label}</span>
                  <span className="distribution-count">{count}</span>
                  <span className="distribution-share">
                    {total === 0 ? "—" : `${Math.round(share)}%`}
                  </span>
                </Tooltip>
              </button>
            </li>
          );
        })}
      </ul>

      <p className="monitor-block-note">
        Status adalah indikasi pemantauan dari selisih progres resmi dan bukti lapangan, bukan
        kesimpulan hukum. Rinciannya ada di{" "}
        <a className="monitor-link" href="#metodologi">
          metodologi
        </a>
        .
      </p>
    </section>
  );
}

/**
 * Lima proyek dengan selisih terbesar.
 *
 * Kedua batang memakai satu skala 0-100%, jadi panjangnya bisa dibandingkan
 * langsung — baik antarproyek maupun antara progres resmi dan estimasi warga di
 * proyek yang sama. Angka selisihnya memakai warna status, bukan aksen: aksen
 * menandai tindakan, sedangkan warna status menjelaskan tingkat persoalan.
 */
function LargestGaps({ projects }: { projects: ProjectListItem[] }) {
  return (
    <section className="monitor-block" aria-labelledby="selisih-terbesar-judul">
      <h3 className="monitor-block-title" id="selisih-terbesar-judul">
        Selisih progres terbesar
      </h3>
      <p className="monitor-block-note">
        Lima proyek dengan jarak terjauh antara progres resmi dan estimasi warga. Tekan satu baris
        untuk membukanya di peta.
      </p>

      {projects.length === 0 ? (
        <p className="monitor-block-note">
          Belum ada proyek dengan laporan warga yang cukup untuk dihitung selisihnya.
        </p>
      ) : (
        <ul className="gap-list">
          {projects.map((project) => {
            const presentation = statusPresentation[project.status];
            return (
              <li key={project.id}>
                <button
                  type="button"
                  className="gap-row"
                  data-project-id={project.id}
                  onClick={() => requestProject(project.id)}
                >
                  <span className="gap-head">
                    <span className="gap-name">{project.name}</span>
                    <span className={`gap-value ${presentation.textClass}`}>
                      {formatProgressPointDifference(project.progressGap)}
                    </span>
                  </span>
                  <span className="gap-meta">
                    {project.kecamatan} &middot; {project.desa}
                  </span>
                  <GapBar label="Resmi" value={project.officialProgress} tone="resmi" />
                  <GapBar label="Warga" value={project.communityProgress} tone="warga" />
                </button>
              </li>
            );
          })}
        </ul>
      )}

      <button
        type="button"
        className="section-action"
        onClick={() => requestStatusFilter(ATTENTION_STATUSES)}
      >
        Jelajahi proyek yang perlu perhatian
        <span aria-hidden="true">&rarr;</span>
      </button>
    </section>
  );
}

/** Satu batang pembanding pada skala tetap 0-100%. */
function GapBar({
  label,
  value,
  tone,
}: {
  label: string;
  value: number | null;
  tone: "resmi" | "warga";
}) {
  const clamped = value === null ? 0 : Math.min(100, Math.max(0, value));

  return (
    <span className="gap-bar">
      <span className="gap-bar-head">
        <span className="gap-bar-label">{label}</span>
        <span className="gap-bar-value">{value === null ? "belum ada" : `${value}%`}</span>
      </span>
      <span className="gap-bar-track">
        <span className={`gap-bar-fill gap-bar-fill-${tone}`} style={{ width: `${clamped}%` }} />
      </span>
    </span>
  );
}
