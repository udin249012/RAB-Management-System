import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ThemeProvider } from "@/app/providers/ThemeProvider";
import { LoginPage } from "./LoginPage";

describe("LoginPage", () => {
  it("renders enterprise split login, empty login inputs, validates errors, and opens reset modal", async () => {
    render(
      <ThemeProvider>
        <LoginPage />
      </ThemeProvider>,
    );

    expect(screen.getAllByText("RAB Management System").length).toBeGreaterThanOrEqual(1);
    expect(screen.getByRole("heading", { name: "Selamat Datang Kembali" })).toBeInTheDocument();
    expect(
      screen.getByText("Masuk untuk mengelola perencanaan anggaran proyek perusahaan."),
    ).toBeInTheDocument();

    const identifierInput = screen.getByLabelText("Email atau Username") as HTMLInputElement;
    const passInput = screen.getByLabelText("Password") as HTMLInputElement;
    expect(identifierInput.value).toBe("");
    expect(passInput.value).toBe("");

    fireEvent.click(screen.getByRole("button", { name: "Tampilkan password" }));
    expect(passInput.type).toBe("text");

    fireEvent.click(screen.getByRole("button", { name: "Masuk" }));

    await waitFor(() => {
      expect(screen.getByText("Masukkan email atau username yang valid")).toBeInTheDocument();
      expect(screen.getByText("Password minimal 6 karakter")).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("button", { name: "Lupa password?" }));
    expect(screen.getByText("Reset Password Administrator")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Masuk dengan Google" })).toBeInTheDocument();
  });
});
