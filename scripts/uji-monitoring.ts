/**
 * Skenario demonstrasi Fase 04 — dijalankan di basis data terisolasi.
 *
 * Alur yang dibuktikan, berurutan:
 *   1. warga mengirim laporan (dua perangkat berbeda),
 *   2. sistem menilai buktinya secara otomatis,
 *   3. laporan menunggu tinjauan dan BELUM mengubah angka publik,
 *   4. operasi server yang berwenang menyetujui laporan layak,
 *   5. mesin pemantauan menghitung ulang estimasi warga,
 *   6. klasifikasi ikut berubah bila selisihnya memang berubah,
 *   7. riwayat audit tetap sah.
 *
 * Ditambah pemeriksaan batas: laporan jauh disetujui tetap TIDAK berkontribusi,
 * penolakan wajib beralasan, dan moderasi ulang ditolak.
 *
 * ⛔ Dijalankan lewat scripts/demo-fase-04.sh, yang memakai basis data salinan
 * dan direktori bukti terpisah — bukan basis data atau bukti yang tayang publik.
 */
import { and, asc, desc, eq } from "drizzle-orm";

import { db } from "@/db/client";
import { monitoringSnapshots, projects, reports, statusLog } from "@/db/schema";
import { verifyChain } from "@/audit/chain";
import { detailLaporan, setujuiLaporan, tolakLaporan } from "@/moderation/operations";

const DASAR = process.env.DASAR ?? "http://127.0.0.1:3102";
const SLUG_TUJUAN = process.env.SLUG ?? "peningkatan-jalan-poros-banjar-padangsambian";

let gagal = 0;
function cek(nama: string, lulus: boolean, detail: string) {
  if (!lulus) gagal += 1;
  console.log(`${lulus ? "LULUS" : "GAGAL"}  ${nama} — ${detail}`);
}

async function salinanPng(warna: { r: number; g: number; b: number }): Promise<Uint8Array> {
  const sharp = (await import("sharp")).default;
  /*
   * Pola dipilih dari warna yang dikirim pemanggil, tidak dari warna itu
   * sendiri: gambar yang seluruhnya satu warna menghasilkan hash perseptual
   * yang hampir sama, sehingga mesin pendeteksi duplikat — dengan BENAR —
   * menandainya sebagai foto kembar dan laporan uji jadi tidak layak.
   * Jadi setiap citra uji diberi struktur besar yang berbeda dan jelas.
   */
  const pola = (warna.r + warna.g + warna.b) % 8;
  const bentuk =
    [
      '<rect width="320" height="120" fill="#f2f2f0"/><rect y="120" width="320" height="120" fill="#2b2b28"/>',
      '<rect width="160" height="240" fill="#d8d5cf"/><rect x="160" width="160" height="240" fill="#55524c"/>',
      '<rect width="320" height="240" fill="#e9e6e0"/><circle cx="160" cy="120" r="78" fill="#3a3833"/>',
      '<rect width="320" height="240" fill="#faf9f6"/><path d="M0 0 L320 240 M-40 40 L280 280" stroke="#26251f" stroke-width="26"/>',
      '<rect width="320" height="240" fill="#efece6"/><path d="M160 20 L300 220 L20 220 Z" fill="#33312c"/>',
      '<rect width="320" height="240" fill="#2e2c27"/><rect x="30" y="30" width="260" height="70" fill="#f4f2ee"/><rect x="30" y="140" width="260" height="70" fill="#f4f2ee"/>',
      '<rect width="320" height="240" fill="#f7f5f1"/><ellipse cx="100" cy="120" rx="70" ry="45" fill="#3d3b35"/><ellipse cx="230" cy="150" rx="55" ry="35" fill="#8a877f"/>',
      '<rect width="320" height="240" fill="#1f1e1a"/><rect x="0" y="0" width="320" height="40" fill="#f5f3ef"/><rect x="0" y="200" width="320" height="40" fill="#f5f3ef"/>',
    ][pola] ?? "";

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="240">${bentuk}</svg>`;
  const buffer = await sharp(Buffer.from(svg)).jpeg({ quality: 84 }).toBuffer();
  return new Uint8Array(buffer);
}

async function kirim(proyekSlug: string, lat: number, lon: number, progress: number, warna: { r: number; g: number; b: number }, penanda: string) {
  const data = new FormData();
  data.set("projectSlug", proyekSlug);
  data.set("claimedProgress", String(progress));
  data.set("latitude", String(lat));
  data.set("longitude", String(lon));
  data.set("accuracyMeters", "12");
  data.set("note", `${penanda} — skenario demonstrasi Fase 04`);
  data.set("isAnonymous", "ya");
  data.set("pernyataan", "ya");
  data.append(
    "photos",
    new Blob([new Uint8Array(await salinanPng(warna)) as unknown as BlobPart], { type: "image/jpeg" }),
    "bukti.jpg",
  );
  const respons = await fetch(`${DASAR}/api/reports`, { method: "POST", body: data });
  const isi = (await respons.json()) as { rujukan?: string; pesan?: string };
  return { status: respons.status, isi };
}

async function snapshotProyek(projectId: string) {
  const [baris] = await db
    .select()
    .from(monitoringSnapshots)
    .where(eq(monitoringSnapshots.projectId, projectId))
    .orderBy(desc(monitoringSnapshots.computedAt))
    .limit(1);
  return baris ?? null;
}

async function jumlahSnapshot(projectId: string): Promise<number> {
  const baris = await db
    .select({ id: monitoringSnapshots.id })
    .from(monitoringSnapshots)
    .where(eq(monitoringSnapshots.projectId, projectId));
  return baris.length;
}

async function rantaiSah(projectId: string): Promise<{ sah: boolean; entri: number; alasan: string }> {
  const entri = await db
    .select({
      sequence: statusLog.sequence,
      previousHash: statusLog.previousHash,
      payload: statusLog.payload,
      entryHash: statusLog.entryHash,
      createdAt: statusLog.createdAt,
    })
    .from(statusLog)
    .where(eq(statusLog.projectId, projectId))
    .orderBy(asc(statusLog.sequence));

  const hasil = verifyChain(
    entri.map((item) => ({
      sequence: item.sequence,
      previousHash: item.previousHash,
      payload: item.payload as never,
      entryHash: item.entryHash,
      createdAt: item.createdAt,
    })),
  );

  return {
    sah: hasil.isValid,
    entri: entri.length,
    alasan: hasil.isValid ? "semua hash cocok" : hasil.reason,
  };
}

async function utama() {
  const [proyek] = await db
    .select({ id: projects.id, slug: projects.slug, name: projects.name, latitude: projects.latitude, longitude: projects.longitude })
    .from(projects)
    .where(eq(projects.slug, SLUG_TUJUAN))
    .limit(1);
  if (proyek === undefined) {
    throw new Error(`Proyek ${SLUG_TUJUAN} tidak ada di basis data uji.`);
  }

  const sebelum = await snapshotProyek(proyek.id);
  const snapshotSebelum = await jumlahSnapshot(proyek.id);
  console.log(`Proyek: ${proyek.name}`);
  console.log(`Keadaan awal: status=${sebelum?.status}, estimasi warga=${sebelum?.communityProgress}, snapshot=${snapshotSebelum}\n`);

  console.log("== 1-2. Warga mengirim laporan (dua perangkat berbeda) ==");
  const dekat = { lat: proyek.latitude + 0.0004, lon: proyek.longitude + 0.0004 };
  const kiriman = [];
  for (const [urutan, warna] of [
    [0, { r: 141, g: 110, b: 82 }],
    [1, { r: 96, g: 78, b: 65 }],
    [2, { r: 165, g: 150, b: 139 }],
  ] as [number, { r: number; g: number; b: number }][]) {
    const hasil = await kirim(proyek.slug, dekat.lat, dekat.lon, 40 + urutan * 3, warna, `UJI FASE 04 A${urutan}`);
    kiriman.push(hasil);
    cek(`kiriman ${urutan + 1} diterima`, hasil.status === 200, `status=${hasil.status} rujukan=${hasil.isi.rujukan ?? hasil.isi.pesan ?? "-"}`);
  }

  const jauh = { lat: proyek.latitude + 0.022, lon: proyek.longitude + 0.022 };
  const kirimanJauh = await kirim(proyek.slug, jauh.lat, jauh.lon, 55, { r: 12, g: 34, b: 6 }, "UJI FASE 04 JAUH");
  cek(
    "kiriman jauh diterima (untuk menguji batas radius)",
    kirimanJauh.status === 200,
    `status=${kirimanJauh.status} rujukan=${kirimanJauh.isi.rujukan ?? kirimanJauh.isi.pesan ?? "-"}`,
  );

  const barisBaru = await db
    .select({
      id: reports.id,
      publicRef: reports.publicRef,
      reviewStatus: reports.reviewStatus,
      evidenceClass: reports.evidenceClass,
      evidenceWeight: reports.evidenceWeight,
      isPubliclyVisible: reports.isPubliclyVisible,
      validation: reports.validationJson,
      note: reports.note,
    })
    .from(reports)
    .where(and(eq(reports.projectId, proyek.id), eq(reports.origin, "DEMO_SUBMISSION")))
    .orderBy(desc(reports.submittedAt));

  cek("empat laporan uji tersimpan (tiga dekat, satu jauh)", barisBaru.length === 4, `tersimpan=${barisBaru.length}`);
  const barisDekat = barisBaru.filter(
    (b) => (b.note ?? "").includes("A0") || (b.note ?? "").includes("A1") || (b.note ?? "").includes("A2"),
  );
  const barisJauh = barisBaru.find((b) => (b.note ?? "").includes("JAUH"));
  cek(
    "semuanya menunggu tinjauan dan belum publik",
    barisBaru.every((b) => b.reviewStatus === "MENUNGGU_TINJAUAN" && !b.isPubliclyVisible),
    barisBaru.map((b) => `${b.reviewStatus}/${b.isPubliclyVisible}`).join(", "),
  );
  cek(
    "validasi otomatis tersimpan sebagai alasan yang bisa dibaca",
    barisBaru.every((b) => {
      const v = b.validation as { alasan?: string[] } | null;
      return Array.isArray(v?.alasan) && (v?.alasan?.length ?? 0) > 0;
    }),
    `contoh: ${((barisBaru[0]?.validation as { alasan?: string[] } | null)?.alasan ?? []).join(" | ").slice(0, 120)}`,
  );
  cek(
    "laporan dekat dinilai LAYAK dengan bobot positif",
    barisDekat.length === 3 && barisDekat.every((b) => b.evidenceClass === "LAYAK" && b.evidenceWeight > 0),
    barisDekat.map((b) => `${b.evidenceClass}/${b.evidenceWeight.toFixed(3)}`).join(", "),
  );
  cek(
    "laporan jauh (di luar radius 2.000 m) tidak layak dan berbobot nol",
    barisJauh !== undefined && barisJauh.evidenceClass === "PERLU_TINJAUAN" && barisJauh.evidenceWeight === 0,
    barisJauh === undefined ? "tidak ada laporan jauh" : `${barisJauh.evidenceClass} bobot=${barisJauh.evidenceWeight}`,
  );

  const [publikSekarang] = await db
    .select()
    .from(monitoringSnapshots)
    .where(eq(monitoringSnapshots.projectId, proyek.id))
    .orderBy(desc(monitoringSnapshots.computedAt))
    .limit(1);
  cek(
    "laporan menunggu tinjauan TIDAK mengubah angka publik",
    (await jumlahSnapshot(proyek.id)) === snapshotSebelum &&
      publikSekarang?.status === sebelum?.status &&
      publikSekarang?.communityProgress === sebelum?.communityProgress,
    `snapshot=${await jumlahSnapshot(proyek.id)} status=${publikSekarang?.status} estimasi=${publikSekarang?.communityProgress}`,
  );

  const halamanSebelum = await (await fetch(`${DASAR}/proyek/${proyek.slug}`)).text();
  const buktiSebelum = (halamanSebelum.match(/\/api\/evidence\//g) ?? []).length;

  console.log("\n== 3. Penolakan wajib beralasan & moderasi tidak boleh diulang ==");
  const target = barisBaru[0];
  if (target === undefined) {
    throw new Error("Tidak ada laporan uji untuk dimoderasi.");
  }
  try {
    await tolakLaporan(target.id, { oleh: "uji@telusur.local", alasan: "pendek" });
    cek("penolakan tanpa alasan yang memadai ditolak", false, "tidak melempar galat");
  } catch (galat) {
    cek("penolakan tanpa alasan yang memadai ditolak", true, String(galat instanceof Error ? galat.message.slice(0, 60) : galat));
  }

  console.log("\n== 4-6. Moderator menyetujui laporan layak ==");
  const disetujui = barisDekat.slice(0, 2);
  for (const baris of disetujui) {
    const hasil = await setujuiLaporan(baris.id, { oleh: "uji@telusur.local" });
    cek(
      `laporan ${baris.publicRef} (${baris.evidenceClass}) disetujui & memicu hitung ulang`,
      hasil.reviewStatus === "DISETUJUI" && hasil.hitungUlang !== null && hasil.hitungUlang.berubah,
      `berubah=${hasil.hitungUlang?.berubah} status baru=${hasil.hitungUlang?.sekarang.status}`,
    );
  }

  const setelah = await snapshotProyek(proyek.id);
  const snapshotSetelahDua = await jumlahSnapshot(proyek.id);
  cek(
    "tiap persetujuan yang mengubah angka menambah tepat satu snapshot",
    snapshotSetelahDua === snapshotSebelum + 2,
    `snapshot=${snapshotSetelahDua} (sebelumnya ${snapshotSebelum})`,
  );
  cek(
    "estimasi warga berubah setelah persetujuan",
    setelah?.communityProgress !== sebelum?.communityProgress,
    `${sebelum?.communityProgress} -> ${setelah?.communityProgress}`,
  );
  cek(
    "klasifikasi dihitung dari mesin yang sama",
    setelah !== null && ["MENUNGGU_VERIFIKASI", "WAJAR", "WASPADA", "ANOMALI"].includes(setelah.status),
    `status=${setelah?.status} selisih=${setelah?.progressGap} perangkat=${setelah?.eligibleDeviceCount}`,
  );

  console.log("\n== 7. Bukti yang disetujui tayang, moderasi ulang ditolak ==");
  const halamanSesudah = await (await fetch(`${DASAR}/proyek/${proyek.slug}`)).text();
  const buktiSesudah = (halamanSesudah.match(/\/api\/evidence\//g) ?? []).length;
  cek("galeri publik bertambah setelah persetujuan", buktiSesudah > buktiSebelum, `${buktiSebelum} -> ${buktiSesudah}`);

  const detailDisetujui = await detailLaporan(disetujui[0]?.id ?? "");
  // (dilanjutkan di bawah)
  const kunciPertama = detailDisetujui?.foto[0]?.storageKey;
  if (kunciPertama !== undefined) {
    const kode = await fetch(`${DASAR}/api/evidence/${kunciPertama}`).then((r) => r.status);
    cek("bukti yang disetujui bisa diambil lewat rute terkendali", kode === 200, `status=${kode}`);
  }

  try {
    await setujuiLaporan(disetujui[0]?.id ?? "", { oleh: "uji@telusur.local" });
    cek("moderasi ulang ditolak", false, "tidak melempar galat");
  } catch (galat) {
    cek("moderasi ulang ditolak", true, String(galat instanceof Error ? galat.message.slice(0, 70) : galat));
  }

  console.log("\n== batas: laporan jauh disetujui tetapi tetap tidak berkontribusi ==");
  if (barisJauh !== undefined) {
    const hasilJauh = await setujuiLaporan(barisJauh.id, { oleh: "uji@telusur.local" });
    cek(
      "laporan jauh disetujui TANPA memicu hitung ulang",
      hasilJauh.reviewStatus === "DISETUJUI" && hasilJauh.hitungUlang === null,
      `status=${hasilJauh.reviewStatus} hitungUlang=${hasilJauh.hitungUlang === null ? "null (benar)" : "ada"}`,
    );
    const sesudahLagi = await snapshotProyek(proyek.id);
    cek(
      "angka publik tidak berubah oleh laporan yang tidak layak",
      sesudahLagi?.communityProgress === setelah?.communityProgress &&
        (await jumlahSnapshot(proyek.id)) === snapshotSetelahDua,
      `estimasi=${sesudahLagi?.communityProgress} snapshot=${await jumlahSnapshot(proyek.id)}`,
    );
  }

  console.log("\n== 7. Rantai audit proyek ==");
  const rantai = await rantaiSah(proyek.id);
  cek("rantai audit tetap sah setelah seluruh alur", rantai.sah, `${rantai.entri} entri — ${rantai.alasan}`);

  console.log(`\n${gagal === 0 ? "SEMUA LULUS" : `${gagal} GAGAL`}`);
  process.exitCode = gagal === 0 ? 0 : 1;
}

utama().catch((galat: unknown) => {
  console.error("Skenario gagal:", galat);
  process.exitCode = 1;
});
