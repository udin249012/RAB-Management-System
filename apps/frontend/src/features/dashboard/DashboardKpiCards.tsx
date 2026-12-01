import { FileSpreadsheet, FolderKanban, TrendingUp, Wallet } from "lucide-react";
import { RabStatus, type DashboardSummary } from "@rab/shared-types";
import { formatCurrency } from "@/utils/formatters";
import { cn } from "@/lib/utils";
import { StatCard } from "@/components/shared/StatCard";

interface DashboardKpiCardsProps {
  data: DashboardSummary;
  absorptionPercent?: number;
}

export function DashboardKpiCards({ data, absorptionPercent }: DashboardKpiCardsProps) {
  const activeRatio =
    data.totalProjects > 0 ? Math.round((data.activeProjects / data.totalProjects) * 100) : 0;
  const completedRatio =
    data.totalProjects > 0 ? Math.round((data.completedProjects / data.totalProjects) * 100) : 0;

  const computedAbsorption =
    absorptionPercent !== undefined
      ? absorptionPercent
      : data.totalPlannedBudget > 0
        ? Math.round((data.totalRealizedCost / data.totalPlannedBudget) * 1000) / 10
        : 0;

  const isOverBudget = data.remainingBudget < 0;
  const recentFinalCount = data.recentRabs.filter((r) => r.status === RabStatus.FINAL).length;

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
            {recentFinalCount} Final (terbaru)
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
        title="Total Alokasi Anggaran"
        value={formatCurrency(data.totalPlannedBudget)}
        icon={<Wallet className="h-5 w-5" />}
        tone="navy"
        subtitle="Akumulasi RAB berstatus Final"
        badge={
          <span className="font-medium text-slate-700 dark:text-slate-300 tabular-nums">
            100% pagu
          </span>
        }
        progressPercent={data.totalPlannedBudget > 0 ? 100 : 0}
      />

      <StatCard
        title="Realisasi & Sisa Anggaran"
        value={formatCurrency(data.totalRealizedCost)}
        icon={<TrendingUp className="h-5 w-5" />}
        tone={isOverBudget ? "danger" : "amber"}
        subtitle={
          <span className={cn(isOverBudget && "text-destructive font-semibold")}>
            Sisa: {formatCurrency(data.remainingBudget)}
          </span>
        }
        badge={
          <span
            className={cn(
              "rounded-md px-1.5 py-0.5 text-[11px] font-semibold tabular-nums",
              isOverBudget
                ? "bg-destructive/10 text-destructive"
                : "bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300",
            )}
          >
            Serapan {computedAbsorption}%
          </span>
        }
        progressPercent={computedAbsorption}
      />
    </div>
  );
}
