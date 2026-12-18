"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";

import { Select } from "@/components/ui/Select";
import { IkonKalender, IkonPanahKiri, IkonPanahKanan, IkonSilang } from "@/components/ui/Ikon";

/**
 * Pemilih tanggal Telusur — menggantikan kalender bawaan peramban.
 *
 * ATURAN PENTING (dan alasan komponen ini ditulis sendiri):
 *
 * 1. NILAI vs TAMPILAN dipisah. Yang tampil "18 Desember 2026", yang dikirim ke
 *    server tetap `YYYY-MM-DD` — bentuk yang sudah dipakai aksi server dan
 *    kolom basis data. Tidak ada perubahan kontrak.
 * 2. ⛔ SEMUA perhitungan tanggal bekerja dengan STRING dan Date.UTC, bukan
 *    Date lokal. Menggeser tanggal lewat zona waktu pernah membuat tanggal
 *    tersimpan meleset sehari (`toISOString().slice(0,10)` pada nilai
 *    `T00:00+08:00` menghasilkan hari SEBELUMNYA). Di sini tanggal hanya
 *    dipecah dari string, dan aritmatika hari memakai UTC yang tidak punya
 *    pergeseran.
 * 3. Tidak pernah memilih tanggal hari ini sendiri untuk kolom kosong —
 *    nilai kosong tetap kosong sampai pengguna memilih.
 */

const BULAN = [
  "Januari", "Februari", "Maret", "April", "Mei", "Juni",
  "Juli", "Agustus", "September", "Oktober", "November", "Desember",
];
const HARI = ["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"];

/** "2026-12-18" -> { y: 2026, m: 11, d: 18 } tanpa lewat zona waktu. */
function pecah(nilai: string) {
  const cocok = /^(\d{4})-(\d{2})-(\d{2})$/.exec(nilai);
  if (cocok === null) return null;
  return { y: Number(cocok[1]), m: Number(cocok[2]) - 1, d: Number(cocok[3]) };
}

/** { y, m, d } -> "2026-12-18". */
function rangkai(y: number, m: number, d: number) {
  return `${y}-${String(m + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

/** Jumlah hari dalam bulan (menangani tahun kabisat). */
function jumlahHari(y: number, m: number) {
  return new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
}

/** Hari pertama bulan itu, 0 = Senin … 6 = Minggu. */
function geserAwal(y: number, m: number) {
  const hariMinggu = new Date(Date.UTC(y, m, 1)).getUTCDay(); // 0 = Minggu
  return (hariMinggu + 6) % 7;
}

/** Tanggal hari ini menurut zona kalender proyek, sebagai string. */
export function hariIniDiJakarta() {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

/** Bentuk yang dibaca pengguna: "18 Desember 2026". */
export function tanggalIndonesia(nilai: string): string | null {
  const p = pecah(nilai);
  if (p === null) return null;
  return `${p.d} ${BULAN[p.m]} ${p.y}`;
}

/*
 * ⛔ Bantu tanggal yang dipakai bersama komponen server dan klien tinggal di
 * src/util/tanggal.ts — modul TANPA "use client". Fungsi seperti
 * tanggalKeStringJakarta() tidak boleh didefinisikan di berkas ber-"use client"
 * seperti ini: halaman admin proyek adalah komponen SERVER dan memanggilnya
 * saat merender, sehingga seluruh halaman gagal dengan "Application error: a
 * server-side exception has occurred". Impor fungsi semacam itu dari
 * "@/util/tanggal", bukan dari sini.
 */

export function DatePicker({
  name,
  defaultValue = "",
  required = false,
  label,
}: {
  name: string;
  defaultValue?: string;
  required?: boolean;
  label?: string;
}) {
  const id = useId();
  const [nilai, setNilai] = useState(() => (pecah(defaultValue) === null ? "" : defaultValue));
  const [buka, setBuka] = useState(false);
  const [lihat, setLihat] = useState(() => pecah(defaultValue) ?? pecah(hariIniDiJakarta()) ?? { y: 2026, m: 11, d: 1 });
  const [sorot, setSorot] = useState(() => pecah(defaultValue)?.d ?? pecah(hariIniDiJakarta())?.d ?? 1);
  const [naik, setNaik] = useState(false);
  const [posisi, setPosisi] = useState<{ left: number; top: number } | null>(null);
  const kotakRef = useRef<HTMLDivElement | null>(null);
  const tombolRef = useRef<HTMLButtonElement | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);

  const hariIni = hariIniDiJakarta();

  /** Letakkan panel mengikuti tombolnya; dibalik ke atas kalau ruang bawah sempit. */
  const tempatkan = useCallback(() => {
    const tombol = tombolRef.current;
    const panel = panelRef.current;
    if (tombol === null || panel === null) return;
    const t = tombol.getBoundingClientRect();
    const tinggi = panel.offsetHeight;
    const lebar = panel.offsetWidth;
    const ruangBawah = window.innerHeight - t.bottom;
    const balik = ruangBawah < tinggi + 16 && t.top > tinggi + 16;
    const left = Math.min(Math.max(8, t.left), Math.max(8, window.innerWidth - lebar - 8));
    setNaik(balik);
    setPosisi({ left, top: balik ? Math.max(8, t.top - tinggi - 8) : t.bottom + 8 });
  }, []);

  useEffect(() => {
    if (!buka) return;
    tempatkan();
    // Panel menggantung pada posisi tombol, jadi ia harus ikut saat halaman
    // digulir atau ukuran jendela berubah — kalau tidak, ia tertinggal.
    const ubah = () => tempatkan();
    window.addEventListener("scroll", ubah, true);
    window.addEventListener("resize", ubah);
    return () => {
      window.removeEventListener("scroll", ubah, true);
      window.removeEventListener("resize", ubah);
    };
  }, [buka, tempatkan]);

  useEffect(() => {
    if (!buka) return;
    function diLuar(kejadian: MouseEvent) {
      const sasaran = kejadian.target as Node;
      if (kotakRef.current?.contains(sasaran) === true) return;
      if (panelRef.current?.contains(sasaran) === true) return;
      // ⛔ Daftar Select dirender lewat PORTAL ke <body>, jadi secara DOM ia ada
      // di LUAR panel kalender. Tanpa penjagaan ini, memilih bulan atau tahun
      // dianggap klik di luar dan menutup seluruh kalender — persis yang tidak
      // boleh terjadi: pilihan bulan/tahun harus memperbarui grid tanpa menutup
      // pemilih tanggalnya.
      if (sasaran instanceof Element && sasaran.closest(".select-list") !== null) return;
      setBuka(false);
    }
    // Escape didengar di tingkat dokumen, bukan hanya di panel: fokus sering
    // berada di tombol pemicu (di LUAR panel), sehingga penangan di panel tidak
    // pernah menerima tombolnya dan panel tidak pernah tertutup.
    //
    // ⛔ Tapi kalau daftar Select sedang terbuka DI DALAM kalender, Escape harus
    // menutup daftar itu lebih dulu — bukan seluruh kalender. Daftar Select
    // adalah lapisan teratas, jadi dialah yang berhak menerima Escape.
    function tombol(kejadian: KeyboardEvent) {
      if (kejadian.key !== "Escape") return;
      if (document.querySelector(".select-list") !== null) return;
      kejadian.preventDefault();
      setBuka(false);
      tombolRef.current?.focus();
    }
    document.addEventListener("mousedown", diLuar);
    document.addEventListener("keydown", tombol);
    return () => {
      document.removeEventListener("mousedown", diLuar);
      document.removeEventListener("keydown", tombol);
    };
  }, [buka]);

  function tutupDenganFokus() {
    setBuka(false);
    tombolRef.current?.focus();
  }

  function pilih(hari: number) {
    setNilai(rangkai(lihat.y, lihat.m, hari));
    setBuka(false);
    tombolRef.current?.focus();
  }

  function pindahBulan(delta: number) {
    const total = lihat.y * 12 + lihat.m + delta;
    setLihat({ y: Math.floor(total / 12), m: ((total % 12) + 12) % 12, d: 1 });
  }

  function papanTik(kejadian: React.KeyboardEvent) {
    if (kejadian.key === "Escape") {
      kejadian.preventDefault();
      tutupDenganFokus();
      return;
    }
    if (kejadian.key === "ArrowLeft" || kejadian.key === "ArrowRight") {
      kejadian.preventDefault();
      setSorot((d) => Math.min(jumlahHari(lihat.y, lihat.m), Math.max(1, d + (kejadian.key === "ArrowRight" ? 1 : -1))));
      return;
    }
    if (kejadian.key === "ArrowUp" || kejadian.key === "ArrowDown") {
      kejadian.preventDefault();
      const batas = jumlahHari(lihat.y, lihat.m);
      setSorot((d) => Math.min(batas, Math.max(1, d + (kejadian.key === "ArrowDown" ? 7 : -7))));
      return;
    }
    if (kejadian.key === "PageUp" || kejadian.key === "PageDown") {
      kejadian.preventDefault();
      pindahBulan(kejadian.key === "PageUp" ? -1 : 1);
      return;
    }
    if (kejadian.key === "Enter" || kejadian.key === " ") {
      kejadian.preventDefault();
      pilih(sorot);
    }
  }

  const totalHari = jumlahHari(lihat.y, lihat.m);
  const geser = geserAwal(lihat.y, lihat.m);
  const tahunSekarang = Number(hariIni.slice(0, 4));
  const daftarTahun = Array.from({ length: 24 }, (_, i) => tahunSekarang - 8 + i);

  return (
    <div className="tanggal" ref={kotakRef}>
      <button
        ref={tombolRef}
        type="button"
        id={`${id}-tombol`}
        className={`tanggal-kotak${buka ? " is-terbuka" : ""}`}
        aria-haspopup="dialog"
        aria-expanded={buka}
        aria-label={label === undefined ? undefined : `${label}: ${nilai === "" ? "belum dipilih" : tanggalIndonesia(nilai)}`}
        onClick={() => setBuka((v) => !v)}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown" && !buka) {
            e.preventDefault();
            setBuka(true);
          }
        }}
      >
        <span className={`tanggal-teks${nilai === "" ? " is-kosong" : ""}`}>
          {nilai === "" ? "Pilih tanggal" : tanggalIndonesia(nilai)}
        </span>
        <span className="tanggal-ikon" aria-hidden="true">
          <IkonKalender />
        </span>
      </button>

      {/* Nilai yang DIKIRIM ke server tetap YYYY-MM-DD, terpisah dari tampilan. */}
      <input type="hidden" name={name} value={nilai} data-wajib={required ? "ya" : undefined} />

      {buka && (
        <div
          ref={panelRef}
          className={`tanggal-panel${naik ? " is-naik" : ""}`}
          style={posisi === null ? { visibility: "hidden" } : { left: posisi.left, top: posisi.top }}
          role="dialog"
          aria-modal="false"
          aria-label={`Pilih tanggal untuk ${label ?? name}`}
          onKeyDown={papanTik}
        >
          <div className="tanggal-kepala">
            <button type="button" className="tanggal-nav" onClick={() => pindahBulan(-1)} aria-label="Bulan sebelumnya">
              <IkonPanahKiri ukuran={16} />
            </button>
            <div className="tanggal-pilih">
              {/* Pemilih bulan dan tahun memakai Select kustom yang sama dengan
                  seluruh aplikasi — bukan <select> bawaan, yang menunya
                  ditentukan sistem operasi dan sorotannya biru bawaan. */}
              <Select
                label="Bulan"
                compact
                hideLabel
                layer="kalender"
                value={String(lihat.m)}
                onChange={(nilai) => setLihat({ ...lihat, m: Number(nilai) })}
                options={BULAN.map((nama, nomor) => ({ value: String(nomor), label: nama }))}
              />
              <Select
                label="Tahun"
                compact
                hideLabel
                layer="kalender"
                value={String(lihat.y)}
                onChange={(nilai) => setLihat({ ...lihat, y: Number(nilai) })}
                options={daftarTahun.map((t) => ({ value: String(t), label: String(t) }))}
              />
            </div>
            <button type="button" className="tanggal-nav" onClick={() => pindahBulan(1)} aria-label="Bulan berikutnya">
              <IkonPanahKanan ukuran={16} />
            </button>
          </div>

          <div className="tanggal-hari" aria-hidden="true">
            {HARI.map((h) => (
              <span key={h}>{h}</span>
            ))}
          </div>

          <div className="tanggal-kisi" role="grid" aria-label={`${BULAN[lihat.m]} ${lihat.y}`}>
            {Array.from({ length: geser + totalHari }).map((_, i) => {
              const hari = i - geser + 1;
              if (hari < 1) {
                const sebelum = jumlahHari(lihat.y, lihat.m === 0 ? 11 : lihat.m - 1);
                return (
                  <span key={`l-${i}`} className="tanggal-luar" aria-hidden="true">
                    {sebelum + hari}
                  </span>
                );
              }
              const tanggal = rangkai(lihat.y, lihat.m, hari);
              const terpilih = tanggal === nilai;
              const iniHariIni = tanggal === hariIni;
              return (
                <button
                  key={tanggal}
                  type="button"
                  role="gridcell"
                  className={`tanggal-sel${terpilih ? " is-terpilih" : ""}${iniHariIni ? " is-hari-ini" : ""}${hari === sorot ? " is-sorot" : ""}`}
                  aria-selected={terpilih}
                  aria-current={iniHariIni ? "date" : undefined}
                  aria-label={tanggalIndonesia(tanggal) ?? undefined}
                  onClick={() => pilih(hari)}
                >
                  {hari}
                </button>
              );
            })}
            {Array.from({ length: (7 - ((geser + totalHari) % 7)) % 7 }).map((_, i) => (
              <span key={`r-${i}`} className="tanggal-luar" aria-hidden="true">{i + 1}</span>
            ))}
          </div>

          <div className="tanggal-aksi">
            <button
              type="button"
              className="tanggal-aksi-tombol"
              onClick={() => {
                setNilai("");
                setBuka(false);
                tombolRef.current?.focus();
              }}
            >
              <span aria-hidden="true"><IkonSilang ukuran={14} /></span>
              Hapus
            </button>
            <button
              type="button"
              className="tanggal-aksi-tombol"
              onClick={() => {
                const p = pecah(hariIni);
                if (p !== null) {
                  setLihat(p);
                  setSorot(p.d);
                  setNilai(hariIni);
                  setBuka(false);
                  tombolRef.current?.focus();
                }
              }}
            >
              Hari ini
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
