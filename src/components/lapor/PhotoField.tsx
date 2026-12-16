"use client";

import { useEffect, useRef, useState } from "react";

export type ItemFoto = { id: string; file: File; url: string };

/**
 * Bidang foto laporan.
 *
 * Dua tindakan yang sengaja dipisah dan diberi label berbeda — "Ambil Foto"
 * (membuka kamera di ponsel lewat `capture`) dan "Pilih dari Galeri" — supaya
 * pelapor tahu mana yang sedang ia lakukan. Kalau kamera tidak tersedia,
 * peramban akan membuka pemilih berkas biasa dengan sendirinya.
 *
 * Peringatan yang ditulis di antarmuka: memilih berkas TIDAK membuktikan kapan
 * atau di mana foto itu diambil. Karena itu waktu pemotretan tidak pernah
 * diklaim sebagai waktu kejadian di basis data.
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
    if (daftar === null) {
      return;
    }
    const baru: ItemFoto[] = [];
    const galat: string[] = [];
    let total = berkas.length;

    for (const file of Array.from(daftar)) {
      if (total >= batasJumlah) {
        galat.push(`Maksimal ${batasJumlah} foto per laporan.`);
        break;
      }
      if (!file.type.startsWith("image/")) {
        galat.push(`“${file.name}” bukan berkas gambar.`);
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
    const sisa = berkas.filter((item) => item.id !== id);
    const dibuang = berkas.find((item) => item.id === id);
    if (dibuang !== undefined) {
      URL.revokeObjectURL(dibuang.url);
    }
    onUbah(sisa);
    setPesan(null);
  }

  return (
    <div className="lapor-foto">
      <div className="lapor-foto-aksi">
        <button
          type="button"
          className="btn btn-secondary"
          onClick={() => kameraRef.current?.click()}
          disabled={berkas.length >= batasJumlah}
        >
          Ambil Foto
        </button>
        <button
          type="button"
          className="btn btn-secondary"
          onClick={() => galeriRef.current?.click()}
          disabled={berkas.length >= batasJumlah}
        >
          Pilih dari Galeri
        </button>
        <span className="lapor-foto-hitung">
          {berkas.length} dari {batasJumlah} foto
        </span>
      </div>

      <input
        ref={kameraRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="visually-hidden"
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
        onChange={(event) => {
          terimaDaftar(event.target.files);
          event.target.value = "";
        }}
      />

      {pesan !== null && (
        <p className="lapor-galat" role="alert">
          {pesan}
        </p>
      )}

      {berkas.length === 0 ? (
        <p className="lapor-catatan-bidang">
          Wajib minimal satu foto. Format yang diterima: JPEG, PNG, atau WebP.
        </p>
      ) : (
        <ul className="lapor-pratinjau">
          {berkas.map((item, urutan) => (
            <li key={item.id}>
              <figure>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={item.url}
                  alt={`Pratinjau foto ${urutan + 1} yang akan dikirim`}
                  width={320}
                  height={240}
                />
                <figcaption>
                  <span className="lapor-pratinjau-nama">{item.file.name}</span>
                  <span className="lapor-pratinjau-aksi">
                    <button type="button" onClick={() => buang(item.id)}>
                      Hapus
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        buang(item.id);
                        galeriRef.current?.click();
                      }}
                    >
                      Ganti
                    </button>
                  </span>
                </figcaption>
              </figure>
            </li>
          ))}
        </ul>
      )}

      <p className="lapor-catatan-bidang">
        Memilih atau memotret berkas tidak membuktikan kapan dan di mana foto diambil. Waktu kirim
        dicatat server; metadata pribadi (termasuk lokasi GPS di dalam foto) dibuang sebelum berkas
        disimpan.
      </p>
    </div>
  );
}
