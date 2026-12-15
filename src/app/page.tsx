import { HeroStage } from "@/components/hero/HeroStage";
import { ProductPrinciples } from "@/components/hero/ProductPrinciples";
import { ProjectExplorer } from "@/components/ProjectExplorer";
import { StatusSummary } from "@/components/StatusSummary";
import { TransparencyNotes, WorkflowShowcase } from "@/components/WorkflowShowcase";
import { buildHeroMap } from "@/geospatial/shapes";
import { formatBudgetShort } from "@/projects/format";
import { loadDemonstrationCase, listProjects } from "@/projects/queries";

/**
 * Halaman ini selalu dirender ulang dari basis data, tidak dibekukan saat build.
 * Alasannya: status pemantauan berubah setiap ada laporan warga baru, dan angka
 * basi di halaman depan akan menyesatkan.
 */
export const dynamic = "force-dynamic";

export default async function HomePage() {
  const projects = await listProjects();

  const kasus = await loadDemonstrationCase();

  const totalBudget = projects.reduce((sum, project) => sum + project.budgetAllocation, 0);
  const attentionCount = projects.filter(
    (project) => project.status === "ANOMALI" || project.status === "WASPADA",
  ).length;
  const waitingCount = projects.filter(
    (project) => project.status === "MENUNGGU_VERIFIKASI",
  ).length;

  /*
   * Bentuk kepulauan, jalur provinsi, dan koordinat penanda dihitung di server
   * (src/geospatial/shapes.ts). Halaman ini hanya menerima hasil jadinya,
   * sehingga browser tidak perlu mengunduh data geografis mentah.
   */
  const heroMap = buildHeroMap(projects);

  return (
    <>
      <section className="hero-stage">
        <div className="hero-stage-inner">
          {/*
            Peta dan simpul menempati seluruh hero; konten editorial duduk di
            atasnya dengan masker gradien. Tidak ada dua kolom terpisah dan
            tidak ada kotak pembatas di sekitar visualisasinya.
          */}
          <HeroStage map={heroMap} />

          <div className="layout hero-editorial">
            <h1 className="hero-title">
              Pantau pembangunan.
              <br />
              Telusuri buktinya.
            </h1>

            <p className="hero-lede">
              Hubungkan data proyek publik dengan bukti lapangan untuk memahami progres pembangunan
              dan menemukan indikasi ketidaksesuaian.
            </p>

            <div className="hero-actions">
              <a href="#peta" className="btn btn-primary">
                Jelajahi peta
                <ArrowIcon />
              </a>
              <a href="#cara-kerja" className="btn btn-secondary">
                Cara Telusur bekerja
              </a>
            </div>

            {/* Tiga angka dari basis data, sebaris di bawah CTA seperti referensi. */}
            <dl className="hero-metrics">
              <div>
                <dd className="hero-metric-value">{projects.length}</dd>
                <dt className="hero-metric-label">Proyek dipantau</dt>
              </div>
              <div>
                <dd className="hero-metric-value">{formatBudgetShort(totalBudget)}</dd>
                <dt className="hero-metric-label">Total pagu</dt>
              </div>
              <div>
                <dd className="hero-metric-value is-alert">{attentionCount}</dd>
                <dt className="hero-metric-label">Perlu perhatian</dt>
              </div>
            </dl>
          </div>

          {/*
            Deretan prinsip produk menggantikan deretan kategori yang dulu ada di
            sini. Kategorinya tetap tersedia di bilah filter bagian peta — di
            tempatnya memang berfungsi — bukan di halaman depan.
          */}
          <div className="layout hero-principles-wrap">
            <ProductPrinciples />
          </div>
        </div>
      </section>

      <section id="peta" className="site-section">
        <div className="layout">
          <SectionHeading title="Peta proyek yang dipantau">
            Cari, saring, lalu pilih proyek di peta atau di daftar. Keduanya menunjuk proyek yang
            sama, dan keterangan warna penandanya ada di bawah penjelajah.
          </SectionHeading>
          <ProjectExplorer projects={projects} />
        </div>
      </section>

      <section id="ringkasan" className="site-section">
        <div className="layout">
          <SectionHeading title="Ringkasan pemantauan">
            Lihat kondisi proyek publik dan selisih antara progres resmi dengan bukti lapangan.
          </SectionHeading>
          <StatusSummary projects={projects} />
        </div>
      </section>

      <section id="cara-kerja" className="site-section">
        <div className="layout">
          <SectionHeading title="Dari bukti lapangan menjadi informasi publik.">
            Setiap laporan melewati proses yang terukur, transparan, dan dapat diperiksa kembali.
          </SectionHeading>

          <WorkflowShowcase kasus={kasus} />

          {/*
            Pengungkapan batasan dan riwayat. `id="metodologi"` ada di sini
            karena bagian ini yang menjadi sasaran tautan "Metodologi" di
            navigasi dan "Pelajari metodologi" di bar pemberitahuan.
          */}
          <TransparencyNotes waitingCount={waitingCount} />
        </div>
      </section>
    </>
  );
}

function SectionHeading({ title, children }: { title: string; children: string }) {
  return (
    /* Rata kiri mengikuti kolom hero. Sebelumnya blok ini dipusatkan pada
       lebar 1180px, sehingga pada layar lebar judulnya terlihat melayang di
       tengah dan tidak sejajar dengan apa pun di atasnya. */
    <div>
      <h2 className="text-[26px] font-bold tracking-[-0.02em] text-ink md:text-[32px]">{title}</h2>
      <p className="mt-3 max-w-[68ch] text-[15px] leading-relaxed">{children}</p>
    </div>
  );
}

function ArrowIcon() {
  return (
    <svg viewBox="0 0 20 20" className="btn-arrow h-4 w-4" aria-hidden="true">
      <path
        d="M4 10h11M10.5 5.5 15 10l-4.5 4.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

