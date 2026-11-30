import { cert, getApp, getApps, initializeApp, type App } from "firebase-admin/app";
import { getAuth, type Auth } from "firebase-admin/auth";
import { getFirestore, type Firestore } from "firebase-admin/firestore";
import { getStorage, type Storage } from "firebase-admin/storage";
import { loadEnvironment } from "./environment.js";
import { AppError } from "../utils/AppError.js";

export function normalizePrivateKey(rawKey?: string): string | undefined {
  if (!rawKey) return undefined;
  let key = rawKey.trim();

  // If user pasted the whole JSON file or an object containing private_key
  if (key.startsWith("{") && key.includes("private_key")) {
    try {
      const parsed = JSON.parse(key);
      if (parsed.private_key) {
        key = parsed.private_key;
      }
    } catch {
      // ignore JSON parse error
    }
  }

  // Strip leading label if user pasted `"private_key": "..."`
  const labelMatch = key.match(/"?private_key"?\s*:\s*"?([^"]+)"?/);
  if (labelMatch && labelMatch[1] && (labelMatch[1].includes("MIIE") || labelMatch[1].includes("PRIVATE KEY"))) {
    key = labelMatch[1];
  }

  // Strip surrounding quotes
  while (
    (key.startsWith('"') && key.endsWith('"')) ||
    (key.startsWith("'") && key.endsWith("'"))
  ) {
    key = key.slice(1, -1).trim();
  }

  // Convert all escaped newlines and CRLF variants first
  key = key
    .replace(/\\r\\n/g, "\n")
    .replace(/\\\\n/g, "\n")
    .replace(/\\n/g, "\n")
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n");

  // Extract exactly the PEM block from -----BEGIN to -----END
  const beginMarker = "-----BEGIN PRIVATE KEY-----";
  const endMarker = "-----END PRIVATE KEY-----";
  const beginIdx = key.indexOf(beginMarker);
  const endIdx = key.indexOf(endMarker);

  if (beginIdx !== -1 && endIdx !== -1) {
    key = key.substring(beginIdx, endIdx + endMarker.length);
  } else {
    // If user pasted only the base64 body (starting with MIIE...), auto-wrap with PEM headers!
    if (!key.includes(beginMarker)) {
      key = `${beginMarker}\n${key}`;
    }
    if (!key.includes(endMarker)) {
      key = `${key}\n${endMarker}`;
    }
  }

  // Ensure clean unix newlines and no trailing backslashes
  key = key.replace(/\\\n/g, "\n").trim();

  return key;
}

export function isFirebaseAdminConfigured(): boolean {
  const env = loadEnvironment();
  if (env.USE_FIREBASE_EMULATOR && env.NODE_ENV !== "production") {
    return true;
  }
  return Boolean(
    env.FIREBASE_PROJECT_ID &&
    env.FIREBASE_CLIENT_EMAIL &&
    normalizePrivateKey(env.FIREBASE_PRIVATE_KEY),
  );
}

export function getFirebaseAdminApp(): App {
  if (getApps().length > 0) {
    return getApp();
  }

  const env = loadEnvironment();

  if (env.USE_FIREBASE_EMULATOR && env.NODE_ENV !== "production") {
    process.env.FIRESTORE_EMULATOR_HOST = env.FIRESTORE_EMULATOR_HOST;
    process.env.FIREBASE_AUTH_EMULATOR_HOST = env.FIREBASE_AUTH_EMULATOR_HOST;
    process.env.FIREBASE_STORAGE_EMULATOR_HOST = env.FIREBASE_STORAGE_EMULATOR_HOST;

    const projectId = env.FIREBASE_PROJECT_ID || "demo-rab-management";
    return initializeApp({
      projectId,
      storageBucket: env.FIREBASE_STORAGE_BUCKET || `${projectId}.appspot.com`,
    });
  }

  const privateKey = normalizePrivateKey(env.FIREBASE_PRIVATE_KEY);
  if (!env.FIREBASE_PROJECT_ID || !env.FIREBASE_CLIENT_EMAIL || !privateKey) {
    throw new AppError(
      "Konfigurasi Firebase Admin belum lengkap pada environment variables",
      500,
      "FIREBASE_CONFIG_MISSING",
    );
  }

  try {
    return initializeApp({
      credential: cert({
        projectId: env.FIREBASE_PROJECT_ID,
        clientEmail: env.FIREBASE_CLIENT_EMAIL,
        privateKey,
      }),
      storageBucket: env.FIREBASE_STORAGE_BUCKET || `${env.FIREBASE_PROJECT_ID}.appspot.com`,
    });
  } catch (err) {
    const raw = env.FIREBASE_PRIVATE_KEY || "";
    const len = raw.length;
    const preview = raw.length > 50 ? `${raw.slice(0, 25)}...${raw.slice(-25)}` : raw;
    const norm = privateKey || "";
    const normPreview = norm.length > 50 ? `${norm.slice(0, 25)}...${norm.slice(-25)}` : norm;
    throw new AppError(
      `Gagal menginisialisasi kredensial Firebase: ${err instanceof Error ? err.message : String(err)} [rawKey length: ${len}, raw: ${JSON.stringify(preview)}, norm: ${JSON.stringify(normPreview)}]`,
      500,
      "FIREBASE_INIT_ERROR",
    );
  }
}

export function getFirebaseAuth(): Auth {
  return getAuth(getFirebaseAdminApp());
}

export function getFirestoreDb(): Firestore {
  return getFirestore(getFirebaseAdminApp());
}

export function getFirebaseStorage(): Storage {
  return getStorage(getFirebaseAdminApp());
}
