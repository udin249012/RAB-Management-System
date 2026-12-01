import { useMemo } from "react";
import { Link } from "react-router-dom";
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  Clock3,
  FileSpreadsheet,
  FolderClock,
} from "lucide-react";
import {
  ProjectStatus,
  type ActivityLog,
  type Project,
  type ProjectBudgetComparison,
  type RabDocument,
} from "@rab/shared-types";
import { formatCurrency, formatDateTime } from "@/utils/formatters";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { PROJECT_STATUS_LABELS, PROJECT_STATUS_VARIANTS } from "@/features/projects/labels";
import { RAB_STATUS_LABELS, RAB_STATUS_VARIANTS } from "@/features/rab/labels";

interface DashboardProjectOverviewProps {
  projects: Project[];
  projectComparisons: ProjectBudgetComparison[];
  recentRabs: RabDocument[];
  recentActivities: ActivityLog[];
}

interface AttentionProjectItem {
  projectId: string;
  code: string;
  name: string;
  reason: string;
  detail: string;
  severity: "high" | "medium";
}

export function DashboardProjectOverview({
  projects,
  projectComparisons,
  recentRabs,
  recentActivities,
}: DashboardProjectOverviewProps) {
  const recentlyUpdatedProjects = useMemo(
    () => [...projects].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, 5),
    [projects],
  );

  const attentionItems = useMemo<AttentionProjectItem[]>(() => {
    const items: AttentionProjectItem[] = [];
    const comparisonMap = new Map(projectComparisons.map((c) => [c.projectId, c]));
    const today = new Date().toISOString().slice(0, 10);

    for (const prj of projects) {
      const comp = comparisonMap.get(prj.id);
      if (comp?.isOverBudget) {
        items.push({
          projectId: prj.id,
          code: prj.code,
          name: prj.name,
          reason: "Melebihi Pagu Anggaran",
          detail: `Serapan ${comp.absorptionPercent}% · Selisih ${formatCurrency(comp.remainingBudget)}`,
          severity: "high",
        });
        continue;
      }

      if (prj.status === ProjectStatus.ON_HOLD) {
        items.push({
          projectId: prj.id,
          code: prj.code,
          name: prj.name,
          reason: "Proyek Ditunda",
          detail: `${prj.location} • PIC: ${prj.picName}`,
          severity: "medium",
        });
        continue;
      }

      if (
        (prj.status === ProjectStatus.PLANNING || prj.status === ProjectStatus.IN_PROGRESS) &&
        prj.targetEndDate < today
      ) {
        items.push({
          projectId: prj.id,
          code: prj.code,
          name: prj.name,
          reason: "Melewati Target Selesai",
          detail: `Target: ${prj.targetEndDate} • Status: ${PROJECT_STATUS_LABELS[prj.status]}`,
          severity: "medium",
        });
        continue;
      }

      if (prj.status === ProjectStatus.IN_PROGRESS && comp && comp.plannedBudget === 0) {
        items.push({
          projectId: prj.id,
          code: prj.code,
          name: prj.name,
          reason: "Belum Ada RAB Final",
          detail: "Proyek berstatus Berjalan tetapi belum memiliki RAB Final.",
          severity: "medium",
        });
      }
    }

    return items.slice(0, 5);
  }, [projects, projectComparisons]);

  return (
    <div className="space-y-6 min-w-0">
      {/* Row 1: Projects Needing Attention & Recently Updated Projects */}
      <div className="grid gap-6 lg:grid-cols-2 min-w-0">
        {/* Proyek Membutuhkan Perhatian */}
        <Card className="min-w-0 overflow-hidden border-slate-200/85 dark:border-border/80 shadow-xs">
          <CardHeader className="flex flex-row items-start justify-between gap-2 border-b border-border/50 pb-4">
            <div>
              <CardTitle className="text-base">Proyek Membutuhkan Perhatian</CardTitle>
              <CardDescription>
                Deteksi otomatis status ditunda, keterlambatan jadwal, atau over-budget
              </CardDescription>
            </div>
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-amber-50 dark:bg-amber-950/60 border border-amber-200/80 dark:border-amber-800/60 text-amber-600 dark:text-amber-400">
              <AlertTriangle className="h-4 w-4" />
            </div>
          </CardHeader>
          <CardContent className="pt-4">
            {attentionItems.length === 0 ? (
              <div className="rounded-xl border border-emerald-200/80 dark:border-emerald-900/60 bg-emerald-50/70 dark:bg-emerald-950/25 p-4 flex items-start gap-3">
                <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-400 mt-0.5" />
                <div>
                  <p className="text-sm font-semibold text-emerald-950 dark:text-emerald-200">
                    {projects.length === 0
                      ? "Belum Ada Proyek Terdaftar"
                      : "Tidak Ada Proyek Bermasalah"}
                  </p>
                  <p className="text-xs text-emerald-800/85 dark:text-emerald-300/80 mt-0.5 leading-relaxed">
                    {projects.length === 0
                      ? "Tambahkan proyek kantor melalui menu Proyek Kerja untuk mulai memantau status dan jadwal."
                      : "Seluruh proyek berada dalam jadwal dan batas pagu anggaran yang direncanakan."}
                  </p>
                </div>
              </div>
            ) : (
              <div className="divide-y divide-border/60">
                {attentionItems.map((item) => (
                  <div
                    key={item.projectId}
                    className="py-3 first:pt-1 last:pb-1 flex items-center justify-between gap-3 min-w-0"
                  >
                    <div className="min-w-0 flex-1">
                      <Link
                        to={`/projects/${item.projectId}`}
                        className="text-sm font-semibold text-foreground hover:text-primary hover:underline truncate block"
                      >
                        <span className="font-mono text-xs text-primary mr-1.5">{item.code}</span>
                        {item.name}
                      </Link>
                      <p className="text-xs text-muted-foreground mt-0.5 truncate">{item.detail}</p>
                    </div>
                    <Badge
                      variant={item.severity === "high" ? "destructive" : "accent"}
                      className="shrink-0"
                    >
                      {item.reason}
                    </Badge>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Proyek Terakhir Diperbarui */}
        <Card className="min-w-0 overflow-hidden border-slate-200/85 dark:border-border/80 shadow-xs">
          <CardHeader className="flex flex-row items-start justify-between gap-2 border-b border-border/50 pb-4">
            <div>
              <CardTitle className="text-base">Proyek Terakhir Diperbarui</CardTitle>
              <CardDescription>Daftar proyek internal kantor dengan pembaruan terkini</CardDescription>
            </div>
            <Link
              to="/projects"
              className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline shrink-0 mt-0.5"
            >
              Semua Proyek
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </CardHeader>
          <CardContent className="pt-4">
            {recentlyUpdatedProjects.length === 0 ? (
              <div className="flex flex-col items-center justify-center rounded-xl border border-dashed py-8 px-4 text-center">
                <FolderClock className="h-6 w-6 text-muted-foreground mb-2" />
                <p className="text-sm font-medium text-foreground">Belum ada data proyek kantor</p>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Proyek yang dibuat atau diperbarui akan tampil otomatis di sini.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-border/60">
                {recentlyUpdatedProjects.map((prj) => (
                  <div
                    key={prj.id}
                    className="py-3 first:pt-1 last:pb-1 flex items-center justify-between gap-3 min-w-0"
                  >
                    <div className="min-w-0 flex-1">
                      <Link
                        to={`/projects/${prj.id}`}
                        className="text-sm font-semibold text-foreground hover:text-primary hover:underline truncate block"
                      >
                        <span className="font-mono text-xs text-primary mr-1.5">{prj.code}</span>
                        {prj.name}
                      </Link>
                      <p className="text-xs text-muted-foreground mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <span className="truncate">{prj.ownerName}</span>
                        <span>•</span>
                        <span className="inline-flex items-center gap-1">
                          <CalendarClock className="h-3 w-3" />
                          Target {prj.targetEndDate}
                        </span>
                      </p>
                    </div>
                    <Badge variant={PROJECT_STATUS_VARIANTS[prj.status]} className="shrink-0">
                      {PROJECT_STATUS_LABELS[prj.status]}
                    </Badge>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Row 2: Recent RAB & Recent Activities */}
      <div className="grid gap-6 lg:grid-cols-2 min-w-0">
        <Card className="min-w-0 overflow-hidden border-slate-200/85 dark:border-border/80 shadow-xs">
          <CardHeader className="flex flex-row items-start justify-between gap-2 border-b border-border/50 pb-4">
            <div>
              <CardTitle className="text-base">RAB Terbaru</CardTitle>
              <CardDescription>5 dokumen RAB terakhir diperbarui</CardDescription>
            </div>
            <Link
              to="/rab"
              className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline shrink-0 mt-0.5"
            >
              Kelola RAB
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </CardHeader>
          <CardContent className="pt-4">
            {recentRabs.length === 0 ? (
              <div className="flex flex-col items-center justify-center rounded-xl border border-dashed py-8 px-4 text-center">
                <FileSpreadsheet className="h-6 w-6 text-muted-foreground mb-2" />
                <p className="text-sm font-medium text-foreground">Belum ada dokumen RAB</p>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Dokumen anggaran kantor terbaru akan muncul di sini.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-border/60">
                {recentRabs.map((rab) => (
                  <div
                    key={rab.id}
                    className="py-3 first:pt-1 last:pb-1 flex items-center justify-between gap-3 text-sm min-w-0"
                  >
                    <div className="min-w-0 flex-1">
                      <Link
                        to={rab.projectId ? `/projects/${rab.projectId}` : `/rab/${rab.id}`}
                        className="font-medium text-primary hover:underline truncate block"
                      >
                        {rab.documentNumber} — {rab.title}
                      </Link>
                      <p className="text-xs text-muted-foreground mt-0.5 tabular-nums truncate">
                        {rab.documentDate} • {formatCurrency(rab.grandTotal)}
                      </p>
                    </div>
                    <Badge variant={RAB_STATUS_VARIANTS[rab.status]} className="shrink-0">
                      {RAB_STATUS_LABELS[rab.status]}
                    </Badge>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="min-w-0 overflow-hidden border-slate-200/85 dark:border-border/80 shadow-xs">
          <CardHeader className="flex flex-row items-start justify-between gap-2 border-b border-border/50 pb-4">
            <div>
              <CardTitle className="text-base">Aktivitas Terbaru</CardTitle>
              <CardDescription>Log audit aktivitas administrator di sistem</CardDescription>
            </div>
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-blue-50 dark:bg-blue-950/60 border border-blue-200/70 dark:border-blue-800/60 text-primary">
              <Activity className="h-4 w-4" />
            </div>
          </CardHeader>
          <CardContent className="pt-4">
            {recentActivities.length === 0 ? (
              <div className="flex flex-col items-center justify-center rounded-xl border border-dashed py-8 px-4 text-center">
                <Clock3 className="h-6 w-6 text-muted-foreground mb-2" />
                <p className="text-sm font-medium text-foreground">Belum ada aktivitas tercatat</p>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Seluruh perubahan data proyek, RAB, dan katalog akan tercatat di sini.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {recentActivities.map((log) => (
                  <div
                    key={log.id}
                    className="relative flex items-start gap-3 rounded-lg border border-border/50 bg-slate-50/50 dark:bg-muted/20 px-3 py-2.5 text-xs"
                  >
                    <span
                      className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-primary"
                      aria-hidden="true"
                    />
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <p className="font-medium text-foreground leading-snug break-words">
                        {log.summary}
                      </p>
                      <p className="text-muted-foreground break-all sm:break-normal">
                        {log.actorEmail} • {formatDateTime(log.createdAt)}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
