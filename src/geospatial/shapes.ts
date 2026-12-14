import { readFileSync } from "node:fs";
import path from "node:path";

import { geoMercator, geoPath } from "d3-geo";

import type { ProjectListItem } from "@/projects/queries";
import { summarizeLocations, type LocationSummary } from "@/geospatial/locations";

/**
 * Menyusun geometri hero dari berkas GeoJSON di `public/geo`.
 *
 * Seluruh perhitungan proyeksi dilakukan di server, lalu hasilnya dikirim ke
 * browser sebagai jalur daratan (untuk mengambil titik) dan koordinat angka
 * (untuk meletakkan penanda). Dua alasan:
 *  - bundel browser tidak perlu membawa pustaka proyeksi maupun berkas mentah
 *    Natural Earth (96 KB GeoJSON + d3-geo) — yang dikirim hanya hasil jadinya;
 *  - letak penanda dan bentuk daratan dihitung dari proyeksi yang sama, jadi
 *    penanda mustahil melenceng dari daratan yang digambar.
 */

export const VIEW_WIDTH = 1920;
export const VIEW_HEIGHT = 880;

/*
 * Bingkai penyusunan kepulauan. Bukan di tengah layar, melainkan di tengah-kanan:
 * sisi kiri disisakan untuk kolom teks.
 *
 * Angka ini punya alasan, bukan selera:
 *  - tepi kanan 1900 (bukan 2000 seperti versi sebelumnya) supaya tidak ada
 *    pulau besar yang terpotong tepi kanvas. Sebelumnya ujung timur Papua
 *    terpotong sekitar 3 derajat.
 *  - titik tengah vertikal 440 sama dengan titik tengah kanvas, sehingga
 *    kepulauan berdiri sejajar dengan blok teks di sebelahnya, bukan
 *    mengumpul di sudut kanan bawah.
 *  - tepi kiri 660: daratan paling barat (Sumatera) masuk ke daerah yang
 *    dilunturkan masker kanvas, jadi sisanya tidak menabrak judul.
 */
const COMPOSITION_FRAME: [[number, number], [number, number]] = [
  [660, 110],
  [1900, 770],
];

type Geometry = { type: "Polygon" | "MultiPolygon"; coordinates: unknown };
type Feature = {
  type: "Feature";
  properties: { name: string; code: string };
  geometry: Geometry;
};
type FeatureCollection = { type: "FeatureCollection"; features: Feature[] };

function readCollection(fileName: string): FeatureCollection {
  const filePath = path.join(process.cwd(), "public", "geo", fileName);
  return JSON.parse(readFileSync(filePath, "utf8")) as FeatureCollection;
}

/*
 * Berkas dibaca sekali per proses. Isinya tidak berubah selama aplikasi
 * berjalan, jadi membacanya ulang di setiap permintaan halaman hanya membuang
 * waktu tanpa mengubah apa pun.
 */
const nationalCollection = readCollection("indonesia-national.geojson");

/*
 * Satu proyeksi untuk seluruh hero. Mercator dipakai karena cakupannya hanya
 * sekitar 45° garis lintang: distorsinya tidak terasa, dan bentuk kepulauan
 * yang memanjang barat-timur tetap terbaca seperti pada peta rujukan orang.
 *
 * Cast ke `never` diperlukan karena tipe GeoJSON dari @types/geojson lebih
 * longgar daripada tipe berkas yang kita baca sendiri di atas; bentuk datanya
 * sudah dipastikan oleh skrip yang menghasilkannya (lihat build-geo.py).
 */
const projection = geoMercator().fitExtent(COMPOSITION_FRAME, nationalCollection as never);

/** Lokasi yang dipantau, sudah diproyeksikan ke ruang gambar hero. */
export type HeroMapLocation = LocationSummary & { x: number; y: number };

export type HeroMap = {
  viewWidth: number;
  viewHeight: number;
  /** Jalur daratan Indonesia. Dipakai untuk mengambil titik matriks dan tidak
   *  pernah digambar sebagai garis — prompt meminta garis luar dihapus. */
  landPath: string;
  /** Kotak pembatas daratan, dasar kisi pengambilan titik. */
  landBounds: { minimumX: number; minimumY: number; maximumX: number; maximumY: number };
  locations: HeroMapLocation[];
};

export function buildHeroMap(projects: ProjectListItem[]): HeroMap {
  const pathBuilder = geoPath(projection);

  /*
   * Penanda diambil dari ringkasan lokasi, bukan dari daftar proyek satu per
   * satu: satu kota = satu penanda, walau di dalamnya ada 18 proyek. Angka di
   * balik penanda itu seluruhnya hasil hitungan dari data proyek.
   */
  const locations: HeroMapLocation[] = [];
  for (const summary of summarizeLocations(projects)) {
    const point = projection([summary.longitude, summary.latitude]);
    if (point === null) {
      continue;
    }
    locations.push({
      ...summary,
      x: Math.round(point[0] * 10) / 10,
      y: Math.round(point[1] * 10) / 10,
    });
  }

  const [[minimumX, minimumY], [maximumX, maximumY]] = pathBuilder.bounds(
    nationalCollection as never,
  );

  return {
    viewWidth: VIEW_WIDTH,
    viewHeight: VIEW_HEIGHT,
    landPath: pathBuilder(nationalCollection as never) ?? "",
    landBounds: { minimumX, minimumY, maximumX, maximumY },
    locations,
  };
}
