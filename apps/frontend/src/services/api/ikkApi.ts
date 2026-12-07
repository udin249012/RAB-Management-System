import type {
  ApiSuccessResponse,
  IkkBpsSyncResult,
  IkkImportResult,
  IkkRegion,
  IkkSyncStatus,
} from "@rab/shared-types";
import type {
  IkkBpsConfigInput,
  IkkBpsSyncInput,
  IkkRegionCreateInput,
  IkkRegionUpdateInput,
} from "@rab/shared-validation";
import { apiClient } from "./axiosClient";

export const ikkApi = {
  async list(): Promise<IkkRegion[]> {
    const res = await apiClient.get<ApiSuccessResponse<IkkRegion[]>>("/ikk");
    return res.data.data;
  },

  async getSyncStatus(): Promise<IkkSyncStatus> {
    const res = await apiClient.get<ApiSuccessResponse<IkkSyncStatus>>("/ikk/sync-status");
    return res.data.data;
  },

  async updateSyncConfig(payload: IkkBpsConfigInput): Promise<IkkSyncStatus> {
    const res = await apiClient.put<ApiSuccessResponse<IkkSyncStatus>>(
      "/ikk/sync-config",
      payload,
    );
    return res.data.data;
  },

  async create(payload: IkkRegionCreateInput): Promise<IkkRegion> {
    const res = await apiClient.post<ApiSuccessResponse<IkkRegion>>("/ikk", payload);
    return res.data.data;
  },

  async update(id: string, payload: IkkRegionUpdateInput): Promise<IkkRegion> {
    const res = await apiClient.patch<ApiSuccessResponse<IkkRegion>>(`/ikk/${id}`, payload);
    return res.data.data;
  },

  async remove(id: string): Promise<void> {
    await apiClient.delete(`/ikk/${id}`);
  },

  async downloadTemplate(): Promise<Blob> {
    const res = await apiClient.get<Blob>("/ikk/template", { responseType: "blob" });
    return res.data;
  },

  async importExcel(file: File): Promise<IkkImportResult> {
    const formData = new FormData();
    formData.append("file", file);
    const res = await apiClient.post<ApiSuccessResponse<IkkImportResult>>(
      "/ikk/import",
      formData,
      {
        headers: { "Content-Type": "multipart/form-data" },
        timeout: 60000,
      },
    );
    return res.data.data;
  },

  async syncBps(payload: IkkBpsSyncInput): Promise<IkkBpsSyncResult> {
    const res = await apiClient.post<ApiSuccessResponse<IkkBpsSyncResult>>(
      "/ikk/sync-bps",
      payload,
      { timeout: 60000 },
    );
    return res.data.data;
  },
};
