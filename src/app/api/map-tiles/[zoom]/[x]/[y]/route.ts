import { NextResponse } from "next/server";

import { configuration } from "@/config";

/**
 * Perantara ubin peta CARTO Positron.
 *
 * Kenapa lewat server, bukan langsung dari browser:
 * titik akhir ubin CARTO mewajibkan kunci API yang dikirim sebagai parameter
 * URL. Kalau browser yang meminta ubinnya, kunci itu ikut terlihat di jaringan
 * dan riwayat perangkat siapa pun. Di sini kunci hanya hidup di lingkungan
 * server, dan browser hanya tahu alamat rute milik kita sendiri.
 *
 * Efek samping: kueri ubin yang sama tidak diambil ulang dari CARTO sampai
 * sepekan, karena Next menyimpan hasil fetch di cache server.
 */

const REPEAT_TILE_CACHE_SECONDS = 60 * 60 * 24 * 7;
const SUPPORTED_MIN_ZOOM = 10;
const SUPPORTED_MAX_ZOOM = 17;

/**
 * Gaya ubin yang boleh diminta.
 *
 * Dua gaya, dan keduanya gaya ASLI dari penyedianya — bukan ubin terang yang
 * dibalik dengan saringan CSS. Membalik ubin terang menghasilkan warna yang
 * salah (jalan tol jadi biru, taman jadi kelabu) dan labelnya tetap gelap,
 * jadi hasilnya bukan peta gelap yang benar.
 *
 *   light_all = Positron  (untuk tema terang)
 *   dark_all  = Dark Matter (untuk tema gelap)
 */
const TILE_STYLES = {
  light_all: {
    carto: "light_all",
    fallback:
      "https://services.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{zoom}/{y}/{x}",
  },
  dark_all: {
    carto: "dark_all",
    fallback:
      "https://services.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{zoom}/{y}/{x}",
  },
} as const;

type TileStyle = keyof typeof TILE_STYLES;

export async function GET(
  request: Request,
  context: { params: Promise<{ zoom: string; x: string; y: string }> },
) {
  const { zoom, x, y } = await context.params;
  const requestedStyle = new URL(request.url).searchParams.get("style");
  const style: TileStyle = requestedStyle === "dark_all" ? "dark_all" : "light_all";
  const zoomLevel = Number(zoom);
  const tileX = Number(x);
  const tileY = Number(y);

  const isWholeNumber = (value: number) => Number.isInteger(value);
  const withinZoomRange =
    isWholeNumber(zoomLevel) &&
    zoomLevel >= SUPPORTED_MIN_ZOOM &&
    zoomLevel <= SUPPORTED_MAX_ZOOM;
  const tileCount = 2 ** zoomLevel;
  const withinTileRange =
    isWholeNumber(tileX) &&
    isWholeNumber(tileY) &&
    tileX >= 0 &&
    tileY >= 0 &&
    tileX < tileCount &&
    tileY < tileCount;

  if (!withinZoomRange || !withinTileRange) {
    // Permintaan di luar jangkauan tidak diteruskan ke penyedia ubin mana pun,
    // supaya alamat rute ini tidak bisa dipakai orang lain untuk memakai kuota kita.
    return new NextResponse("Koordinat ubin di luar jangkauan", { status: 400 });
  }

  const cartoTileUrl = `https://basemaps.cartocdn.com/rastertiles/${TILE_STYLES[style].carto}/${zoomLevel}/${tileX}/${tileY}.png?key=${configuration.CARTO_API_KEY}`;

  try {
    const response = await fetch(cartoTileUrl, {
      next: { revalidate: REPEAT_TILE_CACHE_SECONDS },
    });
    if (response.ok) {
      return imageResponse(await response.arrayBuffer());
    }
    console.error(`CARTO membalas HTTP ${response.status} untuk ubin ${zoomLevel}/${tileX}/${tileY}`);
  } catch (error) {
    console.error("Gagal mengambil ubin CARTO, memakai peta cadangan", error);
  }

  const fallbackUrl = TILE_STYLES[style].fallback.replace("{zoom}", String(zoomLevel))
    .replace("{x}", String(tileX))
    .replace("{y}", String(tileY));
  const fallbackResponse = await fetch(fallbackUrl, {
    next: { revalidate: REPEAT_TILE_CACHE_SECONDS },
  });

  if (!fallbackResponse.ok) {
    return new NextResponse("Ubin peta tidak tersedia", { status: 502 });
  }

  return imageResponse(await fallbackResponse.arrayBuffer());
}

function imageResponse(tileBytes: ArrayBuffer): NextResponse {
  return new NextResponse(tileBytes, {
    status: 200,
    headers: {
      "content-type": "image/png",
      "cache-control": `public, max-age=${REPEAT_TILE_CACHE_SECONDS}, immutable`,
    },
  });
}
