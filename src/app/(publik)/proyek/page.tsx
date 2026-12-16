import type { Metadata } from "next";
import Link from "next/link";

import { formatBudgetShort, formatDateShort, formatPercentPlain } from "@/projects/format";
import { categoryDisplayOrder, categoryLabel, statusDisplayOrder, statusPresentation } from "@/projects/presentation";
import { listProjects, type ProjectListItem } from "@/projects/queries";

/**
 * Penjelajah proyek publik.
 *
 * Halaman ini TIDAK menggandakan beranda: beranda tetap peta + panel yang saling
 * terhubung. Di sini fokusnya menemukan proyek tertentu — pencarian nama, saring
 * kecamatan/kategori/status, urutkan menurut selisih, anggaran, atau pembaruan
 * terakhir, lalu langsung ke halaman detail atau mengirim laporan.
 *
 * Semua penyaringan lewat URL (bukan state di peramban), jadi hasilnya bisa
 * dibagikan, ditandai, dan dimuat ulang tanpa kehilangan keadaan. Saringan
 * memakai tautan, bukan `<select>` bawaan, supaya ikut tema gelap/terang.
 *
 * ⛔ Proyek yang diarsipkan tidak pernah muncul di sini: `listProjects()` memang
 * hanya mengembalikan proyek aktif.
 */
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Jelajahi Proyek — Telusur",
  description:
    "Cari dan saring proyek infrastruktur publik: bandingkan progres resmi dengan estimasi warga, lalu kirim bukti kondisi lapangan.",
};

const URUTAN = [
  { nilai: "selisih", label: "Selisih terbesar" },
  { nilai: "anggaran", label: "Anggaran terbesar" },
  { nilai: "terbaru", label: "Pembaruan terakhir" },
  { nilai: "nama", label: "Nama A–Z" },
] as const;

export default async function ProyekPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; kecamatan?: string; kategori?: string; status?: string; urut?: string }>;
}) {
  const sp = await searchParams;
  const cari = (sp.q ?? "").trim();
  const kecamatan = sp.kecamatan ?? "";
  const kategori = sp.kategori ?? "";
  const status = sp.status ?? "";
  const urut = URUTAN.some((u) => u.nilai === sp.urut) ? (sp.urut as string) : "selisih";

  const semua = await listProjects();
  const daftarKecamatan = [...new Set(semua.map((p) => p.kecamatan))].sort((a, b) => a.localeCompare(b, "id"));

  const kataKunci = cari.toLowerCase();
  let hasil: ProjectListItem[] = semua.filter((p) => {
    const cocokCari =
      kataKunci === "" ||
      [p.name, p.kecamatan, p.desa, p.contractor, p.slug].join(" ").toLowerCase().includes(kataKunci);
    return (
      cocokCari &&
      (kecamatan === "" || p.kecamatan === kecamatan) &&
      (kategori === "" || p.category === kategori) &&
      (status === "" || p.status === status)
    );
  });

  hasil = [...hasil].sort((a, b) => {
    if (urut === "anggaran") return b.budgetAllocation - a.budgetAllocation;
    if (urut === "terbaru") return b.computedAt.getTime() - a.computedAt.getTime();
    if (urut === "nama") return a.name.localeCompare(b.name, "id");
    return Math.abs(b.progressGap ?? 0) - Math.abs(a.progressGap ?? 0);
  });

  const qs = (ubah: Record<string, string>) => {
    const p = new URLSearchParams({ q: cari, kecamatan, kategori, status, urut, ...ubah });
    for (const [k, v] of [...p.entries()]) if (v === "") p.delete(k);
    const teks = p.toString();
    return teks === "" ? "/proyek" : `/proyek?${teks}`;
  };
  const adaSaringan = cari !== "" || kecamatan !== "" || kategori !== "" || status !== "";

  return (
    <div className="proyek-jelajah">
      <header className="proyek-jelajah-kepala">
        <h1>Jelajahi Proyek</h1>
        <p>
          {semua.length} proyek aktif dipantau. Bandingkan progres resmi dengan estimasi warga, lalu
          kirim bukti kondisi lapangan bila Anda menemukannya.
        </p>
        <p className="proyek-disclosure">Data proyek di halaman ini adalah data simulasi untuk keperluan demonstrasi.</p>
      </header>

      <form className="proyek-jelajah-cari" method="get" action="/proyek">
        {kecamatan !== "" && <input type="hidden" name="kecamatan" value={kecamatan} />}
        {kategori !== "" && <input type="hidden" name="kategori" value={kategori} />}
        {status !== "" && <input type="hidden" name="status" value={status} />}
        <input type="hidden" name="urut" value={urut} />
        <label className="lapor-catatan">
          <span className="visually-hidden">Cari nama proyek</span>
          <input type="search" name="q" defaultValue={cari} placeholder="Cari nama proyek, desa, atau pelaksana" />
        </label>
        <button type="submit" className="btn btn-primary">
          Cari
        </button>
      </form>

      <section className="proyek-jelajah-saring" aria-label="Saringan">
        <div className="proyek-jelajah-baris">
          <span className="proyek-jelajah-label">Kecamatan</span>
          <Link className={kecamatan === "" ? "is-aktif" : undefined} href={qs({ kecamatan: "" })}>
            Semua
          </Link>
          {daftarKecamatan.map((k) => (
            <Link key={k} className={kecamatan === k ? "is-aktif" : undefined} href={qs({ kecamatan: k })}>
              {k}
            </Link>
          ))}
        </div>
        <div className="proyek-jelajah-baris">
          <span className="proyek-jelajah-label">Kategori</span>
          <Link className={kategori === "" ? "is-aktif" : undefined} href={qs({ kategori: "" })}>
            Semua
          </Link>
          {categoryDisplayOrder.map((c) => (
            <Link key={c} className={kategori === c ? "is-aktif" : undefined} href={qs({ kategori: c })}>
              {categoryLabel[c]}
            </Link>
          ))}
        </div>
        <div className="proyek-jelajah-baris">
          <span className="proyek-jelajah-label">Status</span>
          <Link className={status === "" ? "is-aktif" : undefined} href={qs({ status: "" })}>
            Semua
          </Link>
          {statusDisplayOrder.map((s) => (
            <Link key={s} className={status === s ? "is-aktif" : undefined} href={qs({ status: s })}>
              {statusPresentation[s].label}
            </Link>
          ))}
        </div>
        <div className="proyek-jelajah-baris">
          <span className="proyek-jelajah-label">Urutkan</span>
          {URUTAN.map((u) => (
            <Link key={u.nilai} className={urut === u.nilai ? "is-aktif" : undefined} href={qs({ urut: u.nilai })}>
              {u.label}
            </Link>
          ))}
        </div>
      </section>

      <div className="proyek-jelajah-ringkas">
        <p aria-live="polite">
          <strong>{hasil.length}</strong> proyek {adaSaringan ? "sesuai saringan" : "aktif"}
        </p>
        {adaSaringan && (
          <Link className="proyek-jelajah-reset" href="/proyek">
            Atur ulang saringan
          </Link>
        )}
      </div>

      {hasil.length === 0 ? (
        <p className="admin-kosong">
          {cari !== ""
            ? `Tidak ada proyek yang cocok dengan “${cari}”. Coba kata kunci lain, atau atur ulang saringan.`
            : "Tidak ada proyek yang cocok dengan saringan ini. Coba longgarkan saringannya."}
        </p>
      ) : (
        <ul className="proyek-jelajah-daftar">
          {hasil.map((p) => (
            <li key={p.id}>
              <div className="proyek-jelajah-utama">
                <h2>
                  <Link href={`/proyek/${p.slug}`}>{p.name}</Link>
                </h2>
                <p className="proyek-jelajah-meta">
                  {categoryLabel[p.category]} · Kecamatan {p.kecamatan}, {p.desa} ·{" "}
                  <span className={statusPresentation[p.status].textClass}>{statusPresentation[p.status].label}</span>
                </p>
                <dl className="proyek-jelajah-angka">
                  <div>
                    <dt>Progres resmi</dt>
                    <dd>{formatPercentPlain(p.officialProgress)}</dd>
                  </div>
                  <div>
                    <dt>Estimasi warga</dt>
                    <dd>{p.communityProgress === null ? "belum ada" : formatPercentPlain(p.communityProgress)}</dd>
                  </div>
                  <div>
                    <dt>Selisih</dt>
                    <dd>
                      {p.progressGap === null
                        ? "—"
                        : `${Math.abs(p.progressGap).toFixed(1).replace(".", ",")} poin`}
                    </dd>
                  </div>
                  <div>
                    <dt>Pagu</dt>
                    <dd>{formatBudgetShort(p.budgetAllocation)}</dd>
                  </div>
                  <div>
                    <dt>Diperbarui</dt>
                    <dd>{formatDateShort(p.computedAt)}</dd>
                  </div>
                </dl>
              </div>
              <div className="proyek-jelajah-aksi">
                <Link className="btn btn-secondary" href={`/proyek/${p.slug}`}>
                  Lihat detail
                </Link>
                <Link className="btn btn-primary" href={`/lapor?proyek=${p.slug}`}>
                  Laporkan kondisi
                </Link>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
