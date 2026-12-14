import type { ReactElement } from "react";

import type { ProjectCategory } from "@/domain/types";

/**
 * Strip kategori infrastruktur di dasar lipatan pertama.
 *
 * Di referensi, posisi ini diisi deretan logo pelanggan. Telusur tidak punya
 * pelanggan, mitra, atau dukungan instansi mana pun — jadi yang ditampilkan
 * adalah kategori proyek yang benar-benar ada di basis data, lengkap dengan
 * jumlahnya. Tidak ada satu pun nama lembaga yang dikarang.
 *
 * Kategorinya empat, bukan lima: basis data hanya mengenal Jalan, Drainase,
 * Sekolah, dan Dana Desa. Menambah "Fasilitas Publik" hanya demi menggenapi
 * susunan berarti memajang kategori yang tidak punya satu proyek pun.
 */
export function CategoryStrip({ counts }: { counts: Record<ProjectCategory, number> }) {
  const items: { category: ProjectCategory; label: string; icon: ReactElement }[] = [
    { category: "JALAN", label: "Jalan", icon: <RoadIcon /> },
    { category: "DRAINASE", label: "Drainase", icon: <DrainageIcon /> },
    { category: "SEKOLAH", label: "Sekolah", icon: <SchoolIcon /> },
    { category: "DANA_DESA", label: "Dana Desa", icon: <VillageIcon /> },
  ];

  return (
    <div className="hero-category-row">
      {items.map((item) => (
        <span key={item.category} className="category-item">
          {item.icon}
          {item.label}
          <span className="category-count">{counts[item.category] ?? 0} proyek</span>
        </span>
      ))}
    </div>
  );
}

/* Ikon garis sederhana: satu goresan per kategori, tanpa detail dekoratif. */

function RoadIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" strokeWidth="1.6" aria-hidden="true">
      <path d="M7 3 4.5 21M17 3l2.5 18M12 4v3M12 10.5v3M12 17v3" strokeLinecap="round" />
    </svg>
  );
}

function DrainageIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" strokeWidth="1.6" aria-hidden="true">
      <path d="M3 7h18M3 7v6a4 4 0 0 0 4 4h10a4 4 0 0 0 4-4V7" strokeLinecap="round" />
      <path d="M8 21v-2M12 21v-2M16 21v-2" strokeLinecap="round" />
    </svg>
  );
}

function SchoolIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" strokeWidth="1.6" aria-hidden="true">
      <path d="M3 9.5 12 5l9 4.5-9 4.5-9-4.5Z" strokeLinejoin="round" />
      <path d="M7 12v5c0 1 2.2 2 5 2s5-1 5-2v-5" strokeLinecap="round" />
    </svg>
  );
}

function VillageIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" strokeWidth="1.6" aria-hidden="true">
      <path d="M4 20v-8l5-3 5 3v8M14 20v-5l3-2 3 2v5" strokeLinejoin="round" />
      <path d="M3 20h18" strokeLinecap="round" />
    </svg>
  );
}
