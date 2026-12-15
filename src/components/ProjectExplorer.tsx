"use client";

import dynamic from "next/dynamic";
import { useEffect, useMemo, useRef, useState } from "react";

import type { MapProject } from "@/components/ProjectMap";
import { Select } from "@/components/ui/Select";
import { monitoredLocations, locationForProject } from "@/geospatial/locations";
import {
  categoryDisplayOrder,
  categoryLabel,
  statusDisplayOrder,
  statusPresentation,
} from "@/projects/presentation";
import { formatBudgetShort } from "@/projects/format";
import type { ProjectListItem } from "@/projects/queries";
import type { MonitoringStatus, ProjectCategory } from "@/domain/types";

/**
 * Penjelajah proyek: peta dan daftar dalam SATU wadah.
 *
 * Susunannya diubah dari panel samping berisi tumpukan kartu menjadi penjelajah
 * bergaya perkakas peta:
 *   1. bilah alat mendatar (cari + status + kategori + kecamatan);
 *   2. satu wadah berisi peta (±70%) dan daftar hasil (±30%) dengan tinggi sama;
 *   3. keterangan warna status di bawahnya.
 *
 * Filter tidak lagi memakan ruang vertikal di samping peta, dan yang menggulir
 * di dalam wadah hanya daftarnya — peta tidak pernah menggeser tinggi wadah.
 *
 * Seluruh logika penyaringan dan keadaan filter tetap yang lama; yang berubah
 * hanya susunan dan tampilannya.
 */

/**
 * Leaflet menyentuh `window` saat modulnya dibaca, sementara Next tetap
 * merender komponen client sekali di server untuk HTML pertama. Karena itu peta
 * dimuat hanya di browser; yang dirender server adalah penanda "memuat peta".
 */
const ProjectMap = dynamic(
  () => import("@/components/ProjectMap").then((module) => module.ProjectMap),
  {
    ssr: false,
    loading: () => <div className="explorer-map-loading">Memuat peta...</div>,
  },
);

type StatusFilter = MonitoringStatus | "SEMUA";
type CategoryFilter = ProjectCategory | "SEMUA";

export function ProjectExplorer({ projects }: { projects: ProjectListItem[] }) {
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null);
  const listRef = useRef<HTMLUListElement | null>(null);
  const [searchText, setSearchText] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("SEMUA");
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>("SEMUA");
  const [kecamatanFilter, setKecamatanFilter] = useState("SEMUA");
  /*
   * Filter lokasi memakai identitas stabil dari daftar lokasi, bukan nama
   * tampilan. Nilainya disetel dari peta hero atau dari tombol pilih lokasi di
   * legenda — bukan dari kotak pilih tersendiri, karena dengan data demo
   * sekarang hanya ada satu kota sehingga kotak pilihnya tidak menyaring
   * apa pun. Kemampuannya tetap ada, hanya tersaji sebagai penanda yang bisa
   * dilepas, bukan sebagai kendali yang selalu memakan ruang.
   */
  const [locationFilter, setLocationFilter] = useState("SEMUA");
  /*
   * Penyaring status jamak dari bagian ringkasan ("perlu perhatian" = anomali +
   * waspada). Kotak pilih status hanya bisa satu nilai, jadi permintaan jamak
   * disimpan terpisah dan ditampilkan sebagai penanda yang bisa dilepas — sama
   * seperti penyaring lokasi di atas. Dengan begitu tampilan kotak pilih yang
   * sudah disetujui tidak berubah, dan tidak ada sistem penyaring kedua.
   */
  const [statusSetFilter, setStatusSetFilter] = useState<MonitoringStatus[] | null>(null);

  useEffect(() => {
    function handleProjectSelected(event: Event) {
      const detail = (event as CustomEvent<{ projectId: string }>).detail;
      if (detail?.projectId) {
        setSelectedProjectId(detail.projectId);
      }
    }
    window.addEventListener("telusur:select-project", handleProjectSelected);
    return () => window.removeEventListener("telusur:select-project", handleProjectSelected);
  }, []);

  /*
   * Baris terpilih dijaga terlihat di dalam daftarnya sendiri.
   *
   * Yang digeser hanya `scrollTop` wadah daftar, bukan `scrollIntoView`: yang
   * terakhir itu bisa menggeser seluruh halaman sekaligus dan memulai animasi
   * gulir yang baru setiap kali pilihan berubah. Di sini tidak ada animasi sama
   * sekali, jadi memilih proyek berturut-turut cepat tidak menumpuk gerakan.
   */
  useEffect(() => {
    if (selectedProjectId === null) {
      return;
    }
    const list = listRef.current;
    if (list === null) {
      return;
    }
    const row = list.querySelector<HTMLElement>(`[data-project-id="${CSS.escape(selectedProjectId)}"]`);
    if (row === null) {
      return;
    }
    const listRect = list.getBoundingClientRect();
    const rowRect = row.getBoundingClientRect();
    if (rowRect.top < listRect.top) {
      list.scrollTop -= listRect.top - rowRect.top + 8;
    } else if (rowRect.bottom > listRect.bottom) {
      list.scrollTop += rowRect.bottom - listRect.bottom + 8;
    }
  }, [selectedProjectId]);

  useEffect(() => {
    function handleStatusFilter(event: Event) {
      const detail = (event as CustomEvent<{ statuses?: MonitoringStatus[] }>).detail;
      const statuses = detail?.statuses;
      if (!Array.isArray(statuses) || statuses.length === 0) {
        return;
      }
      const tunggal = statuses[0];
      if (statuses.length === 1 && tunggal !== undefined) {
        // Satu status: pakai penyaring yang sudah ada, tanpa penanda tambahan.
        setStatusFilter(tunggal);
        setStatusSetFilter(null);
        return;
      }
      // Lebih dari satu: kotak pilih dikosongkan, penanda yang berlaku.
      setStatusFilter("SEMUA");
      setStatusSetFilter(statuses);
    }
    window.addEventListener("telusur:filter-status", handleStatusFilter);
    return () => window.removeEventListener("telusur:filter-status", handleStatusFilter);
  }, []);

  useEffect(() => {
    function handleLocationFilter(event: Event) {
      const detail = (event as CustomEvent<{ locationId: string }>).detail;
      if (detail?.locationId) {
        setLocationFilter(detail.locationId);
      }
    }
    window.addEventListener("telusur:filter-location", handleLocationFilter);
    return () => window.removeEventListener("telusur:filter-location", handleLocationFilter);
  }, []);

  const kecamatanList = useMemo(
    () => [...new Set(projects.map((project) => project.kecamatan))].sort((a, b) => a.localeCompare(b)),
    [projects],
  );

  const visibleProjects = useMemo(() => {
    const needle = searchText.trim().toLowerCase();

    return projects.filter((project) => {
      const matchesStatusSet =
        statusSetFilter === null || statusSetFilter.includes(project.status);
      const matchesSearch =
        needle.length === 0 ||
        project.name.toLowerCase().includes(needle) ||
        project.desa.toLowerCase().includes(needle) ||
        project.kecamatan.toLowerCase().includes(needle);
      const matchesStatus = statusFilter === "SEMUA" || project.status === statusFilter;
      const matchesCategory = categoryFilter === "SEMUA" || project.category === categoryFilter;
      const matchesKecamatan = kecamatanFilter === "SEMUA" || project.kecamatan === kecamatanFilter;
      /* Kecocokan lokasi dihitung dengan fungsi yang sama yang dipakai peta
         hero untuk menempatkan penandanya, jadi angka di popover dan jumlah
         baris di daftar tidak mungkin berbeda. */
      const matchesLocation =
        locationFilter === "SEMUA" || locationForProject(project)?.id === locationFilter;

      return (
        matchesSearch &&
        matchesStatus &&
        matchesStatusSet &&
        matchesCategory &&
        matchesKecamatan &&
        matchesLocation
      );
    });
  }, [projects, searchText, statusFilter, statusSetFilter, categoryFilter, kecamatanFilter, locationFilter]);

  const mapProjects: MapProject[] = visibleProjects.map((project) => ({
    id: project.id,
    slug: project.slug,
    name: project.name,
    category: project.category,
    kecamatan: project.kecamatan,
    latitude: project.latitude,
    longitude: project.longitude,
    status: project.status,
    officialProgress: project.officialProgress,
    communityProgress: project.communityProgress,
    budgetAllocation: project.budgetAllocation,
  }));

  const isFiltered =
    searchText.trim().length > 0 ||
    statusFilter !== "SEMUA" ||
    categoryFilter !== "SEMUA" ||
    kecamatanFilter !== "SEMUA" ||
    locationFilter !== "SEMUA" ||
    statusSetFilter !== null;

  const activeLocation = monitoredLocations.find((location) => location.id === locationFilter);

  /** Status yang benar-benar muncul di daftar, beserta jumlahnya. */
  const statusCounts = useMemo(() => {
    const counts = new Map<MonitoringStatus, number>();
    for (const project of projects) {
      counts.set(project.status, (counts.get(project.status) ?? 0) + 1);
    }
    return counts;
  }, [projects]);

  function resetFilters() {
    setSearchText("");
    setStatusFilter("SEMUA");
    setCategoryFilter("SEMUA");
    setKecamatanFilter("SEMUA");
    setLocationFilter("SEMUA");
    setStatusSetFilter(null);
  }

  return (
    <>
      {/*
        Bilah alat mendatar. Sengaja TANPA kartu pembungkus: kendalinya sendiri
        sudah punya permukaan dan garis masing-masing, jadi membungkusnya lagi
        hanya menambah satu kotak yang tidak melakukan apa-apa.
      */}
      <div className="filter-toolbar">
        <label className="filter-search">
          <span className="visually-hidden">Cari proyek</span>
          <SearchIcon />
          <input
            type="search"
            value={searchText}
            onChange={(event) => setSearchText(event.target.value)}
            placeholder="Cari nama proyek, desa, atau kecamatan"
          />
        </label>

        <div className="filter-selects">
          <Select<StatusFilter>
            label="Status"
            value={statusFilter}
            onChange={setStatusFilter}
            options={[
              { value: "SEMUA", label: "Semua status" },
              ...statusDisplayOrder.map((status) => ({
                value: status,
                label: statusPresentation[status].label,
              })),
            ]}
          />
          <Select<CategoryFilter>
            label="Kategori"
            value={categoryFilter}
            onChange={setCategoryFilter}
            options={[
              { value: "SEMUA", label: "Semua kategori" },
              ...categoryDisplayOrder.map((category) => ({
                value: category,
                label: categoryLabel[category],
              })),
            ]}
          />
          <Select
            label="Kecamatan"
            value={kecamatanFilter}
            onChange={setKecamatanFilter}
            options={[
              { value: "SEMUA", label: "Semua kecamatan" },
              ...kecamatanList.map((kecamatan) => ({ value: kecamatan, label: kecamatan })),
            ]}
          />
        </div>

        {statusSetFilter !== null && (
          <div className="filter-chip">
            <span className="filter-chip-label">Perlu perhatian</span>
            <span className="filter-chip-value">
              {statusSetFilter.map((status) => statusPresentation[status].label).join(" + ")}
            </span>
            <button
              type="button"
              className="filter-chip-clear"
              onClick={() => setStatusSetFilter(null)}
              aria-label="Hapus filter perlu perhatian"
            >
              Hapus
            </button>
          </div>
        )}

        {activeLocation !== undefined && (
          <div className="filter-chip">
            <span className="filter-chip-label">Lokasi</span>
            <span className="filter-chip-value">{activeLocation.name}</span>
            <button
              type="button"
              className="filter-chip-clear"
              onClick={() => setLocationFilter("SEMUA")}
              aria-label={`Hapus filter lokasi ${activeLocation.name}`}
            >
              Hapus
            </button>
          </div>
        )}

        {isFiltered && (
          <button type="button" className="filter-reset" onClick={resetFilters}>
            Hapus semua filter
          </button>
        )}
      </div>

      {/* Satu wadah: peta dan daftar hasil dengan tinggi yang sama. */}
      <div className="explorer">
        <div className="explorer-map">
          <ProjectMap
            projects={mapProjects}
            selectedProjectId={selectedProjectId}
            onSelectProject={setSelectedProjectId}
            /*
             * Popup ditutup pengguna. Pembandingan identitas dilakukan di sini:
             * peristiwa tutup dari popup LAMA tidak boleh menghapus pilihan yang
             * lebih baru. Karena itu yang diubah adalah state saat ini, bukan
             * nilai yang tertangkap saat penutupan terjadi.
             */
            onDismissProject={(projectId) =>
              setSelectedProjectId((current) => (current === projectId ? null : current))
            }
          />
        </div>

        <aside className="explorer-results" aria-label="Hasil pencarian proyek">
          <header className="explorer-results-head">
            <h3>Daftar proyek</h3>
            <p aria-live="polite">
              {visibleProjects.length} dari {projects.length}
            </p>
          </header>

          {visibleProjects.length === 0 ? (
            <p className="explorer-empty">
              Tidak ada proyek yang cocok dengan filter ini. Longgarkan salah satu filter untuk
              melihat proyek lainnya.
            </p>
          ) : (
            <ul className="explorer-list" ref={listRef}>
              {visibleProjects.map((project) => (
                <li key={project.id}>
                  <ProjectRow
                    project={project}
                    isSelected={project.id === selectedProjectId}
                    onSelect={() => setSelectedProjectId(project.id)}
                    /* Penanda identitas: dipakai penyelarasan gulir dan diuji
                       langsung oleh pengujian peramban. */
                    projectId={project.id}
                  />
                  {/*
                    Tautan detail diletakkan DI LUAR tombol baris, bukan di
                    dalamnya: <a> di dalam <button> tidak sah, dan pembaca layar
                    akan membacanya sebagai satu kendali. Baris tetap memilih
                    proyek di peta; tautan ini membuka halaman detailnya.
                  */}
                  <a className="project-row-detail" href={`/proyek/${project.slug}`}>
                    Detail proyek
                    <span aria-hidden="true"> →</span>
                  </a>
                </li>
              ))}
            </ul>
          )}
        </aside>
      </div>

      {/*
        Keterangan warna status: diambil dari definisi status yang sama dengan
        yang dipakai penanda peta, jadi tidak ada dua sumber kebenaran.
      */}
      <div className="explorer-legend">
        <p className="explorer-legend-note">
          Warna penanda menunjukkan status pemantauan, bukan kesimpulan hukum.
        </p>
        <ul className="explorer-legend-items">
          {statusDisplayOrder.map((status) => (
            <li key={status}>
              <span
                className={`explorer-legend-dot ${statusPresentation[status].dotClass}`}
                aria-hidden="true"
              />
              <span className="explorer-legend-label">{statusPresentation[status].label}</span>
              <span className="explorer-legend-count">{statusCounts.get(status) ?? 0}</span>
            </li>
          ))}
        </ul>
      </div>
    </>
  );
}

/**
 * Satu baris hasil proyek.
 *
 * Menggantikan kartu bertumpuk: tanpa kotak, tanpa bayangan, dan tanpa lencana
 * yang berlebihan. Yang dibandingkan antarproyek — progress resmi, estimasi
 * warga, dan pagu — ditaruh sejajar dalam kolom angka, dengan angka yang rata
 * digitnya (tabular) supaya bisa dibandingkan sekilas.
 */
function ProjectRow({
  project,
  isSelected,
  onSelect,
  projectId,
}: {
  project: ProjectListItem;
  isSelected: boolean;
  onSelect: () => void;
  projectId: string;
}) {
  const presentation = statusPresentation[project.status];
  const hasEstimate = project.communityProgress !== null;

  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={isSelected}
      className="project-row"
      data-project-id={projectId}
      data-selected={isSelected ? "true" : "false"}
    >
      <span className="project-row-top">
        <span className={`project-row-status ${presentation.textClass}`}>
          <span className={`project-row-dot ${presentation.dotClass}`} aria-hidden="true" />
          {presentation.label}
        </span>
        <span className="project-row-budget">{formatBudgetShort(project.budgetAllocation)}</span>
      </span>

      <span className="project-row-name">{project.name}</span>

      <span className="project-row-meta">
        {categoryLabel[project.category]} &middot; {project.desa}, {project.kecamatan}
      </span>

      <span className="project-row-progress">
        <ProgressBar label="Resmi" value={project.officialProgress} tone="netral" />
        {/* Estimasi warga yang belum ada ditulis "—", bukan 0: nol berarti
            "tidak ada kemajuan", sedangkan yang benar adalah "belum ada data". */}
        {hasEstimate ? (
          <ProgressBar label="Warga" value={project.communityProgress} tone="aksen" />
        ) : (
          <ProgressBar label="Warga" value={null} tone="aksen" />
        )}
      </span>

      {project.flags.length > 0 && (
        <span className="project-row-flags">
          {project.flags.map((flag) => (
            <span key={flag} className="project-row-flag">
              {flag === "MOLOR" ? "Molor dari jadwal" : "Klaim selesai meragukan"}
            </span>
          ))}
        </span>
      )}
    </button>
  );
}

function ProgressBar({
  label,
  value,
  tone,
}: {
  label: string;
  value: number | null;
  tone: "netral" | "aksen";
}) {
  return (
    <span className="progress">
      <span className="progress-head">
        <span className="progress-label">{label}</span>
        <span className="progress-value">
          {value === null ? "—" : `${value}%`}
        </span>
      </span>
      <span className="progress-track">
        <span
          className={`progress-fill progress-fill-${tone}`}
          style={{ width: `${value === null ? 0 : Math.min(100, Math.max(0, value))}%` }}
        />
      </span>
    </span>
  );
}

function SearchIcon() {
  return (
    <svg viewBox="0 0 20 20" className="filter-search-icon" aria-hidden="true">
      <circle cx="9" cy="9" r="5.4" fill="none" stroke="currentColor" strokeWidth="1.8" />
      <line
        x1="13.2"
        y1="13.2"
        x2="17"
        y2="17"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </svg>
  );
}
