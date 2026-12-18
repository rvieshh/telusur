"use client";

import { useRef, useState } from "react";
import Link from "next/link";

import { LocationField, type StatusLokasi } from "@/components/lapor/LocationField";
import { LocationPreviewMap } from "@/components/lapor/LocationPreviewMap";
import { PhotoField, type ItemFoto } from "@/components/lapor/PhotoField";
import { ProgressField } from "@/components/lapor/ProgressField";
import { ProjectPicker } from "@/components/lapor/ProjectPicker";
import { RingkasanLaporan, susunButir } from "@/components/lapor/RingkasanLaporan";
import { Turnstile } from "@/components/lapor/Turnstile";
import type { ProjectOption, Titik } from "@/components/lapor/types";
import { BATAS_CATATAN, BATAS_NAMA_TAMPILAN } from "@/reports/validate";

/** Batas yang juga ditegakkan server; dikirim dari halaman supaya angkanya satu sumber. */
const BATAS_FOTO = 3;
const BATAS_BYTES = 5 * 1024 * 1024;

export type { ProjectOption };

type Sukses = {
  rujukan: string;
  waktu: string;
  statusLabel: string;
  proyek: { nama: string; slug: string };
};

/**
 * Formulir pelaporan warga — satu halaman, tiga bagian yang jelas.
 *
 * Yang TIDAK dilakukan formulir ini: mengklaim laporan sudah diterima sebelum
 * server menyimpannya, mengarang koordinat kalau lokasi gagal diambil, atau
 * mengirim slider yang belum disentuh sebagai 0%. Validasi di sini hanya untuk
 * umpan balik cepat; server memeriksa ulang semuanya.
 */
export function ReportForm({
  opsi,
  proyekAwal,
  peringatanAwal,
  kunciTurnstile,
}: {
  opsi: ProjectOption[];
  proyekAwal: string | null;
  peringatanAwal: string | null;
  /**
   * Kunci SITUS Turnstile dari server. `null` berarti lapisan itu belum aktif —
   * dan halaman menyatakannya apa adanya, tidak diam-diam dianggap aman.
   */
  kunciTurnstile: string | null;
}) {
  const [proyek, setProyek] = useState<ProjectOption | null>(
    opsi.find((item) => item.slug === proyekAwal) ?? null,
  );
  const [foto, setFoto] = useState<ItemFoto[]>([]);
  const [titik, setTitik] = useState<Titik | null>(null);
  const [statusLokasi, setStatusLokasi] = useState<StatusLokasi>("idle");
  const [pesanLokasi, setPesanLokasi] = useState<string | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [catatan, setCatatan] = useState("");
  const [anonim, setAnonim] = useState(true);
  const [namaTampilan, setNamaTampilan] = useState("");
  const [pernyataan, setPernyataan] = useState(false);
  const [mengirim, setMengirim] = useState(false);
  const [galat, setGalat] = useState<string | null>(null);
  const [sukses, setSukses] = useState<Sukses | null>(null);
  /** Token Turnstile terakhir; token itu sekali pakai. */
  const [tokenTurnstile, setTokenTurnstile] = useState("");
  /** Bertambah untuk memaksa tantangan baru setelah kiriman selesai/gagal. */
  const [resetTurnstile, setResetTurnstile] = useState(0);
  /**
   * Formulir disimpan di ref supaya tombol kirim di panel ringkasan — yang
   * berada di luar aliran bagian-bagian formulir — tetap memakai SATU jalur
   * pengiriman yang sama (`requestSubmit`), bukan penangan terpisah.
   */
  const formRef = useRef<HTMLFormElement | null>(null);

  function ubahLokasi(baru: Titik | null, status: StatusLokasi, pesan: string | null) {
    setTitik(baru);
    setStatusLokasi(status);
    setPesanLokasi(pesan);
  }

  async function kirim(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setGalat(null);

    if (proyek === null) {
      setGalat("Pilih proyek yang dilaporkan terlebih dahulu.");
      return;
    }
    if (foto.length === 0) {
      setGalat("Sertakan minimal satu foto kondisi lapangan.");
      return;
    }
    if (titik === null) {
      setGalat("Ambil lokasi Anda terlebih dahulu — laporan tanpa lokasi tidak bisa diproses.");
      return;
    }
    if (progress === null) {
      setGalat("Pilih perkiraan progress pembangunan.");
      return;
    }
    if (!pernyataan) {
      setGalat("Centang pernyataan bahwa laporan ini berisi pengamatan Anda sendiri.");
      return;
    }
    // Turnstile hanya dituntut kalau lapisan itu memang aktif di server.
    if (kunciTurnstile !== null && tokenTurnstile === "") {
      setGalat("Selesaikan pemeriksaan keamanan di bawah tombol kirim, lalu kirim ulang laporan.");
      return;
    }

    const data = new FormData();
    data.set("projectSlug", proyek.slug);
    data.set("claimedProgress", String(progress));
    data.set("latitude", String(titik.latitude));
    data.set("longitude", String(titik.longitude));
    data.set("isAnonymous", anonim ? "ya" : "tidak");
    if (namaTampilan.trim() !== "") {
      data.set("displayName", namaTampilan.trim());
    }
    if (catatan.trim() !== "") {
      data.set("note", catatan.trim());
    }
    data.set("pernyataan", "ya");
    // Kolom jebakan: kalau ada yang mengisinya (skrip atau perkakas otomatis),
    // nilainya diteruskan apa adanya supaya server bisa menolak kiriman ini
    // sebelum ada baris laporan atau berkas bukti yang dibuat.
    const jebakan = (event.currentTarget.elements.namedItem("situs_web") as HTMLInputElement | null)?.value ?? "";
    if (jebakan.trim() !== "") {
      data.set("situs_web", jebakan);
    }
    if (kunciTurnstile !== null) {
      data.set("cf-turnstile-response", tokenTurnstile);
    }
    for (const item of foto) {
      data.append("photos", item.file, item.file.name);
    }

    setMengirim(true);
    /*
     * Token Turnstile sekali pakai: kalau permintaan benar-benar sampai ke
     * server, tokennya habis dan widget harus direset. Tetapi kalau fetch-nya
     * sendiri yang gagal (koneksi putus di tengah unggahan besar), permintaan
     * tidak pernah diterima — tokennya masih sah. Mereset di situ memaksa
     * pengguna menyelesaikan pemeriksaan keamanan yang sebenarnya tidak perlu,
     * dan itulah yang terasa sebagai "pemeriksaan keamanannya mengulang terus":
     * satu kegagalan koneksi berubah jadi lingkaran centang-ulang.
     */
    let tokenTerpakai = true;
    try {
      const respons = await fetch("/api/reports", { method: "POST", body: data });
      /*
       * ⛔ Jawaban non-JSON HARUS dibedakan dari jaringan yang putus.
       *
       * Sebelumnya keduanya jatuh ke satu pesan "koneksi terputus", padahal
       * penyebabnya bisa sama sekali lain: server perantara (nginx) membalas
       * halaman HTML — 413 badan terlalu besar, 502 aplikasi mati, 504
       * kehabisan waktu — dan `respons.json()` melempar untuk itu. Pengguna
       * lalu disuruh memeriksa koneksinya, padahal koneksinya sehat, dan captcha
       * direset sehingga ia mengulang dari awal tanpa tahu masalah sebenarnya.
       */
      let isi: Partial<Sukses> & { pesan?: string };
      try {
        isi = (await respons.json()) as Partial<Sukses> & { pesan?: string };
      } catch {
        setGalat(
          respons.status >= 500
            ? `Server menolak laporan dengan kode ${respons.status}. Data Anda masih ada — coba lagi sebentar lagi; kalau tetap gagal, hubungi pengelola situs.`
            : `Permintaan tidak sampai ke server Telusur (kode ${respons.status}). Data Anda masih ada. Coba kurangi ukuran foto lalu kirim ulang.`,
        );
        return;
      }
      if (!respons.ok) {
        setGalat(isi.pesan ?? `Laporan gagal dikirim (kode ${respons.status}). Data yang Anda isi masih ada — silakan coba lagi.`);
        return;
      }
      setSukses({
        rujukan: isi.rujukan ?? "-",
        waktu: isi.waktu ?? new Date().toISOString(),
        statusLabel: isi.statusLabel ?? "Menunggu tinjauan",
        proyek: isi.proyek ?? { nama: proyek.name, slug: proyek.slug },
      });
    } catch (galatJaringan) {
      // Sampai di sini artinya permintaannya memang tidak terkirim sama sekali.
      tokenTerpakai = false;
      setGalat(
        galatJaringan instanceof Error && galatJaringan.message !== ""
          ? `Permintaan gagal terkirim: ${galatJaringan.message}. Data yang Anda isi masih ada — periksa koneksi lalu kirim ulang.`
          : "Koneksi ke server terputus. Data yang Anda isi masih ada — periksa koneksi lalu kirim ulang.",
      );
    } finally {
      setMengirim(false);
      // Tantangan baru hanya kalau tokennya benar-benar terpakai: token Turnstile
      // sekali pakai, jadi yang lama tidak boleh dikirim ulang. Kalau fetch-nya
      // sendiri gagal, tokennya belum terpakai dan widget dibiarkan seperti apa
      // adanya supaya pengguna bisa langsung mengirim ulang tanpa mengulang
      // pemeriksaan keamanan.
      if (tokenTerpakai) {
        setResetTurnstile((naik) => naik + 1);
      }
    }
  }

  if (sukses !== null) {
    return (
      <section className="lapor-sukses" aria-labelledby="lapor-sukses-judul">
        <h2 id="lapor-sukses-judul">Laporan Berhasil Dikirim</h2>
        <p className="lapor-sukses-lede">
          Laporan Anda sudah tersimpan di server dan sekarang menunggu tinjauan. Ia belum mengubah
          hasil pemantauan publik, dan belum bisa disebut terverifikasi.
        </p>
        <dl className="lapor-sukses-fakta">
          <div>
            <dt>Rujukan laporan</dt>
            <dd className="lapor-rujukan">{sukses.rujukan}</dd>
          </div>
          <div>
            <dt>Proyek</dt>
            <dd>{sukses.proyek.nama}</dd>
          </div>
          <div>
            <dt>Waktu diterima server</dt>
            <dd>
              {new Intl.DateTimeFormat("id-ID", {
                dateStyle: "long",
                timeStyle: "short",
                timeZone: "Asia/Jakarta",
              }).format(new Date(sukses.waktu))}{" "}
              WIB
            </dd>
          </div>
          <div>
            <dt>Status laporan</dt>
            <dd>{sukses.statusLabel}</dd>
          </div>
        </dl>
        <div className="lapor-sukses-aksi">
          <Link className="btn btn-primary" href={`/proyek/${sukses.proyek.slug}`}>
            Lihat halaman proyek
          </Link>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => {
              setSukses(null);
              setFoto([]);
              setProgress(null);
              setCatatan("");
              setPernyataan(false);
              ubahLokasi(null, "idle", null);
            }}
          >
            Kirim laporan lain
          </button>
        </div>
        <p className="lapor-catatan-bidang">
          Simpan rujukan di atas kalau Anda perlu menanyakan laporan ini nanti. Peninjauan dilakukan
          manusia; laporan yang tidak memenuhi syarat bukti bisa ditolak atau perlu pemeriksaan
          lanjutan.
        </p>
      </section>
    );
  }

  return (
    <form className="lapor-form" onSubmit={kirim} noValidate ref={formRef}>
      <div className="lapor-tata">
        <div className="lapor-utama">
      {/* ── Bagian 1: Informasi Proyek ─────────────────────────────────── */}
      <section className="lapor-bagian" aria-labelledby="bagian-proyek">
        <p className="lapor-nomor" aria-hidden="true">01</p>
        <h2 id="bagian-proyek">Informasi proyek</h2>
        <p className="lapor-bagian-lede">
          Pilih proyek yang Anda temui di lapangan. Kalau halaman ini dibuka dari halaman detail
          proyek, pilihannya sudah terisi.
        </p>

        <ProjectPicker
          opsi={opsi}
          terpilih={proyek}
          onPilih={setProyek}
          pesanPeringatan={peringatanAwal}
        />
      </section>

      {/* ── Bagian 2: Bukti Kondisi Lapangan ───────────────────────────── */}
      <section className="lapor-bagian" aria-labelledby="bagian-bukti">
        <p className="lapor-nomor" aria-hidden="true">02</p>
        <h2 id="bagian-bukti">Bukti kondisi lapangan</h2>

        <h3 className="lapor-sub">Foto kondisi</h3>
        <PhotoField
          berkas={foto}
          onUbah={setFoto}
          batasJumlah={BATAS_FOTO}
          batasBytes={BATAS_BYTES}
        />

        <h3 className="lapor-sub">Lokasi Anda</h3>
        <LocationField
          proyek={proyek ?? { latitude: -8.656, longitude: 115.216 }}
          titik={titik}
          status={statusLokasi}
          pesan={pesanLokasi}
          onUbah={ubahLokasi}
        />

        {proyek !== null && (
          <details className="lapor-akordeon">
            <summary>Peta lokasi proyek dan perkiraan jarak</summary>
            <div className="lapor-map-bingkai">
              <LocationPreviewMap
                proyek={{ latitude: proyek.latitude, longitude: proyek.longitude }}
                status={proyek.status}
                pelapor={titik}
                label={proyek.name}
              />
            </div>
            <p className="lapor-catatan-bidang">
              Titik proyek ditandai warna status pemantauannya; titik Anda muncul setelah lokasi
              diambil. Peta ini hanya untuk membantu Anda memeriksa jarak.
            </p>
          </details>
        )}
      </section>
      {/* ── Bagian 3: Detail Laporan ───────────────────────────────────── */}
      <section className="lapor-bagian" aria-labelledby="bagian-detail">
        <p className="lapor-nomor" aria-hidden="true">03</p>
        <h2 id="bagian-detail">Detail laporan</h2>

        <h3 className="lapor-sub">Perkiraan progress pembangunan</h3>
        <p className="lapor-bagian-lede">
          Perkirakan seberapa jauh pembangunannya sudah berjalan menurut pengamatan Anda.
        </p>
        <ProgressField nilai={progress} onUbah={setProgress} />

        <h3 className="lapor-sub">Catatan (opsional)</h3>
        <label className="lapor-catatan">
          <span className="visually-hidden">Catatan kondisi lapangan</span>
          <textarea
            value={catatan}
            maxLength={BATAS_CATATAN}
            rows={4}
            placeholder="Jelaskan kondisi pembangunan yang Anda lihat di lapangan..."
            onChange={(event) => setCatatan(event.target.value)}
          />
        </label>
        <p className="lapor-hitung" aria-live="polite">
          {BATAS_CATATAN - catatan.length} karakter tersisa
        </p>

        <h3 className="lapor-sub">Identitas pelapor</h3>
        <label className="lapor-sakelar">
          <input
            type="checkbox"
            role="switch"
            checked={anonim}
            onChange={(event) => setAnonim(event.target.checked)}
          />
          <span className="lapor-sakelar-teks">
            <b>Laporkan secara anonim</b>
            <span>Identitas Anda tidak ditampilkan ke publik.</span>
          </span>
        </label>

        <div className="lapor-nama-wadah" data-terbuka={anonim ? "tidak" : "ya"}>
          <div>
            <label className="lapor-nama">
              <span>Nama panggilan untuk ditampilkan (opsional)</span>
              <input
                type="text"
                value={namaTampilan}
                maxLength={BATAS_NAMA_TAMPILAN}
                placeholder="mis. Warga Canggu"
                disabled={anonim}
                onChange={(event) => setNamaTampilan(event.target.value)}
              />
            </label>
            <p className="lapor-catatan-bidang">
              Nama ini bisa muncul bersama bukti di halaman proyek <b>setelah</b> laporan disetujui.
              Kosongkan kalau tetap ingin tanpa nama.
            </p>
          </div>
        </div>

        <p className="lapor-catatan-bidang">
          Laporan anonim menyembunyikan identitas Anda dari tampilan publik, tetapi pencegahan
          penyalahgunaan teknis tetap berjalan: satu perangkat hanya bisa menyumbang satu laporan per
          proyek dalam 24 jam. Kami tidak meminta NIK, nomor telepon, surel, atau pendaftaran akun.
        </p>

        <h3 className="lapor-sub">Pernyataan dan privasi</h3>
        <label className="lapor-pernyataan">
          <input
            type="checkbox"
            checked={pernyataan}
            onChange={(event) => setPernyataan(event.target.checked)}
          />
          <span>
            Saya menyatakan laporan ini berisi pengamatan saya sendiri di lapangan, dan saya paham
            laporan akan ditinjau sebelum memengaruhi hasil pemantauan publik.
          </span>
        </label>

        <ul className="lapor-penting">
          <li>Lokasi dipakai untuk menghitung jarak ke proyek; koordinat presisi Anda tidak ditampilkan di halaman publik.</li>
          <li>Bukti foto hanya tayang setelah laporan ditinjau dan disetujui; metadata pribadi di dalam foto dibuang sebelum disimpan.</li>
          <li>Laporan anonim menyembunyikan identitas Anda dari tampilan publik, tetapi penghitungan perangkat tetap berjalan.</li>
          <li>Setiap laporan diperiksa manusia dan bisa disetujui, ditolak, atau perlu pemeriksaan lanjutan.</li>
        </ul>

        <details className="lapor-akordeon">
          <summary>Bagaimana data saya digunakan?</summary>
        <dl className="lapor-privasi">
          <div>
            <dt>Foto bukti</dt>
            <dd>
              Disimpan di penyimpanan proyek ini, bukan di layanan pihak ketiga. Metadata pribadi di
              dalam foto (termasuk GPS) dibuang sebelum disimpan.
            </dd>
          </div>
          <div>
            <dt>Lokasi perangkat</dt>
            <dd>
              Dipakai untuk memeriksa jarak ke proyek. Koordinat presisi Anda tidak ditampilkan di
              halaman publik; yang tampil hanya lokasi proyeknya.
            </dd>
          </div>
          <div>
            <dt>Visibilitas publik</dt>
            <dd>
              Laporan baru <b>tidak</b> langsung tayang. Bukti hanya muncul di halaman proyek setelah
              ditinjau dan disetujui.
            </dd>
          </div>
          <div>
            <dt>Peninjauan</dt>
            <dd>
              Setiap laporan diperiksa manusia. Laporan bisa disetujui, ditolak, atau perlu
              pemeriksaan lanjutan.
            </dd>
          </div>
        </dl>
        </details>
      </section>

      {/*
        Lapisan A — kolom jebakan.
        Tidak terlihat, tidak bisa dijangkau Tab (tabIndex -1), disembunyikan
        dari teknologi bantu (aria-hidden), dan namanya sengaja bukan nama yang
        lazim diisi pengisian otomatis peramban supaya pengguna asli tidak
        terkena. Nilainya hanya diteruskan kalau memang terisi — dan kalau
        terisi, server menolak kiriman itu sebelum membuat apa pun.
      */}
      <div className="lapor-jebakan" aria-hidden="true">
        <label>
          <span>Alamat situs web</span>
          <input type="text" name="situs_web" tabIndex={-1} autoComplete="off" />
        </label>
      </div>

      {kunciTurnstile !== null ? (
        <div className="lapor-keamanan">
          <h3 className="lapor-sub">Pemeriksaan keamanan</h3>
          <p className="lapor-catatan-bidang">
            Pemeriksaan singkat ini membantu meredam kiriman otomatis. Laporan Anda tidak dikirim
            sebelum pemeriksaan selesai.
          </p>
          <Turnstile kunciSitus={kunciTurnstile} onToken={setTokenTurnstile} resetPenanda={resetTurnstile} />
        </div>
      ) : (
        <p className="lapor-catatan-bidang">
          Pemeriksaan keamanan Cloudflare Turnstile <b>belum aktif</b> di pemasangan ini. Lapisan
          perlindungan lain tetap berjalan: kolom jebakan, batas laju per perangkat dan per jaringan,
          deteksi duplikat bukti, serta peninjauan manual setiap laporan.
        </p>
      )}
        </div>

        <RingkasanLaporan
          butir={susunButir({
            proyek,
            foto,
            statusLokasi,
            progress,
            pernyataan,
            tokenTurnstile,
            kunciTurnstile,
            batasFoto: BATAS_FOTO,
          })}
          proyek={proyek}
          identitas={anonim ? "Anonim" : namaTampilan.trim() === "" ? "Nama panggilan (kosong)" : namaTampilan.trim()}
          kunciTurnstile={kunciTurnstile}
          mengirim={mengirim}
          pernyataan={pernyataan}
          galat={galat}
          onKirim={() => formRef.current?.requestSubmit()}
        />
      </div>
    </form>
  );
}
