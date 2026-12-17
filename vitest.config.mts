import { fileURLToPath } from "node:url";

import { defineConfig } from "vitest/config";

export default defineConfig({
  // Transformasi JSX untuk berkas .tsx yang diimpor berkas uji. Tanpa ini vitest
  // menolak merender komponen ber-JSX ("invalid JS syntax") karena tsconfig
  // memakai `jsx: preserve` untuk Next.js.
  // `tsconfigRaw` WAJIB: tsconfig proyek memakai `jsx: preserve` untuk Next.js,
  // dan tanpa paksaan ini esbuild membiarkan JSX apa adanya sehingga berkas .tsx
  // yang diimpor uji gagal diurai.
  esbuild: { jsx: "automatic", tsconfigRaw: { compilerOptions: { jsx: "react-jsx", target: "es2022" } } },
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
  test: {
    environment: "node",
    include: ["src/**/*.test.ts"],
  },
});
