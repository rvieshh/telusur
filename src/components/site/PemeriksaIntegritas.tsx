"use client";

import { useState } from "react";

/**
 * Tombol "Periksa Integritas Data".
 *
 * Memanggil rute publik `/api/integritas` yang menjalankan mesin verifikasi rantai
 * audit yang sudah ada. Yang tampil hanya ringkasan: jumlah rangkaian, berapa yang
 * utuh, jumlah entri, dan waktu pemeriksaan. Isi catatan audit tidak pernah
 * dikirim ke peramban.
 */
type Hasil = {
  waktu: string;
  rangkaianDiperiksa: number;
  rangkaianUtuh: number;
  entriDiperiksa: number;
  status: string;
  catatan?: string;
};

export function PemeriksaIntegritas() {
  const [memuat, setMemuat] = useState(false);
  const [hasil, setHasil] = useState<Hasil | null>(null);
  const [galat, setGalat] = useState<string | null>(null);

  async function periksa() {
    setMemuat(true);
    setGalat(null);
    try {
      const jawab = await fetch("/api/integritas", { headers: { accept: "application/json" } });
      const isi = (await jawab.json()) as Partial<Hasil> & { pesan?: string };
      if (!jawab.ok) {
        setGalat(isi.pesan ?? "Pemeriksaan gagal dijalankan. Coba lagi sebentar lagi.");
        setHasil(null);
        return;
      }
      setHasil({
        waktu: isi.waktu ?? new Date().toISOString(),
        rangkaianDiperiksa: isi.rangkaianDiperiksa ?? 0,
        rangkaianUtuh: isi.rangkaianUtuh ?? 0,
        entriDiperiksa: isi.entriDiperiksa ?? 0,
        status: isi.status ?? "tidak diketahui",
        catatan: isi.catatan,
      });
    } catch {
      setGalat("Tidak bisa menghubungi server. Periksa koneksi lalu coba lagi.");
      setHasil(null);
    } finally {
      setMemuat(false);
    }
  }

  return (
    <div className="metodologi-periksa-badan">
      <button type="button" className="btn btn-primary" onClick={periksa} disabled={memuat}>
        {memuat ? "Memeriksa..." : "Periksa Integritas Data"}
      </button>

      {galat !== null && (
        <p className="lapor-galat" role="alert">
          {galat}
        </p>
      )}

      {hasil !== null && (
        <div className="metodologi-hasil" role="status" aria-live="polite">
          <p className="metodologi-hasil-status">
            {hasil.rangkaianUtuh === hasil.rangkaianDiperiksa && hasil.rangkaianDiperiksa > 0
              ? "Catatan audit bersambung utuh."
              : "Ada rangkaian yang tidak utuh — laporkan ke pengelola."}
          </p>
          <dl>
            <div>
              <dt>Rangkaian diperiksa</dt>
              <dd>{hasil.rangkaianDiperiksa}</dd>
            </div>
            <div>
              <dt>Rangkaian utuh</dt>
              <dd>
                {hasil.rangkaianUtuh} dari {hasil.rangkaianDiperiksa}
              </dd>
            </div>
            <div>
              <dt>Entri diperiksa</dt>
              <dd>{hasil.entriDiperiksa}</dd>
            </div>
            <div>
              <dt>Waktu pemeriksaan</dt>
              <dd>
                {new Intl.DateTimeFormat("id-ID", {
                  dateStyle: "long",
                  timeStyle: "short",
                  timeZone: "Asia/Jakarta",
                }).format(new Date(hasil.waktu))}{" "}
                WIB
              </dd>
            </div>
          </dl>
          {hasil.catatan !== undefined && <p className="lapor-catatan-bidang">{hasil.catatan}</p>}
        </div>
      )}
    </div>
  );
}
