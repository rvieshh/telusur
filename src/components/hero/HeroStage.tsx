"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import type { HeroMap } from "@/geospatial/shapes";

import {
  drawAmbientConnections,
  drawParticleField,
  sampleLandParticles,
  type ParticleField,
} from "./landParticles";

/**
 * Kanvas hero.
 *
 * Satu kanvas memuat seluruh pengalaman geografis: bidang partikel yang bentuknya
 * diambil dari daratan Indonesia, garis pantai setipis mungkin supaya bentuknya
 * terbaca, dan lengkung dekoratif beropasitas rendah.
 *
 * Yang sengaja TIDAK ada di sini, mengikuti prompt terakhir: tidak ada tampilan
 * regional, tidak ada kamera yang menembus masuk, tidak ada tombol kembali, dan
 * tidak ada sistem navigasi peta kedua. Ikon gugus Semarang adalah satu-satunya
 * unsur interaktif, dan kliknya membawa pengunjung ke peta proyek yang sudah ada.
 *
 * Anggaran kinerja: batas 1,5 piksel per piksel CSS, 60 bingkai per detik, dan
 * seluruh animasi berhenti saat hero keluar dari layar, tab tidak aktif, atau
 * pengguna meminta gerak dikurangi.
 */

const MAXIMUM_PIXEL_RATIO = 1.5;
const PARALLAX_SMOOTHING = 0.05;
const PARALLAX_MAXIMUM_PIXELS = 9;
/** Jarak kisi pengambilan partikel pada ruang gambar nasional. */
const NATIONAL_PARTICLE_SPACING = 5.8;
/** Skala gambar di layar sempit; peta menempati band tersendiri di bawah teks. */
const COMPACT_SCALE = 1.15;

/**
 * Mengambil bidang partikel dari bentuk daratan.
 *
 * Dipanggil sekali per data peta. Pengujian "titik ini di dalam bentuk atau
 * bukan" memakai kanvas penguji tersendiri, bukan kanvas yang terlihat: kanvas
 * tampilan berubah ukuran, dan pengambilan di tengah perubahan ukuran bisa
 * menghasilkan bidang kosong.
 */
function buildParticleField(map: HeroMap): ParticleField | null {
  /*
   * Kanvas penguji dibuat sebesar ruang gambar nasional, bukan sekadar beberapa
   * piksel. Ini penting: `isPointInPath` diuji terhadap koordinat nyata sampai
   * ~2000, dan kanvas 16x16 membuat sebagian besar titik dianggap berada di
   * luar bentuk — bidangnya menyusut jadi sekitar seperempat tanpa error apa pun.
   */
  const sampler = document.createElement("canvas");
  sampler.width = Math.ceil(map.viewWidth);
  sampler.height = Math.ceil(map.viewHeight);
  const samplerContext = sampler.getContext("2d");
  if (samplerContext === null) {
    return null;
  }
  return sampleLandParticles(samplerContext, new Path2D(map.nationalPath), {
    spacing: NATIONAL_PARTICLE_SPACING,
    bounds: map.landBounds,
  });
}

export function HeroStage({ map }: { map: HeroMap }) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const fieldRef = useRef<ParticleField | null>(null);
  const parallaxRef = useRef({ x: 0, y: 0, targetX: 0, targetY: 0 });
  const [isCompact, setIsCompact] = useState(false);
  const [isTooltipOpen, setTooltipOpen] = useState(false);
  /* Ukuran kanvas disimpan di state supaya posisi ikon gugus bisa dihitung
     dalam piksel layar langsung — tanpa lapisan yang diperbesar. */
  const [size, setSize] = useState({ width: 0, height: 0 });

  useEffect(() => {
    const query = window.matchMedia("(max-width: 700px)");
    const sync = () => setIsCompact(query.matches);
    sync();
    query.addEventListener("change", sync);
    return () => query.removeEventListener("change", sync);
  }, []);

  useEffect(() => {
    const containerNode = containerRef.current;
    const canvasNode = canvasRef.current;
    if (containerNode === null || canvasNode === null) {
      return;
    }
    const container: HTMLDivElement = containerNode;
    const canvas: HTMLCanvasElement = canvasNode;
    const contextNode = canvas.getContext("2d");
    if (contextNode === null) {
      return;
    }
    const context: CanvasRenderingContext2D = contextNode;

    fieldRef.current = buildParticleField(map);

    const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    let frameHandle: number | null = null;
    let isVisible = true;
    let isDisposed = false;
    let lastTimestamp = 0;
    let elapsedSeconds = 0;
    let cssWidth = 0;
    let cssHeight = 0;

    function resize() {
      const bounds = container.getBoundingClientRect();
      cssWidth = bounds.width;
      cssHeight = bounds.height;
      const pixelRatio = Math.min(window.devicePixelRatio, MAXIMUM_PIXEL_RATIO);
      canvas.width = Math.round(cssWidth * pixelRatio);
      canvas.height = Math.round(cssHeight * pixelRatio);
      setSize({ width: cssWidth, height: cssHeight });
    }

    function drawFrame() {
      const scale = isCompact ? COMPACT_SCALE : 1;
      const centerX = map.viewWidth / 2;
      const centerY = map.viewHeight / 2;
      const parallax = parallaxRef.current;
      const fit = cssWidth / map.viewWidth;
      const pixelRatio = Math.min(window.devicePixelRatio, MAXIMUM_PIXEL_RATIO);

      context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
      context.clearRect(0, 0, cssWidth, cssHeight);
      context.translate(cssWidth / 2 + parallax.x, cssHeight / 2 + parallax.y);
      context.scale(fit * scale, fit * scale);
      context.translate(-centerX, -centerY);

      // Ukuran titik ditentukan dalam piksel layar, lalu dibagi skala gambar.
      const screenSize = (pixels: number) => pixels / (fit * scale);

      /*
       * Garis pantai setipis mungkin dan berwarna netral. Fungsinya bukan hiasan:
       * tanpa satu pun bantuan bentuk, bidang partikel yang jaraknya diatur untuk
       * tampilan tidak lagi terbaca sebagai kepulauan Indonesia.
       */
      context.strokeStyle = "#4a5560";
      context.lineWidth = screenSize(0.8);
      context.globalAlpha = 0.55;
      context.stroke(new Path2D(map.nationalPath));
      context.globalAlpha = 1;

      // Lengkung dekoratif: sangat tipis, rendah kontras, dan TIDAK menghubungkan
      // dua proyek mana pun — supaya tidak menyiratkan keterkaitan yang tidak ada.
      drawAmbientConnections(context, {
        bounds: map.landBounds,
        seconds: elapsedSeconds,
        opacity: 0.1,
        count: 7,
      });

      if (fieldRef.current !== null) {
        drawParticleField({
          context,
          field: fieldRef.current,
          size: screenSize(1.25),
          color: "#e8eaea",
          opacity: 0.8,
          seconds: elapsedSeconds,
          phase: 0,
        });
      }

      window.__heroFrameStats = {
        scale,
        mode: isCompact ? "compact" : "national",
        particles: fieldRef.current?.count ?? 0,
      };
    }

    function step(timestamp: number) {
      if (isDisposed) {
        return;
      }
      frameHandle = requestAnimationFrame(step);
      const delta = lastTimestamp === 0 ? 16 : Math.min(64, timestamp - lastTimestamp);
      lastTimestamp = timestamp;
      elapsedSeconds += delta / 1000;

      const parallax = parallaxRef.current;
      parallax.x += (parallax.targetX - parallax.x) * PARALLAX_SMOOTHING;
      parallax.y += (parallax.targetY - parallax.y) * PARALLAX_SMOOTHING;
      drawFrame();
    }

    function syncAnimation() {
      const shouldAnimate = !motionQuery.matches && isVisible && document.visibilityState === "visible";
      if (shouldAnimate) {
        if (frameHandle === null) {
          lastTimestamp = 0;
          frameHandle = requestAnimationFrame(step);
        }
        return;
      }
      if (frameHandle !== null) {
        cancelAnimationFrame(frameHandle);
        frameHandle = null;
      }
      if (motionQuery.matches) {
        // Preferensi gerak dikurangi: satu bingkai diam yang benar.
        resize();
        drawFrame();
      }
    }

    function handlePointerMove(event: PointerEvent) {
      const bounds = container.getBoundingClientRect();
      const relativeX = (event.clientX - bounds.left) / Math.max(1, bounds.width) - 0.5;
      const relativeY = (event.clientY - bounds.top) / Math.max(1, bounds.height) - 0.5;
      parallaxRef.current.targetX = relativeX * PARALLAX_MAXIMUM_PIXELS;
      parallaxRef.current.targetY = relativeY * PARALLAX_MAXIMUM_PIXELS;
    }

    const resizeObserver = new ResizeObserver(() => {
      resize();
      if (frameHandle === null) {
        drawFrame();
      }
    });
    const screenObserver = new IntersectionObserver(
      (entries) => {
        isVisible = entries[0]?.isIntersecting ?? false;
        syncAnimation();
      },
      { threshold: 0.05 },
    );

    resizeObserver.observe(container);
    screenObserver.observe(container);
    motionQuery.addEventListener("change", syncAnimation);
    document.addEventListener("visibilitychange", syncAnimation);
    container.addEventListener("pointermove", handlePointerMove);

    resize();
    syncAnimation();

    return () => {
      isDisposed = true;
      if (frameHandle !== null) {
        cancelAnimationFrame(frameHandle);
      }
      resizeObserver.disconnect();
      screenObserver.disconnect();
      motionQuery.removeEventListener("change", syncAnimation);
      document.removeEventListener("visibilitychange", syncAnimation);
      container.removeEventListener("pointermove", handlePointerMove);
    };
  }, [map, isCompact]);

  const showTooltip = useCallback(() => setTooltipOpen(true), []);
  const hideTooltip = useCallback(() => setTooltipOpen(false), []);

  /*
   * Posisi ikon gugus dihitung dengan rumus yang sama seperti kanvas:
   * titik tengah gambar dipetakan ke tengah kanvas. Karena itu ikonnya selalu
   * menempel di Jawa, pada ukuran layar apa pun.
   */
  const fit = size.width > 0 ? size.width / map.viewWidth : 0;
  const scale = isCompact ? COMPACT_SCALE : 1;
  const clusterLeft = (map.cluster.x - map.viewWidth / 2) * fit * scale + size.width / 2;
  const clusterTop = (map.cluster.y - map.viewHeight / 2) * fit * scale + size.height / 2;

  return (
    <div className="hero-visual" ref={containerRef}>
      <div className="hero-canvas-wrap">
        <canvas
          ref={canvasRef}
          className="hero-canvas"
          role="img"
          aria-label="Peta partikel kepulauan Indonesia dengan satu gugus proyek yang dipantau di Kota Semarang"
        />
      </div>

      {/*
        Gugus Semarang: satu-satunya unsur interaktif di hero.
        Klik membawa ke peta proyek yang sudah ada — bukan sistem navigasi peta
        kedua, bukan tampilan regional, dan tanpa tombol kembali.
      */}
      {fit > 0 && (
        <a
          className="cluster"
          href="#peta"
          style={{ left: `${clusterLeft}px`, top: `${clusterTop}px` }}
          onMouseEnter={showTooltip}
          onMouseLeave={hideTooltip}
          onFocus={showTooltip}
          onBlur={hideTooltip}
          aria-label={`Kota Semarang: ${map.cluster.count} proyek dipantau, ${map.cluster.attentionCount} perlu perhatian. Data simulasi. Buka peta proyek.`}
        >
          <span className="cluster-ring">{map.cluster.count}</span>
          <span className="cluster-label">Kota Semarang</span>

          {/*
            Keterangan ini menyatakan hal yang wajib jujur: jumlah yang dipantau,
            jumlah yang perlu perhatian, dan bahwa datanya simulasi.
          */}
          <span className="cluster-tooltip" data-open={isTooltipOpen ? "true" : "false"} role="tooltip">
            <strong>Kota Semarang</strong>
            <span>{map.cluster.count} proyek dipantau</span>
            <span>{map.cluster.attentionCount} perlu perhatian</span>
            <em>Data simulasi</em>
          </span>
        </a>
      )}
    </div>
  );
}
