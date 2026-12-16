"use client";

import { useEffect, useRef } from "react";

import type { MonitoringStatus } from "@/domain/types";
import { statusPresentation } from "@/projects/presentation";
import { useTheme } from "@/theme/ThemeProvider";

import "leaflet/dist/leaflet.css";

export type TitikPeta = { latitude: number; longitude: number };

/**
 * Peta kecil di halaman pelaporan: titik proyek, titik pelapor, dan garis
 * penghubungnya. Peta ini SEKUNDER — ia menjelaskan jarak, bukan menggantikan
 * formulirnya, dan tidak pernah memblokir pengiriman kalau ubinnya gagal dimuat.
 *
 * Titik pelapor di sini hanya untuk pelapor sendiri. Koordinat presisi warga
 * tidak pernah ditampilkan di halaman publik; halaman detail proyek hanya
 * menampilkan lokasi PROYEKNYA.
 */
export function LocationPreviewMap({
  proyek,
  status,
  pelapor,
  label,
}: {
  proyek: TitikPeta;
  status: MonitoringStatus;
  pelapor: TitikPeta | null;
  label: string;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<import("leaflet").Map | null>(null);
  const tileRef = useRef<import("leaflet").TileLayer | null>(null);
  const titikPelaporRef = useRef<import("leaflet").CircleMarker | null>(null);
  const garisRef = useRef<import("leaflet").Polyline | null>(null);
  const { resolvedTheme } = useTheme();
  const isDark = resolvedTheme === "dark";

  useEffect(() => {
    let dibatalkan = false;

    async function siapkan() {
      const container = containerRef.current;
      if (container === null || mapRef.current !== null) {
        return;
      }
      const L = (await import("leaflet")).default;
      if (dibatalkan || containerRef.current === null) {
        return;
      }

      const map = L.map(container, {
        center: [proyek.latitude, proyek.longitude],
        zoom: 15,
        scrollWheelZoom: false,
        minZoom: 11,
        maxZoom: 18,
      });
      map.zoomControl.setPosition("topright");

      tileRef.current = L.tileLayer(
        `/api/map-tiles/{z}/{x}/{y}?style=${isDark ? "dark_all" : "light_all"}`,
        {
          attribution:
            '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors, &copy; <a href="https://carto.com/attributions">CARTO</a>',
          maxZoom: 19,
          minZoom: 11,
        },
      ).addTo(map);

      // Penanda proyek memakai bahasa visual yang sama dengan peta lain.
      L.circleMarker([proyek.latitude, proyek.longitude], {
        radius: 7,
        color: isDark ? "#0b0f10" : "#ffffff",
        weight: 2,
        fillColor: statusPresentation[status].markerColor,
        fillOpacity: 1,
      })
        .addTo(map)
        .bindTooltip(label, { direction: "top", offset: [0, -10], opacity: 0.95 });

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
      titikPelaporRef.current = null;
      garisRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Titik pelapor muncul setelah lokasi didapat — tanpa membongkar petanya.
  useEffect(() => {
    let dibatalkan = false;
    async function gambar() {
      const map = mapRef.current;
      if (map === null) {
        return;
      }
      const L = (await import("leaflet")).default;
      if (dibatalkan) {
        return;
      }

      titikPelaporRef.current?.remove();
      garisRef.current?.remove();
      titikPelaporRef.current = null;
      garisRef.current = null;

      if (pelapor === null) {
        return;
      }

      garisRef.current = L.polyline(
        [
          [proyek.latitude, proyek.longitude],
          [pelapor.latitude, pelapor.longitude],
        ],
        { color: isDark ? "#c6ff00" : "#4a6600", weight: 1.5, dashArray: "4 4", opacity: 0.9 },
      ).addTo(map);

      titikPelaporRef.current = L.circleMarker([pelapor.latitude, pelapor.longitude], {
        radius: 7,
        color: isDark ? "#0b0f10" : "#ffffff",
        weight: 2,
        fillColor: isDark ? "#c6ff00" : "#4a6600",
        fillOpacity: 1,
      })
        .addTo(map)
        .bindTooltip("Lokasi Anda saat melapor", { direction: "top", offset: [0, -10] });

      const batas = L.latLngBounds([
        [proyek.latitude, proyek.longitude],
        [pelapor.latitude, pelapor.longitude],
      ]);
      map.fitBounds(batas.pad(0.35), { maxZoom: 16, animate: false });
    }
    void gambar();
    return () => {
      dibatalkan = true;
    };
  }, [pelapor, proyek.latitude, proyek.longitude, isDark]);

  useEffect(() => {
    tileRef.current?.setUrl(`/api/map-tiles/{z}/{x}/{y}?style=${isDark ? "dark_all" : "light_all"}`);
  }, [isDark]);

  return (
    <div
      ref={containerRef}
      className="lapor-map-canvas"
      role="application"
      aria-label="Peta jarak antara lokasi proyek dan lokasi Anda"
    />
  );
}
