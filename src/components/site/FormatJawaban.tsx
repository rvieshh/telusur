"use client";

import type { ReactNode } from "react";

import { bagiBlok, type BagianTeks } from "@/asisten/format";

/**
 * Perender jawaban asisten.
 *
 * Struktur jawaban diurai oleh `src/asisten/format.ts`; di sini strukturnya
 * dirender sebagai ELEMEN React — bukan lewat `dangerouslySetInnerHTML`. Ini
 * keputusan keamanan, bukan selera: isi jawaban berasal dari model, dan
 * menyisipkannya sebagai HTML membuka jalan suntikan. Dengan elemen React,
 * seluruh isi otomatis diloloskan (escaped), termasuk bila model menulis
 * `<script>`.
 */
function Potongan({ bagian }: { bagian: BagianTeks }): ReactNode {
  if (bagian.jenis === "tebal") return <strong>{bagian.isi}</strong>;
  if (bagian.jenis === "miring") return <em>{bagian.isi}</em>;
  if (bagian.jenis === "kode") return <code>{bagian.isi}</code>;
  return bagian.isi;
}

function Isi({ bagian }: { bagian: BagianTeks[] }) {
  return (
    <>
      {bagian.map((b, i) => (
        <Potongan key={i} bagian={b} />
      ))}
    </>
  );
}

/** Menampilkan jawaban asisten dengan format rapi dan tetap aman. */
export function JawabanAsisten({ teks }: { teks: string }) {
  const blok = bagiBlok(teks);

  return (
    <div className="asisten-format">
      {blok.map((b, i) =>
        b.jenis === "paragraf" ? (
          <p key={i}>
            <Isi bagian={b.isi} />
          </p>
        ) : b.berurut ? (
          <ol key={i} start={b.mulai}>
            {b.butir.map((butir, j) => (
              <li key={j}>
                <Isi bagian={butir} />
              </li>
            ))}
          </ol>
        ) : (
          <ul key={i}>
            {b.butir.map((butir, j) => (
              <li key={j}>
                <Isi bagian={butir} />
              </li>
            ))}
          </ul>
        ),
      )}
    </div>
  );
}
