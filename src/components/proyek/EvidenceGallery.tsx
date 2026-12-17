"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { bukaLapisan } from "@/components/ui/overlayHistory";
import { IkonPanahKiri, IkonPanahKanan, IkonTutup } from "@/components/ui/Ikon";
import { formatDateShort, formatPercentPlain } from "@/projects/format";
import type { EvidenceItem } from "@/projects/detail";

/**
 * Penampil bukti warga (lightbox).
 *
 * Setiap foto diambil lewat rute server `/api/evidence/...`, yang memeriksa
 * bahwa laporan induknya memang publik. Halaman ini tidak pernah tahu — dan
 * tidak pernah menyebut — lokasi direktori penyimpanan.
 *
 * Yang TIDAK ditampilkan walau tersimpan di basis data: token perangkat,
 * koordinat presisi, catatan moderasi, dan metadata EXIF.
 *
 * Kenapa `<dialog>` + `showModal()` dan bukan modal buatan sendiri: elemen ini
 * dirender ke lapisan teratas peramban, sehingga ia selalu berada di atas header,
 * peta Leaflet, dan tombol Asisten — tanpa perlu menaikkan z-index apa pun. Ia
 * juga tidak bisa terpotong oleh wadah ber-`overflow` atau leluhur bertransformasi,
 * dan penguncian fokus sudah ditangani peramban.
 */

const labelKelas: Record<string, string> = {
  LAYAK: "Bukti layak",
  PERLU_TINJAUAN: "Perlu tinjauan",
  LEMAH: "Bukti lemah",
};

function asalBukti(origin: string): string {
  return origin === "SIMULASI" ? "Data simulasi" : "Kiriman warga (demonstrasi)";
}

export function EvidenceGallery({ items, namaProyek }: { items: EvidenceItem[]; namaProyek: string }) {
  const [terbuka, setTerbuka] = useState<number | null>(null);
  const [gambarSiap, setGambarSiap] = useState(false);
  const [gambarGagal, setGambarGagal] = useState(false);
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const tombolTerakhirRef = useRef<HTMLElement | null>(null);
  const sentuhAwalRef = useRef<{ x: number; y: number } | null>(null);

  const tutup = useCallback(() => {
    setTerbuka(null);
    // Fokus dikembalikan ke tombol galeri yang membukanya, bukan dibiarkan hilang.
    tombolTerakhirRef.current?.focus();
    tombolTerakhirRef.current = null;
  }, []);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog === null) return;
    if (terbuka !== null && !dialog.open) dialog.showModal();
    if (terbuka === null && dialog.open) dialog.close();
  }, [terbuka]);

  /*
   * Kunci gulir latar selama lightbox terbuka. Posisi gulir halaman TIDAK
   * diubah (tidak ada `position: fixed` pada body), jadi saat ditutup pengguna
   * tetap berada di tempat yang sama.
   */
  const sedangTerbuka = terbuka !== null;
  useEffect(() => {
    if (!sedangTerbuka) return;
    const semula = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    // Tombol Asisten disembunyikan lewat atribut di <html>, bukan dengan
    // menaikkan z-index apa pun.
    document.documentElement.setAttribute("data-bukti-terbuka", "true");
    return () => {
      document.body.style.overflow = semula;
      document.documentElement.removeAttribute("data-bukti-terbuka");
    };
  }, [sedangTerbuka]);

  /*
   * Penampil bukti memakai penanganan riwayat yang sama dengan palet pencarian:
   * satu entri riwayat sementara, sehingga tombol Back menutup penampilnya —
   * bukan meninggalkan halaman detail.
   */
  useEffect(() => {
    if (!sedangTerbuka) return;
    return bukaLapisan(() => setTerbuka(null));
  }, [sedangTerbuka]);

  /** Pindah bukti tanpa memutar balik: arah yang tidak tersedia dinonaktifkan. */
  const geser = useCallback(
    (arah: -1 | 1) => {
      setGambarSiap(false);
      setGambarGagal(false);
      setTerbuka((n) => {
        if (n === null) return n;
        const tujuan = n + arah;
        return tujuan < 0 || tujuan >= items.length ? n : tujuan;
      });
    },
    [items.length],
  );

  useEffect(() => {
    if (terbuka === null) return;
    function handleKey(event: KeyboardEvent) {
      if (event.key === "ArrowRight") {
        event.preventDefault();
        geser(1);
      }
      if (event.key === "ArrowLeft") {
        event.preventDefault();
        geser(-1);
      }
    }
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [terbuka, geser]);

  if (items.length === 0) {
    return (
      <p className="proyek-kosong">
        Belum ada bukti foto yang bisa ditampilkan untuk proyek ini. Galeri ini terisi setelah warga
        mengirimkan laporan beserta foto kondisi lapangan.
      </p>
    );
  }

  const aktif = terbuka === null ? null : (items[terbuka] ?? null);
  const adaSebelumnya = terbuka !== null && terbuka > 0;
  const adaBerikutnya = terbuka !== null && terbuka < items.length - 1;

  return (
    <>
      <ul className="bukti-grid">
        {items.map((item, urutan) => (
          <li key={item.storageKey}>
            <button
              type="button"
              className="bukti-item"
              onClick={(event) => {
                tombolTerakhirRef.current = event.currentTarget;
                setGambarSiap(false);
                setGambarGagal(false);
                setTerbuka(urutan);
              }}
              aria-label={`Buka bukti: ${formatDateShort(item.takenAt ?? item.submittedAt)}, dilaporkan ${formatPercentPlain(item.reportedProgress)}`}
            >
              <img
                src={`/api/evidence/${item.storageKey}`}
                alt={`Bukti lapangan proyek, dilaporkan pada ${formatDateShort(item.takenAt ?? item.submittedAt)} dengan estimasi progres ${formatPercentPlain(item.reportedProgress)}`}
                loading="lazy"
                width={640}
                height={480}
              />
              <span className="bukti-meta">
                <span className="bukti-tanggal">{formatDateShort(item.takenAt ?? item.submittedAt)}</span>
                <span className="bukti-angka">{formatPercentPlain(item.reportedProgress)}</span>
              </span>
            </button>
          </li>
        ))}
      </ul>

      <dialog
        ref={dialogRef}
        className="bukti-lightbox"
        onClose={tutup}
        onCancel={(event) => {
          event.preventDefault();
          tutup();
        }}
        /*
         * Klik pada LATAR (::backdrop) menargetkan elemen <dialog> itu sendiri,
         * sedangkan klik di dalam isi menargetkan anaknya. Karena itu penangan
         * klik dipasang di sini: hanya klik yang benar-benar mengenai dialog
         * (yaitu latarnya) yang menutup. Sebelumnya penangan ini dipasang pada
         * div di dalam, sehingga klik latar tidak pernah menutup apa pun.
         */
        onClick={(event) => {
          if (event.target === event.currentTarget) tutup();
        }}
        aria-labelledby="bukti-lightbox-judul"
      >
        {aktif !== null && (
          <div className="bukti-lightbox-isi">
            <header className="bukti-lightbox-kepala">
              <span className="bukti-lightbox-judul-blok">
                <span className="bukti-lightbox-judul" id="bukti-lightbox-judul">
                  Bukti kondisi lapangan
                </span>
                <span className="bukti-lightbox-proyek">{namaProyek}</span>
              </span>
              <button
                type="button"
                className="bukti-lightbox-tutup"
                onClick={tutup}
                aria-label="Tutup penampil bukti"
                title="Tutup"
              >
                <IkonTutup />
              </button>
            </header>

            <div
              className="bukti-lightbox-panggung"
              onTouchStart={(event) => {
                const t = event.touches[0];
                sentuhAwalRef.current = t === undefined ? null : { x: t.clientX, y: t.clientY };
              }}
              onTouchEnd={(event) => {
                const awal = sentuhAwalRef.current;
                sentuhAwalRef.current = null;
                const t = event.changedTouches[0];
                if (awal === null || t === undefined) return;
                const dx = t.clientX - awal.x;
                const dy = t.clientY - awal.y;
                // Geser mendatar yang jelas saja, supaya tidak bentrok dengan gulir.
                if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.5) {
                  geser(dx < 0 ? 1 : -1);
                }
              }}
            >
              {items.length > 1 && (
                <button
                  type="button"
                  className="bukti-lightbox-lompat bukti-lightbox-lompat-kiri"
                  onClick={() => geser(-1)}
                  disabled={!adaSebelumnya}
                  aria-label="Bukti sebelumnya"
                  title="Sebelumnya"
                >
                  <IkonPanahKiri ukuran={18} />
                </button>
              )}

              <figure className="bukti-lightbox-gambar">
                {!gambarSiap && !gambarGagal && <span className="bukti-lightbox-memuat" role="status">Memuat foto…</span>}
                {gambarGagal && <span className="bukti-lightbox-rusak">Foto tidak bisa dimuat.</span>}
                <img
                  key={aktif.storageKey}
                  src={`/api/evidence/${aktif.storageKey}`}
                  alt={`Bukti lapangan proyek, dilaporkan pada ${formatDateShort(aktif.takenAt ?? aktif.submittedAt)} dengan estimasi progres ${formatPercentPlain(aktif.reportedProgress)}`}
                  onLoad={() => setGambarSiap(true)}
                  onError={() => setGambarGagal(true)}
                  style={{ opacity: gambarSiap ? 1 : 0 }}
                />
                {items.length > 1 && (
                  <span className="bukti-lightbox-penghitung" aria-live="polite">
                    {terbuka === null ? "" : `${terbuka + 1} / ${items.length}`}
                  </span>
                )}
              </figure>

              {items.length > 1 && (
                <button
                  type="button"
                  className="bukti-lightbox-lompat bukti-lightbox-lompat-kanan"
                  onClick={() => geser(1)}
                  disabled={!adaBerikutnya}
                  aria-label="Bukti berikutnya"
                  title="Berikutnya"
                >
                  <IkonPanahKanan ukuran={18} />
                </button>
              )}
            </div>

            <dl className="bukti-lightbox-fakta">
              <div>
                <dt>Tanggal laporan</dt>
                <dd>{formatDateShort(aktif.takenAt ?? aktif.submittedAt)}</dd>
              </div>
              <div>
                <dt>Progres dilaporkan</dt>
                <dd>{formatPercentPlain(aktif.reportedProgress)}</dd>
              </div>
              <div>
                <dt>Kelayakan bukti</dt>
                <dd>{labelKelas[aktif.evidenceClass] ?? "Belum dinilai"}</dd>
              </div>
              <div>
                <dt>Sumber</dt>
                <dd>{asalBukti(aktif.origin)}</dd>
              </div>
            </dl>

            {aktif.note !== null && aktif.note.trim().length > 0 && (
              <p className="bukti-lightbox-catatan">{aktif.note}</p>
            )}
          </div>
        )}
      </dialog>
    </>
  );
}
