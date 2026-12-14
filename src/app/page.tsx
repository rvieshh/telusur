import { HeroStage } from "@/components/hero/HeroStage";
import { ProductPrinciples } from "@/components/hero/ProductPrinciples";
import { ProjectExplorer } from "@/components/ProjectExplorer";
import { StatusSummary } from "@/components/StatusSummary";
import { buildHeroMap } from "@/geospatial/shapes";
import { formatBudgetShort } from "@/projects/format";
import { listProjects } from "@/projects/queries";

/**
 * Halaman ini selalu dirender ulang dari basis data, tidak dibekukan saat build.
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
            Rekap dari data yang sama dengan yang ada di peta, supaya tidak ada dua angka yang
            berbeda untuk hal yang sama.
          </SectionHeading>
          <StatusSummary projects={projects} />
        </div>
      </section>

      <section id="cara-kerja" className="site-section">
        <div className="layout">
          <SectionHeading title="Cara Telusur bekerja">
            Empat langkah, semuanya bisa diperiksa ulang oleh juri maupun warga.
          </SectionHeading>

          <ol className="mt-8 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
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

          {/*
            Bagian ini juga sasaran tautan "Pelajari metodologi" di bar
            pemberitahuan dan tautan "Metodologi" di navigasi, jadi keduanya
            menuju isi nyata — bukan tautan mati.
          */}
          <div id="metodologi" className="mt-6 grid gap-4 md:grid-cols-2">
            <article className="surface-panel p-5 md:p-6">
              <h3 className="text-[15px] font-semibold text-ink">Batas yang kami nyatakan terbuka</h3>
              <p className="mt-2 text-[14px] leading-relaxed">
                Bukti foto tidak membuktikan keaslian waktu dan tempat. Hash gambar hanya menandai
                berkas yang sama atau mirip, bukan memastikan siapa atau di mana foto itu diambil.
                Dua laporan dianggap cukup independen bila datang dari dua perangkat berbeda, dan
                itu heuristik, bukan bukti dua orang yang berbeda.
              </p>
              <p className="mt-3 text-[14px] leading-relaxed">
                Peta di halaman ini menampilkan {projects.length} proyek demo yang semuanya berada di
                Kota Denpasar dan kabupaten di sekitarnya. Bentuk kepulauan dipakai sebagai konteks
                geografis; tidak ada klaim
                bahwa Telusur sudah memantau proyek di seluruh Indonesia.
              </p>
            </article>
            <article className="surface-panel p-5 md:p-6">
              <h3 className="text-[15px] font-semibold text-ink">
                Riwayat yang tidak bisa diedit diam-diam
              </h3>
              <p className="mt-2 text-[14px] leading-relaxed">
                Setiap laporan dan setiap perubahan status dicatat dalam rantai hash berurutan.
                Mengubah satu entri lama akan memutus rantainya, dan halaman verifikasi akan
                menunjuk entri pertama yang tidak lagi cocok.
              </p>
              <p className="mt-3 text-[14px] leading-relaxed">
                Sebelum sebuah laporan dihitung, ia harus lolos syarat kelayakan. Laporan yang tidak
                lolos tetap tersimpan dan tetap bisa diperiksa, tetapi tidak mengubah angka publik.
                Status yang masih menunggu verifikasi ada {waitingCount} proyek saat ini.
              </p>
            </article>
          </div>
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

function Step({ number, title, body }: { number: string; title: string; body: string }) {
  return (
    <li className="surface-card p-5">
      <span className="text-[13px] font-semibold text-accent-text tabular-nums">{number}</span>
      <h3 className="mt-1 text-[15px] font-semibold text-ink">{title}</h3>
      <p className="mt-2 text-[14px] leading-relaxed">{body}</p>
    </li>
  );
}
