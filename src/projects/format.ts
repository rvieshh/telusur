const rupiahFull = new Intl.NumberFormat("id-ID", {
  style: "currency",
  currency: "IDR",
  maximumFractionDigits: 0,
});

const dateMedium = new Intl.DateTimeFormat("id-ID", {
  day: "numeric",
  month: "short",
  year: "numeric",
});

/** "Rp1.968.000.000" — dipakai saat angkanya harus bisa diperiksa digitnya. */
export function formatRupiah(value: number): string {
  return rupiahFull.format(value);
}

/** "Rp2,4 miliar" / "Rp980 juta" — dipakai di peta dan ringkasan, tempat ruang terbatas. */
export function formatBudgetShort(value: number): string {
  if (value >= 1_000_000_000) {
    return `Rp${(value / 1_000_000_000).toFixed(1).replace(".", ",")} miliar`;
  }
  return `Rp${Math.round(value / 1_000_000)} juta`;
}

/** "28,3%" dengan koma sebagai pemisah desimal, sesuai penulisan Indonesia. */
export function formatPercent(value: number | null): string {
  if (value === null) {
    return "belum ada";
  }
  return `${value.toFixed(1).replace(".", ",")}%`;
}

export function formatPercentPlain(value: number): string {
  return `${value}%`;
}

export function formatDateShort(value: Date): string {
  return dateMedium.format(value);
}

/**
 * Tanggal dan jam, dipakai di riwayat aktivitas: di sana urutan waktu adalah
 * informasi, jadi jamnya ikut ditampilkan.
 */
export function formatDateTime(value: Date): string {
  const tanggal = dateMedium.format(value);
  const jam = new Intl.DateTimeFormat("id-ID", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Jakarta",
  }).format(value);
  return `${tanggal}, ${jam}`;
}

/**
 * Selisih progress satuannya poin persentase, bukan persen. Menuliskannya
 * dengan tanda supaya arah selisihnya langsung terbaca.
 */
export function formatProgressPointDifference(value: number | null): string {
  if (value === null) {
    return "belum ada";
  }
  const sign = value > 0 ? "+" : value < 0 ? "−" : "";
  return `${sign}${Math.abs(value).toFixed(1).replace(".", ",")} poin`;
}
