import { desc, eq, sql } from "drizzle-orm";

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
 * Angka dihitung oleh BASIS DATA (count/avg), bukan oleh model bahasa — model
 * hanya membaca hasilnya. Itu yang menjaga jawaban tetap dapat dipertanggung-
 * jawabkan.
 */

export type RingkasProyek = {
  slug: string;
  nama: string;
  kategori: string;
  kecamatan: string;
  desa: string;
  progresResmi: number;
  estimasiWarga: number | null;
  selisih: number | null;
  status: string;
  penjelasan: string;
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

/** Daftar proyek AKTIF beserta status pemantauan terakhirnya. Arsip tidak ikut. */
export async function ringkasSemuaProyek(): Promise<RingkasProyek[]> {
  const baris = await db
    .select({
      slug: projects.slug,
      nama: projects.name,
      kategori: projects.category,
      kecamatan: projects.kecamatan,
      desa: projects.desa,
      progresResmi: projects.officialProgress,
      estimasiWarga: monitoringSnapshots.communityProgress,
      selisih: monitoringSnapshots.progressGap,
      status: monitoringSnapshots.status,
      penjelasan: monitoringSnapshots.explanation,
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
    progresResmi: Number(b.progresResmi),
    estimasiWarga: b.estimasiWarga === null ? null : Number(b.estimasiWarga),
    selisih: b.selisih === null ? null : Number(b.selisih),
    status: String(b.status),
    penjelasan: b.penjelasan,
    jumlahLaporanLayak: Number(b.jumlahLaporanLayak),
    jumlahPerangkatLayak: Number(b.jumlahPerangkatLayak),
  }));
}

/** Statistik ringkas untuk jawaban pertanyaan umum. */
export async function statistikPublik(): Promise<{
  total: number;
  perStatus: Record<string, number>;
  rataSelisihAbsolut: number | null;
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
    palingSelisih: [...semua]
      .filter((p) => p.selisih !== null)
      .sort((a, b) => Math.abs(b.selisih ?? 0) - Math.abs(a.selisih ?? 0))
      .slice(0, 3),
  };
}

/** Pencarian proyek sederhana: nama, kecamatan, desa, atau slug. */
export async function cariProyek(kata: string, batas = 3): Promise<RingkasProyek[]> {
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
    if (`${p.kecamatan} ${p.desa}`.toLowerCase().includes(kunci)) return 3;
    return 99;
  };
  return semua
    .map((p) => ({ p, s: skor(p) }))
    .filter((x) => x.s < 99)
    .sort((a, b) => a.s - b.s || a.p.nama.localeCompare(b.p.nama, "id"))
    .slice(0, batas)
    .map((x) => x.p);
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
    .where(sql`${projects.archivedAt} is not null`)
    .orderBy(desc(projects.name));
  return b?.n ?? 0;
}

void eq;

/**
 * Proyek menurut status pemantauan — dipakai saat pertanyaan menyebut status
 * ("proyek mana yang anomali?"). Tanpa ini, konteks hanya berisi proyek dengan
 * selisih terbesar, yang belum tentu berstatus yang ditanyakan.
 */
export async function proyekBerstatus(statusKunci: string, batas = 4): Promise<RingkasProyek[]> {
  const semua = await ringkasSemuaProyek();
  return semua
    .filter((p) => p.status.toLowerCase().includes(statusKunci))
    .sort((a, b) => Math.abs(b.selisih ?? 0) - Math.abs(a.selisih ?? 0))
    .slice(0, batas);
}
