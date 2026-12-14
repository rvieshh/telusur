import type { Metadata } from "next";
import { Inter } from "next/font/google";
import type { ReactNode } from "react";

import { SimulationNotice } from "@/components/SimulationNotice";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";

import "./globals.css";

/**
 * Inter dipakai sebagai pengganti "sohne-var" milik Stripe. Alasannya bukan
 * selera: sohne-var berlisensi komersial dan tidak boleh disertakan di produk
 * ini. Inter dipilih karena metriknya paling dekat, gratis, dan punya angka
 * tabular yang dibutuhkan tabel dan grafik.
 */
const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Telusur — Transparansi proyek infrastruktur publik",
  description:
    "Telusur membandingkan progress resmi proyek infrastruktur publik dengan estimasi berbobot dari bukti lapangan warga.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="id" className={inter.variable}>
      <body className="font-sans antialiased">
        <SimulationNotice />
        <SiteHeader />
        <main id="atas">{children}</main>
        <SiteFooter />
      </body>
    </html>
  );
}
