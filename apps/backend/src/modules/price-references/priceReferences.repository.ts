import type { RegionalPriceEntry } from "@rab/shared-types";
import { FIRESTORE_COLLECTIONS } from "../../config/collections.js";
import { BaseFirestoreRepository } from "../../repositories/base.repository.js";

export class RegionalPriceRepository extends BaseFirestoreRepository<RegionalPriceEntry> {
  constructor() {
    super(FIRESTORE_COLLECTIONS.REGIONAL_PRICES);
  }

  async findAll(): Promise<RegionalPriceEntry[]> {
    const snap = await this.collection.orderBy("name", "asc").get();
    return snap.docs.map((doc) => ({ id: doc.id, ...doc.data() }) as RegionalPriceEntry);
  }
}

export const regionalPriceRepository = new RegionalPriceRepository();
