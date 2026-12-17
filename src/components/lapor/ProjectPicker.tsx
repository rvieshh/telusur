"use client";

import { useMemo, useState } from "react";

import { IkonCari } from "@/components/ui/Ikon";
import type { ProjectOption } from "@/components/lapor/types";

/**
 * Pemilih proyek yang bisa dicari.
 *
 * Memakai pola pencarian yang sudah ada di proyek ini: kotak teks + daftar
 * hasil yang disaring di sisi klien dari data yang sudah dikirim server. Tidak
 * ada kueri basis data dari peramban, dan tidak ada `<select>` bawaan — daftar
 * pilihannya digambar sendiri supaya ikut tema terang dan gelap.
 */
export function ProjectPicker({
  opsi,
  terpilih,
  onPilih,
  pesanPeringatan,
}: {
  opsi: ProjectOption[];
  terpilih: ProjectOption | null;
  onPilih: (proyek: ProjectOption | null) => void;
  pesanPeringatan: string | null;
}) {
  const [cari, setCari] = useState("");
  const [terbuka, setTerbuka] = useState(false);

  const hasil = useMemo(() => {
    const kata = cari.trim().toLowerCase();
    const daftar = kata === ""
      ? opsi
      : opsi.filter((item) =>
          [item.name, item.desa, item.kecamatan, item.categoryLabel]
            .join(" ")
            .toLowerCase()
            .includes(kata),
        );
    return daftar.slice(0, 8);
  }, [opsi, cari]);

  if (terpilih !== null) {
    return (
      <div className="lapor-proyek-terpilih">
        <p className="lapor-proyek-nama">{terpilih.name}</p>
        <p className="lapor-proyek-meta">
          {terpilih.categoryLabel} · {terpilih.desa}, Kecamatan {terpilih.kecamatan}
        </p>
        <dl className="lapor-proyek-angka">
          <div>
            <dt>Progress resmi</dt>
            <dd>{terpilih.officialProgress}%</dd>
          </div>
          <div>
            <dt>Estimasi warga</dt>
            <dd>{terpilih.communityProgress === null ? "belum ada data" : `${terpilih.communityProgress}%`}</dd>
          </div>
          <div>
            <dt>Status pemantauan</dt>
            <dd className={terpilih.statusClass}>
              <span className={`lapor-dot ${terpilih.statusDotClass}`} aria-hidden="true" />
              {terpilih.statusLabel}
            </dd>
          </div>
        </dl>
        <button type="button" className="lapor-ganti" onClick={() => onPilih(null)}>
          Ganti proyek
        </button>
      </div>
    );
  }

  return (
    <div className="lapor-pemilih">
      {pesanPeringatan !== null && <p className="lapor-peringatan">{pesanPeringatan}</p>}

      <label className="lapor-cari">
        <span className="visually-hidden">Cari proyek</span>
        <span className="lapor-cari-ikon" aria-hidden="true">
          <IkonCari />
        </span>
        <input
          type="search"
          value={cari}
          placeholder="Cari nama proyek, desa, atau kecamatan"
          onChange={(event) => {
            setCari(event.target.value);
            setTerbuka(true);
          }}
          onFocus={() => setTerbuka(true)}
          role="combobox"
          aria-expanded={terbuka}
          aria-controls="daftar-proyek"
          autoComplete="off"
        />
      </label>

      {terbuka && (
        <ul className="lapor-hasil" id="daftar-proyek" role="listbox" aria-label="Hasil pencarian proyek">
          {hasil.length === 0 ? (
            <li className="lapor-hasil-kosong">
              Tidak ada proyek yang cocok. Coba kata lain, atau lihat peta proyek di beranda.
            </li>
          ) : (
            hasil.map((item) => (
              <li key={item.slug} role="option" aria-selected={false}>
                <button type="button" className="lapor-hasil-item" onClick={() => onPilih(item)}>
                  <span className="lapor-hasil-nama">{item.name}</span>
                  <span className="lapor-hasil-meta">
                    {item.desa}, Kec. {item.kecamatan}
                  </span>
                  <span className={`lapor-hasil-status ${item.statusClass}`}>
                    <span className={`lapor-dot ${item.statusDotClass}`} aria-hidden="true" />
                    {item.statusLabel}
                  </span>
                </button>
              </li>
            ))
          )}
        </ul>
      )}

      <p className="lapor-catatan-bidang">
        Data proyek berasal dari basis data Telusur — proyek simulasi untuk demonstrasi lomba.
      </p>
    </div>
  );
}
