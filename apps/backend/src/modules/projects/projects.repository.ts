import type { Project } from "@rab/shared-types";
import { FIRESTORE_COLLECTIONS } from "../../config/collections.js";
import { getFirestoreDb } from "../../config/firebase.js";
import { BaseFirestoreRepository } from "../../repositories/base.repository.js";

export class ProjectRepository extends BaseFirestoreRepository<Project> {
  constructor() {
    super(FIRESTORE_COLLECTIONS.PROJECTS);
  }

  async findAll(): Promise<Project[]> {
    const snap = await this.collection.orderBy("updatedAt", "desc").get();
    return snap.docs.map((doc) => ({ id: doc.id, ...doc.data() }) as Project);
  }

  async isReferenced(projectId: string): Promise<boolean> {
    const db = getFirestoreDb();
    const [rabSnap, realizationSnap] = await Promise.all([
      db
        .collection(FIRESTORE_COLLECTIONS.RAB_DOCUMENTS)
        .where("projectId", "==", projectId)
        .limit(1)
        .get(),
      db
        .collection(FIRESTORE_COLLECTIONS.BUDGET_REALIZATIONS)
        .where("projectId", "==", projectId)
        .limit(1)
        .get(),
    ]);
    return !rabSnap.empty || !realizationSnap.empty;
  }

  async deleteCascadeReferences(projectId: string): Promise<void> {
    const db = getFirestoreDb();
    const [rabSnap, realizationSnap] = await Promise.all([
      db.collection(FIRESTORE_COLLECTIONS.RAB_DOCUMENTS).where("projectId", "==", projectId).get(),
      db
        .collection(FIRESTORE_COLLECTIONS.BUDGET_REALIZATIONS)
        .where("projectId", "==", projectId)
        .get(),
    ]);

    for (const rabDoc of rabSnap.docs) {
      const itemsSnap = await db
        .collection(FIRESTORE_COLLECTIONS.RAB_ITEMS)
        .where("rabId", "==", rabDoc.id)
        .get();
      for (const itemDoc of itemsSnap.docs) {
        await db.collection(FIRESTORE_COLLECTIONS.RAB_ITEMS).doc(itemDoc.id).delete();
      }
      await db.collection(FIRESTORE_COLLECTIONS.RAB_DOCUMENTS).doc(rabDoc.id).delete();
    }

    for (const realDoc of realizationSnap.docs) {
      await db.collection(FIRESTORE_COLLECTIONS.BUDGET_REALIZATIONS).doc(realDoc.id).delete();
    }
  }
}

export const projectRepository = new ProjectRepository();
