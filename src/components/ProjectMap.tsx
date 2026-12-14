"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import L from "leaflet";

import { categoryLabel, statusPresentation } from "@/projects/presentation";
import { formatBudgetShort, formatPercent } from "@/projects/format";
import { useTheme } from "@/theme/ThemeProvider";
import type { MonitoringStatus, ProjectCategory } from "@/domain/types";

import "leaflet/dist/leaflet.css";

export type MapProject = {
  id: string;
  name: string;
  category: ProjectCategory;
  kecamatan: string;
  latitude: number;
  longitude: number;
  status: MonitoringStatus;
  officialProgress: number;
  communityProgress: number | null;
  budgetAllocation: number;
};

type ProjectMapProps = {
  projects: MapProject[];
  selectedProjectId: string | null;
  onSelectProject: (projectId: string) => void;
};

const DEMO_CENTER: L.LatLngExpression = [-6.9696, 110.4252];
const ALL_PROJECTS_PADDING: [number, number] = [48, 48];
const MARKER_RADIUS = 6.5;
const MARKER_SELECTED_RADIUS = 9;
/** Garis penanda: tipis, hanya sebagai pemisah dari ubin di belakangnya. */
const MARKER_OUTLINE_WIDTH = 1.5;

export function ProjectMap({ projects, selectedProjectId, onSelectProject }: ProjectMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const markersRef = useRef<Map<string, L.CircleMarker>>(new Map());
  const [isNavigationHintVisible, setIsNavigationHintVisible] = useState(false);

  /*
   * Basemap mengikuti tema yang BENAR-BENAR berlaku, bukan pilihan tersimpan:
   * pengguna yang belum memilih apa pun boleh berubah temanya dari pengaturan
   * sistem, dan peta harus ikut saat itu juga.
   */
  const { resolvedTheme } = useTheme();
  const isDark = resolvedTheme === "dark";

  /*
   * Ubin peta diminta ke rute milik kita sendiri (/api/map-tiles), bukan ke
   * CARTO langsung. Rute itu yang menyisipkan kunci API di sisi server, jadi
   * kunci tersebut tidak pernah sampai ke browser.
   *
   * Dua gaya yang ASLI, bukan ubin terang yang dibalik saringan CSS:
   * Positron untuk tema terang, Dark Matter untuk tema gelap. Membalik ubin
   * terang menghasilkan warna yang salah dan label yang tetap gelap.
   */
  const tileStyle = isDark ? "dark_all" : "light_all";
  const tileAttribution =
    '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors, &copy; <a href="https://carto.com/attributions">CARTO</a>';

  /** Warna garis penanda: kontras terhadap ubin, jadi berbeda per tema. */
  const outlineColor = isDark ? "#0b0f10" : "#ffffff";

  // Efek pertama: buat peta sekali saja, sekaligus pasang cara berinteraksinya.
  useEffect(() => {
    const container = containerRef.current;
    if (container === null || mapRef.current !== null) {
      return;
    }

    const map = L.map(container, {
      center: DEMO_CENTER,
      zoom: 12,
      // Kontrol zoom bawaan Leaflet dimatikan karena kita menggambar sendiri:
      // tombolnya berbahasa Indonesia dan ada tombol "semua proyek" tambahan.
      zoomControl: false,
      // Kota demo hanya enam kecamatan, jadi pengguna tidak perlu bisa keluar jauh.
      minZoom: 10,
      maxZoom: 17,
      // Gulir biasa sengaja tidak meng-zoom peta, supaya orang yang sedang
      // menggulir halaman tidak terjebak di dalam peta. Zoom lewat gulir hanya
      // aktif bila tombol Ctrl (atau Cmd di macOS) ditekan.
      scrollWheelZoom: false,
      doubleClickZoom: true,
    });

    const layer = L.tileLayer(`/api/map-tiles/{z}/{x}/{y}?style=${tileStyle}`, {
      attribution: tileAttribution,
      maxZoom: 19,
      minZoom: 10,
    }).addTo(map);

    tileLayerRef.current = layer;
    mapRef.current = map;

    function handleControlWheel(event: WheelEvent) {
      if (!event.ctrlKey && !event.metaKey) {
        return;
      }
      // preventDefault wajib di sini: tanpa itu, Ctrl + gulir akan meng-zoom
      // seluruh halaman, bukan petanya.
      event.preventDefault();
      map.setZoom(map.getZoom() + (event.deltaY < 0 ? 1 : -1));
    }

    const showNavigationHint = () => setIsNavigationHintVisible(true);
    const hideNavigationHint = () => setIsNavigationHintVisible(false);

    container.addEventListener("wheel", handleControlWheel, { passive: false });
    container.addEventListener("mouseenter", showNavigationHint);
    container.addEventListener("mouseleave", hideNavigationHint);
    container.addEventListener("focusin", showNavigationHint);
    container.addEventListener("focusout", hideNavigationHint);

    // Leaflet menghitung ukuran wadah saat peta dibuat. Kalau wadahnya baru
    // selesai ditata setelah itu — dan itu memang terjadi, karena explorer
    // memakai tinggi yang dihitung — ubinnya perlu dihitung ulang.
    const resizeObserver = new ResizeObserver(() => map.invalidateSize());
    resizeObserver.observe(container);

    return () => {
      container.removeEventListener("wheel", handleControlWheel);
      container.removeEventListener("mouseenter", showNavigationHint);
      container.removeEventListener("mouseleave", hideNavigationHint);
      container.removeEventListener("focusin", showNavigationHint);
      container.removeEventListener("focusout", hideNavigationHint);
      resizeObserver.disconnect();
      map.remove();
      mapRef.current = null;
      tileLayerRef.current = null;
      markersRef.current.clear();
    };
    // Peta dibuat sekali saja. Gaya ubinnya diganti oleh efek di bawah, bukan
    // dengan membongkar dan memasang ulang peta — itu akan menghapus posisi,
    // zoom, dan penanda yang sedang aktif.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /*
   * Gaya ubin diganti saat tema berubah, memakai `setUrl` pada lapisan yang
   * sudah ada. Yang TIDAK dilakukan di sini: memasang ulang peta. Pemasangan
   * ulang akan mengembalikan pusat dan zoom ke nilai awal dan menghapus
   * penanda yang sedang terpilih.
   */
  useEffect(() => {
    tileLayerRef.current?.setUrl(`/api/map-tiles/{z}/{x}/{y}?style=${tileStyle}`);
  }, [tileStyle]);

  // Efek kedua: gambar ulang penanda setiap daftar proyek yang terlihat berubah.
  useEffect(() => {
    const map = mapRef.current;
    if (map === null) {
      return;
    }

    for (const marker of markersRef.current.values()) {
      marker.remove();
    }
    markersRef.current.clear();

    for (const project of projects) {
      const presentation = statusPresentation[project.status];
      const isSelected = project.id === selectedProjectId;
      const marker = L.circleMarker([project.latitude, project.longitude], {
        radius: isSelected ? MARKER_SELECTED_RADIUS : MARKER_RADIUS,
        color: outlineColor,
        weight: MARKER_OUTLINE_WIDTH,
        fillColor: presentation.markerColor,
        fillOpacity: 1,
      });

      marker.bindPopup(buildPopupHtml(project), { closeButton: true, maxWidth: 280 });
      marker.on("click", () => onSelectProject(project.id));
      marker.bindTooltip(project.name, { direction: "top", offset: [0, -8], opacity: 0.95 });
      marker.addTo(map);
      markersRef.current.set(project.id, marker);
    }

    if (projects.length > 0) {
      map.fitBounds(boundsOf(projects), { padding: ALL_PROJECTS_PADDING, maxZoom: 14 });
    }
  }, [projects, onSelectProject, outlineColor, selectedProjectId]);

  // Efek ketiga: saat satu proyek dipilih dari daftar, peta mengikutinya.
  useEffect(() => {
    const map = mapRef.current;
    if (map === null || selectedProjectId === null) {
      return;
    }
    const marker = markersRef.current.get(selectedProjectId);
    const project = projects.find((candidate) => candidate.id === selectedProjectId);
    if (marker === undefined || project === undefined) {
      return;
    }

    marker.bringToFront();
    map.flyTo([project.latitude, project.longitude], Math.max(map.getZoom(), 14), {
      duration: 0.6,
    });
    marker.openPopup();
  }, [projects, selectedProjectId]);

  const zoomByOneStep = useCallback((direction: 1 | -1) => {
    const map = mapRef.current;
    if (map === null) {
      return;
    }
    map.setZoom(map.getZoom() + direction);
  }, []);

  function showEveryProject() {
    const map = mapRef.current;
    if (map === null || projects.length === 0) {
      return;
    }
    map.fitBounds(boundsOf(projects), { padding: ALL_PROJECTS_PADDING, maxZoom: 14 });
  }

  return (
    <div className="relative h-full w-full">
      <div
        ref={containerRef}
        className="map-canvas"
        role="application"
        aria-label="Peta proyek infrastruktur yang dipantau"
      />

      {/*
        Kontrol peta memakai bentuk yang sama dengan tombol aplikasi: permukaan
        bertema, garis tipis, dan hover yang hanya mengganti warna teks. Tombol
        ikon-saja di sini diberi `title` dan `aria-label`, dan tombol "Semua
        proyek" tetap berlabel karena ikon saja pernah salah dibaca sebagai
        "fullscreen".
      */}
      <div className="map-controls">
        <button
          type="button"
          onClick={showEveryProject}
          title="Tampilkan seluruh proyek"
          className="map-control map-control-wide"
        >
          <ShowAllIcon />
          <span>Semua proyek</span>
        </button>
      </div>

      <div className="map-controls map-controls-right">
        <MapControlButton label="Perbesar" onClick={() => zoomByOneStep(1)}>
          <PlusIcon />
        </MapControlButton>
        <MapControlButton label="Perkecil" onClick={() => zoomByOneStep(-1)}>
          <MinusIcon />
        </MapControlButton>
      </div>

      {isNavigationHintVisible && (
        <p className="map-hint">Ctrl + gulir untuk zoom &middot; geser untuk menggeser peta</p>
      )}
    </div>
  );
}

function boundsOf(projects: MapProject[]): L.LatLngBounds {
  return L.latLngBounds(projects.map((project) => [project.latitude, project.longitude]));
}

function MapControlButton({
  label,
  onClick,
  children,
}: {
  label: string;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button type="button" onClick={onClick} title={label} aria-label={label} className="map-control">
      {children}
    </button>
  );
}

function PlusIcon() {
  return (
    <svg viewBox="0 0 20 20" aria-hidden="true">
      <line x1="10" y1="4" x2="10" y2="16" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      <line x1="4" y1="10" x2="16" y2="10" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

function MinusIcon() {
  return (
    <svg viewBox="0 0 20 20" aria-hidden="true">
      <line x1="4" y1="10" x2="16" y2="10" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

function ShowAllIcon() {
  return (
    <svg viewBox="0 0 20 20" aria-hidden="true">
      <path
        d="M4 7.5V4h3.5M16 7.5V4h-3.5M4 12.5V16h3.5M16 12.5V16h-3.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <circle cx="10" cy="10" r="2.25" fill="currentColor" />
    </svg>
  );
}

function buildPopupHtml(project: MapProject): string {
  const presentation = statusPresentation[project.status];

  /*
   * Warnanya dari kelas, bukan dari atribut style bertuliskan kode warna.
   *
   * Versi sebelumnya menulis warna gelap langsung di dalam HTML popup
   * (#101828, #667085). Di tema gelap, permukaan popup memang gelap, jadi teks
   * gelap di atas permukaan gelap nyaris tidak terbaca. Dengan kelas, warnanya
   * mengikuti token tema dan masalah itu hilang di kedua tema sekaligus.
   */
  return `
    <div class="map-popup">
      <p class="map-popup-status" style="color:${presentation.markerColor}">
        ${escapeHtml(presentation.label)}
      </p>
      <p class="map-popup-title">${escapeHtml(project.name)}</p>
      <p class="map-popup-meta">
        ${escapeHtml(categoryLabel[project.category])} &middot; ${escapeHtml(project.kecamatan)}
      </p>
      <dl class="map-popup-figures">
        <div><dt>Progress resmi</dt><dd>${project.officialProgress}%</dd></div>
        <div><dt>Estimasi warga</dt><dd>${escapeHtml(formatPercent(project.communityProgress))}</dd></div>
      </dl>
      <p class="map-popup-budget">Pagu ${escapeHtml(formatBudgetShort(project.budgetAllocation))}</p>
    </div>
  `;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}
