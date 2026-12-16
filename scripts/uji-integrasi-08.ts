/**
 * Uji integrasi Telusur terhadap LINGKUNGAN TERISOLASI (Fase 08).
 *
 *   BASUJI=http://127.0.0.1:3102 node --import tsx scripts/uji-integrasi-08.ts
 *
 * ⛔ Berjalan hanya kalau DATABASE_URL menunjuk telusur_uji08 dan direktori bukti
 * menunjuk evidence-uji08. Kalau tidak, skrip berhenti sebelum menyentuh apa pun —
 * supaya tidak mungkin tidak sengaja mengubah data produksi.
 *
 * Kiriman lewat HTTP sungguhan (rute publik) + operasi moderasi lewat modul server
 * yang sama dengan panel. Sesekali browser tidak diperlukan karena yang diuji di
 * sini adalah perilaku data, bukan tata letak.
 */
import { randomBytes } from "node:crypto";
import sharp from "sharp";

const BASIS = process.env.BASUJI ?? "http://127.0.0.1:3102";
const TURNSTILE_UJI = "uji-integrasi";

let lulus = 0;
let gagal = 0;
const catatGagal: string[] = [];

function periksa(nama: string, syarat: boolean, keterangan = ""): void {
  if (syarat) {
    lulus += 1;
    console.log(`  ✓ ${nama}`);
  } else {
    gagal += 1;
    catatGagal.push(nama);
    console.log(`  ✗ ${nama}${keterangan === "" ? "" : ` — ${keterangan}`}`);
  }
}

async function utama(): Promise<void> {
  const urlDb = process.env.DATABASE_URL ?? "";
  const dirBukti = process.env.EVIDENCE_STORAGE_DIRECTORY ?? "";

  console.log("\n— 1. Isolasi —");
  periksa("basis data menunjuk telusur_uji08", urlDb.includes("telusur_uji08"), urlDb.replace(/:[^:@]+@/, ":***@"));
  periksa("direktori bukti terpisah dari produksi", dirBukti.includes("evidence-uji08"), dirBukti);
  periksa("basis data produksi tidak disebut", !urlDb.includes("ejfeitadylrmxlozybwo"), "URL memuat ref produksi");
  periksa("penanda proksi tersedia untuk uji batas IP", (process.env.PROXY_HEADER_SECRET ?? "").length >= 16);
  if (gagal > 0) {
    console.log("\n⛔ Isolasi tidak terbukti — berhenti sebelum menyentuh apa pun.");
    return;
  }

  const { db, queryClient } = await import("../src/db/client");
  const { reports, reportPhotos, statusLog, projects } = await import("../src/db/schema");
  const { verifyChain } = await import("../src/audit/chain");
  type AuditEntry = import("../src/audit/chain").AuditEntry;
  type CanonicalJson = import("../src/audit/chain").CanonicalJson;
  const { eq, sql, desc } = await import("drizzle-orm");

  /** Gambar uji dengan pola berbeda tiap kali (warna rata akan ditandai duplikat). */
  async function gambar(seed: number): Promise<Buffer> {
    const warna = ["#1b5e20", "#0d47a1", "#b71c1c", "#4a148c", "#e65100"][seed % 5];
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="900" height="700">
      <rect width="900" height="700" fill="#f5f5f5"/>
      <rect x="${40 + (seed % 7) * 30}" y="60" width="${300 + seed * 11}" height="220" fill="${warna}"/>
      <circle cx="${700 - (seed % 5) * 40}" cy="${520 - seed * 7}" r="${60 + (seed % 9) * 8}" fill="${warna}"/>
      <path d="M0 ${600 - seed * 3} L900 ${560 + seed * 5} L900 700 L0 700 Z" fill="#263238"/>
    </svg>`;
    return sharp(Buffer.from(svg)).png().toBuffer();
  }

  function kuki(seed: number): string {
    return `telusur_perangkat=${randomBytes(24).toString("hex")}`;
  }

  /** Kirim laporan lewat HTTP; perangkat dan koordinat bisa ditentukan. */
  async function kirimLaporan(opsi: {
    slug: string;
    cookie: string;
    progres: number;
    lat: number;
    lon: number;
    gambarUji?: Buffer;
    ip?: string;
    tanpaFoto?: boolean;
  }): Promise<{ status: number; isi: Record<string, unknown> }> {
    const form = new FormData();
    form.set("projectSlug", opsi.slug);
    form.set("claimedProgress", String(opsi.progres));
    form.set("latitude", String(opsi.lat));
    form.set("longitude", String(opsi.lon));
    form.set("accuracyMeters", "12");
    form.set("isAnonymous", "ya");
    form.set("pernyataan", "ya");
    form.set("cf-turnstile-response", TURNSTILE_UJI);
    if (opsi.tanpaFoto !== true) {
      const bytes = opsi.gambarUji ?? (await gambar(Math.floor(Math.random() * 1000)));
      form.append("photos", new Blob([new Uint8Array(bytes)], { type: "image/png" }), "uji.png");
    }
    const kepala: Record<string, string> = { Cookie: opsi.cookie, Origin: BASIS };
    if (opsi.ip !== undefined) {
      kepala["X-Forwarded-For"] = opsi.ip;
      kepala["X-Telusur-Proxy"] = process.env.PROXY_HEADER_SECRET ?? "";
    }
    const jawab = await fetch(`${BASIS}/api/reports`, { method: "POST", body: form, headers: kepala });
    return { status: jawab.status, isi: (await jawab.json().catch(() => ({}))) as Record<string, unknown> };
  }

  // Proyek uji: pakai proyek yang diarsipkan? Tidak — kita butuh proyek AKTIF.
  // Pilih proyek dengan jumlah laporan paling sedikit supaya angka awalnya kecil.
  const [proyekUji] = await db
    .select({ id: projects.id, slug: projects.slug, nama: projects.name, lat: projects.latitude, lon: projects.longitude })
    .from(projects)
    .orderBy(sql`(select count(*) from reports r where r.project_id = projects.id)`, projects.name)
    .limit(1);
  if (proyekUji === undefined) {
    console.log("Tidak ada proyek untuk diuji.");
    return;
  }
  console.log(`\n  proyek uji: ${proyekUji.nama} (${proyekUji.slug})`);

  const jumlahAwalLaporan = (await db.select({ n: sql<number>`count(*)::int` }).from(reports))[0]?.n ?? 0;

  console.log("\n— 2. Kiriman laporan anonim —");
  const perangkatA = kuki(1);
  const kirimanA = await kirimLaporan({
    slug: proyekUji.slug,
    cookie: perangkatA,
    progres: 40,
    lat: proyekUji.lat + 0.0005,
    lon: proyekUji.lon + 0.0005,
  });
  periksa("laporan anonim diterima (201/200)", kirimanA.status === 200 || kirimanA.status === 201, `status ${kirimanA.status}`);

  const barisA = await db.select().from(reports).orderBy(desc(reports.submittedAt)).limit(1);
  const laporanA = barisA[0];
  periksa("baris laporan tersimpan di basis data", laporanA !== undefined);
  if (laporanA !== undefined) {
    periksa("asal ditandai kiriman warga", laporanA.origin === "DEMO_SUBMISSION", String(laporanA.origin));
    periksa("status menunggu tinjauan", laporanA.reviewStatus === "MENUNGGU_TINJAUAN", String(laporanA.reviewStatus));
    periksa("belum tayang di publik", laporanA.isPubliclyVisible === false);
    periksa("kelas bukti terisi otomatis", ["LAYAK", "PERLU_TINJAUAN", "LEMAH"].includes(String(laporanA.evidenceClass)), String(laporanA.evidenceClass));
    periksa("bobot bukti terhitung", Number(laporanA.evidenceWeight) > 0, String(laporanA.evidenceWeight));
    periksa("rujukan publik dibuat", typeof laporanA.publicRef === "string" && laporanA.publicRef.length > 4, String(laporanA.publicRef));

    const fotoA = await db.select().from(reportPhotos).where(eq(reportPhotos.reportId, laporanA.id));
    periksa("foto tersimpan sebagai rujukan (bukan biner)", fotoA.length === 1 && (fotoA[0]?.storageKey ?? "").length > 0);
    const kunciFoto = fotoA[0]?.storageKey ?? "";
    const publikFoto = await fetch(`${BASIS}/api/evidence/${kunciFoto}`);
    periksa("bukti laporan menunggu TIDAK bisa diambil publik (404)", publikFoto.status === 404, `status ${publikFoto.status}`);

    const entriKirim = await db.select().from(statusLog).where(eq(statusLog.projectId, proyekUji.id)).orderBy(desc(statusLog.sequence)).limit(1);
    periksa("peristiwa audit kiriman tercatat", entriKirim[0]?.eventType === "REPORT_SUBMITTED", String(entriKirim[0]?.eventType));
  }

  console.log("\n— 3. Laporan TIDAK layak (jauh) —");
  const perangkatJauh = kuki(2);
  const kirimanJauh = await kirimLaporan({
    slug: proyekUji.slug,
    cookie: perangkatJauh,
    progres: 15,
    lat: proyekUji.lat + 0.031,
    lon: proyekUji.lon + 0.031,
  });
  periksa("laporan jauh tetap diterima (bukan ditolak mentah)", kirimanJauh.status === 200 || kirimanJauh.status === 201, `status ${kirimanJauh.status}`);
  const laporanJauh = (await db.select().from(reports).orderBy(desc(reports.submittedAt)).limit(1))[0];
  periksa("kelas bukti bukan LAYAK", laporanJauh !== undefined && laporanJauh.evidenceClass !== "LAYAK", String(laporanJauh?.evidenceClass));
  periksa("bobot bukti nol", laporanJauh !== undefined && Number(laporanJauh.evidenceWeight) === 0, String(laporanJauh?.evidenceWeight));
  periksa("jarak terhitung di server", laporanJauh !== undefined && Number(laporanJauh.distanceMeters) > 2000, String(laporanJauh?.distanceMeters));

  console.log("\n— 4. Persetujuan laporan LAYAK + hitung ulang —");
  const modModerasi = (await import("../src/moderation/operations")) as unknown as {
    setujuiLaporan?: unknown;
    tolakLaporan?: unknown;
    default?: { setujuiLaporan?: unknown; tolakLaporan?: unknown };
  };
  const setujuiLaporan = (modModerasi.setujuiLaporan ?? modModerasi.default?.setujuiLaporan) as (
    id: string,
    o: { oleh: string },
  ) => Promise<{ id: string; reviewStatus: string; moderatedAt: Date; moderatedBy: string; hitungUlang: unknown }>;
  const tolakLaporan = (modModerasi.tolakLaporan ?? modModerasi.default?.tolakLaporan) as (
    id: string,
    o: { oleh: string; alasan: string },
  ) => Promise<{ id: string; reviewStatus: string; moderatedAt: Date; moderatedBy: string; hitungUlang: unknown }>;
  if (setujuiLaporan === undefined || tolakLaporan === undefined) {
    periksa("modul moderasi bisa dimuat", false, "fungsi tidak ditemukan pada modul");
    return;
  }
  const statusSebelum = (await db
    .select({ community: sql<number | null>`community_progress`, status: sql<string>`status` })
    .from((await import("../src/db/schema")).monitoringSnapshots)
    .where(eq((await import("../src/db/schema")).monitoringSnapshots.projectId, proyekUji.id))
    .orderBy(desc((await import("../src/db/schema")).monitoringSnapshots.computedAt))
    .limit(1))[0];

  const perangkatB = kuki(3);
  const kirimanB = await kirimLaporan({
    slug: proyekUji.slug,
    cookie: perangkatB,
    progres: 44,
    lat: proyekUji.lat - 0.0004,
    lon: proyekUji.lon - 0.0004,
  });
  periksa("laporan perangkat kedua diterima", kirimanB.status === 200 || kirimanB.status === 201, `status ${kirimanB.status}`);

  if (laporanA !== undefined && laporanA.evidenceClass === "LAYAK" && laporanA.evidenceWeight > 0) {
    const hasilA = await setujuiLaporan(laporanA.id, { oleh: "uji08-admin@telusur.local" });
    periksa("laporan layak disetujui", hasilA.reviewStatus === "DISETUJUI", String(hasilA.reviewStatus));
    periksa("persetujuan memicu hitung ulang pemantauan", hasilA.hitungUlang !== null);
  } else {
    periksa("laporan pertama layak untuk diuji persetujuan", false, `kelas ${laporanA?.evidenceClass} bobot ${laporanA?.evidenceWeight}`);
  }

  const laporanB = (await db.select().from(reports).orderBy(desc(reports.submittedAt)).limit(1))[0];
  if (laporanB !== undefined && laporanB.evidenceClass === "LAYAK" && Number(laporanB.evidenceWeight) > 0) {
    await setujuiLaporan(laporanB.id, { oleh: "uji08-admin@telusur.local" });
  }
  const statusSesudah = (await db
    .select({ community: sql<number | null>`community_progress`, status: sql<string>`status`, jumlah: sql<number>`eligible_report_count`, perangkat: sql<number>`eligible_device_count` })
    .from((await import("../src/db/schema")).monitoringSnapshots)
    .where(eq((await import("../src/db/schema")).monitoringSnapshots.projectId, proyekUji.id))
    .orderBy(desc((await import("../src/db/schema")).monitoringSnapshots.computedAt))
    .limit(1))[0];
  periksa(
    "estimasi warga muncul setelah cukup bukti layak",
    statusSesudah !== undefined && statusSesudah.community !== null,
    JSON.stringify(statusSesudah),
  );
  periksa(
    "minimal dua perangkat berbeda terpenuhi",
    statusSesudah !== undefined && Number(statusSesudah.perangkat) >= 2,
    `perangkat layak ${statusSesudah?.perangkat}`,
  );

  console.log("\n— 5. Bukti tayang setelah disetujui —");
  if (laporanA !== undefined) {
    const fotoA = await db.select().from(reportPhotos).where(eq(reportPhotos.reportId, laporanA.id));
    const kunci = fotoA[0]?.storageKey ?? "";
    const publikFoto = await fetch(`${BASIS}/api/evidence/${kunci}`);
    periksa("bukti laporan disetujui bisa diambil publik (200)", publikFoto.status === 200, `status ${publikFoto.status}`);
  }

  console.log("\n— 6. Persetujuan laporan TIDAK layak tidak menembus kelayakan —");
  if (laporanJauh !== undefined) {
    const sebelum = statusSesudah?.community ?? null;
    const hasilJauh = await setujuiLaporan(laporanJauh.id, { oleh: "uji08-admin@telusur.local" });
    const sesudah = (await db
      .select({ community: sql<number | null>`community_progress` })
      .from((await import("../src/db/schema")).monitoringSnapshots)
      .where(eq((await import("../src/db/schema")).monitoringSnapshots.projectId, proyekUji.id))
      .orderBy(desc((await import("../src/db/schema")).monitoringSnapshots.computedAt))
      .limit(1))[0];
    periksa("laporan tidak layak tetap tercatat disetujui", hasilJauh.reviewStatus === "DISETUJUI");
    periksa("angka pemantauan TIDAK berubah", (sesudah?.community ?? null) === sebelum, `${sebelum} → ${sesudah?.community}`);
    periksa("tidak ada hitung ulang yang dipicu", hasilJauh.hitungUlang === null, JSON.stringify(hasilJauh.hitungUlang));
  }

  console.log("\n— 7. Penolakan dengan alasan —");
  const perangkatC = kuki(4);
  const kirimanC = await kirimLaporan({ slug: proyekUji.slug, cookie: perangkatC, progres: 30, lat: proyekUji.lat, lon: proyekUji.lon });
  periksa("laporan untuk ditolak diterima", kirimanC.status === 200 || kirimanC.status === 201, `status ${kirimanC.status}`);
  const laporanC = (await db.select().from(reports).orderBy(desc(reports.submittedAt)).limit(1))[0];
  if (laporanC !== undefined) {
    const ALASAN = "Bukti tidak relevan dengan kondisi proyek saat ini.";
    await tolakLaporan(laporanC.id, { oleh: "uji08-admin@telusur.local", alasan: ALASAN });
    const sesudahTolak = (await db.select().from(reports).where(eq(reports.id, laporanC.id)))[0];
    periksa("status laporan menjadi ditolak", sesudahTolak?.reviewStatus === "DITOLAK", String(sesudahTolak?.reviewStatus));
    periksa("alasan penolakan tersimpan", sesudahTolak?.moderationReason === ALASAN, String(sesudahTolak?.moderationReason));
    periksa("pelaku moderasi tercatat", (sesudahTolak?.moderatedBy ?? "").includes("uji08-admin"), String(sesudahTolak?.moderatedBy));
    const fotoC = await db.select().from(reportPhotos).where(eq(reportPhotos.reportId, laporanC.id));
    const jawabC = await fetch(`${BASIS}/api/evidence/${fotoC[0]?.storageKey ?? "x"}`);
    periksa("bukti laporan ditolak tetap privat (404)", jawabC.status === 404, `status ${jawabC.status}`);
  }

  console.log("\n— 8. Duplikat bersamaan dari perangkat sama —");
  const perangkatD = kuki(5);
  const sebelumDuplikat = (await db.select({ n: sql<number>`count(*)::int` }).from(reports))[0]?.n ?? 0;
  const g1 = await gambar(11);
  const [d1, d2] = await Promise.all([
    kirimLaporan({ slug: proyekUji.slug, cookie: perangkatD, progres: 50, lat: proyekUji.lat, lon: proyekUji.lon, gambarUji: g1 }),
    kirimLaporan({ slug: proyekUji.slug, cookie: perangkatD, progres: 50, lat: proyekUji.lat, lon: proyekUji.lon, gambarUji: g1 }),
  ]);
  const sesudahDuplikat = (await db.select({ n: sql<number>`count(*)::int` }).from(reports))[0]?.n ?? 0;
  periksa(
    "dua kiriman bersamaan hanya menghasilkan SATU baris",
    sesudahDuplikat - sebelumDuplikat === 1,
    `bertambah ${sesudahDuplikat - sebelumDuplikat} · status ${d1.status}/${d2.status}`,
  );

  console.log("\n— 9. Batas laju per perangkat —");
  const perangkatE = kuki(6);
  let kenaBatas = 0;
  for (let i = 0; i < 4; i += 1) {
    const jawab = await kirimLaporan({ slug: proyekUji.slug, cookie: perangkatE, progres: 60, lat: proyekUji.lat, lon: proyekUji.lon });
    if (jawab.status === 429) {
      kenaBatas += 1;
    }
  }
  periksa("kiriman ke-4 dan seterusnya dari satu perangkat ditolak 429", kenaBatas >= 1, `${kenaBatas} kali 429`);

  console.log("\n— 10. Batas laju per alamat IP —");
  let kenaBatasIp = 0;
  for (let i = 0; i < 12; i += 1) {
    const jawab = await kirimLaporan({
      slug: proyekUji.slug,
      cookie: kuki(100 + i),
      progres: 60,
      lat: proyekUji.lat,
      lon: proyekUji.lon,
      ip: "203.0.113.55",
    });
    if (jawab.status === 429) {
      kenaBatasIp += 1;
    }
  }
  periksa("alamat IP yang sama kena batas 429", kenaBatasIp >= 1, `${kenaBatasIp} kali 429`);

  console.log("\n— 11. Riwayat aktivitas —");
  const jenis = await db
    .select({ t: statusLog.eventType, n: sql<number>`count(*)::int` })
    .from(statusLog)
    .groupBy(statusLog.eventType);
  const peta = new Map(jenis.map((j) => [j.t, Number(j.n)]));
  periksa("peristiwa persetujuan tercatat", (peta.get("REPORT_APPROVED") ?? 0) > 0, JSON.stringify([...peta]));
  periksa("peristiwa penolakan tercatat", (peta.get("REPORT_REJECTED") ?? 0) > 0);

  console.log("\n— 12. Integritas rantai audit —");
  const semuaEntri = await db
    .select()
    .from(statusLog)
    .orderBy(statusLog.projectId, statusLog.sequence);
  const perProyek = new Map<string, AuditEntry[]>();
  for (const b of semuaEntri) {
    const daftar = perProyek.get(b.projectId) ?? [];
    daftar.push({
      sequence: b.sequence,
      payload: b.payload as CanonicalJson,
      previousHash: b.previousHash,
      entryHash: b.entryHash,
      createdAt: b.createdAt,
    });
    perProyek.set(b.projectId, daftar);
  }
  const hasil = [...perProyek.values()].map((entri) => verifyChain(entri));
  const utuh = hasil.filter((h) => h.isValid).length;
  periksa(
    `seluruh rangkaian audit utuh (${utuh}/${hasil.length} rangkaian, ${semuaEntri.length} entri)`,
    hasil.length > 0 && utuh === hasil.length,
  );
}

utama().catch((galat: unknown) => {
  console.error("Gagal:", galat instanceof Error ? galat.message : galat);
  process.exitCode = 1;
});
