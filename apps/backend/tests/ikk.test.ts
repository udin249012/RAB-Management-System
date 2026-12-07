import ExcelJS from "exceljs";
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AdminRole } from "@rab/shared-types";

const stores: Record<string, Map<string, Record<string, unknown>>> = {
  admins: new Map(),
  company_settings: new Map(),
  ikk_regions: new Map(),
  activity_logs: new Map(),
};

let seq = 0;

vi.mock("../src/config/firebase.js", () => ({
  getFirebaseAuth: () => ({
    verifyIdToken: vi.fn(async () => ({ uid: "admin-1", email: "admin@company.co.id" })),
  }),
  getFirestoreDb: () => ({
    collection: (name: string) => ({
      where: (field: string, _op: string, value: unknown) => ({
        limit: (n: number) => ({
          get: async () => {
            const matched = Array.from(stores[name]?.values() ?? [])
              .filter((d) => d[field] === value)
              .slice(0, n);
            return {
              empty: matched.length === 0,
              docs: matched.map((d) => ({ id: String(d.id), data: () => d })),
            };
          },
        }),
      }),
      get: async () => {
        const docs = Array.from(stores[name]?.values() ?? []);
        return {
          empty: docs.length === 0,
          docs: docs.map((d) => ({ id: String(d.id), data: () => d })),
        };
      },
      doc: (id?: string) => {
        const docId = id ?? `${name}-${++seq}`;
        return {
          id: docId,
          get: async () => {
            const data = stores[name]?.get(docId);
            return { exists: Boolean(data), id: docId, data: () => data };
          },
          set: async (payload: Record<string, unknown>) => {
            stores[name]?.set(docId, payload);
          },
          update: async (fields: Record<string, unknown>) => {
            const existing = stores[name]?.get(docId);
            if (existing) {
              stores[name]?.set(docId, { ...existing, ...fields });
            }
          },
          delete: async () => {
            stores[name]?.delete(docId);
          },
        };
      },
    }),
  }),
}));

import { createApp } from "../src/app.js";

describe("IKK Regional Index API", () => {
  const app = createApp();
  const authHeader = { Authorization: "Bearer valid-admin-token" };

  beforeEach(() => {
    seq = 0;
    for (const store of Object.values(stores)) {
      store.clear();
    }
    stores.admins.set("admin-1", {
      id: "admin-1",
      uid: "admin-1",
      email: "admin@company.co.id",
      displayName: "Admin",
      role: AdminRole.ADMIN,
      isActive: true,
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z",
      createdBy: "system",
      updatedBy: "system",
    });
  });

  it("auto-seeds verified BPS IKK regions on first list and supports CRUD", async () => {
    const listRes = await request(app).get("/api/v1/ikk").set(authHeader);
    expect(listRes.status).toBe(200);
    expect(listRes.body.data.length).toBeGreaterThanOrEqual(20);
    expect(
      listRes.body.data.some((r: { provinceName: string }) => r.provinceName === "DKI Jakarta"),
    ).toBe(true);

    const createRes = await request(app).post("/api/v1/ikk").set(authHeader).send({
      provinceName: "Kalimantan Utara",
      regionName: "Kab. Bulungan",
      ikkScore: 118.4,
      referenceCity: "Kota Surabaya",
      referenceYear: 2025,
    });
    expect(createRes.status).toBe(201);
    expect(createRes.body.data.ikkScore).toBe(118.4);

    const updateRes = await request(app)
      .patch(`/api/v1/ikk/${createRes.body.data.id}`)
      .set(authHeader)
      .send({ ikkScore: 119.1 });
    expect(updateRes.status).toBe(200);
    expect(updateRes.body.data.ikkScore).toBe(119.1);

    const deleteRes = await request(app)
      .delete(`/api/v1/ikk/${createRes.body.data.id}`)
      .set(authHeader);
    expect(deleteRes.status).toBe(200);
  });

  it("downloads IKK Excel template and imports .xlsx rows with upsert", async () => {
    const tplRes = await request(app)
      .get("/api/v1/ikk/template")
      .set(authHeader)
      .buffer(true)
      .parse((response, callback) => {
        const chunks: Buffer[] = [];
        response.on("data", (chunk: Buffer) => chunks.push(chunk));
        response.on("end", () => callback(null, Buffer.concat(chunks)));
      });
    expect(tplRes.status).toBe(200);
    expect(tplRes.headers["content-type"]).toContain("spreadsheetml.sheet");

    const wb = new ExcelJS.Workbook();
    const sheet = wb.addWorksheet("Template IKK Daerah");
    sheet.addRow(["Provinsi", "Kabupaten / Kota", "Skor IKK", "Kota Acuan", "Tahun Rilis"]);
    sheet.addRow(["Maluku", "Kota Ambon", "115,40", "Kota Surabaya", 2025]);
    const buffer = Buffer.from(await wb.xlsx.writeBuffer());

    const importRes = await request(app)
      .post("/api/v1/ikk/import")
      .set(authHeader)
      .attach("file", buffer, {
        filename: "ikk.xlsx",
        contentType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      });
    expect(importRes.status).toBe(200);
    expect(importRes.body.data.createdCount).toBe(1);
  });

  it("requires BPS WebAPI key when calling /api/v1/ikk/sync-bps without key", async () => {
    const prevKey = process.env.BPS_WEB_API_KEY;
    delete process.env.BPS_WEB_API_KEY;
    try {
      const res = await request(app)
        .post("/api/v1/ikk/sync-bps")
        .set(authHeader)
        .send({ domain: "0000", varId: 2515 });
      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe("BPS_API_KEY_REQUIRED");
    } finally {
      if (prevKey !== undefined) process.env.BPS_WEB_API_KEY = prevKey;
    }
  });

  it("auto-discovers IKK varId, saves sync config, and performs lazy daily auto-sync", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes("model=var")) {
        return new Response(
          JSON.stringify({
            status: "OK",
            data: [
              { page: 1, total: 2 },
              [
                { var_id: 128, title: "Indeks Kemahalan Konstruksi" },
                { var_id: 2515, title: "Indeks Kemahalan Konstruksi Kabupaten/Kota" },
              ],
            ],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      if (url.includes("model=th")) {
        return new Response(
          JSON.stringify({
            status: "OK",
            data: [
              { page: 1, total: 1 },
              [{ th_id: 126, th: "2026" }],
            ],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      return new Response(
        JSON.stringify({
          status: "OK",
          var: [{ val: 2515, label: "Indeks Kemahalan Konstruksi Kabupaten/Kota" }],
          vervar: [
            { val: 3173, label: "Kota Jakarta Pusat" },
            { val: 9471, label: "Kota Jayapura" },
          ],
          tahun: [{ val: 126, label: "2026" }],
          turvar: [{ val: 0, label: "Tidak ada" }],
          datacontent: {
            "3173251501260": 131.2,
            "9471251501260": 148.75,
          },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    });

    try {
      const syncRes = await request(app)
        .post("/api/v1/ikk/sync-bps")
        .set(authHeader)
        .send({
          apiKey: "test-bps-key-9876",
          domain: "0000",
          autoSyncEnabled: true,
          saveConfig: true,
        });

      expect(syncRes.status).toBe(200);
      expect(syncRes.body.data.varId).toBe(2515);
      expect(syncRes.body.data.syncedCount).toBe(2);

      const statusRes = await request(app).get("/api/v1/ikk/sync-status").set(authHeader);
      expect(statusRes.status).toBe(200);
      expect(statusRes.body.data.hasApiKey).toBe(true);
      expect(statusRes.body.data.maskedApiKey).toBe("••••9876");
      expect(statusRes.body.data.autoSyncEnabled).toBe(true);
      expect(statusRes.body.data.varId).toBe(2515);

      // Simulate stale lastSyncedAt (> 24 hours ago) to trigger lazy daily auto-sync on GET /ikk
      const currentMeta = stores.company_settings.get("ikk_sync_meta");
      stores.company_settings.set("ikk_sync_meta", {
        ...currentMeta,
        lastSyncedAt: new Date(Date.now() - 25 * 60 * 60 * 1000).toISOString(),
      });
      const callsBefore = fetchSpy.mock.calls.length;

      const listRes = await request(app).get("/api/v1/ikk").set(authHeader);
      expect(listRes.status).toBe(200);
      expect(fetchSpy.mock.calls.length).toBeGreaterThan(callsBefore);
    } finally {
      fetchSpy.mockRestore();
    }
  });
});
