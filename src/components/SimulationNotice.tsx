/**
 * Pemberitahuan data simulasi.
 *
 * Brief mewajibkan setiap halaman menyatakannya, jadi teksnya dipertahankan
 * utuh. Yang diatur hanya bobot dan penempatannya: satu baris tipis di atas
 * header, disejajarkan ke grid konten yang sama dengan logo. Sebelumnya ia
 * dipusatkan di tengah strip, sehingga mengambang di antara logo dan navigasi
 * dan terbaca sebagai sisa, bukan sebagai keterangan yang disengaja.
 */
export function SimulationNotice() {
  return (
    <div className="simulation-notice">
      <p className="shell">Data simulasi untuk keperluan demonstrasi.</p>
    </div>
  );
}
