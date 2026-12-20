import { useEffect, useState } from 'react';
import firebaseConfig from '../../firebase-applet-config.json';
import { safeStorageGet, safeStorageRemove, safeStorageSet } from './safeBrowser';

export type QuotaAlertLevel = 'ok' | 'amber' | 'red';

export interface FirestoreQuotaMeterState {
  dayKey: string;
  estimatedReads: number;
  estimatedWrites: number;
  snapshotEvents: number;
  lastSyncAt: string;
  lastSyncSource: string;
  dailyReadSoftCap: number;
  dailyWriteSoftCap: number;
  manualLowQuotaMode: boolean;
  backgroundPaused: boolean;
}

export interface FirestoreQuotaSnapshot extends FirestoreQuotaMeterState {
  readPercent: number;
  writePercent: number;
  peakPercent: number;
  level: QuotaAlertLevel;
  softCapReached: boolean;
}

interface TtlCacheEnvelope<T> {
  cachedAt: number;
  expiresAt: number;
  value: T;
}

export const QUOTA_METER_STORAGE_KEY = 'sb_firestore_quota_meter_v1';
export const DEFAULT_DAILY_READ_SOFT_CAP = 25000;
export const DEFAULT_DAILY_WRITE_SOFT_CAP = 10000;
export const QUOTA_AMBER_THRESHOLD = 0.7;
export const QUOTA_RED_THRESHOLD = 0.9;

export const FIREBASE_CONSOLE_USAGE_URL = `https://console.firebase.google.com/project/${firebaseConfig.projectId}/firestore/databases/${firebaseConfig.firestoreDatabaseId}/usage`;

const DEFAULT_STATE_FOR_DAY = (dayKey: string): FirestoreQuotaMeterState => ({
  dayKey,
  estimatedReads: 0,
  estimatedWrites: 0,
  snapshotEvents: 0,
  lastSyncAt: '',
  lastSyncSource: '',
  dailyReadSoftCap: DEFAULT_DAILY_READ_SOFT_CAP,
  dailyWriteSoftCap: DEFAULT_DAILY_WRITE_SOFT_CAP,
  manualLowQuotaMode: false,
  backgroundPaused: false,
});

function getQuotaDayKey(): string {
  // Align roughly with daily reset using UTC/local calendar date key (YYYY-MM-DD)
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Los_Angeles',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(new Date());
    const y = parts.find((p) => p.type === 'year')?.value;
    const m = parts.find((p) => p.type === 'month')?.value;
    const d = parts.find((p) => p.type === 'day')?.value;
    if (y && m && d) return `${y}-${m}-${d}`;
  } catch {
    // Fallback for older browsers without IANA timezone support
  }
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
    now.getDate()
  ).padStart(2, '0')}`;
}

function clampCap(raw: unknown, min: number, max: number, fallback: number): number {
  const num = Number(raw);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(min, Math.min(max, Math.round(num)));
}

function loadQuotaState(): FirestoreQuotaMeterState {
  const today = getQuotaDayKey();
  try {
    const raw = safeStorageGet(QUOTA_METER_STORAGE_KEY, 'local');
    if (!raw) return DEFAULT_STATE_FOR_DAY(today);
    const parsed = JSON.parse(raw) as Partial<FirestoreQuotaMeterState>;
    const readCap = clampCap(
      parsed.dailyReadSoftCap,
      500,
      500000,
      DEFAULT_DAILY_READ_SOFT_CAP
    );
    const writeCap = clampCap(
      parsed.dailyWriteSoftCap,
      200,
      200000,
      DEFAULT_DAILY_WRITE_SOFT_CAP
    );
    if (parsed.dayKey !== today) {
      // Preserve user's configured soft caps across midnight reset
      return {
        ...DEFAULT_STATE_FOR_DAY(today),
        dailyReadSoftCap: readCap,
        dailyWriteSoftCap: writeCap,
      };
    }
    return {
      dayKey: today,
      estimatedReads: Math.max(0, Math.round(Number(parsed.estimatedReads) || 0)),
      estimatedWrites: Math.max(0, Math.round(Number(parsed.estimatedWrites) || 0)),
      snapshotEvents: Math.max(0, Math.round(Number(parsed.snapshotEvents) || 0)),
      lastSyncAt: typeof parsed.lastSyncAt === 'string' ? parsed.lastSyncAt.slice(0, 64) : '',
      lastSyncSource:
        typeof parsed.lastSyncSource === 'string' ? parsed.lastSyncSource.slice(0, 48) : '',
      dailyReadSoftCap: readCap,
      dailyWriteSoftCap: writeCap,
      manualLowQuotaMode: Boolean(parsed.manualLowQuotaMode),
      backgroundPaused: Boolean(parsed.backgroundPaused),
    };
  } catch {
    return DEFAULT_STATE_FOR_DAY(today);
  }
}

let meterState: FirestoreQuotaMeterState = loadQuotaState();
let persistTimer: number | null = null;
let notifyTimer: number | null = null;
const meterListeners = new Set<(snap: FirestoreQuotaSnapshot) => void>();

function ensureTodayBucket(): void {
  const today = getQuotaDayKey();
  if (meterState.dayKey !== today) {
    meterState = {
      ...DEFAULT_STATE_FOR_DAY(today),
      dailyReadSoftCap: meterState.dailyReadSoftCap,
      dailyWriteSoftCap: meterState.dailyWriteSoftCap,
    };
  }
}

function buildSnapshot(): FirestoreQuotaSnapshot {
  ensureTodayBucket();
  const readRatio =
    meterState.dailyReadSoftCap > 0
      ? meterState.estimatedReads / meterState.dailyReadSoftCap
      : 0;
  const writeRatio =
    meterState.dailyWriteSoftCap > 0
      ? meterState.estimatedWrites / meterState.dailyWriteSoftCap
      : 0;
  const peakRatio = Math.max(readRatio, writeRatio);
  const softCapReached =
    meterState.manualLowQuotaMode ||
    meterState.estimatedReads >= meterState.dailyReadSoftCap ||
    meterState.estimatedWrites >= meterState.dailyWriteSoftCap;

  const level: QuotaAlertLevel =
    softCapReached || peakRatio >= QUOTA_RED_THRESHOLD
      ? 'red'
      : peakRatio >= QUOTA_AMBER_THRESHOLD
      ? 'amber'
      : 'ok';

  return {
    ...meterState,
    backgroundPaused: softCapReached,
    readPercent: Math.min(100, Math.round(readRatio * 100)),
    writePercent: Math.min(100, Math.round(writeRatio * 100)),
    peakPercent: Math.min(100, Math.round(peakRatio * 100)),
    level,
    softCapReached,
  };
}

function persistQuotaStateNow(): void {
  try {
    safeStorageSet(QUOTA_METER_STORAGE_KEY, JSON.stringify(meterState), 'local');
  } catch {
    // Ignore storage quota errors
  }
}

function schedulePersistAndNotify(immediate = false): void {
  const emit = () => {
    const snap = buildSnapshot();
    meterListeners.forEach((cb) => {
      try {
        cb(snap);
      } catch {
        // Ignore listener failure
      }
    });
  };

  if (immediate || typeof window === 'undefined') {
    if (persistTimer !== null && typeof window !== 'undefined') {
      window.clearTimeout(persistTimer);
      persistTimer = null;
    }
    if (notifyTimer !== null && typeof window !== 'undefined') {
      window.clearTimeout(notifyTimer);
      notifyTimer = null;
    }
    persistQuotaStateNow();
    emit();
    return;
  }

  if (persistTimer === null) {
    persistTimer = window.setTimeout(() => {
      persistTimer = null;
      persistQuotaStateNow();
    }, 2500);
  }

  if (notifyTimer === null) {
    notifyTimer = window.setTimeout(() => {
      notifyTimer = null;
      emit();
    }, 900);
  }
}

export function recordFirestoreRead(
  docCount: number,
  source = 'query',
  isSnapshot = false
): void {
  ensureTodayBucket();
  const safeCount = Math.max(0, Math.round(Number(docCount) || 0));
  // Firestore bills at least 1 read when a query returns 0 docs
  const billedUnits = Math.max(1, safeCount);
  meterState.estimatedReads += billedUnits;
  if (isSnapshot) {
    meterState.snapshotEvents += 1;
  }
  meterState.lastSyncAt = new Date().toISOString();
  meterState.lastSyncSource = String(source || 'query').slice(0, 48);
  meterState.backgroundPaused =
    meterState.manualLowQuotaMode ||
    meterState.estimatedReads >= meterState.dailyReadSoftCap ||
    meterState.estimatedWrites >= meterState.dailyWriteSoftCap;
  schedulePersistAndNotify(false);
}

export function recordFirestoreWrite(unitCount = 1, source = 'write'): void {
  ensureTodayBucket();
  const billedUnits = Math.max(1, Math.round(Number(unitCount) || 1));
  meterState.estimatedWrites += billedUnits;
  meterState.lastSyncAt = new Date().toISOString();
  meterState.lastSyncSource = String(source || 'write').slice(0, 48);
  meterState.backgroundPaused =
    meterState.manualLowQuotaMode ||
    meterState.estimatedReads >= meterState.dailyReadSoftCap ||
    meterState.estimatedWrites >= meterState.dailyWriteSoftCap;
  schedulePersistAndNotify(false);
}

export function recordFirestoreSyncTimestamp(source = 'sync'): void {
  ensureTodayBucket();
  meterState.lastSyncAt = new Date().toISOString();
  meterState.lastSyncSource = String(source || 'sync').slice(0, 48);
  schedulePersistAndNotify(false);
}

export function getQuotaMeterSnapshot(): FirestoreQuotaSnapshot {
  return buildSnapshot();
}

export function isQuotaSoftCapReached(): boolean {
  return buildSnapshot().softCapReached;
}

export function updateQuotaSoftCaps(readCap: number, writeCap: number): FirestoreQuotaSnapshot {
  ensureTodayBucket();
  meterState.dailyReadSoftCap = clampCap(readCap, 500, 500000, DEFAULT_DAILY_READ_SOFT_CAP);
  meterState.dailyWriteSoftCap = clampCap(writeCap, 200, 200000, DEFAULT_DAILY_WRITE_SOFT_CAP);
  meterState.backgroundPaused =
    meterState.manualLowQuotaMode ||
    meterState.estimatedReads >= meterState.dailyReadSoftCap ||
    meterState.estimatedWrites >= meterState.dailyWriteSoftCap;
  schedulePersistAndNotify(true);
  return buildSnapshot();
}

export function setManualLowQuotaMode(enabled: boolean): FirestoreQuotaSnapshot {
  ensureTodayBucket();
  meterState.manualLowQuotaMode = Boolean(enabled);
  meterState.backgroundPaused =
    meterState.manualLowQuotaMode ||
    meterState.estimatedReads >= meterState.dailyReadSoftCap ||
    meterState.estimatedWrites >= meterState.dailyWriteSoftCap;
  schedulePersistAndNotify(true);
  return buildSnapshot();
}

export function resetTodayQuotaCounters(): FirestoreQuotaSnapshot {
  const today = getQuotaDayKey();
  meterState = {
    ...DEFAULT_STATE_FOR_DAY(today),
    dailyReadSoftCap: meterState.dailyReadSoftCap,
    dailyWriteSoftCap: meterState.dailyWriteSoftCap,
    manualLowQuotaMode: false,
  };
  schedulePersistAndNotify(true);
  return buildSnapshot();
}

export function useQuotaMeter(): FirestoreQuotaSnapshot {
  const [snap, setSnap] = useState<FirestoreQuotaSnapshot>(() => buildSnapshot());
  useEffect(() => {
    meterListeners.add(setSnap);
    setSnap(buildSnapshot());
    return () => {
      meterListeners.delete(setSnap);
    };
  }, []);
  return snap;
}

// ---------- TTL LocalStorage Cache Helper (safe on older browsers) ----------

export function readTtlCache<T>(key: string, maxAgeMs?: number): {
  hit: boolean;
  expired: boolean;
  cachedAt: number;
  value: T | null;
} {
  try {
    const raw = safeStorageGet(key, 'local');
    if (!raw) return { hit: false, expired: false, cachedAt: 0, value: null };
    const parsed = JSON.parse(raw) as Partial<TtlCacheEnvelope<T>> | T;
    if (
      parsed &&
      typeof parsed === 'object' &&
      'cachedAt' in parsed &&
      'value' in parsed &&
      typeof (parsed as TtlCacheEnvelope<T>).cachedAt === 'number'
    ) {
      const env = parsed as TtlCacheEnvelope<T>;
      const now = Date.now();
      const ttlExceeded =
        (typeof maxAgeMs === 'number' && now - env.cachedAt > maxAgeMs) ||
        (typeof env.expiresAt === 'number' && now > env.expiresAt);
      return {
        hit: true,
        expired: ttlExceeded,
        cachedAt: env.cachedAt,
        value: env.value,
      };
    }
    // Legacy unwrapped cache entry: return value but mark expired so it refreshes once cleanly
    return { hit: true, expired: true, cachedAt: 0, value: parsed as T };
  } catch {
    return { hit: false, expired: false, cachedAt: 0, value: null };
  }
}

export function writeTtlCache<T>(key: string, value: T, ttlMs: number): void {
  try {
    const now = Date.now();
    const env: TtlCacheEnvelope<T> = {
      cachedAt: now,
      expiresAt: now + Math.max(60_000, ttlMs),
      value,
    };
    safeStorageSet(key, JSON.stringify(env), 'local');
  } catch {
    // Ignore localStorage quota / private mode failures
  }
}

export function removeTtlCache(key: string): void {
  safeStorageRemove(key, 'local');
}

// ---------- Write-Rate Limiter / Double-Click Cooldown Guard ----------

const writeCooldownMap = new Map<string, number>();

export function getWriteCooldownRemainingMs(key: string): number {
  const unlockAt = writeCooldownMap.get(key) || 0;
  return Math.max(0, unlockAt - Date.now());
}

/**
 * Checks if a write action is allowed and starts its cooldown window.
 * Returns { allowed: true } if it may proceed, or { allowed: false, retryAfterMs }.
 */
export function acquireWriteCooldown(
  key: string,
  cooldownMs = 3000
): { allowed: boolean; retryAfterMs: number } {
  const now = Date.now();
  const unlockAt = writeCooldownMap.get(key) || 0;
  if (now < unlockAt) {
    return { allowed: false, retryAfterMs: unlockAt - now };
  }
  writeCooldownMap.set(key, now + Math.max(500, cooldownMs));
  return { allowed: true, retryAfterMs: 0 };
}
