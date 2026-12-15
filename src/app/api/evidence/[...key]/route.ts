import { and, eq } from "drizzle-orm";

import { db } from "@/db/client";
import { reportPhotos, reports } from "@/db/schema";
import { kenaliJenisCitra } from "@/storage/policy";
import { readEvidenceFile } from "@/storage/localEvidence";

/**
 * Rute pengambilan bukti warga.
 *
 * Aturannya ketat dan sengaja berlapis:
 *
 *  1. Kunci penyimpanan diambil dari URL, tetapi TIDAK dipercaya. Ia dipakai
 *     hanya untuk mencari BARIS di basis data.
 *  2. Baris itu harus ada, dan laporan induknya harus `is_publicly_visible`.
 *     Jadi kunci yang benar tetapi laporannya tidak publik tetap ditolak.
 *  3. Berkas di disk hanya dibuka lewat `evidenceFilePath`, yang menolak kunci
 *     bertraversal (`..`) dan kunci di luar pola yang dibuat server.
 *  4. Jenis isi ditentukan dari ISI berkas (magic bytes), bukan dari ekstensi
 *     atau dari apa pun yang dikirim klien. Berkas yang isinya bukan citra
 *     yang diizinkan tidak disajikan.
 *  5. Jalur direktori penyimpanan tidak pernah muncul di respons mana pun.
 *
 * Yang TIDAK pernah keluar dari rute ini: token perangkat, koordinat presisi,
 * metadata EXIF mentah, catatan moderasi, dan lokasi direktori penyimpanan.
 */
export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ key: string[] }> },
) {
  const { key } = await params;
  const storageKey = key.join("/");

  // Pola kunci dibuat server: `<bulan>/<uuid>.<ekstensi>`. Kunci di luar pola
  // ini tidak pernah ada di basis data, jadi tidak perlu berkasnya disentuh.
  if (!/^[a-zA-Z0-9][a-zA-Z0-9/_.-]*$/.test(storageKey) || storageKey.includes("..")) {
    return new Response("Kunci bukti tidak sah.", { status: 400 });
  }

  const [row] = await db
    .select({ isPublic: reports.isPubliclyVisible, reportId: reports.id })
    .from(reportPhotos)
    .innerJoin(reports, eq(reports.id, reportPhotos.reportId))
    .where(and(eq(reportPhotos.storageKey, storageKey), eq(reports.isPubliclyVisible, true)))
    .limit(1);

  if (row === undefined) {
    // Kunci yang tidak dirujuk baris publik dijawab 404, sama seperti berkas
    // yang memang tidak ada. Tidak ada perbedaan jawaban yang membocorkan
    // keberadaan laporan yang belum publik.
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
      // Bukti tidak pernah berubah: nama berkasnya unik dan isinya tetap.
      "Cache-Control": "public, max-age=31536000, immutable",
      "Content-Disposition": "inline",
      // Tidak ada skrip yang boleh berjalan dari berkas ini.
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; img-src 'self'; sandbox",
    },
  });
}
