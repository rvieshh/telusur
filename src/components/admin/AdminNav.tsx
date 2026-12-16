"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

import { ThemeToggle } from "@/components/site/ThemeToggle";
import { keluarAction } from "@/app/admin/actions";

export type ItemNav = { href: string; label: string; lencana?: number };

/**
 * Sidebar panel admin.
 *
 * Di layar sempit sidebar-nya jadi laci yang bisa dibuka-tutup; di layar lebar
 * ia tetap terlihat. Penanda halaman aktif memakai aksen lime, sama seperti
 * aksen di situs publik.
 */
export function AdminNav({ item, email }: { item: ItemNav[]; email: string }) {
  const pathname = usePathname();
  const [terbuka, setTerbuka] = useState(false);

  // Pindah halaman menutup lacinya sendiri.
  useEffect(() => {
    setTerbuka(false);
  }, [pathname]);

  return (
    <>
      <div className="admin-topbar">
        <button
          type="button"
          className="admin-laci-tombol"
          onClick={() => setTerbuka((v) => !v)}
          aria-expanded={terbuka}
          aria-controls="admin-sidebar"
        >
          <span aria-hidden="true">☰</span>
          <span className="visually-hidden">{terbuka ? "Tutup menu" : "Buka menu"}</span>
        </button>
        <Link className="admin-topbar-merek" href="/admin">
          Telusur <span>Admin</span>
        </Link>
        <a className="admin-topbar-publik" href="/" target="_blank" rel="noreferrer">
          Lihat situs publik ↗
        </a>
      </div>

      <nav
        id="admin-sidebar"
        className={`admin-sidebar${terbuka ? " is-terbuka" : ""}`}
        aria-label="Navigasi panel admin"
      >
        <p className="admin-sidebar-merek">
          Telusur <span>Admin</span>
        </p>

        <ul className="admin-nav">
          {item.map((satu) => {
            const aktif = satu.href === "/admin" ? pathname === "/admin" : pathname.startsWith(satu.href);
            return (
              <li key={satu.href}>
                <Link href={satu.href} className={aktif ? "is-aktif" : undefined} aria-current={aktif ? "page" : undefined}>
                  <span>{satu.label}</span>
                  {satu.lencana !== undefined && satu.lencana > 0 && (
                    <span className="admin-lencana" aria-label={`${satu.lencana} menunggu`}>
                      {satu.lencana}
                    </span>
                  )}
                </Link>
              </li>
            );
          })}
        </ul>

        <div className="admin-sidebar-kaki">
          <p className="admin-identitas">
            <span>Masuk sebagai</span>
            <strong>{email}</strong>
          </p>
          <div className="admin-sidebar-aksi">
            <ThemeToggle />
            <form action={keluarAction}>
              <button type="submit" className="admin-keluar">
                Keluar
              </button>
            </form>
          </div>
        </div>
      </nav>

      {terbuka && (
        <button
          type="button"
          className="admin-tirai"
          onClick={() => setTerbuka(false)}
          aria-label="Tutup menu"
        />
      )}
    </>
  );
}
