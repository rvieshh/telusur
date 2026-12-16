import type { ReactNode } from "react";

import { AnnouncementBar } from "@/components/site/AnnouncementBar";
import { SiteFooter } from "@/components/site/SiteFooter";
import { SiteHeader } from "@/components/site/SiteHeader";
import { AsistenTelusur } from "@/components/site/AsistenTelusur";

/**
 * Shell halaman publik.
 *
 * Halaman publik dan panel admin memakai tata letak yang berbeda, tetapi
 * keduanya berbagi tema, tipografi, dan token warna yang sama: tema disediakan
 * akar aplikasi, dan kelompok rute ini yang menambahkan header, bar
 * pemberitahuan, serta footer publik.
 *
 * ⛔ Grup rute TIDAK mengubah alamat: `/`, `/proyek/...`, dan `/lapor` tetap
 * seperti sebelumnya.
 */
export default function PublicLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <SiteHeader />
      <AnnouncementBar />
      <main id="atas">{children}</main>
      <SiteFooter />
      {/* Asisten hanya ada di halaman publik, tidak di panel admin. */}
      <AsistenTelusur />
    </>
  );
}
