"use client";

import { useCallback, useState } from "react";

import { distanceMeters } from "@/lib/geo";
import type { Titik } from "@/components/lapor/types";

export type StatusLokasi = "idle" | "mencari" | "dapat" | "galat";

/**
 * Pengambilan lokasi perangkat.
 *
 * Izin lokasi BARU diminta setelah pelapor menekan "Ambil Lokasi Saya" — bukan
 * saat halaman dibuka. Kalau lokasi tidak bisa didapat, formulirnya TIDAK
 * direset dan koordinat proyek TIDAK dipakai sebagai pengganti: lokasi yang
 * dikarang lebih buruk daripada tidak ada laporan sama sekali.
 *
 * Yang ditulis di antarmuka juga jujur: lokasi dari peramban adalah sinyal yang
 * dilaporkan perangkat, bukan pembuktian mutlak bahwa pelapor memang berdiri
 * di titik itu.
 */
export function LocationField({
  proyek,
  titik,
  status,
  pesan,
  onUbah,
}: {
  proyek: Titik;
  titik: Titik | null;
  status: StatusLokasi;
  pesan: string | null;
  onUbah: (titik: Titik | null, status: StatusLokasi, pesan: string | null) => void;
}) {
  const [ketelitian, setKetelitian] = useState<number | null>(null);

  const minta = useCallback(() => {
    if (typeof navigator === "undefined" || navigator.geolocation === undefined) {
      onUbah(null, "galat", "Peramban ini tidak mendukung pengambilan lokasi. Coba peramban lain.");
      return;
    }
    onUbah(null, "mencari", null);
    navigator.geolocation.getCurrentPosition(
      (posisi) => {
        setKetelitian(posisi.coords.accuracy ?? null);
        onUbah(
          { latitude: posisi.coords.latitude, longitude: posisi.coords.longitude },
          "dapat",
          null,
        );
      },
      (galat) => {
        const pesanGalat =
          galat.code === galat.PERMISSION_DENIED
            ? "Izin lokasi ditolak. Aktifkan izin lokasi untuk situs ini lewat ikon gembok di bilah alamat, lalu coba lagi."
            : galat.code === galat.POSITION_UNAVAILABLE
              ? "Lokasi tidak tersedia saat ini — biasanya karena sinyal lemah atau GPS belum siap. Coba lagi di tempat yang lebih terbuka."
              : "Permintaan lokasi memakan waktu terlalu lama. Coba lagi, atau mendekat ke jendela.";
        onUbah(null, "galat", pesanGalat);
      },
      { enableHighAccuracy: true, timeout: 15_000, maximumAge: 0 },
    );
  }, [onUbah]);

  const jarak = titik === null ? null : Math.round(distanceMeters(titik, proyek));
  const kurangTepat = ketelitian !== null && ketelitian > 100;

  return (
    <div className="lapor-lokasi">
      <div className="lapor-lokasi-aksi">
        <button type="button" className="btn btn-secondary" onClick={minta} disabled={status === "mencari"}>
          {status === "mencari" ? "Mencari lokasi..." : titik === null ? "Ambil Lokasi Saya" : "Perbarui Lokasi"}
        </button>
        {titik !== null && (
          <button type="button" className="lapor-batal-pilih" onClick={() => onUbah(null, "idle", null)}>
            Hapus lokasi
          </button>
        )}
      </div>

      <p className="lapor-catatan-bidang">
        Lokasi dipakai untuk memeriksa apakah laporan berasal dari sekitar proyek. Izin diminta hanya
        saat Anda menekan tombol di atas.
      </p>

      {status === "mencari" && (
        <p className="lapor-status-lokasi" role="status">
          Menunggu lokasi dari perangkat...
        </p>
      )}

      {status === "galat" && pesan !== null && (
        <p className="lapor-galat" role="alert">
          {pesan}
        </p>
      )}

      {status === "dapat" && titik !== null && (
        <dl className="lapor-lokasi-hasil">
          <div>
            <dt>Status lokasi</dt>
            <dd>Didapat dari perangkat</dd>
          </div>
          {ketelitian !== null && (
            <div>
              <dt>Ketelitian dilaporkan</dt>
              <dd>± {Math.round(ketelitian)} meter</dd>
            </div>
          )}
          {jarak !== null && (
            <div>
              <dt>Perkiraan jarak ke proyek</dt>
              <dd>{jarak.toLocaleString("id-ID")} meter</dd>
            </div>
          )}
          <div>
            <dt>Koordinat</dt>
            <dd className="lapor-koordinat">
              {titik.latitude.toFixed(5)}, {titik.longitude.toFixed(5)}
            </dd>
          </div>
        </dl>
      )}

      {kurangTepat && status === "dapat" && (
        <p className="lapor-peringatan">
          Ketelitian lokasi lebih dari 100 meter, jadi jaraknya hanya perkiraan kasar. Kalau bisa,
          coba ambil lokasi lagi di tempat terbuka.
        </p>
      )}

      {status === "dapat" && (
        <p className="lapor-catatan-bidang">
          Lokasi peramban adalah sinyal yang dilaporkan perangkat Anda, bukan pembuktian mutlak posisi
          fisik. Tim peninjau memakainya sebagai salah satu petunjuk, bukan sebagai bukti tunggal.
        </p>
      )}
    </div>
  );
}
