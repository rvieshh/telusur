/**
 * Footer memuat dua hal yang wajib ada menurut brief: pernyataan bahwa data
 * yang tampil adalah simulasi, dan penegasan bahwa Telusur tidak menyimpulkan
 * korupsi atau pelanggaran hukum.
 */
export function SiteFooter() {
  return (
    <footer className="mt-16 border-t border-hairline bg-surface">
      <div className="mx-auto max-w-[1298px] px-4 py-10 md:px-6">
        <div className="grid gap-8 md:grid-cols-[1.5fr_1fr]">
          <div>
            <p className="text-[15px] font-medium text-ink">Telusur</p>
            <p className="mt-2 max-w-[52ch] text-sm leading-relaxed">
              Telusur membandingkan progress resmi sebuah proyek infrastruktur dengan estimasi
              yang dihitung dari bukti lapangan warga. Semua yang keluar dari sistem ini adalah
              indikator pemantauan, bukan kesimpulan hukum.
            </p>
          </div>

          <dl className="space-y-3 text-sm">
            <div>
              <dt className="font-medium text-ink">Sumber data</dt>
              <dd>Data simulasi Techcomfest 2027 (tidak ada proyek pemerintah yang asli)</dd>
            </div>
            <div>
              <dt className="font-medium text-ink">Batas sistem</dt>
              <dd>
                Foto bukti tidak membuktikan keaslian lokasi atau waktu. Telusur menyatakannya
                terbuka di halaman Metodologi.
              </dd>
            </div>
          </dl>
        </div>

        <p className="mt-8 border-t border-hairline pt-6 text-[13px] text-muted">
          Data simulasi untuk keperluan demonstrasi. Dibuat untuk TECHCOMFEST 2027, Sub-Tema 1 —
          Smart Governance &amp; Public Service (SDG 16).
        </p>
      </div>
    </footer>
  );
}
