import {
  FileSpreadsheet,
  FolderKanban,
  TrendingUp,
  Wallet,
} from "lucide-react";
import { RabStatus, type DashboardSummary } from "@rab/shared-types";
import { formatCurrency } from "@/utils/formatters";
import { cn } from "@/lib/utils";
import { Card, CardContent } from "@/components/ui/card";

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

  const clampedAbsorption = Math.min(100, Math.max(0, computedAbsorption));
  const isOverBudget = data.remainingBudget < 0;

  const recentFinalCount = data.recentRabs.filter((r) => r.status === RabStatus.FINAL).length;

  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {/* 1. Total Proyek Kantor */}
      <Card className="relative min-w-0 overflow-hidden border-slate-200/85 dark:border-border/80 bg-gradient-to-b from-white to-slate-50/45 dark:from-card dark:to-card/85 shadow-xs hover:shadow-md hover:border-primary/30 transition-all duration-200">
        <div className="h-0.5 w-full bg-primary/80" aria-hidden="true" />
        <CardContent className="p-5 space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs font-medium text-muted-foreground">Total Proyek Kantor</p>
              <p className="text-2xl sm:text-[26px] font-bold tracking-tight tabular-nums text-foreground mt-1">
                {data.totalProjects}
              </p>
            </div>
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 dark:bg-blue-950/60 border border-blue-200/70 dark:border-blue-800/60 text-primary">
              <FolderKanban className="h-5 w-5" />
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="text-muted-foreground">
                Aktif: {data.activeProjects} • Selesai: {data.completedProjects}
              </span>
              <span className="font-medium tabular-nums text-primary">{activeRatio}% aktif</span>
            </div>
            <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-muted overflow-hidden flex">
              <div
                className="h-full bg-primary transition-all duration-300"
                style={{ width: `${activeRatio}%` }}
              />
              <div
                className="h-full bg-emerald-500 transition-all duration-300"
                style={{ width: `${completedRatio}%` }}
              />
            </div>
          </div>
        </CardContent>
      </Card>

      {/* 2. Rincian Anggaran Kantor */}
      <Card className="relative min-w-0 overflow-hidden border-slate-200/85 dark:border-border/80 bg-gradient-to-b from-white to-slate-50/45 dark:from-card dark:to-card/85 shadow-xs hover:shadow-md hover:border-primary/30 transition-all duration-200">
        <div className="h-0.5 w-full bg-[#1d4ed8]" aria-hidden="true" />
        <CardContent className="p-5 space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs font-medium text-muted-foreground">Rincian Anggaran Kantor</p>
              <p className="text-2xl sm:text-[26px] font-bold tracking-tight tabular-nums text-foreground mt-1">
                {data.totalRabDocuments}
              </p>
            </div>
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 dark:bg-blue-950/60 border border-blue-200/70 dark:border-blue-800/60 text-[#1d4ed8] dark:text-blue-400">
              <FileSpreadsheet className="h-5 w-5" />
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="text-muted-foreground">Dokumen anggaran terdaftar</span>
              <span className="inline-flex items-center rounded-md bg-blue-50 dark:bg-blue-950/60 px-1.5 py-0.5 text-[11px] font-medium text-primary">
                {recentFinalCount} Final (terbaru)
              </span>
            </div>
            <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-muted overflow-hidden">
              <div
                className="h-full bg-[#1d4ed8] transition-all duration-300"
                style={{
                  width:
                    data.totalRabDocuments > 0
                      ? `${Math.max(15, Math.min(100, (recentFinalCount / Math.max(1, data.recentRabs.length)) * 100))}%`
                      : "0%",
                }}
              />
            </div>
          </div>
        </CardContent>
      </Card>

      {/* 3. Total Alokasi Anggaran */}
      <Card className="relative min-w-0 overflow-hidden border-slate-200/85 dark:border-border/80 bg-gradient-to-b from-white to-slate-50/45 dark:from-card dark:to-card/85 shadow-xs hover:shadow-md hover:border-primary/30 transition-all duration-200">
        <div className="h-0.5 w-full bg-[#0f2b5c] dark:bg-sky-400" aria-hidden="true" />
        <CardContent className="p-5 space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-medium text-muted-foreground">Total Alokasi Anggaran</p>
              <p className="text-xl sm:text-[24px] font-bold tracking-tight tabular-nums text-foreground mt-1 truncate">
                {formatCurrency(data.totalPlannedBudget)}
              </p>
            </div>
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-100 dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700 text-[#0f2b5c] dark:text-sky-300">
              <Wallet className="h-5 w-5" />
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="text-muted-foreground">Akumulasi RAB berstatus Final</span>
              <span className="font-medium text-slate-700 dark:text-slate-300 tabular-nums">
                100% pagu
              </span>
            </div>
            <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-muted overflow-hidden">
              <div
                className="h-full bg-[#0f2b5c] dark:bg-sky-400 transition-all duration-300"
                style={{ width: data.totalPlannedBudget > 0 ? "100%" : "0%" }}
              />
            </div>
          </div>
        </CardContent>
      </Card>

      {/* 4. Realisasi & Sisa Anggaran */}
      <Card className="relative min-w-0 overflow-hidden border-slate-200/85 dark:border-border/80 bg-gradient-to-b from-white to-slate-50/45 dark:from-card dark:to-card/85 shadow-xs hover:shadow-md hover:border-primary/30 transition-all duration-200">
        <div
          className={cn("h-0.5 w-full", isOverBudget ? "bg-destructive" : "bg-amber-500")}
          aria-hidden="true"
        />
        <CardContent className="p-5 space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-medium text-muted-foreground">
                Realisasi &amp; Sisa Anggaran
              </p>
              <p className="text-xl sm:text-[24px] font-bold tracking-tight tabular-nums text-foreground mt-1 truncate">
                {formatCurrency(data.totalRealizedCost)}
              </p>
            </div>
            <div
              className={cn(
                "flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border",
                isOverBudget
                  ? "bg-destructive/10 border-destructive/30 text-destructive"
                  : "bg-amber-50 dark:bg-amber-950/50 border-amber-200/80 dark:border-amber-800/60 text-amber-600 dark:text-amber-400",
              )}
            >
              <TrendingUp className="h-5 w-5" />
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span
                className={cn(
                  "truncate tabular-nums",
                  isOverBudget ? "text-destructive font-semibold" : "text-muted-foreground",
                )}
              >
                Sisa: {formatCurrency(data.remainingBudget)}
              </span>
              <span
                className={cn(
                  "shrink-0 rounded-md px-1.5 py-0.5 text-[11px] font-semibold tabular-nums",
                  isOverBudget
                    ? "bg-destructive/10 text-destructive"
                    : "bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300",
                )}
              >
                Serapan {computedAbsorption}%
              </span>
            </div>
            <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-muted overflow-hidden">
              <div
                className={cn(
                  "h-full transition-all duration-300",
                  isOverBudget ? "bg-destructive" : "bg-amber-500",
                )}
                style={{ width: `${clampedAbsorption}%` }}
              />
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
