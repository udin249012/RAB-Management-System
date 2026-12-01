import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { ProjectStatus, type Project } from "@rab/shared-types";
import { projectCreateSchema } from "@rab/shared-validation";
import { projectsApi } from "@/services/api/projectsApi";
import { extractApiErrorMessage } from "@/services/api/axiosClient";
import { FormField } from "@/components/shared/FormField";
import { SectionCard } from "@/components/shared/SectionCard";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Modal, ModalFooter } from "@/components/ui/modal";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { PROJECT_STATUS_LABELS } from "./labels";

interface ProjectFormModalProps {
  open: boolean;
  onClose: () => void;
  editingProject: Project | null;
  onSaved: () => Promise<void>;
}

export function ProjectFormModal({
  open,
  onClose,
  editingProject,
  onSaved,
}: ProjectFormModalProps) {
  const [saving, setSaving] = useState(false);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(projectCreateSchema),
    defaultValues: {
      name: "",
      location: "",
      ownerName: "",
      picName: "",
      startDate: "",
      targetEndDate: "",
      description: "",
      status: ProjectStatus.PLANNING,
    },
  });

  useEffect(() => {
    if (!open) return;
    if (editingProject) {
      reset({
        name: editingProject.name,
        location: editingProject.location,
        ownerName: editingProject.ownerName,
        picName: editingProject.picName,
        startDate: editingProject.startDate,
        targetEndDate: editingProject.targetEndDate,
        description: editingProject.description,
        status: editingProject.status,
      });
    } else {
      const today = new Date().toISOString().slice(0, 10);
      reset({
        name: "",
        location: "",
        ownerName: "",
        picName: "",
        startDate: today,
        targetEndDate: today,
        description: "",
        status: ProjectStatus.PLANNING,
      });
    }
  }, [open, editingProject, reset]);

  const onSubmit = async (values: {
    name: string;
    location: string;
    ownerName: string;
    picName: string;
    startDate: string;
    targetEndDate: string;
    description: string;
    status: ProjectStatus;
  }) => {
    setSaving(true);
    try {
      if (editingProject) {
        await projectsApi.update(editingProject.id, values);
        toast.success("Data proyek berhasil diperbarui");
      } else {
        await projectsApi.create({ ...values, documentFileIds: [] });
        toast.success("Proyek baru berhasil dibuat dengan kode otomatis");
      }
      onClose();
      await onSaved();
    } catch (err) {
      toast.error(extractApiErrorMessage(err, "Gagal menyimpan proyek"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={editingProject ? `Edit Proyek Kantor: ${editingProject.code}` : "Tambah Proyek Kantor Baru"}
      description={
        editingProject
          ? "Perbarui informasi divisi pemohon, jadwal pelaksanaan, atau status proyek internal kantor."
          : "Kode proyek kantor dibuat otomatis oleh sistem untuk keperluan penomoran dokumen RAB."
      }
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
          <Button type="submit" form="project-form-modal" disabled={saving}>
            {saving ? "Menyimpan..." : "Simpan Proyek"}
          </Button>
        </ModalFooter>
      }
    >
      <form
        id="project-form-modal"
        onSubmit={handleSubmit(onSubmit)}
        className="space-y-5"
        noValidate
      >
        <SectionCard
          badge="A"
          title="Informasi Proyek & Unit Pemohon"
          subtitle="Identitas proyek internal kantor, ruangan terkait, dan penanggung jawab"
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField
              label="Kode Proyek"
              htmlFor="prj-code-preview"
              hint={
                editingProject
                  ? "Kode proyek bersifat permanen."
                  : "Dibuat otomatis oleh sistem saat disimpan."
              }
            >
              <Input
                id="prj-code-preview"
                value={editingProject ? editingProject.code : "Otomatis oleh sistem (PRJ-YYYY-XXXX)"}
                readOnly
                disabled
                className="bg-muted/60 font-mono text-xs text-muted-foreground cursor-not-allowed"
              />
            </FormField>

            <FormField label="Status Proyek" htmlFor="prj-status" required>
              <Select id="prj-status" {...register("status")}>
                {Object.entries(PROJECT_STATUS_LABELS).map(([key, label]) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                ))}
              </Select>
            </FormField>

            <FormField
              label="Nama Proyek Kantor"
              htmlFor="prj-name"
              required
              error={errors.name?.message}
              className="sm:col-span-2"
            >
              <Input
                id="prj-name"
                placeholder="Renovasi Ruang Rapat Utama & Lounge Kantor"
                {...register("name")}
              />
            </FormField>

            <FormField
              label="Lokasi / Ruangan Kantor"
              htmlFor="prj-location"
              required
              error={errors.location?.message}
            >
              <Input
                id="prj-location"
                placeholder="Lantai 2 — Gedung Kantor Utama"
                {...register("location")}
              />
            </FormField>

            <FormField
              label="Divisi / Unit Kerja Pemohon"
              htmlFor="prj-owner"
              required
              error={errors.ownerName?.message}
            >
              <Input
                id="prj-owner"
                placeholder="Divisi Umum & GA / IT / HR"
                {...register("ownerName")}
              />
            </FormField>

            <FormField
              label="Penanggung Jawab (PIC)"
              htmlFor="prj-pic"
              required
              error={errors.picName?.message}
              className="sm:col-span-2"
            >
              <Input
                id="prj-pic"
                placeholder="Nama PIC / Koordinator Proyek"
                {...register("picName")}
              />
            </FormField>
          </div>
        </SectionCard>

        <SectionCard
          badge="B"
          title="Jadwal & Lingkup Pengadaan"
          subtitle="Periode pelaksanaan serta rincian kebutuhan barang atau renovasi ruangan"
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField
              label="Tanggal Mulai"
              htmlFor="prj-start"
              required
              error={errors.startDate?.message}
            >
              <Input id="prj-start" type="date" {...register("startDate")} />
            </FormField>

            <FormField
              label="Target Selesai"
              htmlFor="prj-end"
              required
              error={errors.targetEndDate?.message}
            >
              <Input id="prj-end" type="date" {...register("targetEndDate")} />
            </FormField>

            <FormField
              label="Deskripsi & Lingkup Pengadaan"
              htmlFor="prj-desc"
              className="sm:col-span-2"
            >
              <Textarea
                id="prj-desc"
                rows={3}
                placeholder="Rincian kebutuhan pengadaan barang, peremajaan fasilitas, atau renovasi ruangan kantor..."
                {...register("description")}
              />
            </FormField>
          </div>
        </SectionCard>
      </form>
    </Modal>
  );
}
