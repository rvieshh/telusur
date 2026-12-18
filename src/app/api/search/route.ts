import { NextResponse } from "next/server";

import { summarizeLocations } from "@/geospatial/locations";
import { categoryLabel, statusPresentation } from "@/projects/presentation";
import { listProjects, type ProjectListItem } from "@/projects/queries";

/**
 * Pencarian global.
 *
 * Dilakukan di server, bukan di browser, dan bukan lewat layanan pencarian
 * pihak ketiga. Alasannya sederhana: yang dicari hanyalah 18 proyek yang sudah
 * ada di basis data, dan data itu memang hanya boleh dibaca server — mengirim
 * salinan seluruh proyek ke browser supaya bisa dicari di sana berarti
 * menduplikasi data yang sudah ada.
 *
 * Pencocokan sengaja sederhana dan bisa dijelaskan: huruf kecil, cocok
 * sebagian, lalu diberi peringkat (persis → awalan → awal kata → di mana saja).
 * Pencarian kabur tidak dipakai karena untuk 18 baris ia hanya menambah
 * kemungkinan hasil yang membingungkan tanpa menambah ketepatan.
 */

export type SearchItemKind = "proyek" | "lokasi" | "navigasi";

export type SearchItem = {
  id: string;
  kind: SearchItemKind;
  title: string;
  subtitle: string;
  /** Label status untuk hasil proyek; kosong untuk lokasi dan navigasi. */
  statusLabel?: string;
  statusTone?: string;
  /** Tujuan untuk hasil navigasi. */
  href?: string;
  /** Tujuan untuk hasil lokasi: identitas stabil yang dipakai filter peta. */
  locationId?: string;
  /** Tujuan untuk hasil proyek: identitas proyek yang dipakai peta. */
  projectId?: string;
};

export type SearchGroup = { label: string; items: SearchItem[] };

/**
 * Tujuan navigasi yang benar-benar ada di aplikasi.
 *
 * "Lapor Proyek" tidak dicantumkan karena halamannya belum dibangun. Menaruh
 * tautan ke halaman yang belum ada berarti menyiapkan tautan mati, dan itu
 * sudah ditolak sejak awal.
 */
const NAVIGATION_TARGETS: { title: string; subtitle: string; href: string }[] = [
  { title: "Peta Proyek", subtitle: "Peta dan daftar proyek yang dipantau", href: "#peta" },
  { title: "Ringkasan Transparansi", subtitle: "Rekap status pemantauan", href: "#ringkasan" },
  { title: "Cara Kerja", subtitle: "Empat langkah Telusur", href: "#cara-kerja" },
  { title: "Metodologi", subtitle: "Batas bukti dan riwayat audit", href: "#metodologi" },
];

/** Bidang proyek yang ikut dicari, beserta nilainya untuk pencocokan. */
function searchableFields(project: ProjectListItem): string[] {
  return [
    project.name,
    project.kecamatan,
    project.desa,
    project.contractor,
    categoryLabel[project.category],
    statusPresentation[project.status].label,
  ];
}

/**
 * Peringkat kecocokan. Angka lebih kecil berarti lebih relevan.
 * `null` berarti tidak cocok sama sekali.
 */
function score(value: string, needle: string): number | null {
  const haystack = value.toLowerCase();
  const index = haystack.indexOf(needle);
  if (index === -1) {
    return null;
  }
  if (haystack === needle) {
    return 0;
  }
  if (index === 0) {
    return 1;
  }
  // Cocok di awal kata dianggap lebih relevan daripada cocok di tengah kata.
  return haystack[index - 1] === " " ? 2 : 3;
}

function bestScore(project: ProjectListItem, needle: string, wantsProject: boolean): number | null {
  let best: number | null = null;
  for (const field of searchableFields(project)) {
    const value = score(field, needle);
    if (value === null) {
      continue;
    }
    if (best === null || value < best) {
      best = value;
    }
  }
  /*
   * Nama proyek yang cocok diberi bobot lebih baik satu tingkat daripada
   * kecocokan di bidang lain, supaya mengetik "jalan" mendahulukan proyek yang
   * namanya memuat "Jalan" daripada proyek berkategori Jalan.
   */
  if (best !== null && wantsProject && score(project.name, needle) !== null && best > 0) {
    return best - 0.5;
  }
  return best;
}

function toSearchItem(project: ProjectListItem): SearchItem {
  const presentation = statusPresentation[project.status];
  return {
    id: project.id,
    kind: "proyek",
    title: project.name,
    subtitle: `${categoryLabel[project.category]} · ${project.desa}, ${project.kecamatan}`,
    statusLabel: presentation.label,
    statusTone: presentation.textClass,
    projectId: project.id,
    // Rute detail proyek yang sebenarnya. Tanpa ini, memilih hasil pencarian
    // hanya menggulir ke peta dan pengguna tidak pernah sampai ke proyeknya.
    href: `/proyek/${project.slug}`,
  };
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const query = (url.searchParams.get("q") ?? "").trim().toLowerCase();

  let projects: ProjectListItem[];
  try {
    projects = await listProjects();
  } catch {
    return NextResponse.json(
      { error: "Data proyek tidak bisa dibaca. Coba lagi sebentar lagi." },
      { status: 500 },
    );
  }

  const locations = summarizeLocations(projects);

  // Kueri kosong: yang ditampilkan bukan hasil pencarian, melainkan jalan pintas
  // yang memang berguna — tujuan navigasi dan proyek yang perlu perhatian.
  if (query.length === 0) {
    const navigation: SearchItem[] = NAVIGATION_TARGETS.map((target) => ({
      id: `nav:${target.href}`,
      kind: "navigasi",
      title: target.title,
      subtitle: target.subtitle,
      href: target.href,
    }));

    const attention = projects
      .filter((project) => project.status === "ANOMALI" || project.status === "WASPADA")
      .slice(0, 4)
      .map(toSearchItem);

    const groups: SearchGroup[] = [];
    if (attention.length > 0) {
      groups.push({ label: "Perlu perhatian", items: attention });
    }
    groups.push({ label: "Navigasi", items: navigation });

    return NextResponse.json({ groups, query: "" });
  }

  const rankedProjects = projects
    .map((project) => ({ project, value: bestScore(project, query, true) }))
    .filter((entry): entry is { project: ProjectListItem; value: number } => entry.value !== null)
    .sort((a, b) => a.value - b.value || a.project.name.localeCompare(b.project.name))
    .slice(0, 6)
    .map((entry) => toSearchItem(entry.project));

  const rankedLocations: SearchItem[] = locations
    .map((location) => ({ location, value: score(location.name, query) }))
    .filter((entry): entry is { location: (typeof locations)[number]; value: number } => entry.value !== null)
    .sort((a, b) => a.value - b.value)
    .slice(0, 4)
    .map((entry) => ({
      id: `loc:${entry.location.id}`,
      kind: "lokasi" as const,
      title: entry.location.name,
      subtitle: `${entry.location.province}, ${entry.location.country} · ${entry.location.projectCount} proyek dipantau`,
      locationId: entry.location.id,
    }));

  const rankedNavigation: SearchItem[] = NAVIGATION_TARGETS.map((target) => ({
    target,
    value: Math.min(score(target.title, query) ?? 99, score(target.subtitle, query) ?? 99),
  }))
    .filter((entry) => entry.value !== 99)
    .sort((a, b) => a.value - b.value)
    .map((entry) => ({
      id: `nav:${entry.target.href}`,
      kind: "navigasi" as const,
      title: entry.target.title,
      subtitle: entry.target.subtitle,
      href: entry.target.href,
    }));

  const groups: SearchGroup[] = [];
  if (rankedProjects.length > 0) {
    groups.push({ label: "Proyek", items: rankedProjects });
  }
  if (rankedLocations.length > 0) {
    groups.push({ label: "Lokasi", items: rankedLocations });
  }
  if (rankedNavigation.length > 0) {
    groups.push({ label: "Navigasi", items: rankedNavigation });
  }

  return NextResponse.json({ groups, query });
}
