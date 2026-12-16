"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Widget Cloudflare Turnstile.
 *
 * Ditulis sendiri tanpa paket tambahan: skrip resmi Cloudflare dimuat sekali,
 * lalu widgetnya digambar ke dalam wadah kita. Kunci SITUS memang publik dan
 * diterima sebagai prop; ⛔ kunci RAHASIA tidak pernah ada di sisi peramban —
 * pemeriksaan tokennya dilakukan server di `src/reports/turnstile.ts`.
 *
 * Kalau kunci situs belum dipasang, komponen ini TIDAK menggambar apa pun dan
 * aplikasi memberi tahu bahwa lapisan ini belum aktif. Diam-diam melewati
 * pemeriksaan bukan pilihan.
 */

type Props = {
  kunciSitus: string;
  /** Dipanggil setiap token berubah ("" saat kedaluwarsa atau direset). */
  onToken: (token: string) => void;
  /** Bertambah untuk memaksa widget meminta tantangan baru. */
  resetPenanda: number;
};

declare global {
  interface Window {
    turnstile?: {
      render: (wadah: HTMLElement, opsi: Record<string, unknown>) => string;
      reset: (id?: string) => void;
      remove: (id: string) => void;
    };
  }
}

const SKRIP = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";

export function Turnstile({ kunciSitus, onToken, resetPenanda }: Props) {
  const wadahRef = useRef<HTMLDivElement | null>(null);
  const idWidget = useRef<string | null>(null);
  const [galatMuat, setGalatMuat] = useState(false);

  useEffect(() => {
    let dibatalkan = false;

    const gambar = () => {
      if (dibatalkan || wadahRef.current === null || window.turnstile === undefined) {
        return;
      }
      if (idWidget.current !== null) {
        return;
      }
      idWidget.current = window.turnstile.render(wadahRef.current, {
        sitekey: kunciSitus,
        // "auto" mengikuti tema sistem/peramban — situs ini punya tema terang
        // dan gelap, jadi widgetnya tidak boleh menabrak salah satunya.
        theme: "auto",
        language: "id",
        action: "lapor",
        callback: (token: string) => onToken(token),
        "expired-callback": () => onToken(""),
        "error-callback": () => {
          onToken("");
          setGalatMuat(true);
        },
      });
    };

    if (window.turnstile !== undefined) {
      gambar();
    } else {
      const adaSkrip = document.querySelector<HTMLScriptElement>(`script[src^="${SKRIP}"]`);
      if (adaSkrip === null) {
        const skrip = document.createElement("script");
        skrip.src = SKRIP;
        skrip.async = true;
        skrip.defer = true;
        skrip.addEventListener("load", gambar);
        skrip.addEventListener("error", () => setGalatMuat(true));
        document.head.appendChild(skrip);
      } else {
        adaSkrip.addEventListener("load", gambar);
      }
    }

    return () => {
      dibatalkan = true;
      if (idWidget.current !== null && window.turnstile !== undefined) {
        window.turnstile.remove(idWidget.current);
        idWidget.current = null;
      }
    };
  }, [kunciSitus, onToken]);

  // Tantangan baru setelah kiriman gagal atau selesai. Token Turnstile sekali
  // pakai, jadi yang lama memang harus dibuang.
  useEffect(() => {
    if (resetPenanda === 0) {
      return;
    }
    onToken("");
    if (idWidget.current !== null && window.turnstile !== undefined) {
      window.turnstile.reset(idWidget.current);
    }
  }, [resetPenanda, onToken]);

  if (galatMuat) {
    return (
      <p className="lapor-catatan">
        Pemeriksaan keamanan tidak bisa dimuat. Muat ulang halaman ini sebelum mengirim laporan.
      </p>
    );
  }

  return <div className="lapor-turnstile" ref={wadahRef} />;
}
