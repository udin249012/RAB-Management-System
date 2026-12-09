import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  ArrowLeft,
  Calculator,
  Database,
  FolderPlus,
  Plus,
  Save,
  Trash2,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { RabItemMode, type AhspAnalysis, type Project, type Unit } from "@rab/shared-types";
import { rabCreateSchema } from "@rab/shared-validation";
import { ahspApi } from "@/services/api/ahspApi";
import { catalogApi } from "@/services/api/catalogApi";
import { projectsApi } from "@/services/api/projectsApi";
import { rabApi } from "@/services/api/rabApi";
import { settingsApi } from "@/services/api/settingsApi";
import { extractApiErrorMessage } from "@/services/api/axiosClient";
import { formatCurrency } from "@/utils/formatters";
import { LoadingState } from "@/components/shared/LoadingState";
import { PageHeader } from "@/components/shared/PageHeader";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import {
  RabReferencePickerModal,
  type PickedReferenceItem,
} from "@/features/rab/RabReferencePickerModal";

interface DraftItemRow {
  rowId: string;
  mode: RabItemMode;
  ahspId: string;
  name: string;
  volume: string;
  unitSnapshot: string;
  unitPriceSnapshot: string;
  sourceLabel?: string;
  ohPeople?: string;
  ohDays?: string;
}

interface DraftSection {
  id: string;
  name: string;
  items: DraftItemRow[];
}

interface DraftAdditionalCost {
  name: string;
  amount: string;
  notes: string;
}

const ROMAN_NUMERALS = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X"];

function toRoman(index: number): string {
  return ROMAN_NUMERALS[index] ?? String(index + 1);
}

function createId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

function isOhUnit(unitSymbol: string): boolean {
  const normalized = unitSymbol.trim().toUpperCase();
  return normalized === "OH" || normalized === "HOK";
}

function roundCurrency(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function RabEditorPage() {
  const { id } = useParams<{ id: string }>();
  const isEditing = Boolean(id);
  const navigate = useNavigate();

  const [loadingInit, setLoadingInit] = useState(true);
  const [saving, setSaving] = useState(false);

  const [projects, setProjects] = useState<Project[]>([]);
  const [ahspList, setAhspList] = useState<AhspAnalysis[]>([]);
  const [units, setUnits] = useState<Unit[]>([]);

  const [projectId, setProjectId] = useState("");
  const [title, setTitle] = useState("");
  const [documentDate, setDocumentDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [overheadPercent, setOverheadPercent] = useState("0");
  const [profitPercent, setProfitPercent] = useState("0");
  const [taxPercent, setTaxPercent] = useState("11");
  const [notes, setNotes] = useState("");
  const [sections, setSections] = useState<DraftSection[]>([]);
  const [additionalCosts, setAdditionalCosts] = useState<DraftAdditionalCost[]>([]);

  const [pickerSectionId, setPickerSectionId] = useState<string | null>(null);

  const ahspMap = useMemo(() => new Map(ahspList.map((a) => [a.id, a])), [ahspList]);
  const unitMap = useMemo(() => new Map(units.map((u) => [u.id, u])), [units]);

  const activePickerSection = useMemo(
    () => sections.find((s) => s.id === pickerSectionId) ?? null,
    [sections, pickerSectionId],
  );

  const loadData = useCallback(async () => {
    setLoadingInit(true);
    try {
      const [prjRes, ahspRes, unitsRes] = await Promise.all([
        projectsApi.list({ page: 1, limit: 100 }),
        ahspApi.list({ page: 1, limit: 100, isActive: "true" }),
        catalogApi.listUnits(),
      ]);
      setProjects(prjRes.items);
      setAhspList(ahspRes.items);
      setUnits(unitsRes);

      if (id) {
        const detail = await rabApi.getById(id);
        setProjectId(detail.projectId);
        setTitle(detail.title);
        setDocumentDate(detail.documentDate);
        setOverheadPercent(String(detail.overheadPercent));
        setProfitPercent(String(detail.profitPercent));
        setTaxPercent(String(detail.taxPercent));
        setNotes(detail.notes ?? "");

        const grouped = new Map<string, DraftItemRow[]>();
        for (const item of detail.items) {
          const secName = item.sectionName || "Pekerjaan Utama";
          const list = grouped.get(secName) ?? [];
          list.push({
            rowId: createId("row"),
            mode: item.mode,
            ahspId: item.ahspId ?? "",
            name: item.name,
            volume: String(item.volume),
            unitSnapshot: item.unitSnapshot,
            unitPriceSnapshot: String(item.unitPriceSnapshot),
          });
          grouped.set(secName, list);
        }

        const loadedSections: DraftSection[] = Array.from(grouped.entries()).map(
          ([name, rows]) => ({
            id: createId("sec"),
            name,
            items: rows,
          }),
        );

        setSections(
          loadedSections.length > 0
            ? loadedSections
            : [
                {
                  id: createId("sec"),
                  name: "Pekerjaan Utama",
                  items: [
                    {
                      rowId: createId("row"),
                      mode: RabItemMode.MANUAL,
                      ahspId: "",
                      name: "",
                      volume: "1",
                      unitSnapshot: unitsRes[0]?.symbol ?? "m2",
                      unitPriceSnapshot: "0",
                    },
                  ],
                },
              ],
        );

        setAdditionalCosts(
          (detail.additionalCosts ?? []).map((c) => ({
            name: c.name,
            amount: String(c.amount),
            notes: c.notes ?? "",
          })),
        );
      } else {
        try {
          const settings = await settingsApi.getSettings();
          setOverheadPercent(String(settings.defaultOverheadPercent));
          setProfitPercent(String(settings.defaultProfitPercent));
          setTaxPercent(String(settings.defaultTaxPercent));
        } catch {
          // Fallback to default percentages when settings unavailable
        }
        setProjectId(prjRes.items[0]?.id ?? "");
        setSections([
          {
            id: createId("sec"),
            name: "Pekerjaan Utama",
            items: [
              {
                rowId: createId("row"),
                mode: RabItemMode.MANUAL,
                ahspId: ahspRes.items[0]?.id ?? "",
                name: "",
                volume: "1",
                unitSnapshot: unitsRes[0]?.symbol ?? "m2",
                unitPriceSnapshot: "0",
              },
            ],
          },
        ]);
      }
    } catch (err) {
      toast.error(extractApiErrorMessage(err, "Gagal memuat editor RAB"));
    } finally {
      setLoadingInit(false);
    }
  }, [id]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const addSection = () => {
    setSections((prev) => [
      ...prev,
      {
        id: createId("sec"),
        name: `Divisi Pekerjaan ${toRoman(prev.length)}`,
        items: [
          {
            rowId: createId("row"),
            mode: RabItemMode.MANUAL,
            ahspId: ahspList[0]?.id ?? "",
            name: "",
            volume: "1",
            unitSnapshot: units[0]?.symbol ?? "m2",
            unitPriceSnapshot: "0",
          },
        ],
      },
    ]);
  };

  const updateSectionName = (sectionId: string, name: string) => {
    setSections((prev) => prev.map((sec) => (sec.id === sectionId ? { ...sec, name } : sec)));
  };

  const removeSection = (sectionId: string) => {
    setSections((prev) => (prev.length <= 1 ? prev : prev.filter((sec) => sec.id !== sectionId)));
  };

  const addItemToSection = (sectionId: string, mode: RabItemMode) => {
    const defaultAhsp = ahspList[0];
    const newRow: DraftItemRow = {
      rowId: createId("row"),
      mode,
      ahspId: defaultAhsp?.id ?? "",
      name: mode === RabItemMode.AHSP ? (defaultAhsp?.name ?? "") : "",
      volume: "1",
      unitSnapshot:
        mode === RabItemMode.AHSP
          ? (unitMap.get(defaultAhsp?.unitId ?? "")?.symbol ?? "-")
          : (units[0]?.symbol ?? "m2"),
      unitPriceSnapshot:
        mode === RabItemMode.AHSP ? String(defaultAhsp?.unitPriceTotal ?? 0) : "0",
    };

    setSections((prev) =>
      prev.map((sec) => (sec.id === sectionId ? { ...sec, items: [...sec.items, newRow] } : sec)),
    );
  };

  const handlePickReferenceItem = (picked: PickedReferenceItem) => {
    if (!pickerSectionId) return;
    const newRow: DraftItemRow = {
      rowId: createId("row"),
      mode: RabItemMode.MANUAL,
      ahspId: "",
      name: picked.name,
      volume: "1",
      unitSnapshot: picked.unitSnapshot,
      unitPriceSnapshot: String(picked.unitPriceSnapshot),
      sourceLabel: picked.sourceLabel,
    };

    setSections((prev) =>
      prev.map((sec) => {
        if (sec.id !== pickerSectionId) return sec;
        const hasSingleBlankRow =
          sec.items.length === 1 &&
          sec.items[0]?.mode === RabItemMode.MANUAL &&
          sec.items[0].name.trim() === "" &&
          Number(sec.items[0].unitPriceSnapshot) === 0;
        return {
          ...sec,
          items: hasSingleBlankRow ? [newRow] : [...sec.items, newRow],
        };
      }),
    );
    toast.success(`"${picked.name}" ditambahkan ke divisi`);
  };

  const updateItem = (sectionId: string, rowId: string, patch: Partial<DraftItemRow>) => {
    setSections((prev) =>
      prev.map((sec) => {
        if (sec.id !== sectionId) return sec;
        return {
          ...sec,
          items: sec.items.map((row) => {
            if (row.rowId !== rowId) return row;
            const next = { ...row, ...patch };
            if (patch.ahspId && next.mode === RabItemMode.AHSP) {
              const selectedAhsp = ahspMap.get(patch.ahspId);
              if (selectedAhsp) {
                next.name = selectedAhsp.name;
                next.unitSnapshot = unitMap.get(selectedAhsp.unitId)?.symbol ?? "-";
                next.unitPriceSnapshot = String(selectedAhsp.unitPriceTotal);
              }
            }
            if (patch.ohPeople !== undefined || patch.ohDays !== undefined) {
              const people = Number(next.ohPeople) || 0;
              const days = Number(next.ohDays) || 0;
              if (people > 0 && days > 0) {
                next.volume = String(people * days);
              }
            }
            return next;
          }),
        };
      }),
    );
  };

  const removeItem = (sectionId: string, rowId: string) => {
    setSections((prev) =>
      prev.map((sec) => {
        if (sec.id !== sectionId) return sec;
        if (sec.items.length <= 1) return sec;
        return { ...sec, items: sec.items.filter((r) => r.rowId !== rowId) };
      }),
    );
  };

  const getRowUnitPrice = useCallback(
    (item: DraftItemRow): number =>
      item.mode === RabItemMode.AHSP
        ? (ahspMap.get(item.ahspId)?.unitPriceTotal ?? 0)
        : Number(item.unitPriceSnapshot) || 0,
    [ahspMap],
  );

  const financialPreview = useMemo(() => {
    const subtotal = roundCurrency(
      sections.reduce(
        (secSum, sec) =>
          secSum +
          sec.items.reduce(
            (rowSum, item) => rowSum + roundCurrency((Number(item.volume) || 0) * getRowUnitPrice(item)),
            0,
          ),
        0,
      ),
    );
    const ohPct = Number(overheadPercent) || 0;
    const profPct = Number(profitPercent) || 0;
    const taxPct = Number(taxPercent) || 0;

    const overheadAmount = roundCurrency(subtotal * (ohPct / 100));
    const profitAmount = roundCurrency(subtotal * (profPct / 100));
    const additionalCostsTotal = roundCurrency(
      additionalCosts.reduce((sum, c) => sum + (Number(c.amount) || 0), 0),
    );
    const taxableBase = roundCurrency(
      subtotal + overheadAmount + profitAmount + additionalCostsTotal,
    );
    const taxAmount = roundCurrency(taxableBase * (taxPct / 100));
    const grandTotal = roundCurrency(taxableBase + taxAmount);

    return {
      subtotal,
      overheadAmount,
      profitAmount,
      additionalCostsTotal,
      taxableBase,
      taxAmount,
      grandTotal,
    };
  }, [sections, getRowUnitPrice, overheadPercent, profitPercent, taxPercent, additionalCosts]);

  const totalItemCount = useMemo(
    () => sections.reduce((sum, sec) => sum + sec.items.length, 0),
    [sections],
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    const flattenedItems = sections.flatMap((sec) =>
      sec.items.map((item) => ({
        sectionName: sec.name.trim(),
        item,
      })),
    );

    const payload = {
      projectId,
      title: title.trim(),
      documentDate,
      overheadPercent: Number(overheadPercent) || 0,
      profitPercent: Number(profitPercent) || 0,
      taxPercent: Number(taxPercent) || 0,
      notes: notes.trim() || undefined,
      additionalCosts: additionalCosts
        .filter((c) => c.name.trim().length > 0)
        .map((c) => ({
          name: c.name.trim(),
          amount: Number(c.amount) || 0,
          notes: c.notes.trim() || undefined,
        })),
      items: flattenedItems.map(({ sectionName, item }, idx) => ({
        sectionName,
        order: idx + 1,
        mode: item.mode,
        ...(item.mode === RabItemMode.AHSP
          ? {
              ahspId: item.ahspId,
              name: item.name.trim() || undefined,
              volume: Number(item.volume),
            }
          : {
              name: item.name.trim(),
              volume: Number(item.volume),
              unitSnapshot: item.unitSnapshot.trim(),
              unitPriceSnapshot: Number(item.unitPriceSnapshot),
            }),
      })),
    };

    const parsed = rabCreateSchema.safeParse(payload);
    if (!parsed.success) {
      toast.error(parsed.error.issues[0]?.message ?? "Data RAB belum lengkap atau tidak valid");
      return;
    }

    setSaving(true);
    try {
      const saved =
        isEditing && id ? await rabApi.update(id, parsed.data) : await rabApi.create(parsed.data);
      toast.success(isEditing ? "Dokumen RAB berhasil diperbarui" : "Dokumen RAB berhasil dibuat");
      navigate(`/rab/${saved.id}`);
    } catch (err) {
      toast.error(extractApiErrorMessage(err, "Gagal menyimpan dokumen RAB"));
    } finally {
      setSaving(false);
    }
  };

  if (loadingInit) return <LoadingState rows={6} />;

  return (
    <div className="space-y-6">
      <PageHeader
        title={isEditing ? "Edit Dokumen RAB" : "Buat Dokumen RAB Baru"}
        description="Susun RAB per divisi pekerjaan, ambil harga resmi DKI/Bodetabek atau AHSP dalam satu klik, dan pantau total termasuk PPN secara langsung."
        actions={
          <Button variant="outline" size="sm" asChild>
            <Link to="/rab">
              <ArrowLeft className="h-4 w-4" />
              Kembali
            </Link>
          </Button>
        }
      />

      <form onSubmit={handleSubmit} className="space-y-6">
        <Card>
          <CardHeader>
            <CardTitle>Informasi Umum Dokumen</CardTitle>
            <CardDescription>Identitas proyek, judul dokumen, dan parameter biaya</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label htmlFor="rab-prj">Proyek</Label>
                <Select
                  id="rab-prj"
                  value={projectId}
                  onChange={(e) => setProjectId(e.target.value)}
                  required
                >
                  <option value="">Pilih Proyek</option>
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.code} — {p.name}
                    </option>
                  ))}
                </Select>
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="rab-title">Judul Dokumen RAB</Label>
                <Input
                  id="rab-title"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Contoh: RAB Renovasi Lantai, Pengecatan & Instalasi Listrik"
                  required
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-4">
              <div className="space-y-1.5">
                <Label htmlFor="rab-date">Tanggal Dokumen</Label>
                <Input
                  id="rab-date"
                  type="date"
                  value={documentDate}
                  onChange={(e) => setDocumentDate(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="rab-oh">Overhead (%)</Label>
                <Input
                  id="rab-oh"
                  type="number"
                  step="any"
                  value={overheadPercent}
                  onChange={(e) => setOverheadPercent(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="rab-profit">Profit (%)</Label>
                <Input
                  id="rab-profit"
                  type="number"
                  step="any"
                  value={profitPercent}
                  onChange={(e) => setProfitPercent(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="rab-tax">Pajak / PPN (%)</Label>
                <Input
                  id="rab-tax"
                  type="number"
                  step="any"
                  value={taxPercent}
                  onChange={(e) => setTaxPercent(e.target.value)}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="rab-notes">Catatan Dokumen</Label>
              <Textarea
                id="rab-notes"
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Syarat, asumsi teknis (mis. luas area, spesifikasi bahan), atau catatan tambahan..."
              />
            </div>
          </CardContent>
        </Card>

        <div className="space-y-4">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-base font-semibold text-foreground">
                Rincian Pekerjaan per Divisi ({sections.length} Divisi • {totalItemCount} Item)
              </h2>
              <p className="text-xs text-muted-foreground">
                Kelompokkan item per divisi pekerjaan. Gunakan tombol{" "}
                <strong className="text-foreground">Ambil Acuan Resmi</strong> untuk menarik harga
                langsung dari DKI Jakarta, SSH Bodetabek, atau Katalog Internal.
              </p>
            </div>
            <Button type="button" size="sm" onClick={addSection} className="shrink-0 self-start">
              <FolderPlus className="h-4 w-4" />
              Tambah Divisi
            </Button>
          </div>

          {sections.map((section, secIdx) => {
            const sectionSubtotal = roundCurrency(
              section.items.reduce(
                (sum, item) =>
                  sum + roundCurrency((Number(item.volume) || 0) * getRowUnitPrice(item)),
                0,
              ),
            );

            return (
              <Card key={section.id} className="overflow-hidden border-slate-200/90 dark:border-border">
                <div className="bg-slate-50/90 dark:bg-muted/40 border-b border-border/70 px-4 py-3 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                  <div className="flex items-center gap-2.5 flex-1 min-w-0">
                    <Badge className="bg-[#0f2b5c] text-amber-400 hover:bg-[#0f2b5c] font-mono text-[11px] shrink-0">
                      DIVISI {toRoman(secIdx)}
                    </Badge>
                    <Input
                      aria-label={`Nama Divisi ${toRoman(secIdx)}`}
                      value={section.name}
                      onChange={(e) => updateSectionName(section.id, e.target.value)}
                      placeholder="Contoh: Pekerjaan Lantai (Karpet & Vinyl)"
                      className="h-8 text-sm font-semibold bg-background max-w-md"
                      required
                    />
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    <Button
                      type="button"
                      size="sm"
                      className="h-8 text-xs"
                      onClick={() => setPickerSectionId(section.id)}
                    >
                      <Database className="h-3.5 w-3.5" />
                      Ambil Acuan Resmi
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-8 text-xs"
                      onClick={() => addItemToSection(section.id, RabItemMode.AHSP)}
                      disabled={ahspList.length === 0}
                    >
                      <Calculator className="h-3.5 w-3.5" />
                      + AHSP
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-8 text-xs"
                      onClick={() => addItemToSection(section.id, RabItemMode.MANUAL)}
                    >
                      <Plus className="h-3.5 w-3.5" />
                      + Manual
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8"
                      aria-label={`Hapus divisi ${section.name || toRoman(secIdx)}`}
                      onClick={() => removeSection(section.id)}
                      disabled={sections.length <= 1}
                    >
                      <Trash2 className="h-4 w-4 text-destructive" />
                    </Button>
                  </div>
                </div>

                <CardContent className="p-0">
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[740px] text-left text-xs">
                      <thead className="bg-muted/35 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground border-b border-border/60">
                        <tr>
                          <th className="py-2.5 px-3 w-[40%]">Uraian Item</th>
                          <th className="py-2.5 px-3 w-[16%]">Volume</th>
                          <th className="py-2.5 px-3 w-[10%]">Satuan</th>
                          <th className="py-2.5 px-3 text-right w-[16%]">Harga Satuan</th>
                          <th className="py-2.5 px-3 text-right w-[14%]">Jumlah</th>
                          <th className="py-2.5 px-2 text-center w-[4%]">
                            <span className="sr-only">Aksi</span>
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border/50">
                        {section.items.map((item, rowIdx) => {
                          const selectedAhsp =
                            item.mode === RabItemMode.AHSP ? ahspMap.get(item.ahspId) : null;
                          const unitPrice = getRowUnitPrice(item);
                          const lineSubtotal = roundCurrency((Number(item.volume) || 0) * unitPrice);
                          const displayUnit =
                            item.mode === RabItemMode.AHSP
                              ? (unitMap.get(selectedAhsp?.unitId ?? "")?.symbol ??
                                item.unitSnapshot)
                              : item.unitSnapshot;
                          const showOhHelper =
                            item.mode === RabItemMode.MANUAL && isOhUnit(displayUnit);

                          return (
                            <tr key={item.rowId} className="align-top hover:bg-muted/20">
                              <td className="py-2.5 px-3 space-y-1">
                                {item.mode === RabItemMode.AHSP ? (
                                  <Select
                                    aria-label={`Pilih analisis AHSP baris ${rowIdx + 1}`}
                                    value={item.ahspId}
                                    onChange={(e) =>
                                      updateItem(section.id, item.rowId, {
                                        ahspId: e.target.value,
                                      })
                                    }
                                    required
                                  >
                                    <option value="">Pilih AHSP</option>
                                    {ahspList.map((a) => (
                                      <option key={a.id} value={a.id}>
                                        {a.code} — {a.name} ({formatCurrency(a.unitPriceTotal)})
                                      </option>
                                    ))}
                                  </Select>
                                ) : (
                                  <Input
                                    aria-label={`Uraian item baris ${rowIdx + 1}`}
                                    value={item.name}
                                    onChange={(e) =>
                                      updateItem(section.id, item.rowId, { name: e.target.value })
                                    }
                                    placeholder="Nama material, upah, atau pekerjaan..."
                                    className="h-8 text-xs"
                                    required
                                  />
                                )}
                                <div className="flex items-center gap-1.5 text-[10px] text-muted-foreground">
                                  <Badge
                                    variant={
                                      item.mode === RabItemMode.AHSP ? "secondary" : "outline"
                                    }
                                    className="text-[9px] px-1.5 py-0 h-4"
                                  >
                                    {item.mode === RabItemMode.AHSP ? "AHSP" : "Item"}
                                  </Badge>
                                  {item.sourceLabel && (
                                    <span className="truncate" title={item.sourceLabel}>
                                      {item.sourceLabel}
                                    </span>
                                  )}
                                </div>
                              </td>

                              <td className="py-2.5 px-3 space-y-1.5">
                                <Input
                                  aria-label={`Volume baris ${rowIdx + 1}`}
                                  type="number"
                                  step="any"
                                  min="0.0001"
                                  value={item.volume}
                                  onChange={(e) =>
                                    updateItem(section.id, item.rowId, {
                                      volume: e.target.value,
                                      ohPeople: undefined,
                                      ohDays: undefined,
                                    })
                                  }
                                  className="h-8 text-xs font-mono tabular-nums text-right"
                                  required
                                />
                                {showOhHelper && (
                                  <div className="flex items-center gap-1 text-[10px] text-muted-foreground">
                                    <Users className="h-3 w-3 shrink-0 text-primary" aria-hidden="true" />
                                    <Input
                                      aria-label={`Jumlah orang baris ${rowIdx + 1}`}
                                      type="number"
                                      min="1"
                                      step="1"
                                      placeholder="Org"
                                      value={item.ohPeople ?? ""}
                                      onChange={(e) =>
                                        updateItem(section.id, item.rowId, {
                                          ohPeople: e.target.value,
                                        })
                                      }
                                      className="h-6 px-1.5 text-[10px] font-mono tabular-nums text-center w-12"
                                    />
                                    <span>×</span>
                                    <Input
                                      aria-label={`Jumlah hari baris ${rowIdx + 1}`}
                                      type="number"
                                      min="1"
                                      step="0.5"
                                      placeholder="Hr"
                                      value={item.ohDays ?? ""}
                                      onChange={(e) =>
                                        updateItem(section.id, item.rowId, {
                                          ohDays: e.target.value,
                                        })
                                      }
                                      className="h-6 px-1.5 text-[10px] font-mono tabular-nums text-center w-12"
                                    />
                                  </div>
                                )}
                              </td>

                              <td className="py-2.5 px-3">
                                {item.mode === RabItemMode.AHSP ? (
                                  <Input
                                    aria-label={`Satuan baris ${rowIdx + 1}`}
                                    value={displayUnit}
                                    className="h-8 text-xs text-center"
                                    disabled
                                  />
                                ) : (
                                  <Input
                                    aria-label={`Satuan baris ${rowIdx + 1}`}
                                    value={item.unitSnapshot}
                                    onChange={(e) =>
                                      updateItem(section.id, item.rowId, {
                                        unitSnapshot: e.target.value,
                                      })
                                    }
                                    placeholder="m2 / OH"
                                    className="h-8 text-xs text-center"
                                    required
                                  />
                                )}
                              </td>

                              <td className="py-2.5 px-3">
                                {item.mode === RabItemMode.AHSP ? (
                                  <Input
                                    aria-label={`Harga satuan baris ${rowIdx + 1}`}
                                    value={formatCurrency(unitPrice)}
                                    className="h-8 text-xs font-mono tabular-nums text-right"
                                    disabled
                                  />
                                ) : (
                                  <Input
                                    aria-label={`Harga satuan baris ${rowIdx + 1}`}
                                    type="number"
                                    step="any"
                                    value={item.unitPriceSnapshot}
                                    onChange={(e) =>
                                      updateItem(section.id, item.rowId, {
                                        unitPriceSnapshot: e.target.value,
                                      })
                                    }
                                    className="h-8 text-xs font-mono tabular-nums text-right"
                                    required
                                  />
                                )}
                              </td>

                              <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold text-foreground whitespace-nowrap pt-4">
                                {formatCurrency(lineSubtotal)}
                              </td>

                              <td className="py-2.5 px-2 text-center pt-2.5">
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="icon"
                                  className="h-8 w-8"
                                  aria-label={`Hapus item baris ${rowIdx + 1} di divisi ${section.name}`}
                                  onClick={() => removeItem(section.id, item.rowId)}
                                  disabled={section.items.length <= 1}
                                >
                                  <Trash2 className="h-3.5 w-3.5 text-destructive" />
                                </Button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  <div className="border-t border-border/60 bg-blue-50/40 dark:bg-blue-950/20 px-4 py-2.5 flex items-center justify-between text-xs">
                    <span className="font-medium text-muted-foreground">
                      Subtotal Divisi {toRoman(secIdx)} — {section.name || "Tanpa Nama"}
                    </span>
                    <span className="font-mono tabular-nums font-bold text-[#0f2b5c] dark:text-blue-200">
                      {formatCurrency(sectionSubtotal)}
                    </span>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle>Biaya Tambahan (Opsional)</CardTitle>
              <CardDescription>
                Biaya mobilisasi, perizinan, atau biaya pendukung lain di luar divisi pekerjaan
              </CardDescription>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() =>
                setAdditionalCosts((prev) => [...prev, { name: "", amount: "0", notes: "" }])
              }
            >
              <Plus className="h-4 w-4" />
              Tambah Biaya
            </Button>
          </CardHeader>
          <CardContent className="space-y-3">
            {additionalCosts.length === 0 ? (
              <p className="text-sm text-muted-foreground">Tidak ada biaya tambahan.</p>
            ) : (
              additionalCosts.map((cost, idx) => (
                <div key={idx} className="grid gap-3 sm:grid-cols-12 items-center">
                  <div className="sm:col-span-5">
                    <Input
                      aria-label={`Nama biaya tambahan ${idx + 1}`}
                      placeholder="Nama biaya tambahan"
                      value={cost.name}
                      onChange={(e) =>
                        setAdditionalCosts((prev) =>
                          prev.map((c, i) => (i === idx ? { ...c, name: e.target.value } : c)),
                        )
                      }
                    />
                  </div>
                  <div className="sm:col-span-3">
                    <Input
                      aria-label={`Nominal biaya tambahan ${idx + 1}`}
                      type="number"
                      step="any"
                      placeholder="Nominal"
                      value={cost.amount}
                      onChange={(e) =>
                        setAdditionalCosts((prev) =>
                          prev.map((c, i) => (i === idx ? { ...c, amount: e.target.value } : c)),
                        )
                      }
                    />
                  </div>
                  <div className="sm:col-span-3">
                    <Input
                      aria-label={`Keterangan biaya tambahan ${idx + 1}`}
                      placeholder="Keterangan"
                      value={cost.notes}
                      onChange={(e) =>
                        setAdditionalCosts((prev) =>
                          prev.map((c, i) => (i === idx ? { ...c, notes: e.target.value } : c)),
                        )
                      }
                    />
                  </div>
                  <div className="sm:col-span-1 flex justify-end">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label={`Hapus biaya tambahan baris ${idx + 1}`}
                      onClick={() => setAdditionalCosts((prev) => prev.filter((_, i) => i !== idx))}
                    >
                      <Trash2 className="h-4 w-4 text-destructive" />
                    </Button>
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card className="border-slate-200/90 dark:border-border">
          <CardContent className="p-5 flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
            <div className="w-full lg:max-w-md space-y-1.5 text-xs">
              <div className="flex justify-between gap-4">
                <span className="text-muted-foreground">Subtotal Pekerjaan</span>
                <span className="font-mono tabular-nums font-medium">
                  {formatCurrency(financialPreview.subtotal)}
                </span>
              </div>
              {financialPreview.overheadAmount > 0 && (
                <div className="flex justify-between gap-4">
                  <span className="text-muted-foreground">Overhead ({overheadPercent}%)</span>
                  <span className="font-mono tabular-nums font-medium">
                    {formatCurrency(financialPreview.overheadAmount)}
                  </span>
                </div>
              )}
              {financialPreview.profitAmount > 0 && (
                <div className="flex justify-between gap-4">
                  <span className="text-muted-foreground">Profit ({profitPercent}%)</span>
                  <span className="font-mono tabular-nums font-medium">
                    {formatCurrency(financialPreview.profitAmount)}
                  </span>
                </div>
              )}
              {financialPreview.additionalCostsTotal > 0 && (
                <div className="flex justify-between gap-4">
                  <span className="text-muted-foreground">Biaya Tambahan</span>
                  <span className="font-mono tabular-nums font-medium">
                    {formatCurrency(financialPreview.additionalCostsTotal)}
                  </span>
                </div>
              )}
              <div className="flex justify-between gap-4 border-t border-border/60 pt-1.5">
                <span className="font-medium text-foreground">Total Sebelum PPN</span>
                <span className="font-mono tabular-nums font-semibold text-foreground">
                  {formatCurrency(financialPreview.taxableBase)}
                </span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-muted-foreground">PPN ({taxPercent}%)</span>
                <span className="font-mono tabular-nums font-medium">
                  {formatCurrency(financialPreview.taxAmount)}
                </span>
              </div>
              <div className="flex justify-between gap-4 border-t border-border pt-2 text-sm">
                <span className="font-bold text-foreground">Grand Total (Termasuk PPN)</span>
                <span className="font-mono tabular-nums font-bold text-primary">
                  {formatCurrency(financialPreview.grandTotal)}
                </span>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 shrink-0">
              <Button type="button" variant="outline" asChild>
                <Link to="/rab">Batal</Link>
              </Button>
              <Button type="submit" disabled={saving}>
                <Save className="h-4 w-4" />
                {saving ? "Menghitung & Menyimpan..." : "Simpan & Hitung RAB"}
              </Button>
            </div>
          </CardContent>
        </Card>
      </form>

      <RabReferencePickerModal
        open={Boolean(pickerSectionId)}
        onClose={() => setPickerSectionId(null)}
        targetSectionName={activePickerSection?.name ?? ""}
        units={units}
        onPick={handlePickReferenceItem}
      />
    </div>
  );
}

export default RabEditorPage;
