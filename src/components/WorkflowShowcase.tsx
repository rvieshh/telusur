"use client";

import { useState } from "react";
import type { ReactNode } from "react";

import { classifyEvidence, locationWeight, recencyWeight } from "@/engine/evidence";
import { calculateCommunityProgress } from "@/engine/progress";
import { evidenceThresholds, evidenceWeights, monitoringThresholds } from "@/engine/thresholds";
import { formatPercent, formatProgressPointDifference } from "@/projects/format";
import { statusPresentation } from "@/projects/presentation";
import type { ProjectListItem } from "@/projects/queries";

/**
 * "Dari bukti lapangan menjadi informasi publik."
 *
 * Ini penjelasan produk, bukan alur kerja baru: angka di tahap 03 dihitung
 * memakai fungsi mesin yang sama dengan yang dipakai produksi (bobot lokasi,
 * bobot kebaruan, rata-rata berbobot), dan tahap 04 memakai proyek nyata dari
 * data demo beserta penjelasan yang dihasilkan mesin. Yang bersifat contoh
 * ditandai sebagai contoh.
 */

type StageId = "kirim" | "validasi" | "estimasi" | "selisih";

type Stage = {
  id: StageId;
  nomor: string;
  label: string;
  /** Satu kalimat untuk kolom penjelasan. */
  ringkas: string;
  /** Keterangan lebih panjang: aturan atau batas yang berlaku di tahap ini. */
  detail: string;
};

const STAGES: Stage[] = [
  {
    id: "kirim",
    nomor: "01",
    label: "Pengiriman bukti",
    ringkas: "Warga memilih proyek, memotret kondisi lapangan, dan mengisi perkiraan progres yang dilihatnya.",
    detail: "Laporan boleh dikirim dengan nama samaran atau anonim. Yang tercatat untuk perhitungan adalah kode perangkat yang di-hash, bukan identitas pengirimnya.",
  },
  {
    id: "validasi",
    nomor: "02",
    label: "Validasi laporan",
    ringkas: "Server memeriksa kelengkapan bukti sebelum laporan boleh ikut dihitung.",
    detail: "Pemeriksaan ini menentukan kelayakan hitung, bukan membuktikan keaslian foto. Bukti yang tidak lolos tetap tersimpan dan tetap bisa diperiksa, hanya tidak mengubah angka publik.",
  },
  {
    id: "estimasi",
    nomor: "03",
    label: "Estimasi progres",
    ringkas: "Laporan yang lolos digabung menjadi satu estimasi berbobot.",
    detail: "Bobotnya dari kedekatan lokasi dan kebaruan bukti, jadi estimasi tidak ditentukan oleh jumlah kiriman. Laporan dari perangkat yang sama tidak dihitung sebagai dua pengamatan yang berbeda.",
  },
  {
    id: "selisih",
    nomor: "04",
    label: "Analisis selisih",
    ringkas: "Estimasi warga dibandingkan dengan progres resmi, lalu diterjemahkan menjadi status.",
    detail: "Ambang batasnya 15 dan 30 poin persentase. Status ini indikasi pemantauan yang perlu diverifikasi lebih lanjut, bukan kesimpulan hukum.",
  },
];

/**
 * Contoh laporan untuk tahap 03.
 *
 * Angkanya sengaja dipilih supaya tiga rentang bobot lokasi terpakai semuanya,
 * dan bobotnya dihitung memakai fungsi mesin yang asli. Umur laporan dihitung
 * dari satu titik acuan tetap supaya hasilnya sama setiap kali halaman dibuka
 * (nilai yang berubah-ubah per milidetik akan membuat hasil render server dan
 * render pertama di peramban berbeda).
 */
const ACUAN_CONTOH = new Date("2026-12-14T00:00:00Z");

const CONTOH_LAPORAN = [
  { perangkat: "Perangkat A", jarakMeter: 120, umurHari: 9, klaim: 30 },
  { perangkat: "Perangkat B", jarakMeter: 340, umurHari: 45, klaim: 45 },
  { perangkat: "Perangkat C", jarakMeter: 1200, umurHari: 200, klaim: 20 },
];

function hariKeTanggal(hari: number): Date {
  return new Date(ACUAN_CONTOH.getTime() - hari * 86_400_000);
}

/** Contoh laporan beserta bobotnya, dihitung dengan fungsi mesin yang asli. */
function contohTerbobot() {
  const baris = CONTOH_LAPORAN.map((laporan) => ({
    ...laporan,
    bobotLokasi: locationWeight(laporan.jarakMeter),
    bobotKebaruan: recencyWeight(hariKeTanggal(laporan.umurHari), ACUAN_CONTOH),
  }));
  const berbobot = baris.map((b) => ({
    ...b,
    bobot: Math.round(b.bobotLokasi * b.bobotKebaruan * 1000) / 1000,
  }));
  const hasil = calculateCommunityProgress(
    berbobot.map((b) => ({
      claimedProgress: b.klaim,
      weight: b.bobot,
      deviceTokenHash: b.perangkat,
    })),
  );
  return { baris: berbobot, hasil };
}

/** Proyek nyata dengan selisih terjauh, dipakai sebagai contoh di tahap 04. */
function contohSelisih(projects: ProjectListItem[]): ProjectListItem | null {
  const berselisih = projects.filter((project) => project.progressGap !== null);
  if (berselisih.length === 0) {
    return null;
  }
  return [...berselisih].sort(
    (left, right) => Math.abs(right.progressGap ?? 0) - Math.abs(left.progressGap ?? 0),
  )[0] as ProjectListItem;
}


export function WorkflowShowcase({ projects }: { projects: ProjectListItem[] }) {
  const [aktif, setAktif] = useState(0);
  const stages = STAGES;
  const tahap = stages[aktif] as Stage;
  const { baris, hasil } = contohTerbobot();
  const selisih = contohSelisih(projects);

  /**
   * Papan tombol untuk deret tahap: kiri/kanan berpindah dan langsung memilih,
   * Home/End ke ujung. Perpindahan pilihan sekaligus fokus supaya pengguna
   * papan tombol tidak perlu menekan Enter terpisah.
   */
  function pindah(event: React.KeyboardEvent<HTMLDivElement>) {
    const kunci = event.key;
    let tujuan: number | null = null;
    if (kunci === "ArrowRight" || kunci === "ArrowDown") {
      tujuan = (aktif + 1) % stages.length;
    } else if (kunci === "ArrowLeft" || kunci === "ArrowUp") {
      tujuan = (aktif - 1 + stages.length) % stages.length;
    } else if (kunci === "Home") {
      tujuan = 0;
    } else if (kunci === "End") {
      tujuan = stages.length - 1;
    }
    if (tujuan === null) {
      return;
    }
    event.preventDefault();
    setAktif(tujuan);
    document.getElementById(`tahap-${stages[tujuan]?.id}`)?.focus();
  }

  return (
    <div className="flow">
      <div
        className="flow-steps"
        role="tablist"
        aria-label="Empat tahap pengolahan bukti"
        onKeyDown={pindah}
      >
        {stages.map((stage, index) => (
          <button
            key={stage.id}
            type="button"
            role="tab"
            id={`tahap-${stage.id}`}
            aria-controls={`panel-${stage.id}`}
            aria-selected={index === aktif}
            tabIndex={index === aktif ? 0 : -1}
            className="flow-step"
            data-aktif={index === aktif ? "true" : "false"}
            onClick={() => setAktif(index)}
          >
            <span className="flow-step-rail" aria-hidden="true" />
            <span className="flow-step-head">
              <span className="flow-step-number">{stage.nomor}</span>
              <StageIcon id={stage.id} />
            </span>
            <span className="flow-step-label">{stage.label}</span>
          </button>
        ))}
      </div>

      <div className="flow-body">
        {/*
          Kunci pada id tahap membuat React mengganti isi panel, bukan menumpuk
          dua panel sekaligus. Jadi pergantian cepat tidak pernah menyisakan
          isi tahap sebelumnya, dan animasinya selalu mulai dari awal.
        */}
        <div className="flow-demo" key={tahap.id}>
          <div
            role="tabpanel"
            id={`panel-${tahap.id}`}
            aria-labelledby={`tahap-${tahap.id}`}
            className="flow-panel"
          >
            {tahap.id === "kirim" ? <TahapKirim project={selisih} /> : null}
            {tahap.id === "validasi" ? <TahapValidasi /> : null}
            {tahap.id === "estimasi" ? <TahapEstimasi baris={baris} hasil={hasil} /> : null}
            {tahap.id === "selisih" ? <TahapSelisih project={selisih} /> : null}
          </div>
        </div>

        <aside className="flow-note">
          <h3 className="flow-note-title">{tahap.label}</h3>
          <p className="flow-note-body">{tahap.ringkas}</p>
          <p className="flow-note-detail">{tahap.detail}</p>
        </aside>
      </div>
    </div>
  );
}


/** Tahap 01 — bagaimana warga mengirim bukti. */
function TahapKirim({ project }: { project: ProjectListItem | null }) {
  const baris = [
    { label: "Proyek", nilai: project?.name ?? "Proyek contoh", utama: true },
    { label: "Estimasi progres yang dilihat", nilai: "45% dari pekerjaan" },
    { label: "Waktu pengambilan", nilai: "9 hari lalu" },
    { label: "Jarak ke titik proyek", nilai: "120 m" },
    { label: "Tampil sebagai", nilai: "Anonim" },
  ];

  return (
    <div className="flow-stack">
      <div className="flow-card">
        <div className="flow-card-head">
          <span className="flow-card-kicker">Laporan warga</span>
          <span className="flow-chip">Anonim</span>
        </div>
        <dl className="flow-facts">
          {baris.map((item) => (
            <div key={item.label} className="flow-fact">
              <dt>{item.label}</dt>
              <dd data-utama={item.utama === true ? "true" : undefined}>{item.nilai}</dd>
            </div>
          ))}
        </dl>
        <p className="flow-fact-note">
          Identitas pengirim tidak pernah masuk ke perhitungan: yang dihitung adalah kode perangkat
          yang sudah di-hash.
        </p>
      </div>

      <p className="flow-caption">
        Contoh alur pengiriman. Nilai di kartu ini ilustrasi, bukan data pemantauan, dan halaman ini
        tidak memuat formulir — tidak ada laporan yang benar-benar terkirim dari sini.
      </p>
    </div>
  );
}

/** Tahap 02 — pemeriksaan yang benar-benar dijalankan server. */
function TahapValidasi() {
  // Klasifikasi memakai fungsi mesin yang sama dengan produksi, bukan tiruan.
  const contoh = classifyEvidence({
    hasPhoto: true,
    distanceMeters: 120,
    takenAt: new Date("2026-12-05T04:10:00Z"),
    isDuplicate: false,
  });
  const contohGagal = classifyEvidence({
    hasPhoto: true,
    distanceMeters: 120,
    takenAt: null,
    isDuplicate: false,
  });

  const pemeriksaan = [
    {
      bagian: "Berkas foto",
      kriteria: "Wajib ada",
      hasil: "Ada",
      lolos: true,
    },
    {
      bagian: "Jarak ke titik proyek",
      kriteria: `≤ ${monitoringThresholds.eligibleRadiusMeters.toLocaleString("id-ID")} m`,
      hasil: "120 m",
      lolos: true,
    },
    {
      bagian: "Waktu pengambilan",
      kriteria: "Wajib terbaca dari berkas",
      hasil: "Terbaca",
      lolos: true,
    },
    {
      bagian: "Duplikat gambar",
      kriteria: `Jarak hash ≤ ${evidenceThresholds.duplicateHammingDistance} bit`,
      hasil: "Tidak duplikat",
      lolos: true,
    },
  ];

  return (
    <div className="flow-stack">
      <ul className="flow-checks">
        {pemeriksaan.map((baris) => (
          <li key={baris.bagian} className="flow-check" data-lolos={baris.lolos ? "true" : "false"}>
            <CheckIcon lolos={baris.lolos} />
            <span className="flow-check-name">{baris.bagian}</span>
            <span className="flow-check-criteria">{baris.kriteria}</span>
            <span className="flow-check-result">{baris.hasil}</span>
          </li>
        ))}
      </ul>

      <div className="flow-verdicts">
        <p className="flow-verdict">
          Hasil untuk contoh ini: <strong>LAYAK</strong> — laporan ikut dihitung.
        </p>
        <p className="flow-verdict" data-gagal="true">
          Contoh lain: laporan tanpa waktu pengambilan menjadi <strong>PERLU_TINJAUAN</strong> —
          tersimpan dan bisa diperiksa, tetapi tidak ikut menghitung.
        </p>
      </div>

      <p className="flow-caption">
        Pemeriksaan ini menentukan kelayakan hitung, bukan membuktikan keaslian foto. Metadata bisa
        hilang atau disalin, dan jarak hash hanya menandai gambar yang sama atau mirip.
      </p>
    </div>
  );
}

/** Tahap 03 — bagaimana laporan yang lolos menjadi satu estimasi berbobot. */
function TahapEstimasi({
  baris,
  hasil,
}: {
  baris: {
    perangkat: string;
    jarakMeter: number;
    umurHari: number;
    klaim: number;
    bobotLokasi: number;
    bobotKebaruan: number;
    bobot: number;
  }[];
  hasil: { weightedAverage: number | null; eligibleReportCount: number; eligibleDeviceCount: number };
}) {
  return (
    <div className="flow-stack">
      <table className="flow-table">
        <thead>
          <tr>
            <th scope="col">Laporan</th>
            <th scope="col">Lokasi</th>
            <th scope="col">Kebaruan</th>
            <th scope="col">Bobot</th>
            <th scope="col">Klaim</th>
          </tr>
        </thead>
        <tbody>
          {baris.map((laporan) => (
            <tr key={laporan.perangkat}>
              <th scope="row">
                <span className="flow-table-name">{laporan.perangkat}</span>
                <span className="flow-table-meta">
                  {laporan.jarakMeter} m &middot; {laporan.umurHari} hari
                </span>
              </th>
              <td>{laporan.bobotLokasi.toFixed(2).replace(".", ",")}</td>
              <td>{laporan.bobotKebaruan.toFixed(2).replace(".", ",")}</td>
              <td data-tebal="true">{laporan.bobot.toFixed(3).replace(".", ",")}</td>
              <td>{laporan.klaim}%</td>
            </tr>
          ))}
        </tbody>
      </table>

      <div className="flow-result">
        <span className="flow-result-label">Estimasi berbobot</span>
        <span className="flow-result-value">
          {hasil.weightedAverage === null ? "—" : `${hasil.weightedAverage.toFixed(1).replace(".", ",")}%`}
        </span>
        <span className="flow-result-note">
          dari {hasil.eligibleReportCount} laporan layak pada {hasil.eligibleDeviceCount} perangkat
        </span>
      </div>

      <p className="flow-caption">
        Data ilustrasi; bobot dihitung memakai rumus yang sama dengan produksi (lokasi × kebaruan).
        Angka akhirnya rata-rata berbobot, bukan rata-rata biasa — jadi jumlah kiriman tidak
        menentukan nilainya.
      </p>
    </div>
  );
}

/** Tahap 04 — perbandingan progres resmi dan estimasi warga. */
function TahapSelisih({ project }: { project: ProjectListItem | null }) {
  if (project === null) {
    return <p className="flow-caption">Belum ada proyek dengan selisih yang bisa ditampilkan.</p>;
  }
  const presentation = statusPresentation[project.status];
  const resmi = project.officialProgress;
  const warga = project.communityProgress;

  return (
    <div className="flow-stack">
      <div className="flow-card">
        <div className="flow-card-head">
          <span className="flow-card-kicker">{project.name}</span>
          <span className={`flow-status ${presentation.textClass}`}>{presentation.label}</span>
        </div>

        <div className="flow-compare">
          <span className="flow-compare-bar">
            <span className="flow-compare-head">
              <span className="gap-bar-label">Progres resmi</span>
              <span className="gap-bar-value">{resmi}%</span>
            </span>
            <span className="gap-bar-track">
              <span className="gap-bar-fill gap-bar-fill-resmi" style={{ width: `${resmi}%` }} />
            </span>
          </span>
          <span className="flow-compare-bar">
            <span className="flow-compare-head">
              <span className="gap-bar-label">Estimasi warga</span>
              <span className="gap-bar-value">
                {warga === null ? "belum ada" : formatPercent(warga)}
              </span>
            </span>
            <span className="gap-bar-track">
              <span
                className="gap-bar-fill gap-bar-fill-warga"
                style={{ width: `${warga === null ? 0 : Math.min(100, Math.max(0, warga))}%` }}
              />
            </span>
          </span>
        </div>

        <p className="flow-gap">
          Selisih <strong className={presentation.textClass}>{formatProgressPointDifference(project.progressGap)}</strong>{" "}
          dari {project.eligibleReportCount} laporan layak pada {project.eligibleDeviceCount} perangkat.
        </p>
      </div>

      <p className="flow-caption">{project.explanation}</p>
      <p className="flow-caption">
        Status adalah indikasi pemantauan yang perlu diverifikasi lebih lanjut, bukan bukti
        kecurangan, penyimpangan, atau pelanggaran hukum. Proyek contoh diambil dari data demo.
      </p>
    </div>
  );
}


/**
 * "Transparansi sejak awal."
 *
 * Dua kolom editorial tanpa kartu. Seluruh pengungkapan dari versi sebelumnya
 * tetap ada di sini — batas metadata, batas hash gambar, batas heuristik
 * perangkat, cakupan data demo, syarat kelayakan, perlakuan laporan yang tidak
 * lolos, dan sifat rantai hash. Yang berubah hanya bentuk penyajiannya.
 */
export function TransparencyNotes({ waitingCount }: { waitingCount: number }) {
  return (
    <div className="notes">
      <h3 className="notes-title">Transparansi sejak awal.</h3>
      <p className="notes-lede">
        Yang bisa dan tidak bisa disimpulkan dari bukti warga, ditulis terbuka sebelum ditanya.
      </p>

      <div className="notes-columns" id="metodologi">
        <section className="notes-column" aria-labelledby="batasan-judul">
          <h4 className="notes-column-title" id="batasan-judul">
            <LimitsIcon />
            Batasan yang terbuka
          </h4>
          <ul className="notes-list">
            <li>
              <strong>Metadata foto.</strong> Waktu dan tempat bisa hilang atau disalin, jadi
              metadata bukan bukti keaslian.
            </li>
            <li>
              <strong>Hash gambar.</strong> Hanya menandai berkas yang sama atau mirip; ia tidak
              memastikan siapa yang memotret atau di mana.
            </li>
            <li>
              <strong>Independensi perangkat.</strong> Dua laporan dianggap cukup independen bila
              datang dari dua perangkat berbeda. Itu heuristik, bukan bukti dua orang yang berbeda.
            </li>
            <li>
              <strong>Cakupan data.</strong> Seluruh isi halaman ini adalah data simulasi, dan
              semuanya berada di Kota Denpasar serta kabupaten di sekitarnya. Bentuk kepulauan
              dipakai sebagai konteks geografis; tidak ada klaim bahwa Telusur sudah memantau
              proyek di seluruh Indonesia.
            </li>
          </ul>
        </section>

        <section className="notes-column" aria-labelledby="riwayat-judul">
          <h4 className="notes-column-title" id="riwayat-judul">
            <LedgerIcon />
            Riwayat yang perubahannya terbukti
          </h4>
          <ul className="notes-list">
            <li>
              <strong>Rantai hash berurutan.</strong> Setiap laporan dan setiap perubahan status
              masuk ke rantai yang saling terhubung. Mengubah satu entri lama memutus rantainya,
              dan pemeriksaan akan menunjuk entri pertama yang tidak lagi cocok.
            </li>
            <li>
              <strong>Sifatnya terbukti berubah, bukan mustahil diubah.</strong> Rantai ini membuat
              perubahan terlihat dan bisa ditunjuk, bukan menjamin catatan lama tidak dapat
              dimodifikasi sama sekali.
            </li>
            <li>
              <strong>Syarat kelayakan.</strong> Sebelum dihitung, laporan harus punya foto, waktu
              pengambilan, jarak dalam radius {2} km dari titik proyek, dan tidak terdeteksi
              duplikat.
            </li>
            <li>
              <strong>Laporan yang tidak lolos.</strong> Tetap tersimpan dan tetap bisa diperiksa,
              tetapi tidak mengubah angka publik. Status yang masih menunggu verifikasi ada{" "}
              {waitingCount} proyek saat ini.
            </li>
          </ul>
        </section>
      </div>

      <a className="notes-link" href="#metodologi-cara-kerja">
        Baca metodologi lengkap
        <span aria-hidden="true">&rarr;</span>
      </a>
    </div>
  );
}

function CheckIcon({ lolos }: { lolos: boolean }) {
  return (
    <svg className="flow-check-icon" viewBox="0 0 20 20" aria-hidden="true" data-lolos={lolos ? "true" : "false"}>
      {lolos ? (
        <path
          d="m5.5 10.5 3 3 6-6.5"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ) : (
        <>
          <circle cx="10" cy="10" r="6.2" fill="none" stroke="currentColor" strokeWidth="1.6" />
          <path d="M10 6.8v4.4M10 13.3v.2" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
        </>
      )}
    </svg>
  );
}

/** Ikon tahap: garis tipis 1.6, tanpa hiasan. */
function StageIcon({ id }: { id: StageId }) {
  const umum = {
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.6,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
  };
  return (
    <svg className="flow-step-icon" viewBox="0 0 20 20" aria-hidden="true">
      {id === "kirim" ? (
        <>
          <path d="M3.5 10.5 16.5 4l-4 12.5-2.7-5.3z" {...umum} />
          <path d="M9.8 11.2 12.5 16.5" {...umum} />
        </>
      ) : null}
      {id === "validasi" ? (
        <>
          <path d="M10 3.2 4.8 5.4v4.2c0 3.2 2.2 5.7 5.2 7.2 3-1.5 5.2-4 5.2-7.2V5.4z" {...umum} />
          <path d="m7.6 9.8 1.8 1.8 3.2-3.6" {...umum} />
        </>
      ) : null}
      {id === "estimasi" ? (
        <>
          <path d="M3.8 16.2V9.4M8.1 16.2V5.2M12.4 16.2v-4.6M16.7 16.2V7.6" {...umum} />
        </>
      ) : null}
      {id === "selisih" ? (
        <>
          <path d="M6.2 6.4v8.2M13.8 5.4v8.2" {...umum} />
          <path d="M3.6 12.4h5.2M11.4 8.6h5.2" {...umum} />
        </>
      ) : null}
    </svg>
  );
}

function LimitsIcon() {
  return (
    <svg className="notes-icon" viewBox="0 0 20 20" aria-hidden="true">
      <circle cx="10" cy="10" r="6.4" fill="none" stroke="currentColor" strokeWidth="1.6" />
      <path d="M4 10h12" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

function LedgerIcon() {
  return (
    <svg className="notes-icon" viewBox="0 0 20 20" aria-hidden="true">
      <path
        d="M5.4 3.6h7.2l2.4 2.4v10.4H5.4z"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      <path d="M12.4 3.6v2.6h2.6M8 10h4.4M8 13h4.4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}
