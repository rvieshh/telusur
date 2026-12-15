"use client";

import { useEffect, useRef } from "react";

import type { MonitoringStatus } from "@/domain/types";
import { statusPresentation } from "@/projects/presentation";
import { useTheme } from "@/theme/ThemeProvider";

import "leaflet/dist/leaflet.css";

/**
 * Peta kecil untuk SATU proyek.
 *
 * Sengaja bukan pemakaian ulang `ProjectMap`: peta itu alat penjelajahan —
 * ia menggambar seluruh proyek, mengurus popup, dan menggeser kamera mengikuti
 * pilihan. Di halaman detail tidak ada yang perlu dipilih, jadi yang dibutuhkan
 * hanya satu titik di lokasinya. Yang tetap dipakai bersama: rute ubin
 * `/api/map-tiles` (kunci CARTO tetap di server), warna penanda dari definisi
 * status yang sama, dan gaya ubin yang mengikuti tema.
 *
 * Gulir halaman tidak pernah direbut: roda gulir di atas peta membiarkan
 * halaman bergulir, dan zoom hanya lewat tombol.
 */
export function ProjectLocationMap({
  latitude,
  longitude,
  status,
  label,
}: {
  latitude: number;
  longitude: number;
  status: MonitoringStatus;
  label: string;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<import("leaflet").Map | null>(null);
  const tileRef = useRef<import("leaflet").TileLayer | null>(null);
  const markerRef = useRef<import("leaflet").CircleMarker | null>(null);
  const { resolvedTheme } = useTheme();
  const isDark = resolvedTheme === "dark";

  useEffect(() => {
    let dibatalkan = false;

    async function siapkan() {
      const container = containerRef.current;
      if (container === null || mapRef.current !== null) {
        return;
      }
      // Leaflet menyentuh `window` saat modulnya dibaca, jadi ia dimuat hanya
      // di peramban — bukan di impor tingkat atas.
      const L = (await import("leaflet")).default;
      if (dibatalkan || containerRef.current === null) {
        return;
      }

      const map = L.map(container, {
        center: [latitude, longitude],
        zoom: 16,
        scrollWheelZoom: false,
        minZoom: 12,
        maxZoom: 18,
      });
      map.zoomControl.setPosition("topright");

      tileRef.current = L.tileLayer(`/api/map-tiles/{z}/{x}/{y}?style=${isDark ? "dark_all" : "light_all"}`, {
        attribution:
          '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors, &copy; <a href="https://carto.com/attributions">CARTO</a>',
        maxZoom: 19,
        minZoom: 12,
      }).addTo(map);

      markerRef.current = L.circleMarker([latitude, longitude], {
        radius: 7,
        color: isDark ? "#0b0f10" : "#ffffff",
        weight: 2,
        fillColor: statusPresentation[status].markerColor,
        fillOpacity: 1,
      }).addTo(map);
      markerRef.current.bindTooltip(label, { direction: "top", offset: [0, -10], opacity: 0.95 });

      const resizeObserver = new ResizeObserver(() => map.invalidateSize());
      resizeObserver.observe(container);
      mapRef.current = map;

      return () => resizeObserver.disconnect();
    }

    const bersihkan = siapkan();
    return () => {
      dibatalkan = true;
      void bersihkan.then((fn) => fn?.());
      mapRef.current?.remove();
      mapRef.current = null;
      tileRef.current = null;
      markerRef.current = null;
    };
    // Peta dibuat sekali; gaya ubin dan warnanya diurus efek di bawah.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    tileRef.current?.setUrl(`/api/map-tiles/{z}/{x}/{y}?style=${isDark ? "dark_all" : "light_all"}`);
    markerRef.current?.setStyle({ color: isDark ? "#0b0f10" : "#ffffff" });
  }, [isDark]);

  return (
    <div
      ref={containerRef}
      className="proyek-map-canvas"
      role="application"
      aria-label={`Peta lokasi proyek: ${label}`}
    />
  );
}
