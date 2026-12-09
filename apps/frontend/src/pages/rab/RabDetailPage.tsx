import { Fragment, useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  ArrowLeft,
  CheckCircle2,
  CopyPlus,
  Download,
  FileSpreadsheet,
  GitCompareArrows,
  Pencil,
  Printer,
  RefreshCw,
  Send,
} from "lucide-react";
import { toast } from "sonner";
import { AhspComponentType, RabStatus, type RabDetail, type RabDocument } from "@rab/shared-types";
import { rabApi } from "@/services/api/rabApi";
import { reportsApi } from "@/services/api/reportsApi";
import { extractApiErrorMessage } from "@/services/api/axiosClient";
import { formatCurrency, formatNumber } from "@/utils/formatters";
import { ErrorState } from "@/components/shared/ErrorState";
import { LoadingState } from "@/components/shared/LoadingState";
import { PageHeader } from "@/components/shared/PageHeader";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Select } from "@/components/ui/select";
import { RAB_MODE_LABELS, RAB_STATUS_LABELS, RAB_STATUS_VARIANTS } from "@/features/rab/labels";

const COMPONENT_GROUP_LABELS: Record<AhspComponentType, string> = {
  [AhspComponentType.MATERIAL]: "Material",
  [AhspComponentType.LABOR]: "Tenaga Kerja",
  [AhspComponentType.EQUIPMENT]: "Peralatan",
};

export function RabDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [rab, setRab] = useState<RabDetail | null>(null);
  const [revisions, setRevisions] = useState<RabDocument[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionLoading, setActionLoading] = useState(false);
  const [resourceFilter, setResourceFilter] = useState<"ALL" | AhspComponentType>("ALL");
  const [compareRevId, setCompareRevId] = useState("");
  const [compareRab, setCompareRab] = useState<RabDetail | null>(null);
  const [loadingCompare, setLoadingCompare] = useState(false);

  const fetchDetail = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setError(null);
    try {
      const [detail, revList] = await Promise.all([rabApi.getById(id), rabApi.listRevisions(id)]);
      setRab(detail);
      setRevisions(revList);
    } catch (err) {
      setError(extractApiErrorMessage(err, "Gagal memuat detail dokumen RAB"));
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    void fetchDetail();
  }, [fetchDetail]);

  const groupedSections = useMemo(() => {
    if (!rab) return [];
    const map = new Map<string, typeof rab.items>();
    for (const item of rab.items) {
      const list = map.get(item.sectionName) ?? [];
      list.push(item);
      map.set(item.sectionName, list);
    }
    return Array.from(map.entries());
  }, [rab]);

  const siblingRevisions = useMemo(
    () => revisions.filter((rev) => rev.id !== rab?.id),
    [revisions, rab?.id],
  );

  useEffect(() => {
    if (!compareRevId) {
      setCompareRab(null);
      return;
    }
    let active = true;
    setLoadingCompare(true);
    rabApi
      .getById(compareRevId)
      .then((detail) => {
        if (active) setCompareRab(detail);
      })
      .catch((err) => {
        if (active) {
          setCompareRab(null);
          toast.error(extractApiErrorMessage(err, "Gagal memuat revisi pembanding"));
        }
      })
      .finally(() => {
        if (active) setLoadingCompare(false);
      });
    return () => {
      active = false;
    };
  }, [compareRevId]);

  const filteredResources = useMemo(() => {
    if (!rab) return [];
    if (resourceFilter === "ALL") return rab.resourceSummary;
    return rab.resourceSummary.filter((r) => r.componentType === resourceFilter);
  }, [rab, resourceFilter]);

  const resourceGroupTotals = useMemo(() => {
    const totals = {
      [AhspComponentType.MATERIAL]: 0,
      [AhspComponentType.LABOR]: 0,
      [AhspComponentType.EQUIPMENT]: 0,
    };
    if (!rab) return totals;
    for (const item of rab.resourceSummary) {
      totals[item.componentType] += item.totalCost;
    }
    return totals;
  }, [rab]);

  const revisionDiffRows = useMemo(() => {
    if (!rab || !compareRab) return [];
    const keyOf = (sectionName: string, name: string, unit: string) =>
      `${sectionName.trim().toLowerCase()}||${name.trim().toLowerCase()}||${unit.trim().toLowerCase()}`;

    const baseMap = new Map(
      compareRab.items.map((item) => [keyOf(item.sectionName, item.name, item.unitSnapshot), item]),
    );
    const currMap = new Map(
      rab.items.map((item) => [keyOf(item.sectionName, item.name, item.unitSnapshot), item]),
    );

    const rows: Array<{
      key: string;
      status: "TAMBAH" | "KURANG" | "UBAH";
      sectionName: string;
      name: string;
      unit: string;
      oldVol: number;
      newVol: number;
      oldSubtotal: number;
      newSubtotal: number;
      delta: number;
    }> = [];

    for (const [k, curr] of currMap.entries()) {
      const prev = baseMap.get(k);
      if (!prev) {
        rows.push({
          key: k,
          status: "TAMBAH",
          sectionName: curr.sectionName,
          name: curr.name,
          unit: curr.unitSnapshot,
          oldVol: 0,
          newVol: curr.volume,
          oldSubtotal: 0,
          newSubtotal: curr.subtotal,
          delta: curr.subtotal,
        });
      } else if (prev.volume !== curr.volume || prev.subtotal !== curr.subtotal) {
        rows.push({
          key: k,
          status: "UBAH",
          sectionName: curr.sectionName,
          name: curr.name,
          unit: curr.unitSnapshot,
          oldVol: prev.volume,
          newVol: curr.volume,
          oldSubtotal: prev.subtotal,
          newSubtotal: curr.subtotal,
          delta: curr.subtotal - prev.subtotal,
        });
      }
    }

    for (const [k, prev] of baseMap.entries()) {
      if (!currMap.has(k)) {
        rows.push({
          key: k,
          status: "KURANG",
          sectionName: prev.sectionName,
          name: prev.name,
          unit: prev.unitSnapshot,
          oldVol: prev.volume,
          newVol: 0,
          oldSubtotal: prev.subtotal,
          newSubtotal: 0,
          delta: -prev.subtotal,
        });
      }
    }
    return rows;
  }, [rab, compareRab]);

  const handleDownloadResourceCsv = () => {
    if (!rab || rab.resourceSummary.length === 0) return;
    const header = ["Tipe", "ID Referensi", "Nama Komponen", "Total Kebutuhan", "Satuan", "Estimasi Biaya (IDR)"];
    const lines = rab.resourceSummary.map((r) => [
      COMPONENT_GROUP_LABELS[r.componentType],
      r.referenceId,
      `"${r.referenceName.replace(/"/g, '""')}"`,
      String(r.totalQuantity),
      r.unitSymbol,
      String(Math.round(r.totalCost)),
    ]);
    const csv = "\uFEFF" + [header.join(","), ...lines.map((l) => l.join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `Rekap_Kebutuhan_${rab.documentNumber.replace(/[^a-zA-Z0-9_-]/g, "_")}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success("Rekap kebutuhan Material, Upah & Alat diunduh (CSV)");
  };

  const handleRecalculate = async () => {
    if (!rab) return;
    setActionLoading(true);
    try {
      const updated = await rabApi.calculate(rab.id);
      setRab(updated);
      toast.success("Kalkulasi RAB diperbarui oleh backend");
    } catch (err) {
      toast.error(extractApiErrorMessage(err, "Gagal menghitung ulang RAB"));
    } finally {
      setActionLoading(false);
    }
  };

  const handleSubmitReview = async () => {
    if (!rab) return;
    setActionLoading(true);
    try {
      await rabApi.changeStatus(rab.id, { status: RabStatus.REVIEW });
      toast.success("Status dokumen diubah menjadi Review");
      await fetchDetail();
    } catch (err) {
      toast.error(extractApiErrorMessage(err, "Gagal mengubah status RAB"));
    } finally {
      setActionLoading(false);
    }
  };

  const handleFinalize = async () => {
    if (!rab) return;
    setActionLoading(true);
    try {
      await rabApi.finalize(rab.id);
      toast.success("Dokumen RAB resmi difinalisasi dan dikunci");
      await fetchDetail();
    } catch (err) {
      toast.error(extractApiErrorMessage(err, "Gagal memfinalisasi RAB"));
    } finally {
      setActionLoading(false);
    }
  };

  const handleCreateRevision = async () => {
    if (!rab) return;
    setActionLoading(true);
    try {
      const rev = await rabApi.createRevision(rab.id);
      toast.success(`Revisi v${rev.version} dibuat`);
      navigate(`/rab/${rev.id}/edit`);
    } catch (err) {
      toast.error(extractApiErrorMessage(err, "Gagal membuat revisi RAB"));
    } finally {
      setActionLoading(false);
    }
  };

  const handleExportRab = async (format: "pdf" | "excel") => {
    if (!rab) return;
    setActionLoading(true);
    try {
      const blob = await reportsApi.downloadSingleRab(rab.id, format);
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      const safeNum = rab.documentNumber.replace(/[^a-zA-Z0-9_-]/g, "_");
      link.download = `${safeNum}.${format === "pdf" ? "pdf" : "xlsx"}`;
      link.click();
      URL.revokeObjectURL(url);
      toast.success(`Dokumen RAB diekspor ke ${format.toUpperCase()}`);
    } catch (err) {
      toast.error(extractApiErrorMessage(err, `Gagal mengekspor RAB (${format.toUpperCase()})`));
    } finally {
      setActionLoading(false);
    }
  };

  if (loading) return <LoadingState rows={6} />;
  if (error || !rab) {
    return <ErrorState message={error ?? "Dokumen RAB tidak ditemukan"} onRetry={fetchDetail} />;
  }

  const isImmutable = rab.status === RabStatus.FINAL || rab.status === RabStatus.ARCHIVED;

  return (
    <div className="space-y-6">
      <div className="print:hidden">
        <PageHeader
          title={`${rab.documentNumber} — ${rab.title}`}
          description={`Versi ${rab.version} • Tanggal ${rab.documentDate}`}
          actions={
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" size="sm" asChild>
                <Link to="/rab">
                  <ArrowLeft className="h-4 w-4" />
                  Daftar RAB
                </Link>
              </Button>
              <Button variant="outline" size="sm" onClick={() => window.print()}>
                <Printer className="h-4 w-4" />
                Cetak
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => handleExportRab("pdf")}
                disabled={actionLoading}
              >
                <Download className="h-4 w-4" />
                PDF
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => handleExportRab("excel")}
                disabled={actionLoading}
              >
                <FileSpreadsheet className="h-4 w-4" />
                Excel
              </Button>
              {!isImmutable && (
                <>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={handleRecalculate}
                    disabled={actionLoading}
                  >
                    <RefreshCw className="h-4 w-4" />
                    Hitung Ulang
                  </Button>
                  <Button variant="outline" size="sm" asChild>
                    <Link to={`/rab/${rab.id}/edit`}>
                      <Pencil className="h-4 w-4" />
                      Edit
                    </Link>
                  </Button>
                  {rab.status === RabStatus.DRAFT && (
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={handleSubmitReview}
                      disabled={actionLoading}
                    >
                      <Send className="h-4 w-4" />
                      Ajukan Review
                    </Button>
                  )}
                  <Button size="sm" onClick={handleFinalize} disabled={actionLoading}>
                    <CheckCircle2 className="h-4 w-4" />
                    Finalisasi RAB
                  </Button>
                </>
              )}
              <Button
                variant="outline"
                size="sm"
                onClick={handleCreateRevision}
                disabled={actionLoading}
              >
                <CopyPlus className="h-4 w-4" />
                Buat Revisi
              </Button>
            </div>
          }
        />
      </div>

      {/* Corporate Printable Header */}
      <Card>
        <CardContent className="pt-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4 border-b pb-4">
            <div>
              <h2 className="text-lg font-bold">
                {rab.companySnapshot?.companyName ?? "PT Perusahaan Konstruksi Indonesia"}
              </h2>
              <p className="text-xs text-muted-foreground">{rab.companySnapshot?.address}</p>
              <p className="text-xs text-muted-foreground">
                {rab.companySnapshot?.phone} • {rab.companySnapshot?.email}
              </p>
            </div>
            <div className="sm:text-right space-y-1">
              <Badge variant={RAB_STATUS_VARIANTS[rab.status]}>
                {RAB_STATUS_LABELS[rab.status]}
              </Badge>
              <p className="font-mono text-sm font-semibold">{rab.documentNumber}</p>
              <p className="text-xs text-muted-foreground">
                Versi {rab.version} • Tanggal: {rab.documentDate}
              </p>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-3 text-sm">
            <div>
              <p className="text-xs text-muted-foreground">Proyek</p>
              <p className="font-medium">
                {rab.project ? `${rab.project.code} — ${rab.project.name}` : rab.projectId}
              </p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Lokasi</p>
              <p className="font-medium">{rab.project?.location ?? "-"}</p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Pemilik Proyek</p>
              <p className="font-medium">{rab.project?.ownerName ?? "-"}</p>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* RAB Line Items Table */}
      <Card>
        <CardHeader>
          <CardTitle>Rincian Anggaran Biaya Pekerjaan</CardTitle>
          <CardDescription>
            Harga satuan dan koefisien tersimpan sebagai snapshot permanen dokumen.
          </CardDescription>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="border-b bg-muted/50 text-xs uppercase text-muted-foreground">
              <tr>
                <th className="px-3 py-2.5 text-left">No</th>
                <th className="px-3 py-2.5 text-left">Uraian Pekerjaan</th>
                <th className="px-3 py-2.5 text-left">Metode</th>
                <th className="px-3 py-2.5 text-right">Volume</th>
                <th className="px-3 py-2.5 text-left">Satuan</th>
                <th className="px-3 py-2.5 text-right">Harga Satuan</th>
                <th className="px-3 py-2.5 text-right">Jumlah Harga</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {groupedSections.map(([sectionName, sectionItems]) => {
                const sectionSubtotal = sectionItems.reduce((sum, i) => sum + i.subtotal, 0);
                return (
                  <Fragment key={sectionName}>
                    <tr className="bg-muted/30 font-semibold">
                      <td colSpan={6} className="px-3 py-2">
                        {sectionName}
                      </td>
                      <td className="px-3 py-2 text-right">{formatCurrency(sectionSubtotal)}</td>
                    </tr>
                    {sectionItems.map((item, idx) => (
                      <tr key={item.id}>
                        <td className="px-3 py-2.5 text-xs text-muted-foreground">{idx + 1}</td>
                        <td className="px-3 py-2.5 font-medium">{item.name}</td>
                        <td className="px-3 py-2.5">
                          <Badge variant="outline">{RAB_MODE_LABELS[item.mode]}</Badge>
                        </td>
                        <td className="px-3 py-2.5 text-right">{formatNumber(item.volume)}</td>
                        <td className="px-3 py-2.5">{item.unitSnapshot}</td>
                        <td className="px-3 py-2.5 text-right">
                          {formatCurrency(item.unitPriceSnapshot)}
                        </td>
                        <td className="px-3 py-2.5 text-right font-medium">
                          {formatCurrency(item.subtotal)}
                        </td>
                      </tr>
                    ))}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Aggregated AHSP Resource Needs */}
        <Card>
          <CardHeader className="space-y-3">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <CardTitle>Kebutuhan Material, Tenaga Kerja &amp; Peralatan (AHSP)</CardTitle>
                <CardDescription>
                  Rekapitulasi volume pengadaan otomatis dari seluruh item berbasis AHSP.
                </CardDescription>
              </div>
              {rab.resourceSummary.length > 0 && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="print:hidden shrink-0"
                  onClick={handleDownloadResourceCsv}
                >
                  <FileSpreadsheet className="h-3.5 w-3.5" />
                  Unduh CSV
                </Button>
              )}
            </div>
            {rab.resourceSummary.length > 0 && (
              <div className="flex flex-wrap gap-1.5 print:hidden">
                {(
                  [
                    { key: "ALL", label: `Semua (${rab.resourceSummary.length})` },
                    {
                      key: AhspComponentType.MATERIAL,
                      label: `Material (${formatCurrency(resourceGroupTotals[AhspComponentType.MATERIAL])})`,
                    },
                    {
                      key: AhspComponentType.LABOR,
                      label: `Tenaga Kerja (${formatCurrency(resourceGroupTotals[AhspComponentType.LABOR])})`,
                    },
                    {
                      key: AhspComponentType.EQUIPMENT,
                      label: `Peralatan (${formatCurrency(resourceGroupTotals[AhspComponentType.EQUIPMENT])})`,
                    },
                  ] as const
                ).map((tab) => (
                  <Button
                    key={tab.key}
                    type="button"
                    size="sm"
                    variant={resourceFilter === tab.key ? "default" : "outline"}
                    className="h-7 text-[11px] px-2.5"
                    onClick={() => setResourceFilter(tab.key)}
                  >
                    {tab.label}
                  </Button>
                ))}
              </div>
            )}
          </CardHeader>
          <CardContent>
            {rab.resourceSummary.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                Tidak ada item berbasis AHSP pada dokumen RAB ini.
              </p>
            ) : filteredResources.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                Tidak ada komponen pada kategori yang dipilih.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="border-b bg-muted/40 text-muted-foreground">
                    <tr>
                      <th className="px-2 py-2 text-left">Tipe</th>
                      <th className="px-2 py-2 text-left">Komponen</th>
                      <th className="px-2 py-2 text-right">Kebutuhan</th>
                      <th className="px-2 py-2 text-right">Estimasi Biaya</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {filteredResources.map((res) => (
                      <tr key={`${res.componentType}-${res.referenceId}`}>
                        <td className="px-2 py-2 whitespace-nowrap">
                          {COMPONENT_GROUP_LABELS[res.componentType]}
                        </td>
                        <td className="px-2 py-2 font-medium">{res.referenceName}</td>
                        <td className="px-2 py-2 text-right font-mono tabular-nums whitespace-nowrap">
                          {formatNumber(res.totalQuantity)} {res.unitSymbol}
                        </td>
                        <td className="px-2 py-2 text-right font-mono tabular-nums whitespace-nowrap">
                          {formatCurrency(res.totalCost)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Financial Summary */}
        <Card>
          <CardHeader>
            <CardTitle>Rekapitulasi Total Biaya</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2.5 text-sm">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Subtotal Pekerjaan</span>
              <span className="font-medium">{formatCurrency(rab.subtotal)}</span>
            </div>
            {(rab.overheadPercent > 0 || rab.overheadAmount > 0) && (
              <div className="flex justify-between">
                <span className="text-muted-foreground">Overhead ({rab.overheadPercent}%)</span>
                <span>{formatCurrency(rab.overheadAmount)}</span>
              </div>
            )}
            {(rab.profitPercent > 0 || rab.profitAmount > 0) && (
              <div className="flex justify-between">
                <span className="text-muted-foreground">Profit ({rab.profitPercent}%)</span>
                <span>{formatCurrency(rab.profitAmount)}</span>
              </div>
            )}
            {rab.additionalCosts.map((c) => (
              <div key={c.id} className="flex justify-between">
                <span className="text-muted-foreground">Biaya Tambahan: {c.name}</span>
                <span>{formatCurrency(c.amount)}</span>
              </div>
            ))}
            <div className="flex justify-between">
              <span className="text-muted-foreground">Pajak / PPN ({rab.taxPercent}%)</span>
              <span>{formatCurrency(rab.taxAmount)}</span>
            </div>
            <div className="border-t pt-3 flex justify-between text-base font-bold">
              <span>Grand Total RAB</span>
              <span className="text-primary">{formatCurrency(rab.grandTotal)}</span>
            </div>
            {rab.notes && (
              <p className="text-xs text-muted-foreground pt-2 border-t">Catatan: {rab.notes}</p>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Revision History & Comparison Diff (Pekerjaan Tambah / Kurang) */}
      {revisions.length > 0 && (
        <Card className="print:hidden">
          <CardHeader className="space-y-3">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <CardTitle>Riwayat Versi &amp; Perbandingan Revisi (Tambah / Kurang)</CardTitle>
                <CardDescription>
                  Bandingkan dokumen v{rab.version} ini terhadap versi sebelumnya untuk meninjau
                  selisih pekerjaan tambah/kurang.
                </CardDescription>
              </div>
              {siblingRevisions.length > 0 && (
                <div className="flex items-center gap-2 sm:w-72">
                  <GitCompareArrows className="h-4 w-4 text-primary shrink-0" />
                  <Select
                    aria-label="Pilih revisi pembanding"
                    value={compareRevId}
                    onChange={(e) => setCompareRevId(e.target.value)}
                  >
                    <option value="">Bandingkan dengan versi...</option>
                    {siblingRevisions.map((rev) => (
                      <option key={rev.id} value={rev.id}>
                        v{rev.version} — {rev.documentNumber} ({formatCurrency(rev.grandTotal)})
                      </option>
                    ))}
                  </Select>
                </div>
              )}
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            {compareRevId && (
              <div className="rounded-lg border border-border bg-muted/20 p-4 space-y-3">
                {loadingCompare ? (
                  <p className="text-xs text-muted-foreground">Memuat perbandingan revisi...</p>
                ) : compareRab ? (
                  <>
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-foreground">
                        Selisih v{compareRab.version} → v{rab.version}
                      </span>
                      {(() => {
                        const diffTotal = rab.grandTotal - compareRab.grandTotal;
                        const diffPct =
                          compareRab.grandTotal > 0
                            ? ((diffTotal / compareRab.grandTotal) * 100).toFixed(2)
                            : "0.00";
                        return (
                          <span
                            className={
                              diffTotal > 0
                                ? "font-mono font-bold text-destructive"
                                : diffTotal < 0
                                  ? "font-mono font-bold text-emerald-600 dark:text-emerald-400"
                                  : "font-mono font-semibold text-muted-foreground"
                            }
                          >
                            {diffTotal >= 0 ? "+" : ""}
                            {formatCurrency(diffTotal)} ({diffTotal >= 0 ? "+" : ""}
                            {diffPct}%)
                          </span>
                        );
                      })()}
                    </div>
                    {revisionDiffRows.length === 0 ? (
                      <p className="text-xs text-muted-foreground">
                        Tidak ada perbedaan item pekerjaan antara v{compareRab.version} dan v
                        {rab.version}.
                      </p>
                    ) : (
                      <div className="overflow-x-auto rounded border border-border/60 bg-background">
                        <table className="w-full text-xs">
                          <thead className="bg-muted/50 border-b text-muted-foreground">
                            <tr>
                              <th className="px-2.5 py-2 text-left">Status</th>
                              <th className="px-2.5 py-2 text-left">Pekerjaan</th>
                              <th className="px-2.5 py-2 text-right">Vol. Lama → Baru</th>
                              <th className="px-2.5 py-2 text-right">Selisih Biaya</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y">
                            {revisionDiffRows.map((row) => (
                              <tr key={row.key}>
                                <td className="px-2.5 py-2 whitespace-nowrap">
                                  <Badge
                                    variant={
                                      row.status === "TAMBAH"
                                        ? "default"
                                        : row.status === "KURANG"
                                          ? "destructive"
                                          : "secondary"
                                    }
                                    className="text-[10px]"
                                  >
                                    {row.status}
                                  </Badge>
                                </td>
                                <td className="px-2.5 py-2">
                                  <p className="font-medium text-foreground">{row.name}</p>
                                  <p className="text-[11px] text-muted-foreground">
                                    {row.sectionName}
                                  </p>
                                </td>
                                <td className="px-2.5 py-2 text-right font-mono tabular-nums whitespace-nowrap">
                                  {formatNumber(row.oldVol)} → {formatNumber(row.newVol)} {row.unit}
                                </td>
                                <td
                                  className={`px-2.5 py-2 text-right font-mono tabular-nums font-semibold whitespace-nowrap ${
                                    row.delta > 0
                                      ? "text-destructive"
                                      : "text-emerald-600 dark:text-emerald-400"
                                  }`}
                                >
                                  {row.delta >= 0 ? "+" : ""}
                                  {formatCurrency(row.delta)}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </>
                ) : null}
              </div>
            )}

            <div className="divide-y">
              {revisions.map((rev) => (
                <div key={rev.id} className="py-2.5 flex items-center justify-between text-sm">
                  <div>
                    <Link
                      to={`/rab/${rev.id}`}
                      className="font-medium text-primary hover:underline"
                    >
                      {rev.documentNumber} (v{rev.version})
                    </Link>
                    <p className="text-xs text-muted-foreground">
                      {rev.documentDate} • {formatCurrency(rev.grandTotal)}
                    </p>
                  </div>
                  <Badge variant={RAB_STATUS_VARIANTS[rev.status]}>
                    {RAB_STATUS_LABELS[rev.status]}
                  </Badge>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

export default RabDetailPage;
