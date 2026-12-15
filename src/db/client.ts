import { readFileSync } from "node:fs";

import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";

import { configuration } from "@/config";

import * as schema from "./schema";

/**
 * Opsi TLS.
 *
 * ⛔ Jangan dibiarkan tanpa opsi: bawaan postgres.js adalah `ssl: "prefer"`, yang
 * MENYAMBUNG tanpa memverifikasi sertifikat server. Untuk basis data terkelola
 * (Supabase) itu sama dengan tidak terlindung dari penyadapan. Kalau
 * `DATABASE_CA_CERT` diisi, sertifikat server diverifikasi terhadap CA resmi
 * penyedia — verifikasi hostname ikut aktif karena `rejectUnauthorized: true`.
 */
export function opsiKoneksi(): { max: number; ssl?: { ca: string; rejectUnauthorized: boolean } } {
  const jalurCa = configuration.DATABASE_CA_CERT;
  if (jalurCa === undefined) {
    return { max: 10 };
  }
  return { max: 10, ssl: { ca: readFileSync(jalurCa, "utf8"), rejectUnauthorized: true } };
}

export const queryClient = postgres(configuration.DATABASE_URL, opsiKoneksi());

export const db = drizzle(queryClient, { schema });

export type Database = typeof db;
