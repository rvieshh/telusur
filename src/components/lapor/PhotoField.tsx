"use client";

import { useEffect, useRef, useState } from "react";

import { IkonGaleri, IkonKamera, IkonSilang, IkonTambahFoto } from "@/components/ui/Ikon";

export type ItemFoto = { id: string; file: File; url: string };

/** Apakah perangkat ini menunjuk dengan jari (ponsel/tablet), bukan tetikus. */
function perangkatSentuh(): boolean {
  if (typeof window === "undefined") return false;
  return window.matchMedia("(pointer: coarse)").matches;
}

/**
 * Bidang foto laporan — SATU komponen unggah, bukan dua tombol sumber terpisah.
 *
 * Di desktop, menekan daerah unggah langsung membuka pemilih berkas dan daerah
 * itu juga menerima berkas yang digeser ke atasnya. Di perangkat sentuh, pilihan
 * sumber yang eksplisit memang dibutuhkan, jadi menekan daerah unggah membuka
 * lembar sumber berisi "Ambil foto" dan "Pilih dari galeri".
 *
 * Kedua input tetap ada di dalam DOM (kamera memakai `capture="environment"`,
 * galeri memakai `multiple`) supaya perilaku aslinya tidak hilang — yang
 * berubah hanya cara memicunya.
 *
 * Peringatan yang ditulis di antarmuka: memilih atau memotret berkas TIDAK
 * membuktikan kapan atau di mana foto itu diambil.
 */
export function PhotoField({
  berkas,
  onUbah,
  batasJumlah,
  batasBytes,
}: {
  berkas: ItemFoto[];
  onUbah: (berkas: ItemFoto[]) => void;
  batasJumlah: number;
  batasBytes: number;
}) {
  const [pesan, setPesan] = useState<string | null>(null);
  const [seretDiAtas, setSeretDiAtas] = useState(false);
  const [lembarSumber, setLembarSumber] = useState(false);
  const kameraRef = useRef<HTMLInputElement | null>(null);
  const galeriRef = useRef<HTMLInputElement | null>(null);

  // Objek URL adalah sumber daya peramban; harus dilepas saat berkasnya dibuang
  // atau komponennya dilepas, kalau tidak memori halamannya membengkak.
  useEffect(() => {
    return () => {
      for (const item of berkas) {
        URL.revokeObjectURL(item.url);
      }
    };
  }, [berkas]);

  function terimaDaftar(daftar: FileList | null) {
    if (daftar === null) return;
    const baru: ItemFoto[] = [];
    const galat: string[] = [];
    let total = berkas.length;

    for (const file of Array.from(daftar)) {
      if (total >= batasJumlah) {
        galat.push(`Maksimal ${batasJumlah} foto per laporan.`);
        break;
      }
      if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
        galat.push(`“${file.name}” bukan JPEG, PNG, atau WebP.`);
        continue;
      }
      if (file.size > batasBytes) {
        galat.push(
          `“${file.name}” melebihi batas ${(batasBytes / 1024 / 1024).toFixed(1).replace(".", ",")} MB.`,
        );
        continue;
      }
      baru.push({
        id: `${file.name}-${file.size}-${file.lastModified}-${Math.random().toString(36).slice(2, 8)}`,
        file,
        url: URL.createObjectURL(file),
      });
      total += 1;
    }

    setPesan(galat.length > 0 ? galat.join(" ") : null);
    if (baru.length > 0) {
      onUbah([...berkas, ...baru]);
    }
  }

  function buang(id: string) {
    const dibuang = berkas.find((item) => item.id === id);
    if (dibuang !== undefined) {
      URL.revokeObjectURL(dibuang.url);
    }
    onUbah(berkas.filter((item) => item.id !== id));
    setPesan(null);
  }

  /** Menekan daerah unggah: desktop langsung ke pemilih berkas, sentuh ke lembar sumber. */
  function pemicuUnggah() {
    if (perangkatSentuh()) {
      setLembarSumber(true);
      return;
    }
    galeriRef.current?.click();
  }

  const penuh = berkas.length >= batasJumlah;

  return (
    <div className="lapor-foto">
      {/* Dua input asli tetap ada; hanya cara memicunya yang berubah. */}
      <input
        ref={kameraRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="visually-hidden"
        tabIndex={-1}
        onChange={(event) => {
          terimaDaftar(event.target.files);
          event.target.value = "";
        }}
      />
      <input
        ref={galeriRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        multiple
        className="visually-hidden"
        tabIndex={-1}
        onChange={(event) => {
          terimaDaftar(event.target.files);
          event.target.value = "";
        }}
      />

      {berkas.length === 0 ? (
        <button
          type="button"
          className={`lapor-unggah${seretDiAtas ? " is-seret" : ""}`}
          onClick={pemicuUnggah}
          onDragOver={(event) => {
            event.preventDefault();
            setSeretDiAtas(true);
          }}
          onDragLeave={() => setSeretDiAtas(false)}
          onDrop={(event) => {
            event.preventDefault();
            setSeretDiAtas(false);
            terimaDaftar(event.dataTransfer.files);
          }}
        >
          <span className="lapor-unggah-ikon" aria-hidden="true">
            <IkonTambahFoto />
          </span>
          <span className="lapor-unggah-judul">Tambahkan foto</span>
          <span className="lapor-unggah-cara">
            Ketuk untuk memilih, atau geser berkas ke sini. Di ponsel Anda bisa memakai kamera.
          </span>
          <span className="lapor-unggah-batas">
            JPEG, PNG, atau WebP · maksimal {batasJumlah} foto · {batasBytes / 1024 / 1024} MB per foto
          </span>
        </button>
      ) : (
        <div className="lapor-foto-isi">
          <ul className="lapor-pratinjau">
            {berkas.map((item, urutan) => (
              <li key={item.id}>
                <figure>
                  <img
                    src={item.url}
                    alt={`Pratinjau foto ${urutan + 1} yang akan dikirim`}
                    width={320}
                    height={240}
                  />
                  <button
                    type="button"
                    className="lapor-pratinjau-buang"
                    onClick={() => buang(item.id)}
                    aria-label={`Hapus foto ${urutan + 1}`}
                  >
                    <IkonSilang />
                  </button>
                </figure>
              </li>
            ))}
            {!penuh && (
              <li>
                <button type="button" className="lapor-pratinjau-tambah" onClick={pemicuUnggah}>
                  <span aria-hidden="true">
                    <IkonTambahFoto />
                  </span>
                  Tambah foto
                </button>
              </li>
            )}
          </ul>
          <p className="lapor-foto-hitung" aria-live="polite">
            {berkas.length} dari {batasJumlah} foto
          </p>
        </div>
      )}

      {pesan !== null && (
        <p className="lapor-galat" role="alert">
          {pesan}
        </p>
      )}

      <p className="lapor-catatan-bidang">
        Memilih atau memotret berkas tidak membuktikan kapan dan di mana foto diambil. Waktu kirim
        dicatat server; metadata pribadi (termasuk lokasi GPS di dalam foto) dibuang sebelum berkas
        disimpan.
      </p>

      {/* Lembar pilihan sumber untuk perangkat sentuh. */}
      <dialog
        className="lapor-sumber"
        open={lembarSumber}
        aria-label="Pilih sumber foto"
        onClick={(event) => {
          // Klik pada latar menargetkan <dialog> itu sendiri.
          if (event.target === event.currentTarget) setLembarSumber(false);
        }}
        onClose={() => setLembarSumber(false)}
      >
        <div className="lapor-sumber-isi">
          <p className="lapor-sumber-judul">Ambil dari mana?</p>
          <button
            type="button"
            className="lapor-sumber-pilihan"
            onClick={() => {
              setLembarSumber(false);
              kameraRef.current?.click();
            }}
          >
            <span aria-hidden="true">
              <IkonKamera />
            </span>
            Ambil foto
          </button>
          <button
            type="button"
            className="lapor-sumber-pilihan"
            onClick={() => {
              setLembarSumber(false);
              galeriRef.current?.click();
            }}
          >
            <span aria-hidden="true">
              <IkonGaleri />
            </span>
            Pilih dari galeri
          </button>
          <button type="button" className="lapor-sumber-batal" onClick={() => setLembarSumber(false)}>
            Batal
          </button>
        </div>
      </dialog>
    </div>
  );
}
