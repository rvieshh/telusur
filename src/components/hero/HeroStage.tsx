"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import type { HeroMap, HeroMapLocation } from "@/geospatial/shapes";
import { formatBudgetShort } from "@/projects/format";
import { useTheme } from "@/theme/ThemeProvider";

import { drawDotGrid, sampleLandDots, type DotGrid } from "./dotMatrix";

/**
 * Peta hero.
 *
 * Satu kanvas memuat matriks titik daratan Indonesia; satu lapisan di atasnya
 * memuat penanda lokasi yang bisa dibuka.
 *
 * Yang sengaja TIDAK ada di sini:
 *  - animasi per bingkai. Titiknya diam, dan seluruh matriks hanya digambar
 *    ulang saat ukuran kanvas benar-benar berubah. Tidak ada partikel yang
 *    bergerak, tidak ada denyut, tidak ada gelung gambar 60 bingkai per detik.
 *  - garis luar daratan, lengkung dekoratif, dan cahaya pada titik biasa.
 *    Semuanya dihapus pada penyempurnaan ini karena terbaca sebagai derau.
 *  - tampilan regional, kamera yang menembus masuk, tombol kembali, dan
 *    penanda per proyek.
 *  - label tetap di peta. Nama tempat hanya muncul di dalam popover.
 */

/** Batas piksel per piksel CSS. Titiknya diam, jadi kerapatan tinggi tidak
 *  membebani apa pun setelah penggambaran pertama. */
const MAXIMUM_PIXEL_RATIO = 2;
/** Jarak antar titik di layar, dalam piksel CSS. Prompt: 6-7px di desktop. */
const DOT_SPACING_DESKTOP = 6.5;
/** Layar sempit memakai jarak lebih rapat: peta di ponsel jauh lebih kecil,
 *  jadi jarak 6,5px di sana menghasilkan kepulauan yang nyaris kosong. */
const DOT_SPACING_COMPACT = 4;
/** Diameter titik 2,7px — di dalam rentang 2,5-3px yang diminta. */
const DOT_RADIUS = 1.35;
/** Warna titik cadangan bila tokennya belum terbaca (mis. saat pengujian). */
const DOT_COLOR_FALLBACK = "#454c50";
const COMPACT_MAXIMUM_WIDTH = 900;
/** Skala tambahan di layar sempit, supaya kepulauan tetap mengisi band-nya. */
const COMPACT_SCALE = 1.4;
/** Jeda belas kasih sebelum popover menutup saat kursor meninggalkannya. */
const CLOSE_DELAY_MS = 240;
const POPOVER_WIDTH = 272;
const VIEWPORT_MARGIN = 12;

type Point = { left: number; top: number };

function clamp(value: number, minimum: number, maximum: number): number {
  return Math.min(Math.max(value, minimum), Math.max(minimum, maximum));
}

export function HeroStage({ map }: { map: HeroMap }) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const closeTimerRef = useRef<number | null>(null);

  /*
   * Warna titik mengikuti token tema, bukan angka tetap di dalam berkas ini:
   * matriks titik ada di kanvas, dan kanvas tidak bisa diwarnai oleh CSS.
   * Karena itu warnanya dibaca dari token, dan mengganti tema menggambar ulang
   * kanvasnya (lihat daftar kebergantungan efek di bawah).
   */
  const { resolvedTheme } = useTheme();

  /* Ukuran kanvas disimpan di state supaya letak penanda bisa dihitung dalam
     piksel layar langsung. */
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [openLocationId, setOpenLocationId] = useState<string | null>(null);
  /** Popover yang dipaku (dibuka lewat klik) tidak ikut menutup saat kursor pergi. */
  const [pinnedLocationId, setPinnedLocationId] = useState<string | null>(null);
  const [popoverHeight, setPopoverHeight] = useState(196);

  const openLocation = useCallback((locationId: string) => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    setOpenLocationId(locationId);
  }, []);

  const closeLater = useCallback(() => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
    }
    closeTimerRef.current = window.setTimeout(() => {
      closeTimerRef.current = null;
      setOpenLocationId((current) => (current === pinnedLocationId ? current : null));
    }, CLOSE_DELAY_MS);
  }, [pinnedLocationId]);

  const closeNow = useCallback(() => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    setOpenLocationId(null);
    setPinnedLocationId(null);
  }, []);

  /*
   * Penggambaran matriks titik.
   *
   * Jarak titik ditentukan di ruang LAYAR, lalu dibagi faktor skala gambar.
   * Akibatnya jarak antar titik tetap sama pada ukuran layar apa pun —
   * kalau jaraknya ditentukan di ruang gambar, peta di ponsel akan menjadi
   * satu bidang kelabu karena ribuan titik saling menindih.
   */
  useEffect(() => {
    const containerNode = containerRef.current;
    const canvasNode = canvasRef.current;
    if (containerNode === null || canvasNode === null) {
      return;
    }
    const container: HTMLDivElement = containerNode;
    const canvas: HTMLCanvasElement = canvasNode;

    function render() {
      const bounds = container.getBoundingClientRect();
      const width = bounds.width;
      const height = bounds.height;
      if (width === 0 || height === 0) {
        return;
      }

      const pixelRatio = Math.min(window.devicePixelRatio, MAXIMUM_PIXEL_RATIO);
      canvas.width = Math.round(width * pixelRatio);
      canvas.height = Math.round(height * pixelRatio);

      const context = canvas.getContext("2d");
      if (context === null) {
        return;
      }

      /*
       * Kanvas penguji tersendiri, sebesar ruang gambar. `isPointInPath`
       * menguji di ruang koordinat kanvas, jadi kanvas penguji yang kecil
       * membuat sebagian besar titik dianggap di luar daratan.
       */
      const sampler = document.createElement("canvas");
      sampler.width = Math.ceil(map.viewWidth);
      sampler.height = Math.ceil(map.viewHeight);
      const samplerContext = sampler.getContext("2d");
      if (samplerContext === null) {
        return;
      }

      const isCompact = width < COMPACT_MAXIMUM_WIDTH;
      const scale = (width / map.viewWidth) * (isCompact ? COMPACT_SCALE : 1);
      const spacingOnScreen = isCompact ? DOT_SPACING_COMPACT : DOT_SPACING_DESKTOP;

      const grid: DotGrid = sampleLandDots(samplerContext, new Path2D(map.landPath), {
        spacing: spacingOnScreen / scale,
        bounds: map.landBounds,
      });

      context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
      context.clearRect(0, 0, width, height);
      context.translate(width / 2, height / 2);
      context.scale(scale, scale);
      context.translate(-map.viewWidth / 2, -map.viewHeight / 2);
      drawDotGrid({
        context,
        grid,
        radius: DOT_RADIUS / scale,
        color:
          getComputedStyle(document.documentElement).getPropertyValue("--hero-dot-color").trim() ||
          DOT_COLOR_FALLBACK,
      });

      setSize({ width, height });
      window.__heroMapStats = {
        particles: grid.count,
        spacing: spacingOnScreen,
        mode: isCompact ? "compact" : "wide",
      };
    }

    render();
    // Ukuran berubah hanya saat tata letak berubah, bukan tiap bingkai.
    const resizeObserver = new ResizeObserver(render);
    resizeObserver.observe(container);
    return () => resizeObserver.disconnect();
    // Tema ikut jadi kebergantungan: warna titik berasal dari token tema.
  }, [map, resolvedTheme]);

  // Tinggi popover diukur setelah tampil, supaya popover bisa dipusatkan di
  // sisi penanda tanpa pernah keluar dari wadahnya.
  useEffect(() => {
    if (openLocationId !== null && popoverRef.current !== null) {
      setPopoverHeight(popoverRef.current.offsetHeight);
    }
  }, [openLocationId]);

  /*
   * Popover dilarang terpotong tepi layar. Di ponsel penandanya sering berada
   * dekat lipatan — band peta-nya sendiri sebagian sudah di bawah layar — jadi
   * popover yang sudah dijepit di dalam wadah pun masih bisa melewati batas
   * bawah jendela.
   *
   * Penyelesaiannya: setelah popover tampil, ukur letaknya; kalau ada bagian
   * yang keluar jendela, geser halaman seperlunya. Menggeser halaman tidak
   * mengubah tata letak hero — syarat itu tetap terjaga.
   */
  useEffect(() => {
    if (openLocationId === null) {
      return;
    }
    const node = popoverRef.current;
    if (node === null) {
      return;
    }
    const margin = 16;
    const rect = node.getBoundingClientRect();
    const overflowBottom = rect.bottom - (window.innerHeight - margin);
    const overflowTop = margin - rect.top;
    if (overflowBottom <= 0 && overflowTop <= 0) {
      return;
    }
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.scrollBy({
      top: overflowBottom > 0 ? overflowBottom : -overflowTop,
      behavior: reducedMotion ? "auto" : "smooth",
    });
  }, [openLocationId]);

  // Escape menutup popover. Enter dan Spasi tidak perlu ditangani: penandanya
  // tombol sungguhan, jadi keduanya sudah memicu klik.
  useEffect(() => {
    if (openLocationId === null) {
      return;
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        closeNow();
      }
    }
    function handlePointerDown(event: PointerEvent) {
      const container = containerRef.current;
      if (container !== null && !container.contains(event.target as Node)) {
        closeNow();
      }
    }
    document.addEventListener("keydown", handleKeyDown);
    document.addEventListener("pointerdown", handlePointerDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.removeEventListener("pointerdown", handlePointerDown);
    };
  }, [openLocationId, closeNow]);

  useEffect(() => closeNow, [closeNow]);

  /** Koordinat gambar -> piksel layar, memakai rumus yang sama dengan kanvas. */
  function screenPoint(location: HeroMapLocation): Point {
    if (size.width === 0) {
      return { left: 0, top: 0 };
    }
    const scale =
      (size.width / map.viewWidth) * (size.width < COMPACT_MAXIMUM_WIDTH ? COMPACT_SCALE : 1);
    return {
      left: (location.x - map.viewWidth / 2) * scale + size.width / 2,
      top: (location.y - map.viewHeight / 2) * scale + size.height / 2,
    };
  }

  /**
   * Menyalurkan lokasi terpilih ke filter peta yang SUDAH ADA.
   *
   * Yang dilakukan: mengirim kejadian, lalu menggulir ke bagian peta. Yang TIDAK
   * dilakukan: peta kedua, state filter kedua, atau muat ulang halaman. Bagian
   * peta sudah punya daftar filter, penghitung, dan penyaring yang sama; kejadian
   * ini hanya menyetel satu nilainya.
   */
  function applyLocationFilter(locationId: string) {
    closeNow();
    window.dispatchEvent(
      new CustomEvent("telusur:filter-location", { detail: { locationId } }),
    );
    const target = document.getElementById("peta");
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    target?.scrollIntoView({ behavior: reducedMotion ? "auto" : "smooth", block: "start" });
  }

  return (
    <div className="hero-visual" ref={containerRef}>
      <div className="hero-canvas-wrap">
        <canvas
          ref={canvasRef}
          className="hero-canvas"
          role="img"
          aria-label="Peta titik kepulauan Indonesia. Lokasi yang dipantau ditandai titik aksen di Kota Semarang."
        />
      </div>

      {size.width > 0 &&
        map.locations.map((location) => {
          const point = screenPoint(location);
          const isOpen = openLocationId === location.id;
          const isPinned = pinnedLocationId === location.id;

          // Popover diletakkan di samping penanda, dibalik ke kiri bila tidak
          // ada ruang di kanan, lalu dijepit agar tidak keluar wadah.
          const toTheRight = point.left + 24 + POPOVER_WIDTH <= size.width - VIEWPORT_MARGIN;
          const left = clamp(
            toTheRight ? point.left + 24 : point.left - 24 - POPOVER_WIDTH,
            VIEWPORT_MARGIN,
            size.width - POPOVER_WIDTH - VIEWPORT_MARGIN,
          );
          const top = clamp(
            point.top - popoverHeight / 2,
            VIEWPORT_MARGIN,
            size.height - popoverHeight - VIEWPORT_MARGIN,
          );

          return (
            <div
              key={location.id}
              className="marker-root"
              style={{ left: `${point.left}px`, top: `${point.top}px` }}
              onMouseEnter={() => openLocation(location.id)}
              onMouseLeave={closeLater}
              onBlur={(event) => {
                // Fokus yang pindah ke dalam popover tidak boleh menutupnya;
                // tautan tindakan di dalam popover harus bisa dijangkau Tab.
                if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
                  closeLater();
                }
              }}
            >
              <button
                type="button"
                className="marker"
                aria-expanded={isOpen}
                aria-label={`${location.name}, ${location.province}, ${location.country}. ${location.projectCount} proyek dipantau, ${location.attentionCount} perlu perhatian.`}
                onClick={() =>
                  isOpen && isPinned
                    ? closeNow()
                    : (openLocation(location.id), setPinnedLocationId(location.id))
                }
                onFocus={() => openLocation(location.id)}
              >
                <span className="marker-glow" aria-hidden="true" />
                <span className="marker-dot" aria-hidden="true" />
              </button>

              <div
                ref={isOpen ? popoverRef : null}
                className="marker-popover"
                data-open={isOpen ? "true" : "false"}
                /* Titik asal animasi masuk ada di sisi yang menghadap penanda,
                   jadi popover terlihat tumbuh DARI penandanya, bukan dari
                   arah yang tidak berhubungan. */
                data-side={toTheRight ? "kanan" : "kiri"}
                style={{ left: `${left - point.left}px`, top: `${top - point.top}px` }}
                role="dialog"
                aria-label={`Ringkasan ${location.name}`}
                aria-hidden={isOpen ? undefined : true}
              >
                <p className="marker-popover-title">{location.name}</p>
                <p className="marker-popover-region">
                  {location.province}, {location.country}
                </p>

                <dl className="marker-popover-figures">
                  <div>
                    <dt>Proyek dipantau</dt>
                    <dd>{location.projectCount}</dd>
                  </div>
                  <div>
                    <dt>Perlu perhatian</dt>
                    <dd className={location.attentionCount > 0 ? "is-alert" : undefined}>
                      {location.attentionCount}
                    </dd>
                  </div>
                  <div>
                    <dt>Total pagu</dt>
                    <dd>{formatBudgetShort(location.totalBudget)}</dd>
                  </div>
                </dl>

                <p className="marker-popover-note">Data simulasi untuk keperluan demonstrasi.</p>

                <a
                  className="marker-popover-action"
                  href="#peta"
                  onClick={(event) => {
                    event.preventDefault();
                    applyLocationFilter(location.id);
                  }}
                >
                  Lihat proyek di {location.name}
                </a>
              </div>
            </div>
          );
        })}
    </div>
  );
}
