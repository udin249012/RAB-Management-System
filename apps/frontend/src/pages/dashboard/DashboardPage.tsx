import { useCallback, useEffect, useState } from "react";
import { RefreshCw } from "lucide-react";
import type {
  DashboardSummary,
  MonitoringSummaryResponse,
  Project,
} from "@rab/shared-types";
import { monitoringApi } from "@/services/api/monitoringApi";
import { projectsApi } from "@/services/api/projectsApi";
import { extractApiErrorMessage } from "@/services/api/axiosClient";
import { ErrorState } from "@/components/shared/ErrorState";
import { LoadingState } from "@/components/shared/LoadingState";
import { PageHeader } from "@/components/shared/PageHeader";
import { Button } from "@/components/ui/button";
import { DashboardKpiCards } from "@/features/dashboard/DashboardKpiCards";
import { DashboardAnalyticsSection } from "@/features/dashboard/DashboardAnalyticsSection";
import { DashboardProjectOverview } from "@/features/dashboard/DashboardProjectOverview";

export function DashboardPage() {
  const [data, setData] = useState<DashboardSummary | null>(null);
  const [monitoringSummary, setMonitoringSummary] = useState<MonitoringSummaryResponse | null>(
    null,
  );
  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchDashboard = useCallback(async (isBackgroundRefresh = false) => {
    if (isBackgroundRefresh) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }
    setError(null);

    try {
      const [dashboardRes, summaryRes, projectsRes] = await Promise.allSettled([
        monitoringApi.getDashboard(),
        typeof monitoringApi.getSummary === "function"
          ? monitoringApi.getSummary()
          : Promise.resolve(null),
        typeof projectsApi.list === "function"
          ? projectsApi.list({ page: 1, limit: 25 })
          : Promise.resolve(null),
      ]);

      if (dashboardRes.status === "rejected") {
        throw dashboardRes.reason;
      }

      setData(dashboardRes.value);
      setMonitoringSummary(summaryRes.status === "fulfilled" ? summaryRes.value : null);
      setProjects(projectsRes.status === "fulfilled" && projectsRes.value ? projectsRes.value.items : []);
    } catch (err) {
      setError(extractApiErrorMessage(err, "Gagal memuat ringkasan dashboard"));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void fetchDashboard();
  }, [fetchDashboard]);

  if (loading) return <LoadingState rows={6} />;
  if (error || !data) {
    return (
      <ErrorState
        message={error ?? "Data dashboard tidak tersedia"}
        onRetry={() => void fetchDashboard()}
      />
    );
  }

  return (
    <div className="space-y-6 min-w-0">
      <PageHeader
        title="Dashboard"
        description="Ringkasan eksekutif proyek internal kantor, kebutuhan barang & pengadaan, alokasi pagu anggaran, serta realisasi biaya."
        actions={
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void fetchDashboard(true)}
            disabled={refreshing}
            className="gap-1.5"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`} />
            {refreshing ? "Menyegarkan..." : "Muat Ulang"}
          </Button>
        }
      />

      {/* 1. Primary Enterprise KPI Cards */}
      <DashboardKpiCards
        data={data}
        absorptionPercent={monitoringSummary?.overallAbsorptionPercent}
      />

      {/* 2. Analytics Section & Project Status Distribution */}
      <DashboardAnalyticsSection
        monthlyChart={data.monthlyChart}
        projectStatusSummary={data.projectStatusSummary}
        totalProjects={data.totalProjects}
      />

      {/* 3. Project Overview (Attention Items, Updated Projects, Recent RAB & Activity Feed) */}
      <DashboardProjectOverview
        projects={projects}
        projectComparisons={monitoringSummary?.projects ?? []}
        recentRabs={data.recentRabs}
        recentActivities={data.recentActivities}
      />
    </div>
  );
}

export default DashboardPage;
