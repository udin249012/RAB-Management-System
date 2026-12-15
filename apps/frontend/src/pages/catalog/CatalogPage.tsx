import { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import type { MaterialCategory, Unit } from "@rab/shared-types";
import { catalogApi } from "@/services/api/catalogApi";
import { extractApiErrorMessage } from "@/services/api/axiosClient";
import { cn } from "@/lib/utils";
import { PageHeader } from "@/components/shared/PageHeader";
import { LoadingState } from "@/components/shared/LoadingState";
import { ErrorState } from "@/components/shared/ErrorState";
import { MaterialsTab } from "@/features/catalog/MaterialsTab";
import { CategoriesUnitsTab } from "@/features/catalog/CategoriesUnitsTab";
import { StandardCatalogTab } from "@/features/catalog/StandardCatalogTab";
import { PriceReferenceTab } from "@/features/catalog/PriceReferenceTab";

type CatalogTabKey = "materials" | "references" | "standards" | "acuan";

export function CatalogPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialParam = searchParams.get("tab");
  const initialTab: CatalogTabKey =
    initialParam === "references" || initialParam === "standards" || initialParam === "acuan"
      ? initialParam
      : "materials";

  const [activeTab, setActiveTab] = useState<CatalogTabKey>(initialTab);
  const [units, setUnits] = useState<Unit[]>([]);
  const [materialCategories, setMaterialCategories] = useState<MaterialCategory[]>([]);
  const [loadingRefs, setLoadingRefs] = useState(true);
  const [refError, setRefError] = useState<string | null>(null);

  useEffect(() => {
    const t = searchParams.get("tab");
    if (t === "materials" || t === "references" || t === "standards" || t === "acuan") {
      setActiveTab(t);
    }
  }, [searchParams]);

  const selectTab = (tabKey: CatalogTabKey) => {
    setActiveTab(tabKey);
    if (tabKey === "materials") {
      setSearchParams({});
    } else {
      setSearchParams({ tab: tabKey });
    }
  };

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
    { key: "materials", label: "Daftar Item & Harga" },
    { key: "acuan", label: "Harga Acuan Pemerintah (DKI & Bodetabek)" },
    { key: "references", label: "Kategori & Satuan" },
    { key: "standards", label: "Template Item Standar" },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Master Harga & Katalog"
        description="Kelola daftar barang, peralatan, upah, dan jasa internal serta akses harga acuan resmi DKI Jakarta dan SSH/HSPK Bodetabek."
      />

      <div
        className="rounded-xl border border-slate-200/85 dark:border-border bg-white dark:bg-card p-1.5 shadow-[0_1px_2px_rgba(15,23,42,0.03)] flex gap-1.5 overflow-x-auto"
        role="tablist"
        aria-label="Navigasi master harga dan katalog"
      >
        {tabs.map((tab) => (
          <button
            key={tab.key}
            type="button"
            role="tab"
            aria-selected={activeTab === tab.key}
            onClick={() => selectTab(tab.key)}
            className={cn(
              "px-3.5 py-2 text-xs sm:text-sm font-semibold rounded-lg whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              activeTab === tab.key
                ? "bg-[#0f2b5c] text-white shadow-xs"
                : "text-muted-foreground hover:text-foreground hover:bg-slate-100/80 dark:hover:bg-muted",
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
          {activeTab === "standards" && (
            <StandardCatalogTab
              units={units}
              categories={materialCategories}
              onSyncedCatalog={loadReferences}
            />
          )}
          {activeTab === "acuan" && <PriceReferenceTab onSyncedCatalog={loadReferences} />}
        </>
      )}
    </div>
  );
}

export default CatalogPage;
