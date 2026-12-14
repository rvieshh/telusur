"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";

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
 */
export type SelectOption<T extends string> = { value: T; label: string };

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
  const [opensUpward, setOpensUpward] = useState(false);

  const rootRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const listRef = useRef<HTMLUListElement | null>(null);
  const listId = useId();

  const selectedIndex = Math.max(
    0,
    options.findIndex((option) => option.value === value),
  );
  const selected = options[selectedIndex];

  const openList = useCallback(() => {
    setActiveIndex(selectedIndex);
    setOpen(true);
  }, [selectedIndex]);

  const closeList = useCallback(() => {
    setOpen(false);
    triggerRef.current?.focus();
  }, []);

  /*
   * Arah buka ditentukan saat daftar dibuka, bukan disetel tetap: kalau ruang
   * di bawah pemicu kurang, daftarnya dibuka ke atas supaya tidak terpotong
   * tepi jendela. Tinggi 280px adalah perkiraan daftar terpanjang di sini
   * (kecamatan), bukan angka sembarang.
   */
  useEffect(() => {
    if (!isOpen) {
      return;
    }
    const trigger = triggerRef.current;
    if (trigger !== null) {
      const rect = trigger.getBoundingClientRect();
      setOpensUpward(window.innerHeight - rect.bottom < 280 && rect.top > 280);
    }
    function handlePointerDown(event: PointerEvent) {
      if (!rootRef.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener("pointerdown", handlePointerDown);
    return () => document.removeEventListener("pointerdown", handlePointerDown);
  }, [isOpen]);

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

      {isOpen && (
        <ul
          ref={listRef}
          id={listId}
          role="listbox"
          aria-label={label}
          aria-activedescendant={`${listId}-pilihan-${activeIndex}`}
          tabIndex={-1}
          className="select-list"
          data-arah={opensUpward ? "atas" : "bawah"}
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
      )}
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
