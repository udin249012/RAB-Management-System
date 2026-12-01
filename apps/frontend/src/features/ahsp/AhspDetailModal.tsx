import { RefreshCw } from "lucide-react";
import { AhspComponentType, type AhspComponent, type AhspDetail } from "@rab/shared-types";
import { formatCurrency, formatDateTime, formatNumber } from "@/utils/formatters";
import { SectionCard } from "@/components/shared/SectionCard";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Modal, ModalFooter } from "@/components/ui/modal";

interface AhspDetailModalProps {
  detail: AhspDetail | null;
  onClose: () => void;
  onRecalculate: (id: string) => Promise<void>;
  recalculating: boolean;
}

function ComponentSectionTable({
  badge,
  title,
  items,
  subtotal,
}: {
  badge: string;
  title: string;
  items: AhspComponent[];
  subtotal: number;
}) {
  return (
    <SectionCard
      badge={badge}
      title={title}
      subtitle="Rincian koefisien dan subtotal komponen pembentuk harga"
      action={
        <span className="text-sm font-bold text-[#0f2b5c] dark:text-blue-300 tabular-nums">
          {formatCurrency(subtotal)}
        </span>
      }
    >
      {items.length === 0 ? (
        <p className="text-xs text-muted-foreground">
          Tidak ada komponen pada kategori ini.
        </p>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-slate-200/80 dark:border-border/70">
          <table className="w-full text-sm">
            <thead className="border-b bg-slate-50/90 dark:bg-muted/30 text-[11px] uppercase tracking-wider text-muted-foreground">
              <tr>
                <th className="px-4 py-2 text-left">Kode</th>
                <th className="px-4 py-2 text-left">Uraian Komponen</th>
                <th className="px-4 py-2 text-left">Satuan</th>
                <th className="px-4 py-2 text-right">Koefisien</th>
                <th className="px-4 py-2 text-right">Harga Satuan</th>
                <th className="px-4 py-2 text-right">Jumlah Harga</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/70 dark:divide-border/60">
              {items.map((item) => (
                <tr key={item.id}>
                  <td className="px-4 py-2 font-mono text-xs">{item.referenceCode}</td>
                  <td className="px-4 py-2">{item.referenceName}</td>
                  <td className="px-4 py-2">{item.unitSymbol}</td>
                  <td className="px-4 py-2 text-right tabular-nums">{formatNumber(item.coefficient)}</td>
                  <td className="px-4 py-2 text-right tabular-nums">{formatCurrency(item.unitPrice)}</td>
                  <td className="px-4 py-2 text-right font-medium tabular-nums">
                    {formatCurrency(item.subtotal)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </SectionCard>
  );
}

export function AhspDetailModal({
  detail,
  onClose,
  onRecalculate,
  recalculating,
}: AhspDetailModalProps) {
  if (!detail) return null;

  const laborItems = detail.components.filter((c) => c.componentType === AhspComponentType.LABOR);
  const materialItems = detail.components.filter(
    (c) => c.componentType === AhspComponentType.MATERIAL,
  );
  const equipmentItems = detail.components.filter(
    (c) => c.componentType === AhspComponentType.EQUIPMENT,
  );

  return (
    <Modal
      open={Boolean(detail)}
      onClose={onClose}
      title={`${detail.code} — ${detail.name}`}
      description={
        detail.sourceReference ? `Referensi: ${detail.sourceReference}` : "Detail Analisis AHSP"
      }
      maxWidthClassName="max-w-4xl"
      footer={
        <ModalFooter className="px-0 py-0 border-0 bg-transparent">
          <Button type="button" variant="outline" onClick={onClose}>
            Tutup
          </Button>
          <Button
            type="button"
            onClick={() => onRecalculate(detail.id)}
            disabled={recalculating}
          >
            <RefreshCw className={`h-4 w-4 ${recalculating ? "animate-spin" : ""}`} />
            Sinkronkan Harga Katalog
          </Button>
        </ModalFooter>
      }
    >
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200/85 dark:border-border/80 bg-white dark:bg-card p-4 shadow-xs">
          <div className="flex items-center gap-2">
            <Badge>Versi {detail.version}</Badge>
            <StatusBadge variant={detail.isActive ? "default" : "secondary"} dot>
              {detail.isActive ? "Aktif" : "Nonaktif"}
            </StatusBadge>
          </div>
          <div className="text-right">
            <p className="text-xs text-muted-foreground">Total Harga Satuan Pekerjaan</p>
            <p className="text-xl font-bold text-[#0f2b5c] dark:text-blue-300 tabular-nums">
              {formatCurrency(detail.unitPriceTotal)}
            </p>
          </div>
        </div>

        <ComponentSectionTable
          badge="A"
          title="Tenaga Kerja"
          items={laborItems}
          subtotal={detail.laborTotal}
        />
        <ComponentSectionTable
          badge="B"
          title="Bahan / Barang"
          items={materialItems}
          subtotal={detail.materialTotal}
        />
        <ComponentSectionTable
          badge="C"
          title="Peralatan"
          items={equipmentItems}
          subtotal={detail.equipmentTotal}
        />

        {detail.revisionHistory && detail.revisionHistory.length > 0 && (
          <SectionCard
            badge="R"
            title="Riwayat Perubahan Analisis"
            subtitle="Rekam jejak revisi koefisien dan sinkronisasi harga"
          >
            <div className="divide-y divide-border/60">
              {detail.revisionHistory.map((rev, idx) => (
                <div
                  key={idx}
                  className="py-2.5 first:pt-1 last:pb-1 text-xs flex items-center justify-between gap-4"
                >
                  <div>
                    <p className="font-semibold tabular-nums">
                      v{rev.version}: {formatCurrency(rev.previousUnitPriceTotal)} →{" "}
                      {formatCurrency(rev.newUnitPriceTotal)}
                    </p>
                    <p className="text-muted-foreground">
                      {rev.reason || "Pembaruan"} • oleh {rev.changedBy}
                    </p>
                  </div>
                  <span className="text-muted-foreground shrink-0">
                    {formatDateTime(rev.changedAt)}
                  </span>
                </div>
              ))}
            </div>
          </SectionCard>
        )}
      </div>
    </Modal>
  );
}
