import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocs,
  getDocsFromServer,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { AppointmentBooking, BookingAccessProof, BookingStatus } from '../types';
import { db, handleFirestoreError, OperationType } from './firebase';
import {
  isQuotaSoftCapReached,
  recordFirestoreRead,
} from './firestoreQuotaStore';
import {
  emitRealtimeSyncHint,
  registerRealtimeRefreshHandler,
  resetResilientRetry,
  scheduleResilientRetry,
} from './realtimeSync';
import {
  dispatchClientBackgroundPush,
  dispatchStaffBackgroundPush,
} from './webPushClient';
import { generateCheckInToken, parseScannedQrResult } from './clientQr';
import {
  getSessionOtpVerifiedPhones,
  isValidClientBookingPhoneFormat,
  verifyBookingAccessProof,
} from './bookingSecurity';
import {
  asDateString,
  asFiniteNum,
  asIsoString,
  asStr,
  safeCompareDesc,
} from './safeCoerce';
import { matchesClientSearch } from './searchMatch';
import {
  formatMoroccoCalendarDate,
  getTrustedNowDate,
  getTrustedNowIso,
  getTrustedNowMs,
} from './trustedTime';

const BOOKINGS_COLLECTION = 'bookings';

// Live in-memory cache kept in sync by Firestore onSnapshot
let memoryCache: AppointmentBooking[] = [];
let hasHydratedFromFirestore = false;

type BookingsListener = {
  onData: (bookings: AppointmentBooking[]) => void;
  onError?: (error: unknown) => void;
};

const listeners = new Set<BookingsListener>();
let activeUnsubscribe: (() => void) | null = null;
let bookingsRefreshUnsub: (() => void) | null = null;

function coerceBookingDoc(
  rawInput: unknown,
  docId: string,
  options?: { serverTimestampPending?: boolean }
): AppointmentBooking {
  const raw = (rawInput && typeof rawInput === 'object' ? rawInput : {}) as Record<string, unknown>;
  const id = asStr(raw.id, docId) || docId;
  const createdAt = asIsoString(raw.createdAt, '');
  const date = asDateString(raw.date, '') || (createdAt ? createdAt.slice(0, 10) : '');
  return {
    ...(raw as Partial<AppointmentBooking>),
    id,
    ticketNumber: asStr(raw.ticketNumber, '#SB-1000'),
    barberId: asStr(raw.barberId, 'hassan'),
    barberName: asStr(raw.barberName, 'Hassan ait boumlik'),
    date,
    timeSlot: asStr(raw.timeSlot, '16:00'),
    clientName: asStr(raw.clientName, 'Client'),
    clientPhone: asStr(raw.clientPhone, ''),
    status: (asStr(raw.status, 'pending') || 'pending') as BookingStatus,
    createdAt,
    services: Array.isArray(raw.services) ? raw.services : [],
    finalTotalMAD: raw.finalTotalMAD !== undefined ? asFiniteNum(raw.finalTotalMAD, 0) : undefined,
    originalTotalMAD: raw.originalTotalMAD !== undefined ? asFiniteNum(raw.originalTotalMAD, 0) : undefined,
    totalSavingsMAD: raw.totalSavingsMAD !== undefined ? asFiniteNum(raw.totalSavingsMAD, 0) : undefined,
    attendanceConfirmedAt:
      raw.attendanceConfirmedAt !== undefined
        ? asIsoString(raw.attendanceConfirmedAt, '')
        : undefined,
    advancePaidMAD:
      raw.advancePaidMAD !== undefined
        ? Math.max(0, Math.min(50000, asFiniteNum(raw.advancePaidMAD, 0)))
        : undefined,
    advancePaidAt:
      raw.advancePaidAt !== undefined
        ? asIsoString(raw.advancePaidAt, '')
        : undefined,
    advanceCaisseEntryId:
      raw.advanceCaisseEntryId !== undefined
        ? asStr(raw.advanceCaisseEntryId, '')
        : undefined,
    whatsappVerificationCode:
      raw.whatsappVerificationCode !== undefined
        ? asStr(raw.whatsappVerificationCode, '').slice(0, 32) || undefined
        : undefined,
    whatsappConfirmedAt:
      raw.whatsappConfirmedAt !== undefined
        ? asIsoString(raw.whatsappConfirmedAt, '') || undefined
        : undefined,
    otpVerifiedAt:
      raw.otpVerifiedAt !== undefined
        ? asIsoString(raw.otpVerifiedAt, '') || undefined
        : undefined,
    accessVerificationMethod:
      raw.accessVerificationMethod === 'ticket_phone' ||
      raw.accessVerificationMethod === 'otp' ||
      raw.accessVerificationMethod === 'whatsapp_code' ||
      raw.accessVerificationMethod === 'staff'
        ? raw.accessVerificationMethod
        : undefined,
    firestoreServerCreatedAt:
      raw.firestoreServerCreatedAt !== undefined && raw.firestoreServerCreatedAt !== null
        ? asIsoString(raw.firestoreServerCreatedAt, '') || undefined
        : undefined,
    serverTimestampPending: options?.serverTimestampPending ?? false,
  };
}

function sortBookingsDesc(list: AppointmentBooking[]): AppointmentBooking[] {
  return [...list].sort((a, b) => {
    const aKey = asIsoString(a.createdAt, '') || asDateString(a.date, '');
    const bKey = asIsoString(b.createdAt, '') || asDateString(b.date, '');
    if (aKey !== bKey) return safeCompareDesc(aKey, bKey);
    return safeCompareDesc(a.id, b.id);
  });
}

function commitBookingsCache(nextList: AppointmentBooking[], broadcastHint = false): void {
  memoryCache = sortBookingsDesc(nextList);
  hasHydratedFromFirestore = true;
  listeners.forEach((listener) => {
    try {
      listener.onData(memoryCache);
    } catch (err) {
      console.error('Error in booking listener callback:', err);
    }
  });
  if (broadcastHint) {
    emitRealtimeSyncHint('bookings');
  }
}

/**
 * Recursively strips `undefined` values so Firestore rejects zero writes due to undefined properties.
 */
function stripUndefinedDeep<T>(value: T): T {
  if (Array.isArray(value)) {
    return value
      .filter((item) => item !== undefined)
      .map((item) => stripUndefinedDeep(item)) as unknown as T;
  }
  if (value !== null && typeof value === 'object') {
    const result: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) {
        result[k] = stripUndefinedDeep(v);
      }
    }
    return result as T;
  }
  return value;
}

function buildSanitizedBooking(booking: AppointmentBooking): Record<string, unknown> {
  const cleanId = booking.id.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 128);
  const sanitized: Record<string, unknown> = {
    id: cleanId,
    ticketNumber: String(booking.ticketNumber || '#SB-1000').slice(0, 32),
    barberId: String(booking.barberId || 'hassan').slice(0, 64),
    barberName: String(booking.barberName || 'Hassan ait boumlik').slice(0, 100),
    date: String(booking.date || formatMoroccoCalendarDate(getTrustedNowDate())).slice(0, 20),
    timeSlot: String(booking.timeSlot || '16:00').slice(0, 16),
    clientName: String(booking.clientName || 'Client').slice(0, 120),
    clientPhone: booking.isAdminWalkIn
      ? String(booking.clientPhone || '').trim().slice(0, 40)
      : String(booking.clientPhone || '0000000000').slice(0, 40),
    status: booking.status || 'pending',
    createdAt: String(booking.createdAt || getTrustedNowIso()).slice(0, 64),
    services: Array.isArray(booking.services) ? stripUndefinedDeep(booking.services.slice(0, 20)) : [],
  };

  if (booking.barberColor) sanitized.barberColor = String(booking.barberColor).slice(0, 20);
  if (booking.clientEmail && booking.clientEmail.trim()) {
    sanitized.clientEmail = booking.clientEmail.trim().slice(0, 120);
  }
  if (booking.clientNotes && booking.clientNotes.trim()) {
    sanitized.clientNotes = booking.clientNotes.trim().slice(0, 400);
  }
  if (booking.notes && booking.notes.trim()) {
    sanitized.notes = booking.notes.trim().slice(0, 500);
  }
  if (Array.isArray(booking.cartItemsSummary)) {
    sanitized.cartItemsSummary = stripUndefinedDeep(booking.cartItemsSummary.slice(0, 20));
  }
  if (typeof booking.originalTotalMAD === 'number' && Number.isFinite(booking.originalTotalMAD)) {
    sanitized.originalTotalMAD = Math.max(0, Math.min(50000, booking.originalTotalMAD));
  }
  if (typeof booking.finalTotalMAD === 'number' && Number.isFinite(booking.finalTotalMAD)) {
    sanitized.finalTotalMAD = Math.max(0, Math.min(50000, booking.finalTotalMAD));
  }
  if (typeof booking.totalSavingsMAD === 'number' && Number.isFinite(booking.totalSavingsMAD)) {
    sanitized.totalSavingsMAD = Math.max(0, Math.min(50000, booking.totalSavingsMAD));
  }
  if (typeof booking.noWaitApplied === 'boolean') {
    sanitized.noWaitApplied = booking.noWaitApplied;
  }
  if (typeof booking.noWaitLocked === 'boolean') {
    sanitized.noWaitLocked = booking.noWaitLocked;
  }
  if (typeof booking.noWaitFeeMAD === 'number' && Number.isFinite(booking.noWaitFeeMAD)) {
    sanitized.noWaitFeeMAD = Math.max(0, Math.min(5000, Math.round(booking.noWaitFeeMAD)));
  }
  if (booking.bookingMethod === 'site' || booking.bookingMethod === 'whatsapp') {
    sanitized.bookingMethod = booking.bookingMethod;
  }
  if (
    booking.drinkPreference === 'coffee' ||
    booking.drinkPreference === 'tea' ||
    booking.drinkPreference === 'none'
  ) {
    sanitized.drinkPreference = booking.drinkPreference;
  }
  if (typeof booking.totalDurationMinutes === 'number' && Number.isFinite(booking.totalDurationMinutes)) {
    sanitized.totalDurationMinutes = Math.max(0, Math.min(1000, booking.totalDurationMinutes));
  }
  if (typeof booking.isFlexibleTime === 'boolean') {
    sanitized.isFlexibleTime = booking.isFlexibleTime;
  }
  if (booking.preferredTimeHint && booking.preferredTimeHint.trim()) {
    sanitized.preferredTimeHint = booking.preferredTimeHint.trim().slice(0, 32);
  }
  if (booking.rescheduledTo && booking.rescheduledTo.date && booking.rescheduledTo.time) {
    sanitized.rescheduledTo = {
      date: String(booking.rescheduledTo.date).slice(0, 20),
      time: String(booking.rescheduledTo.time).slice(0, 16),
    };
  }
  if (
    booking.clientLanguage &&
    ['fr', 'ar', 'en', 'amz', 'es'].includes(booking.clientLanguage)
  ) {
    sanitized.clientLanguage = booking.clientLanguage;
  }
  if (booking.adminNotes !== undefined && booking.adminNotes !== '') {
    sanitized.adminNotes = String(booking.adminNotes).slice(0, 500);
  }
  if (booking.cihReceiptName && booking.cihReceiptName.trim()) {
    sanitized.cihReceiptName = booking.cihReceiptName.trim().slice(0, 160);
  }
  if (booking.cihReceiptPreview && booking.cihReceiptPreview.trim()) {
    sanitized.cihReceiptPreview = booking.cihReceiptPreview.slice(0, 200000);
  }
  if (booking.cihReceiptUploadedAt && booking.cihReceiptUploadedAt.trim()) {
    sanitized.cihReceiptUploadedAt = booking.cihReceiptUploadedAt.trim().slice(0, 64);
  }
  if (booking.loyaltyRewardApplied && booking.loyaltyRewardApplied.trim()) {
    sanitized.loyaltyRewardApplied = booking.loyaltyRewardApplied.trim().slice(0, 200);
  }
  if (booking.attendanceConfirmedAt && booking.attendanceConfirmedAt.trim()) {
    sanitized.attendanceConfirmedAt = booking.attendanceConfirmedAt.trim().slice(0, 64);
  }
  if (booking.checkInToken && booking.checkInToken.trim()) {
    sanitized.checkInToken = booking.checkInToken.trim().slice(0, 32);
  }
  if (booking.checkedInAt && booking.checkedInAt.trim()) {
    sanitized.checkedInAt = booking.checkedInAt.trim().slice(0, 64);
  }
  if (booking.caisseLoggedAt && booking.caisseLoggedAt.trim()) {
    sanitized.caisseLoggedAt = booking.caisseLoggedAt.trim().slice(0, 64);
  }
  if (booking.caisseEntryId && booking.caisseEntryId.trim()) {
    sanitized.caisseEntryId = booking.caisseEntryId.trim().slice(0, 128);
  }
  if (typeof booking.advancePaidMAD === 'number' && Number.isFinite(booking.advancePaidMAD)) {
    sanitized.advancePaidMAD = Math.max(0, Math.min(50000, booking.advancePaidMAD));
  }
  if (booking.advancePaidAt && booking.advancePaidAt.trim()) {
    sanitized.advancePaidAt = booking.advancePaidAt.trim().slice(0, 64);
  }
  if (booking.advanceCaisseEntryId && booking.advanceCaisseEntryId.trim()) {
    sanitized.advanceCaisseEntryId = booking.advanceCaisseEntryId.trim().slice(0, 128);
  }
  if (booking.deviceFingerprint && booking.deviceFingerprint.trim()) {
    sanitized.deviceFingerprint = booking.deviceFingerprint.trim().slice(0, 128);
  }
  if (booking.clientIpHash && booking.clientIpHash.trim()) {
    sanitized.clientIpHash = booking.clientIpHash.trim().slice(0, 128);
  }
  if (typeof booking.isAdminWalkIn === 'boolean') {
    sanitized.isAdminWalkIn = booking.isAdminWalkIn;
  }
  if (booking.whatsappVerificationCode && booking.whatsappVerificationCode.trim()) {
    sanitized.whatsappVerificationCode = booking.whatsappVerificationCode.trim().slice(0, 32);
  }
  if (booking.whatsappConfirmedAt && booking.whatsappConfirmedAt.trim()) {
    sanitized.whatsappConfirmedAt = booking.whatsappConfirmedAt.trim().slice(0, 64);
  }
  if (booking.otpVerifiedAt && booking.otpVerifiedAt.trim()) {
    sanitized.otpVerifiedAt = booking.otpVerifiedAt.trim().slice(0, 64);
  }
  if (
    booking.accessVerificationMethod &&
    ['ticket_phone', 'otp', 'whatsapp_code', 'staff'].includes(booking.accessVerificationMethod)
  ) {
    sanitized.accessVerificationMethod = booking.accessVerificationMethod;
  }

  return sanitized;
}

function getBookingsActiveCutoffDate(): string {
  const d = new Date();
  d.setDate(d.getDate() - 30);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
}

function buildActiveBookingsQuery() {
  return query(
    collection(db, BOOKINGS_COLLECTION),
    where('date', '>=', getBookingsActiveCutoffDate()),
    limit(250)
  );
}

function ensureFirestoreListener() {
  if (!bookingsRefreshUnsub) {
    bookingsRefreshUnsub = registerRealtimeRefreshHandler(
      'bookings',
      'bookings',
      async () => {
        if (listeners.size === 0) return;
        if (isQuotaSoftCapReached()) return;
        ensureFirestoreListener();
        try {
          const activeQuery = buildActiveBookingsQuery();
          const snap = await (async () => {
            try {
              return await getDocsFromServer(activeQuery);
            } catch {
              return await getDocs(activeQuery);
            }
          })();
          recordFirestoreRead(snap.docs.length, 'bookings_refresh');
          const items: AppointmentBooking[] = snap.docs.map((docSnap) =>
            coerceBookingDoc(docSnap.data({ serverTimestamps: 'estimate' }), docSnap.id, {
              serverTimestampPending: Boolean(docSnap.metadata?.hasPendingWrites),
            })
          );
          commitBookingsCache(items);
        } catch (err) {
          console.warn('Bookings wake refresh warning:', err);
        }
      }
    );
  }
  if (activeUnsubscribe) return;

  activeUnsubscribe = onSnapshot(
    buildActiveBookingsQuery(),
    (snapshot) => {
      resetResilientRetry('bookings');
      if (!snapshot.metadata?.fromCache) {
        recordFirestoreRead(snapshot.docs.length, 'bookings_stream', true);
      }
      const nextBookings: AppointmentBooking[] = snapshot.docs.map((docSnap) =>
        coerceBookingDoc(docSnap.data({ serverTimestamps: 'estimate' }), docSnap.id, {
          serverTimestampPending: Boolean(docSnap.metadata?.hasPendingWrites),
        })
      );

      commitBookingsCache(nextBookings);
    },
    (error) => {
      if (activeUnsubscribe) {
        try {
          activeUnsubscribe();
        } catch {
          // Ignore
        }
        activeUnsubscribe = null;
      }
      listeners.forEach((listener) => {
        if (listener.onError) {
          try {
            listener.onError(error);
          } catch {
            // Ignore listener error handler issue
          }
        }
      });
      scheduleResilientRetry(
        'bookings',
        () => listeners.size > 0,
        () => ensureFirestoreListener(),
        error
      );
    }
  );
}

/**
 * Subscribe to real-time Firestore `bookings` updates across all devices.
 */
export function subscribeToBookings(
  onData: (bookings: AppointmentBooking[]) => void,
  onError?: (error: unknown) => void
): () => void {
  const listener: BookingsListener = { onData, onError };
  listeners.add(listener);

  ensureFirestoreListener();

  if (hasHydratedFromFirestore) {
    onData(memoryCache);
  }

  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) {
      resetResilientRetry('bookings');
      if (activeUnsubscribe) {
        activeUnsubscribe();
        activeUnsubscribe = null;
      }
      if (bookingsRefreshUnsub) {
        bookingsRefreshUnsub();
        bookingsRefreshUnsub = null;
      }
      hasHydratedFromFirestore = false;
    }
  };
}

/**
 * Returns the latest Firestore-synchronized bookings cached in memory.
 */
export function getAllBookings(): AppointmentBooking[] {
  return memoryCache;
}

/**
 * Explicitly fetches all bookings from Firestore once (helpful before a stream hydrates).
 */
export async function fetchAllBookingsOnce(): Promise<AppointmentBooking[]> {
  try {
    let snap;
    try {
      snap = await getDocsFromServer(collection(db, BOOKINGS_COLLECTION));
    } catch {
      snap = await getDocs(collection(db, BOOKINGS_COLLECTION));
    }
    const items = sortBookingsDesc(
      snap.docs.map((d) => coerceBookingDoc(d.data({ serverTimestamps: 'estimate' }), d.id))
    );
    commitBookingsCache(items);
    return items;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, BOOKINGS_COLLECTION);
  }
}

/**
 * Normalizes ticket numbers (e.g., "#SB-7328", "SB-7328", "7328", "sb-7328")
 */
function cleanTicketString(ticket: string): string {
  return asStr(ticket, '').trim().replace(/^#+/, '').replace(/^SB-?/i, '').trim().toUpperCase();
}

/**
 * Normalizes Moroccan phone numbers across "+212...", "212...", "06...", and spaced formats.
 */
export function normalizeMoroccanPhoneDigits(rawPhone: string): string {
  let digits = asStr(rawPhone, '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('00212') && digits.length >= 13) {
    digits = digits.slice(5);
  } else if (digits.startsWith('212') && digits.length >= 11) {
    digits = digits.slice(3);
  } else if (digits.startsWith('00') && digits.length >= 10) {
    digits = digits.slice(2);
  }
  if (digits.startsWith('0') && digits.length >= 10) {
    digits = digits.slice(1);
  }
  return digits;
}

export function getBookingByTicket(
  ticket: string,
  sourceBookings: AppointmentBooking[] = memoryCache
): AppointmentBooking | undefined {
  if (!ticket) return undefined;
  const rawClean = asStr(ticket, '').trim().toUpperCase();
  const digitsOrCode = cleanTicketString(ticket);

  return sourceBookings.find((b) => {
    const ticketNum = asStr(b.ticketNumber, '');
    const bRaw = ticketNum.toUpperCase();
    const bClean = cleanTicketString(ticketNum);

    if (bRaw === rawClean || bRaw === `#${rawClean}` || bRaw.replace('#', '') === rawClean) {
      return true;
    }
    if (digitsOrCode && bClean === digitsOrCode) {
      return true;
    }
    if (
      digitsOrCode.length >= 3 &&
      digitsOrCode.length <= 6 &&
      (bRaw.includes(digitsOrCode) || asStr(b.id, '').includes(digitsOrCode))
    ) {
      return true;
    }
    return false;
  });
}

export function getBookingsByPhone(
  rawPhone: string,
  sourceBookings: AppointmentBooking[] = memoryCache
): AppointmentBooking[] {
  const rawDigits = asStr(rawPhone, '').replace(/\D/g, '');
  const canonicalDigits = normalizeMoroccanPhoneDigits(rawPhone);
  if (rawDigits.length < 4 && canonicalDigits.length < 4) return [];

  return sourceBookings.filter((b) => {
    const phone = asStr(b.clientPhone, '');
    const bRawDigits = phone.replace(/\D/g, '');
    const bCanonical = normalizeMoroccanPhoneDigits(phone);
    return (
      (rawDigits.length >= 4 && (bRawDigits.includes(rawDigits) || rawDigits.includes(bRawDigits))) ||
      (canonicalDigits.length >= 4 && (bCanonical.includes(canonicalDigits) || canonicalDigits.includes(bCanonical)))
    );
  });
}

export function matchesUniversalBookingQuery(
  booking: AppointmentBooking,
  rawQuery: string
): boolean {
  const q = asStr(rawQuery, '').trim();
  if (!q) return true;

  const qLower = q.toLowerCase();
  const qUpper = q.toUpperCase();
  const cleanQTicket = cleanTicketString(q);
  const ticketNum = asStr(booking.ticketNumber, '');
  const bTicketUpper = ticketNum.toUpperCase();
  const bTicketClean = cleanTicketString(ticketNum);

  // 1. Ticket ID matching (#SB-1234, SB-1234, 1234)
  if (
    bTicketUpper === qUpper ||
    bTicketUpper.replace('#', '') === qUpper.replace('#', '') ||
    bTicketUpper.includes(qUpper) ||
    (cleanQTicket.length >= 2 && bTicketClean.includes(cleanQTicket))
  ) {
    return true;
  }

  // 2 & 3. Normalized Moroccan phone (+212 / 0 / partial digits) & Arabic/Latin/Arabizi Name / Barber / Email / Notes matching
  const phoneLookupQuery = qLower.startsWith('c_') ? q.slice(2) : q;
  return matchesClientSearch(phoneLookupQuery, {
    names: [booking.clientName, booking.barberName],
    phones: [booking.clientPhone],
    extraTexts: [
      booking.ticketNumber,
      booking.clientEmail,
      booking.notes,
      booking.clientNotes,
    ],
  });
}

export function findBookingsUniversal(
  rawQuery: string,
  sourceBookings: AppointmentBooking[] = memoryCache
): AppointmentBooking[] {
  const q = rawQuery.trim();
  if (!q) return sourceBookings;

  const byExactTicket = getBookingByTicket(q, sourceBookings);
  const byPhone = getBookingsByPhone(q, sourceBookings);
  const loose = sourceBookings.filter((b) => matchesUniversalBookingQuery(b, q));

  const seen = new Set<string>();
  const ordered: AppointmentBooking[] = [];

  if (byExactTicket) {
    seen.add(byExactTicket.id);
    ordered.push(byExactTicket);
  }
  [...byPhone, ...loose].forEach((b) => {
    if (!seen.has(b.id)) {
      seen.add(b.id);
      ordered.push(b);
    }
  });

  return ordered;
}

/**
 * Verified client-facing booking lookup (Stage 1 security):
 * External clients CANNOT inspect appointments using a phone number alone or ticket code alone.
 * Access requires EITHER:
 *   - Staff override (`bypassForStaff: true`, Admin/barber inspection only), OR
 *   - Session-verified Phone OTP (`otpVerifiedPhone` / Firebase Phone Auth), OR
 *   - Paired matching Phone + `#SB-XXXX` Ticket Code (including signed Check-In QR payloads).
 */
export function findVerifiedClientBookings(
  proof: BookingAccessProof,
  sourceBookings: AppointmentBooking[] = memoryCache
): AppointmentBooking[] {
  if (proof.bypassForStaff) {
    const rawQ = (proof.ticketCode || proof.phone || proof.checkInToken || '').trim();
    if (!rawQ) return [];
    const byTicket = getBookingByTicket(rawQ, sourceBookings);
    const digitsSource = /^c_\d+$/i.test(rawQ) ? rawQ.slice(2) : rawQ;
    const norm = normalizeMoroccanPhoneDigits(digitsSource);
    const results: AppointmentBooking[] = [];
    const seen = new Set<string>();
    if (byTicket) {
      seen.add(byTicket.id);
      results.push(byTicket);
    }
    if (norm.length >= 8) {
      getBookingsByPhone(digitsSource, sourceBookings).forEach((b) => {
        if (!seen.has(b.id)) {
          seen.add(b.id);
          results.push(b);
        }
      });
    }
    return results;
  }

  return sourceBookings.filter((b) => verifyBookingAccessProof(b, proof));
}

/**
 * Restricted client-facing lookup: prevents phone-only or ticket-only enumeration
 * on public tracking, lookup, and loyalty screens unless staff bypass or verified OTP/paired proof is supplied.
 */
export function findPublicClientBookings(
  rawQuery: string,
  sourceBookings: AppointmentBooking[] = memoryCache,
  proof?: BookingAccessProof
): AppointmentBooking[] {
  const q = rawQuery.trim();
  if (!q && !proof?.otpVerifiedPhone) return [];

  if (proof?.bypassForStaff) {
    return findVerifiedClientBookings(
      {
        bypassForStaff: true,
        ticketCode: q,
        phone: q,
      },
      sourceBookings
    );
  }

  // If caller passed a paired QR payload (#checkin=#SB-1234&k=0635392503), verify both ticket + phone token
  const parsedQr = q ? parseScannedQrResult(q) : null;
  if (parsedQr?.kind === 'checkin' && parsedQr.query && parsedQr.checkInToken) {
    return findVerifiedClientBookings(
      {
        ticketCode: parsedQr.query,
        phone: parsedQr.checkInToken,
        checkInToken: parsedQr.checkInToken,
        otpVerifiedPhone: proof?.otpVerifiedPhone,
      },
      sourceBookings
    );
  }

  // Allow query via explicit proof or verified OTP phone in active session
  const sessionOtpPhones = getSessionOtpVerifiedPhones();
  const digitsSource = /^c_\d+$/i.test(q) ? q.slice(2) : q;
  const queryPhoneNorm = normalizeMoroccanPhoneDigits(digitsSource);
  const effectiveOtpPhone =
    proof?.otpVerifiedPhone ||
    (queryPhoneNorm.length >= 8 && sessionOtpPhones.includes(queryPhoneNorm)
      ? queryPhoneNorm
      : undefined);

  if (effectiveOtpPhone) {
    return findVerifiedClientBookings(
      {
        phone: queryPhoneNorm || effectiveOtpPhone,
        ticketCode: proof?.ticketCode,
        otpVerifiedPhone: effectiveOtpPhone,
      },
      sourceBookings
    );
  }

  if (proof && (proof.phone || proof.checkInToken) && proof.ticketCode) {
    return findVerifiedClientBookings(proof, sourceBookings);
  }

  return [];
}

/**
 * Writes a new booking directly to Cloud Firestore (`bookings/{id}`).
 */
export async function createNewBooking(
  bookingData: Omit<AppointmentBooking, 'id' | 'ticketNumber' | 'createdAt' | 'status'> & {
    id?: string;
    ticketNumber?: string;
    status?: BookingStatus;
  }
): Promise<AppointmentBooking> {
  if (!bookingData.isAdminWalkIn && !isValidClientBookingPhoneFormat(bookingData.clientPhone)) {
    throw new Error('INVALID_MOROCCAN_PHONE');
  }

  const nextNum = Math.floor(1000 + Math.random() * 9000);
  const ticketNumber = bookingData.ticketNumber || `#SB-${nextNum}`;
  const id =
    bookingData.id ||
    `booking-${getTrustedNowMs()}-${Math.random().toString(36).substring(2, 6)}`;

  const newBooking: AppointmentBooking = {
    ...bookingData,
    id,
    ticketNumber,
    checkInToken: bookingData.checkInToken || generateCheckInToken(bookingData.clientPhone),
    status: bookingData.status || 'pending',
    createdAt: getTrustedNowIso(),
  };

  const path = `${BOOKINGS_COLLECTION}/${id}`;
  try {
    const payload = {
      ...buildSanitizedBooking(newBooking),
      firestoreServerCreatedAt: serverTimestamp(),
    };
    const bookingDocRef = doc(db, BOOKINGS_COLLECTION, id);
    await setDoc(bookingDocRef, payload);

    let resolvedBooking: AppointmentBooking = newBooking;
    try {
      const createdSnap = await getDoc(bookingDocRef);
      if (createdSnap.exists()) {
        const coerced = coerceBookingDoc(
          createdSnap.data({ serverTimestamps: 'estimate' }),
          createdSnap.id,
          { serverTimestampPending: Boolean(createdSnap.metadata?.hasPendingWrites) }
        );
        resolvedBooking = {
          ...newBooking,
          ...coerced,
          firestoreServerCreatedAt: coerced.firestoreServerCreatedAt || newBooking.firestoreServerCreatedAt,
          serverTimestampPending: coerced.serverTimestampPending,
        };
      }
    } catch {
      // Fallback safely to optimistic memory cache until snapshot resolves serverTimestamp
    }

    commitBookingsCache([resolvedBooking, ...memoryCache.filter((b) => b.id !== id)], true);

    // Dispatch background VAPID Web Push to Master Admin + assigned barber
    const slotText =
      resolvedBooking.status === 'flexible_pending' || resolvedBooking.isFlexibleTime
        ? `توقيت مرن (بانتظار اختيارك لأقرب وقت${resolvedBooking.preferredTimeHint ? ` حول ${resolvedBooking.preferredTimeHint}` : ''})`
        : `${resolvedBooking.date} الساعة ${resolvedBooking.timeSlot}`;
    void dispatchStaffBackgroundPush({
      barberId: resolvedBooking.barberId,
      eventType: 'new_booking',
      ticketNumber: resolvedBooking.ticketNumber,
      url: '/admin',
      tag: `sb-new-booking-${resolvedBooking.id}`,
      title:
        resolvedBooking.status === 'flexible_pending'
          ? `Salon Boumlik • طلب وقت مرن (${resolvedBooking.ticketNumber})`
          : resolvedBooking.status === 'confirmed'
          ? `Salon Boumlik • حجز مؤكد (${resolvedBooking.ticketNumber})`
          : `Salon Boumlik • حجز جديد بانتظار الموافقة (${resolvedBooking.ticketNumber})`,
      body: resolvedBooking.cihReceiptName
        ? `الزبون ${resolvedBooking.clientName} حجز مع ${resolvedBooking.barberName} (${slotText}) مع إيصال CIH.`
        : `الزبون ${resolvedBooking.clientName} حجز مع ${resolvedBooking.barberName} (${slotText}).`,
    });

    return resolvedBooking;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

/**
 * Updates booking status (and optional adminNotes / rescheduledTo) directly in Cloud Firestore.
 */
export async function updateBookingStatus(
  id: string,
  newStatus: BookingStatus,
  adminNotes?: string,
  rescheduledTo?: { date: string; time: string }
): Promise<AppointmentBooking | null> {
  const path = `${BOOKINGS_COLLECTION}/${id}`;
  try {
    const updatePayload: Record<string, unknown> = {
      status: newStatus,
    };
    if (adminNotes !== undefined) {
      updatePayload.adminNotes = String(adminNotes).slice(0, 500);
    }
    if (rescheduledTo !== undefined) {
      updatePayload.rescheduledTo = {
        date: String(rescheduledTo.date).slice(0, 20),
        time: String(rescheduledTo.time).slice(0, 16),
      };
    }

    await updateDoc(doc(db, BOOKINGS_COLLECTION, id), updatePayload);

    let targetBooking = memoryCache.find((b) => b.id === id);
    if (!targetBooking) {
      const snap = await getDoc(doc(db, BOOKINGS_COLLECTION, id));
      if (snap.exists()) {
        targetBooking = snap.data() as AppointmentBooking;
      }
    }

    if (!targetBooking) return null;
    const updatedBooking: AppointmentBooking = {
      ...targetBooking,
      status: newStatus,
      adminNotes: adminNotes !== undefined ? adminNotes : targetBooking.adminNotes,
      rescheduledTo: rescheduledTo !== undefined ? rescheduledTo : targetBooking.rescheduledTo,
    };
    commitBookingsCache(memoryCache.map((b) => (b.id === id ? updatedBooking : b)), true);

    // Dispatch background Web Push to client devices when status or time updates
    const cLang = updatedBooking.clientLanguage || 'ar';
    if (newStatus === 'confirmed') {
      void dispatchClientBackgroundPush({
        clientPhone: updatedBooking.clientPhone,
        ticketNumber: updatedBooking.ticketNumber,
        eventType: 'booking_confirmed',
        url: `/#track=${encodeURIComponent(updatedBooking.ticketNumber)}`,
        tag: `sb-booking-${updatedBooking.id}-confirmed`,
        title:
          cLang === 'ar'
            ? `Salon Boumlik • تم تأكيد موعدك (${updatedBooking.ticketNumber})`
            : `Salon Boumlik • Rendez-vous confirmé (${updatedBooking.ticketNumber})`,
        body:
          cLang === 'ar'
            ? `تم تأكيد حجزك مع ${updatedBooking.barberName} بتاريخ ${updatedBooking.date} الساعة ${updatedBooking.timeSlot}.`
            : `Votre rendez-vous avec ${updatedBooking.barberName} est confirmé le ${updatedBooking.date} à ${updatedBooking.timeSlot}.`,
      });
    } else if (newStatus === 'rescheduled' && updatedBooking.rescheduledTo) {
      void dispatchClientBackgroundPush({
        clientPhone: updatedBooking.clientPhone,
        ticketNumber: updatedBooking.ticketNumber,
        eventType: 'booking_rescheduled',
        url: `/#track=${encodeURIComponent(updatedBooking.ticketNumber)}`,
        tag: `sb-booking-${updatedBooking.id}-rescheduled-${updatedBooking.rescheduledTo.time}`,
        title:
          cLang === 'ar'
            ? `Salon Boumlik • تحديث موعدك (${updatedBooking.ticketNumber})`
            : `Salon Boumlik • Nouvel horaire proposé (${updatedBooking.ticketNumber})`,
        body:
          cLang === 'ar'
            ? `تم تحديث الموعد مع ${updatedBooking.barberName} إلى ${updatedBooking.rescheduledTo.date} الساعة ${updatedBooking.rescheduledTo.time}.`
            : `Nouvel horaire avec ${updatedBooking.barberName} : ${updatedBooking.rescheduledTo.date} à ${updatedBooking.rescheduledTo.time}.`,
      });
    } else if (newStatus === 'rejected' || newStatus === 'cancelled') {
      void dispatchClientBackgroundPush({
        clientPhone: updatedBooking.clientPhone,
        ticketNumber: updatedBooking.ticketNumber,
        eventType: 'booking_updated',
        url: `/#track=${encodeURIComponent(updatedBooking.ticketNumber)}`,
        tag: `sb-booking-${updatedBooking.id}-${newStatus}`,
        title: `Salon Boumlik • ${updatedBooking.ticketNumber}`,
        body:
          adminNotes?.trim() ||
          (cLang === 'ar'
            ? 'تم تحديث حالة تذكرتك. اضغط لمراجعة التفاصيل.'
            : 'Le statut de votre réservation a été mis à jour.'),
      });
    }

    return updatedBooking;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

/**
 * Allows the assigned barber or Master Admin to assign the closest optimal date & time slot
 * to a flexible booking (`flexible_pending`), confirm it, and automatically notify the client.
 */
export async function assignFlexibleBookingSlot(
  id: string,
  assignedDate: string,
  assignedTime: string,
  adminNotes?: string
): Promise<AppointmentBooking | null> {
  const path = `${BOOKINGS_COLLECTION}/${id}`;
  try {
    const cleanDate = String(assignedDate || '').trim().slice(0, 20);
    const cleanTime = String(assignedTime || '').trim().slice(0, 16);
    const noteText = String(
      adminNotes ||
        `تم اختيار أفضل وقت متاح لك (${cleanDate} • ${cleanTime}) وتأكيد موعدك بنجاح.`
    ).slice(0, 500);

    await updateDoc(doc(db, BOOKINGS_COLLECTION, id), {
      date: cleanDate,
      timeSlot: cleanTime,
      status: 'confirmed' as BookingStatus,
      adminNotes: noteText,
      rescheduledTo: deleteField(),
    });

    let targetBooking = memoryCache.find((b) => b.id === id);
    if (!targetBooking) {
      const snap = await getDoc(doc(db, BOOKINGS_COLLECTION, id));
      if (snap.exists()) {
        targetBooking = snap.data() as AppointmentBooking;
      }
    }
    if (!targetBooking) return null;

    const updatedBooking: AppointmentBooking = {
      ...targetBooking,
      date: cleanDate,
      timeSlot: cleanTime,
      status: 'confirmed',
      adminNotes: noteText,
      rescheduledTo: undefined,
    };
    commitBookingsCache(memoryCache.map((b) => (b.id === id ? updatedBooking : b)), true);

    const cLang = updatedBooking.clientLanguage || 'ar';
    void dispatchClientBackgroundPush({
      clientPhone: updatedBooking.clientPhone,
      ticketNumber: updatedBooking.ticketNumber,
      eventType: 'booking_confirmed',
      url: `/#track=${encodeURIComponent(updatedBooking.ticketNumber)}`,
      tag: `sb-booking-${updatedBooking.id}-assigned-${cleanTime}`,
      title:
        cLang === 'ar'
          ? `Salon Boumlik • تم تحديد وتأكيد موعدك (${updatedBooking.ticketNumber})`
          : `Salon Boumlik • Créneau assigné et confirmé (${updatedBooking.ticketNumber})`,
      body:
        cLang === 'ar'
          ? `اختار لك الحلاق ${updatedBooking.barberName} أفضل وقت متاح: ${cleanDate} الساعة ${cleanTime}. مرحباً بك!`
          : `${updatedBooking.barberName} a sélectionné votre créneau optimal : ${cleanDate} à ${cleanTime}.`,
    });

    return updatedBooking;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

/**
 * Moves a late-arriving client's booking directly to the nearest open slot for that barber,
 * immediately freeing up their missed original slot and confirming the new seat.
 */
export async function rescheduleBookingToNearestSlot(
  id: string,
  targetDate: string,
  targetTime: string,
  adminNotes?: string
): Promise<AppointmentBooking | null> {
  const path = `${BOOKINGS_COLLECTION}/${id}`;
  try {
    const cleanDate = String(targetDate || '').trim().slice(0, 20);
    const cleanTime = String(targetTime || '').trim().slice(0, 16);
    const noteText = String(
      adminNotes ||
        `بسبب التأخر عن الموعد السابق، تم تأجيل الحجز إلى أقرب وقت متاح (${cleanDate} • ${cleanTime}).`
    ).slice(0, 500);

    await updateDoc(doc(db, BOOKINGS_COLLECTION, id), {
      date: cleanDate,
      timeSlot: cleanTime,
      status: 'confirmed' as BookingStatus,
      adminNotes: noteText,
      rescheduledTo: deleteField(),
    });

    let targetBooking = memoryCache.find((b) => b.id === id);
    if (!targetBooking) {
      const snap = await getDoc(doc(db, BOOKINGS_COLLECTION, id));
      if (snap.exists()) {
        targetBooking = snap.data() as AppointmentBooking;
      }
    }
    if (!targetBooking) return null;

    const updatedBooking: AppointmentBooking = {
      ...targetBooking,
      date: cleanDate,
      timeSlot: cleanTime,
      status: 'confirmed',
      adminNotes: noteText,
      rescheduledTo: undefined,
    };
    commitBookingsCache(memoryCache.map((b) => (b.id === id ? updatedBooking : b)), true);

    const cLang = updatedBooking.clientLanguage || 'ar';
    void dispatchClientBackgroundPush({
      clientPhone: updatedBooking.clientPhone,
      ticketNumber: updatedBooking.ticketNumber,
      eventType: 'booking_rescheduled',
      url: `/#track=${encodeURIComponent(updatedBooking.ticketNumber)}`,
      tag: `sb-booking-${updatedBooking.id}-nearest-${cleanTime}`,
      title:
        cLang === 'ar'
          ? `Salon Boumlik • تأجيل لأقرب وقت متاح (${updatedBooking.ticketNumber})`
          : `Salon Boumlik • Créneau déplacé (${updatedBooking.ticketNumber})`,
      body:
        cLang === 'ar'
          ? `تم نقل موعدك مع ${updatedBooking.barberName} إلى ${cleanDate} الساعة ${cleanTime}.`
          : `Votre RDV avec ${updatedBooking.barberName} a été déplacé au ${cleanDate} à ${cleanTime}.`,
    });

    return updatedBooking;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

/**
 * Marks a booking as attended/completed with timestamp and optional reward tag in Cloud Firestore.
 */
export async function markBookingAttendanceCompleted(
  id: string,
  adminNotes?: string,
  loyaltyRewardApplied?: string
): Promise<AppointmentBooking | null> {
  const path = `${BOOKINGS_COLLECTION}/${id}`;
  try {
    const confirmedAt = getTrustedNowIso().slice(0, 64);
    const updatePayload: Record<string, unknown> = {
      status: 'completed' as BookingStatus,
      attendanceConfirmedAt: confirmedAt,
    };
    if (adminNotes !== undefined) {
      updatePayload.adminNotes = String(adminNotes).slice(0, 500);
    }
    if (loyaltyRewardApplied !== undefined && loyaltyRewardApplied.trim()) {
      updatePayload.loyaltyRewardApplied = loyaltyRewardApplied.trim().slice(0, 200);
    }

    await updateDoc(doc(db, BOOKINGS_COLLECTION, id), updatePayload);

    const existing = memoryCache.find((b) => b.id === id);
    if (!existing) return null;
    const updatedBooking: AppointmentBooking = {
      ...existing,
      status: 'completed',
      attendanceConfirmedAt: confirmedAt,
      adminNotes: adminNotes !== undefined ? adminNotes : existing.adminNotes,
      loyaltyRewardApplied:
        loyaltyRewardApplied !== undefined && loyaltyRewardApplied.trim()
          ? loyaltyRewardApplied.trim().slice(0, 200)
          : existing.loyaltyRewardApplied,
    };
    commitBookingsCache(memoryCache.map((b) => (b.id === id ? updatedBooking : b)), true);
    return updatedBooking;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

/**
 * Handles Client Acceptance or Rejection of a Proposed Rescheduled Time in Cloud Firestore.
 * Requires verified ownership proof (Phone + Ticket Code, Verified OTP, or Staff override).
 */
export async function clientRescheduleResponse(
  id: string,
  accepted: boolean,
  proof?: BookingAccessProof
): Promise<AppointmentBooking | null> {
  const path = `${BOOKINGS_COLLECTION}/${id}`;
  try {
    let existing = memoryCache.find((b) => b.id === id);
    if (!existing) {
      const snap = await getDoc(doc(db, BOOKINGS_COLLECTION, id));
      if (!snap.exists()) return null;
      existing = coerceBookingDoc(snap.data(), snap.id);
    }

    if (!verifyBookingAccessProof(existing, proof)) {
      throw new Error('UNAUTHORIZED_BOOKING_ACCESS');
    }

    if (accepted && existing.rescheduledTo) {
      const nextNotes = (
        (existing.adminNotes ? `${existing.adminNotes} | ` : '') +
        'تم قبول التوقيت الجديد من الزبون بنجاح.'
      ).slice(0, 500);

      await updateDoc(doc(db, BOOKINGS_COLLECTION, id), {
        date: existing.rescheduledTo.date,
        timeSlot: existing.rescheduledTo.time,
        status: 'confirmed',
        rescheduledTo: deleteField(),
        adminNotes: nextNotes,
      });

      const updatedBooking: AppointmentBooking = {
        ...existing,
        date: existing.rescheduledTo.date,
        timeSlot: existing.rescheduledTo.time,
        status: 'confirmed',
        rescheduledTo: undefined,
        adminNotes: nextNotes,
      };
      commitBookingsCache(memoryCache.map((b) => (b.id === id ? updatedBooking : b)), true);
      return updatedBooking;
    } else {
      const nextNotes = (
        (existing.adminNotes ? `${existing.adminNotes} | ` : '') +
        'تم رفض التوقيت المقترح وإلغاء الموعد من الزبون.'
      ).slice(0, 500);

      await updateDoc(doc(db, BOOKINGS_COLLECTION, id), {
        status: 'cancelled',
        adminNotes: nextNotes,
      });

      const updatedBooking: AppointmentBooking = {
        ...existing,
        status: 'cancelled',
        adminNotes: nextNotes,
      };
      commitBookingsCache(memoryCache.map((b) => (b.id === id ? updatedBooking : b)), true);
      return updatedBooking;
    }
  } catch (error) {
    if (error instanceof Error && error.message === 'UNAUTHORIZED_BOOKING_ACCESS') {
      throw error;
    }
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

/**
 * Cancels a booking directly from the client tracking page in Cloud Firestore.
 * Requires verified ownership proof (Phone + Ticket Code, Verified OTP, or Staff override).
 */
export async function cancelClientBooking(
  id: string,
  reason?: string,
  proof?: BookingAccessProof
): Promise<AppointmentBooking | null> {
  const path = `${BOOKINGS_COLLECTION}/${id}`;
  try {
    let existing = memoryCache.find((b) => b.id === id);
    if (!existing) {
      const snap = await getDoc(doc(db, BOOKINGS_COLLECTION, id));
      if (!snap.exists()) return null;
      existing = coerceBookingDoc(snap.data(), snap.id);
    }

    if (!verifyBookingAccessProof(existing, proof)) {
      throw new Error('UNAUTHORIZED_BOOKING_ACCESS');
    }

    const nextNotes = (
      (existing.adminNotes ? `${existing.adminNotes} | ` : '') +
      (reason || 'ألغى الزبون الموعد عبر تذكرته الإلكترونية.')
    ).slice(0, 500);

    await updateDoc(doc(db, BOOKINGS_COLLECTION, id), {
      status: 'cancelled',
      adminNotes: nextNotes,
    });

    const updatedBooking: AppointmentBooking = {
      ...existing,
      status: 'cancelled',
      adminNotes: nextNotes,
    };
    commitBookingsCache(memoryCache.map((b) => (b.id === id ? updatedBooking : b)), true);
    return updatedBooking;
  } catch (error) {
    if (error instanceof Error && error.message === 'UNAUTHORIZED_BOOKING_ACCESS') {
      throw error;
    }
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

/**
 * Updates the admin response note for a booking directly in Cloud Firestore.
 */
export async function updateBookingAdminNote(
  id: string,
  note: string
): Promise<AppointmentBooking | null> {
  const path = `${BOOKINGS_COLLECTION}/${id}`;
  try {
    const cleanNote = String(note || '').slice(0, 500);
    await updateDoc(doc(db, BOOKINGS_COLLECTION, id), {
      adminNotes: cleanNote,
    });

    const existing = memoryCache.find((b) => b.id === id);
    if (!existing) return null;
    const updatedBooking: AppointmentBooking = { ...existing, adminNotes: cleanNote };
    commitBookingsCache(memoryCache.map((b) => (b.id === id ? updatedBooking : b)), true);
    return updatedBooking;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

/**
 * Attaches or updates a client's CIH transfer receipt on an existing booking in Cloud Firestore.
 * Requires verified ownership proof when invoked by an external client.
 */
export async function updateBookingCihReceipt(
  id: string,
  receipt: {
    cihReceiptName: string;
    cihReceiptPreview?: string;
    cihReceiptUploadedAt: string;
  },
  proof?: BookingAccessProof
): Promise<AppointmentBooking | null> {
  const path = `${BOOKINGS_COLLECTION}/${id}`;
  try {
    let targetBooking = memoryCache.find((b) => b.id === id);
    if (!targetBooking) {
      const snap = await getDoc(doc(db, BOOKINGS_COLLECTION, id));
      if (snap.exists()) {
        targetBooking = coerceBookingDoc(snap.data(), snap.id);
      }
    }

    if (!targetBooking) return null;
    if (!verifyBookingAccessProof(targetBooking, proof)) {
      throw new Error('UNAUTHORIZED_BOOKING_ACCESS');
    }

    const cleanName = String(receipt.cihReceiptName || '').trim().slice(0, 160);
    const cleanUploadedAt = String(receipt.cihReceiptUploadedAt || getTrustedNowIso())
      .trim()
      .slice(0, 64);
    const cleanPreview =
      receipt.cihReceiptPreview && receipt.cihReceiptPreview.trim()
        ? receipt.cihReceiptPreview.slice(0, 200000)
        : '';

    const updatePayload: Record<string, unknown> = {
      cihReceiptName: cleanName,
      cihReceiptUploadedAt: cleanUploadedAt,
      cihReceiptPreview: cleanPreview ? cleanPreview : deleteField(),
    };

    await updateDoc(doc(db, BOOKINGS_COLLECTION, id), updatePayload);

    void dispatchStaffBackgroundPush({
      barberId: targetBooking.barberId,
      eventType: 'cih_receipt_uploaded',
      ticketNumber: targetBooking.ticketNumber,
      url: '/admin',
      tag: `sb-cih-receipt-${targetBooking.id}`,
      title: `Salon Boumlik • إيصال تحويل CIH (${targetBooking.ticketNumber})`,
      body: `قام الزبون ${targetBooking.clientName} بإرفاق إيصال التحويل البنكي CIH لموعد ${targetBooking.date} (${targetBooking.timeSlot}).`,
    });

    const updatedBooking: AppointmentBooking = {
      ...targetBooking,
      cihReceiptName: cleanName,
      cihReceiptPreview: cleanPreview || undefined,
      cihReceiptUploadedAt: cleanUploadedAt,
    };
    commitBookingsCache(memoryCache.map((b) => (b.id === id ? updatedBooking : b)), true);
    return updatedBooking;
  } catch (error) {
    if (error instanceof Error && error.message === 'UNAUTHORIZED_BOOKING_ACCESS') {
      throw error;
    }
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

/**
 * Records client arrival check-in via unique QR scan (`checkedInAt`) in Cloud Firestore.
 */
export async function checkInBookingByQr(
  id: string
): Promise<AppointmentBooking | null> {
  const path = `${BOOKINGS_COLLECTION}/${id}`;
  try {
    const nowIso = getTrustedNowIso().slice(0, 64);
    await updateDoc(doc(db, BOOKINGS_COLLECTION, id), {
      checkedInAt: nowIso,
    });

    let existing = memoryCache.find((b) => b.id === id);
    if (!existing) {
      const snap = await getDoc(doc(db, BOOKINGS_COLLECTION, id));
      if (snap.exists()) {
        existing = snap.data() as AppointmentBooking;
      }
    }
    if (!existing) return null;

    const updatedBooking: AppointmentBooking = {
      ...existing,
      checkedInAt: nowIso,
    };
    commitBookingsCache(memoryCache.map((b) => (b.id === id ? updatedBooking : b)), true);
    return updatedBooking;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

/**
 * Marks a completed appointment booking as logged into Caisse (`caisseLoggedAt` + `caisseEntryId`).
 */
export async function markBookingCaisseLogged(
  id: string,
  caisseEntryId: string
): Promise<AppointmentBooking | null> {
  const path = `${BOOKINGS_COLLECTION}/${id}`;
  const nowIso = getTrustedNowIso().slice(0, 64);
  const cleanEntryId = String(caisseEntryId || '').trim().slice(0, 128);

  const existingInMemory = memoryCache.find((b) => b.id === id);
  const optimisticBooking: AppointmentBooking | null = existingInMemory
    ? {
        ...existingInMemory,
        caisseLoggedAt: nowIso,
        caisseEntryId: cleanEntryId,
      }
    : null;

  if (optimisticBooking) {
    commitBookingsCache(
      memoryCache.map((b) => (b.id === id ? optimisticBooking : b)),
      true
    );
  }

  try {
    await updateDoc(doc(db, BOOKINGS_COLLECTION, id), {
      caisseLoggedAt: nowIso,
      caisseEntryId: cleanEntryId,
    });

    if (optimisticBooking) return optimisticBooking;

    const snap = await getDoc(doc(db, BOOKINGS_COLLECTION, id));
    if (!snap.exists()) return null;
    const loaded = {
      ...(snap.data() as AppointmentBooking),
      caisseLoggedAt: nowIso,
      caisseEntryId: cleanEntryId,
    };
    commitBookingsCache(
      memoryCache.map((b) => (b.id === id ? loaded : b)),
      true
    );
    return loaded;
  } catch (error) {
    const code =
      typeof error === 'object' && error !== null && 'code' in error
        ? String((error as { code?: unknown }).code || '').toLowerCase()
        : '';
    if (code === 'permission-denied') {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
    console.warn(`markBookingCaisseLogged deferred/offline (${path}):`, error);
    return optimisticBooking;
  }
}

/**
 * Records a partial/advance deposit ("تسبيق") against an appointment booking without marking
 * the final balance settled, so remaining balance due stays accurate and avoids double-counting.
 */
export async function recordBookingAdvanceDeposit(
  id: string,
  addedAmountMAD: number,
  caisseEntryId: string
): Promise<AppointmentBooking | null> {
  const path = `${BOOKINGS_COLLECTION}/${id}`;
  const nowIso = getTrustedNowIso().slice(0, 64);
  const cleanEntryId = String(caisseEntryId || '').trim().slice(0, 128);
  const cleanAdded = Math.max(0, Math.min(50000, Math.round(Number(addedAmountMAD) || 0)));

  const existingInMemory = memoryCache.find((b) => b.id === id);
  const prevAdvance = Math.max(0, Number(existingInMemory?.advancePaidMAD) || 0);
  const nextAdvance = Math.min(50000, Math.round(prevAdvance + cleanAdded));

  const optimisticBooking: AppointmentBooking | null = existingInMemory
    ? {
        ...existingInMemory,
        advancePaidMAD: nextAdvance,
        advancePaidAt: nowIso,
        advanceCaisseEntryId: cleanEntryId,
      }
    : null;

  if (optimisticBooking) {
    commitBookingsCache(
      memoryCache.map((b) => (b.id === id ? optimisticBooking : b)),
      true
    );
  }

  try {
    let remoteNextAdvance = nextAdvance;
    if (!existingInMemory) {
      const preSnap = await getDoc(doc(db, BOOKINGS_COLLECTION, id));
      if (preSnap.exists()) {
        const preData = preSnap.data() as Partial<AppointmentBooking>;
        remoteNextAdvance = Math.min(
          50000,
          Math.round(Math.max(0, Number(preData.advancePaidMAD) || 0) + cleanAdded)
        );
      }
    }

    await updateDoc(doc(db, BOOKINGS_COLLECTION, id), {
      advancePaidMAD: remoteNextAdvance,
      advancePaidAt: nowIso,
      advanceCaisseEntryId: cleanEntryId,
    });

    if (optimisticBooking) return optimisticBooking;

    const snap = await getDoc(doc(db, BOOKINGS_COLLECTION, id));
    if (!snap.exists()) return null;
    const loaded = {
      ...(snap.data() as AppointmentBooking),
      advancePaidMAD: remoteNextAdvance,
      advancePaidAt: nowIso,
      advanceCaisseEntryId: cleanEntryId,
    };
    commitBookingsCache(
      memoryCache.map((b) => (b.id === id ? loaded : b)),
      true
    );
    return loaded;
  } catch (error) {
    const code =
      typeof error === 'object' && error !== null && 'code' in error
        ? String((error as { code?: unknown }).code || '').toLowerCase()
        : '';
    if (code === 'permission-denied') {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
    console.warn(`recordBookingAdvanceDeposit deferred/offline (${path}):`, error);
    return optimisticBooking;
  }
}

/**
 * Deletes a booking document from Cloud Firestore.
 */
export async function deleteBooking(id: string): Promise<boolean> {
  const path = `${BOOKINGS_COLLECTION}/${id}`;
  try {
    await deleteDoc(doc(db, BOOKINGS_COLLECTION, id));
    commitBookingsCache(memoryCache.filter((b) => b.id !== id), true);
    return true;
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
