import type { Metadata } from "next";
import localFont from "next/font/local";
import type { ReactNode } from "react";

import { ThemeProvider, themeInitScript } from "@/theme/ThemeProvider";

import "./globals.css";

/*
 * Plus Jakarta Sans dipakai untuk judul dan teks badan sekaligus.
 *
 * ⛔ Berkasnya HOSTING SENDIRI di `src/fonts/`, bukan `next/font/google`.
 * Versi sebelumnya mengunduh font dari Google SETIAP build; kalau jaringannya
 * gagal, build mati dengan `Cannot read properties of null (reading '1')` di
 * next-font-loader — pernah terjadi dan memaksa build diulang. Berkas lokal
 * menghilangkan ketergantungan itu sepenuhnya tanpa mengubah tampilannya:
 * nama variabelnya tetap `--font-jakarta`, jadi seluruh token di globals.css
 * tidak perlu disentuh. Lisensi Plus Jakarta Sans (SIL Open Font License 1.1)
 * ikut disimpan di `src/fonts/OFL.txt`.
 *
 * DESIGN.md meminta Gordita untuk judul, tetapi Gordita adalah font komersial
 * dari TypeType yang tidak boleh disertakan di produk ini.
 */
const jakarta = localFont({
  src: [
    { path: "../fonts/plus-jakarta-sans-400.woff2", weight: "400", style: "normal" },
    { path: "../fonts/plus-jakarta-sans-500.woff2", weight: "500", style: "normal" },
    { path: "../fonts/plus-jakarta-sans-600.woff2", weight: "600", style: "normal" },
    { path: "../fonts/plus-jakarta-sans-700.woff2", weight: "700", style: "normal" },
    { path: "../fonts/plus-jakarta-sans-800.woff2", weight: "800", style: "normal" },
  ],
  variable: "--font-jakarta",
  display: "swap",
  fallback: ["-apple-system", "BlinkMacSystemFont", "Segoe UI", "sans-serif"],
});

export const metadata: Metadata = {
  title: "Telusur — Transparansi proyek infrastruktur publik",
  description:
    "Telusur membandingkan progress resmi proyek infrastruktur publik dengan estimasi berbobot dari bukti lapangan warga.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    /*
     * Akar hanya menyediakan dokumen, tema, dan tipografi. Header/footer publik
     * ada di kelompok rute `(publik)`, dan panel admin punya shellnya sendiri —
     * jadi keduanya tidak saling membungkus.
     *
     * `data-theme` TIDAK ditulis di sini, dan itu disengaja: satu-satunya
     * penentu tema awal adalah skrip pra-cat di bawah. Kalau React ikut
     * menuliskannya, React akan menimpanya dengan nilai tebakannya setelah
     * halaman tercetak — persis penyebab kedipan tema yang sebelumnya terjadi.
     *
     * `suppressHydrationWarning` tetap diperlukan karena skrip itu menulis
     * atribut dan `style` pada <html> sebelum React mengambil alih.
     */
    <html lang="id" className={jakarta.variable} suppressHydrationWarning>
      <head>
        {/* Skrip anti-kedip: memasang tema tersimpan sebelum cat pertama. */}
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body className="font-sans antialiased">
        <ThemeProvider>{children}</ThemeProvider>
      </body>
    </html>
  );
}
