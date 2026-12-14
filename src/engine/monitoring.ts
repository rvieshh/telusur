import type { MonitoringFlag, MonitoringStatus } from "@/domain/types";

import { calculateCommunityProgress, type WeightedReport } from "./progress";
import { monitoringThresholds } from "./thresholds";

export type MonitoringInput = {
  officialProgress: number;
  expectedProgress: number;
  endDate: Date;
  now: Date;
  eligibleReports: WeightedReport[];
};

export type MonitoringResult = {
  status: MonitoringStatus;
  communityProgress: number | null;
  progressGap: number | null;
  eligibleReportCount: number;
  eligibleDeviceCount: number;
  flags: MonitoringFlag[];
  explanation: string;
};

/**
 * The central rule of Telusur: official progress is compared with the weighted
 * community estimate, and nothing is flagged until at least two independent
 * reports agree that something is off. Financial realisation is deliberately
 * absent here, because a paid invoice does not mean concrete was poured.
 */
export function evaluateMonitoring(input: MonitoringInput): MonitoringResult {
  const community = calculateCommunityProgress(input.eligibleReports);
  const progressGap =
    community.weightedAverage === null
      ? null
      : roundToTenth(input.officialProgress - community.weightedAverage);
  const flags = collectFlags(input, community.weightedAverage, community.eligibleDeviceCount);
  const status = determineStatus(progressGap, community.eligibleDeviceCount);

  return {
    status,
    communityProgress: community.weightedAverage,
    progressGap,
    eligibleReportCount: community.eligibleReportCount,
    eligibleDeviceCount: community.eligibleDeviceCount,
    flags,
    explanation: buildExplanation({
      input,
      status,
      communityProgress: community.weightedAverage,
      eligibleReportCount: community.eligibleReportCount,
      eligibleDeviceCount: community.eligibleDeviceCount,
      progressGap,
      flags,
    }),
  };
}

function determineStatus(
  progressGap: number | null,
  eligibleDeviceCount: number,
): MonitoringStatus {
  if (
    progressGap === null ||
    eligibleDeviceCount < monitoringThresholds.minimumEligibleDevices
  ) {
    return "MENUNGGU_VERIFIKASI";
  }

  const gapMagnitude = Math.abs(progressGap);
  if (gapMagnitude > monitoringThresholds.anomaliGapPercentagePoints) {
    return "ANOMALI";
  }
  if (gapMagnitude >= monitoringThresholds.waspadaGapPercentagePoints) {
    return "WASPADA";
  }
  return "WAJAR";
}

function collectFlags(
  input: MonitoringInput,
  communityProgress: number | null,
  eligibleDeviceCount: number,
): MonitoringFlag[] {
  const flags: MonitoringFlag[] = [];
  const deadlinePassed = input.now.getTime() > input.endDate.getTime();
  const behindSchedule =
    input.expectedProgress - input.officialProgress >=
    monitoringThresholds.scheduleLagPercentagePoints;

  if ((deadlinePassed || behindSchedule) && input.officialProgress < 100) {
    flags.push("MOLOR");
  }

  const claimsCompletion = input.officialProgress === 100;
  const communityDisagrees =
    communityProgress !== null &&
    communityProgress <
      monitoringThresholds.communityEstimateCeilingForCompletionClaim;

  if (
    claimsCompletion &&
    communityDisagrees &&
    eligibleDeviceCount >= monitoringThresholds.minimumEligibleDevices
  ) {
    flags.push("KLAIM_SELESAI_MERAGUKAN");
  }

  return flags;
}

function buildExplanation(detail: {
  input: MonitoringInput;
  status: MonitoringStatus;
  communityProgress: number | null;
  eligibleReportCount: number;
  eligibleDeviceCount: number;
  progressGap: number | null;
  flags: MonitoringFlag[];
}): string {
  const { input, status, communityProgress, eligibleDeviceCount, progressGap, flags } = detail;
  const sentences: string[] = [];

  if (detail.eligibleReportCount === 0) {
    sentences.push("Belum ada laporan warga yang memenuhi syarat sebagai bukti lapangan.");
  } else {
    sentences.push(
      `Terdapat ${detail.eligibleReportCount} laporan layak dari ${eligibleDeviceCount} perangkat berbeda.`,
    );
  }

  if (status === "MENUNGGU_VERIFIKASI") {
    sentences.push(
      `Telusur membutuhkan minimal ${monitoringThresholds.minimumEligibleDevices} laporan layak dari perangkat berbeda sebelum menghitung status, jadi bukti belum mencukupi untuk menilai kesesuaian progress.`,
    );
    if (communityProgress !== null) {
      sentences.push(
        `Estimasi sementara warga ${formatPercent(communityProgress)} belum dipakai untuk menilai proyek.`,
      );
    }
  }

  if (status === "WAJAR") {
    sentences.push(
      `Progress resmi ${formatPercent(input.officialProgress)} dan estimasi berbobot warga ${formatPercent(communityProgress ?? 0)} berbeda ${formatPoints(progressGap ?? 0)}, masih di bawah batas ${formatPoints(monitoringThresholds.waspadaGapPercentagePoints)}.`,
    );
    sentences.push("Tidak ada indikasi ketidaksesuaian yang perlu perhatian.");
  }

  if (status === "WASPADA" || status === "ANOMALI") {
    sentences.push(
      `Progress resmi ${formatPercent(input.officialProgress)} dan estimasi berbobot warga ${formatPercent(communityProgress ?? 0)} berbeda ${formatPoints(progressGap ?? 0)}, sebagai selisih absolut ${formatPoints(Math.abs(progressGap ?? 0))}.`,
    );
    sentences.push(
      status === "ANOMALI"
        ? `Selisih ini di atas batas ${formatPoints(monitoringThresholds.anomaliGapPercentagePoints)}, sehingga proyek ditandai perlu verifikasi lebih lanjut.`
        : `Selisih ini berada di antara ${formatPoints(monitoringThresholds.waspadaGapPercentagePoints)} dan ${formatPoints(monitoringThresholds.anomaliGapPercentagePoints)}, sehingga proyek ditandai perlu perhatian.`,
    );
    sentences.push(
      (progressGap ?? 0) > 0
        ? "Angka resmi lebih tinggi daripada pengamatan warga."
        : "Pengamatan warga lebih tinggi daripada angka resmi.",
    );
    sentences.push("Status ini indikator pemantauan, bukan kesimpulan hukum.");
  }

  for (const flag of flags) {
    sentences.push(
      flag === "MOLOR"
        ? "Flag MOLOR: tenggat rencana sudah lewat atau progress resmi tertinggal jauh dari jadwal yang diharapkan."
        : "Flag KLAIM SELESAI MERAGUKAN: progress resmi 100% sementara bukti warga menunjukkan progress fisik yang jauh lebih rendah.",
    );
  }

  return sentences.join(" ");
}

function formatPercent(value: number): string {
  return `${value.toFixed(1).replace(".", ",")}%`;
}

function formatPoints(value: number): string {
  return `${value.toFixed(1).replace(".", ",")} poin persentase`;
}

function roundToTenth(value: number): number {
  return Math.round(value * 10) / 10;
}
