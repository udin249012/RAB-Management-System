import type {
  ApiSuccessResponse,
  BangunJakartaCatalogItem,
  BangunJakartaCatalogSourceMode,
  BangunJakartaHspCategory,
  BangunJakartaHspDetail,
  BangunJakartaHspItem,
  CopyBangunJakartaHspResult,
  CopyReferenceMaterialsResult,
  JabodetabekPublicOverview,
  PaginationMeta,
  RegionalPriceEntry,
  RegionalPriceImportResult,
  RegionalPriceItemGroup,
} from "@rab/shared-types";
import type {
  CopyReferenceMaterialsInput,
  RegionalPriceCreateInput,
  RegionalPriceUpdateInput,
} from "@rab/shared-validation";
import { apiClient } from "./axiosClient";

export const priceReferencesApi = {
  async getPublicOverview(): Promise<JabodetabekPublicOverview> {
    const res = await apiClient.get<ApiSuccessResponse<JabodetabekPublicOverview>>(
      "/price-references/public-overview",
    );
    return res.data.data;
  },

  async listPublicCatalog(params: {
    sourceMode: BangunJakartaCatalogSourceMode;
    page?: number;
    limit?: number;
    search?: string;
    kategoriMaterialId?: 1 | 2 | 3;
  }): Promise<{ items: BangunJakartaCatalogItem[]; meta?: PaginationMeta }> {
    const res = await apiClient.get<ApiSuccessResponse<BangunJakartaCatalogItem[]>>(
      "/price-references/public-catalog",
      { params },
    );
    return { items: res.data.data, meta: res.data.meta };
  },

  async listPublicHsp(params: {
    page?: number;
    limit?: number;
    search?: string;
    parentPekerjaanId?: number;
  }): Promise<{ items: BangunJakartaHspItem[]; meta?: PaginationMeta }> {
    const res = await apiClient.get<ApiSuccessResponse<BangunJakartaHspItem[]>>(
      "/price-references/public-hsp",
      { params },
    );
    return { items: res.data.data, meta: res.data.meta };
  },

  async listPublicRegionalPrices(params: {
    page?: number;
    limit?: number;
    regionName?: string;
    itemGroup?: RegionalPriceItemGroup;
    search?: string;
  }): Promise<{ items: RegionalPriceEntry[]; meta?: PaginationMeta }> {
    const res = await apiClient.get<ApiSuccessResponse<RegionalPriceEntry[]>>(
      "/price-references/public-regional",
      { params },
    );
    return { items: res.data.data, meta: res.data.meta };
  },

  async listBangunJakartaCatalog(params: {
    sourceMode: BangunJakartaCatalogSourceMode;
    page?: number;
    limit?: number;
    search?: string;
    kategoriMaterialId?: 1 | 2 | 3;
  }): Promise<{ items: BangunJakartaCatalogItem[]; meta?: PaginationMeta }> {
    const res = await apiClient.get<ApiSuccessResponse<BangunJakartaCatalogItem[]>>(
      "/price-references/bangun-jakarta/katalog",
      { params },
    );
    return { items: res.data.data, meta: res.data.meta };
  },

  async listBangunJakartaHspCategories(): Promise<BangunJakartaHspCategory[]> {
    const res = await apiClient.get<ApiSuccessResponse<BangunJakartaHspCategory[]>>(
      "/price-references/bangun-jakarta/hsp-categories",
    );
    return res.data.data;
  },

  async listBangunJakartaHsp(params: {
    page?: number;
    limit?: number;
    search?: string;
    parentPekerjaanId?: number;
  }): Promise<{ items: BangunJakartaHspItem[]; meta?: PaginationMeta }> {
    const res = await apiClient.get<ApiSuccessResponse<BangunJakartaHspItem[]>>(
      "/price-references/bangun-jakarta/hsp",
      { params },
    );
    return { items: res.data.data, meta: res.data.meta };
  },

  async getBangunJakartaHspDetail(id: number): Promise<BangunJakartaHspDetail> {
    const res = await apiClient.get<ApiSuccessResponse<BangunJakartaHspDetail>>(
      `/price-references/bangun-jakarta/hsp/${id}`,
    );
    return res.data.data;
  },

  async copyMaterialsToCatalog(
    payload: CopyReferenceMaterialsInput,
  ): Promise<CopyReferenceMaterialsResult> {
    const res = await apiClient.post<ApiSuccessResponse<CopyReferenceMaterialsResult>>(
      "/price-references/copy-materials",
      payload,
      { timeout: 60000 },
    );
    return res.data.data;
  },

  async copyBangunJakartaHspToAhsp(hspId: number): Promise<CopyBangunJakartaHspResult> {
    const res = await apiClient.post<ApiSuccessResponse<CopyBangunJakartaHspResult>>(
      "/price-references/copy-hsp",
      { hspId },
      { timeout: 60000 },
    );
    return res.data.data;
  },

  async listRegionalPrices(params: {
    page?: number;
    limit?: number;
    search?: string;
    regionName?: string;
    itemGroup?: RegionalPriceItemGroup;
    year?: number;
  }): Promise<{ items: RegionalPriceEntry[]; meta?: PaginationMeta }> {
    const res = await apiClient.get<ApiSuccessResponse<RegionalPriceEntry[]>>(
      "/price-references/regional",
      { params },
    );
    return { items: res.data.data, meta: res.data.meta };
  },

  async createRegionalPrice(payload: RegionalPriceCreateInput): Promise<RegionalPriceEntry> {
    const res = await apiClient.post<ApiSuccessResponse<RegionalPriceEntry>>(
      "/price-references/regional",
      payload,
    );
    return res.data.data;
  },

  async updateRegionalPrice(
    id: string,
    payload: RegionalPriceUpdateInput,
  ): Promise<RegionalPriceEntry> {
    const res = await apiClient.patch<ApiSuccessResponse<RegionalPriceEntry>>(
      `/price-references/regional/${id}`,
      payload,
    );
    return res.data.data;
  },

  async deleteRegionalPrice(id: string): Promise<void> {
    await apiClient.delete(`/price-references/regional/${id}`);
  },

  async downloadRegionalTemplate(): Promise<Blob> {
    const res = await apiClient.get<Blob>("/price-references/regional/template", {
      responseType: "blob",
    });
    return res.data;
  },

  async importRegionalExcel(file: File): Promise<RegionalPriceImportResult> {
    const formData = new FormData();
    formData.append("file", file);
    const res = await apiClient.post<ApiSuccessResponse<RegionalPriceImportResult>>(
      "/price-references/regional/import",
      formData,
      {
        headers: { "Content-Type": "multipart/form-data" },
        timeout: 60000,
      },
    );
    return res.data.data;
  },
};
