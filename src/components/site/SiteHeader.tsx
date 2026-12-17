"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";

import { GlobalSearch } from "@/components/search/GlobalSearch";
import { bukaLapisan } from "@/components/ui/overlayHistory";

/**
 * Header aplikasi.
 *
 * Susunannya tiga kelompok, bukan satu deret kendali yang berdesakan:
 *
 *   [ merek ] .................. [ pencarian · tema · menu ]
 *
 * Merek tidak menyusut, dan kelompok kanan memakai `margin-inline-start: auto`
 * sehingga selalu menempel tepi kanan tanpa posisi absolut. Tombol menu selalu
 * anak TERAKHIR kelompok itu, jadi dialah yang paling kanan di semua ukuran.
 *
 * Komposisinya berubah menurut ruang, bukan sekadar mengecil:
 *  - Lebar: merek, pencarian berlabel, navigasi berbaris, aksi utama.
 *  - Menengah: merek tetap kiri; navigasi ke menu, pencarian menyusut, aksi
 *    utama ikut ke menu.
 *  - Sempit: satu baris; merek kiri, lalu pencarian ikon dan menu.
 *
 * Pengalih tema TIDAK ada di sini: satu tempat saja, di footer.
 *
 * Tinggi header dan bar pemberitahuan juga DIUKUR di sini lalu ditulis ke
 * variabel CSS. Di ponsel bar pemberitahuannya bisa dua sampai tiga baris, jadi
 * angka tetap (dulu 100px) akan salah: jangkar jadi tertutup header, dan
 * potongan lengket berhenti di tempat yang keliru.
 */
/*
 * ⛔ Bagian ini HANYA ada di beranda, jadi tautannya wajib berbentuk "/#bagian",
 * bukan "#bagian". Header dipasang di semua halaman: dengan fragmen lokal,
 * tautan ini mati di halaman lapor, detail proyek, /proyek, dan /metodologi —
 * diklik pun tidak terjadi apa pun.
 */
const NAV_ITEMS: { href: string; label: string }[] = [
  { href: "/#peta", label: "Peta Proyek" },
  { href: "/#ringkasan", label: "Ringkasan" },
  { href: "/#cara-kerja", label: "Cara Kerja" },
  { href: "/proyek", label: "Jelajahi Proyek" },
  { href: "/metodologi", label: "Metodologi" },
];

export function SiteHeader() {
  const [isMenuOpen, setMenuOpen] = useState(false);
  const tombolMenu = useRef<HTMLButtonElement | null>(null);
  const panelMenu = useRef<HTMLElement | null>(null);

  const tutupMenu = useCallback((kembalikanFokus = false) => {
    setMenuOpen(false);
    if (kembalikanFokus) {
      tombolMenu.current?.focus();
    }
  }, []);

  useEffect(() => {
    const akar = document.documentElement;
    /*
     * Yang diukur BARIS header, bukan wadah `<header>`-nya.
     *
     * Dua sebab. Pertama, wadah itu juga memuat panel menu yang sedang
     * terbuka, jadi tingginya bisa ratusan piksel — menuliskan angka itu
     * kembali ke `--header-height` membuat baris header melompat. Kedua,
     * tinggi baris ditentukan oleh variabel yang sedang diukur ini, jadi
     * mengukur wadahnya menutup lingkarannya: menulis hasil ukur memicu
     * pengukuran berikutnya, dan tata letak bergetar.
     */
    const baris = document.querySelector<HTMLElement>(".site-header-inner");
    const bar = document.querySelector<HTMLElement>(".announcement");
    if (baris === null || bar === null) {
      return;
    }
    let terakhir = "";
    function ukur() {
      const h = Math.round(baris!.getBoundingClientRect().height);
      const a = Math.round(bar!.getBoundingClientRect().height);
      const kunci = `${h}/${a}`;
      if (kunci === terakhir) {
        return;
      }
      terakhir = kunci;
      akar.style.setProperty("--header-height", `${h}px`);
      akar.style.setProperty("--announcement-height", `${a}px`);
      akar.style.setProperty("--sticky-offset", `calc(${h}px + ${a}px + var(--sticky-breathing))`);
      akar.style.setProperty("--floating-top", `${h + a + 12}px`);
    }
    ukur();
    const pengamat = new ResizeObserver(ukur);
    pengamat.observe(baris);
    pengamat.observe(bar);
    window.addEventListener("resize", ukur);
    return () => {
      pengamat.disconnect();
      window.removeEventListener("resize", ukur);
    };
  }, []);

  /* Menu ponsel juga lapisan penghalang: tombol Back menutupnya lebih dulu.
     Kalau palet pencarian sudah menyisipkan entri riwayat, entri itu dipakai
     ulang — bukan ditambah — supaya tidak ada entri yatim yang harus ditekan
     Back berkali-kali untuk melewatinya. */
  useEffect(() => {
    if (!isMenuOpen) {
      return;
    }
    return bukaLapisan(() => setMenuOpen(false));
  }, [isMenuOpen]);

  /* Menu ditutup oleh: Escape, klik di luar header, palet pencarian yang
     dibuka, dan perpindahan ke tata letak lebar (navigasi berbaris kembali). */
  useEffect(() => {
    if (!isMenuOpen) {
      return;
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        tutupMenu(true);
      }
    }
    function onPointerDown(event: PointerEvent) {
      const target = event.target as HTMLElement;
      if (target.closest(".site-header") === null) {
        setMenuOpen(false);
      }
    }
    function onCariDibuka() {
      setMenuOpen(false);
    }
    const lebar = window.matchMedia("(min-width: 1025px)");
    function onLebar(event: MediaQueryListEvent) {
      if (event.matches) {
        setMenuOpen(false);
      }
    }
    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("telusur:pencarian-dibuka", onCariDibuka);
    lebar.addEventListener("change", onLebar);
    /* Fokus pindah ke tautan pertama panel. Tanpa ini, papan tombol tetap di
       tombol menu dan Tab berikutnya melompati isi menu. */
    panelMenu.current?.querySelector<HTMLElement>("a, button")?.focus();
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("telusur:pencarian-dibuka", onCariDibuka);
      lebar.removeEventListener("change", onLebar);
    };
  }, [isMenuOpen, tutupMenu]);

  return (
    /* `data-sticky-overlay` menandai area yang selalu menempel di atas layar.
       Dipakai komponen mengambang untuk tahu batas atas yang tidak boleh
       ditutupi — jadi komponennya tidak perlu tahu tinggi header. */
    <header className="site-header" data-sticky-overlay>
      <div className="shell site-header-inner">
        <Link href="/" className="brand brand-group" aria-label="Telusur, ke beranda">
          <LogoMark />
          <span className="brand-name">Telusur</span>
        </Link>

        <div className="header-actions">
          {/* Pemicu pencarian: di layar lebar berbentuk kolom kecil berisi
              pintasan, di layar sempit menyusut jadi ikon saja. */}
          <GlobalSearch />

          <nav aria-label="Navigasi utama" className="site-nav">
            {NAV_ITEMS.map((item) => (
              <NavLink key={item.href} href={item.href}>
                {item.label}
              </NavLink>
            ))}
          </nav>

          <Link href="/#peta" className="btn btn-primary header-cta">
            Jelajahi Peta
          </Link>

          {/* Anak terakhir kelompok kanan: dialah yang paling kanan. */}
          <button
            ref={tombolMenu}
            type="button"
            className="icon-button menu-toggle"
            aria-expanded={isMenuOpen}
            aria-controls="menu-utama"
            aria-label={isMenuOpen ? "Tutup menu navigasi" : "Buka menu navigasi"}
            onClick={() => (isMenuOpen ? tutupMenu() : setMenuOpen(true))}
          >
            <span className="menu-bars" aria-hidden="true">
              <span />
              <span />
              <span />
            </span>
          </button>
        </div>
      </div>

      {isMenuOpen && (
        <nav
          id="menu-utama"
          ref={panelMenu}
          className="mobile-menu"
          aria-label="Navigasi utama (layar sempit)"
        >
          {NAV_ITEMS.map((item) => (
            <a
              key={item.href}
              href={item.href}
              className="mobile-menu-link"
              onClick={() => setMenuOpen(false)}
            >
              {item.label}
            </a>
          ))}
          <Link href="/#peta" className="btn btn-primary mobile-menu-cta" onClick={() => setMenuOpen(false)}>
            Jelajahi Peta
          </Link>
        </nav>
      )}
    </header>
  );
}

function NavLink({ href, children }: { href: string; children: ReactNode }) {
  // <Link> milik next/link, bukan <a>: Next menolak elemen <a> untuk navigasi ke
  // rute internal (aturan no-html-link-for-pages) dan memakainya membuat
  // perpindahan halaman menjadi navigasi sisi klien.
  return (
    <Link href={href} className="nav-link">
      {children}
    </Link>
  );
}

/**
 * Tanda pengenal: salib koordinat di dalam bidang.
 *
 * Digambar sebagai jalur SVG di dalam kotak beraksen, bukan logo pihak lain —
 * bentuknya mengacu pada penanda lokasi, bukan pada merek mana pun. Dipakai
 * header dan footer, jadi diekspor.
 */
export function LogoMark() {
  return (
    <span className="brand-mark" aria-hidden="true">
      <svg viewBox="0 0 24 24" width="16" height="16">
        <circle cx="12" cy="12" r="6.2" fill="none" stroke="currentColor" strokeWidth="1.8" />
        <circle cx="12" cy="12" r="1.9" fill="currentColor" />
        <line x1="12" y1="2.5" x2="12" y2="5.4" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
        <line x1="12" y1="18.6" x2="12" y2="21.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
        <line x1="2.5" y1="12" x2="5.4" y2="12" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
        <line x1="18.6" y1="12" x2="21.5" y2="12" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      </svg>
    </span>
  );
}
