import {
  FAKTA_METODOLOGI,
  bandingkanProyek,
  barisIndeks,
  cariProyek,
  labelStatus,
  proyekBertanda,
  rincianProyek,
  ringkasSemuaProyek,
  saringProyek,
  statistikPublik,
  urutkanProyek,
  type RingkasProyek,
} from "@/asisten/konteks";

/**
 * Alat baca-saja untuk Asisten Telusur.
 *
 * ⛔ Model TIDAK PERNAH mengirim SQL. Ia hanya boleh memilih satu dari daftar
 *    fungsi tertutup di bawah, dengan argumen yang divalidasi di sini. Tidak ada
 *    jalan untuk menyusun kueri sendiri, membuka tabel lain, atau mengubah data.
 * ⛔ Semua fungsi hanya membaca proyek AKTIF dan memakai kueri publik yang sama
 *    dengan situs. Arsip, laporan privat, bukti privat, koordinat pelapor, token
 *    perangkat, dan data admin tidak bisa dijangkau dari sini.
 * ⛔ Hitungan agregat dijalankan oleh kode ini dari himpunan yang lengkap, bukan
 *    dari daftar terpotong, sehingga total tidak pernah "kira-kira".
 *
 * Kalau Kado tidak mendukung tool calling, rute asisten tetap berjalan: indeks
 * proyek yang lengkap sudah dikirim di konteks awal, jadi jawaban tidak lagi
 * mengklaim proyek tidak tersedia.
 */

const BATAS_MAKS = 20;

export type DefinisiAlat = {
  type: "function";
  function: {
    name: string;
    description: string;
    parameters: {
      type: "object";
      properties: Record<string, unknown>;
      required?: string[];
      additionalProperties: false;
    };
  };
};

export const DAFTAR_ALAT: DefinisiAlat[] = [
  {
    type: "function",
    function: {
      name: "cari_proyek",
      description:
        "Mencari proyek aktif menurut nama (boleh sebagian), slug, kecamatan, desa, kategori, atau kontraktor. Pakai ini ketika pengguna menyebut nama proyek atau daerah.",
      parameters: {
        type: "object",
        properties: {
          kata: { type: "string", description: "Kata kunci pencarian, 3-60 karakter." },
          batas: { type: "integer", minimum: 1, maximum: 10, description: "Jumlah hasil maksimal." },
        },
        required: ["kata"],
        additionalProperties: false,
      },
    },
  },
  {
    type: "function",
    function: {
      name: "saring_proyek",
      description:
        "Menyaring proyek aktif menurut status pemantauan, kecamatan, desa, kategori, atau kontraktor. Pakai ini untuk pertanyaan seperti 'proyek anomali', 'proyek di Kecamatan X', atau 'proyek kategori jalan'.",
      parameters: {
        type: "object",
        properties: {
          status: {
            type: "string",
            enum: ["menunggu", "wajar", "waspada", "anomali"],
            description: "Status pemantauan yang dicari.",
          },
          kecamatan: { type: "string" },
          desa: { type: "string" },
          kategori: { type: "string" },
          kontraktor: { type: "string" },
          batas: { type: "integer", minimum: 1, maximum: 20 },
        },
        additionalProperties: false,
      },
    },
  },
  {
    type: "function",
    function: {
      name: "urutkan_proyek",
      description:
        "Mengurutkan proyek aktif menurut anggaran terbesar atau selisih progres terbesar. Pakai ini untuk pertanyaan 'proyek dengan anggaran terbesar' atau 'selisih terbesar'.",
      parameters: {
        type: "object",
        properties: {
          urut: { type: "string", enum: ["anggaran", "selisih"], description: "Dasar pengurutan." },
          batas: { type: "integer", minimum: 1, maximum: 20 },
        },
        required: ["urut"],
        additionalProperties: false,
      },
    },
  },
  {
    type: "function",
    function: {
      name: "statistik_publik",
      description:
        "Memberi angka agregat yang sudah dihitung sistem: jumlah proyek aktif, jumlah per status pemantauan, total anggaran, total realisasi, dan rata-rata selisih. Pakai ini untuk pertanyaan hitungan atau total; jangan menjumlahkan sendiri dari daftar.",
      parameters: { type: "object", properties: {}, additionalProperties: false },
    },
  },
  {
    type: "function",
    function: {
      name: "bandingkan_proyek",
      description:
        "Mengambil rincian publik beberapa proyek sekaligus (anggaran, realisasi, kontraktor, jadwal, progres resmi, estimasi warga, selisih, status, tanda). Pakai ini sebelum membuat tabel perbandingan.",
      parameters: {
        type: "object",
        properties: {
          slug: {
            type: "array",
            items: { type: "string" },
            minItems: 1,
            maxItems: 6,
            description: "Daftar slug proyek, diambil dari indeks proyek pada konteks.",
          },
        },
        required: ["slug"],
        additionalProperties: false,
      },
    },
  },
  {
    type: "function",
    function: {
      name: "proyek_bertanda",
      description:
        "Menampilkan proyek aktif yang punya tanda pemantauan otomatis, misalnya indikasi duplikat foto atau klaim selesai yang meragukan.",
      parameters: {
        type: "object",
        properties: { batas: { type: "integer", minimum: 1, maximum: 20 } },
        additionalProperties: false,
      },
    },
  },
  {
    type: "function",
    function: {
      name: "fakta_metodologi",
      description:
        "Mengembalikan aturan metodologi yang benar-benar diterapkan Telusur: kelayakan bukti, bobot jarak, deteksi duplikat, syarat minimal perangkat, dan ambang batas status.",
      parameters: { type: "object", properties: {}, additionalProperties: false },
    },
  },
];

const NAMA_SAH = new Set(DAFTAR_ALAT.map((a) => a.function.name));

/** Membaca argumen dengan batas aman: string terbatas, angka dibatasi, tanpa objek liar. */
function teksArgumen(v: unknown, maks = 60): string | undefined {
  if (typeof v !== "string") return undefined;
  const t = v.trim();
  if (t === "") return undefined;
  return t.slice(0, maks);
}

function angkaArgumen(v: unknown, min: number, maks: number): number | undefined {
  if (typeof v !== "number" || !Number.isFinite(v)) return undefined;
  return Math.max(min, Math.min(Math.trunc(v), maks));
}

function daftarRingkas(proyek: RingkasProyek[]): string {
  if (proyek.length === 0) return "Tidak ada proyek aktif yang cocok dengan permintaan itu.";
  return `${proyek.length} proyek ditemukan:\n${proyek.map(barisIndeks).join("\n")}`;
}

/**
 * Menjalankan satu alat. Nama alat harus ada di daftar putih dan argumennya
 * divalidasi; apa pun yang tidak sesuai dijawab dengan pesan, bukan dengan galat
 * mentah, supaya model bisa mencoba lagi dengan benar.
 */
export async function jalankanAlat(nama: unknown, argumenMentah: unknown): Promise<string> {
  if (typeof nama !== "string" || !NAMA_SAH.has(nama)) {
    return "Alat tidak dikenal. Gunakan salah satu alat yang tersedia.";
  }

  let arg: Record<string, unknown> = {};
  if (typeof argumenMentah === "string" && argumenMentah.trim() !== "") {
    try {
      const dibaca = JSON.parse(argumenMentah) as unknown;
      if (typeof dibaca === "object" && dibaca !== null && !Array.isArray(dibaca)) {
        arg = dibaca as Record<string, unknown>;
      }
    } catch {
      return "Argumen alat tidak bisa dibaca sebagai JSON.";
    }
  }

  switch (nama) {
    case "cari_proyek": {
      const kata = teksArgumen(arg.kata);
      if (kata === undefined || kata.length < 3) {
        return "Argumen 'kata' wajib diisi minimal 3 karakter.";
      }
      const batas = angkaArgumen(arg.batas, 1, 10) ?? 5;
      return daftarRingkas(await cariProyek(kata, batas));
    }

    case "saring_proyek": {
      const batas = angkaArgumen(arg.batas, 1, BATAS_MAKS) ?? 8;
      const status = teksArgumen(arg.status, 20);
      // Status dari model diterjemahkan ke kunci sah; nilai asing ditolak.
      const statusSah =
        status === undefined
          ? undefined
          : ["menunggu", "wajar", "waspada", "anomali"].find((s) => status.toLowerCase().includes(s));
      if (status !== undefined && statusSah === undefined) {
        return "Status tidak dikenal. Pilihan: menunggu, wajar, waspada, anomali.";
      }
      const hasil = await saringProyek(
        {
          status: statusSah,
          kecamatan: teksArgumen(arg.kecamatan),
          desa: teksArgumen(arg.desa),
          kategori: teksArgumen(arg.kategori),
          kontraktor: teksArgumen(arg.kontraktor),
        },
        batas,
      );
      return daftarRingkas(hasil);
    }

    case "urutkan_proyek": {
      const urut = arg.urut === "anggaran" || arg.urut === "selisih" ? arg.urut : undefined;
      if (urut === undefined) {
        return "Argumen 'urut' wajib bernilai 'anggaran' atau 'selisih'.";
      }
      const batas = angkaArgumen(arg.batas, 1, BATAS_MAKS) ?? 5;
      const hasil = await urutkanProyek(urut, batas);
      const judul = urut === "anggaran" ? "Menurut anggaran terbesar" : "Menurut selisih progres terbesar";
      return `${judul} (${hasil.length} proyek):\n${hasil.map(barisIndeks).join("\n")}`;
    }

    case "statistik_publik": {
      const s = await statistikPublik();
      const perStatus = Object.entries(s.perStatus)
        .map(([k, n]) => `${labelStatus(k)}: ${n}`)
        .join(" · ");
      const rupiah = (n: number) => `Rp${n.toLocaleString("id-ID")}`;
      return [
        `Jumlah proyek aktif: ${s.total}`,
        `Sebaran status: ${perStatus === "" ? "belum ada" : perStatus}`,
        `Total anggaran (pagu) proyek aktif: ${rupiah(s.totalAnggaran)}`,
        `Total realisasi pembayaran: ${rupiah(s.totalRealisasi)}`,
        `Rata-rata selisih absolut: ${s.rataSelisihAbsolut === null ? "belum bisa dihitung" : `${s.rataSelisihAbsolut.toFixed(1)} poin`}`,
        "Angka ini dihitung sistem dari seluruh proyek aktif, bukan dari daftar terpotong.",
      ].join("\n");
    }

    case "bandingkan_proyek": {
      const slug = Array.isArray(arg.slug)
        ? arg.slug
            .map((s) => teksArgumen(s, 80))
            .filter((s): s is string => s !== undefined)
            .slice(0, 6)
        : [];
      if (slug.length === 0) {
        return "Argumen 'slug' wajib berisi minimal satu slug proyek dari indeks.";
      }
      const hasil = await bandingkanProyek(slug);
      if (hasil.length === 0) {
        return "Tidak ada proyek aktif dengan slug itu. Ambil slug dari indeks proyek pada konteks.";
      }
      return hasil.map(rincianProyek).join("\n\n");
    }

    case "proyek_bertanda": {
      const batas = angkaArgumen(arg.batas, 1, BATAS_MAKS) ?? 10;
      const hasil = await proyekBertanda(batas);
      if (hasil.length === 0) return "Tidak ada proyek aktif yang punya tanda pemantauan otomatis saat ini.";
      return `${hasil.length} proyek bertanda:\n${hasil.map(rincianProyek).join("\n\n")}`;
    }

    case "fakta_metodologi": {
      return `Fakta metodologi yang berlaku:\n${FAKTA_METODOLOGI.map((f) => `- ${f}`).join("\n")}`;
    }

    default:
      return "Alat tidak dikenal.";
  }
}

/** Indeks lengkap proyek aktif untuk konteks awal — menjamin tidak ada proyek terlewat. */
export async function indeksLengkap(): Promise<string> {
  const semua = await ringkasSemuaProyek();
  return semua.map(barisIndeks).join("\n");
}
