import { and, eq } from "drizzle-orm";

import { ambilSesi } from "@/admin/auth";
import { db } from "@/db/client";
import { reportPhotos } from "@/db/schema";
import { readEvidenceFile } from "@/storage/localEvidence";
import { kenaliJenisCitra } from "@/storage/policy";

/**
 * Pengambilan bukti untuk PANEL ADMIN.
 *
 * Rute publik `/api/evidence/...` hanya menyajikan bukti yang sudah disetujui
 * dan publik. Panel admin membutuhkan yang sebaliknya: meninjau bukti yang
 * BELUM publik supaya bisa diputuskan. Karena itu rute ini terpisah dan
 * syaratnya berbeda — dan syarat itu diperiksa di server:
 *
 *   1. harus ada sesi admin yang sah (cookie HttpOnly + baris sesi di basis data);
 *   2. kunci penyimpanan harus benar-benar dirujuk baris `report_photos`;
 *   3. berkas dibuka lewat `evidenceFilePath`, satu-satunya jalur yang menolak
 *      traversal (tidak ada jalur berkas sembarang dari luar);
 *   4. jenis isi ditentukan dari ISI berkas, bukan dari ekstensi.
 *
 * ⛔ Rute ini tidak pernah mengembalikan apa pun tanpa sesi admin, dan tidak
 * pernah menyebut lokasi direktori penyimpanan.
 */
export const dynamic = "force-dynamic";

export async function GET(_request: Request, { params }: { params: Promise<{ key: string[] }> }) {
  const { key } = await params;
  const storageKey = key.join("/");

  const sesi = await ambilSesi();
  if (sesi === null) {
    // 404, bukan 401: tidak ada gunanya memberi tahu pemanggil tanpa sesi
    // bahwa kunci itu ada atau tidak ada.
    return new Response("Tidak ditemukan.", { status: 404 });
  }

  if (!/^[a-zA-Z0-9][a-zA-Z0-9/_.-]*$/.test(storageKey) || storageKey.includes("..")) {
    return new Response("Kunci bukti tidak sah.", { status: 400 });
  }

  const [baris] = await db
    .select({ id: reportPhotos.id })
    .from(reportPhotos)
    .where(and(eq(reportPhotos.storageKey, storageKey)))
    .limit(1);

  if (baris === undefined) {
    return new Response("Bukti tidak ditemukan.", { status: 404 });
  }

  let bytes: Buffer;
  try {
    bytes = await readEvidenceFile(storageKey);
  } catch {
    return new Response("Bukti tidak ditemukan.", { status: 404 });
  }

  const format = kenaliJenisCitra(bytes);
  if (format === null) {
    return new Response("Berkas bukan citra yang didukung.", { status: 415 });
  }

  return new Response(new Uint8Array(bytes), {
    status: 200,
    headers: {
      "Content-Type": format.mime,
      "Content-Length": String(bytes.byteLength),
      // Bukti bisa dirahasiakan atau ditolak kapan saja, jadi jangan di-cache di
      // perantara mana pun.
      "Cache-Control": "private, no-store",
      "Content-Disposition": "inline",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; img-src 'self'; sandbox",
    },
  });
}
