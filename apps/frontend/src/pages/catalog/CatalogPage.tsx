import { useCallback, useEffect, useState } from "react";
import type { MaterialCategory, Unit } from "@rab/shared-types";
import { catalogApi } from "@/services/api/catalogApi";
import { extractApiErrorMessage } from "@/services/api/axiosClient";
import { cn } from "@/lib/utils";
import { PageHeader } from "@/components/shared/PageHeader";
import { LoadingState } from "@/components/shared/LoadingState";
import { ErrorState } from "@/components/shared/ErrorState";
import { MaterialsTab } from "@/features/catalog/MaterialsTab";
import { CategoriesUnitsTab } from "@/features/catalog/CategoriesUnitsTab";

type CatalogTabKey = "materials" | "references";

export function CatalogPage() {
  const [activeTab, setActiveTab] = useState<CatalogTabKey>("materials");
  const [units, setUnits] = useState<Unit[]>([]);
  const [materialCategories, setMaterialCategories] = useState<MaterialCategory[]>([]);
  const [loadingRefs, setLoadingRefs] = useState(true);
  const [refError, setRefError] = useState<string | null>(null);

  const loadReferences = useCallback(async () => {
    setLoadingRefs(true);
    setRefError(null);
    try {
      const [u, mc] = await Promise.all([
        catalogApi.listUnits(),
        catalogApi.listMaterialCategories(),
      ]);
      setUnits(u);
      setMaterialCategories(mc);
    } catch (err) {
      setRefError(extractApiErrorMessage(err, "Gagal memuat data referensi katalog"));
    } finally {
      setLoadingRefs(false);
    }
  }, []);

  useEffect(() => {
    void loadReferences();
  }, [loadReferences]);

  const tabs: Array<{ key: CatalogTabKey; label: string }> = [
    { key: "materials", label: "Barang & Perlengkapan" },
    { key: "references", label: "Kategori & Satuan" },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Katalog Barang & Perlengkapan Kantor"
        description="Kelola master data katalog furnitur, perlengkapan IT, fasilitas gedung, kategori, dan satuan."
      />

      <div className="border-b flex gap-2 overflow-x-auto" role="tablist">
        {tabs.map((tab) => (
          <button
            key={tab.key}
            type="button"
            role="tab"
            aria-selected={activeTab === tab.key}
            onClick={() => setActiveTab(tab.key)}
            className={cn(
              "px-4 py-2.5 text-sm font-medium border-b-2 whitespace-nowrap transition-colors",
              activeTab === tab.key
                ? "border-primary text-primary"
                : "border-transparent text-muted-foreground hover:text-foreground",
            )}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {loadingRefs ? (
        <LoadingState rows={4} />
      ) : refError ? (
        <ErrorState message={refError} onRetry={loadReferences} />
      ) : (
        <>
          {activeTab === "materials" && (
            <MaterialsTab units={units} categories={materialCategories} />
          )}
          {activeTab === "references" && (
            <CategoriesUnitsTab
              units={units}
              materialCategories={materialCategories}
              onRefresh={loadReferences}
            />
          )}
        </>
      )}
    </div>
  );
}

export default CatalogPage;
