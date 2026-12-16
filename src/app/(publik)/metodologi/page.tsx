import type { Metadata } from "next";
import Link from "next/link";

import { PemeriksaIntegritas } from "@/components/site/PemeriksaIntegritas";

/**
 * Metodologi publik.
 *
 * Angka-angka di halaman ini adalah yang BENAR-BENAR dipakai mesin pemantauan —
 * bukan penjelasan umum: radius kelayakan 2.000 m, bobot lokasi 1/0,7/0,4 pada
 * 150/500/2.000 m, ambang kemiripan citra 5 bit, minimal 2 perangkat berbeda,
 * dan ambang selisih 15 serta 30 poin. Kalau salah satu diubah di mesin, halaman
 * ini harus ikut diperbarui.
 *
 * ⛔ Anomali BUKAN bukti korupsi. GPS, identitas perangkat, dan kemiripan citra
 * hanya petunjuk pendukung — itu ditulis terang-terangan di sini.
 */
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Metodologi — Telusur",
  description:
    "Bagaimana Telusur mengumpulkan laporan warga, menilai bukti, menghitung estimasi progress, dan membandingkannya dengan progress resmi.",
};

export default function MetodologiPage() {
  return (
    <article className="metodologi">
      <header className="metodologi-kepala">
        <h1>Metodologi Telusur</h1>
        <p>
          Telusur membandingkan <b>progress resmi</b> yang diumumkan dengan <b>estimasi warga</b> yang
          dihitung dari bukti lapangan yang diperiksa. Halaman ini menjelaskan aturan yang benar-benar
          dipakai, termasuk batasannya.
        </p>
        <p className="proyek-disclosure">Data proyek di situs ini adalah data simulasi untuk keperluan demonstrasi.</p>
      </header>

      <section>
        <h2>1. Laporan warga tanpa akun</h2>
        <p>
          Warga <b>tidak perlu membuat akun</b>. Satu laporan berisi foto kondisi lapangan, lokasi
          perangkat, perkiraan progress, dan catatan opsional. Nama tidak wajib diisi. Yang dicatat
          server adalah <b>waktu kirim</b>, bukan waktu potret: foto pilihan dari galeri tidak
          membuktikan kapan ia diambil, jadi waktu potret tidak dipercaya dan tidak dikarang.
        </p>
      </section>

      <section>
        <h2>2. Penangkal kiriman otomatis</h2>
        <p>Empat lapisan, semuanya diperiksa di server sebelum ada satu baris pun tersimpan:</p>
        <ul>
          <li><b>Kolom jebakan</b> yang tidak terlihat manusia. Kalau terisi, kiriman dibuang.</li>
          <li><b>Cloudflare Turnstile</b> — pemeriksaan singkat yang tokennya diverifikasi ke Cloudflare.</li>
          <li><b>Batas laju</b>: maksimal 3 laporan berhasil per perangkat dalam 15 menit, 10 per jaringan dalam 15 menit, dan 20 percobaan gagal per jaringan dalam 15 menit.</li>
          <li><b>Deteksi duplikat</b>: sidik jari digital (SHA-256) menangkap foto yang benar-benar sama; kemiripan visual menangkap foto yang nyaris sama.</li>
        </ul>
        <p>
          Lapisan-lapisan ini meredam penyalahgunaan, <b>bukan</b> membuktikan identitas siapa pun.
        </p>
      </section>

      <section>
        <h2>3. Penilaian bukti</h2>
        <p>Setiap laporan dinilai dengan aturan yang sama dan hasilnya tersimpan apa adanya:</p>
        <ul>
          <li><b>Jarak</b> dihitung di server dari lokasi perangkat ke titik proyek. Sampai 2.000 m laporan masih diperhitungkan; di luar itu ditandai perlu tinjauan. Bobot kedekatan: penuh pada 150 m, 0,7 pada 500 m, 0,4 pada 2.000 m.</li>
          <li><b>Kemiripan citra</b> dibandingkan dengan seluruh bukti lain. Di bawah ambang 5 bit, bukti ditandai terindikasi duplikat — indikasi untuk diperiksa, bukan tuduhan.</li>
          <li><b>Kesegaran</b> dihitung dari waktu kirim ke server: laporan lama berkontribusi lebih kecil.</li>
          <li><b>Independensi</b>: sebuah proyek baru bisa naik statusnya kalau ada bukti layak dari <b>minimal 2 perangkat berbeda</b>, dan satu perangkat menyumbang paling banyak 1 laporan layak per proyek per 24 jam.</li>
        </ul>
        <p>
          Hasilnya berupa kelas bukti (<b>LAYAK</b>, <b>PERLU_TINJAUAN</b>, atau <b>LEMAH</b>) dan
          bobotnya. Kelas LAYAK berarti buktinya memenuhi syarat untuk ikut perhitungan, bukan bahwa
          isinya pasti benar.
        </p>
      </section>

      <section>
        <h2>4. Moderasi oleh administrator</h2>
        <p>
          Setiap laporan baru menunggu tinjauan manusia. Administrator melihat foto aslinya, jarak,
          ketelitian lokasi, hasil penilaian otomatis, dan alasan di baliknya, lalu menyetujui atau
          menolak dengan alasan tertulis.
        </p>
        <p>
          ⛔ <b>Persetujuan administrator tidak bisa menembus syarat kelayakan.</b> Laporan yang
          buktinya tidak layak tetap tidak mengubah angka pemantauan walau disetujui — ia hanya
          tercatat sebagai sudah ditinjau. Yang berkontribusi adalah laporan yang <b>disetujui</b>{" "}
          <b>dan</b> buktinya <b>layak</b>.
        </p>
      </section>

      <section>
        <h2>5. Estimasi progress warga</h2>
        <p>
          Estimasi warga adalah rata-rata berbobot dari progress yang dilaporkan, dengan bobot berasal
          dari penilaian bukti di bagian 3. Laporan yang ditolak, yang belum ditinjau, atau yang
          buktinya tidak layak <b>tidak</b> ikut dihitung — jadi kiriman yang belum diperiksa tidak
          pernah menggeser angka publik.
        </p>
      </section>

      <section>
        <h2>6. Perbandingan dan klasifikasi status</h2>
        <p>Selisih antara progress resmi dan estimasi warga menentukan status pemantauan:</p>
        <ul>
          <li><b>Menunggu verifikasi</b> — bukti layak belum mencukupi (mis. belum ada dua perangkat berbeda), jadi belum ada kesimpulan.</li>
          <li><b>Wajar</b> — selisih di bawah 15 poin persentase.</li>
          <li><b>Waspada</b> — selisih 15 sampai di bawah 30 poin persentase.</li>
          <li><b>Anomali</b> — selisih 30 poin persentase atau lebih.</li>
        </ul>
        <p>
          ⛔ Status ini adalah <b>indikasi pemantauan, bukan bukti pelanggaran</b>. Selisih besar bisa
          berarti progress resmi belum diperbarui, pengukuran warga berbeda dasar, atau bukti yang
          masuk belum mewakili keseluruhan pekerjaan. Telusur tidak menuduh dan tidak menyimpulkan.
        </p>
      </section>

      <section>
        <h2>7. Bukti dan privasi</h2>
        <ul>
          <li>Foto disimpan di server Telusur, bukan di layanan pihak ketiga.</li>
          <li>Metadata pribadi di dalam foto — termasuk GPS yang tertanam — <b>dibuang</b> sebelum disimpan.</li>
          <li>Koordinat presisi pelapor tidak pernah ditampilkan; yang tampil hanya lokasi proyek.</li>
          <li>Bukti hanya tayang di halaman publik setelah laporan disetujui. Bukti yang menunggu atau ditolak tetap privat.</li>
          <li>Yang disimpan untuk identitas perangkat adalah bentuk teracak (HMAC), bukan tokennya.</li>
        </ul>
      </section>

      <section>
        <h2>8. Integritas catatan</h2>
        <p>
          Setiap perubahan tercatat dalam rantai audit: tiap entri memuat rujukan ke entri sebelumnya,
          dan siapa pun bisa memeriksa apakah rantainya masih bersambung. Rantai ini{" "}
          <b>tahan-sabotase (tamper-evident)</b> — perubahan pada satu entri akan membuat pemeriksaan
          gagal. Ia <b>bukan</b> blockchain dan bukan jaminan mutlak: pemegang akses basis data tetap
          bisa menulis ulang seluruh rantai.
        </p>
      </section>

      <section className="metodologi-periksa">
        <h2>Periksa integritas data</h2>
        <p>
          Jalankan pemeriksaan rantai audit saat ini. Hasilnya hanya ringkasan: berapa rangkaian yang
          diperiksa, berapa yang utuh, dan kapan pemeriksaannya dijalankan. Isi catatan audit tidak
          ditampilkan.
        </p>
        <PemeriksaIntegritas />
      </section>

      <section>
        <h2>Batasan yang perlu diketahui</h2>
        <ul>
          <li>GPS peramban adalah <b>petunjuk pendukung</b>, bukan bukti kehadiran fisik.</li>
          <li>Identitas perangkat menjaga satu orang tidak menyumbang berulang, tetapi <b>bukan</b> bukti identitas atau kemandirian orang sungguhan.</li>
          <li>Sebagian besar angka di situs ini berasal dari <b>data simulasi</b> untuk demonstrasi.</li>
          <li>Telusur bukan lembaga resmi dan tidak menerbitkan tuduhan hukum.</li>
        </ul>
        <p>
          Ingin melihat datanya? Buka <Link href="/proyek">Jelajahi Proyek</Link> atau pelajari{" "}
          <Link href="/#cara-kerja">cara Telusur bekerja</Link>.
        </p>
      </section>
    </article>
  );
}
