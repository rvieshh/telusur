"use client";

import { useEffect, useRef } from "react";

/**
 * Partikel suasana di latar hero.
 *
 * Ini bukan data. Partikel sengaja dibuat sangat kecil, tanpa warna status,
 * tanpa cincin, dan beropasitas rendah, supaya tidak mungkin tertukar dengan
 * penanda proyek yang sesungguhnya. Kalau partikel terlihat seperti penanda,
 * peta ini berbohong soal cakupan pemantauan.
 *
 * Digambar di kanvas terpisah dari SVG peta: kanvas hanya untuk titik-titik
 * yang bergerak pelan, sedangkan bentuk peta dan simpurnya tetap SVG supaya
 * bisa diakses keyboard dan pembaca layar.
 */

const MAXIMUM_PIXEL_RATIO = 1.5;
const PARTICLE_COUNT = 110;
const FRAME_INTERVAL_MILLISECONDS = 1000 / 40;
const MINIMUM_RADIUS = 0.6;
const MAXIMUM_RADIUS = 1.5;
const MINIMUM_SPEED = 3;
const MAXIMUM_SPEED = 7;
const MINIMUM_OPACITY = 0.1;
const MAXIMUM_OPACITY = 0.3;

type Particle = {
  x: number;
  y: number;
  velocityX: number;
  velocityY: number;
  radius: number;
  opacity: number;
};

export function HeroParticles() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvasNode = canvasRef.current;
    if (canvasNode === null) {
      return;
    }
    const containerNode = canvasNode.parentElement;
    if (containerNode === null) {
      return;
    }
    const canvas: HTMLCanvasElement = canvasNode;
    const container: HTMLElement = containerNode;

    const context = canvas.getContext("2d");
    if (context === null) {
      return;
    }
    const drawing = context;

    const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    let particles: Particle[] = [];
    let frameHandle: number | null = null;
    let lastTimestamp = 0;
    let isVisible = true;
    let width = 0;
    let height = 0;

    function seedParticles() {
      particles = Array.from({ length: PARTICLE_COUNT }, () => ({
        x: Math.random() * width,
        y: Math.random() * height,
        velocityX: (Math.random() - 0.5) * MAXIMUM_SPEED,
        velocityY: (Math.random() - 0.5) * MAXIMUM_SPEED,
        radius: MINIMUM_RADIUS + Math.random() * (MAXIMUM_RADIUS - MINIMUM_RADIUS),
        opacity: MINIMUM_OPACITY + Math.random() * (MAXIMUM_OPACITY - MINIMUM_OPACITY),
      }));
    }

    function resize() {
      const bounds = container.getBoundingClientRect();
      const pixelRatio = Math.min(window.devicePixelRatio, MAXIMUM_PIXEL_RATIO);
      width = bounds.width;
      height = bounds.height;
      canvas.width = Math.round(width * pixelRatio);
      canvas.height = Math.round(height * pixelRatio);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      drawing.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
      seedParticles();
      draw(0);
    }

    function draw(elapsedMilliseconds: number) {
      drawing.clearRect(0, 0, width, height);
      for (const particle of particles) {
        if (elapsedMilliseconds > 0) {
          const seconds = elapsedMilliseconds / 1000;
          particle.x += particle.velocityX * seconds * 0.001 * 60;
          particle.y += particle.velocityY * seconds * 0.001 * 60;
          // Titik yang keluar bingkai masuk kembali dari sisi seberang, supaya
          // jumlah partikel selalu tetap dan tidak ada yang menumpuk di tepi.
          if (particle.x < -8) particle.x = width + 8;
          if (particle.x > width + 8) particle.x = -8;
          if (particle.y < -8) particle.y = height + 8;
          if (particle.y > height + 8) particle.y = -8;
        }
        drawing.globalAlpha = particle.opacity;
        drawing.fillStyle = "#6d7fa8";
        drawing.beginPath();
        drawing.arc(particle.x, particle.y, particle.radius, 0, Math.PI * 2);
        drawing.fill();
      }
      drawing.globalAlpha = 1;
    }

    function step(timestamp: number) {
      frameHandle = requestAnimationFrame(step);
      if (timestamp - lastTimestamp < FRAME_INTERVAL_MILLISECONDS) {
        return;
      }
      const elapsed = lastTimestamp === 0 ? 16 : timestamp - lastTimestamp;
      lastTimestamp = timestamp;
      draw(elapsed);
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
        draw(0);
      }
    }

    const resizeObserver = new ResizeObserver(resize);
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
    resize();
    syncAnimation();

    return () => {
      if (frameHandle !== null) {
        cancelAnimationFrame(frameHandle);
      }
      resizeObserver.disconnect();
      screenObserver.disconnect();
      motionQuery.removeEventListener("change", syncAnimation);
      document.removeEventListener("visibilitychange", syncAnimation);
    };
  }, []);

  return <canvas ref={canvasRef} className="hero-particles" aria-hidden="true" />;
}
