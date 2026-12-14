import type { ProjectCategory } from "@/domain/types";

export const demoKecamatan = {
  Sukamaju: { latitude: -6.96821, longitude: 110.42113 },
  Cendana: { latitude: -6.97854, longitude: 110.41287 },
  Beringin: { latitude: -6.96193, longitude: 110.43952 },
  Mekarjaya: { latitude: -6.98517, longitude: 110.42891 },
  Sirnaresmi: { latitude: -6.95448, longitude: 110.41072 },
  Wanajaya: { latitude: -6.97236, longitude: 110.44518 },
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
