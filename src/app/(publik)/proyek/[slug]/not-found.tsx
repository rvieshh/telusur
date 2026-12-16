import Link from "next/link";

/**
 * Halaman "tidak ditemukan" untuk rute detail proyek.
 *
 * Slug yang tidak ada dijawab dengan halaman ini dan status 404 — bukan dengan
 * pengalihan diam-diam ke beranda, dan bukan dengan halaman kosong tanpa jalan
 * kembali.
 */
export default function ProjectNotFound() {
  return (
    <section className="proyek">
      <div className="proyek-header">
        <nav className="proyek-remah" aria-label="Remah navigasi">
          <ol>
            <li>
              <Link href="/">Beranda</Link>
            </li>
            <li>
              <Link href="/#peta">Peta proyek</Link>
            </li>
            <li aria-current="page">Proyek tidak ditemukan</li>
          </ol>
        </nav>

        <h1 className="proyek-judul">Proyek tidak ditemukan.</h1>
        <div className="proyek-header-meta">
          <p className="proyek-lokasi">
            Alamat yang Anda buka tidak cocok dengan proyek mana pun yang sedang dipantau Telusur.
          </p>
        </div>
        <div className="proyek-header-aksi">
          <Link className="btn btn-primary" href="/#peta">
            Lihat peta proyek
          </Link>
          <Link className="btn btn-secondary" href="/">
            Kembali ke beranda
          </Link>
        </div>
      </div>
    </section>
  );
}
