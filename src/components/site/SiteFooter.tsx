import Link from "next/link";
import { LogoMark } from "@/components/site/SiteHeader";
import { ThemeToggle } from "@/components/site/ThemeToggle";

/**
 * Footer.
 *
 * Bergaya footer produk, bukan kotak disclaimer: latar yang sama dengan
 * halaman (tanpa panel atau garis pemisah selebar layar), tiga kolom sejajar,
 * lalu satu baris metadata. Jarak antar blok yang memisahkan, bukan garis.
 *
 * Seluruh pernyataan wajib tetap ada, hanya lebih ringkas: datanya simulasi,
 * angkanya indikator pemantauan (bukan kesimpulan hukum), dan foto bukti tidak
 * membuktikan keaslian lokasi atau waktu. Penjelasan panjangnya ditautkan ke
 * bagian metodologi, bukan dihapus.
 *
 * Pengalih tema di sini memakai komponen yang sama dengan header, jadi
 * keadaannya satu: mengubah dari footer ikut mengubah header.
 */
/*
 * ⛔ Enam dari delapan tautan di bawah menunjuk bagian yang HANYA ada di beranda,
 * jadi wajib berbentuk "/#bagian". Footer dipasang di semua halaman: dengan
 * fragmen lokal, semua tautan itu mati di halaman lapor, detail proyek, /proyek,
 * dan /metodologi — diklik pun tidak terjadi apa pun. Hanya /metodologi dan
 * /proyek yang memang halaman tersendiri.
 */
const JELAJAHI: { href: string; label: string }[] = [
  { href: "/#peta", label: "Peta proyek" },
  { href: "/#ringkasan", label: "Ringkasan" },
  { href: "/#cara-kerja", label: "Cara kerja" },
  { href: "/#transparansi", label: "Transparansi" },
  { href: "/metodologi", label: "Metodologi" },
  { href: "/proyek", label: "Jelajahi Proyek" },
  { href: "/#batasan", label: "Batasan sistem" },
  { href: "/#sumber-data", label: "Sumber data" },
];

export function SiteFooter() {
  return (
    <footer className="site-footer">
      <div className="layout footer-atas">
        <div className="footer-merek">
          <Link href="/" className="brand" aria-label="Telusur, ke beranda">
            <LogoMark />
            <span className="brand-name">Telusur</span>
          </Link>
          <p className="footer-teks">
            Mendorong transparansi pembangunan melalui data publik dan bukti lapangan warga.
          </p>
          <p className="footer-nada">
            Platform demonstrasi lomba. Seluruh proyek dan laporannya adalah data simulasi.
          </p>
        </div>

        <nav className="footer-nav" aria-label="Jelajahi">
          <p className="footer-judul">Jelajahi</p>
          <ul className="footer-daftar">
            {JELAJAHI.map((item) => (
              <li key={item.href}>
                <Link href={item.href}>{item.label}</Link>
              </li>
            ))}
          </ul>
        </nav>

        <div className="footer-kompetisi">
          <p className="footer-judul">Kompetisi</p>
          <p className="footer-teks">Dikembangkan untuk TECHCOMFEST 2027</p>
          <p className="footer-nada">Smart Governance &amp; Public Service · SDG 16</p>
        </div>
      </div>

      <div className="layout footer-bawah">
        <div className="footer-baris">
          <p className="footer-hak">© 2027 Telusur</p>
          <p className="footer-nada">Data simulasi untuk keperluan demonstrasi.</p>
          <ThemeToggle />
        </div>
        <p className="footer-pengungkapan">
          Angka di halaman ini adalah indikator pemantauan, bukan kesimpulan hukum, dan tidak ada
          proyek pemerintah yang asli di dalamnya. Foto bukti tidak membuktikan keaslian lokasi atau
          waktu. Rinciannya ada di <Link href="/#batasan">batasan sistem</Link> dan{" "}
          <Link href="/#metodologi">metodologi</Link>.
        </p>
      </div>
    </footer>
  );
}
