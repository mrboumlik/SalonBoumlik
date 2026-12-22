import { initializeApp } from 'firebase/app';
import {
  getAuth,
  initializeAuth,
  indexedDBLocalPersistence,
  browserLocalPersistence,
  browserSessionPersistence,
  inMemoryPersistence,
  type Auth,
} from 'firebase/auth';
import {
  getFirestore,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  doc,
  getDocFromServer,
  type Firestore,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

// Initialize Firebase App & Named Firestore Database
export const app = initializeApp(firebaseConfig);

function initDb(): Firestore {
  const baseSettings =
    typeof window !== 'undefined'
      ? {
          experimentalAutoDetectLongPolling: true,
          ignoreUndefinedProperties: true,
        }
      : {
          ignoreUndefinedProperties: true,
        };

  if (typeof window !== 'undefined' && typeof indexedDB !== 'undefined') {
    try {
      return initializeFirestore(
        app,
        {
          ...baseSettings,
          localCache: persistentLocalCache({
            tabManager: persistentMultipleTabManager(),
          }),
        },
        firebaseConfig.firestoreDatabaseId
      );
    } catch {
      // Fall back below if IndexedDB or multi-tab persistence is blocked
    }
  }

  try {
    return initializeFirestore(app, baseSettings, firebaseConfig.firestoreDatabaseId);
  } catch {
    // Fallback if Firestore instance was already started
    return getFirestore(app, firebaseConfig.firestoreDatabaseId);
  }
}

function initAuth(): Auth {
  try {
    return initializeAuth(app, {
      persistence: [
        indexedDBLocalPersistence,
        browserLocalPersistence,
        browserSessionPersistence,
        inMemoryPersistence,
      ],
    });
  } catch {
    try {
      return getAuth(app);
    } catch {
      return initializeAuth(app, {
        persistence: inMemoryPersistence,
      });
    }
  }
}

export const FIRESTORE_DATABASE_ID = firebaseConfig.firestoreDatabaseId;
export const db = initDb();
export const auth = initAuth();

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreFailureDiagnostics {
  databaseId: string;
  docPath: string;
  operation: string;
  errorCode: string;
  errorMessage: string;
}

export function extractFirestoreFailure(
  error: unknown,
  operation = 'write',
  docPath = ''
): FirestoreFailureDiagnostics {
  const obj = error as {
    code?: unknown;
    message?: unknown;
    rawMessage?: unknown;
    docPath?: unknown;
    operation?: unknown;
    databaseId?: unknown;
  } | null;

  const rawMessage =
    typeof obj?.rawMessage === 'string' && obj.rawMessage.trim()
      ? obj.rawMessage.trim()
      : error instanceof Error
      ? error.message
      : typeof obj?.message === 'string'
      ? obj.message
      : String(error || 'Firestore operation failed');

  let code = typeof obj?.code === 'string' && obj.code.trim() ? obj.code.trim() : '';
  if (!code && rawMessage) {
    const codeMatch = rawMessage.match(
      /\b(permission-denied|invalid-argument|unavailable|failed-precondition|unauthenticated|resource-exhausted|deadline-exceeded|not-found|aborted|already-exists|cancelled|data-loss|internal|unknown)\b/i
    );
    if (codeMatch?.[1]) {
      code = codeMatch[1].toLowerCase();
    } else if (/insufficient permissions/i.test(rawMessage)) {
      code = 'permission-denied';
    } else if (/offline|network/i.test(rawMessage)) {
      code = 'unavailable';
    }
  }

  return {
    databaseId:
      typeof obj?.databaseId === 'string' && obj.databaseId.trim()
        ? obj.databaseId.trim()
        : FIRESTORE_DATABASE_ID,
    docPath:
      typeof obj?.docPath === 'string' && obj.docPath.trim()
        ? obj.docPath.trim()
        : docPath || 'unknown',
    operation:
      typeof obj?.operation === 'string' && obj.operation.trim()
        ? obj.operation.trim()
        : operation || 'write',
    errorCode: code || 'unknown',
    errorMessage: rawMessage,
  };
}

export function isTransientFirestoreUnavailable(errorOrDiag: unknown): boolean {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return true;
  }
  if (errorOrDiag && typeof errorOrDiag === 'object' && 'errorCode' in errorOrDiag) {
    const diag = errorOrDiag as Partial<FirestoreFailureDiagnostics>;
    const code = String(diag.errorCode || '').toLowerCase();
    const msg = String(diag.errorMessage || '').toLowerCase();
    return (
      code === 'unavailable' ||
      code === 'deadline-exceeded' ||
      code === 'aborted' ||
      code === 'cancelled' ||
      msg.includes('client is offline') ||
      msg.includes('offline')
    );
  }
  const diag = extractFirestoreFailure(errorOrDiag);
  const code = String(diag.errorCode || '').toLowerCase();
  const msg = String(diag.errorMessage || '').toLowerCase();
  return (
    code === 'unavailable' ||
    code === 'deadline-exceeded' ||
    code === 'aborted' ||
    code === 'cancelled' ||
    msg.includes('client is offline') ||
    msg.includes('offline')
  );
}

export interface FirestoreErrorInfo {
  databaseId: string;
  error: string;
  errorCode: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId: string | undefined;
    email: string | null | undefined;
    emailVerified: boolean | undefined;
    isAnonymous: boolean | undefined;
    tenantId: string | null | undefined;
    providerInfo: {
      providerId: string;
      displayName: string | null;
      email: string | null;
      photoUrl: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const diag = extractFirestoreFailure(error, operationType, path || 'unknown');
  const errInfo: FirestoreErrorInfo = {
    databaseId: diag.databaseId,
    error: diag.errorMessage,
    errorCode: diag.errorCode,
    operationType,
    path,
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData.map((provider) => ({
          providerId: provider.providerId,
          displayName: provider.displayName,
          email: provider.email,
          photoUrl: provider.photoURL,
        })) || [],
    },
  };
  console.error('[Firestore] Operation failed:', {
    databaseId: diag.databaseId,
    docPath: diag.docPath,
    operation: diag.operation,
    errorCode: diag.errorCode,
    errorMessage: diag.errorMessage,
    errInfo,
  });
  const enriched = Object.assign(new Error(JSON.stringify(errInfo)), {
    code: diag.errorCode,
    rawMessage: diag.errorMessage,
    docPath: diag.docPath,
    operation: diag.operation,
    databaseId: diag.databaseId,
  });
  throw enriched;
}

function isOfflineOrUnavailableError(err: unknown): boolean {
  if (!(err instanceof Error)) return false;
  const msg = err.message.toLowerCase();
  const code = (err as { code?: unknown }).code;
  return (
    msg.includes('the client is offline') ||
    msg.includes('client is offline') ||
    code === 'unavailable'
  );
}

async function verifyFirestoreEndpointReachable(): Promise<boolean> {
  if (typeof fetch !== 'function') return false;
  try {
    const endpoint = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
      firebaseConfig.projectId
    )}/databases/${encodeURIComponent(
      firebaseConfig.firestoreDatabaseId
    )}/documents/test/connection?key=${encodeURIComponent(firebaseConfig.apiKey)}`;
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer =
      controller && typeof window !== 'undefined'
        ? window.setTimeout(() => controller.abort(), 5000)
        : null;
    try {
      const res = await fetch(endpoint, {
        method: 'GET',
        cache: 'no-store',
        ...(controller ? { signal: controller.signal } : {}),
      });
      // HTTP 200 or 404 (doc not yet created) proves projectId, databaseId, apiKey, and rules are valid
      return res.status === 200 || res.status === 404;
    } finally {
      if (timer !== null && typeof window !== 'undefined') {
        window.clearTimeout(timer);
      }
    }
  } catch {
    return false;
  }
}

async function testConnection() {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    if (typeof window !== 'undefined') {
      const onReconnect = () => {
        window.removeEventListener('online', onReconnect);
        void testConnection();
      };
      window.addEventListener('online', onReconnect, { once: true });
    }
    return;
  }

  const retryDelays = [1500, 3000];
  let lastError: unknown = null;

  for (let attempt = 0; attempt <= retryDelays.length; attempt += 1) {
    try {
      await getDocFromServer(doc(db, 'test', 'connection'));
      return;
    } catch (error) {
      lastError = error;
      if (!isOfflineOrUnavailableError(error)) {
        return;
      }
      if (attempt < retryDelays.length) {
        await new Promise((resolve) => setTimeout(resolve, retryDelays[attempt]));
        if (typeof navigator !== 'undefined' && navigator.onLine === false) {
          return;
        }
      }
    }
  }

  if (isOfflineOrUnavailableError(lastError)) {
    const endpointHealthy = await verifyFirestoreEndpointReachable();
    if (!endpointHealthy) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

void testConnection();

