import type { ReactNode } from "react";

/**
 * Header aplikasi.
 *
 * Ritmenya mengikuti referensi: tinggi 56px, padding horizontal 32px, latar
 * hampir hitam, dan satu garis bawah tipis sebagai pemisah. Ini bukan navbar
 * pemasaran — tidak ada tinggi berlebih dan tidak ada bayangan.
 *
 * Setiap tautan menunjuk ke bagian yang benar-benar ada di halaman. Pencarian
 * proyek sengaja tidak dipasang di header: pencarian sudah ada di panel
 * penjelajah proyek, dan menaruh satu lagi di sini berarti dua kotak pencarian
 * untuk daftar yang sama — membingungkan tanpa menambah kemampuan apa pun.
 */
export function SiteHeader() {
  return (
    <header className="site-header">
      <div className="shell site-header-inner">
        <a href="#atas" className="brand" aria-label="Telusur, ke atas halaman">
          <LogoMark />
          <span className="brand-name">Telusur</span>
        </a>

        <nav aria-label="Navigasi utama" className="site-nav">
          <NavLink href="#peta">Peta Proyek</NavLink>
          <NavLink href="#ringkasan">Ringkasan</NavLink>
          <NavLink href="#cara-kerja">Cara Kerja</NavLink>
          <NavLink href="#metodologi">Metodologi</NavLink>
          <a href="#peta" className="btn btn-primary">
            Jelajahi Peta
          </a>
        </nav>
      </div>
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
