"use client";

import { useId } from "react";

/** Lima acuan tetap yang jawabannya bisa dibaca tanpa menghitung. */
const ACUAN: { nilai: number; label: string }[] = [
  { nilai: 0, label: "Belum dimulai" },
  { nilai: 25, label: "Tahap awal" },
  { nilai: 50, label: "Setengah selesai" },
  { nilai: 75, label: "Hampir selesai" },
  { nilai: 100, label: "Selesai" },
];

function labelUntuk(angka: number): string {
  let terdekat = ACUAN[0];
  for (const item of ACUAN) {
    if (item !== undefined && Math.abs(item.nilai - angka) <= Math.abs((terdekat?.nilai ?? 0) - angka)) {
      terdekat = item;
    }
  }
  return terdekat?.label ?? "";
}

/**
 * Kontrol perkiraan progress pembangunan.
 *
 * Nilai awalnya KOSONG, bukan 0 dan bukan 50 — slider yang belum disentuh tidak
 * boleh terkirim sebagai "belum dimulai", dan ibu jari yang diam di tengah tidak
 * boleh terbaca sebagai "50% sudah dipilih". Karena itu nilainya diwakili
 * `<input type="number">` yang memang kosong, sedangkan slidernya baru muncul
 * setelah pengguna menyentuh atau memilih salah satu acuan.
 *
 * 0% tetap bisa dipilih dengan sengaja, lewat slider, tombol acuan, atau angka.
 */
export function ProgressField({
  nilai,
  onUbah,
}: {
  nilai: number | null;
  onUbah: (nilai: number | null) => void;
}) {
  const id = useId();
  const belumDipilih = nilai === null;

  return (
    <div className={`lapor-progress${belumDipilih ? " is-belum" : ""}`}>
      <div className="lapor-progress-kepala">
        <p className="lapor-progress-nilai">
          {belumDipilih ? (
            <span className="lapor-progress-belum">Belum dipilih</span>
          ) : (
            <>
              <span className="lapor-progress-angka">{nilai}%</span>
              <span className="lapor-progress-label">{labelUntuk(nilai)}</span>
            </>
          )}
        </p>

        <div className="lapor-progress-angka-tepat">
          <label htmlFor={`${id}-tepat`}>Angka tepat</label>
          <span className="lapor-progress-kotak">
            <input
              id={`${id}-tepat`}
              type="number"
              min={0}
              max={100}
              step={1}
              value={nilai ?? ""}
              inputMode="numeric"
              placeholder="—"
              aria-label="Angka perkiraan progress 0 sampai 100"
              onChange={(event) => {
                const teks = event.target.value;
                onUbah(teks === "" ? null : Math.max(0, Math.min(100, Math.round(Number(teks)))));
              }}
            />
            <span aria-hidden="true">%</span>
          </span>
        </div>
      </div>

      <input
        className="lapor-progress-slider"
        type="range"
        min={0}
        max={100}
        step={1}
        value={nilai ?? 0}
        aria-label="Perkiraan progress pembangunan dalam persen"
        aria-valuetext={belumDipilih ? "Belum dipilih" : `${nilai} persen, ${labelUntuk(nilai)}`}
        onChange={(event) => onUbah(Number(event.target.value))}
      />

      <div className="lapor-progress-acuan">
        {ACUAN.map((item) => (
          <button
            key={item.nilai}
            type="button"
            className={`lapor-progress-tanda${nilai === item.nilai ? " is-aktif" : ""}`}
            aria-pressed={nilai === item.nilai}
            onClick={() => onUbah(item.nilai)}
          >
            <b>{item.nilai}%</b>
            <span>{item.label}</span>
          </button>
        ))}
      </div>

      {!belumDipilih && (
        <button type="button" className="lapor-batal-pilih" onClick={() => onUbah(null)}>
          Kosongkan pilihan
        </button>
      )}
    </div>
  );
}
