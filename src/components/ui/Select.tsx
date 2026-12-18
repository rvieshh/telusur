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
 * `aria-activedescendant` untuk daftarnya.
 *
 * ─── Tiga keputusan perilaku yang penting ────────────────────────────────
 *
 * 1. PORTAL. Daftarnya dirender ke `<body>`, bukan di dalam komponen. Hasil
 *    pemeriksaan DOM: tidak ada leluhur antara daftar dan <html> yang membentuk
 *    konteks tumpukan, sehingga daftarnya bertarung langsung di akar halaman
 *    melawan pane Leaflet (200-1000) dan selalu kalah. Lewat portal, ia keluar
 *    dari rantai itu, tidak bisa dipotong `overflow: hidden` leluhur, dan
 *    lapisannya cukup memakai satu token (`--z-dropdown`).
 *
 * 2. MENUTUP SAAT HALAMAN DIGULIR, bukan ikut bergerak. Daftar yang mengikuti
 *    pemicunya saat halaman digulir akan mengambang melewati header lengket, dan
 *    itu terlihat seperti kesalahan. Karena itu setiap gulir di luar daftar
 *    menutupnya. Gulir DI DALAM daftar (untuk daftar panjang) tidak menutup.
 *
 * 3. TIDAK MENEMPEL DI BAWAH HEADER. Ruang di atas pemicu dihitung dengan
 *    mengurangkan area lengket (`[data-sticky-overlay]`), jadi daftar tidak
 *    pernah menutupi header saat dibuka ke atas.
 */

export type SelectOption<T extends string> = { value: T; label: string };

/** Perkiraan tinggi daftar terpanjang, untuk menentukan arah buka. */
const LIST_MAXIMUM_HEIGHT = 264;
/** Jarak aman dari tepi jendela. */
const VIEWPORT_MARGIN = 8;
/** Lama animasi menutup, harus sama dengan durasi di globals.css. */
const CLOSE_ANIMATION_MS = 120;

type Fase = "tutup" | "buka" | "menutup";

export function Select<T extends string>({
  label,
  value,
  options,
  onChange,
  /** Dipakai saat label tidak ditampilkan; jadi nama tombolnya untuk pembaca layar. */
  hideLabel = false,
  /**
   * Lapisan daftarnya. "halaman" untuk daftar yang menempel ke isi halaman,
   * "modal" untuk daftar yang dibuka dari dalam dialog — di dalam modal, daftar
   * harus berada di atas isi modalnya sendiri.
   */
  layer = "halaman",
  /**
   * Varian ringkas: pemicu lebih pendek, tanpa baris label, dan daftar yang
   * lebih rapat. Dipakai untuk pemilih bulan/tahun di dalam kalender, tempat
   * tinggi dan lebar sangat terbatas. Perilaku, semantik, dan aksesibilitasnya
   * sama persis dengan Select biasa.
   */
  compact = false,
}: {
  label: string;
  value: T;
  options: SelectOption<T>[];
  onChange: (value: T) => void;
  hideLabel?: boolean;
  layer?: "halaman" | "modal" | "kalender";
  compact?: boolean;
}) {
  const [fase, setFase] = useState<Fase>("tutup");
  const [activeIndex, setActiveIndex] = useState(0);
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
  const closeTimerRef = useRef<number | null>(null);
  const listId = useId();

  const selectedIndex = Math.max(
    0,
    options.findIndex((option) => option.value === value),
  );
  const selected = options[selectedIndex];

  /*
   * Batas bawah area lengket (header + bar pemberitahuan). Dihitung dari
   * penanda `data-sticky-overlay` yang dipasang kedua komponen itu, jadi
   * tingginya boleh berubah di layar sempit tanpa menyentuh berkas ini.
   */
  const stickyBottom = useCallback(() => {
    let bawah = 0;
    for (const node of document.querySelectorAll("[data-sticky-overlay]")) {
      bawah = Math.max(bawah, node.getBoundingClientRect().bottom);
    }
    return bawah;
  }, []);

  /** Menghitung letak daftar. Tidak dianimasikan: perpindahan karena ruang
   *  yang berubah harus terasa seketika, bukan meluncur. */
  const updatePosition = useCallback(() => {
    const trigger = triggerRef.current;
    if (trigger === null) {
      return;
    }
    const rect = trigger.getBoundingClientRect();
    const batasLengket = stickyBottom();
    const bawahTersedia = window.innerHeight - rect.bottom - VIEWPORT_MARGIN;
    const atasTersedia = rect.top - batasLengket - VIEWPORT_MARGIN;
    // Dibuka ke atas hanya bila ruang bawah memang tidak cukup DAN di atas
    // masih ada ruang di bawah header lengket.
    const keAtas = bawahTersedia < Math.min(LIST_MAXIMUM_HEIGHT, 180) && atasTersedia > bawahTersedia;

    setPosition({
      left: Math.min(Math.max(VIEWPORT_MARGIN, rect.left), window.innerWidth - rect.width - VIEWPORT_MARGIN),
      top: keAtas ? undefined : rect.bottom + 6,
      bottom: keAtas ? window.innerHeight - rect.top + 6 : undefined,
      width: rect.width,
      maxHeight: Math.max(120, Math.min(LIST_MAXIMUM_HEIGHT, keAtas ? atasTersedia : bawahTersedia)),
    });
  }, [stickyBottom]);

  const openList = useCallback(() => {
    const trigger = triggerRef.current;
    if (trigger === null) {
      return;
    }
    /*
     * Pemicu yang sudah tidak terlihat utuh — di luar jendela, atau tertutup
     * header lengket — tidak membuka daftar. Membukanya justru menghasilkan
     * daftar yang mengambang di tempat yang tidak berhubungan.
     */
    const rect = trigger.getBoundingClientRect();
    const terlihat = rect.bottom > stickyBottom() && rect.top < window.innerHeight;
    if (!terlihat) {
      return;
    }
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    setActiveIndex(selectedIndex);
    updatePosition();
    setFase("buka");
  }, [selectedIndex, stickyBottom, updatePosition]);

  /**
   * Menutup daftar dengan animasi keluar.
   *
   * `kembalikanFokus` hanya benar untuk penutupan yang dipicu pengguna (Escape,
   * memilih opsi). Saat daftar menutup karena halaman digulir, fokus TIDAK
   * dipindahkan: memindahkannya justru menyentak pengguna yang sedang menggulir.
   */
  const closeList = useCallback((kembalikanFokus = false) => {
    setFase((sekarang) => {
      if (sekarang !== "buka") {
        return sekarang;
      }
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
      }
      closeTimerRef.current = window.setTimeout(() => {
        closeTimerRef.current = null;
        setFase("tutup");
      }, CLOSE_ANIMATION_MS);
      return "menutup";
    });
    if (kembalikanFokus) {
      triggerRef.current?.focus();
    }
  }, []);

  const isOpen = fase === "buka";

  useEffect(() => {
    if (fase === "tutup") {
      return;
    }

    function handlePointerDown(event: PointerEvent) {
      const target = event.target as Node;
      if (rootRef.current?.contains(target) || listRef.current?.contains(target)) {
        return;
      }
      setFase("tutup");
    }

    function handleScroll(event: Event) {
      // Gulir di dalam daftar sendiri BUKAN alasan menutup: daftar panjang
      // justru perlu bisa digulir.
      if (listRef.current?.contains(event.target as Node)) {
        return;
      }
      closeList(false);
    }

    function handleResize() {
      updatePosition();
    }

    document.addEventListener("pointerdown", handlePointerDown);
    // `capture` supaya gulir dari wadah mana pun tetap terpantau, termasuk
    // wadah yang menggulir sendiri di dalam halaman.
    window.addEventListener("scroll", handleScroll, { passive: true, capture: true });
    window.addEventListener("resize", handleResize);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      window.removeEventListener("scroll", handleScroll, true);
      window.removeEventListener("resize", handleResize);
    };
  }, [fase, closeList, updatePosition]);

  useEffect(
    () => () => {
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
      }
    },
    [],
  );

  /*
   * Fokus dipindahkan ke daftar saat terbuka, kalau tidak panah dan Enter tetap
   * ditangani pemicu. `aria-activedescendant` dipasang supaya pembaca layar
   * menyebut pilihan yang sedang ditandai.
   */
  useEffect(() => {
    if (fase !== "buka") {
      return;
    }
    listRef.current?.focus();
  }, [fase]);

  // Lebar daftar diukur setelah render; kalau melewati tepi kanan, digeser masuk.
  useEffect(() => {
    if (fase !== "buka") {
      return;
    }
    const list = listRef.current;
    if (list === null) {
      return;
    }
    const maximumLeft = window.innerWidth - list.offsetWidth - VIEWPORT_MARGIN;
    setPosition((current) => {
      if (current === null || current.left <= maximumLeft) {
        return current;
      }
      return { ...current, left: Math.max(VIEWPORT_MARGIN, maximumLeft) };
    });
  }, [fase]);

  // Pilihan yang ditandai selalu ikut terlihat saat berpindah dengan panah.
  useEffect(() => {
    if (fase !== "buka") {
      return;
    }
    listRef.current?.querySelector<HTMLElement>(`[data-index="${activeIndex}"]`)?.scrollIntoView({
      block: "nearest",
    });
  }, [fase, activeIndex]);

  function choose(index: number) {
    const option = options[index];
    if (option === undefined) {
      return;
    }
    onChange(option.value);
    closeList(true);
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
      closeList(true);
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
    fase !== "tutup" && position !== null ? (
      <ul
        ref={listRef}
        id={listId}
        role="listbox"
        aria-label={label}
        aria-activedescendant={`${listId}-pilihan-${activeIndex}`}
        tabIndex={-1}
        className="select-list"
        data-fase={fase}
        data-lapis={layer}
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
        className={`select-trigger${compact ? " is-compact" : ""}`}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-label={hideLabel ? `${label}: ${selected?.label ?? ""}` : undefined}
        onClick={() => (isOpen ? closeList(true) : openList())}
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
