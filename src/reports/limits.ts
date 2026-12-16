import { createHmac } from "node:crypto";
import { and, eq, gt, sql } from "drizzle-orm";

import { db } from "@/db/client";
import { reportIpEvents, reports } from "@/db/schema";
import { configuration } from "@/config";

/**
 * Batas laju kiriman laporan anonim (Fase 06, Lapisan C).
 *
 * Kenapa ada: pelaporan anonim memang keputusan produk (tanpa akun warga), jadi
 * penyalahgunaan diredam berlapis — honeypot, Turnstile, batas laju, deteksi
 * duplikat, lalu moderasi manusia. Lapisan ini bukan bukti identitas siapa pun.
 *
 * Tiga batas, dan ketiganya independen:
 *   - per PERANGKAT: 3 kiriman berhasil / 15 menit (dihitung dari `reports`
 *     memakai `device_token_hash` yang sudah ada — tidak perlu tabel baru);
 *   - per ALAMAT IP: 10 kiriman berhasil / 15 menit;
 *   - percobaan GAGAL: 20 / 15 menit per alamat IP.
 *
 * ⛔ Alamat IP disimpan sebagai HMAC, tidak pernah apa adanya. Kata sandinya
 * (`DEVICE_TOKEN_SECRET`) hanya ada di server.
 *
 * ⛔ `X-Forwarded-For` hanya dipercaya kalau permintaan datang dari proksi balik
 * kita sendiri, yang ditandai header bersama `X-Telusur-Proxy`. Tanpa tanda itu
 * header kiriman klien diabaikan sepenuhnya — kalau tidak, siapa pun bisa
 * memalsukan IP dan batas ini tidak berarti apa-apa.
 */

export const BATAS_PERANGKAT_PER_JENDELA = 3;
export const BATAS_IP_PER_JENDELA = 10;
export const BATAS_GAGAL_PER_JENDELA = 20;
export const JENDELA_MENIT = 15;
/** Berapa lama catatan per-IP disimpan sebelum dibuang. */
const RETENSI_JAM = 24;

export type HasilBatas =
  | { ok: true; ipTerverifikasi: boolean }
  | { ok: false; pesan: string; retryAfterDetik: number };

/** Alamat IP yang dipakai untuk pembatasan, beserta tingkat kepercayaannya. */
export function alamatIpPermintaan(kepala: Headers): { ip: string | null; tepercaya: boolean } {
  const tanda = kepala.get("x-telusur-proxy") ?? "";
  const rahasiaProksi = process.env.PROXY_HEADER_SECRET ?? "";
  const dariProksiKita = rahasiaProksi.length >= 16 && tanda.length > 0 && tanda === rahasiaProksi;

  if (!dariProksiKita) {
    // Permintaan tidak lewat proksi kita: header kiriman klien tidak dipercaya.
    return { ip: null, tepercaya: false };
  }

  const rantai = (kepala.get("x-forwarded-for") ?? "")
    .split(",")
    .map((bagian) => bagian.trim())
    .filter((bagian) => bagian.length > 0);

  // Entri TERAKHIR adalah yang ditambahkan proksi kita (yang dilihatnya sendiri
  // sebagai lawan bicara). Entri sebelumnya bisa saja karangan klien.
  const ip = rantai.length > 0 ? (rantai[rantai.length - 1] ?? null) : (kepala.get("x-real-ip") ?? null);
  return { ip: ip === null || ip === "" ? null : ip, tepercaya: true };
}

/** Penyamaran alamat untuk penyimpanan; hasilnya stabil sehingga bisa dihitung. */
export function samarkanIp(ip: string): string {
  return createHmac("sha256", `${configuration.DEVICE_TOKEN_SECRET}:ip`).update(ip).digest("hex");
}

/** Membuang catatan lama supaya tabelnya tidak tumbuh tanpa batas. */
export async function bersihkanPeristiwaIp(): Promise<void> {
  await db.delete(reportIpEvents).where(sql`${reportIpEvents.createdAt} < now() - interval '${sql.raw(String(RETENSI_JAM))} hours'`);
}

/**
 * Memeriksa ketiga batas. Dipanggil SEBELUM pekerjaan mahal (dekode gambar).
 * Pemeriksaan bersifat "cek lalu catat": untuk prototipe lomba ini cukup, dan
 * jalur kiriman tetap menjalankan penjaga duplikat 24 jam + kunci penasihat
 * sehingga dua kiriman bersamaan tidak bisa menghasilkan dua laporan.
 */
export async function periksaBatasLaju(masukan: {
  ip: string | null;
  ipTepercaya: boolean;
  deviceTokenHash: string;
}): Promise<HasilBatas> {
  const batasWaktu = new Date(Date.now() - JENDELA_MENIT * 60_000);

  const [perangkat] = await db
    .select({ jumlah: sql<number>`count(*)::int` })
    .from(reports)
    .where(
      and(
        eq(reports.deviceTokenHash, masukan.deviceTokenHash),
        eq(reports.origin, "DEMO_SUBMISSION"),
        gt(reports.submittedAt, batasWaktu),
      ),
    );

  if ((perangkat?.jumlah ?? 0) >= BATAS_PERANGKAT_PER_JENDELA) {
    return {
      ok: false,
      pesan: `Perangkat ini sudah mengirim ${BATAS_PERANGKAT_PER_JENDELA} laporan dalam ${JENDELA_MENIT} menit terakhir. Coba lagi sebentar lagi.`,
      retryAfterDetik: JENDELA_MENIT * 60,
    };
  }

  if (masukan.ip !== null && masukan.ipTepercaya) {
    const ipHash = samarkanIp(masukan.ip);
    const [barisIp] = await db
      .select({
        berhasil: sql<number>`count(*) filter (where ${reportIpEvents.berhasil})::int`,
        gagal: sql<number>`count(*) filter (where not ${reportIpEvents.berhasil})::int`,
      })
      .from(reportIpEvents)
      .where(and(eq(reportIpEvents.ipHash, ipHash), gt(reportIpEvents.createdAt, batasWaktu)));

    if ((barisIp?.berhasil ?? 0) >= BATAS_IP_PER_JENDELA) {
      return {
        ok: false,
        pesan: `Jaringan ini sudah mengirim ${BATAS_IP_PER_JENDELA} laporan dalam ${JENDELA_MENIT} menit terakhir. Coba lagi sebentar lagi.`,
        retryAfterDetik: JENDELA_MENIT * 60,
      };
    }
    if ((barisIp?.gagal ?? 0) >= BATAS_GAGAL_PER_JENDELA) {
      return {
        ok: false,
        pesan: `Terlalu banyak percobaan kiriman yang gagal dari jaringan ini. Coba lagi dalam ${JENDELA_MENIT} menit.`,
        retryAfterDetik: JENDELA_MENIT * 60,
      };
    }
    return { ok: true, ipTerverifikasi: true };
  }

  /*
   * Alamat tidak bisa dipercaya (belum lewat proksi kita, atau proksinya belum
   * menyetel penanda). Batas IP tidak dijalankan — menjalankannya dengan satu
   * "ember" bersama justru akan memblokir semua orang — tetapi batas perangkat
   * dan penjaga duplikat tetap berlaku. Setelah HTTPS + proksi balik aktif,
   * jalur ini tidak terpakai lagi.
   */
  return { ok: true, ipTerverifikasi: false };
}

/** Mencatat satu percobaan kiriman untuk pembatasan per-IP. */
export async function catatPeristiwaIp(
  tx: { insert: typeof db.insert } | typeof db,
  ip: string | null,
  ipTepercaya: boolean,
  berhasil: boolean,
): Promise<void> {
  if (ip === null || !ipTepercaya) {
    return;
  }
  await tx.insert(reportIpEvents).values({ ipHash: samarkanIp(ip), berhasil });
}
