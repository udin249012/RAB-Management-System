import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import type { ColumnDef } from "@tanstack/react-table";
import { Eye, Pencil, Plus, Search, Trash2 } from "lucide-react";
import { toast } from "sonner";
import type { PaginationMeta, Project } from "@rab/shared-types";
import { projectsApi } from "@/services/api/projectsApi";
import { extractApiErrorMessage } from "@/services/api/axiosClient";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { DataTable } from "@/components/shared/DataTable";
import { ErrorState } from "@/components/shared/ErrorState";
import { PageHeader } from "@/components/shared/PageHeader";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { PROJECT_STATUS_LABELS, PROJECT_STATUS_VARIANTS } from "@/features/projects/labels";
import { ProjectFormModal } from "@/features/projects/ProjectFormModal";

export function ProjectsPage() {
  const [items, setItems] = useState<Project[]>([]);
  const [meta, setMeta] = useState<PaginationMeta | undefined>();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");

  const [formOpen, setFormOpen] = useState(false);
  const [editingProject, setEditingProject] = useState<Project | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Project | null>(null);
  const [deleting, setDeleting] = useState(false);

  const fetchProjects = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await projectsApi.list({
        page,
        limit: 15,
        search: search.trim() || undefined,
        status: statusFilter || undefined,
      });
      setItems(res.items);
      setMeta(res.meta);
    } catch (err) {
      setError(extractApiErrorMessage(err, "Gagal memuat daftar RAB"));
    } finally {
      setLoading(false);
    }
  }, [page, search, statusFilter]);

  useEffect(() => {
    void fetchProjects();
  }, [fetchProjects]);

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await projectsApi.remove(deleteTarget.id);
      toast.success("RAB berhasil dihapus");
      setDeleteTarget(null);
      await fetchProjects();
    } catch (err) {
      toast.error(extractApiErrorMessage(err, "Gagal menghapus RAB"));
    } finally {
      setDeleting(false);
    }
  };

  const columns: ColumnDef<Project>[] = [
    {
      accessorKey: "code",
      header: "Kode RAB",
      cell: ({ row }) => (
        <Link
          to={`/projects/${row.original.id}`}
          className="font-mono text-xs font-semibold text-primary hover:underline"
        >
          {row.original.code}
        </Link>
      ),
    },
    {
      accessorKey: "name",
      header: "Nama RAB & Lokasi",
      cell: ({ row }) => (
        <div>
          <Link to={`/projects/${row.original.id}`} className="font-medium hover:underline">
            {row.original.name}
          </Link>
          <p className="text-xs text-muted-foreground">{row.original.location}</p>
        </div>
      ),
    },
    {
      accessorKey: "ownerName",
      header: "Divisi Pemohon & PIC",
      cell: ({ row }) => (
        <div>
          <p className="text-sm font-medium">{row.original.ownerName}</p>
          <p className="text-xs text-muted-foreground">PIC: {row.original.picName}</p>
        </div>
      ),
    },
    {
      id: "schedule",
      header: "Jadwal",
      cell: ({ row }) => (
        <span className="text-xs text-muted-foreground">
          {row.original.startDate} s/d {row.original.targetEndDate}
        </span>
      ),
    },
    {
      accessorKey: "status",
      header: "Status",
      cell: ({ row }) => (
        <Badge variant={PROJECT_STATUS_VARIANTS[row.original.status]}>
          {PROJECT_STATUS_LABELS[row.original.status]}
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
            asChild
            title="Detail RAB"
            aria-label={`Detail RAB ${row.original.name}`}
          >
            <Link to={`/projects/${row.original.id}`}>
              <Eye className="h-4 w-4" />
            </Link>
          </Button>
          <Button
            variant="ghost"
            size="icon"
            title="Edit RAB"
            aria-label={`Edit RAB ${row.original.name}`}
            onClick={() => {
              setEditingProject(row.original);
              setFormOpen(true);
            }}
          >
            <Pencil className="h-4 w-4" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            title="Hapus RAB"
            aria-label={`Hapus RAB ${row.original.name}`}
            onClick={() => setDeleteTarget(row.original)}
          >
            <Trash2 className="h-4 w-4 text-destructive" />
          </Button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Daftar RAB Kantor"
        description="Kelola daftar RAB internal perusahaan, kebutuhan pengadaan barang, renovasi ruangan, dan perhitungan total biayanya."
        actions={
          <Button
            size="sm"
            onClick={() => {
              setEditingProject(null);
              setFormOpen(true);
            }}
          >
            <Plus className="h-4 w-4" />
            Tambah RAB Baru
          </Button>
        }
      />

      <div className="grid gap-2 sm:grid-cols-3 max-w-2xl">
        <div className="relative sm:col-span-2">
          <Search className="h-4 w-4 text-muted-foreground absolute left-3 top-3" />
          <Input
            placeholder="Cari kode, nama RAB, ruangan, divisi pemohon, atau PIC..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            className="pl-9"
          />
        </div>
        <Select
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            setPage(1);
          }}
        >
          <option value="">Semua Status</option>
          {Object.entries(PROJECT_STATUS_LABELS).map(([key, label]) => (
            <option key={key} value={key}>
              {label}
            </option>
          ))}
        </Select>
      </div>

      {error ? (
        <ErrorState message={error} onRetry={fetchProjects} />
      ) : (
        <DataTable
          columns={columns}
          data={items}
          loading={loading}
          pagination={meta}
          onPageChange={setPage}
          emptyTitle="Belum ada RAB internal kantor terdaftar"
          emptyDescription="Tambahkan RAB baru untuk mulai menyusun kebutuhan barang/jasa dari katalog dan menghitung estimasi harganya."
        />
      )}

      <ProjectFormModal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        editingProject={editingProject}
        onSaved={fetchProjects}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
        loading={deleting}
        title="Hapus RAB"
        description={`Yakin ingin menghapus RAB "${deleteTarget?.name}" (${deleteTarget?.code})?`}
      />
    </div>
  );
}

export default ProjectsPage;
