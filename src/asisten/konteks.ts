import { sql } from "drizzle-orm";

import { db } from "@/db/client";
import { monitoringSnapshots, projects } from "@/db/schema";

/**
 * Konteks publik untuk Asisten Telusur.
 *
 * ⛔ Ini satu-satunya pintu data yang dipakai asisten. Semuanya diambil dari
 * kueri publik yang sama dengan yang dipakai situs: tanpa laporan mentah, tanpa
 * bukti privat, tanpa catatan moderasi, tanpa koordinat presisi pelapor, tanpa
 * token perangkat, tanpa koordinat internal, dan tanpa apa pun dari tabel admin.
 *
 * Angka dihitung oleh BASIS DATA atau oleh kode di berkas ini (count/sum/max),
 * bukan oleh model bahasa — model hanya membaca hasilnya. Itu yang menjaga
 * jawaban tetap dapat dipertanggungjawabkan.
 *
 * Proyek yang diarsipkan TIDAK PERNAH ikut: setiap kueri menuntut
 * `archived_at is null`, sehingga proyek terarsip tidak bisa muncul di jawaban
 * maupun di hitungan agregat.
 */

export type RingkasProyek = {
  slug: string;
  nama: string;
  kategori: string;
  kecamatan: string;
  desa: string;
  /** Pagu anggaran dalam rupiah penuh. */
  anggaran: number;
  /** Realisasi pembayaran dalam rupiah penuh. */
  realisasi: number;
  kontraktor: string;
  sumberDana: string;
  mulai: string;
  selesai: string;
  progresResmi: number;
  estimasiWarga: number | null;
  selisih: number | null;
  status: string;
  penjelasan: string;
  tanda: string[];
  jumlahLaporanLayak: number;
  jumlahPerangkatLayak: number;
};

const LABEL_STATUS: Record<string, string> = {
  MENUNGGU_VERIFIKASI: "Menunggu verifikasi",
  WAJAR: "Wajar",
  WASPADA: "Waspada",
  ANOMALI: "Anomali",
};

export const labelStatus = (s: string): string => LABEL_STATUS[s] ?? s;

/** Kunci status yang sah, dipakai untuk memvalidasi argumen alat. */
export const KUNCI_STATUS = ["menunggu", "wajar", "waspada", "anomali"] as const;

const tanggal = (t: Date | null): string =>
  t === null ? "tidak tercatat" : new Date(t).toISOString().slice(0, 10);

/** Daftar proyek AKTIF beserta status pemantauan terakhirnya. Arsip tidak ikut. */
export async function ringkasSemuaProyek(): Promise<RingkasProyek[]> {
  const baris = await db
    .select({
      slug: projects.slug,
      nama: projects.name,
      kategori: projects.category,
      kecamatan: projects.kecamatan,
      desa: projects.desa,
      anggaran: projects.budgetAllocation,
      realisasi: projects.paymentRealization,
      kontraktor: projects.contractor,
      sumberDana: projects.fundingSource,
      mulai: projects.startDate,
      selesai: projects.endDate,
      progresResmi: projects.officialProgress,
      estimasiWarga: monitoringSnapshots.communityProgress,
      selisih: monitoringSnapshots.progressGap,
      status: monitoringSnapshots.status,
      penjelasan: monitoringSnapshots.explanation,
      tanda: monitoringSnapshots.flags,
      jumlahLaporanLayak: monitoringSnapshots.eligibleReportCount,
      jumlahPerangkatLayak: monitoringSnapshots.eligibleDeviceCount,
    })
    .from(projects)
    .innerJoin(
      monitoringSnapshots,
      sql`${monitoringSnapshots.projectId} = ${projects.id} and ${monitoringSnapshots.computedAt} = (
        select max(computed_at) from monitoring_snapshots where project_id = ${projects.id}
      )`,
    )
    .where(sql`${projects.archivedAt} is null`)
    .orderBy(projects.name);

  return baris.map((b) => ({
    slug: b.slug,
    nama: b.nama,
    kategori: String(b.kategori),
    kecamatan: b.kecamatan,
    desa: b.desa,
    anggaran: Number(b.anggaran),
    realisasi: Number(b.realisasi),
    kontraktor: b.kontraktor,
    sumberDana: b.sumberDana,
    mulai: tanggal(b.mulai),
    selesai: tanggal(b.selesai),
    progresResmi: Number(b.progresResmi),
    estimasiWarga: b.estimasiWarga === null ? null : Number(b.estimasiWarga),
    selisih: b.selisih === null ? null : Number(b.selisih),
    status: String(b.status),
    penjelasan: b.penjelasan,
    // `flags` adalah kolom array teks; dinormalkan supaya tipe tetap pasti.
    tanda: Array.isArray(b.tanda) ? b.tanda.filter((t): t is string => typeof t === "string") : [],
    jumlahLaporanLayak: Number(b.jumlahLaporanLayak),
    jumlahPerangkatLayak: Number(b.jumlahPerangkatLayak),
  }));
}

/** Statistik ringkas. Seluruh angka dihitung dari himpunan aktif yang lengkap. */
export async function statistikPublik(): Promise<{
  total: number;
  perStatus: Record<string, number>;
  rataSelisihAbsolut: number | null;
  totalAnggaran: number;
  totalRealisasi: number;
  palingSelisih: RingkasProyek[];
}> {
  const semua = await ringkasSemuaProyek();
  const perStatus: Record<string, number> = {};
  for (const p of semua) {
    perStatus[p.status] = (perStatus[p.status] ?? 0) + 1;
  }
  const denganSelisih = semua.filter((p) => p.selisih !== null);
  const rata =
    denganSelisih.length === 0
      ? null
      : denganSelisih.reduce((jml, p) => jml + Math.abs(p.selisih ?? 0), 0) / denganSelisih.length;

  return {
    total: semua.length,
    perStatus,
    rataSelisihAbsolut: rata,
    // Dijumlahkan di sini, bukan oleh model — model tidak boleh menghitung total
    // dari daftar yang belum tentu lengkap.
    totalAnggaran: semua.reduce((jml, p) => jml + p.anggaran, 0),
    totalRealisasi: semua.reduce((jml, p) => jml + p.realisasi, 0),
    palingSelisih: [...denganSelisih]
      .sort((a, b) => Math.abs(b.selisih ?? 0) - Math.abs(a.selisih ?? 0))
      .slice(0, 3),
  };
}

/** Pencarian proyek: nama, slug, kecamatan, desa, kategori, atau kontraktor. */
export async function cariProyek(kata: string, batas = 5): Promise<RingkasProyek[]> {
  const kunci = kata.trim().toLowerCase();
  if (kunci.length < 3) {
    return [];
  }
  const semua = await ringkasSemuaProyek();
  const skor = (p: RingkasProyek): number => {
    const nama = p.nama.toLowerCase();
    if (nama === kunci) return 0;
    if (nama.startsWith(kunci)) return 1;
    if (nama.includes(kunci)) return 2;
    if (p.slug.toLowerCase().includes(kunci)) return 3;
    if (`${p.kecamatan} ${p.desa}`.toLowerCase().includes(kunci)) return 4;
    if (p.kontraktor.toLowerCase().includes(kunci)) return 5;
    if (p.kategori.toLowerCase().includes(kunci)) return 6;
    return 99;
  };
  return semua
    .map((p) => ({ p, s: skor(p) }))
    .filter((x) => x.s < 99)
    .sort((a, b) => a.s - b.s || a.p.nama.localeCompare(b.p.nama, "id"))
    .slice(0, Math.max(1, Math.min(batas, 10)))
    .map((x) => x.p);
}

export type Saringan = {
  status?: string;
  kecamatan?: string;
  desa?: string;
  kategori?: string;
  kontraktor?: string;
};

/** Menyaring proyek aktif menurut status/kecamatan/desa/kategori/kontraktor. */
export async function saringProyek(s: Saringan, batas = 8): Promise<RingkasProyek[]> {
  const cocok = (nilai: string, kunci: string | undefined): boolean =>
    kunci === undefined || kunci.trim() === "" || nilai.toLowerCase().includes(kunci.trim().toLowerCase());

  const semua = await ringkasSemuaProyek();
  return semua
    .filter(
      (p) =>
        cocok(labelStatus(p.status), s.status) &&
        cocok(p.kecamatan, s.kecamatan) &&
        cocok(p.desa, s.desa) &&
        cocok(p.kategori, s.kategori) &&
        cocok(p.kontraktor, s.kontraktor),
    )
    .sort((a, b) => Math.abs(b.selisih ?? 0) - Math.abs(a.selisih ?? 0))
    .slice(0, Math.max(1, Math.min(batas, 20)));
}

/** Proyek menurut status pemantauan. */
export async function proyekBerstatus(statusKunci: string, batas = 8): Promise<RingkasProyek[]> {
  return saringProyek({ status: statusKunci }, batas);
}

/** Proyek yang punya tanda pemantauan (mis. indikasi duplikat atau klaim mencurigakan). */
export async function proyekBertanda(batas = 10): Promise<RingkasProyek[]> {
  const semua = await ringkasSemuaProyek();
  return semua.filter((p) => p.tanda.length > 0).slice(0, Math.max(1, Math.min(batas, 20)));
}

/** Urutan proyek menurut anggaran terbesar atau selisih terbesar. */
export async function urutkanProyek(urut: "anggaran" | "selisih", batas = 5): Promise<RingkasProyek[]> {
  const semua = await ringkasSemuaProyek();
  const jml = Math.max(1, Math.min(batas, 20));
  return urut === "anggaran"
    ? [...semua].sort((a, b) => b.anggaran - a.anggaran).slice(0, jml)
    : [...semua]
        .filter((p) => p.selisih !== null)
        .sort((a, b) => Math.abs(b.selisih ?? 0) - Math.abs(a.selisih ?? 0))
        .slice(0, jml);
}

/** Detail publik beberapa proyek sekaligus, untuk perbandingan. */
export async function bandingkanProyek(slug: string[]): Promise<RingkasProyek[]> {
  const diminta = slug.map((s) => s.trim().toLowerCase()).filter((s) => s !== "");
  if (diminta.length === 0) return [];
  const semua = await ringkasSemuaProyek();
  return semua.filter((p) => diminta.includes(p.slug.toLowerCase())).slice(0, 8);
}

/** Fakta metodologi yang dipakai jawaban — angka yang BENAR-BENAR diterapkan. */
export const FAKTA_METODOLOGI = [
  "Setiap laporan baru menunggu tinjauan manusia dan belum mengubah angka publik.",
  "Laporan berkontribusi hanya kalau DISETUJUI dan buktinya kelas LAYAK dengan bobot di atas nol; persetujuan administrator tidak bisa menembus syarat kelayakan.",
  "Jarak dihitung di server dari lokasi perangkat ke titik proyek; sampai 2.000 m masih diperhitungkan, di luar itu ditandai perlu tinjauan.",
  "Bobot kedekatan: penuh pada 150 m, 0,7 pada 500 m, 0,4 pada 2.000 m.",
  "Foto yang identik atau mirip di bawah ambang 5 bit ditandai terindikasi duplikat — indikasi untuk diperiksa, bukan tuduhan.",
  "Sebuah proyek butuh bukti layak dari minimal 2 perangkat berbeda; satu perangkat maksimal 1 laporan layak per proyek per 24 jam.",
  "Estimasi warga adalah rata-rata berbobot dari laporan yang layak dan sudah disetujui.",
  "Status pemantauan: Wajar bila selisih di bawah 15 poin persentase, Waspada 15 sampai di bawah 30, Anomali 30 atau lebih.",
  "Anomali adalah indikasi pemantauan, BUKAN bukti korupsi atau pelanggaran hukum.",
  "GPS peramban, identitas perangkat, dan kemiripan citra hanyalah petunjuk pendukung, bukan bukti kehadiran fisik atau identitas orang.",
];

/** Membuang proyek yang diarsipkan dari konteks (tidak pernah publik). */
export async function proyekTerarsip(): Promise<number> {
  const [b] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(projects)
    .where(sql`${projects.archivedAt} is not null`);
  return b?.n ?? 0;
}

/** Baris ringkas untuk konteks model: cukup untuk memilih, tanpa detail panjang. */
export function barisIndeks(p: RingkasProyek): string {
  const estimasi = p.estimasiWarga === null ? "belum ada" : `${p.estimasiWarga.toFixed(1)}%`;
  const selisih = p.selisih === null ? "belum ada" : `${Math.abs(p.selisih).toFixed(1)} poin`;
  return `- [${p.slug}] ${p.nama} — Kecamatan ${p.kecamatan}, ${p.desa} · ${p.kategori} · resmi ${p.progresResmi}% · warga ${estimasi} · selisih ${selisih} · ${labelStatus(p.status)}`;
}

/** Rincian panjang satu proyek: dipakai saat model butuh detail atau membandingkan. */
export function rincianProyek(p: RingkasProyek): string {
  const estimasi = p.estimasiWarga === null ? "belum ada" : `${p.estimasiWarga.toFixed(1)}%`;
  const selisih = p.selisih === null ? "belum ada" : `${Math.abs(p.selisih).toFixed(1)} poin`;
  return [
    `[${p.slug}] ${p.nama}`,
    `  kategori: ${p.kategori} · Kecamatan ${p.kecamatan}, ${p.desa}`,
    `  anggaran: Rp${p.anggaran.toLocaleString("id-ID")} · realisasi: Rp${p.realisasi.toLocaleString("id-ID")} · sumber dana: ${p.sumberDana}`,
    `  kontraktor: ${p.kontraktor} · jadwal: ${p.mulai} sampai ${p.selesai}`,
    `  progres resmi: ${p.progresResmi}% · estimasi warga: ${estimasi} · selisih: ${selisih} · status: ${labelStatus(p.status)}`,
    `  laporan layak: ${p.jumlahLaporanLayak} dari ${p.jumlahPerangkatLayak} perangkat · tanda: ${p.tanda.length === 0 ? "tidak ada" : p.tanda.join(", ")}`,
    `  catatan mesin: ${p.penjelasan}`,
  ].join("\n");
}
