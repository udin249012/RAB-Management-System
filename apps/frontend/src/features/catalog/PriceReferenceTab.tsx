import { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import {
  Building2,
  ChevronLeft,
  ChevronRight,
  CopyPlus,
  Download,
  Eye,
  FileSpreadsheet,
  Layers,
  MapPin,
  Pencil,
  Plus,
  Search,
  Trash2,
  Upload,
} from "lucide-react";
import { toast } from "sonner";
import type {
  BangunJakartaCatalogItem,
  BangunJakartaCatalogSourceMode,
  BangunJakartaHspCategory,
  BangunJakartaHspDetail,
  BangunJakartaHspItem,
  PaginationMeta,
  RegionalPriceEntry,
  RegionalPriceImportResult,
  RegionalPriceItemGroup,
} from "@rab/shared-types";
import { priceReferencesApi } from "@/services/api/priceReferencesApi";
import { extractApiErrorMessage } from "@/services/api/axiosClient";
import { formatCurrency } from "@/utils/formatters";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { ErrorState } from "@/components/shared/ErrorState";
import { FormField } from "@/components/shared/FormField";
import { LoadingState } from "@/components/shared/LoadingState";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Modal, ModalFooter } from "@/components/ui/modal";
import { Select } from "@/components/ui/select";

type ReferenceViewKey = "dki-katalog" | "dki-hsp" | "bodetabek-ssh";

const JABODETABEK_REGIONS = [
  "DKI Jakarta",
  "Kota Depok",
  "Kota Bogor",
  "Kab. Bogor",
  "Kota Bekasi",
  "Kab. Bekasi",
  "Kota Tangerang",
  "Kota Tangerang Selatan",
  "Kab. Tangerang",
] as const;

const ITEM_GROUP_LABELS: Record<RegionalPriceItemGroup, string> = {
  MATERIAL: "Material",
  UPAH: "Upah",
  ALAT: "Peralatan",
  PEKERJAAN: "Pekerjaan (HSPK)",
};

interface PriceReferenceTabProps {
  onSyncedCatalog: () => Promise<void>;
}

export function PriceReferenceTab({ onSyncedCatalog }: PriceReferenceTabProps) {
  const [searchParams] = useSearchParams();
  const initialViewParam = searchParams.get("view");
  const [activeView, setActiveView] = useState<ReferenceViewKey>(
    initialViewParam === "hsp"
      ? "dki-hsp"
      : initialViewParam === "ssh"
        ? "bodetabek-ssh"
        : "dki-katalog",
  );

  // 1. Bangun Jakarta Katalog state
  const [bjSourceMode, setBjSourceMode] = useState<BangunJakartaCatalogSourceMode>("survey");
  const [bjKategoriId, setBjKategoriId] = useState<"" | 1 | 2 | 3>("");
  const [bjCatalogSearchInput, setBjCatalogSearchInput] = useState("");
  const [bjCatalogSearch, setBjCatalogSearch] = useState("");
  const [bjCatalogPage, setBjCatalogPage] = useState(1);

  useEffect(() => {
    const trimmed = bjCatalogSearchInput.trim();
    const timer = window.setTimeout(() => {
      setBjCatalogSearch((prev) => {
        if (prev !== trimmed) setBjCatalogPage(1);
        return trimmed;
      });
    }, 300);
    return () => window.clearTimeout(timer);
  }, [bjCatalogSearchInput]);
  const [bjCatalogItems, setBjCatalogItems] = useState<BangunJakartaCatalogItem[]>([]);
  const [bjCatalogMeta, setBjCatalogMeta] = useState<PaginationMeta | undefined>();
  const [bjCatalogLoading, setBjCatalogLoading] = useState(false);
  const [bjCatalogError, setBjCatalogError] = useState<string | null>(null);
  const [selectedBjIds, setSelectedBjIds] = useState<number[]>([]);
  const [copyingMaterials, setCopyingMaterials] = useState(false);

  // 2. Bangun Jakarta HSP state
  const [bjHspCategories, setBjHspCategories] = useState<BangunJakartaHspCategory[]>([]);
  const [bjHspCategoryId, setBjHspCategoryId] = useState<string>("");
  const [bjHspSearchInput, setBjHspSearchInput] = useState("");
  const [bjHspSearch, setBjHspSearch] = useState("");
  const [bjHspPage, setBjHspPage] = useState(1);
  const [bjHspItems, setBjHspItems] = useState<BangunJakartaHspItem[]>([]);
  const [bjHspMeta, setBjHspMeta] = useState<PaginationMeta | undefined>();
  const [bjHspLoading, setBjHspLoading] = useState(false);
  const [bjHspError, setBjHspError] = useState<string | null>(null);
  const [hspDetailModal, setHspDetailModal] = useState<BangunJakartaHspDetail | null>(null);
  const [loadingHspDetailId, setLoadingHspDetailId] = useState<number | null>(null);
  const [copyingHspId, setCopyingHspId] = useState<number | null>(null);

  // 3. Regional SSH Bodetabek state
  const [regRegionFilter, setRegRegionFilter] = useState("");
  const [regGroupFilter, setRegGroupFilter] = useState<"" | RegionalPriceItemGroup>("");
  const [regSearchInput, setRegSearchInput] = useState("");
  const [regSearch, setRegSearch] = useState("");
  const [regPage, setRegPage] = useState(1);
  const [regItems, setRegItems] = useState<RegionalPriceEntry[]>([]);
  const [regMeta, setRegMeta] = useState<PaginationMeta | undefined>();
  const [regLoading, setRegLoading] = useState(false);
  const [regError, setRegError] = useState<string | null>(null);
  const [selectedRegIds, setSelectedRegIds] = useState<string[]>([]);

  // Regional CRUD & Import modals
  const [regFormOpen, setRegFormOpen] = useState(false);
  const [editingReg, setEditingReg] = useState<RegionalPriceEntry | null>(null);
  const [formRegion, setFormRegion] = useState("Kota Depok");
  const [formGroup, setFormGroup] = useState<RegionalPriceItemGroup>("MATERIAL");
  const [formCode, setFormCode] = useState("");
  const [formName, setFormName] = useState("");
  const [formSpec, setFormSpec] = useState("");
  const [formUnit, setFormUnit] = useState("Sak");
  const [formPrice, setFormPrice] = useState("");
  const [formYear, setFormYear] = useState("2026");
  const [formSourceDoc, setFormSourceDoc] = useState("Perwali Depok No. 19 Tahun 2025");
  const [formNotes, setFormNotes] = useState("");
  const [savingReg, setSavingReg] = useState(false);

  const [deleteRegTarget, setDeleteRegTarget] = useState<RegionalPriceEntry | null>(null);
  const [deletingReg, setDeletingReg] = useState(false);

  const [importOpen, setImportOpen] = useState(false);
  const [importFile, setImportFile] = useState<File | null>(null);
  const [importingExcel, setImportingExcel] = useState(false);
  const [downloadingTpl, setDownloadingTpl] = useState(false);
  const [importResult, setImportResult] = useState<RegionalPriceImportResult | null>(null);

  const loadBjCatalog = useCallback(async () => {
    setBjCatalogLoading(true);
    setBjCatalogError(null);
    try {
      const res = await priceReferencesApi.listBangunJakartaCatalog({
        sourceMode: bjSourceMode,
        page: bjCatalogPage,
        limit: 15,
        search: bjCatalogSearch || undefined,
        kategoriMaterialId: bjSourceMode === "survey" && bjKategoriId !== "" ? bjKategoriId : undefined,
      });
      setBjCatalogItems(res.items);
      setBjCatalogMeta(res.meta);
      setSelectedBjIds([]);
    } catch (err) {
      setBjCatalogError(extractApiErrorMessage(err, "Gagal memuat katalog Bangun Jakarta DKI"));
    } finally {
      setBjCatalogLoading(false);
    }
  }, [bjSourceMode, bjKategoriId, bjCatalogPage, bjCatalogSearch]);

  const loadBjHspCategories = useCallback(async () => {
    try {
      const cats = await priceReferencesApi.listBangunJakartaHspCategories();
      setBjHspCategories(cats);
    } catch {
      // Categories filter remains optional if upstream list fails
    }
  }, []);

  const loadBjHsp = useCallback(async () => {
    setBjHspLoading(true);
    setBjHspError(null);
    try {
      const res = await priceReferencesApi.listBangunJakartaHsp({
        page: bjHspPage,
        limit: 15,
        search: bjHspSearch || undefined,
        parentPekerjaanId: bjHspCategoryId ? Number(bjHspCategoryId) : undefined,
      });
      setBjHspItems(res.items);
      setBjHspMeta(res.meta);
    } catch (err) {
      setBjHspError(extractApiErrorMessage(err, "Gagal memuat daftar HSP Bangun Jakarta DKI"));
    } finally {
      setBjHspLoading(false);
    }
  }, [bjHspPage, bjHspSearch, bjHspCategoryId]);

  const loadRegionalPrices = useCallback(async () => {
    setRegLoading(true);
    setRegError(null);
    try {
      const res = await priceReferencesApi.listRegionalPrices({
        page: regPage,
        limit: 15,
        regionName: regRegionFilter || undefined,
        itemGroup: regGroupFilter || undefined,
        search: regSearch || undefined,
      });
      setRegItems(res.items);
      setRegMeta(res.meta);
      setSelectedRegIds([]);
    } catch (err) {
      setRegError(extractApiErrorMessage(err, "Gagal memuat daftar SSH/HSPK wilayah"));
    } finally {
      setRegLoading(false);
    }
  }, [regPage, regRegionFilter, regGroupFilter, regSearch]);

  useEffect(() => {
    if (activeView === "dki-katalog") {
      void loadBjCatalog();
    } else if (activeView === "dki-hsp") {
      if (bjHspCategories.length === 0) void loadBjHspCategories();
      void loadBjHsp();
    } else {
      void loadRegionalPrices();
    }
  }, [
    activeView,
    bjHspCategories.length,
    loadBjCatalog,
    loadBjHsp,
    loadBjHspCategories,
    loadRegionalPrices,
  ]);

  const handleCopyBjItems = async (itemsToCopy: BangunJakartaCatalogItem[]) => {
    if (itemsToCopy.length === 0) return;
    setCopyingMaterials(true);
    try {
      const res = await priceReferencesApi.copyMaterialsToCatalog({
        items: itemsToCopy.map((item) => {
          const catLower = `${item.category} ${item.subCategory ?? ""}`.toLowerCase();
          const unitUpper = item.unit.trim().toUpperCase();
          const isUpah =
            bjKategoriId === 3 ||
            unitUpper === "OH" ||
            unitUpper === "OJ" ||
            catLower.includes("upah") ||
            catLower.includes("tenaga") ||
            catLower.includes("pekerja");
          const isAlat = !isUpah && (bjKategoriId === 1 || catLower.includes("alat"));
          const itemGroup: RegionalPriceItemGroup = isUpah
            ? "UPAH"
            : isAlat
              ? "ALAT"
              : "MATERIAL";
          const codePrefix = isUpah ? "UPH" : isAlat ? "ALT" : "BJ";
          return {
            code: `${codePrefix}-${item.id}`,
            name: item.name,
            unitSymbol: item.unit,
            unitPrice: item.unitPrice,
            categoryLabel: isUpah
              ? "Upah & Tenaga Kerja"
              : isAlat
                ? item.subCategory || "Peralatan Konstruksi"
                : item.subCategory || item.category,
            itemGroup,
            brand: item.brand,
            specification: item.region ? `Wilayah DKI: ${item.region}` : undefined,
            supplier: item.vendor,
            vendorContact: item.vendorPhone,
            sourceReference: `Bangun Jakarta DKI (${item.year}) — ${
              item.sourceMode === "survey" ? "Hasil Survei" : "Katalog Vendor"
            }`,
            isVendorQuote: item.sourceMode === "vendor",
          };
        }),
      });
      await onSyncedCatalog();
      setSelectedBjIds([]);
      toast.success(
        `Berhasil menyalin ke Katalog Barang: ${res.createdCount} baru${
          res.skippedCount > 0 ? `, ${res.skippedCount} dilewati (sudah ada)` : ""
        }.`,
      );
    } catch (err) {
      toast.error(extractApiErrorMessage(err, "Gagal menyalin item ke Katalog Barang"));
    } finally {
      setCopyingMaterials(false);
    }
  };

  const handleViewHspDetail = async (id: number) => {
    setLoadingHspDetailId(id);
    try {
      const detail = await priceReferencesApi.getBangunJakartaHspDetail(id);
      setHspDetailModal(detail);
    } catch (err) {
      toast.error(extractApiErrorMessage(err, "Gagal memuat rincian HSP Bangun Jakarta"));
    } finally {
      setLoadingHspDetailId(null);
    }
  };

  const handleCopyHspToAhsp = async (hspId: number) => {
    setCopyingHspId(hspId);
    try {
      const res = await priceReferencesApi.copyBangunJakartaHspToAhsp(hspId);
      await onSyncedCatalog();
      if (res.alreadyExisted) {
        toast.info(`Analisis ${res.ahspCode} sudah tersedia di menu AHSP Anda.`);
      } else {
        toast.success(
          `HSP disalin ke menu AHSP (${res.ahspCode}) beserta ${res.componentsImported} komponen.`,
        );
      }
    } catch (err) {
      toast.error(extractApiErrorMessage(err, "Gagal menyalin HSP ke menu AHSP"));
    } finally {
      setCopyingHspId(null);
    }
  };

  const handleCopyRegionalItems = async (itemsToCopy: RegionalPriceEntry[]) => {
    if (itemsToCopy.length === 0) return;
    setCopyingMaterials(true);
    try {
      const res = await priceReferencesApi.copyMaterialsToCatalog({
        items: itemsToCopy.map((item) => ({
          code: item.code,
          name: item.name,
          unitSymbol: item.unitSymbol,
          unitPrice: item.unitPrice,
          categoryLabel: ITEM_GROUP_LABELS[item.itemGroup],
          itemGroup: item.itemGroup,
          specification: item.specification,
          sourceReference: `${item.regionName} (${item.year}) — ${item.sourceDocument}`,
          isVendorQuote: false,
        })),
      });
      await onSyncedCatalog();
      setSelectedRegIds([]);
      toast.success(
        `Berhasil menyalin ke Katalog Barang: ${res.createdCount} baru${
          res.skippedCount > 0 ? `, ${res.skippedCount} dilewati (sudah ada)` : ""
        }.`,
      );
    } catch (err) {
      toast.error(extractApiErrorMessage(err, "Gagal menyalin item SSH ke Katalog Barang"));
    } finally {
      setCopyingMaterials(false);
    }
  };

  const openCreateRegModal = () => {
    setEditingReg(null);
    setFormRegion(regRegionFilter || "Kota Depok");
    setFormGroup("MATERIAL");
    setFormCode("");
    setFormName("");
    setFormSpec("");
    setFormUnit("Sak");
    setFormPrice("");
    setFormYear("2026");
    setFormSourceDoc("Perwali Depok No. 19 Tahun 2025");
    setFormNotes("");
    setRegFormOpen(true);
  };

  const openEditRegModal = (entry: RegionalPriceEntry) => {
    setEditingReg(entry);
    setFormRegion(entry.regionName);
    setFormGroup(entry.itemGroup);
    setFormCode(entry.code);
    setFormName(entry.name);
    setFormSpec(entry.specification ?? "");
    setFormUnit(entry.unitSymbol);
    setFormPrice(String(entry.unitPrice));
    setFormYear(String(entry.year));
    setFormSourceDoc(entry.sourceDocument);
    setFormNotes(entry.notes ?? "");
    setRegFormOpen(true);
  };

  const handleSaveRegional = async (e: React.FormEvent) => {
    e.preventDefault();
    const numericPrice = Number(formPrice);
    if (!Number.isFinite(numericPrice) || numericPrice <= 0) {
      toast.error("Harga satuan harus lebih besar dari 0");
      return;
    }

    setSavingReg(true);
    try {
      const payload = {
        regionName: formRegion.trim(),
        itemGroup: formGroup,
        code: formCode.trim(),
        name: formName.trim(),
        specification: formSpec.trim() || undefined,
        unitSymbol: formUnit.trim(),
        unitPrice: numericPrice,
        year: Number(formYear) || 2026,
        sourceDocument: formSourceDoc.trim(),
        notes: formNotes.trim() || undefined,
      };
      if (editingReg) {
        await priceReferencesApi.updateRegionalPrice(editingReg.id, payload);
        toast.success("Data harga acuan wilayah berhasil diperbarui");
      } else {
        await priceReferencesApi.createRegionalPrice(payload);
        toast.success("Data harga acuan wilayah berhasil ditambahkan");
      }
      setRegFormOpen(false);
      await loadRegionalPrices();
    } catch (err) {
      toast.error(extractApiErrorMessage(err, "Gagal menyimpan data harga acuan wilayah"));
    } finally {
      setSavingReg(false);
    }
  };

  const handleDeleteRegional = async () => {
    if (!deleteRegTarget) return;
    setDeletingReg(true);
    try {
      await priceReferencesApi.deleteRegionalPrice(deleteRegTarget.id);
      toast.success("Data harga acuan wilayah dihapus");
      setDeleteRegTarget(null);
      await loadRegionalPrices();
    } catch (err) {
      toast.error(extractApiErrorMessage(err, "Gagal menghapus data harga acuan"));
    } finally {
      setDeletingReg(false);
    }
  };

  const handleDownloadTemplate = async () => {
    setDownloadingTpl(true);
    try {
      const blob = await priceReferencesApi.downloadRegionalTemplate();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "template-ssh-jabodetabek.xlsx";
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      toast.error(extractApiErrorMessage(err, "Gagal mengunduh template Excel SSH"));
    } finally {
      setDownloadingTpl(false);
    }
  };

  const handleImportExcel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!importFile) {
      toast.error("Pilih file .xlsx terlebih dahulu");
      return;
    }
    setImportingExcel(true);
    try {
      const result = await priceReferencesApi.importRegionalExcel(importFile);
      setImportResult(result);
      toast.success(
        `Import selesai: ${result.createdCount} baru, ${result.updatedCount} diperbarui.`,
      );
      await loadRegionalPrices();
    } catch (err) {
      toast.error(extractApiErrorMessage(err, "Gagal memproses file Excel SSH"));
    } finally {
      setImportingExcel(false);
    }
  };

  const allBjSelected =
    bjCatalogItems.length > 0 && bjCatalogItems.every((it) => selectedBjIds.includes(it.id));
  const allRegSelected =
    regItems.length > 0 && regItems.every((it) => selectedRegIds.includes(it.id));

  return (
    <div className="space-y-4">
      {/* Sub-navigation Switcher */}
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          size="sm"
          variant={activeView === "dki-katalog" ? "default" : "outline"}
          onClick={() => setActiveView("dki-katalog")}
        >
          <Building2 className="h-4 w-4" />
          Material &amp; Survei DKI (Bangun Jakarta)
        </Button>
        <Button
          type="button"
          size="sm"
          variant={activeView === "dki-hsp" ? "default" : "outline"}
          onClick={() => setActiveView("dki-hsp")}
        >
          <Layers className="h-4 w-4" />
          HSP / AHSP DKI 2026
        </Button>
        <Button
          type="button"
          size="sm"
          variant={activeView === "bodetabek-ssh" ? "default" : "outline"}
          onClick={() => setActiveView("bodetabek-ssh")}
        >
          <MapPin className="h-4 w-4" />
          SSH / HSPK Bodetabek (Excel &amp; Manual)
        </Button>
      </div>

      {/* VIEW 1: BANGUN JAKARTA KATALOG */}
      {activeView === "dki-katalog" && (
        <Card>
          <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-border/50 pb-4">
            <div className="space-y-1">
              <CardTitle className="text-base">
                Referensi Material &amp; Survei Harga DKI Jakarta (Bangun Jakarta)
              </CardTitle>
              <CardDescription>
                Terhubung langsung ke portal resmi Dinas Cipta Karya, Tata Ruang &amp; Pertanahan
                DKI Jakarta (tanpa API Key). Pilih item lalu salin ke{" "}
                <span className="font-medium text-foreground">Barang &amp; Perlengkapan</span>.
              </CardDescription>
            </div>
            <Button
              type="button"
              size="sm"
              disabled={copyingMaterials || selectedBjIds.length === 0}
              onClick={() =>
                void handleCopyBjItems(
                  bjCatalogItems.filter((item) => selectedBjIds.includes(item.id)),
                )
              }
              className="shrink-0"
            >
              <CopyPlus className="h-4 w-4" />
              {copyingMaterials
                ? "Menyalin..."
                : `Salin ${selectedBjIds.length > 0 ? `${selectedBjIds.length} ` : ""}ke Katalog`}
            </Button>
          </CardHeader>

          <CardContent className="pt-4 space-y-4">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant={bjSourceMode === "survey" ? "default" : "outline"}
                  onClick={() => {
                    setBjSourceMode("survey");
                    setBjCatalogPage(1);
                  }}
                >
                  Hasil Survei 2026
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant={bjSourceMode === "vendor" ? "default" : "outline"}
                  onClick={() => {
                    setBjSourceMode("vendor");
                    setBjCatalogPage(1);
                  }}
                >
                  Katalog Vendor DKI
                </Button>
                {bjSourceMode === "survey" && (
                  <div className="flex flex-wrap items-center gap-1.5 border-l border-border/70 pl-2">
                    {(
                      [
                        { id: "", label: "Semua" },
                        { id: 2, label: "Material" },
                        { id: 1, label: "Peralatan" },
                        { id: 3, label: "Upah Kerja" },
                      ] as const
                    ).map((cat) => (
                      <Button
                        key={String(cat.id)}
                        type="button"
                        size="sm"
                        className="h-8 text-xs"
                        variant={bjKategoriId === cat.id ? "secondary" : "ghost"}
                        onClick={() => {
                          setBjKategoriId(cat.id);
                          setBjCatalogPage(1);
                        }}
                      >
                        {cat.label}
                      </Button>
                    ))}
                  </div>
                )}
              </div>

              <form
                className="flex gap-2 w-full lg:w-96"
                onSubmit={(e) => {
                  e.preventDefault();
                  setBjCatalogPage(1);
                  setBjCatalogSearch(bjCatalogSearchInput.trim());
                }}
              >
                <div className="relative flex-1">
                  <Search className="h-4 w-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" />
                  <Input
                    id="bj-catalog-search"
                    name="bjCatalogSearch"
                    aria-label="Cari material Bangun Jakarta"
                    placeholder="Cari semen, besi, pipa, cat..."
                    value={bjCatalogSearchInput}
                    onChange={(e) => setBjCatalogSearchInput(e.target.value)}
                    className="pl-9 h-9 text-xs"
                  />
                </div>
                <Button type="submit" size="sm" variant="secondary">
                  Cari
                </Button>
              </form>
            </div>

            {bjCatalogLoading ? (
              <LoadingState rows={5} />
            ) : bjCatalogError ? (
              <ErrorState message={bjCatalogError} onRetry={loadBjCatalog} />
            ) : (
              <>
                <div className="overflow-x-auto rounded-xl border border-border/60">
                  <table className="w-full text-left text-sm">
                    <thead className="bg-muted/50 text-xs font-semibold uppercase tracking-wider text-muted-foreground border-b border-border/60">
                      <tr>
                        <th className="py-3 px-3 w-10 text-center">
                          <input
                            type="checkbox"
                            aria-label="Pilih semua item halaman ini"
                            checked={allBjSelected}
                            onChange={() =>
                              setSelectedBjIds(
                                allBjSelected ? [] : bjCatalogItems.map((it) => it.id),
                              )
                            }
                            className="h-4 w-4 rounded border-slate-300 text-primary"
                          />
                        </th>
                        <th className="py-3 px-3">Uraian Material &amp; Merek</th>
                        <th className="py-3 px-3">Kategori / Jenis</th>
                        <th className="py-3 px-3">Wilayah / Vendor</th>
                        <th className="py-3 px-3 text-center">Satuan</th>
                        <th className="py-3 px-3 text-right">Harga Acuan (IDR)</th>
                        <th className="py-3 px-3 text-center">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/40 bg-background">
                      {bjCatalogItems.length === 0 ? (
                        <tr>
                          <td
                            colSpan={7}
                            className="py-8 text-center text-xs text-muted-foreground"
                          >
                            Tidak ada item yang cocok dengan kata kunci tersebut.
                          </td>
                        </tr>
                      ) : (
                        bjCatalogItems.map((item) => (
                          <tr key={item.id} className="hover:bg-muted/30">
                            <td className="py-2.5 px-3 text-center">
                              <input
                                type="checkbox"
                                aria-label={`Pilih ${item.name}`}
                                checked={selectedBjIds.includes(item.id)}
                                onChange={() =>
                                  setSelectedBjIds((prev) =>
                                    prev.includes(item.id)
                                      ? prev.filter((id) => id !== item.id)
                                      : [...prev, item.id],
                                  )
                                }
                                className="h-4 w-4 rounded border-slate-300 text-primary"
                              />
                            </td>
                            <td className="py-2.5 px-3">
                              <p className="font-medium text-foreground">{item.name}</p>
                              <p className="text-xs text-muted-foreground">
                                {item.brand ? `Merek: ${item.brand}` : `ID #${item.id}`} • Tahun{" "}
                                {item.year}
                              </p>
                            </td>
                            <td className="py-2.5 px-3">
                              <Badge variant="outline" className="text-[11px]">
                                {item.category}
                              </Badge>
                              {item.subCategory && (
                                <p className="text-xs text-muted-foreground mt-0.5">
                                  {item.subCategory}
                                </p>
                              )}
                            </td>
                            <td className="py-2.5 px-3 text-xs text-muted-foreground">
                              {item.region || item.vendor || "DKI Jakarta"}
                            </td>
                            <td className="py-2.5 px-3 text-center text-xs">{item.unit}</td>
                            <td className="py-2.5 px-3 text-right font-semibold font-mono text-primary">
                              {formatCurrency(item.unitPrice)}
                            </td>
                            <td className="py-2.5 px-3 text-center">
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                disabled={copyingMaterials}
                                onClick={() => void handleCopyBjItems([item])}
                              >
                                Salin
                              </Button>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>

                {bjCatalogMeta && (
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between text-xs text-muted-foreground">
                    <span>
                      Total {bjCatalogMeta.total.toLocaleString("id-ID")} item • Halaman{" "}
                      {bjCatalogMeta.page} dari {bjCatalogMeta.totalPages}
                    </span>
                    <div className="flex items-center gap-2">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={bjCatalogPage <= 1}
                        onClick={() => setBjCatalogPage((p) => Math.max(1, p - 1))}
                      >
                        <ChevronLeft className="h-4 w-4" />
                        Sebelumnya
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={bjCatalogPage >= bjCatalogMeta.totalPages}
                        onClick={() =>
                          setBjCatalogPage((p) => Math.min(bjCatalogMeta.totalPages, p + 1))
                        }
                      >
                        Berikutnya
                        <ChevronRight className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                )}
              </>
            )}
          </CardContent>
        </Card>
      )}

      {/* VIEW 2: BANGUN JAKARTA HSP / AHSP */}
      {activeView === "dki-hsp" && (
        <Card>
          <CardHeader className="border-b border-border/50 pb-4 space-y-1">
            <CardTitle className="text-base">
              Harga Satuan Pekerjaan (HSP / AHSP) DKI Jakarta 2026
            </CardTitle>
            <CardDescription>
              Rincian 2.200+ item pekerjaan mengacu SE Dirjen Bina Konstruksi No. 47/SE/Dk/2026.
              Klik <span className="font-medium text-foreground">Salin ke AHSP</span> untuk
              memasukkan analisis beserta komponen tenaga kerja &amp; bahannya langsung ke menu AHSP.
            </CardDescription>
          </CardHeader>

          <CardContent className="pt-4 space-y-4">
            <div className="grid gap-3 md:grid-cols-3">
              <Select
                id="bj-hsp-category-filter"
                name="bjHspCategoryId"
                aria-label="Filter Divisi Pekerjaan DKI"
                value={bjHspCategoryId}
                onChange={(e) => {
                  setBjHspCategoryId(e.target.value);
                  setBjHspPage(1);
                }}
              >
                <option value="">Semua Divisi Pekerjaan</option>
                {bjHspCategories.map((cat) => (
                  <option key={cat.id} value={String(cat.id)}>
                    {cat.name}
                  </option>
                ))}
              </Select>

              <form
                className="flex gap-2 md:col-span-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  setBjHspPage(1);
                  setBjHspSearch(bjHspSearchInput.trim());
                }}
              >
                <div className="relative flex-1">
                  <Search className="h-4 w-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" />
                  <Input
                    id="bj-hsp-search"
                    name="bjHspSearch"
                    aria-label="Cari pekerjaan HSP DKI"
                    placeholder="Cari beton, dinding, plesteran, keramik, cat..."
                    value={bjHspSearchInput}
                    onChange={(e) => setBjHspSearchInput(e.target.value)}
                    className="pl-9 h-9 text-xs"
                  />
                </div>
                <Button type="submit" size="sm" variant="secondary">
                  Cari
                </Button>
              </form>
            </div>

            {bjHspLoading ? (
              <LoadingState rows={5} />
            ) : bjHspError ? (
              <ErrorState message={bjHspError} onRetry={loadBjHsp} />
            ) : (
              <>
                <div className="overflow-x-auto rounded-xl border border-border/60">
                  <table className="w-full text-left text-sm">
                    <thead className="bg-muted/50 text-xs font-semibold uppercase tracking-wider text-muted-foreground border-b border-border/60">
                      <tr>
                        <th className="py-3 px-3">Uraian Pekerjaan</th>
                        <th className="py-3 px-3">Divisi</th>
                        <th className="py-3 px-3 text-center">Satuan</th>
                        <th className="py-3 px-3 text-right">Total HSP DKI (+Profit)</th>
                        <th className="py-3 px-3 text-center">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/40 bg-background">
                      {bjHspItems.length === 0 ? (
                        <tr>
                          <td
                            colSpan={5}
                            className="py-8 text-center text-xs text-muted-foreground"
                          >
                            Tidak ada pekerjaan HSP yang cocok.
                          </td>
                        </tr>
                      ) : (
                        bjHspItems.map((item) => (
                          <tr key={item.id} className="hover:bg-muted/30">
                            <td className="py-2.5 px-3">
                              <p className="font-medium text-foreground">{item.name}</p>
                              <p className="text-xs text-muted-foreground">{item.reference}</p>
                            </td>
                            <td className="py-2.5 px-3">
                              <Badge variant="outline" className="text-[11px]">
                                {item.categoryName}
                              </Badge>
                            </td>
                            <td className="py-2.5 px-3 text-center text-xs">{item.unit}</td>
                            <td className="py-2.5 px-3 text-right font-semibold font-mono text-primary">
                              {formatCurrency(item.totalPrice)}
                            </td>
                            <td className="py-2.5 px-3">
                              <div className="flex items-center justify-center gap-1.5">
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  disabled={loadingHspDetailId === item.id}
                                  onClick={() => void handleViewHspDetail(item.id)}
                                >
                                  <Eye className="h-3.5 w-3.5" />
                                  {loadingHspDetailId === item.id ? "Memuat..." : "Rincian"}
                                </Button>
                                <Button
                                  type="button"
                                  size="sm"
                                  disabled={copyingHspId === item.id}
                                  onClick={() => void handleCopyHspToAhsp(item.id)}
                                >
                                  <CopyPlus className="h-3.5 w-3.5" />
                                  {copyingHspId === item.id ? "Menyalin..." : "Salin ke AHSP"}
                                </Button>
                              </div>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>

                {bjHspMeta && (
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between text-xs text-muted-foreground">
                    <span>
                      Total {bjHspMeta.total.toLocaleString("id-ID")} pekerjaan • Halaman{" "}
                      {bjHspMeta.page} dari {bjHspMeta.totalPages}
                    </span>
                    <div className="flex items-center gap-2">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={bjHspPage <= 1}
                        onClick={() => setBjHspPage((p) => Math.max(1, p - 1))}
                      >
                        <ChevronLeft className="h-4 w-4" />
                        Sebelumnya
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={bjHspPage >= bjHspMeta.totalPages}
                        onClick={() =>
                          setBjHspPage((p) => Math.min(bjHspMeta.totalPages, p + 1))
                        }
                      >
                        Berikutnya
                        <ChevronRight className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                )}
              </>
            )}
          </CardContent>
        </Card>
      )}

      {/* VIEW 3: BODETABEK SSH / HSPK LOCAL DATABASE */}
      {activeView === "bodetabek-ssh" && (
        <Card>
          <CardHeader className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between border-b border-border/50 pb-4">
            <div className="space-y-1">
              <CardTitle className="text-base">
                Database Harga Acuan SSH / HSPK Wilayah Jabodetabek
              </CardTitle>
              <CardDescription>
                Simpan dan kelola acuan SSH/HSPK resmi Kota Depok, Bogor, Bekasi, dan Tangerang
                (via input manual atau Import Excel), lalu salin item terpilih ke Katalog Barang.
              </CardDescription>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={downloadingTpl}
                onClick={() => void handleDownloadTemplate()}
              >
                <Download className="h-4 w-4" />
                {downloadingTpl ? "Mengunduh..." : "Template Excel"}
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => {
                  setImportFile(null);
                  setImportResult(null);
                  setImportOpen(true);
                }}
              >
                <Upload className="h-4 w-4" />
                Import Excel SSH
              </Button>
              <Button type="button" size="sm" onClick={openCreateRegModal}>
                <Plus className="h-4 w-4" />
                Tambah Item
              </Button>
            </div>
          </CardHeader>

          <CardContent className="pt-4 space-y-4">
            <div className="grid gap-3 md:grid-cols-4">
              <Select
                id="reg-region-filter"
                name="regRegionFilter"
                aria-label="Filter Wilayah Jabodetabek"
                value={regRegionFilter}
                onChange={(e) => {
                  setRegRegionFilter(e.target.value);
                  setRegPage(1);
                }}
              >
                <option value="">Semua Wilayah Jabodetabek</option>
                {JABODETABEK_REGIONS.map((region) => (
                  <option key={region} value={region}>
                    {region}
                  </option>
                ))}
              </Select>

              <Select
                id="reg-group-filter"
                name="regGroupFilter"
                aria-label="Filter Kelompok SSH"
                value={regGroupFilter}
                onChange={(e) => {
                  setRegGroupFilter(e.target.value as "" | RegionalPriceItemGroup);
                  setRegPage(1);
                }}
              >
                <option value="">Semua Kelompok</option>
                {(Object.keys(ITEM_GROUP_LABELS) as RegionalPriceItemGroup[]).map((grp) => (
                  <option key={grp} value={grp}>
                    {ITEM_GROUP_LABELS[grp]}
                  </option>
                ))}
              </Select>

              <form
                className="flex gap-2 md:col-span-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  setRegPage(1);
                  setRegSearch(regSearchInput.trim());
                }}
              >
                <div className="relative flex-1">
                  <Search className="h-4 w-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" />
                  <Input
                    id="reg-ssh-search"
                    name="regSshSearch"
                    aria-label="Cari item SSH Bodetabek"
                    placeholder="Cari kode, nama barang, dokumen Perwali/Perbup..."
                    value={regSearchInput}
                    onChange={(e) => setRegSearchInput(e.target.value)}
                    className="pl-9 h-9 text-xs"
                  />
                </div>
                <Button type="submit" size="sm" variant="secondary">
                  Cari
                </Button>
              </form>
            </div>

            {selectedRegIds.length > 0 && (
              <div className="flex items-center justify-between rounded-lg border border-blue-200 bg-blue-50/70 px-3 py-2 text-xs">
                <span className="font-medium text-[#0f2b5c]">
                  {selectedRegIds.length} item SSH dipilih
                </span>
                <Button
                  type="button"
                  size="sm"
                  disabled={copyingMaterials}
                  onClick={() =>
                    void handleCopyRegionalItems(
                      regItems.filter((it) => selectedRegIds.includes(it.id)),
                    )
                  }
                >
                  <CopyPlus className="h-3.5 w-3.5" />
                  Salin ke Katalog Barang
                </Button>
              </div>
            )}

            {regLoading ? (
              <LoadingState rows={4} />
            ) : regError ? (
              <ErrorState message={regError} onRetry={loadRegionalPrices} />
            ) : (
              <>
                <div className="overflow-x-auto rounded-xl border border-border/60">
                  <table className="w-full text-left text-sm">
                    <thead className="bg-muted/50 text-xs font-semibold uppercase tracking-wider text-muted-foreground border-b border-border/60">
                      <tr>
                        <th className="py-3 px-3 w-10 text-center">
                          <input
                            type="checkbox"
                            aria-label="Pilih semua item SSH halaman ini"
                            checked={allRegSelected}
                            onChange={() =>
                              setSelectedRegIds(allRegSelected ? [] : regItems.map((it) => it.id))
                            }
                            className="h-4 w-4 rounded border-slate-300 text-primary"
                          />
                        </th>
                        <th className="py-3 px-3">Wilayah</th>
                        <th className="py-3 px-3">Kode &amp; Uraian</th>
                        <th className="py-3 px-3">Kelompok</th>
                        <th className="py-3 px-3 text-center">Satuan</th>
                        <th className="py-3 px-3 text-right">Harga Satuan</th>
                        <th className="py-3 px-3">Dokumen Acuan</th>
                        <th className="py-3 px-3 text-center">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/40 bg-background">
                      {regItems.length === 0 ? (
                        <tr>
                          <td
                            colSpan={8}
                            className="py-10 text-center text-xs text-muted-foreground"
                          >
                            Belum ada data SSH/HSPK tersimpan untuk filter ini. Unduh{" "}
                            <span className="font-medium text-foreground">Template Excel</span>{" "}
                            lalu unggah data SSH Depok, Bogor, Bekasi, atau Tangerang Anda.
                          </td>
                        </tr>
                      ) : (
                        regItems.map((item) => (
                          <tr key={item.id} className="hover:bg-muted/30">
                            <td className="py-2.5 px-3 text-center">
                              <input
                                type="checkbox"
                                aria-label={`Pilih ${item.name}`}
                                checked={selectedRegIds.includes(item.id)}
                                onChange={() =>
                                  setSelectedRegIds((prev) =>
                                    prev.includes(item.id)
                                      ? prev.filter((id) => id !== item.id)
                                      : [...prev, item.id],
                                  )
                                }
                                className="h-4 w-4 rounded border-slate-300 text-primary"
                              />
                            </td>
                            <td className="py-2.5 px-3 text-xs font-medium">{item.regionName}</td>
                            <td className="py-2.5 px-3">
                              <p className="font-medium text-foreground">{item.name}</p>
                              <p className="text-xs text-muted-foreground">
                                {item.code}
                                {item.specification ? ` • ${item.specification}` : ""}
                              </p>
                            </td>
                            <td className="py-2.5 px-3">
                              <Badge variant="outline" className="text-[11px]">
                                {ITEM_GROUP_LABELS[item.itemGroup]}
                              </Badge>
                            </td>
                            <td className="py-2.5 px-3 text-center text-xs">{item.unitSymbol}</td>
                            <td className="py-2.5 px-3 text-right font-semibold font-mono text-primary">
                              {formatCurrency(item.unitPrice)}
                            </td>
                            <td className="py-2.5 px-3 text-xs text-muted-foreground">
                              {item.sourceDocument} ({item.year})
                            </td>
                            <td className="py-2.5 px-3">
                              <div className="flex items-center justify-center gap-1">
                                <Button
                                  type="button"
                                  size="icon"
                                  variant="ghost"
                                  title="Salin ke Katalog Barang"
                                  aria-label={`Salin ${item.name} ke Katalog`}
                                  onClick={() => void handleCopyRegionalItems([item])}
                                >
                                  <CopyPlus className="h-4 w-4 text-primary" />
                                </Button>
                                <Button
                                  type="button"
                                  size="icon"
                                  variant="ghost"
                                  title="Edit Item SSH"
                                  aria-label={`Edit ${item.name}`}
                                  onClick={() => openEditRegModal(item)}
                                >
                                  <Pencil className="h-4 w-4" />
                                </Button>
                                <Button
                                  type="button"
                                  size="icon"
                                  variant="ghost"
                                  title="Hapus Item SSH"
                                  aria-label={`Hapus ${item.name}`}
                                  onClick={() => setDeleteRegTarget(item)}
                                >
                                  <Trash2 className="h-4 w-4 text-destructive" />
                                </Button>
                              </div>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>

                {regMeta && regMeta.total > 0 && (
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between text-xs text-muted-foreground">
                    <span>
                      Total {regMeta.total.toLocaleString("id-ID")} item • Halaman {regMeta.page}{" "}
                      dari {regMeta.totalPages}
                    </span>
                    <div className="flex items-center gap-2">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={regPage <= 1}
                        onClick={() => setRegPage((p) => Math.max(1, p - 1))}
                      >
                        <ChevronLeft className="h-4 w-4" />
                        Sebelumnya
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={regPage >= regMeta.totalPages}
                        onClick={() => setRegPage((p) => Math.min(regMeta.totalPages, p + 1))}
                      >
                        Berikutnya
                        <ChevronRight className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                )}
              </>
            )}
          </CardContent>
        </Card>
      )}

      {/* MODAL: HSP DETAIL BREAKDOWN */}
      <Modal
        open={Boolean(hspDetailModal)}
        onClose={() => setHspDetailModal(null)}
        title={hspDetailModal?.name ?? "Rincian HSP DKI Jakarta"}
        description={
          hspDetailModal
            ? `${hspDetailModal.categoryName} • Satuan: ${hspDetailModal.unit} • ${hspDetailModal.reference}`
            : undefined
        }
        maxWidthClassName="max-w-3xl"
      >
        {hspDetailModal && (
          <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="rounded-lg border p-3 bg-muted/30">
                <p className="text-xs text-muted-foreground">Biaya Langsung (Masuk ke AHSP)</p>
                <p className="text-sm font-bold font-mono text-foreground mt-0.5">
                  {formatCurrency(hspDetailModal.directTotal)}
                </p>
              </div>
              <div className="rounded-lg border p-3 bg-muted/30">
                <p className="text-xs text-muted-foreground">
                  Overhead &amp; Profit DKI ({hspDetailModal.profitPercent}%)
                </p>
                <p className="text-sm font-bold font-mono text-foreground mt-0.5">
                  {formatCurrency(hspDetailModal.profitAmount)}
                </p>
              </div>
              <div className="rounded-lg border border-blue-200 p-3 bg-blue-50/60">
                <p className="text-xs text-[#0f2b5c]">Total HSP DKI</p>
                <p className="text-sm font-bold font-mono text-primary mt-0.5">
                  {formatCurrency(hspDetailModal.totalPrice)}
                </p>
              </div>
            </div>

            <div className="overflow-x-auto rounded-lg border">
              <table className="w-full text-left text-xs">
                <thead className="bg-muted/50 text-muted-foreground border-b">
                  <tr>
                    <th className="py-2 px-3">Tipe</th>
                    <th className="py-2 px-3">Komponen</th>
                    <th className="py-2 px-3 text-center">Satuan</th>
                    <th className="py-2 px-3 text-right">Koefisien</th>
                    <th className="py-2 px-3 text-right">Harga Satuan</th>
                    <th className="py-2 px-3 text-right">Subtotal</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {hspDetailModal.components.map((comp) => (
                    <tr key={comp.id}>
                      <td className="py-2 px-3">
                        <Badge variant="outline" className="text-[10px]">
                          {comp.categoryType === "LABOR"
                            ? "Tenaga Kerja"
                            : comp.categoryType === "EQUIPMENT"
                              ? "Peralatan"
                              : "Material"}
                        </Badge>
                      </td>
                      <td className="py-2 px-3 font-medium">
                        {comp.code ? `${comp.code} — ` : ""}
                        {comp.name}
                      </td>
                      <td className="py-2 px-3 text-center">{comp.unit}</td>
                      <td className="py-2 px-3 text-right font-mono">{comp.coefficient}</td>
                      <td className="py-2 px-3 text-right font-mono">
                        {formatCurrency(comp.unitPrice)}
                      </td>
                      <td className="py-2 px-3 text-right font-mono font-semibold">
                        {formatCurrency(comp.subtotal)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <ModalFooter>
              <Button type="button" variant="outline" onClick={() => setHspDetailModal(null)}>
                Tutup
              </Button>
              <Button
                type="button"
                disabled={copyingHspId === hspDetailModal.id}
                onClick={() => void handleCopyHspToAhsp(hspDetailModal.id)}
              >
                <CopyPlus className="h-4 w-4" />
                {copyingHspId === hspDetailModal.id ? "Menyalin..." : "Salin ke Menu AHSP"}
              </Button>
            </ModalFooter>
          </div>
        )}
      </Modal>

      {/* MODAL: ADD / EDIT REGIONAL SSH */}
      <Modal
        open={regFormOpen}
        onClose={() => setRegFormOpen(false)}
        title={editingReg ? "Edit Harga Acuan Wilayah" : "Tambah Harga Acuan SSH / HSPK"}
        description="Masukkan data referensi harga resmi dari Perwali/Perbup/Pergub setempat."
      >
        <form onSubmit={handleSaveRegional} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <FormField label="Wilayah (Kota/Kabupaten)" htmlFor="reg-region-input" required>
              <Input
                id="reg-region-input"
                list="jabodetabek-region-list"
                value={formRegion}
                onChange={(e) => setFormRegion(e.target.value)}
                required
              />
              <datalist id="jabodetabek-region-list">
                {JABODETABEK_REGIONS.map((r) => (
                  <option key={r} value={r} />
                ))}
              </datalist>
            </FormField>

            <FormField label="Kelompok" htmlFor="reg-group-input" required>
              <Select
                id="reg-group-input"
                value={formGroup}
                onChange={(e) => setFormGroup(e.target.value as RegionalPriceItemGroup)}
              >
                {(Object.keys(ITEM_GROUP_LABELS) as RegionalPriceItemGroup[]).map((grp) => (
                  <option key={grp} value={grp}>
                    {ITEM_GROUP_LABELS[grp]}
                  </option>
                ))}
              </Select>
            </FormField>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <FormField label="Kode Item SSH" htmlFor="reg-code-input" required>
              <Input
                id="reg-code-input"
                value={formCode}
                onChange={(e) => setFormCode(e.target.value)}
                placeholder="SSH-DPK-001"
                required
              />
            </FormField>
            <FormField
              label="Uraian Barang / Pekerjaan"
              htmlFor="reg-name-input"
              required
              className="sm:col-span-2"
            >
              <Input
                id="reg-name-input"
                value={formName}
                onChange={(e) => setFormName(e.target.value)}
                placeholder="Semen Portland 50 Kg"
                required
              />
            </FormField>
          </div>

          <FormField label="Spesifikasi (Opsional)" htmlFor="reg-spec-input">
            <Input
              id="reg-spec-input"
              value={formSpec}
              onChange={(e) => setFormSpec(e.target.value)}
              placeholder="SNI 2049, zak 50 kg"
            />
          </FormField>

          <div className="grid gap-3 sm:grid-cols-3">
            <FormField label="Satuan" htmlFor="reg-unit-input" required>
              <Input
                id="reg-unit-input"
                value={formUnit}
                onChange={(e) => setFormUnit(e.target.value)}
                placeholder="Sak / M3 / OH"
                required
              />
            </FormField>
            <FormField label="Harga Satuan (IDR)" htmlFor="reg-price-input" required>
              <Input
                id="reg-price-input"
                type="number"
                min={1}
                step="any"
                value={formPrice}
                onChange={(e) => setFormPrice(e.target.value)}
                required
              />
            </FormField>
            <FormField label="Tahun Anggaran" htmlFor="reg-year-input" required>
              <Input
                id="reg-year-input"
                type="number"
                min={2020}
                max={2100}
                value={formYear}
                onChange={(e) => setFormYear(e.target.value)}
                required
              />
            </FormField>
          </div>

          <FormField label="Dokumen Acuan Resmi" htmlFor="reg-source-input" required>
            <Input
              id="reg-source-input"
              value={formSourceDoc}
              onChange={(e) => setFormSourceDoc(e.target.value)}
              placeholder="Perwali Depok No. 19 Tahun 2025"
              required
            />
          </FormField>

          <ModalFooter>
            <Button type="button" variant="outline" onClick={() => setRegFormOpen(false)}>
              Batal
            </Button>
            <Button type="submit" disabled={savingReg}>
              {savingReg ? "Menyimpan..." : "Simpan"}
            </Button>
          </ModalFooter>
        </form>
      </Modal>

      {/* MODAL: IMPORT EXCEL SSH */}
      <Modal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        title="Import Excel SSH / HSPK Jabodetabek"
        description="Unggah file .xlsx sesuai template untuk memasukkan daftar harga acuan wilayah sekaligus."
      >
        <form onSubmit={handleImportExcel} className="space-y-4">
          <div className="rounded-lg border border-dashed p-4 text-center space-y-2">
            <FileSpreadsheet className="h-8 w-8 mx-auto text-primary" />
            <Input
              id="ssh-excel-file"
              aria-label="Pilih file Excel SSH (.xlsx)"
              type="file"
              accept=".xlsx"
              onChange={(e) => setImportFile(e.target.files?.[0] ?? null)}
            />
            <p className="text-xs text-muted-foreground">
              Gunakan tombol Template Excel untuk melihat urutan kolom yang sesuai.
            </p>
          </div>

          {importResult && (
            <div className="rounded-lg border bg-muted/40 p-3 text-xs space-y-1">
              <p className="font-semibold text-foreground">
                Hasil Import: {importResult.createdCount} baru, {importResult.updatedCount}{" "}
                diperbarui, {importResult.skippedCount} dilewati.
              </p>
              {importResult.errors.slice(0, 5).map((err, idx) => (
                <p key={idx} className="text-destructive">
                  Baris {err.row}: {err.message}
                </p>
              ))}
            </div>
          )}

          <ModalFooter>
            <Button type="button" variant="outline" onClick={() => setImportOpen(false)}>
              Tutup
            </Button>
            <Button type="submit" disabled={importingExcel || !importFile}>
              <Upload className="h-4 w-4" />
              {importingExcel ? "Memproses..." : "Mulai Import"}
            </Button>
          </ModalFooter>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteRegTarget)}
        onClose={() => setDeleteRegTarget(null)}
        onConfirm={handleDeleteRegional}
        loading={deletingReg}
        title="Hapus Item Harga Acuan"
        description={`Yakin ingin menghapus "${deleteRegTarget?.name ?? ""}" (${deleteRegTarget?.regionName ?? ""})?`}
        confirmLabel="Hapus"
      />
    </div>
  );
}
