import type { Metadata } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import type { ReactNode } from "react";

import { AnnouncementBar } from "@/components/site/AnnouncementBar";
import { SiteHeader } from "@/components/site/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { ThemeProvider, themeInitScript } from "@/theme/ThemeProvider";

import "./globals.css";

/*
 * Plus Jakarta Sans dipakai untuk judul dan teks badan sekaligus.
 *
 * DESIGN.md meminta Gordita untuk judul dan Plus Jakarta Sans untuk badan.
 * Gordita adalah font komersial dari TypeType yang tidak boleh disertakan di
 * produk ini, jadi judul memakai Plus Jakarta Sans bobot 800. Efeknya seluruh
 * antarmuka memakai satu keluarga huruf dengan dua peran bobot — sejalan
 * dengan semangat dokumen yang memasangkan judul geometris dengan badan humanis.
 */
const jakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-jakarta",
  weight: ["400", "500", "600", "700", "800"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "Telusur — Transparansi proyek infrastruktur publik",
  description:
    "Telusur membandingkan progress resmi proyek infrastruktur publik dengan estimasi berbobot dari bukti lapangan warga.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    /*
     * `data-theme` ditulis di sini sebagai nilai awal, lalu ditimpa oleh skrip
     * di bawah SEBELUM halaman dicat. `suppressHydrationWarning` diperlukan
     * karena skrip itu mengubah atribut <html> sebelum React mengambil alih —
     * tanpa itu React melaporkan ketidakcocokan hidrasi untuk perubahan yang
     * memang disengaja.
     */
    <html lang="id" className={jakarta.variable} data-theme="dark" suppressHydrationWarning>
      <head>
        {/* Skrip anti-kedip: memasang tema tersimpan sebelum cat pertama. */}
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body className="font-sans antialiased">
        <ThemeProvider>
          <SiteHeader />
          {/*
            Bar pemberitahuan berada tepat DI BAWAH header, sesuai referensi.
            Sebelumnya bar ini berada di atas header sebagai pita abu-abu; isinya
            tetap sama, bobot visualnya yang berbeda.
          */}
          <AnnouncementBar />
          <main id="atas">{children}</main>
          <SiteFooter />
        </ThemeProvider>
      </body>
    </html>
  );
}
