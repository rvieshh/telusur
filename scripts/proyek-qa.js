const { chromium } = require("/root/.hermes/tools/node-26.7.0-linux-x64/lib/node_modules/camofox-browser/node_modules/playwright-core");

const DASAR = "http://127.0.0.1:3100";
const SLUG = process.argv[2] || "rehabilitasi-jalan-gatot-subroto-barat";
let gagal = 0;
const cek = (nama, lulus, detail) => {
  if (!lulus) gagal += 1;
  console.log(`${lulus ? "LULUS" : "GAGAL"}  ${nama} — ${detail}`);
};

(async () => {
  const b = await chromium.launch({
    executablePath: "/root/.cache/ms-playwright/chromium-1234/chrome-linux64/chrome",
    args: ["--no-sandbox"],
  });

  for (const [w, h, label] of [[390, 844, "ponsel"], [768, 1024, "tablet"], [1440, 900, "desktop"]]) {
    for (const tema of ["dark", "light"]) {
      const ctx = await b.newContext({
        viewport: { width: w, height: h },
        colorScheme: tema,
        locale: "id-ID",
      });
      const p = await ctx.newPage();
      const err = [];
      p.on("pageerror", (e) => err.push(String(e).slice(0, 80)));
      p.on("console", (m) => {
        if (m.type() === "error") err.push(m.text().slice(0, 80));
      });

      await p.goto(`${DASAR}/proyek/${SLUG}`, { waitUntil: "load" });
      await p.waitForTimeout(1500);
      // Galeri ada di bawah lipatan dan fotonya loading="lazy" — memang belum
      // dimuat sebelum digulir. Digulir dulu, baru dinilai.
      const galeri = p.locator(".bukti-grid");
      if ((await galeri.count()) > 0) {
        await galeri.scrollIntoViewIfNeeded();
        await p.waitForTimeout(1500);
      }
      await p.evaluate(() => window.scrollTo(0, 0));
      await p.waitForTimeout(300);

      const r = await p.evaluate(() => {
        // Ubin peta Leaflet juga <img>, dan memang alt="" — dekoratif, di dalam
        // kontainer role="application" yang punya aria-label. Yang dinilai alt-nya
        // hanya foto bukti, bukan ubin peta.
        const gambar = [...document.querySelectorAll("img")].filter(
          (i) => i.closest(".leaflet-container") === null,
        );
        return {
          luapan: document.documentElement.scrollWidth - document.documentElement.clientWidth,
          judul: document.querySelectorAll("h1").length,
          gambarSiap: gambar.filter((i) => i.naturalWidth > 0).length,
          gambarTotal: gambar.length,
          tanpaAlt: gambar.filter((i) => !i.alt || i.alt.trim().length < 8).length,
          ubinPeta: document.querySelectorAll(".leaflet-tile-loaded").length,
          peristiwa: document.querySelectorAll(".linimasa li").length,
          tombolMati: document.querySelectorAll("button[disabled]").length,
          tautanLapor: document.querySelectorAll('a[href^="/lapor?proyek="]').length,
          temaAktif: document.documentElement.dataset.theme,
          remahNav: document.querySelectorAll(".proyek-remah li").length,
          bagian: [...document.querySelectorAll(".proyek-bagian h2")].map((x) => x.textContent),
        };
      });

      cek(
        `${label}/${tema}: tanpa luapan horizontal`,
        r.luapan <= 0,
        `luapan=${r.luapan}`,
      );
      cek(`${label}/${tema}: satu judul h1`, r.judul === 1, `h1=${r.judul}`);
      cek(
        `${label}/${tema}: semua foto termuat`,
        r.gambarTotal > 0 && r.gambarSiap === r.gambarTotal,
        `${r.gambarSiap}/${r.gambarTotal}`,
      );
      cek(`${label}/${tema}: alt text bermakna`, r.tanpaAlt === 0, `tanpaAlt=${r.tanpaAlt}`);
      cek(`${label}/${tema}: ubin peta termuat`, r.ubinPeta > 0, `ubin=${r.ubinPeta}`);
      cek(`${label}/${tema}: linimasa terisi`, r.peristiwa >= 2, `peristiwa=${r.peristiwa}`);
      // Sejak Fase 03 tombol "Laporkan Kondisi" AKTIF dan menuju /lapor?proyek=...
      // Sebelumnya ia sengaja nonaktif; ekspektasinya ikut berubah.
      cek(
        `${label}/${tema}: tautan pelaporan aktif menuju /lapor`,
        r.tautanLapor > 0 && r.tombolMati === 0,
        `tautanLapor=${r.tautanLapor} tombolMati=${r.tombolMati}`,
      );
      cek(`${label}/${tema}: tema aktif sesuai`, r.temaAktif === tema, `tema=${r.temaAktif}`);
      cek(`${label}/${tema}: empat bagian analitis`, r.bagian.length === 4, `bagian=${r.bagian.length} (${r.bagian.join("|")})`);
      cek(`${label}/${tema}: tanpa galat konsol`, err.length === 0, err.join(" ; ").slice(0, 120) || "0");

      // Penampil bukti: buka, Escape, lalu Back — halaman tidak boleh ditinggalkan.
      if (tema === "dark" && (w === 390 || w === 1440)) {
        const adaBukti = (await p.locator(".bukti-item").count()) > 0;
        if (adaBukti) {
          await p.locator(".bukti-item").first().click();
          await p.waitForTimeout(400);
          const dibuka = await p.evaluate(() => document.querySelector("dialog")?.open === true);
          cek(`${label}/${tema}: penampil bukti terbuka`, dibuka, `dialog.open=${dibuka}`);
          await p.keyboard.press("Escape");
          await p.waitForTimeout(400);
          const ditutup = await p.evaluate(() => document.querySelector("dialog")?.open !== true);
          cek(`${label}/${tema}: Escape menutup penampil`, ditutup, `ditutup=${ditutup}`);

          await p.locator(".bukti-item").first().click();
          await p.waitForTimeout(500);
          await p.goBack();
          await p.waitForTimeout(700);
          const s = await p.evaluate(() => ({
            url: location.pathname,
            dialog: document.querySelector("dialog")?.open === true,
          }));
          cek(
            `${label}/${tema}: Back menutup penampil, tetap di halaman detail`,
            s.url === `/proyek/${SLUG}` && !s.dialog,
            `url=${s.url} dialog=${s.dialog}`,
          );
        } else {
          cek(`${label}/${tema}: ada bukti untuk diuji`, false, "tidak ada .bukti-item");
        }
      }

      if (tema === "dark" && (w === 390 || w === 1440)) {
        await p.goto(`${DASAR}/proyek/${SLUG}`, { waitUntil: "load" });
        await p.waitForTimeout(2000);
        await p.screenshot({ path: `/root/.hermes/cache/scratch/detail-${w}.png`, fullPage: false });
      }

      await ctx.close();
    }
  }

  // Tautan dari popup peta di beranda.
  {
    const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: "dark", locale: "id-ID" });
    const p = await ctx.newPage();
    const err = [];
    p.on("pageerror", (e) => err.push(String(e).slice(0, 80)));
    await p.goto(`${DASAR}/`, { waitUntil: "load" });
    await p.waitForTimeout(2500);
    const marka = p.locator("path.leaflet-interactive").first();
    await marka.click({ force: true });
    await p.waitForTimeout(1200);
    const tautan = await p.evaluate(() => {
      const a = document.querySelector(".map-popup-action");
      return a === null ? null : { href: a.getAttribute("href"), tag: a.tagName };
    });
    cek(
      "beranda: aksi popup adalah tautan ke /proyek/",
      tautan !== null && tautan.tag === "A" && (tautan.href || "").startsWith("/proyek/"),
      JSON.stringify(tautan),
    );
    cek("beranda: tanpa galat konsol setelah pilih penanda", err.length === 0, err.join(" ; ").slice(0, 100) || "0");
    await ctx.close();
  }

  await b.close();
  console.log(gagal === 0 ? "\nSEMUA LULUS" : `\n${gagal} GAGAL`);
  process.exit(gagal === 0 ? 0 : 1);
})().catch((e) => {
  console.error("galat jalannya pengujian:", e);
  process.exit(1);
});
