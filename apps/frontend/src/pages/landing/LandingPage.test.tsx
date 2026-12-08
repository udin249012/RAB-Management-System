import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { LandingPage } from "./LandingPage";

beforeAll(() => {
  if (typeof globalThis.ResizeObserver === "undefined") {
    globalThis.ResizeObserver = class ResizeObserver {
      observe() {}
      unobserve() {}
      disconnect() {}
    };
  }
});

vi.mock("@/services/api/priceReferencesApi", () => ({
  priceReferencesApi: {
    getPublicOverview: vi.fn(async () => ({
      umk2026: [
        {
          regionName: "Kota Bekasi",
          shortLabel: "Kota Bekasi",
          province: "Jawa Barat",
          wageType: "UMK",
          monthlyWage: 5999443,
          dailyWageEstimate: 239978,
          sshRegulation: "Perwali Bekasi No. 28 Tahun 2025",
        },
        {
          regionName: "DKI Jakarta",
          shortLabel: "DKI Jakarta",
          province: "DKI Jakarta",
          wageType: "UMP",
          monthlyWage: 5729876,
          dailyWageEstimate: 229195,
          sshRegulation: "Pergub DKI No. 17 Tahun 2025 & Bangun Jakarta",
        },
      ],
      dkiHsb: [
        {
          id: 951,
          name: "Rumah Negara Tipe A",
          year: "2026",
          areaM2: 280.42,
          pricePerM2: 7050406.61,
          totalPrice: 1977075021.59,
        },
      ],
      sampleMaterials: [
        {
          id: 25566,
          name: "Pipa HDPE DN 48",
          brand: "Vinilon",
          category: "Material",
          unit: "M",
          region: "JAKARTA SELATAN",
          unitPrice: 18911100,
          year: "2026",
          sourceMode: "survey",
        },
      ],
      sampleHsp: [
        {
          id: 6577,
          name: "3.9.5.5 Pemasangan Plint Granit",
          reference: "SE DIRJEN Binkon No. 47/SE/Dk/2026",
          categoryName: "Arsitektur",
          unit: "M",
          totalPrice: 106234.77,
          profitAmount: 13856.71,
          profitPercent: 15,
        },
      ],
      regionalSshSummary: [],
      updatedAt: "2026-12-08T00:00:00.000Z",
    })),
    listPublicCatalog: vi.fn(async () => ({
      items: [
        {
          id: 25566,
          name: "Pipa HDPE DN 48",
          brand: "Vinilon",
          category: "Material",
          unit: "M",
          region: "JAKARTA SELATAN",
          unitPrice: 18911100,
          year: "2026",
          sourceMode: "survey",
        },
      ],
      meta: { page: 1, limit: 10, total: 14020, totalPages: 1402 },
    })),
    listPublicHsp: vi.fn(async () => ({
      items: [
        {
          id: 6577,
          name: "3.9.5.5 Pemasangan Plint Granit",
          reference: "SE DIRJEN Binkon No. 47/SE/Dk/2026",
          categoryName: "Arsitektur",
          unit: "M",
          totalPrice: 106234.77,
          profitAmount: 13856.71,
          profitPercent: 15,
        },
      ],
      meta: { page: 1, limit: 10, total: 2227, totalPages: 223 },
    })),
    listPublicRegionalPrices: vi.fn(async () => ({
      items: [
        {
          id: "ssh-bekasi-1",
          regionName: "Kota Bekasi",
          itemGroup: "MATERIAL",
          code: "SSH-BKS-2026-0022",
          name: "Semen Sika",
          unitSymbol: "Sak",
          unitPrice: 447000,
          year: 2026,
          sourceDocument: "Perwali Kota Bekasi No. 28 Tahun 2025 (SSH TA 2026)",
          createdAt: "2026-12-08T00:00:00.000Z",
          updatedAt: "2026-12-08T00:00:00.000Z",
          createdBy: "system",
          updatedBy: "system",
        },
      ],
      meta: { page: 1, limit: 10, total: 200, totalPages: 20 },
    })),
  },
}));

describe("LandingPage", () => {
  it("renders RAB System hero preview, core modules bento, and interactive Jabodetabek explorer", async () => {
    render(
      <MemoryRouter>
        <LandingPage />
      </MemoryRouter>,
    );

    expect(
      screen.getByRole("heading", {
        name: /Kendalikan Anggaran Proyek dari Harga Satuan hingga Realisasi/i,
      }),
    ).toBeInTheDocument();

    // Switch Hero live summary tab
    fireEvent.click(screen.getByRole("button", { name: "Rentang Upah" }));
    expect(screen.getByText(/Rentang UMP \/ UMK 2026 \(9 Wilayah Jabodetabek\)/i)).toBeInTheDocument();

    // Switch Jabodetabek explorer region & tab to Cuplikan Harga
    fireEvent.click(screen.getByRole("button", { name: /Kota Bekasi/i }));
    fireEvent.click(screen.getByRole("button", { name: /Cuplikan Harga/i }));

    await waitFor(() => {
      expect(screen.getByText("Semen Sika")).toBeInTheDocument();
      expect(screen.getByText("Harga Resmi Kota Bekasi")).toBeInTheDocument();
    });
  });
});
