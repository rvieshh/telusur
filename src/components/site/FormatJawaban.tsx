"use client";

import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";

import { komponenMarkdown } from "@/asisten/markdown";

/**
 * Perender jawaban asisten.
 *
 * Memakai `react-markdown` + `remark-gfm`, bukan penggantian berbasis regex:
 * pengurai sendiri mudah salah pada kasus bersarang (tabel di dalam daftar,
 * tebal di dalam tautan, kode yang berisi penanda).
 *
 * Aturan keamanan dan penyesuaian render ada di `src/asisten/markdown.ts` —
 * dipisah ke modul tanpa JSX supaya bisa diuji langsung oleh vitest.
 */
export function JawabanAsisten({ teks }: { teks: string }) {
  return (
    <div className="asisten-format">
      <Markdown remarkPlugins={[remarkGfm]} components={komponenMarkdown}>
        {teks}
      </Markdown>
    </div>
  );
}
