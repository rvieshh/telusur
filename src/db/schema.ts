import { sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  check,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  smallint,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

export const projectCategory = pgEnum("project_category", [
  "JALAN",
  "DRAINASE",
  "SEKOLAH",
  "DANA_DESA",
]);

export const monitoringStatus = pgEnum("monitoring_status", [
  "MENUNGGU_VERIFIKASI",
  "WAJAR",
  "WASPADA",
  "ANOMALI",
]);

export const evidenceClass = pgEnum("evidence_class", ["LAYAK", "PERLU_TINJAUAN", "LEMAH"]);

/**
 * Keadaan peninjauan sebuah laporan warga.
 *
 * Sengaja TERPISAH dari `evidence_class` dan dari status pemantauan proyek:
 * diterimanya sebuah laporan, kelayakan buktinya, dan klasifikasi pemantauan
 * proyek adalah tiga hal yang berbeda dan tidak boleh saling menimpa.
 */
export const reportReviewStatus = pgEnum("report_review_status", [
  "MENUNGGU_TINJAUAN",
  "DISETUJUI",
  "DITOLAK",
]);

export const sourceVerificationStatus = pgEnum("source_verification_status", [
  "SIMULASI",
  "TERVERIFIKASI",
  "BELUM_TERVERIFIKASI",
]);

export const auditEventType = pgEnum("audit_event_type", [
  "PROJECT_CREATED",
  "SOURCE_UPDATED",
  "REPORT_SUBMITTED",
  "REPORT_HIDDEN",
  "REPORT_RESTORED",
  "REPORT_APPROVED",
  "REPORT_REJECTED",
  "STATUS_CHANGED",
]);

export const projects = pgTable(
  "projects",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    slug: text("slug").notNull(),
    name: text("name").notNull(),
    category: projectCategory("category").notNull(),
    kecamatan: text("kecamatan").notNull(),
    desa: text("desa").notNull(),
    latitude: doublePrecision("latitude").notNull(),
    longitude: doublePrecision("longitude").notNull(),
    budgetAllocation: bigint("budget_allocation", { mode: "number" }).notNull(),
    paymentRealization: bigint("payment_realization", { mode: "number" }).notNull(),
    contractor: text("contractor").notNull(),
    fundingSource: text("funding_source").notNull(),
    startDate: timestamp("start_date", { withTimezone: true }).notNull(),
    endDate: timestamp("end_date", { withTimezone: true }).notNull(),
    officialProgress: smallint("official_progress").notNull(),
    description: text("description").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    /*
     * Pengarsipan (Fase 06). NULL = proyek aktif.
     *
     * Diarsipkan berarti: tidak muncul di daftar & statistik publik, tidak bisa
     * menerima laporan baru, tetapi SEMUA laporan, foto, dan catatan auditnya
     * tetap utuh dan tetap bisa dibuka administrator. Ini kebalikan dari
     * penghapusan, dan memang sengaja begitu.
     */
    archivedAt: timestamp("archived_at", { withTimezone: true }),
    },
    (table) => [
    uniqueIndex("projects_slug_key").on(table.slug),
    index("projects_kecamatan_index").on(table.kecamatan),
    index("projects_category_index").on(table.category),
    check("projects_official_progress_range", sql`${table.officialProgress} between 0 and 100`),
    check("projects_budget_positive", sql`${table.budgetAllocation} > 0`),
    check("projects_realization_within_budget", sql`${table.paymentRealization} between 0 and ${table.budgetAllocation}`),
    check("projects_end_after_start", sql`${table.endDate} > ${table.startDate}`),
  ],
);

export const projectSources = pgTable(
  "project_sources",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    sourceName: text("source_name").notNull(),
    sourceUrl: text("source_url").notNull(),
    publishedAt: timestamp("published_at", { withTimezone: true }),
    lastVerifiedAt: timestamp("last_verified_at", { withTimezone: true }).notNull(),
    verificationStatus: sourceVerificationStatus("verification_status").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("project_sources_project_index").on(table.projectId)],
);

export const reports = pgTable(
  "reports",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    claimedProgress: smallint("claimed_progress").notNull(),
    latitude: doublePrecision("latitude"),
    longitude: doublePrecision("longitude"),
    distanceMeters: doublePrecision("distance_meters"),
    takenAt: timestamp("taken_at", { withTimezone: true }),
    note: text("note"),
    isAnonymous: boolean("is_anonymous").notNull().default(false),
    pseudonym: text("pseudonym"),
    evidenceClass: evidenceClass("evidence_class").notNull(),
    evidenceWeight: doublePrecision("evidence_weight").notNull(),
    duplicateOfReportId: uuid("duplicate_of_report_id"),
    deviceTokenHash: text("device_token_hash").notNull(),
    isPubliclyVisible: boolean("is_publicly_visible").notNull().default(true),
    moderationNote: text("moderation_note"),
    submittedAt: timestamp("submitted_at", { withTimezone: true }).notNull().defaultNow(),
    /*
     * Asal data: hasil seed (SIMULASI) atau kiriman pengguna sungguhan
     * (DEMO_SUBMISSION). Kiriman warga pada proyek simulasi tetap laporan
     * demonstrasi, bukan bukti proyek pemerintah.
     */
    origin: text("origin").notNull().default("SIMULASI"),
    /*
     * Laporan baru SELALU mulai dari MENUNGGU_TINJAUAN. Baris lama (data
     * simulasi yang sudah tayang) ditandai DISETUJUI oleh migrasi, sehingga
     * hasil pemantauan yang sudah disetujui tidak berubah.
     */
    reviewStatus: reportReviewStatus("review_status").notNull().default("MENUNGGU_TINJAUAN"),
    /** Rujukan publik pendek yang aman ditampilkan ke pengirim. */
    publicRef: text("public_ref"),
    /** Ketelitian lokasi yang dilaporkan perangkat, dalam meter. */
    locationAccuracyMeters: doublePrecision("location_accuracy_meters"),
    /*
     * Hasil VALIDASI OTOMATIS, terpisah dari keputusan moderator. Bentuknya
     * ringkasan yang bisa dibaca manusia: kelas bukti, alasan dalam bahasa
     * Indonesia, jarak, umur laporan, dan temuan duplikat. Dipakai dashboard
     * admin nanti; halaman publik tidak membacanya.
     */
    validationJson: jsonb("validation_json"),
    /** Jejak moderasi. Diisi oleh operasi server, bukan oleh pengirim laporan. */
    moderatedAt: timestamp("moderated_at", { withTimezone: true }),
    moderatedBy: text("moderated_by"),
    moderationReason: text("moderation_reason"),
  },
  (table) => [
    index("reports_project_index").on(table.projectId),
    index("reports_project_device_index").on(table.projectId, table.deviceTokenHash),
    uniqueIndex("reports_public_ref_key").on(table.publicRef),
    check("reports_claimed_progress_range", sql`${table.claimedProgress} between 0 and 100`),
  ],
);

export const reportPhotos = pgTable(
  "report_photos",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    reportId: uuid("report_id")
      .notNull()
      .references(() => reports.id, { onDelete: "cascade" }),
    storageKey: text("storage_key").notNull(),
    byteSize: integer("byte_size").notNull(),
    sha256Hash: text("sha256_hash").notNull(),
    perceptualHash: text("perceptual_hash").notNull(),
    metadataJson: jsonb("metadata_json").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("report_photos_report_index").on(table.reportId),
    index("report_photos_sha256_index").on(table.sha256Hash),
    uniqueIndex("report_photos_storage_key_key").on(table.storageKey),
  ],
);

export const monitoringSnapshots = pgTable(
  "monitoring_snapshots",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    officialProgress: smallint("official_progress").notNull(),
    expectedProgress: smallint("expected_progress").notNull(),
    communityProgress: doublePrecision("community_progress"),
    progressGap: doublePrecision("progress_gap"),
    status: monitoringStatus("status").notNull(),
    eligibleReportCount: integer("eligible_report_count").notNull(),
    eligibleDeviceCount: integer("eligible_device_count").notNull(),
    flags: text("flags").array().notNull(),
    explanation: text("explanation").notNull(),
    computedAt: timestamp("computed_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("monitoring_snapshots_project_index").on(table.projectId, table.computedAt)],
);

/**
 * Akun administrator.
 *
 * Kata sandi TIDAK pernah disimpan apa adanya: yang tersimpan hanya hash scrypt
 * beserta garam dan parameternya. Tidak ada pendaftaran publik — akun dibuat
 * lewat perintah server `npm run admin:buat`.
 */
export const adminUsers = pgTable(
  "admin_users",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    email: text("email").notNull(),
    passwordHash: text("password_hash").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    passwordChangedAt: timestamp("password_changed_at", { withTimezone: true }).notNull().defaultNow(),
    lastLoginAt: timestamp("last_login_at", { withTimezone: true }),
  },
  (table) => [uniqueIndex("admin_users_email_key").on(table.email)],
);

/**
 * Sesi administrator.
 *
 * Yang disimpan adalah HASH token sesi, bukan tokennya: kalau isi basis data
 * terbaca, sesi yang sedang berjalan tidak bisa dipakai orang lain. Token baru
 * dibuat saat login (mencegah session fixation), dan sesi punya masa berlaku.
 */
export const adminSessions = pgTable(
  "admin_sessions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    adminId: uuid("admin_id")
      .notNull()
      .references(() => adminUsers.id, { onDelete: "cascade" }),
    tokenHash: text("token_hash").notNull(),
    csrfToken: text("csrf_token").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  },
  (table) => [
    uniqueIndex("admin_sessions_token_key").on(table.tokenHash),
    index("admin_sessions_admin_index").on(table.adminId),
  ],
);

/** Percobaan login, untuk membatasi serangan tebak kata sandi. */
export const adminLoginAttempts = pgTable(
  "admin_login_attempts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    email: text("email").notNull(),
    ipAddress: text("ip_address").notNull(),
    berhasil: boolean("berhasil").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("admin_login_attempts_created_index").on(table.createdAt)],
);

/**
 * Catatan kiriman laporan per ALAMAT IP (Fase 06).
 *
 * Yang disimpan adalah HMAC alamat IP, bukan alamatnya: cukup untuk menghitung
 * batas laju, tidak cukup untuk mengenali orang. Baris lebih tua dari jendela
 * retensi dibuang saat penulisan, jadi tabelnya tidak tumbuh tanpa batas.
 */
export const reportIpEvents = pgTable(
  "report_ip_events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    ipHash: text("ip_hash").notNull(),
    berhasil: boolean("berhasil").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("report_ip_events_lookup_index").on(table.ipHash, table.createdAt)],
);

export const statusLog = pgTable(
  "status_log",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    sequence: bigint("sequence", { mode: "number" }).notNull(),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "restrict" }),
    eventType: auditEventType("event_type").notNull(),
    payload: jsonb("payload").notNull(),
    previousHash: text("previous_hash").notNull(),
    entryHash: text("entry_hash").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
  },
  (table) => [
    uniqueIndex("status_log_project_sequence_key").on(table.projectId, table.sequence),
    index("status_log_project_index").on(table.projectId, table.sequence),
  ],
);
