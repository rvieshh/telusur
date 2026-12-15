/**
 * Penerjemahan jenis peristiwa audit menjadi kalimat Indonesia yang bisa dibaca
 * pengunjung biasa.
 *
 * Dipisah dari kueri supaya bisa diuji tanpa basis data, dan supaya satu-satunya
 * tempat yang tahu istilah teknis `audit_event_type` adalah berkas ini.
 */

export const timelineLabel: Record<string, string> = {
  PROJECT_CREATED: "Proyek tercatat dalam sistem pemantauan",
  SOURCE_UPDATED: "Sumber data resmi diperbarui",
  REPORT_SUBMITTED: "Bukti warga diterima",
  REPORT_HIDDEN: "Laporan warga disembunyikan setelah peninjauan",
  REPORT_RESTORED: "Laporan warga ditampilkan kembali",
  STATUS_CHANGED: "Status pemantauan berubah",
};

/** Label yang dipakai kalau ada jenis peristiwa baru yang belum dikenal. */
export const timelineLabelFallback = "Catatan sistem diperbarui";

export function timelineLabelFor(eventType: string): string {
  return timelineLabel[eventType] ?? timelineLabelFallback;
}

/**
 * Keterangan singkat per jenis peristiwa, untuk menjelaskan KEAPA yang berubah
 * tanpa membuka istilah teknis.
 */
export const timelineHint: Record<string, string> = {
  PROJECT_CREATED: "Proyek mulai dipantau Telusur.",
  SOURCE_UPDATED: "Data resmi proyek ini diperbarui dari sumbernya.",
  REPORT_SUBMITTED: "Seorang warga mengirimkan foto dan estimasi kondisi lapangan.",
  REPORT_HIDDEN: "Sebuah laporan dirahasiakan sementara setelah peninjauan.",
  REPORT_RESTORED: "Laporan yang sempat dirahasiakan ditampilkan kembali.",
  STATUS_CHANGED: "Mesin pemantauan menetapkan status baru untuk proyek ini.",
};

export function timelineHintFor(eventType: string): string | null {
  return timelineHint[eventType] ?? null;
}
