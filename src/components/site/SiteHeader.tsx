"use client";

import { useEffect, useState } from "react";
import type { ReactNode } from "react";

import { GlobalSearch } from "@/components/search/GlobalSearch";
import { ThemeToggle } from "@/components/site/ThemeToggle";

/**
 * Header aplikasi.
 *
 * Susunannya mengikuti pola yang sama dengan referensi: merek menempel kiri,
 * lalu satu ruang kosong yang lentur, lalu seluruh kendali berkumpul di kanan
 * dengan jarak rapat — pemicu pencarian, tautan navigasi, pengalih tema, dan
 * satu aksi utama beraksen. Tingginya 58px, tanpa bayangan dan tanpa latar
 * mengambang.
 *
 * Di layar sempit tautan navigasi tidak muat berbaris, jadi ia pindah ke menu
 * yang dibuka tombol khusus. Aksi utama ikut ke dalam menu: di header ponsel
 * yang tersisa hanya merek, pencarian, tema, dan tombol menu — bukan lima
 * kendali berdesakan.
 */
const NAV_ITEMS: { href: string; label: string }[] = [
  { href: "#peta", label: "Peta Proyek" },
  { href: "#ringkasan", label: "Ringkasan" },
  { href: "#cara-kerja", label: "Cara Kerja" },
  { href: "#metodologi", label: "Metodologi" },
];

export function SiteHeader() {
  const [isMenuOpen, setMenuOpen] = useState(false);

  // Menu ponsel ditutup oleh Escape dan oleh klik di luar header.
  useEffect(() => {
    if (!isMenuOpen) {
      return;
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setMenuOpen(false);
      }
    }
    function handlePointerDown(event: PointerEvent) {
      const target = event.target as HTMLElement;
      if (!target.closest(".site-header")) {
        setMenuOpen(false);
      }
    }
    document.addEventListener("keydown", handleKeyDown);
    document.addEventListener("pointerdown", handlePointerDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.removeEventListener("pointerdown", handlePointerDown);
    };
  }, [isMenuOpen]);

  return (
    /* `data-sticky-overlay` menandai area yang selalu menempel di atas layar.
       Dipakai komponen mengambang untuk tahu batas atas yang tidak boleh
       ditutupi — jadi komponennya tidak perlu tahu tinggi header. */
    <header className="site-header" data-sticky-overlay>
      <div className="shell site-header-inner">
        <a href="#atas" className="brand" aria-label="Telusur, ke atas halaman">
          <LogoMark />
          <span className="brand-name">Telusur</span>
        </a>

        <div className="header-controls">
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

          <ThemeToggle />

          <a href="#peta" className="btn btn-primary header-cta">
            Jelajahi Peta
          </a>

          <button
            type="button"
            className="icon-button menu-toggle"
            aria-expanded={isMenuOpen}
            aria-controls="menu-utama"
            aria-label={isMenuOpen ? "Tutup menu navigasi" : "Buka menu navigasi"}
            onClick={() => setMenuOpen((current) => !current)}
          >
            {isMenuOpen ? <CloseIcon /> : <MenuIcon />}
          </button>
        </div>
      </div>

      {isMenuOpen && (
        <nav id="menu-utama" className="mobile-menu" aria-label="Navigasi utama (layar sempit)">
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
          <a href="#peta" className="btn btn-primary mobile-menu-cta" onClick={() => setMenuOpen(false)}>
            Jelajahi Peta
          </a>
        </nav>
      )}
    </header>
  );
}

function NavLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a href={href} className="nav-link">
      {children}
    </a>
  );
}

function MenuIcon() {
  return (
    <svg viewBox="0 0 20 20" aria-hidden="true">
      <path d="M3.5 6h13M3.5 10h13M3.5 14h13" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
    </svg>
  );
}

function CloseIcon() {
  return (
    <svg viewBox="0 0 20 20" aria-hidden="true">
      <path d="M5.5 5.5l9 9M14.5 5.5l-9 9" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
    </svg>
  );
}

/**
 * Tanda pengenal: salib koordinat di dalam bidang.
 *
 * Digambar sebagai jalur SVG di dalam kotak beraksen, bukan logo pihak lain —
 * bentuknya mengacu pada penanda lokasi, bukan pada merek mana pun.
 */
function LogoMark() {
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
