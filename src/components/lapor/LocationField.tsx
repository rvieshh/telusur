"use client";

import { useCallback, useId, useState } from "react";

import { IkonLokasi } from "@/components/ui/Ikon";
import { distanceMeters } from "@/lib/geo";
import type { Titik } from "@/components/lapor/types";

/**
 * Keadaan pengambilan lokasi. Dibedakan per sebab, bukan satu "galat" generik:
 * penolakan izin, lokasi tak tersedia, dan waktu habis menuntut tindakan yang
 * berbeda dari pelapor.
 */
export type StatusLokasi = "idle" | "mencari" | "dapat" | "ditolak" | "tidak-tersedia" | "habis-waktu";

/**
 * Pengambilan lokasi perangkat.
 *
 * Izin lokasi BARU diminta setelah pelapor menekan tombolnya — bukan saat
 * halaman dibuka. Kalau lokasi tidak bisa didapat, formulirnya TIDAK direset dan
 * koordinat proyek TIDAK dipakai sebagai pengganti: lokasi yang dikarang lebih
 * buruk daripada tidak ada laporan sama sekali.
 *
 * Koordinat presisi pelapor sengaja TIDAK ditampilkan di antarmuka. Yang berguna
 * bagi pelapor adalah jarak perkiraan dan ketelitiannya; angka lintang/bujur yang
 * panjang hanya menambah kebisingan — dan mengundang orang mengira ia memverifikasi
 * sesuatu. Nilainya tetap dikirim ke server untuk pemeriksaan jarak.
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
  const id = useId();

  const minta = useCallback(() => {
    if (typeof navigator === "undefined" || navigator.geolocation === undefined) {
      onUbah(null, "tidak-tersedia", "Peramban ini tidak mendukung pengambilan lokasi. Coba peramban lain.");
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
        if (galat.code === galat.PERMISSION_DENIED) {
          onUbah(
            null,
            "ditolak",
            "Izin lokasi ditolak. Buka ikon gembok di bilah alamat, izinkan lokasi untuk situs ini, lalu coba lagi.",
          );
          return;
        }
        if (galat.code === galat.POSITION_UNAVAILABLE) {
          onUbah(
            null,
            "tidak-tersedia",
            "Lokasi tidak tersedia saat ini — biasanya karena sinyal lemah atau GPS belum siap. Coba lagi di tempat lebih terbuka.",
          );
          return;
        }
        onUbah(
          null,
          "habis-waktu",
          "Permintaan lokasi memakan waktu terlalu lama. Coba lagi, atau mendekat ke jendela.",
        );
      },
      { enableHighAccuracy: true, timeout: 15_000, maximumAge: 0 },
    );
  }, [onUbah]);

  const jarak = titik === null ? null : Math.round(distanceMeters(titik, proyek));
  const kurangTepat = ketelitian !== null && ketelitian > 100;
  const sedangMencari = status === "mencari";
  const gagal = status === "ditolak" || status === "tidak-tersedia" || status === "habis-waktu";

  return (
    <div className={`lapor-lokasi is-${status}`}>
      <div className="lapor-lokasi-aksi">
        <button
          type="button"
          className={`btn ${titik === null ? "btn-primary" : "btn-secondary"} lapor-lokasi-tombol`}
          onClick={minta}
          disabled={sedangMencari}
          aria-describedby={`${id}-bantuan`}
        >
          <span className="lapor-lokasi-ikon" aria-hidden="true">
            <IkonLokasi />
          </span>
          {sedangMencari
            ? "Mencari lokasi…"
            : titik === null
              ? gagal
                ? "Coba lagi"
                : "Ambil lokasi saya"
              : "Perbarui lokasi"}
        </button>
        {titik !== null && (
          <button type="button" className="lapor-batal-pilih" onClick={() => onUbah(null, "idle", null)}>
            Hapus lokasi
          </button>
        )}
      </div>

      <p className="lapor-catatan-bidang" id={`${id}-bantuan`}>
        Lokasi dipakai untuk memeriksa apakah laporan berasal dari sekitar proyek. Izin diminta hanya
        saat Anda menekan tombol itu.
      </p>

      {sedangMencari && (
        <p className="lapor-status-lokasi" role="status">
          Menunggu lokasi dari perangkat…
        </p>
      )}

      {gagal && pesan !== null && (
        <p className="lapor-galat" role="alert">
          {pesan}
        </p>
      )}

      {status === "dapat" && titik !== null && (
        <dl className="lapor-lokasi-hasil">
          <div>
            <dt>Status</dt>
            <dd className="lapor-lokasi-ok">Lokasi didapat dari perangkat</dd>
          </div>
          {jarak !== null && (
            <div>
              <dt>Perkiraan jarak ke proyek</dt>
              <dd className="lapor-lokasi-jarak">{jarak.toLocaleString("id-ID")} meter</dd>
            </div>
          )}
          {ketelitian !== null && (
            <div>
              <dt>Ketelitian</dt>
              <dd>± {Math.round(ketelitian)} meter</dd>
            </div>
          )}
        </dl>
      )}

      {kurangTepat && status === "dapat" && (
        <p className="lapor-peringatan">
          Ketelitian lebih dari 100 meter, jadi jaraknya hanya perkiraan kasar. Kalau bisa, ambil lokasi
          lagi di tempat terbuka.
        </p>
      )}

      {status === "dapat" && (
        <p className="lapor-catatan-bidang">
          Lokasi peramban adalah sinyal yang dilaporkan perangkat Anda, bukan pembuktian mutlak posisi
          fisik. Tim peninjau memakainya sebagai salah satu petunjuk.
        </p>
      )}
    </div>
  );
}
