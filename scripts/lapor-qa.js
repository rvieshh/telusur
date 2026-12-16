const { chromium } = require("/root/.hermes/tools/node-26.7.0-linux-x64/lib/node_modules/camofox-browser/node_modules/playwright-core");

const DASAR = "http://127.0.0.1:3100";
const SLUG = "rehabilitasi-jalan-gatot-subroto-barat";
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

  for (const [w, h, label] of [[390, 844, "ponsel"], [1440, 900, "desktop"]]) {
    for (const tema of ["dark", "light"]) {
      const ctx = await b.newContext({
        viewport: { width: w, height: h },
        colorScheme: tema,
        locale: "id-ID",
        geolocation: { latitude: -8.65830, longitude: 115.18780 },
        permissions: ["geolocation"],
      });
      const p = await ctx.newPage();
      const err = [];
      p.on("pageerror", (e) => err.push(String(e).slice(0, 80)));
      p.on("console", (m) => {
        if (m.type() === "error") err.push(m.text().slice(0, 80));
      });

      await p.goto(`${DASAR}/lapor?proyek=${SLUG}`, { waitUntil: "load" });
      await p.waitForTimeout(1200);

      const awal = await p.evaluate(() => ({
        luapan: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        judul: [...document.querySelectorAll("h1")].map((x) => x.textContent?.trim()),
        bagian: [...document.querySelectorAll(".lapor-bagian h2")].map((x) => x.textContent?.trim()),
        proyekTerpilih: document.querySelector(".lapor-proyek-nama")?.textContent?.trim() ?? null,
        progress: document.querySelector(".lapor-progress-belum")?.textContent?.trim() ?? null,
        tombolKirim: document.querySelector("button[type=submit]")?.textContent?.trim() ?? null,
        selectBawaan: document.querySelectorAll("select").length,
        tema: document.documentElement.dataset.theme,
      }));

      cek(`${label}/${tema}: tanpa luapan horizontal`, awal.luapan <= 0, `luapan=${awal.luapan}`);
      cek(`${label}/${tema}: judul halaman tunggal`, awal.judul.length === 1, awal.judul.join("|"));
      cek(
        `${label}/${tema}: tiga bagian formulir`,
        awal.bagian.length === 3,
        awal.bagian.join(" | "),
      );
      cek(`${label}/${tema}: proyek dari URL terpilih otomatis`, awal.proyekTerpilih !== null, awal.proyekTerpilih ?? "kosong");
      cek(`${label}/${tema}: progress awalnya belum dipilih`, awal.progress === "Belum dipilih", awal.progress ?? "-");
      cek(`${label}/${tema}: tombol kirim berlabel benar`, awal.tombolKirim === "Kirim Laporan", awal.tombolKirim ?? "-");
      cek(`${label}/${tema}: tanpa select bawaan`, awal.selectBawaan === 0, `select=${awal.selectBawaan}`);
      cek(`${label}/${tema}: tema aktif`, awal.tema === tema, awal.tema ?? "-");
      cek(`${label}/${tema}: tanpa galat konsol`, err.length === 0, err.join(" ; ").slice(0, 110) || "0");

      // Interaksi: foto dari pemilih berkas, lokasi, slider, dan kiriman yang ditahan tanpa pernyataan.
      if (tema === "dark" && w === 1440) {
        await p.setInputFiles('input[type="file"] >> nth=1', {
          name: "uji-lapor.jpg",
          mimeType: "image/jpeg",
          buffer: Buffer.from(
            "/9j/4AAQSkZJRgABAQEAYABgAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAACf/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AKp//2Q==",
            "base64",
          ),
        });
        await p.waitForTimeout(600);
        const pratinjau = await p.locator(".lapor-pratinjau li").count();
        cek("desktop/dark: pratinjau foto muncul", pratinjau === 1, `pratinjau=${pratinjau}`);

        await p.locator(".lapor-pratinjau-aksi button", { hasText: "Hapus" }).first().click();
        await p.waitForTimeout(300);
        const setelahHapus = await p.locator(".lapor-pratinjau li").count();
        cek("desktop/dark: foto bisa dihapus", setelahHapus === 0, `sisa=${setelahHapus}`);

        await p.locator('input[type="file"] >> nth=1').setInputFiles({
          name: "uji-lapor-2.jpg",
          mimeType: "image/jpeg",
          buffer: Buffer.from(
            "/9j/4AAQSkZJRgABAQEAYABgAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAACf/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AKp//2Q==",
            "base64",
          ),
        });
        await p.waitForTimeout(500);

        await p.locator("button", { hasText: "Ambil Lokasi Saya" }).click();
        await p.waitForTimeout(1500);
        const lokasi = await p.evaluate(() => {
          const dl = document.querySelector(".lapor-lokasi-hasil");
          return dl === null ? null : dl.textContent?.replace(/\s+/g, " ").trim() ?? null;
        });
        cek("desktop/dark: lokasi didapat & jarak dihitung", lokasi !== null && /jarak/i.test(lokasi), (lokasi ?? "tidak ada").slice(0, 110));

        await p.locator('input[type="range"]').fill("65");
        await p.waitForTimeout(300);
        const angka = await p.locator(".lapor-progress-angka").textContent();
        cek("desktop/dark: slider mengubah angka", angka?.trim() === "65%", angka ?? "-");

        await p.locator('input[type="checkbox"]').check();
        await p.locator('input[type="text"][name], input#displayName').count().catch(() => 0);

        // Kiriman ditahan: anonim bawaan, dan tanpa foto lagi setelah dihapus?
        const ringkas = await p.evaluate(() => ({
          anonimTerpilih: document.querySelector('input[name="identitas"]:checked') !== null,
          pernyataan: document.querySelector('input[type="checkbox"]')?.checked === true,
        }));
        cek("desktop/dark: anonim terpilih secara bawaan", ringkas.anonimTerpilih, String(ringkas.anonimTerpilih));
        cek("desktop/dark: pernyataan bisa dicentang", ringkas.pernyataan, String(ringkas.pernyataan));

        await p.screenshot({ path: "/root/.hermes/cache/scratch/lapor-1440.png" });
      }

      if (tema === "dark" && w === 390) {
        await p.screenshot({ path: "/root/.hermes/cache/scratch/lapor-390.png" });
      }

      await ctx.close();
    }
  }

  // Slug tidak dikenal: formulir tetap tampil dengan keterangan, bukan halaman kosong.
  {
    const ctx = await b.newContext({ viewport: { width: 1280, height: 900 }, colorScheme: "dark", locale: "id-ID" });
    const p = await ctx.newPage();
    await p.goto(`${DASAR}/lapor?proyek=proyek-yang-tidak-ada`, { waitUntil: "load" });
    await p.waitForTimeout(900);
    const r = await p.evaluate(() => ({
      peringatan: document.querySelector(".lapor-peringatan")?.textContent?.trim() ?? null,
      formAda: document.querySelector(".lapor-form") !== null,
    }));
    cek("slug tidak dikenal: keterangan tampil, formulir tetap ada", r.formAda && r.peringatan !== null, (r.peringatan ?? "tidak ada").slice(0, 80));
    await ctx.close();
  }

  await b.close();
  console.log(gagal === 0 ? "\nSEMUA LULUS" : `\n${gagal} GAGAL`);
  process.exit(gagal === 0 ? 0 : 1);
})().catch((e) => {
  console.error("galat jalannya pengujian:", e);
  process.exit(1);
});
