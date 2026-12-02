import { FileSpreadsheet, FolderKanban, Calculator, Wallet } from "lucide-react";
import { RabStatus, type DashboardSummary } from "@rab/shared-types";
import { formatCurrency } from "@/utils/formatters";
import { StatCard } from "@/components/shared/StatCard";

interface DashboardKpiCardsProps {
  data: DashboardSummary;
  absorptionPercent?: number;
}

export function DashboardKpiCards({ data }: DashboardKpiCardsProps) {
  const activeRatio =
    data.totalProjects > 0 ? Math.round((data.activeProjects / data.totalProjects) * 100) : 0;
  const completedRatio =
    data.totalProjects > 0 ? Math.round((data.completedProjects / data.totalProjects) * 100) : 0;

  const recentFinalCount = data.recentRabs.filter((r) => r.status === RabStatus.FINAL).length;
  const averageBudgetPerProject =
    data.totalProjects > 0 ? Math.round(data.totalPlannedBudget / data.totalProjects) : 0;

  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <StatCard
        title="Total Proyek Kantor"
        value={data.totalProjects}
        icon={<FolderKanban className="h-5 w-5" />}
        tone="blue"
        subtitle={`Aktif: ${data.activeProjects} • Selesai: ${data.completedProjects}`}
        badge={<span className="font-medium tabular-nums text-primary">{activeRatio}% aktif</span>}
        progressPercent={activeRatio}
        secondaryProgressPercent={completedRatio}
      />

      <StatCard
        title="Rincian Anggaran Kantor"
        value={data.totalRabDocuments}
        icon={<FileSpreadsheet className="h-5 w-5" />}
        tone="royal"
        subtitle="Dokumen anggaran terdaftar"
        badge={
          <span className="inline-flex items-center rounded-md bg-blue-50 dark:bg-blue-950/60 px-1.5 py-0.5 text-[11px] font-medium text-primary">
            {recentFinalCount} Aktif
          </span>
        }
        progressPercent={
          data.totalRabDocuments > 0
            ? Math.max(
                15,
                Math.min(100, (recentFinalCount / Math.max(1, data.recentRabs.length)) * 100),
              )
            : 0
        }
      />

      <StatCard
        title="Total Estimasi Anggaran"
        value={formatCurrency(data.totalPlannedBudget)}
        icon={<Wallet className="h-5 w-5" />}
        tone="navy"
        subtitle="Akumulasi total harga proyek"
        badge={
          <span className="font-medium text-slate-700 dark:text-slate-300 tabular-nums">
            Total RAB
          </span>
        }
        progressPercent={data.totalPlannedBudget > 0 ? 100 : 0}
      />

      <StatCard
        title="Rata-rata / Proyek"
        value={formatCurrency(averageBudgetPerProject)}
        icon={<Calculator className="h-5 w-5" />}
        tone="amber"
        subtitle="Estimasi rata-rata per proyek"
        badge={
          <span className="rounded-md bg-amber-50 dark:bg-amber-950/60 px-1.5 py-0.5 text-[11px] font-semibold tabular-nums text-amber-700 dark:text-amber-300">
            {data.totalProjects} proyek
          </span>
        }
        progressPercent={averageBudgetPerProject > 0 ? 100 : 0}
      />
    </div>
  );
}
