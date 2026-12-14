import { HeroGeospatial } from "@/components/HeroGeospatial";
import { HeroParticles } from "@/components/HeroParticles";
import { ProjectExplorer } from "@/components/ProjectExplorer";
import { StatusSummary } from "@/components/StatusSummary";
import { buildHeroMap } from "@/geospatial/shapes";
import { formatBudgetShort } from "@/projects/format";
import { listProjects } from "@/projects/queries";

/**
 * Halaman ini selalu dirender ulang dari database, tidak dibekukan saat build.
 * Alasannya: status pemantauan berubah setiap ada laporan warga baru, dan angka
 * basi di halaman depan akan menyesatkan.
 */
export const dynamic = "force-dynamic";

export default async function HomePage() {
  const projects = await listProjects();

  const totalBudget = projects.reduce((sum, project) => sum + project.budgetAllocation, 0);
  const attentionCount = projects.filter(
    (project) => project.status === "ANOMALI" || project.status === "WASPADA",
  ).length;
  const waitingCount = projects.filter(
    (project) => project.status === "MENUNGGU_VERIFIKASI",
  ).length;

  /*
   * Bentuk kepulauan, jalur provinsi, dan koordinat penanda dihitung di server
   * (lihat src/geospatial/shapes.ts). Halaman ini hanya menerima hasil jadinya,
   * sehingga browser tidak perlu mengunduh data geografis mentah.
   */
  const heroMap = buildHeroMap(projects);

  return (
    <>
      <section className="hero">
        {/*
          Peta dan partikel berbagi satu lapisan di belakang teks. Peta sengaja
          tidak diletakkan di dalam kolom: ia memakai lebar penuh hero supaya
          tidak terlihat seperti gambar yang ditempel di sisi kanan.
        */}
        <div className="hero-visual">
          <HeroGeospatial map={heroMap} />
          <HeroParticles />
        </div>

        {/* Masker arah: menjaga judul terbaca tanpa menutup peta dengan kotak. */}
        <div className="hero-text-mask" aria-hidden="true" />

        <div className="shell">
          <div className="hero-inner">
            <div className="hero-copy">
              <p className="eyebrow">Transparansi pembangunan publik</p>

              <h1 className="hero-title">
                Pantau pembangunan.
                <br />
                Telusuri buktinya.
              </h1>

              <p className="hero-lede">
                Telusur menghubungkan data proyek publik dengan dokumentasi warga, membantu
                masyarakat memahami progres pembangunan dan menemukan indikasi ketidaksesuaian.
              </p>

              <div className="hero-actions">
                <a href="#peta" className="btn-primary">
                  Jelajahi peta
                  <ArrowIcon />
                </a>
                <a href="#cara-kerja" className="btn-secondary">
                  Cara Telusur bekerja
                </a>
              </div>

              {/* Statistik menyambung langsung dari CTA, dengan nilai dari basis data. */}
              <dl className="hero-stats">
                <div>
                  <dt>Proyek dipantau</dt>
                  <dd>{projects.length}</dd>
                </div>
                <div>
                  <dt>Total pagu</dt>
                  <dd>{formatBudgetShort(totalBudget)}</dd>
                </div>
                <div className="is-alert">
                  <dt>Perlu perhatian</dt>
                  <dd className="is-alert">{attentionCount}</dd>
                </div>
                <div>
                  <dt>Menunggu verifikasi</dt>
                  <dd>{waitingCount}</dd>
                </div>
              </dl>
            </div>
          </div>
        </div>
      </section>

      <section id="peta" className="border-b border-hairline py-12 md:py-16">
        <div className="shell">
          <div className="max-w-[72ch]">
            <h2 className="text-[26px] font-semibold tracking-[-0.01em] text-ink md:text-[32px]">
              Peta proyek yang dipantau
            </h2>
            <p className="mt-3 text-[15px] leading-relaxed">
              Warna penanda menunjukkan status pemantauan, bukan kesimpulan hukum. Klik satu
              proyek, atau pilih dari daftar di sebelahnya.
            </p>
          </div>

          <ProjectExplorer projects={projects} />
        </div>
      </section>

      <section id="ringkasan" className="border-b border-hairline py-12 md:py-16">
        <div className="shell">
          <div className="max-w-[72ch]">
            <h2 className="text-[26px] font-semibold tracking-[-0.01em] text-ink md:text-[32px]">
              Ringkasan pemantauan
            </h2>
            <p className="mt-3 text-[15px] leading-relaxed">
              Rekap dari data yang sama dengan yang ada di peta, supaya tidak ada dua angka yang
              berbeda untuk hal yang sama.
            </p>
          </div>

          <StatusSummary projects={projects} />
        </div>
      </section>

      <section id="cara-kerja" className="py-12 md:py-16">
        <div className="shell">
          <div className="max-w-[72ch]">
            <h2 className="text-[26px] font-semibold tracking-[-0.01em] text-ink md:text-[32px]">
              Cara Telusur bekerja
            </h2>
            <p className="mt-3 text-[15px] leading-relaxed">
              Empat langkah, semuanya bisa diperiksa ulang oleh juri maupun warga.
            </p>
          </div>

          <ol className="mt-8 grid gap-6 md:grid-cols-2 xl:grid-cols-4">
            <Step
              number="1"
              title="Warga mengirim bukti"
              body="Warga memilih proyek, memotret kondisi lapangan, mengisi perkiraan progress yang dilihat, dan memilih tampil dengan nama samaran atau anonim."
            />
            <Step
              number="2"
              title="Server memvalidasi"
              body="Ukuran dan jenis berkas diperiksa, metadata foto dibaca, jarak ke koordinat proyek dihitung, dan foto dicari duplikatnya memakai hash gambar."
            />
            <Step
              number="3"
              title="Hanya bukti layak dihitung"
              body="Progress warga adalah rata-rata berbobot dari laporan yang lolos syarat. Bobotnya dari kedekatan lokasi dan kebaruan bukti, bukan dari jumlah kiriman."
            />
            <Step
              number="4"
              title="Selisih diterjemahkan"
              body="Selisih di bawah 15 poin persentase dinilai wajar, 15 sampai 30 poin waspada, dan di atas 30 poin ditandai perlu verifikasi lebih lanjut."
            />
          </ol>

          <div className="mt-8 grid gap-4 rounded-panel border border-hairline bg-surface p-5 md:grid-cols-2 md:gap-8 md:p-6">
            <div>
              <h3 className="text-[15px] font-semibold text-ink">Batas yang kami nyatakan terbuka</h3>
              <p className="mt-2 text-[14px] leading-relaxed">
                Bukti foto tidak membuktikan keaslian waktu dan tempat. Hash gambar hanya menandai
                berkas yang sama atau mirip, bukan memastikan siapa atau di mana foto itu diambil.
                Dua laporan dianggap cukup independen bila datang dari dua perangkat berbeda, dan
                itu heuristik, bukan bukti dua orang yang berbeda.
              </p>
            </div>
            <div>
              <h3 className="text-[15px] font-semibold text-ink">Riwayat yang tidak bisa diedit diam-diam</h3>
              <p className="mt-2 text-[14px] leading-relaxed">
                Setiap laporan dan setiap perubahan status dicatat dalam rantai hash berurutan.
                Mengubah satu entri lama akan memutus rantainya, dan halaman verifikasi akan
                menunjuk entri pertama yang tidak lagi cocok.
              </p>
            </div>
          </div>
        </div>
      </section>
    </>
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

function Step({ number, title, body }: { number: string; title: string; body: string }) {
  return (
    <li className="rounded-panel border border-hairline p-5">
      <span className="text-[13px] font-semibold text-accent tabular-nums">{number}</span>
      <h3 className="mt-1 text-[15px] font-semibold text-ink">{title}</h3>
      <p className="mt-2 text-[14px] leading-relaxed">{body}</p>
    </li>
  );
}
