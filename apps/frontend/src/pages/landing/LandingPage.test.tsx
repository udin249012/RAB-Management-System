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
  },
}));

describe("LandingPage", () => {
  it("renders region selector, KPI banner, 5-column price table, Mini RAB HSP cards, and directory", async () => {
    render(
      <MemoryRouter>
        <LandingPage />
      </MemoryRouter>,
    );

    expect(
      screen.getByRole("heading", {
        name: /Referensi Harga Satuan Daerah, Upah & Pekerjaan Konstruksi Wilayah Jabodetabek/i,
      }),
    ).toBeInTheDocument();

    expect(screen.getByLabelText(/1\. Pilih Provinsi/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/2\. Pilih Kota \/ Kabupaten/i)).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByText("Pipa HDPE DN 48")).toBeInTheDocument();
    });

    // Filter to Upah Kerja
    fireEvent.click(screen.getByRole("button", { name: /Upah Kerja \(4\)/i }));
    expect(screen.getByText("Pekerja / Helper Konstruksi")).toBeInTheDocument();
    expect(screen.queryByText("Pipa HDPE DN 48")).not.toBeInTheDocument();

    // Click Kota Bekasi card in directory and confirm KPI banner updates
    fireEvent.click(screen.getByRole("button", { name: /Kota Bekasi/i }));
    expect(screen.getByRole("heading", { name: "Kota Bekasi" })).toBeInTheDocument();
    expect(screen.getByText("Perwali Bekasi No. 28 Tahun 2025")).toBeInTheDocument();
  });
});
