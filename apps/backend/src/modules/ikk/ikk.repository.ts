import type { IkkRegion } from "@rab/shared-types";
import { FIRESTORE_COLLECTIONS } from "../../config/collections.js";
import { BaseFirestoreRepository } from "../../repositories/base.repository.js";

export class IkkRepository extends BaseFirestoreRepository<IkkRegion> {
  constructor() {
    super(FIRESTORE_COLLECTIONS.IKK_REGIONS);
  }

  async findAll(): Promise<IkkRegion[]> {
    const snap = await this.collection.get();
    return snap.docs
      .map((doc) => ({ id: doc.id, ...doc.data() }) as IkkRegion)
      .sort((a, b) => {
        const provCmp = a.provinceName.localeCompare(b.provinceName, "id");
        if (provCmp !== 0) return provCmp;
        return a.regionName.localeCompare(b.regionName, "id");
      });
  }
}

export const ikkRepository = new IkkRepository();
