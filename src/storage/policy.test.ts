import { access, mkdtemp, mkdir, utimes, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";

import sharp from "sharp";
import { beforeAll, describe, expect, it } from "vitest";

/**
 * Uji kebijakan penyimpanan bukti.
 *
 * Konfigurasi dibaca saat modul diimpor, jadi variabel lingkungan dipasang
 * lebih dulu dan modulnya diimpor secara dinamis di dalam `beforeAll`. Batas
 * ukuran & piksel sengaja dibuat kecil supaya uji berjalan cepat tanpa berkas
 * besar: yang diuji adalah PERILAKU di sekitar batas, bukan angkanya.
 */

let akar: string;
let periksaBerkasUnggahan: typeof import("@/storage/policy").periksaBerkasUnggahan;
let kenaliJenisCitra: typeof import("@/storage/policy").kenaliJenisCitra;
let buatKunciPenyimpanan: typeof import("@/storage/policy").buatKunciPenyimpanan;
let periksaKesehatanPenyimpanan: typeof import("@/storage/policy").periksaKesehatanPenyimpanan;
let bersihkanBerkasYatim: typeof import("@/storage/policy").bersihkanBerkasYatim;

const BATAS_BYTE = 4096;
const BATAS_PIKSEL = 64;

async function citraJpeg(lebar: number, tinggi: number): Promise<Buffer> {
  const piksel = Buffer.alloc(lebar * tinggi * 3, 128);
  return sharp(piksel, { raw: { width: lebar, height: tinggi, channels: 3 } }).jpeg().toBuffer();
}

beforeAll(async () => {
  akar = await mkdtemp(path.join(os.tmpdir(), "telusur-bukti-"));
  Object.assign(process.env, {
    DATABASE_URL: "postgres://uji:uji@127.0.0.1:5432/uji",
    PUBLIC_BASE_URL: "http://127.0.0.1:3100",
    DEVICE_TOKEN_SECRET: "rahasia-uji-panjang-sekali",
    EVIDENCE_STORAGE_DRIVER: "local",
    EVIDENCE_STORAGE_DIRECTORY: akar,
    EVIDENCE_MAX_BYTES: String(BATAS_BYTE),
    EVIDENCE_MAX_PIXELS: String(BATAS_PIKSEL),
    EVIDENCE_MAX_PER_REPORT: "3",
    EVIDENCE_GRACE_HOURS: "24",
    ADMIN_EMAIL: "uji@contoh.id",
    ADMIN_PASSWORD: "kata-sandi-uji",
    CARTO_API_KEY: "kunci-uji-panjang",
  });
  const modul = await import("@/storage/policy");
  periksaBerkasUnggahan = modul.periksaBerkasUnggahan;
  kenaliJenisCitra = modul.kenaliJenisCitra;
  buatKunciPenyimpanan = modul.buatKunciPenyimpanan;
  periksaKesehatanPenyimpanan = modul.periksaKesehatanPenyimpanan;
  bersihkanBerkasYatim = modul.bersihkanBerkasYatim;
});

describe("tanda tangan berkas", () => {
  it("menerima JPEG, PNG, dan WebP dari ISI berkasnya", async () => {
    expect(kenaliJenisCitra(await citraJpeg(4, 4))?.mime).toBe("image/jpeg");
    expect(kenaliJenisCitra(await sharp({ create: { width: 4, height: 4, channels: 3, background: "#888" } }).png().toBuffer())?.mime).toBe("image/png");
    expect(kenaliJenisCitra(await sharp({ create: { width: 4, height: 4, channels: 3, background: "#888" } }).webp().toBuffer())?.mime).toBe("image/webp");
  });

  it("menolak berkas yang isinya bukan gambar walau bernama .jpg", async () => {
    const palsu = Buffer.from("#!/bin/sh\necho bukan gambar\n");
    expect(kenaliJenisCitra(palsu)).toBeNull();
    const hasil = await periksaBerkasUnggahan(palsu);
    expect(hasil.sah).toBe(false);
    if (!hasil.sah) {
      expect(hasil.alasan).toContain("bukan JPEG");
    }
  });
});

describe("batas unggahan", () => {
  it("menolak berkas kosong", async () => {
    const hasil = await periksaBerkasUnggahan(Buffer.alloc(0));
    expect(hasil.sah).toBe(false);
  });

  it("menolak berkas yang melebihi batas ukuran", async () => {
    const besar = Buffer.concat([await citraJpeg(8, 8), Buffer.alloc(BATAS_BYTE)]);
    const hasil = await periksaBerkasUnggahan(besar);
    expect(hasil.sah).toBe(false);
    if (!hasil.sah) {
      expect(hasil.alasan).toContain("ukuran");
    }
  });

  it("menolak gambar yang melebihi batas piksel", async () => {
    const lebar = await citraJpeg(16, 16);
    const hasil = await periksaBerkasUnggahan(lebar);
    expect(hasil.sah).toBe(false);
    if (!hasil.sah) {
      expect(hasil.alasan).toMatch(/dimensi|dimensi tidak|batas/);
    }
  });

  it("menolak ketika jumlah foto per laporan sudah penuh", async () => {
    const hasil = await periksaBerkasUnggahan(await citraJpeg(4, 4), 3);
    expect(hasil.sah).toBe(false);
    if (!hasil.sah) {
      expect(hasil.alasan).toContain("jumlah foto");
    }
  });

  it("menerima gambar yang sah beserta dimensinya", async () => {
    const hasil = await periksaBerkasUnggahan(await citraJpeg(4, 4));
    expect(hasil.sah).toBe(true);
    if (hasil.sah) {
      expect(hasil.lebar).toBe(4);
      expect(hasil.tinggi).toBe(4);
      expect(hasil.format.mime).toBe("image/jpeg");
    }
  });
});

describe("kunci penyimpanan", () => {
  it("dibuat server: folder bulan + nama acak + ekstensi kanonik", () => {
    const format = { mime: "image/jpeg", ekstensi: "jpg", cocok: () => true };
    const kunci = buatKunciPenyimpanan(format, new Date(Date.UTC(2026, 11, 15)));
    expect(kunci).toMatch(/^2026-12\/[0-9a-f-]{36}\.jpg$/);
    expect(kunci.includes("..")).toBe(false);
  });

  it("menolak kunci yang mencoba keluar dari direktori", async () => {
    const { evidenceFilePath } = await import("@/storage/localEvidence");
    expect(() => evidenceFilePath("../../etc/passwd")).toThrow();
    expect(() => evidenceFilePath("2026-12/../../rahasia.jpg")).toThrow();
    expect(() => evidenceFilePath("/etc/passwd")).toThrow();
    expect(() => evidenceFilePath("")).toThrow();
  });
});

describe("kesehatan penyimpanan & pembersihan", () => {
  it("mendeteksi berkas hilang, yatim, dan menahan yang masih dalam masa tenggang", async () => {
    await mkdir(path.join(akar, "uji"), { recursive: true });
    const lama = path.join(akar, "uji", "yatim-lama.jpg");
    const baru = path.join(akar, "uji", "yatim-baru.jpg");
    await writeFile(lama, await citraJpeg(4, 4));
    await writeFile(baru, await citraJpeg(4, 4));
    /* Lebih tua dari tenggang 24 jam; yang baru sengaja dibiarkan apa adanya. */
    const tua = new Date(Date.now() - 48 * 3_600_000);
    await utimes(lama, tua, tua);

    const hasil = await periksaKesehatanPenyimpanan(["uji/dirujuk.jpg"], new Date());

    expect(hasil.hilang).toContain("uji/dirujuk.jpg");
    expect(hasil.yatim).toContain("uji/yatim-lama.jpg");
    expect(hasil.dalamTenggang).toContain("uji/yatim-baru.jpg");
    expect(hasil.yatim).not.toContain("uji/yatim-baru.jpg");
  });

  it("dry run tidak menghapus apa pun; penghapusan tidak pernah menyentuh berkas yang dirujuk", async () => {
    const dirujuk = path.join(akar, "uji", "dirujuk.jpg");
    await writeFile(dirujuk, await citraJpeg(4, 4));

    const kering = await bersihkanBerkasYatim(["uji/yatim-lama.jpg"], { hapus: false });
    expect(kering.dihapus).toEqual([]);
    await expect(access(path.join(akar, "uji", "yatim-lama.jpg"))).resolves.toBeUndefined();

    const nyata = await bersihkanBerkasYatim(["uji/yatim-lama.jpg"], { hapus: true });
    expect(nyata.dihapus).toEqual(["uji/yatim-lama.jpg"]);
    await expect(access(path.join(akar, "uji", "yatim-lama.jpg"))).rejects.toThrow();
    /* Berkas yang dirujuk basis data tidak pernah masuk daftar hapus. */
    await expect(access(dirujuk)).resolves.toBeUndefined();
  });
});
