"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { bukaLapisan } from "@/components/ui/overlayHistory";
import { formatDateShort, formatPercentPlain } from "@/projects/format";
import type { EvidenceItem } from "@/projects/detail";

/**
 * Galeri bukti warga.
 *
 * Setiap foto diambil lewat rute server `/api/evidence/...`, yang memeriksa
 * bahwa laporan induknya memang publik. Halaman ini tidak pernah tahu — dan
 * tidak pernah menyebut — lokasi direktori penyimpanan.
 *
 * Yang TIDAK ditampilkan walau tersimpan di basis data: token perangkat,
 * koordinat presisi, catatan moderasi, dan metadata EXIF.
 */

const labelKelas: Record<string, string> = {
  LAYAK: "Bukti layak",
  PERLU_TINJAUAN: "Perlu tinjauan",
  LEMAH: "Bukti lemah",
};

function asalBukti(origin: string): string {
  return origin === "SIMULASI" ? "Data simulasi" : "Kiriman warga (demonstrasi)";
}

export function EvidenceGallery({ items }: { items: EvidenceItem[] }) {
  const [terbuka, setTerbuka] = useState<number | null>(null);
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const tombolTerakhirRef = useRef<HTMLElement | null>(null);

  const tutup = useCallback(() => {
    setTerbuka(null);
    // Fokus dikembalikan ke tombol yang membukanya, bukan dibiarkan hilang.
    tombolTerakhirRef.current?.focus();
    tombolTerakhirRef.current = null;
  }, []);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog === null) {
      return;
    }
    if (terbuka !== null && !dialog.open) {
      dialog.showModal();
    }
    if (terbuka === null && dialog.open) {
      dialog.close();
    }
  }, [terbuka]);

  /*
   * Penampil bukti memakai penanganan riwayat yang sama dengan palet pencarian:
   * satu entri riwayat sementara, sehingga tombol Back menutup penampilnya —
   * bukan meninggalkan halaman detail. Entri itu dilepas saat penampil ditutup
   * lewat jalan apa pun (Escape, tombol Tutup, atau Back).
   */
  const sedangTerbuka = terbuka !== null;
  useEffect(() => {
    if (!sedangTerbuka) {
      return;
    }
    return bukaLapisan(() => setTerbuka(null));
  }, [sedangTerbuka]);

  useEffect(() => {
    if (terbuka === null) {
      return;
    }
    function handleKey(event: KeyboardEvent) {
      if (event.key === "ArrowRight") {
        setTerbuka((n) => (n === null ? n : (n + 1) % items.length));
      }
      if (event.key === "ArrowLeft") {
        setTerbuka((n) => (n === null ? n : (n - 1 + items.length) % items.length));
      }
    }
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [terbuka, items.length]);

  if (items.length === 0) {
    return (
      <p className="proyek-kosong">
        Belum ada bukti foto yang bisa ditampilkan untuk proyek ini. Galeri ini terisi setelah warga
        mengirimkan laporan beserta foto kondisi lapangan.
      </p>
    );
  }

  const aktif = terbuka === null ? null : (items[terbuka] ?? null);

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
                setTerbuka(urutan);
              }}
              aria-label={`Buka bukti: ${formatDateShort(item.takenAt ?? item.submittedAt)}, dilaporkan ${formatPercentPlain(item.reportedProgress)}`}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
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
        className="bukti-viewer"
        onClose={tutup}
        onCancel={(event) => {
          event.preventDefault();
          tutup();
        }}
        aria-label="Penampil bukti"
      >
        {aktif !== null && (
          <div className="bukti-viewer-isi">
            <figure>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={`/api/evidence/${aktif.storageKey}`}
                alt={`Bukti lapangan proyek, dilaporkan pada ${formatDateShort(aktif.takenAt ?? aktif.submittedAt)} dengan estimasi progres ${formatPercentPlain(aktif.reportedProgress)}`}
              />
              <figcaption>
                <span>
                  {formatDateShort(aktif.takenAt ?? aktif.submittedAt)} · dilaporkan{" "}
                  {formatPercentPlain(aktif.reportedProgress)}
                </span>
                <span className="bukti-viewer-tanda">
                  {labelKelas[aktif.evidenceClass] ?? "Belum dinilai"} · {asalBukti(aktif.origin)}
                </span>
                {aktif.note !== null && aktif.note.trim().length > 0 && (
                  <span className="bukti-viewer-catatan">“{aktif.note}”</span>
                )}
              </figcaption>
            </figure>

            <div className="bukti-viewer-kendali">
              <button
                type="button"
                onClick={() => setTerbuka((n) => (n === null ? n : (n - 1 + items.length) % items.length))}
                aria-label="Bukti sebelumnya"
              >
                ← Sebelumnya
              </button>
              <span aria-live="polite">
                {terbuka === null ? "" : `${terbuka + 1} dari ${items.length}`}
              </span>
              <button
                type="button"
                onClick={() => setTerbuka((n) => (n === null ? n : (n + 1) % items.length))}
                aria-label="Bukti berikutnya"
              >
                Berikutnya →
              </button>
              <button type="button" className="bukti-viewer-tutup" onClick={tutup}>
                Tutup
              </button>
            </div>
          </div>
        )}
      </dialog>
    </>
  );
}
