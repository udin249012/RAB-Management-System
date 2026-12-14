import { Fragment, useCallback, useDeferredValue, useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
  ArrowLeft,
  Calendar,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Coins,
  Database,
  Download,
  FileSpreadsheet,
  FileText,
  Layers,
  MapPin,
  Package,
  Pencil,
  Percent,
  Plus,
  Search,
  Trash2,
  Upload,
  User,
  Users,
  Wallet,
  Wrench,
} from "lucide-react";
import { toast } from "sonner";
import {
  MaterialCategoryGroup,
  RabItemMode,
  RabStatus,
  StorageProvider,
  type AhspAnalysis,
  type Material,
  type MaterialCategory,
  type PaginationMeta,
  type ProjectDetail,
  type ProjectStatus,
  type RabDetail,
  type RabItem,
  type RegionalPriceItemGroup,
  type Unit,
} from "@rab/shared-types";
import { ahspApi } from "@/services/api/ahspApi";
import { projectsApi } from "@/services/api/projectsApi";
import { filesApi } from "@/services/api/filesApi";
import { rabApi } from "@/services/api/rabApi";
import { catalogApi } from "@/services/api/catalogApi";
import { priceReferencesApi } from "@/services/api/priceReferencesApi";
import { reportsApi } from "@/services/api/reportsApi";
import { extractApiErrorMessage } from "@/services/api/axiosClient";
import { isFirebaseClientConfigured, uploadFileToFirebaseStorage } from "@/services/firebase";
import { formatCurrency } from "@/utils/formatters";
import { cn } from "@/lib/utils";
import { ErrorState } from "@/components/shared/ErrorState";
import { LoadingState } from "@/components/shared/LoadingState";
import { PageHeader } from "@/components/shared/PageHeader";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { FormField } from "@/components/shared/FormField";
import { SectionCard } from "@/components/shared/SectionCard";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Modal, ModalFooter } from "@/components/ui/modal";
import { Select } from "@/components/ui/select";
import { PROJECT_STATUS_LABELS, PROJECT_STATUS_VARIANTS } from "@/features/projects/labels";

const RAB_DIVISION_PRESETS = [
  "I. Pekerjaan Persiapan & Umum",
  "II. Pekerjaan Sipil & Struktur",
  "III. Material & Bahan Konstruksi",
  "IV. Mekanikal, Elektrikal & Jaringan IT",
  "V. Peralatan, Furnitur & Perlengkapan",
  "VI. Tenaga Kerja & Jasa Pemasangan",
  "VII. Sewa Alat & Operasional",
];

const BODETABEK_REF_REGIONS = [
  "Kota Bekasi",
  "Kota Depok",
  "Kab. Bogor",
  "Kota Tangerang",
  "Kota Tangerang Selatan",
  "Kab. Tangerang",
] as const;

function isOhUnitSymbol(unitSymbol: string): boolean {
  const u = unitSymbol.trim().toUpperCase();
  return u === "OH" || u === "HOK";
}

interface CatalogPickerOption {
  key: string;
  kind: "BARANG" | "JASA_AHSP" | "JASA_UPAH" | "ACUAN_RESMI";
  mode: RabItemMode;
  ahspId?: string;
  code: string;
  name: string;
  unitSymbol: string;
  unitPrice: number;
  categoryName: string;
  specification?: string;
}

interface SelectedCatalogDraft {
  key: string;
  kind: "BARANG" | "JASA_AHSP" | "JASA_UPAH" | "ACUAN_RESMI";
  mode: RabItemMode;
  ahspId?: string;
  code: string;
  name: string;
  unitSymbol: string;
  unitPrice: number;
  defaultDivision: string;
  volume: string;
  ohPeople?: string;
  ohDays?: string;
}

export function ProjectDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [project, setProject] = useState<ProjectDetail | null>(null);
  const [rabDoc, setRabDoc] = useState<RabDetail | null>(null);
  const [materials, setMaterials] = useState<Material[]>([]);
  const [ahspList, setAhspList] = useState<AhspAnalysis[]>([]);
  const [units, setUnits] = useState<Unit[]>([]);
  const [categories, setCategories] = useState<MaterialCategory[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [finalizing, setFinalizing] = useState(false);
  const [exporting, setExporting] = useState<"pdf" | "excel" | null>(null);

  // Modal: Add Multiple Barang, Jasa & Acuan Resmi
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [catalogPickerTab, setCatalogPickerTab] = useState<"barang" | "jasa" | "acuan">("barang");
  const [materialSearch, setMaterialSearch] = useState("");
  const [selectedCatalogItems, setSelectedCatalogItems] = useState<SelectedCatalogDraft[]>([]);
  const [addDivisionInput, setAddDivisionInput] = useState("");
  const [notesInput, setNotesInput] = useState("");
  const [savingItem, setSavingItem] = useState(false);

  // Live official reference search inside Project modal
  const [refSource, setRefSource] = useState<"dki" | "bodetabek">("dki");
  const [refDkiCategory, setRefDkiCategory] = useState<"MATERIAL" | "VENDOR" | "HSP" | "ALAT" | "UPAH">("MATERIAL");
  const [refRegion, setRefRegion] = useState<string>("Kota Bekasi");
  const [refGroup, setRefGroup] = useState<RegionalPriceItemGroup>("MATERIAL");
  const [refDebouncedSearch, setRefDebouncedSearch] = useState("");
  const [refPage, setRefPage] = useState(1);
  const [refOptions, setRefOptions] = useState<CatalogPickerOption[]>([]);
  const [refMeta, setRefMeta] = useState<PaginationMeta | undefined>();
  const [refLoading, setRefLoading] = useState(false);

  // Modal: Add Manual Cost / Custom Item
  const [manualModalOpen, setManualModalOpen] = useState(false);
  const [manualName, setManualName] = useState("");
  const [manualCategory, setManualCategory] = useState("VII. Sewa Alat & Operasional");
  const [manualUnit, setManualUnit] = useState("Paket");
  const [manualPrice, setManualPrice] = useState<string>("");
  const [manualVolume, setManualVolume] = useState<number | string>(1);
  const [savingManual, setSavingManual] = useState(false);

  // Modal: Edit Material Volume, Price & Division
  const [editTarget, setEditTarget] = useState<RabItem | null>(null);
  const [editDivisionInput, setEditDivisionInput] = useState("");
  const [editVolumeInput, setEditVolumeInput] = useState<number | string>(1);
  const [editPriceInput, setEditPriceInput] = useState<string>("");
  const [savingEdit, setSavingEdit] = useState(false);

  // Modal: Batch Rename Division
  const [renameDivisionTarget, setRenameDivisionTarget] = useState<string | null>(null);
  const [renameDivisionValue, setRenameDivisionValue] = useState("");
  const [savingDivisionRename, setSavingDivisionRename] = useState(false);

  // Modal: Quick PPN / Overhead / Profit settings
  const [taxModalOpen, setTaxModalOpen] = useState(false);
  const [taxPercentInput, setTaxPercentInput] = useState("11");
  const [overheadPercentInput, setOverheadPercentInput] = useState("0");
  const [profitPercentInput, setProfitPercentInput] = useState("0");
  const [savingTax, setSavingTax] = useState(false);

  // Modal: Delete confirmation
  const [deleteTarget, setDeleteTarget] = useState<RabItem | null>(null);
  const [deletingItem, setDeletingItem] = useState(false);

  // Table filter search (deferred to keep typing smooth at 60fps)
  const [tableSearch, setTableSearch] = useState("");
  const deferredTableSearch = useDeferredValue(tableSearch);
  const deferredMaterialSearch = useDeferredValue(materialSearch);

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
    if (!deferredTableSearch.trim()) return projectItems;
    const q = deferredTableSearch.toLowerCase();
    return projectItems.filter(
      (it) =>
        it.name.toLowerCase().includes(q) ||
        (it.sectionName && it.sectionName.toLowerCase().includes(q)),
    );
  }, [projectItems, deferredTableSearch]);

  const groupByDivision = useCallback((items: RabItem[]) => {
    const groups = new Map<string, { divisionName: string; items: RabItem[]; subtotal: number }>();
    for (const item of items) {
      const key = (item.sectionName || "Umum & Lainnya").trim() || "Umum & Lainnya";
      const existing = groups.get(key);
      if (existing) {
        existing.items.push(item);
        existing.subtotal += item.subtotal || 0;
      } else {
        groups.set(key, {
          divisionName: key,
          items: [item],
          subtotal: item.subtotal || 0,
        });
      }
    }
    return Array.from(groups.values());
  }, []);

  const divisionSummary = useMemo(
    () => groupByDivision(projectItems),
    [groupByDivision, projectItems],
  );

  const groupedFilteredItems = useMemo(
    () => groupByDivision(filteredProjectItems),
    [groupByDivision, filteredProjectItems],
  );

  const fetchDetail = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setError(null);
    try {
      const [projectDetail, rabListRes, matsRes, ahspRes, unitsRes, catsRes] = await Promise.all([
        projectsApi.getById(id),
        rabApi.list({ projectId: id, limit: 100 }),
        catalogApi.listMaterials({ limit: 100 }),
        ahspApi.list({ limit: 100, isActive: "true" }),
        catalogApi.listUnits(),
        catalogApi.listMaterialCategories(),
      ]);

      setProject(projectDetail);
      setMaterials(matsRes.items);
      setAhspList(ahspRes.items);
      setUnits(unitsRes);
      setCategories(catsRes);

      if (rabListRes.items.length > 0) {
        const activeDocs = rabListRes.items.filter(
          (r) => r.status !== RabStatus.ARCHIVED && r.status !== RabStatus.REVISION,
        );
        const finalDoc = activeDocs.find((r) => r.status === RabStatus.FINAL);
        const latestActive = [...activeDocs].sort((a, b) => b.version - a.version)[0];
        const primaryRab = finalDoc ?? latestActive ?? rabListRes.items[0];
        if (primaryRab && primaryRab.status !== RabStatus.ARCHIVED) {
          const fullRab = await rabApi.getById(primaryRab.id);
          setRabDoc(fullRab);
        } else {
          setRabDoc(null);
        }
      } else {
        setRabDoc(null);
      }
    } catch (err) {
      setError(extractApiErrorMessage(err, "Gagal memuat detail RAB"));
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
      toast.success("Status RAB diperbarui");
      await fetchDetail();
    } catch (err) {
      toast.error(extractApiErrorMessage(err, "Gagal mengubah status RAB"));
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
      toast.success("Lampiran dokumen berhasil diunggah");
      await fetchDetail();
    } catch (err) {
      toast.error(extractApiErrorMessage(err, "Gagal mengunggah lampiran dokumen"));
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
      toast.success("Lampiran dihapus dari RAB");
      await fetchDetail();
    } catch (err) {
      toast.error(extractApiErrorMessage(err, "Gagal menghapus dokumen"));
    }
  };

  const { barangCatalogOptions, jasaCatalogOptions } = useMemo(() => {
    const isServiceOrLabor = (m: Material, catObj: MaterialCategory | undefined, unitSym: string): boolean => {
      const code = m.code.trim().toUpperCase();
      const cat = (catObj?.name ?? "").toLowerCase();
      const unit = unitSym.trim().toUpperCase();
      return (
        catObj?.group === MaterialCategoryGroup.SERVICE ||
        code.startsWith("UPH-") ||
        code.startsWith("JASA-") ||
        code.startsWith("HSP-") ||
        unit === "OH" ||
        unit === "OJ" ||
        unit === "HOK" ||
        cat.includes("upah") ||
        cat.includes("tenaga") ||
        cat.includes("jasa") ||
        cat.includes("pekerja")
      );
    };

    const barang: CatalogPickerOption[] = [];
    const jasa: CatalogPickerOption[] = [];

    for (const a of ahspList) {
      jasa.push({
        key: `ahsp:${a.id}`,
        kind: "JASA_AHSP",
        mode: RabItemMode.AHSP,
        ahspId: a.id,
        code: a.code,
        name: a.name,
        unitSymbol: unitMap.get(a.unitId)?.symbol ?? "Unit",
        unitPrice: a.unitPriceTotal,
        categoryName: "VI. Tenaga Kerja & Jasa Pemasangan",
      });
    }

    for (const m of materials) {
      const unitSymbol = unitMap.get(m.unitId)?.symbol ?? "-";
      const catObj = categoryMap.get(m.categoryId);
      const categoryName = catObj?.name ?? "Material";
      const serviceItem = isServiceOrLabor(m, catObj, unitSymbol);
      const option: CatalogPickerOption = {
        key: `mat:${m.id}`,
        kind: serviceItem ? "JASA_UPAH" : "BARANG",
        mode: RabItemMode.MANUAL,
        code: m.code,
        name: m.name,
        unitSymbol,
        unitPrice: m.unitPrice,
        categoryName,
        specification: m.specification,
      };
      if (serviceItem) {
        jasa.push(option);
      } else {
        barang.push(option);
      }
    }

    return { barangCatalogOptions: barang, jasaCatalogOptions: jasa };
  }, [materials, ahspList, unitMap, categoryMap]);

  useEffect(() => {
    const trimmed = materialSearch.trim();
    const timer = window.setTimeout(() => {
      setRefDebouncedSearch((prev) => {
        if (prev !== trimmed) setRefPage(1);
        return trimmed;
      });
    }, 300);
    return () => window.clearTimeout(timer);
  }, [materialSearch]);

  useEffect(() => {
    if (!addModalOpen || catalogPickerTab !== "acuan") return;
    let active = true;
    setRefLoading(true);

    const run = async () => {
      try {
        if (refSource === "dki") {
          if (refDkiCategory === "HSP") {
            const res = await priceReferencesApi.listPublicHsp({
              search: refDebouncedSearch || undefined,
              page: refPage,
              limit: 8,
            });
            if (!active) return;
            setRefOptions(
              res.items.map((item) => ({
                key: `ref-hsp:${item.id}`,
                kind: "ACUAN_RESMI",
                mode: RabItemMode.MANUAL,
                code: `HSP-${item.id}`,
                name: item.name,
                unitSymbol: item.unit,
                unitPrice: item.totalPrice,
                categoryName: `Jasa / HSP DKI • ${item.categoryName}`,
              })),
            );
            setRefMeta(res.meta);
          } else if (refDkiCategory === "VENDOR") {
            const res = await priceReferencesApi.listPublicCatalog({
              sourceMode: "vendor",
              search: refDebouncedSearch || undefined,
              page: refPage,
              limit: 8,
            });
            if (!active) return;
            setRefOptions(
              res.items.map((item) => ({
                key: `ref-vnd:${item.id}`,
                kind: "ACUAN_RESMI",
                mode: RabItemMode.MANUAL,
                code: `VND-${item.id}`,
                name: item.name,
                unitSymbol: item.unit,
                unitPrice: item.unitPrice,
                categoryName: item.subCategory || "Katalog Vendor DKI",
              })),
            );
            setRefMeta(res.meta);
          } else {
            const kategoriMaterialId: 1 | 2 | 3 =
              refDkiCategory === "ALAT" ? 1 : refDkiCategory === "UPAH" ? 3 : 2;
            const prefix =
              refDkiCategory === "ALAT" ? "ALT" : refDkiCategory === "UPAH" ? "UPH" : "BJ";
            const res = await priceReferencesApi.listPublicCatalog({
              sourceMode: "survey",
              kategoriMaterialId,
              search: refDebouncedSearch || undefined,
              page: refPage,
              limit: 8,
            });
            if (!active) return;
            setRefOptions(
              res.items.map((item) => ({
                key: `ref-${prefix}:${item.id}`,
                kind: "ACUAN_RESMI",
                mode: RabItemMode.MANUAL,
                code: `${prefix}-${item.id}`,
                name: item.name,
                unitSymbol: item.unit,
                unitPrice: item.unitPrice,
                categoryName:
                  refDkiCategory === "UPAH"
                    ? "Upah & Tenaga Kerja (DKI)"
                    : refDkiCategory === "ALAT"
                      ? "Peralatan (DKI)"
                      : item.subCategory || "Material DKI 2026",
              })),
            );
            setRefMeta(res.meta);
          }
        } else {
          const res = await priceReferencesApi.listPublicRegionalPrices({
            regionName: refRegion,
            itemGroup: refGroup,
            search: refDebouncedSearch || undefined,
            page: refPage,
            limit: 8,
          });
          if (!active) return;
          setRefOptions(
            res.items.map((item) => ({
              key: `ref-reg:${item.id}`,
              kind: "ACUAN_RESMI",
              mode: RabItemMode.MANUAL,
              code: item.code,
              name: item.name,
              unitSymbol: item.unitSymbol,
              unitPrice: item.unitPrice,
              categoryName: `${item.regionName} • ${item.itemGroup}`,
            })),
          );
          setRefMeta(res.meta);
        }
      } catch {
        if (!active) return;
        setRefOptions([]);
        setRefMeta({ page: 1, limit: 8, total: 0, totalPages: 1 });
      } finally {
        if (active) setRefLoading(false);
      }
    };

    void run();
    return () => {
      active = false;
    };
  }, [addModalOpen, catalogPickerTab, refSource, refDkiCategory, refRegion, refGroup, refDebouncedSearch, refPage]);

  const activeCatalogOptions = useMemo(() => {
    if (catalogPickerTab === "acuan") return refOptions;
    const source = catalogPickerTab === "barang" ? barangCatalogOptions : jasaCatalogOptions;
    if (!deferredMaterialSearch.trim()) return source;
    const q = deferredMaterialSearch.toLowerCase();
    return source.filter(
      (opt) =>
        opt.name.toLowerCase().includes(q) ||
        opt.code.toLowerCase().includes(q) ||
        opt.categoryName.toLowerCase().includes(q) ||
        (opt.specification && opt.specification.toLowerCase().includes(q)),
    );
  }, [catalogPickerTab, refOptions, barangCatalogOptions, jasaCatalogOptions, deferredMaterialSearch]);

  const selectedKeySet = useMemo(
    () => new Set(selectedCatalogItems.map((it) => it.key)),
    [selectedCatalogItems],
  );

  const toggleCatalogOption = (opt: CatalogPickerOption) => {
    setSelectedCatalogItems((prev) => {
      if (prev.some((it) => it.key === opt.key)) {
        return prev.filter((it) => it.key !== opt.key);
      }
      return [
        ...prev,
        {
          key: opt.key,
          kind: opt.kind,
          mode: opt.mode,
          ahspId: opt.ahspId,
          code: opt.code,
          name: opt.name,
          unitSymbol: opt.unitSymbol,
          unitPrice: opt.unitPrice,
          defaultDivision: opt.categoryName,
          volume: "1",
        },
      ];
    });
  };

  const updateSelectedCatalogVolume = (key: string, volume: string) => {
    setSelectedCatalogItems((prev) =>
      prev.map((it) =>
        it.key === key ? { ...it, volume, ohPeople: undefined, ohDays: undefined } : it,
      ),
    );
  };

  const updateSelectedCatalogOh = (key: string, patch: { ohPeople?: string; ohDays?: string }) => {
    setSelectedCatalogItems((prev) =>
      prev.map((it) => {
        if (it.key !== key) return it;
        const next = { ...it, ...patch };
        const people = Number(next.ohPeople) || 0;
        const days = Number(next.ohDays) || 0;
        if (people > 0 && days > 0) {
          next.volume = String(people * days);
        }
        return next;
      }),
    );
  };

  const removeSelectedCatalogItem = (key: string) => {
    setSelectedCatalogItems((prev) => prev.filter((it) => it.key !== key));
  };

  const estimatedBatchSubtotal = useMemo(
    () =>
      selectedCatalogItems.reduce(
        (sum, it) => sum + (Number(it.volume) || 0) * it.unitPrice,
        0,
      ),
    [selectedCatalogItems],
  );

  // Persist items seamlessly and keep Dashboard budget active (Final)
  const persistProjectItems = async (
    nextItems: Array<{
      sectionName: string;
      order: number;
      mode: RabItemMode;
      workItemId?: string;
      ahspId?: string;
      name: string;
      volume: number;
      unitSnapshot: string;
      unitPriceSnapshot: number;
    }>,
  ) => {
    if (!project) return;

    if (nextItems.length === 0) {
      if (!rabDoc) return;
      if (rabDoc.status === RabStatus.FINAL) {
        await rabApi.changeStatus(rabDoc.id, { status: RabStatus.ARCHIVED });
      } else {
        await rabApi.remove(rabDoc.id);
      }
      setRabDoc(null);
      return;
    }

    if (
      !rabDoc ||
      rabDoc.status === RabStatus.ARCHIVED ||
      rabDoc.status === RabStatus.REVISION
    ) {
      const created = await rabApi.create({
        projectId: project.id,
        title: `Anggaran Proyek — ${project.name}`,
        documentDate: new Date().toISOString().slice(0, 10),
        items: nextItems,
        overheadPercent: 0,
        profitPercent: 0,
        taxPercent: 0,
        additionalCosts: [],
      });
      const finalized = await rabApi.finalize(created.id);
      setRabDoc(finalized);
      return;
    }

    if (rabDoc.status === RabStatus.FINAL) {
      const revision = await rabApi.createRevision(rabDoc.id);
      await rabApi.update(revision.id, { items: nextItems });
      const finalized = await rabApi.finalize(revision.id);
      setRabDoc(finalized);
      return;
    }

    await rabApi.update(rabDoc.id, { items: nextItems });
    const finalized = await rabApi.finalize(rabDoc.id);
    setRabDoc(finalized);
  };

  const toEditableItems = (items: RabItem[]) =>
    items.map((it, idx) => ({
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

  // Activate legacy draft RAB immediately to Dashboard
  const handleFinalizeExisting = async (): Promise<RabDetail | null> => {
    if (!rabDoc) return null;
    if (rabDoc.status === RabStatus.FINAL) return rabDoc;
    setFinalizing(true);
    try {
      const finalized = await rabApi.finalize(rabDoc.id);
      setRabDoc(finalized);
      toast.success("Anggaran proyek diaktifkan dan otomatis tampil di Dashboard");
      return finalized;
    } catch (err) {
      toast.error(extractApiErrorMessage(err, "Gagal mengaktifkan anggaran proyek"));
      return null;
    } finally {
      setFinalizing(false);
    }
  };

  // Add one or more selected Barang / Jasa items to project RAB
  const handleAddMaterial = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!project || selectedCatalogItems.length === 0) {
      toast.error("Pilih minimal satu barang atau jasa dari katalog");
      return;
    }

    for (const item of selectedCatalogItems) {
      const vol = Number(item.volume);
      if (!vol || vol <= 0) {
        toast.error(`Volume untuk "${item.name}" harus lebih dari 0`);
        return;
      }
    }

    setSavingItem(true);
    try {
      const existingItems = toEditableItems(rabDoc?.items ?? []);
      const noteSuffix = notesInput.trim() ? ` (${notesInput.trim()})` : "";
      const newRows = selectedCatalogItems.map((item, idx) => ({
        sectionName: addDivisionInput.trim() || item.defaultDivision,
        order: existingItems.length + idx + 1,
        mode: item.mode,
        ...(item.mode === RabItemMode.AHSP && item.ahspId ? { ahspId: item.ahspId } : {}),
        name: `${item.name}${noteSuffix}`,
        volume: Number(item.volume),
        unitSnapshot: item.unitSymbol,
        unitPriceSnapshot: item.unitPrice,
      }));

      await persistProjectItems([...existingItems, ...newRows]);

      toast.success(
        `${selectedCatalogItems.length} item ditambahkan & total anggaran diperbarui`,
      );
      setAddModalOpen(false);
      setSelectedCatalogItems([]);
      setMaterialSearch("");
      setAddDivisionInput("");
      setNotesInput("");
    } catch (err) {
      toast.error(extractApiErrorMessage(err, "Gagal menambahkan item ke RAB"));
    } finally {
      setSavingItem(false);
    }
  };

  // Add manual custom cost item directly (without catalog)
  const handleAddManualCost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!project) return;

    const cleanName = manualName.trim();
    const vol = Number(manualVolume);
    const price = Number(manualPrice);
    if (!cleanName) {
      toast.error("Nama kebutuhan atau biaya wajib diisi");
      return;
    }
    if (!vol || vol <= 0) {
      toast.error("Kuantitas harus lebih dari 0");
      return;
    }
    if (!Number.isFinite(price) || price <= 0) {
      toast.error("Harga satuan (IDR) harus lebih dari Rp 0");
      return;
    }

    setSavingManual(true);
    try {
      const existingItems = toEditableItems(rabDoc?.items ?? []);
      await persistProjectItems([
        ...existingItems,
        {
          sectionName: manualCategory.trim() || "Operasional & Lainnya",
          order: existingItems.length + 1,
          mode: RabItemMode.MANUAL,
          name: cleanName,
          volume: vol,
          unitSnapshot: manualUnit.trim() || "Paket",
          unitPriceSnapshot: price,
        },
      ]);

      toast.success(`"${cleanName}" berhasil ditambahkan ke rincian harga`);
      setManualModalOpen(false);
      setManualName("");
      setManualPrice("");
      setManualVolume(1);
    } catch (err) {
      toast.error(extractApiErrorMessage(err, "Gagal menambahkan biaya manual"));
    } finally {
      setSavingManual(false);
    }
  };

  // Open Edit Volume / Price / Division Modal
  const openEditModal = (item: RabItem) => {
    setEditTarget(item);
    setEditDivisionInput(item.sectionName || "Umum & Lainnya");
    setEditVolumeInput(item.volume);
    setEditPriceInput(String(item.unitPriceSnapshot));
  };

  // Save Edited Volume, Price & Division
  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rabDoc || !editTarget) return;

    const vol = Number(editVolumeInput);
    const price = Number(editPriceInput);
    if (!vol || vol <= 0) {
      toast.error("Volume kebutuhan harus lebih dari 0");
      return;
    }
    if (!Number.isFinite(price) || price <= 0) {
      toast.error("Harga satuan harus lebih dari Rp 0");
      return;
    }

    setSavingEdit(true);
    try {
      const updatedItems = rabDoc.items.map((it, idx) => ({
        sectionName:
          it.id === editTarget.id ? editDivisionInput.trim() || it.sectionName : it.sectionName,
        order: idx + 1,
        mode: it.mode,
        workItemId: it.workItemId,
        ahspId: it.ahspId,
        name: it.name,
        volume: it.id === editTarget.id ? vol : it.volume,
        unitSnapshot: it.unitSnapshot,
        unitPriceSnapshot:
          it.id === editTarget.id && it.mode === RabItemMode.MANUAL ? price : it.unitPriceSnapshot,
      }));

      await persistProjectItems(updatedItems);
      toast.success("Item anggaran diperbarui & total harga disinkronkan");
      setEditTarget(null);
    } catch (err) {
      toast.error(extractApiErrorMessage(err, "Gagal memperbarui item anggaran"));
    } finally {
      setSavingEdit(false);
    }
  };

  // Batch rename all items in a division
  const handleRenameDivision = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rabDoc || !renameDivisionTarget) return;
    const nextName = renameDivisionValue.trim();
    if (!nextName) {
      toast.error("Nama divisi baru wajib diisi");
      return;
    }
    if (nextName === renameDivisionTarget) {
      setRenameDivisionTarget(null);
      return;
    }

    setSavingDivisionRename(true);
    try {
      const updatedItems = rabDoc.items.map((it, idx) => {
        const currentDiv = (it.sectionName || "Umum & Lainnya").trim() || "Umum & Lainnya";
        return {
          sectionName: currentDiv === renameDivisionTarget ? nextName : it.sectionName,
          order: idx + 1,
          mode: it.mode,
          workItemId: it.workItemId,
          ahspId: it.ahspId,
          name: it.name,
          volume: it.volume,
          unitSnapshot: it.unitSnapshot,
          unitPriceSnapshot: it.unitPriceSnapshot,
        };
      });

      await persistProjectItems(updatedItems);
      toast.success(`Nama divisi diperbarui menjadi "${nextName}"`);
      setRenameDivisionTarget(null);
      setRenameDivisionValue("");
    } catch (err) {
      toast.error(extractApiErrorMessage(err, "Gagal mengubah nama divisi"));
    } finally {
      setSavingDivisionRename(false);
    }
  };

  const handleSaveTaxSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rabDoc) return;
    const taxPercent = Math.max(0, Number(taxPercentInput) || 0);
    const overheadPercent = Math.max(0, Number(overheadPercentInput) || 0);
    const profitPercent = Math.max(0, Number(profitPercentInput) || 0);

    setSavingTax(true);
    try {
      const payload = {
        taxPercent,
        overheadPercent,
        profitPercent,
      };
      if (rabDoc.status === RabStatus.FINAL) {
        const revision = await rabApi.createRevision(rabDoc.id);
        await rabApi.update(revision.id, payload);
        const finalized = await rabApi.finalize(revision.id);
        setRabDoc(finalized);
      } else {
        await rabApi.update(rabDoc.id, payload);
        const finalized = await rabApi.finalize(rabDoc.id);
        setRabDoc(finalized);
      }
      toast.success(`Pengaturan PPN (${taxPercent}%) & biaya diperbarui`);
      setTaxModalOpen(false);
    } catch (err) {
      toast.error(extractApiErrorMessage(err, "Gagal memperbarui PPN & parameter biaya"));
    } finally {
      setSavingTax(false);
    }
  };

  // Delete Material from Project
  const handleConfirmDelete = async () => {
    if (!rabDoc || !deleteTarget) return;

    setDeletingItem(true);
    try {
      const remainingItems = toEditableItems(rabDoc.items.filter((it) => it.id !== deleteTarget.id));
      await persistProjectItems(remainingItems);
      toast.success("Item dihapus dari RAB");
      setDeleteTarget(null);
    } catch (err) {
      toast.error(extractApiErrorMessage(err, "Gagal menghapus item"));
    } finally {
      setDeletingItem(false);
    }
  };

  // Export report as PDF or Excel
  const handleExport = async (format: "pdf" | "excel") => {
    if (!rabDoc) {
      toast.error("Belum ada item yang ditambahkan ke RAB ini untuk diekspor");
      return;
    }

    setExporting(format);
    try {
      const blob = await reportsApi.downloadSingleRab(rabDoc.id, format);
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      const safeProjectCode = (project?.code ?? "RAB").replace(/[^a-zA-Z0-9_-]/g, "_");
      link.download = `RAB_${safeProjectCode}.${format === "pdf" ? "pdf" : "xlsx"}`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      toast.success(`RAB berhasil diekspor ke ${format.toUpperCase()}`);
    } catch (err) {
      toast.error(extractApiErrorMessage(err, `Gagal mengekspor anggaran (${format.toUpperCase()})`));
    } finally {
      setExporting(null);
    }
  };

  if (loading) return <LoadingState rows={5} />;
  if (error || !project) {
    return <ErrorState message={error ?? "Data RAB tidak ditemukan"} onRetry={fetchDetail} />;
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
              Kembali ke Daftar RAB Kantor
            </Link>
          </Button>
        }
      />

      {/* Primary Material Budget Section */}
      <Card className="border-slate-200/85 dark:border-border/80 shadow-xs">
        <CardHeader className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between border-b border-border/50 pb-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2.5">
              <Package className="h-5 w-5 text-primary" />
              <CardTitle className="text-lg font-semibold">
                Rincian Kebutuhan Barang &amp; Estimasi RAB
              </CardTitle>
              {rabDoc && (
                <StatusBadge
                  variant={rabDoc.status === RabStatus.FINAL ? "default" : "accent"}
                  dot
                >
                  {rabDoc.status === RabStatus.FINAL
                    ? "Aktif di Dashboard"
                    : "Draft (Belum Masuk Dashboard)"}
                </StatusBadge>
              )}
            </div>
            <CardDescription>
              Tambahkan barang/jasa dari katalog atau input biaya manual secara langsung. Total
              estimasi RAB otomatis terhitung di Dashboard.
            </CardDescription>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {rabDoc && rabDoc.status !== RabStatus.FINAL && rabDoc.items.length > 0 && (
              <Button
                type="button"
                size="sm"
                variant="secondary"
                disabled={finalizing}
                onClick={() => void handleFinalizeExisting()}
              >
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                <span>{finalizing ? "Mengaktifkan..." : "Aktifkan ke Dashboard"}</span>
              </Button>
            )}
            {rabDoc && projectItems.length > 0 && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  setTaxPercentInput(String(rabDoc.taxPercent ?? 0));
                  setOverheadPercentInput(String(rabDoc.overheadPercent ?? 0));
                  setProfitPercentInput(String(rabDoc.profitPercent ?? 0));
                  setTaxModalOpen(true);
                }}
              >
                <Percent className="h-4 w-4 text-primary" />
                <span>PPN ({rabDoc.taxPercent ?? 0}%)</span>
              </Button>
            )}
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
              variant="outline"
              size="sm"
              onClick={() => {
                setManualName("");
                setManualPrice("");
                setManualVolume(1);
                setManualModalOpen(true);
              }}
            >
              <Wallet className="h-4 w-4 text-primary" />
              <span>Input Biaya Manual</span>
            </Button>
              <Button
              type="button"
              size="sm"
              onClick={() => {
                setAddModalOpen(true);
                setCatalogPickerTab("barang");
                setMaterialSearch("");
                setSelectedCatalogItems([]);
                setAddDivisionInput("");
                setNotesInput("");
              }}
            >
              <Plus className="h-4 w-4" />
              Tambah dari Katalog
            </Button>
          </div>
        </CardHeader>

        <CardContent className="pt-6 space-y-6">
          {/* Quick Metrics Bar */}
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="rounded-xl border border-blue-200/80 dark:border-blue-800/60 bg-blue-50/70 dark:bg-blue-950/35 p-4 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs font-medium text-muted-foreground">Estimasi RAB</p>
                <p className="text-2xl font-bold text-primary mt-1 tabular-nums truncate">
                  {formatCurrency(grandTotalCost)}
                </p>
              </div>
              <div className="h-10 w-10 shrink-0 rounded-xl bg-primary/10 flex items-center justify-center text-primary">
                <Coins className="h-5 w-5" />
              </div>
            </div>

            <div className="rounded-xl border border-slate-200/85 dark:border-border/70 bg-slate-50/70 dark:bg-muted/25 p-4 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs font-medium text-muted-foreground">Jenis Item Terdaftar</p>
                <p className="text-2xl font-bold mt-1 tabular-nums">{projectItems.length} Item</p>
              </div>
              <div className="h-10 w-10 shrink-0 rounded-xl bg-muted flex items-center justify-center text-foreground">
                <Package className="h-5 w-5" />
              </div>
            </div>

            <div className="rounded-xl border border-slate-200/85 dark:border-border/70 bg-slate-50/70 dark:bg-muted/25 p-4 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs font-medium text-muted-foreground">Total Akumulasi Volume</p>
                <p className="text-2xl font-bold mt-1 tabular-nums">
                  {totalVolume.toLocaleString("id-ID")} Unit
                </p>
              </div>
              <div className="h-10 w-10 shrink-0 rounded-xl bg-muted flex items-center justify-center text-foreground">
                <FileText className="h-5 w-5" />
              </div>
            </div>
          </div>

          {/* Project Materials Table */}
          {projectItems.length === 0 ? (
            <div className="rounded-2xl border border-dashed p-8 text-center bg-muted/10">
              <Package className="mx-auto h-12 w-12 text-muted-foreground/60" />
              <h3 className="mt-3 text-base font-semibold">
                Belum ada kebutuhan barang atau biaya pada RAB ini
              </h3>
              <p className="mx-auto mt-1.5 max-w-md text-sm text-muted-foreground">
                Pilih item langsung dari katalog atau input nominal biaya manual. Total estimasi RAB
                otomatis terhitung ke Dashboard.
              </p>
              <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setManualName("");
                    setManualPrice("");
                    setManualVolume(1);
                    setManualModalOpen(true);
                  }}
                >
                  <Wallet className="h-4 w-4 text-primary" />
                  Input Biaya Manual
                </Button>
                <Button
                  type="button"
                  onClick={() => {
                    setAddModalOpen(true);
                    setCatalogPickerTab("barang");
                    setMaterialSearch("");
                    setSelectedCatalogItems([]);
                    setAddDivisionInput("");
                    setNotesInput("");
                  }}
                >
                  <Plus className="h-4 w-4" />
                  Pilih Barang / Jasa dari Katalog
                </Button>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              {/* Table search filter */}
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
                <div className="relative w-full sm:w-80">
                  <Search className="h-4 w-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" />
                  <Input
                    placeholder="Cari nama barang atau kategori..."
                    value={tableSearch}
                    onChange={(e) => setTableSearch(e.target.value)}
                    className="pl-9 h-9 text-xs"
                  />
                </div>
                <div className="text-xs text-muted-foreground">
                  Menampilkan <strong>{filteredProjectItems.length}</strong> dari {projectItems.length} item
                </div>
              </div>

              <div className="overflow-x-auto rounded-xl border border-border/60">
                <table className="w-full text-left text-sm">
                  <thead className="bg-muted/50 text-xs font-semibold uppercase tracking-wider text-muted-foreground border-b border-border/60">
                    <tr>
                      <th className="py-3 px-4 w-12">No</th>
                      <th className="py-3 px-4">Nama Barang / Kebutuhan</th>
                      <th className="py-3 px-4">Kategori</th>
                      <th className="py-3 px-4 text-center">Satuan</th>
                      <th className="py-3 px-4 text-right">Harga Satuan</th>
                      <th className="py-3 px-4 text-right">Kebutuhan (Volume)</th>
                      <th className="py-3 px-4 text-right">Subtotal Biaya</th>
                      <th className="py-3 px-4 text-center w-24">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/40 bg-background">
                    {groupedFilteredItems.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="py-8 text-center text-xs text-muted-foreground">
                          Tidak ada item yang cocok dengan pencarian "{tableSearch}".
                        </td>
                      </tr>
                    ) : (
                      groupedFilteredItems.map((group, groupIdx) => (
                        <Fragment key={group.divisionName}>
                          <tr className="bg-blue-50/75 dark:bg-blue-950/35 border-y border-blue-200/70 dark:border-blue-900/60">
                            <td colSpan={6} className="py-2.5 px-4">
                              <div className="flex flex-wrap items-center gap-2">
                                <Layers className="h-3.5 w-3.5 text-primary" />
                                <span className="text-xs font-bold uppercase tracking-wide text-[#0f2b5c] dark:text-blue-200">
                                  Divisi {groupIdx + 1}: {group.divisionName}
                                </span>
                                <Badge variant="outline" className="text-[10px] bg-white/80 dark:bg-background/60">
                                  {group.items.length} item
                                </Badge>
                                <Button
                                  type="button"
                                  size="icon"
                                  variant="ghost"
                                  className="h-6 w-6 text-[#0f2b5c]/80 hover:text-primary dark:text-blue-200"
                                  aria-label={`Ubah nama Divisi ${groupIdx + 1}: ${group.divisionName}`}
                                  title="Ubah nama divisi"
                                  onClick={() => {
                                    setRenameDivisionTarget(group.divisionName);
                                    setRenameDivisionValue(group.divisionName);
                                  }}
                                >
                                  <Pencil className="h-3 w-3" />
                                </Button>
                              </div>
                            </td>
                            <td className="py-2.5 px-4 text-right font-mono text-xs font-bold text-[#0f2b5c] dark:text-blue-200 whitespace-nowrap">
                              {formatCurrency(group.subtotal)}
                            </td>
                            <td className="py-2 px-3 text-center whitespace-nowrap">
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                className="h-7 px-2 text-[11px] bg-white/90 dark:bg-background hover:bg-primary hover:text-primary-foreground border-blue-200/90 dark:border-blue-800"
                                aria-label={`Tambah item ke Divisi ${groupIdx + 1}: ${group.divisionName}`}
                                onClick={() => {
                                  setAddModalOpen(true);
                                  setCatalogPickerTab("barang");
                                  setMaterialSearch("");
                                  setSelectedCatalogItems([]);
                                  setAddDivisionInput(group.divisionName);
                                  setNotesInput("");
                                }}
                              >
                                <Plus className="h-3 w-3" />
                                <span>Tambah</span>
                              </Button>
                            </td>
                          </tr>
                          {group.items.map((item, idx) => (
                            <tr key={item.id} className="hover:bg-muted/30 transition-colors">
                              <td className="py-3 px-4 text-muted-foreground text-xs">{idx + 1}</td>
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
                          ))}
                          <tr className="bg-slate-50/90 dark:bg-muted/20">
                            <td
                              colSpan={6}
                              className="py-2 px-4 text-right text-xs font-semibold text-muted-foreground"
                            >
                              Subtotal {group.divisionName}:
                            </td>
                            <td className="py-2 px-4 text-right text-xs font-bold font-mono text-primary">
                              {formatCurrency(group.subtotal)}
                            </td>
                            <td />
                          </tr>
                        </Fragment>
                      ))
                    )}
                  </tbody>
                  <tfoot className="border-t-2 border-border/80 bg-muted/30">
                    {rabDoc &&
                      ((rabDoc.taxAmount ?? 0) > 0 ||
                        (rabDoc.overheadAmount ?? 0) > 0 ||
                        (rabDoc.profitAmount ?? 0) > 0) && (
                        <>
                          <tr className="text-xs text-muted-foreground">
                            <td colSpan={6} className="py-2 px-4 text-right font-medium">
                              Subtotal Pekerjaan:
                            </td>
                            <td className="py-2 px-4 text-right font-mono font-semibold text-foreground">
                              {formatCurrency(rabDoc.subtotal)}
                            </td>
                            <td />
                          </tr>
                          {(rabDoc.overheadAmount ?? 0) > 0 && (
                            <tr className="text-xs text-muted-foreground">
                              <td colSpan={6} className="py-1.5 px-4 text-right">
                                Overhead ({rabDoc.overheadPercent}%):
                              </td>
                              <td className="py-1.5 px-4 text-right font-mono">
                                {formatCurrency(rabDoc.overheadAmount)}
                              </td>
                              <td />
                            </tr>
                          )}
                          {(rabDoc.profitAmount ?? 0) > 0 && (
                            <tr className="text-xs text-muted-foreground">
                              <td colSpan={6} className="py-1.5 px-4 text-right">
                                Profit ({rabDoc.profitPercent}%):
                              </td>
                              <td className="py-1.5 px-4 text-right font-mono">
                                {formatCurrency(rabDoc.profitAmount)}
                              </td>
                              <td />
                            </tr>
                          )}
                          {(rabDoc.taxAmount ?? 0) > 0 && (
                            <tr className="text-xs text-muted-foreground">
                              <td colSpan={6} className="py-1.5 px-4 text-right">
                                PPN ({rabDoc.taxPercent}%):
                              </td>
                              <td className="py-1.5 px-4 text-right font-mono">
                                {formatCurrency(rabDoc.taxAmount)}
                              </td>
                              <td />
                            </tr>
                          )}
                        </>
                      )}
                    <tr className="font-bold border-t border-border/60">
                      <td colSpan={6} className="py-3.5 px-4 text-right text-sm">
                        {rabDoc && (rabDoc.taxPercent ?? 0) > 0
                          ? `TOTAL ESTIMASI RAB (TERMASUK PPN ${rabDoc.taxPercent}%):`
                          : "TOTAL ESTIMASI RAB:"}
                      </td>
                      <td className="py-3.5 px-4 text-right text-base text-primary font-mono">
                        {formatCurrency(grandTotalCost)}
                      </td>
                      <td></td>
                    </tr>
                  </tfoot>
                </table>
              </div>

              {/* Division Breakdown Summary */}
              {divisionSummary.length > 0 && (
                <div className="rounded-xl border border-slate-200/85 dark:border-border/70 bg-slate-50/70 dark:bg-muted/20 p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                      Rekapitulasi Anggaran per Divisi / Kelompok
                    </h4>
                    <span className="text-xs text-muted-foreground">
                      {divisionSummary.length} kelompok
                    </span>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {divisionSummary.map((div) => {
                      const pct = grandTotalCost > 0 ? (div.subtotal / grandTotalCost) * 100 : 0;
                      return (
                        <div
                          key={div.divisionName}
                          className="rounded-lg border bg-background p-3 space-y-1.5"
                        >
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <span className="font-semibold truncate" title={div.divisionName}>
                              {div.divisionName}
                            </span>
                            <span className="font-mono text-muted-foreground shrink-0">
                              {pct.toFixed(1)}%
                            </span>
                          </div>
                          <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-muted overflow-hidden">
                            <div
                              className="h-full rounded-full bg-primary transition-all"
                              style={{ width: `${Math.min(100, Math.max(2, pct))}%` }}
                            />
                          </div>
                          <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                            <span>{div.items.length} item</span>
                            <span className="font-mono font-semibold text-foreground">
                              {formatCurrency(div.subtotal)}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Project Metadata & Documents Section */}
      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader className="flex flex-row items-center justify-between gap-4 border-b border-border/40 pb-4">
            <div>
              <CardTitle className="text-base">Informasi RAB</CardTitle>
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
                  <p className="text-xs text-muted-foreground">Divisi Pemohon</p>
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
              <span className="text-xs font-medium text-muted-foreground">Ubah Status RAB:</span>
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

      {/* Modal: Tambah Barang & Jasa dari Katalog (Multi-Pilih & Terpisah) */}
      <Modal
        open={addModalOpen}
        onClose={() => setAddModalOpen(false)}
        title="Tambah Barang & Jasa dari Katalog Kantor"
        description="Pilih satu atau beberapa Barang / Material maupun Jasa, AHSP & Upah sekaligus. Harga satuan otomatis disinkronkan."
        maxWidthClassName="max-w-4xl"
        footer={
          <ModalFooter
            className="px-0 py-0 border-0 bg-transparent"
            hint={
              selectedCatalogItems.length > 0 ? (
                <span>
                  <strong className="text-foreground">{selectedCatalogItems.length} item</strong>{" "}
                  dipilih • Estimasi{" "}
                  <strong className="text-primary font-mono tabular-nums">
                    {formatCurrency(estimatedBatchSubtotal)}
                  </strong>
                </span>
              ) : (
                "Centang satu atau lebih item dari tab Barang maupun Jasa"
              )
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
              disabled={savingItem || selectedCatalogItems.length === 0}
            >
              {savingItem
                ? "Menyimpan..."
                : `Tambahkan ${selectedCatalogItems.length > 0 ? `${selectedCatalogItems.length} Item ` : ""}ke RAB`}
            </Button>
          </ModalFooter>
        }
      >
        <form id="add-project-material-form" onSubmit={handleAddMaterial} className="space-y-5">
          <SectionCard
            badge="A"
            title="Pilih Barang atau Jasa (Bisa Lebih dari Satu)"
            subtitle="Tab Barang & Material dipisahkan dari Jasa, AHSP & Upah. Pilihan Anda tetap tersimpan saat berpindah tab."
          >
            <div className="space-y-3.5">
              <div
                role="tablist"
                aria-label="Sumber pilihan barang, jasa, dan harga acuan"
                className="grid grid-cols-1 sm:grid-cols-3 gap-1.5 rounded-lg bg-muted/60 p-1"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={catalogPickerTab === "barang"}
                  onClick={() => setCatalogPickerTab("barang")}
                  className={cn(
                    "flex items-center justify-center gap-1.5 rounded-md px-2.5 py-2 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                    catalogPickerTab === "barang"
                      ? "bg-primary text-primary-foreground shadow-sm"
                      : "text-muted-foreground hover:text-foreground hover:bg-muted",
                  )}
                >
                  <Package className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>Barang ({barangCatalogOptions.length})</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={catalogPickerTab === "jasa"}
                  onClick={() => setCatalogPickerTab("jasa")}
                  className={cn(
                    "flex items-center justify-center gap-1.5 rounded-md px-2.5 py-2 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                    catalogPickerTab === "jasa"
                      ? "bg-primary text-primary-foreground shadow-sm"
                      : "text-muted-foreground hover:text-foreground hover:bg-muted",
                  )}
                >
                  <Wrench className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>Jasa &amp; Upah ({jasaCatalogOptions.length})</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={catalogPickerTab === "acuan"}
                  onClick={() => {
                    setCatalogPickerTab("acuan");
                    setRefPage(1);
                  }}
                  className={cn(
                    "flex items-center justify-center gap-1.5 rounded-md px-2.5 py-2 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                    catalogPickerTab === "acuan"
                      ? "bg-primary text-primary-foreground shadow-sm"
                      : "text-muted-foreground hover:text-foreground hover:bg-muted",
                  )}
                >
                  <Database className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>Acuan Resmi (DKI &amp; Bodetabek)</span>
                </button>
              </div>

              {catalogPickerTab === "acuan" && (
                <div className="space-y-2 rounded-lg border border-border/70 bg-muted/25 p-2.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Button
                      type="button"
                      size="sm"
                      className="h-7 text-xs"
                      variant={refSource === "dki" ? "default" : "outline"}
                      onClick={() => {
                        setRefSource("dki");
                        setRefPage(1);
                      }}
                    >
                      DKI Jakarta (Live)
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      className="h-7 text-xs"
                      variant={refSource === "bodetabek" ? "default" : "outline"}
                      onClick={() => {
                        setRefSource("bodetabek");
                        setRefPage(1);
                      }}
                    >
                      SSH Bodetabek (6 Wilayah)
                    </Button>
                  </div>

                  {refSource === "dki" ? (
                    <div className="flex flex-wrap gap-1.5">
                      {(
                        [
                          { id: "MATERIAL", label: "Material" },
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
                          className="h-7 text-[11px]"
                          variant={refDkiCategory === cat.id ? "secondary" : "ghost"}
                          onClick={() => {
                            setRefDkiCategory(cat.id);
                            setRefPage(1);
                          }}
                        >
                          {cat.label}
                        </Button>
                      ))}
                    </div>
                  ) : (
                    <div className="grid gap-2 sm:grid-cols-12 items-center">
                      <div className="sm:col-span-5">
                        <Select
                          aria-label="Pilih wilayah Bodetabek"
                          value={refRegion}
                          onChange={(e) => {
                            setRefRegion(e.target.value);
                            setRefPage(1);
                          }}
                        >
                          {BODETABEK_REF_REGIONS.map((region) => (
                            <option key={region} value={region}>
                              {region}
                            </option>
                          ))}
                        </Select>
                      </div>
                      <div className="sm:col-span-7 flex flex-wrap gap-1">
                        {(
                          [
                            { id: "MATERIAL", label: "Material" },
                            { id: "PEKERJAAN", label: "Jasa / HSPK" },
                            { id: "ALAT", label: "Peralatan" },
                            { id: "UPAH", label: "Upah" },
                          ] as const
                        ).map((grp) => (
                          <Button
                            key={grp.id}
                            type="button"
                            size="sm"
                            className="h-7 text-[11px]"
                            variant={refGroup === grp.id ? "secondary" : "ghost"}
                            onClick={() => {
                              setRefGroup(grp.id);
                              setRefPage(1);
                            }}
                          >
                            {grp.label}
                          </Button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              <div className="relative">
                <Search className="h-3.5 w-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" />
                <Input
                  id="search-mat"
                  aria-label={
                    catalogPickerTab === "barang"
                      ? "Cari barang atau material"
                      : catalogPickerTab === "jasa"
                        ? "Cari jasa, AHSP, atau upah"
                        : "Cari harga acuan resmi DKI atau Bodetabek"
                  }
                  placeholder={
                    catalogPickerTab === "barang"
                      ? "Cari karpet, vinyl, cat, kabel, semen..."
                      : catalogPickerTab === "jasa"
                        ? "Cari tukang, pekerja, pemasangan stop kontak..."
                        : "Ketik kata kunci (mis. karpet, cat tembok, tukang batu, stop kontak)..."
                  }
                  value={materialSearch}
                  onChange={(e) => setMaterialSearch(e.target.value)}
                  className="pl-8 h-9 text-xs"
                />
              </div>

              <div className="rounded-lg border border-border/70 max-h-60 overflow-y-auto divide-y divide-border/50 bg-background">
                {catalogPickerTab === "acuan" && refLoading ? (
                  <div className="py-8 px-4 text-center text-xs text-muted-foreground">
                    Memuat harga acuan resmi...
                  </div>
                ) : activeCatalogOptions.length === 0 ? (
                  <div className="py-8 px-4 text-center text-xs text-muted-foreground">
                    {catalogPickerTab === "barang"
                      ? "Tidak ada barang/material yang cocok di katalog."
                      : catalogPickerTab === "jasa"
                        ? "Tidak ada jasa, AHSP, atau upah yang cocok di katalog."
                        : "Tidak ada item acuan resmi yang cocok. Coba kata kunci lebih singkat."}
                  </div>
                ) : (
                  activeCatalogOptions.map((opt) => {
                    const checked = selectedKeySet.has(opt.key);
                    return (
                      <label
                        key={opt.key}
                        className={cn(
                          "flex items-center justify-between gap-3 px-3 py-2.5 cursor-pointer transition-colors",
                          checked ? "bg-blue-50/70 dark:bg-blue-950/30" : "hover:bg-muted/30",
                        )}
                      >
                        <div className="flex items-start gap-2.5 min-w-0">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleCatalogOption(opt)}
                            className="mt-0.5 h-4 w-4 rounded border-slate-300 text-primary focus:ring-primary shrink-0"
                          />
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="text-xs font-semibold text-foreground">
                                {opt.name}
                              </span>
                              <Badge
                                variant={opt.kind === "BARANG" ? "outline" : "secondary"}
                                className="text-[10px] px-1.5 py-0 h-4"
                              >
                                {opt.kind === "BARANG"
                                  ? "Barang"
                                  : opt.kind === "JASA_AHSP"
                                    ? "AHSP"
                                    : opt.kind === "ACUAN_RESMI"
                                      ? "Acuan Resmi"
                                      : "Upah / Jasa"}
                              </Badge>
                            </div>
                            <p className="text-[11px] text-muted-foreground truncate">
                              {opt.code} • {opt.categoryName}
                            </p>
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <p className="text-xs font-mono tabular-nums font-bold text-primary">
                            {formatCurrency(opt.unitPrice)}
                          </p>
                          <p className="text-[10px] text-muted-foreground">/ {opt.unitSymbol}</p>
                        </div>
                      </label>
                    );
                  })
                )}
              </div>

              {catalogPickerTab === "acuan" && refMeta && refMeta.totalPages > 1 && (
                <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                  <span>
                    Total <strong className="text-foreground">{refMeta.total.toLocaleString("id-ID")}</strong>{" "}
                    item • Halaman <strong className="text-foreground">{refPage}</strong> /{" "}
                    <strong className="text-foreground">{refMeta.totalPages.toLocaleString("id-ID")}</strong>
                  </span>
                  <div className="flex items-center gap-1">
                    <Button
                      type="button"
                      size="icon"
                      variant="outline"
                      aria-label="Halaman acuan sebelumnya"
                      className="h-7 w-7"
                      disabled={refPage <= 1 || refLoading}
                      onClick={() => setRefPage((p) => Math.max(1, p - 1))}
                    >
                      <ChevronLeft className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      type="button"
                      size="icon"
                      variant="outline"
                      aria-label="Halaman acuan berikutnya"
                      className="h-7 w-7"
                      disabled={refPage >= refMeta.totalPages || refLoading}
                      onClick={() => setRefPage((p) => Math.min(refMeta.totalPages, p + 1))}
                    >
                      <ChevronRight className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              )}
            </div>
          </SectionCard>

          <SectionCard
            badge="B"
            title={`Daftar Item Dipilih (${selectedCatalogItems.length}) & Volume`}
            subtitle="Atur volume kebutuhan masing-masing item sebelum disimpan ke RAB"
          >
            <div className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <FormField
                  label="Divisi / Kelompok Pekerjaan (Opsional)"
                  htmlFor="mat-div"
                  hint="Kosongkan untuk memakai kategori bawaan masing-masing item"
                >
                  <Input
                    id="mat-div"
                    list="rab-division-presets"
                    placeholder="Mis. Pekerjaan Lantai (Karpet & Vinyl)"
                    value={addDivisionInput}
                    onChange={(e) => setAddDivisionInput(e.target.value)}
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

              {selectedCatalogItems.length === 0 ? (
                <div className="rounded-lg border border-dashed py-6 px-4 text-center text-xs text-muted-foreground">
                  Belum ada item yang dicentang. Centang satu atau beberapa item pada daftar di
                  atas.
                </div>
              ) : (
                <div className="rounded-lg border border-border/70 divide-y divide-border/50 bg-background">
                  {selectedCatalogItems.map((item) => {
                    const lineSub = (Number(item.volume) || 0) * item.unitPrice;
                    return (
                      <div
                        key={item.key}
                        className="p-3 flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <Badge
                              variant={item.kind === "BARANG" ? "outline" : "secondary"}
                              className="text-[10px] px-1.5 py-0 h-4"
                            >
                              {item.kind === "BARANG"
                                ? "Barang"
                                : item.kind === "JASA_AHSP"
                                  ? "AHSP"
                                  : "Upah / Jasa"}
                            </Badge>
                            <span className="text-xs font-semibold text-foreground truncate">
                              {item.name}
                            </span>
                          </div>
                          <p className="text-[11px] text-muted-foreground mt-0.5">
                            {formatCurrency(item.unitPrice)} / {item.unitSymbol}
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          {isOhUnitSymbol(item.unitSymbol) && (
                            <div className="flex items-center gap-1 text-[10px] text-muted-foreground bg-muted/40 rounded-md px-1.5 py-0.5">
                              <Users className="h-3 w-3 text-primary shrink-0" aria-hidden="true" />
                              <Input
                                aria-label={`Jumlah orang untuk ${item.name}`}
                                type="number"
                                min="1"
                                step="1"
                                placeholder="Org"
                                value={item.ohPeople ?? ""}
                                onChange={(e) =>
                                  updateSelectedCatalogOh(item.key, { ohPeople: e.target.value })
                                }
                                className="h-6 w-11 px-1 text-[10px] font-mono tabular-nums text-center"
                              />
                              <span>×</span>
                              <Input
                                aria-label={`Jumlah hari untuk ${item.name}`}
                                type="number"
                                min="1"
                                step="0.5"
                                placeholder="Hr"
                                value={item.ohDays ?? ""}
                                onChange={(e) =>
                                  updateSelectedCatalogOh(item.key, { ohDays: e.target.value })
                                }
                                className="h-6 w-11 px-1 text-[10px] font-mono tabular-nums text-center"
                              />
                            </div>
                          )}
                          <div className="flex items-center gap-1.5">
                            <Input
                              aria-label={`Volume ${item.name}`}
                              type="number"
                              step="any"
                              min="0.001"
                              value={item.volume}
                              onChange={(e) =>
                                updateSelectedCatalogVolume(item.key, e.target.value)
                              }
                              className="h-8 w-20 text-xs font-mono tabular-nums text-right"
                              required
                            />
                            <span className="text-[11px] text-muted-foreground w-10 truncate">
                              {item.unitSymbol}
                            </span>
                          </div>
                          <span className="text-xs font-mono tabular-nums font-bold text-primary w-28 text-right">
                            {formatCurrency(lineSub)}
                          </span>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="h-7 w-7"
                            aria-label={`Hapus ${item.name} dari daftar pilihan`}
                            onClick={() => removeSelectedCatalogItem(item.key)}
                          >
                            <Trash2 className="h-3.5 w-3.5 text-destructive" />
                          </Button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {selectedCatalogItems.length > 0 && (
                <div className="rounded-xl border border-blue-200/80 dark:border-blue-800/60 bg-blue-50/70 dark:bg-blue-950/40 p-3.5 flex items-center justify-between">
                  <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    Total Estimasi ({selectedCatalogItems.length} Item):
                  </span>
                  <span className="text-base font-bold text-[#0f2b5c] dark:text-blue-300 font-mono tabular-nums">
                    {formatCurrency(estimatedBatchSubtotal)}
                  </span>
                </div>
              )}
            </div>
          </SectionCard>
        </form>
      </Modal>

      {/* Modal: Input Biaya Manual / Custom */}
      <Modal
        open={manualModalOpen}
        onClose={() => setManualModalOpen(false)}
        title="Input Biaya / Kebutuhan Manual"
        description="Masukkan nominal harga satuan dan kebutuhan proyek secara langsung tanpa harus terdaftar di katalog."
        maxWidthClassName="max-w-2xl"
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
              onClick={() => setManualModalOpen(false)}
              disabled={savingManual}
            >
              Batal
            </Button>
            <Button type="submit" form="add-manual-cost-form" disabled={savingManual}>
              {savingManual ? "Menyimpan..." : "Simpan ke Anggaran"}
            </Button>
          </ModalFooter>
        }
      >
        <form id="add-manual-cost-form" onSubmit={handleAddManualCost} className="space-y-5">
          <SectionCard
            badge="A"
            title="Rincian Kebutuhan / Biaya"
            subtitle="Isi nama kebutuhan beserta kategori dan satuan yang sesuai"
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <FormField
                label="Nama Kebutuhan / Pekerjaan"
                htmlFor="manual-name"
                required
                className="sm:col-span-2"
              >
                <Input
                  id="manual-name"
                  placeholder="Mis. Jasa Instalasi AC Ruang Rapat / Biaya Ekspedisi"
                  value={manualName}
                  onChange={(e) => setManualName(e.target.value)}
                  required
                />
              </FormField>

              <FormField label="Divisi / Kelompok Pekerjaan" htmlFor="manual-cat">
                <Input
                  id="manual-cat"
                  list="rab-division-presets"
                  placeholder="Mis. VII. Sewa Alat & Operasional"
                  value={manualCategory}
                  onChange={(e) => setManualCategory(e.target.value)}
                />
              </FormField>

              <FormField label="Satuan" htmlFor="manual-unit" required>
                <Input
                  id="manual-unit"
                  placeholder="Mis. Paket / Unit / Ls / Hari"
                  value={manualUnit}
                  onChange={(e) => setManualUnit(e.target.value)}
                  required
                />
              </FormField>
            </div>
          </SectionCard>

          <SectionCard
            badge="B"
            title="Nominal Harga & Kuantitas"
            subtitle="Masukkan harga satuan (IDR) dan jumlah kebutuhan"
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <FormField
                label="Harga Satuan (IDR)"
                htmlFor="manual-price"
                required
                hint={
                  Number(manualPrice) > 0
                    ? `Terbaca: ${formatCurrency(Number(manualPrice))}`
                    : undefined
                }
              >
                <Input
                  id="manual-price"
                  type="number"
                  min="1"
                  step="1"
                  placeholder="Mis. 1500000"
                  value={manualPrice}
                  onChange={(e) => setManualPrice(e.target.value)}
                  required
                />
              </FormField>

              <FormField label="Kuantitas / Volume" htmlFor="manual-vol" required>
                <Input
                  id="manual-vol"
                  type="number"
                  step="any"
                  min="0.001"
                  placeholder="Mis. 1"
                  value={manualVolume}
                  onChange={(e) => setManualVolume(e.target.value)}
                  required
                />
              </FormField>
            </div>

            {Number(manualPrice) > 0 && Number(manualVolume) > 0 && (
              <div className="rounded-xl border border-blue-200/80 dark:border-blue-800/60 bg-blue-50/70 dark:bg-blue-950/40 p-3.5 flex items-center justify-between">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  Total Nominal Biaya:
                </span>
                <span className="text-base font-bold text-[#0f2b5c] dark:text-blue-300 font-mono tabular-nums">
                  {formatCurrency(Number(manualPrice) * Number(manualVolume))}
                </span>
              </div>
            )}
          </SectionCard>
        </form>
      </Modal>

      {/* Modal: Edit Kuantitas & Harga Item */}
      <Modal
        open={Boolean(editTarget)}
        onClose={() => setEditTarget(null)}
        title="Ubah Kuantitas & Harga Item"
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
            title="Penyesuaian Volume & Harga"
            subtitle="Perbarui jumlah kebutuhan atau nominal harga satuan item"
          >
            <div className="space-y-4">
              <FormField label="Divisi / Kelompok Pekerjaan" htmlFor="edit-division" required>
                <Input
                  id="edit-division"
                  list="rab-division-presets"
                  value={editDivisionInput}
                  onChange={(e) => setEditDivisionInput(e.target.value)}
                  required
                />
              </FormField>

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

              {editTarget?.mode === RabItemMode.MANUAL && (
                <FormField
                  label="Harga Satuan (IDR)"
                  htmlFor="edit-price"
                  required
                  hint={
                    Number(editPriceInput) > 0
                      ? `Terbaca: ${formatCurrency(Number(editPriceInput))}`
                      : undefined
                  }
                >
                  <Input
                    id="edit-price"
                    type="number"
                    min="1"
                    step="1"
                    value={editPriceInput}
                    onChange={(e) => setEditPriceInput(e.target.value)}
                    required
                  />
                </FormField>
              )}

              {editTarget && (
                <div className="rounded-xl border border-slate-200/80 dark:border-border/70 bg-slate-50/80 dark:bg-muted/25 p-3.5 text-xs space-y-2">
                  <div className="flex justify-between font-bold text-primary">
                    <span>Subtotal Baru:</span>
                    <span className="tabular-nums">
                      {formatCurrency(
                        (Number(editVolumeInput) || 0) *
                          (editTarget.mode === RabItemMode.MANUAL
                            ? Number(editPriceInput) || 0
                            : editTarget.unitPriceSnapshot),
                      )}
                    </span>
                  </div>
                </div>
              )}
            </div>
          </SectionCard>
        </form>
      </Modal>

      {/* Modal: Ubah Nama Divisi Sekaligus */}
      <Modal
        open={Boolean(renameDivisionTarget)}
        onClose={() => setRenameDivisionTarget(null)}
        title="Ubah Nama Divisi Pekerjaan"
        description="Seluruh item di dalam divisi ini akan otomatis dipindahkan ke nama divisi baru."
        maxWidthClassName="max-w-lg"
        footer={
          <ModalFooter className="px-0 py-0 border-0 bg-transparent">
            <Button
              type="button"
              variant="outline"
              onClick={() => setRenameDivisionTarget(null)}
              disabled={savingDivisionRename}
            >
              Batal
            </Button>
            <Button
              type="submit"
              form="rename-division-form"
              disabled={savingDivisionRename || !renameDivisionValue.trim()}
            >
              {savingDivisionRename ? "Menyimpan..." : "Simpan Nama Divisi"}
            </Button>
          </ModalFooter>
        }
      >
        <form id="rename-division-form" onSubmit={handleRenameDivision} className="space-y-4">
          <FormField
            label="Nama Divisi Baru"
            htmlFor="rename-division-input"
            required
            hint={`Sebelumnya: "${renameDivisionTarget ?? ""}"`}
          >
            <Input
              id="rename-division-input"
              list="rab-division-presets"
              value={renameDivisionValue}
              onChange={(e) => setRenameDivisionValue(e.target.value)}
              placeholder="Contoh: Pekerjaan Lantai (Karpet & Vinyl)"
              required
            />
          </FormField>
        </form>
      </Modal>

      {/* Modal: Atur PPN, Overhead & Profit */}
      <Modal
        open={taxModalOpen}
        onClose={() => setTaxModalOpen(false)}
        title="Pengaturan PPN & Biaya Tambahan (%)"
        description="Atur tarif PPN (0% atau 11%), overhead, dan profit untuk dokumen RAB ini."
        maxWidthClassName="max-w-md"
        footer={
          <ModalFooter className="px-0 py-0 border-0 bg-transparent">
            <Button
              type="button"
              variant="outline"
              onClick={() => setTaxModalOpen(false)}
              disabled={savingTax}
            >
              Batal
            </Button>
            <Button type="submit" form="rab-tax-settings-form" disabled={savingTax}>
              {savingTax ? "Menyimpan..." : "Simpan & Hitung Ulang"}
            </Button>
          </ModalFooter>
        }
      >
        <form id="rab-tax-settings-form" onSubmit={handleSaveTaxSettings} className="space-y-4">
          <div className="flex items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant={taxPercentInput === "11" ? "default" : "outline"}
              onClick={() => setTaxPercentInput("11")}
            >
              Pakai PPN 11%
            </Button>
            <Button
              type="button"
              size="sm"
              variant={taxPercentInput === "0" ? "default" : "outline"}
              onClick={() => setTaxPercentInput("0")}
            >
              Tanpa PPN (0%)
            </Button>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <FormField label="PPN (%)" htmlFor="quick-tax-pct">
              <Input
                id="quick-tax-pct"
                type="number"
                step="any"
                min="0"
                max="100"
                value={taxPercentInput}
                onChange={(e) => setTaxPercentInput(e.target.value)}
              />
            </FormField>
            <FormField label="Overhead (%)" htmlFor="quick-oh-pct">
              <Input
                id="quick-oh-pct"
                type="number"
                step="any"
                min="0"
                max="100"
                value={overheadPercentInput}
                onChange={(e) => setOverheadPercentInput(e.target.value)}
              />
            </FormField>
            <FormField label="Profit (%)" htmlFor="quick-profit-pct">
              <Input
                id="quick-profit-pct"
                type="number"
                step="any"
                min="0"
                max="100"
                value={profitPercentInput}
                onChange={(e) => setProfitPercentInput(e.target.value)}
              />
            </FormField>
          </div>
        </form>
      </Modal>

      {/* Confirm Delete Material */}
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
        loading={deletingItem}
        title="Hapus Item dari RAB"
        description={`Apakah Anda yakin ingin menghapus item "${deleteTarget?.name ?? ""}" dari RAB ini?`}
        confirmLabel="Hapus Item"
      />

      <datalist id="rab-division-presets">
        {Array.from(
          new Set([...divisionSummary.map((d) => d.divisionName), ...RAB_DIVISION_PRESETS]),
        ).map((divName) => (
          <option key={divName} value={divName} />
        ))}
      </datalist>
    </div>
  );
}

export default ProjectDetailPage;
