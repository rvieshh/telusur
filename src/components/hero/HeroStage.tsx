"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import type { HeroMap } from "@/geospatial/shapes";
import { formatPercent, formatProgressPointDifference } from "@/projects/format";
import { statusPresentation } from "@/projects/presentation";

import { HeroNodes, type HeroMode } from "./HeroNodes";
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
 * diambil dari daratan Indonesia, lengkung dekoratif, dan gerak kamera antara
 * tampilan nasional dan tampilan regional. Simpul proyek bukan digambar di
 * kanvas, melainkan elemen tombol di atasnya — supaya bisa difokuskan keyboard,
 * dibaca pembaca layar, dan ditekan di layar sentuh.
 *
 * Anggaran kinerja: batas 1,5 piksel per piksel CSS, 60 bingkai per detik, dan
 * seluruh animasi berhenti saat hero keluar dari layar, tab tidak aktif, atau
 * pengguna meminta gerak dikurangi.
 */

const MAXIMUM_PIXEL_RATIO = 1.5;
/** Pelunakan gerak kamera per bingkai. Angka kecil berarti peralihan yang tenang. */
const CAMERA_SMOOTHING = 0.075;
const PARALLAX_SMOOTHING = 0.05;
const PARALLAX_MAXIMUM_PIXELS = 10;
/** Jarak kisi pengambilan partikel pada ruang nasional. Jarak yang lebih rapat
 *  dipakai karena bagian timur kepulauan (Papua) punya pulau-pulau kecil yang
 *  akan hilang sama sekali kalau kisinya terlalu jarang. */
const NATIONAL_PARTICLE_SPACING = 5.8;
const REGIONAL_PARTICLE_SPACING = 0.85;
/** Setengah lebar jendela Jawa Tengah yang diambil partikelnya secara rapat.
 *  Pada skala regional, lebar bidang pandang sekitar 180 satuan ruang nasional,
 *  jadi jendela ini harus lebih lebar dari itu supaya tepinya tidak kosong. */
const REGIONAL_WINDOW_RADIUS = 96;

type Camera = { centerX: number; centerY: number; scale: number };

/**
 * Mengambil bidang partikel dari bentuk daratan.
 *
 * Dipanggil sekali saja per data peta — hasilnya tidak bergantung pada ukuran
 * layar maupun posisi kamera. Pengujian "titik ini di dalam bentuk atau bukan"
 * memakai kanvas penguji tersendiri, bukan kanvas yang terlihat: kanvas tampilan
 * berubah ukuran (misalnya saat berpindah ke tata letak layar sempit), dan
 * pengambilan ulang di tengah perubahan ukuran bisa menghasilkan bidang kosong.
 */
function buildFieldsForMap(
  map: HeroMap,
  target: { current: { national: ParticleField | null; regional: ParticleField | null } },
): void {
  const sampler = document.createElement("canvas");
  sampler.width = 16;
  sampler.height = 16;
  const samplerContext = sampler.getContext("2d");
  if (samplerContext === null) {
    return;
  }

  const landPath = new Path2D(map.nationalPath);
  target.current.national = sampleLandParticles(samplerContext, landPath, {
    spacing: NATIONAL_PARTICLE_SPACING,
    bounds: map.landBounds,
  });
  target.current.regional = sampleLandParticles(samplerContext, landPath, {
    spacing: REGIONAL_PARTICLE_SPACING,
    bounds: {
      minimumX: map.cluster.x - REGIONAL_WINDOW_RADIUS,
      minimumY: map.cluster.y - REGIONAL_WINDOW_RADIUS,
      maximumX: map.cluster.x + REGIONAL_WINDOW_RADIUS,
      maximumY: map.cluster.y + REGIONAL_WINDOW_RADIUS,
    },
  });
}

export function HeroStage({ map }: { map: HeroMap }) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const overlayRef = useRef<HTMLDivElement | null>(null);
  const cameraRef = useRef<Camera>({ centerX: map.viewWidth / 2, centerY: map.viewHeight / 2, scale: 1 });
  const parallaxRef = useRef({ x: 0, y: 0, targetX: 0, targetY: 0 });
  const fieldsRef = useRef<{ national: ParticleField | null; regional: ParticleField | null }>({
    national: null,
    regional: null,
  });
  const [mode, setMode] = useState<HeroMode>("national");
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  /*
   * Di layar sempit, konten editorial memakai bagian atas hero dan peta harus
   * hidup di ruang yang tersisa di bawahnya. Karena itu peta diberi skala dan
   * titik tengahnya sendiri di layar kecil: tanpa itu, seluruh kepulauan
   * dipetakan ke lebar 390px — bentuknya tak terbaca — dan tertimbun tombol.
   */
  const [isCompact, setIsCompact] = useState(false);

  const openNode = useMemo(
    () => map.nodes.find((node) => node.id === openId) ?? null,
    [map.nodes, openId],
  );

  const closeAll = useCallback(() => {
    setOpenId(null);
    setHoveredId(null);
  }, []);

  /* Escape menutup detail proyek dari mana pun fokus berada. */
  /* Keterangan ini yang menentukan apakah peta memakai bingkai layar sempit. */
  useEffect(() => {
    const query = window.matchMedia("(max-width: 700px)");
    const sync = () => setIsCompact(query.matches);
    sync();
    query.addEventListener("change", sync);
    return () => query.removeEventListener("change", sync);
  }, []);

  useEffect(() => {
    if (openId === null) {
      return;
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        closeAll();
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [openId, closeAll]);

  useEffect(() => {
    const containerNode = containerRef.current;
    const canvasNode = canvasRef.current;
    const overlayNode = overlayRef.current;
    if (containerNode === null || canvasNode === null || overlayNode === null) {
      return;
    }
    /*
     * TypeScript tidak membawa penyempitan tipe ke dalam fungsi yang dijalankan
     * belakangan (requestAnimationFrame, ResizeObserver), jadi ketiga elemen
     * ini disimpan dengan tipe yang sudah pasti. Ini bukan paksaan tipe —
     * pemeriksaannya baru saja dilakukan di atas.
     */
    const container: HTMLDivElement = containerNode;
    const canvas: HTMLCanvasElement = canvasNode;
    const overlay: HTMLDivElement = overlayNode;

    const contextNode = canvas.getContext("2d");
    if (contextNode === null) {
      return;
    }
    const context: CanvasRenderingContext2D = contextNode;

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
      context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
    }

    function drawFrame() {
      const camera = cameraRef.current;
      const parallax = parallaxRef.current;
      /*
       * Skala gambar: ruang nasional memetakan lebar kanvas.
       *
       * Titik yang menjadi pusat kamera selalu diproyeksikan ke TENGAH kanvas,
       * di kedua sumbu. Sebelumnya titik itu jatuh di sudut kiri atas, sehingga
       * seluruh kepulauan tampil tergeser setengah kanvas — dan gugus proyek
       * Semarang muncul di sebelah judul, bukan di Jawa.
       */
      const fit = cssWidth / map.viewWidth;
      const scale = camera.scale;
      const anchorX = cssWidth / 2;
      const anchorY = cssHeight / 2;

      const pixelRatio = Math.min(window.devicePixelRatio, MAXIMUM_PIXEL_RATIO);
      context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
      context.clearRect(0, 0, cssWidth, cssHeight);
      context.translate(anchorX + parallax.x, anchorY + parallax.y);
      context.scale(fit * scale, fit * scale);
      context.translate(-camera.centerX, -camera.centerY);

      const nationalAlpha = Math.max(0, Math.min(1, (5 - scale) / 3.4));
      const regionalAlpha = Math.max(0, Math.min(1, (scale - 2.6) / 3.4));
      // Ukuran titik ditentukan dalam piksel layar, lalu dibagi skala gambar.
      // Kalau ukurannya ditulis dalam satuan ruang nasional, hasilnya di bawah
      // satu piksel dan bidangnya menghilang sama sekali.
      const particleSize = (worldUnitsPerPixel: number) => worldUnitsPerPixel / (fit * scale);

      if (nationalAlpha > 0.01) {
        // Garis pantai tipis: satu-satunya bantuan bentuk yang dipakai, dan
        // hanya karena bentuk kepulauan harus bisa dikenali dari partikelnya.
        context.strokeStyle = "#5a72c8";
        context.lineWidth = particleSize(0.9);
        context.globalAlpha = 0.62 * nationalAlpha;
        context.stroke(new Path2D(map.nationalPath));
        context.globalAlpha = 1;
      }

      if (nationalAlpha > 0.01 && fieldsRef.current.national !== null) {
        drawParticleField({
          context,
          field: fieldsRef.current.national,
          size: particleSize(1.7),
          color: "#d5e0ff",
          opacity: 0.9 * nationalAlpha,
          seconds: elapsedSeconds,
          phase: 0,
        });
      }

      if (regionalAlpha > 0.01) {
        drawAmbientConnections(context, {
          bounds: {
            minimumX: camera.centerX - 90,
            minimumY: camera.centerY - 76,
            maximumX: camera.centerX + 90,
            maximumY: camera.centerY + 76,
          },
          seconds: elapsedSeconds,
          opacity: 0.32 * regionalAlpha,
          count: 10,
        });
      }

      if (fieldsRef.current.regional !== null && regionalAlpha > 0.01) {
        drawParticleField({
          context,
          field: fieldsRef.current.regional,
          size: particleSize(1.7),
          color: "#dbe4ff",
          opacity: 0.8 * regionalAlpha,
          seconds: elapsedSeconds,
          phase: 1.7,
        });
      }

      // Wadah simpul memakai transformasi yang sama persis dengan kanvas:
      // satu baris gaya per bingkai, bukan satu render per simpul.
      overlay.style.transform = `translate(${anchorX}px, ${anchorY}px) scale(${fit * scale}) translate(${-camera.centerX}px, ${-camera.centerY}px)`;
      overlay.style.setProperty("--node-inverse", String(1 / (fit * scale)));

      window.__heroFrameStats = {
        scale,
        mode: scale > 1.5 ? "regional" : "national",
        particles:
          (fieldsRef.current.national?.count ?? 0) + (fieldsRef.current.regional?.count ?? 0),
      };
    }

    /*
     * Bingkai kamera untuk tampilan nasional. Di layar sempit, kepulauan
     * diperbesar sedikit dan digeser ke bawah — ke ruang yang memang
     * disediakan di bawah konten editorial.
     */
    function nationalCameraTarget(): Camera {
      return isCompact
        ? { centerX: map.viewWidth / 2, centerY: map.viewHeight / 2 + 62, scale: 1.45 }
        : { centerX: map.viewWidth / 2, centerY: map.viewHeight / 2, scale: 1 };
    }

    function step(timestamp: number) {
      if (isDisposed) {
        return;
      }
      frameHandle = requestAnimationFrame(step);
      const delta = lastTimestamp === 0 ? 16 : Math.min(64, timestamp - lastTimestamp);
      lastTimestamp = timestamp;
      elapsedSeconds += delta / 1000;

      const target: Camera =
        mode === "regional"
          ? { centerX: map.regional.centerX, centerY: map.regional.centerY, scale: map.regional.scale }
          : nationalCameraTarget();

      // Interpolasi eksponensial: nilainya mendekati target tanpa pernah
      // melompat, dan tidak ada durasi tetap yang bisa terasa tersendat.
      const camera = cameraRef.current;
      camera.centerX += (target.centerX - camera.centerX) * CAMERA_SMOOTHING;
      camera.centerY += (target.centerY - camera.centerY) * CAMERA_SMOOTHING;
      camera.scale += (target.scale - camera.scale) * CAMERA_SMOOTHING;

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
        // Preferensi gerak dikurangi: satu bingkai diam yang benar, bukan
        // kanvas kosong. Posisi kamera langsung diarahkan ke targetnya.
        const camera = cameraRef.current;
        const target =
          mode === "regional"
            ? { centerX: map.regional.centerX, centerY: map.regional.centerY, scale: map.regional.scale }
            : nationalCameraTarget();
        camera.centerX = target.centerX;
        camera.centerY = target.centerY;
        camera.scale = target.scale;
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

    buildFieldsForMap(map, fieldsRef);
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
  }, [map, mode, isCompact]);

  /** Membuka proyek yang sama di peta proyek, bukan ke halaman yang belum ada. */
  function openInMap(projectId: string) {
    window.dispatchEvent(new CustomEvent("telusur:select-project", { detail: { projectId } }));
    closeAll();
  }

  return (
    <>
      <div className="hero-visual" ref={containerRef}>
        <div className="hero-canvas-wrap">
          <canvas
            ref={canvasRef}
            className="hero-canvas"
            role="img"
            aria-label="Peta partikel kepulauan Indonesia dengan gugus proyek yang dipantau di Kota Semarang"
          />
        </div>

        <div
          className="hero-nodes-layer"
          ref={overlayRef}
          /*
           * Ukuran lapisan sama dengan ruang gambar nasional: anak-anaknya
           * diposisikan dalam satuan koordinat proyeksi, dan transformasinya
           * yang memindahkan ke piksel layar.
           */
          style={{ width: `${map.viewWidth}px`, height: `${map.viewHeight}px` }}
        >
          <HeroNodes
            map={map}
            mode={mode}
            hoveredId={hoveredId}
            openId={openId}
            onHover={setHoveredId}
            onOpen={setOpenId}
            onToggleMode={(next) => {
              setOpenId(null);
              setMode(next);
            }}
          />
        </div>
      </div>

      {mode === "regional" && (
        <button type="button" className="btn btn-secondary hero-view-toggle" onClick={() => setMode("national")}>
          Kembali ke tampilan nasional
        </button>
      )}

      {/*
        Keterangan wajib tampil selama tampilan regional aktif: posisi penanda
        direnggangkan, dan seluruh data demo berada di satu kota. Tanpa kalimat
        ini, sebaran simpul terbaca sebagai cakupan nasional.
      */}
      {mode === "regional" && (
        <p className="hero-disclosure">
          Posisi penanda direnggangkan agar bisa dibaca satu per satu. Seluruh proyek demo berada di
          Kota Semarang.
        </p>
      )}

      {openNode && (
        <div className="hero-popover" role="dialog" aria-label={`Detail proyek ${openNode.name}`}>
          <button type="button" className="hero-popover-close" onClick={closeAll} aria-label="Tutup detail proyek">
            ×
          </button>
          <p className="hero-popover-location">
            {openNode.desa}, {openNode.kecamatan}
          </p>
          <h3 className="hero-popover-title">{openNode.name}</h3>
          <p className="hero-popover-status" style={{ color: statusPresentation[openNode.status].markerColor }}>
            {statusPresentation[openNode.status].label}
          </p>
          <dl className="hero-popover-values">
            <div>
              <dt>Progress resmi</dt>
              <dd>{formatPercent(openNode.officialProgress)}</dd>
            </div>
            <div>
              <dt>Estimasi warga</dt>
              <dd>{formatPercent(openNode.communityProgress)}</dd>
            </div>
            <div>
              <dt>Selisih</dt>
              <dd>{formatProgressPointDifference(openNode.progressGap)}</dd>
            </div>
          </dl>
          <a className="hero-popover-link" href="#peta" onClick={() => openInMap(openNode.id)}>
            Lihat di peta proyek →
          </a>
        </div>
      )}
    </>
  );
}
