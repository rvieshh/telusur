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
const JELAJAHI: { href: string; label: string }[] = [
  { href: "#peta", label: "Peta proyek" },
  { href: "#ringkasan", label: "Ringkasan" },
  { href: "#cara-kerja", label: "Cara kerja" },
  { href: "#transparansi", label: "Transparansi" },
  { href: "/metodologi", label: "Metodologi" },
  { href: "/proyek", label: "Jelajahi Proyek" },
  { href: "#batasan", label: "Batasan sistem" },
  { href: "#sumber-data", label: "Sumber data" },
];

export function SiteFooter() {
  return (
    <footer className="site-footer">
      <div className="layout footer-atas">
        <div className="footer-merek">
          <a href="#atas" className="brand" aria-label="Telusur, ke atas halaman">
            <LogoMark />
            <span className="brand-name">Telusur</span>
          </a>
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
                <a href={item.href}>{item.label}</a>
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
          waktu. Rinciannya ada di <a href="#batasan">batasan sistem</a> dan{" "}
          <a href="#metodologi">metodologi</a>.
        </p>
      </div>
    </footer>
  );
}
