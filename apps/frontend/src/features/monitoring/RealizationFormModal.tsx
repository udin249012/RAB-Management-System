import { useEffect, useMemo, useState } from "react";
import { Upload } from "lucide-react";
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
  defaultProjectId?: string;
  lockProject?: boolean;
  onSaved: () => Promise<void>;
}

export function RealizationFormModal({
  open,
  onClose,
  editingItem,
  projects,
  finalRabs,
  defaultProjectId,
  lockProject = false,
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
      const activeRabForItem =
        finalRabs.find(
          (r) =>
            r.status === RabStatus.FINAL &&
            r.projectId === editingItem.projectId &&
            r.id === editingItem.rabDocumentId,
        ) ??
        finalRabs.find(
          (r) => r.status === RabStatus.FINAL && r.projectId === editingItem.projectId,
        );
      setProjectId(editingItem.projectId);
      setRabDocumentId(activeRabForItem?.id ?? editingItem.rabDocumentId);
      setCategory(editingItem.category);
      setTransactionDate(editingItem.transactionDate);
      setAmount(String(editingItem.amount));
      setReferenceNumber(editingItem.referenceNumber ?? "");
      setDescription(editingItem.description);
      setEvidenceFileId(editingItem.evidenceFileId);
    } else {
      const preferredProject =
        defaultProjectId ||
        finalRabs.find((r) => r.status === RabStatus.FINAL)?.projectId ||
        projects[0]?.id ||
        "";
      const defaultRab =
        finalRabs.find((r) => r.status === RabStatus.FINAL && r.projectId === preferredProject)
          ?.id ?? "";
      setProjectId(preferredProject);
      setRabDocumentId(defaultRab);
      setCategory(REALIZATION_CATEGORIES[0]!);
      setTransactionDate(new Date().toISOString().slice(0, 10));
      setAmount("");
      setReferenceNumber("");
      setDescription("");
      setEvidenceFileId(undefined);
    }
  }, [open, editingItem, projects, finalRabs, defaultProjectId]);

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
  const amountHint =
    amount.trim() !== "" && Number.isFinite(numericAmount) && numericAmount > 0
      ? `Nilai terbaca: ${formatCurrency(numericAmount)}`
      : undefined;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={editingItem ? "Edit Realisasi Biaya" : "Catat Realisasi Biaya Baru"}
      description="Catat pengeluaran uang nyata (invoice, nota, atau pembayaran) dan kaitkan ke anggaran proyek."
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
                disabled={lockProject}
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
              label="Dokumen Anggaran Proyek"
              htmlFor="real-rab"
              required
              className="sm:col-span-2"
              error={
                projectId && projectFinalRabs.length === 0
                  ? "Proyek ini belum memiliki item anggaran aktif. Tambahkan minimal 1 barang atau biaya pada Detail Proyek terlebih dahulu."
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
