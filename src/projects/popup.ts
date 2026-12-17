import { categoryLabel, statusPresentation } from "@/projects/presentation";
import { formatBudgetShort, formatPercent } from "@/projects/format";
import type { MonitoringStatus, ProjectCategory } from "@/domain/types";

/**
 * Pembangun isi popup penanda proyek di peta.
 *
 * Dipisah dari komponen peta (`ProjectMap.tsx`) sebagai fungsi murni TANPA JSX,
 * supaya bisa diuji langsung oleh vitest: berkas `.tsx` ber-JSX tidak bisa
 * diimpor berkas uji di proyek ini (tsconfig memakai `jsx: preserve`).
 *
 * Aturan yang dijaga di sini:
 * - Seluruh data proyek diloloskan (`escapeHtml`) sebelum masuk ke HTML.
 * - Warna status ditulis sebagai atribut `style` karena warna status tidak boleh
 *   berubah antar tema; seluruh warna lain datang dari kelas dan token tema.
 * - Estimasi warga yang belum ada ditampilkan sebagai "Menunggu verifikasi",
 *   BUKAN angka 0% yang menyesatkan.
 * - Dua aksi ditulis bertumpuk di dalam wadah `.map-popup-aksi` supaya tidak
 *   pernah berdampingan.
 */

export type ProyekPopup = {
  slug: string;
  name: string;
  category: ProjectCategory;
  kecamatan: string;
  status: MonitoringStatus;
  officialProgress: number;
  communityProgress: number | null;
  budgetAllocation: number;
};

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/** Panah kanan (aksi utama) dan kamera (aksi sekunder) sebagai SVG sebaris. */
const IKON_PANAH = `<svg class="map-popup-ikon" viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14"/><path d="M13 6l6 6-6 6"/></svg>`;
const IKON_KAMERA = `<svg class="map-popup-ikon" viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 8.6A2.4 2.4 0 0 1 6.4 6.2h1.3l1-1.6a1.2 1.2 0 0 1 1-.6h4.6a1.2 1.2 0 0 1 1 .6l1 1.6h1.3A2.4 2.4 0 0 1 20 8.6v8.2a2.4 2.4 0 0 1-2.4 2.4H6.4A2.4 2.4 0 0 1 4 16.8V8.6Z"/><circle cx="12" cy="12.6" r="3"/></svg>`;

const batasi = (nilai: number): number => Math.max(0, Math.min(100, nilai));

export function buildPopupHtml(project: ProyekPopup): string {
  const presentation = statusPresentation[project.status];
  const adaEstimasi = project.communityProgress !== null;
  const resmi = batasi(project.officialProgress);
  const warga = adaEstimasi ? batasi(project.communityProgress ?? 0) : 0;
  const pagu = project.budgetAllocation > 0 ? formatBudgetShort(project.budgetAllocation) : "belum tercatat";

  const kolomWarga = adaEstimasi
    ? `<span class="map-popup-nilai">${escapeHtml(formatPercent(project.communityProgress))}</span>
          <span class="map-popup-rel map-popup-rel-warga" aria-hidden="true"><span style="width:${warga}%"></span></span>`
    : `<span class="map-popup-nilai map-popup-nilai-menunggu">Menunggu verifikasi</span>
          <span class="map-popup-rel map-popup-rel-kosong" aria-hidden="true"><span style="width:100%"></span></span>`;

  return `
    <div class="map-popup">
      <p class="map-popup-status" style="color:${presentation.markerColor}">
        <span class="map-popup-titik" style="background:${presentation.markerColor}"></span>${escapeHtml(presentation.label)}
      </p>
      <p class="map-popup-title">${escapeHtml(project.name)}</p>
      <p class="map-popup-meta">
        ${escapeHtml(categoryLabel[project.category])} &middot; ${escapeHtml(project.kecamatan)}
      </p>

      <div class="map-popup-banding">
        <div class="map-popup-kolom">
          <span class="map-popup-label">Progress resmi</span>
          <span class="map-popup-nilai">${project.officialProgress}%</span>
          <span class="map-popup-rel" aria-hidden="true"><span style="width:${resmi}%"></span></span>
        </div>
        <div class="map-popup-kolom">
          <span class="map-popup-label">Estimasi warga</span>
          ${kolomWarga}
        </div>
      </div>

      <p class="map-popup-pagu">Pagu anggaran <strong>${escapeHtml(pagu)}</strong></p>

      <div class="map-popup-aksi">
        <a class="map-popup-tombol" href="/proyek/${escapeHtml(project.slug)}">
          Lihat detail proyek ${IKON_PANAH}
        </a>
        <a class="map-popup-tombol-sekunder" href="/lapor?proyek=${escapeHtml(project.slug)}">
          ${IKON_KAMERA} Laporkan kondisi proyek
        </a>
      </div>
    </div>
  `;
}
