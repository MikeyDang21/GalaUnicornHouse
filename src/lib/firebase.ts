import { FirebaseApp, getApps, initializeApp } from 'firebase/app';
import { Auth, GoogleAuthProvider, getAuth } from 'firebase/auth';
import {
  Firestore,
  doc,
  getDocFromServer,
  getFirestore,
  initializeFirestore,
} from 'firebase/firestore';
import appletConfig from '../../firebase-applet-config.json';

interface FirebaseRuntimeConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket: string;
  messagingSenderId: string;
  appId: string;
  firestoreDatabaseId?: string;
}

const envConfig: Partial<FirebaseRuntimeConfig> = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || undefined,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || undefined,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || undefined,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || undefined,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || undefined,
  appId: import.meta.env.VITE_FIREBASE_APP_ID || undefined,
  firestoreDatabaseId: import.meta.env.VITE_FIREBASE_DATABASE_ID || undefined,
};

const rawAppletConfig = appletConfig as Partial<FirebaseRuntimeConfig>;

const resolvedConfig: FirebaseRuntimeConfig = {
  apiKey: envConfig.apiKey ?? rawAppletConfig.apiKey ?? '',
  authDomain: envConfig.authDomain ?? rawAppletConfig.authDomain ?? '',
  projectId: envConfig.projectId ?? rawAppletConfig.projectId ?? '',
  storageBucket: envConfig.storageBucket ?? rawAppletConfig.storageBucket ?? '',
  messagingSenderId: envConfig.messagingSenderId ?? rawAppletConfig.messagingSenderId ?? '',
  appId: envConfig.appId ?? rawAppletConfig.appId ?? '',
  firestoreDatabaseId:
    envConfig.firestoreDatabaseId ?? rawAppletConfig.firestoreDatabaseId ?? '',
};

export const isFirebaseConfigured = Boolean(
  resolvedConfig.apiKey &&
    resolvedConfig.projectId &&
    resolvedConfig.appId &&
    resolvedConfig.projectId !== 'remixed-project-id'
);

let app: FirebaseApp | null = null;
let dbInstance: Firestore | null = null;
let authInstance: Auth | null = null;

function initFirestoreClient(
  firebaseAppInstance: FirebaseApp,
  databaseId?: string
): Firestore {
  const settings = {
    experimentalAutoDetectLongPolling: true,
    ignoreUndefinedProperties: true,
  };
  try {
    return databaseId
      ? initializeFirestore(firebaseAppInstance, settings, databaseId)
      : initializeFirestore(firebaseAppInstance, settings);
  } catch {
    return databaseId
      ? getFirestore(firebaseAppInstance, databaseId)
      : getFirestore(firebaseAppInstance);
  }
}

if (isFirebaseConfigured) {
  try {
    app = getApps().length > 0 ? getApps()[0] : initializeApp(resolvedConfig);
    dbInstance = initFirestoreClient(app, resolvedConfig.firestoreDatabaseId);
    authInstance = getAuth(app);
  } catch (err) {
    console.error('Firebase initialization failed, falling back to local data:', err);
    app = null;
    dbInstance = null;
    authInstance = null;
  }
}

export const firebaseApp = app;
export const db = dbInstance;
export const auth = authInstance;
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export const ADMIN_EMAILS = [
  'locdanghuynhtan1@gmail.com',
  'mikeydang735@gmail.com',
  'phuongnhdse182276@fpt.edu.vn',
  'suongltkse180233@fpt.edu.vn',
] as const;

export function isAuthorizedAdminEmail(email?: string | null): boolean {
  if (!email) return false;
  const normalized = email.trim().toLowerCase();
  return ADMIN_EMAILS.some((allowed) => allowed.toLowerCase() === normalized);
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function buildFirestoreErrorInfo(
  error: unknown,
  operationType: OperationType,
  path: string | null
): FirestoreErrorInfo {
  const currentUser = authInstance?.currentUser;
  return {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: currentUser?.uid ?? null,
      email: currentUser?.email ?? null,
      emailVerified: currentUser?.emailVerified ?? null,
      isAnonymous: currentUser?.isAnonymous ?? null,
      tenantId: currentUser?.tenantId ?? null,
      providerInfo:
        currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo = buildFirestoreErrorInfo(error, operationType, path);
  const serialized = JSON.stringify(errInfo);
  console.error('Firestore Error: ', serialized);
  throw new Error(serialized);
}

let connectionCheckPromise: Promise<boolean> | null = null;

export async function testConnection(): Promise<boolean> {
  if (!dbInstance) return false;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return false;
  }
  if (!connectionCheckPromise) {
    const firestoreDb = dbInstance;
    connectionCheckPromise = getDocFromServer(doc(firestoreDb, 'settings', 'music'))
      .then(() => true)
      .catch((error) => {
        if (
          error instanceof Error &&
          error.message.toLowerCase().includes('the client is offline')
        ) {
          console.warn('Firestore server check: client is offline.');
        }
        return false;
      });
  }
  return connectionCheckPromise;
}
