import Link from "next/link";

import { DatePicker } from "@/components/admin/DatePicker";
import { wajibAdmin } from "@/admin/auth";
import { categoryLabel, categoryDisplayOrder } from "@/projects/presentation";

/**
 * Formulir tambah proyek.
 *
 * Semuanya diperiksa ulang di server (rute POST `/admin/api/proyek`): nama, kategori,
 * lokasi, pagu, realisasi, progres, koordinat, dan urutan tanggal. Slug dibuat
 * server dari nama dan dijamin tidak bertabrakan dengan proyek mana pun.
 *
 * ⛔ Koordinat diisi manual. Pemilih titik di peta belum ada di formulir ini —
 * itu dinyatakan apa adanya, bukan disembunyikan.
 */
export const dynamic = "force-dynamic";

export default async function AdminProyekBaruPage({
  searchParams,
}: {
  searchParams: Promise<{ pesan?: string }>;
}) {
  const sesi = await wajibAdmin();
  const { pesan } = await searchParams;

  return (
    <>
      <nav className="admin-remah" aria-label="Remah navigasi">
        <Link href="/admin/proyek">← Kelola Proyek</Link>
      </nav>

      <header className="admin-judul-halaman">
        <h1>Tambah Proyek</h1>
        <p>
          Proyek baru ditandai sebagai <strong>data simulasi</strong> sampai ada bukti lapangan yang
          disetujui. Angka pemantauan pertamanya hanya lahir dari mesin pemantauan, bukan diisi di
          sini.
        </p>
      </header>

      {typeof pesan === "string" && pesan !== "" && (
        <p className="admin-pesan" role="alert">
          {pesan}
        </p>
      )}

      <form method="POST" action="/admin/api/proyek" className="admin-form">
        <input type="hidden" name="aksi" value="buat" />
        <input type="hidden" name="csrf" value={sesi.csrfToken} />

        <section className="admin-panel" aria-labelledby="identitas">
          <h2 id="identitas">Identitas proyek</h2>
          <div className="admin-form-kisi">
            <label className="admin-bidang admin-bidang-lebar">
              <span>Nama proyek</span>
              <input type="text" name="nama" required minLength={5} maxLength={160} />
            </label>
            {/* Pilihan kategori memakai radio, bukan <select> bawaan: daftar
                pilihan bawaan digambar sistem operasi dan tidak ikut tema. */}
            <fieldset className="admin-bidang admin-bidang-lebar">
              <legend>Kategori</legend>
              <div className="admin-radio-baris">
                {categoryDisplayOrder.map((kategori) => (
                  <label key={kategori} className="admin-radio">
                    <input type="radio" name="kategori" value={kategori} required />
                    <span>{categoryLabel[kategori]}</span>
                  </label>
                ))}
              </div>
            </fieldset>
            <label className="admin-bidang">
              <span>Kecamatan</span>
              <input type="text" name="kecamatan" required maxLength={80} />
            </label>
            <label className="admin-bidang">
              <span>Desa / kelurahan</span>
              <input type="text" name="desa" required maxLength={80} />
            </label>
            <label className="admin-bidang">
              <span>Instansi penanggung jawab</span>
              <input type="text" name="instansi" required maxLength={120} />
            </label>
            <label className="admin-bidang">
              <span>Pelaksana proyek</span>
              <input type="text" name="pelaksana" required maxLength={120} />
            </label>
            <label className="admin-bidang admin-bidang-lebar">
              <span>Deskripsi</span>
              <textarea name="deskripsi" rows={4} required minLength={20} maxLength={1200} />
            </label>
          </div>
        </section>

        <section className="admin-panel" aria-labelledby="lokasi">
          <h2 id="lokasi">Lokasi dan waktu</h2>
          <p className="admin-catatan">
            Koordinat menentukan jarak yang dipakai mesin pemantauan saat menilai kelayakan bukti
            warga. Isi dengan titik proyeknya, bukan titik kantor.
          </p>
          <div className="admin-form-kisi">
            <label className="admin-bidang">
              <span>Lintang (latitude)</span>
              <input type="number" name="lintang" step="0.000001" min={-90} max={90} required />
            </label>
            <label className="admin-bidang">
              <span>Bujur (longitude)</span>
              <input type="number" name="bujur" step="0.000001" min={-180} max={180} required />
            </label>
            <div className="admin-bidang">
              <span>Tanggal mulai</span>
              <DatePicker name="mulai" required label="Tanggal mulai" />
            </div>
            <div className="admin-bidang">
              <span>Target selesai</span>
              <DatePicker name="selesai" required label="Target selesai" />
            </div>
          </div>
        </section>

        <section className="admin-panel" aria-labelledby="keuangan">
          <h2 id="keuangan">Anggaran dan progres resmi</h2>
          <div className="admin-form-kisi">
            <label className="admin-bidang">
              <span>Pagu anggaran (rupiah)</span>
              <input type="number" name="anggaran" min={1} step={1} required />
            </label>
            <label className="admin-bidang">
              <span>Realisasi pembayaran (rupiah)</span>
              <input type="number" name="realisasi" min={0} step={1} required />
            </label>
            <label className="admin-bidang">
              <span>Progres resmi (0–100)</span>
              <input type="number" name="progres" min={0} max={100} step={1} required defaultValue={0} />
            </label>
          </div>
          <p className="admin-catatan">
            Kalau proyek ini belum benar-benar berjalan, tulis progres 0 — angka resmi yang keliru
            justru membuat pemantauan tampak tidak wajar.
          </p>
        </section>

        <div className="admin-form-aksi">
          <button type="submit" className="btn btn-primary">
            Simpan Proyek
          </button>
          <Link className="btn btn-secondary" href="/admin/proyek">
            Batal
          </Link>
        </div>
      </form>
    </>
  );
}
