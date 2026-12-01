import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, BarChart3 } from "lucide-react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { ProjectStatus, type MonthlyBudgetChartPoint, type ProjectStatusSummaryItem } from "@rab/shared-types";
import { formatCurrency } from "@/utils/formatters";
import { cn } from "@/lib/utils";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Select } from "@/components/ui/select";
import { PROJECT_STATUS_LABELS } from "@/features/projects/labels";

interface DashboardAnalyticsSectionProps {
  monthlyChart: MonthlyBudgetChartPoint[];
  projectStatusSummary: ProjectStatusSummaryItem[];
  totalProjects: number;
}

type PeriodFilter = "ALL" | "3" | "6" | "12";
type ChartType = "bar" | "area";

const STATUS_BAR_COLOR: Record<ProjectStatus, string> = {
  [ProjectStatus.PLANNING]: "bg-sky-500",
  [ProjectStatus.IN_PROGRESS]: "bg-[#1d4ed8]",
  [ProjectStatus.ON_HOLD]: "bg-amber-500",
  [ProjectStatus.COMPLETED]: "bg-emerald-500",
  [ProjectStatus.CANCELLED]: "bg-rose-500",
};

const STATUS_DOT_COLOR: Record<ProjectStatus, string> = {
  [ProjectStatus.PLANNING]: "bg-sky-500",
  [ProjectStatus.IN_PROGRESS]: "bg-[#1d4ed8]",
  [ProjectStatus.ON_HOLD]: "bg-amber-500",
  [ProjectStatus.COMPLETED]: "bg-emerald-500",
  [ProjectStatus.CANCELLED]: "bg-rose-500",
};

function formatMonthShort(ym: string): string {
  const parts = ym.split("-");
  if (parts.length !== 2) return ym;
  const year = Number(parts[0]);
  const monthIdx = Number(parts[1]) - 1;
  const date = new Date(year, monthIdx, 1);
  if (Number.isNaN(date.getTime())) return ym;
  return new Intl.DateTimeFormat("id-ID", { month: "short", year: "numeric" }).format(date);
}

function formatCompactAxis(value: number): string {
  if (value >= 1_000_000_000) return `${(value / 1_000_000_000).toFixed(1)}M`;
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(0)}Jt`;
  if (value >= 1_000) return `${(value / 1_000).toFixed(0)}Rb`;
  return String(value);
}

export function DashboardAnalyticsSection({
  monthlyChart,
  projectStatusSummary,
  totalProjects,
}: DashboardAnalyticsSectionProps) {
  const [period, setPeriod] = useState<PeriodFilter>("6");
  const [chartType, setChartType] = useState<ChartType>("bar");

  const filteredChart = useMemo(() => {
    const sorted = [...monthlyChart].sort((a, b) => a.month.localeCompare(b.month));
    const sliced = period === "ALL" ? sorted : sorted.slice(-Number(period));
    return sliced.map((pt) => ({
      ...pt,
      monthLabel: formatMonthShort(pt.month),
    }));
  }, [monthlyChart, period]);

  return (
    <div className="grid gap-6 lg:grid-cols-3">
      {/* Main Chart Panel (2/3 width) */}
      <Card className="lg:col-span-2 min-w-0 overflow-hidden border-slate-200/85 dark:border-border/80 shadow-xs">
        <CardHeader className="flex flex-col gap-3 border-b border-border/50 pb-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle className="text-base">Grafik Anggaran &amp; Realisasi per Bulan</CardTitle>
            <CardDescription>
              Perbandingan pagu RAB Final terhadap realisasi pengeluaran aktual bulanan
            </CardDescription>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <div className="w-40">
              <Select
                aria-label="Filter periode grafik"
                value={period}
                onChange={(e) => setPeriod(e.target.value as PeriodFilter)}
                className="h-9 text-xs"
              >
                <option value="3">3 Bulan Terakhir</option>
                <option value="6">6 Bulan Terakhir</option>
                <option value="12">12 Bulan Terakhir</option>
                <option value="ALL">Semua Periode</option>
              </Select>
            </div>

            <div
              className="inline-flex rounded-lg border border-input bg-muted/40 p-0.5"
              role="group"
              aria-label="Tipe grafik"
            >
              <button
                type="button"
                onClick={() => setChartType("bar")}
                className={cn(
                  "rounded-md px-2.5 py-1 text-xs font-medium transition-colors",
                  chartType === "bar"
                    ? "bg-background text-primary shadow-xs"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                Bar
              </button>
              <button
                type="button"
                onClick={() => setChartType("area")}
                className={cn(
                  "rounded-md px-2.5 py-1 text-xs font-medium transition-colors",
                  chartType === "area"
                    ? "bg-background text-primary shadow-xs"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                Area
              </button>
            </div>
          </div>
        </CardHeader>

        <CardContent className="pt-5 h-80">
          {filteredChart.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center rounded-xl border border-dashed border-border/80 bg-slate-50/60 dark:bg-muted/15 px-6 text-center">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-50 dark:bg-blue-950/60 border border-blue-200/70 dark:border-blue-800/60 text-primary mb-3">
                <BarChart3 className="h-5 w-5" />
              </div>
              <p className="text-sm font-semibold text-foreground">
                Belum Ada Transaksi Bulanan di Database
              </p>
              <p className="text-xs text-muted-foreground max-w-md mt-1 leading-relaxed">
                Grafik akan menampilkan perbandingan otomatis setelah terdapat dokumen RAB berstatus
                Final atau transaksi realisasi biaya yang dicatat.
              </p>
              <div className="mt-4 flex flex-wrap items-center justify-center gap-3 text-xs font-medium">
                <Link
                  to="/rab"
                  className="inline-flex items-center gap-1 rounded-lg border bg-background px-3 py-1.5 text-primary hover:bg-secondary transition-colors"
                >
                  Kelola Dokumen RAB
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
                <Link
                  to="/monitoring"
                  className="inline-flex items-center gap-1 rounded-lg border bg-background px-3 py-1.5 text-foreground hover:bg-secondary transition-colors"
                >
                  Catat Realisasi Biaya
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              {chartType === "bar" ? (
                <BarChart data={filteredChart} barGap={6}>
                  <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.35} vertical={false} />
                  <XAxis dataKey="monthLabel" tick={{ fontSize: 12 }} axisLine={false} tickLine={false} />
                  <YAxis
                    tick={{ fontSize: 11 }}
                    tickFormatter={formatCompactAxis}
                    axisLine={false}
                    tickLine={false}
                    width={52}
                  />
                  <Tooltip
                    formatter={(val: number) => formatCurrency(val)}
                    contentStyle={{
                      borderRadius: "12px",
                      border: "1px solid hsl(var(--border))",
                      backgroundColor: "hsl(var(--card))",
                      color: "hsl(var(--card-foreground))",
                      fontSize: "12px",
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: "12px", paddingTop: "8px" }} />
                  <Bar
                    dataKey="plannedBudget"
                    name="Anggaran RAB Final"
                    fill="#1d4ed8"
                    radius={[6, 6, 0, 0]}
                    maxBarSize={40}
                  />
                  <Bar
                    dataKey="actualRealization"
                    name="Realisasi Aktual"
                    fill="#eab308"
                    radius={[6, 6, 0, 0]}
                    maxBarSize={40}
                  />
                </BarChart>
              ) : (
                <AreaChart data={filteredChart}>
                  <defs>
                    <linearGradient id="rabPlannedArea" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#1d4ed8" stopOpacity={0.28} />
                      <stop offset="95%" stopColor="#1d4ed8" stopOpacity={0.02} />
                    </linearGradient>
                    <linearGradient id="rabActualArea" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#eab308" stopOpacity={0.28} />
                      <stop offset="95%" stopColor="#eab308" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.35} vertical={false} />
                  <XAxis dataKey="monthLabel" tick={{ fontSize: 12 }} axisLine={false} tickLine={false} />
                  <YAxis
                    tick={{ fontSize: 11 }}
                    tickFormatter={formatCompactAxis}
                    axisLine={false}
                    tickLine={false}
                    width={52}
                  />
                  <Tooltip
                    formatter={(val: number) => formatCurrency(val)}
                    contentStyle={{
                      borderRadius: "12px",
                      border: "1px solid hsl(var(--border))",
                      backgroundColor: "hsl(var(--card))",
                      color: "hsl(var(--card-foreground))",
                      fontSize: "12px",
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: "12px", paddingTop: "8px" }} />
                  <Area
                    type="monotone"
                    dataKey="plannedBudget"
                    name="Anggaran RAB Final"
                    stroke="#1d4ed8"
                    strokeWidth={2.25}
                    fillOpacity={1}
                    fill="url(#rabPlannedArea)"
                  />
                  <Area
                    type="monotone"
                    dataKey="actualRealization"
                    name="Realisasi Aktual"
                    stroke="#eab308"
                    strokeWidth={2.25}
                    fillOpacity={1}
                    fill="url(#rabActualArea)"
                  />
                </AreaChart>
              )}
            </ResponsiveContainer>
          )}
        </CardContent>
      </Card>

      {/* Project Status Distribution (1/3 width) */}
      <Card className="min-w-0 overflow-hidden border-slate-200/85 dark:border-border/80 shadow-xs flex flex-col">
        <CardHeader className="border-b border-border/50 pb-4 flex flex-row items-start justify-between gap-2">
          <div>
            <CardTitle className="text-base">Ringkasan Status Proyek</CardTitle>
            <CardDescription>Distribusi status proyek internal kantor</CardDescription>
          </div>
          <span className="inline-flex items-center rounded-lg bg-secondary px-2 py-1 text-[11px] font-semibold tabular-nums text-foreground shrink-0">
            {totalProjects} Proyek
          </span>
        </CardHeader>
        <CardContent className="pt-5 space-y-4 flex-1 flex flex-col justify-between">
          <div className="space-y-3.5">
            {projectStatusSummary.map((item) => {
              const pct =
                totalProjects > 0 ? Math.round((item.count / totalProjects) * 100) : 0;
              return (
                <div key={item.status} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="inline-flex items-center gap-2 font-medium text-foreground">
                      <span
                        className={cn("h-2 w-2 rounded-full", STATUS_DOT_COLOR[item.status])}
                        aria-hidden="true"
                      />
                      {PROJECT_STATUS_LABELS[item.status]}
                    </span>
                    <span className="text-muted-foreground tabular-nums font-medium">
                      {item.count} ({pct}%)
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-100 dark:bg-muted overflow-hidden">
                    <div
                      className={cn(
                        "h-full rounded-full transition-all duration-300",
                        STATUS_BAR_COLOR[item.status],
                      )}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>

          <div className="pt-3 border-t border-border/50 flex items-center justify-between text-xs">
            <span className="text-muted-foreground">Data tersinkronisasi dari Firebase</span>
            <Link
              to="/projects"
              className="inline-flex items-center gap-1 font-medium text-primary hover:underline"
            >
              Lihat Proyek
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
