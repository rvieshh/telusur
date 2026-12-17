"use client";

import { useEffect, useRef, useState } from "react";

import { JawabanAsisten } from "@/components/site/FormatJawaban";

/**
 * Asisten Telusur — panel percakapan ringkas.
 *
 * Percakapan bersifat SEMENTARA: seluruh riwayat hanya hidup di komponen ini dan
 * tidak disimpan di server. Asisten hanya membaca data publik lewat
 * `/api/asisten` dan tidak bisa melakukan tindakan administratif apa pun.
 *
 * Tombolnya sengaja kecil dan diletakkan di kanan bawah supaya tidak menutupi
 * aksi pelaporan, navigasi, pencarian, atau dialog penampil bukti.
 */

type Rujukan = { slug: string; nama: string };
type Gelembung = { peran: "pengguna" | "asisten"; teks: string; rujukan?: Rujukan[]; galat?: boolean };

const SARAN = [
  "Proyek mana yang berstatus anomali?",
  "Apa arti status Waspada?",
  "Bagaimana cara melaporkan proyek?",
  "Mengapa progres warga dan pemerintah berbeda?",
];

const SAPAAN: Gelembung = {
  peran: "asisten",
  teks:
    "Halo! Saya dapat membantu Anda memahami informasi proyek, status pemantauan, dan cara melaporkan kondisi pembangunan di sekitar Anda.",
};

export function AsistenTelusur() {
  const [terbuka, setTerbuka] = useState(false);
  const [pesan, setPesan] = useState("");
  const [gelembung, setGelembung] = useState<Gelembung[]>([SAPAAN]);
  const [memuat, setMemuat] = useState(false);
  const [belumAktif, setBelumAktif] = useState(false);
  const kotakAkhir = useRef<HTMLDivElement | null>(null);
  const pemicu = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (terbuka && kotakAkhir.current !== null) {
      kotakAkhir.current.scrollIntoView({ block: "end" });
    }
  }, [gelembung, terbuka]);

  useEffect(() => {
    if (!terbuka) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setTerbuka(false);
        pemicu.current?.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [terbuka]);

  async function tanya(teksMentah: string) {
    const teks = teksMentah.trim();
    if (teks === "" || memuat) return;

    const riwayat = gelembung
      .filter((g) => g.galat !== true)
      .slice(-6)
      .map((g) => ({ peran: g.peran, isi: g.teks }));
    setGelembung((g) => [...g, { peran: "pengguna", teks }]);
    setPesan("");
    setMemuat(true);

    try {
      const jawab = await fetch("/api/asisten", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ pesan: teks, riwayat }),
      });
      const isi = (await jawab.json()) as { jawaban?: string; tersedia?: boolean; rujukan?: Rujukan[] };
      const balasan = typeof isi.jawaban === "string" && isi.jawaban !== "" ? isi.jawaban : "Asisten tidak memberi jawaban.";
      setBelumAktif(isi.tersedia === false);
      setGelembung((g) => [...g, { peran: "asisten", teks: balasan, rujukan: isi.rujukan, galat: jawab.ok === false }]);
    } catch {
      setGelembung((g) => [
        ...g,
        { peran: "asisten", teks: "Tidak bisa menghubungi asisten. Periksa koneksi lalu coba lagi.", galat: true },
      ]);
    } finally {
      setMemuat(false);
    }
  }

  return (
    <div className="asisten">
      {terbuka ? (
        <section className="asisten-panel" role="dialog" aria-label="Asisten Telusur">
          <header className="asisten-kepala">
            <div>
              <p className="asisten-judul">Asisten Telusur</p>
              <p className="asisten-catatan">Jawaban diambil dari data publik proyek dan halaman metodologi.</p>
            </div>
            <button
              type="button"
              className="asisten-ikon"
              aria-label="Tutup asisten"
              onClick={() => {
                setTerbuka(false);
                pemicu.current?.focus();
              }}
            >
              ✕
            </button>
          </header>

          <div className="asisten-isi">
            {gelembung.map((g, i) => (
              <div key={i} className={`asisten-gelembung asisten-${g.peran}${g.galat === true ? " is-galat" : ""}`}>
                <JawabanAsisten teks={g.teks} />
                {g.rujukan !== undefined && g.rujukan.length > 0 && (
                  <p className="asisten-rujukan">
                    {g.rujukan.map((r) => (
                      <a key={r.slug} href={`/proyek/${r.slug}`}>
                        {r.nama}
                      </a>
                    ))}
                  </p>
                )}
              </div>
            ))}

            {gelembung.length === 1 && (
              <div className="asisten-saran">
                <p>Pertanyaan yang sering ditanyakan:</p>
                <ul>
                  {SARAN.map((s) => (
                    <li key={s}>
                      <button type="button" onClick={() => void tanya(s)}>
                        {s}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {memuat && (
              <p className="asisten-memuat" role="status">
                Asisten sedang membaca data proyek...
              </p>
            )}
            <div ref={kotakAkhir} />
          </div>

          {belumAktif && (
            <p className="asisten-catatan asisten-nonaktif">
              Asisten berbasis AI belum diaktifkan di pemasangan ini. Informasi proyek tetap lengkap di
              halaman Jelajahi Proyek dan Metodologi.
            </p>
          )}

          <form
            className="asisten-input"
            onSubmit={(e) => {
              e.preventDefault();
              void tanya(pesan);
            }}
          >
            <label className="visually-hidden" htmlFor="asisten-pesan">
              Tulis pertanyaan Anda
            </label>
            <input
              id="asisten-pesan"
              type="text"
              maxLength={500}
              value={pesan}
              placeholder="Tulis pertanyaan tentang proyek atau status..."
              onChange={(e) => setPesan(e.target.value)}
            />
            <button type="submit" className="btn btn-primary" disabled={memuat || pesan.trim() === ""}>
              Kirim
            </button>
          </form>

          <div className="asisten-kaki">
            <button
              type="button"
              className="asisten-ulang"
              onClick={() => {
                setGelembung([SAPAAN]);
                setPesan("");
                setBelumAktif(false);
              }}
            >
              Mulai percakapan baru
            </button>
            <span className="asisten-catatan">Riwayat hanya tersimpan di peramban ini.</span>
          </div>
        </section>
      ) : (
        <button
          ref={pemicu}
          type="button"
          className="asisten-pemicu"
          onClick={() => setTerbuka(true)}
          aria-expanded={false}
        >
          <span aria-hidden="true">◆</span> Asisten
        </button>
      )}
    </div>
  );
}
