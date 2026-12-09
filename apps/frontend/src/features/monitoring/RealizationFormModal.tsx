import { useEffect, useMemo, useState } from "react";
import { AlertTriangle, ShieldCheck, Upload } from "lucide-react";
import { toast } from "sonner";
import {
  RabStatus,
  StorageProvider,
  type BudgetRealization,
  type Project,
  type RabDocument,
} from "@rab/shared-types";
import { realizationCreateSchema } from "@rab/shared-validation";
import { monitoringApi } from "@/services/api/monitoringApi";
import { filesApi } from "@/services/api/filesApi";
import { extractApiErrorMessage } from "@/services/api/axiosClient";
import { isFirebaseClientConfigured, uploadFileToFirebaseStorage } from "@/services/firebase";
import { formatCurrency } from "@/utils/formatters";
import { FormField } from "@/components/shared/FormField";
import { SectionCard } from "@/components/shared/SectionCard";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Modal, ModalFooter } from "@/components/ui/modal";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";

export const REALIZATION_CATEGORIES = [
  "Pengadaan Barang & Furnitur",
  "Perangkat IT & Jaringan",
  "Fasilitas & Pemeliharaan Ruang",
  "Jasa Rekanan / Vendor",
  "Operasional & Pengiriman",
  "Lainnya",
];

interface RealizationFormModalProps {
  open: boolean;
  onClose: () => void;
  editingItem: BudgetRealization | null;
  projects: Project[];
  finalRabs: RabDocument[];
  projectSummaries?: Array<{
    projectId: string;
    plannedBudget: number;
    actualRealization: number;
  }>;
  onSaved: () => Promise<void>;
}

export function RealizationFormModal({
  open,
  onClose,
  editingItem,
  projects,
  finalRabs,
  projectSummaries = [],
  onSaved,
}: RealizationFormModalProps) {
  const [projectId, setProjectId] = useState("");
  const [rabDocumentId, setRabDocumentId] = useState("");
  const [category, setCategory] = useState(REALIZATION_CATEGORIES[0]!);
  const [transactionDate, setTransactionDate] = useState(() =>
    new Date().toISOString().slice(0, 10),
  );
  const [amount, setAmount] = useState("");
  const [referenceNumber, setReferenceNumber] = useState("");
  const [description, setDescription] = useState("");
  const [evidenceFileId, setEvidenceFileId] = useState<string | undefined>();
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);

  const projectFinalRabs = useMemo(
    () =>
      finalRabs.filter(
        (r) =>
          r.status === RabStatus.FINAL && (!projectId || r.projectId === projectId),
      ),
    [finalRabs, projectId],
  );

  useEffect(() => {
    if (!open) return;
    if (editingItem) {
      setProjectId(editingItem.projectId);
      setRabDocumentId(editingItem.rabDocumentId);
      setCategory(editingItem.category);
      setTransactionDate(editingItem.transactionDate);
      setAmount(String(editingItem.amount));
      setReferenceNumber(editingItem.referenceNumber ?? "");
      setDescription(editingItem.description);
      setEvidenceFileId(editingItem.evidenceFileId);
    } else {
      const defaultProject = projects[0]?.id ?? "";
      const defaultRab =
        finalRabs.find((r) => r.status === RabStatus.FINAL && r.projectId === defaultProject)
          ?.id ?? "";
      setProjectId(defaultProject);
      setRabDocumentId(defaultRab);
      setCategory(REALIZATION_CATEGORIES[0]!);
      setTransactionDate(new Date().toISOString().slice(0, 10));
      setAmount("");
      setReferenceNumber("");
      setDescription("");
      setEvidenceFileId(undefined);
    }
  }, [open, editingItem, projects, finalRabs]);

  const handleProjectChange = (nextProjectId: string) => {
    setProjectId(nextProjectId);
    const matchingRab = finalRabs.find(
      (r) => r.status === RabStatus.FINAL && r.projectId === nextProjectId,
    );
    setRabDocumentId(matchingRab?.id ?? "");
  };

  const handleUploadEvidence = async (file: File | undefined) => {
    if (!file) return;
    if (!isFirebaseClientConfigured()) {
      toast.error("Firebase Storage belum dikonfigurasi pada environment frontend.");
      return;
    }

    setUploading(true);
    try {
      const uploaded = await uploadFileToFirebaseStorage(file, "realizations/evidence");
      const meta = await filesApi.registerMetadata({
        storageProvider: StorageProvider.FIREBASE_STORAGE,
        ...uploaded,
        entityType: "budget_realizations",
        entityId: editingItem?.id ?? "draft",
      });
      setEvidenceFileId(meta.id);
      toast.success(`Bukti "${file.name}" berhasil diunggah`);
    } catch (err) {
      toast.error(extractApiErrorMessage(err, "Gagal mengunggah bukti transaksi"));
    } finally {
      setUploading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const payload = {
      projectId,
      rabDocumentId,
      category,
      transactionDate,
      description: description.trim(),
      amount: Number(amount),
      referenceNumber: referenceNumber.trim() || undefined,
      evidenceFileId,
    };

    const parsed = realizationCreateSchema.safeParse(payload);
    if (!parsed.success) {
      toast.error(parsed.error.issues[0]?.message ?? "Data realisasi belum valid");
      return;
    }

    setSaving(true);
    try {
      if (editingItem) {
        await monitoringApi.updateRealization(editingItem.id, parsed.data);
        toast.success("Transaksi realisasi diperbarui");
      } else {
        await monitoringApi.createRealization(parsed.data);
        toast.success("Transaksi realisasi berhasil dicatat");
      }
      onClose();
      await onSaved();
    } catch (err) {
      toast.error(extractApiErrorMessage(err, "Gagal menyimpan transaksi realisasi"));
    } finally {
      setSaving(false);
    }
  };

  const numericAmount = Number(amount);
  const validAmount = Number.isFinite(numericAmount) && numericAmount > 0 ? numericAmount : 0;
  const amountHint =
    amount.trim() !== "" && validAmount > 0
      ? `Nilai terbaca: ${formatCurrency(validAmount)}`
      : undefined;

  const budgetProjection = useMemo(() => {
    const selectedRab = finalRabs.find((r) => r.id === rabDocumentId);
    const projectSum = projectSummaries.find((p) => p.projectId === projectId);
    const plannedBudget = projectSum?.plannedBudget || selectedRab?.grandTotal || 0;
    if (plannedBudget <= 0) return null;

    const existingActual = projectSum?.actualRealization ?? 0;
    const baseActual =
      editingItem && editingItem.projectId === projectId
        ? Math.max(0, existingActual - editingItem.amount)
        : existingActual;
    const projectedActual = baseActual + validAmount;
    const remainingAfter = plannedBudget - projectedActual;
    const absorptionPct = Math.round((projectedActual / plannedBudget) * 1000) / 10;
    const isOver = remainingAfter < 0;
    const isNearLimit = !isOver && absorptionPct >= 85;

    return {
      plannedBudget,
      baseActual,
      projectedActual,
      remainingAfter,
      absorptionPct,
      isOver,
      isNearLimit,
    };
  }, [finalRabs, rabDocumentId, projectSummaries, projectId, editingItem, validAmount]);

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={editingItem ? "Edit Realisasi Biaya" : "Catat Realisasi Biaya Baru"}
      description="Realisasi pengeluaran dicatat terpisah dan hanya dapat dikaitkan ke dokumen RAB berstatus Final."
      maxWidthClassName="max-w-3xl"
      footer={
        <ModalFooter
          className="px-0 py-0 border-0 bg-transparent"
          hint={
            <>
              Tanda <span className="text-destructive font-semibold">*</span> menandakan kolom wajib
              diisi
            </>
          }
        >
          <Button type="button" variant="outline" onClick={onClose} disabled={saving}>
            Batal
          </Button>
          <Button
            type="submit"
            form="realization-form-modal"
            disabled={saving || uploading || projectFinalRabs.length === 0}
          >
            {saving ? "Menyimpan..." : "Simpan Realisasi"}
          </Button>
        </ModalFooter>
      }
    >
      <form id="realization-form-modal" onSubmit={handleSubmit} className="space-y-5">
        <SectionCard
          badge="A"
          title="Referensi Proyek & RAB Final"
          subtitle="Pilih proyek kantor, dokumen RAB Final acuan, serta kategori transaksi"
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Proyek Kantor" htmlFor="real-prj" required className="sm:col-span-2">
              <Select
                id="real-prj"
                value={projectId}
                onChange={(e) => handleProjectChange(e.target.value)}
                required
              >
                <option value="">Pilih Proyek</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.code} — {p.name}
                  </option>
                ))}
              </Select>
            </FormField>

            <FormField
              label="Dokumen RAB Final"
              htmlFor="real-rab"
              required
              className="sm:col-span-2"
              error={
                projectId && projectFinalRabs.length === 0
                  ? "Proyek ini belum memiliki dokumen RAB berstatus Final."
                  : undefined
              }
            >
              <Select
                id="real-rab"
                value={rabDocumentId}
                onChange={(e) => setRabDocumentId(e.target.value)}
                required
              >
                <option value="">Pilih RAB Final</option>
                {projectFinalRabs.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.documentNumber} — {r.title} ({formatCurrency(r.grandTotal)})
                  </option>
                ))}
              </Select>
            </FormField>

            <FormField label="Kategori Realisasi" htmlFor="real-cat" required>
              <Select id="real-cat" value={category} onChange={(e) => setCategory(e.target.value)}>
                {REALIZATION_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </Select>
            </FormField>

            <FormField label="Tanggal Transaksi" htmlFor="real-date" required>
              <Input
                id="real-date"
                type="date"
                value={transactionDate}
                onChange={(e) => setTransactionDate(e.target.value)}
                required
              />
            </FormField>
          </div>
        </SectionCard>

        <SectionCard
          badge="B"
          title="Nilai Transaksi & Bukti Dokumen"
          subtitle="Masukkan nominal pengeluaran aktual, nomor referensi kwitansi, dan lampiran bukti"
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Nominal (IDR)" htmlFor="real-amount" required hint={amountHint}>
              <Input
                id="real-amount"
                type="number"
                step="any"
                min="1"
                placeholder="Mis. 2500000"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                required
              />
            </FormField>

            <FormField label="No. Referensi / Kwitansi" htmlFor="real-ref">
              <Input
                id="real-ref"
                value={referenceNumber}
                onChange={(e) => setReferenceNumber(e.target.value)}
                placeholder="INV / PO / BKK (opsional)"
              />
            </FormField>

            {budgetProjection && (
              <div
                className={
                  budgetProjection.isOver
                    ? "sm:col-span-2 rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-xs space-y-1.5"
                    : budgetProjection.isNearLimit
                      ? "sm:col-span-2 rounded-lg border border-amber-400/60 bg-amber-50/80 dark:bg-amber-950/30 p-3 text-xs space-y-1.5"
                      : "sm:col-span-2 rounded-lg border border-blue-200 dark:border-blue-900 bg-blue-50/50 dark:bg-blue-950/25 p-3 text-xs space-y-1.5"
                }
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold flex items-center gap-1.5">
                    {budgetProjection.isOver ? (
                      <>
                        <AlertTriangle className="h-3.5 w-3.5 text-destructive shrink-0" />
                        <span className="text-destructive">
                          Peringatan Overbudget — Melebihi Plafon RAB
                        </span>
                      </>
                    ) : budgetProjection.isNearLimit ? (
                      <>
                        <AlertTriangle className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                        <span className="text-amber-800 dark:text-amber-200">
                          Mendekati Batas Plafon RAB ({budgetProjection.absorptionPct}%)
                        </span>
                      </>
                    ) : (
                      <>
                        <ShieldCheck className="h-3.5 w-3.5 text-primary shrink-0" />
                        <span className="text-foreground">
                          Kontrol Plafon Anggaran ({budgetProjection.absorptionPct}% terserap)
                        </span>
                      </>
                    )}
                  </span>
                  <span className="font-mono tabular-nums font-bold">
                    {budgetProjection.isOver
                      ? `-${formatCurrency(Math.abs(budgetProjection.remainingAfter))}`
                      : `Sisa ${formatCurrency(budgetProjection.remainingAfter)}`}
                  </span>
                </div>
                <div className="flex flex-wrap justify-between gap-2 text-[11px] text-muted-foreground">
                  <span>Pagu RAB: {formatCurrency(budgetProjection.plannedBudget)}</span>
                  <span>
                    Proyeksi Total Realisasi: {formatCurrency(budgetProjection.projectedActual)}
                  </span>
                </div>
              </div>
            )}

            <FormField label="Keterangan Pengeluaran" htmlFor="real-desc" required className="sm:col-span-2">
              <Textarea
                id="real-desc"
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Uraian pengeluaran aktual barang, perangkat, atau jasa..."
                required
              />
            </FormField>

            <FormField label="Bukti Dokumen (Opsional)" className="sm:col-span-2">
              <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-border/80 bg-slate-50/70 dark:bg-muted/20 px-4 py-3 text-xs font-medium hover:bg-muted/40 transition-colors">
                <Upload className="h-4 w-4 text-primary" />
                <span>
                  {uploading
                    ? "Mengunggah bukti..."
                    : evidenceFileId
                      ? "Bukti terlampir (klik untuk ganti)"
                      : "Unggah foto struk / PDF invoice"}
                </span>
                <input
                  type="file"
                  className="hidden"
                  disabled={uploading}
                  onChange={(e) => void handleUploadEvidence(e.target.files?.[0])}
                />
              </label>
            </FormField>
          </div>
        </SectionCard>
      </form>
    </Modal>
  );
}
