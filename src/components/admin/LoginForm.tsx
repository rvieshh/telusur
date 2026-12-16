"use client";

import { useState } from "react";
import { useFormStatus } from "react-dom";

import { masukAction } from "@/app/admin/login/actions";

/**
 * Formulir masuk administrator.
 *
 * Bidikan yang ditampilkan hanyalah bantuan tulis: keputusan masuk sepenuhnya
 * di server. Pesan galat dari server ditampilkan apa adanya, dan pesannya sama
 * untuk email yang terdaftar maupun yang tidak.
 */
export function LoginForm({ pesanAwal }: { pesanAwal: string | null }) {
  const [pesan, setPesan] = useState<string | null>(pesanAwal);
  const [lihatSandi, setLihatSandi] = useState(false);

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
      <label className="admin-bidang">
        <span>Email</span>
        <input
          type="email"
          name="email"
          autoComplete="username"
          required
          aria-describedby={pesan !== null ? "galat-masuk" : undefined}
        />
      </label>

      <label className="admin-bidang">
        <span>Kata sandi</span>
        <span className="admin-sandi">
          <input
            type={lihatSandi ? "text" : "password"}
            name="sandi"
            autoComplete="current-password"
            required
            aria-describedby={pesan !== null ? "galat-masuk" : undefined}
          />
          <button
            type="button"
            className="admin-sandi-tombol"
            onClick={() => setLihatSandi((v) => !v)}
            aria-pressed={lihatSandi}
          >
            {lihatSandi ? "Sembunyikan" : "Lihat"}
          </button>
        </span>
      </label>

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
    <button type="submit" className="btn btn-primary admin-tombol-masuk" disabled={pending}>
      {pending ? "Memeriksa..." : "Masuk"}
    </button>
  );
}
