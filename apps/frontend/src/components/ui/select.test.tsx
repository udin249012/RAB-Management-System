import { useState } from "react";
import { useForm } from "react-hook-form";
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { Select } from "./select";

describe("Select dropdown component", () => {
  it("supports controlled value, opens listbox portal, searches long lists, and emits change event", () => {
    const onValueChange = vi.fn();

    function ControlledHarness() {
      const [val, setVal] = useState("");
      return (
        <Select
          aria-label="Pilih Satuan"
          value={val}
          onChange={(e) => {
            setVal(e.target.value);
            onValueChange(e.target.value);
          }}
        >
          <option value="">Pilih Satuan</option>
          <option value="bh">Buah (bh)</option>
          <option value="unit">Unit</option>
          <option value="set">Set</option>
          <option value="paket">Paket</option>
          <option value="pcs">Pcs</option>
          <option value="box">Box</option>
          <option value="rim">Rim</option>
          <option value="roll">Roll</option>
          <option value="m">Meter (m)</option>
        </Select>
      );
    }

    render(<ControlledHarness />);

    const trigger = screen.getByRole("combobox", { name: "Pilih Satuan" });
    expect(trigger).toHaveTextContent("Pilih Satuan");

    fireEvent.click(trigger);
    const searchInput = screen.getByPlaceholderText("Cari pilihan...");
    fireEvent.change(searchInput, { target: { value: "Meter" } });

    const option = screen.getByRole("option", { name: "Meter (m)" });
    fireEvent.click(option);

    expect(onValueChange).toHaveBeenCalledWith("m");
    expect(trigger).toHaveTextContent("Meter (m)");
  });

  it("integrates seamlessly with react-hook-form register and reset", async () => {
    const onSubmitted = vi.fn();

    function RhfHarness() {
      const {
        register,
        handleSubmit,
        reset,
        setValue,
        formState: { errors },
      } = useForm({
        defaultValues: { categoryId: "" },
      });

      return (
        <form onSubmit={handleSubmit((vals) => onSubmitted(vals))}>
          <Select aria-label="Kategori" {...register("categoryId")} data-err={Boolean(errors.categoryId)}>
            <option value="">Pilih Kategori</option>
            <option value="cat-1">Perlengkapan Kantor</option>
            <option value="cat-2">Komputer &amp; IT</option>
          </Select>
          <button type="button" onClick={() => reset({ categoryId: "cat-1" })}>
            Reset Cat
          </button>
          <button type="button" onClick={() => setValue("categoryId", "cat-2")}>
            Set Cat
          </button>
          <button type="submit">Kirim</button>
        </form>
      );
    }

    render(<RhfHarness />);

    fireEvent.click(screen.getByRole("button", { name: "Reset Cat" }));
    const trigger = screen.getByRole("combobox", { name: "Kategori" });
    expect(trigger).toHaveTextContent("Perlengkapan Kantor");

    fireEvent.click(screen.getByRole("button", { name: "Set Cat" }));
    expect(trigger).toHaveTextContent("Komputer & IT");

    fireEvent.click(trigger);
    fireEvent.click(screen.getByRole("option", { name: "Perlengkapan Kantor" }));
    expect(trigger).toHaveTextContent("Perlengkapan Kantor");

    fireEvent.click(screen.getByRole("button", { name: "Kirim" }));
    await vi.waitFor(() => {
      expect(onSubmitted).toHaveBeenCalledWith({ categoryId: "cat-1" });
    });
  });
});
