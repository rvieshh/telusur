"use client";

/**
 * Pemilih perkiraan progress pembangunan.
 *
 * Nilai awalnya KOSONG, bukan 0 — slider yang belum disentuh tidak boleh
 * terkirim sebagai "belum dimulai". Server juga menolak nilai kosong, jadi
 * aturan ini tidak bergantung pada peramban saja.
 */
export function ProgressField({
  nilai,
  onUbah,
}: {
  nilai: number | null;
  onUbah: (nilai: number | null) => void;
}) {
  const acuan: { nilai: number; label: string }[] = [
    { nilai: 0, label: "Belum dimulai" },
    { nilai: 25, label: "Tahap awal" },
    { nilai: 50, label: "Setengah selesai" },
    { nilai: 75, label: "Hampir selesai" },
    { nilai: 100, label: "Selesai" },
  ];

  function labelUntuk(angka: number): string {
    let terdekat = acuan[0];
    for (const item of acuan) {
      if (item !== undefined && Math.abs(item.nilai - angka) <= Math.abs((terdekat?.nilai ?? 0) - angka)) {
        terdekat = item;
      }
    }
    return terdekat?.label ?? "";
  }

  return (
    <div className="lapor-progress">
      <p className="lapor-progress-nilai">
        {nilai === null ? (
          <span className="lapor-progress-belum">Belum dipilih</span>
        ) : (
          <>
            <span className="lapor-progress-angka">{nilai}%</span>
            <span className="lapor-progress-label">{labelUntuk(nilai)}</span>
          </>
        )}
      </p>

      <input
        type="range"
        min={0}
        max={100}
        step={1}
        value={nilai ?? 50}
        aria-label="Perkiraan progress pembangunan dalam persen"
        aria-valuetext={nilai === null ? "Belum dipilih" : `${nilai} persen, ${labelUntuk(nilai)}`}
        onChange={(event) => onUbah(Number(event.target.value))}
      />

      <div className="lapor-progress-acuan" aria-hidden="true">
        {acuan.map((item) => (
          <span key={item.nilai} className={nilai === item.nilai ? "is-aktif" : undefined}>
            <b>{item.nilai}%</b> {item.label}
          </span>
        ))}
      </div>

      <div className="lapor-progress-tepat">
        <label>
          <span>Angka tepat (0–100)</span>
          <input
            type="number"
            min={0}
            max={100}
            step={1}
            value={nilai ?? ""}
            inputMode="numeric"
            onChange={(event) => {
              const teks = event.target.value;
              onUbah(teks === "" ? null : Math.max(0, Math.min(100, Number(teks))));
            }}
            onKeyDown={(event) => {
              // Panah atas/bawah diatur peramban untuk input angka; tidak perlu
              // penanganan khusus di sini.
              void event;
            }}
          />
        </label>
        {nilai !== null && (
          <button type="button" className="lapor-batal-pilih" onClick={() => onUbah(null)}>
            Kosongkan pilihan
          </button>
        )}
      </div>
    </div>
  );
}
