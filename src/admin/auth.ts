import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { and, desc, eq, gt, sql } from "drizzle-orm";

import { db } from "@/db/client";
import { adminLoginAttempts, adminSessions, adminUsers } from "@/db/schema";

/**
 * Autentikasi administrator.
 *
 * Prinsipnya:
 *   - kata sandi hanya disimpan sebagai hash scrypt (bawaan Node, dirawat,
 *     tanpa dependensi baru) beserta garam dan parameternya;
 *   - yang disimpan untuk sesi adalah HASH token, bukan tokennya;
 *   - token sesi baru dibuat setiap login, jadi session fixation tidak berlaku;
 *   - otorisasi diperiksa di server pada setiap halaman, aksi, dan rute bukti —
 *     menyembunyikan tombol di sisi klien BUKAN otorisasi;
 *   - pesan kegagalan login selalu sama, jadi keberadaan akun tidak bocor.
 *
 * ⛔ Tidak ada pendaftaran publik. Akun dibuat lewat `npm run admin:buat`.
 */

export const NAMA_COOKIE_SESI = "telusur_admin";

/** Masa berlaku sesi. */
const MASA_SESI_JAM = 8;
/** Batas percobaan gagal per jendela waktu, untuk akun DAN untuk alamat IP. */
const BATAS_PERCOBAAN = 8;
const JENDELA_MENIT = 15;

const PARAM_SCRYPT = { N: 16_384, r: 8, p: 1, keylen: 64 } as const;

function scryptAsync(sandi: string, garam: Buffer): Promise<Buffer> {
  return new Promise((selesai, gagal) => {
    scrypt(sandi, garam, PARAM_SCRYPT.keylen, { N: PARAM_SCRYPT.N, r: PARAM_SCRYPT.r, p: PARAM_SCRYPT.p }, (galat, kunci) => {
      if (galat) {
        gagal(galat);
      } else {
        selesai(kunci);
      }
    });
  });
}

/** Format: scrypt$N$r$p$garam$kunci — parameter ikut disimpan supaya bisa dinaikkan nanti. */
export async function hashSandi(sandi: string): Promise<string> {
  const garam = randomBytes(16);
  const kunci = await scryptAsync(sandi, garam);
  return `scrypt$${PARAM_SCRYPT.N}$${PARAM_SCRYPT.r}$${PARAM_SCRYPT.p}$${garam.toString("hex")}$${kunci.toString("hex")}`;
}

export async function periksaSandi(sandi: string, tersimpan: string): Promise<boolean> {
  const bagian = tersimpan.split("$");
  if (bagian.length !== 6 || bagian[0] !== "scrypt") {
    return false;
  }
  const [, n, r, p, garamHex, kunciHex] = bagian;
  if (n === undefined || r === undefined || p === undefined || garamHex === undefined || kunciHex === undefined) {
    return false;
  }
  const kunciTersimpan = Buffer.from(kunciHex, "hex");
  const kunciUji = await new Promise<Buffer>((selesai, gagal) => {
    scrypt(
      sandi,
      Buffer.from(garamHex, "hex"),
      kunciTersimpan.length,
      { N: Number(n), r: Number(r), p: Number(p) },
      (galat, kunci) => (galat ? gagal(galat) : selesai(kunci)),
    );
  });
  // Perbandingan waktu-tetap: panjangnya sudah dipastikan sama.
  return kunciTersimpan.length === kunciUji.length && timingSafeEqual(kunciTersimpan, kunciUji);
}

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export type AdminAktif = { id: string; email: string };

export type SesiAktif = { admin: AdminAktif; csrfToken: string };

/** Membuat sesi baru. Token mentahnya hanya ada di cookie pemanggil. */
export async function buatSesi(adminId: string): Promise<{ token: string; csrfToken: string }> {
  const token = randomBytes(32).toString("hex");
  const csrfToken = randomBytes(24).toString("hex");
  const kedaluwarsa = new Date(Date.now() + MASA_SESI_JAM * 3_600_000);

  await db.insert(adminSessions).values({
    adminId,
    tokenHash: hashToken(token),
    csrfToken,
    expiresAt: kedaluwarsa,
  });

  return { token, csrfToken };
}

/** Membaca sesi dari cookie. Mengembalikan null kalau tidak ada atau kedaluwarsa. */
export async function ambilSesi(): Promise<SesiAktif | null> {
  const jar = await cookies();
  const token = jar.get(NAMA_COOKIE_SESI)?.value;
  if (token === undefined || token.length < 32) {
    return null;
  }

  const [baris] = await db
    .select({
      csrfToken: adminSessions.csrfToken,
      id: adminUsers.id,
      email: adminUsers.email,
    })
    .from(adminSessions)
    .innerJoin(adminUsers, eq(adminUsers.id, adminSessions.adminId))
    .where(and(eq(adminSessions.tokenHash, hashToken(token)), gt(adminSessions.expiresAt, new Date())))
    .limit(1);

  if (baris === undefined) {
    return null;
  }
  return { admin: { id: baris.id, email: baris.email }, csrfToken: baris.csrfToken };
}

/** Dipakai setiap halaman admin: mengalihkan ke halaman masuk bila belum ada sesi. */
export async function wajibAdmin(): Promise<SesiAktif> {
  const sesi = await ambilSesi();
  if (sesi === null) {
    redirect("/admin/login");
  }
  return sesi;
}

/** Dipakai setiap aksi tulis: melempar galat bila sesi tidak ada. */
export async function wajibAdminAksi(): Promise<SesiAktif> {
  const sesi = await ambilSesi();
  if (sesi === null) {
    throw new Error("Sesi administrator tidak berlaku. Masuk kembali.");
  }
  return sesi;
}

export async function hapusSesi(): Promise<void> {
  const jar = await cookies();
  const token = jar.get(NAMA_COOKIE_SESI)?.value;
  if (token !== undefined) {
    await db.delete(adminSessions).where(eq(adminSessions.tokenHash, hashToken(token)));
  }
  jar.delete(NAMA_COOKIE_SESI);
}

/**
 * CSRF: token dari formulir dibandingkan dengan token yang tersimpan di sesi.
 * Cookie sesi memakai SameSite=Lax, dan token ini menutup kasus permintaan
 * lintas situs yang masih mungkin terjadi.
 */
export function periksaCsrf(sesi: SesiAktif, tokenDariFormulir: FormDataEntryValue | null): boolean {
  return typeof tokenDariFormulir === "string" && tokenDariFormulir.length > 0 && tokenDariFormulir === sesi.csrfToken;
}

async function catatPercobaan(email: string, ip: string, berhasil: boolean): Promise<void> {
  await db.insert(adminLoginAttempts).values({ email, ipAddress: ip, berhasil });
}

async function terlaluBanyak(email: string, ip: string): Promise<boolean> {
  const batas = new Date(Date.now() - JENDELA_MENIT * 60_000);
  const [baris] = await db
    .select({ jumlah: sql<number>`count(*)::int` })
    .from(adminLoginAttempts)
    .where(
      and(
        eq(adminLoginAttempts.berhasil, false),
        gt(adminLoginAttempts.createdAt, batas),
        sql`(${adminLoginAttempts.email} = ${email} or ${adminLoginAttempts.ipAddress} = ${ip})`,
      ),
    );
  return (baris?.jumlah ?? 0) >= BATAS_PERCOBAAN;
}

export type HasilMasuk =
  | { ok: true; token: string; csrfToken: string }
  | { ok: false; pesan: string };

/** Pesan kegagalan yang selalu sama: tidak membocorkan apakah akunnya ada. */
const PESAN_GAGAL = "Email atau kata sandi tidak cocok.";
const PESAN_DIBATASI = `Terlalu banyak percobaan masuk. Coba lagi dalam ${JENDELA_MENIT} menit.`;

export async function masuk(email: string, sandi: string, ip: string): Promise<HasilMasuk> {
  const emailBersih = email.trim().toLowerCase();

  if (await terlaluBanyak(emailBersih, ip)) {
    return { ok: false, pesan: PESAN_DIBATASI };
  }

  const [admin] = await db
    .select({ id: adminUsers.id, passwordHash: adminUsers.passwordHash })
    .from(adminUsers)
    .where(eq(adminUsers.email, emailBersih))
    .limit(1);

  /*
   * Waktu pemeriksaan disamakan untuk akun yang ada dan yang tidak ada: hash
   * tiruan tetap dihitung supaya selisih waktu tidak memberi tahu apakah
   * emailnya terdaftar.
   */
  const hashUji =
    admin?.passwordHash ??
    (await hashSandi("sandi-yang-tidak-pernah-dipakai-untuk-akun-mana-pun"));
  const cocok = await periksaSandi(sandi, hashUji);

  if (admin === undefined || !cocok) {
    await catatPercobaan(emailBersih, ip, false);
    return { ok: false, pesan: PESAN_GAGAL };
  }

  await catatPercobaan(emailBersih, ip, true);
  await db.update(adminUsers).set({ lastLoginAt: new Date() }).where(eq(adminUsers.id, admin.id));
  // Sesi lama dibuang: login baru selalu memulai sesi baru (anti session fixation).
  await db.delete(adminSessions).where(eq(adminSessions.adminId, admin.id));

  const { token, csrfToken } = await buatSesi(admin.id);
  return { ok: true, token, csrfToken };
}

/** Membersihkan percobaan login lama; dipanggil dari CLI perawatan bila perlu. */
export async function bersihkanPercobaanLama(): Promise<number> {
  const batas = new Date(Date.now() - 24 * 3_600_000);
  const dihapus = await db
    .delete(adminLoginAttempts)
    .where(sql`${adminLoginAttempts.createdAt} < ${batas}`)
    .returning({ id: adminLoginAttempts.id });
  return dihapus.length;
}

/** Percobaan masuk terakhir, untuk ditampilkan di halaman masuk saat dibatasi. */
export async function percobaanTerakhir(email: string): Promise<{ createdAt: Date; berhasil: boolean }[]> {
  return db
    .select({ createdAt: adminLoginAttempts.createdAt, berhasil: adminLoginAttempts.berhasil })
    .from(adminLoginAttempts)
    .where(eq(adminLoginAttempts.email, email.trim().toLowerCase()))
    .orderBy(desc(adminLoginAttempts.createdAt))
    .limit(5);
}
