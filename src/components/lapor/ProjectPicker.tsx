"use client";

import { useEffect, useMemo, useRef, useState } from "react";

import { IkonCari, IkonSilang } from "@/components/ui/Ikon";
import type { ProjectOption } from "@/components/lapor/types";

/**
 * Pemilih proyek yang bisa dicari.
 *
 * Tata letak kotak cari memakai satu wadah flex: ikon di kiri, input di tengah,
 * tombol bersihkan dan panah di kanan. Ikon TIDAK boleh jadi elemen sebaris
 * tersendiri — kalau begitu ia jatuh ke barisnya sendiri di atas input dan
 * kotak cari terbaca sebagai dua kontrol terpisah. Kesalahan itu pernah terjadi
 * di halaman ini dan terukur: ikon 535-553px, input baru mulai 553px.
 *
 * Daftar hasilnya satu kolom daftar, bukan kumpulan kartu: nama di baris
 * pertama, desa+kecamatan di baris kedua, dan status pemantauan di blok
 * tersendiri yang rata kanan. Status TIDAK pernah menempel pada nama atau
 * lokasi, jadi nama proyek panjang tetap terbaca.
 *
 * Data tetap berasal dari server (basis data), bukan pencarian di peramban.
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
  const [sorot, setSorot] = useState(0);
  const kotakRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const daftarRef = useRef<HTMLUListElement | null>(null);

  const hasil = useMemo(() => {
    const kata = cari.trim().toLowerCase();
    const daftar =
      kata === ""
        ? opsi
        : opsi.filter((item) =>
            [item.name, item.desa, item.kecamatan, item.categoryLabel]
              .join(" ")
              .toLowerCase()
              .includes(kata),
          );
    return daftar.slice(0, 40);
  }, [opsi, cari]);

  // Klik di luar menutup daftar. Tanpa ini daftarnya menggantung di halaman.
  useEffect(() => {
    if (!terbuka) return;
    function diLuar(kejadian: MouseEvent) {
      if (kotakRef.current !== null && !kotakRef.current.contains(kejadian.target as Node)) {
        setTerbuka(false);
      }
    }
    document.addEventListener("mousedown", diLuar);
    return () => document.removeEventListener("mousedown", diLuar);
  }, [terbuka]);

  // Sorotan tidak boleh menunjuk baris yang tidak ada lagi.
  useEffect(() => {
    setSorot((n) => (n >= hasil.length ? 0 : n));
  }, [hasil.length]);

  // Baris tersorot ikut tergulir ke dalam pandangan.
  useEffect(() => {
    if (!terbuka || daftarRef.current === null) return;
    const baris = daftarRef.current.querySelectorAll("li")[sorot];
    baris?.scrollIntoView({ block: "nearest" });
  }, [sorot, terbuka]);

  function pilih(proyek: ProjectOption) {
    onPilih(proyek);
    setCari("");
    setTerbuka(false);
  }

  function papanTik(kejadian: React.KeyboardEvent<HTMLInputElement>) {
    if (kejadian.key === "Escape") {
      setTerbuka(false);
      inputRef.current?.blur();
      return;
    }
    if (kejadian.key === "ArrowDown" || kejadian.key === "ArrowUp") {
      kejadian.preventDefault();
      if (!terbuka) {
        setTerbuka(true);
        return;
      }
      const arah = kejadian.key === "ArrowDown" ? 1 : -1;
      setSorot((n) => (hasil.length === 0 ? 0 : (n + arah + hasil.length) % hasil.length));
      return;
    }
    if (kejadian.key === "Enter") {
      const item = hasil[sorot];
      if (terbuka && item !== undefined) {
        kejadian.preventDefault();
        pilih(item);
      }
    }
  }

  if (terpilih !== null) {
    return (
      <div className="lapor-proyek-terpilih">
        <div className="lapor-proyek-kepala">
          <div className="lapor-proyek-identitas">
            <p className="lapor-proyek-nama">{terpilih.name}</p>
            <p className="lapor-proyek-meta">
              {terpilih.categoryLabel} · {terpilih.desa}, Kecamatan {terpilih.kecamatan}
            </p>
          </div>
          <button type="button" className="lapor-ganti" onClick={() => onPilih(null)}>
            Ganti proyek
          </button>
        </div>
        <dl className="lapor-proyek-angka">
          <div>
            <dt>Progress resmi</dt>
            <dd>{terpilih.officialProgress}%</dd>
          </div>
          <div>
            <dt>Estimasi warga</dt>
            <dd>
              {terpilih.communityProgress === null ? "Menunggu verifikasi" : `${terpilih.communityProgress}%`}
            </dd>
          </div>
          <div>
            <dt>Status pemantauan</dt>
            <dd className={terpilih.statusClass}>
              <span className={`lapor-dot ${terpilih.statusDotClass}`} aria-hidden="true" />
              {terpilih.statusLabel}
            </dd>
          </div>
        </dl>
      </div>
    );
  }

  const idOpsi = (nomor: number) => `proyek-opsi-${nomor}`;

  return (
    <div className="lapor-pemilih" ref={kotakRef}>
      {pesanPeringatan !== null && <p className="lapor-peringatan">{pesanPeringatan}</p>}

      <div className={`lapor-cari${terbuka ? " is-terbuka" : ""}`}>
        <span className="lapor-cari-ikon" aria-hidden="true">
          <IkonCari />
        </span>
        <input
          ref={inputRef}
          type="text"
          value={cari}
          placeholder="Cari nama proyek, desa, atau kecamatan"
          onChange={(event) => {
            setCari(event.target.value);
            setSorot(0);
            setTerbuka(true);
          }}
          onFocus={() => setTerbuka(true)}
          onKeyDown={papanTik}
          role="combobox"
          aria-expanded={terbuka}
          aria-controls="daftar-proyek"
          aria-autocomplete="list"
          aria-activedescendant={terbuka && hasil.length > 0 ? idOpsi(sorot) : undefined}
          autoComplete="off"
          spellCheck={false}
        />
        {cari !== "" && (
          <button
            type="button"
            className="lapor-cari-aksi"
            aria-label="Bersihkan pencarian"
            onClick={() => {
              setCari("");
              setSorot(0);
              inputRef.current?.focus();
              setTerbuka(true);
            }}
          >
            <IkonSilang ukuran={14} />
          </button>
        )}
        <span className={`lapor-cari-panah${terbuka ? " is-terbuka" : ""}`} aria-hidden="true" />
      </div>

      {terbuka && (
        <div className="lapor-hasil-wadah">
          <p className="lapor-hasil-hitung" aria-live="polite">
            {hasil.length === 0 ? "Tidak ada hasil" : `${hasil.length} proyek${cari.trim() !== "" ? " cocok" : ""}`}
          </p>
          <ul
            className="lapor-hasil"
            id="daftar-proyek"
            role="listbox"
            aria-label="Hasil pencarian proyek"
            ref={daftarRef}
          >
            {hasil.length === 0 ? (
              <li className="lapor-hasil-kosong">
                Tidak ada proyek yang cocok. Coba kata lain, atau lihat peta proyek di beranda.
              </li>
            ) : (
              hasil.map((item, nomor) => (
                <li
                  key={item.slug}
                  id={idOpsi(nomor)}
                  role="option"
                  aria-selected={nomor === sorot}
                  className={nomor === sorot ? "is-sorot" : undefined}
                  onMouseEnter={() => setSorot(nomor)}
                >
                  <button type="button" className="lapor-hasil-item" onClick={() => pilih(item)} tabIndex={-1}>
                    <span className="lapor-hasil-teks">
                      <span className="lapor-hasil-nama">{item.name}</span>
                      <span className="lapor-hasil-meta">
                        {item.desa}, Kec. {item.kecamatan}
                      </span>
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
        </div>
      )}

      <p className="lapor-catatan-bidang">
        Data proyek berasal dari basis data Telusur — proyek simulasi untuk demonstrasi lomba.
      </p>
    </div>
  );
}
