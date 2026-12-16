"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";

import { masuk, NAMA_COOKIE_SESI } from "@/admin/auth";

/**
 * Aksi masuk administrator.
 *
 * Semua pemeriksaan ada di server: aksi ini tidak menerima keputusan dari
 * peramban, hanya email dan kata sandi. Cookie sesi ditulis dengan HttpOnly
 * (tidak bisa dibaca skrip halaman), SameSite=Lax, dan `Secure` saat situsnya
 * sudah HTTPS.
 */
export async function masukAction(_sebelumnya: string | null, formData: FormData): Promise<string | null> {
  const email = String(formData.get("email") ?? "");
  const sandi = String(formData.get("sandi") ?? "");

  if (email.trim() === "" || sandi === "") {
    return "Email dan kata sandi wajib diisi.";
  }

  const kepala = await headers();
  const ip =
    kepala.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    kepala.get("x-real-ip") ??
    "tidak diketahui";

  const hasil = await masuk(email, sandi, ip);
  if (!hasil.ok) {
    return hasil.pesan;
  }

  const jar = await cookies();
  jar.set(NAMA_COOKIE_SESI, hasil.token, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    secure: process.env.NODE_ENV === "production" && (kepala.get("x-forwarded-proto") ?? "http") === "https",
    maxAge: 8 * 3600,
  });

  redirect("/admin");
}

/** Keluar: menghapus sesi di basis data DAN cookie-nya. */
export async function keluarAction(): Promise<void> {
  const { hapusSesi } = await import("@/admin/auth");
  await hapusSesi();
  redirect("/admin/login");
}
