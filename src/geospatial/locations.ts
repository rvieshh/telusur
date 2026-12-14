import type { ProjectListItem } from "@/projects/queries";

/**
 * Daftar lokasi yang dipantau.
 *
 * Kenapa ada berkas ini, padahal tabel `projects` sudah punya `kecamatan`:
 *
 *  - `kecamatan` adalah kecamatan (bagian kota), bukan kota. Filter kecamatan
 *    sudah ada di antarmuka, tetapi satu kota berisi enam kecamatan, jadi
 *    kecamatan tidak bisa dipakai sebagai nama lokasi di peta hero.
 *  - Tabel proyek tidak menyimpan kota maupun provinsi. Menambah kolom berarti
 *    mengubah skema basis data, dan itu di luar izin tugas ini.
 *
 * Karena itu lokasi dinyatakan sebagai daftar kecil di sini: satu baris per
 * kota yang dipantau, lengkap dengan provinsi dan negaranya. Proyek TIDAK
 * dihubungkan lewat pencocokan nama — pencocokan nama itu rapuh (satu huruf
 * beda, proyeknya lepas dari lokasinya). Proyek dihubungkan lewat jarak
 * geografis: proyek masuk ke lokasi terdekat yang radiusnya memuatnya.
 *
 * Akibatnya menambah kota baru tidak perlu menyentuh kode mana pun selain
 * berkas ini: tambahkan satu baris dengan koordinat pusat kotanya, dan seluruh
 * proyek di sekitarnya langsung terkelompok ke sana — di hero maupun di filter.
 */
export type MonitoredLocation = {
  /** Identitas stabil. Dipakai di filter dan URL, jadi tidak pernah berubah. */
  id: string;
  /** Nama yang dibaca manusia. */
  name: string;
  province: string;
  country: string;
  /** Pusat kota. Ini pula titik yang digambar sebagai penanda di peta hero. */
  latitude: number;
  longitude: number;
  /** Radius pengelompokan. Harus lebih besar dari sebaran proyek di kota itu. */
  radiusKm: number;
};

export const monitoredLocations: MonitoredLocation[] = [
  {
    id: "kota-semarang",
    name: "Kota Semarang",
    province: "Jawa Tengah",
    country: "Indonesia",
    latitude: -6.9667,
    longitude: 110.4167,
    // Seluruh data demo berada dalam radius sekitar 5 km dari pusat kota.
    radiusKm: 30,
  },
];

/** Status yang dihitung sebagai "perlu perhatian", sama seperti di mesin pantau. */
const ATTENTION_STATUSES: ProjectListItem["status"][] = ["ANOMALI", "WASPADA"];

/** Jarak lingkaran besar antara dua koordinat, dalam kilometer. */
function distanceKm(
  fromLatitude: number,
  fromLongitude: number,
  toLatitude: number,
  toLongitude: number,
): number {
  const earthRadiusKm = 6371;
  const toRadians = (degrees: number) => (degrees * Math.PI) / 180;
  const deltaLatitude = toRadians(toLatitude - fromLatitude);
  const deltaLongitude = toRadians(toLongitude - fromLongitude);
  const a =
    Math.sin(deltaLatitude / 2) ** 2 +
    Math.cos(toRadians(fromLatitude)) *
      Math.cos(toRadians(toLatitude)) *
      Math.sin(deltaLongitude / 2) ** 2;
  return 2 * earthRadiusKm * Math.asin(Math.min(1, Math.sqrt(a)));
}

/**
 * Lokasi yang memuat satu proyek, atau null bila proyeknya di luar semua radius.
 *
 * Diambil yang TERDEKAT, bukan yang pertama cocok, supaya dua lokasi yang
 * radiusnya bertumpang tindih tidak menghasilkan pengelompokan yang bergantung
 * pada urutan penulisan daftar di atas.
 */
export function locationForProject(project: {
  latitude: number;
  longitude: number;
}): MonitoredLocation | null {
  let nearest: MonitoredLocation | null = null;
  let nearestDistance = Number.POSITIVE_INFINITY;

  for (const location of monitoredLocations) {
    const distance = distanceKm(
      location.latitude,
      location.longitude,
      project.latitude,
      project.longitude,
    );
    if (distance <= location.radiusKm && distance < nearestDistance) {
      nearest = location;
      nearestDistance = distance;
    }
  }

  return nearest;
}

/** Ringkasan angka satu lokasi. Semuanya dihitung dari data proyek. */
export type LocationSummary = {
  id: string;
  name: string;
  province: string;
  country: string;
  /** Dipakai untuk memeriksa di dalam pengujian bahwa angkanya turunan. */
  latitude: number;
  longitude: number;
  projectCount: number;
  attentionCount: number;
  totalBudget: number;
};

/**
 * Menghitung ringkasan setiap lokasi yang benar-benar punya proyek.
 *
 * Lokasi tanpa proyek tidak ikut: peta hero hanya menandai tempat yang datanya
 * ada, bukan seluruh daftar lokasi yang mungkin kelak dipantau.
 */
export function summarizeLocations(projects: ProjectListItem[]): LocationSummary[] {
  const summaries = new Map<string, LocationSummary>();

  for (const project of projects) {
    const location = locationForProject(project);
    if (location === null) {
      continue;
    }

    const existing = summaries.get(location.id);
    if (existing === undefined) {
      summaries.set(location.id, {
        id: location.id,
        name: location.name,
        province: location.province,
        country: location.country,
        latitude: location.latitude,
        longitude: location.longitude,
        projectCount: 1,
        attentionCount: ATTENTION_STATUSES.includes(project.status) ? 1 : 0,
        totalBudget: project.budgetAllocation,
      });
      continue;
    }

    existing.projectCount += 1;
    existing.attentionCount += ATTENTION_STATUSES.includes(project.status) ? 1 : 0;
    existing.totalBudget += project.budgetAllocation;
  }

  return [...summaries.values()].sort((a, b) => b.projectCount - a.projectCount);
}
