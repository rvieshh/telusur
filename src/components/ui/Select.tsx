"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";

/**
 * Select kustom yang bisa dipakai ulang.
 *
 * Mengapa bukan `<select>` bawaan: tampilan daftar `<select>` ditentukan oleh
 * sistem operasi, bukan oleh aplikasi. Di tema gelap daftarnya tetap putih
 * dengan sorotan biru sistem, dan tidak ada satu pun bagiannya yang bisa
 * disetel dari CSS. Karena itu seluruh antarmuka memakai komponen ini.
 *
 * Mengapa bukan div biasa: daftar pilihan yang dibuat dari `div` kehilangan
 * seluruh perilaku papan tombol dan pembaca layar. Di sini yang dipakai tetap
 * elemen semantik — `button` untuk pemicu dan `ul[role=listbox]` dengan
 * `aria-activedescendant` untuk daftarnya — jadi panah, Enter, Escape, Home,
 * dan End bekerja seperti pada pilihan bawaan, sementara tampilannya milik kita.
 *
 * Mengapa daftarnya dirender lewat portal ke `<body>`:
 *   Hasil pemeriksaan DOM: tidak ada satu pun leluhur antara daftar dan <html>
 *   yang membentuk konteks tumpukan. Akibatnya `z-index` daftar bertarung
 *   langsung di akar halaman melawan pane Leaflet (200 sampai 1000), dan
 *   daftarnya selalu kalah — tertutup peta. Menaikkan angkanya sampai menang
 *   hanya menambal gejala: setiap komponen baru akan mengulang perang yang sama.
 *   Lewat portal, daftarnya keluar dari rantai itu: posisinya `fixed`, tidak
 *   bisa dipotong `overflow: hidden` milik leluhur mana pun, dan lapisannya
 *   memakai satu token semantik (`--z-dropdown`).
 */
export type SelectOption<T extends string> = { value: T; label: string };

/** Perkiraan tinggi daftar terpanjang di aplikasi ini (kecamatan), untuk
 *  menentukan apakah daftar perlu dibuka ke atas. */
const LIST_MAXIMUM_HEIGHT = 264;
const VIEWPORT_MARGIN = 8;

export function Select<T extends string>({
  label,
  value,
  options,
  onChange,
  /** Dipakai saat label tidak ditampilkan; jadi nama tombolnya untuk pembaca layar. */
  hideLabel = false,
}: {
  label: string;
  value: T;
  options: SelectOption<T>[];
  onChange: (value: T) => void;
  hideLabel?: boolean;
}) {
  const [isOpen, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  /*
   * Letak daftar dihitung dari kotak pemicu dalam koordinat jendela, karena
   * daftarnya `fixed` dan tidak berada di dalam komponen ini.
   * `bawah` dipakai saat daftar dibuka ke atas.
   */
  const [position, setPosition] = useState<{
    left: number;
    top?: number;
    bottom?: number;
    width: number;
    maxHeight: number;
  } | null>(null);

  const rootRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const listRef = useRef<HTMLUListElement | null>(null);
  const listId = useId();

  const selectedIndex = Math.max(
    0,
    options.findIndex((option) => option.value === value),
  );
  const selected = options[selectedIndex];

  /**
   * Menghitung letak daftar.
   *
   * Dipanggil saat dibuka dan setiap kali halaman digulir atau jendela diubah
   * ukurannya — kalau tidak, daftar yang `fixed` akan tertinggal di tempat
   * lamanya begitu halaman bergeser.
   */
  const updatePosition = useCallback(() => {
    const trigger = triggerRef.current;
    if (trigger === null) {
      return;
    }
    const rect = trigger.getBoundingClientRect();
    const spaceBelow = window.innerHeight - rect.bottom - VIEWPORT_MARGIN;
    const spaceAbove = rect.top - VIEWPORT_MARGIN;
    // Daftar dibuka ke atas hanya bila ruang bawah memang tidak cukup.
    const opensUpward = spaceBelow < Math.min(LIST_MAXIMUM_HEIGHT, 180) && spaceAbove > spaceBelow;

    setPosition({
      left: Math.min(Math.max(VIEWPORT_MARGIN, rect.left), window.innerWidth - rect.width - VIEWPORT_MARGIN),
      top: opensUpward ? undefined : rect.bottom + 6,
      bottom: opensUpward ? window.innerHeight - rect.top + 6 : undefined,
      width: rect.width,
      maxHeight: Math.max(120, Math.min(LIST_MAXIMUM_HEIGHT, opensUpward ? spaceAbove : spaceBelow)),
    });
  }, []);

  const openList = useCallback(() => {
    setActiveIndex(selectedIndex);
    updatePosition();
    setOpen(true);
  }, [selectedIndex, updatePosition]);

  const closeList = useCallback(() => {
    setOpen(false);
    triggerRef.current?.focus();
  }, []);

  useEffect(() => {
    if (!isOpen) {
      return;
    }
    updatePosition();

    function handlePointerDown(event: PointerEvent) {
      const target = event.target as Node;
      // Klik di dalam pemicu atau di dalam daftar BUKAN klik di luar, walaupun
      // daftarnya berada di tempat lain di dalam dokumen.
      if (rootRef.current?.contains(target) || listRef.current?.contains(target)) {
        return;
      }
      setOpen(false);
    }

    function handleViewportChange() {
      updatePosition();
    }

    document.addEventListener("pointerdown", handlePointerDown);
    // `capture` dipakai supaya gulir dari wadah mana pun tetap terpantau.
    window.addEventListener("scroll", handleViewportChange, { passive: true, capture: true });
    window.addEventListener("resize", handleViewportChange);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      window.removeEventListener("scroll", handleViewportChange, true);
      window.removeEventListener("resize", handleViewportChange);
    };
  }, [isOpen, updatePosition]);

  /*
   * Fokus dipindahkan ke daftar saat terbuka. Tanpa ini, panah dan Enter tetap
   * ditangani pemicu dan tidak pernah sampai ke daftarnya. `aria-activedescendant`
   * dipasang di daftar supaya pembaca layar menyebut pilihan yang sedang ditandai.
   */
  useEffect(() => {
    if (!isOpen) {
      return;
    }
    listRef.current?.focus();
  }, [isOpen]);

  // Lebar daftar mengikuti isinya; kalau ternyata melewati tepi kanan jendela,
  // posisinya digeser masuk. Diukur setelah daftarnya benar-benar dirender.
  useEffect(() => {
    if (!isOpen) {
      return;
    }
    const list = listRef.current;
    if (list === null) {
      return;
    }
    const width = list.offsetWidth;
    const maximumLeft = window.innerWidth - width - VIEWPORT_MARGIN;
    setPosition((current) => {
      if (current === null || current.left <= maximumLeft) {
        return current;
      }
      return { ...current, left: Math.max(VIEWPORT_MARGIN, maximumLeft) };
    });
  }, [isOpen]);

  // Pilihan yang sedang ditandai selalu ikut terlihat saat berpindah dengan panah.
  useEffect(() => {
    if (!isOpen) {
      return;
    }
    listRef.current?.querySelector<HTMLElement>(`[data-index="${activeIndex}"]`)?.scrollIntoView({
      block: "nearest",
    });
  }, [isOpen, activeIndex]);

  function choose(index: number) {
    const option = options[index];
    if (option === undefined) {
      return;
    }
    onChange(option.value);
    setOpen(false);
    triggerRef.current?.focus();
  }

  function handleTriggerKeyDown(event: React.KeyboardEvent<HTMLButtonElement>) {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      openList();
    }
  }

  function handleListKeyDown(event: React.KeyboardEvent<HTMLUListElement>) {
    if (event.key === "Escape") {
      event.preventDefault();
      closeList();
      return;
    }
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActiveIndex((current) => (current + 1) % options.length);
      return;
    }
    if (event.key === "ArrowUp") {
      event.preventDefault();
      setActiveIndex((current) => (current - 1 + options.length) % options.length);
      return;
    }
    if (event.key === "Home") {
      event.preventDefault();
      setActiveIndex(0);
      return;
    }
    if (event.key === "End") {
      event.preventDefault();
      setActiveIndex(options.length - 1);
      return;
    }
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      choose(activeIndex);
    }
  }

  const list =
    isOpen && position !== null ? (
      <ul
        ref={listRef}
        id={listId}
        role="listbox"
        aria-label={label}
        aria-activedescendant={`${listId}-pilihan-${activeIndex}`}
        tabIndex={-1}
        className="select-list"
        style={{
          left: `${position.left}px`,
          top: position.top === undefined ? undefined : `${position.top}px`,
          bottom: position.bottom === undefined ? undefined : `${position.bottom}px`,
          minWidth: `${position.width}px`,
          maxHeight: `${position.maxHeight}px`,
        }}
        onKeyDown={handleListKeyDown}
      >
        {options.map((option, index) => {
          const isSelected = option.value === value;
          const isActive = index === activeIndex;
          return (
            <li key={option.value} role="none">
              <button
                type="button"
                role="option"
                id={`${listId}-pilihan-${index}`}
                aria-selected={isSelected}
                data-index={index}
                className="select-option"
                data-active={isActive ? "true" : "false"}
                onMouseEnter={() => setActiveIndex(index)}
                onClick={() => choose(index)}
              >
                <span className="select-option-check" aria-hidden="true">
                  {isSelected ? <CheckIcon /> : null}
                </span>
                {option.label}
              </button>
            </li>
          );
        })}
      </ul>
    ) : null;

  return (
    <div className="select" ref={rootRef}>
      <button
        ref={triggerRef}
        type="button"
        className="select-trigger"
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-label={hideLabel ? `${label}: ${selected?.label ?? ""}` : undefined}
        onClick={() => (isOpen ? setOpen(false) : openList())}
        onKeyDown={handleTriggerKeyDown}
      >
        <span className="select-label">
          {hideLabel ? null : <span className="select-label-text">{label}</span>}
          <span className="select-value">{selected?.label ?? "—"}</span>
        </span>
        <ChevronIcon />
      </button>

      {/* Daftarnya di luar pohon komponen ini: menempel langsung ke <body>. */}
      {list !== null && createPortal(list, document.body)}
    </div>
  );
}

function ChevronIcon() {
  return (
    <svg viewBox="0 0 20 20" className="select-chevron" aria-hidden="true">
      <path
        d="m6 8.5 4 4 4-4"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function CheckIcon() {
  return (
    <svg viewBox="0 0 20 20" aria-hidden="true">
      <path
        d="m5 10.4 3.3 3.3L15 6.8"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
