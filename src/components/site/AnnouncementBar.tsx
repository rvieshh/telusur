/**
 * Bar pemberitahuan data simulasi.
 *
 * Brief lomba mewajibkan setiap halaman menyatakan bahwa datanya simulasi.
 * Di sini pernyataan itu dipasang tepat di bawah header seperti komposisi
 * referensi: satu baris penuh, teks di tengah, latar biru gelap dengan garis
 * bawah tipis, dan satu tautan beraksen ke bagian metodologi.
 *
 * Tautannya menunjuk ke penjelasan metodologi yang ada di halaman ini. Halaman
 * metodologi tersendiri menyusul pada tahap berikutnya; sampai itu ada, tautan
 * ini tetap menuju isi yang nyata, bukan tautan mati.
 */
export function AnnouncementBar() {
  return (
    <aside className="announcement" data-sticky-overlay aria-label="Pemberitahuan data simulasi">
      <div className="shell announcement-inner">
        <span>Data simulasi untuk keperluan demonstrasi.</span>
        <a href="#metodologi">Pelajari metodologi →</a>
      </div>
    </aside>
  );
}
