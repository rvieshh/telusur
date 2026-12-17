/**
 * Uji lapisan data asisten di LINGKUNGAN TERISOLASI (telusur_uji08).
 *
 *   set -a; . /etc/telusur/uji-lokal.env; unset DATABASE_CA_CERT; set +a
 *   npx tsx scripts/uji-konteks-uji08.ts
 *
 * Membuktikan tiga hal yang diminta:
 *   1. Proyek yang BARU dibuat langsung bisa ditemukan asisten (tanpa restart,
 *      tanpa melatih ulang, tanpa mendata manual).
 *   2. Nilai yang DIUBAH langsung tercermin pada permintaan berikutnya.
 *   3. Proyek yang DIARSIPKAN hilang dari semua jalur publik.
 *
 * Basis data produksi tidak disentuh: skrip menolak jalan kalau nama basis
 * datanya bukan telusur_uji08.
 */
import { sql } from "drizzle-orm";

import { db, queryClient } from "@/db/client";
import { bandingkanProyek, cariProyek, saringProyek, statistikPublik } from "@/asisten/konteks";
import { indeksLengkap } from "@/asisten/alat";

let gagal = 0;
const periksa = (syarat: boolean, pesan: string) => {
  console.log(`  ${syarat ? "✓" : "✗"} ${pesan}`);
  if (!syarat) gagal += 1;
};

const SLUG = "uji-asisten-proyek-baru";
const NAMA = "Uji Asisten Proyek Baru";

async function namaBasisData(): Promise<string> {
  const [b] = await db.execute<{ n: string }>(sql`select current_database() as n`);
  return b?.n ?? "";
}

async function hapusSisa() {
  await db.execute(sql`delete from monitoring_snapshots where project_id in (select id from projects where slug = ${SLUG})`);
  await db.execute(sql`delete from projects where slug = ${SLUG}`);
}

async function main() {
  const basis = await namaBasisData();
  console.log(`  basis data: ${basis}`);
  if (basis !== "telusur_uji08") {
    throw new Error("Skrip ini hanya boleh jalan di basis data telusur_uji08.");
  }

  await hapusSisa();
  const sebelum = await statistikPublik();
  periksa(sebelum.total === 18, `titik awal: ${sebelum.total} proyek aktif (harap 18)`);
  periksa(!(await indeksLengkap()).includes(SLUG), "proyek uji belum ada di indeks asisten");

  // 1. Proyek baru dibuat lewat jalur basis data yang sama dengan panel admin.
  const id = crypto.randomUUID();
  await db.execute(sql`
    insert into projects (id, slug, name, category, kecamatan, desa, latitude, longitude,
      budget_allocation, payment_realization, contractor, funding_source, start_date, end_date,
      official_progress, description)
    values (${id}, ${SLUG}, ${NAMA}, 'JALAN', 'Denpasar Selatan', 'Uji Desa', -8.7, 115.2,
      1500000000, 300000000, 'PT Uji Kontraktor', 'APBD', now(), now() + interval '90 days',
      10, 'Proyek yang dibuat khusus untuk menguji lapisan data asisten.')
  `);
  await db.execute(sql`
    insert into monitoring_snapshots (id, project_id, official_progress, expected_progress, status,
      community_progress, progress_gap, eligible_report_count, eligible_device_count, flags, explanation, computed_at)
    values (${crypto.randomUUID()}, ${id}, 10, 50, 'ANOMALI', 40, 30, 3, 2, array['uji'], 'Snapshot uji.', now())
  `);

  const indeks = await indeksLengkap();
  periksa(indeks.includes(SLUG) && indeks.includes(NAMA), "proyek baru LANGSUNG muncul di indeks asisten");
  const stat2 = await statistikPublik();
  periksa(stat2.total === 19, `jumlah proyek aktif menjadi ${stat2.total} (harap 19)`);

  const cari = await cariProyek("uji asisten proyek baru", 5);
  periksa(cari.some((p) => p.slug === SLUG), "pencarian nama menemukan proyek baru");
  const cariSebagian = await cariProyek("uji asisten", 5);
  periksa(cariSebagian.some((p) => p.slug === SLUG), "pencarian sebagian nama menemukan proyek baru");
  const saring = await saringProyek({ kecamatan: "Denpasar Selatan", status: "anomali" }, 10);
  periksa(saring.some((p) => p.slug === SLUG), "saringan kecamatan + status menemukan proyek baru");

  // 2. Nilai diubah: anggaran dan progres resmi.
  await db.execute(sql`update projects set budget_allocation = 2750000000, official_progress = 44 where id = ${id}`);
  const detail = await bandingkanProyek([SLUG]);
  const p = detail[0];
  periksa(p !== undefined, "rincian proyek bisa diambil lewat slug");
  periksa(p?.anggaran === 2_750_000_000, `anggaran terubah tercermin (Rp${(p?.anggaran ?? 0).toLocaleString("id-ID")})`);
  periksa(p?.progresResmi === 44, `progres resmi terubah tercermin (${p?.progresResmi}%)`);

  // 3. Diarsipkan: harus hilang dari semua jalur publik.
  await db.execute(sql`update projects set archived_at = now() where id = ${id}`);
  periksa(!(await indeksLengkap()).includes(SLUG), "setelah diarsipkan, proyek HILANG dari indeks asisten");
  periksa((await cariProyek("uji asisten proyek baru", 5)).every((x) => x.slug !== SLUG), "pencarian tidak lagi menemukannya");
  periksa((await bandingkanProyek([SLUG])).length === 0, "rincian menolak proyek terarsip");
  const stat3 = await statistikPublik();
  periksa(stat3.total === 18, `jumlah proyek aktif kembali ${stat3.total}`);

  await hapusSisa();
  console.log("  sisa data uji dibersihkan ✓");
}

main()
  .then(async () => {
    console.log(`\nRingkasan: ${gagal === 0 ? "SEMUA LULUS ✓" : gagal + " GAGAL ✗"}`);
    await queryClient.end();
    process.exitCode = gagal === 0 ? 0 : 1;
  })
  .catch(async (e: unknown) => {
    console.error("Gagal menjalankan uji:", e instanceof Error ? e.message : String(e));
    await queryClient.end();
    process.exitCode = 1;
  });
