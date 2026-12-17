"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactElement } from "react";

import { JawabanAsisten } from "@/components/site/FormatJawaban";
import {
  IkonAsisten,
  IkonBanding,
  IkonInfo,
  IkonKamera,
  IkonKirim,
  IkonPanahKanan,
  IkonPercakapanBaru,
  IkonPeringatan,
  IkonTutup,
} from "@/components/ui/Ikon";

/**
 * Asisten Telusur — panel percakapan.
 *
 * Percakapan bersifat SEMENTARA: seluruh riwayat hidup di komponen ini dan tidak
 * disimpan di server. Asisten hanya membaca data publik lewat `/api/asisten` dan
 * tidak bisa melakukan tindakan administratif apa pun.
 *
 * Catatan tata kelola:
 * - Pemicunya kecil di kanan bawah supaya tidak menutupi aksi pelaporan,
 *   navigasi, pencarian, atau dialog penampil bukti.
 * - Di layar sempit panel menjadi lembaran hampir penuh; di layar lebar tetap
 *   panel ringkas.
 * - Animasi dimatikan lewat CSS saat perangkat meminta gerak minimal
 *   (`prefers-reduced-motion`), bukan dengan menebak di JavaScript.
 */

type Rujukan = { slug: string; nama: string };
type Baris = {
  kunci: number;
  peran: "pengguna" | "asisten";
  teks: string;
  rujukan?: Rujukan[];
  galat?: boolean;
};

const SARAN: { teks: string; Ikon: (sifat: { ukuran?: number }) => ReactElement }[] = [
  { teks: "Proyek mana yang berstatus anomali?", Ikon: IkonPeringatan },
  { teks: "Apa arti status Waspada?", Ikon: IkonInfo },
  { teks: "Bagaimana cara melaporkan proyek?", Ikon: IkonKamera },
  { teks: "Mengapa progres warga dan pemerintah berbeda?", Ikon: IkonBanding },
];

const BATAS_PESAN = 500;

export function AsistenTelusur() {
  const [terbuka, setTerbuka] = useState(false);
  const [pesan, setPesan] = useState("");
  const [baris, setBaris] = useState<Baris[]>([]);
  const [memuat, setMemuat] = useState(false);
  const [belumAktif, setBelumAktif] = useState(false);

  const pemicuRef = useRef<HTMLButtonElement | null>(null);
  const panelRef = useRef<HTMLElement | null>(null);
  const isiRef = useRef<HTMLDivElement | null>(null);
  const tulisRef = useRef<HTMLTextAreaElement | null>(null);
  const kunciRef = useRef(0);
  /** Pengguna sedang membaca bagian atas: jangan paksa gulir ke bawah. */
  const dibacaManualRef = useRef(false);
  /** Menandai bahwa fokus harus dikembalikan ke pemicu begitu ia muncul lagi. */
  const kembalikanFokusRef = useRef(false);

  // Pemicu baru ada di DOM setelah panel ditutup, jadi `pemicuRef.current` masih
  // null saat tombol tutup ditekan. Karena itu fokus dikembalikan lewat efek ini,
  // bukan langsung di dalam penangan klik — tanpa ini fokus jatuh ke <body> dan
  // pengguna papan tik kehilangan tempatnya.
  useEffect(() => {
    if (terbuka || !kembalikanFokusRef.current) return;
    kembalikanFokusRef.current = false;
    pemicuRef.current?.focus();
  }, [terbuka]);

  const tutup = useCallback(() => {
    kembalikanFokusRef.current = true;
    setTerbuka(false);
  }, []);

  const gulirKeBawah = useCallback((paksa: boolean) => {
    const isi = isiRef.current;
    if (isi === null) return;
    if (!paksa && dibacaManualRef.current) return;
    isi.scrollTop = isi.scrollHeight;
  }, []);

  /** Riwayat yang dikirim ke server: hanya enam baris terakhir tanpa galat. */
  const riwayatUntukServer = useCallback(
    () =>
      baris
        .filter((b) => b.galat !== true)
        .slice(-6)
        .map((b) => ({ peran: b.peran, isi: b.teks })),
    [baris],
  );

  const tanya = useCallback(
    async (teksMentah: string) => {
      const teks = teksMentah.trim();
      if (teks === "" || memuat) return;

      const riwayat = riwayatUntukServer();
      kunciRef.current += 1;
      const kunciPengguna = kunciRef.current;
      setBaris((b) => [...b, { kunci: kunciPengguna, peran: "pengguna", teks }]);
      setPesan("");
      dibacaManualRef.current = false;
      setMemuat(true);

      try {
        const jawab = await fetch("/api/asisten", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ pesan: teks, riwayat }),
        });
        const isi = (await jawab.json()) as { jawaban?: string; tersedia?: boolean; rujukan?: Rujukan[] };
        const balasan =
          typeof isi.jawaban === "string" && isi.jawaban !== "" ? isi.jawaban : "Asisten tidak memberi jawaban.";
        setBelumAktif(isi.tersedia === false);
        kunciRef.current += 1;
        setBaris((b) => [
          ...b,
          {
            kunci: kunciRef.current,
            peran: "asisten",
            teks: balasan,
            rujukan: isi.rujukan,
            galat: jawab.ok === false,
          },
        ]);
      } catch {
        kunciRef.current += 1;
        setBaris((b) => [
          ...b,
          {
            kunci: kunciRef.current,
            peran: "asisten",
            teks: "Tidak bisa menghubungi asisten. Periksa koneksi lalu coba lagi.",
            galat: true,
          },
        ]);
      } finally {
        setMemuat(false);
      }
    },
    [memuat, riwayatUntukServer],
  );

  // Gulir setelah pesan baru, kecuali pengguna sedang membaca bagian atas.
  useLayoutEffect(() => {
    if (terbuka) gulirKeBawah(false);
  }, [baris, memuat, terbuka, gulirKeBawah]);

  // Kunci gulir latar HANYA saat panel menjadi lembaran hampir penuh (ponsel),
  // supaya halaman di belakang tidak ikut bergerak saat panel terbuka.
  useEffect(() => {
    if (!terbuka) return;
    const sempit = window.matchMedia("(max-width: 640px)");
    const atur = () => {
      document.body.style.overflow = sempit.matches ? "hidden" : "";
    };
    atur();
    sempit.addEventListener("change", atur);
    return () => {
      sempit.removeEventListener("change", atur);
      document.body.style.overflow = "";
    };
  }, [terbuka]);

  // Escape menutup panel dan mengembalikan fokus ke pemicunya.
  useEffect(() => {
    if (!terbuka) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        kembalikanFokusRef.current = true;
        setTerbuka(false);
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [terbuka]);

  // Fokus awal: di layar lebar ke kotak tulis, di ponsel ke tombol tutup supaya
  // papan tik tidak terbuka sendiri dan menutupi percakapan.
  useEffect(() => {
    if (!terbuka) return;
    const sempit = window.matchMedia("(max-width: 640px)").matches;
    const sasaran = sempit ? panelRef.current?.querySelector<HTMLButtonElement>(".asisten-tutup") : tulisRef.current;
    sasaran?.focus();
  }, [terbuka]);

  /** Menyesuaikan tinggi kotak tulis sampai batas wajar. */
  const sesuaikanTinggi = useCallback(() => {
    const el = tulisRef.current;
    if (el === null) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 132)}px`;
  }, []);

  useEffect(() => {
    sesuaikanTinggi();
  }, [pesan, sesuaikanTinggi]);

  const mulaiBaru = useCallback(() => {
    setBaris([]);
    setPesan("");
    setBelumAktif(false);
    dibacaManualRef.current = false;
    tulisRef.current?.focus();
  }, []);

  const kosong = baris.length === 0;

  return (
    <div className="asisten">
      {terbuka ? (
        <section
          ref={panelRef}
          className="asisten-panel"
          role="dialog"
          aria-modal="true"
          aria-labelledby="asisten-judul"
        >
          <header className="asisten-kepala">
            <span className="asisten-identitas" aria-hidden="true">
              <IkonAsisten ukuran={17} />
            </span>
            <span className="asisten-judul-blok">
              <span className="asisten-judul" id="asisten-judul">
                Asisten Telusur
              </span>
              <span className="asisten-catatan">Asisten informasi pembangunan</span>
            </span>
            <span className="asisten-aksi">
              <button
                type="button"
                className="asisten-tombol-ikon"
                onClick={mulaiBaru}
                aria-label="Mulai percakapan baru"
                title="Mulai percakapan baru"
              >
                <IkonPercakapanBaru />
              </button>
              <button
                type="button"
                className="asisten-tombol-ikon asisten-tutup"
                onClick={tutup}
                aria-label="Tutup asisten"
                title="Tutup asisten"
              >
                <IkonTutup />
              </button>
            </span>
          </header>

          <div
            className="asisten-isi"
            ref={isiRef}
            onScroll={() => {
              const isi = isiRef.current;
              if (isi === null) return;
              dibacaManualRef.current = isi.scrollHeight - isi.scrollTop - isi.clientHeight > 48;
            }}
          >
            {kosong && (
              <div className="asisten-sambut">
                <span className="asisten-sambut-ikon" aria-hidden="true">
                  <IkonAsisten ukuran={20} />
                </span>
                <h2>Halo! Ada yang bisa dibantu?</h2>
                <p>Jelajahi informasi proyek pembangunan dan pahami hasil pemantauan bersama Telusur.</p>
                <div className="asisten-saran">
                  {SARAN.map(({ teks, Ikon }) => (
                    <button key={teks} type="button" onClick={() => void tanya(teks)}>
                      <Ikon />
                      <span>{teks}</span>
                      <span className="asisten-saran-panah" aria-hidden="true">
                        <IkonPanahKanan />
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {baris.map((b) =>
              b.peran === "pengguna" ? (
                <div className="asisten-baris asisten-baris-pengguna" key={b.kunci}>
                  <p className="asisten-ucap">{b.teks}</p>
                </div>
              ) : (
                <div className="asisten-baris asisten-baris-asisten" key={b.kunci}>
                  {b.galat === true ? (
                    <p className="asisten-galat" role="alert">
                      {b.teks}
                    </p>
                  ) : (
                    <JawabanAsisten teks={b.teks} />
                  )}
                  {b.rujukan !== undefined && b.rujukan.length > 0 && (
                    <div className="asisten-rujukan">
                      {b.rujukan.map((r) => (
                        <a key={r.slug} href={`/proyek/${r.slug}`}>
                          {r.nama}
                        </a>
                      ))}
                    </div>
                  )}
                </div>
              ),
            )}

            {memuat && (
              <div className="asisten-baris asisten-baris-asisten">
                <p className="asisten-menunggu">
                  <span className="asisten-titik" aria-hidden="true" />
                  <span className="asisten-titik" aria-hidden="true" />
                  <span className="asisten-titik" aria-hidden="true" />
                  <span className="visually-hidden" role="status">
                    Asisten sedang menyusun jawaban
                  </span>
                </p>
              </div>
            )}
          </div>

          {belumAktif && (
            <p className="asisten-nonaktif">
              Asisten berbasis AI belum diaktifkan di pemasangan ini. Informasi proyek tetap lengkap di halaman
              Jelajahi Proyek dan Metodologi.
            </p>
          )}

          <div className="asisten-tulis">
            <form
              className="asisten-kotak"
              onSubmit={(e) => {
                e.preventDefault();
                void tanya(pesan);
              }}
            >
              <label className="visually-hidden" htmlFor="asisten-pesan">
                Tulis pertanyaan Anda
              </label>
              <textarea
                id="asisten-pesan"
                ref={tulisRef}
                rows={1}
                maxLength={BATAS_PESAN}
                value={pesan}
                placeholder="Tanyakan sesuatu tentang proyek..."
                onChange={(e) => setPesan(e.target.value)}
                onKeyDown={(e) => {
                  // Enter mengirim; Shift+Enter menambah baris. Di perangkat
                  // sentuh, Enter dibiarkan menambah baris karena tombol kirim
                  // lebih nyaman ditekan di sana.
                  const sentuh = window.matchMedia("(pointer: coarse)").matches;
                  if (e.key === "Enter" && !e.shiftKey && !sentuh) {
                    e.preventDefault();
                    void tanya(pesan);
                  }
                }}
              />
              <button
                type="submit"
                className="asisten-kirim"
                disabled={memuat || pesan.trim() === ""}
                aria-label="Kirim pertanyaan"
                title="Kirim"
              >
                <IkonKirim />
              </button>
            </form>
            <p className="asisten-bawah">
              AI dapat membuat kesalahan. Periksa informasi penting.
              <span className="asisten-privasi"> Riwayat hanya tersimpan di peramban ini.</span>
            </p>
          </div>
        </section>
      ) : (
        <>
          <button
            ref={pemicuRef}
            type="button"
            className="asisten-pemicu"
            onClick={() => setTerbuka(true)}
            aria-label="Asisten Telusur"
            aria-expanded={false}
          >
            <IkonAsisten ukuran={22} />
          </button>
          <span className="asisten-tooltip" aria-hidden="true">
            Asisten Telusur
          </span>
        </>
      )}
    </div>
  );
}
