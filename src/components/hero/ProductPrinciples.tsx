import type { ReactElement } from "react";

/**
 * Deretan prinsip produk di dasar lipatan pertama.
 *
 * Menggantikan deretan kategori proyek yang sebelumnya ada di posisi ini.
 * Kategorinya tidak hilang dari aplikasi: ia tetap jadi pilihan di bilah filter
 * bagian peta, di tempatnya memang berfungsi.
 *
 * Yang ditampilkan di sini prinsip kerja Telusur, bukan mitra dan bukan
 * dukungan instansi mana pun. Di referensi, posisi ini diisi deretan logo
 * pelanggan; Telusur tidak punya pelanggan maupun mitra, jadi yang ditulis
 * adalah prinsip yang benar-benar dipegang aplikasi ini — dan tidak satu pun
 * nama lembaga dikarang untuk mengisi ruang.
 *
 * Bentuknya sengaja setipis mungkin: ikon dan teks, tanpa kartu, tanpa latar,
 * tanpa garis, tanpa lencana, tanpa angka, tanpa efek hover. Ikonnya dari
 * perangkat ikon yang sudah ada di proyek ini (garis satu goresan, tebal 1,6),
 * bukan pengadaan pustaka baru.
 */
const principles: { label: string; icon: ReactElement }[] = [
  { label: "Transparansi Data", icon: <DatabaseIcon /> },
  { label: "Bukti Lapangan", icon: <CameraIcon /> },
  { label: "Integritas Audit", icon: <ShieldCheckIcon /> },
  { label: "Partisipasi Warga", icon: <UsersIcon /> },
];

export function ProductPrinciples() {
  return (
    <ul className="hero-principles">
      {principles.map((principle) => (
        <li key={principle.label} className="principle-item">
          {principle.icon}
          <span>{principle.label}</span>
        </li>
      ))}
    </ul>
  );
}

/* Ikon garis: satu goresan per prinsip, tanpa detail dekoratif dan tanpa
   latar warna. Ukurannya diatur dari CSS supaya seragam dengan teksnya. */

function DatabaseIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
      <ellipse cx="12" cy="6" rx="7.5" ry="3" />
      <path d="M4.5 6v6c0 1.66 3.36 3 7.5 3s7.5-1.34 7.5-3V6" strokeLinecap="round" />
      <path d="M4.5 12v6c0 1.66 3.36 3 7.5 3s7.5-1.34 7.5-3v-6" strokeLinecap="round" />
    </svg>
  );
}

function CameraIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
      <path
        d="M3 8.5A2 2 0 0 1 5 6.5h1.6l1.1-1.8A1 1 0 0 1 8.56 4.2h6.88a1 1 0 0 1 .86.5l1.1 1.8H19a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-8Z"
        strokeLinejoin="round"
      />
      <circle cx="12" cy="12.5" r="3.4" />
    </svg>
  );
}

function ShieldCheckIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
      <path d="M12 3.2 5 6v6c0 4.1 2.9 7.4 7 8.8 4.1-1.4 7-4.7 7-8.8V6l-7-2.8Z" strokeLinejoin="round" />
      <path d="m9 12 2.2 2.2L15.4 10" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function UsersIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
      <circle cx="9.5" cy="8.5" r="3.2" />
      <path d="M3.8 19.4c0-2.9 2.6-4.9 5.7-4.9s5.7 2 5.7 4.9" strokeLinecap="round" />
      <path d="M16.4 6.4a3 3 0 0 1 0 5.6M17.8 15.2c1.6.6 2.7 1.9 2.7 3.6" strokeLinecap="round" />
    </svg>
  );
}
