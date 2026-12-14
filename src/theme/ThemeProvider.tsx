"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";

/**
 * Sistem tema Telusur.
 *
 * ─── Aturan yang menentukan seluruh rancangan berkas ini ──────────────────
 *
 * Tema yang benar harus sudah terpasang SEBELUM cat pertama. Karena itu tema
 * awal ditentukan oleh skrip kecil di dalam <head> (`themeInitScript`), bukan
 * oleh React: React baru berjalan setelah HTML pertama tercetak, dan apa pun
 * yang ditulis React pada saat itu sudah terlambat.
 *
 * Versi sebelumnya melanggar aturan itu. Alurnya begini:
 *   1. skrip pra-cat memasang tema tersimpan, mis. `light`;
 *   2. React memasang dirinya, lalu sebuah efek menulis ulang `data-theme`
 *      memakai keadaan AWAL komponen — yang saat itu masih menebak `dark`,
 *      karena pilihan tersimpan baru dibaca di efek yang berjalan setelahnya;
 *   3. efek itu membaca localStorage dan menulis `light` kembali.
 * Di antara langkah 2 dan 3 ada jendela waktu di mana halaman benar-benar
 * berwarna gelap di layar terang. Tergantung apakah cat pertama jatuh di dalam
 * jendela itu, kedipannya muncul — dan itulah sebabnya kedipan ini hanya
 * "kadang-kadang" muncul, bukan selalu.
 *
 * Perbaikan arsitekturnya:
 *   - skrip pra-cat adalah SATU-SATUNYA penentu tema awal;
 *   - React MEMBACA tema yang sudah terpasang (bukan menebaknya) secara sinkron
 *     di penginisialisasian state, jadi render pertama React sudah benar;
 *   - React hanya menulis ke <html> saat pengguna mengubah tema, atau saat
 *     pengaturan sistem berubah DAN pengguna belum pernah memilih;
 *   - tidak ada satu pun efek yang menulis tema saat mount.
 *
 * Pilihan tema:
 *   - pengguna baru mengikuti pengaturan sistem, dan tetap mengikutinya selama
 *     belum memilih sendiri;
 *   - setelah menekan tombol tema, pilihannya disimpan dan sistem tidak lagi
 *     menimpanya;
 *   - menghapus simpanan itu mengembalikan perilaku mengikuti sistem.
 *
 * Pengunjung baru TIDAK dianggap sudah memilih: tidak ada yang ditulis ke
 * localStorage hanya karena tema yang tampil berasal dari sistem.
 */

export type ThemeMode = "terang" | "gelap" | "sistem";
export type ResolvedTheme = "light" | "dark";

export const THEME_STORAGE_KEY = "telusur-tema";
/** Atribut penanda bahwa aplikasi sudah hidup; dipakai CSS untuk menyalakan
 *  peralihan warna. Lihat blok "Peralihan saat tema berganti" di globals.css. */
export const THEME_READY_ATTRIBUTE = "temaSiap";

type ThemeContextValue = {
  /** null berarti pengguna belum memilih: tema mengikuti sistem. */
  mode: ThemeMode | null;
  resolvedTheme: ResolvedTheme;
  setMode: (mode: ThemeMode | null) => void;
  /** Membalik tema yang sedang tampil, lalu menyimpannya sebagai pilihan. */
  toggleTheme: () => void;
};

const ThemeContext = createContext<ThemeContextValue | null>(null);

function readStoredMode(): ThemeMode | null {
  try {
    const stored = window.localStorage.getItem(THEME_STORAGE_KEY);
    return stored === "terang" || stored === "gelap" || stored === "sistem" ? stored : null;
  } catch {
    return null;
  }
}

function systemTheme(): ResolvedTheme {
  return window.matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark";
}

function resolve(mode: ThemeMode | null, system: ResolvedTheme): ResolvedTheme {
  if (mode === null || mode === "sistem") {
    return system;
  }
  return mode === "terang" ? "light" : "dark";
}

/**
 * Membaca tema yang SUDAH terpasang di <html>, bukan menebaknya.
 *
 * Di browser, skrip di <head> sudah menuliskannya sebelum cat pertama, jadi
 * nilai ini selalu benar sejak render pertama. Di server tidak ada `document`,
 * dan yang dikembalikan adalah tema bawaan CSS (`:root` = gelap) — nilai yang
 * sama dengan yang dilihat browser sebelum skrip berjalan.
 */
function documentTheme(): ResolvedTheme {
  if (typeof document === "undefined") {
    return "dark";
  }
  return document.documentElement.dataset.theme === "light" ? "light" : "dark";
}

function applyTheme(theme: ResolvedTheme): void {
  document.documentElement.dataset.theme = theme;
  document.documentElement.style.colorScheme = theme;
}

/**
 * Skrip yang dijalankan sebelum halaman dicat.
 *
 * Ditaruh di <head> dan bukan di komponen. Ia membaca pilihan tersimpan — atau
 * pengaturan sistem bila belum ada pilihan — lalu menuliskan `data-theme` dan
 * `color-scheme` di <html>. Karena <head> diproses sebelum cat pertama, tema
 * yang terlihat sudah benar sejak bingkai gambar pertama.
 */
export const themeInitScript = `(function(){try{var mode=localStorage.getItem('${THEME_STORAGE_KEY}');var explicit=mode==='terang'||mode==='gelap';var resolved=explicit?(mode==='terang'?'light':'dark'):(window.matchMedia('(prefers-color-scheme: light)').matches?'light':'dark');document.documentElement.dataset.theme=resolved;document.documentElement.style.colorScheme=resolved;}catch(error){document.documentElement.dataset.theme='dark';}})();`;

export function ThemeProvider({ children }: { children: ReactNode }) {
  /*
   * Kedua nilai awal dibaca sinkron di browser:
   *   - `resolvedTheme` dari atribut yang sudah dipasang skrip pra-cat;
   *   - `mode` dari localStorage.
   *
   * Keduanya TIDAK mempengaruhi HTML yang dirender provider ini (provider hanya
   * meneruskan `children`), jadi tidak ada ketidakcocokan hidrasi. Komponen yang
   * memakai tema untuk MARKUP menunggu sampai aplikasi hidup — lihat
   * `components/site/ThemeToggle.tsx`.
   */
  const [resolvedTheme, setResolvedTheme] = useState<ResolvedTheme>(documentTheme);
  const [mode, setModeState] = useState<ThemeMode | null>(() =>
    typeof window === "undefined" ? null : readStoredMode(),
  );

  /*
   * Perubahan pengaturan sistem.
   *
   * Hanya berlaku bila pengguna belum memilih. Karena tidak pernah dipanggil
   * saat mount, tidak ada penulisan tema di awal — inilah bedanya dengan versi
   * yang berkedip.
   */
  useEffect(() => {
    const query = window.matchMedia("(prefers-color-scheme: light)");
    const sync = () => {
      if (mode !== null && mode !== "sistem") {
        return;
      }
      const next: ResolvedTheme = query.matches ? "light" : "dark";
      setResolvedTheme(next);
      applyTheme(next);
    };
    query.addEventListener("change", sync);
    return () => query.removeEventListener("change", sync);
  }, [mode]);

  /*
   * Penanda "aplikasi sudah hidup".
   *
   * CSS memakai penanda ini untuk menyalakan peralihan warna. Selama halaman
   * pertama dimuat, tidak ada satu pun warna yang beranimasi: temanya sudah
   * benar sebelum cat pertama, dan menyalakan transisi sejak awal membuat
   * perubahan tema saat pemuatan ikut beranimasi.
   */
  useEffect(() => {
    document.documentElement.dataset[THEME_READY_ATTRIBUTE] = "true";
  }, []);

  const setMode = useCallback((next: ThemeMode | null) => {
    const resolved = resolve(next, systemTheme());
    setModeState(next);
    setResolvedTheme(resolved);
    applyTheme(resolved);
    try {
      if (next === null || next === "sistem") {
        // Tidak ada pilihan tersimpan: kembali mengikuti sistem.
        window.localStorage.removeItem(THEME_STORAGE_KEY);
        return;
      }
      window.localStorage.setItem(THEME_STORAGE_KEY, next);
    } catch {
      /*
       * Penyimpanan bisa ditolak (mode penyamaran ketat, kebijakan situs).
       * Pilihan tetap berlaku untuk sesi ini; yang hilang hanya daya ingatnya
       * setelah halaman ditutup. Karena itu kegagalannya tidak dilaporkan
       * sebagai kesalahan ke pengguna.
       */
    }
  }, []);

  /* Membalik tema yang SEDANG TAMPIL, bukan tema yang tersimpan: kalau pengguna
     masih mengikuti sistem yang gelap, menekan tombol harus menghasilkan terang —
     meski simpanannya masih kosong. */
  const toggleTheme = useCallback(() => {
    setMode(resolvedTheme === "dark" ? "terang" : "gelap");
  }, [resolvedTheme, setMode]);

  const value = useMemo<ThemeContextValue>(
    () => ({ mode, resolvedTheme, setMode, toggleTheme }),
    [mode, resolvedTheme, setMode, toggleTheme],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  const value = useContext(ThemeContext);
  if (value === null) {
    throw new Error("useTheme harus dipakai di dalam ThemeProvider");
  }
  return value;
}
