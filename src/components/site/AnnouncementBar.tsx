/**
 * Bar pemberitahuan data simulasi.
 *
 * Brief lomba mewajibkan setiap halaman menyatakan bahwa datanya simulasi.
 * Di sini pernyataan itu dipasang tepat di bawah header seperti komposisi
 * referensi: satu baris penuh, teks di tengah, latar biru gelap dengan garis
 * bawah tipis, dan satu tautan beraksen ke halaman metodologi.
 *
 * Tautannya menuju HALAMAN `/metodologi`, bukan fragmen `#metodologi`.
 * Bar ini dipasang di semua halaman, termasuk halaman detail proyek yang tidak
 * punya bagian bernama `metodologi` — di sana fragmen seperti itu tidak menuju
 * apa pun, jadi tautannya tampak mati.
 */
import Link from "next/link";
export function AnnouncementBar() {
  return (
    <aside className="announcement" data-sticky-overlay aria-label="Pemberitahuan data simulasi">
      <div className="shell announcement-inner">
        <span>Data simulasi untuk keperluan demonstrasi.</span>
        <Link href="/metodologi">Pelajari metodologi →</Link>
      </div>
    </aside>
  );
}
