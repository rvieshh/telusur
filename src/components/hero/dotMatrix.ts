/**
 * Matriks titik peta.
 *
 * Menggantikan penggambaran partikel sebelumnya. Bedanya disengaja dan sesuai
 * permintaan terakhir:
 *
 *  - sebelumnya: titik diacak, ukuran dan kepekatannya berbeda-beda, ditambah
 *    lapisan cahaya — hasilnya terbaca sebagai debu yang bertumpuk;
 *  - sekarang: kisi rapat yang rata, satu ukuran, satu warna, tanpa cahaya,
 *    tanpa garis luar, tanpa lengkung. Titik hanya digambar bila jatuh di dalam
 *    daratan, jadi bentuk kepulauan tetap terbaca tanpa perlu garis pantai.
 *
 * Titik-titiknya DIAM: tidak ada satu pun yang bergerak. Karena itu seluruh
 * matriks digambar sekali saja saat ukuran kanvas berubah — tidak ada gelung
 * gambar per bingkai. Beberapa ribu titik per bingkai hanya membuang daya
 * hitung untuk gambar yang tidak pernah berubah.
 */

export type DotGrid = {
  /** Koordinat berselang-seling x, y pada ruang gambar hero. */
  positions: Float32Array;
  count: number;
  /** Jarak antar titik dalam satuan ruang gambar, disimpan untuk pemeriksaan. */
  spacing: number;
};

export type DotSamplingOptions = {
  /** Jarak antar titik, dalam satuan ruang gambar. */
  spacing: number;
  bounds: { minimumX: number; minimumY: number; maximumX: number; maximumY: number };
  /** Batas aman jumlah titik, supaya layar sangat lebar pun tidak berat. */
  maximumCount?: number;
};

/**
 * Mengambil titik pada kisi rapi, hanya yang berada di dalam daratan.
 *
 * `context` yang dipakai HARUS kanvas yang tidak terlihat, dan kanvas itu harus
 * cukup besar untuk memuat koordinatnya. `isPointInPath` menguji di ruang
 * koordinat kanvas: dengan kanvas kecil, sebagian besar titik dianggap di luar
 * bentuk dan matriksnya menyusut tanpa satu pun pesan galat.
 */
export function sampleLandDots(
  context: CanvasRenderingContext2D,
  landPath: Path2D,
  options: DotSamplingOptions,
): DotGrid {
  const { spacing, bounds } = options;
  const maximumCount = options.maximumCount ?? 40000;
  const positions: number[] = [];

  for (let y = bounds.minimumY; y <= bounds.maximumY; y += spacing) {
    for (let x = bounds.minimumX; x <= bounds.maximumX; x += spacing) {
      if (context.isPointInPath(landPath, x, y)) {
        positions.push(x, y);
        if (positions.length / 2 >= maximumCount) {
          return { positions: Float32Array.from(positions), count: maximumCount, spacing };
        }
      }
    }
  }

  return { positions: Float32Array.from(positions), count: positions.length / 2, spacing };
}

export type DotDrawOptions = {
  context: CanvasRenderingContext2D;
  grid: DotGrid;
  /** Jari-jari titik, dalam satuan ruang gambar. */
  radius: number;
  color: string;
};

/**
 * Menggambar seluruh titik dalam SATU lintasan cat.
 *
 * Semua lingkaran dikumpulkan lebih dulu sebagai anak jalur, lalu dicat sekali.
 * Menggambar tiga ribu lingkaran satu per satu dengan `fill` masing-masing
 * membuat browser memulai tiga ribu kali proses cat, dan itu terasa saat
 * halaman pertama dibuka di ponsel.
 */
export function drawDotGrid(options: DotDrawOptions): void {
  const { context, grid, radius, color } = options;
  const { positions, count } = grid;

  context.fillStyle = color;
  context.beginPath();
  for (let index = 0; index < count; index += 1) {
    const x = positions[index * 2] ?? 0;
    const y = positions[index * 2 + 1] ?? 0;
    // Titik pindah dulu ke tepi lingkaran, baru busurnya digambar penuh; tanpa
    // itu setiap lingkaran tersambung garis lurus dengan lingkaran sebelumnya.
    context.moveTo(x + radius, y);
    context.arc(x, y, radius, 0, Math.PI * 2);
  }
  context.fill();
}
