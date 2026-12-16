import Link from "next/link";
import { desc, eq } from "drizzle-orm";

import { db } from "@/db/client";
import { projects, statusLog } from "@/db/schema";
import { verifyChain, type AuditEntry, type CanonicalJson } from "@/audit/chain";
import { formatDateTime } from "@/projects/format";

/**
 * Riwayat aktivitas.
 *
 * Sumbernya adalah catatan audit yang sudah ada (append-only). Halaman ini
 * hanya membaca dan TIDAK punya cara mengubah atau menghapus catatan.
 *
 * Penunjuk keutuhan di bawah memakai pemeriksaan rantai yang sama dengan yang
 * dipakai di luar panel. Ini indikator keteraturan catatan, bukan klaim
 * kekebalan mutlak: pemilik basis data tetap bisa menulis ulang seluruh rantai.
 */
export const dynamic = "force-dynamic";

const labelPeristiwa: Record<string, string> = {
  PROJECT_CREATED: "Proyek ditambahkan",
  SOURCE_UPDATED: "Informasi proyek diperbarui",
  REPORT_SUBMITTED: "Laporan warga diterima",
  REPORT_HIDDEN: "Bukti disembunyikan",
  REPORT_RESTORED: "Bukti ditampilkan kembali",
  REPORT_APPROVED: "Laporan warga disetujui",
  REPORT_REJECTED: "Laporan warga ditolak",
  STATUS_CHANGED: "Status pemantauan dihitung ulang",
};

function ringkas(peristiwa: string, muatan: Record<string, unknown>): string {
  switch (peristiwa) {
    case "SOURCE_UPDATED":
      return muatan.perubahan === "progres_resmi"
        ? `Progres resmi ${String(muatan.dari)}% → ${String(muatan.ke)}%. Alasan: ${String(muatan.alasan)}`
        : "Informasi sumber proyek diperbarui.";
    case "REPORT_APPROVED":
      return `Laporan ${String(muatan.reportRef ?? "—")} disetujui; progres dilaporkan ${String(muatan.claimedProgress)}%.`;
    case "REPORT_REJECTED":
      return `Laporan ${String(muatan.reportRef ?? "—")} ditolak. Alasan: ${String(muatan.reason)}`;
    case "REPORT_SUBMITTED":
      return `Laporan ${String(muatan.reportRef ?? "—")} masuk ke antrean tinjauan.`;
    case "STATUS_CHANGED":
      return `Status ${String(muatan.perubahanDari ?? "—")} → ${String(muatan.status)}; estimasi warga ${muatan.communityProgress === null ? "belum ada" : `${String(muatan.communityProgress)}%`}.`;
    case "PROJECT_CREATED":
      return "Proyek baru dibuat.";
    default:
      return "Peristiwa tercatat.";
  }
}

export default async function AdminAktivitasPage({
  searchParams,
}: {
  searchParams: Promise<{ jenis?: string }>;
}) {
  const { jenis } = await searchParams;

  const semua = await db
    .select({
      id: statusLog.id,
      peristiwa: statusLog.eventType,
      muatan: statusLog.payload,
      waktu: statusLog.createdAt,
      proyek: projects.name,
      slug: projects.slug,
    })
    .from(statusLog)
    .innerJoin(projects, eq(projects.id, statusLog.projectId))
    .orderBy(desc(statusLog.createdAt))
    .limit(120);

  const tersaring = jenis === undefined || jenis === "SEMUA" ? semua : semua.filter((b) => b.peristiwa === jenis);

  const perProyek = await db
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

  const perKelompok = new Map<string, AuditEntry[]>();
  for (const baris of perProyek) {
    const daftar = perKelompok.get(baris.projectId) ?? [];
    daftar.push({
      sequence: baris.sequence,
      payload: baris.payload as CanonicalJson,
      previousHash: baris.previousHash,
      entryHash: baris.entryHash,
      createdAt: baris.createdAt,
    });
    perKelompok.set(baris.projectId, daftar);
  }

  const pemeriksaan = [...perKelompok.values()].map((entri) => verifyChain(entri));
  const sah = pemeriksaan.filter((h) => h.isValid).length;

  const jenisAda = [...new Set(semua.map((b) => b.peristiwa))];

  return (
    <>
      <header className="admin-judul-halaman">
        <h1>Riwayat Aktivitas</h1>
        <p>
          Catatan peristiwa proyek dan moderasi, terbaru lebih dulu. Catatan ini tidak bisa diubah
          atau dihapus dari panel.
        </p>
      </header>

      <p className="admin-pesan" role="status">
        {pemeriksaan.length === 0
          ? "Belum ada catatan audit."
          : `Pemeriksaan keutuhan catatan: ${sah} dari ${pemeriksaan.length} rangkaian proyek utuh.`}
        {pemeriksaan.length > 0 && sah < pemeriksaan.length && (
          <span> Ada rangkaian yang tidak utuh — laporkan sebelum ditindaklanjuti.</span>
        )}
      </p>

      <div className="admin-tab" role="group" aria-label="Saring menurut jenis peristiwa">
        <Link href="/admin/aktivitas?jenis=SEMUA" className={jenis === undefined || jenis === "SEMUA" ? "is-aktif" : undefined}>
          Semua
        </Link>
        {jenisAda.map((j) => (
          <Link key={j} href={`/admin/aktivitas?jenis=${j}`} className={jenis === j ? "is-aktif" : undefined}>
            {labelPeristiwa[j] ?? j}
          </Link>
        ))}
      </div>

      {tersaring.length === 0 ? (
        <p className="admin-kosong">Tidak ada peristiwa pada saringan ini.</p>
      ) : (
        <table className="admin-tabel">
          <thead>
            <tr>
              <th scope="col">Waktu</th>
              <th scope="col">Peristiwa</th>
              <th scope="col">Proyek</th>
              <th scope="col">Keterangan</th>
              <th scope="col">Pelaku</th>
            </tr>
          </thead>
          <tbody>
            {tersaring.map((baris) => {
              const muatan = baris.muatan as Record<string, unknown>;
              const pelaku =
                typeof muatan.admin === "string"
                  ? muatan.admin
                  : typeof muatan.moderator === "string"
                    ? muatan.moderator
                    : muatan.moderator === null
                      ? "pengirim anonim"
                      : "sistem";
              return (
                <tr key={baris.id}>
                  <td data-label="Waktu">{formatDateTime(baris.waktu)}</td>
                  <td data-label="Peristiwa">{labelPeristiwa[baris.peristiwa] ?? baris.peristiwa}</td>
                  <td data-label="Proyek">
                    <Link className="admin-aksi" href={`/admin/proyek/${baris.slug}`}>
                      {baris.proyek}
                    </Link>
                  </td>
                  <td data-label="Keterangan">{ringkas(baris.peristiwa, muatan)}</td>
                  <td data-label="Pelaku">
                    <span className="admin-sel-kecil">{pelaku}</span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </>
  );
}
