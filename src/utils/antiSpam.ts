import { AppointmentBooking, BookingStatus } from '../types';
import { normalizeMoroccanPhoneDigits } from './bookingStore';
import { safeStorageGet, safeStorageSet } from './safeBrowser';
import {
  formatMoroccoCalendarDate,
  formatMoroccoClockTime,
  getTrustedNowDate,
} from './trustedTime';

export const MAX_ACTIVE_BOOKINGS_PER_CLIENT = 1;
export const MAX_ACTIVE_BOOKINGS_PER_PHONE = 1;

export const ACTIVE_UPCOMING_BOOKING_STATUSES: BookingStatus[] = [
  'pending',
  'pending_quote',
  'flexible_pending',
  'confirmed',
  'rescheduled',
];

const DEVICE_FP_STORAGE_KEY = 'sb_device_fp_v1';
const IP_HASH_SESSION_KEY = 'sb_net_hash_v1';

let inMemoryIpHash: string | undefined;
let ipFetchPromise: Promise<string | undefined> | null = null;

function hashStringFnv1a(input: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < input.length; i++) {
    const c = input.charCodeAt(i);
    h1 ^= c;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= c + i;
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  const part1 = (h1 >>> 0).toString(36);
  const part2 = (h2 >>> 0).toString(36);
  return `${part1}${part2}`;
}

export function getLocalTodayStr(): string {
  const now = getTrustedNowDate();
  return (
    formatMoroccoCalendarDate(now) ||
    `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
      now.getDate()
    ).padStart(2, '0')}`
  );
}

function getCurrentMoroccoMinutes(): number {
  const now = getTrustedNowDate();
  const hhmm = formatMoroccoClockTime(now);
  const parts = hhmm.split(':');
  const h = Number(parts[0]);
  const m = Number(parts[1]);
  if (Number.isFinite(h) && Number.isFinite(m) && h >= 0 && h <= 23 && m >= 0 && m <= 59) {
    return h * 60 + m;
  }
  return now.getHours() * 60 + now.getMinutes();
}

function parseSlotStartMins(slot?: string): number {
  const match = String(slot || '').trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!match) return -1;
  const h = Number(match[1]);
  const m = Number(match[2]);
  if (h < 0 || h > 23 || m < 0 || m > 59) return -1;
  return h * 60 + m;
}

/**
 * Generates or returns a persistent device fingerprint combining stable browser traits
 * with a persisted device token so duplicate bookings from the same device are capped cleanly.
 */
export function getOrCreateDeviceFingerprint(): string {
  if (typeof window === 'undefined') return 'srv-device';

  const existing = safeStorageGet(DEVICE_FP_STORAGE_KEY, 'local');
  if (existing && /^[a-zA-Z0-9_-]{8,96}$/.test(existing)) {
    return existing;
  }

  let timeZone = '';
  try {
    if (typeof Intl !== 'undefined' && typeof Intl.DateTimeFormat === 'function') {
      timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
    }
  } catch {
    timeZone = '';
  }

  const traits = [
    typeof navigator !== 'undefined' ? navigator.userAgent : '',
    typeof navigator !== 'undefined' ? navigator.language : '',
    timeZone,
    typeof screen !== 'undefined' ? `${screen.width}x${screen.height}x${screen.colorDepth}` : '',
    typeof navigator !== 'undefined' ? String(navigator.hardwareConcurrency || '') : '',
  ].join('|');

  const traitHash = hashStringFnv1a(traits);
  const randSalt = Math.random().toString(36).slice(2, 8);
  const fp = `dev_${traitHash}_${randSalt}`.slice(0, 64);

  safeStorageSet(DEVICE_FP_STORAGE_KEY, fp, 'local');
  return fp;
}

export function getCachedClientIpHash(): string | undefined {
  if (inMemoryIpHash) return inMemoryIpHash;
  if (typeof window === 'undefined') return undefined;
  const stored = safeStorageGet(IP_HASH_SESSION_KEY, 'session');
  if (stored && /^ip_[a-zA-Z0-9]{4,48}$/.test(stored)) {
    inMemoryIpHash = stored;
    return stored;
  }
  return undefined;
}

/**
 * Best-effort non-blocking network hash lookup (hashed client-side; never stores raw IP).
 * Always fails silently offline or if blocked so real clients can still book smoothly.
 */
export async function prefetchClientIpHash(): Promise<string | undefined> {
  const cached = getCachedClientIpHash();
  if (cached) return cached;
  if (typeof window === 'undefined' || typeof fetch === 'undefined') return undefined;
  if (ipFetchPromise) return ipFetchPromise;

  ipFetchPromise = (async () => {
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = controller ? window.setTimeout(() => controller.abort(), 1600) : null;
    try {
      const res = await fetch(
        'https://api64.ipify.org?format=json',
        controller ? { signal: controller.signal } : undefined
      );
      if (!res.ok) return undefined;
      const json = (await res.json()) as { ip?: string };
      const rawIp = typeof json?.ip === 'string' ? json.ip.trim() : '';
      if (!rawIp || rawIp.length < 4) return undefined;
      const hashed = `ip_${hashStringFnv1a(`sb_salt_2026_${rawIp}`)}`.slice(0, 48);
      inMemoryIpHash = hashed;
      safeStorageSet(IP_HASH_SESSION_KEY, hashed, 'session');
      return hashed;
    } catch {
      return undefined;
    } finally {
      if (timer !== null) {
        window.clearTimeout(timer);
      }
      ipFetchPromise = null;
    }
  })();

  return ipFetchPromise;
}

/**
 * Returns active upcoming bookings strictly matching a normalized Moroccan phone number
 * (excluding terminal statuses completed/cancelled/rejected/no_show and past/elapsed bookings).
 */
export function getPhoneActiveUpcomingBookings(params: {
  bookings: AppointmentBooking[];
  todayStr?: string;
  clientPhone?: string;
  excludeBookingId?: string;
}): AppointmentBooking[] {
  const today = params.todayStr || getLocalTodayStr();
  const nowMins = getCurrentMoroccoMinutes();
  const cleanPhone = params.clientPhone
    ? normalizeMoroccanPhoneDigits(params.clientPhone)
    : '';

  if (cleanPhone.length < 8) return [];

  return params.bookings.filter((b) => {
    if (params.excludeBookingId && b.id === params.excludeBookingId) return false;
    if (b.isAdminWalkIn) return false;
    if (!ACTIVE_UPCOMING_BOOKING_STATUSES.includes(b.status)) return false;

    const effectiveDate = (b.rescheduledTo?.date || b.date || '').trim();
    if (!effectiveDate || effectiveDate < today) return false;

    if (effectiveDate === today) {
      const effectiveTime = (b.rescheduledTo?.time || b.timeSlot || '').trim();
      const slotMins = parseSlotStartMins(effectiveTime);
      if (slotMins >= 0 && slotMins <= nowMins) {
        return false;
      }
    }

    const bPhone = normalizeMoroccanPhoneDigits(b.clientPhone || '');
    return bPhone.length >= 8 && bPhone === cleanPhone;
  });
}

/**
 * Returns active upcoming bookings (excluding Master Admin walk-ins) belonging to this
 * normalized phone number (enforcing 1 active upcoming booking per phone number).
 */
export function getClientActiveUpcomingBookings(params: {
  bookings: AppointmentBooking[];
  todayStr?: string;
  deviceFingerprint?: string;
  clientIpHash?: string;
  clientPhone?: string;
  excludeBookingId?: string;
}): AppointmentBooking[] {
  return getPhoneActiveUpcomingBookings({
    bookings: params.bookings,
    todayStr: params.todayStr,
    clientPhone: params.clientPhone,
    excludeBookingId: params.excludeBookingId,
  });
}

const BOOKING_RATE_LIMIT_KEY = 'sb_booking_attempts_v1';
const BOOKING_PHONE_RATE_LIMIT_KEY = 'sb_phone_booking_attempts_v1';
const BOOKING_COOLDOWN_MS = 45 * 1000;
const BOOKING_WINDOW_MS = 15 * 60 * 1000;
const MAX_BOOKINGS_IN_WINDOW = 3;

let inMemoryAttemptTimestamps: number[] = [];
const inMemoryPhoneAttemptMap: Record<string, number[]> = {};

export interface MoroccanPhoneValidationResult {
  valid: boolean;
  normalized: string;
  isInternational?: boolean;
  reason?: 'empty' | 'length' | 'prefix' | 'repeated';
}

/**
 * Validates Moroccan phone numbers strictly (05/06/07 or +212 5/6/7 with 9 local digits)
 * while rejecting obvious fake/repeated/sequential spam inputs.
 */
export function isValidMoroccanPhoneNumber(rawPhone: string): MoroccanPhoneValidationResult {
  const digits = String(rawPhone || '').replace(/\D/g, '');
  if (!digits) {
    return { valid: false, normalized: '', reason: 'empty' };
  }

  let localNine = '';
  if (digits.startsWith('00212') && digits.length === 14) {
    localNine = digits.slice(5);
  } else if (digits.startsWith('212') && digits.length === 12) {
    localNine = digits.slice(3);
  } else if (digits.startsWith('0') && !digits.startsWith('00') && digits.length === 10) {
    localNine = digits.slice(1);
  } else if (digits.length === 9 && /^[567]/.test(digits)) {
    localNine = digits;
  } else {
    if (digits.length < 9 || digits.length > 14) {
      return { valid: false, normalized: '', reason: 'length' };
    }
    return { valid: false, normalized: '', reason: 'prefix' };
  }

  if (!/^[567]\d{8}$/.test(localNine)) {
    return { valid: false, normalized: '', reason: 'prefix' };
  }

  // Reject obvious fake numbers (all identical digits, <=2 unique digits across subscriber digits, or sequential)
  const subscriber = localNine.slice(1); // 8 digits
  if (/^(\d)\1{7}$/.test(subscriber)) {
    return { valid: false, normalized: '', reason: 'repeated' };
  }
  const uniqueDigits = new Set(subscriber.split(''));
  if (uniqueDigits.size <= 2) {
    return { valid: false, normalized: '', reason: 'repeated' };
  }
  if (
    localNine === '612345678' ||
    localNine === '698765432' ||
    localNine === '600000000' ||
    localNine === '611111111' ||
    localNine === '622222222' ||
    localNine === '666666666'
  ) {
    return { valid: false, normalized: '', reason: 'repeated' };
  }

  return {
    valid: true,
    normalized: localNine,
    isInternational: false,
  };
}

/**
 * Validates both Moroccan numbers (05/06/07/+212) AND valid international numbers (+CC / 00CC)
 * while strictly blocking repeated/fake/malformed spam inputs.
 */
export function isValidClientBookingPhone(rawPhone: string): MoroccanPhoneValidationResult {
  const trimmed = String(rawPhone || '').trim();
  const digits = trimmed.replace(/\D/g, '');
  if (!digits) {
    return { valid: false, normalized: '', reason: 'empty' };
  }

  const isExplicitIntl =
    (trimmed.startsWith('+') && !digits.startsWith('212')) ||
    (trimmed.startsWith('00') && !digits.startsWith('00212'));

  if (!isExplicitIntl) {
    return isValidMoroccanPhoneNumber(rawPhone);
  }

  const intlDigits = digits.startsWith('00') ? digits.slice(2) : digits;
  if (!intlDigits || intlDigits.length < 8 || intlDigits.length > 15) {
    return { valid: false, normalized: '', reason: 'length' };
  }
  if (intlDigits.startsWith('0')) {
    return { valid: false, normalized: '', reason: 'prefix' };
  }
  if (/^(\d)\1+$/.test(intlDigits)) {
    return { valid: false, normalized: '', reason: 'repeated' };
  }
  const tail = intlDigits.slice(Math.min(2, intlDigits.length - 5));
  if (new Set(tail.split('')).size <= 2) {
    return { valid: false, normalized: '', reason: 'repeated' };
  }
  if (
    intlDigits.includes('12345678') ||
    intlDigits.includes('87654321') ||
    intlDigits.includes('0000000') ||
    intlDigits.includes('1111111')
  ) {
    return { valid: false, normalized: '', reason: 'repeated' };
  }

  return {
    valid: true,
    normalized: intlDigits,
    isInternational: true,
  };
}

function readLocalAttemptTimestamps(): number[] {
  const nowMs = Date.now();
  const minValid = nowMs - BOOKING_WINDOW_MS;
  let stored: number[] = [];
  const raw = safeStorageGet(BOOKING_RATE_LIMIT_KEY, 'local');
  if (raw) {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        stored = parsed.filter((t) => typeof t === 'number' && Number.isFinite(t) && t >= minValid);
      }
    } catch {
      stored = [];
    }
  }
  const merged = Array.from(
    new Set([...inMemoryAttemptTimestamps, ...stored].filter((t) => t >= minValid && t <= nowMs + 60000))
  ).sort((a, b) => a - b);
  return merged;
}

function readPhoneAttemptTimestamps(canonicalPhone?: string): number[] {
  if (!canonicalPhone || canonicalPhone.length < 8) return [];
  const nowMs = Date.now();
  const minValid = nowMs - BOOKING_WINDOW_MS;
  let storedMap: Record<string, number[]> = {};
  const raw = safeStorageGet(BOOKING_PHONE_RATE_LIMIT_KEY, 'local');
  if (raw) {
    try {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        storedMap = parsed as Record<string, number[]>;
      }
    } catch {
      storedMap = {};
    }
  }
  const fromStorage = Array.isArray(storedMap[canonicalPhone])
    ? storedMap[canonicalPhone].filter((t) => typeof t === 'number' && Number.isFinite(t) && t >= minValid)
    : [];
  const fromMem = (inMemoryPhoneAttemptMap[canonicalPhone] || []).filter(
    (t) => t >= minValid && t <= nowMs + 60000
  );
  return Array.from(new Set([...fromMem, ...fromStorage].filter((t) => t >= minValid && t <= nowMs + 60000))).sort(
    (a, b) => a - b
  );
}

export function recordClientBookingAttempt(clientPhone?: string): void {
  const nowMs = Date.now();
  const next = [...readLocalAttemptTimestamps(), nowMs].slice(-10);
  inMemoryAttemptTimestamps = next;
  safeStorageSet(BOOKING_RATE_LIMIT_KEY, JSON.stringify(next), 'local');

  const cleanPhone = clientPhone ? normalizeMoroccanPhoneDigits(clientPhone) : '';
  if (cleanPhone.length >= 8) {
    const nextPhoneTimes = [...readPhoneAttemptTimestamps(cleanPhone), nowMs].slice(-10);
    inMemoryPhoneAttemptMap[cleanPhone] = nextPhoneTimes;
    let storedMap: Record<string, number[]> = {};
    const raw = safeStorageGet(BOOKING_PHONE_RATE_LIMIT_KEY, 'local');
    if (raw) {
      try {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          storedMap = parsed as Record<string, number[]>;
        }
      } catch {
        storedMap = {};
      }
    }
    const minValid = nowMs - BOOKING_WINDOW_MS;
    const pruned: Record<string, number[]> = {};
    Object.entries(storedMap).forEach(([k, arr]) => {
      if (Array.isArray(arr)) {
        const valid = arr.filter((t) => typeof t === 'number' && Number.isFinite(t) && t >= minValid);
        if (valid.length > 0) pruned[k] = valid;
      }
    });
    pruned[cleanPhone] = nextPhoneTimes;
    safeStorageSet(BOOKING_PHONE_RATE_LIMIT_KEY, JSON.stringify(pruned), 'local');
  }
}

export interface BookingRateLimitCheck {
  allowed: boolean;
  reason?: 'cooldown' | 'burst';
  retryAfterSeconds: number;
}

/**
 * Lightweight automatic anti-spam rate-limiter combining local browser cooldown/burst,
 * per-phone local tracking, and recent Firestore submissions matching the same phone, device, or IP hash.
 */
export function evaluateClientBookingRateLimit(params: {
  bookings: AppointmentBooking[];
  deviceFingerprint?: string;
  clientIpHash?: string;
  clientPhone?: string;
}): BookingRateLimitCheck {
  const nowMs = Date.now();
  const localAttempts = readLocalAttemptTimestamps();
  const cleanPhone = params.clientPhone ? normalizeMoroccanPhoneDigits(params.clientPhone) : '';
  const phoneLocalAttempts = readPhoneAttemptTimestamps(cleanPhone);

  const combinedLocal = Array.from(new Set([...localAttempts, ...phoneLocalAttempts])).sort(
    (a, b) => a - b
  );

  if (combinedLocal.length > 0) {
    const lastAttempt = combinedLocal[combinedLocal.length - 1];
    const elapsedSinceLast = nowMs - lastAttempt;
    if (elapsedSinceLast >= 0 && elapsedSinceLast < BOOKING_COOLDOWN_MS) {
      return {
        allowed: false,
        reason: 'cooldown',
        retryAfterSeconds: Math.max(1, Math.ceil((BOOKING_COOLDOWN_MS - elapsedSinceLast) / 1000)),
      };
    }
    if (combinedLocal.length >= MAX_BOOKINGS_IN_WINDOW) {
      const oldestInWindow = combinedLocal[combinedLocal.length - MAX_BOOKINGS_IN_WINDOW];
      const retryMs = Math.max(1000, BOOKING_WINDOW_MS - (nowMs - oldestInWindow));
      return {
        allowed: false,
        reason: 'burst',
        retryAfterSeconds: Math.ceil(retryMs / 1000),
      };
    }
  }

  // Also check recent non-staff Firestore bookings matching phone, device, or IP within the window
  const windowCutoffMs = nowMs - BOOKING_WINDOW_MS;

  const recentMatchingTimes = params.bookings
    .filter((b) => {
      if (b.isAdminWalkIn) return false;
      const createdMs = Date.parse(b.createdAt || '');
      if (!Number.isFinite(createdMs) || createdMs < windowCutoffMs || createdMs > nowMs + 120000) {
        return false;
      }
      const bPhone = normalizeMoroccanPhoneDigits(b.clientPhone || '');
      const phoneMatches = cleanPhone.length >= 8 && bPhone === cleanPhone;
      const deviceMatches =
        Boolean(params.deviceFingerprint) &&
        params.deviceFingerprint !== 'srv-device' &&
        b.deviceFingerprint === params.deviceFingerprint;
      const ipMatches = Boolean(params.clientIpHash) && b.clientIpHash === params.clientIpHash;
      return phoneMatches || deviceMatches || ipMatches;
    })
    .map((b) => Date.parse(b.createdAt || ''))
    .filter((ms) => Number.isFinite(ms))
    .sort((a, b) => a - b);

  if (recentMatchingTimes.length > 0) {
    const newestServerAttempt = recentMatchingTimes[recentMatchingTimes.length - 1];
    const elapsed = nowMs - newestServerAttempt;
    if (elapsed >= 0 && elapsed < BOOKING_COOLDOWN_MS) {
      return {
        allowed: false,
        reason: 'cooldown',
        retryAfterSeconds: Math.max(1, Math.ceil((BOOKING_COOLDOWN_MS - elapsed) / 1000)),
      };
    }
    if (recentMatchingTimes.length >= MAX_BOOKINGS_IN_WINDOW) {
      const oldestInWindow = recentMatchingTimes[recentMatchingTimes.length - MAX_BOOKINGS_IN_WINDOW];
      const retryMs = Math.max(1000, BOOKING_WINDOW_MS - (nowMs - oldestInWindow));
      return {
        allowed: false,
        reason: 'burst',
        retryAfterSeconds: Math.ceil(retryMs / 1000),
      };
    }
  }

  return {
    allowed: true,
    retryAfterSeconds: 0,
  };
}

const WAITLIST_RATE_LIMIT_KEY = 'sb_waitlist_attempts_v1';
const WAITLIST_COOLDOWN_MS = 45 * 1000;
const WAITLIST_WINDOW_MS = 15 * 60 * 1000;
const MAX_WAITLIST_IN_WINDOW = 3;

let inMemoryWaitlistTimestamps: number[] = [];

function readLocalWaitlistTimestamps(): number[] {
  const nowMs = Date.now();
  const minValid = nowMs - WAITLIST_WINDOW_MS;
  let stored: number[] = [];
  const raw = safeStorageGet(WAITLIST_RATE_LIMIT_KEY, 'local');
  if (raw) {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        stored = parsed.filter((t) => typeof t === 'number' && Number.isFinite(t) && t >= minValid);
      }
    } catch {
      stored = [];
    }
  }
  return Array.from(
    new Set([...inMemoryWaitlistTimestamps, ...stored].filter((t) => t >= minValid && t <= nowMs + 60000))
  ).sort((a, b) => a - b);
}

export function recordClientWaitlistAttempt(): void {
  const nowMs = Date.now();
  const next = [...readLocalWaitlistTimestamps(), nowMs].slice(-10);
  inMemoryWaitlistTimestamps = next;
  safeStorageSet(WAITLIST_RATE_LIMIT_KEY, JSON.stringify(next), 'local');
}

export function evaluateClientWaitlistRateLimit(): BookingRateLimitCheck {
  const nowMs = Date.now();
  const attempts = readLocalWaitlistTimestamps();
  if (attempts.length > 0) {
    const lastAttempt = attempts[attempts.length - 1];
    const elapsed = nowMs - lastAttempt;
    if (elapsed >= 0 && elapsed < WAITLIST_COOLDOWN_MS) {
      return {
        allowed: false,
        reason: 'cooldown',
        retryAfterSeconds: Math.max(1, Math.ceil((WAITLIST_COOLDOWN_MS - elapsed) / 1000)),
      };
    }
    if (attempts.length >= MAX_WAITLIST_IN_WINDOW) {
      const oldest = attempts[attempts.length - MAX_WAITLIST_IN_WINDOW];
      const retryMs = Math.max(1000, WAITLIST_WINDOW_MS - (nowMs - oldest));
      return {
        allowed: false,
        reason: 'burst',
        retryAfterSeconds: Math.ceil(retryMs / 1000),
      };
    }
  }
  return {
    allowed: true,
    retryAfterSeconds: 0,
  };
}


