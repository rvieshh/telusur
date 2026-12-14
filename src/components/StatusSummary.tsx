import { formatPercent, formatProgressPointDifference, formatRupiah } from "@/projects/format";
import { statusDisplayOrder, statusPresentation } from "@/projects/presentation";
import type { ProjectListItem } from "@/projects/queries";
import type { MonitoringStatus } from "@/domain/types";

/**
 * Ringkasan sebaran status.
 *
 * Angka-angka di sini dihitung dari data yang sama dengan yang dipakai peta,
 * jadi tidak mungkin berbeda dari yang dilihat pengguna di peta.
 */
export function StatusSummary({ projects }: { projects: ProjectListItem[] }) {
  const countsByStatus = new Map<MonitoringStatus, number>();
  for (const status of statusDisplayOrder) {
    countsByStatus.set(status, 0);
  }
  for (const project of projects) {
    countsByStatus.set(project.status, (countsByStatus.get(project.status) ?? 0) + 1);
  }

  const totalBudget = projects.reduce((sum, project) => sum + project.budgetAllocation, 0);
  const totalReports = projects.reduce((sum, project) => sum + project.eligibleReportCount, 0);

  const largestGaps = [...projects]
    .filter((project) => project.progressGap !== null)
    .sort((left, right) => Math.abs(right.progressGap ?? 0) - Math.abs(left.progressGap ?? 0))
    .slice(0, 5);

  return (
    <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,420px)_minmax(0,1fr)]">
      <div className="rounded-panel border border-hairline bg-surface p-5">
        <h3 className="text-[15px] font-semibold text-ink">Sebaran status</h3>
        <p className="mt-1 text-[13px] text-muted">
          Dari {projects.length} proyek yang dipantau, {totalReports} laporan warga sudah masuk
          hitungan.
        </p>

        <ul className="mt-5 space-y-4">
          {statusDisplayOrder.map((status) => {
            const count = countsByStatus.get(status) ?? 0;
            const share = projects.length === 0 ? 0 : Math.round((count / projects.length) * 100);
            const presentation = statusPresentation[status];

            return (
              <li key={status}>
                <div className="flex items-baseline justify-between gap-3">
                  <span className={`text-[13px] font-medium ${presentation.textClass}`}>
                    {presentation.label}
                  </span>
                  <span className="text-[13px] text-ink tabular-nums">
                    {count} proyek &middot; {share}%
                  </span>
                </div>
                <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-canvas">
                  <div
                    className={`h-full rounded-full ${presentation.dotClass}`}
                    style={{ width: `${share}%` }}
                  />
                </div>
                <p className="mt-1 text-[12px] text-muted">{presentation.meaning}</p>
              </li>
            );
          })}
        </ul>

        {/* Tanpa garis pemisah di atas: batasnya ditandai jarak, bukan garis. */}
        <dl className="mt-7 space-y-2 text-[13px]">
          <div className="flex items-baseline justify-between gap-3">
            <dt className="text-muted">Total pagu dipantau</dt>
            <dd className="text-ink tabular-nums">{formatRupiah(totalBudget)}</dd>
          </div>
        </dl>
      </div>

      <div className="rounded-panel border border-hairline p-5">
        <h3 className="text-[15px] font-semibold text-ink">Selisih terbesar</h3>
        <p className="mt-1 text-[13px] text-muted">
          Lima proyek dengan jarak terjauh antara progress resmi dan estimasi warga.
        </p>

        <ul className="mt-5 divide-y divide-hairline">
          {largestGaps.map((project) => {
            const presentation = statusPresentation[project.status];
            return (
              <li key={project.id} className="flex items-start justify-between gap-4 py-3">
                <div className="min-w-0">
                  <p className="text-[14px] font-medium text-ink">{project.name}</p>
                  <p className="mt-0.5 text-[12px] text-muted">
                    {project.kecamatan} &middot; resmi {project.officialProgress}% &middot; warga{" "}
                    {formatPercent(project.communityProgress)}
                  </p>
                </div>
                <span className={`shrink-0 text-[13px] font-semibold tabular-nums ${presentation.textClass}`}>
                  {formatProgressPointDifference(project.progressGap)}
                </span>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
