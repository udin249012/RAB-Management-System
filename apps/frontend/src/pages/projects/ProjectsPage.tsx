import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import type { ColumnDef } from "@tanstack/react-table";
import { Eye, Pencil, Plus, Search, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { RabStatus, type PaginationMeta, type Project, type RabDocument } from "@rab/shared-types";
import { projectsApi } from "@/services/api/projectsApi";
import { rabApi } from "@/services/api/rabApi";
import { extractApiErrorMessage } from "@/services/api/axiosClient";
import { formatCurrency } from "@/utils/formatters";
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
  const [rabDocs, setRabDocs] = useState<RabDocument[]>([]);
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

  const rabEstimateMap = useMemo(() => {
    const map = new Map<string, RabDocument>();
    for (const doc of rabDocs) {
      if (doc.status === RabStatus.ARCHIVED || doc.status === RabStatus.REVISION) continue;
      const existing = map.get(doc.projectId);
      if (!existing) {
        map.set(doc.projectId, doc);
      } else if (existing.status !== RabStatus.FINAL && doc.status === RabStatus.FINAL) {
        map.set(doc.projectId, doc);
      } else if (existing.status === doc.status && doc.version > existing.version) {
        map.set(doc.projectId, doc);
      }
    }
    return map;
  }, [rabDocs]);

  const fetchProjects = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [res, rabRes] = await Promise.all([
        projectsApi.list({
          page,
          limit: 15,
          search: search.trim() || undefined,
          status: statusFilter || undefined,
        }),
        rabApi.list({ page: 1, limit: 100 }).catch(() => ({ items: [] as RabDocument[] })),
      ]);
      setItems(res.items);
      setMeta(res.meta);
      setRabDocs(rabRes.items);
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
      id: "estimate",
      header: "Estimasi RAB",
      cell: ({ row }) => {
        const rab = rabEstimateMap.get(row.original.id);
        if (!rab) {
          return (
            <div>
              <span className="font-mono text-sm font-medium text-muted-foreground tabular-nums">
                Rp 0
              </span>
              <p className="text-[11px] text-muted-foreground">Belum ada item</p>
            </div>
          );
        }
        return (
          <div>
            <Link
              to={`/projects/${row.original.id}`}
              className="font-mono text-sm font-bold text-primary hover:underline tabular-nums whitespace-nowrap"
            >
              {formatCurrency(rab.grandTotal)}
            </Link>
            <p className="text-[11px] text-muted-foreground">
              {rab.status === RabStatus.FINAL ? "Aktif di Dashboard" : "Draft"}
            </p>
          </div>
        );
      },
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
            id="rab-list-search"
            name="search"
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
          id="rab-list-status"
          name="status"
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
        description={`Yakin ingin menghapus RAB "${deleteTarget?.name}" (${deleteTarget?.code}) beserta seluruh rincian barang/biaya di dalamnya?`}
      />
    </div>
  );
}

export default ProjectsPage;
