import ExcelJS from "exceljs";
import request from "supertest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AdminRole } from "@rab/shared-types";

const stores: Record<string, Map<string, Record<string, unknown>>> = {
  admins: new Map(),
  units: new Map(),
  material_categories: new Map(),
  materials: new Map(),
  work_categories: new Map(),
  work_items: new Map(),
  ahsp: new Map(),
  ahsp_components: new Map(),
  regional_prices: new Map(),
  activity_logs: new Map(),
};

let seq = 0;

function makeQuery(collectionName: string, filters: Array<{ field: string; value: unknown }> = []) {
  const applyFilters = () => {
    const entries = Array.from(stores[collectionName]?.values() ?? []);
    return entries.filter((doc) => filters.every((f) => doc[f.field] === f.value));
  };

  return {
    where: (field: string, _op: string, value: unknown) =>
      makeQuery(collectionName, [...filters, { field, value }]),
    orderBy: (field: string, dir: "asc" | "desc" = "asc") => ({
      get: async () => {
        const docs = applyFilters().sort((a, b) => {
          const av = String(a[field] ?? "");
          const bv = String(b[field] ?? "");
          return dir === "asc" ? av.localeCompare(bv) : bv.localeCompare(av);
        });
        return {
          empty: docs.length === 0,
          docs: docs.map((d) => ({ id: String(d.id), data: () => d })),
        };
      },
    }),
    limit: (n: number) => ({
      get: async () => {
        const docs = applyFilters().slice(0, n);
        return {
          empty: docs.length === 0,
          docs: docs.map((d) => ({ id: String(d.id), data: () => d })),
        };
      },
    }),
    get: async () => {
      const docs = applyFilters();
      return {
        empty: docs.length === 0,
        docs: docs.map((d) => ({ id: String(d.id), data: () => d })),
      };
    },
  };
}

vi.mock("../src/config/firebase.js", () => ({
  getFirebaseAuth: () => ({
    verifyIdToken: vi.fn(async () => ({ uid: "admin-1", email: "admin@company.co.id" })),
  }),
  getFirestoreDb: () => ({
    collection: (name: string) => ({
      ...makeQuery(name),
      doc: (id?: string) => {
        const docId = id ?? `${name}-${++seq}`;
        return {
          id: docId,
          get: async () => {
            const data = stores[name]?.get(docId);
            return { exists: Boolean(data), id: docId, data: () => data };
          },
          set: async (data: Record<string, unknown>) => {
            stores[name]?.set(docId, { ...data, id: docId });
          },
          update: async (patch: Record<string, unknown>) => {
            const existing = stores[name]?.get(docId) ?? {};
            stores[name]?.set(docId, { ...existing, ...patch, id: docId });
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

describe("Price References API (Bangun Jakarta & Regional SSH)", () => {
  const app = createApp();
  const authHeader = { Authorization: "Bearer test-token" };
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    seq = 0;
    for (const store of Object.values(stores)) store.clear();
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

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it("proxies Bangun Jakarta catalog & HSP endpoints and maps unitPrice/subtotal accurately", async () => {
    globalThis.fetch = vi.fn(async (urlInput: string | URL | Request) => {
      const url = String(urlInput);
      if (url.includes("/katalog")) {
        expect(url).toContain("vendor=hasilsurvei");
        return new Response(
          JSON.stringify({
            success: true,
            data: {
              current_page: 1,
              total: 14020,
              perPage: 15,
              lastPage: 935,
              data: [
                {
                  id: 25566,
                  nama: "Semen Portland 50 Kg",
                  merk: "Tiga Roda",
                  vendor: "Hasil Survey",
                  kategori: "Material",
                  jenis: "Bahan Perekat",
                  satuan: "Sak",
                  wilayah: "JAKARTA SELATAN",
                  harga: "75000",
                  tanggal: "2026",
                },
              ],
            },
          }),
          { status: 200 },
        );
      }

      if (url.includes("/hsp?id=6577")) {
        return new Response(
          JSON.stringify({
            success: true,
            data: {
              id: 6577,
              pekerjaan: "3.9.5.5 Pemasangan 1 m' Plint Ubin Granit",
              reference: "SE DIRJEN Binkon No. 47/SE/Dk/2026",
              total_harga_semua: "106234.77",
              profit: "13856.71",
              presentase_profit: "15",
              parent_pekerjaan: { id: 3, nama: "Arsitektur" },
              satuan: { id: 17, nama: "M" },
              kategori_material: [
                {
                  kategori_material_id: 3,
                  kategori_material_nama: "Tenaga Kerja",
                  detail: [
                    {
                      id: 52792,
                      koefisien: ".0667",
                      kode_material: "L.01",
                      harga_satuan: "14398.53",
                      total_harga: "215870",
                      material: { id: 1, nama_material: "Pekerja" },
                      satuan: { id: 32, nama: "OH" },
                    },
                  ],
                },
                {
                  kategori_material_id: 2,
                  kategori_material_nama: "Material",
                  detail: [
                    {
                      id: 52797,
                      koefisien: "1.704",
                      kode_material: null,
                      harga_satuan: "2556",
                      total_harga: "1500",
                      material: { id: 1153, nama_material: "Semen Portland" },
                      satuan: { id: 7, nama: "Kg" },
                    },
                  ],
                },
              ],
            },
          }),
          { status: 200 },
        );
      }

      return new Response(JSON.stringify({ success: true, data: { data: [] } }), { status: 200 });
    }) as typeof fetch;

    const katRes = await request(app)
      .get("/api/v1/price-references/bangun-jakarta/katalog?sourceMode=survey&search=semen")
      .set(authHeader);
    expect(katRes.status).toBe(200);
    expect(katRes.body.data).toHaveLength(1);
    expect(katRes.body.data[0].unitPrice).toBe(75000);
    expect(katRes.body.meta.total).toBe(14020);

    const hspRes = await request(app)
      .get("/api/v1/price-references/bangun-jakarta/hsp/6577")
      .set(authHeader);
    expect(hspRes.status).toBe(200);
    expect(hspRes.body.data.components).toHaveLength(2);
    expect(hspRes.body.data.components[0]).toMatchObject({
      categoryType: "LABOR",
      name: "Pekerja",
      coefficient: 0.0667,
      unitPrice: 215870,
      subtotal: 14398.53,
    });

    // Copy HSP directly into AHSP library
    const copyHspRes = await request(app)
      .post("/api/v1/price-references/copy-hsp")
      .set(authHeader)
      .send({ hspId: 6577 });
    expect(copyHspRes.status).toBe(201);
    expect(copyHspRes.body.data.ahspCode).toBe("AHSP-BJ-6577");
    expect(copyHspRes.body.data.componentsImported).toBe(2);
    expect(copyHspRes.body.data.laborItemsCreated).toBe(1);
    expect(copyHspRes.body.data.materialsCreated).toBe(1);
    expect(stores.ahsp.size).toBe(1);

    // Calling again is idempotent
    const secondCopyRes = await request(app)
      .post("/api/v1/price-references/copy-hsp")
      .set(authHeader)
      .send({ hspId: 6577 });
    expect(secondCopyRes.status).toBe(200);
    expect(secondCopyRes.body.data.alreadyExisted).toBe(true);
  });

  it("supports copy-materials, regional SSH CRUD, Excel template download, and Excel import", async () => {
    const copyMatRes = await request(app)
      .post("/api/v1/price-references/copy-materials")
      .set(authHeader)
      .send({
        items: [
          {
            code: "BJ-25566",
            name: "Semen Portland 50 Kg",
            unitSymbol: "Sak",
            unitPrice: 75000,
            categoryLabel: "Bahan Perekat",
            brand: "Tiga Roda",
            sourceReference: "Bangun Jakarta DKI 2026",
          },
        ],
      });
    expect(copyMatRes.status).toBe(200);
    expect(copyMatRes.body.data.createdCount).toBe(1);
    expect(stores.materials.size).toBe(1);

    // Regional SSH create & list
    const createRegRes = await request(app)
      .post("/api/v1/price-references/regional")
      .set(authHeader)
      .send({
        regionName: "Kota Depok",
        itemGroup: "MATERIAL",
        code: "SSH-DPK-001",
        name: "Pasir Pasang",
        unitSymbol: "M3",
        unitPrice: 380000,
        year: 2026,
        sourceDocument: "Perwali Depok No. 19 Tahun 2025",
      });
    expect(createRegRes.status).toBe(201);

    const listRegRes = await request(app)
      .get("/api/v1/price-references/regional?regionName=Kota+Depok&search=SSH-DPK-001")
      .set(authHeader);
    expect(listRegRes.status).toBe(200);
    expect(listRegRes.body.data).toHaveLength(1);

    // Excel template download
    const tplRes = await request(app)
      .get("/api/v1/price-references/regional/template")
      .set(authHeader);
    expect(tplRes.status).toBe(200);
    expect(tplRes.headers["content-type"]).toContain("spreadsheetml");

    // Excel import
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet("SSH");
    ws.addRow([
      "Wilayah",
      "Kelompok",
      "Kode",
      "Uraian",
      "Spesifikasi",
      "Satuan",
      "Harga",
      "Tahun",
      "Dokumen",
      "Catatan",
    ]);
    ws.addRow([
      "Kota Bekasi",
      "UPAH",
      "SSH-BKS-010",
      "Tukang Batu",
      "Harian",
      "OH",
      190000,
      2026,
      "Perwali Bekasi No. 28 Tahun 2025",
      "",
    ]);
    const buf = Buffer.from(await wb.xlsx.writeBuffer());

    const importRes = await request(app)
      .post("/api/v1/price-references/regional/import")
      .set(authHeader)
      .attach("file", buf, "ssh-bekasi.xlsx");
    expect(importRes.status).toBe(200);
    expect(importRes.body.data.createdCount).toBe(1);
    expect(stores.regional_prices.size).toBe(2);
  });

  it("exposes public Jabodetabek overview without auth header", async () => {
    globalThis.fetch = vi.fn(async (urlInput: string | URL | Request) => {
      const url = String(urlInput);
      if (url.includes("/hsb")) {
        return new Response(
          JSON.stringify({
            success: true,
            data: {
              data: [
                {
                  id: 951,
                  nama: "Rumah Negara Tipe A",
                  tahun: "2026",
                  luas_bangunan: "280.42",
                  total_harga_satuan: "7050406.61",
                  total_harga: "1977075021.59",
                },
              ],
            },
          }),
          { status: 200 },
        );
      }
      if (url.includes("/katalog")) {
        return new Response(
          JSON.stringify({
            success: true,
            data: {
              data: [
                {
                  id: 25566,
                  nama: "Pipa HDPE DN 48",
                  merk: "Vinilon",
                  kategori: "Material",
                  satuan: "M",
                  wilayah: "JAKARTA SELATAN",
                  harga: "18911100",
                  tanggal: "2026",
                },
              ],
            },
          }),
          { status: 200 },
        );
      }
      return new Response(
        JSON.stringify({
          success: true,
          data: {
            data: [
              {
                id: 6577,
                pekerjaan: "3.9.5.5 Pemasangan Plint Granit",
                reference: "SE DIRJEN Binkon No. 47/SE/Dk/2026",
                total_harga_semua: "106234.77",
                profit: "13856.71",
                presentase_profit: "15",
                parent_pekerjaan: { id: 3, nama: "Arsitektur" },
                satuan: { id: 17, nama: "M" },
              },
            ],
          },
        }),
        { status: 200 },
      );
    }) as typeof fetch;

    const res = await request(app).get("/api/v1/price-references/public-overview");
    expect(res.status).toBe(200);
    expect(res.body.data.umk2026).toHaveLength(9);
    expect(res.body.data.umk2026[0].regionName).toBe("Kota Bekasi");
    expect(res.body.data.dkiHsb[0].name).toBe("Rumah Negara Tipe A");
    expect(res.body.data.sampleMaterials[0].name).toBe("Pipa HDPE DN 48");
    expect(res.body.data.sampleHsp[0].name).toBe("3.9.5.5 Pemasangan Plint Granit");

    const pubCatRes = await request(app).get(
      "/api/v1/price-references/public-catalog?sourceMode=survey&search=pipa",
    );
    expect(pubCatRes.status).toBe(200);
    expect(pubCatRes.body.data[0].name).toBe("Pipa HDPE DN 48");

    const pubHspRes = await request(app).get("/api/v1/price-references/public-hsp?search=plint");
    expect(pubHspRes.status).toBe(200);
    expect(pubHspRes.body.data[0].name).toBe("3.9.5.5 Pemasangan Plint Granit");
  });
});
