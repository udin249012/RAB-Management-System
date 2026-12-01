import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Image as ImageIcon, Trash2, Upload } from "lucide-react";
import { toast } from "sonner";
import {
  PriceSource,
  StorageProvider,
  type Material,
  type MaterialCategory,
  type Unit,
} from "@rab/shared-types";
import { materialCreateSchema, type MaterialCreateInput } from "@rab/shared-validation";
import { catalogApi } from "@/services/api/catalogApi";
import { filesApi } from "@/services/api/filesApi";
import { extractApiErrorMessage } from "@/services/api/axiosClient";
import { isFirebaseClientConfigured, uploadFileToFirebaseStorage } from "@/services/firebase";
import { formatCurrency, formatDateTime } from "@/utils/formatters";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Modal } from "@/components/ui/modal";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import {
  formatUnitOptionLabel,
  PRICE_SOURCE_LABELS,
  sortCategoriesForCatalog,
  sortUnitsForCatalog,
} from "./labels";

interface MaterialFormModalProps {
  open: boolean;
  onClose: () => void;
  editingItem: Material | null;
  categories: MaterialCategory[];
  units: Unit[];
  onSaved: () => Promise<void>;
}

interface SectionCardProps {
  badge: string;
  title: string;
  subtitle: string;
  children: ReactNode;
}

function SectionCard({ badge, title, subtitle, children }: SectionCardProps) {
  return (
    <section className="rounded-xl border border-border/70 bg-card/80 p-4 sm:p-5 space-y-4">
      <div className="flex items-start gap-3 border-b border-border/50 pb-3">
        <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-primary/10 text-xs font-bold text-primary border border-primary/20">
          {badge}
        </span>
        <div>
          <h3 className="text-xs font-bold uppercase tracking-wider text-foreground">{title}</h3>
          <p className="text-xs text-muted-foreground mt-0.5">{subtitle}</p>
        </div>
      </div>
      {children}
    </section>
  );
}

export function MaterialFormModal({
  open,
  onClose,
  editingItem,
  categories,
  units,
  onSaved,
}: MaterialFormModalProps) {
  const [priceReason, setPriceReason] = useState("");
  const [photoFileId, setPhotoFileId] = useState<string | undefined>();
  const [photoPreviewUrl, setPhotoPreviewUrl] = useState<string | undefined>();
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [saving, setSaving] = useState(false);

  const availableCategories = useMemo(
    () =>
      sortCategoriesForCatalog(
        categories.filter((c) => c.isActive || c.id === editingItem?.categoryId),
      ),
    [categories, editingItem?.categoryId],
  );

  const availableUnits = useMemo(
    () => sortUnitsForCatalog(units.filter((u) => u.isActive || u.id === editingItem?.unitId)),
    [units, editingItem?.unitId],
  );

  const {
    register,
    handleSubmit,
    reset,
    watch,
    setValue,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(materialCreateSchema),
    defaultValues: {
      code: "",
      name: "",
      categoryId: "",
      subcategory: "",
      unitId: "",
      unitPrice: "" as unknown as number,
      priceSource: PriceSource.MANUAL,
      brand: "",
      modelType: "",
      specification: "",
      description: "",
      supplier: "",
      vendorContact: "",
      notes: "",
      isActive: true,
    },
  });

  const watchedPrice = watch("unitPrice");
  const watchedIsActive = watch("isActive") ?? true;

  useEffect(() => {
    if (!open) return;

    if (editingItem) {
      setPriceReason("");
      setPhotoFileId(editingItem.photoFileId);
      setPhotoPreviewUrl(editingItem.photoUrl);
      reset({
        code: editingItem.code,
        name: editingItem.name,
        categoryId: editingItem.categoryId,
        subcategory: editingItem.subcategory ?? "",
        unitId: editingItem.unitId,
        unitPrice: editingItem.unitPrice,
        priceSource: editingItem.priceSource ?? PriceSource.MANUAL,
        brand: editingItem.brand ?? "",
        modelType: editingItem.modelType ?? "",
        specification: editingItem.specification ?? "",
        description: editingItem.description ?? "",
        supplier: editingItem.supplier ?? "",
        vendorContact: editingItem.vendorContact ?? "",
        notes: editingItem.notes ?? "",
        isActive: editingItem.isActive,
      });
    } else {
      setPriceReason("");
      setPhotoFileId(undefined);
      setPhotoPreviewUrl(undefined);
      reset({
        code: "",
        name: "",
        categoryId: "",
        subcategory: "",
        unitId: "",
        unitPrice: "" as unknown as number,
        priceSource: PriceSource.MANUAL,
        brand: "",
        modelType: "",
        specification: "",
        description: "",
        supplier: "",
        vendorContact: "",
        notes: "",
        isActive: true,
      });
    }
  }, [open, editingItem, reset]);

  const handleUploadPhoto = async (file: File | undefined) => {
    if (!file) return;
    if (!isFirebaseClientConfigured()) {
      toast.error("Firebase Storage belum dikonfigurasi pada environment frontend.");
      return;
    }

    setUploadingPhoto(true);
    try {
      const uploaded = await uploadFileToFirebaseStorage(file, "catalog/materials");
      const meta = await filesApi.registerMetadata({
        storageProvider: StorageProvider.FIREBASE_STORAGE,
        ...uploaded,
        entityType: "materials",
        entityId: editingItem?.id ?? "draft",
      });
      setPhotoFileId(meta.id);
      setPhotoPreviewUrl(meta.url);
      toast.success(`Foto "${file.name}" berhasil diunggah`);
    } catch (err) {
      toast.error(extractApiErrorMessage(err, "Gagal mengunggah foto item"));
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleRemovePhoto = () => {
    setPhotoFileId(undefined);
    setPhotoPreviewUrl(undefined);
  };

  const onSubmitForm = async (values: MaterialCreateInput) => {
    setSaving(true);
    try {
      const payload = {
        ...values,
        subcategory: values.subcategory?.trim() || undefined,
        brand: values.brand?.trim() || undefined,
        modelType: values.modelType?.trim() || undefined,
        specification: values.specification?.trim() || undefined,
        description: values.description?.trim() || undefined,
        supplier: values.supplier?.trim() || undefined,
        vendorContact: values.vendorContact?.trim() || undefined,
        notes: values.notes?.trim() || undefined,
        photoFileId,
        photoUrl: photoPreviewUrl,
      };

      if (editingItem) {
        const { code: _keepCode, ...updatePayload } = payload;
        await catalogApi.updateMaterial(editingItem.id, {
          ...updatePayload,
          priceChangeReason: priceReason.trim() || undefined,
        });
        toast.success("Barang / perlengkapan kantor berhasil diperbarui");
      } else {
        const { code: _autoCode, ...createPayload } = payload;
        await catalogApi.createMaterial(createPayload);
        toast.success("Barang / perlengkapan kantor berhasil ditambahkan dengan kode otomatis");
      }
      onClose();
      await onSaved();
    } catch (err) {
      toast.error(extractApiErrorMessage(err, "Gagal menyimpan barang katalog"));
    } finally {
      setSaving(false);
    }
  };

  const numericPrice = Number(watchedPrice);
  const hasValidPreviewPrice =
    watchedPrice !== undefined &&
    String(watchedPrice).trim() !== "" &&
    Number.isFinite(numericPrice) &&
    numericPrice >= 0;

  const autoPriceTimestamp = editingItem
    ? formatDateTime(
        editingItem.priceUpdatedAt ?? editingItem.priceHistory?.[0]?.changedAt ?? editingItem.updatedAt,
      )
    : "Otomatis tercatat saat disimpan";

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={
        editingItem
          ? `Edit Barang / Perlengkapan Kantor (${editingItem.code})`
          : "Tambah Barang / Perlengkapan Kantor"
      }
      description={
        editingItem
          ? "Perbarui spesifikasi, harga satuan, atau informasi vendor. Perubahan tidak mengubah dokumen RAB yang sudah tersimpan."
          : "Lengkapi data barang, spesifikasi teknis, harga satuan, dan informasi vendor untuk kebutuhan RAB kantor."
      }
      maxWidthClassName="max-w-3xl"
      footer={
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xs text-muted-foreground">
            Tanda <span className="text-destructive font-semibold">*</span> menandakan kolom wajib diisi
          </p>
          <div className="flex items-center justify-end gap-2">
            <Button type="button" variant="outline" onClick={onClose} disabled={saving}>
              Batal
            </Button>
            <Button
              type="submit"
              form="material-catalog-form"
              disabled={saving || uploadingPhoto}
            >
              {saving ? "Menyimpan..." : "Simpan"}
            </Button>
          </div>
        </div>
      }
    >
      <form
        id="material-catalog-form"
        onSubmit={handleSubmit(onSubmitForm)}
        className="space-y-5"
        noValidate
      >
        {/* A. INFORMASI UTAMA */}
        <SectionCard
          badge="A"
          title="Informasi Utama"
          subtitle="Identitas dasar barang dan pengelompokan kategori di katalog kantor"
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="mat-code">Kode Item</Label>
              <Input
                id="mat-code"
                value={editingItem ? editingItem.code : "Otomatis oleh sistem (BRG-XXXX)"}
                readOnly
                disabled
                className="bg-muted/60 font-mono text-xs text-muted-foreground cursor-not-allowed"
              />
              <p className="text-[11px] text-muted-foreground">
                {editingItem
                  ? "Kode item bersifat unik dan permanen."
                  : "Kode item unik dibuat otomatis saat data disimpan."}
              </p>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="mat-name">
                Nama Item <span className="text-destructive">*</span>
              </Label>
              <Input
                id="mat-name"
                placeholder="Mis. Kursi Kerja Ergonomis / AC Split Inverter / Switch Hub"
                {...register("name")}
              />
              {errors.name && <p className="text-xs text-destructive">{errors.name.message}</p>}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="mat-cat">
                Kategori <span className="text-destructive">*</span>
              </Label>
              <Select id="mat-cat" {...register("categoryId")}>
                <option value="">Pilih Kategori</option>
                {availableCategories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                  </option>
                ))}
              </Select>
              {errors.categoryId && (
                <p className="text-xs text-destructive">{errors.categoryId.message}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="mat-subcat">Subkategori (Opsional)</Label>
              <Input
                id="mat-subcat"
                placeholder="Mis. Furnitur Ruang Rapat, Perangkat Jaringan, Tata Udara"
                {...register("subcategory")}
              />
              {errors.subcategory && (
                <p className="text-xs text-destructive">{errors.subcategory.message}</p>
              )}
            </div>
          </div>
        </SectionCard>

        {/* B. SPESIFIKASI BARANG */}
        <SectionCard
          badge="B"
          title="Spesifikasi Barang"
          subtitle="Detail merek, tipe model, spesifikasi teknis, keterangan, serta foto referensi"
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="mat-brand">Merek / Brand</Label>
              <Input
                id="mat-brand"
                placeholder="Mis. Informa, Daikin, Cisco, Epson, IKEA"
                {...register("brand")}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="mat-model">Tipe / Model</Label>
              <Input
                id="mat-model"
                placeholder="Mis. Ergotec LX-900 / FTKQ25UVM4 / SG350-28"
                {...register("modelType")}
              />
            </div>

            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="mat-spec">Spesifikasi Teknis</Label>
              <Textarea
                id="mat-spec"
                rows={2}
                placeholder="Mis. Kapasitas 1 PK, Daya 780W, Bahan Mesh Ergonomis, Dimensi 60 x 60 x 115 cm"
                {...register("specification")}
              />
            </div>

            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="mat-desc">Deskripsi / Keterangan</Label>
              <Textarea
                id="mat-desc"
                rows={2}
                placeholder="Keterangan fungsi penggunaan, penempatan ruangan kantor, atau cakupan garansi..."
                {...register("description")}
              />
            </div>

            <div className="space-y-2 sm:col-span-2">
              <Label>Foto Item (Opsional)</Label>
              {photoPreviewUrl ? (
                <div className="flex flex-col gap-3 rounded-xl border border-border/70 bg-muted/20 p-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-center gap-3 min-w-0">
                    <img
                      src={photoPreviewUrl}
                      alt="Preview Foto Barang"
                      className="h-16 w-16 shrink-0 rounded-lg border object-cover bg-white"
                    />
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-foreground truncate">
                        Foto barang terlampir
                      </p>
                      <p className="text-[11px] text-muted-foreground">
                        Klik Ganti Foto untuk memperbarui gambar
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border bg-background px-3 py-1.5 text-xs font-medium hover:bg-secondary">
                      <Upload className="h-3.5 w-3.5 text-primary" />
                      <span>{uploadingPhoto ? "Mengunggah..." : "Ganti Foto"}</span>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        disabled={uploadingPhoto}
                        onChange={(e) => void handleUploadPhoto(e.target.files?.[0])}
                      />
                    </label>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      onClick={handleRemovePhoto}
                      aria-label="Hapus foto item"
                      title="Hapus foto item"
                    >
                      <Trash2 className="h-4 w-4 text-destructive" />
                    </Button>
                  </div>
                </div>
              ) : (
                <label className="flex cursor-pointer flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-border/80 bg-muted/15 px-4 py-4 text-center transition-colors hover:bg-muted/35">
                  <div className="flex items-center gap-2 text-xs font-medium text-foreground">
                    {photoFileId ? (
                      <ImageIcon className="h-4 w-4 text-primary" />
                    ) : (
                      <Upload className="h-4 w-4 text-primary" />
                    )}
                    <span>
                      {uploadingPhoto
                        ? "Mengunggah foto ke penyimpanan..."
                        : photoFileId
                          ? "Foto terunggah (klik untuk mengganti)"
                          : "Pilih atau unggah foto barang (JPG, PNG, WEBP)"}
                    </span>
                  </div>
                  <span className="text-[11px] text-muted-foreground">
                    Opsional — membantu verifikasi barang saat penyusunan RAB
                  </span>
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    disabled={uploadingPhoto}
                    onChange={(e) => void handleUploadPhoto(e.target.files?.[0])}
                  />
                </label>
              )}
            </div>
          </div>
        </SectionCard>

        {/* C. INFORMASI HARGA */}
        <SectionCard
          badge="C"
          title="Informasi Harga"
          subtitle="Satuan hitung, nilai harga acuan (IDR), sumber referensi, dan waktu pembaruan"
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="mat-unit">
                Satuan <span className="text-destructive">*</span>
              </Label>
              <Select id="mat-unit" {...register("unitId")}>
                <option value="">Pilih Satuan</option>
                {availableUnits.map((u) => (
                  <option key={u.id} value={u.id}>
                    {formatUnitOptionLabel(u)}
                  </option>
                ))}
              </Select>
              {errors.unitId && (
                <p className="text-xs text-destructive">{errors.unitId.message}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="mat-price">
                Harga Satuan (IDR) <span className="text-destructive">*</span>
              </Label>
              <Input
                id="mat-price"
                type="number"
                min={0}
                step="any"
                placeholder="Mis. 1850000"
                {...register("unitPrice")}
              />
              {errors.unitPrice ? (
                <p className="text-xs text-destructive">{errors.unitPrice.message}</p>
              ) : (
                hasValidPreviewPrice && (
                  <p className="text-[11px] font-medium text-primary">
                    Nilai terbaca: {formatCurrency(numericPrice)}
                  </p>
                )
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="mat-price-updated">Tanggal Update Harga</Label>
              <Input
                id="mat-price-updated"
                value={autoPriceTimestamp}
                readOnly
                disabled
                className="bg-muted/60 text-xs text-muted-foreground cursor-not-allowed"
              />
              <p className="text-[11px] text-muted-foreground">
                Diperbarui otomatis saat item dibuat atau harga satuan diubah.
              </p>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="mat-price-source">Sumber Harga</Label>
              <Select id="mat-price-source" {...register("priceSource")}>
                {Object.entries(PRICE_SOURCE_LABELS).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </Select>
            </div>

            {editingItem && (
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="mat-reason">Alasan Perubahan Harga (Opsional)</Label>
                <Input
                  id="mat-reason"
                  value={priceReason}
                  onChange={(e) => setPriceReason(e.target.value)}
                  placeholder="Mis. Penyesuaian penawaran resmi vendor kuartal berjalan"
                />
              </div>
            )}
          </div>
        </SectionCard>

        {/* D. INFORMASI TAMBAHAN */}
        <SectionCard
          badge="D"
          title="Informasi Tambahan"
          subtitle="Data rekanan supplier, kontak pengadaan, catatan internal, dan status aktif barang"
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="mat-supplier">Supplier / Vendor</Label>
              <Input
                id="mat-supplier"
                placeholder="Mis. PT Mitra Kantor Nusantara / Toko Sinar Abadi"
                {...register("supplier")}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="mat-vendor-contact">Kontak Vendor (Opsional)</Label>
              <Input
                id="mat-vendor-contact"
                placeholder="Mis. 0812-3456-7890 / sales@vendor.co.id"
                {...register("vendorContact")}
              />
            </div>

            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="mat-notes">Catatan Tambahan (Opsional)</Label>
              <Textarea
                id="mat-notes"
                rows={2}
                placeholder="Mis. Estimasi pengiriman 3 hari kerja, garansi resmi 1 tahun, atau syarat pembayaran..."
                {...register("notes")}
              />
            </div>

            <div className="space-y-2 sm:col-span-2">
              <Label>Status Item</Label>
              <div className="grid gap-2.5 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => setValue("isActive", true, { shouldDirty: true })}
                  aria-pressed={watchedIsActive}
                  className={cn(
                    "flex items-start gap-2.5 rounded-xl border p-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                    watchedIsActive
                      ? "border-primary bg-primary/5"
                      : "border-border/70 hover:bg-muted/30",
                  )}
                >
                  <span
                    className={cn(
                      "mt-0.5 h-3.5 w-3.5 shrink-0 rounded-full border-4",
                      watchedIsActive ? "border-primary bg-white" : "border-muted-foreground/40",
                    )}
                  />
                  <div>
                    <p className="text-sm font-semibold text-foreground">Aktif</p>
                    <p className="text-[11px] text-muted-foreground">
                      Tersedia dan dapat dipilih pada dokumen RAB &amp; AHSP
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setValue("isActive", false, { shouldDirty: true })}
                  aria-pressed={!watchedIsActive}
                  className={cn(
                    "flex items-start gap-2.5 rounded-xl border p-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                    !watchedIsActive
                      ? "border-destructive/60 bg-destructive/5"
                      : "border-border/70 hover:bg-muted/30",
                  )}
                >
                  <span
                    className={cn(
                      "mt-0.5 h-3.5 w-3.5 shrink-0 rounded-full border-4",
                      !watchedIsActive
                        ? "border-destructive bg-white"
                        : "border-muted-foreground/40",
                    )}
                  />
                  <div>
                    <p className="text-sm font-semibold text-foreground">Nonaktif</p>
                    <p className="text-[11px] text-muted-foreground">
                      Disembunyikan dari pilihan baru tanpa merusak RAB lama
                    </p>
                  </div>
                </button>
              </div>
            </div>
          </div>
        </SectionCard>
      </form>
    </Modal>
  );
}
