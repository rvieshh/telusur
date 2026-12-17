import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { describe, expect, it } from "vitest";

import { komponenMarkdown, urlAman } from "./markdown";

/**
 * Uji perender jawaban asisten.
 *
 * Yang diuji bukan "tampilannya bagus", melainkan janji yang bisa gagal:
 * penanda Markdown benar-benar menjadi elemen, tabel GFM terbentuk, dan isi
 * berbahaya dari model tidak pernah menjadi HTML yang hidup.
 *
 * Berkas ini `.ts` (bukan `.tsx`) dan memakai `createElement`: vitest proyek ini
 * tidak mentransformasi JSX, tetapi tetap mengimpor konfigurasi nyata yang
 * dipakai produksi.
 */
const render = (teks: string): string =>
  renderToStaticMarkup(
    createElement(Markdown, { remarkPlugins: [remarkGfm], components: komponenMarkdown }, teks),
  );

describe("urlAman", () => {
  it("menerima alamat relatif di dalam situs", () => {
    expect(urlAman("/proyek/talud-tukad-badung")).toBe("/proyek/talud-tukad-badung");
  });

  it("menerima http dan https", () => {
    expect(urlAman("https://contoh.id/a")).toBe("https://contoh.id/a");
    expect(urlAman("http://contoh.id/a")).toBe("http://contoh.id/a");
  });

  it("membuang skema berbahaya dan alamat protokol-relatif", () => {
    expect(urlAman("javascript:alert(1)")).toBeUndefined();
    expect(urlAman("JavaScript:alert(1)")).toBeUndefined();
    expect(urlAman("data:text/html,<script>alert(1)</script>")).toBeUndefined();
    expect(urlAman("//penyerang.id/x")).toBeUndefined();
    expect(urlAman(undefined)).toBeUndefined();
  });
});

describe("render markdown jawaban", () => {
  it("mengubah tebal, miring, dan kode menjadi elemen", () => {
    const html = render("Ada **3 proyek** dan *catatan* serta `kode`.");
    expect(html).toContain("<strong>3 proyek</strong>");
    expect(html).toContain("<em>catatan</em>");
    expect(html).toContain("<code>kode</code>");
    expect(html).not.toContain("**");
  });

  it("merender judul sebagai heading", () => {
    const html = render("## Ringkasan\n\nIsi.");
    expect(html).toContain("<h2>Ringkasan</h2>");
    expect(html).toContain("<p>Isi.</p>");
  });

  it("merender daftar butir dan daftar bernomor", () => {
    const html = render("- Satu\n- Dua\n\n1. Langkah satu\n2. Langkah dua");
    expect(html).toContain("<ul>");
    expect(html).toContain("<ol>");
    expect((html.match(/<li>/g) ?? []).length).toBe(4);
  });

  it("merender daftar bersarang", () => {
    const html = render("- Induk\n  - Anak\n- Induk dua");
    expect((html.match(/<ul>/g) ?? []).length).toBeGreaterThanOrEqual(2);
    expect(html).toContain("Anak");
  });

  it("merender tabel GFM di dalam wadah yang menggulir", () => {
    const html = render("| Proyek | Anggaran |\n| --- | ---: |\n| Talud | Rp16.200.000.000 |");
    expect(html).toContain("asisten-tabel-bungkus");
    expect(html).toContain("<table>");
    expect(html).toContain("<th>Proyek</th>");
    expect(html).toContain("<td>Talud</td>");
  });

  it("merender kutipan dan garis pemisah", () => {
    const html = render("> Catatan penting\n\n---\n\nSelesai.");
    expect(html).toContain("<blockquote>");
    expect(html).toContain("<hr");
  });

  it("merender tautan proyek internal tanpa target baru", () => {
    const html = render("Lihat [Talud Tukad Badung](/proyek/talud-tukad-badung).");
    expect(html).toContain('href="/proyek/talud-tukad-badung"');
    expect(html).not.toContain("target=");
  });

  it("menandai tautan luar dengan rel aman", () => {
    const html = render("[Sumber](https://contoh.id/laporan)");
    expect(html).toContain('target="_blank"');
    expect(html).toContain('rel="noopener noreferrer nofollow"');
  });

  it("TIDAK pernah merender HTML mentah dari jawaban", () => {
    const html = render("<script>alert('xss')</script> dan <img src=x onerror=alert(1)>");
    // Tag-nya benar-benar hilang...
    expect(html).not.toMatch(/<script/i);
    expect(html).not.toMatch(/<img/i);
    // ...dan sisanya tampil sebagai TEKS yang diloloskan, bukan atribut hidup.
    expect(html).toContain("&lt;script&gt;");
    expect(html).not.toMatch(/<[a-z]+[^>]*onerror/i);
  });

  it("membuang tautan berskema berbahaya menjadi teks biasa", () => {
    const html = render("[klik saya](javascript:alert(1))");
    expect(html).not.toContain("javascript:");
    expect(html).not.toContain("<a ");
    expect(html).toContain("klik saya");
  });

  it("merender blok kode", () => {
    const html = render("```\nbaris kode\n```");
    expect(html).toContain("<pre>");
    expect(html).toContain("baris kode");
  });

  it("menangani jawaban kosong tanpa galat", () => {
    expect(render("")).toBe("");
  });
});
