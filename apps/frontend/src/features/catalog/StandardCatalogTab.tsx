import { useMemo, useState } from "react";
import { CheckCircle2, CopyPlus, Layers, Search, Wrench } from "lucide-react";
import { toast } from "sonner";
import { PriceSource, type MaterialCategory, type Unit } from "@rab/shared-types";
import { catalogApi } from "@/services/api/catalogApi";
import { extractApiErrorMessage } from "@/services/api/axiosClient";
import { formatCurrency } from "@/utils/formatters";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  STANDARD_CATALOG_GROUP_LABELS,
  STANDARD_CATALOG_PRESETS,
  type StandardCatalogGroup,
  type StandardCatalogPresetItem,
} from "./standardItemsData";

interface StandardCatalogTabProps {
  units: Unit[];
  categories: MaterialCategory[];
  onSyncedCatalog: () => Promise<void>;
}

export function StandardCatalogTab({
  units,
  categories,
  onSyncedCatalog,
}: StandardCatalogTabProps) {
  const [activeGroup, setActiveGroup] = useState<"ALL" | StandardCatalogGroup>("ALL");
  const [search, setSearch] = useState("");
  const [selectedCodes, setSelectedCodes] = useState<string[]>([]);
  const [copying, setCopying] = useState(false);

  const filteredPresets = useMemo(() => {
    return STANDARD_CATALOG_PRESETS.filter((item) => {
      if (activeGroup !== "ALL" && item.group !== activeGroup) return false;
      if (!search.trim()) return true;
      const q = search.toLowerCase();
      return (
        item.name.toLowerCase().includes(q) ||
        item.code.toLowerCase().includes(q) ||
        item.specification.toLowerCase().includes(q) ||
        item.categoryName.toLowerCase().includes(q)
      );
    });
  }, [activeGroup, search]);

  const allVisibleSelected =
    filteredPresets.length > 0 && filteredPresets.every((it) => selectedCodes.includes(it.code));

  const toggleCode = (code: string) => {
    setSelectedCodes((prev) =>
      prev.includes(code) ? prev.filter((c) => c !== code) : [...prev, code],
    );
  };

  const toggleAllVisible = () => {
    if (allVisibleSelected) {
      const visibleSet = new Set(filteredPresets.map((i) => i.code));
      setSelectedCodes((prev) => prev.filter((c) => !visibleSet.has(c)));
    } else {
      setSelectedCodes((prev) => Array.from(new Set([...prev, ...filteredPresets.map((i) => i.code)])));
    }
  };

  const handleCopyItems = async (itemsToCopy: StandardCatalogPresetItem[]) => {
    if (itemsToCopy.length === 0) {
      toast.error("Pilih minimal 1 item standar untuk disalin ke Katalog Barang.");
      return;
    }

    setCopying(true);
    try {
      const existingMatsRes = await catalogApi.listMaterials({ page: 1, limit: 100 });
      const existingByCode = new Set(existingMatsRes.items.map((m) => m.code.toUpperCase()));
      const existingByName = new Set(
        existingMatsRes.items.map((m) => m.name.trim().toLowerCase()),
      );

      const categoryByCode = new Map(categories.map((c) => [c.code.toUpperCase(), c]));
      const categoryByName = new Map(categories.map((c) => [c.name.trim().toLowerCase(), c]));
      const unitByCode = new Map(units.map((u) => [u.code.toUpperCase(), u]));
      const unitBySymbol = new Map(units.map((u) => [u.symbol.trim().toLowerCase(), u]));

      let createdCount = 0;
      let skippedCount = 0;

      for (const preset of itemsToCopy) {
        if (
          existingByCode.has(preset.code.toUpperCase()) ||
          existingByName.has(preset.name.trim().toLowerCase())
        ) {
          skippedCount += 1;
          continue;
        }

        let category =
          categoryByCode.get(preset.categoryCode.toUpperCase()) ??
          categoryByName.get(preset.categoryName.trim().toLowerCase());

        if (!category) {
          category = await catalogApi.createMaterialCategory({
            code: preset.categoryCode,
            name: preset.categoryName,
            group: preset.categoryGroup,
            isActive: true,
          });
          categoryByCode.set(category.code.toUpperCase(), category);
          categoryByName.set(category.name.trim().toLowerCase(), category);
        }

        let unit =
          unitByCode.get(preset.unitCode.toUpperCase()) ??
          unitBySymbol.get(preset.unitSymbol.trim().toLowerCase());

        if (!unit) {
          unit = await catalogApi.createUnit({
            code: preset.unitCode,
            name: preset.unitName,
            symbol: preset.unitSymbol,
            isActive: true,
          });
          unitByCode.set(unit.code.toUpperCase(), unit);
          unitBySymbol.set(unit.symbol.trim().toLowerCase(), unit);
        }

        await catalogApi.createMaterial({
          code: preset.code,
          name: preset.name,
          categoryId: category.id,
          unitId: unit.id,
          unitPrice: preset.indicativePrice,
          priceSource: PriceSource.SURVEY,
          specification: preset.specification,
          notes: "Disalin dari Referensi Item Standar (harga indikatif dapat disesuaikan)",
          isActive: true,
        });
        existingByCode.add(preset.code.toUpperCase());
        existingByName.add(preset.name.trim().toLowerCase());
        createdCount += 1;
      }

      await onSyncedCatalog();
      setSelectedCodes([]);
      toast.success(
        `Selesai menyalin ke katalog: ${createdCount} item ditambahkan${
          skippedCount > 0 ? `, ${skippedCount} item dilewati karena sudah ada` : ""
        }.`,
      );
    } catch (err) {
      toast.error(extractApiErrorMessage(err, "Gagal menyalin referensi standar ke katalog"));
    } finally {
      setCopying(false);
    }
  };

  const countByGroup = useMemo(
    () => ({
      BAHAN: STANDARD_CATALOG_PRESETS.filter((i) => i.group === "BAHAN").length,
      UPAH: STANDARD_CATALOG_PRESETS.filter((i) => i.group === "UPAH").length,
      ALAT: STANDARD_CATALOG_PRESETS.filter((i) => i.group === "ALAT").length,
    }),
    [],
  );

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-border/50 pb-4">
          <div className="space-y-1">
            <CardTitle className="text-base flex items-center gap-2">
              <Layers className="h-4 w-4 text-primary" />
              Pustaka Referensi Item Konstruksi Standar
            </CardTitle>
            <CardDescription>
              Pilih bahan pokok, upah tenaga kerja, atau sewa alat standar lalu salin ke master{" "}
              <span className="font-medium text-foreground">Barang &amp; Perlengkapan</span>. Harga
              bersifat indikatif dan bisa diubah setelah masuk ke katalog.
            </CardDescription>
          </div>
          <Button
            type="button"
            size="sm"
            disabled={copying || selectedCodes.length === 0}
            onClick={() =>
              void handleCopyItems(
                STANDARD_CATALOG_PRESETS.filter((p) => selectedCodes.includes(p.code)),
              )
            }
            className="shrink-0"
          >
            <CopyPlus className="h-4 w-4" />
            {copying
              ? "Menyalin..."
              : `Salin ${selectedCodes.length > 0 ? `${selectedCodes.length} ` : ""}Terpilih ke Katalog`}
          </Button>
        </CardHeader>

        <CardContent className="pt-4 space-y-4">
          {/* Group Filter Chips + Search */}
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                size="sm"
                variant={activeGroup === "ALL" ? "default" : "outline"}
                onClick={() => setActiveGroup("ALL")}
              >
                Semua ({STANDARD_CATALOG_PRESETS.length})
              </Button>
              {(Object.keys(STANDARD_CATALOG_GROUP_LABELS) as StandardCatalogGroup[]).map((grp) => (
                <Button
                  key={grp}
                  type="button"
                  size="sm"
                  variant={activeGroup === grp ? "default" : "outline"}
                  onClick={() => setActiveGroup(grp)}
                >
                  {STANDARD_CATALOG_GROUP_LABELS[grp]} ({countByGroup[grp]})
                </Button>
              ))}
            </div>

            <div className="relative w-full lg:w-72">
              <Search className="h-4 w-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" />
              <Input
                placeholder="Cari bahan, upah, atau alat..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-9 h-9 text-xs"
              />
            </div>
          </div>

          <div className="overflow-x-auto rounded-xl border border-border/60">
            <table className="w-full text-left text-sm">
              <thead className="bg-muted/50 text-xs font-semibold uppercase tracking-wider text-muted-foreground border-b border-border/60">
                <tr>
                  <th className="py-3 px-3 w-10 text-center">
                    <input
                      type="checkbox"
                      aria-label="Pilih semua item yang tampil"
                      checked={allVisibleSelected}
                      onChange={toggleAllVisible}
                      className="h-4 w-4 rounded border-slate-300 text-primary"
                    />
                  </th>
                  <th className="py-3 px-3">Kode</th>
                  <th className="py-3 px-3">Uraian &amp; Spesifikasi</th>
                  <th className="py-3 px-3">Kelompok</th>
                  <th className="py-3 px-3 text-center">Satuan</th>
                  <th className="py-3 px-3 text-right">Harga Acuan Indikatif</th>
                  <th className="py-3 px-3 text-center">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/40 bg-background">
                {filteredPresets.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-xs text-muted-foreground">
                      Tidak ada referensi item yang cocok dengan pencarian Anda.
                    </td>
                  </tr>
                ) : (
                  filteredPresets.map((item) => {
                    const checked = selectedCodes.includes(item.code);
                    return (
                      <tr key={item.code} className="hover:bg-muted/30 transition-colors">
                        <td className="py-3 px-3 text-center">
                          <input
                            type="checkbox"
                            aria-label={`Pilih ${item.name}`}
                            checked={checked}
                            onChange={() => toggleCode(item.code)}
                            className="h-4 w-4 rounded border-slate-300 text-primary"
                          />
                        </td>
                        <td className="py-3 px-3 font-mono text-xs text-muted-foreground">
                          {item.code}
                        </td>
                        <td className="py-3 px-3">
                          <p className="font-medium text-foreground">{item.name}</p>
                          <p className="text-xs text-muted-foreground">{item.specification}</p>
                        </td>
                        <td className="py-3 px-3">
                          <Badge variant="outline" className="text-[11px] font-normal">
                            {STANDARD_CATALOG_GROUP_LABELS[item.group]}
                          </Badge>
                        </td>
                        <td className="py-3 px-3 text-center font-mono text-xs">
                          {item.unitSymbol}
                        </td>
                        <td className="py-3 px-3 text-right font-mono text-xs font-semibold text-primary">
                          {formatCurrency(item.indicativePrice)}
                        </td>
                        <td className="py-3 px-3 text-center">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={copying}
                            onClick={() => void handleCopyItems([item])}
                            className="h-8 text-xs"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5 text-primary" />
                            Salin
                          </Button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          <div className="rounded-xl bg-slate-50 dark:bg-muted/30 border border-border/60 px-3.5 py-2.5 flex items-center gap-2 text-xs text-muted-foreground">
            <Wrench className="h-4 w-4 shrink-0 text-primary" />
            <span>
              Item yang sudah pernah disalin (kode/nama sama) otomatis dilewati agar tidak terjadi
              duplikasi pada katalog.
            </span>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
