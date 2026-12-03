import "../config/loadEnv.js";
import { FIRESTORE_COLLECTIONS } from "../config/collections.js";
import { getFirestoreDb } from "../config/firebase.js";
import {
  OFFICE_STARTER_CATEGORIES,
  OFFICE_STARTER_UNITS,
} from "./officeCatalogDefaults.js";

/**
 * Sinkronisasi master kategori barang & satuan kantor ke Firestore secara idempoten
 * tanpa menghapus item katalog maupun snapshot RAB yang sudah tersimpan.
 *
 * Jalankan via:
 *   pnpm --filter @rab/backend seed:catalog
 */
async function main(): Promise<void> {
  const db = getFirestoreDb();
  const now = new Date().toISOString();
  const actor = "system-catalog-sync";

  // 1. Sync Material Categories
  const catCol = db.collection(FIRESTORE_COLLECTIONS.MATERIAL_CATEGORIES);
  const existingCatsSnap = await catCol.get();
  const existingCats = existingCatsSnap.docs.map((doc) => ({
    id: doc.id,
    ...(doc.data() as { code?: string; name?: string; group?: string }),
  }));

  // Perbaiki kategori placeholder lama ("S" / "KAT-01emen") menjadi "Material" agar referensi item tetap utuh
  const legacyTypoCat = existingCats.find(
    (c) => c.code === "KAT-01emen" || c.name?.trim() === "S",
  );
  if (legacyTypoCat) {
    const materialSeed = OFFICE_STARTER_CATEGORIES.find((c) => c.code === "KAT-MAT")!;
    await catCol.doc(legacyTypoCat.id).set(
      {
        code: materialSeed.code,
        name: materialSeed.name,
        group: materialSeed.group,
        isActive: true,
        updatedAt: now,
        updatedBy: actor,
      },
      { merge: true },
    );
    legacyTypoCat.code = materialSeed.code;
    legacyTypoCat.name = materialSeed.name;
  }

  let catUpserted = 0;
  for (const cat of OFFICE_STARTER_CATEGORIES) {
    const matched = existingCats.find(
      (c) =>
        c.id === cat.id ||
        c.code?.toUpperCase() === cat.code.toUpperCase() ||
        c.name?.toLowerCase() === cat.name.toLowerCase(),
    );

    if (matched) {
      await catCol.doc(matched.id).set(
        {
          code: cat.code,
          name: cat.name,
          group: cat.group,
          isActive: true,
          updatedAt: now,
          updatedBy: actor,
        },
        { merge: true },
      );
    } else {
      await catCol.doc(cat.id).set({
        id: cat.id,
        code: cat.code,
        name: cat.name,
        group: cat.group,
        isActive: true,
        createdAt: now,
        updatedAt: now,
        createdBy: actor,
        updatedBy: actor,
      });
    }
    catUpserted += 1;
  }

  // 2. Sync Units
  const unitCol = db.collection(FIRESTORE_COLLECTIONS.UNITS);
  const existingUnitsSnap = await unitCol.get();
  const existingUnits = existingUnitsSnap.docs.map((doc) => ({
    id: doc.id,
    ...(doc.data() as { code?: string; name?: string; symbol?: string }),
  }));

  let unitUpserted = 0;
  for (const unit of OFFICE_STARTER_UNITS) {
    const matched = existingUnits.find(
      (u) =>
        u.id === unit.id ||
        u.code?.toUpperCase() === unit.code.toUpperCase() ||
        u.name?.toLowerCase() === unit.name.toLowerCase(),
    );

    if (matched) {
      await unitCol.doc(matched.id).set(
        {
          code: unit.code,
          name: unit.name,
          symbol: unit.symbol,
          isActive: true,
          updatedAt: now,
          updatedBy: actor,
        },
        { merge: true },
      );
    } else {
      await unitCol.doc(unit.id).set({
        id: unit.id,
        code: unit.code,
        name: unit.name,
        symbol: unit.symbol,
        isActive: true,
        createdAt: now,
        updatedAt: now,
        createdBy: actor,
        updatedBy: actor,
      });
    }
    unitUpserted += 1;
  }

  // Nonaktifkan satuan konstruksi lama (unit-oh) jika tidak termasuk daftar satuan kantor
  const legacyOh = existingUnits.find((u) => u.id === "unit-oh" || u.code === "OH");
  if (legacyOh) {
    await unitCol.doc(legacyOh.id).set(
      {
        isActive: false,
        updatedAt: now,
        updatedBy: actor,
      },
      { merge: true },
    );
  }

  // Hapus kategori ATK & satuan Rim jika ada namun tidak direferensikan item katalog
  const legacyAtk = existingCats.find(
    (c) => c.id === "cat-atk" || c.code?.toUpperCase() === "KAT-ATK",
  );
  if (legacyAtk) {
    const usedByMaterial = await db
      .collection(FIRESTORE_COLLECTIONS.MATERIALS)
      .where("categoryId", "==", legacyAtk.id)
      .limit(1)
      .get();
    if (usedByMaterial.empty) {
      await catCol.doc(legacyAtk.id).delete();
    }
  }

  const legacyRim = existingUnits.find(
    (u) => u.id === "unit-rim" || u.code?.toUpperCase() === "RIM",
  );
  if (legacyRim) {
    const [inMat, inWork, inAhsp] = await Promise.all([
      db.collection(FIRESTORE_COLLECTIONS.MATERIALS).where("unitId", "==", legacyRim.id).limit(1).get(),
      db.collection(FIRESTORE_COLLECTIONS.WORK_ITEMS).where("unitId", "==", legacyRim.id).limit(1).get(),
      db.collection(FIRESTORE_COLLECTIONS.AHSP_COMPONENTS).where("unitId", "==", legacyRim.id).limit(1).get(),
    ]);
    if (inMat.empty && inWork.empty && inAhsp.empty) {
      await unitCol.doc(legacyRim.id).delete();
    }
  }

  console.log(
    `Sinkronisasi katalog selesai: ${catUpserted} kategori dan ${unitUpserted} satuan disiapkan.`,
  );
}

main().catch((error) => {
  console.error("Gagal menyinkronkan katalog kantor:", error);
  process.exit(1);
});
