import { configuration } from "@/config";

/**
 * Cloudflare Turnstile (Fase 06, Lapisan B).
 *
 * ⛔ Kunci rahasia TIDAK PERNAH sampai ke peramban: hanya kunci situs yang
 * dikirim sebagai prop ke komponen klien, dan pemeriksaan token selalu di server.
 *
 * Kalau kunci belum disetel, integrasinya TIDAK diam-diam dilewati: statusnya
 * dilaporkan terbuka (`turnstileAktif()` = false), halaman pelaporan mengatakannya
 * apa adanya, dan lapisan lain (honeypot, batas laju, deteksi duplikat) tetap
 * berjalan. Setelah kunci asli dipasang, pemeriksaan menjadi WAJIB.
 */

export type HasilTurnstile = { ok: true } | { ok: false; pesan: string };

const URL_VERIFIKASI = "https://challenges.cloudflare.com/turnstile/v0/siteverify";
const BATAS_WAKTU_MS = 8_000;

export function kunciSitus(): string | null {
  const nilai = process.env.TURNSTILE_SITE_KEY?.trim();
  return nilai === undefined || nilai === "" ? null : nilai;
}

function kunciRahasia(): string | null {
  const nilai = process.env.TURNSTILE_SECRET_KEY?.trim();
  return nilai === undefined || nilai === "" ? null : nilai;
}

/** Turnstile dianggap aktif HANYA kalau kedua kunci ada. */
export function turnstileAktif(): boolean {
  return kunciSitus() !== null && kunciRahasia() !== null;
}

/** Nama host yang boleh muncul di jawaban Cloudflare (opsional, dipisah koma). */
function hostDiterima(): string[] {
  return (process.env.TURNSTILE_HOSTNAMES ?? "")
    .split(",")
    .map((h) => h.trim().toLowerCase())
    .filter((h) => h.length > 0);
}

/**
 * Memeriksa token Turnstile di server.
 *
 * Ditolak kalau: token kosong, permintaan verifikasi gagal/terlalu lama, jawaban
 * tidak `success`, nama host tidak termasuk yang diterima (kalau daftarnya
 * diisi), atau aksi yang dikembalikan bukan yang diminta. Token Cloudflare
 * sekali pakai — token yang sudah dipakai akan ditolak Cloudflare sendiri.
 */
export async function verifikasiTurnstile(token: string | null, ip: string | null): Promise<HasilTurnstile> {
  const rahasia = kunciRahasia();
  if (rahasia === null) {
    // Tidak aktif: bukan kegagalan, tetapi juga bukan izin yang bisa dipalsukan
    // (tidak ada jalan bagi klien untuk membuat fungsi ini melewati pemeriksaan
    // saat kuncinya nanti sudah ada).
    return { ok: true };
  }

  if (token === null || token.trim() === "") {
    return { ok: false, pesan: "Pemeriksaan keamanan belum selesai. Muat ulang halaman lalu kirim ulang." };
  }

  const badan = new URLSearchParams({ secret: rahasia, response: token.trim() });
  if (ip !== null) {
    badan.set("remoteip", ip);
  }

  const pembatal = new AbortController();
  const waktu = setTimeout(() => pembatal.abort(), BATAS_WAKTU_MS);

  let jawaban: Response;
  try {
    jawaban = await fetch(URL_VERIFIKASI, { method: "POST", body: badan, signal: pembatal.signal });
  } catch {
    return {
      ok: false,
      pesan:
        "Layanan pemeriksaan keamanan sedang tidak bisa dihubungi. Laporan Anda belum terkirim — silakan coba lagi sebentar lagi.",
    };
  } finally {
    clearTimeout(waktu);
  }

  if (!jawaban.ok) {
    return { ok: false, pesan: "Pemeriksaan keamanan gagal. Silakan coba lagi." };
  }

  const hasil = (await jawaban.json().catch(() => null)) as
    | { success?: boolean; hostname?: string; action?: string; "error-codes"?: string[] }
    | null;

  if (hasil === null || hasil.success !== true) {
    return {
      ok: false,
      pesan: "Pemeriksaan keamanan tidak lolos. Muat ulang halaman lalu kirim ulang laporan Anda.",
    };
  }

  const host = hostDiterima();
  if (host.length > 0 && !host.includes((hasil.hostname ?? "").toLowerCase())) {
    return { ok: false, pesan: "Pemeriksaan keamanan tidak lolos untuk alamat situs ini." };
  }

  const aksiDiharapkan = process.env.TURNSTILE_ACTION?.trim();
  if (aksiDiharapkan !== undefined && aksiDiharapkan !== "" && hasil.action !== aksiDiharapkan) {
    return { ok: false, pesan: "Pemeriksaan keamanan tidak lolos. Muat ulang halaman lalu kirim ulang." };
  }

  return { ok: true };
}

/** Apakah kuncinya masih kunci uji resmi Cloudflare (untuk peringatan di log). */
export function memakaiKunciUji(): boolean {
  const rahasia = kunciRahasia();
  return rahasia === "1x0000000000000000000000000000000AA" || rahasia === "2x0000000000000000000000000000000AA";
}

export const _konfigurasi = { baca: () => configuration.DEVICE_TOKEN_SECRET.length > 0 };
