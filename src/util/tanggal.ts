/*
 * Bantu tanggal yang dipakai BERSAMA komponen server dan komponen klien.
 *
 * ⛔ Berkas ini TIDAK BOLEH diberi "use client".
 *
 * Fungsi tanggal yang tinggal di dalam komponen ber-"use client" hanya boleh
 * dipanggil dari peramban. Halaman admin /admin/proyek/[slug] adalah komponen
 * server dan memanggil tanggalKeStringJakarta() saat merender, sehingga
 * seluruh halaman gagal dengan "Application error: a server-side exception has
 * occurred". Selama fungsi ini berada di modul tanpa "use client", keduanya
 * bisa memakainya tanpa batasan itu.
 */

/**
 * Timestamp -> "YYYY-MM-DD" menurut zona kalender proyek (Asia/Jakarta).
 *
 * ⛔ Jangan memakai toISOString().slice(0, 10): nilai `T00:00+08:00` menjadi
 * pukul 16:00Z hari SEBELUMNYA, jadi tanggalnya meleset sehari.
 */
export function tanggalKeStringJakarta(waktu: Date) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(waktu);
}
