import { createHash } from "node:crypto";
import { NextResponse } from "next/server";

import { verifyChain, type AuditEntry, type CanonicalJson } from "@/audit/chain";
import { db } from "@/db/client";
import { statusLog } from "@/db/schema";

/**
 * Pemeriksaan integritas rantai audit — khusus publik.
 *
 * Memakai mesin verifikasi yang sudah ada (`verifyChain`), tetapi hanya
 * mengembalikan RINGKASAN: berapa rangkaian diperiksa, berapa utuh, berapa entri,
 * dan kapan diperiksa. ⛔ Isi catatan audit, hash, rujukan entri, dan nama internal
 * tidak pernah keluar dari sini — halaman publik tidak perlu tahu isinya, hanya
 * apakah rantainya masih bersambung.
 *
 * Batas laju sederhana di memori proses: pemeriksaan ini membaca seluruh catatan,
 * jadi tidak pantas dipanggil berulang-ulang. Sebaran antar-proses tidak masalah
 * untuk satu instance lomba.
 */
export const dynamic = "force-dynamic";

const BATAS_PER_MENIT = 6;
const JENDELA_MS = 60_000;
const percobaan = new Map<string, number[]>();

function bolehJalan(kunci: string): boolean {
  const sekarang = Date.now();
  const catatan = (percobaan.get(kunci) ?? []).filter((waktu) => sekarang - waktu < JENDELA_MS);
  if (catatan.length >= BATAS_PER_MENIT) {
    percobaan.set(kunci, catatan);
    return false;
  }
  catatan.push(sekarang);
  percobaan.set(kunci, catatan);
  // Buang kunci yang sudah tidak dipakai supaya peta tidak tumbuh terus.
  if (percobaan.size > 500) {
    for (const [k, v] of percobaan) {
      if (v.every((waktu) => sekarang - waktu >= JENDELA_MS)) {
        percobaan.delete(k);
      }
    }
  }
  return true;
}

export async function GET(request: Request) {
  // Alamat dipakai HANYA sebagai kunci pembatas, dan disimpan tercampur.
  const alamat = (request.headers.get("x-forwarded-for") ?? "").split(",").pop()?.trim() ?? "lokal";
  const kunci = createHash("sha256").update(alamat).digest("hex");

  if (!bolehJalan(kunci)) {
    return NextResponse.json(
      { pesan: "Pemeriksaan baru saja dijalankan beberapa kali. Coba lagi sebentar lagi." },
      { status: 429, headers: { "Retry-After": "60" } },
    );
  }

  const baris = await db
    .select({
      projectId: statusLog.projectId,
      sequence: statusLog.sequence,
      payload: statusLog.payload,
      previousHash: statusLog.previousHash,
      entryHash: statusLog.entryHash,
      createdAt: statusLog.createdAt,
    })
    .from(statusLog)
    .orderBy(statusLog.projectId, statusLog.sequence);

  const perProyek = new Map<string, AuditEntry[]>();
  for (const satu of baris) {
    const daftar = perProyek.get(satu.projectId) ?? [];
    daftar.push({
      sequence: satu.sequence,
      payload: satu.payload as CanonicalJson,
      previousHash: satu.previousHash,
      entryHash: satu.entryHash,
      createdAt: satu.createdAt,
    });
    perProyek.set(satu.projectId, daftar);
  }

  const hasil = [...perProyek.values()].map((entri) => verifyChain(entri));
  const utuh = hasil.filter((h) => h.isValid).length;

  return NextResponse.json({
    waktu: new Date().toISOString(),
    rangkaianDiperiksa: hasil.length,
    rangkaianUtuh: utuh,
    entriDiperiksa: baris.length,
    status: hasil.length > 0 && utuh === hasil.length ? "utuh" : "perlu diperiksa",
    catatan:
      "Rantai audit bersifat tahan-sabotase (tamper-evident), bukan kekebalan mutlak: pemegang akses basis data tetap bisa menulis ulang seluruh rantai. Pemeriksaan ini hanya menunjukkan apakah catatan saat ini bersambung.",
  });
}
