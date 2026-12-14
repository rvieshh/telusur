import type { ReactNode } from "react";

/**
 * Header aplikasi.
 *
 * Aturan yang dipakai: logo menempel di kiri, aksi menempel di kanan, dan
 * tautannya hanya menunjuk ke bagian yang benar-benar ada di halaman ini —
 * tidak ada tautan kosong.
 *
 * Tombol di kanan sengaja berbeda dari aksi utama di hero ("Jelajahi peta").
 * Dua tombol dengan fungsi sama di satu layar membuat keduanya jadi tidak
 * berarti, jadi yang ini menuntun ke penjelasan cara kerja.
 */
export function SiteHeader() {
  return (
    <header className="site-header">
      <div className="shell site-header-inner">
        <a href="#atas" className="brand">
          <LogoMark />
          <span className="brand-name">Telusur</span>
        </a>

        <nav aria-label="Navigasi utama" className="site-nav">
          <NavLink href="#peta">Peta</NavLink>
          <NavLink href="#ringkasan">Ringkasan</NavLink>
          <NavLink href="#cara-kerja">Cara kerja</NavLink>
        </nav>

        {/*
          Tombol di kanan memakai aksi utama produk ("Jelajahi peta"), bukan
          label tombol sekunder di hero. Sebelumnya keduanya bertuliskan "Cara
          Telusur bekerja", sehingga satu halaman menampilkan dua tombol dengan
          nama sama untuk hal yang sama.
        */}
        <a href="#peta" className="btn-primary btn-compact">
          Jelajahi peta
        </a>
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

/** Tanda pengenal: salib koordinat di dalam bidang, digambar sebagai jalur SVG. */
function LogoMark() {
  return (
    <span className="brand-mark" aria-hidden="true">
      <svg viewBox="0 0 24 24" className="h-4 w-4">
        <circle cx="12" cy="12" r="7.5" fill="none" stroke="#ffffff" strokeWidth="1.6" />
        <circle cx="12" cy="12" r="2.2" fill="#ffffff" />
        <line x1="12" y1="1.5" x2="12" y2="5" stroke="#ffffff" strokeWidth="1.6" strokeLinecap="round" />
        <line x1="12" y1="19" x2="12" y2="22.5" stroke="#ffffff" strokeWidth="1.6" strokeLinecap="round" />
        <line x1="1.5" y1="12" x2="5" y2="12" stroke="#ffffff" strokeWidth="1.6" strokeLinecap="round" />
        <line x1="19" y1="12" x2="22.5" y2="12" stroke="#ffffff" strokeWidth="1.6" strokeLinecap="round" />
      </svg>
    </span>
  );
}
