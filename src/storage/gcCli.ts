import process from "node:process";

import { db } from "@/db/client";
import { reportPhotos } from "@/db/schema";
import {
  bersihkanBerkasYatim,
  periksaKesehatanPenyimpanan,
  type KesehatanPenyimpanan,
} from "@/storage/policy";

/**
 * Pemeriksaan & pembersihan bukti: `npm run evidence:gc`.
 *
 * Perintah ini hanya membersihkan berkas yang TIDAK dirujuk baris basis data.
 * Berkas yang masih dirujuk tidak pernah dihapus, bahkan dengan `--hapus`.
 *
 * Baku: hanya melaporkan. Penghapusan harus diminta eksplisit:
 *
 *   npm run evidence:gc              → laporan saja (dry run)
 *   npm run evidence:gc -- --hapus   → benar-benar menghapus berkas yatim
 *
 * Arti kode keluar:
 *   0 → sehat (tidak ada baris kehilangan berkas)
 *   1 → ada baris yang berkasnya hilang (perlu diperiksa manusia)
 *   2 → perintah gagal dijalankan (basis data/direktori tidak terbaca)
 */
const KODE_SEHAT = 0;
const KODE_HILANG = 1;
const KODE_GAGAL = 2;

function garis(nama: string, nilai: number | string): string {
  return `${nama.padEnd(22)}: ${nilai}`;
}

async function main(): Promise<number> {
  const hapus = process.argv.slice(2).includes("--hapus");

  let kunciDariBasisData: string[];
  try {
    const baris = await db.select({ storageKey: reportPhotos.storageKey }).from(reportPhotos);
    kunciDariBasisData = baris.map((b) => b.storageKey);
  } catch (galat) {
    console.error("Gagal membaca rujukan bukti dari basis data:", galat);
    return KODE_GAGAL;
  }

  let hasil: KesehatanPenyimpanan;
  try {
    hasil = await periksaKesehatanPenyimpanan(kunciDariBasisData);
  } catch (galat) {
    console.error("Gagal memeriksa direktori bukti:", galat);
    return KODE_GAGAL;
  }

  console.log("\nPemeriksaan bukti");
  console.log(garis("Berkas dipindai", hasil.totalBerkas));
  console.log(garis("Dirujuk basis data", hasil.totalBaris));
  console.log(garis("Hilang (dirujuk, tak ada)", hasil.hilang.length));
  console.log(garis("Yatim (tak dirujuk)", hasil.yatim.length));
  console.log(garis("Ditahan masa tenggang", hasil.dalamTenggang.length));
  console.log(garis("Mode", hapus ? "HAPUS" : "laporan saja (dry run)"));

  for (const kunci of hasil.hilang.slice(0, 20)) {
    console.log(`  hilang: ${kunci}`);
  }
  if (hasil.hilang.length > 20) {
    console.log(`  … dan ${hasil.hilang.length - 20} baris hilang lainnya`);
  }
  for (const kunci of hasil.yatim.slice(0, 20)) {
    console.log(`  yatim : ${kunci}`);
  }
  if (hasil.yatim.length > 20) {
    console.log(`  … dan ${hasil.yatim.length - 20} berkas yatim lainnya`);
  }

  let dihapus: string[] = [];
  if (hapus && hasil.yatim.length > 0) {
    const bersih = await bersihkanBerkasYatim(hasil.yatim, { hapus: true });
    dihapus = bersih.dihapus;
    console.log(garis("Berkas dihapus", dihapus.length));
    if (bersih.gagal.length > 0) {
      console.log(garis("Gagal dihapus", bersih.gagal.length));
      for (const kunci of bersih.gagal) {
        console.log(`  gagal : ${kunci}`);
      }
    }
  } else if (!hapus && hasil.yatim.length > 0) {
    console.log("Tidak ada yang dihapus. Jalankan dengan --hapus untuk membersihkan berkas yatim.");
  }

  console.log("");
  if (hasil.hilang.length > 0) {
    console.log("Perhatian: ada baris basis data yang berkasnya tidak ada. Ini bukan urusan");
    console.log("pembersihan otomatis — perlu diperiksa manusia.");
    return KODE_HILANG;
  }
  console.log("Sehat: setiap baris bukti punya berkasnya.");
  return KODE_SEHAT;
}

main()
  .then((kode) => process.exit(kode))
  .catch((galat) => {
    console.error("evidence:gc gagal:", galat);
    process.exit(KODE_GAGAL);
  });
