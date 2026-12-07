import type { AdminUser } from "@rab/shared-types";
import { FIRESTORE_COLLECTIONS } from "../../config/collections.js";
import { BaseFirestoreRepository } from "../../repositories/base.repository.js";

export class AuthRepository extends BaseFirestoreRepository<AdminUser> {
  constructor() {
    super(FIRESTORE_COLLECTIONS.ADMINS);
  }

  async findByUsername(username: string): Promise<AdminUser | null> {
    const normalized = username.trim().toLowerCase();
    const snapshot = await this.collection.where("username", "==", normalized).limit(1).get();
    const doc = snapshot.docs[0];
    if (!doc) return null;
    return { id: doc.id, ...doc.data() } as AdminUser;
  }

  async updateLastLogin(uid: string): Promise<AdminUser | null> {
    return this.update(uid, { lastLoginAt: new Date().toISOString() }, uid);
  }
}

export const authRepository = new AuthRepository();
