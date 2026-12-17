/**
 * Verifikasi halaman detail proyek: lightbox bukti + bagian ajakan melapor.
 *
 *   BASIS_UJI=https://telusur.hubina.net node scripts/uji-detail-proyek.mjs
 *
 * Memeriksa hal yang bisa gagal: lightbox benar-benar terpusat di viewport,
 * gambar tidak terdistorsi, tombol pindah dan penghitung benar, klik dalam tidak
 * menutup sedangkan Escape dan klik latar menutup, gulir latar terkunci, Asisten
 * disembunyikan, fokus kembali ke tombol galeri, serta susunan dan jarak bagian
 * ajakan melapor pada layar lebar maupun sempit.
 */
import { mkdirSync } from "node:fs";
import { BASIS, muatChromium } from "./uji-alat.mjs";

const CHROME = process.env.CHROME_PATH ?? "/root/.cache/ms-playwright/chromium-1234/chrome-linux64/chrome";
const KELUARAN = "/tmp/review-09-detail";
mkdirSync(KELUARAN, { recursive: true });
const SLUG = process.env.SLUG_UJI ?? "peningkatan-jalan-akses-canggu-shortcut";

const chromium = await muatChromium();
const peramban = await chromium.launch({ executablePath: CHROME, args: ["--no-sandbox"] });
let gagal = 0;
const periksa = (syarat, pesan) => {
  console.log(`  ${syarat ? "✓" : "✗"} ${pesan}`);
  if (!syarat) gagal += 1;
};

const ukurLightbox = (halaman) =>
  halaman.evaluate(() => {
    const dialog = document.querySelector(".bukti-lightbox");
    if (dialog === null) return null;
    const r = dialog.getBoundingClientRect();
    const img = dialog.querySelector(".bukti-lightbox-gambar img");
    const ki = img === null ? null : img.getBoundingClientRect();
    const gaya = img === null ? null : getComputedStyle(img);
    const tutup = dialog.querySelector(".bukti-lightbox-tutup");
    const lompat = [...dialog.querySelectorAll(".bukti-lightbox-lompat")];
    const fakta = [...dialog.querySelectorAll(".bukti-lightbox-fakta div")].map((d) => ({
      label: d.querySelector("dt")?.textContent ?? "",
      nilai: (d.querySelector("dd")?.textContent ?? "").trim(),
    }));
    return {
      pusatX: Math.round(r.left + r.width / 2),
      pusatY: Math.round(r.top + r.height / 2),
      viewportX: Math.round(window.innerWidth / 2),
      viewportY: Math.round(window.innerHeight / 2),
      lebar: Math.round(r.width),
      judul: dialog.querySelector(".bukti-lightbox-judul")?.textContent ?? "",
      proyek: dialog.querySelector(".bukti-lightbox-proyek")?.textContent ?? "",
      objectFit: gaya?.objectFit ?? null,
      rasioTampil: ki === null || ki.height === 0 ? null : Number((ki.width / ki.height).toFixed(3)),
      rasioAsli: img === null || img.naturalHeight === 0 ? null : Number((img.naturalWidth / img.naturalHeight).toFixed(3)),
      tutupLabel: tutup?.getAttribute("aria-label") ?? null,
      adaTombolTutupBawah: dialog.textContent.includes("Tutup") && tutup === null,
      lompat: lompat.map((b) => ({ label: b.getAttribute("aria-label"), nonaktif: b.disabled })),
      penghitung: dialog.querySelector(".bukti-lightbox-penghitung")?.textContent?.trim() ?? null,
      fakta,
      catatan: dialog.querySelector(".bukti-lightbox-catatan")?.textContent?.trim() ?? null,
      latarTerkunci: getComputedStyle(document.body).overflow,
      asistenTersembunyi: (() => {
        const a = document.querySelector(".asisten");
        return a === null ? true : getComputedStyle(a).display === "none";
      })(),
      permukaanGambar: gaya?.backgroundColor ?? null,
    };
  });

try {
  const kombinasi = [
    [1440, "dark"],
    [1024, "dark"],
    [768, "dark"],
    [390, "dark"],
    [1440, "light"],
    [390, "light"],
  ];

  for (const [lebar, tema] of kombinasi) {
    const konteks = await peramban.newContext({ viewport: { width: lebar, height: 900 }, colorScheme: tema });
    const halaman = await konteks.newPage();
    const galatKonsol = [];
    halaman.on("console", (m) => m.type() === "error" && galatKonsol.push(m.text().slice(0, 90)));
    halaman.on("pageerror", (e) => galatKonsol.push(String(e).slice(0, 90)));

    await halaman.goto(`${BASIS}/proyek/${SLUG}`, { waitUntil: "domcontentloaded" });
    await halaman.waitForSelector(".bukti-item", { timeout: 30_000 });
    await halaman.waitForTimeout(900);
    await halaman.locator(".bukti-grid").scrollIntoViewIfNeeded();
    await halaman.waitForTimeout(600);
    await halaman.screenshot({ path: `${KELUARAN}/galeri_${lebar}_${tema}.png` });

    // Bagian ajakan melapor.
    const cta = await halaman.evaluate(() => {
      const bagian = document.querySelector(".proyek-ajakan");
      if (bagian === null) return null;
      const teks = bagian.querySelector(".proyek-ajakan-teks")?.getBoundingClientRect() ?? null;
      const tombol = bagian.querySelector(".proyek-ajakan-tombol");
      const kt = tombol === null ? null : tombol.getBoundingClientRect();
      return {
        judul: bagian.querySelector("h2")?.textContent?.trim() ?? "",
        deskripsi: bagian.querySelector(".proyek-ajakan-teks p")?.textContent?.trim() ?? "",
        syarat: bagian.querySelector(".proyek-ajakan-syarat")?.textContent?.trim() ?? "",
        labelTombol: tombol?.textContent?.trim() ?? "",
        tautan: tombol?.getAttribute("href") ?? null,
        ikon: tombol?.querySelectorAll("svg").length ?? 0,
        latar: getComputedStyle(bagian).backgroundColor,
        jarakAtas: bagian.getBoundingClientRect().top - (bagian.previousElementSibling?.getBoundingClientRect().bottom ?? 0),
        bersebelahan: teks === null || kt === null ? null : kt.left > teks.right - 4,
        bertumpuk: teks === null || kt === null ? null : kt.top >= teks.bottom - 4,
        gapTombolKeTeks: teks === null || kt === null ? null : Math.round(kt.left - teks.right),
      };
    });
    await halaman.locator(".proyek-ajakan").scrollIntoViewIfNeeded();
    await halaman.waitForTimeout(400);
    await halaman.screenshot({ path: `${KELUARAN}/cta_${lebar}_${tema}.png` });

    console.log(`\n[${lebar}px ${tema}]`);
    periksa(cta !== null, "bagian ajakan melapor ada");
    if (cta !== null) {
      periksa(cta.judul === "Mengetahui kondisi proyek ini di lapangan?", `judul: "${cta.judul}"`);
      periksa(cta.deskripsi.startsWith("Bantu masyarakat mendapatkan informasi pembangunan"), "deskripsi sesuai naskah");
      periksa(cta.syarat === "Tanpa akun · Pelaporan anonim · Bukti foto dan lokasi", `syarat: "${cta.syarat}"`);
      periksa(cta.labelTombol.includes("Laporkan kondisi"), `label tombol: "${cta.labelTombol}"`);
      periksa(cta.tautan === `/lapor?proyek=${SLUG}`, `tautan pelaporan benar (${cta.tautan})`);
      periksa(cta.ikon === 2, `dua ikon SVG di tombol (${cta.ikon})`);
      periksa(cta.latar === "rgba(0, 0, 0, 0)", `tanpa kartu/latar (latar=${cta.latar})`);
      if (lebar >= 900) periksa(cta.bersebelahan === true, `teks kiri, tombol kanan (jarak ${cta.gapTombolKeTeks}px)`);
      else periksa(cta.bertumpuk === true, "tersusun bertumpuk di layar sempit");
    }

    // Lightbox bukti.
    await halaman.locator(".bukti-item").first().click();
    await halaman.waitForSelector(".bukti-lightbox[open]", { timeout: 10_000 });
    await halaman.waitForTimeout(1200);
    const lb = await ukurLightbox(halaman);
    await halaman.screenshot({ path: `${KELUARAN}/lightbox_${lebar}_${tema}.png` });

    periksa(lb !== null, "lightbox terbuka");
    if (lb !== null) {
      periksa(Math.abs(lb.pusatX - lb.viewportX) <= 12 && Math.abs(lb.pusatY - lb.viewportY) <= 12, `terpusat di viewport (${lb.pusatX},${lb.pusatY} vs ${lb.viewportX},${lb.viewportY})`);
      periksa(lb.judul === "Bukti kondisi lapangan", `judul lightbox: "${lb.judul}"`);
      periksa(lb.proyek.length > 5, `nama proyek tampil: "${lb.proyek.slice(0, 40)}"`);
      periksa(lb.objectFit === "contain", `gambar memakai object-fit contain (${lb.objectFit})`);
      periksa(lb.rasioAsli === null || lb.rasioTampil === null || Math.abs(lb.rasioTampil - lb.rasioAsli) < 0.05, `rasio gambar tidak terdistorsi (tampil ${lb.rasioTampil} vs asli ${lb.rasioAsli})`);
      periksa(lb.tutupLabel === "Tutup penampil bukti", `label tombol tutup: ${lb.tutupLabel}`);
      periksa(!lb.adaTombolTutupBawah, "tidak ada tombol 'Tutup' di bawah");
      periksa(lb.penghitung !== null && /^\d+ \/ \d+$/.test(lb.penghitung), `penghitung gambar: ${lb.penghitung}`);
      periksa(lb.fakta.length === 4 && lb.fakta.every((f) => f.nilai !== ""), `metadata lengkap: ${lb.fakta.map((f) => f.label).join(", ")}`);
      periksa(lb.latarTerkunci === "hidden", `gulir latar terkunci (overflow=${lb.latarTerkunci})`);
      periksa(lb.asistenTersembunyi, "tombol Asisten disembunyikan saat lightbox terbuka");
      if (lb.lompat.length === 2) {
        periksa(lb.lompat[0]?.nonaktif === true, "arah 'sebelumnya' dinonaktifkan di gambar pertama");
      } else {
        periksa(lb.lompat.length === 0, "tombol pindah disembunyikan (hanya satu gambar)");
      }
      console.log(`  · catatan laporan: ${lb.catatan === null ? "(tidak ada)" : `"${lb.catatan.slice(0, 50)}…"`}`);

      // Klik di dalam tidak menutup.
      await halaman.locator(".bukti-lightbox-panggung").click({ position: { x: 40, y: 40 } });
      await halaman.waitForTimeout(300);
      periksa((await ukurLightbox(halaman)) !== null, "klik di dalam lightbox TIDAK menutupnya");

      // Panah kanan berpindah gambar (bila lebih dari satu).
      if (lb.lompat.length === 2) {
        const sebelum = lb.penghitung;
        await halaman.keyboard.press("ArrowRight");
        await halaman.waitForTimeout(600);
        const sesudah = await ukurLightbox(halaman);
        periksa(sesudah?.penghitung !== sebelum, `panah kanan berpindah gambar (${sebelum} → ${sesudah?.penghitung})`);
        await halaman.keyboard.press("ArrowLeft");
        await halaman.waitForTimeout(400);
      }

      // Escape menutup dan fokus kembali ke tombol galeri.
      await halaman.keyboard.press("Escape");
      await halaman.waitForTimeout(400);
      const pasca = await halaman.evaluate(() => ({
        terbuka: document.querySelector(".bukti-lightbox")?.hasAttribute("open") ?? false,
        fokus: document.activeElement?.className ?? "",
        gulir: getComputedStyle(document.body).overflow,
        asisten: (() => {
          const a = document.querySelector(".asisten");
          return a === null ? "none" : getComputedStyle(a).display;
        })(),
      }));
      periksa(!pasca.terbuka, "Escape menutup lightbox");
      periksa(String(pasca.fokus).includes("bukti-item"), `fokus kembali ke tombol galeri (${pasca.fokus})`);
      periksa(pasca.gulir !== "hidden", "kunci gulir latar dilepas");
      periksa(pasca.asisten !== "none", "tombol Asisten muncul kembali");

      // Klik latar menutup — hanya berlaku bila dialognya lebih kecil dari
      // viewport. Di ponsel lightboxnya memang memenuhi layar, jadi tidak ada
      // latar yang bisa diklik; itu perilaku yang diinginkan, bukan cacat.
      await halaman.locator(".bukti-item").first().click();
      await halaman.waitForSelector(".bukti-lightbox[open]", { timeout: 10_000 });
      await halaman.waitForTimeout(700);
      // Diukur SETELAH dialog terbuka: dialog yang tertutup tidak punya ukuran,
      // sehingga pengukuran sebelumnya selalu menghasilkan false.
      const penuhLayar = await halaman.evaluate(() => {
        const d = document.querySelector(".bukti-lightbox");
        if (d === null) return null;
        const r = d.getBoundingClientRect();
        return r.width >= window.innerWidth - 1 && r.height >= window.innerHeight - 1;
      });
      if (penuhLayar === true) {
        console.log("  · lightbox memenuhi layar: klik latar dilewati (memang tidak ada latar)");
      } else {
        await halaman.mouse.click(8, 8);
        await halaman.waitForTimeout(500);
        periksa((await halaman.evaluate(() => document.querySelector(".bukti-lightbox")?.hasAttribute("open") ?? false)) === false, "klik latar menutup lightbox");
      }
    }

    periksa(galatKonsol.length === 0, `tanpa galat konsol${galatKonsol.length > 0 ? ": " + galatKonsol[0] : ""}`);
    await konteks.close();
  }

  // Formulir pelaporan benar-benar memilih proyek ini.
  const konteks = await peramban.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: "dark" });
  const halaman = await konteks.newPage();
  await halaman.goto(`${BASIS}/lapor?proyek=${SLUG}`, { waitUntil: "domcontentloaded" });
  await halaman.waitForTimeout(1800);
  const lapor = await halaman.evaluate(() => {
    const kartu = document.querySelector(".lapor-proyek-terpilih");
    return {
      adaKartu: kartu !== null,
      nama: kartu?.querySelector(".lapor-proyek-nama")?.textContent?.trim() ?? "",
      masihAdaPemilih: document.querySelector(".lapor-cari") !== null,
    };
  });
  console.log("\n[formulir pelaporan]");
  periksa(lapor.adaKartu, "formulir menampilkan kartu proyek yang sudah terpilih");
  periksa(lapor.nama === "Peningkatan Jalan Akses Canggu Shortcut", `nama proyek terpilih: "${lapor.nama}"`);
  periksa(!lapor.masihAdaPemilih, "pemilih proyek digantikan kartu terpilih (tidak diminta memilih ulang)");
  await halaman.screenshot({ path: `${KELUARAN}/lapor_terpilih.png` });
  await konteks.close();
} finally {
  await peramban.close();
}

console.log(`\nRingkasan: ${gagal === 0 ? "SEMUA LULUS ✓" : gagal + " PEMERIKSAAN GAGAL ✗"} · tangkapan layar di ${KELUARAN}`);
if (gagal > 0) process.exitCode = 1;
