import { useCallback, useEffect, useMemo, useState } from "react";
import type { ColumnDef } from "@tanstack/react-table";
import { Download, History, Pencil, Plus, Search, Trash2, Upload } from "lucide-react";
import { toast } from "sonner";
import {
  MaterialCategoryGroup,
  type Material,
  type MaterialCategory,
  type PaginationMeta,
  type Unit,
} from "@rab/shared-types";
import { catalogApi, type MaterialImportResponse } from "@/services/api/catalogApi";
import { extractApiErrorMessage } from "@/services/api/axiosClient";
import { formatCurrency, formatDateTime } from "@/utils/formatters";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { DataTable } from "@/components/shared/DataTable";
import { ErrorState } from "@/components/shared/ErrorState";
import { SectionCard } from "@/components/shared/SectionCard";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Modal, ModalFooter } from "@/components/ui/modal";
import { Select } from "@/components/ui/select";
import {
  MATERIAL_GROUP_LABELS,
  PRICE_SOURCE_LABELS,
  sortCategoriesForCatalog,
} from "./labels";
import { MaterialFormModal } from "./MaterialFormModal";

interface MaterialsTabProps {
  units: Unit[];
  categories: MaterialCategory[];
}

export function MaterialsTab({ units, categories }: MaterialsTabProps) {
  const [items, setItems] = useState<Material[]>([]);
  const [meta, setMeta] = useState<PaginationMeta | undefined>();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [groupFilter, setGroupFilter] = useState<"" | MaterialCategoryGroup>("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");

  useEffect(() => {
    const trimmed = search.trim();
    const timer = window.setTimeout(() => {
      setDebouncedSearch((prev) => {
        if (prev !== trimmed) setPage(1);
        return trimmed;
      });
    }, 300);
    return () => window.clearTimeout(timer);
  }, [search]);

  const [formOpen, setFormOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<Material | null>(null);

  const [historyItem, setHistoryItem] = useState<Material | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Material | null>(null);
  const [deleting, setDeleting] = useState(false);

  const [importOpen, setImportOpen] = useState(false);
  const [importFile, setImportFile] = useState<File | null>(null);
  const [importing, setImporting] = useState(false);
  const [downloadingTemplate, setDownloadingTemplate] = useState(false);
  const [importResult, setImportResult] = useState<MaterialImportResponse | null>(null);

  const unitMap = useMemo(() => new Map(units.map((u) => [u.id, u])), [units]);
  const categoryMap = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);

  const fetchMaterials = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await catalogApi.listMaterials({
        page,
        limit: 15,
        search: debouncedSearch || undefined,
        group: groupFilter || undefined,
        categoryId: categoryFilter || undefined,
        isActive: statusFilter || undefined,
      });
      setItems(res.items);
      setMeta(res.meta);
    } catch (err) {
      setError(extractApiErrorMessage(err, "Gagal memuat katalog barang"));
    } finally {
      setLoading(false);
    }
  }, [page, debouncedSearch, groupFilter, categoryFilter, statusFilter]);

  useEffect(() => {
    void fetchMaterials();
  }, [fetchMaterials]);

  const openCreateModal = () => {
    setEditingItem(null);
    setFormOpen(true);
  };

  const openEditModal = (item: Material) => {
    setEditingItem(item);
    setFormOpen(true);
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await catalogApi.deleteMaterial(deleteTarget.id);
      toast.success("Item katalog berhasil dihapus");
      setDeleteTarget(null);
      await fetchMaterials();
    } catch (err) {
      toast.error(extractApiErrorMessage(err, "Gagal menghapus item katalog"));
    } finally {
      setDeleting(false);
    }
  };

  const triggerExcelDownload = (blob: Blob, filename: string) => {
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleExportExcel = async () => {
    try {
      const blob = await catalogApi.exportMaterialsExcel();
      triggerExcelDownload(blob, "katalog-barang.xlsx");
      toast.success("Katalog berhasil diekspor ke Excel");
    } catch (err) {
      toast.error(extractApiErrorMessage(err, "Gagal mengekspor Excel"));
    }
  };

  const handleDownloadTemplate = async () => {
    setDownloadingTemplate(true);
    try {
      const blob = await catalogApi.downloadMaterialsTemplateExcel();
      triggerExcelDownload(blob, "template-katalog-barang.xlsx");
      toast.success("Template Excel berhasil diunduh");
    } catch (err) {
      toast.error(extractApiErrorMessage(err, "Gagal mengunduh template Excel"));
    } finally {
      setDownloadingTemplate(false);
    }
  };

  const handleImportExcel = async () => {
    if (!importFile) {
      toast.error("Pilih file .xlsx terlebih dahulu");
      return;
    }
    setImporting(true);
    try {
      const result = await catalogApi.importMaterialsExcel(importFile);
      setImportResult(result);
      toast.success(
        `Import selesai: ${result.createdCount} baru, ${result.updatedCount} diperbarui`,
      );
      await fetchMaterials();
    } catch (err) {
      toast.error(extractApiErrorMessage(err, "Gagal mengimpor file Excel"));
    } finally {
      setImporting(false);
    }
  };

  const columns: ColumnDef<Material>[] = [
    {
      accessorKey: "code",
      header: "Kode",
      cell: ({ row }) => (
        <span className="font-mono text-xs font-semibold">{row.original.code}</span>
      ),
    },
    {
      accessorKey: "name",
      header: "Barang / Perlengkapan",
      cell: ({ row }) => (
        <div>
          <p className="font-medium">{row.original.name}</p>
          {(row.original.brand || row.original.modelType || row.original.specification) && (
            <p className="text-xs text-muted-foreground">
              {[row.original.brand, row.original.modelType, row.original.specification]
                .filter(Boolean)
                .join(" • ")}
            </p>
          )}
        </div>
      ),
    },
    {
      id: "category",
      header: "Kategori",
      cell: ({ row }) => {
        const cat = categoryMap.get(row.original.categoryId);
        return cat ? (
          <div>
            <p className="text-sm">{cat.name}</p>
            <p className="text-xs text-muted-foreground">
              {row.original.subcategory
                ? `${MATERIAL_GROUP_LABELS[cat.group]} • ${row.original.subcategory}`
                : MATERIAL_GROUP_LABELS[cat.group]}
            </p>
          </div>
        ) : (
          "-"
        );
      },
    },
    {
      id: "unit",
      header: "Satuan",
      cell: ({ row }) => unitMap.get(row.original.unitId)?.symbol ?? "-",
    },
    {
      accessorKey: "unitPrice",
      header: "Harga Satuan",
      cell: ({ row }) => (
        <div>
          <span className="font-medium">{formatCurrency(row.original.unitPrice)}</span>
          {row.original.priceSource && (
            <p className="text-[11px] text-muted-foreground">
              {PRICE_SOURCE_LABELS[row.original.priceSource]}
            </p>
          )}
        </div>
      ),
    },
    {
      accessorKey: "isActive",
      header: "Status",
      cell: ({ row }) => (
        <Badge variant={row.original.isActive ? "default" : "secondary"}>
          {row.original.isActive ? "Aktif" : "Nonaktif"}
        </Badge>
      ),
    },
    {
      id: "actions",
      header: "Aksi",
      cell: ({ row }) => (
        <div className="flex items-center gap-1">
          <Button
            variant="ghost"
            size="icon"
            title="Riwayat Perubahan Harga"
            aria-label={`Riwayat harga ${row.original.name}`}
            onClick={() => setHistoryItem(row.original)}
          >
            <History className="h-4 w-4" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            title="Edit Item"
            aria-label={`Edit item ${row.original.name}`}
            onClick={() => openEditModal(row.original)}
          >
            <Pencil className="h-4 w-4" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            title="Hapus Item"
            aria-label={`Hapus item ${row.original.name}`}
            onClick={() => setDeleteTarget(row.original)}
          >
            <Trash2 className="h-4 w-4 text-destructive" />
          </Button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-1.5">
        {(
          [
            { id: "", label: "Semua" },
            { id: MaterialCategoryGroup.MATERIAL, label: "Barang & Material" },
            { id: MaterialCategoryGroup.EQUIPMENT, label: "Peralatan" },
            { id: MaterialCategoryGroup.SERVICE, label: "Upah & Jasa" },
          ] as const
        ).map((pill) => (
          <Button
            key={pill.id || "all"}
            type="button"
            size="sm"
            className="h-8 text-xs"
            variant={groupFilter === pill.id ? "default" : "outline"}
            onClick={() => {
              setGroupFilter(pill.id);
              setCategoryFilter("");
              setPage(1);
            }}
          >
            {pill.label}
          </Button>
        ))}
      </div>

      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="grid gap-2 sm:grid-cols-3 flex-1">
          <div className="relative">
            <Search className="h-4 w-4 text-muted-foreground absolute left-3 top-3" />
            <Input
              placeholder="Cari kode, nama barang, merek, model, supplier..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              className="pl-9"
            />
          </div>
          <Select
            value={categoryFilter}
            onChange={(e) => {
              setCategoryFilter(e.target.value);
              setPage(1);
            }}
          >
            <option value="">Semua Kategori</option>
            {sortCategoriesForCatalog(categories.filter((cat) => cat.isActive)).map((cat) => (
              <option key={cat.id} value={cat.id}>
                {cat.name}
              </option>
            ))}
          </Select>
          <Select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
          >
            <option value="">Semua Status</option>
            <option value="true">Aktif</option>
            <option value="false">Nonaktif</option>
          </Select>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" onClick={handleExportExcel}>
            <Download className="h-4 w-4" />
            Export Excel
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              setImportFile(null);
              setImportResult(null);
              setImportOpen(true);
            }}
          >
            <Upload className="h-4 w-4" />
            Import Excel
          </Button>
          <Button size="sm" onClick={openCreateModal}>
            <Plus className="h-4 w-4" />
            Tambah Item
          </Button>
        </div>
      </div>

      {error ? (
        <ErrorState message={error} onRetry={fetchMaterials} />
      ) : (
        <DataTable
          columns={columns}
          data={items}
          loading={loading}
          pagination={meta}
          onPageChange={setPage}
          emptyTitle="Belum ada item barang atau perlengkapan kantor"
          emptyDescription="Tambahkan item katalog secara manual atau melalui fitur Import Excel."
        />
      )}

      {/* Create / Edit Modal */}
      <MaterialFormModal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        editingItem={editingItem}
        categories={categories}
        units={units}
        onSaved={fetchMaterials}
      />

      {/* Price History Modal */}
      <Modal
        open={Boolean(historyItem)}
        onClose={() => setHistoryItem(null)}
        title={`Riwayat Harga: ${historyItem?.name ?? ""}`}
        description={`Rekam jejak perubahan harga satuan untuk item ${historyItem?.code ?? ""}`}
        footer={
          <ModalFooter className="px-0 py-0 border-0 bg-transparent">
            <Button type="button" variant="outline" onClick={() => setHistoryItem(null)}>
              Tutup
            </Button>
          </ModalFooter>
        }
      >
        <SectionCard
          badge="H"
          title="Log Pembaruan Harga"
          subtitle="Riwayat kronologis penyesuaian harga barang di katalog"
        >
          {historyItem?.priceHistory?.length ? (
            <div className="divide-y divide-border/60">
              {historyItem.priceHistory.map((entry, idx) => (
                <div
                  key={idx}
                  className="py-3 first:pt-1 last:pb-1 text-sm flex items-center justify-between gap-4"
                >
                  <div>
                    <p className="font-semibold tabular-nums">
                      {formatCurrency(entry.previousPrice)} → {formatCurrency(entry.newPrice)}
                    </p>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      {entry.reason || "Perubahan harga"} • oleh {entry.changedBy}
                    </p>
                  </div>
                  <span className="text-xs text-muted-foreground shrink-0">
                    {formatDateTime(entry.changedAt)}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">Belum ada riwayat perubahan harga.</p>
          )}
        </SectionCard>
      </Modal>

      {/* Import Excel Modal */}
      <Modal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        title="Import Katalog Barang dari Excel"
        description="Unggah berkas .xlsx sesuai template. Kode Item boleh dikosongkan agar dibuat otomatis (BRG-XXXX), dan Kategori/Satuan dapat diisi kode atau nama."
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
          title="Template & Unggah Berkas (.xlsx)"
          subtitle="Unduh template resmi yang sudah memuat daftar Kategori & Satuan aktif, lalu unggah kembali berkas .xlsx."
        >
          <div className="space-y-4">
            <div className="flex flex-col gap-2 rounded-xl border border-slate-200/80 dark:border-border/70 bg-slate-50/70 dark:bg-muted/20 p-3.5 sm:flex-row sm:items-center sm:justify-between">
              <div className="text-xs text-muted-foreground space-y-0.5">
                <p className="font-medium text-foreground">Belum punya format Excel?</p>
                <p>Template sudah dilengkapi sheet Panduan &amp; Referensi Kategori/Satuan.</p>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleDownloadTemplate}
                disabled={downloadingTemplate}
                className="shrink-0"
              >
                <Download className="h-4 w-4" />
                {downloadingTemplate ? "Mengunduh..." : "Unduh Template (.xlsx)"}
              </Button>
            </div>

            <div className="space-y-1.5">
              <Input
                type="file"
                accept=".xlsx"
                onChange={(e) => {
                  setImportFile(e.target.files?.[0] ?? null);
                  setImportResult(null);
                }}
              />
              <p className="text-[11px] text-muted-foreground">
                Format yang didukung: <span className="font-medium text-foreground">.xlsx</span>{" "}
                (maksimal 5 MB). Kolom wajib: <span className="font-medium text-foreground">Nama Item</span>,{" "}
                <span className="font-medium text-foreground">Kategori</span>,{" "}
                <span className="font-medium text-foreground">Satuan</span>, dan{" "}
                <span className="font-medium text-foreground">Harga Satuan</span>.
              </p>
            </div>

            {importResult && (
              <div className="rounded-xl border border-slate-200/80 dark:border-border/70 bg-slate-50/80 dark:bg-muted/30 p-3.5 text-xs space-y-1.5">
                <p className="font-semibold text-foreground">Ringkasan Import:</p>
                <p>
                  Baru: {importResult.createdCount} | Diperbarui: {importResult.updatedCount} |
                  Dilewati: {importResult.skippedCount}
                </p>
                {importResult.errors.length > 0 && (
                  <ul className="list-disc pl-4 text-destructive mt-2 space-y-0.5">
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

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
        loading={deleting}
        title="Hapus Item Katalog"
        description={`Apakah Anda yakin ingin menghapus "${deleteTarget?.name}" (${deleteTarget?.code})?`}
      />
    </div>
  );
}
