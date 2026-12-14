import type { ProjectCategory } from "@/domain/types";

export const demoKecamatan = {
  "Denpasar Barat": { latitude: -8.66000, longitude: 115.19000 },
  "Denpasar Timur": { latitude: -8.64800, longitude: 115.23800 },
  "Denpasar Selatan": { latitude: -8.70300, longitude: 115.22000 },
  "Denpasar Utara": { latitude: -8.61800, longitude: 115.20700 },
  "Kuta Utara": { latitude: -8.64700, longitude: 115.13800 },
  "Ubud": { latitude: -8.50700, longitude: 115.26300 },
} as const;

export const demoContractors = [
  "PT Karya Tirta Nusantara",
  "CV Bangun Sejahtera Mandiri",
  "PT Rekayasa Jalan Utama",
  "CV Sumber Beton Perkasa",
  "PT Griya Sekolah Nusantara",
  "CV Drainase Cemerlang",
] as const;

export type DemoKecamatanName = keyof typeof demoKecamatan;
export type DemoContractor = (typeof demoContractors)[number];

export type DemoReportPhotoMode = "single" | "none" | "reEncodePrevious";

export type DemoReport = {
  claimedProgress: number;
  /** Offset from the project coordinate, in meters. Null means the report had no GPS. */
  offsetNorthMeters: number | null;
  offsetEastMeters: number | null;
  /** Age of the photograph in days at the moment the demo data was generated. */
  ageDays: number | null;
  device: string;
  isAnonymous: boolean;
  note: string;
  photo: DemoReportPhotoMode;
};

export type DemoProject = {
  slug: string;
  name: string;
  category: ProjectCategory;
  kecamatan: DemoKecamatanName;
  desa: string;
  offsetNorthMeters: number;
  offsetEastMeters: number;
  budgetAllocation: number;
  paymentRealization: number;
  contractor: DemoContractor;
  fundingSource: string;
  startDate: string;
  endDate: string;
  officialProgress: number;
  description: string;
  reports: DemoReport[];
};
