/**
 * Audit kontrol formulir Telusur.
 *
 *   BASIS_UJI=https://telusur.hubina.net node scripts/audit-kontrol.mjs
 *
 * Mengukur computed style tiap kontrol di beberapa halaman sekaligus: latar,
 * garis, radius, bantalan, garis fokus, dan apakah ada ikon yang jatuh ke
 * barisnya sendiri. Tujuannya menuduh dari angka, bukan dari kesan.
 */
import { BASIS, muatChromium } from "./uji-alat.mjs";

const CHROME = process.env.CHROME_PATH ?? "/root/.cache/ms-playwright/chromium-1234/chrome-linux64/chrome";

const HALAMAN = [
  {
    nama: "/lapor",
    url: "/lapor",
    kontrol: [
      ".lapor-cari-ikon",
      ".lapor-cari input",
      ".lapor-unggah",
      ".lapor-progress-kotak",
      ".lapor-progress-kotak input",
      ".lapor-nama input",
      ".lapor-catatan textarea",
      ".lapor-sakelar input",
      ".lapor-pernyataan input",
    ],
  },
  {
    nama: "beranda",
    url: "/",
    kontrol: [".search-trigger", "button[class*='search']", "input[type='search']"],
  },
  {
    nama: "/proyek",
    url: "/proyek",
    kontrol: ["input[type='search']", "input[type='text']", ".proyek-eksplor input"],
  },
  {
    nama: "/admin/login",
    url: "/admin/login",
    kontrol: [".admin-bidang input", "input[type='email']", "input[type='password']"],
  },
];

const chromium = await muatChromium();
const peramban = await chromium.launch({ executablePath: CHROME, args: ["--no-sandbox"] });

try {
  for (const { nama, url, kontrol } of HALAMAN) {
    for (const tema of ["dark", "light"]) {
      const konteks = await peramban.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: tema });
      const halaman = await konteks.newPage();
      await halaman.goto(`${BASIS}${url}`, { waitUntil: "domcontentloaded" });
      await halaman.waitForTimeout(2200);
      const hasil = await halaman.evaluate((daftar) => {
        const ringkas = (e) => {
          const g = getComputedStyle(e);
          const r = e.getBoundingClientRect();
          return {
            display: g.display,
            latar: g.backgroundColor,
            garis: `${g.borderTopWidth} ${g.borderTopStyle} ${g.borderTopColor}`,
            garisSemuaSama: g.borderTopWidth === g.borderRightWidth && g.borderTopWidth === g.borderLeftWidth && g.borderTopWidth === g.borderBottomWidth,
            radius: g.borderRadius,
            bantalan: g.padding,
            fokusGaris: g.outlineWidth + " " + g.outlineStyle + " " + g.outlineColor,
            bayangan: g.boxShadow === "none" ? "none" : "ADA",
            tinggi: Math.round(r.height),
            lebar: Math.round(r.width),
            // Apakah ikon berada di baris sendiri di atas input?
            ikonBarisSendiri: null,
          };
        };
        const keluaran = [];
        for (const sel of daftar) {
          const e = document.querySelector(sel);
          if (e === null) {
            keluaran.push({ selektor: sel, ada: false });
            continue;
          }
          const r = ringkas(e);
          keluaran.push({ selektor: sel, ada: true, kelas: e.className?.toString().slice(0, 60), ...r });
        }
        // Khusus halaman lapor: ukur apakah ikon dan input satu baris.
        const ikon = document.querySelector(".lapor-cari-ikon");
        const inp = document.querySelector(".lapor-cari input");
        if (ikon !== null && inp !== null) {
          const ri = ikon.getBoundingClientRect();
          const rn = inp.getBoundingClientRect();
          const tumpang = !(ri.bottom <= rn.top + 1 || ri.top >= rn.bottom - 1);
          keluaran.push({
            selektor: "IKON-vs-INPUT",
            ada: true,
            display: "—",
            latar: "—",
            garis: "—",
            radius: "—",
            bantalan: "—",
            tinggi: Math.round(ri.height),
            lebar: Math.round(ri.width),
            ikonBarisSendiri: !tumpang,
            posisiIkon: `ikon atas=${Math.round(ri.top)} bawah=${Math.round(ri.bottom)} · input atas=${Math.round(rn.top)} bawah=${Math.round(rn.bottom)}`,
          });
        }
        return keluaran;
      }, kontrol);

      console.log(`\n[${nama} — ${tema}]`);
      for (const h of hasil) {
        if (!h.ada) {
          console.log(`  ✗ tidak ada: ${h.selektor}`);
          continue;
        }
        const tanda = h.ikonBarisSendiri === true ? " ✗ IKON DI BARIS SENDIRI" : h.ikonBarisSendiri === false ? " ✓ satu baris" : "";
        console.log(
          `  ${h.selektor.padEnd(30)} display=${String(h.display ?? "-").padEnd(12)} latar=${String(h.latar ?? "-").padEnd(24)} garis=${String(h.garis ?? "-").padEnd(30)} radius=${String(h.radius ?? "-").padEnd(9)} pad=${h.bantalan ?? "-"} tinggi=${h.tinggi ?? "-"}${tanda}`,
        );
        if (h.posisiIkon !== undefined) console.log(`     ${h.posisiIkon}`);
        if (h.bayangan === "ADA") console.log(`     bayangan: ADA`);
      }
      await konteks.close();
    }
  }
} finally {
  await peramban.close();
}
