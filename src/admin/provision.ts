/**
 * Membuat atau mengganti kata sandi administrator.
 *
 *   npm run admin:buat            (kata sandi dibaca dari masukan standar)
 *   echo '...' | npm run admin:buat
 *
 * Kenapa lewat masukan standar dan bukan argumen: argumen perintah tercatat di
 * riwayat shell dan di jurnal systemd — pernah jadi temuan nyata di proyek ini.
 * Kata sandi juga TIDAK pernah dicetak ke layar oleh skrip ini.
 */
import { createInterface } from "node:readline";
import { db, queryClient } from "@/db/client";
import { adminUsers, adminSessions } from "@/db/schema";
import { eq } from "drizzle-orm";
import { hashSandi } from "@/admin/auth";

const PANJANG_MINIMUM = 12;

function tanya(pertanyaan: string, { rahasia = false }: { rahasia?: boolean } = {}): Promise<string> {
  const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: process.stdin.isTTY });
  return new Promise((selesai) => {
    if (rahasia && process.stdin.isTTY) {
      // Sembunyikan ketikan: minta readline tidak menggemakan masukan.
      const keluaran = (rl as unknown as { output: NodeJS.WriteStream }).output;
      const tulis = keluaran.write.bind(keluaran);
      (keluaran as unknown as { write: typeof tulis }).write = (potongan: string | Uint8Array) => {
        const teks = String(potongan);
        return teks.includes(pertanyaan) ? tulis(potongan) : true;
      };
    }
    rl.question(pertanyaan, (jawaban) => {
      rl.close();
      selesai(jawaban);
    });
  });
}

async function utama() {
  // Masukan standar dibaca SEKALI saja: kalau dibaca dua kali, pembacaan kedua
  // selalu kosong karena alirannya sudah habis.
  const dariStdin = process.stdin.isTTY ? [] : await bacaStdin();
  const emailArg = process.argv[2]?.trim().toLowerCase();
  const email = emailArg ?? dariStdin[0] ?? (process.stdin.isTTY ? await tanya("Email administrator: ") : undefined);

  if (email === undefined || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
    throw new Error("Email administrator tidak sah.");
  }

  const sandi = process.stdin.isTTY ? await tanya("Kata sandi baru: ", { rahasia: true }) : dariStdin[1];

  if (sandi === undefined || sandi.length < PANJANG_MINIMUM) {
    throw new Error(`Kata sandi minimal ${PANJANG_MINIMUM} karakter.`);
  }

  const hash = await hashSandi(sandi);
  const sekarang = new Date();

  const [ada] = await db.select({ id: adminUsers.id }).from(adminUsers).where(eq(adminUsers.email, email)).limit(1);

  if (ada === undefined) {
    const [baris] = await db
      .insert(adminUsers)
      .values({ email, passwordHash: hash, passwordChangedAt: sekarang })
      .returning({ id: adminUsers.id });
    console.log(`Administrator dibuat: ${email} (id ${baris?.id ?? "?"}).`);
  } else {
    await db
      .update(adminUsers)
      .set({ passwordHash: hash, passwordChangedAt: sekarang })
      .where(eq(adminUsers.id, ada.id));
    // Sesi lama diputus: mengganti kata sandi harus mengakhiri akses yang ada.
    await db.delete(adminSessions).where(eq(adminSessions.adminId, ada.id));
    console.log(`Kata sandi diperbarui untuk ${email}. Semua sesi lama dihentikan.`);
  }
  console.log("Kata sandi tidak pernah dicetak oleh skrip ini.");
}

/** Membaca seluruh masukan standar lalu memecahnya per baris. */
async function bacaStdin(): Promise<string[]> {
  const potongan: Buffer[] = [];
  for await (const bagian of process.stdin) {
    potongan.push(Buffer.from(bagian as Buffer));
  }
  const baris = Buffer.concat(potongan)
    .toString("utf8")
    .split("\n")
    .map((b) => b.trim())
    .filter((b) => b.length > 0);

  if (baris.length < 2) {
    throw new Error(
      "Masukan tidak lengkap. Kirim email dan kata sandi lewat masukan standar, misalnya:\n" +
        "  printf '%s\\n%s\\n' 'admin@contoh.id' 'kata-sandi-panjang' | npm run admin:buat",
    );
  }
  return baris;
}

utama()
  .then(async () => {
    await queryClient.end();
  })
  .catch(async (galat: unknown) => {
    // postgres.js menaruh kode dan pesan PostgreSQL di `cause`; tanpa itu yang
    // terlihat hanya nama kueri dan sebabnya jadi sulit dilacak.
    const sebab = (galat as { cause?: { message?: string; code?: string; detail?: string; hint?: string } })?.cause;
    const pesan = galat instanceof Error ? galat.message : String(galat);
    const rinci = [sebab?.code, sebab?.message, sebab?.detail, sebab?.hint].filter((b) => typeof b === "string" && b !== "").join(" | ");
    console.error("Gagal:", pesan);
    if (rinci !== "") {
      console.error("Sebab:", rinci);
    }
    await queryClient.end();
    process.exitCode = 1;
  });
