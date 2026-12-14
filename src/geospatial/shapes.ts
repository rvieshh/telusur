import { readFileSync } from "node:fs";
import path from "node:path";

import { geoMercator, geoPath } from "d3-geo";

import type { ProjectListItem } from "@/projects/queries";

/**
 * Menyusun geometri hero dari berkas GeoJSON di `public/geo`.
 *
 * Seluruh perhitungan proyeksi dilakukan di server, lalu hasilnya dikirim ke
 * browser sebagai deretan jalur SVG dan koordinat angka. Dua alasan:
 *  - bundel browser tidak perlu membawa pustaka proyeksi maupun berkas mentah
 *    Natural Earth (96 KB GeoJSON + d3-geo) — yang dikirim hanya hasil jadinya;
 *  - letak setiap penanda dan bentuk peta dihitung dari proyeksi yang sama,
 *    jadi penanda mustahil melenceng dari daratan yang digambar.
 */

export const VIEW_WIDTH = 1920;
export const VIEW_HEIGHT = 880;

/*
 * Bingkai penyusunan kepulauan: bukan tengah layar, melainkan tengah-kanan.
 * Sisi kiri disisakan untuk kolom teks, dan sisi kanan sengaja dibiarkan
 * melewati tepi layar (ujung timur Papua terpotong sekitar 3 derajat) supaya
 * tidak terlihat seperti gambar di dalam kotak.
 *
 * Angka kirinya bukan selera: kalau kepulauan digeser lebih ke kiri, kipasan
 * penanda proyek di Jawa Tengah masuk ke bawah kolom teks. Di layar 1440-1600,
 * lapisan teks itu menahan klik pada penanda — peta jadi tidak bisa dipakai
 * meski terlihat baik.
 */
const COMPOSITION_FRAME: [[number, number], [number, number]] = [
  [700, 150],
  [2000, 860],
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
const provinceCollection = readCollection("indonesia-provinces.geojson");
const neighbourCollection = readCollection("neighbours.geojson");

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

export type HeroMapNode = {
  id: string;
  name: string;
  kecamatan: string;
  desa: string;
  status: ProjectListItem["status"];
  officialProgress: number;
  communityProgress: number | null;
  progressGap: number | null;
  x: number;
  y: number;
};

export type HeroMap = {
  viewWidth: number;
  viewHeight: number;
  nationalPath: string;
  provincePaths: string[];
  neighbourPaths: string[];
  nodes: HeroMapNode[];
  /** Titik tengah gugus proyek (Kota Semarang), untuk tombol gugus. */
  cluster: { x: number; y: number; count: number; attentionCount: number };
  /** Kotak pembatas daratan pada ruang gambar nasional, dipakai untuk mengambil partikel. */
  landBounds: { minimumX: number; minimumY: number; maximumX: number; maximumY: number };
};

const ATTENTION_STATUSES: ProjectListItem["status"][] = ["ANOMALI", "WASPADA"];

export function buildHeroMap(projects: ProjectListItem[]): HeroMap {
  const pathBuilder = geoPath(projection);

  const nodes: HeroMapNode[] = [];
  for (const project of projects) {
    const point = projection([project.longitude, project.latitude]);
    if (point === null) {
      continue;
    }
    nodes.push({
      id: project.id,
      name: project.name,
      kecamatan: project.kecamatan,
      desa: project.desa,
      status: project.status,
      officialProgress: project.officialProgress,
      communityProgress: project.communityProgress,
      progressGap: project.progressGap,
      x: Math.round(point[0] * 10) / 10,
      y: Math.round(point[1] * 10) / 10,
    });
  }

  const cluster = nodes.reduce(
    (accumulator, node) => ({
      x: accumulator.x + node.x / nodes.length,
      y: accumulator.y + node.y / nodes.length,
      count: accumulator.count,
      /* Jumlah yang perlu perhatian dipakai di keterangan gugus: hover pada
         gugus harus bisa menjawab "berapa yang bermasalah" tanpa membuka apa pun. */
      attentionCount:
        accumulator.attentionCount + (ATTENTION_STATUSES.includes(node.status) ? 1 : 0),
    }),
    { x: 0, y: 0, count: nodes.length, attentionCount: 0 },
  );

  return {
    viewWidth: VIEW_WIDTH,
    viewHeight: VIEW_HEIGHT,
    nationalPath: pathBuilder(nationalCollection as never) ?? "",
    provincePaths: provinceCollection.features
      .map((feature) => pathBuilder(feature as never) ?? "")
      .filter((path) => path.length > 0),
    neighbourPaths: neighbourCollection.features
      .map((feature) => pathBuilder(feature as never) ?? "")
      .filter((path) => path.length > 0),
    nodes,
    cluster,
    landBounds: (() => {
      const [[minimumX, minimumY], [maximumX, maximumY]] = pathBuilder.bounds(
        nationalCollection as never,
      );
      return { minimumX, minimumY, maximumX, maximumY };
    })(),
  };
}
