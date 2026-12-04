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

  if (cleanPhone.length < 9) return [];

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
    return bPhone.length >= 9 && bPhone === cleanPhone;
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
