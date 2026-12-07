import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowRightLeft,
  Download,
  Globe,
  Info,
  MapPin,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  Upload,
} from "lucide-react";
import { toast } from "sonner";
import type { IkkImportResult, IkkRegion, IkkSyncStatus, Material, Unit } from "@rab/shared-types";
import { catalogApi } from "@/services/api/catalogApi";
import { ikkApi } from "@/services/api/ikkApi";
import { extractApiErrorMessage } from "@/services/api/axiosClient";
import { formatCurrency, formatDateTime } from "@/utils/formatters";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { ErrorState } from "@/components/shared/ErrorState";
import { FormField } from "@/components/shared/FormField";
import { LoadingState } from "@/components/shared/LoadingState";
import { SectionCard } from "@/components/shared/SectionCard";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Modal, ModalFooter } from "@/components/ui/modal";
import { Select } from "@/components/ui/select";

interface IkkReferenceTabProps {
  units: Unit[];
}

const IKK_SOURCE_LABELS: Record<IkkRegion["source"], string> = {
  BPS_VERIFIED: "Acuan BPS 2025",
  MANUAL_IMPORT: "Input / Import Excel",
  BPS_WEBAPI: "WebAPI BPS",
};

export function IkkReferenceTab({ units }: IkkReferenceTabProps) {
  const [regions, setRegions] = useState<IkkRegion[]>([]);
  const [materials, setMaterials] = useState<Material[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Simulator state
  const [baseRegionId, setBaseRegionId] = useState("");
  const [targetRegionId, setTargetRegionId] = useState("");
  const [materialFilter, setMaterialFilter] = useState("");

  // Region list filters
  const [regionSearch, setRegionSearch] = useState("");
  const [provinceFilter, setProvinceFilter] = useState("");

  // CRUD Modal
  const [formOpen, setFormOpen] = useState(false);
  const [editingRegion, setEditingRegion] = useState<IkkRegion | null>(null);
  const [provinceName, setProvinceName] = useState("");
  const [regionName, setRegionName] = useState("");
  const [ikkScore, setIkkScore] = useState("100");
  const [referenceCity, setReferenceCity] = useState("Kota Surabaya");
  const [referenceYear, setReferenceYear] = useState("2025");
  const [savingForm, setSavingForm] = useState(false);

  // Delete confirmation
  const [deleteTarget, setDeleteTarget] = useState<IkkRegion | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Import Excel Modal
  const [importOpen, setImportOpen] = useState(false);
  const [importFile, setImportFile] = useState<File | null>(null);
  const [importing, setImporting] = useState(false);
  const [downloadingTpl, setDownloadingTpl] = useState(false);
  const [importResult, setImportResult] = useState<IkkImportResult | null>(null);

  // BPS WebAPI Sync Modal
  const [syncOpen, setSyncOpen] = useState(false);
  const [syncStatus, setSyncStatus] = useState<IkkSyncStatus | null>(null);
  const [bpsApiKey, setBpsApiKey] = useState("");
  const [bpsDomain, setBpsDomain] = useState("0000");
  const [bpsVarId, setBpsVarId] = useState("");
  const [bpsYear, setBpsYear] = useState("");
  const [bpsAutoSync, setBpsAutoSync] = useState(true);
  const [syncingBps, setSyncingBps] = useState(false);

  const unitMap = useMemo(() => new Map(units.map((u) => [u.id, u])), [units]);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [regionList, materialsRes, statusRes] = await Promise.all([
        ikkApi.list(),
        catalogApi.listMaterials({ page: 1, limit: 100, isActive: "true" }),
        ikkApi.getSyncStatus().catch(() => null),
      ]);
      setRegions(regionList);
      setMaterials(materialsRes.items);
      if (statusRes) {
        setSyncStatus(statusRes);
        setBpsDomain(statusRes.domain || "0000");
        setBpsVarId(statusRes.varId ? String(statusRes.varId) : "");
        setBpsAutoSync(statusRes.hasApiKey ? statusRes.autoSyncEnabled : true);
      }

      if (regionList.length > 0) {
        const defaultBase =
          regionList.find((r) => r.ikkScore === 100) ?? regionList[0]!;
        const defaultTarget =
          regionList.find((r) => r.regionName.includes("Jakarta Pusat")) ??
          regionList.find((r) => r.id !== defaultBase.id) ??
          defaultBase;
        setBaseRegionId((prev) =>
          prev && regionList.some((r) => r.id === prev) ? prev : defaultBase.id,
        );
        setTargetRegionId((prev) =>
          prev && regionList.some((r) => r.id === prev) ? prev : defaultTarget.id,
        );
      }
    } catch (err) {
      setError(extractApiErrorMessage(err, "Gagal memuat data referensi IKK wilayah"));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const baseRegion = useMemo(
    () => regions.find((r) => r.id === baseRegionId) ?? regions[0],
    [regions, baseRegionId],
  );
  const targetRegion = useMemo(
    () => regions.find((r) => r.id === targetRegionId) ?? regions[0],
    [regions, targetRegionId],
  );

  const multiplier = useMemo(() => {
    if (!baseRegion || !targetRegion || baseRegion.ikkScore <= 0) return 1;
    return targetRegion.ikkScore / baseRegion.ikkScore;
  }, [baseRegion, targetRegion]);

  const percentDiff = useMemo(() => (multiplier - 1) * 100, [multiplier]);

  const provinces = useMemo(
    () => Array.from(new Set(regions.map((r) => r.provinceName))).sort((a, b) => a.localeCompare(b, "id")),
    [regions],
  );

  const filteredRegions = useMemo(() => {
    return regions.filter((r) => {
      if (provinceFilter && r.provinceName !== provinceFilter) return false;
      if (!regionSearch.trim()) return true;
      const q = regionSearch.toLowerCase();
      return (
        r.regionName.toLowerCase().includes(q) || r.provinceName.toLowerCase().includes(q)
      );
    });
  }, [regions, provinceFilter, regionSearch]);

  const filteredMaterials = useMemo(() => {
    if (!materialFilter.trim()) return materials;
    const q = materialFilter.toLowerCase();
    return materials.filter(
      (m) => m.name.toLowerCase().includes(q) || m.code.toLowerCase().includes(q),
    );
  }, [materials, materialFilter]);

  const openCreateModal = () => {
    setEditingRegion(null);
    setProvinceName("");
    setRegionName("");
    setIkkScore("100");
    setReferenceCity("Kota Surabaya");
    setReferenceYear("2025");
    setFormOpen(true);
  };

  const openEditModal = (region: IkkRegion) => {
    setEditingRegion(region);
    setProvinceName(region.provinceName);
    setRegionName(region.regionName);
    setIkkScore(String(region.ikkScore));
    setReferenceCity(region.referenceCity);
    setReferenceYear(String(region.referenceYear));
    setFormOpen(true);
  };

  const handleSaveRegion = async (e: React.FormEvent) => {
    e.preventDefault();
    const numericScore = Number(ikkScore.replace(",", "."));
    if (!Number.isFinite(numericScore) || numericScore <= 0) {
      toast.error("Skor IKK harus berupa angka lebih dari 0");
      return;
    }

    setSavingForm(true);
    try {
      const payload = {
        provinceName: provinceName.trim(),
        regionName: regionName.trim(),
        ikkScore: numericScore,
        referenceCity: referenceCity.trim() || "Kota Surabaya",
        referenceYear: Number(referenceYear) || 2025,
      };
      if (editingRegion) {
        await ikkApi.update(editingRegion.id, payload);
        toast.success("Data wilayah IKK berhasil diperbarui");
      } else {
        await ikkApi.create(payload);
        toast.success("Data wilayah IKK baru ditambahkan");
      }
      setFormOpen(false);
      await loadData();
    } catch (err) {
      toast.error(extractApiErrorMessage(err, "Gagal menyimpan data IKK wilayah"));
    } finally {
      setSavingForm(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await ikkApi.remove(deleteTarget.id);
      toast.success("Wilayah IKK dihapus");
      setDeleteTarget(null);
      await loadData();
    } catch (err) {
      toast.error(extractApiErrorMessage(err, "Gagal menghapus wilayah IKK"));
    } finally {
      setDeleting(false);
    }
  };

  const handleDownloadTemplate = async () => {
    setDownloadingTpl(true);
    try {
      const blob = await ikkApi.downloadTemplate();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = "template-ikk-bps.xlsx";
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      toast.success("Template Excel IKK berhasil diunduh");
    } catch (err) {
      toast.error(extractApiErrorMessage(err, "Gagal mengunduh template IKK"));
    } finally {
      setDownloadingTpl(false);
    }
  };

  const handleImportExcel = async () => {
    if (!importFile) {
      toast.error("Pilih berkas .xlsx terlebih dahulu");
      return;
    }
    setImporting(true);
    try {
      const result = await ikkApi.importExcel(importFile);
      setImportResult(result);
      toast.success(
        `Import IKK selesai: ${result.createdCount} baru, ${result.updatedCount} diperbarui`,
      );
      await loadData();
    } catch (err) {
      toast.error(extractApiErrorMessage(err, "Gagal mengimpor data IKK"));
    } finally {
      setImporting(false);
    }
  };

  const handleSyncBps = async (e: React.FormEvent) => {
    e.preventDefault();
    const rawVarId = bpsVarId.trim();
    const varIdNum = rawVarId ? Number(rawVarId) : undefined;
    if (rawVarId && (!Number.isInteger(varIdNum) || (varIdNum ?? 0) <= 0)) {
      toast.error("ID Variabel BPS harus berupa angka positif (atau kosongkan untuk deteksi otomatis)");
      return;
    }
    setSyncingBps(true);
    try {
      const res = await ikkApi.syncBps({
        apiKey: bpsApiKey.trim() || undefined,
        domain: bpsDomain.trim() || "0000",
        varId: varIdNum,
        year: bpsYear.trim() ? Number(bpsYear) : undefined,
        referenceCity: "Kota Surabaya",
        autoSyncEnabled: bpsAutoSync,
        saveConfig: true,
      });
      toast.success(
        `Sinkronisasi BPS selesai (var ${res.varId ?? "-"}): ${res.createdCount} baru, ${res.updatedCount} diperbarui`,
      );
      setBpsApiKey("");
      setSyncOpen(false);
      await loadData();
    } catch (err) {
      toast.error(extractApiErrorMessage(err, "Gagal menyinkronkan data dari WebAPI BPS"));
    } finally {
      setSyncingBps(false);
    }
  };

  const handleSaveSyncConfigOnly = async () => {
    const rawVarId = bpsVarId.trim();
    const varIdNum = rawVarId ? Number(rawVarId) : undefined;
    if (rawVarId && (!Number.isInteger(varIdNum) || (varIdNum ?? 0) <= 0)) {
      toast.error("ID Variabel BPS harus berupa angka positif");
      return;
    }
    setSyncingBps(true);
    try {
      const updated = await ikkApi.updateSyncConfig({
        apiKey: bpsApiKey.trim() || undefined,
        autoSyncEnabled: bpsAutoSync,
        domain: bpsDomain.trim() || "0000",
        varId: varIdNum,
        referenceCity: "Kota Surabaya",
      });
      setSyncStatus(updated);
      setBpsApiKey("");
      toast.success(
        updated.autoSyncEnabled
          ? "Auto-sync harian WebAPI BPS (1x/24 jam) diaktifkan"
          : "Pengaturan WebAPI BPS disimpan (auto-sync nonaktif)",
      );
      setSyncOpen(false);
    } catch (err) {
      toast.error(extractApiErrorMessage(err, "Gagal menyimpan pengaturan WebAPI BPS"));
    } finally {
      setSyncingBps(false);
    }
  };

  if (loading) return <LoadingState rows={5} />;
  if (error) return <ErrorState message={error} onRetry={loadData} />;

  return (
    <div className="space-y-6">
      {/* Info & Calculator Card */}
      <Card className="border-slate-200/85 dark:border-border/80">
        <CardHeader className="border-b border-border/50 pb-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div className="space-y-1">
              <CardTitle className="text-base flex items-center gap-2">
                <MapPin className="h-4 w-4 text-primary" />
                Kalkulator Penyesuaian Harga Berdasarkan Indeks Kemahalan Konstruksi (IKK)
              </CardTitle>
              <CardDescription>
                Simulasikan perbandingan harga satuan item katalog antar wilayah Indonesia mengacu
                pada indeks IKK BPS. Data acuan resmi dirilis BPS setiap bulan Oktober dan dapat
                diperbarui via Import Excel atau WebAPI BPS.
              </CardDescription>
            </div>
            <Badge variant="outline" className="shrink-0">
              {regions.length} Wilayah Tersimpan
            </Badge>
          </div>
        </CardHeader>

        <CardContent className="pt-5 space-y-5">
          {/* Region Selector Grid */}
          <div className="grid gap-4 md:grid-cols-2">
            <FormField
              label="1. Wilayah Basis Harga Katalog"
              htmlFor="ikk-base-region"
              hint="Kota acuan harga dasar yang tersimpan pada Katalog Barang Anda"
            >
              <Select
                id="ikk-base-region"
                value={baseRegion?.id ?? ""}
                onChange={(e) => setBaseRegionId(e.target.value)}
              >
                {regions.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.provinceName} — {r.regionName} (IKK: {r.ikkScore.toFixed(2)})
                  </option>
                ))}
              </Select>
            </FormField>

            <FormField
              label="2. Wilayah Lokasi Proyek / Tujuan"
              htmlFor="ikk-target-region"
              hint="Daerah tempat pengadaan/pekerjaan RAB akan dilaksanakan"
            >
              <Select
                id="ikk-target-region"
                value={targetRegion?.id ?? ""}
                onChange={(e) => setTargetRegionId(e.target.value)}
              >
                {regions.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.provinceName} — {r.regionName} (IKK: {r.ikkScore.toFixed(2)})
                  </option>
                ))}
              </Select>
            </FormField>
          </div>

          {/* Summary Multiplier Metrics */}
          {baseRegion && targetRegion && (
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="rounded-xl border border-slate-200/80 dark:border-border bg-slate-50/70 dark:bg-muted/25 p-3.5">
                <p className="text-[11px] font-medium text-muted-foreground uppercase tracking-wide">
                  Skor IKK Basis ({baseRegion.regionName})
                </p>
                <p className="text-xl font-bold mt-1 tabular-nums">
                  {baseRegion.ikkScore.toFixed(2)}
                </p>
                <p className="text-[11px] text-muted-foreground mt-0.5">
                  Acuan {baseRegion.referenceCity} • Tahun {baseRegion.referenceYear}
                </p>
              </div>

              <div className="rounded-xl border border-slate-200/80 dark:border-border bg-slate-50/70 dark:bg-muted/25 p-3.5">
                <p className="text-[11px] font-medium text-muted-foreground uppercase tracking-wide">
                  Skor IKK Tujuan ({targetRegion.regionName})
                </p>
                <p className="text-xl font-bold mt-1 tabular-nums text-primary">
                  {targetRegion.ikkScore.toFixed(2)}
                </p>
                <p className="text-[11px] text-muted-foreground mt-0.5">
                  {targetRegion.provinceName} • {IKK_SOURCE_LABELS[targetRegion.source]}
                </p>
              </div>

              <div className="rounded-xl border border-blue-200 dark:border-blue-800/70 bg-blue-50/75 dark:bg-blue-950/35 p-3.5">
                <p className="text-[11px] font-medium text-[#0f2b5c] dark:text-blue-200 uppercase tracking-wide flex items-center gap-1.5">
                  <ArrowRightLeft className="h-3.5 w-3.5" />
                  Faktor Pengali Penyesuaian
                </p>
                <p className="text-xl font-bold mt-1 tabular-nums text-primary">
                  {multiplier.toFixed(4)}x
                </p>
                <p className="text-[11px] text-muted-foreground mt-0.5">
                  Selisih relatif:{" "}
                  <span className="font-semibold text-foreground">
                    {percentDiff >= 0 ? "+" : ""}
                    {percentDiff.toFixed(2)}%
                  </span>
                </p>
              </div>
            </div>
          )}

          {/* Simulated Price Table */}
          <div className="space-y-2.5">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <p className="text-xs font-semibold text-foreground">
                Simulasi Harga Item Katalog di {targetRegion?.regionName ?? "Wilayah Tujuan"}
              </p>
              <div className="relative w-full sm:w-72">
                <Search className="h-4 w-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" />
                <Input
                  placeholder="Filter item katalog..."
                  value={materialFilter}
                  onChange={(e) => setMaterialFilter(e.target.value)}
                  className="pl-9 h-8 text-xs"
                />
              </div>
            </div>

            <div className="overflow-x-auto rounded-xl border border-border/60">
              <table className="w-full text-left text-sm">
                <thead className="bg-muted/50 text-xs font-semibold uppercase tracking-wider text-muted-foreground border-b border-border/60">
                  <tr>
                    <th className="py-2.5 px-3">Kode</th>
                    <th className="py-2.5 px-3">Nama Item Katalog</th>
                    <th className="py-2.5 px-3 text-center">Satuan</th>
                    <th className="py-2.5 px-3 text-right">Harga Katalog (Basis)</th>
                    <th className="py-2.5 px-3 text-right">
                      Estimasi Wilayah ({multiplier.toFixed(2)}x)
                    </th>
                    <th className="py-2.5 px-3 text-right">Selisih</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/40 bg-background">
                  {filteredMaterials.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-6 text-center text-xs text-muted-foreground">
                        Belum ada item katalog aktif untuk disimulasikan.
                      </td>
                    </tr>
                  ) : (
                    filteredMaterials.slice(0, 20).map((mat) => {
                      const adjusted = Math.round(mat.unitPrice * multiplier);
                      const diff = adjusted - mat.unitPrice;
                      return (
                        <tr key={mat.id} className="hover:bg-muted/30">
                          <td className="py-2.5 px-3 font-mono text-xs text-muted-foreground">
                            {mat.code}
                          </td>
                          <td className="py-2.5 px-3 font-medium text-xs sm:text-sm">{mat.name}</td>
                          <td className="py-2.5 px-3 text-center font-mono text-xs">
                            {unitMap.get(mat.unitId)?.symbol ?? "-"}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono text-xs">
                            {formatCurrency(mat.unitPrice)}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono text-xs font-bold text-primary">
                            {formatCurrency(adjusted)}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono text-xs text-muted-foreground">
                            {diff >= 0 ? "+" : ""}
                            {formatCurrency(diff)}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Master Database IKK & Update Tools */}
      <Card className="border-slate-200/85 dark:border-border/80">
        <CardHeader className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between border-b border-border/50 pb-4">
          <div className="space-y-1">
            <CardTitle className="text-base">Database Referensi IKK Provinsi &amp; Kab/Kota</CardTitle>
            <CardDescription>
              Kelola daftar IKK lokal, impor tabel Excel publikasi tahunan BPS (514 Kab/Kota), atau
              hubungkan ke WebAPI BPS.
            </CardDescription>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" variant="outline" size="sm" onClick={() => setSyncOpen(true)}>
              <Globe className="h-4 w-4 text-primary" />
              Sinkron WebAPI BPS
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                setImportFile(null);
                setImportResult(null);
                setImportOpen(true);
              }}
            >
              <Upload className="h-4 w-4" />
              Import Excel IKK
            </Button>
            <Button type="button" size="sm" onClick={openCreateModal}>
              <Plus className="h-4 w-4" />
              Tambah Wilayah
            </Button>
          </div>
        </CardHeader>

        <CardContent className="pt-4 space-y-4">
          {syncStatus && (
            <div className="rounded-xl border border-slate-200/80 dark:border-border bg-slate-50/75 dark:bg-muted/25 px-3.5 py-2.5 flex flex-col gap-1.5 sm:flex-row sm:items-center sm:justify-between text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant={syncStatus.autoSyncEnabled && syncStatus.hasApiKey ? "default" : "outline"}>
                  {syncStatus.autoSyncEnabled && syncStatus.hasApiKey
                    ? "Auto-Sync Harian Aktif (1x / 24 jam)"
                    : "Sinkronisasi Otomatis Nonaktif"}
                </Badge>
                {syncStatus.hasApiKey && (
                  <span className="text-muted-foreground">
                    API Key: <strong className="font-mono text-foreground">{syncStatus.maskedApiKey}</strong>
                  </span>
                )}
                {syncStatus.varId && (
                  <span className="text-muted-foreground">
                    • Var ID: <strong className="font-mono text-foreground">{syncStatus.varId}</strong>
                  </span>
                )}
              </div>
              <div className="text-muted-foreground">
                {syncStatus.lastSyncedAt ? (
                  <span>
                    Terakhir sinkron:{" "}
                    <strong className="text-foreground">
                      {formatDateTime(syncStatus.lastSyncedAt)}
                    </strong>
                  </span>
                ) : (
                  <span>Belum pernah sinkron WebAPI BPS</span>
                )}
              </div>
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <div className="relative">
              <Search className="h-4 w-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" />
              <Input
                placeholder="Cari provinsi atau kab/kota..."
                value={regionSearch}
                onChange={(e) => setRegionSearch(e.target.value)}
                className="pl-9 h-9 text-xs"
              />
            </div>

            <Select
              aria-label="Filter provinsi"
              value={provinceFilter}
              onChange={(e) => setProvinceFilter(e.target.value)}
            >
              <option value="">Semua Provinsi ({provinces.length})</option>
              {provinces.map((prov) => (
                <option key={prov} value={prov}>
                  {prov}
                </option>
              ))}
            </Select>

            <div className="flex items-center text-xs text-muted-foreground">
              Menampilkan <strong className="mx-1 text-foreground">{filteredRegions.length}</strong>{" "}
              wilayah
            </div>
          </div>

          <div className="overflow-x-auto rounded-xl border border-border/60">
            <table className="w-full text-left text-sm">
              <thead className="bg-muted/50 text-xs font-semibold uppercase tracking-wider text-muted-foreground border-b border-border/60">
                <tr>
                  <th className="py-2.5 px-3">Provinsi</th>
                  <th className="py-2.5 px-3">Kabupaten / Kota</th>
                  <th className="py-2.5 px-3 text-right">Skor IKK</th>
                  <th className="py-2.5 px-3">Acuan &amp; Tahun</th>
                  <th className="py-2.5 px-3">Sumber</th>
                  <th className="py-2.5 px-3 text-center w-24">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/40 bg-background">
                {filteredRegions.map((reg) => (
                  <tr key={reg.id} className="hover:bg-muted/30">
                    <td className="py-2.5 px-3 text-xs font-medium">{reg.provinceName}</td>
                    <td className="py-2.5 px-3 text-xs sm:text-sm font-medium text-foreground">
                      {reg.regionName}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono text-xs font-bold text-primary">
                      {reg.ikkScore.toFixed(2)}
                    </td>
                    <td className="py-2.5 px-3 text-xs text-muted-foreground">
                      {reg.referenceCity} ({reg.referenceYear})
                    </td>
                    <td className="py-2.5 px-3">
                      <Badge variant="outline" className="text-[11px] font-normal">
                        {IKK_SOURCE_LABELS[reg.source]}
                      </Badge>
                    </td>
                    <td className="py-2.5 px-3">
                      <div className="flex items-center justify-center gap-1">
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          aria-label={`Ubah IKK ${reg.regionName}`}
                          onClick={() => openEditModal(reg)}
                        >
                          <Pencil className="h-3.5 w-3.5 text-muted-foreground" />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          aria-label={`Hapus IKK ${reg.regionName}`}
                          onClick={() => setDeleteTarget(reg)}
                        >
                          <Trash2 className="h-3.5 w-3.5 text-destructive" />
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="rounded-xl bg-slate-50 dark:bg-muted/30 border border-border/60 p-3 flex items-start gap-2.5 text-xs text-muted-foreground">
            <Info className="h-4 w-4 shrink-0 text-primary mt-0.5" />
            <span>
              <strong>Cara Update Tahunan (Setiap Oktober):</strong> Unduh tabel IKK terbaru dari{" "}
              <a
                href="https://www.bps.go.id"
                target="_blank"
                rel="noreferrer"
                className="text-primary underline"
              >
                bps.go.id
              </a>{" "}
              lalu unggah lewat tombol <strong>Import Excel IKK</strong>, atau masukkan API Key resmi
              dari{" "}
              <a
                href="https://webapi.bps.go.id"
                target="_blank"
                rel="noreferrer"
                className="text-primary underline"
              >
                webapi.bps.go.id
              </a>{" "}
              pada menu <strong>Sinkron WebAPI BPS</strong>.
            </span>
          </div>
        </CardContent>
      </Card>

      {/* Add / Edit Region Modal */}
      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editingRegion ? "Ubah Indeks Wilayah IKK" : "Tambah Wilayah IKK"}
        description="Masukkan nama provinsi, kabupaten/kota, serta skor IKK sesuai acuan BPS."
        maxWidthClassName="max-w-lg"
        footer={
          <ModalFooter className="px-0 py-0 border-0 bg-transparent">
            <Button type="button" variant="outline" onClick={() => setFormOpen(false)}>
              Batal
            </Button>
            <Button type="submit" form="ikk-region-form" disabled={savingForm}>
              {savingForm ? "Menyimpan..." : "Simpan Wilayah"}
            </Button>
          </ModalFooter>
        }
      >
        <form id="ikk-region-form" onSubmit={handleSaveRegion}>
          <SectionCard badge="A" title="Data Indeks Wilayah" subtitle="Lengkapi detail indeks daerah">
            <div className="space-y-3">
              <FormField label="Provinsi" htmlFor="ikk-prov-input" required>
                <Input
                  id="ikk-prov-input"
                  value={provinceName}
                  onChange={(e) => setProvinceName(e.target.value)}
                  placeholder="Contoh: Jawa Timur"
                  required
                />
              </FormField>
              <FormField label="Kabupaten / Kota" htmlFor="ikk-reg-input" required>
                <Input
                  id="ikk-reg-input"
                  value={regionName}
                  onChange={(e) => setRegionName(e.target.value)}
                  placeholder="Contoh: Kota Malang"
                  required
                />
              </FormField>
              <div className="grid gap-3 sm:grid-cols-3">
                <FormField label="Skor IKK" htmlFor="ikk-score-input" required>
                  <Input
                    id="ikk-score-input"
                    value={ikkScore}
                    onChange={(e) => setIkkScore(e.target.value)}
                    placeholder="100.00"
                    required
                  />
                </FormField>
                <FormField label="Kota Acuan" htmlFor="ikk-refcity-input" required>
                  <Input
                    id="ikk-refcity-input"
                    value={referenceCity}
                    onChange={(e) => setReferenceCity(e.target.value)}
                    required
                  />
                </FormField>
                <FormField label="Tahun Rilis" htmlFor="ikk-year-input" required>
                  <Input
                    id="ikk-year-input"
                    type="number"
                    value={referenceYear}
                    onChange={(e) => setReferenceYear(e.target.value)}
                    required
                  />
                </FormField>
              </div>
            </div>
          </SectionCard>
        </form>
      </Modal>

      {/* Import IKK Excel Modal */}
      <Modal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        title="Import Data IKK BPS dari Excel"
        description="Unggah berkas .xlsx sesuai template untuk menambah atau memperbarui hingga 514 kabupaten/kota sekaligus."
        footer={
          <ModalFooter className="px-0 py-0 border-0 bg-transparent">
            <Button type="button" variant="outline" onClick={() => setImportOpen(false)}>
              Tutup
            </Button>
            <Button type="button" onClick={handleImportExcel} disabled={importing || !importFile}>
              {importing ? "Mengimpor..." : "Mulai Import"}
            </Button>
          </ModalFooter>
        }
      >
        <SectionCard
          badge="A"
          title="Template & Berkas IKK (.xlsx)"
          subtitle="Format kolom: Provinsi, Kabupaten / Kota, Skor IKK, Kota Acuan, Tahun Rilis"
        >
          <div className="space-y-4">
            <div className="flex flex-col gap-2 rounded-xl border bg-slate-50/80 dark:bg-muted/25 p-3.5 sm:flex-row sm:items-center sm:justify-between">
              <div className="text-xs text-muted-foreground">
                <p className="font-medium text-foreground">Unduh Template Excel IKK</p>
                <p>Salin tabel BPS per tahun ke dalam kolom template ini.</p>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleDownloadTemplate}
                disabled={downloadingTpl}
              >
                <Download className="h-4 w-4" />
                {downloadingTpl ? "Mengunduh..." : "Unduh Template"}
              </Button>
            </div>

            <Input
              type="file"
              accept=".xlsx"
              onChange={(e) => {
                setImportFile(e.target.files?.[0] ?? null);
                setImportResult(null);
              }}
            />

            {importResult && (
              <div className="rounded-xl border bg-slate-50/80 dark:bg-muted/30 p-3 text-xs space-y-1">
                <p className="font-semibold">Ringkasan Import:</p>
                <p>
                  Baru: {importResult.createdCount} | Diperbarui: {importResult.updatedCount} |
                  Dilewati: {importResult.skippedCount}
                </p>
                {importResult.errors.length > 0 && (
                  <ul className="list-disc pl-4 text-destructive mt-1">
                    {importResult.errors.slice(0, 5).map((e) => (
                      <li key={e.row}>
                        Baris {e.row}: {e.message}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </div>
        </SectionCard>
      </Modal>

      {/* BPS WebAPI Sync Modal */}
      <Modal
        open={syncOpen}
        onClose={() => setSyncOpen(false)}
        title="Sinkronisasi & Auto-Sync Harian WebAPI BPS"
        description="Simpan API Key BPS Anda untuk deteksi otomatis ID Variabel IKK dan pembaruan berkala 1x sehari (aman jauh di bawah batas 10.000 request/hari)."
        maxWidthClassName="max-w-xl"
        footer={
          <ModalFooter className="px-0 py-0 border-0 bg-transparent flex-wrap justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setSyncOpen(false)}>
              Batal
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={syncingBps}
              onClick={() => void handleSaveSyncConfigOnly()}
            >
              Simpan Pengaturan
            </Button>
            <Button type="submit" form="ikk-bps-sync-form" disabled={syncingBps}>
              <RefreshCw className={`h-4 w-4 ${syncingBps ? "animate-spin" : ""}`} />
              {syncingBps ? "Menyinkronkan..." : "Simpan & Sinkronkan"}
            </Button>
          </ModalFooter>
        }
      >
        <form id="ikk-bps-sync-form" onSubmit={handleSyncBps}>
          <SectionCard
            badge="API"
            title="Parameter WebAPI BPS"
            subtitle="Daftar gratis di webapi.bps.go.id untuk memperoleh API Key"
          >
            <div className="space-y-3.5">
              <FormField
                label={
                  syncStatus?.hasApiKey
                    ? `API Key BPS Baru (tersimpan: ${syncStatus.maskedApiKey}, kosongkan untuk pakai yang tersimpan)`
                    : "API Key BPS"
                }
                htmlFor="bps-key-input"
                hint="Salin kolom API Key (bukan Private Key) dari menu Profile → Applications di webapi.bps.go.id."
              >
                <Input
                  id="bps-key-input"
                  type="password"
                  value={bpsApiKey}
                  onChange={(e) => setBpsApiKey(e.target.value)}
                  placeholder={
                    syncStatus?.hasApiKey
                      ? "Biarkan kosong untuk memakai API Key tersimpan"
                      : "Tempel API Key dari webapi.bps.go.id"
                  }
                />
              </FormField>
              <div className="grid gap-3 sm:grid-cols-3">
                <FormField label="Domain BPS" htmlFor="bps-domain-input" required>
                  <Input
                    id="bps-domain-input"
                    value={bpsDomain}
                    onChange={(e) => setBpsDomain(e.target.value)}
                    placeholder="0000"
                    required
                  />
                </FormField>
                <FormField
                  label="ID Variabel IKK (Opsional)"
                  htmlFor="bps-var-input"
                  hint="Kosongkan agar dideteksi otomatis"
                >
                  <Input
                    id="bps-var-input"
                    type="number"
                    value={bpsVarId}
                    onChange={(e) => setBpsVarId(e.target.value)}
                    placeholder="Otomatis"
                  />
                </FormField>
                <FormField
                  label="Tahun (Opsional)"
                  htmlFor="bps-year-input"
                  hint="Kosongkan = tahun terbaru BPS"
                >
                  <Input
                    id="bps-year-input"
                    type="number"
                    value={bpsYear}
                    onChange={(e) => setBpsYear(e.target.value)}
                    placeholder="Terbaru"
                  />
                </FormField>
              </div>

              <label className="flex items-start gap-2.5 rounded-xl border border-slate-200/80 dark:border-border bg-slate-50/75 dark:bg-muted/25 p-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={bpsAutoSync}
                  onChange={(e) => setBpsAutoSync(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-slate-300 text-primary"
                />
                <div className="text-xs space-y-0.5">
                  <p className="font-semibold text-foreground">
                    Aktifkan Auto-Sync Harian (1x setiap 24 jam)
                  </p>
                  <p className="text-muted-foreground">
                    Sistem otomatis memeriksa pembaruan data IKK dari WebAPI BPS maksimal 1 kali per
                    hari saat menu IKK dibuka (sisa waktu menggunakan cache Firestore).
                  </p>
                </div>
              </label>

              {syncStatus?.lastSyncError && (
                <div className="rounded-lg border border-destructive/40 bg-destructive/10 p-2.5 text-xs text-destructive">
                  Log sinkronisasi terakhir: {syncStatus.lastSyncError}
                </div>
              )}
            </div>
          </SectionCard>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Hapus Wilayah IKK"
        description={
          deleteTarget
            ? `Yakin ingin menghapus data IKK "${deleteTarget.regionName}" (${deleteTarget.provinceName})?`
            : ""
        }
        confirmLabel="Hapus Wilayah"
        loading={deleting}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
      />
    </div>
  );
}
