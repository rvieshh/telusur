/**
 * Pengunci wadah halaman publik.
 *
 *   BASIS_UJI=https://telusur.hubina.net node scripts/uji-wadah-publik.mjs
 *
 * Regresi "isi menempel ke tepi viewport" sudah tiga kali terjadi: satu kali di
 * halaman detail proyek (aturan wadah terhapus bersama daftar selektor), dan
 * dua kali di /proyek dan /metodologi (akarnya memang tidak pernah memakai
 * kelas wadah). Uji ini mengunci hal yang paling mudah hilang: setiap halaman
 * publik harus punya wadah dengan jarak tepi yang sama di setiap lebar, dan
 * isinya tidak boleh menyentuh tepi viewport.
 *
 * Yang diperiksa bukan "tidak ada luapan" (itu selalu benar walau wadahnya
 * rusak), melainkan angka jarak tepi + penengahan yang bisa dibantah.
 */
import { BASIS, muatChromium } from "./uji-alat.mjs";

const CHROME = process.env.CHROME_PATH ?? "/root/.cache/ms-playwright/chromium-1234/chrome-linux64/chrome";

/** Wadah yang harus ada di tiap rute, beserta jarak tepi yang diharapkan. */
const RUTE = [
  { rute: "/", nama: "beranda", wadah: [".layout"] },
  { rute: "/proyek", nama: "jelajah proyek", wadah: [".proyek-jelajah"] },
  {
    rute: "/proyek/peningkatan-jalan-akses-canggu-shortcut",
    nama: "detail proyek",
    wadah: [".proyek-header", ".proyek-isi"],
  },
  { rute: "/lapor", nama: "lapor", wadah: [".lapor-header", ".lapor-isi"] },
  { rute: "/metodologi", nama: "metodologi", wadah: [".metodologi"] },
];

/** Jarak tepi yang diharapkan per lebar, dibaca dari token --layout-gutter. */
const GUTTER = { 1440: 96, 1024: 32, 768: 32, 390: 20 };

const chromium = await muatChromium();
const peramban = await chromium.launch({ executablePath: CHROME, args: ["--no-sandbox"] });
let gagal = 0;
const periksa = (syarat, pesan) => {
  console.log(`  ${syarat ? "✓" : "✗"} ${pesan}`);
  if (!syarat) gagal += 1;
};

try {
  for (const lebar of [1440, 1024, 768, 390]) {
    const konteks = await peramban.newContext({ viewport: { width: lebar, height: 900 }, colorScheme: "dark" });
    const halaman = await konteks.newPage();
    console.log(`\n[${lebar}px]`);

    for (const { rute, nama, wadah } of RUTE) {
      await halaman.goto(`${BASIS}${rute}`, { waitUntil: "domcontentloaded" });
      await halaman.waitForTimeout(2000);

      const ukur = await halaman.evaluate((daftar) => {
        const hasil = [];
        for (const sel of daftar) {
          const e = document.querySelector(sel);
          if (e === null) {
            hasil.push({ sel, ada: false });
            continue;
          }
          const r = e.getBoundingClientRect();
          const g = getComputedStyle(e);
          const pad = parseFloat(g.paddingLeft);
          // Anak pertama yang punya isi: dipakai untuk membuktikan isinya tidak
          // menempel tepi, terlepas dari wadahnya sendiri.
          let anakKiri = null;
          for (const anak of e.querySelectorAll("*")) {
            const ra = anak.getBoundingClientRect();
            const ga = getComputedStyle(anak);
            if (ra.width > 40 && ra.height > 8 && ga.position !== "fixed" && ga.visibility !== "hidden") {
              anakKiri = Math.round(ra.left);
              break;
            }
          }
          hasil.push({
            sel,
            ada: true,
            pad: Math.round(pad),
            lebar: Math.round(r.width),
            kiri: Math.round(r.left),
            kanan: Math.round(window.innerWidth - r.right),
            anakKiri,
          });
        }
        return { hasil, viewport: window.innerWidth, docWidth: document.documentElement.scrollWidth };
      }, wadah);

      periksa(ukur.docWidth <= ukur.viewport + 1, `${nama}: tanpa luapan mendatar`);
      for (const v of ukur.hasil) {
        if (!v.ada) {
          periksa(false, `${nama}: wadah ${v.sel} tidak ditemukan`);
          continue;
        }
        periksa(v.pad === GUTTER[lebar], `${nama} ${v.sel}: jarak tepi ${v.pad}px (harap ${GUTTER[lebar]}px)`);
        periksa(
          Math.abs(v.kiri - v.kanan) <= 1,
          `${nama} ${v.sel}: tertengahkan (kiri ${v.kiri} / kanan ${v.kanan})`,
        );
        periksa(
          v.anakKiri === null || v.anakKiri >= v.pad - 1,
          `${nama}: isi tidak menempel tepi (anak pertama mulai ${v.anakKiri}px, jarak tepi ${v.pad}px)`,
        );
      }
    }
    await konteks.close();
  }
} finally {
  await peramban.close();
}

console.log(`\nRingkasan: ${gagal === 0 ? "SEMUA LULUS ✓" : gagal + " PEMERIKSAAN GAGAL ✗"}`);
if (gagal > 0) process.exitCode = 1;
