import { render, screen, waitFor } from "@testing-library/react";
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
      regionalSshSummary: [],
      updatedAt: "2026-12-08T00:00:00.000Z",
    })),
  },
}));

describe("LandingPage", () => {
  it("renders hero, Jabodetabek comparison charts, workflow, and login CTA", async () => {
    render(
      <MemoryRouter>
        <LandingPage />
      </MemoryRouter>,
    );

    expect(
      screen.getByRole("heading", {
        name: /Penyusunan RAB & Kontrol Anggaran Proyek Berbasis Acuan Jabodetabek/i,
      }),
    ).toBeInTheDocument();

    expect(screen.getAllByRole("link", { name: /Masuk/i }).length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText(/Pembanding Cepat Upah Acuan 2026/i)).toBeInTheDocument();
    expect(screen.getByText(/Empat Tahap Penyusunan hingga Pengendalian RAB/i)).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getAllByText("Perwali Bekasi No. 28 Tahun 2025").length).toBeGreaterThanOrEqual(
        2,
      );
    });
  });
});
