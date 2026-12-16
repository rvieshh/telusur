/**
 * Uji lapisan verifikasi Turnstile memakai KUNCI UJI RESMI Cloudflare.
 *
 *   node --import tsx scripts/uji-turnstile-lapis.ts
 *
 * Kunci uji di bawah ini memang dipublikasikan Cloudflare untuk pengujian dan
 * TIDAK melindungi apa pun. Yang diuji adalah KODE verifikasi kita: menerima yang
 * seharusnya diterima, menolak yang seharusnya ditolak, termasuk token terpakai.
 * ⛔ Kunci produksi tidak pernah disentuh dan tidak pernah dicetak.
 *
 * Catatan: top-level await gagal di jalur tsx+CJS proyek ini → dibungkus utama().
 */
import { verifikasiTurnstile } from "../src/reports/turnstile";

const KASUS = [
  { nama: "kunci uji SELALU LOLOS → token diterima", rahasia: "1x0000000000000000000000000000000AA", harap: true },
  { nama: "kunci uji SELALU GAGAL → token ditolak", rahasia: "2x0000000000000000000000000000000AA", harap: false },
  { nama: "kunci uji SUDAH TERPAKAI → token ditolak", rahasia: "3x0000000000000000000000000000000AA", harap: false },
];

async function utama(): Promise<void> {
  let lulus = 0;
  let gagal = 0;

  for (const kasus of KASUS) {
    process.env.TURNSTILE_SITE_KEY = "1x00000000000000000000AA";
    process.env.TURNSTILE_SECRET_KEY = kasus.rahasia;
    process.env.TURNSTILE_HOSTNAMES = "";
    process.env.TURNSTILE_ACTION = "";

    const hasil = await verifikasiTurnstile("token-uji-fase07-tidak-nyata", "160.187.211.30");
    const benar = hasil.ok === kasus.harap;
    if (benar) { lulus += 1; } else { gagal += 1; }
    const pesan = hasil.ok ? "diterima" : `ditolak (${hasil.pesan.slice(0, 56)}…)`;
    console.log(`  ${benar ? "✓" : "✗"} ${kasus.nama} — ${pesan}`);
  }

  process.env.TURNSTILE_SECRET_KEY = "1x0000000000000000000000000000000AA";
  const kosong = await verifikasiTurnstile(null, null);
  console.log(`  ${kosong.ok ? "✗" : "✓"} token kosong ditolak saat lapisan aktif`);
  if (kosong.ok) { gagal += 1; } else { lulus += 1; }

  process.env.TURNSTILE_SECRET_KEY = "";
  process.env.TURNSTILE_SITE_KEY = "";
  const tanpaKunci = await verifikasiTurnstile(null, null);
  console.log(`  ${tanpaKunci.ok ? "✓" : "✗"} tanpa kunci → lapisan tidak aktif (bukan izin palsu)`);
  if (tanpaKunci.ok) { lulus += 1; } else { gagal += 1; }

  console.log(`\nRingkasan: ${lulus} lulus, ${gagal} gagal`);
  if (gagal > 0) { process.exitCode = 1; }
}

utama().catch((galat: unknown) => {
  console.error("Gagal:", galat instanceof Error ? galat.message : galat);
  process.exitCode = 1;
});
