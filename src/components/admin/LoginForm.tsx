"use client";

import { useState } from "react";
import { useFormStatus } from "react-dom";

import { masukAction } from "@/app/admin/login/actions";
import { IkonMata, IkonMataTertutup } from "@/components/ui/Ikon";

/**
 * Formulir masuk administrator.
 *
 * Bidikan yang ditampilkan hanyalah bantuan tulis: keputusan masuk sepenuhnya
 * di server. Pesan galat dari server ditampilkan apa adanya, dan pesannya sama
 * untuk email yang terdaftar maupun yang tidak.
 *
 * Label dipisah dari kendalinya (`htmlFor` + `id`) dan tidak membungkus keduanya:
 * tombol lihat-sandi berada di dalam pembungkus kendali, dan kendali interaktif
 * di dalam label membuat satu klik bisa memicu dua aksi sekaligus.
 */
export function LoginForm({ pesanAwal }: { pesanAwal: string | null }) {
  const [pesan, setPesan] = useState<string | null>(pesanAwal);
  const [lihatSandi, setLihatSandi] = useState(false);

  const adaGalat = pesan !== null;

  return (
    <form
      className="admin-masuk-form"
      action={async (formData: FormData) => {
        const galat = await masukAction(pesan, formData);
        if (galat !== null) {
          setPesan(galat);
        }
      }}
    >
      <div className="admin-bidang">
        <label htmlFor="email-admin">Email</label>
        <input
          id="email-admin"
          type="email"
          name="email"
          autoComplete="username"
          inputMode="email"
          autoCapitalize="none"
          spellCheck={false}
          enterKeyHint="next"
          required
          aria-invalid={adaGalat || undefined}
          aria-describedby={adaGalat ? "galat-masuk" : undefined}
        />
      </div>

      <div className="admin-bidang">
        <label htmlFor="sandi-admin">Kata sandi</label>
        <span className="admin-sandi">
          <input
            id="sandi-admin"
            type={lihatSandi ? "text" : "password"}
            name="sandi"
            autoComplete="current-password"
            enterKeyHint="go"
            required
            aria-invalid={adaGalat || undefined}
            aria-describedby={adaGalat ? "galat-masuk" : undefined}
          />
          <button
            type="button"
            className="admin-sandi-tombol"
            onClick={() => setLihatSandi((v) => !v)}
            aria-label={lihatSandi ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"}
            aria-pressed={lihatSandi}
          >
            {lihatSandi ? <IkonMataTertutup /> : <IkonMata />}
          </button>
        </span>
      </div>

      {pesan !== null && (
        <p className="admin-galat" id="galat-masuk" role="alert">
          {pesan}
        </p>
      )}

      <TombolMasuk />
    </form>
  );
}

/** Keadaan memuat dipisah supaya useFormStatus bisa dipakai di dalam form. */
function TombolMasuk() {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      className="btn btn-primary admin-tombol-masuk"
      disabled={pending}
      aria-busy={pending}
    >
      {pending ? "Memeriksa..." : "Masuk"}
    </button>
  );
}
