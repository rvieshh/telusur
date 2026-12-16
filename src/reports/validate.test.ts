import { describe, expect, it } from "vitest";

import {
  asalDiizinkan,
  periksaCatatan,
  periksaJumlahFoto,
  periksaKetelitian,
  periksaKoordinat,
  periksaNamaTampilan,
  periksaPernyataan,
  periksaProgress,
  BATAS_CATATAN,
} from "@/reports/validate";

/**
 * Validasi server untuk kiriman laporan.
 *
 * Uji ini menegakkan tiga janji yang gampang bocor tanpa terlihat:
 * progress yang belum dipilih TIDAK BOLEH jadi 0, lokasi yang tidak ada TIDAK
 * BOLEH lolos sebagai laporan yang sah, dan catatan diperlakukan sebagai teks
 * biasa — bukan HTML.
 */
describe("validasi kiriman laporan", () => {
  it("menolak progress yang belum dipilih, tidak menganggapnya 0", () => {
    expect(periksaProgress(null).sah).toBe(false);
    expect(periksaProgress("").sah).toBe(false);
    expect(periksaProgress("   ").sah).toBe(false);
    const nol = periksaProgress("0");
    expect(nol.sah).toBe(true);
    if (nol.sah) {
      expect(nol.nilai).toBe(0);
    }
  });

  it("menolak progress di luar 0–100 dan angka pecahan", () => {
    expect(periksaProgress("101").sah).toBe(false);
    expect(periksaProgress("-1").sah).toBe(false);
    expect(periksaProgress("37.5").sah).toBe(false);
    expect(periksaProgress("tidak tahu").sah).toBe(false);
    const sah = periksaProgress("42");
    expect(sah.sah).toBe(true);
    if (sah.sah) {
      expect(sah.nilai).toBe(42);
    }
  });

  it("mewajibkan koordinat dan menolak nilai di luar rentang bumi", () => {
    expect(periksaKoordinat(null, null).sah).toBe(false);
    expect(periksaKoordinat("-8.65", null).sah).toBe(false);
    expect(periksaKoordinat("91", "115").sah).toBe(false);
    expect(periksaKoordinat("-8.65", "181").sah).toBe(false);
    expect(periksaKoordinat("abc", "115").sah).toBe(false);
    const sah = periksaKoordinat("-8.6583", "115.1878");
    expect(sah.sah).toBe(true);
  });

  it("menerima ketelitian yang masuk akal dan menolak yang tidak", () => {
    expect(periksaKetelitian(null).sah).toBe(true);
    expect(periksaKetelitian("").sah).toBe(true);
    expect(periksaKetelitian("-5").sah).toBe(false);
    expect(periksaKetelitian("999999").sah).toBe(false);
    const sah = periksaKetelitian("18.4");
    expect(sah.sah).toBe(true);
    if (sah.sah) {
      expect(sah.nilai).toBeCloseTo(18.4);
    }
  });

  it("menjaga batas panjang catatan dan membersihkan karakter kontrol", () => {
    expect(periksaCatatan(null).sah).toBe(true);
    expect(periksaCatatan("   ").sah).toBe(true);
    expect(periksaCatatan("x".repeat(BATAS_CATATAN + 1)).sah).toBe(false);
    const panjang = periksaCatatan("x".repeat(BATAS_CATATAN));
    expect(panjang.sah).toBe(true);

    const kotor = periksaCatatan("jalan\u0000rusak\u0007 parah <b>tebal</b>");
    expect(kotor.sah).toBe(true);
    if (kotor.sah) {
      // Karakter kontrol hilang, tetapi teksnya TIDAK diubah jadi HTML:
      // yang tersimpan apa adanya, dan itu tugas tampilan untuk meng-escape.
      expect(kotor.nilai).not.toContain("\u0000");
      expect(kotor.nilai).toContain("<b>tebal</b>");
    }
  });

  it("mengabaikan nama tampilan saat laporannya anonim", () => {
    const anonim = periksaNamaTampilan("Nama Saya", true);
    expect(anonim.sah).toBe(true);
    if (anonim.sah) {
      expect(anonim.nilai).toBeNull();
    }
    const terlaluPanjang = periksaNamaTampilan("n".repeat(41), false);
    expect(terlaluPanjang.sah).toBe(false);
  });

  it("mewajibkan pernyataan pelapor", () => {
    expect(periksaPernyataan(null).sah).toBe(false);
    expect(periksaPernyataan("tidak").sah).toBe(false);
    expect(periksaPernyataan("ya").sah).toBe(true);
  });

  it("menolak laporan tanpa foto dan laporan yang fotonya melebihi batas", () => {
    expect(periksaJumlahFoto(0, 3).sah).toBe(false);
    expect(periksaJumlahFoto(4, 3).sah).toBe(false);
    expect(periksaJumlahFoto(1, 3).sah).toBe(true);
    expect(periksaJumlahFoto(3, 3).sah).toBe(true);
  });

  it("menolak kiriman dari situs lain", () => {
    expect(asalDiizinkan(null, "cross-site", "telusur.example")).toBe(false);
    expect(asalDiizinkan("https://jahat.example", "same-origin", "telusur.example")).toBe(false);
    expect(asalDiizinkan("https://telusur.example", "same-origin", "telusur.example")).toBe(true);
    // Alat non-peramban (tanpa Origin) tetap boleh; validasi nilainya jalan penuh.
    expect(asalDiizinkan(null, null, "telusur.example")).toBe(true);
    expect(asalDiizinkan(null, null, null)).toBe(false);
  });
});
