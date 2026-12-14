"use client";

import dynamic from "next/dynamic";
import { useEffect, useMemo, useState } from "react";

import type { MapProject } from "@/components/ProjectMap";
import { monitoredLocations, locationForProject } from "@/geospatial/locations";
import {
  categoryDisplayOrder,
  categoryLabel,
  statusDisplayOrder,
  statusPresentation,
} from "@/projects/presentation";
import { formatBudgetShort, formatPercent } from "@/projects/format";
import type { ProjectListItem } from "@/projects/queries";
import type { MonitoringStatus, ProjectCategory } from "@/domain/types";

/**
 * Leaflet menyentuh `window` saat modulnya dibaca, sementara Next tetap
 * merender komponen client sekali di server untuk HTML pertama. Karena itu peta
 * dimuat hanya di browser; yang dirender server adalah penanda "memuat peta".
 */
const ProjectMap = dynamic(
  () => import("@/components/ProjectMap").then((module) => module.ProjectMap),
  {
    ssr: false,
    loading: () => (
      <div className="map-canvas grid place-items-center text-sm text-muted">Memuat peta...</div>
    ),
  },
);

type StatusFilter = MonitoringStatus | "SEMUA";
type CategoryFilter = ProjectCategory | "SEMUA";

export function ProjectExplorer({ projects }: { projects: ProjectListItem[] }) {
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null);
  const [searchText, setSearchText] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("SEMUA");
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>("SEMUA");
  const [kecamatanFilter, setKecamatanFilter] = useState("SEMUA");
  /*
   * Filter lokasi: kota yang dipantau, memakai identitas stabil dari daftar
   * lokasi (bukan nama tampilan). Nilainya hanya bisa disetel dari luar lewat
   * kejadian — misalnya saat pengunjung mengklik penanda di peta hero — atau
   * dari kotak pilih di bilah filter ini.
   *
   * Sengaja menjadi SATU state yang sama dengan penyaring lain di atas, bukan
   * sistem penyaringan tersendiri: daftar proyek, penghitung, dan peta Leaflet
   * di bawahnya otomatis ikut karena semuanya membaca hasil penyaringan yang sama.
   */
  const [locationFilter, setLocationFilter] = useState("SEMUA");

  /*
   * Peta geospasial di hero mengirim proyek yang dipilih lewat kejadian
   * kustom, bukan lewat tautan ke halaman detail yang belum ada. Halaman
   * detail proyek adalah pekerjaan berikutnya; sampai itu jadi, tautan dari
   * popover mengarah ke peta Leaflet di halaman ini dan proyeknya langsung
   * terpilih — bukan tautan mati.
   */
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
   * Terima permintaan filter lokasi dari penanda di peta hero.
   *
   * Yang datang hanya satu identitas lokasi; sisanya urusan komponen ini, yang
   * memang sudah memegang seluruh penyaringan. Kejadian ini tidak menambah jalur
   * penyaringan kedua, hanya menyetel satu nilai filter yang sudah ada.
   */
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
      const matchesSearch =
        needle.length === 0 ||
        project.name.toLowerCase().includes(needle) ||
        project.desa.toLowerCase().includes(needle) ||
        project.kecamatan.toLowerCase().includes(needle);
      const matchesStatus = statusFilter === "SEMUA" || project.status === statusFilter;
      const matchesCategory = categoryFilter === "SEMUA" || project.category === categoryFilter;
      const matchesKecamatan = kecamatanFilter === "SEMUA" || project.kecamatan === kecamatanFilter;
      /*
       * Kecocokan lokasi dihitung dengan fungsi yang sama yang dipakai peta
       * hero untuk menempatkan penanda. Karena keduanya memakai satu fungsi,
       * angka di popover dan jumlah baris di daftar tidak mungkin berbeda.
       */
      const matchesLocation =
        locationFilter === "SEMUA" || locationForProject(project)?.id === locationFilter;

      return matchesSearch && matchesStatus && matchesCategory && matchesKecamatan && matchesLocation;
    });
  }, [projects, searchText, statusFilter, categoryFilter, kecamatanFilter, locationFilter]);

  const mapProjects: MapProject[] = visibleProjects.map((project) => ({
    id: project.id,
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
    locationFilter !== "SEMUA";

  /** Lokasi yang punya proyek, untuk kotak pilih. Dihitung dari data proyek. */
  const activeLocations = useMemo(() => {
    const used = new Set(
      projects
        .map((project) => locationForProject(project)?.id)
        .filter((id): id is string => id !== undefined),
    );
    return monitoredLocations.filter((location) => used.has(location.id));
  }, [projects]);

  function resetFilters() {
    setSearchText("");
    setStatusFilter("SEMUA");
    setCategoryFilter("SEMUA");
    setKecamatanFilter("SEMUA");
    setLocationFilter("SEMUA");
  }

  return (
    <div className="mt-6 grid gap-4 lg:grid-cols-[minmax(0,1fr)_360px] xl:grid-cols-[minmax(0,1fr)_400px]">
      {/*
        Di layar besar peta dan daftar berdampingan. Di layar sempit keduanya
        ditumpuk: peta lebih dulu, karena itu yang menjelaskan produknya.
      */}
      <div className="order-1 h-[360px] overflow-hidden rounded-panel border border-hairline sm:h-[440px] lg:order-none lg:h-[640px]">
        <ProjectMap
          projects={mapProjects}
          selectedProjectId={selectedProjectId}
          onSelectProject={setSelectedProjectId}
        />
      </div>

      <div className="order-2 flex min-h-0 flex-col gap-3 lg:order-none">
        <FilterBar
          searchText={searchText}
          onSearchTextChange={setSearchText}
          statusFilter={statusFilter}
          onStatusFilterChange={setStatusFilter}
          categoryFilter={categoryFilter}
          onCategoryFilterChange={setCategoryFilter}
          kecamatanFilter={kecamatanFilter}
          onKecamatanFilterChange={setKecamatanFilter}
          kecamatanList={kecamatanList}
          locationFilter={locationFilter}
          onLocationFilterChange={setLocationFilter}
          locations={activeLocations}
          isFiltered={isFiltered}
          onReset={resetFilters}
        />

        <p className="text-[13px] text-muted" aria-live="polite">
          {visibleProjects.length} dari {projects.length} proyek ditampilkan
        </p>

        <ul className="flex max-h-[380px] flex-col gap-2 overflow-y-auto pr-1 lg:max-h-[460px]">
          {visibleProjects.map((project) => (
            <li key={project.id}>
              <ProjectCard
                project={project}
                isSelected={project.id === selectedProjectId}
                onSelect={() => setSelectedProjectId(project.id)}
              />
            </li>
          ))}
          {visibleProjects.length === 0 && (
            <li className="rounded-card border border-dashed border-control-border px-4 py-6 text-center text-sm text-muted">
              Tidak ada proyek yang cocok dengan filter ini.
            </li>
          )}
        </ul>
      </div>
    </div>
  );
}

type FilterBarProps = {
  searchText: string;
  onSearchTextChange: (value: string) => void;
  statusFilter: StatusFilter;
  onStatusFilterChange: (value: StatusFilter) => void;
  categoryFilter: CategoryFilter;
  onCategoryFilterChange: (value: CategoryFilter) => void;
  kecamatanFilter: string;
  onKecamatanFilterChange: (value: string) => void;
  kecamatanList: string[];
  locationFilter: string;
  onLocationFilterChange: (value: string) => void;
  locations: { id: string; name: string }[];
  isFiltered: boolean;
  onReset: () => void;
};

function FilterBar(props: FilterBarProps) {
  const activeLocation = props.locations.find((location) => location.id === props.locationFilter);

  return (
    <div className="rounded-panel border border-hairline bg-surface p-3">
      <label className="block">
        <span className="text-[12px] font-medium text-muted">Cari proyek</span>
        <input
          type="search"
          value={props.searchText}
          onChange={(event) => props.onSearchTextChange(event.target.value)}
          placeholder="Nama proyek atau desa"
          className="mt-1 h-10 w-full rounded-control border border-control-border bg-canvas px-3 text-sm text-ink placeholder:text-muted"
        />
      </label>

      {/*
        Penanda filter yang sedang aktif, tampil di bilah ini — tempat yang sama
        dengan penyaring lain. Muncul hanya saat ada lokasi yang disaring, jadi
        pengunjung yang datang dari peta hero langsung melihat kenapa daftarnya
        menyusut, dan bisa melepasnya di sini tanpa menggulir kembali.
      */}
      {activeLocation !== undefined && (
        <div className="mt-3 flex items-center gap-2 rounded-control border border-hairline bg-canvas px-2.5 py-1.5">
          <span className="text-[12px] text-muted">Lokasi</span>
          <span className="text-[13px] font-medium text-ink">{activeLocation.name}</span>
          <button
            type="button"
            onClick={() => props.onLocationFilterChange("SEMUA")}
            className="btn-quiet ml-auto !h-7 !px-1.5"
            aria-label={`Hapus filter lokasi ${activeLocation.name}`}
          >
            Hapus
          </button>
        </div>
      )}

      <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3 lg:grid-cols-1">
        <SelectField<StatusFilter>
          label="Status"
          value={props.statusFilter}
          onChange={props.onStatusFilterChange}
          options={[
            { value: "SEMUA", label: "Semua status" },
            ...statusDisplayOrder.map((status) => ({
              value: status,
              label: statusPresentation[status].label,
            })),
          ]}
        />
        <SelectField<CategoryFilter>
          label="Kategori"
          value={props.categoryFilter}
          onChange={props.onCategoryFilterChange}
          options={[
            { value: "SEMUA", label: "Semua kategori" },
            ...categoryDisplayOrder.map((category) => ({
              value: category,
              label: categoryLabel[category],
            })),
          ]}
        />
        <SelectField
          label="Kecamatan"
          value={props.kecamatanFilter}
          onChange={props.onKecamatanFilterChange}
          options={[
            { value: "SEMUA", label: "Semua kecamatan" },
            ...props.kecamatanList.map((kecamatan) => ({ value: kecamatan, label: kecamatan })),
          ]}
        />
        {/* Daftar lokasi diisi dari data proyek, jadi kota yang belum punya
            proyek tidak muncul sebagai pilihan kosong. */}
        {props.locations.length > 0 && (
          <SelectField
            label="Lokasi"
            value={props.locationFilter}
            onChange={props.onLocationFilterChange}
            options={[
              { value: "SEMUA", label: "Semua lokasi" },
              ...props.locations.map((location) => ({
                value: location.id,
                label: location.name,
              })),
            ]}
          />
        )}
      </div>

      {props.isFiltered && (
        <button
          type="button"
          onClick={props.onReset}
          className="mt-3 h-9 w-full rounded-control border border-control-border bg-canvas text-[13px] font-medium text-body transition-colors duration-150 ease-out hover:text-accent-text"
        >
          Hapus semua filter
        </button>
      )}
    </div>
  );
}

/**
 * Select yang nilainya bertipe union, bukan string bebas.
 *
 * Ini satu-satunya tempat di komponen ini yang perlu memberi tahu TypeScript
 * apa yang sebenarnya sudah dijamin oleh elemen <select>: nilainya selalu salah
 * satu dari daftar `options` yang kita sendiri yang menyusun.
 */
function SelectField<T extends string>({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: T;
  onChange: (value: T) => void;
  options: { value: T; label: string }[];
}) {
  return (
    <label className="block">
      <span className="text-[12px] font-medium text-muted">{label}</span>
      <select
        value={value}
        onChange={(event) => onChange(event.target.value as T)}
        className="mt-1 h-10 w-full rounded-control border border-control-border bg-canvas px-3 text-sm text-ink"
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </label>
  );
}

function ProjectCard({
  project,
  isSelected,
  onSelect,
}: {
  project: ProjectListItem;
  isSelected: boolean;
  onSelect: () => void;
}) {
  const presentation = statusPresentation[project.status];

  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={isSelected}
      className={`w-full rounded-panel border bg-canvas p-3 text-left transition-colors ${
        isSelected ? "border-accent bg-accent-soft" : "border-hairline hover:border-control-border"
      }`}
    >
      <span className="flex items-center gap-2">
        <span className={`h-2 w-2 shrink-0 rounded-full ${presentation.dotClass}`} aria-hidden="true" />
        <span className={`text-[12px] font-medium ${presentation.textClass}`}>
          {presentation.label}
        </span>
      </span>

      <span className="mt-1.5 block text-[14px] font-semibold leading-snug text-ink">
        {project.name}
      </span>

      <span className="mt-0.5 block text-[12px] text-muted">
        {categoryLabel[project.category]} &middot; {project.kecamatan} &middot; {project.desa}
      </span>

      <span className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1 text-[12px]">
        <span className="text-muted">Progress resmi</span>
        <span className="text-right text-ink tabular-nums">{project.officialProgress}%</span>
        <span className="text-muted">Estimasi warga</span>
        <span className="text-right text-ink tabular-nums">
          {formatPercent(project.communityProgress)}
        </span>
        <span className="text-muted">Pagu</span>
        <span className="text-right text-ink tabular-nums">
          {formatBudgetShort(project.budgetAllocation)}
        </span>
      </span>

      {project.flags.length > 0 && (
        <span className="mt-2 flex flex-wrap gap-1.5">
          {project.flags.map((flag) => (
            <span
              key={flag}
              className="rounded-control border border-hairline bg-surface px-1.5 py-0.5 text-[11px] font-medium text-body"
            >
              {flag === "MOLOR" ? "Molor dari jadwal" : "Klaim selesai meragukan"}
            </span>
          ))}
        </span>
      )}
    </button>
  );
}
