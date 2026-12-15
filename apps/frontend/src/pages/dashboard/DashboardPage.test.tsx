import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import { ProjectStatus, RabStatus } from "@rab/shared-types";

if (typeof globalThis.ResizeObserver === "undefined") {
  globalThis.ResizeObserver = class ResizeObserver {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
}

vi.mock("@/services/api/monitoringApi", () => ({
  monitoringApi: {
    getDashboard: vi.fn(async () => ({
      totalProjects: 3,
      activeProjects: 2,
      completedProjects: 1,
      totalRabDocuments: 4,
      totalPlannedBudget: 250000000,
      totalRealizedCost: 100000000,
      remainingBudget: 150000000,
      monthlyChart: [
        { month: "2026-04", plannedBudget: 250000000, actualRealization: 100000000 },
      ],
      projectStatusSummary: [
        { status: ProjectStatus.IN_PROGRESS, count: 2 },
        { status: ProjectStatus.COMPLETED, count: 1 },
      ],
      recentRabs: [
        {
          id: "rab-1",
          documentNumber: "RAB/2026/04/0001",
          projectId: "prj-1",
          title: "RAB Proyek A",
          documentDate: "2026-04-01",
          version: 1,
          status: RabStatus.FINAL,
          subtotal: 200000000,
          overheadPercent: 0,
          overheadAmount: 0,
          profitPercent: 0,
          profitAmount: 0,
          taxPercent: 11,
          taxAmount: 20000000,
          additionalCosts: [],
          additionalCostsTotal: 0,
          grandTotal: 250000000,
          createdAt: "2026-04-01T00:00:00.000Z",
          updatedAt: "2026-04-01T00:00:00.000Z",
          createdBy: "admin",
          updatedBy: "admin",
        },
      ],
      recentActivities: [
        {
          id: "log-1",
          actorUid: "admin-1",
          actorEmail: "admin@company.co.id",
          action: "RAB_FINALIZED",
          entityType: "rab_documents",
          entityId: "rab-1",
          summary: "Memfinalisasi dokumen RAB/2026/04/0001",
          createdAt: "2026-04-01T01:00:00.000Z",
        },
      ],
    })),
    getSummary: vi.fn(async () => ({
      totalPlannedBudget: 250000000,
      totalActualRealization: 100000000,
      totalRemainingBudget: 150000000,
      overallAbsorptionPercent: 40,
      projects: [],
      categoryBreakdown: [],
    })),
  },
}));

vi.mock("@/services/api/projectsApi", () => ({
  projectsApi: {
    list: vi.fn(async () => ({
      items: [
        {
          id: "prj-1",
          code: "PRJ-2026-0001",
          name: "Renovasi Ruang Rapat",
          location: "Lantai 2",
          ownerName: "Divisi Umum",
          picName: "Budi",
          startDate: "2026-04-01",
          targetEndDate: "2026-12-30",
          description: "Renovasi ruang rapat",
          status: ProjectStatus.ON_HOLD,
          documentFileIds: [],
          createdAt: "2026-04-01T00:00:00.000Z",
          updatedAt: "2026-04-05T00:00:00.000Z",
          createdBy: "admin",
          updatedBy: "admin",
        },
      ],
      meta: { page: 1, limit: 25, total: 1, totalPages: 1 },
    })),
  },
}));

import { DashboardPage } from "./DashboardPage";

describe("DashboardPage", () => {
  it("renders aggregated database metrics, attention items, updated projects, recent RAB, and activity logs", async () => {
    render(
      <MemoryRouter>
        <DashboardPage />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText("Aktif 2 • Selesai 1")).toBeInTheDocument();
      expect(screen.getByText("Total Estimasi RAB")).toBeInTheDocument();
      expect(screen.getByText("Rata-rata per RAB")).toBeInTheDocument();
      expect(screen.getByText("Dari 3 RAB terdaftar")).toBeInTheDocument();
      expect(screen.getByText("RAB/2026/04/0001 — RAB Proyek A")).toBeInTheDocument();
      expect(screen.getByText("Memfinalisasi dokumen RAB/2026/04/0001")).toBeInTheDocument();
      expect(screen.getByText("RAB Ditunda")).toBeInTheDocument();
      expect(screen.getAllByText("Renovasi Ruang Rapat").length).toBeGreaterThanOrEqual(1);
    });

    // Period selector & Bar/Area chart switcher should render and respond
    const areaBtn = screen.getByRole("button", { name: "Area" });
    fireEvent.click(areaBtn);
    expect(screen.getByRole("combobox", { name: "Filter periode grafik" })).toBeInTheDocument();
  });
});
