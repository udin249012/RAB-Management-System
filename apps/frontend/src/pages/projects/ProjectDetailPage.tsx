import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
  ArrowLeft,
  Calendar,
  Coins,
  Download,
  FileSpreadsheet,
  FileText,
  MapPin,
  Package,
  Pencil,
  Plus,
  Search,
  Trash2,
  Upload,
  User,
} from "lucide-react";
import { toast } from "sonner";
import {
  RabItemMode,
  StorageProvider,
  type Material,
  type MaterialCategory,
  type ProjectDetail,
  type ProjectStatus,
  type RabDetail,
  type RabItem,
  type Unit,
} from "@rab/shared-types";
import { projectsApi } from "@/services/api/projectsApi";
import { filesApi } from "@/services/api/filesApi";
import { rabApi } from "@/services/api/rabApi";
import { catalogApi } from "@/services/api/catalogApi";
import { reportsApi } from "@/services/api/reportsApi";
import { extractApiErrorMessage } from "@/services/api/axiosClient";
import { isFirebaseClientConfigured, uploadFileToFirebaseStorage } from "@/services/firebase";
import { formatCurrency } from "@/utils/formatters";
import { ErrorState } from "@/components/shared/ErrorState";
import { LoadingState } from "@/components/shared/LoadingState";
import { PageHeader } from "@/components/shared/PageHeader";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { FormField } from "@/components/shared/FormField";
import { SectionCard } from "@/components/shared/SectionCard";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Modal, ModalFooter } from "@/components/ui/modal";
import { Select } from "@/components/ui/select";
import { PROJECT_STATUS_LABELS, PROJECT_STATUS_VARIANTS } from "@/features/projects/labels";

export function ProjectDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [project, setProject] = useState<ProjectDetail | null>(null);
  const [rabDoc, setRabDoc] = useState<RabDetail | null>(null);
  const [materials, setMaterials] = useState<Material[]>([]);
  const [units, setUnits] = useState<Unit[]>([]);
  const [categories, setCategories] = useState<MaterialCategory[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [exporting, setExporting] = useState<"pdf" | "excel" | null>(null);

  // Modal: Add Material
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [materialSearch, setMaterialSearch] = useState("");
  const [selectedMaterialId, setSelectedMaterialId] = useState("");
  const [volumeInput, setVolumeInput] = useState<number | string>(1);
  const [notesInput, setNotesInput] = useState("");
  const [savingItem, setSavingItem] = useState(false);

  // Modal: Edit Material Volume
  const [editTarget, setEditTarget] = useState<RabItem | null>(null);
  const [editVolumeInput, setEditVolumeInput] = useState<number | string>(1);
  const [savingEdit, setSavingEdit] = useState(false);

  // Modal: Delete confirmation
  const [deleteTarget, setDeleteTarget] = useState<RabItem | null>(null);
  const [deletingItem, setDeletingItem] = useState(false);

  // Table filter search
  const [tableSearch, setTableSearch] = useState("");

  // Lookup maps
  const unitMap = useMemo(() => new Map(units.map((u) => [u.id, u])), [units]);
  const categoryMap = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);

  const projectItems = useMemo(() => rabDoc?.items ?? [], [rabDoc?.items]);
  const grandTotalCost = rabDoc?.grandTotal ?? 0;
  const totalVolume = useMemo(
    () => projectItems.reduce((acc, it) => acc + (it.volume || 0), 0),
    [projectItems],
  );

  const filteredProjectItems = useMemo(() => {
    if (!tableSearch.trim()) return projectItems;
    const q = tableSearch.toLowerCase();
    return projectItems.filter(
      (it) =>
        it.name.toLowerCase().includes(q) ||
        (it.sectionName && it.sectionName.toLowerCase().includes(q)),
    );
  }, [projectItems, tableSearch]);

  const fetchDetail = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setError(null);
    try {
      const [projectDetail, rabListRes, matsRes, unitsRes, catsRes] = await Promise.all([
        projectsApi.getById(id),
        rabApi.list({ projectId: id, limit: 10 }),
        catalogApi.listMaterials({ limit: 100 }),
        catalogApi.listUnits(),
        catalogApi.listMaterialCategories(),
      ]);

      setProject(projectDetail);
      setMaterials(matsRes.items);
      setUnits(unitsRes);
      setCategories(catsRes);

      if (rabListRes.items.length > 0) {
        const primaryRab = rabListRes.items[0];
        if (primaryRab) {
          const fullRab = await rabApi.getById(primaryRab.id);
          setRabDoc(fullRab);
        }
      } else {
        setRabDoc(null);
      }
    } catch (err) {
      setError(extractApiErrorMessage(err, "Gagal memuat detail proyek kerja"));
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    void fetchDetail();
  }, [fetchDetail]);

  const handleStatusChange = async (newStatus: ProjectStatus) => {
    if (!project) return;
    try {
      await projectsApi.update(project.id, { status: newStatus });
      toast.success("Status proyek diperbarui");
      await fetchDetail();
    } catch (err) {
      toast.error(extractApiErrorMessage(err, "Gagal mengubah status proyek"));
    }
  };

  const handleUploadDocument = async (file: File | undefined) => {
    if (!file || !project) return;
    if (!isFirebaseClientConfigured()) {
      toast.error("Firebase Storage belum dikonfigurasi pada environment frontend.");
      return;
    }

    setUploading(true);
    try {
      const uploaded = await uploadFileToFirebaseStorage(file, `projects/documents/${project.id}`);
      const metadata = await filesApi.registerMetadata({
        storageProvider: StorageProvider.FIREBASE_STORAGE,
        ...uploaded,
        entityType: "projects",
        entityId: project.id,
      });
      await projectsApi.update(project.id, {
        documentFileIds: [...(project.documentFileIds ?? []), metadata.id],
      });
      toast.success("Dokumentasi proyek berhasil diunggah");
      await fetchDetail();
    } catch (err) {
      toast.error(extractApiErrorMessage(err, "Gagal mengunggah dokumentasi proyek"));
    } finally {
      setUploading(false);
    }
  };

  const handleRemoveDocument = async (fileId: string) => {
    if (!project) return;
    try {
      await projectsApi.update(project.id, {
        documentFileIds: (project.documentFileIds ?? []).filter((fid) => fid !== fileId),
      });
      await filesApi.removeMetadata(fileId);
      toast.success("Dokumen dihapus dari proyek");
      await fetchDetail();
    } catch (err) {
      toast.error(extractApiErrorMessage(err, "Gagal menghapus dokumen"));
    }
  };

  // Filter materials for dropdown search
  const filteredMaterials = useMemo(() => {
    if (!materialSearch.trim()) return materials;
    const q = materialSearch.toLowerCase();
    return materials.filter(
      (m) =>
        m.name.toLowerCase().includes(q) ||
        m.code.toLowerCase().includes(q) ||
        (m.specification && m.specification.toLowerCase().includes(q)),
    );
  }, [materials, materialSearch]);

  const selectedMaterial = useMemo(
    () => materials.find((m) => m.id === selectedMaterialId),
    [materials, selectedMaterialId],
  );

  const selectedUnitSymbol = useMemo(() => {
    if (!selectedMaterial) return "-";
    return unitMap.get(selectedMaterial.unitId)?.symbol ?? "-";
  }, [selectedMaterial, unitMap]);

  const selectedCategoryName = useMemo(() => {
    if (!selectedMaterial) return "Material";
    return categoryMap.get(selectedMaterial.categoryId)?.name ?? "Material";
  }, [selectedMaterial, categoryMap]);

  const estimatedSubtotal = useMemo(() => {
    if (!selectedMaterial) return 0;
    const vol = Number(volumeInput) || 0;
    return vol * selectedMaterial.unitPrice;
  }, [selectedMaterial, volumeInput]);

  // Add material to project
  const handleAddMaterial = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!project || !selectedMaterial) {
      toast.error("Silakan pilih material dari katalog");
      return;
    }

    const vol = Number(volumeInput);
    if (!vol || vol <= 0) {
      toast.error("Volume kebutuhan harus lebih dari 0");
      return;
    }

    setSavingItem(true);
    try {
      const itemTitle = notesInput.trim()
        ? `${selectedMaterial.name} (${notesInput.trim()})`
        : selectedMaterial.name;

      if (!rabDoc) {
        // Create initial RAB document for this project
        const created = await rabApi.create({
          projectId: project.id,
          title: `Rincian Material — ${project.name}`,
          documentDate: new Date().toISOString().slice(0, 10),
          items: [
            {
              sectionName: selectedCategoryName,
              order: 1,
              mode: RabItemMode.MANUAL,
              name: itemTitle,
              volume: vol,
              unitSnapshot: selectedUnitSymbol,
              unitPriceSnapshot: selectedMaterial.unitPrice,
            },
          ],
          overheadPercent: 0,
          profitPercent: 0,
          taxPercent: 0,
          additionalCosts: [],
        });
        setRabDoc(created);
      } else {
        // Append item to existing RAB
        const existingItems = rabDoc.items.map((it, idx) => ({
          sectionName: it.sectionName,
          order: idx + 1,
          mode: it.mode,
          workItemId: it.workItemId,
          ahspId: it.ahspId,
          name: it.name,
          volume: it.volume,
          unitSnapshot: it.unitSnapshot,
          unitPriceSnapshot: it.unitPriceSnapshot,
        }));

        const updated = await rabApi.update(rabDoc.id, {
          items: [
            ...existingItems,
            {
              sectionName: selectedCategoryName,
              order: existingItems.length + 1,
              mode: RabItemMode.MANUAL,
              name: itemTitle,
              volume: vol,
              unitSnapshot: selectedUnitSymbol,
              unitPriceSnapshot: selectedMaterial.unitPrice,
            },
          ],
        });
        setRabDoc(updated);
      }

      toast.success(`Material "${selectedMaterial.name}" ditambahkan ke proyek`);
      setAddModalOpen(false);
      setSelectedMaterialId("");
      setVolumeInput(1);
      setNotesInput("");
    } catch (err) {
      toast.error(extractApiErrorMessage(err, "Gagal menambahkan material"));
    } finally {
      setSavingItem(false);
    }
  };

  // Open Edit Volume Modal
  const openEditModal = (item: RabItem) => {
    setEditTarget(item);
    setEditVolumeInput(item.volume);
  };

  // Save Edited Volume
  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rabDoc || !editTarget) return;

    const vol = Number(editVolumeInput);
    if (!vol || vol <= 0) {
      toast.error("Volume kebutuhan harus lebih dari 0");
      return;
    }

    setSavingEdit(true);
    try {
      const updatedItems = rabDoc.items.map((it, idx) => ({
        sectionName: it.sectionName,
        order: idx + 1,
        mode: it.mode,
        workItemId: it.workItemId,
        ahspId: it.ahspId,
        name: it.name,
        volume: it.id === editTarget.id ? vol : it.volume,
        unitSnapshot: it.unitSnapshot,
        unitPriceSnapshot: it.unitPriceSnapshot,
      }));

      const updated = await rabApi.update(rabDoc.id, {
        items: updatedItems,
      });
      setRabDoc(updated);
      toast.success("Kuantitas material berhasil diperbarui");
      setEditTarget(null);
    } catch (err) {
      toast.error(extractApiErrorMessage(err, "Gagal memperbarui kuantitas material"));
    } finally {
      setSavingEdit(false);
    }
  };

  // Delete Material from Project
  const handleConfirmDelete = async () => {
    if (!rabDoc || !deleteTarget) return;

    setDeletingItem(true);
    try {
      const remainingItems = rabDoc.items
        .filter((it) => it.id !== deleteTarget.id)
        .map((it, idx) => ({
          sectionName: it.sectionName,
          order: idx + 1,
          mode: it.mode,
          workItemId: it.workItemId,
          ahspId: it.ahspId,
          name: it.name,
          volume: it.volume,
          unitSnapshot: it.unitSnapshot,
          unitPriceSnapshot: it.unitPriceSnapshot,
        }));

      if (remainingItems.length === 0) {
        // If no items remain, delete the RAB document
        await rabApi.remove(rabDoc.id);
        setRabDoc(null);
      } else {
        const updated = await rabApi.update(rabDoc.id, {
          items: remainingItems,
        });
        setRabDoc(updated);
      }

      toast.success("Material dihapus dari proyek");
      setDeleteTarget(null);
    } catch (err) {
      toast.error(extractApiErrorMessage(err, "Gagal menghapus material"));
    } finally {
      setDeletingItem(false);
    }
  };

  // Export report as PDF or Excel
  const handleExport = async (format: "pdf" | "excel") => {
    if (!rabDoc) {
      toast.error("Belum ada material yang ditambahkan ke proyek ini untuk diekspor");
      return;
    }

    setExporting(format);
    try {
      const blob = await reportsApi.downloadSingleRab(rabDoc.id, format);
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      const safeProjectCode = (project?.code ?? "PROYEK").replace(/[^a-zA-Z0-9_-]/g, "_");
      link.download = `Anggaran_Material_${safeProjectCode}.${format === "pdf" ? "pdf" : "xlsx"}`;
      link.click();
      URL.revokeObjectURL(url);
      toast.success(`Anggaran material berhasil diekspor ke ${format.toUpperCase()}`);
    } catch (err) {
      toast.error(extractApiErrorMessage(err, `Gagal mengekspor anggaran (${format.toUpperCase()})`));
    } finally {
      setExporting(null);
    }
  };

  if (loading) return <LoadingState rows={5} />;
  if (error || !project) {
    return <ErrorState message={error ?? "Proyek kerja tidak ditemukan"} onRetry={fetchDetail} />;
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title={`${project.code} — ${project.name}`}
        description={`${project.location} • Divisi Pemohon: ${project.ownerName} • PIC: ${project.picName}`}
        actions={
          <Button variant="outline" size="sm" asChild>
            <Link to="/projects">
              <ArrowLeft className="h-4 w-4" />
              Kembali ke Daftar Proyek Kantor
            </Link>
          </Button>
        }
      />

      {/* Primary Material Budget Section */}
      <Card className="border-primary/20 shadow-sm">
        <CardHeader className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between border-b border-border/40 pb-4">
          <div>
            <div className="flex items-center gap-2">
              <Package className="h-5 w-5 text-primary" />
              <CardTitle className="text-lg font-semibold">
                Rincian Kebutuhan Barang, Fasilitas &amp; Jasa Kantor
              </CardTitle>
            </div>
            <CardDescription className="mt-1">
              Input barang, perlengkapan IT, fasilitas, atau jasa rekanan langsung dari katalog kantor.
              Harga satuan otomatis disinkronkan untuk mengetahui estimasi anggaran biaya proyek.
            </CardDescription>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={exporting !== null || projectItems.length === 0}
              onClick={() => void handleExport("excel")}
            >
              <FileSpreadsheet className="h-4 w-4 text-emerald-600" />
              <span>{exporting === "excel" ? "Mengekspor..." : "Ekspor Excel"}</span>
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={exporting !== null || projectItems.length === 0}
              onClick={() => void handleExport("pdf")}
            >
              <Download className="h-4 w-4 text-rose-600" />
              <span>{exporting === "pdf" ? "Mengekspor..." : "Unduh PDF"}</span>
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={() => {
                setAddModalOpen(true);
                setSelectedMaterialId(materials[0]?.id ?? "");
                setVolumeInput(1);
                setNotesInput("");
              }}
            >
              <Plus className="h-4 w-4" />
              Tambah Barang / Jasa
            </Button>
          </div>
        </CardHeader>

        <CardContent className="pt-6 space-y-6">
          {/* Quick Metrics Bar */}
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="rounded-xl border bg-primary/5 p-4 flex items-center justify-between">
              <div>
                <p className="text-xs font-medium text-muted-foreground">Total Estimasi Biaya</p>
                <p className="text-2xl font-bold text-primary mt-1">
                  {formatCurrency(grandTotalCost)}
                </p>
              </div>
              <div className="h-10 w-10 rounded-full bg-primary/10 flex items-center justify-center text-primary">
                <Coins className="h-5 w-5" />
              </div>
            </div>

            <div className="rounded-xl border bg-muted/30 p-4 flex items-center justify-between">
              <div>
                <p className="text-xs font-medium text-muted-foreground">Jenis Material Terdaftar</p>
                <p className="text-2xl font-bold mt-1">{projectItems.length} Material</p>
              </div>
              <div className="h-10 w-10 rounded-full bg-muted flex items-center justify-center text-foreground">
                <Package className="h-5 w-5" />
              </div>
            </div>

            <div className="rounded-xl border bg-muted/30 p-4 flex items-center justify-between">
              <div>
                <p className="text-xs font-medium text-muted-foreground">Total Akumulasi Volume</p>
                <p className="text-2xl font-bold mt-1">
                  {totalVolume.toLocaleString("id-ID")} Unit
                </p>
              </div>
              <div className="h-10 w-10 rounded-full bg-muted flex items-center justify-center text-foreground">
                <FileText className="h-5 w-5" />
              </div>
            </div>
          </div>

          {/* Project Materials Table */}
          {projectItems.length === 0 ? (
            <div className="rounded-2xl border border-dashed p-8 text-center bg-muted/10">
              <Package className="mx-auto h-12 w-12 text-muted-foreground/60" />
              <h3 className="mt-3 text-base font-semibold">
                Belum ada material yang ditambahkan ke proyek ini
              </h3>
              <p className="mx-auto mt-1.5 max-w-md text-sm text-muted-foreground">
                Klik tombol di bawah untuk memilih material dari katalog dan menentukan jumlah
                kebutuhan proyek. Total biaya akan dihitung otomatis.
              </p>
              <Button
                type="button"
                className="mt-4"
                onClick={() => {
                  setAddModalOpen(true);
                  setSelectedMaterialId(materials[0]?.id ?? "");
                  setVolumeInput(1);
                  setNotesInput("");
                }}
              >
                <Plus className="h-4 w-4" />
                Pilih Material dari Katalog
              </Button>
            </div>
          ) : (
            <div className="space-y-3">
              {/* Table search filter */}
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
                <div className="relative w-full sm:w-80">
                  <Search className="h-4 w-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" />
                  <Input
                    placeholder="Cari material atau kategori..."
                    value={tableSearch}
                    onChange={(e) => setTableSearch(e.target.value)}
                    className="pl-9 h-9 text-xs"
                  />
                </div>
                <div className="text-xs text-muted-foreground">
                  Menampilkan <strong>{filteredProjectItems.length}</strong> dari {projectItems.length} material
                </div>
              </div>

              <div className="overflow-x-auto rounded-xl border border-border/60">
                <table className="w-full text-left text-sm">
                  <thead className="bg-muted/50 text-xs font-semibold uppercase tracking-wider text-muted-foreground border-b border-border/60">
                    <tr>
                      <th className="py-3 px-4 w-12">No</th>
                      <th className="py-3 px-4">Nama Material</th>
                      <th className="py-3 px-4">Kategori</th>
                      <th className="py-3 px-4 text-center">Satuan</th>
                      <th className="py-3 px-4 text-right">Harga Satuan (Katalog)</th>
                      <th className="py-3 px-4 text-right">Kebutuhan (Volume)</th>
                      <th className="py-3 px-4 text-right">Subtotal Biaya</th>
                      <th className="py-3 px-4 text-center w-24">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/40 bg-background">
                    {filteredProjectItems.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="py-8 text-center text-xs text-muted-foreground">
                          Tidak ada material yang cocok dengan pencarian "{tableSearch}".
                        </td>
                      </tr>
                    ) : (
                      filteredProjectItems.map((item, index) => (
                        <tr key={item.id} className="hover:bg-muted/30 transition-colors">
                          <td className="py-3 px-4 text-muted-foreground text-xs">{index + 1}</td>
                          <td className="py-3 px-4 font-medium">
                            <div>
                              <span>{item.name}</span>
                            </div>
                          </td>
                          <td className="py-3 px-4 text-xs">
                            <Badge variant="outline">{item.sectionName}</Badge>
                          </td>
                          <td className="py-3 px-4 text-center text-xs font-mono">
                            {item.unitSnapshot}
                          </td>
                          <td className="py-3 px-4 text-right font-mono text-xs">
                            {formatCurrency(item.unitPriceSnapshot)}
                          </td>
                          <td className="py-3 px-4 text-right font-semibold">
                            {item.volume.toLocaleString("id-ID")}
                          </td>
                          <td className="py-3 px-4 text-right font-bold text-primary">
                            {formatCurrency(item.subtotal)}
                          </td>
                          <td className="py-3 px-4 text-center">
                            <div className="flex items-center justify-center gap-1">
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                aria-label={`Ubah kuantitas ${item.name}`}
                                onClick={() => openEditModal(item)}
                              >
                                <Pencil className="h-4 w-4 text-muted-foreground hover:text-foreground" />
                              </Button>
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                aria-label={`Hapus ${item.name}`}
                                onClick={() => setDeleteTarget(item)}
                              >
                                <Trash2 className="h-4 w-4 text-destructive" />
                              </Button>
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                  <tfoot className="border-t-2 border-border/80 bg-muted/30 font-bold">
                    <tr>
                      <td colSpan={6} className="py-3.5 px-4 text-right text-sm">
                        TOTAL ESTIMASI BIAYA MATERIAL PROYEK:
                      </td>
                      <td className="py-3.5 px-4 text-right text-base text-primary font-mono">
                        {formatCurrency(grandTotalCost)}
                      </td>
                      <td></td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Project Metadata & Documents Section */}
      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader className="flex flex-row items-center justify-between gap-4 border-b border-border/40 pb-4">
            <div>
              <CardTitle className="text-base">Informasi Proyek Kerja</CardTitle>
              <CardDescription>Jadwal pelaksanaan, penanggung jawab, dan status</CardDescription>
            </div>
            <Badge variant={PROJECT_STATUS_VARIANTS[project.status]}>
              {PROJECT_STATUS_LABELS[project.status]}
            </Badge>
          </CardHeader>
          <CardContent className="space-y-4 text-sm pt-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="flex items-start gap-2.5">
                <User className="h-4 w-4 text-muted-foreground mt-0.5" />
                <div>
                  <p className="text-xs text-muted-foreground">Pemilik Proyek</p>
                  <p className="font-medium">{project.ownerName}</p>
                </div>
              </div>
              <div className="flex items-start gap-2.5">
                <User className="h-4 w-4 text-muted-foreground mt-0.5" />
                <div>
                  <p className="text-xs text-muted-foreground">Penanggung Jawab (PIC)</p>
                  <p className="font-medium">{project.picName}</p>
                </div>
              </div>
              <div className="flex items-start gap-2.5">
                <MapPin className="h-4 w-4 text-muted-foreground mt-0.5" />
                <div>
                  <p className="text-xs text-muted-foreground">Lokasi Pekerjaan</p>
                  <p className="font-medium">{project.location}</p>
                </div>
              </div>
              <div className="flex items-start gap-2.5">
                <Calendar className="h-4 w-4 text-muted-foreground mt-0.5" />
                <div>
                  <p className="text-xs text-muted-foreground">Target Periode</p>
                  <p className="font-medium">
                    {project.startDate} s/d {project.targetEndDate}
                  </p>
                </div>
              </div>
            </div>

            <div>
              <p className="text-xs text-muted-foreground mb-1">Deskripsi Ruang Lingkup</p>
              <p className="rounded-lg border bg-muted/20 p-3 text-sm whitespace-pre-wrap">
                {project.description || "Tidak ada deskripsi tambahan."}
              </p>
            </div>

            <div className="flex items-center gap-3 pt-2">
              <span className="text-xs font-medium text-muted-foreground">Ubah Status Proyek:</span>
              <div className="w-52">
                <Select
                  value={project.status}
                  onChange={(e) => handleStatusChange(e.target.value as ProjectStatus)}
                >
                  {Object.entries(PROJECT_STATUS_LABELS).map(([key, label]) => (
                    <option key={key} value={key}>
                      {label}
                    </option>
                  ))}
                </Select>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Project Documentation */}
        <Card>
          <CardHeader className="border-b border-border/40 pb-4">
            <CardTitle className="text-base">Dokumentasi & Lampiran</CardTitle>
            <CardDescription>Foto lapangan dan berkas pendukung</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4 pt-4">
            <label className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed px-4 py-3 text-sm font-medium hover:bg-muted/40 transition-colors">
              <Upload className="h-4 w-4 text-primary" />
              <span>{uploading ? "Mengunggah..." : "Unggah Foto / Dokumen"}</span>
              <input
                type="file"
                className="hidden"
                disabled={uploading}
                onChange={(e) => void handleUploadDocument(e.target.files?.[0])}
              />
            </label>

            {project.documents.length === 0 ? (
              <p className="text-xs text-muted-foreground text-center py-4">
                Belum ada dokumentasi terunggah.
              </p>
            ) : (
              <div className="divide-y rounded-lg border">
                {project.documents.map((doc) => (
                  <div
                    key={doc.id}
                    className="flex items-center justify-between gap-2 p-2.5 text-xs"
                  >
                    <a
                      href={doc.url}
                      target="_blank"
                      rel="noreferrer"
                      className="flex items-center gap-2 truncate text-primary hover:underline"
                    >
                      <FileText className="h-4 w-4 shrink-0" />
                      <span className="truncate">{doc.originalName}</span>
                    </a>
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={`Hapus dokumen ${doc.originalName}`}
                      onClick={() => handleRemoveDocument(doc.id)}
                    >
                      <Trash2 className="h-3.5 w-3.5 text-destructive" />
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Modal: Tambah Barang / Jasa dari Katalog */}
      <Modal
        open={addModalOpen}
        onClose={() => setAddModalOpen(false)}
        title="Tambah Barang / Jasa dari Katalog Kantor"
        description="Pilih barang, perlengkapan IT, fasilitas, atau jasa rekanan. Harga satuan otomatis disinkronkan."
        maxWidthClassName="max-w-3xl"
        footer={
          <ModalFooter
            className="px-0 py-0 border-0 bg-transparent"
            hint={
              <>
                Tanda <span className="text-destructive font-semibold">*</span> menandakan kolom
                wajib diisi
              </>
            }
          >
            <Button
              type="button"
              variant="outline"
              onClick={() => setAddModalOpen(false)}
              disabled={savingItem}
            >
              Batal
            </Button>
            <Button
              type="submit"
              form="add-project-material-form"
              disabled={savingItem || !selectedMaterial}
            >
              {savingItem ? "Menyimpan..." : "Tambahkan ke Proyek"}
            </Button>
          </ModalFooter>
        }
      >
        <form id="add-project-material-form" onSubmit={handleAddMaterial} className="space-y-5">
          <SectionCard
            badge="A"
            title="Pilih Barang / Jasa Katalog"
            subtitle="Cari dan pilih item aktif dari master katalog kantor"
          >
            <div className="space-y-4">
              <FormField label="Pencarian Barang / Jasa" htmlFor="search-mat">
                <Input
                  id="search-mat"
                  placeholder="Ketik nama item atau kode barang/jasa..."
                  value={materialSearch}
                  onChange={(e) => setMaterialSearch(e.target.value)}
                />
              </FormField>

              <FormField
                label="Item Katalog Kantor"
                htmlFor="select-mat"
                required
                error={
                  materials.length === 0
                    ? "Belum ada barang/jasa pada katalog. Buka menu Katalog Material untuk menambahkan."
                    : undefined
                }
              >
                <Select
                  id="select-mat"
                  value={selectedMaterialId}
                  onChange={(e) => setSelectedMaterialId(e.target.value)}
                  required
                >
                  <option value="">Pilih Barang / Jasa dari Katalog Kantor</option>
                  {filteredMaterials.map((m) => {
                    const u = unitMap.get(m.unitId)?.symbol ?? "-";
                    return (
                      <option key={m.id} value={m.id}>
                        {m.code} — {m.name} ({formatCurrency(m.unitPrice)} / {u})
                      </option>
                    );
                  })}
                </Select>
              </FormField>

              {selectedMaterial && (
                <div className="rounded-xl border border-slate-200/80 dark:border-border/70 bg-slate-50/80 dark:bg-muted/25 p-3.5 space-y-2 text-xs">
                  <div className="flex items-center justify-between gap-4">
                    <span className="text-muted-foreground">Kategori:</span>
                    <span className="font-semibold text-right">{selectedCategoryName}</span>
                  </div>
                  <div className="flex items-center justify-between gap-4">
                    <span className="text-muted-foreground">Satuan:</span>
                    <span className="font-mono font-semibold">{selectedUnitSymbol}</span>
                  </div>
                  <div className="flex items-center justify-between gap-4">
                    <span className="text-muted-foreground">Harga Satuan Katalog:</span>
                    <span className="font-bold text-primary tabular-nums">
                      {formatCurrency(selectedMaterial.unitPrice)}
                    </span>
                  </div>
                  {selectedMaterial.specification && (
                    <div className="flex items-center justify-between gap-4">
                      <span className="text-muted-foreground">Spesifikasi:</span>
                      <span className="text-right">{selectedMaterial.specification}</span>
                    </div>
                  )}
                </div>
              )}
            </div>
          </SectionCard>

          <SectionCard
            badge="B"
            title="Volume Kebutuhan & Catatan"
            subtitle="Tentukan kuantitas item dan estimasi subtotal anggaran proyek"
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <FormField
                label={`Volume / Jumlah Kebutuhan (${selectedUnitSymbol || "Satuan"})`}
                htmlFor="mat-vol"
                required
              >
                <Input
                  id="mat-vol"
                  type="number"
                  step="any"
                  min="0.001"
                  placeholder="Mis. 50"
                  value={volumeInput}
                  onChange={(e) => setVolumeInput(e.target.value)}
                  required
                />
              </FormField>

              <FormField label="Catatan / Area Penempatan (Opsional)" htmlFor="mat-notes">
                <Input
                  id="mat-notes"
                  placeholder="Mis. Ruang Rapat Lantai 2"
                  value={notesInput}
                  onChange={(e) => setNotesInput(e.target.value)}
                />
              </FormField>
            </div>

            {selectedMaterial && (
              <div className="rounded-xl border border-blue-200/80 dark:border-blue-800/60 bg-blue-50/70 dark:bg-blue-950/40 p-3.5 flex items-center justify-between">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  Estimasi Subtotal Biaya:
                </span>
                <span className="text-base font-bold text-[#0f2b5c] dark:text-blue-300 font-mono tabular-nums">
                  {formatCurrency(estimatedSubtotal)}
                </span>
              </div>
            )}
          </SectionCard>
        </form>
      </Modal>

      {/* Modal: Edit Kuantitas Material */}
      <Modal
        open={Boolean(editTarget)}
        onClose={() => setEditTarget(null)}
        title="Ubah Kuantitas Barang / Jasa"
        description={editTarget?.name ?? ""}
        maxWidthClassName="max-w-md"
        footer={
          <ModalFooter className="px-0 py-0 border-0 bg-transparent">
            <Button
              type="button"
              variant="outline"
              onClick={() => setEditTarget(null)}
              disabled={savingEdit}
            >
              Batal
            </Button>
            <Button type="submit" form="edit-project-material-form" disabled={savingEdit}>
              {savingEdit ? "Menyimpan..." : "Simpan Perubahan"}
            </Button>
          </ModalFooter>
        }
      >
        <form id="edit-project-material-form" onSubmit={handleSaveEdit}>
          <SectionCard
            badge="A"
            title="Penyesuaian Volume"
            subtitle="Perbarui jumlah kebutuhan barang/jasa pada proyek"
          >
            <div className="space-y-4">
              <FormField
                label={`Volume Kebutuhan (${editTarget?.unitSnapshot ?? "Satuan"})`}
                htmlFor="edit-vol"
                required
              >
                <Input
                  id="edit-vol"
                  type="number"
                  step="any"
                  min="0.001"
                  value={editVolumeInput}
                  onChange={(e) => setEditVolumeInput(e.target.value)}
                  required
                />
              </FormField>

              {editTarget && (
                <div className="rounded-xl border border-slate-200/80 dark:border-border/70 bg-slate-50/80 dark:bg-muted/25 p-3.5 text-xs space-y-2">
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Harga Satuan:</span>
                    <span className="tabular-nums">{formatCurrency(editTarget.unitPriceSnapshot)}</span>
                  </div>
                  <div className="flex justify-between font-bold text-primary border-t border-border/50 pt-2">
                    <span>Subtotal Baru:</span>
                    <span className="tabular-nums">
                      {formatCurrency((Number(editVolumeInput) || 0) * editTarget.unitPriceSnapshot)}
                    </span>
                  </div>
                </div>
              )}
            </div>
          </SectionCard>
        </form>
      </Modal>

      {/* Confirm Delete Material */}
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
        loading={deletingItem}
        title="Hapus Material dari Proyek"
        description={`Apakah Anda yakin ingin menghapus material "${deleteTarget?.name ?? ""}" dari proyek ini?`}
        confirmLabel="Hapus Material"
      />
    </div>
  );
}

export default ProjectDetailPage;
