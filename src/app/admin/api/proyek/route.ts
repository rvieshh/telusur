import { NextResponse } from "next/server";

import {
  arsipProyekAction,
  buatProyekAction,
  perbaruiProgresAction,
  suntingProyekAction,
} from "@/app/admin/(panel)/proyek/actions";

/**
 * POST konvensional untuk semua mutasi proyek dari panel admin.
 *
 * Kenapa bukan Server Action: jalur Server Action dari peramban terbukti rapuh
 * di pemasangan ini — klien mengirim id aksi yang ditolak server
 * ("The Server Reference ID did not match the expected format"), sementara POST
 * formulir biasa ke rute ini BERHASIL. Karena itu mutasi dipindahkan ke rute
 * biasa: satu jalur, mudah diperiksa, dan bekerja dengan maupun tanpa
 * JavaScript.
 *
 * ⛔ Keamanannya tidak dikurangi sama sekali. Fungsi yang dipanggil di bawah ini
 * tetap: memeriksa sesi administrator (`wajibAdminAksi`), memeriksa token CSRF
 * sesi itu, memvalidasi seluruh masukan, menyimpan dalam satu transaksi, dan
 * mencatat peristiwa audit. Rute ini hanya pintu masuk, bukan pengganti
 * pemeriksaan.
 */
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return NextResponse.redirect(new URL("/admin/proyek?pesan=Format+kiriman+tidak+dikenali.", request.url), 303);
  }

  const aksi = String(form.get("aksi") ?? "");

  switch (aksi) {
    case "buat":
      await buatProyekAction(form);
      break;
    case "sunting":
      await suntingProyekAction(form);
      break;
    case "arsipkan":
    case "pulihkan":
      await arsipProyekAction(form);
      break;
    case "progres":
      await perbaruiProgresAction(form);
      break;
    default:
      return NextResponse.redirect(new URL("/admin/proyek?pesan=Tindakan+tidak+dikenali.", request.url), 303);
  }

  // Fungsi di atas selalu mengakhiri dirinya dengan `redirect()`, yang melempar
  // galat khusus Next. Baris ini hanya jaring pengaman kalau suatu saat tidak.
  return NextResponse.redirect(new URL("/admin/proyek", request.url), 303);
}
