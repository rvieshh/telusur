import type { MonitoringStatus } from "@/domain/types";

/** Satu proyek yang bisa dipilih di formulir pelaporan. */
export type ProjectOption = {
  slug: string;
  name: string;
  kecamatan: string;
  desa: string;
  categoryLabel: string;
  officialProgress: number;
  communityProgress: number | null;
  status: MonitoringStatus;
  latitude: number;
  longitude: number;
  statusLabel: string;
  statusClass: string;
  statusDotClass: string;
};

/** Titik koordinat sederhana. */
export type Titik = { latitude: number; longitude: number };
