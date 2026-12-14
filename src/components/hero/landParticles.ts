/**
 * Partikel geografis.
 *
 * Seluruh bidang partikel hero diambil dari bentuk kepulauan yang sebenarnya:
 * titik-titik dicoba pada kisi rapat di dalam ruang gambar nasional, lalu hanya
 * yang jatuh DI DALAM poligon daratan yang disimpan. Jadi sebaran partikelnya
 * bukan acak — bentuk Indonesia terbaca dari titik-titik itu sendiri, tanpa
 * perlu menggambar garis pantai yang tebal.
 *
 * Cara ini dipilih karena satu alasan: partikel yang disebar acak akan terlihat
 * seperti bintang, dan peta yang bentuknya tidak dikenali tidak memberi konteks
 * geografis apa pun. Titik harus mengikuti daratan.
 */

export type ParticleField = {
  /** Koordinat berselang-seling x, y pada ruang gambar nasional. */
  positions: Float32Array;
  count: number;
};

export type FieldBounds = {
  minimumX: number;
  minimumY: number;
  maximumX: number;
  maximumY: number;
};

export type SamplingOptions = {
  /** Jarak antar kisi dalam satuan ruang nasional. Semakin kecil, semakin padat. */
  spacing: number;
  bounds: FieldBounds;
  /** Batas jumlah titik, sebagai pengaman agar satu bentuk raksasa tidak meledak. */
  maximumCount?: number;
};

/**
 * Mengambil titik-titik di dalam daratan.
 *
 * `context` hanya dipakai sebagai alat uji "titik ini di dalam bentuk atau
 * bukan" (isPointInPath). Kanvasnya tidak perlu terlihat atau berukuran.
 */
export function sampleLandParticles(
  context: CanvasRenderingContext2D,
  landPath: Path2D,
  options: SamplingOptions,
): ParticleField {
  const { spacing, bounds } = options;
  const maximumCount = options.maximumCount ?? 26000;
  const positions: number[] = [];

  // Geser setengah kisi pada tiap baris: kisi yang lurus membuat pola titik
  // berbaris rapi seperti kertas grafik, dan itu terbaca sebagai dokumen teknis,
  // bukan sebagai permukaan bumi.
  let row = 0;
  for (let y = bounds.minimumY; y <= bounds.maximumY; y += spacing) {
    const offset = row % 2 === 0 ? 0 : spacing / 2;
    for (let x = bounds.minimumX + offset; x <= bounds.maximumX; x += spacing) {
      if (context.isPointInPath(landPath, x, y)) {
        positions.push(x, y);
        if (positions.length / 2 >= maximumCount) {
          return finish(positions);
        }
      }
    }
    row += 1;
  }

  return finish(positions);
}

function finish(positions: number[]): ParticleField {
  return { positions: Float32Array.from(positions), count: positions.length / 2 };
}

export type DrawFieldOptions = {
  context: CanvasRenderingContext2D;
  field: ParticleField;
  /** Ukuran titik dalam satuan ruang nasional. */
  size: number;
  color: string;
  opacity: number;
  /** Waktu berjalan dalam detik, untuk gerak mengambang yang sangat pelan. */
  seconds: number;
  /** Satu fase acak yang tetap, supaya tiap lapisan bergerak berbeda arah. */
  phase: number;
};

/**
 * Menggambar bidang partikel.
 *
 * Titik digambar dengan fillRect, bukan busur lingkaran: pada puluhan ribu
 * titik, persegi berukuran 1-2 piksel tidak bisa dibedakan dari lingkaran di
 * mata, tetapi biaya menggambarnya jauh lebih murah — dan itu yang membuat
 * animasinya tetap lancar di perangkat biasa.
 */
export function drawParticleField(options: DrawFieldOptions): void {
  const { context, field, size, color, opacity, seconds, phase } = options;
  const drift = Math.sin(seconds * 0.06 + phase) * size * 1.6;
  const driftVertical = Math.cos(seconds * 0.045 + phase) * size * 1.2;

  context.fillStyle = color;
  context.globalAlpha = opacity;
  const { positions, count } = field;
  for (let index = 0; index < count; index += 1) {
    // Nilai cadangan 0 tidak pernah terpakai selama `count` benar; kehadirannya
    // hanya untuk memenuhi pemeriksaan tipe ketat proyek ini.
    const x = positions[index * 2] ?? 0;
    const y = positions[index * 2 + 1] ?? 0;
    // Titik digambar pada kelipatan piksel penuh; tanpa itu tepinya menjadi
    // kabur dan bidangnya terlihat seperti noda, bukan butiran.
    context.fillRect(Math.round(x + drift), Math.round(y + driftVertical), size, size);
  }
  context.globalAlpha = 1;
}

/**
 * Garis lengkung dekoratif.
 *
 * Ini murni irama visual, bukan hubungan antarproyek: garisnya tidak pernah
 * ditarik dari satu simpul proyek ke simpul lain, dan kedua ujungnya tidak
 * diberi penanda apa pun. Menghubungkan dua proyek dengan garis akan
 * menyiratkan keterkaitan yang tidak ada dalam data.
 */
export function drawAmbientConnections(
  context: CanvasRenderingContext2D,
  options: { bounds: FieldBounds; seconds: number; opacity: number; count: number },
): void {
  const { bounds, seconds, opacity, count } = options;
  const width = bounds.maximumX - bounds.minimumX;
  const height = bounds.maximumY - bounds.minimumY;

  context.strokeStyle = "#6f8dff";
  context.lineWidth = 0.9;
  for (let index = 0; index < count; index += 1) {
    // Posisi awal dan akhir diturunkan dari rumus sinus, bukan angka acak,
    // sehingga lengkungnya tidak berkedip saat halaman dirender ulang.
    const t = index / count;
    const startX = bounds.minimumX + width * (0.18 + 0.62 * ((t * 1.7) % 1));
    const startY = bounds.minimumY + height * (0.2 + 0.6 * ((t * 2.3) % 1));
    const endX = startX + width * 0.22 * Math.cos(t * 9.4 + seconds * 0.03);
    const endY = startY + height * 0.26 * Math.sin(t * 7.1 + seconds * 0.025);
    const controlX = (startX + endX) / 2 + width * 0.05 * Math.sin(t * 5.1);
    const controlY = (startY + endY) / 2 - height * 0.07;

    context.globalAlpha = opacity * (0.35 + 0.65 * Math.abs(Math.sin(t * 3.3 + seconds * 0.04)));
    context.beginPath();
    context.moveTo(startX, startY);
    context.quadraticCurveTo(controlX, controlY, endX, endY);
    context.stroke();
  }
  context.globalAlpha = 1;
}
