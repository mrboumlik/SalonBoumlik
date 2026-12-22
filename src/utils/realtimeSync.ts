// Resilient Real-Time Firestore Synchronization & Cross-Tab Recovery Helper
// Compatible with modern Chrome/Safari PWAs as well as legacy Chromium (Win7 / Supermium).

import { useEffect, useState } from 'react';
import { isQuotaSoftCapReached } from './firestoreQuotaStore';

export type RealtimeSyncScope =
  | 'all'
  | 'bookings'
  | 'caisse'
  | 'credits'
  | 'crm'
  | 'roster'
  | 'profiles'
  | 'schedules'
  | 'shifts'
  | 'pricing'
  | 'settings'
  | 'waitlist'
  | 'reviews';

const SYNC_CHANNEL_NAME = 'salon_boumlik_rt_sync_v1';
const SYNC_STORAGE_PING_KEY = 'salon_boumlik_rt_ping_v1';
const AUTO_WAKE_COOLDOWN_MS = 5 * 1000; // 5 seconds between automatic focus/visibility refreshes
const ONLINE_RECOVERY_COOLDOWN_MS = 2 * 1000; // 2s cooldown on reconnect

type RefreshHandler = () => void | Promise<void>;
type SyncHintListener = (scope: RealtimeSyncScope) => void;

export interface RealtimeCollectionSyncEntry {
  key: string;
  fromServer: boolean;
  lastSyncedAtMs: number;
  docCount: number;
  error: string | null;
}

export interface RealtimeSyncSummary {
  allSyncedFromServer: boolean;
  anyFromServer: boolean;
  anyError: boolean;
  isOffline: boolean;
  lastSyncedAtMs: number;
  byKey: Record<string, RealtimeCollectionSyncEntry>;
}

const refreshHandlers = new Map<string, { scope: RealtimeSyncScope; handler: RefreshHandler }>();
const retryTimers = new Map<string, number>();
const retryAttempts = new Map<string, number>();
const syncHintListeners = new Set<SyncHintListener>();
const collectionSyncMap = new Map<string, RealtimeCollectionSyncEntry>();
const syncStatusListeners = new Set<() => void>();

let bcInstance: BroadcastChannel | null = null;
let globalHooksBound = false;
let lastGlobalRefreshAt = 0;

function notifySyncStatusListeners(): void {
  syncStatusListeners.forEach((cb) => {
    try {
      cb();
    } catch {
      // Ignore
    }
  });
}

export function recordRealtimeCollectionSync(
  key: string,
  info: { fromServer: boolean; docCount: number }
): void {
  const prev = collectionSyncMap.get(key);
  const now = Date.now();
  collectionSyncMap.set(key, {
    key,
    fromServer: info.fromServer || Boolean(prev?.fromServer && !info.fromServer && prev.docCount > 0 && info.docCount === 0),
    lastSyncedAtMs: info.fromServer ? now : prev?.lastSyncedAtMs || 0,
    docCount: info.docCount,
    error: null,
  });
  notifySyncStatusListeners();
}

export function recordRealtimeCollectionSyncError(key: string, error: unknown): void {
  const prev = collectionSyncMap.get(key);
  const msg =
    error instanceof Error
      ? error.message
      : typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code || 'sync_error')
      : String(error || 'sync_error');
  collectionSyncMap.set(key, {
    key,
    fromServer: prev?.fromServer ?? false,
    lastSyncedAtMs: prev?.lastSyncedAtMs ?? 0,
    docCount: prev?.docCount ?? 0,
    error: msg,
  });
  notifySyncStatusListeners();
}

export function getRealtimeSyncSummary(keys: readonly string[]): RealtimeSyncSummary {
  const byKey: Record<string, RealtimeCollectionSyncEntry> = {};
  let allSyncedFromServer = keys.length > 0;
  let anyFromServer = false;
  let anyError = false;
  let lastSyncedAtMs = 0;

  for (const k of keys) {
    const entry = collectionSyncMap.get(k);
    if (entry) {
      byKey[k] = entry;
      if (entry.fromServer) {
        anyFromServer = true;
      } else {
        allSyncedFromServer = false;
      }
      if (entry.error) anyError = true;
      if (entry.lastSyncedAtMs > lastSyncedAtMs) {
        lastSyncedAtMs = entry.lastSyncedAtMs;
      }
    } else {
      allSyncedFromServer = false;
    }
  }

  const isOffline = typeof navigator !== 'undefined' && navigator.onLine === false;
  return {
    allSyncedFromServer,
    anyFromServer,
    anyError,
    isOffline,
    lastSyncedAtMs,
    byKey,
  };
}

export function useRealtimeSyncSummary(keys: readonly string[]): RealtimeSyncSummary {
  const keysSignature = keys.join('|');
  const [summary, setSummary] = useState<RealtimeSyncSummary>(() =>
    getRealtimeSyncSummary(keys)
  );

  useEffect(() => {
    const list = keysSignature ? keysSignature.split('|') : [];
    const sync = () => setSummary(getRealtimeSyncSummary(list));
    sync();
    syncStatusListeners.add(sync);
    const onNet = () => sync();
    window.addEventListener('online', onNet);
    window.addEventListener('offline', onNet);
    return () => {
      syncStatusListeners.delete(sync);
      window.removeEventListener('online', onNet);
      window.removeEventListener('offline', onNet);
    };
  }, [keysSignature]);

  return summary;
}

function getBroadcastChannel(): BroadcastChannel | null {
  if (typeof window === 'undefined' || typeof BroadcastChannel === 'undefined') {
    return null;
  }
  if (!bcInstance) {
    try {
      bcInstance = new BroadcastChannel(SYNC_CHANNEL_NAME);
      bcInstance.onmessage = (event) => {
        const scope = (event?.data?.scope || 'all') as RealtimeSyncScope;
        dispatchScopeRefresh(scope, true);
      };
    } catch {
      bcInstance = null;
    }
  }
  return bcInstance;
}

function dispatchScopeRefresh(scope: RealtimeSyncScope, fromSiblingTab = false): void {
  syncHintListeners.forEach((cb) => {
    try {
      cb(scope);
    } catch (err) {
      console.warn('Sync hint listener error:', err);
    }
  });

  if (fromSiblingTab && !isQuotaSoftCapReached()) {
    refreshHandlers.forEach(({ scope: handlerScope, handler }) => {
      if (scope === 'all' || handlerScope === scope) {
        try {
          void handler();
        } catch (err) {
          console.warn('Scoped refresh handler error:', err);
        }
      }
    });
  }
}

export function forceRealtimeRefresh(
  scope: RealtimeSyncScope = 'all',
  options?: { manual?: boolean }
): void {
  const manual = Boolean(options?.manual);
  if (!manual && isQuotaSoftCapReached()) {
    return;
  }
  const now = Date.now();
  if (!manual && scope === 'all' && now - lastGlobalRefreshAt < 2000) {
    return;
  }
  if (!manual && scope === 'caisse' && now - lastGlobalRefreshAt < 1200) {
    // Allow immediate explicit/manual refresh and still debounce rapid bursts
    return;
  }
  if (scope === 'all') {
    lastGlobalRefreshAt = now;
  }

  refreshHandlers.forEach(({ scope: handlerScope, handler }) => {
    if (scope === 'all' || handlerScope === scope) {
      try {
        void handler();
      } catch (err) {
        console.warn('Force realtime refresh warning:', err);
      }
    }
  });
}

function bindGlobalRecoveryHooks(): void {
  if (globalHooksBound || typeof window === 'undefined') return;
  globalHooksBound = true;

  getBroadcastChannel();

  try {
    window.addEventListener('storage', (ev) => {
      if (ev.key === SYNC_STORAGE_PING_KEY && ev.newValue) {
        const rawScope = ev.newValue.split(':')[0] as RealtimeSyncScope;
        dispatchScopeRefresh(rawScope || 'all', true);
      }
    });
  } catch {
    // Ignore storage listener errors in restricted iframes
  }

  const triggerWakeRefresh = (cooldownMs: number) => {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
    if (isQuotaSoftCapReached()) return;
    const now = Date.now();
    if (now - lastGlobalRefreshAt < cooldownMs) return;
    forceRealtimeRefresh('all', { manual: false });
  };

  try {
    window.addEventListener('online', () => triggerWakeRefresh(ONLINE_RECOVERY_COOLDOWN_MS));
    window.addEventListener('focus', () => triggerWakeRefresh(AUTO_WAKE_COOLDOWN_MS));
  } catch {
    // Ignore
  }

  if (typeof document !== 'undefined') {
    try {
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') {
          triggerWakeRefresh(AUTO_WAKE_COOLDOWN_MS);
        }
      });
    } catch {
      // Ignore
    }
  }
}

export function emitRealtimeSyncHint(scope: RealtimeSyncScope = 'all'): void {
  if (typeof window === 'undefined') return;
  bindGlobalRecoveryHooks();

  const ch = getBroadcastChannel();
  if (ch) {
    try {
      ch.postMessage({ scope, ts: Date.now() });
    } catch {
      // Ignore BroadcastChannel post failure
    }
  }

  try {
    window.localStorage.setItem(SYNC_STORAGE_PING_KEY, `${scope}:${Date.now()}`);
  } catch {
    // Ignore localStorage quota / private mode failures
  }
}

export function subscribeRealtimeSyncHints(cb: SyncHintListener): () => void {
  bindGlobalRecoveryHooks();
  syncHintListeners.add(cb);
  return () => {
    syncHintListeners.delete(cb);
  };
}

export function registerRealtimeRefreshHandler(
  key: string,
  scope: RealtimeSyncScope,
  handler: RefreshHandler
): () => void {
  bindGlobalRecoveryHooks();
  refreshHandlers.set(key, { scope, handler });
  return () => {
    refreshHandlers.delete(key);
  };
}

export function resetResilientRetry(key: string): void {
  retryAttempts.delete(key);
  const existing = retryTimers.get(key);
  if (existing !== undefined && typeof window !== 'undefined') {
    window.clearTimeout(existing);
  }
  retryTimers.delete(key);
}

export function scheduleResilientRetry(
  key: string,
  shouldRetry: () => boolean,
  attachFn: () => void,
  error?: unknown
): void {
  console.warn(`Firestore stream (${key}) interrupted — scheduling recovery:`, error);
  resetResilientRetry(key);
  if (typeof window === 'undefined' || !shouldRetry()) return;

  const prevAttempts = retryAttempts.get(key) || 0;
  const nextAttempts = Math.min(prevAttempts + 1, 6);
  retryAttempts.set(key, nextAttempts);

  const delays = [1000, 2000, 4000, 7000, 10000, 15000];
  const delayMs = delays[Math.min(nextAttempts - 1, delays.length - 1)];

  const timerId = window.setTimeout(() => {
    retryTimers.delete(key);
    if (!shouldRetry()) return;
    try {
      attachFn();
    } catch (err) {
      console.warn(`Firestore stream (${key}) re-attach failed:`, err);
    }
  }, delayMs);

  retryTimers.set(key, timerId);
}
