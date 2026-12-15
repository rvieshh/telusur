"use client";

import type { KeyboardEvent as ReactKeyboardEvent, ReactNode } from "react";
import { useCallback, useRef, useState } from "react";

import { formatDateShort, formatPercent, formatProgressPointDifference } from "@/projects/format";
import type { DemoCase, DemoReport } from "@/projects/queries";
import { statusPresentation } from "@/projects/presentation";

/**
 * Bagian 05 — "Dari bukti lapangan menjadi informasi publik".
 *
 * Seluruh tahap bercerita tentang SATU kasus: `kasus` dari `loadDemonstrationCase`
 * (server). Angka di layar dibaca dari laporan yang benar-benar ada di basis
 * data, bukan angka karangan. Estimasi warga di tahap 03 dihitung ulang di sini
 * dari bobot laporan yang sama dengan yang dipakai mesin, sehingga hasilnya
 * sama dengan angka estimasi warga di tahap 04.
 */

type StageId = "kirim" | "validasi" | "estimasi" | "selisih";

type Stage = {
  id: StageId;
  nomor: string;
  label: string;
  judul: string;
  ringkas: string;
  detail: string;
};

const STAGES: [Stage, Stage, Stage, Stage] = [
  {
    id: "kirim",
    nomor: "01",
    label: "Pengiriman bukti",
    judul: "Warga mengirim bukti lapangan.",
    ringkas:
      "Warga memilih proyek, memotret kondisi lapangan, lalu mengisi perkiraan progres yang dilihatnya.",
    detail:
      "Laporan boleh dikirim dengan nama samaran atau anonim. Yang tercatat untuk perhitungan adalah kode perangkat yang di-hash, bukan identitas pengirimnya.",
  },
  {
    id: "validasi",
    nomor: "02",
    label: "Validasi laporan",
    judul: "Server memeriksa kelayakan bukti.",
    ringkas:
      "Empat pemeriksaan dijalankan sebelum sebuah laporan boleh ikut dihitung.",
    detail:
      "Pemeriksaan ini menentukan kelayakan hitung, bukan membuktikan keaslian foto. Bukti yang tidak lolos tetap tersimpan dan tetap bisa diperiksa, hanya tidak mengubah angka publik.",
  },
  {
    id: "estimasi",
    nomor: "03",
    label: "Estimasi progres",
    judul: "Laporan yang lolos digabung berbobot.",
    ringkas:
      "Tiap laporan punya bobot dari kedekatan lokasi dan kebaruan bukti, lalu digabung menjadi satu estimasi.",
    detail:
      "Estimasi tidak ditentukan oleh jumlah kiriman. Laporan dari perangkat yang sama tidak dihitung sebagai dua pengamatan berbeda.",
  },
  {
    id: "selisih",
    nomor: "04",
    label: "Analisis selisih",
    judul: "Estimasi warga dibandingkan progres resmi.",
    ringkas:
      "Selisihnya dinyatakan dalam poin persentase, lalu diterjemahkan menjadi status pemantauan.",
    detail:
      "Ambang batasnya 15 dan 30 poin persentase. Status ini indikasi pemantauan yang perlu diverifikasi lebih lanjut, bukan kesimpulan hukum.",
  },
];

/** Batas jarak laporan yang masih dihitung, sama dengan ambang di mesin. */
const RADIUS_METER = 2000;
/** Batas jarak hash citra yang masih dianggap duplikat, sama dengan mesin. */
const AMBANG_DUPLIKAT_BIT = 5;

function hari(value: number | null): string {
  if (value === null) return "tanpa waktu";
  if (value === 0) return "hari ini";
  return `${value} hari lalu`;
}

function meter(value: number | null): string {
  if (value === null) return "tanpa jarak";
  return `${Math.round(value).toLocaleString("id-ID")} m`;
}

/**
 * Bobot laporan menjadi ketebalan garis penghubung, 2 sampai 7 piksel.
 * Pemetaannya lurus terhadap bobot, jadi tebal garis tetap sebanding.
 */
function tebalGaris(bobot: number, bobotMaks: number): number {
  return 2 + 5 * (bobot / bobotMaks);
}

/** Persentase bagian tiap laporan terhadap total bobot. */
function bagian(bobot: number, total: number): number {
  return Math.round((bobot / total) * 100);
}

/* ── Ikon ──────────────────────────────────────────────────────────────── */

const garis = {
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.6,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
};

function IkonTahap({ id }: { id: StageId }) {
  return (
    <svg className="flow-step-icon" viewBox="0 0 20 20" aria-hidden="true">
      {id === "kirim" ? (
        <>
          <path d="M3.5 10.5 16.5 4l-4 12.5-2.7-5.3z" {...garis} />
          <path d="M9.8 11.2 12.5 16.5" {...garis} />
        </>
      ) : null}
      {id === "validasi" ? (
        <>
          <path d="M10 3.2 4.8 5.4v4.2c0 3.2 2.2 5.7 5.2 7.2 3-1.5 5.2-4 5.2-7.2V5.4z" {...garis} />
          <path d="m7.6 9.8 1.8 1.8 3.2-3.6" {...garis} />
        </>
      ) : null}
      {id === "estimasi" ? (
        <>
          <path d="M3.8 16.2V9.4M8.1 16.2V5.2M12.4 16.2v-4.6M16.7 16.2V7.6" {...garis} />
        </>
      ) : null}
      {id === "selisih" ? (
        <>
          <path d="M6.2 6.4v8.2M13.8 5.4v8.2M3.6 12.4h5.2M11.4 8.6h5.2" {...garis} />
        </>
      ) : null}
    </svg>
  );
}

/** Foto lapangan: gambar garis, bukan foto palsu. */
function IkonFoto() {
  return (
    <svg className="submit-photo-svg" viewBox="0 0 72 56" aria-hidden="true">
      <rect x="4" y="8" width="64" height="44" rx="4" fill="none" stroke="currentColor" strokeWidth="1.6" />
      <path d="M22 14l3-4h22l3 4" {...garis} />
      <circle cx="36" cy="32" r="9.5" fill="none" stroke="currentColor" strokeWidth="1.6" />
      <path d="M10 46l16-14 9 8 8-7 19 13" {...garis} />
    </svg>
  );
}

function IkonPanah() {
  return (
    <svg className="flow-nav-arrow" viewBox="0 0 16 16" aria-hidden="true">
      <path d="M2.5 8h11M9.5 4l4 4-4 4" {...garis} />
    </svg>
  );
}

function IkonLunas() {
  return (
    <svg className="net-node-icon" viewBox="0 0 16 16" aria-hidden="true">
      <path d="m3.5 8.5 3 3 6-7" {...garis} />
    </svg>
  );
}

function IkonPeriksa() {
  return (
    <svg className="net-node-icon" viewBox="0 0 16 16" aria-hidden="true">
      <circle cx="8" cy="8" r="5.2" fill="none" stroke="currentColor" strokeWidth="1.5" />
      <path d="M8 5.4v3.2M8 10.6v.2" {...garis} />
    </svg>
  );
}

/** Berkas bertingkat: batas bukti. */
function IkonTumpuk() {
  return (
    <svg className="notes-figure" viewBox="0 0 96 64" aria-hidden="true">
      <rect x="26" y="6" width="46" height="42" rx="3" fill="none" stroke="currentColor" strokeWidth="1.4" opacity="0.45" />
      <rect x="18" y="12" width="46" height="42" rx="3" fill="none" stroke="currentColor" strokeWidth="1.4" opacity="0.7" />
      <rect x="10" y="18" width="46" height="42" rx="3" fill="none" stroke="currentColor" strokeWidth="1.6" />
      <path d="M18 30h30M18 38h30M18 46h18" {...garis} />
      <circle cx="74" cy="46" r="11" fill="none" stroke="currentColor" strokeWidth="1.6" />
      <path d="m69.5 46 3 3 6-6.5" {...garis} />
    </svg>
  );
}

/** Rantai hash: catatan berurutan yang saling terhubung. */
function IkonRantai() {
  return (
    <svg className="notes-figure" viewBox="0 0 96 64" aria-hidden="true">
      <path d="M20 32h56" stroke="currentColor" strokeWidth="1.4" strokeDasharray="3 4" fill="none" />
      <rect x="8" y="23" width="18" height="18" rx="4" fill="none" stroke="currentColor" strokeWidth="1.6" />
      <path d="M13 32h8M32 32h0" {...garis} />
      <rect x="40" y="23" width="18" height="18" rx="4" fill="none" stroke="currentColor" strokeWidth="1.6" />
      <path d="M45 32h8" {...garis} />
      <rect x="72" y="23" width="18" height="18" rx="4" fill="none" stroke="currentColor" strokeWidth="1.6" />
      <path d="M77 32h8" {...garis} />
      <path d="M17 41v6h54v-6" {...garis} />
    </svg>
  );
}

/* ── Pengungkapan bertahap ─────────────────────────────────────────────── */

function Rincian({ ringkas, children }: { ringkas: string; children: ReactNode }) {
  return (
    <details className="fold">
      <summary className="fold-ringkas">
        <span>{ringkas}</span>
        <svg className="fold-tanda" viewBox="0 0 12 12" aria-hidden="true">
          <path d="M3 4.5 6 8l3-3.5" {...garis} />
        </svg>
      </summary>
      <div className="fold-isi">{children}</div>
    </details>
  );
}


/* ── Tahap 01: alur pengiriman ─────────────────────────────────────────── */

/**
 * Foto lapangan → pengiriman warga → laporan tersimpan.
 *
 * Tidak ada foto proyek asli di basis data, jadi foto digambar sebagai
 * ilustrasi garis — bukan foto buatan yang bisa disangka bukti sebenarnya.
 */
function TahapKirim({ contoh, namaProyek }: { contoh: DemoReport; namaProyek: string }) {
  return (
    <div className="viz">
      <div className="submit-flow">
        <figure className="submit-photo">
          <IkonFoto />
          <figcaption>Foto lapangan</figcaption>
        </figure>

        <span className="submit-garis" aria-hidden="true" />

        <div className="submit-kartu">
          <span className="submit-kartu-judul">Pengiriman warga</span>
          <div className="submit-baris">
            <span className="submit-baris-label">Perkiraan progres</span>
            <span className="submit-baris-nilai">{formatPercent(contoh.claimedProgress)}</span>
          </div>
          <div className="submit-meter" aria-hidden="true">
            <span style={{ width: `${contoh.claimedProgress}%` }} />
          </div>
          <div className="submit-baris">
            <span className="submit-baris-label">Jarak ke proyek</span>
            <span className="submit-baris-nilai">{meter(contoh.distanceMeters)}</span>
          </div>
          <div className="submit-baris">
            <span className="submit-baris-label">Ditampilkan sebagai</span>
            <span className="submit-baris-nilai">
              {contoh.isAnonymous ? "Anonim" : "Nama samaran"}
            </span>
          </div>
        </div>

        <span className="submit-garis" aria-hidden="true" />

        <div className="submit-simpul">
          <span className="submit-simpul-ref">Laporan #{contoh.deviceRef}</span>
          <span className="submit-simpul-sub">tersimpan &amp; berkelas layak</span>
        </div>
      </div>

      <dl className="metrics">
        <div className="metric">
          <dt className="metric-label">Estimasi yang dikirim</dt>
          <dd className="metric-value">{formatPercent(contoh.claimedProgress)}</dd>
        </div>
        <div className="metric">
          <dt className="metric-label">Jarak ke titik proyek</dt>
          <dd className="metric-value">{meter(contoh.distanceMeters)}</dd>
        </div>
        <div className="metric">
          <dt className="metric-label">Waktu pengambilan</dt>
          <dd className="metric-value">{hari(contoh.ageDays)}</dd>
        </div>
      </dl>

      <p className="viz-caption">
        Alur pengiriman untuk {namaProyek}. Angkanya dibaca dari laporan yang benar-benar ada di
        basis data, dan halaman ini tidak memuat formulir — tidak ada laporan yang terkirim dari
        sini.
      </p>
    </div>
  );
}

/* ── Tahap 02: jaringan pemeriksaan ────────────────────────────────────── */

type HasilPeriksa = { label: string; nilai: string; lolos: boolean };

/**
 * Empat pemeriksaan yang benar-benar dijalankan server. Hasil untuk laporan
 * contoh ini diambil dari kelas buktinya (LAYAK) dan dari nilai laporannya,
 * bukan dari simulasi aktivitas server.
 */
function TahapValidasi({ contoh, namaProyek }: { contoh: DemoReport; namaProyek: string }) {
  const periksa: HasilPeriksa[] = [
    { label: "Foto terlampir", nilai: "1 berkas", lolos: true },
    {
      label: "Metadata waktu pengambilan",
      nilai: contoh.takenAt === null ? "tanpa waktu" : formatDateShort(new Date(contoh.takenAt)),
      lolos: contoh.takenAt !== null,
    },
    {
      label: "Jarak ke titik proyek",
      nilai: `${meter(contoh.distanceMeters)} · batas ${meter(RADIUS_METER)}.`,
      lolos: contoh.distanceMeters !== null && contoh.distanceMeters <= RADIUS_METER,
    },
    { label: "Deteksi duplikat foto", nilai: `tidak ada kemiripan di atas ${AMBANG_DUPLIKAT_BIT} bit`, lolos: true },
  ];

  return (
    <div className="viz">
      <div className="net">
        <div className="net-simpul">
          <span className="net-simpul-judul">Laporan #{contoh.deviceRef}</span>
          <span className="net-simpul-sub">{namaProyek}</span>
        </div>

        <ol className="net-daftar">
          {periksa.map((butir) => (
            <li className="net-butir" key={butir.label}>
              <span className={butir.lolos ? "net-butir-ikon" : "net-butir-ikon net-butir-ikon-gagal"}>
                {butir.lolos ? <IkonLunas /> : <IkonPeriksa />}
              </span>
              <span className="net-butir-teks">
                <span className="net-butir-label">{butir.label}</span>
                <span className="net-butir-nilai">{butir.nilai}</span>
              </span>
            </li>
          ))}
        </ol>
      </div>

      <p className="net-hasil" data-lolos="true">
        <strong>Layak.</strong> Laporan ini masuk perhitungan.
      </p>

      <p className="viz-caption">
        Pemeriksaan yang sama dipakai untuk semua laporan, dan laporan yang tidak lolos tetap
        tersimpan — hanya tidak mengubah angka publik. Lolos di sini berarti layak dihitung, bukan
        bukti bahwa fotonya asli.
      </p>
    </div>
  );
}


/* ── Tahap 03: agregasi berbobot ───────────────────────────────────────── */

function bobot3(nilai: number): string {
  return nilai.toFixed(3).replace(".", ",");
}

/** Rata-rata berbobot dengan pembulatan yang sama seperti mesin. */
function hitungBerbobot(laporan: DemoReport[]): number {
  const total = laporan.reduce((jumlah, r) => jumlah + r.evidenceWeight, 0);
  if (total === 0) return 0;
  const berbobot = laporan.reduce((jumlah, r) => jumlah + r.evidenceWeight * r.claimedProgress, 0);
  return Math.round((berbobot / total) * 10) / 10;
}

/**
 * Laporan layak → satu estimasi berbobot.
 *
 * Ketebalan garis penghubung mengikuti bobot tiap laporan, jadi yang paling
 * berpengaruh terlihat paling tebal. Angka hasilnya sendiri dibaca dari nilai
 * pemantauan proyek, bukan dihitung ulang dengan aturan berbeda.
 */
function TahapEstimasi({
  laporan,
  estimasi,
  namaProyek,
}: {
  laporan: DemoReport[];
  estimasi: number;
  namaProyek: string;
}) {
  const totalBobot = laporan.reduce((jumlah, r) => jumlah + r.evidenceWeight, 0);
  const bobotMaks = Math.max(...laporan.map((r) => r.evidenceWeight));

  return (
    <div className="viz">
      <div className="agg">
        <ol className="agg-masuk">
          {laporan.map((r) => (
            <li className="agg-butir" key={r.deviceRef}>
              <div className="agg-kotak">
                <div className="agg-kotak-atas">
                  <span className="agg-ref">{r.deviceRef}</span>
                  <span className="agg-klaim">{formatPercent(r.claimedProgress)}</span>
                </div>
                <span className="agg-bobot">bobot {bobot3(r.evidenceWeight)}</span>
                <span className="agg-share" aria-hidden="true">
                  <span style={{ width: `${bagian(r.evidenceWeight, totalBobot)}%` }} />
                </span>
                <span className="agg-bagian">bagian {bagian(r.evidenceWeight, totalBobot)}%</span>
              </div>
              {/* Tebal garis = besar bobotnya. */}
              <span
                className="agg-garis"
                style={{ height: `${tebalGaris(r.evidenceWeight, bobotMaks)}px` }}
                aria-hidden="true"
              />
            </li>
          ))}
        </ol>

        <span className="agg-tulang" aria-hidden="true" />

        <div className="agg-keluar">
          <span className="agg-keluar-label">Estimasi warga</span>
          <span className="agg-keluar-nilai">{formatPercent(estimasi)}</span>
          <span className="agg-keluar-sub">
            {laporan.length} laporan berbobot, bukan rata-rata biasa
          </span>
        </div>
      </div>

      <Rincian ringkas="Lihat perhitungan angkanya">
        <table className="flow-table">
          <caption className="sr-only">
            Perhitungan rata-rata berbobot untuk {namaProyek}
          </caption>
          <thead>
            <tr>
              <th scope="col">Laporan</th>
              <th scope="col">Klaim</th>
              <th scope="col">Bobot</th>
              <th scope="col">Kontribusi</th>
            </tr>
          </thead>
          <tbody>
            {laporan.map((r) => (
              <tr key={r.deviceRef}>
                <th scope="row">
                  <span className="flow-table-name">
                    #{r.deviceRef} · {r.isAnonymous ? "anonim" : "nama samaran"}
                  </span>
                  <span className="flow-table-meta">{hari(r.ageDays)}</span>
                </th>
                <td>{formatPercent(r.claimedProgress)}</td>
                <td>{bobot3(r.evidenceWeight)}</td>
                <td data-tebal="true">{bobot3(r.evidenceWeight * r.claimedProgress)}</td>
              </tr>
            ))}
            <tr>
              <th scope="row">
                <span className="flow-table-name">Jumlah</span>
              </th>
              <td>—</td>
              <td>{bobot3(totalBobot)}</td>
              <td data-tebal="true">
                {bobot3(laporan.reduce((j, r) => j + r.evidenceWeight * r.claimedProgress, 0))}
              </td>
            </tr>
          </tbody>
        </table>
        <p className="viz-caption">
          Estimasi = jumlah kontribusi ÷ jumlah bobot = {formatPercent(estimasi)}. Bobot tiap laporan
          sudah menggabungkan kedekatan lokasi dan kebaruan bukti; yang tersimpan di basis data
          adalah bobot gabungannya, bukan pecahannya.
        </p>
      </Rincian>
    </div>
  );
}

/* ── Tahap 04: analisis selisih ────────────────────────────────────────── */

function TahapSelisih({ project, estimasi }: { project: DemoCase["project"]; estimasi: number }) {
  const status = statusPresentation[project.status];

  return (
    <div className="viz">
      <div className="diff">
        <div className="diff-sisi">
          <span className="diff-sisi-label">Progres resmi</span>
          <span className="diff-sisi-nilai">{formatPercent(project.officialProgress)}</span>
        </div>
        <div className="diff-sisi">
          <span className="diff-sisi-label">Estimasi warga</span>
          <span className="diff-sisi-nilai diff-sisi-nilai-warga">{formatPercent(estimasi)}</span>
        </div>
      </div>

      <div className="diff-jalur">
        <div className="diff-jalur-baris">
          <span className="diff-jalur-label">Resmi</span>
          <span className="diff-bar">
            <span
              className="diff-bar-isi diff-bar-resmi"
              style={{ width: `${project.officialProgress}%` }}
            />
          </span>
          <span className="diff-jalur-nilai">{formatPercent(project.officialProgress)}</span>
        </div>
        <div className="diff-jalur-baris">
          <span className="diff-jalur-label">Warga</span>
          <span className="diff-bar">
            <span className="diff-bar-isi diff-bar-warga" style={{ width: `${estimasi}%` }} />
          </span>
          <span className="diff-jalur-nilai">{formatPercent(estimasi)}</span>
        </div>
      </div>

      <div className="diff-bawah">
        <span className="diff-selisih">
          <span className="diff-selisih-nilai">{formatProgressPointDifference(project.progressGap)}</span>
          <span className="diff-selisih-label">selisih</span>
        </span>
        <span className="diff-status">
          <span className={`diff-status-titik ${status.dotClass}`} aria-hidden="true" />
          <span className={status.textClass}>{status.label}</span>
        </span>
      </div>

      <p className="viz-caption">
        {status.meaning} Ini indikasi pemantauan dari laporan lapangan, bukan kesimpulan hukum.
      </p>

      <Rincian ringkas="Lihat penjelasan lengkapnya">
        <p className="flow-note-body">{project.explanation}</p>
        <p className="viz-caption">{STAGES[3].detail}</p>
      </Rincian>
    </div>
  );
}


/* ── Transparansi: terbuka, termasuk tentang keterbatasannya ───────────── */

export function TransparencyNotes({ waitingCount }: { waitingCount: number }) {
  return (
    <div className="notes" id="transparansi">
      <h3 className="notes-title">Terbuka, termasuk tentang keterbatasannya.</h3>
      <p className="notes-lede">
        Yang bisa dan tidak bisa disimpulkan dari bukti warga, ditulis sebelum ditanya.
      </p>

      <div className="notes-kolom" id="metodologi">
        <section className="notes-satu" id="batasan" aria-labelledby="batas-judul">
          <IkonTumpuk />
          <h4 className="notes-satu-judul" id="batas-judul">
            Bukti memiliki batas
          </h4>
          <p className="notes-satu-teks">
            Kelayakan yang lolos diperiksa belum berarti foto itu asli. Metadata bisa hilang atau
            disalin, hash citra hanya menandai berkas yang mirip, dan dua perangkat berbeda masih
            bisa berarti satu orang.
          </p>
          <a className="notes-tautan" href="#metodologi">
            Batasan teknisnya
            <span aria-hidden="true">→</span>
          </a>
          <Rincian ringkas="Rincian batasan">
            <ul className="notes-daftar">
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
                datang dari dua perangkat berbeda. Itu heuristik, bukan bukti dua orang berbeda.
              </li>
              <li id="sumber-data">
                <strong>Cakupan data.</strong> Seluruh isi halaman ini adalah data simulasi, dan
                semuanya berada di Kota Denpasar serta kabupaten di sekitarnya. Bentuk kepulauan
                dipakai sebagai konteks geografis; tidak ada klaim bahwa Telusur sudah memantau
                proyek di seluruh Indonesia.
              </li>
            </ul>
          </Rincian>
        </section>

        <section className="notes-satu" id="riwayat" aria-labelledby="riwayat-judul">
          <IkonRantai />
          <h4 className="notes-satu-judul" id="riwayat-judul">
            Riwayat dapat diperiksa
          </h4>
          <p className="notes-satu-teks">
            Setiap laporan dan setiap perubahan status masuk ke rantai hash yang saling terhubung.
            Mengubah satu entri lama memutus rantainya, dan pemeriksaan menunjuk entri pertama yang
            tidak lagi cocok.
          </p>
          <a className="notes-tautan" href="#metodologi">
            Cara memeriksanya
            <span aria-hidden="true">→</span>
          </a>
          <Rincian ringkas="Rincian riwayat dan syarat">
            <ul className="notes-daftar">
              <li>
                <strong>Sifatnya terbukti berubah, bukan mustahil diubah.</strong> Rantai ini
                membuat perubahan terlihat dan bisa ditunjuk, bukan menjamin catatan lama tidak
                dapat dimodifikasi sama sekali.
              </li>
              <li>
                <strong>Syarat kelayakan.</strong> Sebelum dihitung, laporan harus punya foto, waktu
                pengambilan, jarak dalam radius {meter(RADIUS_METER)} dari titik proyek, dan tidak
                terdeteksi duplikat.
              </li>
              <li>
                <strong>Laporan yang tidak lolos.</strong> Tetap tersimpan dan tetap bisa diperiksa,
                tetapi tidak mengubah angka publik. Status yang masih menunggu verifikasi ada{" "}
                {waitingCount} proyek saat ini.
              </li>
            </ul>
          </Rincian>
        </section>
      </div>
    </div>
  );
}

/* ── Bagian utama ──────────────────────────────────────────────────────── */

export function WorkflowShowcase({ kasus }: { kasus: DemoCase | null }) {
  const [aktif, setAktif] = useState<StageId>("kirim");
  const tombol = useRef<(HTMLButtonElement | null)[]>([]);

  const pilih = useCallback((id: StageId) => {
    setAktif(id);
  }, []);

  const geser = useCallback(
    (langkah: number) => {
      const posisi = STAGES.findIndex((t) => t.id === aktif);
      /* Cadangan STAGES[0] hanya untuk memenuhi pemeriksaan tipe; hitungan
         modulo di atas selalu menghasilkan indeks yang sah. */
      const berikut = STAGES[(posisi + langkah + STAGES.length) % STAGES.length] ?? STAGES[0];
      setAktif(berikut.id);
      tombol.current[STAGES.indexOf(berikut)]?.focus();
    },
    [aktif],
  );

  const papanTombol = useCallback(
    (e: ReactKeyboardEvent<HTMLDivElement>) => {
      if (e.key === "ArrowRight") {
        e.preventDefault();
        geser(1);
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        geser(-1);
      } else if (e.key === "Home") {
        e.preventDefault();
        setAktif(STAGES[0].id);
        tombol.current[0]?.focus();
      } else if (e.key === "End") {
        e.preventDefault();
        const terakhir = STAGES[STAGES.length - 1] ?? STAGES[0];
        setAktif(terakhir.id);
        tombol.current[STAGES.indexOf(terakhir)]?.focus();
      }
    },
    [geser],
  );

  if (kasus === null) {
    return (
      <p className="flow-kosong">
        Belum ada proyek berstatus anomali dengan laporan layak yang bisa dipakai sebagai contoh
        alur.
      </p>
    );
  }

  const { project, laporan } = kasus;
  const contoh = laporan[0];

  if (contoh === undefined) {
    return (
      <p className="flow-kosong">
        Proyek contoh ini tidak punya laporan layak untuk ditampilkan.
      </p>
    );
  }

  const totalBobot = laporan.reduce((jumlah, r) => jumlah + r.evidenceWeight, 0);
  const estimasi = project.communityProgress ?? hitungBerbobot(laporan);
  const tahap = STAGES.find((t) => t.id === aktif) ?? STAGES[0];

  return (
    <div className="flow">
      <p className="flow-kasus">
        Contoh nyata dari basis data: <strong>{project.name}</strong> — {project.desa},{" "}
        {project.kecamatan}. Seluruh tahap di bawah memakai proyek dan laporan yang sama.
      </p>

      <div className="flow-steps" role="tablist" aria-label="Tahap cara Telusur bekerja" onKeyDown={papanTombol}>
        {STAGES.map((t, i) => (
          <button
            key={t.id}
            ref={(el) => {
              tombol.current[i] = el;
            }}
            id={`tahap-${t.id}`}
            type="button"
            role="tab"
            className="flow-step"
            data-aktif={t.id === aktif}
            aria-selected={t.id === aktif}
            aria-controls={`panel-${t.id}`}
            tabIndex={t.id === aktif ? 0 : -1}
            onClick={() => pilih(t.id)}
          >
            <span className="flow-step-rail" aria-hidden="true" />
            <span className="flow-step-head">
              <span className="flow-step-number">{t.nomor}</span>
              <IkonTahap id={t.id} />
            </span>
            <span className="flow-step-label">{t.label}</span>
          </button>
        ))}
      </div>

      <div className="flow-body">
        <div className="flow-demo">
          <div
            key={tahap.id}
            className="flow-panel"
            id={`panel-${tahap.id}`}
            role="tabpanel"
            aria-labelledby={`tahap-${tahap.id}`}
          >
            {tahap.id === "kirim" ? <TahapKirim contoh={contoh} namaProyek={project.name} /> : null}
            {tahap.id === "validasi" ? <TahapValidasi contoh={contoh} namaProyek={project.name} /> : null}
            {tahap.id === "estimasi" ? (
              <TahapEstimasi laporan={laporan} estimasi={estimasi} namaProyek={project.name} />
            ) : null}
            {tahap.id === "selisih" ? <TahapSelisih project={project} estimasi={estimasi} /> : null}
          </div>
        </div>

        <div className="flow-note">
          <span className="flow-note-tahap">Tahap {tahap.nomor}</span>
          <h3 className="flow-note-title">{tahap.judul}</h3>
          <p className="flow-note-body">{tahap.ringkas}</p>
          <p className="flow-note-detail">{tahap.detail}</p>

          <div className="flow-nav">
            <button type="button" className="flow-nav-btn" onClick={() => geser(-1)}>
              <IkonPanah />
              <span>Sebelumnya</span>
            </button>
            <button type="button" className="flow-nav-btn flow-nav-btn-maju" onClick={() => geser(1)}>
              <span>Berikutnya</span>
              <IkonPanah />
            </button>
          </div>
        </div>
      </div>

      <p className="flow-total">
        {laporan.length} laporan layak · bobot gabungan {bobot3(totalBobot)} · estimasi warga{" "}
        {formatPercent(estimasi)} dibanding progres resmi {formatPercent(project.officialProgress)}
      </p>
    </div>
  );
}
