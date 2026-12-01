import { useEffect, useState } from "react";
import { toast } from "sonner";
import type { AhspAnalysis, WorkItem } from "@rab/shared-types";
import { ahspApi } from "@/services/api/ahspApi";
import { extractApiErrorMessage } from "@/services/api/axiosClient";
import { FormField } from "@/components/shared/FormField";
import { SectionCard } from "@/components/shared/SectionCard";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Modal, ModalFooter } from "@/components/ui/modal";
import { Select } from "@/components/ui/select";

interface AhspCopyModalProps {
  source: AhspAnalysis | null;
  workItems: WorkItem[];
  onClose: () => void;
  onCopied: () => Promise<void>;
}

export function AhspCopyModal({ source, workItems, onClose, onCopied }: AhspCopyModalProps) {
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [workItemId, setWorkItemId] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!source) return;
    setCode(`${source.code}-COPY`);
    setName(`${source.name} (Salinan)`);
    setWorkItemId(source.workItemId);
  }, [source]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!source) return;
    setSaving(true);
    try {
      await ahspApi.copy(source.id, {
        code: code.trim(),
        name: name.trim() || undefined,
        workItemId: workItemId || undefined,
      });
      toast.success("Analisis AHSP berhasil disalin");
      onClose();
      await onCopied();
    } catch (err) {
      toast.error(extractApiErrorMessage(err, "Gagal menyalin analisis AHSP"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={Boolean(source)}
      onClose={onClose}
      title={`Salin Analisis: ${source?.code ?? ""}`}
      description="Duplikasi struktur koefisien AHSP ke item pekerjaan atau jasa baru."
      maxWidthClassName="max-w-lg"
      footer={
        <ModalFooter className="px-0 py-0 border-0 bg-transparent">
          <Button type="button" variant="outline" onClick={onClose} disabled={saving}>
            Batal
          </Button>
          <Button type="submit" form="ahsp-copy-form" disabled={saving}>
            {saving ? "Menyalin..." : "Salin AHSP"}
          </Button>
        </ModalFooter>
      }
    >
      <form id="ahsp-copy-form" onSubmit={handleSubmit}>
        <SectionCard
          badge="A"
          title="Identitas Salinan Analisis"
          subtitle="Tentukan kode baru, nama analisis, dan pekerjaan tujuan"
        >
          <div className="space-y-4">
            <FormField label="Kode AHSP Baru" htmlFor="copy-code" required>
              <Input
                id="copy-code"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                required
              />
            </FormField>
            <FormField label="Nama Analisis Baru" htmlFor="copy-name" required>
              <Input
                id="copy-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
            </FormField>
            <FormField label="Pekerjaan Tujuan" htmlFor="copy-work">
              <Select id="copy-work" value={workItemId} onChange={(e) => setWorkItemId(e.target.value)}>
                {workItems.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.code} — {w.name}
                  </option>
                ))}
              </Select>
            </FormField>
          </div>
        </SectionCard>
      </form>
    </Modal>
  );
}
