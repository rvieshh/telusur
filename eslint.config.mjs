// Konfigurasi ESLint minimal (flat config) — Next 15 + ESLint 9.
//
// Aturan yang dipakai: preset rekomendasi Next core-web-vitals (aksesibilitas,
// praktik React/Next). Direktori hasil build dan skrip uji diabaikan.
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { FlatCompat } from "@eslint/eslintrc";

const akar = dirname(fileURLToPath(import.meta.url));
const compat = new FlatCompat({ baseDirectory: akar });

const konfigurasi = [
  ...compat.extends("next/core-web-vitals"),
  {
    ignores: [".next/**", "node_modules/**", "next-env.d.ts", "scripts/**"],
  },
  {
    rules: {
      // Diperiksa manual sebagai gerbang rilis; jangan gagalkan lint karenanya.
      "@next/next/no-img-element": "off",
    },
  },
];

export default konfigurasi;
