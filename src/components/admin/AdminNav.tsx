"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import { ThemeToggle } from "@/components/site/ThemeToggle";
import { LogoMark } from "@/components/site/SiteHeader";
import {
  IkonKeluar,
  IkonLaporan,
  IkonMenu,
  IkonPanahKanan,
  IkonProyek,
  IkonRingkasan,
  IkonRiwayat,
  IkonSisi,
} from "@/components/ui/Ikon";
import { keluarAction } from "@/app/admin/actions";

export type ItemNav = { href: string; label: string; lencana?: number };

/**
 * Ikon tiap butir navigasi dipetakan di sini, BUKAN dikirim dari layout.
 *
 * Layout adalah komponen server; komponen (fungsi) tidak bisa menyeberangi
 * batas server ke klien. Memetakan dari href di sisi klien membuat kontrak
 * layout tetap sederhana: cukup href, label, dan lencana.
 */
const IKON: Record<string, (sifat: { ukuran?: number }) => React.ReactElement> = {
  "/admin": IkonRingkasan,
  "/admin/proyek": IkonProyek,
  "/admin/laporan": IkonLaporan,
  "/admin/aktivitas": IkonRiwayat,
};

/** Dua huruf awal dari alamat surel, untuk avatar. */
function inisial(email: string): string {
  const nama = email.split("@")[0] ?? "";
  const bersih = nama.replace(/[^a-zA-Z0-9]/g, "");
  return (bersih.slice(0, 2) || "AD").toUpperCase();
}

/**
 * Shell panel admin: sidebar, topbar, dan menu akun.
 *
 * Yang sengaja TIDAK berubah: keluar tetap lewat aksi server `keluarAction`
 * (form + token CSRF yang sudah ada), pengalih tema tetap komponen yang sama,
 * dan pemeriksaan otorisasi tetap di layout server — menyembunyikan tautan di
 * peramban tidak pernah dianggap otorisasi.
 */
export function AdminNav({ item, email }: { item: ItemNav[]; email: string }) {
  const pathname = usePathname();
  const [laci, setLaci] = useState(false);
  const [ciut, setCiut] = useState(false);
  const [menuAkun, setMenuAkun] = useState(false);
  const akunRef = useRef<HTMLDivElement | null>(null);

  // Pindah halaman menutup laci dan menu akun.
  useEffect(() => {
    setLaci(false);
    setMenuAkun(false);
  }, [pathname]);

  // Klik di luar dan Escape menutup menu akun.
  useEffect(() => {
    if (!menuAkun) return;
    function diLuar(kejadian: MouseEvent) {
      if (akunRef.current !== null && !akunRef.current.contains(kejadian.target as Node)) setMenuAkun(false);
    }
    function tombol(kejadian: KeyboardEvent) {
      if (kejadian.key === "Escape") setMenuAkun(false);
    }
    document.addEventListener("mousedown", diLuar);
    document.addEventListener("keydown", tombol);
    return () => {
      document.removeEventListener("mousedown", diLuar);
      document.removeEventListener("keydown", tombol);
    };
  }, [menuAkun]);

  /** Butir navigasi yang cocok dengan halaman sekarang. */
  const aktifUntuk = (href: string) => (href === "/admin" ? pathname === "/admin" : pathname.startsWith(href));
  const aktif = item.find((satu) => aktifUntuk(satu.href)) ?? item[0];

  return (
    <>
      <header className="admin-topbar">
        <button
          type="button"
          className="admin-topbar-tombol admin-topbar-laci"
          onClick={() => setLaci((v) => !v)}
          aria-expanded={laci}
          aria-controls="admin-sidebar"
        >
          <span aria-hidden="true">
            <IkonMenu />
          </span>
          <span className="visually-hidden">{laci ? "Tutup menu" : "Buka menu"}</span>
        </button>

        <button
          type="button"
          className="admin-topbar-tombol admin-topbar-ciut"
          onClick={() => setCiut((v) => !v)}
          aria-pressed={ciut}
          title={ciut ? "Lebarkan sisi" : "Sempitkan sisi"}
        >
          <span aria-hidden="true">
            <IkonSisi />
          </span>
          <span className="visually-hidden">{ciut ? "Lebarkan sisi" : "Sempitkan sisi"}</span>
        </button>

        <nav className="admin-remah" aria-label="Remah navigasi">
          <Link href="/admin">Panel</Link>
          <span aria-hidden="true">/</span>
          <span aria-current="page">{aktif?.label ?? "Ringkasan"}</span>
        </nav>
      </header>

      <nav
        id="admin-sidebar"
        className={`admin-sidebar${laci ? " is-terbuka" : ""}${ciut ? " is-ciut" : ""}`}
        aria-label="Navigasi panel admin"
      >
        <div className="admin-merek">
          <Link href="/admin" className="admin-merek-taut" aria-label="Telusur Admin, ke Ringkasan">
            <span className="admin-merek-logo" aria-hidden="true">
              <LogoMark />
            </span>
            <span className="admin-merek-teks">
              <span className="admin-merek-nama">Telusur</span>
              <span className="admin-merek-ruang">Ruang kerja admin</span>
            </span>
          </Link>
        </div>

        <ul className="admin-nav">
          {item.map((satu) => {
            const Ikon = IKON[satu.href] ?? IkonRingkasan;
            const iniAktif = aktifUntuk(satu.href);
            return (
              <li key={satu.href}>
                <Link
                  href={satu.href}
                  className={iniAktif ? "is-aktif" : undefined}
                  aria-current={iniAktif ? "page" : undefined}
                  title={ciut ? satu.label : undefined}
                >
                  <span className="admin-nav-ikon" aria-hidden="true">
                    <Ikon />
                  </span>
                  <span className="admin-nav-label">{satu.label}</span>
                  {satu.lencana !== undefined && satu.lencana > 0 && (
                    <span className="admin-lencana" aria-label={`${satu.lencana} laporan menunggu tinjauan`}>
                      {satu.lencana}
                    </span>
                  )}
                </Link>
              </li>
            );
          })}
        </ul>

        <div className="admin-sidebar-kaki">
          <Link className="admin-publik" href="/" target="_blank" rel="noreferrer" title={ciut ? "Lihat situs publik" : undefined}>
            <span className="admin-nav-label">Lihat situs publik</span>
            <span className="admin-publik-panah" aria-hidden="true">
              <IkonPanahKanan ukuran={14} />
            </span>
          </Link>

          <div className="admin-akun" ref={akunRef}>
            <button
              type="button"
              className="admin-akun-tombol"
              onClick={() => setMenuAkun((v) => !v)}
              aria-expanded={menuAkun}
              aria-haspopup="menu"
            >
              <span className="admin-avatar" aria-hidden="true">
                {inisial(email)}
              </span>
              <span className="admin-akun-teks">
                <span className="admin-akun-nama">Administrator</span>
                <span className="admin-akun-email" title={email}>
                  {email}
                </span>
              </span>
            </button>

            {menuAkun && (
              <div className="admin-akun-menu" role="menu">
                <p className="admin-akun-kepala">
                  <span>Masuk sebagai</span>
                  <strong>{email}</strong>
                </p>
                <div className="admin-akun-tema">
                  <span>Tema tampilan</span>
                  <ThemeToggle />
                </div>
                <form action={keluarAction}>
                  <button type="submit" className="admin-akun-keluar" role="menuitem">
                    <span aria-hidden="true">
                      <IkonKeluar />
                    </span>
                    Keluar
                  </button>
                </form>
              </div>
            )}
          </div>
        </div>
      </nav>

      {laci && <button type="button" className="admin-tirai" onClick={() => setLaci(false)} aria-label="Tutup menu" />}
    </>
  );
}
