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

  const finalDocumentCount = data.recentRabs.filter((r) => r.status === RabStatus.FINAL).length;
  const averageBudgetPerProject =
    data.totalProjects > 0 ? Math.round(data.totalPlannedBudget / data.totalProjects) : 0;

  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <StatCard
        emphasis="hero"
        title="Total Estimasi RAB"
        value={formatCurrency(data.totalPlannedBudget)}
        icon={<Wallet className="h-5 w-5" aria-hidden="true" />}
        subtitle={`Dari ${data.totalProjects} RAB terdaftar`}
      />

      <StatCard
        title="RAB Terdaftar"
        value={data.totalProjects}
        icon={<FolderKanban className="h-5 w-5" aria-hidden="true" />}
        tone="blue"
        subtitle={`Aktif ${data.activeProjects} • Selesai ${data.completedProjects}`}
        badge={
          <span className="font-medium tabular-nums text-primary">{activeRatio}% aktif</span>
        }
        progressPercent={activeRatio}
        secondaryProgressPercent={completedRatio}
      />

      <StatCard
        title="Dokumen Rincian"
        value={data.totalRabDocuments}
        icon={<FileSpreadsheet className="h-5 w-5" aria-hidden="true" />}
        tone="royal"
        subtitle="Dokumen RAB tersimpan"
        badge={
          finalDocumentCount > 0 ? (
            <span className="inline-flex items-center rounded-md bg-blue-50 dark:bg-blue-950/60 px-1.5 py-0.5 text-[11px] font-medium text-primary">
              {finalDocumentCount} final
            </span>
          ) : undefined
        }
      />

      <StatCard
        title="Rata-rata per RAB"
        value={formatCurrency(averageBudgetPerProject)}
        icon={<Calculator className="h-5 w-5" aria-hidden="true" />}
        tone="amber"
        subtitle="Total estimasi dibagi jumlah RAB"
      />
    </div>
  );
}
