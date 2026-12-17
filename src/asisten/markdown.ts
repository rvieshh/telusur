import { createElement, type ReactNode } from "react";
import type { Components } from "react-markdown";

/**
 * Jaring aman dan penyesuaian render untuk jawaban asisten.
 *
 * Berkas ini sengaja TANPA JSX supaya bisa diuji langsung oleh vitest: proyek ini
 * memakai `jsx: preserve` untuk Next.js, dan vitest tidak mentransformasi JSX di
 * berkas `.tsx` yang diimpor berkas uji. Semua elemen dibangun dengan
 * `createElement`, jadi logikanya tetap satu sumber yang dipakai produksi.
 *
 * KEAMANAN — isi jawaban adalah keluaran model:
 * - `rehype-raw` TIDAK dipakai, sehingga HTML mentah di dalam jawaban tidak
 *   pernah dirender. Kalau model menulis `<script>`, isinya tampil sebagai teks.
 * - Tautan disaring: hanya alamat relatif di dalam situs atau http/https.
 *   Skema berbahaya (`javascript:`, `data:`) dibuang; tautannya jadi teks biasa.
 * - Gambar dari model tidak dirender.
 * - Tautan ke luar situs diberi `rel="noopener noreferrer nofollow"`.
 */

/** Mengembalikan alamat yang aman, atau undefined bila harus dibuang. */
export function urlAman(href: string | undefined): string | undefined {
  if (typeof href !== "string") return undefined;
  const t = href.trim();
  if (t === "") return undefined;
  if (t.startsWith("/") && !t.startsWith("//")) return t;
  if (/^https?:\/\//i.test(t)) return t;
  return undefined;
}

type SifatTautan = { href?: string; children?: ReactNode };

export const komponenMarkdown: Components = {
  a: ({ href, children }: SifatTautan) => {
    const aman = urlAman(href);
    if (aman === undefined) {
      // Tautan berbahaya tetap ditampilkan, tetapi sebagai teks tanpa tautan.
      return createElement("span", null, children);
    }
    const keLuar = /^https?:\/\//i.test(aman);
    return createElement(
      "a",
      keLuar
        ? { href: aman, target: "_blank", rel: "noopener noreferrer nofollow" }
        : { href: aman },
      children,
    );
  },
  // Tabel dibungkus wadah yang menggulir sendiri supaya tabel lebar tidak pernah
  // membuat halaman ikut melebar. Wadahnya fokusable agar bisa digulir papan tik.
  table: ({ children }: { children?: ReactNode }) =>
    createElement(
      "div",
      { className: "asisten-tabel-bungkus", tabIndex: 0, role: "group", "aria-label": "Tabel jawaban" },
      createElement("table", null, children),
    ),
  img: () => null,
};
