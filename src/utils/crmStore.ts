import { useEffect, useState } from 'react';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  getDocsFromServer,
  limit,
  onSnapshot,
  query,
  setDoc,
} from 'firebase/firestore';
import { AppointmentBooking, CrmClientProfile } from '../types';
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
  deleteBooking,
  markBookingAttendanceCompleted,
  normalizeMoroccanPhoneDigits,
  updateBookingStatus,
} from './bookingStore';
import {
  computeBookingLoyaltyPoints,
  computeClientPointsSummary,
  getMilestoneRewardLabel,
  LoyaltyPointRewardKind,
} from './loyaltyEngine';
import { getCachedLoyaltyConfig } from './loyaltyConfigStore';
import { dispatchClientBackgroundPush } from './webPushClient';
import { asFiniteNum, asIsoString, asStr, safeCompareDesc } from './safeCoerce';

const CRM_COLLECTION = 'crm_clients';

export function getCrmDocId(rawPhone: string): string {
  const cleanedRaw = String(rawPhone || '').replace(/^c_/i, '');
  const canonical = normalizeMoroccanPhoneDigits(cleanedRaw);
  const fallback = cleanedRaw.replace(/\D/g, '');
  const key = (canonical || fallback || '00000').replace(/[^a-zA-Z0-9_-]/g, '');
  return `c_${key}`.slice(0, 64);
}

export function findCrmProfileByPhone(
  rawPhone: string,
  crmMap: Record<string, CrmClientProfile> = cachedCrmMap
): CrmClientProfile | undefined {
  const canonicalId = getCrmDocId(rawPhone);
  if (crmMap[canonicalId]) return crmMap[canonicalId];
  const canonicalDigits = normalizeMoroccanPhoneDigits(rawPhone);
  if (!canonicalDigits) return undefined;
  return Object.values(crmMap).find((p) => {
    const pDigits = normalizeMoroccanPhoneDigits(
      p.normalizedPhone || p.phoneDisplay || p.id.replace(/^c_/i, '')
    );
    return pDigits === canonicalDigits;
  });
}

export async function fetchCrmProfileByPhone(
  rawPhone: string
): Promise<CrmClientProfile | undefined> {
  const canonicalDigits = normalizeMoroccanPhoneDigits(rawPhone);
  if (canonicalDigits.length < 8) return undefined;

  const fromCache = findCrmProfileByPhone(rawPhone, cachedCrmMap);
  if (fromCache) return fromCache;

  const docId = getCrmDocId(rawPhone);
  try {
    const snap = await getDoc(doc(db, CRM_COLLECTION, docId));
    if (!snap.exists()) return undefined;
    return coerceCrmProfileDoc(snap.data(), snap.id);
  } catch {
    return undefined;
  }
}

let cachedCrmMap: Record<string, CrmClientProfile> = {};
let hasHydratedCrm = false;
const crmListeners = new Set<(map: Record<string, CrmClientProfile>) => void>();
let activeCrmUnsubscribe: (() => void) | null = null;
let crmRefreshUnsub: (() => void) | null = null;

function commitCrmCache(next: Record<string, CrmClientProfile>, broadcastHint = false): void {
  cachedCrmMap = next;
  hasHydratedCrm = true;
  crmListeners.forEach((cb) => {
    try {
      cb(cachedCrmMap);
    } catch (err) {
      console.warn('CRM listener callback error:', err);
    }
  });
  if (broadcastHint) {
    emitRealtimeSyncHint('crm');
  }
}

function coerceCrmProfileDoc(rawInput: unknown, docId: string): CrmClientProfile {
  const raw = (rawInput && typeof rawInput === 'object' ? rawInput : {}) as Record<string, unknown>;
  const id = asStr(raw.id, docId) || docId;
  return {
    ...(raw as Partial<CrmClientProfile>),
    id,
    normalizedPhone: asStr(raw.normalizedPhone, ''),
    phoneDisplay: asStr(raw.phoneDisplay, ''),
    clientName: asStr(raw.clientName, 'Client'),
    isVip: Boolean(raw.isVip),
    noShowCount: asFiniteNum(raw.noShowCount, 0),
    isBanned: Boolean(raw.isBanned),
    freeWashesRedeemed: asFiniteNum(raw.freeWashesRedeemed, 0),
    customDiscountMAD: asFiniteNum(raw.customDiscountMAD, 0),
    verifiedVisits: asFiniteNum(raw.verifiedVisits, 0),
    loyaltyPoints: raw.loyaltyPoints !== undefined ? asFiniteNum(raw.loyaltyPoints, 0) : undefined,
    pointsEarnedTotal:
      raw.pointsEarnedTotal !== undefined ? asFiniteNum(raw.pointsEarnedTotal, 0) : undefined,
    pointsRedeemedTotal:
      raw.pointsRedeemedTotal !== undefined ? asFiniteNum(raw.pointsRedeemedTotal, 0) : undefined,
    updatedAt: asIsoString(raw.updatedAt, ''),
  };
}

function ensureCrmListener() {
  const crmQuery = query(collection(db, CRM_COLLECTION), limit(300));
  if (!crmRefreshUnsub) {
    crmRefreshUnsub = registerRealtimeRefreshHandler('crm_clients', 'crm', async () => {
      if (crmListeners.size === 0) return;
      if (isQuotaSoftCapReached()) return;
      ensureCrmListener();
      try {
        let snap;
        try {
          snap = await getDocsFromServer(crmQuery);
        } catch {
          snap = await getDocs(crmQuery);
        }
        recordFirestoreRead(snap.docs.length, 'crm_refresh');
        const next: Record<string, CrmClientProfile> = {};
        snap.docs.forEach((docSnap) => {
          const item = coerceCrmProfileDoc(docSnap.data(), docSnap.id);
          next[item.id] = item;
        });
        commitCrmCache(next);
      } catch (err) {
        console.warn('CRM wake refresh warning:', err);
      }
    });
  }
  if (activeCrmUnsubscribe) return;

  activeCrmUnsubscribe = onSnapshot(
    crmQuery,
    (snapshot) => {
      resetResilientRetry('crm_clients');
      if (!snapshot.metadata?.fromCache) {
        recordFirestoreRead(snapshot.docs.length, 'crm_stream', true);
      }
      const next: Record<string, CrmClientProfile> = {};
      snapshot.docs.forEach((docSnap) => {
        const item = coerceCrmProfileDoc(docSnap.data(), docSnap.id);
        next[item.id] = item;
      });
      commitCrmCache(next);
    },
    (error) => {
      if (activeCrmUnsubscribe) {
        try {
          activeCrmUnsubscribe();
        } catch {
          // Ignore
        }
        activeCrmUnsubscribe = null;
      }
      scheduleResilientRetry(
        'crm_clients',
        () => crmListeners.size > 0,
        () => ensureCrmListener(),
        error
      );
    }
  );
}

export function subscribeToCrmClients(
  onData: (map: Record<string, CrmClientProfile>) => void
): () => void {
  crmListeners.add(onData);
  ensureCrmListener();
  if (hasHydratedCrm) {
    onData(cachedCrmMap);
  }
  return () => {
    crmListeners.delete(onData);
    if (crmListeners.size === 0) {
      resetResilientRetry('crm_clients');
      if (activeCrmUnsubscribe) {
        activeCrmUnsubscribe();
        activeCrmUnsubscribe = null;
      }
      if (crmRefreshUnsub) {
        crmRefreshUnsub();
        crmRefreshUnsub = null;
      }
      hasHydratedCrm = false;
    }
  };
}

export function useCrmClients(enabled = true): Record<string, CrmClientProfile> {
  const [clients, setClients] = useState<Record<string, CrmClientProfile>>(() =>
    enabled ? cachedCrmMap : {}
  );

  useEffect(() => {
    if (!enabled) {
      setClients({});
      return;
    }
    const unsub = subscribeToCrmClients((map) => {
      setClients({ ...map });
    });
    return () => unsub();
  }, [enabled]);

  return clients;
}

export interface AggregatedCrmClient {
  id: string;
  allDocIds: string[];
  normalizedPhone: string;
  phoneDisplay: string;
  clientName: string;
  nameAliases: string[];
  isVip: boolean;
  noShowCount: number;
  isBanned: boolean;
  banReason?: string;
  freeWashesRedeemed: number;
  customDiscountMAD: number;
  verifiedVisits: number;
  loyaltyPoints: number;
  pointsEarnedTotal: number;
  pointsRedeemedTotal: number;
  rewardNote?: string;
  visitCount: number;
  completedCount: number;
  lifetimeSpendMAD: number;
  eligibleFreeWashes: number;
  lastVisitDate: string;
  bookings: AppointmentBooking[];
}

export function buildCrmClientSummaries(
  bookings: AppointmentBooking[],
  crmMap: Record<string, CrmClientProfile>
): AggregatedCrmClient[] {
  const grouped = new Map<string, AggregatedCrmClient>();

  const registerName = (entry: AggregatedCrmClient, candidateName?: string) => {
    const trimmed = String(candidateName || '').trim();
    if (!trimmed) return;
    if (!entry.clientName || entry.clientName === 'Client' || entry.clientName === 'زبون') {
      entry.clientName = trimmed;
    }
    if (!entry.nameAliases.some((n) => n.toLowerCase() === trimmed.toLowerCase())) {
      entry.nameAliases.push(trimmed);
    }
  };

  const ensureEntry = (
    rawPhoneOrId: string,
    phoneDisplay: string,
    normalizedPhone: string,
    name: string,
    storedDocId?: string
  ) => {
    const canonicalId = getCrmDocId(normalizedPhone || phoneDisplay || rawPhoneOrId);
    const canonicalDigits =
      normalizeMoroccanPhoneDigits(normalizedPhone || phoneDisplay || rawPhoneOrId) ||
      normalizedPhone;

    let entry = grouped.get(canonicalId);
    if (!entry) {
      const stored = crmMap[canonicalId] || (storedDocId ? crmMap[storedDocId] : undefined);
      entry = {
        id: canonicalId,
        allDocIds: [],
        normalizedPhone: canonicalDigits || stored?.normalizedPhone || '',
        phoneDisplay: stored?.phoneDisplay || phoneDisplay || canonicalDigits,
        clientName: stored?.clientName || name || 'Client',
        nameAliases: [],
        isVip: Boolean(stored?.isVip),
        noShowCount: stored?.noShowCount ?? 0,
        isBanned: Boolean(stored?.isBanned),
        banReason: stored?.banReason,
        freeWashesRedeemed: stored?.freeWashesRedeemed ?? 0,
        customDiscountMAD: stored?.customDiscountMAD ?? 0,
        verifiedVisits: stored?.verifiedVisits ?? 0,
        loyaltyPoints: stored?.loyaltyPoints ?? 0,
        pointsEarnedTotal: stored?.pointsEarnedTotal ?? 0,
        pointsRedeemedTotal: stored?.pointsRedeemedTotal ?? 0,
        rewardNote: stored?.rewardNote,
        visitCount: 0,
        completedCount: 0,
        lifetimeSpendMAD: 0,
        eligibleFreeWashes: 0,
        lastVisitDate: '',
        bookings: [],
      };
      registerName(entry, entry.clientName);
      grouped.set(canonicalId, entry);
    }

    if (storedDocId && !entry.allDocIds.includes(storedDocId)) {
      entry.allDocIds.push(storedDocId);
    }
    if (crmMap[canonicalId] && !entry.allDocIds.includes(canonicalId)) {
      entry.allDocIds.push(canonicalId);
    }
    registerName(entry, name);
    return entry;
  };

  // Seed entries from persisted CRM records first, consolidating any phone variants under ONE unified profile
  Object.values(crmMap).forEach((profile) => {
    const rawKey = profile.normalizedPhone || profile.phoneDisplay || profile.id.replace(/^c_/i, '');
    const entry = ensureEntry(
      rawKey,
      profile.phoneDisplay,
      normalizeMoroccanPhoneDigits(rawKey) || profile.normalizedPhone,
      profile.clientName,
      profile.id
    );
    entry.isVip = entry.isVip || Boolean(profile.isVip);
    entry.isBanned = entry.isBanned || Boolean(profile.isBanned);
    entry.noShowCount = Math.max(entry.noShowCount, profile.noShowCount ?? 0);
    entry.freeWashesRedeemed = Math.max(
      entry.freeWashesRedeemed,
      profile.freeWashesRedeemed ?? 0
    );
    entry.customDiscountMAD = Math.max(
      entry.customDiscountMAD,
      profile.customDiscountMAD ?? 0
    );
    entry.verifiedVisits = Math.max(entry.verifiedVisits, profile.verifiedVisits ?? 0);
    entry.loyaltyPoints = Math.max(entry.loyaltyPoints, profile.loyaltyPoints ?? 0);
    entry.pointsEarnedTotal = Math.max(
      entry.pointsEarnedTotal,
      profile.pointsEarnedTotal ?? 0
    );
    entry.pointsRedeemedTotal = Math.max(
      entry.pointsRedeemedTotal,
      profile.pointsRedeemedTotal ?? 0
    );
    if (!entry.banReason && profile.banReason) entry.banReason = profile.banReason;
    if (!entry.rewardNote && profile.rewardNote) entry.rewardNote = profile.rewardNote;
    if (profile.phoneDisplay && (!entry.phoneDisplay || profile.phoneDisplay.startsWith('0'))) {
      entry.phoneDisplay = profile.phoneDisplay;
    }
  });

  // Aggregate live bookings strictly by canonical Moroccan phone number
  bookings.forEach((b) => {
    const digits = normalizeMoroccanPhoneDigits(b.clientPhone);
    if (!digits || digits.length < 4) return;
    const entry = ensureEntry(b.clientPhone, b.clientPhone, digits, b.clientName);
    entry.bookings.push(b);

    if (!entry.lastVisitDate || b.date > entry.lastVisitDate) {
      entry.lastVisitDate = b.date;
    }

    const isNonCancelledBooking = !['cancelled', 'rejected', 'no_show'].includes(b.status);
    if (isNonCancelledBooking) {
      entry.visitCount += 1;
    }
    if (b.status === 'completed') {
      entry.completedCount += 1;
    }
    if (b.status === 'confirmed' || b.status === 'completed') {
      entry.lifetimeSpendMAD += b.finalTotalMAD || 0;
    }
  });

  const list = Array.from(grouped.values()).map((client) => {
    const sortedBookings = [...client.bookings].sort((a, b) =>
      a.date === b.date
        ? safeCompareDesc(a.timeSlot, b.timeSlot)
        : safeCompareDesc(a.date, b.date)
    );
    const canonicalVerified = Math.max(client.verifiedVisits, client.completedCount);
    const storedProfile =
      crmMap[client.id] ||
      client.allDocIds.map((id) => crmMap[id]).find(Boolean);
    const pointsSummary = computeClientPointsSummary(
      canonicalVerified,
      {
        ...(storedProfile || {
          id: client.id,
          normalizedPhone: client.normalizedPhone,
          phoneDisplay: client.phoneDisplay,
          clientName: client.clientName,
          isVip: client.isVip,
          noShowCount: client.noShowCount,
          isBanned: client.isBanned,
          freeWashesRedeemed: client.freeWashesRedeemed,
          customDiscountMAD: client.customDiscountMAD,
          verifiedVisits: client.verifiedVisits,
          updatedAt: new Date().toISOString(),
        }),
        loyaltyPoints: client.loyaltyPoints,
        pointsEarnedTotal: client.pointsEarnedTotal,
        pointsRedeemedTotal: client.pointsRedeemedTotal,
      },
      sortedBookings
    );
    const earnedWashes = Math.floor(canonicalVerified / 5);
    const eligibleFreeWashes = Math.max(0, earnedWashes - client.freeWashesRedeemed);
    return {
      ...client,
      verifiedVisits: canonicalVerified,
      loyaltyPoints: pointsSummary.pointsBalance,
      pointsEarnedTotal: pointsSummary.pointsEarnedTotal,
      pointsRedeemedTotal: pointsSummary.pointsRedeemedTotal,
      bookings: sortedBookings,
      eligibleFreeWashes,
    };
  });

  return list.sort((a, b) => {
    if (a.isVip !== b.isVip) return a.isVip ? -1 : 1;
    if (a.visitCount !== b.visitCount) return b.visitCount - a.visitCount;
    return safeCompareDesc(a.lastVisitDate, b.lastVisitDate);
  });
}

function buildSanitizedCrmProfile(
  phone: string,
  clientName: string,
  patch: Partial<CrmClientProfile>,
  existing?: CrmClientProfile
): CrmClientProfile {
  const id = getCrmDocId(phone);
  const normalizedPhone = (normalizeMoroccanPhoneDigits(phone) || phone.replace(/\D/g, '') || '0000').slice(0, 32);
  const profile: CrmClientProfile = {
    id,
    normalizedPhone,
    phoneDisplay: String(patch.phoneDisplay || existing?.phoneDisplay || phone || normalizedPhone).slice(0, 40),
    clientName: String(patch.clientName || existing?.clientName || clientName || 'Client').slice(0, 120),
    isVip: patch.isVip !== undefined ? patch.isVip : Boolean(existing?.isVip),
    noShowCount: Math.max(0, Math.min(500, patch.noShowCount ?? existing?.noShowCount ?? 0)),
    isBanned: patch.isBanned !== undefined ? patch.isBanned : Boolean(existing?.isBanned),
    freeWashesRedeemed: Math.max(0, Math.min(500, patch.freeWashesRedeemed ?? existing?.freeWashesRedeemed ?? 0)),
    customDiscountMAD: Math.max(0, Math.min(10000, patch.customDiscountMAD ?? existing?.customDiscountMAD ?? 0)),
    verifiedVisits: Math.max(0, Math.min(500, patch.verifiedVisits ?? existing?.verifiedVisits ?? 0)),
    loyaltyPoints: Math.max(0, Math.min(100000, patch.loyaltyPoints ?? existing?.loyaltyPoints ?? 0)),
    pointsEarnedTotal: Math.max(0, Math.min(100000, patch.pointsEarnedTotal ?? existing?.pointsEarnedTotal ?? 0)),
    pointsRedeemedTotal: Math.max(0, Math.min(100000, patch.pointsRedeemedTotal ?? existing?.pointsRedeemedTotal ?? 0)),
    updatedAt: new Date().toISOString().slice(0, 64),
  };

  const banReason = patch.banReason !== undefined ? patch.banReason : existing?.banReason;
  if (banReason && banReason.trim()) {
    profile.banReason = banReason.trim().slice(0, 300);
  }

  const rewardNote = patch.rewardNote !== undefined ? patch.rewardNote : existing?.rewardNote;
  if (rewardNote && rewardNote.trim()) {
    profile.rewardNote = rewardNote.trim().slice(0, 300);
  }

  return profile;
}

async function persistCrmProfile(profile: CrmClientProfile): Promise<CrmClientProfile> {
  const path = `${CRM_COLLECTION}/${profile.id}`;
  try {
    await setDoc(doc(db, CRM_COLLECTION, profile.id), profile);
    commitCrmCache({ ...cachedCrmMap, [profile.id]: profile }, true);
    return profile;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

/**
 * Immediately saves or updates a client's name and phone number in the Firestore CRM directory
 * as soon as they enter valid details in Booking Step 1 (even before booking submission),
 * strictly preserving existing VIP, loyalty, ban, and discount fields.
 */
export async function upsertEarlyClientDirectoryEntry(params: {
  phone: string;
  clientName: string;
  crmMap?: Record<string, CrmClientProfile>;
}): Promise<CrmClientProfile | null> {
  const cleanName = String(params.clientName || '').trim().slice(0, 120);
  const cleanPhone = String(params.phone || '').trim().slice(0, 40);
  const normalizedDigits = normalizeMoroccanPhoneDigits(cleanPhone);
  if (normalizedDigits.length < 9 || cleanName.length < 1) {
    return null;
  }

  const map = params.crmMap || cachedCrmMap;
  let existing = findCrmProfileByPhone(cleanPhone, map);
  if (!existing) {
    existing = await fetchCrmProfileByPhone(cleanPhone);
  }

  // Never allow unauthenticated Step 1 typing to overwrite an existing client's registered name
  if (existing) {
    return existing;
  }

  const profile = buildSanitizedCrmProfile(
    cleanPhone,
    cleanName,
    {
      clientName: cleanName,
      phoneDisplay: cleanPhone || normalizedDigits,
    },
    undefined
  );
  return persistCrmProfile(profile);
}

export async function toggleClientVip(
  phone: string,
  clientName: string,
  crmMap: Record<string, CrmClientProfile> = cachedCrmMap
): Promise<CrmClientProfile> {
  const existing = findCrmProfileByPhone(phone, crmMap);
  const next = buildSanitizedCrmProfile(phone, clientName, { isVip: !existing?.isVip }, existing);
  return persistCrmProfile(next);
}

/**
 * Records a No-Show on a booking and increments CRM noShowCount.
 * Automatically blacklists the client when noShowCount reaches >= 2.
 */
export async function recordClientNoShow(
  booking: AppointmentBooking,
  crmMap: Record<string, CrmClientProfile> = cachedCrmMap
): Promise<CrmClientProfile> {
  const existing = findCrmProfileByPhone(booking.clientPhone, crmMap);
  const nextNoShows = (existing?.noShowCount ?? 0) + 1;
  const shouldAutoBan = nextNoShows >= 2;

  await updateBookingStatus(
    booking.id,
    'no_show',
    shouldAutoBan
      ? 'تم تسجيل تغيب (No-Show) — تم إدراج الرقم في القائمة السوداء تلقائياً بعد تغيبين.'
      : 'تم تسجيل تغيب عن الموعد (No-Show #1).'
  );

  const next = buildSanitizedCrmProfile(
    booking.clientPhone,
    booking.clientName,
    {
      noShowCount: nextNoShows,
      isBanned: shouldAutoBan ? true : Boolean(existing?.isBanned),
      banReason: shouldAutoBan
        ? 'حظر تلقائي بعد تغيبين (2+ No-Shows)'
        : existing?.banReason,
    },
    existing
  );
  return persistCrmProfile(next);
}

/**
 * Manual Ban or Unban override in Admin Dashboard.
 */
export async function setClientBanStatus(
  phone: string,
  clientName: string,
  isBanned: boolean,
  reason?: string,
  crmMap: Record<string, CrmClientProfile> = cachedCrmMap
): Promise<CrmClientProfile> {
  const existing = findCrmProfileByPhone(phone, crmMap);
  const next = buildSanitizedCrmProfile(
    phone,
    clientName,
    {
      isBanned,
      banReason: isBanned
        ? reason || 'حظر يدوي من الإدارة'
        : 'تم رفع الحظر يدوياً من طرف الإدارة',
    },
    existing
  );
  return persistCrmProfile(next);
}

/**
 * Redeems a 5th-visit Free Hair Wash reward for a loyal customer.
 */
export async function redeemClientFreeWash(
  phone: string,
  clientName: string,
  crmMap: Record<string, CrmClientProfile> = cachedCrmMap
): Promise<CrmClientProfile> {
  const existing = findCrmProfileByPhone(phone, crmMap);
  const next = buildSanitizedCrmProfile(
    phone,
    clientName,
    {
      freeWashesRedeemed: (existing?.freeWashesRedeemed ?? 0) + 1,
      rewardNote: '🎁 غسل شعر مجاني — مكافأة الولاء (الزيارة 5)',
    },
    existing
  );
  return persistCrmProfile(next);
}

/**
 * Grants a custom loyalty discount in MAD on the client's CRM card.
 */
export async function grantClientCustomDiscount(
  phone: string,
  clientName: string,
  discountMAD: number,
  note: string,
  crmMap: Record<string, CrmClientProfile> = cachedCrmMap
): Promise<CrmClientProfile> {
  const existing = findCrmProfileByPhone(phone, crmMap);
  const next = buildSanitizedCrmProfile(
    phone,
    clientName,
    {
      customDiscountMAD: Math.max(0, Math.round(discountMAD)),
      rewardNote: note || `🎁 تخفيض خاص: ${Math.max(0, Math.round(discountMAD))} MAD`,
    },
    existing
  );
  return persistCrmProfile(next);
}

export interface ConfirmAttendanceResult {
  booking: AppointmentBooking | null;
  profile: CrmClientProfile;
  previousVerifiedVisits: number;
  newVerifiedVisits: number;
  pointsEarned: number;
  unlockedMilestone: number | null;
  alreadyCompleted: boolean;
}

/**
 * Confirms client attendance on a booking, marks it completed in Firestore,
 * and increments the verified loyalty visit count on `crm_clients/{clientId}`
 * (only when the booking was not already marked completed, preventing double-counting).
 */
export async function confirmClientAttendance(
  booking: AppointmentBooking,
  allBookings: AppointmentBooking[],
  crmMap: Record<string, CrmClientProfile> = cachedCrmMap
): Promise<ConfirmAttendanceResult> {
  const existing = findCrmProfileByPhone(booking.clientPhone, crmMap);
  const digits = normalizeMoroccanPhoneDigits(booking.clientPhone);

  const completedBookingsBefore = digits
    ? allBookings.filter(
        (b) =>
          b.id !== booking.id &&
          normalizeMoroccanPhoneDigits(b.clientPhone) === digits &&
          b.status === 'completed'
      ).length
    : 0;

  const priorVerified = Math.max(existing?.verifiedVisits ?? 0, completedBookingsBefore);

  if (booking.status === 'completed') {
    const stableVerified = Math.max(priorVerified, completedBookingsBefore + 1);
    const ensured = buildSanitizedCrmProfile(
      booking.clientPhone,
      booking.clientName,
      { verifiedVisits: stableVerified },
      existing
    );
    const savedProfile =
      existing?.verifiedVisits === stableVerified ? existing : await persistCrmProfile(ensured);
    return {
      booking,
      profile: savedProfile,
      previousVerifiedVisits: stableVerified,
      newVerifiedVisits: stableVerified,
      pointsEarned: 0,
      unlockedMilestone: null,
      alreadyCompleted: true,
    };
  }

  const nextVerifiedVisits = priorVerified + 1;
  const priorBookingsForClient = digits
    ? allBookings.filter((b) => normalizeMoroccanPhoneDigits(b.clientPhone) === digits)
    : [];
  const cfg = getCachedLoyaltyConfig();
  const milestoneStep = Math.max(2, Math.round(Number(cfg.visitMilestoneStep) || 5));
  const currentPointsSummary = computeClientPointsSummary(
    priorVerified,
    existing,
    priorBookingsForClient,
    cfg
  );
  const bookingPoints = computeBookingLoyaltyPoints(booking, cfg).points;
  const nextLoyaltyPoints = currentPointsSummary.pointsBalance + bookingPoints;
  const nextEarnedTotal = currentPointsSummary.pointsEarnedTotal + bookingPoints;

  const unlockedMilestone =
    nextVerifiedVisits > 0 && nextVerifiedVisits % milestoneStep === 0 ? nextVerifiedVisits : null;

  const rewardLabel = unlockedMilestone
    ? `🏆 إنجاز الولاء (${unlockedMilestone} زيارات مؤكدة): ${getMilestoneRewardLabel(Math.round((unlockedMilestone / milestoneStep) * 5), booking.clientLanguage || 'ar')}`
    : undefined;

  const noteToClient =
    booking.adminNotes ||
    (unlockedMilestone
      ? `تم تأكيد حضورك مع ${booking.barberName}! تهانينا على بلوغ الزيارة المؤكدة رقم ${nextVerifiedVisits}: ${getMilestoneRewardLabel(Math.round((unlockedMilestone / milestoneStep) * 5), booking.clientLanguage || 'ar')} (+${bookingPoints} نقطة ولاء).`
      : `تم تأكيد حضورك بنجاح مع ${booking.barberName} وإضافة +${bookingPoints} نقطة ولاء (الرصيد: ${nextLoyaltyPoints} نقطة).`);

  const updatedBooking = await markBookingAttendanceCompleted(
    booking.id,
    noteToClient,
    rewardLabel || booking.loyaltyRewardApplied
  );

  const nextProfile = buildSanitizedCrmProfile(
    booking.clientPhone,
    booking.clientName,
    {
      verifiedVisits: nextVerifiedVisits,
      loyaltyPoints: nextLoyaltyPoints,
      pointsEarnedTotal: nextEarnedTotal,
      pointsRedeemedTotal: currentPointsSummary.pointsRedeemedTotal,
      rewardNote: rewardLabel || existing?.rewardNote,
    },
    existing
  );
  const savedProfile = await persistCrmProfile(nextProfile);

  const cLang = booking.clientLanguage || 'ar';
  const nextMilestoneVisits = (Math.floor(nextVerifiedVisits / milestoneStep) + 1) * milestoneStep;
  const remainingVisitsToGift = unlockedMilestone ? 0 : Math.max(0, nextMilestoneVisits - nextVerifiedVisits);
  const nextTierAfter = computeClientPointsSummary(nextVerifiedVisits, {
    ...(existing || {
      id: getCrmDocId(booking.clientPhone),
      normalizedPhone: digits,
      phoneDisplay: booking.clientPhone,
      clientName: booking.clientName,
      isVip: false,
      noShowCount: 0,
      isBanned: false,
      freeWashesRedeemed: 0,
      customDiscountMAD: 0,
      updatedAt: new Date().toISOString(),
    }),
    verifiedVisits: nextVerifiedVisits,
    loyaltyPoints: nextLoyaltyPoints,
    pointsEarnedTotal: nextEarnedTotal,
    pointsRedeemedTotal: currentPointsSummary.pointsRedeemedTotal,
  });
  const remainingPts = nextTierAfter.pointsRemainingForNextTier;
  const remainingArText = unlockedMilestone
    ? '🎉 بلغت عتبة الهدية! افتح تذكرتك لاختيار: الاستفادة من الهدية أو الاحتفاظ بالنقط.'
    : `متبقي ${remainingVisitsToGift} زيارة للمكافأة القادمة (أو ${remainingPts} نقطة).`;
  const remainingFrText = unlockedMilestone
    ? '🎉 Seuil atteint ! Choisissez dans votre suivi : profiter du cadeau ou garder vos points.'
    : `Plus que ${remainingVisitsToGift} visite(s) avant le prochain cadeau (ou ${remainingPts} pts).`;

  void dispatchClientBackgroundPush({
    clientPhone: booking.clientPhone,
    ticketNumber: booking.ticketNumber,
    eventType: 'booking_attended',
    url: `/#track=${encodeURIComponent(booking.ticketNumber)}`,
    tag: `sb-attended-${booking.id}`,
    title:
      cLang === 'ar'
        ? `Salon Boumlik • +${bookingPoints} نقطة ولاء (الرصيد: ${nextLoyaltyPoints} نقطة)`
        : `Salon Boumlik • +${bookingPoints} pts (Solde : ${nextLoyaltyPoints} pts)`,
    body:
      cLang === 'ar'
        ? `تم تأكيد زيارتك (${booking.ticketNumber}). رصيدك الآن ${nextLoyaltyPoints} نقطة (${nextVerifiedVisits} زيارة مؤكدة). ${remainingArText}`
        : `Visite (${booking.ticketNumber}) confirmée ! Solde : ${nextLoyaltyPoints} pts (${nextVerifiedVisits} visites). ${remainingFrText}`,
  });

  return {
    booking: updatedBooking,
    profile: savedProfile,
    previousVerifiedVisits: priorVerified,
    newVerifiedVisits: nextVerifiedVisits,
    pointsEarned: bookingPoints,
    unlockedMilestone,
    alreadyCompleted: false,
  };
}

/**
 * Redeems Loyalty Points from `crm_clients/{clientId}` into either a free care reward
 * (Free Hair Wash / Free Facial Mask) or a modest instant MAD discount.
 */
export async function redeemLoyaltyPointsForDiscount(params: {
  phone: string;
  clientName: string;
  pointsCost: number;
  discountMAD: number;
  rewardKind?: LoyaltyPointRewardKind;
  label?: string;
  verifiedVisits?: number;
  crmMap?: Record<string, CrmClientProfile>;
}): Promise<CrmClientProfile> {
  const cfg = getCachedLoyaltyConfig();
  const crmMap = params.crmMap ?? cachedCrmMap;
  const id = getCrmDocId(params.phone);
  const existing = findCrmProfileByPhone(params.phone, crmMap);
  const visits = Math.max(params.verifiedVisits ?? 0, existing?.verifiedVisits ?? 0);
  const summary = computeClientPointsSummary(visits, existing, undefined, cfg);

  if (summary.pointsBalance < params.pointsCost) {
    throw new Error('Insufficient loyalty points balance.');
  }

  const nextBalance = Math.max(0, summary.pointsBalance - params.pointsCost);
  const nextRedeemed = summary.pointsRedeemedTotal + params.pointsCost;
  const rawDiscount = Math.max(0, Math.round(params.discountMAD));
  const appliedDiscount =
    rawDiscount > 0 && cfg.maxDiscountPerTicketMAD > 0
      ? Math.min(rawDiscount, cfg.maxDiscountPerTicketMAD)
      : rawDiscount;
  const nextDiscount = (existing?.customDiscountMAD ?? 0) + appliedDiscount;

  const fallbackNote =
    appliedDiscount > 0
      ? `🎟️ استبدال ${params.pointsCost} نقطة ولاء ← خصم -${appliedDiscount} MAD`
      : params.rewardKind === 'free_mask'
      ? `🎁 استبدال ${params.pointsCost} نقطة ← ماسك للوجه مجاني`
      : `🎁 استبدال ${params.pointsCost} نقطة ← غسل شعر مجاني`;

  const next = buildSanitizedCrmProfile(
    params.phone,
    params.clientName,
    {
      verifiedVisits: visits,
      loyaltyPoints: nextBalance,
      pointsEarnedTotal: summary.pointsEarnedTotal,
      pointsRedeemedTotal: nextRedeemed,
      customDiscountMAD: nextDiscount,
      rewardNote: params.label || fallbackNote,
    },
    existing
  );
  const saved = await persistCrmProfile(next);

  const pushBody =
    appliedDiscount > 0
      ? `تم استبدال ${params.pointsCost} نقطة ولاء بخصم -${appliedDiscount} MAD جاهز لموعدك القادم. الرصيد المتبقي: ${nextBalance} نقطة.`
      : `تم استبدال ${params.pointsCost} نقطة ولاء بمكافأة ${params.rewardKind === 'free_mask' ? 'ماسك للوجه مجاني' : 'غسل شعر مجاني'} لطلبك القادم. الرصيد المتبقي: ${nextBalance} نقطة.`;

  void dispatchClientBackgroundPush({
    clientPhone: params.phone,
    eventType: 'loyalty_points_updated',
    url: `/#track=${encodeURIComponent(params.phone)}`,
    tag: `sb-points-redeem-${id}-${nextRedeemed}`,
    title: 'Salon Boumlik • تحديث نقاط الولاء',
    body: pushBody,
  });

  return saved;
}

export type ClientRewardDecisionType = 'none' | 'active' | 'redeemed' | 'deferred';

export interface ClientRewardDecisionInfo {
  status: ClientRewardDecisionType;
  label: string;
  date?: string;
  rawNote: string;
}

/**
 * Parses the client reward choice and status from the CRM profile rewardNote
 * (plus optional live discount/threshold flags so Caisse clearly sees active, deferred, or redeemed).
 */
export function parseClientRewardDecision(
  rewardNote?: string,
  options?: { customDiscountMAD?: number; thresholdReached?: boolean }
): ClientRewardDecisionInfo {
  const raw = String(rewardNote || '').trim();
  const dateMatch = raw.match(/(\d{4}-\d{2}-\d{2}(?:\s+\d{2}:\d{2})?)/);
  const extractedDate = dateMatch ? dateMatch[1] : undefined;

  // Check for deferred choice (Keep points)
  if (
    raw.includes('الاحتفاظ بالنقط') ||
    raw.includes('deferred') ||
    raw.includes('تأجيل') ||
    raw.includes('احتفاظ')
  ) {
    return {
      status: 'deferred',
      label: 'مؤجل • الاحتفاظ بالنقط',
      date: extractedDate,
      rawNote: raw,
    };
  }
  // Check for redeemed choice (Claim gift / discount)
  if (
    raw.includes('الاستفادة من الهدية') ||
    raw.includes('استبدال') ||
    raw.includes('تم الاستفادة') ||
    raw.includes('هدية مفعلة')
  ) {
    return {
      status: 'redeemed',
      label: 'مستبدل • تم الاستفادة من الهدية',
      date: extractedDate,
      rawNote: raw,
    };
  }
  if ((options?.customDiscountMAD ?? 0) > 0 || options?.thresholdReached) {
    return {
      status: 'active',
      label:
        (options?.customDiscountMAD ?? 0) > 0
          ? `نشط • خصم -${options?.customDiscountMAD} MAD`
          : 'نشط • هدية جاهزة للاختيار',
      date: extractedDate,
      rawNote: raw,
    };
  }
  return { status: 'none', label: raw, date: extractedDate, rawNote: raw };
}

/**
 * Records a client's reward choice at the loyalty threshold:
 * - 'redeem': claims the reward (deducts points allocation if eligible, or increments freeWashesRedeemed
 *   for a 5-visit milestone, and logs the timestamped redemption in Firestore `rewardNote`).
 * - 'keep': keeps all accumulated points for future visits without deducting anything, logging timestamped preference.
 */
export async function recordClientRewardChoice(params: {
  phone: string;
  clientName: string;
  choice: 'redeem' | 'keep';
  rewardKind?: LoyaltyPointRewardKind;
  pointsCost?: number;
  discountMAD?: number;
  tierLabel?: string;
  verifiedVisits?: number;
  crmMap?: Record<string, CrmClientProfile>;
}): Promise<CrmClientProfile> {
  const crmMap = params.crmMap ?? cachedCrmMap;
  const existing = findCrmProfileByPhone(params.phone, crmMap);
  const now = new Date();
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  const stamp = `${now.toISOString().slice(0, 10)} ${hh}:${mm}`;
  const visits = Math.max(params.verifiedVisits ?? 0, existing?.verifiedVisits ?? 0);
  const summary = computeClientPointsSummary(visits, existing);
  const currentPts = summary.pointsBalance;

  if (params.choice === 'redeem') {
    const cost = params.pointsCost ?? 35;
    const discount = params.discountMAD ?? 0;
    const kind = params.rewardKind ?? 'free_wash';
    const label = params.tierLabel || (kind === 'free_mask' ? 'ماسك للوجه مجاني' : 'غسل شعر مجاني');
    const note = `الاستفادة من الهدية: ${label} (${stamp})`.slice(0, 290);

    if (currentPts >= cost) {
      return redeemLoyaltyPointsForDiscount({
        phone: params.phone,
        clientName: params.clientName,
        pointsCost: cost,
        discountMAD: discount,
        rewardKind: kind,
        label: note,
        verifiedVisits: visits,
        crmMap,
      });
    }

    // Visit-milestone redemption when points balance is below pointsCost (does not deduct points)
    const nextWashes = (existing?.freeWashesRedeemed ?? 0) + 1;
    const next = buildSanitizedCrmProfile(
      params.phone,
      params.clientName,
      {
        verifiedVisits: visits,
        freeWashesRedeemed: nextWashes,
        loyaltyPoints: currentPts,
        pointsEarnedTotal: summary.pointsEarnedTotal,
        pointsRedeemedTotal: summary.pointsRedeemedTotal,
        rewardNote: note,
      },
      existing
    );
    const saved = await persistCrmProfile(next);

    const id = getCrmDocId(params.phone);
    void dispatchClientBackgroundPush({
      clientPhone: params.phone,
      eventType: 'loyalty_points_updated',
      url: `/#track=${encodeURIComponent(params.phone)}`,
      tag: `sb-reward-redeem-${id}-${nextWashes}`,
      title: 'Salon Boumlik • تم تفعيل هديتك',
      body: `تم تسجيل اختيارك: الاستفادة من الهدية (${label}). رصيدك الحالي: ${currentPts} نقطة.`,
    });

    return saved;
  }

  // choice === 'keep': Keep full points accumulated for future visits without deducting
  const note = `الاحتفاظ بالنقط (${stamp}) • الرصيد المحفوظ: ${currentPts} نقطة`.slice(0, 290);

  const next = buildSanitizedCrmProfile(
    params.phone,
    params.clientName,
    {
      verifiedVisits: visits,
      loyaltyPoints: currentPts,
      pointsEarnedTotal: summary.pointsEarnedTotal,
      pointsRedeemedTotal: summary.pointsRedeemedTotal,
      rewardNote: note,
    },
    existing
  );
  const saved = await persistCrmProfile(next);

  const id = getCrmDocId(params.phone);
  void dispatchClientBackgroundPush({
    clientPhone: params.phone,
    eventType: 'loyalty_points_updated',
    url: `/#track=${encodeURIComponent(params.phone)}`,
    tag: `sb-reward-choice-${id}-${Date.now()}`,
    title: 'Salon Boumlik • تم تأكيد اختيارك للولاء',
    body: `تم تأكيد رغبتك في الاحتفاظ بنقاطك (${currentPts} نقطة). رصيدك محفوظ بالكامل للزيارات القادمة!`,
  });

  return saved;
}

/**
 * Awards or deducts loyalty points for a client from Admin Dashboard.
 */
export async function adjustClientLoyaltyPoints(params: {
  phone: string;
  clientName: string;
  pointsDelta: number;
  verifiedVisits?: number;
  note?: string;
  crmMap?: Record<string, CrmClientProfile>;
}): Promise<CrmClientProfile> {
  const crmMap = params.crmMap ?? cachedCrmMap;
  const id = getCrmDocId(params.phone);
  const existing = findCrmProfileByPhone(params.phone, crmMap);
  const visits = Math.max(params.verifiedVisits ?? 0, existing?.verifiedVisits ?? 0);
  const summary = computeClientPointsSummary(visits, existing);

  const nextBalance = Math.max(0, summary.pointsBalance + Math.round(params.pointsDelta));
  const nextEarned =
    params.pointsDelta > 0
      ? summary.pointsEarnedTotal + Math.round(params.pointsDelta)
      : summary.pointsEarnedTotal;

  const next = buildSanitizedCrmProfile(
    params.phone,
    params.clientName,
    {
      verifiedVisits: visits,
      loyaltyPoints: nextBalance,
      pointsEarnedTotal: nextEarned,
      pointsRedeemedTotal: summary.pointsRedeemedTotal,
      rewardNote:
        params.note ||
        (params.pointsDelta >= 0
          ? `⭐ منح +${Math.round(params.pointsDelta)} نقطة ولاء إضافية من الإدارة`
          : `تعديل رصيد النقاط (${Math.round(params.pointsDelta)} نقطة)`),
    },
    existing
  );
  const saved = await persistCrmProfile(next);

  if (params.pointsDelta !== 0) {
    const sign = params.pointsDelta > 0 ? `+${Math.round(params.pointsDelta)}` : `${Math.round(params.pointsDelta)}`;
    void dispatchClientBackgroundPush({
      clientPhone: params.phone,
      eventType: 'loyalty_points_updated',
      url: `/#track=${encodeURIComponent(params.phone)}`,
      tag: `sb-points-adjust-${id}-${nextBalance}`,
      title: 'Salon Boumlik • تحديث رصيد نقاط الولاء',
      body: `تم تحديث رصيد نقاط الولاء (${sign} نقطة). رصيدك الحالي: ${nextBalance} نقطة.`,
    });
  }

  return saved;
}

/**
 * Consumes applied `customDiscountMAD` after a client submits a booking using their discount voucher.
 */
export async function consumeClientDiscountOnBooking(
  phone: string,
  clientName: string,
  usedDiscountMAD: number,
  crmMap: Record<string, CrmClientProfile> = cachedCrmMap
): Promise<CrmClientProfile | null> {
  if (usedDiscountMAD <= 0) return null;
  const existing = findCrmProfileByPhone(phone, crmMap);
  if (!existing || (existing.customDiscountMAD ?? 0) <= 0) return null;

  const remainingDiscount = Math.max(0, (existing.customDiscountMAD ?? 0) - usedDiscountMAD);
  const next = buildSanitizedCrmProfile(
    phone,
    clientName,
    {
      customDiscountMAD: remainingDiscount,
      rewardNote:
        remainingDiscount === 0
          ? '✓ تم استخدام خصم نقاط الولاء في الحجز الأخير'
          : `🎁 رصيد خصم متبقي: -${remainingDiscount} MAD`,
    },
    existing
  );
  return persistCrmProfile(next);
}

/**
 * Selectively deletes chosen booking records and/or CRM profile documents for a client.
 * Never deletes Caisse entries or open/manual credit records.
 */
export async function deleteSelectedClientRecords(params: {
  bookingIds?: string[];
  crmDocIds?: string[];
}): Promise<{ deletedBookings: number; deletedProfiles: number }> {
  const uniqueBookingIds = Array.from(new Set((params.bookingIds || []).filter(Boolean)));
  const uniqueCrmDocIds = Array.from(new Set((params.crmDocIds || []).filter(Boolean)));

  let deletedBookings = 0;
  for (const bId of uniqueBookingIds) {
    await deleteBooking(bId);
    deletedBookings += 1;
  }

  let deletedProfiles = 0;
  for (const docId of uniqueCrmDocIds) {
    const path = `${CRM_COLLECTION}/${docId}`;
    try {
      await deleteDoc(doc(db, CRM_COLLECTION, docId));
      deletedProfiles += 1;
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  }

  if (deletedProfiles > 0) {
    const nextCache = { ...cachedCrmMap };
    uniqueCrmDocIds.forEach((docId) => {
      delete nextCache[docId];
    });
    commitCrmCache(nextCache, true);
  }

  return { deletedBookings, deletedProfiles };
}
