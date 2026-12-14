import type {
  auditEventType,
  evidenceClass,
  monitoringStatus,
  projectCategory,
} from "@/db/schema";

export type AuditEventType = (typeof auditEventType.enumValues)[number];
export type EvidenceClass = (typeof evidenceClass.enumValues)[number];
export type MonitoringStatus = (typeof monitoringStatus.enumValues)[number];
export type ProjectCategory = (typeof projectCategory.enumValues)[number];

export type MonitoringFlag = "MOLOR" | "KLAIM_SELESAI_MERAGUKAN";
