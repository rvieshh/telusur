import { describe, expect, it } from "vitest";

import { buildPopupHtml, escapeHtml, type ProyekPopup } from "./popup";

/**
 * Uji pembangun popup penanda peta.
 *
 * Diuji di sini, bukan hanya lewat peramban, karena beberapa keadaan sulit
 * dicapai dari peta: proyek di luar bingkai tampilan, dan proyek yang estimasi
 * warganya belum ada. Fungsi ini murni, jadi keadaannya bisa dipastikan.
 */
const dasar: ProyekPopup = {
  slug: "pembangunan-talud-tukad-badung",
  name: "Pembangunan Talud Tukad Badung",
  category: "DANA_DESA",
  kecamatan: "Denpasar Utara",
  status: "ANOMALI",
  officialProgress: 72,
  communityProgress: 35.9,
  budgetAllocation: 1_500_000_000,
};

describe("buildPopupHtml", () => {
  it("menulis dua aksi di dalam satu wadah bertumpuk", () => {
    const html = buildPopupHtml(dasar);
    const wadah = html.indexOf('class="map-popup-aksi"');
    const detail = html.indexOf('class="map-popup-tombol"');
    const lapor = html.indexOf('class="map-popup-tombol-sekunder"');
    expect(wadah).toBeGreaterThan(-1);
    // Kedua aksi harus BERADA di dalam wadah itu, bukan tersebar di luar.
    expect(detail).toBeGreaterThan(wadah);
    expect(lapor).toBeGreaterThan(detail);
    expect(html).toContain("Lihat detail proyek");
    expect(html).toContain("Laporkan kondisi proyek");
  });

  it("menautkan ke rute proyek dan halaman lapor yang benar", () => {
    const html = buildPopupHtml(dasar);
    expect(html).toContain('href="/proyek/pembangunan-talud-tukad-badung"');
    expect(html).toContain('href="/lapor?proyek=pembangunan-talud-tukad-badung"');
  });

  it("menampilkan status dengan titik indikator dan warna status", () => {
    const html = buildPopupHtml(dasar);
    expect(html).toContain("map-popup-titik");
    expect(html).toMatch(/style="background:#[0-9a-f]{6}"/i);
    expect(html).toContain("Anomali");
  });

  it("menampilkan dua kolom progres dengan batangnya", () => {
    const html = buildPopupHtml(dasar);
    expect(html).toContain("Progress resmi");
    expect(html).toContain("Estimasi warga");
    expect((html.match(/class="map-popup-rel/g) ?? []).length).toBe(2);
    expect(html).toContain('style="width:72%"');
    expect(html).toContain("35,9%");
  });

  it("menampilkan Menunggu verifikasi, BUKAN 0%, saat estimasi warga belum ada", () => {
    const html = buildPopupHtml({ ...dasar, communityProgress: null });
    expect(html).toContain("Menunggu verifikasi");
    expect(html).toContain("map-popup-nilai-menunggu");
    expect(html).not.toContain(">0%<");
    expect(html).not.toContain("0,0%");
    // Batang kosong dipakai, bukan batang bernilai nol yang terlihat seperti data.
    expect(html).toContain("map-popup-rel-kosong");
  });

  it("menulis 'belum tercatat' bila pagu anggaran tidak tersedia", () => {
    const html = buildPopupHtml({ ...dasar, budgetAllocation: 0 });
    expect(html).toContain("belum tercatat");
    expect(html).toContain("Pagu anggaran");
  });

  it("membatasi lebar batang progres pada 0-100%", () => {
    const html = buildPopupHtml({ ...dasar, officialProgress: 180, communityProgress: -20 });
    expect(html).toContain('style="width:100%"');
    expect(html).not.toContain('width:180%');
    expect(html).not.toContain("width:-20%");
  });

  it("memakai ikon SVG sebaris, bukan emoji atau karakter panah teks", () => {
    const html = buildPopupHtml(dasar);
    expect((html.match(/map-popup-ikon/g) ?? []).length).toBe(2);
    expect(html).not.toContain("&rarr;");
    expect(html).not.toMatch(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u);
  });

  it("meloloskan seluruh data proyek sebelum masuk HTML", () => {
    const html = buildPopupHtml({
      ...dasar,
      name: "<script>alert('xss')</script>",
      kecamatan: 'Denpasar "Utara" & <b>',
      slug: "aman-saja",
    });
    expect(html).not.toContain("<script");
    expect(html).toContain("&lt;script&gt;");
    expect(html).toContain("&quot;Utara&quot;");
    expect(html).toContain("&amp;");
  });

  it("menampilkan keempat status tanpa galat", () => {
    for (const status of ["MENUNGGU_VERIFIKASI", "WAJAR", "WASPADA", "ANOMALI"] as const) {
      const html = buildPopupHtml({ ...dasar, status });
      expect(html).toContain("map-popup-status");
      expect(html.length).toBeGreaterThan(400);
    }
  });
});

describe("escapeHtml", () => {
  it("meloloskan lima karakter berbahaya", () => {
    expect(escapeHtml(`<>&"'`)).toBe("&lt;&gt;&amp;&quot;&#39;");
  });
});
