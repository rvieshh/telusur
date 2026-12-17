import { describe, expect, it } from "vitest";

import { bagiBlok, pecahTeks } from "./format";

describe("pecahTeks", () => {
  it("mengenali tebal, miring, dan kode", () => {
    expect(pecahTeks("ada **3 proyek** dan *catatan* serta `kode`")).toEqual([
      { jenis: "teks", isi: "ada " },
      { jenis: "tebal", isi: "3 proyek" },
      { jenis: "teks", isi: " dan " },
      { jenis: "miring", isi: "catatan" },
      { jenis: "teks", isi: " serta " },
      { jenis: "kode", isi: "kode" },
    ]);
  });

  it("membiarkan penanda menggantung sebagai teks biasa", () => {
    expect(pecahTeks("selisih **36,1 poin")).toEqual([{ jenis: "teks", isi: "selisih **36,1 poin" }]);
    expect(pecahTeks("tanda ** tunggal")).toEqual([{ jenis: "teks", isi: "tanda ** tunggal" }]);
  });

  it("menangani penanda di awal dan akhir kalimat", () => {
    expect(pecahTeks("**Artinya:**")).toEqual([{ jenis: "tebal", isi: "Artinya:" }]);
  });

  it("tidak pernah menghasilkan HTML, hanya teks", () => {
    const hasil = pecahTeks("<script>alert(1)</script> **tebal**");
    expect(hasil[0]).toEqual({ jenis: "teks", isi: "<script>alert(1)</script> " });
    expect(hasil[1]).toEqual({ jenis: "tebal", isi: "tebal" });
  });
});

describe("bagiBlok", () => {
  it("memisahkan paragraf berdasarkan baris kosong", () => {
    const blok = bagiBlok("Baris pertama.\n\nBaris kedua.");
    expect(blok.map((b) => b.jenis)).toEqual(["paragraf", "paragraf"]);
  });

  it("menggabungkan baris berdekatan menjadi satu paragraf", () => {
    const blok = bagiBlok("Kalimat pertama\nkalimat kedua.");
    expect(blok).toHaveLength(1);
    expect(blok[0]).toMatchObject({ jenis: "paragraf" });
  });

  it("mengenali daftar bernomor beserta nomor awalnya", () => {
    const blok = bagiBlok("1. Satu\n2. Dua\n3. Tiga");
    expect(blok).toHaveLength(1);
    expect(blok[0]).toMatchObject({ jenis: "daftar", berurut: true, mulai: 1 });
    const daftar = blok[0];
    if (daftar?.jenis !== "daftar") throw new Error("blok pertama harus berupa daftar");
    expect(daftar.butir).toHaveLength(3);
  });

  it("menghormati nomor awal daftar", () => {
    const blok = bagiBlok("3. Tiga\n4. Empat");
    expect(blok[0]).toMatchObject({ jenis: "daftar", berurut: true, mulai: 3 });
  });

  it("mengenali daftar butir dengan tanda hubung dan bintang", () => {
    const blok = bagiBlok("- Satu\n* Dua");
    expect(blok[0]).toMatchObject({ jenis: "daftar", berurut: false });
  });

  it("memisahkan paragraf, daftar, lalu paragraf lagi", () => {
    const blok = bagiBlok("Pembuka:\n\n1. Satu\n2. Dua\n\nPenutup.");
    expect(blok.map((b) => b.jenis)).toEqual(["paragraf", "daftar", "paragraf"]);
  });

  it("menampilkan judul Markdown sebagai paragraf tebal", () => {
    const blok = bagiBlok("## Ringkasan\n\nIsi.");
    expect(blok[0]).toMatchObject({ jenis: "paragraf", isi: [{ jenis: "tebal", isi: "Ringkasan" }] });
  });

  it("mengurai jawaban sungguhan dari asisten", () => {
    const asli =
      "Berdasarkan data publik Telusur, ada **3 proyek berstatus Anomali**:\n\n" +
      "1. **Pembangunan Talud Tukad Badung** — resmi 72% vs warga 35,9%.\n" +
      "2. **Rehabilitasi Jalan Gatot Subroto Barat** — selisih 51,7 poin.\n\n" +
      "**Artinya:** status Anomali adalah **indikasi pemantauan**, bukan bukti korupsi.";
    const blok = bagiBlok(asli);
    expect(blok.map((b) => b.jenis)).toEqual(["paragraf", "daftar", "paragraf"]);
    const daftar = blok[1];
    expect(daftar?.jenis).toBe("daftar");
    if (daftar?.jenis !== "daftar") throw new Error("blok kedua harus berupa daftar");
    expect(daftar.butir).toHaveLength(2);
    // Penanda mentah tidak boleh tersisa di hasil akhir.
    const semuaTeks = blok
      .flatMap((b) => (b.jenis === "paragraf" ? b.isi : b.butir.flat()))
      .map((s) => s.isi)
      .join(" ");
    expect(semuaTeks).not.toContain("**");
  });
});
