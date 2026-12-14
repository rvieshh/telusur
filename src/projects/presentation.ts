import type { MonitoringFlag, MonitoringStatus, ProjectCategory } from "@/domain/types";

export type StatusPresentation = {
  label: string;
  /** Kalimat pendek yang menjelaskan arti status di legenda dan kartu proyek. */
  meaning: string;
  textClass: string;
  dotClass: string;
  markerColor: string;
};

export const statusPresentation: Record<MonitoringStatus, StatusPresentation> = {
  WAJAR: {
    label: "Wajar",
    meaning: "Progress resmi dan pengamatan warga tidak berbeda jauh.",
    textClass: "text-status-wajar",
    dotClass: "bg-status-wajar",
    markerColor: "#0b7a4b",
  },
  WASPADA: {
    label: "Waspada",
    meaning: "Selisih 15 sampai 30 poin persentase, perlu perhatian.",
    textClass: "text-status-waspada",
    dotClass: "bg-status-waspada",
    markerColor: "#9a5b00",
  },
  ANOMALI: {
    label: "Anomali",
    meaning: "Selisih di atas 30 poin persentase, perlu verifikasi lebih lanjut.",
    textClass: "text-status-anomali",
    dotClass: "bg-status-anomali",
    markerColor: "#b42318",
  },
  MENUNGGU_VERIFIKASI: {
    label: "Menunggu verifikasi",
    meaning: "Bukti warga belum mencukupi untuk menilai progress proyek.",
    textClass: "text-status-menunggu",
    dotClass: "bg-status-menunggu",
    markerColor: "#475467",
  },
};

export const categoryLabel: Record<ProjectCategory, string> = {
  JALAN: "Jalan",
  DRAINASE: "Drainase",
  SEKOLAH: "Sekolah",
  DANA_DESA: "Dana Desa",
};

/** Urutan tampil kategori, dipakai di filter dan legenda. */
export const categoryDisplayOrder: ProjectCategory[] = ["JALAN", "DRAINASE", "SEKOLAH", "DANA_DESA"];

export const flagLabel: Record<MonitoringFlag, string> = {
  MOLOR: "Molor dari jadwal",
  KLAIM_SELESAI_MERAGUKAN: "Klaim selesai meragukan",
};

/** Urutan tampil status: yang paling perlu perhatian lebih dulu. */
export const statusDisplayOrder: MonitoringStatus[] = [
  "ANOMALI",
  "WASPADA",
  "MENUNGGU_VERIFIKASI",
  "WAJAR",
];
