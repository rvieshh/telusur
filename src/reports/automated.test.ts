import { describe, expect, it } from "vitest";

import { cariDuplikat, putuskanKelayakan, type FotoDiketahui } from "@/reports/automated";
import { evidenceThresholds, monitoringThresholds } from "@/engine/thresholds";

/**
 * Keputusan kelayakan otomatis dan deteksi duplikat bukti.
 *
 * Uji ini mengunci perilaku yang paling menentukan hasil pemantauan:
 *   - radius 2.000 m tetap menjadi batas kelayakan (bukan ambang baru);
 *   - ambang kemiripan foto tetap 5 bit;
 *   - laporan tanpa waktu potret TIDAK dianggap tidak layak selama waktu kirim
 *     server bisa dipakai, dan dasarnya ditulis apa adanya di ringkasan;
 *   - bobot nol untuk bukti yang tidak layak.
 */
const SEKARANG = new Date("2026-12-16T00:00:00.000Z");

function putuskanAtas(ubah: Partial<Parameters<typeof putuskanKelayakan>[0]> = {}) {
  return putuskanKelayakan({
    jumlahFoto: 1,
    distanceMeters: 120,
    waktuEfektif: SEKARANG,
    sekarang: SEKARANG,
    duplikat: null,
    dasarWaktu: "submitted_at",
    ...ubah,
  });
}

describe("kelayakan bukti otomatis", () => {
  it("menilai LAYAK dengan bobot positif untuk laporan dekat dan bersih", () => {
    const hasil = putuskanAtas();
    expect(hasil.evidenceClass).toBe("LAYAK");
    expect(hasil.evidenceWeight).toBeGreaterThan(0);
    expect(hasil.alasan.join(" ")).toContain("radius bukti lapangan");
  });

  it("memakai batas radius yang disetujui, termasuk pada titik batasnya", () => {
    expect(putuskanAtas({ distanceMeters: monitoringThresholds.eligibleRadiusMeters }).evidenceClass).toBe("LAYAK");
    expect(
      putuskanAtas({ distanceMeters: monitoringThresholds.eligibleRadiusMeters + 1 }).evidenceClass,
    ).toBe("PERLU_TINJAUAN");
    // Yang harus TIDAK ada: ambang penolakan keras 250 m yang tidak disetujui.
    expect(putuskanAtas({ distanceMeters: 300 }).evidenceClass).toBe("LAYAK");
  });

  it("memberi bobot lebih besar untuk laporan yang lebih dekat", () => {
    const dekat = putuskanAtas({ distanceMeters: 100 });
    const sedang = putuskanAtas({ distanceMeters: 400 });
    const jauh = putuskanAtas({ distanceMeters: 1_800 });
    expect(dekat.evidenceWeight).toBeGreaterThan(sedang.evidenceWeight);
    expect(sedang.evidenceWeight).toBeGreaterThan(jauh.evidenceWeight);
    // Bobot lokasi mengikuti nilai yang sudah berlaku.
    expect(dekat.evidenceWeight).toBeCloseTo(1, 3);
    expect(sedang.evidenceWeight).toBeCloseTo(0.7, 3);
    expect(jauh.evidenceWeight).toBeCloseTo(0.4, 3);
  });

  it("memberi bobot nol untuk bukti yang tidak memenuhi syarat", () => {
    expect(putuskanAtas({ jumlahFoto: 0 }).evidenceClass).toBe("LEMAH");
    expect(putuskanAtas({ jumlahFoto: 0 }).evidenceWeight).toBe(0);
    expect(putuskanAtas({ distanceMeters: null }).evidenceClass).toBe("PERLU_TINJAUAN");
    expect(putuskanAtas({ distanceMeters: null }).evidenceWeight).toBe(0);
    expect(
      putuskanAtas({ duplikat: { jenis: "MIRIP", reportId: "lain", jarakBit: 3 } }).evidenceWeight,
    ).toBe(0);
  });

  it("memakai waktu kirim server saat waktu potret tidak ada, dan mengatakannya", () => {
    const hasil = putuskanAtas({ dasarWaktu: "submitted_at" });
    expect(hasil.evidenceClass).toBe("LAYAK");
    expect(hasil.peringatan.join(" ")).toContain("Waktu pemotretan tidak tersedia");
    expect(hasil.alasan.join(" ")).not.toContain("Waktu pemotretan tersedia");
  });

  it("menyusutkan bobot laporan yang makin lama, dengan lantai yang berlaku", () => {
    const baru = putuskanAtas({ waktuEfektif: SEKARANG });
    const menengah = putuskanAtas({
      waktuEfektif: new Date(SEKARANG.getTime() - 90 * 86_400_000),
      dasarWaktu: "taken_at",
    });
    const tua = putuskanAtas({
      waktuEfektif: new Date(SEKARANG.getTime() - 3_650 * 86_400_000),
      dasarWaktu: "taken_at",
    });
    expect(baru.evidenceWeight).toBeGreaterThan(menengah.evidenceWeight);
    expect(menengah.evidenceWeight).toBeGreaterThan(tua.evidenceWeight);
    // Jarak 120 m masih masuk radius bobot lokasi PENUH (1), jadi bobot akhirnya
    // hanya ditentukan lantai kesegaran — bukan 0,4 yang berlaku di atas 500 m.
    expect(tua.evidenceWeight).toBeCloseTo(evidenceThresholds.recencyWeightFloor, 3);
  });
});

describe("deteksi duplikat bukti", () => {
  const diketahui: FotoDiketahui[] = [
    { reportId: "laporan-lama", storageKey: "2026-11/a.jpg", sha256Hash: "aa11", perceptualHash: "0000000000000000" },
  ];

  it("menemukan berkas yang persis sama lewat SHA-256", () => {
    const hasil = cariDuplikat([{ sha256Hash: "aa11", perceptualHash: "ffffffffffffffff" }], diketahui);
    expect(hasil?.jenis).toBe("PERSIS");
    expect(hasil?.reportId).toBe("laporan-lama");
  });

  it("menemukan gambar yang mirip pada ambang yang berlaku, dan tidak di luar itu", () => {
    // Selisih 4 bit: masih dianggap gambar yang sama.
    const mirip = cariDuplikat([{ sha256Hash: "beda", perceptualHash: "000000000000000f" }], diketahui);
    expect(mirip?.jenis).toBe("MIRIP");
    expect(mirip?.jarakBit).toBeLessThanOrEqual(evidenceThresholds.duplicateHammingDistance);

    // Selisih 8 bit: bukan duplikat, hanya foto yang mirip suasana.
    const tidak = cariDuplikat([{ sha256Hash: "beda", perceptualHash: "00000000000000ff" }], diketahui);
    expect(tidak).toBeNull();
  });

  it("tidak menandai apa pun kalau belum ada foto lain", () => {
    expect(cariDuplikat([{ sha256Hash: "aa11", perceptualHash: "0000000000000000" }], [])).toBeNull();
  });
});
