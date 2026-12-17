"use client";

import { IkonCentang, IkonKirim, IkonPerisai } from "@/components/ui/Ikon";
import type { ItemFoto } from "@/components/lapor/PhotoField";
import type { StatusLokasi } from "@/components/lapor/LocationField";
import type { ProjectOption } from "@/components/lapor/types";

/**
 * Ringkasan laporan — kolom pendamping di desktop, bagian penutup di ponsel.
 *
 * Semua tanda centang di sini dibaca dari keadaan formulir yang sebenarnya,
 * bukan dari angka persentase karangan. Tombol kirim ada DI DALAM panel ini dan
 * hanya ada SATU di seluruh halaman, jadi tidak ada dua tombol yang bisa saling
 * menabrak.
 */
export type ButirRingkasan = {
  kunci: string;
  label: string;
  nilai: string | null;
  lengkap: boolean;
};

export function RingkasanLaporan({
  butir,
  proyek,
  identitas,
  kunciTurnstile,
  mengirim,
  pernyataan,
  galat,
  onKirim,
}: {
  butir: ButirRingkasan[];
  proyek: ProjectOption | null;
  identitas: string;
  kunciTurnstile: string | null;
  mengirim: boolean;
  pernyataan: boolean;
  galat: string | null;
  onKirim: () => void;
}) {
  const belum = butir.filter((item) => !item.lengkap);

  return (
    <aside className="lapor-ringkasan" aria-labelledby="ringkasan-judul">
      <h2 className="lapor-ringkasan-judul" id="ringkasan-judul">
        Ringkasan laporan
      </h2>

      <ul className="lapor-ringkasan-daftar">
        {butir.map((item) => (
          <li key={item.kunci} className={item.lengkap ? "is-lengkap" : "is-belum"}>
            <span className="lapor-ringkasan-tanda" aria-hidden="true">
              {item.lengkap ? <IkonCentang /> : <span className="lapor-ringkasan-titik" />}
            </span>
            <span className="lapor-ringkasan-teks">
              <span className="lapor-ringkasan-label">{item.label}</span>
              <span className="lapor-ringkasan-nilai">{item.nilai ?? "Belum ada"}</span>
            </span>
          </li>
        ))}
      </ul>

      <dl className="lapor-ringkasan-konteks">
        <div>
          <dt>Proyek</dt>
          <dd>{proyek === null ? "Belum dipilih" : proyek.name}</dd>
        </div>
        <div>
          <dt>Identitas</dt>
          <dd>{identitas}</dd>
        </div>
      </dl>

      {belum.length > 0 && (
        <p className="lapor-ringkasan-sisa" aria-live="polite">
          Masih perlu: {belum.map((item) => item.label.toLowerCase()).join(", ")}.
        </p>
      )}

      <button
        type="button"
        className="btn btn-primary lapor-ringkasan-kirim"
        onClick={onKirim}
        disabled={mengirim}
      >
        <span aria-hidden="true">
          <IkonKirim />
        </span>
        {mengirim ? "Mengirim laporan…" : "Kirim laporan"}
      </button>

      <p className="lapor-ringkasan-catatan" aria-live="polite">
        {mengirim
          ? "Menunggu jawaban server. Halaman ini tidak akan mengirim dua kali."
          : pernyataan
            ? "Laporan Anda ditinjau manusia sebelum memengaruhi hasil pemantauan publik."
            : "Centang pernyataan pengamatan sendiri sebelum mengirim."}
      </p>

      <p className="lapor-ringkasan-aman">
        <span aria-hidden="true">
          <IkonPerisai />
        </span>
        {kunciTurnstile === null
          ? "Pemeriksaan keamanan otomatis belum aktif di pemasangan ini; lapisan perlindungan lain tetap berjalan."
          : "Pemeriksaan keamanan Cloudflare Turnstile berjalan di bagian akhir formulir."}
      </p>

      {galat !== null && (
        <p className="lapor-galat" role="alert">
          {galat}
        </p>
      )}
    </aside>
  );
}

/** Menyusun butir ringkasan dari keadaan formulir yang sebenarnya. */
export function susunButir({
  proyek,
  foto,
  statusLokasi,
  progress,
  pernyataan,
  tokenTurnstile,
  kunciTurnstile,
  batasFoto,
}: {
  proyek: ProjectOption | null;
  foto: ItemFoto[];
  statusLokasi: StatusLokasi;
  progress: number | null;
  pernyataan: boolean;
  tokenTurnstile: string;
  kunciTurnstile: string | null;
  batasFoto: number;
}): ButirRingkasan[] {
  return [
    {
      kunci: "proyek",
      label: "Proyek",
      nilai: proyek === null ? null : proyek.name,
      lengkap: proyek !== null,
    },
    {
      kunci: "foto",
      label: "Bukti foto",
      nilai: foto.length === 0 ? null : `${foto.length} dari ${batasFoto} foto`,
      lengkap: foto.length > 0,
    },
    {
      kunci: "lokasi",
      label: "Lokasi",
      nilai:
        statusLokasi === "dapat"
          ? "Didapat dari perangkat"
          : statusLokasi === "mencari"
            ? "Sedang dicari…"
            : null,
      lengkap: statusLokasi === "dapat",
    },
    {
      kunci: "progress",
      label: "Perkiraan progress",
      nilai: progress === null ? null : `${progress}%`,
      lengkap: progress !== null,
    },
    {
      kunci: "pernyataan",
      label: "Pernyataan pengamatan",
      nilai: pernyataan ? "Sudah dicentang" : null,
      lengkap: pernyataan,
    },
    ...(kunciTurnstile === null
      ? []
      : [
          {
            kunci: "keamanan",
            label: "Pemeriksaan keamanan",
            nilai: tokenTurnstile === "" ? null : "Selesai",
            lengkap: tokenTurnstile !== "",
          },
        ]),
  ];
}
