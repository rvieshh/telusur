"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";

import { bukaLapisan } from "@/components/ui/overlayHistory";
import { createPortal } from "react-dom";

/**
 * Pencarian global: tombol pemicu di header + palet perintah.
 *
 * Tombol dan paletnya disatukan di dalam satu komponen karena keduanya berbagi
 * satu keadaan — dibuka, ditutup, dan ke mana fokus dikembalikan. Memisahkannya
 * berarti harus ada penyimpanan keadaan global hanya untuk dua elemen yang
 * selalu berdampingan di header.
 *
 * Datanya diambil dari rute `/api/search` milik aplikasi ini sendiri, yang
 * membaca basis data yang sama dengan halaman peta. Tidak ada layanan pencarian
 * luar, dan tidak ada salinan data proyek di browser.
 */

type SearchItem = {
  id: string;
  kind: "proyek" | "lokasi" | "navigasi";
  title: string;
  subtitle: string;
  statusLabel?: string;
  statusTone?: string;
  href?: string;
  locationId?: string;
  projectId?: string;
};

type SearchGroup = { label: string; items: SearchItem[] };

type Status = "siap" | "memuat" | "galat";

const DEBOUNCE_MS = 180;

/** Pintasan papan tombol yang ditampilkan di tombol dan di kaki palet. */
function shortcutLabel(): string {
  if (typeof navigator === "undefined") {
    return "Ctrl K";
  }
  return /mac|iphone|ipad/i.test(navigator.platform) ? "⌘K" : "Ctrl K";
}

export function GlobalSearch() {
  const [isOpen, setOpen] = useState(false);
  // Dipakai untuk membuka halaman detail proyek dari hasil pencarian, dan untuk
  // mengetahui apakah jangkar `#...` sedang hidup (hanya di beranda).
  const router = useRouter();
  const pathname = usePathname();

  /*
   * Pembukaan palet diumumkan lewat peristiwa di jendela, bukan pemanggilan
   * langsung: yang perlu tahu adalah header (menu ponselnya harus menutup),
   * dan komponen pencarian tidak perlu mengenal header. Ditaruh di efek supaya
   * berlaku untuk semua jalan pembuka — tombol maupun pintasan Ctrl/Cmd+K.
   */
  useEffect(() => {
    if (isOpen) {
      window.dispatchEvent(new CustomEvent("telusur:pencarian-dibuka"));
    }
  }, [isOpen]);
  const [query, setQuery] = useState("");
  const [groups, setGroups] = useState<SearchGroup[]>([]);
  const [status, setStatus] = useState<Status>("siap");
  const [activeIndex, setActiveIndex] = useState(0);
  const [shortcut, setShortcut] = useState("Ctrl K");

  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const listRef = useRef<HTMLUListElement | null>(null);

  // Label pintasan hanya bisa dibaca di browser; nilai awalnya dipakai server
  // supaya HTML pertama sama di kedua sisi dan tidak memicu peringatan hidrasi.
  useEffect(() => setShortcut(shortcutLabel()), []);

  const flatItems = useMemo(() => groups.flatMap((group) => group.items), [groups]);

  const close = useCallback(() => {
    setOpen(false);
    setQuery("");
    setActiveIndex(0);
    // Fokus dikembalikan ke tombol pemicu supaya pengguna papan tombol tidak
    // terlempar ke awal halaman setelah menutup palet.
    triggerRef.current?.focus();
  }, []);

  /*
   * Selama palet terbuka, satu entri riwayat sementara hidup supaya tombol
   * Back bawaan peramban/sistem menutup palet, bukan meninggalkan halaman.
   * Pendaftarannya dilepas saat palet tertutup (lewat jalan apa pun), dan
   * pelepasan itu yang mengonsumsi entri tersebut.
   */
  useEffect(() => {
    if (!isOpen) {
      return;
    }
    return bukaLapisan(close);
    // `close` dari useCallback dan stabil; menambahkannya tidak membuat entri baru.
  }, [isOpen, close]);

  const open = useCallback(() => {
    setOpen(true);
    window.dispatchEvent(new CustomEvent("telusur:pencarian-dibuka"));
  }, []);

  /*
   * Pintasan papan tombol dipasang di dokumen, bukan di header: palet harus
   * bisa dibuka dari mana pun di halaman, termasuk saat fokus sedang berada di
   * dalam isi.
   */
  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setOpen((current) => !current);
      }
    }
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, []);

  // Fokus otomatis ke kolom pencarian setiap palet dibuka.
  useEffect(() => {
    if (isOpen) {
      inputRef.current?.focus();
    }
  }, [isOpen]);

  /*
   * Kunci gulir latar selama palet terbuka.
   *
   * `overflow: hidden` pada <body> memang menahan gulir, tetapi menghilangkan
   * bilah gulirnya sekaligus — dan itu menggeser seluruh tata letak sekitar
   * 15px tepat saat palet dibuka. Karena itu lebar bilah gulir diukur lebih
   * dulu lalu diganti sebagai padding, jadi tidak ada yang bergerak. Posisi
   * gulir halaman tidak disentuh sama sekali, jadi ia pulih sendiri saat
   * dikunci dan dilepas.
   */
  useEffect(() => {
    if (!isOpen) {
      return;
    }
    const lebarBilahGulir = window.innerWidth - document.documentElement.clientWidth;
    const overflowLama = document.body.style.overflow;
    const paddingLama = document.body.style.paddingRight;
    document.body.style.overflow = "hidden";
    if (lebarBilahGulir > 0) {
      document.body.style.paddingRight = `${lebarBilahGulir}px`;
    }
    return () => {
      document.body.style.overflow = overflowLama;
      document.body.style.paddingRight = paddingLama;
    };
  }, [isOpen]);

  // Ambil hasil dari rute pencarian. Setiap ketikan baru membatalkan permintaan
  // yang masih berjalan, supaya hasil lama tidak sempat menimpa hasil baru.
  useEffect(() => {
    if (!isOpen) {
      return;
    }
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setStatus("memuat");
      try {
        const response = await fetch(`/api/search?q=${encodeURIComponent(query)}`, {
          signal: controller.signal,
        });
        if (!response.ok) {
          throw new Error("Permintaan pencarian gagal");
        }
        const payload = (await response.json()) as { groups: SearchGroup[] };
        setGroups(payload.groups);
        setActiveIndex(0);
        setStatus("siap");
      } catch (error) {
        if ((error as Error).name === "AbortError") {
          return;
        }
        setStatus("galat");
        setGroups([]);
      }
    }, DEBOUNCE_MS);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [isOpen, query]);

  /** Pindahkan pilihan, termasuk memutar dari ujung ke ujung. */
  function move(step: number) {
    if (flatItems.length === 0) {
      return;
    }
    setActiveIndex((current) => (current + step + flatItems.length) % flatItems.length);
  }

  function activate(item: SearchItem) {
    /*
     * ⛔ DAHULU: memilih hasil proyek hanya menggulir ke `#peta` dan memilih
     * proyeknya di peta. Komentarnya waktu itu benar — halaman detail proyek
     * memang belum ada — tetapi setelah halaman itu dibangun, perilakunya jadi
     * salah: dari halaman mana pun selain beranda, `#peta` tidak ada, sehingga
     * menekan Enter tidak membawa pengguna ke mana pun.
     */
    const tujuan = item.href;
    if (tujuan !== undefined && tujuan.startsWith("/")) {
      /*
       * ⛔ JANGAN memanggil close() di sini, dan jangan memakai router.push.
       *
       * Selama palet terbuka, satu entri riwayat sementara ditahan supaya tombol
       * Back menutup palet. Menutup palet melepas entri itu — dan pelepasan itu
       * memanggil history.back(). Pemanggilan tersebut ASINKRON: popstate-nya
       * diproses belakangan, dan saat itu terjadi ia membatalkan navigasi yang
       * sedang berjalan. Akibatnya router.push maupun location.assign sama-sama
       * tidak pernah sampai, dan pengguna tetap di halaman asalnya.
       *
       * replace() menukar entri sementara palet — yang memang sedang berlaku
       * saat ini — langsung dengan halaman proyek, tanpa menutup palet sehingga
       * tidak ada history.back() yang bisa membatalkannya. Riwayat pun bersih:
       * Back dari halaman proyek kembali ke halaman sebelum palet dibuka, bukan
       * ke entri palsu. Palet tidak perlu ditutup karena pemuatan halaman penuh
       * membongkar seluruh komponennya.
       */
      window.location.replace(tujuan);
      return;
    }

    if (item.kind === "proyek" && item.projectId !== undefined) {
      // Cadangan bila suatu saat proyek tidak membawa rutenya.
      window.dispatchEvent(
        new CustomEvent("telusur:select-project", { detail: { projectId: item.projectId } }),
      );
      lompatKeBerandaKalauPerlu();
      scrollToTarget("#peta");
    } else if (item.kind === "lokasi" && item.locationId !== undefined) {
      // Memakai penyaring geografis yang sudah ada, bukan penyaring kedua.
      window.dispatchEvent(
        new CustomEvent("telusur:filter-location", { detail: { locationId: item.locationId } }),
      );
      lompatKeBerandaKalauPerlu();
      scrollToTarget("#peta");
    } else if (tujuan !== undefined) {
      scrollToTarget(tujuan);
    }
    close();
  }

  /** Jangkar `#...` hanya hidup di beranda; dari halaman lain pindah dulu. */
  function lompatKeBerandaKalauPerlu() {
    if (pathname !== "/") {
      router.push("/#peta");
      return true;
    }
    return false;
  }

  function handleInputKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      move(1);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      move(-1);
    } else if (event.key === "Enter") {
      event.preventDefault();
      const item = flatItems[activeIndex];
      if (item !== undefined) {
        activate(item);
      }
    }
  }

  // Klik di luar panel menutup palet.
  useEffect(() => {
    if (!isOpen) {
      return;
    }
    function handlePointerDown(event: PointerEvent) {
      const target = event.target as Node;
      const panel = panelRef.current;
      if (panel !== null && !panel.contains(target) && !triggerRef.current?.contains(target)) {
        setOpen(false);
      }
    }
    document.addEventListener("pointerdown", handlePointerDown);
    return () => document.removeEventListener("pointerdown", handlePointerDown);
  }, [isOpen]);

  // Hasil yang sedang dipilih selalu ikut terlihat saat berpindah dengan panah.
  useEffect(() => {
    const list = listRef.current;
    if (list === null) {
      return;
    }
    const node = list.querySelector<HTMLElement>(`[data-index="${activeIndex}"]`);
    node?.scrollIntoView({ block: "nearest" });
  }, [activeIndex]);

  /*
   * Fokus dijaga di dalam palet selama terbuka. Tanpa ini, menekan Tab akan
   * membawa fokus ke isi halaman di belakang peredup — pengguna papan tombol
   * jadi bisa menekan tombol yang tidak terlihat.
   */
  function jagaFokus(event: React.KeyboardEvent<HTMLDivElement>) {
    if (event.key !== "Tab") {
      return;
    }
    const panel = panelRef.current;
    if (panel === null) {
      return;
    }
    const fokusable = [...panel.querySelectorAll<HTMLElement>(
      'a[href], button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])',
    )];
    const pertama = fokusable[0];
    const terakhir = fokusable[fokusable.length - 1];
    if (pertama === undefined || terakhir === undefined) {
      return;
    }
    if (event.shiftKey && document.activeElement === pertama) {
      event.preventDefault();
      terakhir.focus();
    } else if (!event.shiftKey && document.activeElement === terakhir) {
      event.preventDefault();
      pertama.focus();
    }
  }

  let runningIndex = -1;

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        className="search-trigger"
        onClick={() => (isOpen ? close() : open())}
        aria-haspopup="dialog"
        aria-expanded={isOpen}
        aria-label="Buka pencarian global"
      >
        <SearchIcon />
        <span className="search-trigger-label">Cari...</span>
        <kbd className="search-trigger-key">{shortcut}</kbd>
      </button>

      {isOpen &&
        createPortal(
          <div className="command-layer">
            {/* Latar peredup. Klik di sini menutup palet. */}
            <div className="command-backdrop" aria-hidden="true" onClick={close} />

            <div
              ref={panelRef}
              className="command-panel"
              role="dialog"
              aria-modal="true"
              aria-label="Pencarian global"
              /*
               * Escape dijaga di tingkat panel, bukan di kolom input. Fokus bisa
               * berada di salah satu hasil (Tab masuk ke sana), dan saat itu
               * belum ada penangan di kolom input — Escape jadi tidak bereaksi
               * padahal palet jelas-jelas terbuka.
               */
              onKeyDown={(event) => {
                jagaFokus(event);
                if (event.key === "Escape") {
                  event.preventDefault();
                  close();
                }
              }}
            >
            <div className="command-input-row">
              <SearchIcon />
              <input
                ref={inputRef}
                type="text"
                className="command-input"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                onKeyDown={handleInputKeyDown}
                placeholder="Cari proyek, lokasi, atau halaman..."
                aria-label="Cari proyek, lokasi, atau halaman"
                aria-controls="command-results"
                autoComplete="off"
              />
              <kbd className="command-key">Esc</kbd>
            </div>

            <ul className="command-results" id="command-results" ref={listRef} role="listbox">
              {status === "galat" && (
                <li className="command-state">
                  Data proyek tidak bisa dibaca. Periksa koneksi lalu coba lagi.
                </li>
              )}

              {status === "siap" && flatItems.length === 0 && (
                <li className="command-state">
                  Tidak ada yang cocok dengan &ldquo;{query}&rdquo;. Coba nama proyek, desa,
                  kecamatan, atau nama halaman.
                </li>
              )}

              {status !== "galat" &&
                groups.map((group) => (
                  <li key={group.label}>
                    <p className="command-group-label">{group.label}</p>
                    <ul>
                      {group.items.map((item) => {
                        runningIndex += 1;
                        const index = runningIndex;
                        const isActive = index === activeIndex;
                        return (
                          <li key={item.id}>
                            <button
                              type="button"
                              data-index={index}
                              role="option"
                              aria-selected={isActive}
                              className="command-item"
                              data-active={isActive ? "true" : "false"}
                              onMouseEnter={() => setActiveIndex(index)}
                              onClick={() => activate(item)}
                            >
                              <span className="command-item-icon">
                                <ItemIcon kind={item.kind} />
                              </span>
                              <span className="command-item-text">
                                <span className="command-item-title">{item.title}</span>
                                <span className="command-item-subtitle">{item.subtitle}</span>
                              </span>
                              {item.statusLabel !== undefined && (
                                <span className={`command-item-status ${item.statusTone ?? ""}`}>
                                  {item.statusLabel}
                                </span>
                              )}
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  </li>
                ))}
            </ul>

            {/*
              Kaki palet: hanya pintasan papan tombol. Tidak ada "pencarian
              terakhir" karangan dan tidak ada data yang tidak dimiliki aplikasi.
            */}
            <div className="command-footer">
              <span>
                <kbd>↑</kbd>
                <kbd>↓</kbd> pilih
              </span>
              <span>
                <kbd>Enter</kbd> buka
              </span>
              <span>
                <kbd>Esc</kbd> tutup
              </span>
              <span className="command-footer-status">
                {status === "memuat" ? "Mencari..." : `${flatItems.length} hasil`}
              </span>
            </div>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}

/** Gulir ke bagian yang dituju, menghormati preferensi gerak dikurangi. */
function scrollToTarget(selector: string) {
  const target = document.querySelector(selector);
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  target?.scrollIntoView({ behavior: reducedMotion ? "auto" : "smooth", block: "start" });
}

function SearchIcon() {
  return (
    <svg viewBox="0 0 20 20" className="search-icon" aria-hidden="true">
      <circle cx="9" cy="9" r="5.4" fill="none" stroke="currentColor" strokeWidth="1.8" />
      <line
        x1="13.2"
        y1="13.2"
        x2="17"
        y2="17"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </svg>
  );
}

function ItemIcon({ kind }: { kind: SearchItem["kind"] }) {
  if (kind === "proyek") {
    return (
      <svg viewBox="0 0 20 20" aria-hidden="true">
        <rect x="3" y="3" width="14" height="14" rx="2.4" fill="none" stroke="currentColor" strokeWidth="1.6" />
        <path d="M6.5 12.5h7M6.5 8.5h4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
      </svg>
    );
  }
  if (kind === "lokasi") {
    return (
      <svg viewBox="0 0 20 20" aria-hidden="true">
        <circle cx="10" cy="10" r="6.6" fill="none" stroke="currentColor" strokeWidth="1.6" />
        <circle cx="10" cy="10" r="2.1" fill="currentColor" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 20 20" aria-hidden="true">
      <path
        d="M5 10h10M11 6l4 4-4 4"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
