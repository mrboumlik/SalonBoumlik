import { useEffect, useState } from 'react';
import { doc, getDoc, onSnapshot, setDoc } from 'firebase/firestore';
import { SALON_INFO } from '../data/barbershopData';
import { SalonProfileSettings } from '../types';
import {
  db,
  extractFirestoreFailure,
  handleFirestoreError,
  isTransientFirestoreUnavailable,
  OperationType,
} from './firebase';
import {
  isQuotaSoftCapReached,
  readTtlCache,
  recordFirestoreRead,
  writeTtlCache,
} from './firestoreQuotaStore';
import {
  emitRealtimeSyncHint,
  registerRealtimeRefreshHandler,
  resetResilientRetry,
  scheduleResilientRetry,
} from './realtimeSync';

import {
  clampBookingHorizonDays,
  DEFAULT_BOOKING_HORIZON_DAYS,
} from './barberScheduleStore';

const SETTINGS_COLLECTION = 'settings';
const SALON_PROFILE_DOC_ID = 'salon_profile';
const SALON_SETTINGS_CACHE_KEY = 'sb_salon_settings_cache_v1';
const SALON_SETTINGS_CACHE_TTL_MS = 6 * 60 * 60 * 1000; // 6 hours

export const DEFAULT_SALON_PROFILE_SETTINGS: SalonProfileSettings = {
  googleMapsUrl: SALON_INFO.googleMapsDirectionsUrl,
  googleReviewUrl: SALON_INFO.social.googleReviewUrl,
  salonPhone: SALON_INFO.phone,
  salonWhatsapp: SALON_INFO.whatsappNumber,
  additionalPhones: [],
  bookingHorizonDays: DEFAULT_BOOKING_HORIZON_DAYS,
  whatsappBookingConfirmEnabled: true,
  updatedAt: new Date().toISOString(),
};

let cachedSettings: SalonProfileSettings = DEFAULT_SALON_PROFILE_SETTINGS;
let hasHydratedSettings = false;
const settingsListeners = new Set<(settings: SalonProfileSettings) => void>();
let activeSettingsUnsub: (() => void) | null = null;
let settingsRefreshUnsub: (() => void) | null = null;

function sanitizeAdditionalPhones(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return Array.from(
    new Set(
      raw
        .map((p) => String(p || '').trim().slice(0, 40))
        .filter((p) => p.length >= 6)
    )
  ).slice(0, 10);
}

export function formatSalonDisplayPhone(raw?: string): string {
  const clean = String(raw || SALON_INFO.phone).trim();
  const digits = clean.replace(/\D/g, '');
  let local = digits;
  if (local.startsWith('212') && local.length >= 11) {
    local = `0${local.slice(3)}`;
  }
  if (local.length === 10 && local.startsWith('0')) {
    return `${local.slice(0, 2)} ${local.slice(2, 4)} ${local.slice(4, 6)} ${local.slice(6, 8)} ${local.slice(8, 10)}`;
  }
  return clean || SALON_INFO.displayPhone;
}

export function normalizeSalonWhatsappDigits(raw?: string): string {
  const cleaned = String(raw || '')
    .trim()
    .replace(/^https?:\/\/(?:wa\.me|api\.whatsapp\.com)\//i, '')
    .split(/[?#]/)[0];
  const digits = cleaned.replace(/\D/g, '');
  if (digits.length < 8) return SALON_INFO.whatsappNumber;
  if (digits.startsWith('00212') && digits.length >= 13) return digits.slice(2);
  if (digits.startsWith('212')) return digits;
  if (digits.startsWith('0')) return `212${digits.slice(1)}`;
  return digits.length === 9 ? `212${digits}` : digits;
}

export function normalizeSalonTelHref(raw?: string): string {
  const clean = String(raw || SALON_INFO.phone).trim();
  const digits = clean.replace(/\D/g, '');
  if (!digits) return `tel:+${SALON_INFO.whatsappNumber}`;
  if (clean.startsWith('+')) return `tel:+${digits}`;
  if (digits.startsWith('212')) return `tel:+${digits}`;
  if (digits.startsWith('0') && digits.length >= 9) return `tel:+212${digits.slice(1)}`;
  return `tel:${clean.replace(/\s+/g, '')}`;
}

function parseSettingsSnapshotData(
  exists: boolean,
  rawData?: Partial<SalonProfileSettings>
): SalonProfileSettings {
  if (!exists || !rawData) {
    return DEFAULT_SALON_PROFILE_SETTINGS;
  }
  return {
    googleMapsUrl: rawData.googleMapsUrl || SALON_INFO.googleMapsDirectionsUrl,
    googleReviewUrl: rawData.googleReviewUrl || SALON_INFO.social.googleReviewUrl,
    salonPhone: rawData.salonPhone?.trim() || SALON_INFO.phone,
    salonWhatsapp: rawData.salonWhatsapp?.trim() || SALON_INFO.whatsappNumber,
    additionalPhones: sanitizeAdditionalPhones(rawData.additionalPhones),
    bookingHorizonDays: clampBookingHorizonDays(
      rawData.bookingHorizonDays,
      DEFAULT_BOOKING_HORIZON_DAYS
    ),
    whatsappBookingConfirmEnabled:
      typeof rawData.whatsappBookingConfirmEnabled === 'boolean'
        ? rawData.whatsappBookingConfirmEnabled
        : true,
    updatedAt: rawData.updatedAt || new Date().toISOString(),
  };
}

function hydrateSettingsFromLocalCache(): SalonProfileSettings | null {
  const cached = readTtlCache<Partial<SalonProfileSettings>>(
    SALON_SETTINGS_CACHE_KEY,
    SALON_SETTINGS_CACHE_TTL_MS
  );
  if (cached.hit && cached.value) {
    return parseSettingsSnapshotData(true, cached.value);
  }
  return null;
}

function commitSettingsCache(next: SalonProfileSettings, broadcastHint = false): void {
  cachedSettings = next;
  hasHydratedSettings = true;
  writeTtlCache(SALON_SETTINGS_CACHE_KEY, next, SALON_SETTINGS_CACHE_TTL_MS);
  settingsListeners.forEach((cb) => {
    try {
      cb(cachedSettings);
    } catch (err) {
      console.warn('Salon settings listener callback error:', err);
    }
  });
  if (broadcastHint) {
    emitRealtimeSyncHint('settings');
  }
}

function ensureSalonSettingsListener() {
  const ref = doc(db, SETTINGS_COLLECTION, SALON_PROFILE_DOC_ID);
  if (!hasHydratedSettings) {
    const localSeed = hydrateSettingsFromLocalCache();
    if (localSeed) {
      cachedSettings = localSeed;
      hasHydratedSettings = true;
    }
  }

  if (!settingsRefreshUnsub) {
    settingsRefreshUnsub = registerRealtimeRefreshHandler(
      'salon_settings',
      'settings',
      async () => {
        if (settingsListeners.size === 0) return;
        if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
        if (isQuotaSoftCapReached()) return;
        ensureSalonSettingsListener();
        try {
          const snap = await getDoc(ref);
          recordFirestoreRead(1, 'salon_settings_refresh');
          commitSettingsCache(
            parseSettingsSnapshotData(snap.exists(), snap.data() as Partial<SalonProfileSettings>)
          );
        } catch (err) {
          const diag = extractFirestoreFailure(err, 'getDoc', `${SETTINGS_COLLECTION}/${SALON_PROFILE_DOC_ID}`);
          if (isTransientFirestoreUnavailable(diag)) {
            console.warn('[SalonSettings] Wake refresh deferred (offline/unavailable):', diag);
          } else {
            console.error('[SalonSettings] Wake refresh failed:', diag);
          }
        }
      }
    );
  }

  if (activeSettingsUnsub) return;

  activeSettingsUnsub = onSnapshot(
    ref,
    (snap) => {
      resetResilientRetry('salon_settings');
      if (!snap.metadata?.fromCache) {
        recordFirestoreRead(1, 'salon_settings_stream', true);
      }
      commitSettingsCache(
        parseSettingsSnapshotData(snap.exists(), snap.data() as Partial<SalonProfileSettings>)
      );
    },
    (error) => {
      const diag = extractFirestoreFailure(error, 'onSnapshot', `${SETTINGS_COLLECTION}/${SALON_PROFILE_DOC_ID}`);
      if (isTransientFirestoreUnavailable(diag)) {
        console.warn('[SalonSettings] Firestore listener temporarily unavailable:', diag);
      } else {
        console.error('[SalonSettings] Firestore listener failed:', diag);
      }
      if (activeSettingsUnsub) {
        try {
          activeSettingsUnsub();
        } catch {
          // Ignore
        }
        activeSettingsUnsub = null;
      }
      scheduleResilientRetry(
        'salon_settings',
        () => settingsListeners.size > 0,
        () => ensureSalonSettingsListener(),
        error
      );
    }
  );
}

export function subscribeToSalonProfileSettings(
  onData: (settings: SalonProfileSettings) => void
): () => void {
  settingsListeners.add(onData);
  ensureSalonSettingsListener();
  if (hasHydratedSettings) {
    onData(cachedSettings);
  }
  return () => {
    settingsListeners.delete(onData);
    if (settingsListeners.size === 0) {
      resetResilientRetry('salon_settings');
      if (activeSettingsUnsub) {
        activeSettingsUnsub();
        activeSettingsUnsub = null;
      }
      if (settingsRefreshUnsub) {
        settingsRefreshUnsub();
        settingsRefreshUnsub = null;
      }
      hasHydratedSettings = false;
    }
  };
}

export async function saveSalonProfileSettings(
  googleMapsUrl: string,
  googleReviewUrl: string,
  contactPatch?: {
    salonPhone?: string;
    salonWhatsapp?: string;
    additionalPhones?: string[];
    bookingHorizonDays?: number;
    whatsappBookingConfirmEnabled?: boolean;
  }
): Promise<SalonProfileSettings> {
  const cleanMapsUrl = googleMapsUrl.trim();
  const cleanReviewUrl = googleReviewUrl.trim();
  if (
    !cleanMapsUrl.startsWith('https://') ||
    cleanMapsUrl.length < 10 ||
    !cleanReviewUrl.startsWith('https://') ||
    cleanReviewUrl.length < 10
  ) {
    throw new Error('Both Google Maps and Google Business Review links must be valid https:// URLs');
  }

  const nextPhone = (
    contactPatch?.salonPhone !== undefined
      ? contactPatch.salonPhone
      : cachedSettings.salonPhone || SALON_INFO.phone
  )
    .trim()
    .slice(0, 40);

  const nextWhatsapp = (
    contactPatch?.salonWhatsapp !== undefined
      ? contactPatch.salonWhatsapp
      : cachedSettings.salonWhatsapp || SALON_INFO.whatsappNumber
  )
    .trim()
    .slice(0, 40);

  const nextAdditional =
    contactPatch?.additionalPhones !== undefined
      ? sanitizeAdditionalPhones(contactPatch.additionalPhones)
      : cachedSettings.additionalPhones || [];

  const nextBookingHorizonDays = clampBookingHorizonDays(
    contactPatch?.bookingHorizonDays !== undefined
      ? contactPatch.bookingHorizonDays
      : cachedSettings.bookingHorizonDays,
    DEFAULT_BOOKING_HORIZON_DAYS
  );

  const nextWhatsappConfirmEnabled =
    typeof contactPatch?.whatsappBookingConfirmEnabled === 'boolean'
      ? contactPatch.whatsappBookingConfirmEnabled
      : typeof cachedSettings.whatsappBookingConfirmEnabled === 'boolean'
      ? cachedSettings.whatsappBookingConfirmEnabled
      : true;

  const payload: SalonProfileSettings = {
    googleMapsUrl: cleanMapsUrl.slice(0, 500),
    googleReviewUrl: cleanReviewUrl.slice(0, 500),
    salonPhone: nextPhone || SALON_INFO.phone,
    salonWhatsapp: nextWhatsapp || SALON_INFO.whatsappNumber,
    additionalPhones: nextAdditional,
    bookingHorizonDays: nextBookingHorizonDays,
    whatsappBookingConfirmEnabled: nextWhatsappConfirmEnabled,
    updatedAt: new Date().toISOString(),
  };

  const path = `${SETTINGS_COLLECTION}/${SALON_PROFILE_DOC_ID}`;
  try {
    await setDoc(doc(db, SETTINGS_COLLECTION, SALON_PROFILE_DOC_ID), payload);
    commitSettingsCache(payload, true);
    return payload;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function setWhatsappBookingConfirmEnabled(
  enabled: boolean
): Promise<SalonProfileSettings> {
  return saveSalonProfileSettings(
    cachedSettings.googleMapsUrl || SALON_INFO.googleMapsDirectionsUrl,
    cachedSettings.googleReviewUrl || SALON_INFO.social.googleReviewUrl,
    {
      whatsappBookingConfirmEnabled: enabled,
    }
  );
}

export function useSalonProfileSettings(): SalonProfileSettings {
  const [settings, setSettings] = useState<SalonProfileSettings>(cachedSettings);

  useEffect(() => {
    const unsub = subscribeToSalonProfileSettings(setSettings);
    return () => unsub();
  }, []);

  return settings;
}
