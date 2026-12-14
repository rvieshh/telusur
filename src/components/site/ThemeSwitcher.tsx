"use client";

import { useEffect, useRef, useState } from "react";

import { useTheme, type ThemeMode } from "@/theme/ThemeProvider";

/**
 * Pengalih tema di header.
 *
 * Satu tombol ikon yang membuka daftar tiga pilihan. Ikon pada tombolnya
 * mencerminkan pilihan yang sedang aktif, jadi keadaannya bisa dibaca tanpa
 * membuka daftarnya.
 *
 * Tombolnya sengaja tidak punya latar tetap: header sudah punya satu tombol
 * beraksen penuh (aksi utama), dan tombol kedua yang ikut menyala akan
 * bersaing dengannya.
 */
const OPTIONS: { mode: ThemeMode; label: string; hint: string; icon: "matahari" | "bulan" | "layar" }[] =
  [
    { mode: "terang", label: "Terang", hint: "Selalu terang", icon: "matahari" },
    { mode: "gelap", label: "Gelap", hint: "Selalu gelap", icon: "bulan" },
    { mode: "sistem", label: "Sistem", hint: "Ikut pengaturan perangkat", icon: "layar" },
  ];

/** Dipakai bila mode yang tersimpan tidak dikenal; gejalanya sama dengan mode gelap. */
const FALLBACK_OPTION: (typeof OPTIONS)[number] = {
  mode: "gelap",
  label: "Gelap",
  hint: "Selalu gelap",
  icon: "bulan",
};

export function ThemeSwitcher() {
  const { mode, setMode } = useTheme();
  const [isOpen, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const buttonRef = useRef<HTMLButtonElement | null>(null);

  const active = OPTIONS.find((option) => option.mode === mode) ?? FALLBACK_OPTION;

  useEffect(() => {
    if (!isOpen) {
      return;
    }
    function handlePointerDown(event: PointerEvent) {
      if (!containerRef.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
        buttonRef.current?.focus();
      }
    }
    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen]);

  return (
    <div className="theme-switcher" ref={containerRef}>
      <button
        ref={buttonRef}
        type="button"
        className="icon-button"
        onClick={() => setOpen((current) => !current)}
        aria-haspopup="menu"
        aria-expanded={isOpen}
        aria-label={`Tema tampilan: ${active.label}. Buka pilihan tema.`}
        title={`Tema: ${active.label}`}
      >
        <ThemeIcon name={active.icon} />
      </button>

      {isOpen && (
        <div className="theme-menu" role="menu" aria-label="Pilihan tema">
          {OPTIONS.map((option) => {
            const isActive = option.mode === mode;
            return (
              <button
                key={option.mode}
                type="button"
                role="menuitemradio"
                aria-checked={isActive}
                className="theme-menu-item"
                onClick={() => {
                  setMode(option.mode);
                  setOpen(false);
                  buttonRef.current?.focus();
                }}
              >
                <ThemeIcon name={option.icon} />
                <span className="theme-menu-text">
                  <span className="theme-menu-label">{option.label}</span>
                  <span className="theme-menu-hint">{option.hint}</span>
                </span>
                {/* Centang menandai pilihan yang sedang berlaku; ruangnya selalu
                    disediakan supaya label tidak bergeser saat berpindah. */}
                <span className="theme-menu-check" aria-hidden={!isActive}>
                  {isActive ? <CheckIcon /> : null}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

function ThemeIcon({ name }: { name: "matahari" | "bulan" | "layar" }) {
  if (name === "matahari") {
    return (
      <svg viewBox="0 0 20 20" aria-hidden="true">
        <circle cx="10" cy="10" r="3.8" fill="none" stroke="currentColor" strokeWidth="1.6" />
        <path
          d="M10 2.4v2M10 15.6v2M2.4 10h2M15.6 10h2M4.6 4.6l1.4 1.4M14 14l1.4 1.4M15.4 4.6 14 6M6 14l-1.4 1.4"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
        />
      </svg>
    );
  }
  if (name === "bulan") {
    return (
      <svg viewBox="0 0 20 20" aria-hidden="true">
        <path
          d="M15.6 12.4A6.4 6.4 0 0 1 7.6 4.4a6.4 6.4 0 1 0 8 8Z"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinejoin="round"
        />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 20 20" aria-hidden="true">
      <rect x="2.6" y="4" width="14.8" height="10" rx="1.6" fill="none" stroke="currentColor" strokeWidth="1.6" />
      <path d="M7 16.8h6" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

function CheckIcon() {
  return (
    <svg viewBox="0 0 20 20" aria-hidden="true">
      <path
        d="m4.8 10.4 3.4 3.4 7-7.2"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
