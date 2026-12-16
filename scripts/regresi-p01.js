
const { chromium } = require("/root/.hermes/tools/node-26.7.0-linux-x64/lib/node_modules/camofox-browser/node_modules/playwright-core");
const cek = (n, l, d) => console.log(`${l ? "LULUS" : "GAGAL"}  ${n} — ${d}`);
(async () => {
  const b = await chromium.launch({ executablePath: "/root/.cache/ms-playwright/chromium-1234/chrome-linux64/chrome", args: ["--no-sandbox"] });
  for (const [w, h] of [[390, 844], [1440, 900]]) {
    const p = await (await b.newContext({ viewport: { width: w, height: h }, colorScheme: "dark", locale: "id-ID" })).newPage();
    const err = [];
    p.on("pageerror", (e) => err.push(String(e).slice(0, 90)));
    p.on("console", (m) => { if (m.type() === "error") err.push(m.text().slice(0, 90)); });
    await p.goto("http://127.0.0.1:3100/", { waitUntil: "load" });
    await p.waitForTimeout(2200);
    const r = await p.evaluate(() => {
      const teks = document.body.textContent.replace(/\s+/g, " ");
      return {
        luapan: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        proyek: document.querySelectorAll(".marker-root, .leaflet-marker-icon").length,
        distribusi: ["Anomali", "Waspada", "Menunggu verifikasi", "Wajar"].filter((s) => teks.includes(s)).length,
        sakelarTema: document.querySelectorAll(".theme-toggle").length,
        temaDiHeader: [...document.querySelectorAll(".theme-toggle")].filter((x) => x.closest(".site-header")).length,
        kartuRingkasan: document.querySelectorAll(".metric-value").length,
      };
    });
    cek(`${w}px: tanpa luapan, ringkasan utuh, sakelar tema hanya di footer`, r.luapan === 0 && r.distribusi === 4 && r.sakelarTema === 1 && r.temaDiHeader === 0 && r.kartuRingkasan === 3, `luapan=${r.luapan}, status=${r.distribusi}/4, tema=${r.sakelarTema} (header ${r.temaDiHeader}), metrik=${r.kartuRingkasan}, penanda=${r.proyek}`);
    cek(`${w}px: tanpa galat konsol`, err.length === 0, `${err.length} ${err.slice(0, 1).join("")}`);
    // palet pencarian masih hidup
    await p.keyboard.press("Control+k");
    await p.waitForTimeout(600);
    const palet = await p.evaluate(() => ({ buka: !!document.querySelector(".command-layer"), token: !!(history.state && history.state.telusurLapisan) }));
    cek(`${w}px: palet pencarian tetap berfungsi & sadar riwayat`, palet.buka && palet.token, `palet=${palet.buka}, token=${palet.token}`);
    await p.keyboard.press("Escape");
    await p.waitForTimeout(400);
    await p.close();
  }
  await b.close();
})();
