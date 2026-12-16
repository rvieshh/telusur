"use server";

import { redirect } from "next/navigation";

import { hapusSesi } from "@/admin/auth";

/** Keluar dari panel: sesi dihapus di basis data, cookie-nya dibuang. */
export async function keluarAction(): Promise<void> {
  await hapusSesi();
  redirect("/admin/login");
}
