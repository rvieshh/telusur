"use client";

import { useEffect, useState } from "react";

import { useTheme } from "@/theme/ThemeProvider";

/**
 * Tombol tema dua keadaan.
 *
 * Menggantikan daftar pilihan tiga mode yang lama. Sekarang tidak ada daftar
 * dan tidak ada langkah perantara: satu tekan langsung membalik tema. Dua
 * keadaan ini cukup karena "mengikuti sistem" bukan pilihan yang dipilih
 * pengguna, melainkan perilaku bawaan sebelum ia memilih — dan perilaku itu
 * kembali sendiri begitu pilihan tersimpan dihapus (lihat ThemeProvider).
 *
 * Perhatiannya pada dua hal:
 *  - yang dibalik adalah tema yang SEDANG TAMPIL, bukan tema yang tersimpan.
 *    Kalau pengunjung masih mengikuti sistem yang gelap, menekan tombol harus
 *    menghasilkan terang walaupun simpanannya masih kosong.
 *  - keadaannya diumumkan lewat `role="switch"` dan `aria-checked`, jadi
 *    pembaca layar menyebut "aktif"/"tidak aktif", bukan sekadar "tombol".
 *
 * Markah yang dirender TIDAK bergantung tema, dan itu disengaja. Tampilan
 * tombolnya diatur CSS dari atribut `data-theme` di <html> — yang sudah benar
 * sebelum cat pertama — sehingga tombolnya langsung berada di posisi yang benar
 * dan tidak pernah beranimasi dari posisi yang salah saat halaman dimuat.
 * Nilai `aria-checked` baru disinkronkan setelah aplikasi hidup, karena HTML
 * pertama harus sama antara server dan browser; ARIA tidak terlihat sehingga
 * pembetulannya tidak pernah berkedip.
 */
export function ThemeToggle() {
  const { resolvedTheme, toggleTheme } = useTheme();
  const isDark = resolvedTheme === "dark";

  /* Sebelum aplikasi hidup, HTML pertama memakai nilai bawaan (gelap) supaya
     sama dengan yang dirender server. Setelah itu nilainya dibetulkan. */
  const [sudahSiap, setSudahSiap] = useState(false);
  useEffect(() => setSudahSiap(true), []);
  const keadaanTerbaca = sudahSiap ? isDark : true;

  return (
    <button
      type="button"
      role="switch"
      aria-checked={keadaanTerbaca}
      aria-label={
        keadaanTerbaca
          ? "Tema gelap aktif. Ganti ke tema terang."
          : "Tema terang aktif. Ganti ke tema gelap."
      }
      title={keadaanTerbaca ? "Ganti ke tema terang" : "Ganti ke tema gelap"}
      className="theme-toggle"
      onClick={toggleTheme}
      onKeyDown={(event) => {
        // Tombol panah kiri/kanan juga membalik tema, seperti sakelar pada umumnya.
        if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
          event.preventDefault();
          toggleTheme();
        }
      }}
    >
      {/* Seluruh isinya hiasan: nama dan keadaan tombol sudah diumumkan lewat
          atribut aria di atas, jadi pembaca layar tidak perlu membacanya dua kali. */}
      <span className="theme-toggle-track" aria-hidden="true">
        <span className="theme-toggle-icon theme-toggle-sun">
          <SunIcon />
        </span>
        <span className="theme-toggle-icon theme-toggle-moon">
          <MoonIcon />
        </span>
        <span className="theme-toggle-thumb" />
      </span>
    </button>
  );
}

function SunIcon() {
  return (
    <svg viewBox="0 0 20 20">
      <circle cx="10" cy="10" r="3.6" fill="none" stroke="currentColor" strokeWidth="1.7" />
      <path
        d="M10 2.6v1.9M10 15.5v1.9M2.6 10h1.9M15.5 10h1.9M4.9 4.9l1.3 1.3M13.8 13.8l1.3 1.3M15.1 4.9l-1.3 1.3M6.2 13.8l-1.3 1.3"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
      />
    </svg>
  );
}

function MoonIcon() {
  return (
    <svg viewBox="0 0 20 20">
      <path
        d="M15.8 12.4A6.4 6.4 0 0 1 7.6 4.2a6.4 6.4 0 1 0 8.2 8.2Z"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinejoin="round"
      />
    </svg>
  );
}
