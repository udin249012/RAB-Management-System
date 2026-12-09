import { useEffect, useState } from "react";
import { Check, ChevronLeft, ChevronRight, Plus, Search } from "lucide-react";
import type { PaginationMeta, RegionalPriceItemGroup, Unit } from "@rab/shared-types";
import { catalogApi } from "@/services/api/catalogApi";
import { priceReferencesApi } from "@/services/api/priceReferencesApi";
import { formatCurrency } from "@/utils/formatters";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { Select } from "@/components/ui/select";

export interface PickedReferenceItem {
  name: string;
  unitSnapshot: string;
  unitPriceSnapshot: number;
  sourceLabel: string;
}

interface RabReferencePickerModalProps {
  open: boolean;
  onClose: () => void;
  targetSectionName: string;
  units: Unit[];
  onPick: (item: PickedReferenceItem) => void;
}

type SourceTab = "dki" | "bodetabek" | "internal";
type DkiCategory = "MATERIAL" | "VENDOR" | "HSP" | "ALAT" | "UPAH";

const BODETABEK_REGIONS = [
  "Kota Bekasi",
  "Kota Depok",
  "Kab. Bogor",
  "Kota Tangerang",
  "Kota Tangerang Selatan",
  "Kab. Tangerang",
] as const;

interface PickerRow {
  key: string;
  code: string;
  name: string;
  meta: string;
  unit: string;
  price: number;
}

export function RabReferencePickerModal({
  open,
  onClose,
  targetSectionName,
  units,
  onPick,
}: RabReferencePickerModalProps) {
  const [sourceTab, setSourceTab] = useState<SourceTab>("dki");
  const [dkiCategory, setDkiCategory] = useState<DkiCategory>("MATERIAL");
  const [bodetabekRegion, setBodetabekRegion] = useState<string>("Kota Bekasi");
  const [bodetabekGroup, setBodetabekGroup] = useState<RegionalPriceItemGroup>("MATERIAL");

  const [searchInput, setSearchInput] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [page, setPage] = useState(1);

  const [rows, setRows] = useState<PickerRow[]>([]);
  const [meta, setMeta] = useState<PaginationMeta | undefined>();
  const [loading, setLoading] = useState(false);
  const [pickedKeys, setPickedKeys] = useState<Record<string, number>>({});

  useEffect(() => {
    const trimmed = searchInput.trim();
    const timer = window.setTimeout(() => {
      setDebouncedSearch((prev) => {
        if (prev !== trimmed) setPage(1);
        return trimmed;
      });
    }, 300);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    if (!open) return;
    setPickedKeys({});
  }, [open, targetSectionName]);

  useEffect(() => {
    if (!open) return;
    let active = true;
    setLoading(true);

    const unitMap = new Map(units.map((u) => [u.id, u.symbol]));

    const run = async () => {
      try {
        if (sourceTab === "dki") {
          if (dkiCategory === "HSP") {
            const res = await priceReferencesApi.listPublicHsp({
              search: debouncedSearch || undefined,
              page,
              limit: 8,
            });
            if (!active) return;
            setRows(
              res.items.map((item) => ({
                key: `dki-hsp-${item.id}`,
                code: `HSP-${item.id}`,
                name: item.name,
                meta: `${item.categoryName} • Bangun Jakarta DKI 2026`,
                unit: item.unit,
                price: item.totalPrice,
              })),
            );
            setMeta(res.meta);
          } else if (dkiCategory === "VENDOR") {
            const res = await priceReferencesApi.listPublicCatalog({
              sourceMode: "vendor",
              search: debouncedSearch || undefined,
              page,
              limit: 8,
            });
            if (!active) return;
            setRows(
              res.items.map((item) => ({
                key: `dki-vnd-${item.id}`,
                code: `VND-${item.id}`,
                name: item.name,
                meta: [item.brand, item.vendor, "Katalog Vendor DKI 2026"]
                  .filter(Boolean)
                  .join(" • "),
                unit: item.unit,
                price: item.unitPrice,
              })),
            );
            setMeta(res.meta);
          } else {
            const kategoriMaterialId: 1 | 2 | 3 =
              dkiCategory === "ALAT" ? 1 : dkiCategory === "UPAH" ? 3 : 2;
            const prefix =
              dkiCategory === "ALAT" ? "ALT" : dkiCategory === "UPAH" ? "UPH" : "BJ";
            const res = await priceReferencesApi.listPublicCatalog({
              sourceMode: "survey",
              kategoriMaterialId,
              search: debouncedSearch || undefined,
              page,
              limit: 8,
            });
            if (!active) return;
            setRows(
              res.items.map((item) => ({
                key: `dki-${prefix}-${item.id}`,
                code: `${prefix}-${item.id}`,
                name: item.name,
                meta: [item.brand, item.subCategory || item.category, "Bangun Jakarta DKI 2026"]
                  .filter(Boolean)
                  .join(" • "),
                unit: item.unit,
                price: item.unitPrice,
              })),
            );
            setMeta(res.meta);
          }
        } else if (sourceTab === "bodetabek") {
          const res = await priceReferencesApi.listPublicRegionalPrices({
            regionName: bodetabekRegion,
            itemGroup: bodetabekGroup,
            search: debouncedSearch || undefined,
            page,
            limit: 8,
          });
          if (!active) return;
          setRows(
            res.items.map((item) => ({
              key: `reg-${item.id}`,
              code: item.code,
              name: item.name,
              meta: item.sourceDocument,
              unit: item.unitSymbol,
              price: item.unitPrice,
            })),
          );
          setMeta(res.meta);
        } else {
          const res = await catalogApi.listMaterials({
            search: debouncedSearch || undefined,
            page,
            limit: 8,
            isActive: "true",
          });
          if (!active) return;
          setRows(
            res.items.map((item) => ({
              key: `int-${item.id}`,
              code: item.code,
              name: item.name,
              meta: item.specification || "Katalog Internal",
              unit: unitMap.get(item.unitId) ?? "unit",
              price: item.unitPrice,
            })),
          );
          setMeta(res.meta);
        }
      } catch {
        if (!active) return;
        setRows([]);
        setMeta({ page: 1, limit: 8, total: 0, totalPages: 1 });
      } finally {
        if (active) setLoading(false);
      }
    };

    void run();
    return () => {
      active = false;
    };
  }, [open, sourceTab, dkiCategory, bodetabekRegion, bodetabekGroup, debouncedSearch, page, units]);

  const handleSelectRow = (row: PickerRow) => {
    onPick({
      name: row.name,
      unitSnapshot: row.unit || "unit",
      unitPriceSnapshot: row.price,
      sourceLabel: `${row.code} • ${row.meta}`,
    });
    setPickedKeys((prev) => ({ ...prev, [row.key]: (prev[row.key] ?? 0) + 1 }));
  };

  const totalPages = Math.max(1, meta?.totalPages ?? 1);
  const totalItems = meta?.total ?? rows.length;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Ambil Item dari Harga Acuan Resmi & Katalog"
      description={`Item yang dipilih akan langsung masuk ke divisi "${targetSectionName || "Divisi Aktif"}" lengkap dengan satuan dan harga resminya.`}
      maxWidthClassName="max-w-4xl"
      footer={
        <div className="flex w-full items-center justify-between gap-3">
          <span className="text-xs text-muted-foreground">
            Klik <strong>+ Pilih</strong> untuk menambahkan satu atau beberapa item sekaligus.
          </span>
          <Button type="button" size="sm" onClick={onClose}>
            Selesai
          </Button>
        </div>
      }
    >
      <div className="space-y-4">
        <div
          role="tablist"
          aria-label="Sumber harga acuan"
          className="grid grid-cols-3 gap-1.5 rounded-lg bg-muted/60 p-1"
        >
          {(
            [
              { id: "dki", label: "DKI Jakarta (Live)" },
              { id: "bodetabek", label: "SSH Bodetabek" },
              { id: "internal", label: "Katalog Internal" },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={sourceTab === tab.id}
              onClick={() => {
                setSourceTab(tab.id);
                setPage(1);
              }}
              className={cn(
                "rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                sourceTab === tab.id
                  ? "bg-primary text-primary-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground hover:bg-muted",
              )}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {sourceTab === "dki" && (
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { id: "MATERIAL", label: "Survei Material" },
                { id: "VENDOR", label: "Katalog Vendor" },
                { id: "HSP", label: "Jasa / HSP" },
                { id: "ALAT", label: "Peralatan" },
                { id: "UPAH", label: "Upah Kerja" },
              ] as const
            ).map((cat) => (
              <Button
                key={cat.id}
                type="button"
                size="sm"
                className="h-8 text-xs"
                variant={dkiCategory === cat.id ? "default" : "outline"}
                onClick={() => {
                  setDkiCategory(cat.id);
                  setPage(1);
                }}
              >
                {cat.label}
              </Button>
            ))}
          </div>
        )}

        {sourceTab === "bodetabek" && (
          <div className="grid gap-2 sm:grid-cols-12 items-center">
            <div className="sm:col-span-5">
              <Select
                aria-label="Pilih wilayah Bodetabek"
                value={bodetabekRegion}
                onChange={(e) => {
                  setBodetabekRegion(e.target.value);
                  setPage(1);
                }}
              >
                {BODETABEK_REGIONS.map((region) => (
                  <option key={region} value={region}>
                    {region}
                  </option>
                ))}
              </Select>
            </div>
            <div className="sm:col-span-7 flex flex-wrap gap-1.5">
              {(
                [
                  { id: "MATERIAL", label: "Material" },
                  { id: "PEKERJAAN", label: "Jasa / HSPK" },
                  { id: "ALAT", label: "Peralatan" },
                  { id: "UPAH", label: "Upah Kerja" },
                ] as const
              ).map((grp) => (
                <Button
                  key={grp.id}
                  type="button"
                  size="sm"
                  className="h-8 text-xs"
                  variant={bodetabekGroup === grp.id ? "default" : "outline"}
                  onClick={() => {
                    setBodetabekGroup(grp.id);
                    setPage(1);
                  }}
                >
                  {grp.label}
                </Button>
              ))}
            </div>
          </div>
        )}

        <div className="flex items-center gap-2">
          <div className="relative flex-1 min-w-0">
            <Search className="h-3.5 w-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" />
            <Input
              aria-label="Cari item harga acuan"
              placeholder="Ketik kata kunci (mis. karpet, vinyl, cat tembok, kabel nym, stop kontak, tukang)..."
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              className="pl-8 h-9 text-xs"
            />
          </div>
          {searchInput && (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="h-9 px-2.5 text-xs shrink-0"
              onClick={() => {
                setSearchInput("");
                setDebouncedSearch("");
                setPage(1);
              }}
            >
              Reset
            </Button>
          )}
        </div>

        <div className="rounded-lg border border-border/70 overflow-hidden bg-background">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] text-left text-xs">
              <thead className="bg-muted/50 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground border-b border-border/60">
                <tr>
                  <th className="py-2.5 px-3 w-[52%]">Uraian &amp; Sumber</th>
                  <th className="py-2.5 px-3 text-center w-[13%]">Satuan</th>
                  <th className="py-2.5 px-3 text-right w-[21%]">Harga Resmi</th>
                  <th className="py-2.5 px-3 text-right w-[14%]">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/50">
                {loading ? (
                  Array.from({ length: 6 }, (_, idx) => (
                    <tr key={`sk-${idx}`} className="h-[48px]">
                      <td className="py-2.5 px-3">
                        <div className="h-3.5 w-3/4 rounded bg-muted animate-pulse" />
                        <div className="h-2.5 w-1/2 rounded bg-muted/70 mt-1.5 animate-pulse" />
                      </td>
                      <td className="py-2.5 px-3 text-center">
                        <div className="h-3 w-10 mx-auto rounded bg-muted animate-pulse" />
                      </td>
                      <td className="py-2.5 px-3 text-right">
                        <div className="h-3 w-20 ml-auto rounded bg-muted animate-pulse" />
                      </td>
                      <td className="py-2.5 px-3 text-right">
                        <div className="h-7 w-14 ml-auto rounded bg-muted animate-pulse" />
                      </td>
                    </tr>
                  ))
                ) : rows.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-10 px-4 text-center text-muted-foreground">
                      Tidak ada item yang cocok. Coba kata kunci lebih pendek atau ganti kategori.
                    </td>
                  </tr>
                ) : (
                  rows.map((row) => {
                    const addedCount = pickedKeys[row.key] ?? 0;
                    return (
                      <tr key={row.key} className="hover:bg-muted/30">
                        <td className="py-2 px-3">
                          <p className="font-semibold text-foreground line-clamp-1" title={row.name}>
                            {row.name}
                          </p>
                          <p
                            className="text-[11px] text-muted-foreground truncate"
                            title={`${row.code} • ${row.meta}`}
                          >
                            {row.code} • {row.meta}
                          </p>
                        </td>
                        <td className="py-2 px-3 text-center font-medium">{row.unit}</td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums font-bold text-primary whitespace-nowrap">
                          {formatCurrency(row.price)}
                        </td>
                        <td className="py-2 px-3 text-right whitespace-nowrap">
                          <Button
                            type="button"
                            size="sm"
                            variant={addedCount > 0 ? "secondary" : "default"}
                            className="h-7 px-2.5 text-xs"
                            onClick={() => handleSelectRow(row)}
                          >
                            {addedCount > 0 ? (
                              <>
                                <Check className="h-3 w-3 text-emerald-600" />
                                <span>+{addedCount}</span>
                              </>
                            ) : (
                              <>
                                <Plus className="h-3 w-3" />
                                <span>Pilih</span>
                              </>
                            )}
                          </Button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between text-[11px] text-muted-foreground">
          <div className="flex items-center gap-2">
            <span>
              Total <strong className="text-foreground">{totalItems.toLocaleString("id-ID")}</strong>{" "}
              item • Halaman <strong className="text-foreground">{page}</strong> dari{" "}
              <strong className="text-foreground">{totalPages.toLocaleString("id-ID")}</strong>
            </span>
            {Object.keys(pickedKeys).length > 0 && (
              <Badge variant="secondary" className="text-[10px]">
                {Object.values(pickedKeys).reduce((a, b) => a + b, 0)} item ditambahkan
              </Badge>
            )}
          </div>
          <div className="flex items-center gap-1.5">
            <Button
              type="button"
              size="icon"
              variant="outline"
              aria-label="Halaman sebelumnya"
              className="h-7 w-7"
              disabled={page <= 1 || loading}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              <ChevronLeft className="h-3.5 w-3.5" />
            </Button>
            <Button
              type="button"
              size="icon"
              variant="outline"
              aria-label="Halaman berikutnya"
              className="h-7 w-7"
              disabled={page >= totalPages || loading}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            >
              <ChevronRight className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>
      </div>
    </Modal>
  );
}
