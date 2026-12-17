/**
 * Verifikasi UI asisten Telusur (Fase 09 — desain ulang antarmuka).
 *
 *   BASIS_UJI=https://telusur.hubina.net node scripts/uji-ui-asisten.mjs
 *
 * Menangkap keadaan yang diminta dan memeriksa hal-hal yang bisa gagal:
 * ukuran panel, jumlah wadah gulir, kepala dan penyusun pesan yang tidak ikut
 * bergeser, kunci gulir latar, penghormatan gerak minimal, pengembalian fokus,
 * serta keadaan sambutan/menunggu/galat/ulang.
 */
import { mkdirSync } from "node:fs";
import { BASIS, muatChromium } from "./uji-alat.mjs";

const CHROME = process.env.CHROME_PATH ?? "/root/.cache/ms-playwright/chromium-1234/chrome-linux64/chrome";
const KELUARAN = "/tmp/review-09-ui-asisten";
mkdirSync(KELUARAN, { recursive: true });

const chromium = await muatChromium();
const peramban = await chromium.launch({ executablePath: CHROME, args: ["--no-sandbox"] });
let gagal = 0;
const periksa = (syarat, pesan) => {
  console.log(`  ${syarat ? "✓" : "✗"} ${pesan}`);
  if (!syarat) gagal += 1;
};

const ukurPanel = (halaman) =>
  halaman.evaluate(() => {
    const panel = document.querySelector(".asisten-panel");
    if (panel === null) return null;
    const r = panel.getBoundingClientRect();
    const gulir = [...panel.querySelectorAll("*")].filter((e) => {
      const g = getComputedStyle(e);
      return (g.overflowY === "auto" || g.overflowY === "scroll") && e.scrollHeight > e.clientHeight + 4;
    });
    const kepala = panel.querySelector(".asisten-kepala")?.getBoundingClientRect() ?? null;
    const tulis = panel.querySelector(".asisten-tulis")?.getBoundingClientRect() ?? null;
    const doc = document.documentElement;
    return {
      lebar: Math.round(r.width),
      tinggi: Math.round(r.height),
      wadahGulir: gulir.length,
      kepalaAtas: kepala === null ? null : Math.round(kepala.top),
      tulisBawah: tulis === null ? null : Math.round(tulis.bottom),
      luapanHalaman: doc.scrollWidth - doc.clientWidth,
      kunciGulirLatar: document.body.style.overflow,
      animasiPanel: getComputedStyle(panel).animationName,
    };
  });

try {
  // ---- A. Pemicu tertutup + sambutan: 3 lebar x 2 tema --------------------
  for (const [lebar, nama] of [[1440, "desktop"], [768, "tablet"], [390, "ponsel"]]) {
    for (const tema of ["dark", "light"]) {
      const konteks = await peramban.newContext({ viewport: { width: lebar, height: 900 }, colorScheme: tema });
      const halaman = await konteks.newPage();
      const galat = [];
      halaman.on("console", (m) => m.type() === "error" && galat.push(m.text().slice(0, 90)));
      halaman.on("pageerror", (e) => galat.push(String(e).slice(0, 90)));

      await halaman.goto(BASIS, { waitUntil: "domcontentloaded" });
      await halaman.waitForTimeout(700);

      const pemicu = await halaman.evaluate(() => {
        const p = document.querySelector(".asisten-pemicu");
        if (p === null) return null;
        const r = p.getBoundingClientRect();
        const g = getComputedStyle(p);
        return {
          sisi: Math.round(r.width),
          kanan: Math.round(window.innerWidth - r.right),
          bawah: Math.round(window.innerHeight - r.bottom),
          latar: g.backgroundColor,
          label: p.getAttribute("aria-label"),
          sudutEmoji: /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u.test(p.textContent ?? ""),
        };
      });
      await halaman.screenshot({ path: `${KELUARAN}/1-tertutup_${nama}_${tema}.png` });
      console.log(`\n[tertutup ${nama} ${tema}]`);
      periksa(pemicu !== null, "tombol pemicu ada");
      periksa(pemicu.sisi >= 48 && pemicu.sisi <= 52, `ukuran pemicu ${pemicu.sisi}px (48–52)`);
      periksa(pemicu.kanan >= 12 && pemicu.bawah >= 12, `jarak dari tepi kanan ${pemicu.kanan}px, bawah ${pemicu.bawah}px`);
      periksa(pemicu.label === "Asisten Telusur", `label aksesibilitas: ${pemicu.label}`);
      periksa(!pemicu.sudutEmoji, "bukan emoji (ikon SVG)");

      await halaman.click(".asisten-pemicu");
      await halaman.waitForTimeout(500);
      const sambut = await halaman.evaluate(() => {
        const panel = document.querySelector(".asisten-panel");
        const h2 = panel?.querySelector(".asisten-sambut h2")?.textContent ?? null;
        const saran = panel?.querySelectorAll(".asisten-saran button").length ?? 0;
        const ikonSaran = panel?.querySelectorAll(".asisten-saran button svg").length ?? 0;
        const gelembungAbu = panel?.querySelectorAll(".asisten-ucap, .asisten-gelembung").length ?? 0;
        const teks = panel?.textContent ?? "";
        return { h2, saran, ikonSaran, gelembungAbu, adaSapaanAbu: teks.includes("Halo! Saya dapat membantu") };
      });
      const ukuran = await ukurPanel(halaman);
      await halaman.screenshot({ path: `${KELUARAN}/2-sambutan_${nama}_${tema}.png` });

      console.log(`\n[sambutan ${nama} ${tema}]`);
      periksa(sambut.h2 === "Halo! Ada yang bisa dibantu?", `judul sambutan: ${sambut.h2}`);
      // Tiap baris saran memuat DUA ikon: ikon pertanyaan dan panah penunjuk.
      periksa(sambut.saran === 4 && sambut.ikonSaran === sambut.saran * 2, `4 saran, masing-masing berikon + panah (${sambut.saran} saran, ${sambut.ikonSaran} ikon)`);
      periksa(sambut.gelembungAbu === 0 && !sambut.adaSapaanAbu, "tidak ada gelembung sapaan abu besar");
      periksa(ukuran.luapanHalaman <= 1, `tanpa luapan horizontal (${ukuran.luapanHalaman}px)`);
      periksa(galat.length === 0, `tanpa galat konsol${galat.length > 0 ? ": " + galat[0] : ""}`);
      periksa(ukuran.wadahGulir <= 1, `hanya ${ukuran.wadahGulir} wadah yang menggulir`);
      periksa(ukuran.animasiPanel !== "none", `panel punya animasi muncul (${ukuran.animasiPanel})`);

      if (nama === "desktop") {
        periksa(ukuran.lebar >= 380 && ukuran.lebar <= 420, `lebar panel ${ukuran.lebar}px (380–420)`);
        periksa(ukuran.tinggi >= 560 && ukuran.tinggi <= 640, `tinggi panel ${ukuran.tinggi}px (560–640)`);
        periksa(ukuran.kunciGulirLatar === "", "halaman latar TIDAK dikunci di layar lebar");
      }
      if (nama === "ponsel") {
        periksa(ukuran.lebar === 390, `panel mengisi lebar layar (${ukuran.lebar}px)`);
        periksa(ukuran.kunciGulirLatar === "hidden", "gulir latar dikunci saat panel ponsel terbuka");
        periksa(ukuran.kepalaAtas !== null && ukuran.kepalaAtas >= 0, `kepala tidak terpotong (atas=${ukuran.kepalaAtas}px)`);
      }
      await konteks.close();
    }
  }

  // ---- B. Percakapan aktif: jawaban panjang + stabilitas kepala/penyusun ---
  const konteks = await peramban.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: "dark" });
  const halaman = await konteks.newPage();
  await halaman.goto(BASIS, { waitUntil: "domcontentloaded" });
  await halaman.waitForTimeout(600);
  await halaman.click(".asisten-pemicu");
  await halaman.waitForTimeout(400);

  await halaman.fill("#asisten-pesan", "Jelaskan lengkap cara Telusur menentukan status pemantauan dan cara melaporkan proyek.");
  await halaman.press("#asisten-pesan", "Enter");
  await halaman.waitForTimeout(250);
  await halaman.screenshot({ path: `${KELUARAN}/3-menunggu_desktop_dark.png` });
  const adaTitik = await halaman.evaluate(() => document.querySelectorAll(".asisten-titik").length);
  const statusSr = await halaman.evaluate(() => document.querySelector('[role="status"]')?.textContent ?? null);
  console.log("\n[keadaan menunggu]");
  periksa(adaTitik === 3, `penunjuk menunggu tampil (${adaTitik} titik)`);
  periksa(statusSr !== null && statusSr.includes("menyusun jawaban"), `pengumuman pembaca layar: ${statusSr}`);

  await halaman.waitForFunction(
    () => {
      const terakhir = [...document.querySelectorAll(".asisten-baris-asisten")].at(-1);
      return terakhir !== undefined && (terakhir.textContent ?? "").length > 300;
    },
    null,
    { timeout: 120_000 },
  );
  await halaman.waitForTimeout(500);
  const isi = await halaman.evaluate(() => {
    const panel = document.querySelector(".asisten-panel");
    const ucap = panel?.querySelector(".asisten-ucap");
    const balon = [...panel.querySelectorAll(".asisten-baris-asisten")].at(-1);
    return {
      adaUcapPengguna: ucap !== null,
      ucapRataKanan: ucap === null ? null : getComputedStyle(ucap.parentElement).alignItems,
      panjangJawaban: (balon?.textContent ?? "").length,
      tautanRujukan: panel?.querySelectorAll(".asisten-rujukan a").length ?? 0,
      sambutanTersembunyi: panel?.querySelector(".asisten-sambut") === null,
      composerAda: panel?.querySelector(".asisten-kotak") !== null,
      disclaimer: panel?.querySelector(".asisten-bawah")?.textContent?.includes("AI dapat membuat kesalahan") ?? false,
    };
  });
  const sebelum = await ukurPanel(halaman);
  await halaman.evaluate(() => {
    const isi = document.querySelector(".asisten-isi");
    if (isi !== null) isi.scrollTop = 0;
  });
  await halaman.waitForTimeout(300);
  const sesudah = await ukurPanel(halaman);
  await halaman.screenshot({ path: `${KELUARAN}/4-aktif_desktop_dark.png` });

  console.log("\n[percakapan aktif]");
  periksa(isi.adaUcapPengguna && isi.ucapRataKanan === "flex-end", "pesan pengguna rata kanan");
  periksa(isi.panjangJawaban > 300, `jawaban panjang dirender (${isi.panjangJawaban} karakter)`);
  periksa(isi.tautanRujukan > 0, `tautan proyek tampil (${isi.tautanRujukan})`);
  periksa(isi.sambutanTersembunyi, "sambutan tersembunyi setelah percakapan mulai");
  periksa(sebelum.kepalaAtas === sesudah.kepalaAtas, "kepala tidak bergeser saat percakapan digulir");
  periksa(sebelum.tulisBawah === sesudah.tulisBawah, "penyusun pesan tidak bergeser saat percakapan digulir");
  periksa(isi.disclaimer, "disclaimer tampil di bawah penyusun pesan");

  // ---- C. Keadaan galat (respons 502 disuntik lewat rute peramban) --------
  await halaman.route("**/api/asisten", (rute) =>
    rute.fulfill({
      status: 502,
      contentType: "application/json",
      body: JSON.stringify({ tersedia: true, jawaban: "Layanan asisten sedang tidak bisa dihubungi. Coba beberapa saat lagi." }),
    }),
  );
  await halaman.fill("#asisten-pesan", "tes jalur galat");
  await halaman.press("#asisten-pesan", "Enter");
  await halaman.waitForSelector(".asisten-galat", { timeout: 20_000 });
  const galatUi = await halaman.evaluate(() => {
    const g = document.querySelector(".asisten-galat");
    return { peran: g?.getAttribute("role") ?? null, teks: (g?.textContent ?? "").slice(0, 60) };
  });
  await halaman.screenshot({ path: `${KELUARAN}/5-galat_desktop_dark.png` });
  console.log("\n[keadaan galat]");
  periksa(galatUi.peran === "alert", `galat ditandai role=alert (${galatUi.peran})`);
  console.log(`  · pesan: ${galatUi.teks}`);
  await halaman.unroute("**/api/asisten");

  // ---- D. Ulang percakapan ------------------------------------------------
  await halaman.click('button[aria-label="Mulai percakapan baru"]');
  await halaman.waitForTimeout(400);
  const setelahUlang = await halaman.evaluate(() => ({
    sambutan: document.querySelector(".asisten-sambut h2")?.textContent ?? null,
    baris: document.querySelectorAll(".asisten-baris").length,
    isiKosong: (document.querySelector("#asisten-pesan")?.value ?? "x") === "",
  }));
  await halaman.screenshot({ path: `${KELUARAN}/6-ulang_desktop_dark.png` });
  console.log("\n[percakapan baru]");
  periksa(setelahUlang.sambutan !== null, "keadaan sambutan kembali");
  periksa(setelahUlang.baris === 0, `percakapan dikosongkan (${setelahUlang.baris} baris)`);
  periksa(setelahUlang.isiKosong, "kotak tulis dikosongkan");

  // ---- E. Escape + pengembalian fokus ------------------------------------
  await halaman.keyboard.press("Escape");
  await halaman.waitForTimeout(300);
  const pascaEscape = await halaman.evaluate(() => ({
    panel: document.querySelector(".asisten-panel") !== null,
    fokus: document.activeElement?.className ?? "",
    kunciGulir: document.body.style.overflow,
  }));
  console.log("\n[tutup dengan Escape]");
  periksa(!pascaEscape.panel, "panel tertutup");
  periksa(String(pascaEscape.fokus).includes("asisten-pemicu"), `fokus kembali ke pemicu (${pascaEscape.fokus})`);
  periksa(pascaEscape.kunciGulir === "", "kunci gulir latar dilepas");
  await konteks.close();

  // ---- F. Gerak minimal ---------------------------------------------------
  const konteksTenang = await peramban.newContext({
    viewport: { width: 1440, height: 900 },
    colorScheme: "dark",
    reducedMotion: "reduce",
  });
  const hTenang = await konteksTenang.newPage();
  await hTenang.goto(BASIS, { waitUntil: "domcontentloaded" });
  // Tunggu hidrasi: mengklik sebelum React siap membuat panel tidak pernah muncul
  // dan pemeriksaan berikutnya gagal karena elemennya belum ada (bukan karena
  // animasinya salah).
  await hTenang.waitForSelector(".asisten-pemicu", { timeout: 30_000 });
  await hTenang.waitForTimeout(1200);
  // Transisi pemicu hanya bisa diukur SELAGI pemicunya ada — begitu panel
  // terbuka, tombol itu tidak dirender lagi.
  const transisiPemicu = await hTenang.evaluate(
    () => getComputedStyle(document.querySelector(".asisten-pemicu")).transitionDuration,
  );
  await hTenang.click(".asisten-pemicu");
  await hTenang.waitForSelector(".asisten-panel", { timeout: 20_000 });
  await hTenang.waitForTimeout(300);
  const tenang = await hTenang.evaluate(() => {
    const panel = document.querySelector(".asisten-panel");
    const pemicu = document.querySelector(".asisten-pemicu");
    return {
      panel: panel === null ? "(panel tidak ada)" : getComputedStyle(panel).animationName,
      pemicuAdaSaatTerbuka: pemicu !== null,
      panelAda: panel !== null,
      dotAda: panel === null ? false : panel.querySelectorAll(".asisten-titik").length > 0,
    };
  });
  periksa(tenang.panelAda, "panel terbuka pada pemeriksaan gerak minimal");
  console.log("\n[gerak minimal]");
  periksa(tenang.panel === "none", `animasi panel dimatikan (${tenang.panel})`);
  periksa(transisiPemicu === "0s", `transisi pemicu dimatikan (${transisiPemicu})`);
  await konteksTenang.close();
} finally {
  await peramban.close();
}

console.log(`\nRingkasan: ${gagal === 0 ? "SEMUA LULUS ✓" : gagal + " PEMERIKSAAN GAGAL ✗"} · tangkapan layar di ${KELUARAN}`);
if (gagal > 0) process.exitCode = 1;
