import { useEffect, useState } from 'react';
import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDocFromServer,
  getDocs,
  getDocsFromServer,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  isQuotaSoftCapReached,
  recordFirestoreRead,
} from './firestoreQuotaStore';
import { appendLoyaltyTagToNote, parseLoyaltyNoteMeta } from './loyaltyConfigStore';
import {
  BarberDailyNote,
  CaisseBarberId,
  CaisseBarberSetting,
  CaisseCreditStatus,
  CaisseCycleSettlement,
  CaisseDailyArchive,
  CaisseDailySettlement,
  CaisseEntry,
  CaisseEntryChangeRequest,
  CaisseEntryRequestKind,
  CaisseEntryRequestStatus,
  CaisseEntryType,
  CaissePeriodBalanceResolution,
  CaissePeriodReport,
  CaissePeriodReportBarberRow,
  CaissePeriodReportType,
  ClientCreditRecord,
  CommissionPeriodOverride,
  Language,
  PaymentMethod,
  RosterMemberAccount,
  StaffRole,
} from '../types';
import { getBarberIdentityTokens } from './barberIdentity';
import { getCurrentDeviceOrigin } from './deviceOrigin';
import { db, handleFirestoreError, OperationType } from './firebase';
import { showToast } from './notifications';
import {
  emitRealtimeSyncHint,
  forceRealtimeRefresh,
  recordRealtimeCollectionSync,
  recordRealtimeCollectionSyncError,
  registerRealtimeRefreshHandler,
  resetResilientRetry,
  scheduleResilientRetry,
} from './realtimeSync';
import { safeStorageGet, safeStorageSet } from './safeBrowser';
import {
  asDateString,
  asFiniteNum,
  asIsoString,
  asStr,
  asStrArray,
  safeCompareDesc,
} from './safeCoerce';
import {
  applyExternalServerTimeSample,
  formatMoroccoCalendarDate,
  getTrustedNowDate,
  getTrustedNowIso,
  getTrustedNowMs,
  getTrustedTimeMeta,
  syncTrustedServerTime,
} from './trustedTime';

const CAISSE_ENTRIES_COLLECTION = 'caisse_entries';
const CAISSE_SETTINGS_COLLECTION = 'caisse_settings';
const CAISSE_SETTLEMENTS_COLLECTION = 'caisse_settlements';
const CAISSE_CYCLES_COLLECTION = 'caisse_cycles';
const CAISSE_PERIOD_REPORTS_COLLECTION = 'caisse_period_reports';
const CAISSE_ARCHIVES_COLLECTION = 'caisse_daily_archives';
const CAISSE_ENTRY_REQUESTS_COLLECTION = 'caisse_entry_requests';
const BARBER_DAILY_NOTES_COLLECTION = 'barber_daily_notes';
const CAISSE_OFFLINE_QUEUE_KEY = 'salon_boumlik_caisse_offline_queue_v1';
const CAISSE_ENTRIES_SNAPSHOT_CACHE_KEY = 'salon_boumlik_caisse_entries_cache_v1';

/**
 * Returns the canonical Morocco calendar date (`Africa/Casablanca`, `YYYY-MM-DD`)
 * using server-calibrated trusted time to protect against corrupted local device clocks.
 * Does NOT perform any 03:00 AM shift or automatic clock-based balance reset;
 * daily and monthly balances reset strictly when explicitly settled by Hassan.
 */
export function getSalonBusinessDate(dateObj?: Date): string {
  const baseDate = dateObj ?? getTrustedNowDate();
  return formatMoroccoCalendarDate(baseDate);
}

export interface CaisseBarberInfo {
  id: CaisseBarberId;
  name: string;
  arName: string;
  color: string;
  isOwner?: boolean;
}

export const CAISSE_BARBERS: CaisseBarberInfo[] = [
  {
    id: 'hassan',
    name: 'Hassan ait boumlik',
    arName: 'حسن ايت بومليك',
    color: '#D97706',
    isOwner: true,
  },
  {
    id: 'anouar-arif',
    name: 'Anouar arif',
    arName: 'انور عريف',
    color: '#2563EB',
  },
  {
    id: 'lahcen-lhanz',
    name: 'Lahcen lhanz',
    arName: 'لحسن الهنز',
    color: '#059669',
  },
  {
    id: 'mounir-querdeny',
    name: 'Mounir querdeny',
    arName: 'منير كرديني',
    color: '#7C3AED',
  },
];

export function resolveCaisseBarberId(
  rawBarberId: string,
  rawBarberName?: string,
  rosterMembers?: RosterMemberAccount[]
): CaisseBarberId {
  const normalized = (rawBarberId || '').toLowerCase().trim();
  if (rosterMembers && rosterMembers.length > 0) {
    const directMatch = rosterMembers.find((m) => m.id.toLowerCase() === normalized);
    if (directMatch) return directMatch.id;
  }
  if (normalized === 'hassan' || normalized === 'all') return 'hassan';
  if (normalized === 'anouar-arif' || normalized.includes('anouar')) return 'anouar-arif';
  if (normalized === 'lahcen-lhanz' || normalized.includes('lahcen')) return 'lahcen-lhanz';
  if (normalized === 'mounir-querdeny' || normalized.includes('mounir')) return 'mounir-querdeny';
  if (normalized && /^[a-z0-9_-]{2,64}$/.test(normalized)) return normalized;

  const nameLower = (rawBarberName || '').toLowerCase().trim();
  if (rosterMembers && rosterMembers.length > 0 && nameLower) {
    const byName = rosterMembers.find(
      (m) =>
        m.nameFr.toLowerCase() === nameLower ||
        m.nameAr.toLowerCase() === nameLower ||
        (m.nameEn && m.nameEn.toLowerCase() === nameLower) ||
        nameLower.includes(m.nameFr.toLowerCase().split(' ')[0])
    );
    if (byName) return byName.id;
  }
  if (nameLower.includes('anouar')) return 'anouar-arif';
  if (nameLower.includes('lahcen')) return 'lahcen-lhanz';
  if (nameLower.includes('mounir')) return 'mounir-querdeny';
  return 'hassan';
}

export function getCaisseBarberMeta(
  barberId: CaisseBarberId,
  rosterMembers?: RosterMemberAccount[],
  lang?: Language
): CaisseBarberInfo {
  const fromRoster = rosterMembers?.find((m) => m.id === barberId);
  if (fromRoster) {
    const tokens = getBarberIdentityTokens(fromRoster.id, fromRoster.nameAr, fromRoster.colorKey);
    const displayArOrLocalized =
      lang && lang !== 'ar'
        ? lang === 'en' && fromRoster.nameEn
          ? fromRoster.nameEn
          : fromRoster.nameFr || fromRoster.nameAr
        : fromRoster.nameAr;
    return {
      id: fromRoster.id,
      name: fromRoster.nameFr,
      arName: displayArOrLocalized,
      color: tokens.accentHex,
      isOwner: Boolean(fromRoster.isOwner),
    };
  }
  const fromDefault = CAISSE_BARBERS.find((b) => b.id === barberId);
  if (fromDefault) {
    if (lang && lang !== 'ar') {
      return { ...fromDefault, arName: fromDefault.name };
    }
    return fromDefault;
  }
  const tokens = getBarberIdentityTokens(barberId);
  return {
    id: barberId,
    name: barberId,
    arName: barberId,
    color: tokens.accentHex,
  };
}

export function getCaisseBarbersFromRoster(
  rosterMembers?: RosterMemberAccount[],
  entries?: CaisseEntry[]
): CaisseBarberInfo[] {
  const list: CaisseBarberInfo[] = [];
  const seen = new Set<string>();

  if (rosterMembers && rosterMembers.length > 0) {
    rosterMembers
      .filter((m) => m.role !== 'caisse' && m.status !== 'archived')
      .sort((a, b) => {
        const aHassan = a.id === 'hassan' || a.isOwner ? 1 : 0;
        const bHassan = b.id === 'hassan' || b.isOwner ? 1 : 0;
        return bHassan - aHassan;
      })
      .forEach((m) => {
        seen.add(m.id);
        list.push(getCaisseBarberMeta(m.id, rosterMembers));
      });
  } else {
    CAISSE_BARBERS.forEach((b) => {
      seen.add(b.id);
      list.push(b);
    });
  }

  // Also include archived barbers if they have historical entries passed in
  if (entries && rosterMembers) {
    const archivedWithEntries = new Set(entries.map((e) => e.barberId));
    rosterMembers
      .filter((m) => m.role !== 'caisse' && m.status === 'archived' && archivedWithEntries.has(m.id))
      .forEach((m) => {
        if (!seen.has(m.id)) {
          seen.add(m.id);
          const meta = getCaisseBarberMeta(m.id, rosterMembers);
          list.push({ ...meta, arName: `${meta.arName} (سابق)` });
        }
      });
  }

  return list;
}

function clampAmount(val: number | undefined | null, max = 100000): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) return 0;
  return Math.max(0, Math.min(max, Math.round(val * 100) / 100));
}

function sanitizeId(raw: string, fallbackPrefix: string): string {
  const cleaned = String(raw || '')
    .replace(/[^a-zA-Z0-9_-]/g, '-')
    .slice(0, 128);
  if (cleaned.length >= 3) return cleaned;
  return `${fallbackPrefix}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
}

export function isFloatEntryType(type: CaisseEntryType | string | undefined): boolean {
  return type === 'float_adjustment' || type === 'float_return';
}

export function isClientDepositEntryType(type: CaisseEntryType | string | undefined): boolean {
  return type === 'client_deposit';
}

export function matchesCaisseBarber(
  rawBarberId: string | undefined,
  rawBarberName: string | undefined,
  targetBarberId: CaisseBarberId,
  rosterMembers?: RosterMemberAccount[]
): boolean {
  if (rawBarberId === targetBarberId) return true;
  return (
    resolveCaisseBarberId(rawBarberId || 'hassan', rawBarberName, rosterMembers) ===
    targetBarberId
  );
}

/**
 * Resolves per-barber open credit balances on a unified `ClientCreditRecord`.
 * Supports multi-barber unified records (`barberBalances`) while preserving
 * backward compatibility with single-barber legacy records.
 */
export function getManualCreditBarberBalances(
  rec: ClientCreditRecord | undefined | null,
  rosterMembers?: RosterMemberAccount[]
): Record<string, number> {
  if (!rec || rec.status === 'paid') return {};
  const owed = Number(rec.amountOwedMAD);
  if (!Number.isFinite(owed) || owed <= 0) return {};
  const effOwed = Math.max(0, Math.round(owed * 100) / 100);

  if (rec.barberBalances && typeof rec.barberBalances === 'object' && !Array.isArray(rec.barberBalances)) {
    const merged: Record<string, number> = {};
    let mapTotal = 0;
    Object.entries(rec.barberBalances).forEach(([rawKey, rawVal]) => {
      const cleanKey = String(rawKey || '').trim();
      const val = Number(rawVal);
      if (!cleanKey || !Number.isFinite(val) || val <= 0) return;
      const canonical = resolveCaisseBarberId(cleanKey, undefined, rosterMembers);
      const rounded = Math.round(val * 100) / 100;
      merged[canonical] = Math.round(((merged[canonical] || 0) + rounded) * 100) / 100;
      mapTotal += rounded;
    });

    if (mapTotal > 0) {
      if (Math.abs(mapTotal - effOwed) <= 0.05) {
        return merged;
      }
      const keys = Object.keys(merged);
      if (keys.length === 1) {
        return { [keys[0]]: effOwed };
      }
      // Keep exact sum equal to effOwed if legacy amountOwedMAD was manually adjusted
      const scaled: Record<string, number> = {};
      let assigned = 0;
      keys.forEach((k, idx) => {
        if (idx === keys.length - 1) {
          const rem = Math.max(0, Math.round((effOwed - assigned) * 100) / 100);
          if (rem > 0) scaled[k] = rem;
        } else {
          const part = Math.max(0, Math.round(((merged[k] / mapTotal) * effOwed) * 100) / 100);
          if (part > 0) {
            scaled[k] = part;
            assigned += part;
          }
        }
      });
      return scaled;
    }
  }

  const fallbackBarberId = resolveCaisseBarberId(
    rec.barberId || 'hassan',
    rec.barberName,
    rosterMembers
  );
  return { [fallbackBarberId]: effOwed };
}

export function getManualCreditRemainingForBarber(
  rec: ClientCreditRecord | undefined | null,
  targetBarberId: CaisseBarberId,
  rosterMembers?: RosterMemberAccount[]
): number {
  const balances = getManualCreditBarberBalances(rec, rosterMembers);
  let total = 0;
  Object.entries(balances).forEach(([key, val]) => {
    if (val > 0 && matchesCaisseBarber(key, undefined, targetBarberId, rosterMembers)) {
      total += val;
    }
  });
  return Math.max(0, Math.round(total * 100) / 100);
}

/**
 * Financial attribution matcher:
 * Change float ("فلوس الصرف" / `float_adjustment` & `float_return`) always belongs
 * to Hassan Ait Boumlik's personal funds (`hassan`) and never to other barbers.
 */
export function matchesCaisseFinancialBarber(
  entry: Pick<CaisseEntry, 'barberId' | 'barberName' | 'type'>,
  targetBarberId: CaisseBarberId,
  rosterMembers?: RosterMemberAccount[]
): boolean {
  if (isFloatEntryType(entry.type)) {
    return targetBarberId === 'hassan';
  }
  return matchesCaisseBarber(entry.barberId, entry.barberName, targetBarberId, rosterMembers);
}

function getNextMonotonicIsoForBarber(
  barberId: CaisseBarberId,
  rosterMembers?: RosterMemberAccount[],
  targetTimeMs?: number
): string {
  let maxAnchorMs = 0;
  Object.values(settlementsCache).forEach((s) => {
    if (
      s.intakeClosed &&
      matchesCaisseBarber(s.barberId, s.barberName, barberId, rosterMembers)
    ) {
      const iso = s.confirmedAt || s.updatedAt || '';
      const ms = iso ? Date.parse(iso) : NaN;
      if (Number.isFinite(ms) && ms > maxAnchorMs) maxAnchorMs = ms;
    }
  });
  cyclesCache.forEach((c) => {
    if (matchesCaisseBarber(c.barberId, c.barberName, barberId, rosterMembers)) {
      const iso = c.settledThroughIso || c.confirmedAt || '';
      const ms = iso ? Date.parse(iso) : NaN;
      if (Number.isFinite(ms) && ms > maxAnchorMs) maxAnchorMs = ms;
    }
  });
  const nowMs =
    typeof targetTimeMs === 'number' && Number.isFinite(targetTimeMs)
      ? targetTimeMs
      : getTrustedNowMs();
  const safeMs = nowMs <= maxAnchorMs ? maxAnchorMs + 1 : nowMs;
  return new Date(safeMs).toISOString().slice(0, 64);
}

export function getEffectiveCaisseCreditRemaining(
  entry: Partial<CaisseEntry> | null | undefined
): number {
  if (!entry) return 0;
  if (entry.creditStatus === 'paid') return 0;
  if (
    typeof entry.creditRemainingMAD === 'number' &&
    Number.isFinite(entry.creditRemainingMAD)
  ) {
    return Math.max(0, entry.creditRemainingMAD);
  }
  const parsed = Number(entry.creditRemainingMAD);
  if (Number.isFinite(parsed) && parsed > 0) {
    return Math.max(0, parsed);
  }
  if (
    (entry.creditRemainingMAD === undefined || entry.creditRemainingMAD === null) &&
    (Number(entry.creditAmountMAD) || 0) > 0
  ) {
    return Math.max(0, Number(entry.creditAmountMAD) || 0);
  }
  return 0;
}

export function getAuthoritativeCaisseEntryIso(
  entry:
    | Pick<CaisseEntry, 'createdAt' | 'updatedAt' | 'firestoreServerCreatedAt'>
    | null
    | undefined
): string {
  if (!entry) return '';
  return (
    asIsoString(entry.firestoreServerCreatedAt, '') ||
    asIsoString(entry.createdAt, '') ||
    asIsoString(entry.updatedAt, '')
  );
}

export function getAuthoritativeCaisseEntryDate(
  entry:
    | Pick<CaisseEntry, 'date' | 'createdAt' | 'updatedAt' | 'firestoreServerCreatedAt'>
    | null
    | undefined,
  fallbackDate = ''
): string {
  if (!entry) return fallbackDate;
  // 1. Primary Source of Truth: Firestore Server Timestamp (Africa/Casablanca)
  const serverIso = asIsoString(entry.firestoreServerCreatedAt, '');
  if (serverIso) {
    const parsed = new Date(serverIso);
    if (Number.isFinite(parsed.getTime())) {
      const formatted = formatMoroccoCalendarDate(parsed);
      if (formatted) return formatted;
    }
  }
  // 2. Unskewed client date (>= 2026-01-01)
  const entryDate = asDateString(entry.date, '');
  if (entryDate && entryDate >= '2026-01-01') {
    return entryDate;
  }
  // 3. If date is skewed (e.g. 2009-*), fallback to createdAt/updatedAt if valid 2026+
  const createdIso = asIsoString(entry.createdAt, '');
  if (createdIso) {
    const parsed = new Date(createdIso);
    if (Number.isFinite(parsed.getTime())) {
      const formatted = formatMoroccoCalendarDate(parsed);
      if (formatted && formatted >= '2026-01-01') return formatted;
    }
  }
  return entryDate || fallbackDate;
}

export function isCaisseEntryClockSkewed(
  entry:
    | Pick<
        CaisseEntry,
        'date' | 'createdAt' | 'updatedAt' | 'deviceClockISO' | 'timeSource' | 'firestoreServerCreatedAt'
      >
    | null
    | undefined
): boolean {
  if (!entry) return false;
  const rawDate = asDateString(entry.date, '');
  const rawCreated = asIsoString(entry.createdAt, '');
  const deviceIso = asIsoString(entry.deviceClockISO, '');
  const authDate = getAuthoritativeCaisseEntryDate(entry);

  if (rawDate && (rawDate.startsWith('2009') || rawDate < '2026-01-01')) return true;
  if (rawCreated && (rawCreated.startsWith('2009') || rawCreated < '2026-01-01')) return true;
  if (deviceIso && (deviceIso.startsWith('2009') || deviceIso < '2026-01-01')) return true;
  if (entry.timeSource === 'device_clock' && rawDate !== authDate) return true;
  return false;
}

export function isTrialCaisseEntry(
  entry:
    | Pick<CaisseEntry, 'date' | 'createdAt' | 'updatedAt' | 'firestoreServerCreatedAt'>
    | null
    | undefined
): boolean {
  if (!entry) return false;
  const authDate = getAuthoritativeCaisseEntryDate(entry);
  return authDate.startsWith('2026-10') || authDate.startsWith('2026-11');
}

export function formatClockSkewRefNote(
  entry:
    | Pick<
        CaisseEntry,
        'date' | 'createdAt' | 'updatedAt' | 'deviceClockISO' | 'timeSource' | 'firestoreServerCreatedAt'
      >
    | null
    | undefined
): string {
  if (!entry || !isCaisseEntryClockSkewed(entry)) return '';
  const rawDate = asDateString(entry.date, '');
  const rawClock = asIsoString(entry.deviceClockISO, '') || asIsoString(entry.createdAt, '');
  const rawTime = rawClock && rawClock.length >= 16 ? ` ${rawClock.slice(11, 16)}` : '';
  const displayRaw = rawDate || (rawClock ? rawClock.slice(0, 10) : 'غير معروف');
  return `[تاريخ جهاز مصحّح: خام ${displayRaw}${rawTime}]`;
}

export function hasReliableServerTimestamp(
  entry:
    | Pick<CaisseEntry, 'firestoreServerCreatedAt'>
    | { firestoreServerCreatedAt?: string; confirmedAt?: string }
    | null
    | undefined
): boolean {
  if (!entry) return false;
  const serverIso = asIsoString(entry.firestoreServerCreatedAt, '');
  if (!serverIso) return false;
  const parsed = new Date(serverIso);
  if (!Number.isFinite(parsed.getTime())) return false;
  const formatted = formatMoroccoCalendarDate(parsed);
  return Boolean(formatted && formatted >= '2026-01-01');
}

function parseIsoToMoroccoDateIfModern(rawIso?: unknown): string {
  const iso = asIsoString(rawIso, '');
  if (!iso) return '';
  const parsed = new Date(iso);
  if (!Number.isFinite(parsed.getTime())) return '';
  const formatted = formatMoroccoCalendarDate(parsed);
  return formatted && formatted >= '2026-01-01' ? formatted : '';
}

export function getAuthoritativeSettlementDate(
  s:
    | Pick<CaisseDailySettlement, 'date' | 'confirmedAt' | 'updatedAt' | 'firestoreServerCreatedAt'>
    | null
    | undefined
): string {
  if (!s) return '';
  // 1. Official Firestore server timestamp (highest authority)
  const serverDate = parseIsoToMoroccoDateIfModern(s.firestoreServerCreatedAt);
  if (serverDate) return serverDate;
  // 2. ConfirmedAt ISO if modern (2026+)
  const confirmedDate = parseIsoToMoroccoDateIfModern(s.confirmedAt);
  if (confirmedDate) return confirmedDate;
  // 3. UpdatedAt ISO if modern (2026+)
  const updatedDate = parseIsoToMoroccoDateIfModern(s.updatedAt);
  if (updatedDate) return updatedDate;
  // 4. Raw date if modern (2026+)
  const rawDate = asDateString(s.date, '');
  if (rawDate && rawDate >= '2026-01-01') return rawDate;
  return rawDate;
}

export function getAuthoritativeSettlementServerIso(
  s:
    | Pick<CaisseDailySettlement, 'confirmedAt' | 'updatedAt' | 'firestoreServerCreatedAt'>
    | null
    | undefined
): string {
  if (!s) return '';
  const serverIso = asIsoString(s.firestoreServerCreatedAt, '');
  if (parseIsoToMoroccoDateIfModern(serverIso)) return serverIso;
  const confirmedIso = asIsoString(s.confirmedAt, '');
  if (parseIsoToMoroccoDateIfModern(confirmedIso)) return confirmedIso;
  const updatedIso = asIsoString(s.updatedAt, '');
  if (parseIsoToMoroccoDateIfModern(updatedIso)) return updatedIso;
  return serverIso || confirmedIso || updatedIso;
}

export function getAuthoritativeSettlementCollectedMAD(
  s:
    | Pick<
        CaisseDailySettlement,
        'collectedAmountMAD' | 'grossIntakeClosedMAD' | 'barberShareMAD' | 'shopShareMAD'
      >
    | null
    | undefined
): number {
  if (!s) return 0;
  const collected = Number(s.collectedAmountMAD) || 0;
  if (collected > 0) return collected;
  const grossClosed = Number(s.grossIntakeClosedMAD) || 0;
  if (grossClosed > 0) return grossClosed;
  const shareSum = Math.max(0, Math.round((Number(s.barberShareMAD) || 0) + (Number(s.shopShareMAD) || 0)));
  return shareSum;
}

export function getAuthoritativeCycleDates(
  c:
    | Pick<
        CaisseCycleSettlement,
        'settledThroughDate' | 'periodStartDate' | 'periodEndDate' | 'settledThroughIso' | 'confirmedAt' | 'firestoreServerCreatedAt'
      >
    | null
    | undefined
): {
  settledThroughDate: string;
  periodStartDate?: string;
  periodEndDate?: string;
  serverIso: string;
  wasCorrected: boolean;
} {
  if (!c) {
    return { settledThroughDate: '', serverIso: '', wasCorrected: false };
  }
  const serverDate =
    parseIsoToMoroccoDateIfModern(c.firestoreServerCreatedAt) ||
    parseIsoToMoroccoDateIfModern(c.confirmedAt) ||
    parseIsoToMoroccoDateIfModern(c.settledThroughIso);
  const serverIso =
    asIsoString(c.firestoreServerCreatedAt, '') ||
    asIsoString(c.confirmedAt, '') ||
    asIsoString(c.settledThroughIso, '');

  const rawThrough = asDateString(c.settledThroughDate, '');
  const rawStart = c.periodStartDate ? asDateString(c.periodStartDate, '') : undefined;
  const rawEnd = c.periodEndDate ? asDateString(c.periodEndDate, '') : undefined;

  const isSkewed = (d?: string) => Boolean(d && (d.startsWith('2009') || d < '2026-01-01'));
  const resolvedThrough =
    isSkewed(rawThrough) && serverDate ? serverDate : rawThrough || serverDate;
  const resolvedStart =
    rawStart && isSkewed(rawStart) && serverDate ? serverDate : rawStart;
  const resolvedEnd =
    rawEnd && isSkewed(rawEnd) && serverDate ? serverDate : rawEnd;

  const wasCorrected =
    (isSkewed(rawThrough) && resolvedThrough !== rawThrough) ||
    Boolean(rawStart && isSkewed(rawStart) && resolvedStart !== rawStart) ||
    Boolean(rawEnd && isSkewed(rawEnd) && resolvedEnd !== rawEnd);

  return {
    settledThroughDate: resolvedThrough,
    periodStartDate: resolvedStart,
    periodEndDate: resolvedEnd,
    serverIso,
    wasCorrected,
  };
}

export interface AuditedSkewedEntryItem {
  entry: CaisseEntry;
  effectiveServerDate: string;
  rawDate: string;
  refNote: string;
}

export interface AuditedSettlementFlag {
  settlementKey: string; // `daily_${id}` or `cycle_${id}`
  kind: 'daily' | 'cycle';
  label: 'مراجعة / غير مطابق';
  reason: string;
}

export interface CaisseTimestampAuditReport {
  reBucketedEntries: AuditedSkewedEntryItem[];
  manualReviewSkewedNoServerTs: CaisseEntry[];
  manualReviewLegacyNoServerTs: CaisseEntry[];
  skewedArchives: CaisseDailyArchive[];
  flaggedSettlements: Record<string, AuditedSettlementFlag>;
  serverCorrectedSettlements: Record<string, { rawDate: string; serverDate: string }>;
  pendingFirestoreCorrectionCount: number;
  totalFlaggedSettlements: number;
  totalAttentionCount: number;
}

export const SERVER_DATE_FIX_ISO_CUTOFF = '2026-12-22T00:00:00.000Z';

export function computeClockSkewAndArchiveAudit(params: {
  entries: CaisseEntry[];
  archivesMap?: Record<string, CaisseDailyArchive>;
  settlementsMap?: Record<string, CaisseDailySettlement>;
  cycles?: CaisseCycleSettlement[];
  rosterMembers?: RosterMemberAccount[];
}): CaisseTimestampAuditReport {
  const {
    entries,
    archivesMap = {},
    settlementsMap = {},
    cycles = [],
    rosterMembers,
  } = params;

  const reBucketedEntries: AuditedSkewedEntryItem[] = [];
  const manualReviewSkewedNoServerTs: CaisseEntry[] = [];
  const manualReviewLegacyNoServerTs: CaisseEntry[] = [];
  const reBucketedDatesByBarber = new Map<string, Set<string>>();
  let pendingEntryFixes = 0;

  for (const e of entries) {
    const skewed = isCaisseEntryClockSkewed(e);
    const hasServer = hasReliableServerTimestamp(e);
    const effDate = getAuthoritativeCaisseEntryDate(e);
    const rawDate = asDateString(e.date, '');

    if (skewed && hasServer) {
      reBucketedEntries.push({
        entry: e,
        effectiveServerDate: effDate,
        rawDate,
        refNote: formatClockSkewRefNote(e),
      });
      if (rawDate && (rawDate.startsWith('2009') || rawDate < '2026-01-01') && effDate >= '2026-01-01') {
        pendingEntryFixes += 1;
      }
      const bKey = String(e.barberId || '');
      let dSet = reBucketedDatesByBarber.get(bKey);
      if (!dSet) {
        dSet = new Set<string>();
        reBucketedDatesByBarber.set(bKey, dSet);
      }
      if (effDate) dSet.add(effDate);
    } else if (skewed && !hasServer) {
      manualReviewSkewedNoServerTs.push(e);
    } else if (!hasServer) {
      manualReviewLegacyNoServerTs.push(e);
    }
  }

  reBucketedEntries.sort((a, b) => b.effectiveServerDate.localeCompare(a.effectiveServerDate));
  manualReviewSkewedNoServerTs.sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
  manualReviewLegacyNoServerTs.sort((a, b) =>
    getAuthoritativeCaisseEntryDate(b).localeCompare(getAuthoritativeCaisseEntryDate(a))
  );

  // Scan ALL archives for 2009-* or skewed item timestamps
  const skewedArchives: CaisseDailyArchive[] = [];
  for (const arc of Object.values(archivesMap)) {
    const rawDate = asDateString(arc.date, '');
    const hasSkewedDate = Boolean(rawDate && (rawDate.startsWith('2009') || rawDate < '2026-01-01'));
    const hasSkewedChild = (arc.entriesSummary || []).some(
      (item) => item.createdAt && (item.createdAt.startsWith('2009') || item.createdAt < '2026-01-01')
    );
    if (hasSkewedDate || hasSkewedChild) {
      skewedArchives.push(arc);
    }
  }
  skewedArchives.sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));

  // Audit past daily settlements & cycles:
  // If a record has a valid modern server date (2026+), place it under that date immediately!
  const flaggedSettlements: Record<string, AuditedSettlementFlag> = {};
  const serverCorrectedSettlements: Record<string, { rawDate: string; serverDate: string }> = {};
  let pendingSettlementFixes = 0;

  for (const s of Object.values(settlementsMap)) {
    const key = `daily_${s.id}`;
    const rawDate = asDateString(s.date, '');
    const authDate = getAuthoritativeSettlementDate(s);
    const isRawSkewed = Boolean(rawDate && (rawDate.startsWith('2009') || rawDate < '2026-01-01'));
    const hasModernAuthDate = Boolean(authDate && authDate >= '2026-01-01');
    const resolvedCollected = getAuthoritativeSettlementCollectedMAD(s);
    const needsCollectedBackfill = (Number(s.collectedAmountMAD) || 0) === 0 && resolvedCollected > 0;

    if (isRawSkewed && hasModernAuthDate) {
      serverCorrectedSettlements[key] = { rawDate, serverDate: authDate };
      pendingSettlementFixes += 1;
    } else if (needsCollectedBackfill) {
      pendingSettlementFixes += 1;
    }

    const reasons: string[] = [];
    if (isRawSkewed && !hasModernAuthDate) {
      reasons.push(`تاريخ تصفية شاذ بدون وقت سيرفر (${rawDate})`);
    }
    const matchingSkewDates = reBucketedDatesByBarber.get(String(s.barberId || ''));
    if (
      matchingSkewDates &&
      authDate &&
      matchingSkewDates.has(authDate) &&
      (!s.firestoreServerCreatedAt || s.firestoreServerCreatedAt < SERVER_DATE_FIX_ISO_CUTOFF) &&
      !isRawSkewed
    ) {
      reasons.push(`تحتوي على عمليات 2009-* أُعيد تصنيفها ليوم ${authDate}`);
    }

    if (reasons.length > 0) {
      flaggedSettlements[key] = {
        settlementKey: key,
        kind: 'daily',
        label: 'مراجعة / غير مطابق',
        reason: reasons.join(' · '),
      };
    }
  }

  for (const c of cycles) {
    const key = `cycle_${c.id}`;
    const rawThrough = asDateString(c.settledThroughDate, '');
    const resolved = getAuthoritativeCycleDates(c);
    const isRawSkewed = Boolean(rawThrough && (rawThrough.startsWith('2009') || rawThrough < '2026-01-01'));

    if (resolved.wasCorrected) {
      serverCorrectedSettlements[key] = {
        rawDate: rawThrough,
        serverDate: resolved.settledThroughDate,
      };
      pendingSettlementFixes += 1;
    }

    const reasons: string[] = [];
    if (isRawSkewed && !resolved.wasCorrected) {
      reasons.push(`تاريخ إغلاق شاذ بدون وقت سيرفر (${rawThrough})`);
    }

    const impactedSkew = reBucketedEntries.some((item) => {
      if (!matchesCaisseBarber(c.barberId, c.barberName, item.entry.barberId, rosterMembers)) {
        return false;
      }
      if (resolved.settledThroughDate && item.effectiveServerDate > resolved.settledThroughDate) {
        return false;
      }
      if (resolved.periodStartDate && item.effectiveServerDate < resolved.periodStartDate) {
        return false;
      }
      return true;
    });
    if (
      impactedSkew &&
      (!c.firestoreServerCreatedAt || c.firestoreServerCreatedAt < SERVER_DATE_FIX_ISO_CUTOFF) &&
      !resolved.wasCorrected
    ) {
      reasons.push('حُسبت قبل إصلاح تصنيف عمليات 2009-* حسب وقت السيرفر');
    }

    if (reasons.length > 0) {
      flaggedSettlements[key] = {
        settlementKey: key,
        kind: 'cycle',
        label: 'مراجعة / غير مطابق',
        reason: reasons.join(' · '),
      };
    }
  }

  const totalFlaggedSettlements = Object.keys(flaggedSettlements).length;
  return {
    reBucketedEntries,
    manualReviewSkewedNoServerTs,
    manualReviewLegacyNoServerTs,
    skewedArchives,
    flaggedSettlements,
    serverCorrectedSettlements,
    pendingFirestoreCorrectionCount: pendingEntryFixes + pendingSettlementFixes,
    totalFlaggedSettlements,
    totalAttentionCount:
      pendingEntryFixes +
      pendingSettlementFixes +
      manualReviewSkewedNoServerTs.length +
      skewedArchives.length +
      totalFlaggedSettlements,
  };
}

function appendSkewRefNote(existingNote: string | undefined, refNote: string): string {
  const base = String(existingNote || '').trim();
  if (!refNote) return base.slice(0, 400);
  if (base.includes(refNote)) return base.slice(0, 400);
  return (base ? `${base} ${refNote}` : refNote).slice(0, 400);
}

/**
 * Safe, non-destructive one-click sync triggered explicitly by Master Admin.
 * ZERO deletes, ZERO wipes, ZERO resets!
 * Only updates skewed raw PC dates (`2009-*`) to their authoritative server date
 * (and backfills collectedAmountMAD = 0 when grossIntakeClosedMAD / share sum > 0),
 * keeping the original raw date inside `note` as a reference.
 */
export async function persistServerDateCorrectionsToFirestore(params: {
  entries: CaisseEntry[];
  settlementsMap: Record<string, CaisseDailySettlement>;
  cycles: CaisseCycleSettlement[];
  settingsMap?: Record<string, CaisseBarberSetting>;
  rosterMembers?: RosterMemberAccount[];
}): Promise<{
  updatedEntries: number;
  updatedSettlements: number;
  updatedCycles: number;
}> {
  const { entries, settlementsMap, cycles, settingsMap = {}, rosterMembers } = params;
  const nowIso = new Date(getTrustedNowMs()).toISOString().slice(0, 64);
  let updatedEntries = 0;
  let updatedSettlements = 0;
  let updatedCycles = 0;

  // Build map of barberId -> set of authoritative server dates that had skewed 2009-* entries moved into them
  const reBucketedDatesByBarber = new Map<string, Set<string>>();
  for (const e of entries) {
    const rawDate = asDateString(e.date, '');
    if (!rawDate || rawDate >= '2026-01-01') continue;
    if (!hasReliableServerTimestamp(e)) continue;
    const serverDate = getAuthoritativeCaisseEntryDate(e);
    if (!serverDate || serverDate < '2026-01-01') continue;
    const resolvedId = resolveCaisseBarberId(e.barberId, e.barberName, rosterMembers);
    let set = reBucketedDatesByBarber.get(resolvedId);
    if (!set) {
      set = new Set<string>();
      reBucketedDatesByBarber.set(resolvedId, set);
    }
    set.add(serverDate);
  }

  // Collect all write operations into chunks of max 200 (Firestore batch limit is 500)
  type BatchOp = () => { apply: (batch: ReturnType<typeof writeBatch>) => void };
  const ops: BatchOp[] = [];
  const updatedEntryById = new Map<string, CaisseEntry>();

  // 1. Entries with valid server timestamp whose stored `date` is still 2009-* / < 2026
  for (const e of entries) {
    const rawDate = asDateString(e.date, '');
    if (!rawDate || rawDate >= '2026-01-01') continue;
    if (!hasReliableServerTimestamp(e)) continue;
    const serverDate = getAuthoritativeCaisseEntryDate(e);
    if (!serverDate || serverDate < '2026-01-01') continue;
    const refNote = `[تاريخ جهاز مصحّح: خام ${rawDate}]`;
    const nextNote = appendSkewRefNote(e.note, refNote);
    const ref = doc(db, CAISSE_ENTRIES_COLLECTION, e.id);
    ops.push(() => ({
      apply: (batch) => {
        batch.update(ref, {
          date: serverDate,
          note: nextNote,
          updatedAt: nowIso,
          firestoreServerUpdatedAt: serverTimestamp(),
        });
      },
    }));
    updatedEntryById.set(e.id, {
      ...e,
      date: serverDate,
      note: nextNote,
      updatedAt: nowIso,
    });
    updatedEntries += 1;
  }

  // 2. Daily settlements with skewed date, missing collectedAmountMAD, or impacted by re-bucketed 2009-* server-day entries
  for (const s of Object.values(settlementsMap)) {
    const rawDate = asDateString(s.date, '');
    const authDate = getAuthoritativeSettlementDate(s);
    const isRawSkewed = Boolean(rawDate && rawDate < '2026-01-01');
    const resolvedCollected = getAuthoritativeSettlementCollectedMAD(s);
    const needsDateFix = isRawSkewed && Boolean(authDate && authDate >= '2026-01-01');
    const needsCollectedFix = (Number(s.collectedAmountMAD) || 0) === 0 && resolvedCollected > 0;

    const resolvedBarberId = resolveCaisseBarberId(s.barberId, s.barberName, rosterMembers);
    const impactedDates = reBucketedDatesByBarber.get(resolvedBarberId);
    const isImpactedByRebucket = Boolean(
      impactedDates && authDate && authDate >= '2026-01-01' && impactedDates.has(authDate)
    );

    let reconciledStats: BarberDayStats | null = null;
    let needsTotalsReconcile = false;
    if (isImpactedByRebucket && authDate) {
      const pct = getEffectiveCommissionPercentForDate(resolvedBarberId, authDate, settingsMap);
      reconciledStats = computeBarberDayStats(resolvedBarberId, authDate, entries, pct, rosterMembers);
      const storedGross = Math.round(Number(s.grossIntakeClosedMAD) || 0);
      const storedExp = Math.round(Number(s.expensesMAD) || 0);
      const storedBarber = Math.round(Number(s.barberShareMAD) || 0);
      const storedShop = Math.round(Number(s.shopShareMAD) || 0);
      needsTotalsReconcile =
        reconciledStats.incomeMAD !== storedGross ||
        reconciledStats.expensesMAD !== storedExp ||
        reconciledStats.barberNetShareMAD !== storedBarber ||
        reconciledStats.shopShareMAD !== storedShop;
    }

    if (!needsDateFix && !needsCollectedFix && !needsTotalsReconcile) continue;

    const nextDate = needsDateFix ? authDate : rawDate;
    let nextNote = needsDateFix
      ? appendSkewRefNote(s.note, `[تاريخ جهاز مصحّح: خام ${rawDate}]`)
      : s.note;
    if (needsTotalsReconcile && authDate) {
      nextNote = appendSkewRefNote(nextNote, `[إعادة حساب بتوقيت السيرفر: ${authDate}]`);
    }

    const payload: Partial<CaisseDailySettlement> = {
      ...s,
      date: nextDate,
      collectedAmountMAD:
        needsTotalsReconcile && reconciledStats
          ? Math.max(resolvedCollected, reconciledStats.incomeMAD)
          : needsCollectedFix
          ? resolvedCollected
          : Number(s.collectedAmountMAD) || 0,
      ...(needsTotalsReconcile && reconciledStats
        ? {
            grossIntakeClosedMAD: reconciledStats.incomeMAD,
            expensesMAD: reconciledStats.expensesMAD,
            barberShareMAD: reconciledStats.barberNetShareMAD,
            shopShareMAD: reconciledStats.shopShareMAD,
          }
        : {}),
      updatedAt: nowIso,
    };
    if (nextNote) payload.note = nextNote;

    const cleanPayload: Record<string, unknown> = {};
    Object.entries(payload).forEach(([k, v]) => {
      if (v !== undefined) cleanPayload[k] = v;
    });
    const ref = doc(db, CAISSE_SETTLEMENTS_COLLECTION, s.id);
    ops.push(() => ({
      apply: (batch) => {
        batch.set(ref, cleanPayload);
      },
    }));
    updatedSettlements += 1;
  }

  // 3. Cycle settlements with skewed dates that have a valid server timestamp
  for (const c of cycles) {
    const resolved = getAuthoritativeCycleDates(c);
    if (!resolved.wasCorrected) continue;
    const rawThrough = asDateString(c.settledThroughDate, '');
    const nextNote = appendSkewRefNote(c.note, `[تاريخ جهاز مصحّح: خام ${rawThrough}]`);
    const payload: Partial<CaisseCycleSettlement> = {
      ...c,
      settledThroughDate: resolved.settledThroughDate,
      note: nextNote,
    };
    if (resolved.periodStartDate) payload.periodStartDate = resolved.periodStartDate;
    if (resolved.periodEndDate) payload.periodEndDate = resolved.periodEndDate;

    const cleanPayload: Record<string, unknown> = {};
    Object.entries(payload).forEach(([k, v]) => {
      if (v !== undefined) cleanPayload[k] = v;
    });
    const ref = doc(db, CAISSE_CYCLES_COLLECTION, c.id);
    ops.push(() => ({
      apply: (batch) => {
        batch.set(ref, cleanPayload);
      },
    }));
    updatedCycles += 1;
  }

  // Commit in chunks of 200 writes (single round trip for typical ~100 fixes!)
  const CHUNK_SIZE = 200;
  for (let i = 0; i < ops.length; i += CHUNK_SIZE) {
    const batch = writeBatch(db);
    const slice = ops.slice(i, i + CHUNK_SIZE);
    for (const op of slice) {
      op().apply(batch);
    }
    await batch.commit();
  }

  if (updatedEntryById.size > 0) {
    const movedModern: CaisseEntry[] = [];
    const remainingSkewed: CaisseEntry[] = [];
    for (const e of lastSkewedFirestoreEntries) {
      const updated = updatedEntryById.get(e.id);
      if (updated) movedModern.push(updated);
      else remainingSkewed.push(e);
    }
    const existingActiveById = new Map(lastActiveFirestoreEntries.map((e) => [e.id, e]));
    for (const u of movedModern) existingActiveById.set(u.id, u);
    for (const u of updatedEntryById.values()) {
      if (u.date >= '2026-01-01') existingActiveById.set(u.id, u);
    }
    lastActiveFirestoreEntries = Array.from(existingActiveById.values());
    lastSkewedFirestoreEntries = remainingSkewed;
    rebuildEntriesCacheFromBase(
      mergeActiveAndSkewedEntries(lastActiveFirestoreEntries, lastSkewedFirestoreEntries)
    );
    notifyEntriesListeners();
    emitRealtimeSyncHint('caisse');
  }
  return { updatedEntries, updatedSettlements, updatedCycles };
}

/**
 * Safely updates a SINGLE caisse entry's accounting date (manual correction for
 * legacy/2009-* entries without a reliable server timestamp).
 * Preserves `id`, `createdAt`, and original raw date inside `note`. ZERO deletes.
 */
export async function correctSingleCaisseEntryDate(params: {
  entry: CaisseEntry;
  newDate: string;
}): Promise<void> {
  const { entry, newDate } = params;
  const cleanDate = asDateString(newDate, '');
  if (!cleanDate || !/^\d{4}-\d{2}-\d{2}$/.test(cleanDate)) {
    throw new Error('تاريخ غير صالح (YYYY-MM-DD)');
  }
  const rawDate = asDateString(entry.date, '');
  const nowIso = new Date(getTrustedNowMs()).toISOString().slice(0, 64);
  const refNote =
    rawDate && rawDate !== cleanDate
      ? `[تاريخ مصحّح يدوياً: خام ${rawDate} ← ${cleanDate}]`
      : `[تاريخ مؤكد يدوياً: ${cleanDate}]`;
  const nextNote = appendSkewRefNote(entry.note, refNote);

  await updateDoc(doc(db, CAISSE_ENTRIES_COLLECTION, entry.id), {
    date: cleanDate,
    note: nextNote,
    updatedAt: nowIso,
    firestoreServerUpdatedAt: serverTimestamp(),
  });

  // Update local cache immediately so rollups & UI reflect the corrected date right away
  const nextEntry: CaisseEntry = {
    ...entry,
    date: cleanDate,
    note: nextNote,
    updatedAt: nowIso,
  };
  lastActiveFirestoreEntries =
    cleanDate >= '2026-01-01'
      ? [nextEntry, ...lastActiveFirestoreEntries.filter((e) => e.id !== entry.id)]
      : lastActiveFirestoreEntries.filter((e) => e.id !== entry.id);
  lastSkewedFirestoreEntries =
    cleanDate < '2026-01-01'
      ? [nextEntry, ...lastSkewedFirestoreEntries.filter((e) => e.id !== entry.id)]
      : lastSkewedFirestoreEntries.filter((e) => e.id !== entry.id);
  rebuildEntriesCacheFromBase(
    mergeActiveAndSkewedEntries(lastActiveFirestoreEntries, lastSkewedFirestoreEntries)
  );
  notifyEntriesListeners();
  emitRealtimeSyncHint('caisse');
}

export function coerceCaisseEntryDoc(
  rawInput: unknown,
  docId: string,
  options?: { serverTimestampPending?: boolean }
): CaisseEntry {
  const raw = (rawInput && typeof rawInput === 'object' ? rawInput : {}) as Record<string, unknown>;
  const id = asStr(raw.id, docId) || docId;
  const firestoreServerCreatedAt =
    raw.firestoreServerCreatedAt !== undefined && raw.firestoreServerCreatedAt !== null
      ? asIsoString(raw.firestoreServerCreatedAt, '') || undefined
      : undefined;
  const firestoreServerUpdatedAt =
    raw.firestoreServerUpdatedAt !== undefined && raw.firestoreServerUpdatedAt !== null
      ? asIsoString(raw.firestoreServerUpdatedAt, '') || undefined
      : undefined;
  const createdAt =
    asIsoString(raw.createdAt, '') ||
    firestoreServerCreatedAt ||
    asIsoString(raw.updatedAt, '');
  const updatedAt = asIsoString(raw.updatedAt, createdAt);
  const date = asDateString(raw.date, '') || (createdAt ? createdAt.slice(0, 10) : getSalonBusinessDate());
  const parsedNote = raw.note !== undefined ? asStr(raw.note, '') : undefined;
  const loyaltyMeta = parseLoyaltyNoteMeta(parsedNote);
  return {
    ...(raw as Partial<CaisseEntry>),
    id,
    barberId: asStr(raw.barberId, 'hassan'),
    barberName: asStr(raw.barberName, 'Hassan ait boumlik'),
    type: (asStr(raw.type, 'income') || 'income') as CaisseEntryType,
    adjustmentDirection:
      raw.adjustmentDirection === 'debit'
        ? 'debit'
        : raw.adjustmentDirection === 'credit'
        ? 'credit'
        : undefined,
    date,
    serviceIds: asStrArray(raw.serviceIds),
    serviceNames: asStrArray(raw.serviceNames),
    expectedAmountMAD: asFiniteNum(raw.expectedAmountMAD, 0),
    amountPaidMAD: asFiniteNum(raw.amountPaidMAD, 0),
    creditAmountMAD: asFiniteNum(raw.creditAmountMAD, 0),
    creditRemainingMAD: asFiniteNum(raw.creditRemainingMAD, 0),
    creditStatus: (asStr(raw.creditStatus, 'none') || 'none') as CaisseCreditStatus,
    clientName: raw.clientName !== undefined ? asStr(raw.clientName, '') : undefined,
    clientPhone: raw.clientPhone !== undefined ? asStr(raw.clientPhone, '') : undefined,
    expectedRepaymentDate: raw.expectedRepaymentDate !== undefined ? asDateString(raw.expectedRepaymentDate, '') : undefined,
    repaidDate: raw.repaidDate !== undefined ? asDateString(raw.repaidDate, '') : undefined,
    repaidAmountMAD: raw.repaidAmountMAD !== undefined ? asFiniteNum(raw.repaidAmountMAD, 0) : undefined,
    parentCreditEntryId: raw.parentCreditEntryId !== undefined ? asStr(raw.parentCreditEntryId, '') : undefined,
    sourceBookingId: raw.sourceBookingId !== undefined ? asStr(raw.sourceBookingId, '') : undefined,
    note: parsedNote,
    loyaltyPointsRedeemed: loyaltyMeta?.pointsRedeemed,
    loyaltyDiscountMAD: loyaltyMeta?.discountMAD,
    loyaltyRewardLabel: loyaltyMeta?.rewardLabel,
    paymentMethod:
      raw.paymentMethod === 'online_bank'
        ? 'online_bank'
        : raw.paymentMethod === 'cash'
        ? 'cash'
        : undefined,
    createdByRole: (asStr(raw.createdByRole, 'barber') || 'barber') as StaffRole,
    createdByName: asStr(raw.createdByName, 'Staff'),
    createdAt,
    updatedAt,
    deviceKind: raw.deviceKind === 'phone' || raw.deviceKind === 'pc' ? raw.deviceKind : undefined,
    deviceId: raw.deviceId !== undefined ? asStr(raw.deviceId, '') || undefined : undefined,
    deviceLabel: raw.deviceLabel !== undefined ? asStr(raw.deviceLabel, '') || undefined : undefined,
    devicePlatform: raw.devicePlatform !== undefined ? asStr(raw.devicePlatform, '') || undefined : undefined,
    deviceBrowser: raw.deviceBrowser !== undefined ? asStr(raw.deviceBrowser, '') || undefined : undefined,
    timeSource:
      raw.timeSource === 'server_api' ||
      raw.timeSource === 'firestore_server' ||
      raw.timeSource === 'cached_offset' ||
      raw.timeSource === 'device_clock'
        ? raw.timeSource
        : undefined,
    serverClockOffsetMs:
      typeof raw.serverClockOffsetMs === 'number' && Number.isFinite(raw.serverClockOffsetMs)
        ? raw.serverClockOffsetMs
        : undefined,
    deviceClockISO: raw.deviceClockISO !== undefined ? asIsoString(raw.deviceClockISO, '') || undefined : undefined,
    offlineCreated: typeof raw.offlineCreated === 'boolean' ? raw.offlineCreated : undefined,
    firestoreServerCreatedAt,
    firestoreServerUpdatedAt,
    ...(options?.serverTimestampPending ? { serverTimestampPending: true } : {}),
  };
}

function coerceCaisseSettlementDoc(rawInput: unknown, docId: string): CaisseDailySettlement {
  const raw = (rawInput && typeof rawInput === 'object' ? rawInput : {}) as Record<string, unknown>;
  const id = asStr(raw.id, docId) || docId;
  return {
    ...(raw as Partial<CaisseDailySettlement>),
    id,
    barberId: asStr(raw.barberId, 'hassan'),
    barberName: asStr(raw.barberName, 'Hassan ait boumlik'),
    date: asDateString(raw.date, ''),
    collected: Boolean(raw.collected),
    collectedAmountMAD: asFiniteNum(raw.collectedAmountMAD, 0),
    barberShareMAD: asFiniteNum(raw.barberShareMAD, 0),
    shopShareMAD: asFiniteNum(raw.shopShareMAD, 0),
    floatMAD: asFiniteNum(raw.floatMAD, 0),
    expensesMAD: asFiniteNum(raw.expensesMAD, 0),
    carryOverOwedMAD: asFiniteNum(raw.carryOverOwedMAD, 0),
    resetCount: asFiniteNum(raw.resetCount, 0),
    intakeClosed: Boolean(raw.intakeClosed),
    grossIntakeClosedMAD: asFiniteNum(raw.grossIntakeClosedMAD, 0),
    onlineBankIncomeMAD:
      raw.onlineBankIncomeMAD !== undefined ? asFiniteNum(raw.onlineBankIncomeMAD, 0) : undefined,
    cashIncomeMAD:
      raw.cashIncomeMAD !== undefined ? asFiniteNum(raw.cashIncomeMAD, 0) : undefined,
    confirmedBy: asStr(raw.confirmedBy, ''),
    confirmedAt: asIsoString(raw.confirmedAt, ''),
    updatedAt: asIsoString(raw.updatedAt, ''),
    firestoreServerCreatedAt:
      raw.firestoreServerCreatedAt !== undefined && raw.firestoreServerCreatedAt !== null
        ? asIsoString(raw.firestoreServerCreatedAt, '') || undefined
        : undefined,
  };
}

function coerceCaisseCycleDoc(rawInput: unknown, docId: string): CaisseCycleSettlement {
  const raw = (rawInput && typeof rawInput === 'object' ? rawInput : {}) as Record<string, unknown>;
  const id = asStr(raw.id, docId) || docId;
  const settledThroughIso = asIsoString(raw.settledThroughIso, '') || asIsoString(raw.confirmedAt, '');
  return {
    ...(raw as Partial<CaisseCycleSettlement>),
    id,
    barberId: asStr(raw.barberId, 'hassan'),
    barberName: asStr(raw.barberName, 'Hassan ait boumlik'),
    settledThroughIso,
    settledThroughDate: asDateString(raw.settledThroughDate, ''),
    periodStartDate: raw.periodStartDate !== undefined ? asDateString(raw.periodStartDate, '') : undefined,
    periodEndDate: raw.periodEndDate !== undefined ? asDateString(raw.periodEndDate, '') : undefined,
    totalCollectedMAD: asFiniteNum(raw.totalCollectedMAD, 0),
    onlineBankIncomeMAD:
      raw.onlineBankIncomeMAD !== undefined ? asFiniteNum(raw.onlineBankIncomeMAD, 0) : undefined,
    cashIncomeMAD:
      raw.cashIncomeMAD !== undefined ? asFiniteNum(raw.cashIncomeMAD, 0) : undefined,
    barberSharePaidMAD: asFiniteNum(raw.barberSharePaidMAD, 0),
    shopShareMAD: asFiniteNum(raw.shopShareMAD, 0),
    expensesMAD: asFiniteNum(raw.expensesMAD, 0),
    floatMAD: asFiniteNum(raw.floatMAD, 0),
    creditsIssuedMAD: asFiniteNum(raw.creditsIssuedMAD, 0),
    entryCount: asFiniteNum(raw.entryCount, 0),
    carryForwardBalanceMAD:
      typeof raw.carryForwardBalanceMAD === 'number' && Number.isFinite(raw.carryForwardBalanceMAD)
        ? Math.round(raw.carryForwardBalanceMAD)
        : undefined,
    negativeResolution:
      raw.negativeResolution === 'cleared' || raw.negativeResolution === 'carried_forward'
        ? raw.negativeResolution
        : undefined,
    confirmedBy: asStr(raw.confirmedBy, ''),
    confirmedAt: asIsoString(raw.confirmedAt, settledThroughIso),
    firestoreServerCreatedAt:
      raw.firestoreServerCreatedAt !== undefined && raw.firestoreServerCreatedAt !== null
        ? asIsoString(raw.firestoreServerCreatedAt, '') || undefined
        : undefined,
  };
}

function coerceCaisseArchiveDoc(rawInput: unknown, docId: string): CaisseDailyArchive {
  const raw = (rawInput && typeof rawInput === 'object' ? rawInput : {}) as Record<string, unknown>;
  const id = asStr(raw.id, docId) || docId;
  return {
    ...(raw as Partial<CaisseDailyArchive>),
    id,
    barberId: asStr(raw.barberId, 'hassan'),
    barberName: asStr(raw.barberName, ''),
    date: asDateString(raw.date, ''),
    incomeMAD: asFiniteNum(raw.incomeMAD, 0),
    repaymentIncomeMAD: asFiniteNum(raw.repaymentIncomeMAD, 0),
    expensesMAD: asFiniteNum(raw.expensesMAD, 0),
    floatMAD: asFiniteNum(raw.floatMAD, 0),
    creditsIssuedMAD: asFiniteNum(raw.creditsIssuedMAD, 0),
    ...(raw.clientDepositMAD !== undefined
      ? { clientDepositMAD: asFiniteNum(raw.clientDepositMAD, 0) }
      : {}),
    entryCount: asFiniteNum(raw.entryCount, 0),
    entriesSummary: Array.isArray(raw.entriesSummary) ? raw.entriesSummary : [],
    archivedAt: asIsoString(raw.archivedAt, ''),
  };
}

function coerceDailyNoteDoc(rawInput: unknown, docId: string): BarberDailyNote {
  const raw = (rawInput && typeof rawInput === 'object' ? rawInput : {}) as Record<string, unknown>;
  const id = asStr(raw.id, docId) || docId;
  return {
    ...(raw as Partial<BarberDailyNote>),
    id,
    barberId: asStr(raw.barberId, 'hassan'),
    barberName: asStr(raw.barberName, ''),
    date: asDateString(raw.date, ''),
    masterNote: asStr(raw.masterNote, ''),
    masterUpdatedBy: asStr(raw.masterUpdatedBy, ''),
    masterUpdatedAt: asIsoString(raw.masterUpdatedAt, ''),
    barberReply: raw.barberReply !== undefined ? asStr(raw.barberReply, '') : undefined,
    barberRepliedBy: raw.barberRepliedBy !== undefined ? asStr(raw.barberRepliedBy, '') : undefined,
    barberRepliedAt: raw.barberRepliedAt !== undefined ? asIsoString(raw.barberRepliedAt, '') : undefined,
    createdAt: asIsoString(raw.createdAt, ''),
    updatedAt: asIsoString(raw.updatedAt, ''),
  };
}

function sortCaisseEntriesDesc(list: CaisseEntry[]): CaisseEntry[] {
  return [...list].sort((a, b) => {
    const ka = getAuthoritativeCaisseEntryIso(a) || getAuthoritativeCaisseEntryDate(a);
    const kb = getAuthoritativeCaisseEntryIso(b) || getAuthoritativeCaisseEntryDate(b);
    const cmp = safeCompareDesc(ka, kb);
    if (cmp !== 0) return cmp;
    return safeCompareDesc(a.id, b.id);
  });
}

function coerceCaissePeriodReportDoc(rawInput: unknown, docId: string): CaissePeriodReport {
  const raw = (rawInput && typeof rawInput === 'object' ? rawInput : {}) as Record<string, unknown>;
  const id = asStr(raw.id, docId) || docId;
  const reportType: CaissePeriodReportType = raw.reportType === 'annual' ? 'annual' : 'monthly';
  const rawBreakdowns = Array.isArray(raw.barberBreakdowns) ? raw.barberBreakdowns : [];
  const barberBreakdowns: CaissePeriodReportBarberRow[] = rawBreakdowns.map((item) => {
    const r = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
    const rawRes = r.balanceResolution;
    const balanceResolution: CaissePeriodBalanceResolution =
      rawRes === 'cleared' || rawRes === 'carried_forward' ? rawRes : 'none';
    return {
      barberId: asStr(r.barberId, 'hassan'),
      barberName: asStr(r.barberName, ''),
      arName: asStr(r.arName, ''),
      commissionPercent: asFiniteNum(r.commissionPercent, 50),
      incomeMAD: asFiniteNum(r.incomeMAD, 0),
      onlineBankIncomeMAD:
        r.onlineBankIncomeMAD !== undefined ? asFiniteNum(r.onlineBankIncomeMAD, 0) : undefined,
      cashIncomeMAD:
        r.cashIncomeMAD !== undefined ? asFiniteNum(r.cashIncomeMAD, 0) : undefined,
      expensesMAD: asFiniteNum(r.expensesMAD, 0),
      creditsIssuedMAD: asFiniteNum(r.creditsIssuedMAD, 0),
      openCreditsMAD: asFiniteNum(r.openCreditsMAD, 0),
      barberNetShareMAD: asFiniteNum(r.barberNetShareMAD, 0),
      shopShareMAD: asFiniteNum(r.shopShareMAD, 0),
      carryForwardInMAD: asFiniteNum(r.carryForwardInMAD, 0),
      paidMAD: asFiniteNum(r.paidMAD, 0),
      carryForwardOutMAD: asFiniteNum(r.carryForwardOutMAD, 0),
      balanceResolution,
      entryCount: asFiniteNum(r.entryCount, 0),
    };
  });
  const settledThroughIso = asIsoString(raw.settledThroughIso, '') || asIsoString(raw.confirmedAt, '');
  return {
    id,
    reportType,
    periodLabel: asStr(raw.periodLabel, reportType === 'annual' ? 'التقرير السنوي' : 'التقرير الشهري'),
    periodStartIso: asIsoString(raw.periodStartIso, settledThroughIso),
    settledThroughIso,
    periodStartDate: asDateString(raw.periodStartDate, ''),
    periodEndDate: asDateString(raw.periodEndDate, ''),
    settledThroughDate: asDateString(raw.settledThroughDate, ''),
    totalShopIncomeMAD: asFiniteNum(raw.totalShopIncomeMAD, 0),
    totalOnlineBankIncomeMAD:
      raw.totalOnlineBankIncomeMAD !== undefined
        ? asFiniteNum(raw.totalOnlineBankIncomeMAD, 0)
        : undefined,
    totalCashIncomeMAD:
      raw.totalCashIncomeMAD !== undefined ? asFiniteNum(raw.totalCashIncomeMAD, 0) : undefined,
    totalShopShareMAD: asFiniteNum(raw.totalShopShareMAD, 0),
    totalBarberSharesMAD: asFiniteNum(raw.totalBarberSharesMAD, 0),
    totalExpensesMAD: asFiniteNum(raw.totalExpensesMAD, 0),
    totalCreditsIssuedMAD: asFiniteNum(raw.totalCreditsIssuedMAD, 0),
    totalOpenCreditsSnapshotMAD: asFiniteNum(raw.totalOpenCreditsSnapshotMAD, 0),
    totalPaidToBarbersMAD: asFiniteNum(raw.totalPaidToBarbersMAD, 0),
    totalCarryForwardOutMAD: asFiniteNum(raw.totalCarryForwardOutMAD, 0),
    entryCount: asFiniteNum(raw.entryCount, 0),
    barberBreakdowns,
    note: raw.note !== undefined ? asStr(raw.note, '') : undefined,
    confirmedBy: asStr(raw.confirmedBy, ''),
    confirmedAt: asIsoString(raw.confirmedAt, settledThroughIso),
  };
}

function sortCaissePeriodReportsDesc(list: CaissePeriodReport[]): CaissePeriodReport[] {
  return [...list].sort((a, b) => {
    const ka = asStr(a.confirmedAt, '') || asStr(a.settledThroughIso, '') || asStr(a.settledThroughDate, '');
    const kb = asStr(b.confirmedAt, '') || asStr(b.settledThroughIso, '') || asStr(b.settledThroughDate, '');
    const cmp = safeCompareDesc(ka, kb);
    if (cmp !== 0) return cmp;
    return safeCompareDesc(a.id, b.id);
  });
}

function sortCaisseCyclesDesc(list: CaisseCycleSettlement[]): CaisseCycleSettlement[] {
  return [...list].sort((a, b) => {
    const ka = asStr(a.confirmedAt, '') || asStr(a.settledThroughIso, '') || asStr(a.settledThroughDate, '');
    const kb = asStr(b.confirmedAt, '') || asStr(b.settledThroughIso, '') || asStr(b.settledThroughDate, '');
    const cmp = safeCompareDesc(ka, kb);
    if (cmp !== 0) return cmp;
    return safeCompareDesc(a.id, b.id);
  });
}

async function getCollectionDocsFast<T>(colName: string) {
  try {
    return await getDocsFromServer(collection(db, colName));
  } catch {
    return await getDocs(collection(db, colName));
  }
}

// ---------- Offline Caisse Queue + Auto-Reconciliation ----------

type PendingExpenseOffsetMutation = {
  entryId: string;
  action: 'delete' | 'update';
  nextAmountPaidMAD: number;
  nextExpectedAmountMAD: number;
  nextNote?: string;
  updatedAt: string;
};

type PendingOfflineQueueItem =
  | {
      kind: 'create';
      id: string;
      payload: CaisseEntry;
      hasExplicitDateOverride: boolean;
      hasExplicitCreatedAtOverride: boolean;
      queuedAtPerfMs: number;
      queuedAtTrustedMs: number;
      queuedAtEpochMs?: number;
      wasCalibratedAtCreation: boolean;
      wasCreatedOffline?: boolean;
      attempts: number;
      lastError?: string;
    }
  | {
      kind: 'repayment';
      id: string;
      creditEntryId: string;
      prevRemainingMAD: number;
      prevRepaidTotalMAD: number;
      amountAppliedMAD: number;
      repaymentPayload: CaisseEntry;
      queuedAtPerfMs: number;
      queuedAtTrustedMs: number;
      queuedAtEpochMs?: number;
      wasCalibratedAtCreation: boolean;
      wasCreatedOffline?: boolean;
      attempts: number;
      lastError?: string;
    }
  | {
      kind: 'float_offset';
      id: string;
      expenseMutations: PendingExpenseOffsetMutation[];
      floatPayload?: CaisseEntry;
      hasExplicitDateOverride: boolean;
      hasExplicitCreatedAtOverride: boolean;
      queuedAtPerfMs: number;
      queuedAtTrustedMs: number;
      queuedAtEpochMs?: number;
      wasCalibratedAtCreation: boolean;
      wasCreatedOffline?: boolean;
      attempts: number;
      lastError?: string;
    };

export interface CaisseOfflineStatus {
  isOnline: boolean;
  pendingCount: number;
  delayedPendingCount: number;
  pendingEntryIds: string[];
  isSyncing: boolean;
  lastSyncError: string | null;
  flushNow: () => Promise<number>;
}

const SESSION_BOOT_EPOCH = Math.random().toString(36).slice(2, 8);
const DELAYED_PENDING_BANNER_MS = 1250;
const CONNECTIVITY_CACHE_TTL_MS = 8000;
const CONNECTIVITY_PROBE_TIMEOUT_MS = 1500;
const sessionPerfAnchorIds = new Set<string>();
const sessionServerCommitPerfMs = new Map<string, number>();
const calibratedFromFirestoreDocIds = new Set<string>();
let offlineQueue: PendingOfflineQueueItem[] = [];
let isFlushingOfflineQueue = false;
let flushNeedsRerun = false;
let delayedPendingTimerId: number | null = null;
let lastOfflineSyncError: string | null = null;
let offlineHooksBound = false;
let isNetworkCurrentlyOffline =
  typeof navigator !== 'undefined' && navigator.onLine === false;
let lastConfirmedReachableEpochMs = 0;
let inflightConnectivityProbe: Promise<boolean> | null = null;
const offlineStatusListeners = new Set<() => void>();

function loadOfflineQueue(): PendingOfflineQueueItem[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = safeStorageGet(CAISSE_OFFLINE_QUEUE_KEY, 'local');
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is PendingOfflineQueueItem =>
        Boolean(
          item &&
            typeof item === 'object' &&
            typeof item.id === 'string' &&
            (item.kind === 'create' ||
              item.kind === 'repayment' ||
              item.kind === 'float_offset')
        )
    );
  } catch {
    return [];
  }
}

offlineQueue = loadOfflineQueue();

function saveOfflineQueue(next: PendingOfflineQueueItem[]): void {
  offlineQueue = next;
  try {
    safeStorageSet(CAISSE_OFFLINE_QUEUE_KEY, JSON.stringify(next), 'local');
  } catch {
    // Ignore storage quota errors
  }
}

function loadCachedEntriesSnapshot(): CaisseEntry[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = safeStorageGet(CAISSE_ENTRIES_SNAPSHOT_CACHE_KEY, 'local');
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
      .map((item, idx) => coerceCaisseEntryDoc(item, asStr(item.id, `cached_${idx}`)));
  } catch {
    return [];
  }
}

function saveCachedEntriesSnapshot(entries: CaisseEntry[]): void {
  if (typeof window === 'undefined') return;
  try {
    const compact = entries.slice(0, 600).map((e) => stripClientOnlyEntryFields(e));
    const ok = safeStorageSet(CAISSE_ENTRIES_SNAPSHOT_CACHE_KEY, JSON.stringify(compact), 'local');
    if (!ok && compact.length > 150) {
      safeStorageSet(
        CAISSE_ENTRIES_SNAPSHOT_CACHE_KEY,
        JSON.stringify(compact.slice(0, 150)),
        'local'
      );
    }
  } catch {
    // Ignore local cache write errors
  }
}

function scheduleDelayedPendingBannerCheck(): void {
  if (typeof window === 'undefined' || delayedPendingTimerId !== null) return;
  delayedPendingTimerId = window.setTimeout(() => {
    delayedPendingTimerId = null;
    if (offlineQueue.length > 0) {
      notifyOfflineStatusListeners();
    }
  }, DELAYED_PENDING_BANNER_MS);
}

export function isWebConnectionAvailableSync(): boolean {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return false;
  }
  return !isNetworkCurrentlyOffline;
}

function markWebConnectivityOnline(): void {
  lastConfirmedReachableEpochMs = Date.now();
  if (isNetworkCurrentlyOffline || lastOfflineSyncError) {
    isNetworkCurrentlyOffline = false;
    lastOfflineSyncError = null;
    notifyOfflineStatusListeners();
  } else {
    isNetworkCurrentlyOffline = false;
  }
}

function markWebConnectivityOffline(errorNote: string | null = null): void {
  lastConfirmedReachableEpochMs = 0;
  const changed = !isNetworkCurrentlyOffline || lastOfflineSyncError !== errorNote;
  isNetworkCurrentlyOffline = true;
  lastOfflineSyncError = errorNote;
  if (changed) {
    notifyOfflineStatusListeners();
  }
}

export async function checkWebConnectivityFast(
  forceProbe = false,
  timeoutMs = CONNECTIVITY_PROBE_TIMEOUT_MS
): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    markWebConnectivityOffline(null);
    return false;
  }
  if (
    !forceProbe &&
    !isNetworkCurrentlyOffline &&
    lastConfirmedReachableEpochMs > 0 &&
    Date.now() - lastConfirmedReachableEpochMs < CONNECTIVITY_CACHE_TTL_MS
  ) {
    return true;
  }
  if (inflightConnectivityProbe) {
    return inflightConnectivityProbe;
  }

  inflightConnectivityProbe = (async () => {
    if (typeof window === 'undefined' || typeof fetch !== 'function') {
      const online = typeof navigator === 'undefined' ? true : navigator.onLine !== false;
      if (online) markWebConnectivityOnline();
      else markWebConnectivityOffline(null);
      return online;
    }

    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const abortTimer =
      controller !== null ? window.setTimeout(() => controller.abort(), timeoutMs) : null;

    try {
      const t0 = Date.now();
      const res = await raceWithTimeout(
        fetch(`/api/time?ping=${t0}`, {
          method: 'GET',
          cache: 'no-store',
          headers: { 'Cache-Control': 'no-cache' },
          signal: controller ? controller.signal : undefined,
        }),
        timeoutMs
      );
      if (res.ok) {
        try {
          const contentType = res.headers.get('content-type') || '';
          if (contentType.includes('application/json')) {
            const payload = (await res.json()) as { nowMs?: unknown };
            if (typeof payload?.nowMs === 'number' && Number.isFinite(payload.nowMs)) {
              const rtt = Math.max(0, Date.now() - t0);
              applyExternalServerTimeSample(payload.nowMs + Math.round(rtt / 2), 'server_api');
            }
            markWebConnectivityOnline();
            return true;
          }
          const dateHeader = res.headers.get('date');
          if (dateHeader) {
            const parsedMs = Date.parse(dateHeader);
            if (Number.isFinite(parsedMs) && parsedMs >= 1577836800000) {
              const rtt = Math.max(0, Date.now() - t0);
              applyExternalServerTimeSample(parsedMs + Math.round(rtt / 2), 'server_api');
            }
          }
        } catch {
          // Non-JSON response on static hosting falls through to Firestore probe
        }
      }
      if (res.status >= 500) {
        markWebConnectivityOffline(null);
        return false;
      }
      // Static CDN deployment fallback: probe Firestore connection doc directly with tight timeout
      await raceWithTimeout(getDocFromServer(doc(db, 'test', 'connection')), timeoutMs);
      markWebConnectivityOnline();
      return true;
    } catch {
      markWebConnectivityOffline(null);
      return false;
    } finally {
      if (abortTimer !== null && typeof window !== 'undefined') {
        window.clearTimeout(abortTimer);
      }
      inflightConnectivityProbe = null;
    }
  })();

  return inflightConnectivityProbe;
}

function getCurrentOfflineStatusSnapshot(): Omit<CaisseOfflineStatus, 'flushNow'> {
  const isOnline = isWebConnectionAvailableSync();
  const nowEpoch = Date.now();
  const delayedPendingCount = offlineQueue.filter((item) => {
    if (!isOnline || Boolean(lastOfflineSyncError)) return true;
    if (item.wasCreatedOffline || item.attempts > 0) return true;
    if (typeof item.queuedAtEpochMs !== 'number') return true;
    return nowEpoch - item.queuedAtEpochMs >= DELAYED_PENDING_BANNER_MS;
  }).length;
  return {
    isOnline,
    pendingCount: offlineQueue.length,
    delayedPendingCount,
    pendingEntryIds: offlineQueue.map((q) => q.id),
    isSyncing: isFlushingOfflineQueue,
    lastSyncError: lastOfflineSyncError,
  };
}

function notifyOfflineStatusListeners(): void {
  offlineStatusListeners.forEach((cb) => {
    try {
      cb();
    } catch {
      // Ignore
    }
  });
}

function isLikelyNetworkOfflineError(error: unknown): boolean {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return true;
  const msg =
    error instanceof Error
      ? `${error.name} ${error.message}`.toLowerCase()
      : String(error || '').toLowerCase();
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code || '').toLowerCase()
      : '';
  if (code === 'permission-denied' || code === 'invalid-argument' || msg.includes('permission_denied')) {
    return false;
  }
  return (
    code === 'unavailable' ||
    code === 'deadline-exceeded' ||
    code === 'aborted' ||
    msg.includes('offline') ||
    msg.includes('network') ||
    msg.includes('failed to fetch') ||
    msg.includes('unavailable') ||
    msg.includes('timeout') ||
    msg.includes('transport') ||
    msg.includes('connection')
  );
}

function stripClientOnlyEntryFields(entry: CaisseEntry): Record<string, unknown> {
  const clean: Record<string, unknown> = { ...entry };
  delete clean.offlinePending;
  delete clean.serverTimestampPending;
  delete clean.firestoreServerCreatedAt;
  delete clean.firestoreServerUpdatedAt;
  Object.keys(clean).forEach((k) => {
    if (clean[k] === undefined) delete clean[k];
  });
  return clean;
}

function buildFirestoreCreateDocPayload(entry: CaisseEntry): Record<string, unknown> {
  const clean = stripClientOnlyEntryFields(entry);
  clean.firestoreServerCreatedAt = serverTimestamp();
  return clean;
}

async function raceWithTimeout<T>(promise: Promise<T>, timeoutMs = 6500): Promise<T> {
  let timerId: number | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<T>((_, reject) => {
        if (typeof window !== 'undefined') {
          timerId = window.setTimeout(() => {
            reject(new Error('firestore_write_timeout'));
          }, timeoutMs);
        }
      }),
    ]);
  } finally {
    if (timerId !== undefined && typeof window !== 'undefined') {
      window.clearTimeout(timerId);
    }
  }
}

// ---------- In-memory caches + shared Firestore subscriptions ----------

let lastActiveFirestoreEntries: CaisseEntry[] = [];
let lastSkewedFirestoreEntries: CaisseEntry[] = [];
let lastFirestoreEntries: CaisseEntry[] = loadCachedEntriesSnapshot();
let entriesCache: CaisseEntry[] = mergeEntriesWithOfflineQueue(lastFirestoreEntries);
let hasEntriesHydrated = lastFirestoreEntries.length > 0 || offlineQueue.length > 0;
const entryListeners = new Set<(entries: CaisseEntry[]) => void>();
let entriesUnsub: (() => void) | null = null;
let skewedEntriesUnsub: (() => void) | null = null;
let entriesRefreshUnsub: (() => void) | null = null;

function mergeActiveAndSkewedEntries(
  activeList: CaisseEntry[],
  skewedList: CaisseEntry[]
): CaisseEntry[] {
  const byId = new Map<string, CaisseEntry>();
  for (const e of skewedList) {
    byId.set(e.id, e);
  }
  for (const e of activeList) {
    byId.set(e.id, e);
  }
  return Array.from(byId.values());
}

function mergeEntriesWithOfflineQueue(baseEntries: CaisseEntry[]): CaisseEntry[] {
  const baseById = new Map<string, CaisseEntry>();
  baseEntries.forEach((e) => {
    baseById.set(e.id, e);
  });

  const pendingOverlays: CaisseEntry[] = [];

  for (const item of offlineQueue) {
    if (item.kind === 'create') {
      if (!baseById.has(item.id)) {
        pendingOverlays.push({ ...item.payload, offlinePending: true });
      }
    } else if (item.kind === 'repayment') {
      if (!baseById.has(item.id)) {
        pendingOverlays.push({ ...item.repaymentPayload, offlinePending: true });
      }
      const existingParent = baseById.get(item.creditEntryId);
      if (existingParent) {
        const nextRemaining = clampAmount(
          Math.max(0, existingParent.creditRemainingMAD - item.amountAppliedMAD)
        );
        baseById.set(item.creditEntryId, {
          ...existingParent,
          creditRemainingMAD: nextRemaining,
          creditStatus: nextRemaining <= 0 ? 'paid' : 'partial',
          repaidDate: item.repaymentPayload.repaidDate || existingParent.repaidDate,
          repaidAmountMAD: clampAmount((existingParent.repaidAmountMAD || 0) + item.amountAppliedMAD),
          updatedAt: item.repaymentPayload.updatedAt,
        });
      }
    } else if (item.kind === 'float_offset') {
      for (const mut of item.expenseMutations) {
        const existingExp = baseById.get(mut.entryId);
        if (!existingExp) continue;
        if (mut.action === 'delete') {
          baseById.delete(mut.entryId);
        } else {
          baseById.set(mut.entryId, {
            ...existingExp,
            amountPaidMAD: mut.nextAmountPaidMAD,
            expectedAmountMAD: mut.nextExpectedAmountMAD,
            ...(mut.nextNote !== undefined ? { note: mut.nextNote } : {}),
            updatedAt: mut.updatedAt,
          });
        }
      }
      if (item.floatPayload && !baseById.has(item.floatPayload.id)) {
        pendingOverlays.push({ ...item.floatPayload, offlinePending: true });
      }
    }
  }

  return sortCaisseEntriesDesc([...pendingOverlays, ...Array.from(baseById.values())]);
}

function rebuildEntriesCacheFromBase(baseEntries: CaisseEntry[], persistSnapshot = true): void {
  lastFirestoreEntries = baseEntries;
  entriesCache = mergeEntriesWithOfflineQueue(baseEntries);
  if (persistSnapshot && baseEntries.length > 0) {
    saveCachedEntriesSnapshot(baseEntries);
  }
}

function notifyEntriesListeners() {
  entryListeners.forEach((cb) => {
    try {
      cb(entriesCache);
    } catch (err) {
      console.warn('Caisse entries listener callback error:', err);
    }
  });
}

function getCaisseActiveCutoffDate(): string {
  const d = new Date(getTrustedNowDate().getTime());
  d.setDate(d.getDate() - 90);
  return formatMoroccoCalendarDate(d);
}

function buildActiveCaisseEntriesQuery() {
  return query(
    collection(db, CAISSE_ENTRIES_COLLECTION),
    where('date', '>=', getCaisseActiveCutoffDate()),
    orderBy('date', 'desc'),
    limit(500)
  );
}

/**
 * Companion single-field query fetching any pre-2026 (e.g. 2009-*) entries
 * whose device clock was skewed while their Firestore server timestamp may be
 * in December 2026 (2026-12-*). No composite index required.
 */
function buildSkewedDateEntriesQuery() {
  return query(
    collection(db, CAISSE_ENTRIES_COLLECTION),
    where('date', '<', '2026-01-01'),
    orderBy('date', 'desc'),
    limit(500)
  );
}

export function forceCaisseResyncNow(options?: { manual?: boolean }): void {
  const manual = options?.manual ?? false;
  forceRealtimeRefresh('caisse', { manual });
  forceRealtimeRefresh('roster', { manual });
}

function coerceEntrySnapshotDocs(
  docs: Array<{ id: string; data: (opts?: { serverTimestamps?: 'estimate' | 'previous' | 'none' }) => unknown; metadata?: { hasPendingWrites?: boolean } }>,
  isFromServer: boolean
): CaisseEntry[] {
  return docs.map((d) => {
    const hasPending = Boolean(d.metadata?.hasPendingWrites);
    const coerced = coerceCaisseEntryDoc(d.data({ serverTimestamps: 'estimate' }), d.id, {
      serverTimestampPending: hasPending,
    });
    if (
      isFromServer &&
      !hasPending &&
      coerced.firestoreServerCreatedAt &&
      sessionServerCommitPerfMs.has(d.id) &&
      !calibratedFromFirestoreDocIds.has(d.id)
    ) {
      const serverCreatedMs = Date.parse(coerced.firestoreServerCreatedAt);
      const commitPerfMs = sessionServerCommitPerfMs.get(d.id)!;
      const nowPerf = typeof performance !== 'undefined' ? performance.now() : Date.now();
      const elapsedMs = Math.max(0, Math.min(30000, nowPerf - commitPerfMs));
      if (Number.isFinite(serverCreatedMs) && serverCreatedMs >= 1577836800000) {
        applyExternalServerTimeSample(serverCreatedMs + elapsedMs, 'firestore_server');
        calibratedFromFirestoreDocIds.add(d.id);
      }
    }
    return coerced;
  });
}

function ensureEntriesListener() {
  if (!entriesRefreshUnsub) {
    entriesRefreshUnsub = registerRealtimeRefreshHandler(
      'caisse_entries',
      'caisse',
      async () => {
        if (entryListeners.size === 0) return;
        if (isQuotaSoftCapReached()) return;
        ensureEntriesListener();
        try {
          const fetchQuery = async (q: ReturnType<typeof query>) => {
            try {
              const s = await getDocsFromServer(q);
              return { snap: s, fromServer: true };
            } catch {
              const s = await getDocs(q);
              return { snap: s, fromServer: !s.metadata?.fromCache };
            }
          };
          const [activeRes, skewedRes] = await Promise.allSettled([
            fetchQuery(buildActiveCaisseEntriesQuery()),
            fetchQuery(buildSkewedDateEntriesQuery()),
          ]);

          let totalDocs = 0;
          let anyFromServer = false;
          if (activeRes.status === 'fulfilled') {
            const { snap, fromServer } = activeRes.value;
            totalDocs += snap.docs.length;
            if (fromServer) anyFromServer = true;
            recordFirestoreRead(snap.docs.length, 'caisse_entries_refresh');
            if (fromServer || snap.docs.length > 0 || lastActiveFirestoreEntries.length === 0) {
              lastActiveFirestoreEntries = coerceEntrySnapshotDocs(snap.docs, fromServer);
            }
          }
          if (skewedRes.status === 'fulfilled') {
            const { snap, fromServer } = skewedRes.value;
            totalDocs += snap.docs.length;
            if (fromServer) anyFromServer = true;
            if (snap.docs.length > 0) {
              recordFirestoreRead(snap.docs.length, 'caisse_entries_skewed_refresh');
            }
            if (fromServer || snap.docs.length > 0 || lastSkewedFirestoreEntries.length === 0) {
              lastSkewedFirestoreEntries = coerceEntrySnapshotDocs(snap.docs, fromServer);
            }
          }

          if (anyFromServer) {
            markWebConnectivityOnline();
          }
          const merged = mergeActiveAndSkewedEntries(
            lastActiveFirestoreEntries,
            lastSkewedFirestoreEntries
          );
          recordRealtimeCollectionSync('caisse_entries', {
            fromServer: anyFromServer,
            docCount: totalDocs,
          });
          // Never wipe hydrated entries with a stale empty cache snapshot
          if (!anyFromServer && merged.length === 0 && lastFirestoreEntries.length > 0) {
            return;
          }
          if (activeRes.status === 'fulfilled' || skewedRes.status === 'fulfilled') {
            rebuildEntriesCacheFromBase(merged);
            hasEntriesHydrated = true;
            notifyEntriesListeners();
            void flushOfflineCaisseQueue();
          }
        } catch (err) {
          recordRealtimeCollectionSyncError('caisse_entries', err);
          console.warn('Caisse entries wake refresh warning:', err);
        }
      }
    );
  }
  if (!entriesUnsub) {
    entriesUnsub = onSnapshot(
      buildActiveCaisseEntriesQuery(),
      (snapshot) => {
        resetResilientRetry('caisse_entries');
        const isFromServer = !snapshot.metadata?.fromCache;
        if (isFromServer) {
          markWebConnectivityOnline();
          recordFirestoreRead(snapshot.docs.length, 'caisse_entries_stream', true);
        }
        recordRealtimeCollectionSync('caisse_entries', {
          fromServer: isFromServer,
          docCount: snapshot.docs.length + lastSkewedFirestoreEntries.length,
        });
        // Guard: never blank out hydrated live entries on an empty cache-only snapshot
        if (!isFromServer && snapshot.docs.length === 0 && lastFirestoreEntries.length > 0) {
          return;
        }
        lastActiveFirestoreEntries = coerceEntrySnapshotDocs(snapshot.docs, isFromServer);
        rebuildEntriesCacheFromBase(
          mergeActiveAndSkewedEntries(lastActiveFirestoreEntries, lastSkewedFirestoreEntries)
        );
        hasEntriesHydrated = true;
        notifyEntriesListeners();
        if (offlineQueue.length > 0 && isWebConnectionAvailableSync()) {
          void flushOfflineCaisseQueue();
        }
      },
      (error) => {
        recordRealtimeCollectionSyncError('caisse_entries', error);
        if (entriesUnsub) {
          try {
            entriesUnsub();
          } catch {
            // Ignore
          }
          entriesUnsub = null;
        }
        scheduleResilientRetry(
          'caisse_entries',
          () => entryListeners.size > 0,
          () => ensureEntriesListener(),
          error
        );
      }
    );
  }

  if (!skewedEntriesUnsub) {
    skewedEntriesUnsub = onSnapshot(
      buildSkewedDateEntriesQuery(),
      (snapshot) => {
        const isFromServer = !snapshot.metadata?.fromCache;
        if (isFromServer && snapshot.docs.length > 0) {
          recordFirestoreRead(snapshot.docs.length, 'caisse_entries_skewed_stream', true);
        }
        if (!isFromServer && snapshot.docs.length === 0 && lastSkewedFirestoreEntries.length > 0) {
          return;
        }
        lastSkewedFirestoreEntries = coerceEntrySnapshotDocs(snapshot.docs, isFromServer);
        rebuildEntriesCacheFromBase(
          mergeActiveAndSkewedEntries(lastActiveFirestoreEntries, lastSkewedFirestoreEntries)
        );
        hasEntriesHydrated = true;
        notifyEntriesListeners();
      },
      (error) => {
        console.warn('Skewed caisse entries listener warning:', error);
        if (skewedEntriesUnsub) {
          try {
            skewedEntriesUnsub();
          } catch {
            // Ignore
          }
          skewedEntriesUnsub = null;
        }
      }
    );
  }
}

function resolveQueuedEventTimeMs(
  item: {
    id: string;
    queuedAtPerfMs: number;
    queuedAtTrustedMs: number;
    wasCalibratedAtCreation: boolean;
  },
  freshServerNowMs: number
): number {
  if (
    sessionPerfAnchorIds.has(item.id) &&
    typeof performance !== 'undefined' &&
    Number.isFinite(item.queuedAtPerfMs)
  ) {
    const elapsedMs = Math.max(0, performance.now() - item.queuedAtPerfMs);
    return Math.round(freshServerNowMs - elapsedMs);
  }
  if (item.wasCalibratedAtCreation && Number.isFinite(item.queuedAtTrustedMs)) {
    return item.queuedAtTrustedMs;
  }
  return freshServerNowMs;
}

export async function flushOfflineCaisseQueue(forceConnectivityCheck = false): Promise<number> {
  if (isFlushingOfflineQueue) {
    if (offlineQueue.length > 0) {
      flushNeedsRerun = true;
    }
    return 0;
  }
  if (offlineQueue.length === 0) return 0;

  // Step 1: Always check internet connection BEFORE waiting on remote Firestore writes
  const isReachable = await checkWebConnectivityFast(forceConnectivityCheck);
  if (!isReachable) {
    const markedOfflineQueue = offlineQueue.map((item) => {
      if (item.kind === 'create') {
        return {
          ...item,
          wasCreatedOffline: true,
          payload: { ...item.payload, offlineCreated: true },
        };
      }
      if (item.kind === 'float_offset') {
        return {
          ...item,
          wasCreatedOffline: true,
          ...(item.floatPayload
            ? { floatPayload: { ...item.floatPayload, offlineCreated: true } }
            : {}),
        };
      }
      return {
        ...item,
        wasCreatedOffline: true,
        repaymentPayload: { ...item.repaymentPayload, offlineCreated: true },
      };
    });
    saveOfflineQueue(markedOfflineQueue);
    rebuildEntriesCacheFromBase(lastFirestoreEntries, false);
    notifyEntriesListeners();
    markWebConnectivityOffline(null);
    return 0;
  }

  isFlushingOfflineQueue = true;
  lastOfflineSyncError = null;
  notifyOfflineStatusListeners();

  let syncedCount = 0;
  let offlineToastSyncedCount = 0;
  let syncedCreditsHint = false;

  try {
    const batchItems = [...offlineQueue];
    const processedIds = new Set(batchItems.map((q) => q.id));

    const needsServerCalibration =
      !getTrustedTimeMeta().isCalibrated ||
      batchItems.some(
        (q) =>
          Boolean(q.wasCreatedOffline) ||
          q.attempts > 0 ||
          !q.wasCalibratedAtCreation ||
          (typeof q.queuedAtEpochMs === 'number' && Date.now() - q.queuedAtEpochMs > 30000)
      );

    if (needsServerCalibration) {
      const calibrated = await syncTrustedServerTime(false);
      if (!calibrated && !(await checkWebConnectivityFast(true))) {
        return 0;
      }
    }

    const freshServerNowMs = getTrustedNowMs();
    const freshTimeMeta = getTrustedTimeMeta();

    const keepUpdatedById = new Map<string, PendingOfflineQueueItem>();
    let abortedNetwork = false;

    for (let i = 0; i < batchItems.length; i += 1) {
      const item = batchItems[i];
      if (!abortedNetwork && typeof navigator !== 'undefined' && navigator.onLine === false) {
        abortedNetwork = true;
        isNetworkCurrentlyOffline = true;
        lastConfirmedReachableEpochMs = 0;
        lastOfflineSyncError = null;
      }
      if (abortedNetwork) {
        keepUpdatedById.set(item.id, item);
        continue;
      }

      const waitedOfflineOrDelayed =
        Boolean(item.wasCreatedOffline) ||
        item.attempts > 0 ||
        typeof item.queuedAtEpochMs !== 'number' ||
        Date.now() - item.queuedAtEpochMs > 8000;
      const shouldCheckExistingOnServer =
        item.attempts > 0 || !sessionPerfAnchorIds.has(item.id);

      try {
        if (item.kind === 'create') {
          const docRef = doc(db, CAISSE_ENTRIES_COLLECTION, item.id);
          if (shouldCheckExistingOnServer) {
            const existingSnap = await raceWithTimeout(getDocFromServer(docRef), 4500);
            if (existingSnap.exists()) {
              markWebConnectivityOnline();
              syncedCount += 1;
              if (waitedOfflineOrDelayed) offlineToastSyncedCount += 1;
              continue;
            }
          }

          const keepOriginalOnlineCalibratedTimes =
            !waitedOfflineOrDelayed &&
            item.wasCalibratedAtCreation &&
            !item.hasExplicitCreatedAtOverride;

          const eventMs = resolveQueuedEventTimeMs(item, freshServerNowMs);
          const reconciledIso =
            keepOriginalOnlineCalibratedTimes || item.hasExplicitCreatedAtOverride
              ? item.payload.createdAt
              : getNextMonotonicIsoForBarber(item.payload.barberId, undefined, eventMs);
          const reconciledDate =
            keepOriginalOnlineCalibratedTimes || item.hasExplicitDateOverride
              ? item.payload.date
              : getSalonBusinessDate(new Date(eventMs));

          const finalizedEntry: CaisseEntry = {
            ...item.payload,
            date: reconciledDate,
            createdAt: reconciledIso,
            updatedAt: reconciledIso,
            timeSource: freshTimeMeta.timeSource,
            serverClockOffsetMs: freshTimeMeta.serverOffsetMs,
            offlineCreated: Boolean(item.wasCreatedOffline || item.payload.offlineCreated || item.attempts > 0),
          };

          sessionServerCommitPerfMs.set(
            item.id,
            typeof performance !== 'undefined' ? performance.now() : Date.now()
          );
          await raceWithTimeout(
            setDoc(docRef, buildFirestoreCreateDocPayload(finalizedEntry)),
            5500
          );

          markWebConnectivityOnline();
          const existingServerCreated = lastFirestoreEntries.find(
            (e) => e.id === item.id
          )?.firestoreServerCreatedAt;
          const hydratedEntry: CaisseEntry = existingServerCreated
            ? { ...finalizedEntry, firestoreServerCreatedAt: existingServerCreated }
            : { ...finalizedEntry, serverTimestampPending: true };
          rebuildEntriesCacheFromBase([
            hydratedEntry,
            ...lastFirestoreEntries.filter((e) => e.id !== item.id),
          ]);
          syncedCount += 1;
          if (waitedOfflineOrDelayed) offlineToastSyncedCount += 1;
          if (finalizedEntry.creditRemainingMAD > 0) syncedCreditsHint = true;
        } else if (item.kind === 'repayment') {
          const repayRef = doc(db, CAISSE_ENTRIES_COLLECTION, item.id);
          if (shouldCheckExistingOnServer) {
            const existingSnap = await raceWithTimeout(getDocFromServer(repayRef), 4500);
            if (existingSnap.exists()) {
              markWebConnectivityOnline();
              syncedCount += 1;
              if (waitedOfflineOrDelayed) offlineToastSyncedCount += 1;
              syncedCreditsHint = true;
              continue;
            }
          }

          const keepOriginalOnlineCalibratedTimes =
            !waitedOfflineOrDelayed && item.wasCalibratedAtCreation;

          const eventMs = resolveQueuedEventTimeMs(item, freshServerNowMs);
          const reconciledIso = keepOriginalOnlineCalibratedTimes
            ? item.repaymentPayload.createdAt
            : getNextMonotonicIsoForBarber(item.repaymentPayload.barberId, undefined, eventMs);
          const reconciledDate = keepOriginalOnlineCalibratedTimes
            ? item.repaymentPayload.date
            : getSalonBusinessDate(new Date(eventMs));
          const nextRemaining = clampAmount(item.prevRemainingMAD - item.amountAppliedMAD);
          const nextStatus: CaisseCreditStatus = nextRemaining <= 0 ? 'paid' : 'partial';

          const finalizedRepayment: CaisseEntry = {
            ...item.repaymentPayload,
            date: reconciledDate,
            repaidDate: reconciledDate,
            createdAt: reconciledIso,
            updatedAt: reconciledIso,
            timeSource: freshTimeMeta.timeSource,
            serverClockOffsetMs: freshTimeMeta.serverOffsetMs,
            offlineCreated: Boolean(
              item.wasCreatedOffline || item.repaymentPayload.offlineCreated || item.attempts > 0
            ),
          };

          sessionServerCommitPerfMs.set(
            item.id,
            typeof performance !== 'undefined' ? performance.now() : Date.now()
          );
          const batch = writeBatch(db);
          batch.update(doc(db, CAISSE_ENTRIES_COLLECTION, item.creditEntryId), {
            creditRemainingMAD: nextRemaining,
            creditStatus: nextStatus,
            repaidDate: reconciledDate,
            repaidAmountMAD: clampAmount(item.prevRepaidTotalMAD + item.amountAppliedMAD),
            updatedAt: reconciledIso,
            firestoreServerUpdatedAt: serverTimestamp(),
          });
          batch.set(repayRef, buildFirestoreCreateDocPayload(finalizedRepayment));
          await raceWithTimeout(batch.commit(), 5500);

          markWebConnectivityOnline();
          const existingRepayServerCreated = lastFirestoreEntries.find(
            (e) => e.id === item.id
          )?.firestoreServerCreatedAt;
          const hydratedRepayment: CaisseEntry = existingRepayServerCreated
            ? { ...finalizedRepayment, firestoreServerCreatedAt: existingRepayServerCreated }
            : { ...finalizedRepayment, serverTimestampPending: true };
          rebuildEntriesCacheFromBase([
            hydratedRepayment,
            ...lastFirestoreEntries
              .filter((e) => e.id !== item.id)
              .map((entry) =>
                entry.id === item.creditEntryId
                  ? {
                      ...entry,
                      creditRemainingMAD: nextRemaining,
                      creditStatus: nextStatus,
                      repaidDate: reconciledDate,
                      repaidAmountMAD: clampAmount(item.prevRepaidTotalMAD + item.amountAppliedMAD),
                      updatedAt: reconciledIso,
                    }
                  : entry
              ),
          ]);
          syncedCount += 1;
          if (waitedOfflineOrDelayed) offlineToastSyncedCount += 1;
          syncedCreditsHint = true;
        } else if (item.kind === 'float_offset') {
          if (item.floatPayload && shouldCheckExistingOnServer) {
            const floatRef = doc(db, CAISSE_ENTRIES_COLLECTION, item.floatPayload.id);
            const existingFloatSnap = await raceWithTimeout(getDocFromServer(floatRef), 4500);
            if (existingFloatSnap.exists()) {
              markWebConnectivityOnline();
              syncedCount += 1;
              if (waitedOfflineOrDelayed) offlineToastSyncedCount += 1;
              continue;
            }
          }

          const keepOriginalOnlineCalibratedTimes =
            !waitedOfflineOrDelayed &&
            item.wasCalibratedAtCreation &&
            !item.hasExplicitCreatedAtOverride;

          const eventMs = resolveQueuedEventTimeMs(item, freshServerNowMs);
          let finalizedFloat: CaisseEntry | undefined = undefined;
          if (item.floatPayload) {
            const reconciledIso =
              keepOriginalOnlineCalibratedTimes || item.hasExplicitCreatedAtOverride
                ? item.floatPayload.createdAt
                : getNextMonotonicIsoForBarber(item.floatPayload.barberId, undefined, eventMs);
            const reconciledDate =
              keepOriginalOnlineCalibratedTimes || item.hasExplicitDateOverride
                ? item.floatPayload.date
                : getSalonBusinessDate(new Date(eventMs));
            finalizedFloat = {
              ...item.floatPayload,
              date: reconciledDate,
              createdAt: reconciledIso,
              updatedAt: reconciledIso,
              timeSource: freshTimeMeta.timeSource,
              serverClockOffsetMs: freshTimeMeta.serverOffsetMs,
              offlineCreated: Boolean(
                item.wasCreatedOffline || item.floatPayload.offlineCreated || item.attempts > 0
              ),
            };
          }

          const batch = writeBatch(db);
          let batchOpsCount = 0;
          const deletedIds = new Set<string>();
          const updatedMap = new Map<string, PendingExpenseOffsetMutation>();

          for (const mut of item.expenseMutations) {
            const expRef = doc(db, CAISSE_ENTRIES_COLLECTION, mut.entryId);
            const expSnap = await raceWithTimeout(getDocFromServer(expRef), 4500);
            if (!expSnap.exists()) {
              if (mut.action === 'delete') deletedIds.add(mut.entryId);
              continue;
            }
            if (mut.action === 'delete') {
              batch.delete(expRef);
              deletedIds.add(mut.entryId);
              batchOpsCount += 1;
            } else {
              const updateFields: Record<string, unknown> = {
                amountPaidMAD: mut.nextAmountPaidMAD,
                expectedAmountMAD: mut.nextExpectedAmountMAD,
                updatedAt: mut.updatedAt,
                firestoreServerUpdatedAt: serverTimestamp(),
              };
              if (mut.nextNote !== undefined) {
                updateFields.note = mut.nextNote;
              }
              batch.update(expRef, updateFields);
              updatedMap.set(mut.entryId, mut);
              batchOpsCount += 1;
            }
          }

          if (finalizedFloat) {
            sessionServerCommitPerfMs.set(
              finalizedFloat.id,
              typeof performance !== 'undefined' ? performance.now() : Date.now()
            );
            batch.set(
              doc(db, CAISSE_ENTRIES_COLLECTION, finalizedFloat.id),
              buildFirestoreCreateDocPayload(finalizedFloat)
            );
            batchOpsCount += 1;
          }

          if (batchOpsCount > 0) {
            await raceWithTimeout(batch.commit(), 5500);
          }

          markWebConnectivityOnline();
          const existingFloatServerCreated = finalizedFloat
            ? lastFirestoreEntries.find((e) => e.id === finalizedFloat!.id)?.firestoreServerCreatedAt
            : undefined;
          const nextBase = lastFirestoreEntries
            .filter(
              (entry) =>
                !deletedIds.has(entry.id) &&
                (!finalizedFloat || entry.id !== finalizedFloat.id)
            )
            .map((entry) => {
              const mut = updatedMap.get(entry.id);
              if (!mut) return entry;
              return {
                ...entry,
                amountPaidMAD: mut.nextAmountPaidMAD,
                expectedAmountMAD: mut.nextExpectedAmountMAD,
                ...(mut.nextNote !== undefined ? { note: mut.nextNote } : {}),
                updatedAt: mut.updatedAt,
              };
            });
          if (finalizedFloat) {
            nextBase.unshift(
              existingFloatServerCreated
                ? { ...finalizedFloat, firestoreServerCreatedAt: existingFloatServerCreated }
                : { ...finalizedFloat, serverTimestampPending: true }
            );
          }
          rebuildEntriesCacheFromBase(nextBase);
          syncedCount += 1;
          if (waitedOfflineOrDelayed) offlineToastSyncedCount += 1;
        }
      } catch (err) {
        if (isLikelyNetworkOfflineError(err)) {
          abortedNetwork = true;
          isNetworkCurrentlyOffline = true;
          lastConfirmedReachableEpochMs = 0;
          lastOfflineSyncError = null;
          keepUpdatedById.set(item.id, {
            ...item,
            wasCreatedOffline: true,
            attempts: item.attempts + 1,
            lastError: err instanceof Error ? err.message : String(err),
          });
        } else {
          lastOfflineSyncError = err instanceof Error ? err.message : String(err);
          keepUpdatedById.set(item.id, {
            ...item,
            attempts: item.attempts + 1,
            lastError: lastOfflineSyncError,
          });
        }
      }
    }

    // Merge carefully with current live offlineQueue so entries added during async flush are NEVER dropped
    const mergedRemaining: PendingOfflineQueueItem[] = [];
    const seenMergedIds = new Set<string>();
    for (const batchItem of batchItems) {
      const updated = keepUpdatedById.get(batchItem.id);
      if (updated && !seenMergedIds.has(updated.id)) {
        mergedRemaining.push(updated);
        seenMergedIds.add(updated.id);
      }
    }
    for (const liveItem of offlineQueue) {
      if (!processedIds.has(liveItem.id) && !seenMergedIds.has(liveItem.id)) {
        mergedRemaining.push(liveItem);
        seenMergedIds.add(liveItem.id);
        flushNeedsRerun = true;
      }
    }

    saveOfflineQueue(mergedRemaining);
    rebuildEntriesCacheFromBase(lastFirestoreEntries, false);
    notifyEntriesListeners();

    if (syncedCount > 0) {
      emitRealtimeSyncHint('caisse');
      if (syncedCreditsHint) {
        emitRealtimeSyncHint('credits');
      }
    }

    if (offlineToastSyncedCount > 0) {
      showToast(
        `تمت مزامنة ${offlineToastSyncedCount} ${offlineToastSyncedCount === 1 ? 'عملية معلقة' : 'عمليات معلقة'} مع السحابة ✓`,
        'تم حفظ جميع التواريخ والمبالغ بتوقيت الخادم الموثوق.',
        'success'
      );
    }

    return syncedCount;
  } finally {
    isFlushingOfflineQueue = false;
    notifyOfflineStatusListeners();
    if (flushNeedsRerun) {
      flushNeedsRerun = false;
      if (offlineQueue.length > 0 && isWebConnectionAvailableSync()) {
        void flushOfflineCaisseQueue();
      }
    }
  }
}

function bindOfflineCaisseHooks(): void {
  if (offlineHooksBound || typeof window === 'undefined') return;
  offlineHooksBound = true;

  const recoverConnectionAndFlush = async () => {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      markWebConnectivityOffline(null);
      return;
    }
    const ok = await checkWebConnectivityFast(true);
    if (ok) {
      forceCaisseResyncNow({ manual: false });
      if (offlineQueue.length > 0) {
        await flushOfflineCaisseQueue(false);
      }
    }
  };

  const handleOnline = () => {
    void recoverConnectionAndFlush();
  };
  const handleOffline = () => {
    markWebConnectivityOffline(null);
  };
  const handleWake = () => {
    void recoverConnectionAndFlush();
  };

  try {
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    window.addEventListener('focus', handleWake);
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') handleWake();
      });
    }
    window.setInterval(() => {
      if (isNetworkCurrentlyOffline || offlineQueue.length > 0) {
        void recoverConnectionAndFlush();
      }
    }, 8000);
    // Initial lightweight check so web-mode connectivity status is accurate before user submits
    if (offlineQueue.length > 0) {
      void recoverConnectionAndFlush();
    } else {
      void checkWebConnectivityFast(false);
    }
  } catch {
    // Ignore restricted environment hook failures
  }
}

if (typeof window !== 'undefined') {
  bindOfflineCaisseHooks();
}

export function useCaisseOfflineStatus(): CaisseOfflineStatus {
  const [status, setStatus] = useState<Omit<CaisseOfflineStatus, 'flushNow'>>(() =>
    getCurrentOfflineStatusSnapshot()
  );

  useEffect(() => {
    bindOfflineCaisseHooks();
    const syncState = () => setStatus(getCurrentOfflineStatusSnapshot());
    syncState();
    offlineStatusListeners.add(syncState);
    return () => {
      offlineStatusListeners.delete(syncState);
    };
  }, []);

  return {
    ...status,
    flushNow: () => flushOfflineCaisseQueue(true),
  };
}

export function subscribeToCaisseEntries(cb: (entries: CaisseEntry[]) => void): () => void {
  bindOfflineCaisseHooks();
  entryListeners.add(cb);
  ensureEntriesListener();
  if (hasEntriesHydrated || offlineQueue.length > 0) cb(entriesCache);
  return () => {
    entryListeners.delete(cb);
    if (entryListeners.size === 0) {
      resetResilientRetry('caisse_entries');
      if (entriesUnsub) {
        entriesUnsub();
        entriesUnsub = null;
      }
      if (skewedEntriesUnsub) {
        skewedEntriesUnsub();
        skewedEntriesUnsub = null;
      }
      if (entriesRefreshUnsub) {
        entriesRefreshUnsub();
        entriesRefreshUnsub = null;
      }
      hasEntriesHydrated = false;
    }
  };
}

export function useCaisseEntries(enabled = true): CaisseEntry[] {
  const [entries, setEntries] = useState<CaisseEntry[]>(() => (enabled ? entriesCache : []));
  useEffect(() => {
    if (!enabled) {
      setEntries([]);
      return;
    }
    return subscribeToCaisseEntries(setEntries);
  }, [enabled]);
  return entries;
}

let settingsCache: Record<string, CaisseBarberSetting> = {};
let hasSettingsHydrated = false;
const settingsListeners = new Set<(map: Record<string, CaisseBarberSetting>) => void>();
let settingsUnsub: (() => void) | null = null;
let settingsRefreshUnsub: (() => void) | null = null;

function notifySettingsListeners() {
  settingsListeners.forEach((cb) => {
    try {
      cb(settingsCache);
    } catch (err) {
      console.warn('Caisse settings listener callback error:', err);
    }
  });
}

function ensureSettingsListener() {
  if (!settingsRefreshUnsub) {
    settingsRefreshUnsub = registerRealtimeRefreshHandler(
      'caisse_settings',
      'caisse',
      async () => {
        if (settingsListeners.size === 0) return;
        ensureSettingsListener();
        try {
          const snap = await getCollectionDocsFast(CAISSE_SETTINGS_COLLECTION);
          const next: Record<string, CaisseBarberSetting> = {};
          snap.docs.forEach((d) => {
            const data = d.data() as CaisseBarberSetting;
            next[d.id] = { ...data, id: data.id || d.id };
          });
          settingsCache = next;
          hasSettingsHydrated = true;
          notifySettingsListeners();
        } catch (err) {
          console.warn('Caisse settings wake refresh warning:', err);
        }
      }
    );
  }
  if (settingsUnsub) return;

  settingsUnsub = onSnapshot(
    collection(db, CAISSE_SETTINGS_COLLECTION),
    (snapshot) => {
      resetResilientRetry('caisse_settings');
      const next: Record<string, CaisseBarberSetting> = {};
      snapshot.docs.forEach((d) => {
        const data = d.data() as CaisseBarberSetting;
        next[d.id] = { ...data, id: data.id || d.id };
      });
      settingsCache = next;
      hasSettingsHydrated = true;
      notifySettingsListeners();
    },
    (error) => {
      if (settingsUnsub) {
        try {
          settingsUnsub();
        } catch {
          // Ignore
        }
        settingsUnsub = null;
      }
      scheduleResilientRetry(
        'caisse_settings',
        () => settingsListeners.size > 0,
        () => ensureSettingsListener(),
        error
      );
    }
  );
}

export function subscribeToCaisseSettings(
  cb: (map: Record<string, CaisseBarberSetting>) => void
): () => void {
  settingsListeners.add(cb);
  ensureSettingsListener();
  if (hasSettingsHydrated) cb(settingsCache);
  return () => {
    settingsListeners.delete(cb);
    if (settingsListeners.size === 0) {
      resetResilientRetry('caisse_settings');
      if (settingsUnsub) {
        settingsUnsub();
        settingsUnsub = null;
      }
      if (settingsRefreshUnsub) {
        settingsRefreshUnsub();
        settingsRefreshUnsub = null;
      }
      hasSettingsHydrated = false;
    }
  };
}

export function useCaisseSettings(): Record<string, CaisseBarberSetting> {
  const [map, setMap] = useState<Record<string, CaisseBarberSetting>>(settingsCache);
  useEffect(() => subscribeToCaisseSettings(setMap), []);
  return map;
}

let settlementsCache: Record<string, CaisseDailySettlement> = {};
let hasSettlementsHydrated = false;
const settlementsListeners = new Set<(map: Record<string, CaisseDailySettlement>) => void>();
let settlementsUnsub: (() => void) | null = null;
let settlementsRefreshUnsub: (() => void) | null = null;

function notifySettlementsListeners() {
  settlementsListeners.forEach((cb) => {
    try {
      cb(settlementsCache);
    } catch (err) {
      console.warn('Caisse settlements listener callback error:', err);
    }
  });
}

function ensureSettlementsListener() {
  if (!settlementsRefreshUnsub) {
    settlementsRefreshUnsub = registerRealtimeRefreshHandler(
      'caisse_settlements',
      'caisse',
      async () => {
        if (settlementsListeners.size === 0) return;
        ensureSettlementsListener();
        try {
          const snap = await getCollectionDocsFast(CAISSE_SETTLEMENTS_COLLECTION);
          const isFromServer = !snap.metadata?.fromCache;
          recordRealtimeCollectionSync('caisse_settlements', {
            fromServer: isFromServer,
            docCount: snap.docs.length,
          });
          if (!isFromServer && snap.docs.length === 0 && Object.keys(settlementsCache).length > 0) {
            return;
          }
          const next: Record<string, CaisseDailySettlement> = {};
          snap.docs.forEach((d) => {
            next[d.id] = coerceCaisseSettlementDoc(d.data(), d.id);
          });
          settlementsCache = next;
          hasSettlementsHydrated = true;
          notifySettlementsListeners();
        } catch (err) {
          recordRealtimeCollectionSyncError('caisse_settlements', err);
          console.warn('Caisse settlements wake refresh warning:', err);
        }
      }
    );
  }
  if (settlementsUnsub) return;

  settlementsUnsub = onSnapshot(
    collection(db, CAISSE_SETTLEMENTS_COLLECTION),
    (snapshot) => {
      resetResilientRetry('caisse_settlements');
      const isFromServer = !snapshot.metadata?.fromCache;
      recordRealtimeCollectionSync('caisse_settlements', {
        fromServer: isFromServer,
        docCount: snapshot.docs.length,
      });
      if (!isFromServer && snapshot.docs.length === 0 && Object.keys(settlementsCache).length > 0) {
        return;
      }
      const next: Record<string, CaisseDailySettlement> = {};
      snapshot.docs.forEach((d) => {
        next[d.id] = coerceCaisseSettlementDoc(d.data(), d.id);
      });
      settlementsCache = next;
      hasSettlementsHydrated = true;
      notifySettlementsListeners();
    },
    (error) => {
      recordRealtimeCollectionSyncError('caisse_settlements', error);
      if (settlementsUnsub) {
        try {
          settlementsUnsub();
        } catch {
          // Ignore
        }
        settlementsUnsub = null;
      }
      scheduleResilientRetry(
        'caisse_settlements',
        () => settlementsListeners.size > 0,
        () => ensureSettlementsListener(),
        error
      );
    }
  );
}

export function subscribeToCaisseSettlements(
  cb: (map: Record<string, CaisseDailySettlement>) => void
): () => void {
  settlementsListeners.add(cb);
  ensureSettlementsListener();
  if (hasSettlementsHydrated) cb(settlementsCache);
  return () => {
    settlementsListeners.delete(cb);
    if (settlementsListeners.size === 0) {
      resetResilientRetry('caisse_settlements');
      if (settlementsUnsub) {
        settlementsUnsub();
        settlementsUnsub = null;
      }
      if (settlementsRefreshUnsub) {
        settlementsRefreshUnsub();
        settlementsRefreshUnsub = null;
      }
      hasSettlementsHydrated = false;
    }
  };
}

export function useCaisseSettlements(): Record<string, CaisseDailySettlement> {
  const [map, setMap] = useState<Record<string, CaisseDailySettlement>>(settlementsCache);
  useEffect(() => subscribeToCaisseSettlements(setMap), []);
  return map;
}

// ---------- Cumulative Cycle Settlements & Daily Archives ----------

let cyclesCache: CaisseCycleSettlement[] = [];
let hasCyclesHydrated = false;
const cyclesListeners = new Set<(cycles: CaisseCycleSettlement[]) => void>();
let cyclesUnsub: (() => void) | null = null;
let cyclesRefreshUnsub: (() => void) | null = null;

function notifyCyclesListeners() {
  cyclesListeners.forEach((cb) => {
    try {
      cb(cyclesCache);
    } catch (err) {
      console.warn('Caisse cycles listener callback error:', err);
    }
  });
}

function ensureCyclesListener() {
  if (!cyclesRefreshUnsub) {
    cyclesRefreshUnsub = registerRealtimeRefreshHandler(
      'caisse_cycles',
      'caisse',
      async () => {
        if (cyclesListeners.size === 0) return;
        ensureCyclesListener();
        try {
          const snap = await getCollectionDocsFast(CAISSE_CYCLES_COLLECTION);
          const isFromServer = !snap.metadata?.fromCache;
          recordRealtimeCollectionSync('caisse_cycles', {
            fromServer: isFromServer,
            docCount: snap.docs.length,
          });
          if (!isFromServer && snap.docs.length === 0 && cyclesCache.length > 0) {
            return;
          }
          cyclesCache = sortCaisseCyclesDesc(
            snap.docs.map((d) => coerceCaisseCycleDoc(d.data(), d.id))
          );
          hasCyclesHydrated = true;
          notifyCyclesListeners();
        } catch (err) {
          recordRealtimeCollectionSyncError('caisse_cycles', err);
          console.warn('Caisse cycles wake refresh warning:', err);
        }
      }
    );
  }
  if (cyclesUnsub) return;

  cyclesUnsub = onSnapshot(
    collection(db, CAISSE_CYCLES_COLLECTION),
    (snapshot) => {
      resetResilientRetry('caisse_cycles');
      const isFromServer = !snapshot.metadata?.fromCache;
      recordRealtimeCollectionSync('caisse_cycles', {
        fromServer: isFromServer,
        docCount: snapshot.docs.length,
      });
      if (!isFromServer && snapshot.docs.length === 0 && cyclesCache.length > 0) {
        return;
      }
      cyclesCache = sortCaisseCyclesDesc(
        snapshot.docs.map((d) => coerceCaisseCycleDoc(d.data(), d.id))
      );
      hasCyclesHydrated = true;
      notifyCyclesListeners();
    },
    (error) => {
      recordRealtimeCollectionSyncError('caisse_cycles', error);
      if (cyclesUnsub) {
        try {
          cyclesUnsub();
        } catch {
          // Ignore
        }
        cyclesUnsub = null;
      }
      scheduleResilientRetry(
        'caisse_cycles',
        () => cyclesListeners.size > 0,
        () => ensureCyclesListener(),
        error
      );
    }
  );
}

export function subscribeToCaisseCycles(
  cb: (cycles: CaisseCycleSettlement[]) => void
): () => void {
  cyclesListeners.add(cb);
  ensureCyclesListener();
  if (hasCyclesHydrated) cb(cyclesCache);
  return () => {
    cyclesListeners.delete(cb);
    if (cyclesListeners.size === 0) {
      resetResilientRetry('caisse_cycles');
      if (cyclesUnsub) {
        cyclesUnsub();
        cyclesUnsub = null;
      }
      if (cyclesRefreshUnsub) {
        cyclesRefreshUnsub();
        cyclesRefreshUnsub = null;
      }
      hasCyclesHydrated = false;
    }
  };
}

export function useCaisseCycles(): CaisseCycleSettlement[] {
  const [cycles, setCycles] = useState<CaisseCycleSettlement[]>(cyclesCache);
  useEffect(() => subscribeToCaisseCycles(setCycles), []);
  return cycles;
}

// ---------- Manual Shop-Wide Monthly & Annual Period Reports ----------

let periodReportsCache: CaissePeriodReport[] = [];
let hasPeriodReportsHydrated = false;
const periodReportsListeners = new Set<(reports: CaissePeriodReport[]) => void>();
let periodReportsUnsub: (() => void) | null = null;
let periodReportsRefreshUnsub: (() => void) | null = null;

function notifyPeriodReportsListeners() {
  periodReportsListeners.forEach((cb) => {
    try {
      cb(periodReportsCache);
    } catch (err) {
      console.warn('Caisse period reports listener callback error:', err);
    }
  });
}

function ensurePeriodReportsListener() {
  if (!periodReportsRefreshUnsub) {
    periodReportsRefreshUnsub = registerRealtimeRefreshHandler(
      'caisse_period_reports',
      'caisse',
      async () => {
        if (periodReportsListeners.size === 0) return;
        ensurePeriodReportsListener();
        try {
          const snap = await getCollectionDocsFast(CAISSE_PERIOD_REPORTS_COLLECTION);
          const isFromServer = !snap.metadata?.fromCache;
          recordRealtimeCollectionSync('caisse_period_reports', {
            fromServer: isFromServer,
            docCount: snap.docs.length,
          });
          if (!isFromServer && snap.docs.length === 0 && periodReportsCache.length > 0) {
            return;
          }
          periodReportsCache = sortCaissePeriodReportsDesc(
            snap.docs.map((d) => coerceCaissePeriodReportDoc(d.data(), d.id))
          );
          hasPeriodReportsHydrated = true;
          notifyPeriodReportsListeners();
        } catch (err) {
          recordRealtimeCollectionSyncError('caisse_period_reports', err);
          console.warn('Caisse period reports wake refresh warning:', err);
        }
      }
    );
  }
  if (periodReportsUnsub) return;

  periodReportsUnsub = onSnapshot(
    collection(db, CAISSE_PERIOD_REPORTS_COLLECTION),
    (snapshot) => {
      resetResilientRetry('caisse_period_reports');
      const isFromServer = !snapshot.metadata?.fromCache;
      recordRealtimeCollectionSync('caisse_period_reports', {
        fromServer: isFromServer,
        docCount: snapshot.docs.length,
      });
      if (!isFromServer && snapshot.docs.length === 0 && periodReportsCache.length > 0) {
        return;
      }
      periodReportsCache = sortCaissePeriodReportsDesc(
        snapshot.docs.map((d) => coerceCaissePeriodReportDoc(d.data(), d.id))
      );
      hasPeriodReportsHydrated = true;
      notifyPeriodReportsListeners();
    },
    (error) => {
      recordRealtimeCollectionSyncError('caisse_period_reports', error);
      if (periodReportsUnsub) {
        try {
          periodReportsUnsub();
        } catch {
          // Ignore
        }
        periodReportsUnsub = null;
      }
      scheduleResilientRetry(
        'caisse_period_reports',
        () => periodReportsListeners.size > 0,
        () => ensurePeriodReportsListener(),
        error
      );
    }
  );
}

export function subscribeToCaissePeriodReports(
  cb: (reports: CaissePeriodReport[]) => void
): () => void {
  periodReportsListeners.add(cb);
  ensurePeriodReportsListener();
  if (hasPeriodReportsHydrated) cb(periodReportsCache);
  return () => {
    periodReportsListeners.delete(cb);
    if (periodReportsListeners.size === 0) {
      resetResilientRetry('caisse_period_reports');
      if (periodReportsUnsub) {
        periodReportsUnsub();
        periodReportsUnsub = null;
      }
      if (periodReportsRefreshUnsub) {
        periodReportsRefreshUnsub();
        periodReportsRefreshUnsub = null;
      }
      hasPeriodReportsHydrated = false;
    }
  };
}

export function useCaissePeriodReports(): CaissePeriodReport[] {
  const [reports, setReports] = useState<CaissePeriodReport[]>(periodReportsCache);
  useEffect(() => subscribeToCaissePeriodReports(setReports), []);
  return reports;
}

let archivesCache: Record<string, CaisseDailyArchive> = {};
let hasArchivesHydrated = false;
const archivesListeners = new Set<(map: Record<string, CaisseDailyArchive>) => void>();
let archivesUnsub: (() => void) | null = null;
let archivesRefreshUnsub: (() => void) | null = null;

function notifyArchivesListeners() {
  archivesListeners.forEach((cb) => {
    try {
      cb(archivesCache);
    } catch (err) {
      console.warn('Caisse archives listener callback error:', err);
    }
  });
}

function ensureArchivesListener() {
  const archivesQuery = query(collection(db, CAISSE_ARCHIVES_COLLECTION), limit(60));
  if (!archivesRefreshUnsub) {
    archivesRefreshUnsub = registerRealtimeRefreshHandler(
      'caisse_archives',
      'caisse',
      async () => {
        if (archivesListeners.size === 0) return;
        if (isQuotaSoftCapReached()) return;
        ensureArchivesListener();
        try {
          const snap = await (async () => {
            try {
              return await getDocsFromServer(archivesQuery);
            } catch {
              return await getDocs(archivesQuery);
            }
          })();
          recordFirestoreRead(snap.docs.length, 'caisse_archives_refresh');
          const next: Record<string, CaisseDailyArchive> = {};
          snap.docs.forEach((d) => {
            next[d.id] = coerceCaisseArchiveDoc(d.data(), d.id);
          });
          archivesCache = next;
          hasArchivesHydrated = true;
          notifyArchivesListeners();
        } catch (err) {
          console.warn('Caisse archives wake refresh warning:', err);
        }
      }
    );
  }
  if (archivesUnsub) return;

  archivesUnsub = onSnapshot(
    archivesQuery,
    (snapshot) => {
      resetResilientRetry('caisse_archives');
      if (!snapshot.metadata?.fromCache) {
        recordFirestoreRead(snapshot.docs.length, 'caisse_archives_stream', true);
      }
      const next: Record<string, CaisseDailyArchive> = {};
      snapshot.docs.forEach((d) => {
        next[d.id] = coerceCaisseArchiveDoc(d.data(), d.id);
      });
      archivesCache = next;
      hasArchivesHydrated = true;
      notifyArchivesListeners();
    },
    (error) => {
      if (archivesUnsub) {
        try {
          archivesUnsub();
        } catch {
          // Ignore
        }
        archivesUnsub = null;
      }
      scheduleResilientRetry(
        'caisse_archives',
        () => archivesListeners.size > 0,
        () => ensureArchivesListener(),
        error
      );
    }
  );
}

export function subscribeToCaisseArchives(
  cb: (map: Record<string, CaisseDailyArchive>) => void
): () => void {
  archivesListeners.add(cb);
  ensureArchivesListener();
  if (hasArchivesHydrated) cb(archivesCache);
  return () => {
    archivesListeners.delete(cb);
    if (archivesListeners.size === 0) {
      resetResilientRetry('caisse_archives');
      if (archivesUnsub) {
        archivesUnsub();
        archivesUnsub = null;
      }
      if (archivesRefreshUnsub) {
        archivesRefreshUnsub();
        archivesRefreshUnsub = null;
      }
      hasArchivesHydrated = false;
    }
  };
}

export function useCaisseArchives(): Record<string, CaisseDailyArchive> {
  const [map, setMap] = useState<Record<string, CaisseDailyArchive>>(archivesCache);
  useEffect(() => subscribeToCaisseArchives(setMap), []);
  return map;
}

// ---------- Daily Per-Barber Master Notes & Barber Replies ----------

let dailyNotesCache: Record<string, BarberDailyNote> = {};
let hasDailyNotesHydrated = false;
const dailyNotesListeners = new Set<(map: Record<string, BarberDailyNote>) => void>();
let dailyNotesUnsub: (() => void) | null = null;
let dailyNotesRefreshUnsub: (() => void) | null = null;

function notifyDailyNotesListeners() {
  dailyNotesListeners.forEach((cb) => {
    try {
      cb(dailyNotesCache);
    } catch (err) {
      console.warn('Daily notes listener callback error:', err);
    }
  });
}

function ensureDailyNotesListener() {
  const dailyNotesQuery = query(collection(db, BARBER_DAILY_NOTES_COLLECTION), limit(120));
  if (!dailyNotesRefreshUnsub) {
    dailyNotesRefreshUnsub = registerRealtimeRefreshHandler(
      'caisse_daily_notes',
      'caisse',
      async () => {
        if (dailyNotesListeners.size === 0) return;
        if (isQuotaSoftCapReached()) return;
        ensureDailyNotesListener();
        try {
          const snap = await (async () => {
            try {
              return await getDocsFromServer(dailyNotesQuery);
            } catch {
              return await getDocs(dailyNotesQuery);
            }
          })();
          recordFirestoreRead(snap.docs.length, 'daily_notes_refresh');
          const next: Record<string, BarberDailyNote> = {};
          snap.docs.forEach((d) => {
            next[d.id] = coerceDailyNoteDoc(d.data(), d.id);
          });
          dailyNotesCache = next;
          hasDailyNotesHydrated = true;
          notifyDailyNotesListeners();
        } catch (err) {
          console.warn('Barber daily notes wake refresh warning:', err);
        }
      }
    );
  }
  if (dailyNotesUnsub) return;

  dailyNotesUnsub = onSnapshot(
    dailyNotesQuery,
    (snapshot) => {
      resetResilientRetry('caisse_daily_notes');
      if (!snapshot.metadata?.fromCache) {
        recordFirestoreRead(snapshot.docs.length, 'daily_notes_stream', true);
      }
      const next: Record<string, BarberDailyNote> = {};
      snapshot.docs.forEach((d) => {
        next[d.id] = coerceDailyNoteDoc(d.data(), d.id);
      });
      dailyNotesCache = next;
      hasDailyNotesHydrated = true;
      notifyDailyNotesListeners();
    },
    (error) => {
      if (dailyNotesUnsub) {
        try {
          dailyNotesUnsub();
        } catch {
          // Ignore
        }
        dailyNotesUnsub = null;
      }
      scheduleResilientRetry(
        'caisse_daily_notes',
        () => dailyNotesListeners.size > 0,
        () => ensureDailyNotesListener(),
        error
      );
    }
  );
}

export function subscribeToBarberDailyNotes(
  cb: (map: Record<string, BarberDailyNote>) => void
): () => void {
  dailyNotesListeners.add(cb);
  ensureDailyNotesListener();
  if (hasDailyNotesHydrated) cb(dailyNotesCache);
  return () => {
    dailyNotesListeners.delete(cb);
    if (dailyNotesListeners.size === 0) {
      resetResilientRetry('caisse_daily_notes');
      if (dailyNotesUnsub) {
        dailyNotesUnsub();
        dailyNotesUnsub = null;
      }
      if (dailyNotesRefreshUnsub) {
        dailyNotesRefreshUnsub();
        dailyNotesRefreshUnsub = null;
      }
      hasDailyNotesHydrated = false;
    }
  };
}

export function useBarberDailyNotes(): Record<string, BarberDailyNote> {
  const [map, setMap] = useState<Record<string, BarberDailyNote>>(dailyNotesCache);
  useEffect(() => subscribeToBarberDailyNotes(setMap), []);
  return map;
}

export async function saveMasterDailyBarberNote(params: {
  barberId: CaisseBarberId;
  barberName: string;
  date: string;
  masterNote: string;
  masterUpdatedBy: string;
  existingNote?: BarberDailyNote;
}): Promise<BarberDailyNote> {
  const cleanDate = String(params.date || getSalonBusinessDate()).slice(0, 20);
  const id = `${params.barberId}_${cleanDate}`;
  const nowIso = getTrustedNowIso().slice(0, 64);

  const payload: BarberDailyNote = {
    id,
    barberId: params.barberId,
    barberName: (params.existingNote?.barberName || params.barberName || params.barberId)
      .trim()
      .slice(0, 100),
    date: cleanDate,
    masterNote: params.masterNote.trim().slice(0, 600),
    masterUpdatedBy: String(params.masterUpdatedBy || 'Hassan ait boumlik').trim().slice(0, 100),
    masterUpdatedAt: nowIso,
    createdAt: params.existingNote?.createdAt || nowIso,
    updatedAt: nowIso,
  };

  if (params.existingNote?.barberReply !== undefined) {
    payload.barberReply = params.existingNote.barberReply;
  }
  if (params.existingNote?.barberRepliedBy) {
    payload.barberRepliedBy = params.existingNote.barberRepliedBy;
  }
  if (params.existingNote?.barberRepliedAt) {
    payload.barberRepliedAt = params.existingNote.barberRepliedAt;
  }

  const path = `${BARBER_DAILY_NOTES_COLLECTION}/${id}`;
  try {
    await setDoc(doc(db, BARBER_DAILY_NOTES_COLLECTION, id), payload);
    dailyNotesCache = { ...dailyNotesCache, [id]: payload };
    notifyDailyNotesListeners();
    emitRealtimeSyncHint('caisse');
    return payload;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveBarberDailyNoteReply(params: {
  barberId: CaisseBarberId;
  barberName: string;
  date: string;
  barberReply: string;
  barberRepliedBy: string;
  existingNote?: BarberDailyNote;
}): Promise<BarberDailyNote> {
  const cleanDate = String(params.date || getSalonBusinessDate()).slice(0, 20);
  const id = `${params.barberId}_${cleanDate}`;
  const nowIso = getTrustedNowIso().slice(0, 64);

  const payload: BarberDailyNote = {
    id,
    barberId: params.barberId,
    barberName: (params.existingNote?.barberName || params.barberName || params.barberId)
      .trim()
      .slice(0, 100),
    date: cleanDate,
    masterNote: params.existingNote?.masterNote ?? '',
    masterUpdatedBy: params.existingNote?.masterUpdatedBy || 'Hassan ait boumlik',
    masterUpdatedAt: params.existingNote?.masterUpdatedAt || nowIso,
    barberReply: params.barberReply.trim().slice(0, 600),
    barberRepliedBy: String(params.barberRepliedBy || params.barberName).trim().slice(0, 100),
    barberRepliedAt: nowIso,
    createdAt: params.existingNote?.createdAt || nowIso,
    updatedAt: nowIso,
  };

  const path = `${BARBER_DAILY_NOTES_COLLECTION}/${id}`;
  try {
    await setDoc(doc(db, BARBER_DAILY_NOTES_COLLECTION, id), payload);
    dailyNotesCache = { ...dailyNotesCache, [id]: payload };
    notifyDailyNotesListeners();
    emitRealtimeSyncHint('caisse');
    return payload;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

// ---------- Sanitized Firestore Write Operations ----------

export interface CreateCaisseEntryInput {
  barberId: CaisseBarberId;
  barberName?: string;
  type: CaisseEntryType;
  adjustmentDirection?: 'credit' | 'debit';
  date: string;
  serviceIds?: string[];
  serviceNames?: string[];
  expectedAmountMAD: number;
  amountPaidMAD: number;
  creditAmountMAD?: number;
  creditRemainingMAD?: number;
  creditStatus?: CaisseCreditStatus;
  clientName?: string;
  clientPhone?: string;
  expectedRepaymentDate?: string;
  repaidDate?: string;
  repaidAmountMAD?: number;
  parentCreditEntryId?: string;
  sourceBookingId?: string;
  sourceTicketNumber?: string;
  note?: string;
  paymentMethod?: PaymentMethod;
  /** Optional loyalty redemption info encoded safely inside `note` so firestore.rules stay untouched. */
  loyaltyPointsRedeemed?: number;
  loyaltyDiscountMAD?: number;
  loyaltyRewardLabel?: string;
  createdByRole: StaffRole;
  createdByName: string;
  createdAtOverride?: string;
}

export function queueCaisseEntryInstant(input: CreateCaisseEntryInput): CaisseEntry {
  const effectiveBarberId: CaisseBarberId = isFloatEntryType(input.type)
    ? 'hassan'
    : input.barberId;

  const connectionAvailable = isWebConnectionAvailableSync();
  const timeMeta = getTrustedTimeMeta();
  if (connectionAvailable && !timeMeta.isCalibrated) {
    // Non-blocking warm-up so submit never waits on network latency
    void syncTrustedServerTime(false);
  }

  const trustedNowMs = getTrustedNowMs();
  const deviceOrigin = getCurrentDeviceOrigin();
  const deviceClockISO = new Date().toISOString().slice(0, 64);

  const hasExplicitCreatedAtOverride = Boolean(
    input.createdAtOverride && input.createdAtOverride.trim()
  );
  const currentTrustedBizDate = getSalonBusinessDate(new Date(trustedNowMs));
  const rawInputDate = String(input.date || '').trim().slice(0, 20);
  const hasExplicitHistoricalDate = Boolean(
    rawInputDate && rawInputDate !== currentTrustedBizDate && hasExplicitCreatedAtOverride
  );

  const nowIso = hasExplicitCreatedAtOverride
    ? input.createdAtOverride!.trim().slice(0, 64)
    : getNextMonotonicIsoForBarber(effectiveBarberId, undefined, trustedNowMs);

  const rand = Math.random().toString(36).slice(2, 7);
  const id = sanitizeId(`ce_${trustedNowMs}_${SESSION_BOOT_EPOCH}_${rand}`, 'ce');
  const meta = getCaisseBarberMeta(effectiveBarberId);

  const expected = clampAmount(input.expectedAmountMAD);
  const paid = clampAmount(input.amountPaidMAD);
  const creditTotal =
    input.creditAmountMAD !== undefined
      ? clampAmount(input.creditAmountMAD)
      : input.type === 'income' && expected > paid
      ? clampAmount(expected - paid)
      : 0;
  const creditRemaining =
    input.creditRemainingMAD !== undefined
      ? clampAmount(input.creditRemainingMAD)
      : creditTotal;
  const creditStatus: CaisseCreditStatus =
    input.creditStatus ||
    (creditTotal > 0 ? (creditRemaining <= 0 ? 'paid' : paid > 0 ? 'partial' : 'open') : 'none');

  const payload: CaisseEntry = {
    id,
    barberId: effectiveBarberId,
    barberName: (isFloatEntryType(input.type) ? meta.name : input.barberName || meta.name)
      .trim()
      .slice(0, 100),
    type: input.type,
    date: rawInputDate || currentTrustedBizDate,
    expectedAmountMAD: expected,
    amountPaidMAD: paid,
    creditAmountMAD: creditTotal,
    creditRemainingMAD: creditRemaining,
    creditStatus,
    createdByRole: input.createdByRole,
    createdByName: String(input.createdByName || meta.name).trim().slice(0, 100),
    createdAt: nowIso,
    updatedAt: nowIso,
    deviceKind: deviceOrigin.deviceKind,
    deviceId: deviceOrigin.deviceId,
    deviceLabel: deviceOrigin.deviceLabel,
    devicePlatform: deviceOrigin.devicePlatform,
    deviceBrowser: deviceOrigin.deviceBrowser,
    timeSource: timeMeta.timeSource,
    serverClockOffsetMs: timeMeta.serverOffsetMs,
    deviceClockISO,
    offlineCreated: !connectionAvailable,
  };

  if (input.type === 'barber_adjustment') {
    payload.adjustmentDirection = input.adjustmentDirection === 'debit' ? 'debit' : 'credit';
  }

  if (Array.isArray(input.serviceIds) && input.serviceIds.length > 0) {
    payload.serviceIds = input.serviceIds.slice(0, 20).map((s) => String(s).slice(0, 64));
  }
  if (Array.isArray(input.serviceNames) && input.serviceNames.length > 0) {
    payload.serviceNames = input.serviceNames.slice(0, 20).map((s) => String(s).slice(0, 100));
  }
  if (input.clientName && input.clientName.trim()) {
    payload.clientName = input.clientName.trim().slice(0, 120);
  }
  if (input.clientPhone && input.clientPhone.trim()) {
    payload.clientPhone = input.clientPhone.trim().slice(0, 40);
  }
  if (input.expectedRepaymentDate && input.expectedRepaymentDate.trim()) {
    payload.expectedRepaymentDate = input.expectedRepaymentDate.trim().slice(0, 20);
  }
  if (input.repaidDate && input.repaidDate.trim()) {
    payload.repaidDate = input.repaidDate.trim().slice(0, 20);
  }
  if (typeof input.repaidAmountMAD === 'number' && Number.isFinite(input.repaidAmountMAD)) {
    payload.repaidAmountMAD = clampAmount(input.repaidAmountMAD);
  }
  if (input.parentCreditEntryId && input.parentCreditEntryId.trim()) {
    payload.parentCreditEntryId = input.parentCreditEntryId.trim().slice(0, 128);
  }
  if (input.sourceBookingId && input.sourceBookingId.trim()) {
    payload.sourceBookingId = input.sourceBookingId.trim().slice(0, 128);
  }
  if (input.sourceTicketNumber && input.sourceTicketNumber.trim()) {
    payload.sourceTicketNumber = input.sourceTicketNumber.trim().slice(0, 32);
  }
  const hasLoyaltyRedemption =
    (Number(input.loyaltyPointsRedeemed) || 0) > 0 || (Number(input.loyaltyDiscountMAD) || 0) > 0;
  const resolvedNote = hasLoyaltyRedemption
    ? appendLoyaltyTagToNote(input.note, {
        pointsRedeemed: Math.max(0, Math.round(Number(input.loyaltyPointsRedeemed) || 0)),
        discountMAD: Math.max(0, Math.round((Number(input.loyaltyDiscountMAD) || 0) * 100) / 100),
        rewardLabel: input.loyaltyRewardLabel,
      })
    : input.note && input.note.trim()
    ? input.note.trim().slice(0, 400)
    : '';
  if (resolvedNote) {
    payload.note = resolvedNote;
  }
  if (
    input.type === 'income' ||
    input.type === 'credit_repayment' ||
    input.type === 'client_deposit'
  ) {
    if (input.paymentMethod === 'online_bank') {
      payload.paymentMethod = 'online_bank';
    } else if (input.paymentMethod === 'cash') {
      payload.paymentMethod = 'cash';
    }
  }

  const perfNow = typeof performance !== 'undefined' ? performance.now() : trustedNowMs;
  const queuedAtEpochMs = Date.now();
  sessionPerfAnchorIds.add(id);

  const queuedEntry: CaisseEntry = {
    ...payload,
    offlineCreated: !connectionAvailable,
    offlinePending: true,
    ...(hasLoyaltyRedemption
      ? {
          loyaltyPointsRedeemed: Math.max(0, Math.round(Number(input.loyaltyPointsRedeemed) || 0)),
          loyaltyDiscountMAD: Math.max(0, Math.round((Number(input.loyaltyDiscountMAD) || 0) * 100) / 100),
          loyaltyRewardLabel: input.loyaltyRewardLabel,
        }
      : {}),
  };

  const nextQueue: PendingOfflineQueueItem[] = [
    ...offlineQueue.filter((q) => q.id !== id),
    {
      kind: 'create',
      id,
      payload: { ...payload, offlineCreated: !connectionAvailable },
      hasExplicitDateOverride: hasExplicitHistoricalDate || Boolean(hasExplicitCreatedAtOverride),
      hasExplicitCreatedAtOverride,
      queuedAtPerfMs: perfNow,
      queuedAtTrustedMs: trustedNowMs,
      queuedAtEpochMs,
      wasCalibratedAtCreation: timeMeta.isCalibrated,
      wasCreatedOffline: !connectionAvailable,
      attempts: 0,
    },
  ];

  // Instant local commit: update persistent local cache, live ledger cache, and UI listeners immediately
  saveOfflineQueue(nextQueue);
  rebuildEntriesCacheFromBase(lastFirestoreEntries, false);
  hasEntriesHydrated = true;
  notifyEntriesListeners();
  notifyOfflineStatusListeners();

  // Only attempt remote sync after checking connectivity; offline entries stay safely in local cache until online
  if (connectionAvailable) {
    scheduleDelayedPendingBannerCheck();
    void flushOfflineCaisseQueue(false);
  }

  return queuedEntry;
}

export async function addCaisseEntry(input: CreateCaisseEntryInput): Promise<CaisseEntry> {
  return queueCaisseEntryInstant(input);
}

export interface UpdateCaisseEntryPatch {
  barberId?: CaisseBarberId;
  barberName?: string;
  type?: CaisseEntryType;
  adjustmentDirection?: 'credit' | 'debit';
  date?: string;
  serviceIds?: string[];
  serviceNames?: string[];
  expectedAmountMAD?: number;
  amountPaidMAD?: number;
  creditAmountMAD?: number;
  creditRemainingMAD?: number;
  creditStatus?: CaisseCreditStatus;
  clientName?: string;
  clientPhone?: string;
  expectedRepaymentDate?: string;
  repaidDate?: string;
  repaidAmountMAD?: number;
  note?: string;
  paymentMethod?: PaymentMethod;
}

export async function updateCaisseEntry(
  entryId: string,
  patch: UpdateCaisseEntryPatch
): Promise<void> {
  const path = `${CAISSE_ENTRIES_COLLECTION}/${entryId}`;
  try {
    const updatePayload: Record<string, unknown> = {
      updatedAt: new Date(getTrustedNowMs()).toISOString().slice(0, 64),
      firestoreServerUpdatedAt: serverTimestamp(),
    };

    const existingEntry = entriesCache.find((e) => e.id === entryId);
    const resolvedPatchType = patch.type ?? existingEntry?.type;
    const isFloatType = isFloatEntryType(resolvedPatchType);
    const forcedBarberId = isFloatType ? 'hassan' : patch.barberId;

    if (forcedBarberId !== undefined) {
      updatePayload.barberId = forcedBarberId;
      updatePayload.barberName = (
        isFloatType
          ? getCaisseBarberMeta('hassan').name
          : patch.barberName || getCaisseBarberMeta(forcedBarberId).name
      )
        .trim()
        .slice(0, 100);
    } else if (patch.barberName !== undefined) {
      updatePayload.barberName = patch.barberName.trim().slice(0, 100);
    }

    if (patch.type !== undefined) updatePayload.type = patch.type;
    if (patch.type !== undefined && patch.type !== 'barber_adjustment') {
      updatePayload.adjustmentDirection = deleteField();
    } else if (patch.adjustmentDirection !== undefined) {
      updatePayload.adjustmentDirection = patch.adjustmentDirection === 'debit' ? 'debit' : 'credit';
    }
    if (patch.date !== undefined) updatePayload.date = String(patch.date).slice(0, 20);
    if (patch.serviceIds !== undefined) {
      updatePayload.serviceIds = patch.serviceIds.slice(0, 20).map((s) => String(s).slice(0, 64));
    }
    if (patch.serviceNames !== undefined) {
      updatePayload.serviceNames = patch.serviceNames
        .slice(0, 20)
        .map((s) => String(s).slice(0, 100));
    }
    if (patch.expectedAmountMAD !== undefined) {
      updatePayload.expectedAmountMAD = clampAmount(patch.expectedAmountMAD);
    }
    if (patch.amountPaidMAD !== undefined) {
      updatePayload.amountPaidMAD = clampAmount(patch.amountPaidMAD);
    }
    if (patch.creditAmountMAD !== undefined) {
      updatePayload.creditAmountMAD = clampAmount(patch.creditAmountMAD);
    }
    if (patch.creditRemainingMAD !== undefined) {
      updatePayload.creditRemainingMAD = clampAmount(patch.creditRemainingMAD);
    }
    if (patch.creditStatus !== undefined) {
      updatePayload.creditStatus = patch.creditStatus;
    }
    if (patch.clientName !== undefined) {
      updatePayload.clientName = patch.clientName.trim()
        ? patch.clientName.trim().slice(0, 120)
        : deleteField();
    }
    if (patch.clientPhone !== undefined) {
      updatePayload.clientPhone = patch.clientPhone.trim()
        ? patch.clientPhone.trim().slice(0, 40)
        : deleteField();
    }
    if (patch.expectedRepaymentDate !== undefined) {
      updatePayload.expectedRepaymentDate = patch.expectedRepaymentDate.trim()
        ? patch.expectedRepaymentDate.trim().slice(0, 20)
        : deleteField();
    }
    if (patch.repaidDate !== undefined) {
      updatePayload.repaidDate = patch.repaidDate.trim()
        ? patch.repaidDate.trim().slice(0, 20)
        : deleteField();
    }
    if (patch.repaidAmountMAD !== undefined) {
      updatePayload.repaidAmountMAD = clampAmount(patch.repaidAmountMAD);
    }
    if (patch.note !== undefined) {
      updatePayload.note = patch.note.trim() ? patch.note.trim().slice(0, 400) : deleteField();
    }
    if (patch.paymentMethod !== undefined) {
      if (
        resolvedPatchType === 'income' ||
        resolvedPatchType === 'credit_repayment' ||
        resolvedPatchType === 'client_deposit'
      ) {
        updatePayload.paymentMethod =
          patch.paymentMethod === 'online_bank' ? 'online_bank' : 'cash';
      } else {
        updatePayload.paymentMethod = deleteField();
      }
    }

    await updateDoc(doc(db, CAISSE_ENTRIES_COLLECTION, entryId), updatePayload);
    rebuildEntriesCacheFromBase(
      lastFirestoreEntries.map((item) => {
        if (item.id !== entryId) return item;
        const merged: CaisseEntry = {
          ...item,
          updatedAt: String(updatePayload.updatedAt),
        };
        if (forcedBarberId !== undefined) {
          merged.barberId = forcedBarberId;
          merged.barberName = String(updatePayload.barberName || item.barberName);
        } else if (patch.barberName !== undefined) {
          merged.barberName = String(updatePayload.barberName || item.barberName);
        }
        if (patch.type !== undefined) merged.type = patch.type;
        if (patch.type !== undefined && patch.type !== 'barber_adjustment') {
          merged.adjustmentDirection = undefined;
        } else if (patch.adjustmentDirection !== undefined) {
          merged.adjustmentDirection = patch.adjustmentDirection === 'debit' ? 'debit' : 'credit';
        }
        if (patch.date !== undefined) merged.date = String(updatePayload.date);
        if (patch.serviceIds !== undefined) merged.serviceIds = updatePayload.serviceIds as string[];
        if (patch.serviceNames !== undefined) merged.serviceNames = updatePayload.serviceNames as string[];
        if (patch.expectedAmountMAD !== undefined) merged.expectedAmountMAD = Number(updatePayload.expectedAmountMAD);
        if (patch.amountPaidMAD !== undefined) merged.amountPaidMAD = Number(updatePayload.amountPaidMAD);
        if (patch.creditAmountMAD !== undefined) merged.creditAmountMAD = Number(updatePayload.creditAmountMAD);
        if (patch.creditRemainingMAD !== undefined) merged.creditRemainingMAD = Number(updatePayload.creditRemainingMAD);
        if (patch.creditStatus !== undefined) merged.creditStatus = patch.creditStatus;
        if (patch.clientName !== undefined) {
          merged.clientName = patch.clientName.trim() ? patch.clientName.trim().slice(0, 120) : undefined;
        }
        if (patch.clientPhone !== undefined) {
          merged.clientPhone = patch.clientPhone.trim() ? patch.clientPhone.trim().slice(0, 40) : undefined;
        }
        if (patch.expectedRepaymentDate !== undefined) {
          merged.expectedRepaymentDate = patch.expectedRepaymentDate.trim() ? patch.expectedRepaymentDate.trim().slice(0, 20) : undefined;
        }
        if (patch.repaidDate !== undefined) {
          merged.repaidDate = patch.repaidDate.trim() ? patch.repaidDate.trim().slice(0, 20) : undefined;
        }
        if (patch.repaidAmountMAD !== undefined) merged.repaidAmountMAD = Number(updatePayload.repaidAmountMAD);
        if (patch.note !== undefined) {
          merged.note = patch.note.trim() ? patch.note.trim().slice(0, 400) : undefined;
        }
        if (patch.paymentMethod !== undefined) {
          merged.paymentMethod =
            resolvedPatchType === 'income' ||
            resolvedPatchType === 'credit_repayment' ||
            resolvedPatchType === 'client_deposit'
              ? patch.paymentMethod === 'online_bank'
                ? 'online_bank'
                : 'cash'
              : undefined;
        }
        return merged;
      })
    );
    notifyEntriesListeners();
    emitRealtimeSyncHint('caisse');
    emitRealtimeSyncHint('credits');
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteCaisseEntry(entryId: string): Promise<void> {
  const path = `${CAISSE_ENTRIES_COLLECTION}/${entryId}`;
  // If queued locally and not yet synced, remove directly from offline queue cleanly
  const queuedMatch = offlineQueue.find(
    (q) => q.id === entryId || (q.kind === 'float_offset' && q.floatPayload?.id === entryId)
  );
  if (queuedMatch) {
    const nextQueue = offlineQueue
      .map((q) => {
        if (q.kind === 'float_offset' && q.floatPayload?.id === entryId) {
          if (q.expenseMutations.length > 0) {
            const { floatPayload: _removed, ...rest } = q;
            return rest as PendingOfflineQueueItem;
          }
          return null;
        }
        return q.id === entryId ? null : q;
      })
      .filter((q): q is PendingOfflineQueueItem => q !== null);
    saveOfflineQueue(nextQueue);
    rebuildEntriesCacheFromBase(lastFirestoreEntries.filter((item) => item.id !== entryId));
    notifyEntriesListeners();
    notifyOfflineStatusListeners();
    return;
  }
  try {
    await deleteDoc(doc(db, CAISSE_ENTRIES_COLLECTION, entryId));
    rebuildEntriesCacheFromBase(lastFirestoreEntries.filter((item) => item.id !== entryId));
    notifyEntriesListeners();
    emitRealtimeSyncHint('caisse');
    emitRealtimeSyncHint('credits');
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

/**
 * Records repayment of an existing barber/shop credit atomically via writeBatch:
 * 1) Updates remaining credit & status on the original credit document (never altering original day cash).
 * 2) Adds a new `credit_repayment` entry on `repaidDate` so cash enters THAT repayment day's Caisse!
 */
export function queueCaisseCreditRepaymentInstant(params: {
  creditEntry: CaisseEntry;
  amountRepaidMAD: number;
  repaidDate: string;
  actorRole: StaffRole;
  actorName: string;
  note?: string;
  paymentMethod?: PaymentMethod;
}): CaisseEntry {
  const { creditEntry, amountRepaidMAD, repaidDate, actorRole, actorName, note, paymentMethod } = params;
  const applied = Math.min(
    clampAmount(creditEntry.creditRemainingMAD),
    clampAmount(amountRepaidMAD)
  );
  if (applied <= 0) {
    throw new Error('المبلغ المؤدى يجب أن يكون أكبر من 0 درهم.');
  }

  const connectionAvailable = isWebConnectionAvailableSync();
  const timeMeta = getTrustedTimeMeta();
  if (connectionAvailable && !timeMeta.isCalibrated) {
    void syncTrustedServerTime(false);
  }

  const trustedNowMs = getTrustedNowMs();
  const deviceOrigin = getCurrentDeviceOrigin();
  const deviceClockISO = new Date().toISOString().slice(0, 64);

  const nowIso = getNextMonotonicIsoForBarber(creditEntry.barberId, undefined, trustedNowMs);
  const prevRepaidTotal = clampAmount(creditEntry.repaidAmountMAD || 0);
  const repaidDateClean = String(repaidDate || getSalonBusinessDate(new Date(trustedNowMs))).slice(0, 20);

  const serviceDesc =
    creditEntry.serviceNames && creditEntry.serviceNames.length > 0
      ? creditEntry.serviceNames.join(' + ')
      : 'سداد دين خدمة';

  const repaymentId = sanitizeId(
    `ce_${trustedNowMs}_${SESSION_BOOT_EPOCH}_${Math.random().toString(36).slice(2, 7)}`,
    'ce'
  );
  const meta = getCaisseBarberMeta(creditEntry.barberId);
  const resolvedPaymentMethod: PaymentMethod | undefined =
    paymentMethod === 'online_bank'
      ? 'online_bank'
      : paymentMethod === 'cash'
      ? 'cash'
      : undefined;
  const repaymentPayload: CaisseEntry = {
    id: repaymentId,
    barberId: creditEntry.barberId,
    barberName: (creditEntry.barberName || meta.name).trim().slice(0, 100),
    type: 'credit_repayment',
    date: repaidDateClean,
    expectedAmountMAD: applied,
    amountPaidMAD: applied,
    creditAmountMAD: 0,
    creditRemainingMAD: 0,
    creditStatus: 'none',
    parentCreditEntryId: creditEntry.id,
    repaidDate: repaidDateClean,
    repaidAmountMAD: applied,
    note: (
      note?.trim() ||
      `أداء كريدي (${creditEntry.clientName || 'زبون'}) • ${serviceDesc} • أصل الدين يوم ${creditEntry.date}${
        resolvedPaymentMethod === 'online_bank' ? ' · أونلاين / الكونط' : ''
      }`
    ).slice(0, 400),
    ...(resolvedPaymentMethod ? { paymentMethod: resolvedPaymentMethod } : {}),
    createdByRole: actorRole,
    createdByName: String(actorName || meta.name).trim().slice(0, 100),
    createdAt: nowIso,
    updatedAt: nowIso,
    deviceKind: deviceOrigin.deviceKind,
    deviceId: deviceOrigin.deviceId,
    deviceLabel: deviceOrigin.deviceLabel,
    devicePlatform: deviceOrigin.devicePlatform,
    deviceBrowser: deviceOrigin.deviceBrowser,
    timeSource: timeMeta.timeSource,
    serverClockOffsetMs: timeMeta.serverOffsetMs,
    deviceClockISO,
    offlineCreated: !connectionAvailable,
  };

  if (creditEntry.serviceIds && creditEntry.serviceIds.length > 0) {
    repaymentPayload.serviceIds = creditEntry.serviceIds.slice(0, 20);
  }
  if (creditEntry.serviceNames && creditEntry.serviceNames.length > 0) {
    repaymentPayload.serviceNames = creditEntry.serviceNames.slice(0, 20);
  }
  if (creditEntry.clientName && creditEntry.clientName.trim()) {
    repaymentPayload.clientName = creditEntry.clientName.trim().slice(0, 120);
  }
  if (creditEntry.clientPhone && creditEntry.clientPhone.trim()) {
    repaymentPayload.clientPhone = creditEntry.clientPhone.trim().slice(0, 40);
  }

  const perfNow = typeof performance !== 'undefined' ? performance.now() : trustedNowMs;
  const queuedAtEpochMs = Date.now();
  sessionPerfAnchorIds.add(repaymentId);

  const queuedItem: PendingOfflineQueueItem = {
    kind: 'repayment',
    id: repaymentId,
    creditEntryId: creditEntry.id,
    prevRemainingMAD: clampAmount(creditEntry.creditRemainingMAD),
    prevRepaidTotalMAD: prevRepaidTotal,
    amountAppliedMAD: applied,
    repaymentPayload: { ...repaymentPayload, offlineCreated: !connectionAvailable },
    queuedAtPerfMs: perfNow,
    queuedAtTrustedMs: trustedNowMs,
    queuedAtEpochMs,
    wasCalibratedAtCreation: timeMeta.isCalibrated,
    wasCreatedOffline: !connectionAvailable,
    attempts: 0,
  };

  saveOfflineQueue([...offlineQueue.filter((q) => q.id !== repaymentId), queuedItem]);
  rebuildEntriesCacheFromBase(lastFirestoreEntries, false);
  hasEntriesHydrated = true;
  notifyEntriesListeners();
  notifyOfflineStatusListeners();

  if (connectionAvailable) {
    scheduleDelayedPendingBannerCheck();
    void flushOfflineCaisseQueue(false);
  }

  return { ...repaymentPayload, offlineCreated: !connectionAvailable, offlinePending: true };
}

export async function recordCaisseCreditRepayment(params: {
  creditEntry: CaisseEntry;
  amountRepaidMAD: number;
  repaidDate: string;
  actorRole: StaffRole;
  actorName: string;
  note?: string;
  paymentMethod?: PaymentMethod;
}): Promise<CaisseEntry> {
  return queueCaisseCreditRepaymentInstant(params);
}

/**
 * Adds Hassan's change float ("الصرف") while offsetting any open withdrawal ("شحال هز") first.
 * E.g. open withdrawal = 5 MAD, added float = 50 MAD -> settles 5 MAD withdrawal to 0 MAD
 * and adds 45 MAD as remaining change float atomically (offline-first + instant local cache).
 */
export function queueHassanFloatWithExpenseOffsetInstant(params: {
  addedAmountMAD: number;
  date: string;
  openExpenseEntries: CaisseEntry[];
  actorRole: StaffRole;
  actorName: string;
  note?: string;
}): {
  addedAmountMAD: number;
  offsetAppliedMAD: number;
  remainingFloatMAD: number;
  floatEntry: CaisseEntry | null;
  offlineCreated: boolean;
} {
  const added = Math.max(0, Math.round(Number(params.addedAmountMAD) || 0));
  if (added <= 0) {
    throw new Error('مبلغ الصرف يجب أن يكون أكبر من 0 درهم.');
  }

  const connectionAvailable = isWebConnectionAvailableSync();
  const timeMeta = getTrustedTimeMeta();
  if (connectionAvailable && !timeMeta.isCalibrated) {
    void syncTrustedServerTime(false);
  }

  const trustedNowMs = getTrustedNowMs();
  const deviceOrigin = getCurrentDeviceOrigin();
  const deviceClockISO = new Date().toISOString().slice(0, 64);
  const currentTrustedBizDate = getSalonBusinessDate(new Date(trustedNowMs));
  const rawInputDate = String(params.date || '').trim().slice(0, 20) || currentTrustedBizDate;
  const nowIso = getNextMonotonicIsoForBarber('hassan', undefined, trustedNowMs);
  const meta = getCaisseBarberMeta('hassan');

  const sortedExpenses = [...params.openExpenseEntries]
    .filter((e) => e.type === 'expense' && clampAmount(e.amountPaidMAD) > 0)
    .sort((a, b) => asIsoString(a.createdAt, '').localeCompare(asIsoString(b.createdAt, '')));

  let remainingToOffset = added;
  let offsetAppliedMAD = 0;
  let updatedQueue: PendingOfflineQueueItem[] = [...offlineQueue];
  const expenseMutations: PendingExpenseOffsetMutation[] = [];

  for (const exp of sortedExpenses) {
    if (remainingToOffset <= 0) break;
    const expAmt = clampAmount(exp.amountPaidMAD);
    if (expAmt <= 0) continue;

    const deduct = Math.min(remainingToOffset, expAmt);
    const nextAmt = clampAmount(expAmt - deduct);
    remainingToOffset -= deduct;
    offsetAppliedMAD += deduct;

    const pendingCreateIdx = updatedQueue.findIndex(
      (q) => q.kind === 'create' && q.id === exp.id
    );
    if (pendingCreateIdx >= 0) {
      const existingQ = updatedQueue[pendingCreateIdx];
      if (existingQ.kind === 'create') {
        if (nextAmt <= 0) {
          updatedQueue.splice(pendingCreateIdx, 1);
        } else {
          const updatedNote = (
            existingQ.payload.note?.trim()
              ? `${existingQ.payload.note.trim()} · خُصم ${deduct} MAD من الصرف`
              : `هزيت الفلوس من لاكيس · خُصم ${deduct} MAD من الصرف`
          ).slice(0, 400);
          updatedQueue[pendingCreateIdx] = {
            ...existingQ,
            payload: {
              ...existingQ.payload,
              amountPaidMAD: nextAmt,
              expectedAmountMAD: nextAmt,
              note: updatedNote,
              updatedAt: nowIso,
            },
          };
        }
      }
      continue;
    }

    const nextNote =
      nextAmt > 0
        ? (
            exp.note?.trim()
              ? `${exp.note.trim()} · خُصم ${deduct} MAD من الصرف`
              : `هزيت الفلوس من لاكيس · خُصم ${deduct} MAD من الصرف`
          ).slice(0, 400)
        : undefined;

    expenseMutations.push({
      entryId: exp.id,
      action: nextAmt <= 0 ? 'delete' : 'update',
      nextAmountPaidMAD: nextAmt,
      nextExpectedAmountMAD: nextAmt,
      ...(nextNote ? { nextNote } : {}),
      updatedAt: nowIso,
    });
  }

  const remainingFloatMAD = Math.max(0, added - offsetAppliedMAD);
  let floatPayload: CaisseEntry | undefined = undefined;
  let floatEntryResult: CaisseEntry | null = null;

  if (remainingFloatMAD > 0) {
    const floatId = sanitizeId(
      `ce_${trustedNowMs}_${SESSION_BOOT_EPOCH}_${Math.random().toString(36).slice(2, 7)}`,
      'ce'
    );
    const userNote = params.note?.trim() || '';
    const noteText =
      offsetAppliedMAD > 0
        ? userNote
          ? `${userNote} (تمت تصفية ${offsetAppliedMAD} MAD من شحال هز والباقي ${remainingFloatMAD} MAD)`.slice(0, 400)
          : `إضافة فلوس الصرف للمجر (حسن) · تمت تصفية ${offsetAppliedMAD} MAD من شحال هز والباقي ${remainingFloatMAD} MAD`.slice(0, 400)
        : (userNote || 'إضافة فلوس الصرف للمجر (حسن)').slice(0, 400);

    floatPayload = {
      id: floatId,
      barberId: 'hassan',
      barberName: meta.name.trim().slice(0, 100),
      type: 'float_adjustment',
      date: rawInputDate,
      expectedAmountMAD: remainingFloatMAD,
      amountPaidMAD: remainingFloatMAD,
      creditAmountMAD: 0,
      creditRemainingMAD: 0,
      creditStatus: 'none',
      note: noteText,
      createdByRole: params.actorRole,
      createdByName: String(params.actorName || meta.name).trim().slice(0, 100),
      createdAt: nowIso,
      updatedAt: nowIso,
      deviceKind: deviceOrigin.deviceKind,
      deviceId: deviceOrigin.deviceId,
      deviceLabel: deviceOrigin.deviceLabel,
      devicePlatform: deviceOrigin.devicePlatform,
      deviceBrowser: deviceOrigin.deviceBrowser,
      timeSource: timeMeta.timeSource,
      serverClockOffsetMs: timeMeta.serverOffsetMs,
      deviceClockISO,
      offlineCreated: !connectionAvailable,
    };

    floatEntryResult = {
      ...floatPayload,
      offlineCreated: !connectionAvailable,
      offlinePending: true,
    };
  }

  if (expenseMutations.length > 0 || floatPayload) {
    const perfNow = typeof performance !== 'undefined' ? performance.now() : trustedNowMs;
    const queuedAtEpochMs = Date.now();
    const opId = floatPayload
      ? floatPayload.id
      : sanitizeId(
          `ce_fo_${trustedNowMs}_${SESSION_BOOT_EPOCH}_${Math.random().toString(36).slice(2, 7)}`,
          'ce'
        );
    sessionPerfAnchorIds.add(opId);

    updatedQueue = [
      ...updatedQueue.filter((q) => q.id !== opId),
      {
        kind: 'float_offset',
        id: opId,
        expenseMutations,
        ...(floatPayload ? { floatPayload } : {}),
        hasExplicitDateOverride: false,
        hasExplicitCreatedAtOverride: false,
        queuedAtPerfMs: perfNow,
        queuedAtTrustedMs: trustedNowMs,
        queuedAtEpochMs,
        wasCalibratedAtCreation: timeMeta.isCalibrated,
        wasCreatedOffline: !connectionAvailable,
        attempts: 0,
      },
    ];
  }

  saveOfflineQueue(updatedQueue);
  rebuildEntriesCacheFromBase(lastFirestoreEntries, false);
  hasEntriesHydrated = true;
  notifyEntriesListeners();
  notifyOfflineStatusListeners();

  if (connectionAvailable && updatedQueue.length > 0) {
    scheduleDelayedPendingBannerCheck();
    void flushOfflineCaisseQueue(false);
  }

  return {
    addedAmountMAD: added,
    offsetAppliedMAD,
    remainingFloatMAD,
    floatEntry: floatEntryResult,
    offlineCreated: !connectionAvailable,
  };
}

function sanitizePeriodOverrides(
  overrides: CommissionPeriodOverride[] | undefined
): CommissionPeriodOverride[] {
  return (Array.isArray(overrides) ? overrides : [])
    .slice(0, 24)
    .map((o, idx) => {
      const clean: CommissionPeriodOverride = {
        id: sanitizeId(o.id || `cpo_${idx + 1}`, 'cpo'),
        scope: o.scope === 'month' ? 'month' : 'date_range',
        commissionPercent: Math.max(0, Math.min(100, Math.round(Number(o.commissionPercent) || 50))),
      };
      if (o.label && o.label.trim()) clean.label = o.label.trim().slice(0, 80);
      if (clean.scope === 'month' && o.month) clean.month = String(o.month).slice(0, 7);
      if (clean.scope === 'date_range') {
        if (o.startDate) clean.startDate = String(o.startDate).slice(0, 10);
        if (o.endDate || o.startDate) {
          clean.endDate = String(o.endDate || o.startDate).slice(0, 10);
        }
      }
      return clean;
    })
    .filter((o) => (o.scope === 'month' ? Boolean(o.month) : Boolean(o.startDate)));
}

export async function updateBarberCommissionPercent(
  barberId: CaisseBarberId,
  commissionPercent: number,
  updatedBy: string,
  periodOverrides?: CommissionPeriodOverride[]
): Promise<CaisseBarberSetting> {
  const pct = Math.max(0, Math.min(100, Math.round(commissionPercent)));
  const cleanOverrides = sanitizePeriodOverrides(
    periodOverrides !== undefined ? periodOverrides : settingsCache[barberId]?.periodOverrides
  );
  const setting: CaisseBarberSetting = {
    id: barberId,
    barberId,
    commissionPercent: pct,
    updatedBy: String(updatedBy || 'Hassan ait boumlik').trim().slice(0, 100),
    updatedAt: new Date(getTrustedNowMs()).toISOString().slice(0, 64),
  };
  if (cleanOverrides.length > 0) {
    setting.periodOverrides = cleanOverrides;
  }
  const path = `${CAISSE_SETTINGS_COLLECTION}/${barberId}`;
  try {
    await setDoc(doc(db, CAISSE_SETTINGS_COLLECTION, barberId), setting);
    settingsCache = { ...settingsCache, [barberId]: setting };
    notifySettingsListeners();
    emitRealtimeSyncHint('caisse');
    return setting;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveDailySettlement(params: {
  barberId: CaisseBarberId;
  barberName: string;
  date: string;
  collected: boolean;
  collectedAmountMAD: number;
  barberShareMAD: number;
  shopShareMAD: number;
  floatMAD: number;
  expensesMAD: number;
  carryOverOwedMAD: number;
  resetCount: number;
  intakeClosed?: boolean;
  grossIntakeClosedMAD?: number;
  onlineBankIncomeMAD?: number;
  cashIncomeMAD?: number;
  settlementMode?: 'daily_intake' | 'daily_share';
  note?: string;
  confirmedBy: string;
  confirmedAtOverride?: string;
  appendOnly?: boolean;
}): Promise<CaisseDailySettlement> {
  const id = params.appendOnly
    ? sanitizeId(
        `${params.barberId}_${params.date}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
        'cs'
      )
    : sanitizeId(`${params.barberId}_${params.date}`, 'cs');
  const nowIso = new Date(getTrustedNowMs()).toISOString().slice(0, 64);
  const confirmedAtIso =
    params.confirmedAtOverride && params.confirmedAtOverride > nowIso
      ? params.confirmedAtOverride.slice(0, 64)
      : nowIso;
  const payload: CaisseDailySettlement = {
    id,
    barberId: params.barberId,
    barberName: String(params.barberName).trim().slice(0, 100),
    date: String(params.date).slice(0, 20),
    collected: Boolean(params.collected),
    collectedAmountMAD: clampAmount(params.collectedAmountMAD),
    barberShareMAD: clampAmount(params.barberShareMAD),
    shopShareMAD: clampAmount(params.shopShareMAD),
    floatMAD: clampAmount(params.floatMAD),
    expensesMAD: clampAmount(params.expensesMAD),
    carryOverOwedMAD: clampAmount(params.carryOverOwedMAD),
    resetCount: Math.max(0, Math.min(1000, Math.round(params.resetCount))),
    confirmedBy: String(params.confirmedBy || 'Hassan ait boumlik').trim().slice(0, 100),
    confirmedAt: confirmedAtIso,
    updatedAt: confirmedAtIso,
  };
  if (params.intakeClosed !== undefined) {
    payload.intakeClosed = Boolean(params.intakeClosed);
  }
  if (params.grossIntakeClosedMAD !== undefined) {
    payload.grossIntakeClosedMAD = clampAmount(params.grossIntakeClosedMAD);
  }
  if (params.onlineBankIncomeMAD !== undefined) {
    payload.onlineBankIncomeMAD = clampAmount(params.onlineBankIncomeMAD);
  }
  if (params.cashIncomeMAD !== undefined) {
    payload.cashIncomeMAD = clampAmount(params.cashIncomeMAD);
  }
  if (params.settlementMode) {
    payload.settlementMode = params.settlementMode;
  }
  if (params.note && params.note.trim()) {
    payload.note = params.note.trim().slice(0, 400);
  }
  const path = `${CAISSE_SETTLEMENTS_COLLECTION}/${id}`;
  try {
    await setDoc(doc(db, CAISSE_SETTLEMENTS_COLLECTION, id), {
      ...payload,
      firestoreServerCreatedAt: serverTimestamp(),
    });
    settlementsCache = { ...settlementsCache, [id]: payload };
    notifySettlementsListeners();
    emitRealtimeSyncHint('caisse');
    return payload;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function findBarberDaySettlement(
  barberId: CaisseBarberId,
  date: string,
  settlementsMap?: Record<string, CaisseDailySettlement>,
  rosterMembers?: RosterMemberAccount[]
): CaisseDailySettlement | undefined {
  if (!settlementsMap) return undefined;
  let best: CaisseDailySettlement | undefined;
  let bestIso = '';
  let bestReset = -1;
  Object.values(settlementsMap).forEach((s) => {
    if (!s || getAuthoritativeSettlementDate(s) !== date) return;
    if (!matchesCaisseBarber(s.barberId, s.barberName, barberId, rosterMembers)) return;
    const candidateIso = getAuthoritativeSettlementServerIso(s);
    const candidateReset = Number(s.resetCount) || 0;
    if (
      !best ||
      candidateIso > bestIso ||
      (candidateIso === bestIso && candidateReset > bestReset)
    ) {
      best = s;
      bestIso = candidateIso;
      bestReset = candidateReset;
    }
  });
  return best;
}

export interface BarberLastDailyCloseInfo {
  closedIso: string | null;
  closedDate: string | null;
  settlement: CaisseDailySettlement | null;
}

/**
 * Canonical daily-cycle anchor ("آخر تصفية حساب يومي"):
 * Finds the most recent `intakeClosed` settlement timestamp across ALL dates
 * for a given barber so the open daily cycle does NOT reset automatically on any clock hour
 * (midnight, 03:00, etc.) and ONLY resets when "تصفية الحساب اليومي" is explicitly executed.
 */
export function getBarberLastDailyCloseInfo(
  barberId: CaisseBarberId,
  settlementsMap?: Record<string, CaisseDailySettlement>,
  rosterMembers?: RosterMemberAccount[]
): BarberLastDailyCloseInfo {
  if (!settlementsMap) {
    return { closedIso: null, closedDate: null, settlement: null };
  }
  let bestSettlement: CaisseDailySettlement | null = null;
  let bestIso = '';
  Object.values(settlementsMap).forEach((s) => {
    if (!s || !s.intakeClosed) return;
    if (!matchesCaisseBarber(s.barberId, s.barberName, barberId, rosterMembers)) return;
    const authDate = getAuthoritativeSettlementDate(s);
    const candidateIso =
      getAuthoritativeSettlementServerIso(s) ||
      (authDate ? `${authDate}T23:59:59.999Z` : '');
    if (candidateIso && (!bestIso || candidateIso > bestIso)) {
      bestIso = candidateIso;
      bestSettlement = s;
    }
  });
  return {
    closedIso: bestIso || null,
    closedDate: bestSettlement
      ? getAuthoritativeSettlementDate(bestSettlement as CaisseDailySettlement) || null
      : null,
    settlement: bestSettlement,
  };
}

/**
 * Closes the active daily cycle for a barber ("تصفية الحساب اليومي"),
 * advancing their `intakeClosed` anchor timestamp past all currently open entries
 * so the daily drawer & daily figures reset cleanly to 0 across all accounts/devices,
 * while leaving cumulative/monthly balances (`cycleBalance`) untouched.
 */
export async function closeBarberDayIntake(params: {
  barberId: CaisseBarberId;
  barberName: string;
  date: string;
  dayStats: BarberDayStats;
  carryOverOwedMAD: number;
  confirmedBy: string;
  existingSettlement?: CaisseDailySettlement;
  maxEntryCreatedAt?: string;
  note?: string;
}): Promise<CaisseDailySettlement> {
  return saveDailySettlement({
    barberId: params.barberId,
    barberName: params.barberName,
    date: params.date,
    collected: Boolean(params.existingSettlement?.collected),
    collectedAmountMAD: params.existingSettlement?.collectedAmountMAD ?? 0,
    barberShareMAD: Math.max(0, params.dayStats.barberNetShareMAD),
    shopShareMAD: Math.max(0, params.dayStats.shopShareMAD),
    floatMAD: Math.max(0, params.dayStats.floatMAD),
    expensesMAD: Math.max(0, params.dayStats.expensesMAD),
    carryOverOwedMAD: Math.max(0, params.carryOverOwedMAD),
    resetCount: (params.existingSettlement?.resetCount ?? 0) + 1,
    intakeClosed: true,
    grossIntakeClosedMAD: Math.max(0, params.dayStats.incomeMAD),
    onlineBankIncomeMAD: Math.max(0, params.dayStats.onlineBankIncomeMAD),
    cashIncomeMAD: Math.max(0, params.dayStats.cashIncomeMAD),
    settlementMode: 'daily_intake',
    note:
      params.note?.trim() ||
      (params.dayStats.onlineBankIncomeMAD > 0
        ? `تصفية الحساب اليومي (${params.dayStats.incomeMAD} MAD — كاش: ${params.dayStats.cashIncomeMAD} · داز للبنك: ${params.dayStats.onlineBankIncomeMAD})`
        : `تصفية الحساب اليومي (${params.dayStats.incomeMAD} MAD)`),
    confirmedBy: params.confirmedBy,
    confirmedAtOverride: params.maxEntryCreatedAt,
    appendOnly: true,
  });
}

/**
 * Atomically closes all unclosed open-daily entries for all barbers through now
 * (regardless of how many calendar days elapsed since the previous daily settlement),
 * resetting the physical drawer ("الحساب في المجر") cleanly to 0 MAD while preserving
 * all monthly / cumulative cycle balances.
 */
export async function closeAllBarbersDailyIntakeThrough(params: {
  barbers: CaisseBarberInfo[];
  throughDate: string;
  entries: CaisseEntry[];
  settingsMap: Record<string, CaisseBarberSetting>;
  settlementsMap: Record<string, CaisseDailySettlement>;
  cycles: CaisseCycleSettlement[];
  rosterMembers?: RosterMemberAccount[];
  manualCredits?: ClientCreditRecord[];
  confirmedBy: string;
}): Promise<number> {
  const {
    barbers,
    throughDate,
    entries,
    settingsMap,
    settlementsMap,
    cycles,
    rosterMembers,
    manualCredits,
    confirmedBy,
  } = params;

  const nowIso = getTrustedNowIso();
  const payloads: CaisseDailySettlement[] = [];

  for (const barber of barbers) {
    const openDaily = computeBarberOpenDailyStats({
      barberId: barber.id,
      entries,
      settingsMap,
      settlementsMap,
      cycles,
      rosterMembers,
      referenceDate: throughDate,
    });

    if (openDaily.openEntries.length === 0) {
      continue;
    }

    const bCycle = computeBarberCycleBalance(
      barber.id,
      entries,
      settingsMap,
      cycles,
      throughDate,
      manualCredits,
      rosterMembers
    );

    const existingSettle = findBarberDaySettlement(
      barber.id,
      throughDate,
      settlementsMap,
      rosterMembers
    );

    let maxCreatedAt = nowIso;
    if (openDaily.lastDailyCloseIso && openDaily.lastDailyCloseIso >= maxCreatedAt) {
      const nextMs = Date.parse(openDaily.lastDailyCloseIso);
      if (Number.isFinite(nextMs)) {
        maxCreatedAt = new Date(nextMs + 1).toISOString().slice(0, 64);
      }
    }
    for (const pe of openDaily.openEntries) {
      const peIso = getAuthoritativeCaisseEntryIso(pe);
      if (peIso && peIso > maxCreatedAt) {
        maxCreatedAt = peIso.slice(0, 64);
      }
    }

    // Append-only auditable settlement record (never overwrites prior daily settlements)
    const id = sanitizeId(
      `${barber.id}_${throughDate}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      'cs'
    );

    payloads.push({
      id,
      barberId: barber.id,
      barberName: String(barber.name).trim().slice(0, 100),
      date: String(throughDate).slice(0, 20),
      collected: Boolean(existingSettle?.collected),
      collectedAmountMAD: clampAmount(existingSettle?.collectedAmountMAD ?? 0),
      barberShareMAD: clampAmount(Math.max(0, openDaily.barberNetShareMAD)),
      shopShareMAD: clampAmount(Math.max(0, openDaily.shopShareMAD)),
      floatMAD: clampAmount(Math.max(0, openDaily.floatMAD)),
      expensesMAD: clampAmount(Math.max(0, openDaily.expensesMAD)),
      carryOverOwedMAD: clampAmount(Math.max(0, bCycle.barberNetOwedMAD)),
      resetCount: Math.max(0, Math.min(1000, (existingSettle?.resetCount ?? 0) + 1)),
      intakeClosed: true,
      grossIntakeClosedMAD: clampAmount(Math.max(0, openDaily.incomeMAD)),
      onlineBankIncomeMAD: clampAmount(Math.max(0, openDaily.onlineBankIncomeMAD)),
      cashIncomeMAD: clampAmount(Math.max(0, openDaily.cashIncomeMAD)),
      settlementMode: 'daily_intake',
      note:
        openDaily.onlineBankIncomeMAD > 0
          ? `تصفية الحساب اليومي (${openDaily.incomeMAD} MAD — كاش: ${openDaily.cashIncomeMAD} · داز للبنك: ${openDaily.onlineBankIncomeMAD})`
          : `تصفية الحساب اليومي (${openDaily.incomeMAD} MAD)`,
      confirmedBy: String(confirmedBy || 'Hassan ait boumlik').trim().slice(0, 100),
      confirmedAt: maxCreatedAt,
      updatedAt: maxCreatedAt,
    });
  }

  if (payloads.length === 0) return 0;

  try {
    for (let i = 0; i < payloads.length; i += 400) {
      const chunk = payloads.slice(i, i + 400);
      const batch = writeBatch(db);
      for (const p of chunk) {
        batch.set(doc(db, CAISSE_SETTLEMENTS_COLLECTION, p.id), {
          ...p,
          firestoreServerCreatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
    }
    const nextCache = { ...settlementsCache };
    for (const p of payloads) {
      nextCache[p.id] = p;
    }
    settlementsCache = nextCache;
    notifySettlementsListeners();
    emitRealtimeSyncHint('caisse');
    return payloads.length;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, CAISSE_SETTLEMENTS_COLLECTION);
  }
}

// ---------- Pure Accounting & Period Rollup Selectors ----------

export function getEffectiveCommissionPercent(
  barberId: CaisseBarberId,
  settingsMap: Record<string, CaisseBarberSetting>
): number {
  const found = settingsMap[barberId];
  if (found && typeof found.commissionPercent === 'number' && Number.isFinite(found.commissionPercent)) {
    return Math.max(0, Math.min(100, found.commissionPercent));
  }
  return 50;
}

export function getEffectiveCommissionPercentForDate(
  barberId: CaisseBarberId,
  dateStr: string,
  settingsMap: Record<string, CaisseBarberSetting>
): number {
  const found = settingsMap[barberId];
  const overrides = found?.periodOverrides || [];
  if (overrides.length > 0 && dateStr) {
    for (let i = overrides.length - 1; i >= 0; i -= 1) {
      const ov = overrides[i];
      if (ov.scope === 'date_range' && ov.startDate) {
        const end = ov.endDate || ov.startDate;
        if (dateStr >= ov.startDate && dateStr <= end) {
          return Math.max(0, Math.min(100, ov.commissionPercent));
        }
      }
    }
    for (let i = overrides.length - 1; i >= 0; i -= 1) {
      const ov = overrides[i];
      if (ov.scope === 'month' && ov.month && dateStr.startsWith(ov.month)) {
        return Math.max(0, Math.min(100, ov.commissionPercent));
      }
    }
  }
  return getEffectiveCommissionPercent(barberId, settingsMap);
}

export interface BarberDayStats {
  barberId: CaisseBarberId;
  date: string;
  incomeMAD: number;
  directIncomeMAD: number;
  repaymentIncomeMAD: number;
  onlineBankIncomeMAD: number;
  cashIncomeMAD: number;
  clientDepositMAD: number;
  cashClientDepositMAD: number;
  onlineBankClientDepositMAD: number;
  creditsIssuedMAD: number;
  grossExpensesMAD: number;
  balanceReturnMAD: number;
  expensesMAD: number;
  floatInMAD: number;
  floatOutMAD: number;
  floatMAD: number;
  barberAdjustmentMAD: number;
  commissionPercent: number;
  extraPercentAbove50: number;
  barberGrossShareMAD: number;
  barberNetShareMAD: number;
  shopShareMAD: number;
  drawerCashMAD: number;
  entryCount: number;
}

export function computeBarberDayStats(
  barberId: CaisseBarberId,
  date: string,
  entries: CaisseEntry[],
  commissionPercent: number,
  rosterMembers?: RosterMemberAccount[]
): BarberDayStats {
  const dayEntries = entries.filter(
    (e) =>
      (getAuthoritativeCaisseEntryDate(e) === date ||
        (date.startsWith('2009') && !hasReliableServerTimestamp(e) && e.date === date)) &&
      matchesCaisseFinancialBarber(e, barberId, rosterMembers)
  );

  let directIncomeMAD = 0;
  let repaymentIncomeMAD = 0;
  let onlineBankIncomeMAD = 0;
  let clientDepositMAD = 0;
  let cashClientDepositMAD = 0;
  let onlineBankClientDepositMAD = 0;
  let creditsIssuedMAD = 0;
  let expensesMAD = 0;
  let balanceReturnMAD = 0;
  let floatInMAD = 0;
  let floatOutMAD = 0;
  let barberAdjustmentMAD = 0;

  for (const e of dayEntries) {
    if (e.type === 'income') {
      const paid = Number(e.amountPaidMAD) || 0;
      directIncomeMAD += paid;
      if (e.paymentMethod === 'online_bank') onlineBankIncomeMAD += paid;
      creditsIssuedMAD += Number(e.creditAmountMAD) || 0;
    } else if (e.type === 'credit_repayment') {
      const paid = Number(e.amountPaidMAD) || 0;
      repaymentIncomeMAD += paid;
      if (e.paymentMethod === 'online_bank') onlineBankIncomeMAD += paid;
    } else if (e.type === 'client_deposit') {
      const dep = Number(e.amountPaidMAD) || 0;
      clientDepositMAD += dep;
      if (e.paymentMethod === 'online_bank') onlineBankClientDepositMAD += dep;
      else cashClientDepositMAD += dep;
    } else if (e.type === 'expense') {
      expensesMAD += Number(e.amountPaidMAD) || 0;
    } else if (e.type === 'barber_balance_return') {
      balanceReturnMAD += Number(e.amountPaidMAD) || 0;
    } else if (e.type === 'float_adjustment') {
      floatInMAD += Number(e.amountPaidMAD) || 0;
    } else if (e.type === 'float_return') {
      floatOutMAD += Number(e.amountPaidMAD) || 0;
    } else if (e.type === 'barber_adjustment') {
      const adjAmt = Number(e.amountPaidMAD) || 0;
      barberAdjustmentMAD += e.adjustmentDirection === 'debit' ? -adjAmt : adjAmt;
    }
  }

  const floatMAD = Math.round(floatInMAD - floatOutMAD);
  const incomeMAD = clampAmount(directIncomeMAD + repaymentIncomeMAD);
  const cleanOnlineBankIncomeMAD = clampAmount(onlineBankIncomeMAD);
  const cashIncomeMAD = Math.max(0, clampAmount(incomeMAD - cleanOnlineBankIncomeMAD));
  const cleanClientDepositMAD = clampAmount(clientDepositMAD);
  const cleanCashClientDepositMAD = clampAmount(cashClientDepositMAD);
  const cleanOnlineBankClientDepositMAD = clampAmount(onlineBankClientDepositMAD);
  const pct = Math.max(0, Math.min(100, commissionPercent));
  const barberGrossShareMAD = Math.round(incomeMAD * (pct / 100));
  const shopShareMAD = Math.max(0, Math.round(incomeMAD - barberGrossShareMAD));
  const roundedAdj = Math.round(barberAdjustmentMAD);
  const grossExpensesMAD = clampAmount(expensesMAD);
  const roundedBalanceReturnMAD = clampAmount(balanceReturnMAD);
  const netExpensesMAD = Math.max(0, Math.round(expensesMAD - balanceReturnMAD));
  const barberNetShareMAD =
    barberId === 'hassan'
      ? Math.round(barberGrossShareMAD + floatMAD - expensesMAD + balanceReturnMAD + roundedAdj)
      : Math.round(barberGrossShareMAD - expensesMAD + balanceReturnMAD + roundedAdj);
  const drawerCashMAD = Math.round(
    incomeMAD -
      cleanOnlineBankIncomeMAD +
      cleanCashClientDepositMAD +
      floatMAD -
      expensesMAD +
      balanceReturnMAD
  );

  return {
    barberId,
    date,
    incomeMAD,
    directIncomeMAD: clampAmount(directIncomeMAD),
    repaymentIncomeMAD: clampAmount(repaymentIncomeMAD),
    onlineBankIncomeMAD: cleanOnlineBankIncomeMAD,
    cashIncomeMAD,
    clientDepositMAD: cleanClientDepositMAD,
    cashClientDepositMAD: cleanCashClientDepositMAD,
    onlineBankClientDepositMAD: cleanOnlineBankClientDepositMAD,
    creditsIssuedMAD: clampAmount(creditsIssuedMAD),
    grossExpensesMAD,
    balanceReturnMAD: roundedBalanceReturnMAD,
    expensesMAD: netExpensesMAD,
    floatInMAD: clampAmount(floatInMAD),
    floatOutMAD: clampAmount(floatOutMAD),
    floatMAD,
    barberAdjustmentMAD: roundedAdj,
    commissionPercent: pct,
    extraPercentAbove50: Math.max(0, pct - 50),
    barberGrossShareMAD,
    barberNetShareMAD,
    shopShareMAD,
    drawerCashMAD,
    entryCount: dayEntries.length,
  };
}

export interface CarryOverDayItem {
  date: string;
  barberNetShareMAD: number;
  collectedAmountMAD: number;
  owedMAD: number;
}

export interface BarberCarryOverSummary {
  barberId: CaisseBarberId;
  month: string;
  carryOverOwedMAD: number;
  unsettledDays: CarryOverDayItem[];
  isMonthEndWarning: boolean;
  daysUntilMonthEnd: number;
}

function getDaysInMonth(yearMonth: string): number {
  const [yStr, mStr] = yearMonth.split('-');
  const y = Number(yStr) || new Date().getFullYear();
  const m = Number(mStr) || new Date().getMonth() + 1;
  return new Date(y, m, 0).getDate();
}

export function computeBarberCarryOverOwed(
  barberId: CaisseBarberId,
  referenceDate: string,
  entries: CaisseEntry[],
  settingsMap: Record<string, CaisseBarberSetting>,
  settlementsMap: Record<string, CaisseDailySettlement>,
  rosterMembers?: RosterMemberAccount[]
): BarberCarryOverSummary {
  const safeRefDate = asDateString(referenceDate, getSalonBusinessDate());
  const month = safeRefDate.slice(0, 7);

  const dateSet = new Set<string>();
  entries.forEach((e) => {
    const ed = getAuthoritativeCaisseEntryDate(e);
    if (
      matchesCaisseFinancialBarber(e, barberId, rosterMembers) &&
      ed.startsWith(month) &&
      ed < safeRefDate
    ) {
      dateSet.add(ed);
    }
  });
  Object.values(settlementsMap).forEach((s) => {
    const sd = getAuthoritativeSettlementDate(s);
    if (
      matchesCaisseBarber(s.barberId, s.barberName, barberId, rosterMembers) &&
      sd.startsWith(month) &&
      sd < safeRefDate
    ) {
      dateSet.add(sd);
    }
  });

  const sortedDates = Array.from(dateSet).sort();
  const unsettledDays: CarryOverDayItem[] = [];
  let carryOverOwedMAD = 0;

  for (const d of sortedDates) {
    const pct = getEffectiveCommissionPercentForDate(barberId, d, settingsMap);
    const dayStats = computeBarberDayStats(barberId, d, entries, pct, rosterMembers);
    const settlement = findBarberDaySettlement(barberId, d, settlementsMap, rosterMembers);
    if (settlement?.collected) continue;

    const alreadyPaid = Number(settlement?.collectedAmountMAD) || 0;
    const owed = Math.max(0, dayStats.barberNetShareMAD - alreadyPaid);
    if (owed > 0) {
      carryOverOwedMAD += owed;
      unsettledDays.push({
        date: d,
        barberNetShareMAD: dayStats.barberNetShareMAD,
        collectedAmountMAD: alreadyPaid,
        owedMAD: owed,
      });
    }
  }

  const daysInMonth = getDaysInMonth(month);
  const dayNum = Number(referenceDate.slice(8, 10)) || 1;
  const daysUntilMonthEnd = Math.max(0, daysInMonth - dayNum);
  const isMonthEndWarning = carryOverOwedMAD > 0 && daysUntilMonthEnd <= 3;

  return {
    barberId,
    month,
    carryOverOwedMAD: Math.round(carryOverOwedMAD),
    unsettledDays,
    isMonthEndWarning,
    daysUntilMonthEnd,
  };
}

export interface PeriodRollupSummary {
  periodIndex: 1 | 2 | 3;
  labelAr: string;
  rangeLabel: string;
  incomeMAD: number;
  onlineBankIncomeMAD: number;
  cashIncomeMAD: number;
  expensesMAD: number;
  creditsIssuedMAD: number;
  shopShareMAD: number;
  barberSharesMAD: number;
}

export interface MonthlyBarberRollup {
  barberId: CaisseBarberId;
  barberName: string;
  arName: string;
  color: string;
  incomeMAD: number;
  onlineBankIncomeMAD: number;
  cashIncomeMAD: number;
  repaymentIncomeMAD: number;
  creditsIssuedMAD: number;
  openCreditsMAD: number;
  expensesMAD: number;
  floatMAD: number;
  commissionPercent: number;
  extraPercentAbove50: number;
  barberGrossShareMAD: number;
  barberNetShareMAD: number;
  shopShareMAD: number;
  uncollectedOwedMAD: number;
}

export interface MonthlyCaisseRollup {
  month: string;
  periods: PeriodRollupSummary[];
  byBarber: MonthlyBarberRollup[];
  grandTotalIncomeMAD: number;
  grandTotalOnlineBankIncomeMAD: number;
  grandTotalCashIncomeMAD: number;
  grandTotalExpensesMAD: number;
  grandTotalShopShareMAD: number;
  grandTotalBarberSharesMAD: number;
  grandTotalOpenCreditsMAD: number;
}

export function computeMonthlyCaisseRollup(
  monthYYYYMM: string,
  entries: CaisseEntry[],
  settingsMap: Record<string, CaisseBarberSetting>,
  settlementsMap: Record<string, CaisseDailySettlement>,
  rosterMembers?: RosterMemberAccount[],
  manualCredits?: ClientCreditRecord[]
): MonthlyCaisseRollup {
  const daysInMonth = getDaysInMonth(monthYYYYMM);
  const periods: PeriodRollupSummary[] = [
    {
      periodIndex: 1,
      labelAr: 'العشرة الأولى (1 ← 10)',
      rangeLabel: `${monthYYYYMM}-01 → 10`,
      incomeMAD: 0,
      onlineBankIncomeMAD: 0,
      cashIncomeMAD: 0,
      expensesMAD: 0,
      creditsIssuedMAD: 0,
      shopShareMAD: 0,
      barberSharesMAD: 0,
    },
    {
      periodIndex: 2,
      labelAr: 'العشرة الثانية (11 ← 20)',
      rangeLabel: `${monthYYYYMM}-11 → 20`,
      incomeMAD: 0,
      onlineBankIncomeMAD: 0,
      cashIncomeMAD: 0,
      expensesMAD: 0,
      creditsIssuedMAD: 0,
      shopShareMAD: 0,
      barberSharesMAD: 0,
    },
    {
      periodIndex: 3,
      labelAr: `العشرة الثالثة (21 ← ${daysInMonth})`,
      rangeLabel: `${monthYYYYMM}-21 → ${daysInMonth}`,
      incomeMAD: 0,
      onlineBankIncomeMAD: 0,
      cashIncomeMAD: 0,
      expensesMAD: 0,
      creditsIssuedMAD: 0,
      shopShareMAD: 0,
      barberSharesMAD: 0,
    },
  ];

  const barberList = getCaisseBarbersFromRoster(rosterMembers, entries);
  const byBarber: MonthlyBarberRollup[] = barberList.map((barber) => {
    const pct = getEffectiveCommissionPercentForDate(
      barber.id,
      `${monthYYYYMM}-15`,
      settingsMap
    );
    const barberMonthEntries = entries.filter(
      (e) =>
        getAuthoritativeCaisseEntryDate(e).startsWith(monthYYYYMM) &&
        matchesCaisseFinancialBarber(e, barber.id, rosterMembers)
    );

    const uniqueDates = Array.from(
      new Set(barberMonthEntries.map((e) => getAuthoritativeCaisseEntryDate(e)).filter(Boolean))
    ).sort();

    let incomeMAD = 0;
    let onlineBankIncomeMAD = 0;
    let repaymentIncomeMAD = 0;
    let creditsIssuedMAD = 0;
    let grossExpensesMAD = 0;
    let balanceReturnMAD = 0;
    let floatMAD = 0;
    let barberGrossShareMAD = 0;
    let barberNetShareMAD = 0;
    let shopShareMAD = 0;
    let uncollectedOwedMAD = 0;

    for (const d of uniqueDates) {
      const dayPct = getEffectiveCommissionPercentForDate(barber.id, d, settingsMap);
      const ds = computeBarberDayStats(barber.id, d, barberMonthEntries, dayPct, rosterMembers);
      incomeMAD += ds.incomeMAD;
      onlineBankIncomeMAD += ds.onlineBankIncomeMAD;
      repaymentIncomeMAD += ds.repaymentIncomeMAD;
      creditsIssuedMAD += ds.creditsIssuedMAD;
      grossExpensesMAD += ds.grossExpensesMAD;
      balanceReturnMAD += ds.balanceReturnMAD;
      floatMAD += ds.floatMAD;
      barberGrossShareMAD += ds.barberGrossShareMAD;
      barberNetShareMAD += ds.barberNetShareMAD;
      shopShareMAD += ds.shopShareMAD;

      const settlement = findBarberDaySettlement(
        barber.id,
        d,
        settlementsMap,
        rosterMembers
      );
      if (!settlement?.collected) {
        const paid = Number(settlement?.collectedAmountMAD) || 0;
        uncollectedOwedMAD += Math.max(0, ds.barberNetShareMAD - paid);
      }

      const dayNum = Number(d.slice(8, 10)) || 1;
      const pIdx = dayNum <= 10 ? 0 : dayNum <= 20 ? 1 : 2;
      periods[pIdx].incomeMAD += ds.incomeMAD;
      periods[pIdx].onlineBankIncomeMAD += ds.onlineBankIncomeMAD;
      periods[pIdx].cashIncomeMAD += ds.cashIncomeMAD;
      periods[pIdx].expensesMAD += ds.expensesMAD;
      periods[pIdx].creditsIssuedMAD += ds.creditsIssuedMAD;
      periods[pIdx].shopShareMAD += ds.shopShareMAD;
      periods[pIdx].barberSharesMAD += ds.barberNetShareMAD;
    }

    const expensesMAD = Math.max(0, Math.round(grossExpensesMAD - balanceReturnMAD));
    const roundedIncome = Math.round(incomeMAD);
    const roundedOnlineBank = Math.round(onlineBankIncomeMAD);

    const caisseMonthOpenCreditsMAD = barberMonthEntries.reduce(
      (acc, e) => acc + getEffectiveCaisseCreditRemaining(e),
      0
    );
    const manualMonthOpenCreditsMAD = (manualCredits || [])
      .filter((r) => {
        const barberShare = getManualCreditRemainingForBarber(r, barber.id, rosterMembers);
        if (barberShare <= 0) return false;
        const recDate = asDateString(r.creditDate, '') || asIsoString(r.createdAt, '').slice(0, 10);
        return recDate.startsWith(monthYYYYMM);
      })
      .reduce((acc, r) => acc + getManualCreditRemainingForBarber(r, barber.id, rosterMembers), 0);
    const openCreditsMAD = caisseMonthOpenCreditsMAD + manualMonthOpenCreditsMAD;

    return {
      barberId: barber.id,
      barberName: barber.name,
      arName: barber.arName,
      color: barber.color,
      incomeMAD: roundedIncome,
      onlineBankIncomeMAD: roundedOnlineBank,
      cashIncomeMAD: Math.max(0, roundedIncome - roundedOnlineBank),
      repaymentIncomeMAD: Math.round(repaymentIncomeMAD),
      creditsIssuedMAD: Math.round(creditsIssuedMAD),
      openCreditsMAD: Math.round(openCreditsMAD),
      expensesMAD: Math.round(expensesMAD),
      floatMAD: Math.round(floatMAD),
      commissionPercent: pct,
      extraPercentAbove50: Math.max(0, pct - 50),
      barberGrossShareMAD: Math.round(barberGrossShareMAD),
      barberNetShareMAD: Math.round(barberNetShareMAD),
      shopShareMAD: Math.round(shopShareMAD),
      uncollectedOwedMAD: Math.round(uncollectedOwedMAD),
    };
  });

  const caisseAllTimeOpenCreditsMAD = entries.reduce(
    (acc, e) => acc + getEffectiveCaisseCreditRemaining(e),
    0
  );
  const manualAllTimeOpenCreditsMAD = (manualCredits || [])
    .filter((r) => r.status !== 'paid' && (Number(r.amountOwedMAD) || 0) > 0)
    .reduce((acc, r) => acc + Math.max(0, Number(r.amountOwedMAD) || 0), 0);
  const grandTotalOpenCreditsMAD = caisseAllTimeOpenCreditsMAD + manualAllTimeOpenCreditsMAD;

  return {
    month: monthYYYYMM,
    periods,
    byBarber,
    grandTotalIncomeMAD: byBarber.reduce((s, b) => s + b.incomeMAD, 0),
    grandTotalOnlineBankIncomeMAD: byBarber.reduce((s, b) => s + b.onlineBankIncomeMAD, 0),
    grandTotalCashIncomeMAD: byBarber.reduce((s, b) => s + b.cashIncomeMAD, 0),
    grandTotalExpensesMAD: byBarber.reduce((s, b) => s + b.expensesMAD, 0),
    grandTotalShopShareMAD: byBarber.reduce((s, b) => s + b.shopShareMAD, 0),
    grandTotalBarberSharesMAD: byBarber.reduce((s, b) => s + b.barberNetShareMAD, 0),
    grandTotalOpenCreditsMAD: Math.round(grandTotalOpenCreditsMAD),
  };
}

// ---------- Cumulative Cycle Balance (Never Resets Until Master Payout Confirmation) ----------

export function isEntrySettledByCycles(
  entry: CaisseEntry,
  barberCycles: CaisseCycleSettlement[]
): boolean {
  const entryCreatedIso =
    asIsoString(entry.firestoreServerCreatedAt, '') ||
    asIsoString(entry.createdAt, '');
  const entryDate = getAuthoritativeCaisseEntryDate(entry);
  const rawDate = asDateString(entry.date, '');
  const isUnresolvedSkew =
    isCaisseEntryClockSkewed(entry) &&
    !hasReliableServerTimestamp(entry) &&
    Boolean(rawDate && rawDate < '2026-01-01');
  // Never silently swallow unresolved 2009-* entries with no server timestamp as "already settled"
  if (isUnresolvedSkew) return false;

  const isManuallyCorrectedModern =
    !hasReliableServerTimestamp(entry) &&
    entryCreatedIso < '2026-01-01' &&
    Boolean(entryDate && entryDate >= '2026-01-01');

  for (const cyc of barberCycles) {
    const resolvedCyc = getAuthoritativeCycleDates(cyc);
    const cycSettledIso = resolvedCyc.serverIso || asIsoString(cyc.settledThroughIso, '');
    const cycThroughDate = resolvedCyc.settledThroughDate || asDateString(cyc.settledThroughDate, '');
    if (!cycSettledIso && !cycThroughDate) continue;

    if (isManuallyCorrectedModern) {
      if (cycThroughDate && entryDate > cycThroughDate) continue;
    } else if (cycSettledIso && entryCreatedIso > cycSettledIso) {
      continue;
    }

    if (!cyc.settlementPeriodScope || cyc.settlementPeriodScope === 'full_open') {
      return true;
    }
    const startDate = resolvedCyc.periodStartDate || cyc.periodStartDate;
    const endDate = resolvedCyc.periodEndDate || cyc.periodEndDate;
    if (startDate && endDate) {
      if (entryDate >= startDate && entryDate <= endDate) {
        return true;
      }
    } else if (cyc.settlementPeriodScope === 'month' && startDate) {
      const monthPrefix = asStr(startDate, '').slice(0, 7);
      if (monthPrefix && entryDate.startsWith(monthPrefix)) {
        return true;
      }
    }
  }
  return false;
}

export interface BarberCycleBalance {
  barberId: CaisseBarberId;
  lastSettledIso: string | null;
  lastSettledDate: string | null;
  commissionPercent: number;
  openCycleEntries: CaisseEntry[];
  incomeMAD: number;
  onlineBankIncomeMAD: number;
  cashIncomeMAD: number;
  clientDepositMAD: number;
  cashClientDepositMAD: number;
  onlineBankClientDepositMAD: number;
  grossExpensesMAD: number;
  balanceReturnMAD: number;
  expensesMAD: number;
  floatInMAD: number;
  floatOutMAD: number;
  floatMAD: number;
  barberAdjustmentMAD: number;
  carryForwardMAD: number;
  drawerCashMAD: number;
  creditsIssuedMAD: number;
  barberGrossShareMAD: number;
  barberNetOwedMAD: number;
  shopShareMAD: number;
  openCreditsAllTimeMAD: number;
}

export function summarizeBarberEntriesWithSettings(
  barberId: CaisseBarberId,
  targetEntries: CaisseEntry[],
  settingsMap: Record<string, CaisseBarberSetting>,
  fallbackDate: string = getSalonBusinessDate(),
  rosterMembers?: RosterMemberAccount[]
): {
  incomeMAD: number;
  onlineBankIncomeMAD: number;
  cashIncomeMAD: number;
  clientDepositMAD: number;
  cashClientDepositMAD: number;
  onlineBankClientDepositMAD: number;
  grossExpensesMAD: number;
  balanceReturnMAD: number;
  expensesMAD: number;
  floatInMAD: number;
  floatOutMAD: number;
  floatMAD: number;
  barberAdjustmentMAD: number;
  drawerCashMAD: number;
  creditsIssuedMAD: number;
  barberGrossShareMAD: number;
  barberNetOwedMAD: number;
  shopShareMAD: number;
  commissionPercent: number;
} {
  const uniqueDates = Array.from(
    new Set(targetEntries.map((e) => getAuthoritativeCaisseEntryDate(e)))
  ).sort();
  let incomeMAD = 0;
  let onlineBankIncomeMAD = 0;
  let clientDepositMAD = 0;
  let cashClientDepositMAD = 0;
  let onlineBankClientDepositMAD = 0;
  let grossExpensesMAD = 0;
  let balanceReturnMAD = 0;
  let floatInMAD = 0;
  let floatOutMAD = 0;
  let floatMAD = 0;
  let barberAdjustmentMAD = 0;
  let drawerCashMAD = 0;
  let creditsIssuedMAD = 0;
  let barberGrossShareMAD = 0;
  let barberNetOwedMAD = 0;
  let shopShareMAD = 0;

  for (const d of uniqueDates) {
    const dayPct = getEffectiveCommissionPercentForDate(barberId, d, settingsMap);
    const ds = computeBarberDayStats(barberId, d, targetEntries, dayPct, rosterMembers);
    incomeMAD += ds.incomeMAD;
    onlineBankIncomeMAD += ds.onlineBankIncomeMAD;
    clientDepositMAD += ds.clientDepositMAD;
    cashClientDepositMAD += ds.cashClientDepositMAD;
    onlineBankClientDepositMAD += ds.onlineBankClientDepositMAD;
    grossExpensesMAD += ds.grossExpensesMAD;
    balanceReturnMAD += ds.balanceReturnMAD;
    floatInMAD += ds.floatInMAD;
    floatOutMAD += ds.floatOutMAD;
    floatMAD += ds.floatMAD;
    barberAdjustmentMAD += ds.barberAdjustmentMAD;
    drawerCashMAD += ds.drawerCashMAD;
    creditsIssuedMAD += ds.creditsIssuedMAD;
    barberGrossShareMAD += ds.barberGrossShareMAD;
    barberNetOwedMAD += ds.barberNetShareMAD;
    shopShareMAD += ds.shopShareMAD;
  }

  const expensesMAD = Math.max(0, Math.round(grossExpensesMAD - balanceReturnMAD));
  const roundedOnlineBank = Math.round(onlineBankIncomeMAD);
  const roundedIncome = Math.round(incomeMAD);

  return {
    incomeMAD: roundedIncome,
    onlineBankIncomeMAD: roundedOnlineBank,
    cashIncomeMAD: Math.max(0, roundedIncome - roundedOnlineBank),
    clientDepositMAD: Math.round(clientDepositMAD),
    cashClientDepositMAD: Math.round(cashClientDepositMAD),
    onlineBankClientDepositMAD: Math.round(onlineBankClientDepositMAD),
    grossExpensesMAD: Math.round(grossExpensesMAD),
    balanceReturnMAD: Math.round(balanceReturnMAD),
    expensesMAD,
    floatInMAD: Math.round(floatInMAD),
    floatOutMAD: Math.round(floatOutMAD),
    floatMAD: Math.round(floatMAD),
    barberAdjustmentMAD: Math.round(barberAdjustmentMAD),
    drawerCashMAD: Math.round(drawerCashMAD),
    creditsIssuedMAD: Math.round(creditsIssuedMAD),
    barberGrossShareMAD: Math.round(barberGrossShareMAD),
    barberNetOwedMAD: Math.round(barberNetOwedMAD),
    shopShareMAD: Math.round(shopShareMAD),
    commissionPercent: getEffectiveCommissionPercentForDate(barberId, fallbackDate, settingsMap),
  };
}

export function computeBarberCycleBalance(
  barberId: CaisseBarberId,
  entries: CaisseEntry[],
  settingsMap: Record<string, CaisseBarberSetting>,
  cycles: CaisseCycleSettlement[],
  referenceDate: string = getSalonBusinessDate(),
  manualCredits?: ClientCreditRecord[],
  rosterMembers?: RosterMemberAccount[]
): BarberCycleBalance {
  const barberCycles = cycles
    .filter((c) => matchesCaisseBarber(c.barberId, c.barberName, barberId, rosterMembers))
    .sort((a, b) => {
      const ka = getAuthoritativeCycleDates(a).serverIso || asIsoString(a.settledThroughIso, '');
      const kb = getAuthoritativeCycleDates(b).serverIso || asIsoString(b.settledThroughIso, '');
      return safeCompareDesc(ka, kb);
    });
  const latestCycle = barberCycles[0] || null;
  const latestCycleResolved = latestCycle ? getAuthoritativeCycleDates(latestCycle) : null;
  const lastSettledIso = latestCycle
    ? latestCycleResolved?.serverIso || latestCycle.settledThroughIso
    : null;
  const lastSettledDate = latestCycle
    ? latestCycleResolved?.settledThroughDate || latestCycle.settledThroughDate
    : null;

  const carryForwardMAD =
    latestCycle &&
    typeof latestCycle.carryForwardBalanceMAD === 'number' &&
    Number.isFinite(latestCycle.carryForwardBalanceMAD)
      ? Math.round(latestCycle.carryForwardBalanceMAD)
      : 0;

  const openCycleEntries = entries.filter(
    (e) =>
      matchesCaisseFinancialBarber(e, barberId, rosterMembers) &&
      !isTrialCaisseEntry(e) &&
      !isEntrySettledByCycles(e, barberCycles)
  );

  const summary = summarizeBarberEntriesWithSettings(
    barberId,
    openCycleEntries,
    settingsMap,
    referenceDate,
    rosterMembers
  );

  const caisseOpenCreditsMAD = entries
    .filter((e) => matchesCaisseBarber(e.barberId, e.barberName, barberId, rosterMembers))
    .reduce((acc, e) => acc + getEffectiveCaisseCreditRemaining(e), 0);

  const manualOpenCreditsMAD = (manualCredits || []).reduce(
    (acc, r) => acc + getManualCreditRemainingForBarber(r, barberId, rosterMembers),
    0
  );

  return {
    barberId,
    lastSettledIso,
    lastSettledDate,
    commissionPercent: summary.commissionPercent,
    openCycleEntries,
    incomeMAD: summary.incomeMAD,
    onlineBankIncomeMAD: summary.onlineBankIncomeMAD,
    cashIncomeMAD: summary.cashIncomeMAD,
    clientDepositMAD: summary.clientDepositMAD,
    cashClientDepositMAD: summary.cashClientDepositMAD,
    onlineBankClientDepositMAD: summary.onlineBankClientDepositMAD,
    grossExpensesMAD: summary.grossExpensesMAD,
    balanceReturnMAD: summary.balanceReturnMAD,
    expensesMAD: summary.expensesMAD,
    floatInMAD: summary.floatInMAD,
    floatOutMAD: summary.floatOutMAD,
    floatMAD: summary.floatMAD,
    barberAdjustmentMAD: summary.barberAdjustmentMAD,
    carryForwardMAD,
    drawerCashMAD: summary.drawerCashMAD,
    creditsIssuedMAD: summary.creditsIssuedMAD,
    barberGrossShareMAD: summary.barberGrossShareMAD,
    barberNetOwedMAD: Math.round(summary.barberNetOwedMAD + carryForwardMAD),
    shopShareMAD: summary.shopShareMAD,
    openCreditsAllTimeMAD: Math.round(caisseOpenCreditsMAD + manualOpenCreditsMAD),
  };
}

export function computeBarberPeriodSettlementPreview(params: {
  barberId: CaisseBarberId;
  entries: CaisseEntry[];
  settingsMap: Record<string, CaisseBarberSetting>;
  cycles: CaisseCycleSettlement[];
  scope: 'full_open' | 'month' | 'custom_range';
  month?: string;
  startDate?: string;
  endDate?: string;
  referenceDate?: string;
  rosterMembers?: RosterMemberAccount[];
}): {
  cycleBalance: BarberCycleBalance;
  periodStartDate?: string;
  periodEndDate?: string;
} {
  const {
    barberId,
    entries,
    settingsMap,
    cycles,
    scope,
    month,
    startDate,
    endDate,
    referenceDate = getSalonBusinessDate(),
    rosterMembers,
  } = params;

  const fullCycle = computeBarberCycleBalance(
    barberId,
    entries,
    settingsMap,
    cycles,
    referenceDate,
    undefined,
    rosterMembers
  );
  if (scope === 'full_open') {
    return { cycleBalance: fullCycle };
  }

  let rangeStart = '';
  let rangeEnd = '';
  if (scope === 'month' && month) {
    const dim = getDaysInMonth(month);
    rangeStart = `${month}-01`;
    rangeEnd = `${month}-${String(dim).padStart(2, '0')}`;
  } else {
    rangeStart = startDate || referenceDate;
    rangeEnd = endDate || rangeStart;
    if (rangeEnd < rangeStart) {
      const tmp = rangeStart;
      rangeStart = rangeEnd;
      rangeEnd = tmp;
    }
  }

  const scopedEntries = fullCycle.openCycleEntries.filter((e) => {
    const d = getAuthoritativeCaisseEntryDate(e);
    return d >= rangeStart && d <= rangeEnd;
  });
  const summary = summarizeBarberEntriesWithSettings(
    barberId,
    scopedEntries,
    settingsMap,
    rangeEnd,
    rosterMembers
  );

  const includeCarryForward =
    fullCycle.carryForwardMAD !== 0 &&
    (!fullCycle.lastSettledDate || rangeEnd >= fullCycle.lastSettledDate);
  const appliedCarryForward = includeCarryForward ? fullCycle.carryForwardMAD : 0;

  return {
    cycleBalance: {
      ...fullCycle,
      commissionPercent: summary.commissionPercent,
      openCycleEntries: scopedEntries,
      incomeMAD: summary.incomeMAD,
      onlineBankIncomeMAD: summary.onlineBankIncomeMAD,
      cashIncomeMAD: summary.cashIncomeMAD,
      grossExpensesMAD: summary.grossExpensesMAD,
      balanceReturnMAD: summary.balanceReturnMAD,
      expensesMAD: summary.expensesMAD,
      floatInMAD: summary.floatInMAD,
      floatOutMAD: summary.floatOutMAD,
      floatMAD: summary.floatMAD,
      barberAdjustmentMAD: summary.barberAdjustmentMAD,
      carryForwardMAD: appliedCarryForward,
      drawerCashMAD: summary.drawerCashMAD,
      creditsIssuedMAD: summary.creditsIssuedMAD,
      barberGrossShareMAD: summary.barberGrossShareMAD,
      barberNetOwedMAD: Math.round(summary.barberNetOwedMAD + appliedCarryForward),
      shopShareMAD: summary.shopShareMAD,
    },
    periodStartDate: rangeStart,
    periodEndDate: rangeEnd,
  };
}

export async function confirmBarberCyclePayout(params: {
  cycleBalance: BarberCycleBalance;
  confirmedBy: string;
  businessDate: string;
  settlementPeriodScope?: 'full_open' | 'month' | 'custom_range';
  periodStartDate?: string;
  periodEndDate?: string;
  negativeResolution?: 'cleared' | 'carried_forward';
  carryForwardBalanceMAD?: number;
  paidNowMAD?: number;
  settledThroughIsoOverride?: string;
  note?: string;
}): Promise<CaisseCycleSettlement> {
  const {
    cycleBalance,
    confirmedBy,
    businessDate,
    settlementPeriodScope = 'full_open',
    periodStartDate,
    periodEndDate,
    negativeResolution,
    carryForwardBalanceMAD,
    paidNowMAD,
    settledThroughIsoOverride,
    note,
  } = params;
  let settledThroughIso =
    settledThroughIsoOverride && settledThroughIsoOverride.trim()
      ? settledThroughIsoOverride.trim().slice(0, 64)
      : new Date(getTrustedNowMs()).toISOString().slice(0, 64);
  if (cycleBalance.lastSettledIso && settledThroughIso <= cycleBalance.lastSettledIso) {
    const prevMs = Date.parse(cycleBalance.lastSettledIso);
    if (Number.isFinite(prevMs)) {
      settledThroughIso = new Date(prevMs + 2).toISOString().slice(0, 64);
    }
  }
  for (const e of cycleBalance.openCycleEntries) {
    if (e.createdAt && e.createdAt >= settledThroughIso) {
      const eMs = Date.parse(e.createdAt);
      settledThroughIso = Number.isFinite(eMs)
        ? new Date(eMs + 1).toISOString().slice(0, 64)
        : e.createdAt.slice(0, 64);
    }
  }
  const nowIso = new Date(getTrustedNowMs()).toISOString().slice(0, 64);
  const meta = getCaisseBarberMeta(cycleBalance.barberId);
  const id = sanitizeId(`${cycleBalance.barberId}_cyc_${getTrustedNowMs()}_${Math.random().toString(36).slice(2, 5)}`, 'cyc');

  const roundedNetOwed = Math.max(
    -10000000,
    Math.min(10000000, Math.round(cycleBalance.barberNetOwedMAD))
  );
  let finalBarberSharePaidMAD = roundedNetOwed;
  let resolvedCarryForwardMAD: number | undefined = undefined;
  let resolvedNegativeMode: 'cleared' | 'carried_forward' | undefined = negativeResolution;
  let finalEntryCount = Math.max(0, cycleBalance.openCycleEntries.length);

  if (roundedNetOwed < 0) {
    if (negativeResolution === 'cleared') {
      const clearAmt = Math.abs(roundedNetOwed);
      if (clearAmt > 0) {
        await addCaisseEntry({
          barberId: cycleBalance.barberId,
          barberName: meta.name,
          type: 'barber_adjustment',
          adjustmentDirection: 'credit',
          date: String(periodEndDate || businessDate || getSalonBusinessDate()).slice(0, 20),
          expectedAmountMAD: clearAmt,
          amountPaidMAD: clearAmt,
          creditAmountMAD: 0,
          creditRemainingMAD: 0,
          creditStatus: 'none',
          note: `تصفير الرصيد السالب عند تصفية الحساب الشهري (+${clearAmt} MAD معزول للحلاق)`,
          createdByRole: 'master',
          createdByName: String(confirmedBy || 'Hassan ait boumlik').trim().slice(0, 100),
          createdAtOverride: settledThroughIso,
        });
        finalEntryCount += 1;
      }
      finalBarberSharePaidMAD = 0;
      resolvedCarryForwardMAD = 0;
      resolvedNegativeMode = 'cleared';
    } else if (negativeResolution === 'carried_forward') {
      const carriedVal =
        typeof carryForwardBalanceMAD === 'number' && Number.isFinite(carryForwardBalanceMAD)
          ? Math.round(carryForwardBalanceMAD)
          : roundedNetOwed;
      resolvedCarryForwardMAD = Math.max(-10000000, Math.min(10000000, carriedVal));
      resolvedNegativeMode = 'carried_forward';
    }
  } else if (roundedNetOwed > 0) {
    if (negativeResolution === 'carried_forward') {
      const paidNow =
        typeof paidNowMAD === 'number' && Number.isFinite(paidNowMAD)
          ? Math.max(0, Math.min(roundedNetOwed, Math.round(paidNowMAD)))
          : typeof carryForwardBalanceMAD === 'number' && Number.isFinite(carryForwardBalanceMAD)
          ? Math.max(0, Math.min(roundedNetOwed, roundedNetOwed - Math.round(carryForwardBalanceMAD)))
          : 0;
      const carryOut =
        typeof carryForwardBalanceMAD === 'number' && Number.isFinite(carryForwardBalanceMAD)
          ? Math.max(0, Math.min(roundedNetOwed, Math.round(carryForwardBalanceMAD)))
          : Math.max(0, roundedNetOwed - paidNow);
      finalBarberSharePaidMAD = paidNow;
      resolvedCarryForwardMAD = carryOut;
      resolvedNegativeMode = 'carried_forward';
    } else {
      finalBarberSharePaidMAD = roundedNetOwed;
      resolvedCarryForwardMAD = 0;
      resolvedNegativeMode = 'cleared';
    }
  } else {
    finalBarberSharePaidMAD = 0;
    resolvedCarryForwardMAD = 0;
    resolvedNegativeMode = 'cleared';
  }

  const payload: CaisseCycleSettlement = {
    id,
    barberId: cycleBalance.barberId,
    barberName: meta.name,
    settledThroughIso,
    settledThroughDate: String(businessDate || getSalonBusinessDate()).slice(0, 20),
    settlementPeriodScope,
    totalCollectedMAD: clampAmount(cycleBalance.incomeMAD, 10000000),
    onlineBankIncomeMAD: clampAmount(cycleBalance.onlineBankIncomeMAD, 10000000),
    cashIncomeMAD: clampAmount(cycleBalance.cashIncomeMAD, 10000000),
    barberSharePaidMAD: finalBarberSharePaidMAD,
    shopShareMAD: clampAmount(cycleBalance.shopShareMAD, 10000000),
    expensesMAD: clampAmount(cycleBalance.expensesMAD, 10000000),
    floatMAD: clampAmount(cycleBalance.floatMAD, 10000000),
    creditsIssuedMAD: clampAmount(cycleBalance.creditsIssuedMAD, 10000000),
    entryCount: finalEntryCount,
    confirmedBy: String(confirmedBy || 'Hassan ait boumlik').trim().slice(0, 100),
    confirmedAt: nowIso,
  };
  if (resolvedCarryForwardMAD !== undefined) {
    payload.carryForwardBalanceMAD = resolvedCarryForwardMAD;
  }
  if (resolvedNegativeMode !== undefined) {
    payload.negativeResolution = resolvedNegativeMode;
  }
  if (periodStartDate && periodStartDate.trim()) {
    payload.periodStartDate = periodStartDate.trim().slice(0, 20);
  }
  if (periodEndDate && periodEndDate.trim()) {
    payload.periodEndDate = periodEndDate.trim().slice(0, 20);
  }
  if (note && note.trim()) {
    payload.note = note.trim().slice(0, 400);
  }

  const path = `${CAISSE_CYCLES_COLLECTION}/${id}`;
  try {
    await setDoc(doc(db, CAISSE_CYCLES_COLLECTION, id), {
      ...payload,
      firestoreServerCreatedAt: serverTimestamp(),
    });
    cyclesCache = sortCaisseCyclesDesc([
      payload,
      ...cyclesCache.filter((c) => c.id !== id),
    ]);
    notifyCyclesListeners();
    emitRealtimeSyncHint('caisse');
    return payload;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteCaisseCycleSettlement(cycleId: string): Promise<void> {
  const path = `${CAISSE_CYCLES_COLLECTION}/${cycleId}`;
  try {
    await deleteDoc(doc(db, CAISSE_CYCLES_COLLECTION, cycleId));
    cyclesCache = cyclesCache.filter((c) => c.id !== cycleId);
    notifyCyclesListeners();
    emitRealtimeSyncHint('caisse');
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export interface BarberDailyInOutRow {
  date: string;
  incomeMAD: number;
  expensesMAD: number;
  netDrawerMAD: number;
  entryCount: number;
  isIntakeClosed: boolean;
  grossIntakeClosedMAD: number;
  intakeConfirmedBy?: string;
  hasClockSkew?: boolean;
  rawDates?: string[];
}

export function computeBarberDailyInOutHistory(
  barberId: CaisseBarberId,
  entries: CaisseEntry[],
  settlementsMap: Record<string, CaisseDailySettlement>,
  limit: number = 14,
  rosterMembers?: RosterMemberAccount[]
): BarberDailyInOutRow[] {
  const byDate = new Map<string, CaisseEntry[]>();
  entries.forEach((e) => {
    if (!matchesCaisseFinancialBarber(e, barberId, rosterMembers)) return;
    if (isTrialCaisseEntry(e)) return;
    const authDate = getAuthoritativeCaisseEntryDate(e);
    const list = byDate.get(authDate) || [];
    list.push(e);
    byDate.set(authDate, list);
  });

  // Settlements are intentionally isolated from the daily حط / هز strip.

  return Array.from(byDate.keys())
    .sort((a, b) => safeCompareDesc(a, b))
    .slice(0, limit)
    .map((date) => {
      const dayEntries = byDate.get(date) || [];
      let incomeMAD = 0;
      let grossExpensesMAD = 0;
      let balanceReturnMAD = 0;
      let hasClockSkew = false;
      const rawDateSet = new Set<string>();
      for (const e of dayEntries) {
        if (isCaisseEntryClockSkewed(e)) {
          hasClockSkew = true;
        }
        if (e.date && e.date !== date) {
          rawDateSet.add(e.date);
        }
        if (e.type === 'income' || e.type === 'credit_repayment') {
          incomeMAD += Number(e.amountPaidMAD) || 0;
        } else if (e.type === 'expense') {
          grossExpensesMAD += Number(e.amountPaidMAD) || 0;
        } else if (e.type === 'barber_balance_return') {
          balanceReturnMAD += Number(e.amountPaidMAD) || 0;
        }
      }
      const expensesMAD = Math.max(0, Math.round(grossExpensesMAD - balanceReturnMAD));
      const settlement = findBarberDaySettlement(barberId, date, settlementsMap, rosterMembers);
      const isIntakeClosed = Boolean(settlement?.intakeClosed);
      return {
        date,
        incomeMAD: Math.round(incomeMAD),
        expensesMAD,
        netDrawerMAD: Math.round(incomeMAD - grossExpensesMAD + balanceReturnMAD),
        entryCount: dayEntries.length,
        isIntakeClosed,
        grossIntakeClosedMAD: Number(settlement?.grossIntakeClosedMAD) || Math.round(incomeMAD),
        intakeConfirmedBy: settlement?.confirmedBy,
        hasClockSkew,
        rawDates: rawDateSet.size > 0 ? Array.from(rawDateSet) : undefined,
      };
    });
}

export interface TrialMonthsBarberSummary {
  barberId: CaisseBarberId;
  barberName: string;
  arName: string;
  incomeMAD: number;
  expensesMAD: number;
  barberShareMAD: number;
  shopShareMAD: number;
  entryCount: number;
}

export interface TrialMonthsRollup {
  totalIncomeMAD: number;
  totalExpensesMAD: number;
  totalBarberSharesMAD: number;
  totalShopShareMAD: number;
  totalEntryCount: number;
  byBarber: TrialMonthsBarberSummary[];
  entries: CaisseEntry[];
}

export function computeTrialMonthsRollup(
  entries: CaisseEntry[],
  rosterMembers?: RosterMemberAccount[],
  settingsMap: Record<string, CaisseBarberSetting> = {}
): TrialMonthsRollup {
  const trialEntries = entries.filter(isTrialCaisseEntry);
  const barbers = getCaisseBarbersFromRoster(rosterMembers, trialEntries);

  const byBarber: TrialMonthsBarberSummary[] = barbers.map((b) => {
    const bEntries = trialEntries.filter((e) =>
      matchesCaisseFinancialBarber(e, b.id, rosterMembers)
    );
    let inc = 0;
    let exp = 0;
    let bShare = 0;
    let sShare = 0;

    const dateMap = new Map<string, CaisseEntry[]>();
    bEntries.forEach((e) => {
      const d = getAuthoritativeCaisseEntryDate(e);
      const list = dateMap.get(d) || [];
      list.push(e);
      dateMap.set(d, list);
    });

    dateMap.forEach((dayEntries, d) => {
      const pct = getEffectiveCommissionPercentForDate(b.id, d, settingsMap);
      const ds = computeBarberDayStats(b.id, d, dayEntries, pct, rosterMembers);
      inc += ds.incomeMAD;
      exp += ds.expensesMAD;
      bShare += ds.barberNetShareMAD;
      sShare += ds.shopShareMAD;
    });

    return {
      barberId: b.id,
      barberName: b.name,
      arName: b.arName,
      incomeMAD: Math.round(inc),
      expensesMAD: Math.round(exp),
      barberShareMAD: Math.round(bShare),
      shopShareMAD: Math.round(sShare),
      entryCount: bEntries.length,
    };
  });

  return {
    totalIncomeMAD: byBarber.reduce((sum, b) => sum + b.incomeMAD, 0),
    totalExpensesMAD: byBarber.reduce((sum, b) => sum + b.expensesMAD, 0),
    totalBarberSharesMAD: byBarber.reduce((sum, b) => sum + b.barberShareMAD, 0),
    totalShopShareMAD: byBarber.reduce((sum, b) => sum + b.shopShareMAD, 0),
    totalEntryCount: trialEntries.length,
    byBarber,
    entries: trialEntries,
  };
}

// ---------- Historical Daily Summary Archives (Read-Only History, Never Resets Balances) ----------

let archivalInFlight = false;

export async function ensureDailyArchivesForPriorDays(
  entries: CaisseEntry[],
  existingArchivesMap: Record<string, CaisseDailyArchive>,
  currentBusinessDate: string = getSalonBusinessDate()
): Promise<number> {
  if (archivalInFlight || entries.length === 0) return 0;

  const grouped = new Map<string, CaisseEntry[]>();
  for (const entry of entries) {
    const authDate = getAuthoritativeCaisseEntryDate(entry);
    // Never create archives for unresolved 2009-* / pre-2026 dates lacking a server timestamp
    if (!authDate || authDate < '2026-01-01' || authDate >= currentBusinessDate) continue;
    const key = `${entry.barberId}_${authDate}`;
    if (existingArchivesMap[key]) continue;
    const list = grouped.get(key) || [];
    list.push(entry);
    grouped.set(key, list);
  }

  if (grouped.size === 0) return 0;

  archivalInFlight = true;
  let createdCount = 0;
  try {
    const nowIso = new Date(getTrustedNowMs()).toISOString().slice(0, 64);
    const pairs = Array.from(grouped.entries()).slice(0, 20);
    for (const [key, dayEntries] of pairs) {
      const sample = dayEntries[0];
      const meta = getCaisseBarberMeta(sample.barberId);
      let incomeMAD = 0;
      let repaymentIncomeMAD = 0;
      let grossExpensesMAD = 0;
      let balanceReturnMAD = 0;
      let floatMAD = 0;
      let creditsIssuedMAD = 0;

      for (const e of dayEntries) {
        if (e.type === 'income') {
          incomeMAD += Number(e.amountPaidMAD) || 0;
          creditsIssuedMAD += Number(e.creditAmountMAD) || 0;
        } else if (e.type === 'credit_repayment') {
          repaymentIncomeMAD += Number(e.amountPaidMAD) || 0;
        } else if (e.type === 'expense') {
          grossExpensesMAD += Number(e.amountPaidMAD) || 0;
        } else if (e.type === 'barber_balance_return') {
          balanceReturnMAD += Number(e.amountPaidMAD) || 0;
        } else if (e.type === 'float_adjustment') {
          floatMAD += Number(e.amountPaidMAD) || 0;
        } else if (e.type === 'float_return') {
          floatMAD -= Number(e.amountPaidMAD) || 0;
        }
      }

      const id = sanitizeId(key, 'arc');
      const archiveDate = getAuthoritativeCaisseEntryDate(sample).slice(0, 20);
      const archivePayload: CaisseDailyArchive = {
        id,
        barberId: sample.barberId,
        barberName: meta.name,
        date: archiveDate,
        incomeMAD: clampAmount(incomeMAD, 1000000),
        repaymentIncomeMAD: clampAmount(repaymentIncomeMAD, 1000000),
        expensesMAD: clampAmount(Math.max(0, grossExpensesMAD - balanceReturnMAD), 1000000),
        floatMAD: clampAmount(floatMAD, 1000000),
        creditsIssuedMAD: clampAmount(creditsIssuedMAD, 1000000),
        entryCount: dayEntries.length,
        entriesSummary: dayEntries.slice(0, 100).map((e) => ({
          id: e.id.slice(0, 64),
          type: e.type,
          amountPaidMAD: clampAmount(e.amountPaidMAD),
          creditAmountMAD: clampAmount(e.creditAmountMAD),
          label: (
            e.serviceNames?.join(' + ') ||
            e.note ||
            e.clientName ||
            e.type
          ).slice(0, 80),
          createdAt: e.createdAt.slice(0, 64),
        })),
        archivedAt: nowIso,
      };

      await setDoc(doc(db, CAISSE_ARCHIVES_COLLECTION, id), archivePayload);
      createdCount += 1;
    }
    return createdCount;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, CAISSE_ARCHIVES_COLLECTION);
  } finally {
    archivalInFlight = false;
  }
}

/**
 * Computes a safe `createdAtOverride` timestamp when Master Admin adds a backdated
 * transaction onto a closed ("مغلق") or historical day so the entry sits inside that
 * day's closed window without leaking into today's already-reset open daily drawer.
 */
export function computeClosedDayCreatedAtOverride(params: {
  barberId: CaisseBarberId;
  date: string;
  entries?: CaisseEntry[];
  settlementsMap?: Record<string, CaisseDailySettlement>;
  rosterMembers?: RosterMemberAccount[];
  businessTodayStr?: string;
}): string | undefined {
  const {
    barberId,
    date,
    entries = entriesCache,
    settlementsMap = settlementsCache,
    rosterMembers,
    businessTodayStr = getSalonBusinessDate(),
  } = params;

  const daySettlement = findBarberDaySettlement(barberId, date, settlementsMap, rosterMembers);
  const lastClose = getBarberLastDailyCloseInfo(barberId, settlementsMap, rosterMembers);

  const isDayClosed = Boolean(daySettlement?.intakeClosed);
  const isCoveredByLaterClose = Boolean(
    lastClose.closedIso &&
      date < businessTodayStr &&
      (!lastClose.closedDate || lastClose.closedDate >= date)
  );

  if (!isDayClosed && !isCoveredByLaterClose) {
    return undefined;
  }

  let targetMs = Date.parse(`${date}T12:00:00.000Z`);
  if (!Number.isFinite(targetMs)) {
    targetMs = getTrustedNowMs() - 86_400_000;
  }

  const anchorCandidates = [
    daySettlement?.confirmedAt,
    daySettlement?.updatedAt,
    lastClose.closedIso,
  ].filter((iso): iso is string => Boolean(iso));

  for (const iso of anchorCandidates) {
    const ms = Date.parse(iso);
    if (Number.isFinite(ms) && targetMs >= ms) {
      targetMs = ms - 1000;
    }
  }

  const existingSet = new Set(entries.map((e) => e.createdAt));
  let candidateIso = new Date(targetMs).toISOString().slice(0, 64);
  let guard = 0;
  while (existingSet.has(candidateIso) && guard < 100) {
    targetMs -= 10;
    candidateIso = new Date(targetMs).toISOString().slice(0, 64);
    guard += 1;
  }
  return candidateIso;
}

/**
 * Recomputes and persists `caisse_daily_archives` and any existing `caisse_settlements`
 * snapshot totals after Master Admin adds, edits, or deletes an entry on a closed/past day,
 * without altering the `confirmedAt` daily-close anchor timestamp.
 */
export async function resyncBarberDayArchiveAndSettlement(params: {
  barberId: CaisseBarberId;
  date: string;
  entries?: CaisseEntry[];
  settingsMap?: Record<string, CaisseBarberSetting>;
  settlementsMap?: Record<string, CaisseDailySettlement>;
  rosterMembers?: RosterMemberAccount[];
  currentBusinessDate?: string;
}): Promise<void> {
  const {
    barberId,
    date,
    entries = entriesCache,
    settingsMap = settingsCache,
    settlementsMap = settlementsCache,
    rosterMembers,
    currentBusinessDate = getSalonBusinessDate(),
  } = params;

  const cleanDate = String(date || '').slice(0, 20);
  if (!cleanDate) return;

  const meta = getCaisseBarberMeta(barberId, rosterMembers);
  const dayEntries = entries.filter(
    (e) =>
      matchesCaisseFinancialBarber(e, barberId, rosterMembers) &&
      getAuthoritativeCaisseEntryDate(e) === cleanDate
  );

  // 1. Re-sync or clear matching daily archive doc when historical or already archived
  const archiveId = sanitizeId(`${barberId}_${cleanDate}`, 'arc');
  const hasExistingArchive = Boolean(archivesCache[archiveId]);
  if (cleanDate < currentBusinessDate || hasExistingArchive) {
    try {
      if (dayEntries.length === 0) {
        if (hasExistingArchive) {
          const nextArchives = { ...archivesCache };
          delete nextArchives[archiveId];
          archivesCache = nextArchives;
          notifyArchivesListeners();
          await raceWithTimeout(deleteDoc(doc(db, CAISSE_ARCHIVES_COLLECTION, archiveId)), 4500);
        }
      } else {
        let incomeMAD = 0;
        let repaymentIncomeMAD = 0;
        let grossExpensesMAD = 0;
        let balanceReturnMAD = 0;
        let floatMAD = 0;
        let creditsIssuedMAD = 0;
        let clientDepositMAD = 0;
        for (const e of dayEntries) {
          if (e.type === 'income') {
            incomeMAD += Number(e.amountPaidMAD) || 0;
            creditsIssuedMAD += Number(e.creditAmountMAD) || 0;
          } else if (e.type === 'credit_repayment') {
            repaymentIncomeMAD += Number(e.amountPaidMAD) || 0;
          } else if (e.type === 'client_deposit') {
            clientDepositMAD += Number(e.amountPaidMAD) || 0;
          } else if (e.type === 'expense') {
            grossExpensesMAD += Number(e.amountPaidMAD) || 0;
          } else if (e.type === 'barber_balance_return') {
            balanceReturnMAD += Number(e.amountPaidMAD) || 0;
          } else if (e.type === 'float_adjustment') {
            floatMAD += Number(e.amountPaidMAD) || 0;
          } else if (e.type === 'float_return') {
            floatMAD -= Number(e.amountPaidMAD) || 0;
          }
        }
        const nowIso = new Date(getTrustedNowMs()).toISOString().slice(0, 64);
        const archivePayload: CaisseDailyArchive = {
          id: archiveId,
          barberId,
          barberName: meta.name,
          date: cleanDate,
          incomeMAD: clampAmount(incomeMAD, 1000000),
          repaymentIncomeMAD: clampAmount(repaymentIncomeMAD, 1000000),
          expensesMAD: clampAmount(Math.max(0, grossExpensesMAD - balanceReturnMAD), 1000000),
          floatMAD: clampAmount(floatMAD, 1000000),
          creditsIssuedMAD: clampAmount(creditsIssuedMAD, 1000000),
          ...(clientDepositMAD > 0 ? { clientDepositMAD: clampAmount(clientDepositMAD, 1000000) } : {}),
          entryCount: dayEntries.length,
          entriesSummary: dayEntries.slice(0, 100).map((e) => ({
            id: e.id.slice(0, 64),
            type: e.type,
            amountPaidMAD: clampAmount(e.amountPaidMAD),
            creditAmountMAD: clampAmount(e.creditAmountMAD),
            label: (
              e.serviceNames?.join(' + ') ||
              e.note ||
              e.clientName ||
              e.type
            ).slice(0, 80),
            createdAt: e.createdAt.slice(0, 64),
          })),
          archivedAt: nowIso,
        };
        archivesCache = { ...archivesCache, [archiveId]: archivePayload };
        notifyArchivesListeners();
        await raceWithTimeout(
          setDoc(doc(db, CAISSE_ARCHIVES_COLLECTION, archiveId), archivePayload),
          4500
        );
      }
    } catch (err) {
      console.warn('Daily archive resync note:', err);
    }
  }

  // 2. Re-sync existing daily settlement snapshot figures (preserving confirmedAt anchor!)
  const existingSettle = findBarberDaySettlement(barberId, cleanDate, settlementsMap, rosterMembers);
  if (existingSettle) {
    try {
      const pct = getEffectiveCommissionPercentForDate(barberId, cleanDate, settingsMap);
      const dayStats = computeBarberDayStats(barberId, cleanDate, entries, pct, rosterMembers);
      const nowIso = new Date(getTrustedNowMs()).toISOString().slice(0, 64);
      const patch = {
        barberShareMAD: clampAmount(Math.max(0, dayStats.barberNetShareMAD)),
        shopShareMAD: clampAmount(Math.max(0, dayStats.shopShareMAD)),
        floatMAD: clampAmount(Math.max(0, dayStats.floatMAD)),
        expensesMAD: clampAmount(Math.max(0, dayStats.expensesMAD)),
        grossIntakeClosedMAD: clampAmount(Math.max(0, dayStats.incomeMAD)),
        onlineBankIncomeMAD: clampAmount(Math.max(0, dayStats.onlineBankIncomeMAD)),
        cashIncomeMAD: clampAmount(Math.max(0, dayStats.cashIncomeMAD)),
        updatedAt: nowIso,
      };
      settlementsCache = {
        ...settlementsCache,
        [existingSettle.id]: {
          ...existingSettle,
          ...patch,
        },
      };
      notifySettlementsListeners();
      await raceWithTimeout(
        updateDoc(doc(db, CAISSE_SETTLEMENTS_COLLECTION, existingSettle.id), patch),
        4500
      );
    } catch (err) {
      console.warn('Daily settlement snapshot resync note:', err);
    }
  }
}

// ---------- Cumulative Annual Totals per Barber & Shop ----------

export interface AnnualCaisseBarberSummary {
  barberId: CaisseBarberId;
  barberName: string;
  arName: string;
  incomeMAD: number;
  onlineBankIncomeMAD: number;
  cashIncomeMAD: number;
  expensesMAD: number;
  creditsIssuedMAD: number;
  barberNetShareMAD: number;
  shopShareMAD: number;
}

export interface AnnualCaisseRollup {
  year: string;
  byBarber: AnnualCaisseBarberSummary[];
  grandTotalIncomeMAD: number;
  grandTotalOnlineBankIncomeMAD: number;
  grandTotalCashIncomeMAD: number;
  grandTotalExpensesMAD: number;
  grandTotalShopShareMAD: number;
  grandTotalBarberSharesMAD: number;
  grandTotalCreditsIssuedMAD: number;
}

export function computeAnnualCaisseRollup(
  yearYYYY: string,
  entries: CaisseEntry[],
  settingsMap: Record<string, CaisseBarberSetting>,
  rosterMembers?: RosterMemberAccount[]
): AnnualCaisseRollup {
  const barberList = getCaisseBarbersFromRoster(rosterMembers, entries);
  const byBarber: AnnualCaisseBarberSummary[] = barberList.map((barber) => {
    const yearEntries = entries.filter(
      (e) =>
        matchesCaisseFinancialBarber(e, barber.id, rosterMembers) &&
        getAuthoritativeCaisseEntryDate(e).startsWith(yearYYYY)
    );
    const uniqueDates = Array.from(
      new Set(yearEntries.map((e) => getAuthoritativeCaisseEntryDate(e)).filter(Boolean))
    );

    let incomeMAD = 0;
    let onlineBankIncomeMAD = 0;
    let grossExpensesMAD = 0;
    let balanceReturnMAD = 0;
    let creditsIssuedMAD = 0;
    let barberNetShareMAD = 0;
    let shopShareMAD = 0;

    for (const d of uniqueDates) {
      const pct = getEffectiveCommissionPercentForDate(barber.id, d, settingsMap);
      const ds = computeBarberDayStats(barber.id, d, yearEntries, pct, rosterMembers);
      incomeMAD += ds.incomeMAD;
      onlineBankIncomeMAD += ds.onlineBankIncomeMAD;
      grossExpensesMAD += ds.grossExpensesMAD;
      balanceReturnMAD += ds.balanceReturnMAD;
      creditsIssuedMAD += ds.creditsIssuedMAD;
      barberNetShareMAD += ds.barberNetShareMAD;
      shopShareMAD += ds.shopShareMAD;
    }

    const expensesMAD = Math.max(0, Math.round(grossExpensesMAD - balanceReturnMAD));
    const roundedIncome = Math.round(incomeMAD);
    const roundedOnlineBank = Math.round(onlineBankIncomeMAD);

    return {
      barberId: barber.id,
      barberName: barber.name,
      arName: barber.arName,
      incomeMAD: roundedIncome,
      onlineBankIncomeMAD: roundedOnlineBank,
      cashIncomeMAD: Math.max(0, roundedIncome - roundedOnlineBank),
      expensesMAD,
      creditsIssuedMAD: Math.round(creditsIssuedMAD),
      barberNetShareMAD: Math.round(barberNetShareMAD),
      shopShareMAD: Math.round(shopShareMAD),
    };
  });

  return {
    year: yearYYYY,
    byBarber,
    grandTotalIncomeMAD: byBarber.reduce((s, b) => s + b.incomeMAD, 0),
    grandTotalOnlineBankIncomeMAD: byBarber.reduce((s, b) => s + b.onlineBankIncomeMAD, 0),
    grandTotalCashIncomeMAD: byBarber.reduce((s, b) => s + b.cashIncomeMAD, 0),
    grandTotalExpensesMAD: byBarber.reduce((s, b) => s + b.expensesMAD, 0),
    grandTotalShopShareMAD: byBarber.reduce((s, b) => s + b.shopShareMAD, 0),
    grandTotalBarberSharesMAD: byBarber.reduce((s, b) => s + b.barberNetShareMAD, 0),
    grandTotalCreditsIssuedMAD: byBarber.reduce((s, b) => s + b.creditsIssuedMAD, 0),
  };
}

// ---------- Manual-Only Open Monthly & Annual Cycles + Report Snapshots ----------

export interface OpenPeriodReportBarberPreview {
  barberId: CaisseBarberId;
  barberName: string;
  arName: string;
  color: string;
  commissionPercent: number;
  incomeMAD: number;
  onlineBankIncomeMAD: number;
  cashIncomeMAD: number;
  expensesMAD: number;
  creditsIssuedMAD: number;
  openCreditsMAD: number;
  barberNetShareMAD: number;
  shopShareMAD: number;
  carryForwardInMAD: number;
  midPeriodPaidMAD: number;
  currentCycleNetOwedMAD: number;
  entryCount: number;
}

export interface OpenPeriodReportPreview {
  reportType: CaissePeriodReportType;
  lastReport: CaissePeriodReport | null;
  periodStartIso: string;
  periodStartDate: string;
  periodEndDate: string;
  totalShopIncomeMAD: number;
  totalOnlineBankIncomeMAD: number;
  totalCashIncomeMAD: number;
  totalShopShareMAD: number;
  totalBarberSharesMAD: number;
  totalExpensesMAD: number;
  totalCreditsIssuedMAD: number;
  totalOpenCreditsSnapshotMAD: number;
  entryCount: number;
  openEntries: CaisseEntry[];
  byBarber: OpenPeriodReportBarberPreview[];
}

export function computeOpenPeriodReportPreview(params: {
  reportType: CaissePeriodReportType;
  entries: CaisseEntry[];
  settingsMap: Record<string, CaisseBarberSetting>;
  periodReports: CaissePeriodReport[];
  cycles?: CaisseCycleSettlement[];
  rosterMembers?: RosterMemberAccount[];
  manualCredits?: ClientCreditRecord[];
  referenceDate?: string;
}): OpenPeriodReportPreview {
  const {
    reportType,
    entries,
    settingsMap,
    periodReports,
    cycles = [],
    rosterMembers,
    manualCredits,
    referenceDate = getSalonBusinessDate(),
  } = params;

  const matchingReports = periodReports
    .filter((r) => r.reportType === reportType)
    .sort((a, b) => safeCompareDesc(a.settledThroughIso, b.settledThroughIso));
  const lastReport = matchingReports[0] || null;

  const isAfterLastReport = (e: CaisseEntry): boolean => {
    if (!lastReport) return true;
    const rawDate = asDateString(e.date, '');
    const authDate = getAuthoritativeCaisseEntryDate(e);
    if (
      isCaisseEntryClockSkewed(e) &&
      !hasReliableServerTimestamp(e) &&
      rawDate &&
      rawDate < '2026-01-01'
    ) {
      return true;
    }
    const eIso = getAuthoritativeCaisseEntryIso(e);
    if (
      !hasReliableServerTimestamp(e) &&
      eIso < '2026-01-01' &&
      authDate >= '2026-01-01' &&
      lastReport.settledThroughDate
    ) {
      return authDate > lastReport.settledThroughDate;
    }
    if (eIso && lastReport.settledThroughIso) {
      return eIso > lastReport.settledThroughIso;
    }
    return lastReport.settledThroughDate
      ? authDate > lastReport.settledThroughDate
      : true;
  };

  const barberList = getCaisseBarbersFromRoster(rosterMembers, entries);

  let openEntries: CaisseEntry[] = [];
  if (lastReport) {
    openEntries = entries.filter(isAfterLastReport);
  } else if (reportType === 'monthly' && cycles.length > 0) {
    openEntries = entries.filter((e) => {
      const resolvedId = resolveCaisseBarberId(e.barberId, e.barberName, rosterMembers);
      const barberCycles = cycles.filter((c) =>
        matchesCaisseBarber(c.barberId, c.barberName, resolvedId, rosterMembers)
      );
      return !isEntrySettledByCycles(e, barberCycles);
    });
  } else {
    openEntries = [...entries];
  }

  const caisseOpenCreditsAll = entries.reduce(
    (acc, e) => acc + getEffectiveCaisseCreditRemaining(e),
    0
  );
  const manualOpenCreditsAll = (manualCredits || [])
    .filter((r) => r.status !== 'paid' && (Number(r.amountOwedMAD) || 0) > 0)
    .reduce((acc, r) => acc + Math.max(0, Number(r.amountOwedMAD) || 0), 0);
  const totalOpenCreditsSnapshotMAD = Math.round(caisseOpenCreditsAll + manualOpenCreditsAll);

  const byBarber: OpenPeriodReportBarberPreview[] = barberList.map((barber) => {
    const barberCycles = cycles.filter((c) =>
      matchesCaisseBarber(c.barberId, c.barberName, barber.id, rosterMembers)
    );
    const barberEntries = openEntries.filter((e) =>
      matchesCaisseFinancialBarber(e, barber.id, rosterMembers)
    );
    const summary = summarizeBarberEntriesWithSettings(
      barber.id,
      barberEntries,
      settingsMap,
      referenceDate,
      rosterMembers
    );
    const cycleBal = computeBarberCycleBalance(
      barber.id,
      entries,
      settingsMap,
      cycles,
      referenceDate,
      manualCredits,
      rosterMembers
    );

    const lastBarberRow = lastReport?.barberBreakdowns.find((r) =>
      matchesCaisseBarber(r.barberId, r.barberName, barber.id, rosterMembers)
    );
    const carryForwardInMAD =
      reportType === 'monthly'
        ? lastReport
          ? lastBarberRow?.carryForwardOutMAD ?? cycleBal.carryForwardMAD
          : cycleBal.carryForwardMAD
        : 0;

    // Track any single-barber payouts already settled inside the current open monthly period
    const midPeriodPaidMAD =
      reportType === 'monthly' && lastReport
        ? barberCycles
            .filter((c) => {
              const rCyc = getAuthoritativeCycleDates(c);
              const cycIso = rCyc.serverIso || asIsoString(c.settledThroughIso, '');
              const confIso = rCyc.serverIso || asIsoString(c.confirmedAt, '');
              return cycIso > lastReport.settledThroughIso && confIso > lastReport.confirmedAt;
            })
            .reduce((sum, c) => sum + (Number(c.barberSharePaidMAD) || 0), 0)
        : 0;

    return {
      barberId: barber.id,
      barberName: barber.name,
      arName: barber.arName,
      color: barber.color,
      commissionPercent: summary.commissionPercent,
      incomeMAD: summary.incomeMAD,
      onlineBankIncomeMAD: summary.onlineBankIncomeMAD,
      cashIncomeMAD: summary.cashIncomeMAD,
      expensesMAD: summary.expensesMAD,
      creditsIssuedMAD: summary.creditsIssuedMAD,
      openCreditsMAD: cycleBal.openCreditsAllTimeMAD,
      barberNetShareMAD: summary.barberNetOwedMAD,
      shopShareMAD: summary.shopShareMAD,
      carryForwardInMAD: Math.round(carryForwardInMAD),
      midPeriodPaidMAD: Math.round(midPeriodPaidMAD),
      currentCycleNetOwedMAD: cycleBal.barberNetOwedMAD,
      entryCount: barberEntries.length,
    };
  });

  const sortedEntryDates = openEntries
    .map((e) => getAuthoritativeCaisseEntryDate(e))
    .filter(Boolean)
    .sort();
  const sortedEntryIsos = openEntries
    .map((e) => getAuthoritativeCaisseEntryIso(e))
    .filter(Boolean)
    .sort();

  const periodStartDate =
    lastReport?.settledThroughDate || sortedEntryDates[0] || referenceDate;
  const periodEndDate =
    sortedEntryDates[sortedEntryDates.length - 1] || referenceDate;
  const periodStartIso =
    lastReport?.settledThroughIso ||
    sortedEntryIsos[0] ||
    new Date(getTrustedNowMs()).toISOString().slice(0, 64);

  return {
    reportType,
    lastReport,
    periodStartIso,
    periodStartDate,
    periodEndDate: periodEndDate >= periodStartDate ? periodEndDate : periodStartDate,
    totalShopIncomeMAD: byBarber.reduce((s, b) => s + b.incomeMAD, 0),
    totalOnlineBankIncomeMAD: byBarber.reduce((s, b) => s + b.onlineBankIncomeMAD, 0),
    totalCashIncomeMAD: byBarber.reduce((s, b) => s + b.cashIncomeMAD, 0),
    totalShopShareMAD: byBarber.reduce((s, b) => s + b.shopShareMAD, 0),
    totalBarberSharesMAD: byBarber.reduce((s, b) => s + b.barberNetShareMAD, 0),
    totalExpensesMAD: byBarber.reduce((s, b) => s + b.expensesMAD, 0),
    totalCreditsIssuedMAD: byBarber.reduce((s, b) => s + b.creditsIssuedMAD, 0),
    totalOpenCreditsSnapshotMAD,
    entryCount: openEntries.length,
    openEntries,
    byBarber,
  };
}

export async function saveCaissePeriodReportSnapshot(params: {
  reportType: CaissePeriodReportType;
  preview: OpenPeriodReportPreview;
  settledThroughIso: string;
  businessDate: string;
  confirmedBy: string;
  barberBreakdownsOverride?: CaissePeriodReportBarberRow[];
  note?: string;
}): Promise<CaissePeriodReport> {
  const {
    reportType,
    preview,
    settledThroughIso,
    businessDate,
    confirmedBy,
    barberBreakdownsOverride,
    note,
  } = params;
  const nowMs = getTrustedNowMs();
  const nowIso = new Date(nowMs).toISOString().slice(0, 64);
  const rand = Math.random().toString(36).slice(2, 6);
  const id = sanitizeId(
    `rep_${reportType}_${nowMs}_${rand}`,
    reportType === 'annual' ? 'rep_ann' : 'rep_mon'
  );

  const breakdowns: CaissePeriodReportBarberRow[] =
    barberBreakdownsOverride ||
    preview.byBarber.map((row) => ({
      barberId: row.barberId,
      barberName: row.barberName,
      arName: row.arName,
      commissionPercent: row.commissionPercent,
      incomeMAD: Math.round(row.incomeMAD),
      onlineBankIncomeMAD: Math.max(0, Math.round(row.onlineBankIncomeMAD)),
      cashIncomeMAD: Math.max(0, Math.round(row.cashIncomeMAD)),
      expensesMAD: Math.round(row.expensesMAD),
      creditsIssuedMAD: Math.round(row.creditsIssuedMAD),
      openCreditsMAD: Math.round(row.openCreditsMAD),
      barberNetShareMAD: Math.round(row.barberNetShareMAD),
      shopShareMAD: Math.round(row.shopShareMAD),
      carryForwardInMAD: Math.round(row.carryForwardInMAD),
      paidMAD: Math.round(row.barberNetShareMAD),
      carryForwardOutMAD: 0,
      balanceResolution: 'none',
      entryCount: row.entryCount,
    }));

  const cleanDate = String(businessDate || getSalonBusinessDate()).slice(0, 20);
  const startDate = String(preview.periodStartDate || cleanDate).slice(0, 20);
  const endDate = String(cleanDate >= startDate ? cleanDate : preview.periodEndDate || startDate).slice(0, 20);
  const periodLabel =
    reportType === 'annual'
      ? `التقرير السنوي (${startDate} → ${endDate})`
      : `التقرير الشهري (${startDate} → ${endDate})`;

  const payload: CaissePeriodReport = {
    id,
    reportType,
    periodLabel: periodLabel.slice(0, 120),
    periodStartIso: String(preview.periodStartIso || nowIso).slice(0, 64),
    settledThroughIso: String(settledThroughIso || nowIso).slice(0, 64),
    periodStartDate: startDate,
    periodEndDate: endDate,
    settledThroughDate: cleanDate,
    totalShopIncomeMAD: Math.round(preview.totalShopIncomeMAD),
    totalOnlineBankIncomeMAD: Math.max(0, Math.round(preview.totalOnlineBankIncomeMAD)),
    totalCashIncomeMAD: Math.max(0, Math.round(preview.totalCashIncomeMAD)),
    totalShopShareMAD: Math.round(preview.totalShopShareMAD),
    totalBarberSharesMAD: Math.round(preview.totalBarberSharesMAD),
    totalExpensesMAD: Math.max(0, Math.round(preview.totalExpensesMAD)),
    totalCreditsIssuedMAD: Math.max(0, Math.round(preview.totalCreditsIssuedMAD)),
    totalOpenCreditsSnapshotMAD: Math.max(0, Math.round(preview.totalOpenCreditsSnapshotMAD)),
    totalPaidToBarbersMAD: breakdowns.reduce((s, r) => s + Math.round(r.paidMAD), 0),
    totalCarryForwardOutMAD: breakdowns.reduce((s, r) => s + Math.round(r.carryForwardOutMAD), 0),
    entryCount: Math.max(0, Math.round(preview.entryCount)),
    barberBreakdowns: breakdowns.slice(0, 50),
    confirmedBy: String(confirmedBy || 'Hassan ait boumlik').trim().slice(0, 100),
    confirmedAt: nowIso,
  };
  if (note && note.trim()) {
    payload.note = note.trim().slice(0, 400);
  }

  const path = `${CAISSE_PERIOD_REPORTS_COLLECTION}/${id}`;
  try {
    await setDoc(doc(db, CAISSE_PERIOD_REPORTS_COLLECTION, id), payload);
    periodReportsCache = sortCaissePeriodReportsDesc([
      payload,
      ...periodReportsCache.filter((r) => r.id !== id),
    ]);
    notifyPeriodReportsListeners();
    emitRealtimeSyncHint('caisse');
    return payload;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function confirmAnnualPeriodSettlement(params: {
  preview: OpenPeriodReportPreview;
  confirmedBy: string;
  businessDate: string;
  note?: string;
}): Promise<CaissePeriodReport> {
  const { preview, confirmedBy, businessDate, note } = params;
  let settledThroughIso = new Date(getTrustedNowMs()).toISOString().slice(0, 64);
  if (preview.lastReport?.settledThroughIso && settledThroughIso <= preview.lastReport.settledThroughIso) {
    const prevMs = Date.parse(preview.lastReport.settledThroughIso);
    if (Number.isFinite(prevMs)) {
      settledThroughIso = new Date(prevMs + 2).toISOString().slice(0, 64);
    }
  }
  for (const e of preview.openEntries) {
    if (e.createdAt && e.createdAt >= settledThroughIso) {
      const eMs = Date.parse(e.createdAt);
      settledThroughIso = Number.isFinite(eMs)
        ? new Date(eMs + 1).toISOString().slice(0, 64)
        : e.createdAt.slice(0, 64);
    }
  }

  return saveCaissePeriodReportSnapshot({
    reportType: 'annual',
    preview,
    settledThroughIso,
    businessDate,
    confirmedBy,
    note,
  });
}

export async function deleteCaissePeriodReport(reportId: string): Promise<void> {
  const path = `${CAISSE_PERIOD_REPORTS_COLLECTION}/${reportId}`;
  try {
    await deleteDoc(doc(db, CAISSE_PERIOD_REPORTS_COLLECTION, reportId));
    periodReportsCache = periodReportsCache.filter((r) => r.id !== reportId);
    notifyPeriodReportsListeners();
    emitRealtimeSyncHint('caisse');
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ---------- Single Authoritative Open Daily Cycle & Shop Drawer Engine ----------

export interface BarberOpenDailyStats extends BarberDayStats {
  lastDailyCloseIso: string | null;
  lastDailyCloseDate: string | null;
  lastClosedIncomeMAD: number;
  lastClosedExpensesMAD: number;
  lastClosedShopShareMAD: number;
  isDailySettledClean: boolean;
  includedDates: string[];
  isMultiDayWindow: boolean;
  hasClockSkew: boolean;
  openEntries: CaisseEntry[];
}

/**
 * Single Source of Truth for a barber's open daily cycle ("الدورة اليومية المفتوحة").
 * Anchored strictly to the barber's last "تصفية الحساب اليومي" timestamp (`intakeClosed`),
 * NOT to any scheduled clock hour or automatic rollover. Resets cleanly to 0 only when daily settlement runs.
 */
export function computeBarberOpenDailyStats(params: {
  barberId: CaisseBarberId;
  entries: CaisseEntry[];
  settingsMap: Record<string, CaisseBarberSetting>;
  settlementsMap?: Record<string, CaisseDailySettlement>;
  cycles: CaisseCycleSettlement[];
  rosterMembers?: RosterMemberAccount[];
  referenceDate?: string;
}): BarberOpenDailyStats {
  const {
    barberId,
    entries,
    settingsMap,
    settlementsMap,
    cycles,
    rosterMembers,
    referenceDate = getSalonBusinessDate(),
  } = params;

  const barberCycles = cycles.filter((c) =>
    matchesCaisseBarber(c.barberId, c.barberName, barberId, rosterMembers)
  );
  const lastClose = getBarberLastDailyCloseInfo(barberId, settlementsMap, rosterMembers);

  const openEntries = entries.filter((e) => {
    if (!matchesCaisseFinancialBarber(e, barberId, rosterMembers)) return false;
    if (isTrialCaisseEntry(e)) return false;
    if (lastClose.closedIso) {
      const rawDate = asDateString(e.date, '');
      const authDate = getAuthoritativeCaisseEntryDate(e);
      if (
        isCaisseEntryClockSkewed(e) &&
        !hasReliableServerTimestamp(e) &&
        rawDate &&
        rawDate < '2026-01-01'
      ) {
        return true;
      }
      const entryIso = getAuthoritativeCaisseEntryIso(e);
      if (
        !hasReliableServerTimestamp(e) &&
        entryIso < '2026-01-01' &&
        authDate >= '2026-01-01' &&
        lastClose.closedDate
      ) {
        return authDate > lastClose.closedDate;
      }
      if (entryIso) {
        return entryIso > lastClose.closedIso;
      }
      return lastClose.closedDate
        ? authDate > lastClose.closedDate
        : true;
    }
    return !isEntrySettledByCycles(e, barberCycles);
  });

  const uniqueDates = Array.from(
    new Set(openEntries.map((e) => getAuthoritativeCaisseEntryDate(e)).filter(Boolean))
  ).sort();
  const hasClockSkew = openEntries.some((e) => isCaisseEntryClockSkewed(e));
  let directIncomeMAD = 0;
  let repaymentIncomeMAD = 0;
  let onlineBankIncomeMAD = 0;
  let clientDepositMAD = 0;
  let cashClientDepositMAD = 0;
  let onlineBankClientDepositMAD = 0;
  let creditsIssuedMAD = 0;
  let grossExpensesMAD = 0;
  let balanceReturnMAD = 0;
  let floatInMAD = 0;
  let floatOutMAD = 0;
  let floatMAD = 0;
  let barberAdjustmentMAD = 0;
  let incomeMAD = 0;
  let barberGrossShareMAD = 0;
  let barberNetShareMAD = 0;
  let shopShareMAD = 0;
  let drawerCashMAD = 0;

  for (const d of uniqueDates) {
    const dayPct = getEffectiveCommissionPercentForDate(barberId, d, settingsMap);
    const ds = computeBarberDayStats(barberId, d, openEntries, dayPct, rosterMembers);
    directIncomeMAD += ds.directIncomeMAD;
    repaymentIncomeMAD += ds.repaymentIncomeMAD;
    onlineBankIncomeMAD += ds.onlineBankIncomeMAD;
    clientDepositMAD += ds.clientDepositMAD;
    cashClientDepositMAD += ds.cashClientDepositMAD;
    onlineBankClientDepositMAD += ds.onlineBankClientDepositMAD;
    creditsIssuedMAD += ds.creditsIssuedMAD;
    grossExpensesMAD += ds.grossExpensesMAD;
    balanceReturnMAD += ds.balanceReturnMAD;
    floatInMAD += ds.floatInMAD;
    floatOutMAD += ds.floatOutMAD;
    floatMAD += ds.floatMAD;
    barberAdjustmentMAD += ds.barberAdjustmentMAD;
    incomeMAD += ds.incomeMAD;
    barberGrossShareMAD += ds.barberGrossShareMAD;
    barberNetShareMAD += ds.barberNetShareMAD;
    shopShareMAD += ds.shopShareMAD;
    drawerCashMAD += ds.drawerCashMAD;
  }

  const expensesMAD = Math.max(0, Math.round(grossExpensesMAD - balanceReturnMAD));
  const roundedOnlineBank = Math.round(onlineBankIncomeMAD);
  const roundedIncome = Math.round(incomeMAD);
  const pct = getEffectiveCommissionPercentForDate(barberId, referenceDate, settingsMap);

  return {
    barberId,
    date: referenceDate,
    incomeMAD: roundedIncome,
    directIncomeMAD: Math.round(directIncomeMAD),
    repaymentIncomeMAD: Math.round(repaymentIncomeMAD),
    onlineBankIncomeMAD: roundedOnlineBank,
    cashIncomeMAD: Math.max(0, roundedIncome - roundedOnlineBank),
    clientDepositMAD: Math.round(clientDepositMAD),
    cashClientDepositMAD: Math.round(cashClientDepositMAD),
    onlineBankClientDepositMAD: Math.round(onlineBankClientDepositMAD),
    creditsIssuedMAD: Math.round(creditsIssuedMAD),
    grossExpensesMAD: Math.round(grossExpensesMAD),
    balanceReturnMAD: Math.round(balanceReturnMAD),
    expensesMAD,
    floatInMAD: Math.round(floatInMAD),
    floatOutMAD: Math.round(floatOutMAD),
    floatMAD: Math.round(floatMAD),
    barberAdjustmentMAD: Math.round(barberAdjustmentMAD),
    commissionPercent: pct,
    extraPercentAbove50: Math.max(0, pct - 50),
    barberGrossShareMAD: Math.round(barberGrossShareMAD),
    barberNetShareMAD: Math.round(barberNetShareMAD),
    shopShareMAD: Math.round(shopShareMAD),
    drawerCashMAD: Math.round(drawerCashMAD),
    entryCount: openEntries.length,
    lastDailyCloseIso: lastClose.closedIso,
    lastDailyCloseDate: lastClose.closedDate,
    lastClosedIncomeMAD: Number(lastClose.settlement?.grossIntakeClosedMAD) || 0,
    lastClosedExpensesMAD: Number(lastClose.settlement?.expensesMAD) || 0,
    lastClosedShopShareMAD: Number(lastClose.settlement?.shopShareMAD) || 0,
    isDailySettledClean: Boolean(lastClose.closedIso && openEntries.length === 0),
    includedDates: uniqueDates,
    isMultiDayWindow: uniqueDates.length > 1,
    hasClockSkew,
    openEntries,
  };
}

export interface ShopDrawerBarberRow {
  barberId: CaisseBarberId;
  barberName: string;
  arName: string;
  color: string;
  floatInMAD: number;
  floatOutMAD: number;
  floatMAD: number;
  directIncomeMAD: number;
  repaymentIncomeMAD: number;
  onlineBankIncomeMAD: number;
  cashIncomeMAD: number;
  clientDepositMAD: number;
  cashClientDepositMAD: number;
  onlineBankClientDepositMAD: number;
  incomeMAD: number;
  grossExpensesMAD: number;
  balanceReturnMAD: number;
  expensesMAD: number;
  barberGrossShareMAD: number;
  shopShareMAD: number;
  barberNetShareMAD: number;
  netDrawerContributionMAD: number;
  entryCount: number;
  isDailySettledClean?: boolean;
}

export interface ShopDrawerSummary {
  scope: 'open_daily' | 'open_cycle' | 'day';
  date?: string;
  totalFloatInMAD: number;
  totalFloatOutMAD: number;
  totalFloatMAD: number;
  totalDirectIncomeMAD: number;
  totalRepaymentIncomeMAD: number;
  totalOnlineBankIncomeMAD: number;
  totalCashIncomeMAD: number;
  totalClientDepositMAD: number;
  totalCashClientDepositMAD: number;
  totalOnlineBankClientDepositMAD: number;
  totalIncomeMAD: number;
  totalExpensesMAD: number;
  totalBalanceReturnMAD: number;
  totalShopShareMAD: number;
  netTotalMAD: number;
  entryCount: number;
  byBarber: ShopDrawerBarberRow[];
}

export function computeShopDrawerTotals(params: {
  entries: CaisseEntry[];
  settingsMap: Record<string, CaisseBarberSetting>;
  cycles: CaisseCycleSettlement[];
  rosterMembers?: RosterMemberAccount[];
  scope: 'open_daily' | 'open_cycle' | 'day';
  date?: string;
  settlementsMap?: Record<string, CaisseDailySettlement>;
  respectDailyIntakeClose?: boolean;
}): ShopDrawerSummary {
  const {
    entries,
    settingsMap,
    cycles,
    rosterMembers,
    scope,
    date = getSalonBusinessDate(),
    settlementsMap,
    respectDailyIntakeClose = false,
  } = params;

  const barberList = getCaisseBarbersFromRoster(rosterMembers, entries);

  const byBarber: ShopDrawerBarberRow[] = barberList.map((barber) => {
    if (scope === 'open_daily' || (scope === 'open_cycle' && respectDailyIntakeClose)) {
      const openStats = computeBarberOpenDailyStats({
        barberId: barber.id,
        entries,
        settingsMap,
        settlementsMap,
        cycles,
        rosterMembers,
        referenceDate: date,
      });
      return {
        barberId: barber.id,
        barberName: barber.name,
        arName: barber.arName,
        color: barber.color,
        floatInMAD: openStats.floatInMAD,
        floatOutMAD: openStats.floatOutMAD,
        floatMAD: openStats.floatMAD,
        directIncomeMAD: openStats.directIncomeMAD,
        repaymentIncomeMAD: openStats.repaymentIncomeMAD,
        onlineBankIncomeMAD: openStats.onlineBankIncomeMAD,
        cashIncomeMAD: openStats.cashIncomeMAD,
        clientDepositMAD: openStats.clientDepositMAD,
        cashClientDepositMAD: openStats.cashClientDepositMAD,
        onlineBankClientDepositMAD: openStats.onlineBankClientDepositMAD,
        incomeMAD: openStats.incomeMAD,
        grossExpensesMAD: openStats.grossExpensesMAD,
        balanceReturnMAD: openStats.balanceReturnMAD,
        expensesMAD: openStats.expensesMAD,
        barberGrossShareMAD: openStats.barberGrossShareMAD,
        shopShareMAD: openStats.shopShareMAD,
        barberNetShareMAD: openStats.barberNetShareMAD,
        netDrawerContributionMAD: openStats.drawerCashMAD,
        entryCount: openStats.entryCount,
        isDailySettledClean: openStats.isDailySettledClean,
      };
    }

    const barberCycles = cycles.filter((c) =>
      matchesCaisseBarber(c.barberId, c.barberName, barber.id, rosterMembers)
    );
    const scopedEntries = entries.filter((e) => {
      if (!matchesCaisseFinancialBarber(e, barber.id, rosterMembers)) {
        return false;
      }
      if (scope === 'day') {
        if (getAuthoritativeCaisseEntryDate(e) !== date) return false;
        if (respectDailyIntakeClose && settlementsMap) {
          const daySettlement = findBarberDaySettlement(
            barber.id,
            date,
            settlementsMap,
            rosterMembers
          );
          if (daySettlement?.intakeClosed) {
            const closedIso =
              daySettlement.confirmedAt || daySettlement.updatedAt || null;
            const entryIso = getAuthoritativeCaisseEntryIso(e);
            if (!closedIso || entryIso <= closedIso) return false;
          }
        }
        return true;
      }
      return !isEntrySettledByCycles(e, barberCycles);
    });

    const uniqueDates = Array.from(
      new Set(scopedEntries.map((e) => getAuthoritativeCaisseEntryDate(e)).filter(Boolean))
    ).sort();
    let floatInMAD = 0;
    let floatOutMAD = 0;
    let floatMAD = 0;
    let directIncomeMAD = 0;
    let repaymentIncomeMAD = 0;
    let onlineBankIncomeMAD = 0;
    let clientDepositMAD = 0;
    let cashClientDepositMAD = 0;
    let onlineBankClientDepositMAD = 0;
    let incomeMAD = 0;
    let grossExpensesMAD = 0;
    let balanceReturnMAD = 0;
    let barberGrossShareMAD = 0;
    let shopShareMAD = 0;
    let barberNetShareMAD = 0;

    for (const d of uniqueDates) {
      const pct = getEffectiveCommissionPercentForDate(barber.id, d, settingsMap);
      const ds = computeBarberDayStats(barber.id, d, scopedEntries, pct, rosterMembers);
      floatInMAD += ds.floatInMAD;
      floatOutMAD += ds.floatOutMAD;
      floatMAD += ds.floatMAD;
      directIncomeMAD += ds.directIncomeMAD;
      repaymentIncomeMAD += ds.repaymentIncomeMAD;
      onlineBankIncomeMAD += ds.onlineBankIncomeMAD;
      clientDepositMAD += ds.clientDepositMAD;
      cashClientDepositMAD += ds.cashClientDepositMAD;
      onlineBankClientDepositMAD += ds.onlineBankClientDepositMAD;
      incomeMAD += ds.incomeMAD;
      grossExpensesMAD += ds.grossExpensesMAD;
      balanceReturnMAD += ds.balanceReturnMAD;
      barberGrossShareMAD += ds.barberGrossShareMAD;
      shopShareMAD += ds.shopShareMAD;
      barberNetShareMAD += ds.barberNetShareMAD;
    }

    const expensesMAD = Math.max(0, Math.round(grossExpensesMAD - balanceReturnMAD));
    const roundedOnlineBank = Math.round(onlineBankIncomeMAD);
    const roundedIncome = Math.round(incomeMAD);

    return {
      barberId: barber.id,
      barberName: barber.name,
      arName: barber.arName,
      color: barber.color,
      floatInMAD: Math.round(floatInMAD),
      floatOutMAD: Math.round(floatOutMAD),
      floatMAD: Math.round(floatMAD),
      directIncomeMAD: Math.round(directIncomeMAD),
      repaymentIncomeMAD: Math.round(repaymentIncomeMAD),
      onlineBankIncomeMAD: roundedOnlineBank,
      cashIncomeMAD: Math.max(0, roundedIncome - roundedOnlineBank),
      clientDepositMAD: Math.round(clientDepositMAD),
      cashClientDepositMAD: Math.round(cashClientDepositMAD),
      onlineBankClientDepositMAD: Math.round(onlineBankClientDepositMAD),
      incomeMAD: roundedIncome,
      grossExpensesMAD: Math.round(grossExpensesMAD),
      balanceReturnMAD: Math.round(balanceReturnMAD),
      expensesMAD,
      barberGrossShareMAD: Math.round(barberGrossShareMAD),
      shopShareMAD: Math.round(shopShareMAD),
      barberNetShareMAD: Math.round(barberNetShareMAD),
      netDrawerContributionMAD: Math.round(
        floatMAD +
          incomeMAD -
          roundedOnlineBank +
          cashClientDepositMAD -
          grossExpensesMAD +
          balanceReturnMAD
      ),
      entryCount: scopedEntries.length,
    };
  });

  const totalFloatInMAD = byBarber.reduce((s, r) => s + r.floatInMAD, 0);
  const totalFloatOutMAD = byBarber.reduce((s, r) => s + r.floatOutMAD, 0);
  const totalFloatMAD = byBarber.reduce((s, r) => s + r.floatMAD, 0);
  const totalDirectIncomeMAD = byBarber.reduce((s, r) => s + r.directIncomeMAD, 0);
  const totalRepaymentIncomeMAD = byBarber.reduce((s, r) => s + r.repaymentIncomeMAD, 0);
  const totalOnlineBankIncomeMAD = byBarber.reduce((s, r) => s + r.onlineBankIncomeMAD, 0);
  const totalCashIncomeMAD = byBarber.reduce((s, r) => s + r.cashIncomeMAD, 0);
  const totalClientDepositMAD = byBarber.reduce((s, r) => s + r.clientDepositMAD, 0);
  const totalCashClientDepositMAD = byBarber.reduce((s, r) => s + r.cashClientDepositMAD, 0);
  const totalOnlineBankClientDepositMAD = byBarber.reduce(
    (s, r) => s + r.onlineBankClientDepositMAD,
    0
  );
  const totalIncomeMAD = byBarber.reduce((s, r) => s + r.incomeMAD, 0);
  const totalExpensesMAD = byBarber.reduce((s, r) => s + r.expensesMAD, 0);
  const totalBalanceReturnMAD = byBarber.reduce((s, r) => s + r.balanceReturnMAD, 0);
  const totalShopShareMAD = byBarber.reduce((s, r) => s + r.shopShareMAD, 0);
  const netTotalMAD = byBarber.reduce((s, r) => s + r.netDrawerContributionMAD, 0);
  const entryCount = byBarber.reduce((s, r) => s + r.entryCount, 0);

  return {
    scope,
    date: scope === 'day' ? date : undefined,
    totalFloatInMAD,
    totalFloatOutMAD,
    totalFloatMAD,
    totalDirectIncomeMAD,
    totalRepaymentIncomeMAD,
    totalOnlineBankIncomeMAD,
    totalCashIncomeMAD,
    totalClientDepositMAD,
    totalCashClientDepositMAD,
    totalOnlineBankClientDepositMAD,
    totalIncomeMAD,
    totalExpensesMAD,
    totalBalanceReturnMAD,
    totalShopShareMAD,
    netTotalMAD: Math.round(netTotalMAD),
    entryCount,
    byBarber,
  };
}

// ---------- Caisse Entry Edit/Delete Change Requests (Master Admin Hassan Approval) ----------

let entryRequestsCache: CaisseEntryChangeRequest[] = [];
let hasEntryRequestsHydrated = false;
const entryRequestsListeners = new Set<(reqs: CaisseEntryChangeRequest[]) => void>();
let entryRequestsUnsub: (() => void) | null = null;
let entryRequestsRefreshUnsub: (() => void) | null = null;

function coerceCaisseEntryRequestDoc(rawInput: unknown, docId: string): CaisseEntryChangeRequest {
  const raw = (rawInput && typeof rawInput === 'object' ? rawInput : {}) as Record<string, unknown>;
  const id = asStr(raw.id, docId) || docId;
  const createdAt = asIsoString(raw.createdAt, '') || asIsoString(raw.updatedAt, '');
  const updatedAt = asIsoString(raw.updatedAt, createdAt);
  return {
    id,
    entryId: asStr(raw.entryId, ''),
    requestKind: raw.requestKind === 'delete' ? 'delete' : 'edit',
    barberId: asStr(raw.barberId, 'hassan'),
    barberName: asStr(raw.barberName, 'Hassan ait boumlik'),
    entryDate: asDateString(raw.entryDate, ''),
    originalAmountMAD: asFiniteNum(raw.originalAmountMAD, 0),
    originalType: (asStr(raw.originalType, 'income') || 'income') as CaisseEntryType,
    originalNote: raw.originalNote !== undefined ? asStr(raw.originalNote, '') : undefined,
    proposedAmountMAD:
      raw.proposedAmountMAD !== undefined ? asFiniteNum(raw.proposedAmountMAD, 0) : undefined,
    proposedNote: raw.proposedNote !== undefined ? asStr(raw.proposedNote, '') : undefined,
    proposedBarberId:
      raw.proposedBarberId !== undefined ? asStr(raw.proposedBarberId, '') : undefined,
    proposedBarberName:
      raw.proposedBarberName !== undefined ? asStr(raw.proposedBarberName, '') : undefined,
    proposedType:
      raw.proposedType !== undefined ? (asStr(raw.proposedType, 'income') as CaisseEntryType) : undefined,
    proposedPaymentMethod:
      raw.proposedPaymentMethod === 'online_bank'
        ? 'online_bank'
        : raw.proposedPaymentMethod === 'cash'
        ? 'cash'
        : undefined,
    reason: raw.reason !== undefined ? asStr(raw.reason, '') : undefined,
    status: (asStr(raw.status, 'pending') || 'pending') as CaisseEntryRequestStatus,
    requestedByRole: (asStr(raw.requestedByRole, 'caisse') || 'caisse') as StaffRole,
    requestedByName: asStr(raw.requestedByName, 'Staff'),
    reviewerNote: raw.reviewerNote !== undefined ? asStr(raw.reviewerNote, '') : undefined,
    reviewedBy: raw.reviewedBy !== undefined ? asStr(raw.reviewedBy, '') : undefined,
    reviewedAt: raw.reviewedAt !== undefined ? asIsoString(raw.reviewedAt, '') : undefined,
    createdAt,
    updatedAt,
    firestoreServerCreatedAt:
      raw.firestoreServerCreatedAt !== undefined && raw.firestoreServerCreatedAt !== null
        ? asIsoString(raw.firestoreServerCreatedAt, '') || undefined
        : undefined,
  };
}

function sortEntryRequestsDesc(list: CaisseEntryChangeRequest[]): CaisseEntryChangeRequest[] {
  return [...list].sort((a, b) => {
    const cmp = safeCompareDesc(a.createdAt || a.updatedAt, b.createdAt || b.updatedAt);
    if (cmp !== 0) return cmp;
    return safeCompareDesc(a.id, b.id);
  });
}

function notifyEntryRequestsListeners() {
  entryRequestsListeners.forEach((cb) => {
    try {
      cb(entryRequestsCache);
    } catch (err) {
      console.warn('Caisse entry requests listener error:', err);
    }
  });
}

function ensureEntryRequestsListener() {
  const pendingEntryRequestsQuery = query(
    collection(db, CAISSE_ENTRY_REQUESTS_COLLECTION),
    where('status', '==', 'pending'),
    limit(100)
  );
  if (!entryRequestsRefreshUnsub) {
    entryRequestsRefreshUnsub = registerRealtimeRefreshHandler(
      'caisse_entry_requests',
      'caisse',
      async () => {
        if (entryRequestsListeners.size === 0) return;
        if (isQuotaSoftCapReached()) return;
        ensureEntryRequestsListener();
        try {
          const snap = await (async () => {
            try {
              return await getDocsFromServer(pendingEntryRequestsQuery);
            } catch {
              return await getDocs(pendingEntryRequestsQuery);
            }
          })();
          recordFirestoreRead(snap.docs.length, 'entry_reqs_refresh');
          entryRequestsCache = sortEntryRequestsDesc(
            snap.docs.map((d) => coerceCaisseEntryRequestDoc(d.data({ serverTimestamps: 'estimate' }), d.id))
          );
          hasEntryRequestsHydrated = true;
          notifyEntryRequestsListeners();
        } catch (err) {
          console.warn('Caisse entry requests refresh warning:', err);
        }
      }
    );
  }
  if (entryRequestsUnsub) return;

  entryRequestsUnsub = onSnapshot(
    pendingEntryRequestsQuery,
    (snapshot) => {
      resetResilientRetry('caisse_entry_requests');
      if (!snapshot.metadata?.fromCache) {
        recordFirestoreRead(snapshot.docs.length, 'entry_reqs_stream', true);
      }
      entryRequestsCache = sortEntryRequestsDesc(
        snapshot.docs.map((d) => coerceCaisseEntryRequestDoc(d.data({ serverTimestamps: 'estimate' }), d.id))
      );
      hasEntryRequestsHydrated = true;
      notifyEntryRequestsListeners();
    },
    (error) => {
      if (entryRequestsUnsub) {
        try {
          entryRequestsUnsub();
        } catch {
          // Ignore
        }
        entryRequestsUnsub = null;
      }
      scheduleResilientRetry(
        'caisse_entry_requests',
        () => entryRequestsListeners.size > 0,
        () => ensureEntryRequestsListener(),
        error
      );
    }
  );
}

export function subscribeToCaisseEntryRequests(
  cb: (reqs: CaisseEntryChangeRequest[]) => void
): () => void {
  entryRequestsListeners.add(cb);
  ensureEntryRequestsListener();
  if (hasEntryRequestsHydrated) cb(entryRequestsCache);
  return () => {
    entryRequestsListeners.delete(cb);
    if (entryRequestsListeners.size === 0) {
      resetResilientRetry('caisse_entry_requests');
      if (entryRequestsUnsub) {
        entryRequestsUnsub();
        entryRequestsUnsub = null;
      }
      if (entryRequestsRefreshUnsub) {
        entryRequestsRefreshUnsub();
        entryRequestsRefreshUnsub = null;
      }
      hasEntryRequestsHydrated = false;
    }
  };
}

export function useCaisseEntryRequests(enabled = true): CaisseEntryChangeRequest[] {
  const [reqs, setReqs] = useState<CaisseEntryChangeRequest[]>(() =>
    enabled ? entryRequestsCache : []
  );
  useEffect(() => {
    if (!enabled) {
      setReqs([]);
      return;
    }
    return subscribeToCaisseEntryRequests(setReqs);
  }, [enabled]);
  return reqs;
}

export async function submitCaisseEntryChangeRequest(params: {
  entry: CaisseEntry;
  requestKind: CaisseEntryRequestKind;
  requestedByRole: StaffRole;
  requestedByName: string;
  proposedAmountMAD?: number;
  proposedNote?: string;
  proposedBarberId?: CaisseBarberId;
  proposedBarberName?: string;
  proposedType?: CaisseEntryType;
  proposedPaymentMethod?: PaymentMethod;
  reason?: string;
}): Promise<CaisseEntryChangeRequest> {
  const nowIso = getTrustedNowIso().slice(0, 64);
  const id = sanitizeId(
    `creq_${getTrustedNowMs()}_${Math.random().toString(36).slice(2, 6)}`,
    'creq'
  );
  const payload: CaisseEntryChangeRequest = {
    id,
    entryId: sanitizeId(params.entry.id, 'ce'),
    requestKind: params.requestKind,
    barberId: params.entry.barberId,
    barberName: String(params.entry.barberName || params.entry.barberId).trim().slice(0, 100),
    entryDate: String(params.entry.date || getSalonBusinessDate()).slice(0, 20),
    originalAmountMAD: clampAmount(params.entry.amountPaidMAD),
    originalType: params.entry.type,
    status: 'pending',
    requestedByRole: params.requestedByRole,
    requestedByName: String(params.requestedByName || 'Caisse').trim().slice(0, 100),
    createdAt: nowIso,
    updatedAt: nowIso,
  };
  if (params.entry.note && params.entry.note.trim()) {
    payload.originalNote = params.entry.note.trim().slice(0, 400);
  }
  if (params.requestKind === 'edit') {
    if (params.proposedAmountMAD !== undefined) {
      payload.proposedAmountMAD = clampAmount(params.proposedAmountMAD);
    }
    if (params.proposedNote !== undefined && params.proposedNote.trim()) {
      payload.proposedNote = params.proposedNote.trim().slice(0, 400);
    }
    if (params.proposedBarberId) {
      payload.proposedBarberId = params.proposedBarberId;
    }
    if (params.proposedBarberName && params.proposedBarberName.trim()) {
      payload.proposedBarberName = params.proposedBarberName.trim().slice(0, 100);
    }
    if (params.proposedType) {
      payload.proposedType = params.proposedType;
    }
    if (params.proposedPaymentMethod) {
      payload.proposedPaymentMethod = params.proposedPaymentMethod;
    }
  }
  if (params.reason && params.reason.trim()) {
    payload.reason = params.reason.trim().slice(0, 400);
  }

  const path = `${CAISSE_ENTRY_REQUESTS_COLLECTION}/${id}`;
  try {
    await setDoc(doc(db, CAISSE_ENTRY_REQUESTS_COLLECTION, id), {
      ...payload,
      firestoreServerCreatedAt: serverTimestamp(),
    });
    entryRequestsCache = sortEntryRequestsDesc([
      payload,
      ...entryRequestsCache.filter((r) => r.id !== id),
    ]);
    hasEntryRequestsHydrated = true;
    notifyEntryRequestsListeners();
    emitRealtimeSyncHint('caisse');
    return payload;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function approveCaisseEntryChangeRequest(params: {
  request: CaisseEntryChangeRequest;
  entry?: CaisseEntry;
  reviewedBy: string;
  reviewerNote?: string;
  rosterMembers?: RosterMemberAccount[];
}): Promise<void> {
  const { request, entry, reviewedBy, reviewerNote, rosterMembers } = params;
  const nowIso = getTrustedNowIso().slice(0, 64);
  const cleanReviewer = String(reviewedBy || 'Hassan ait boumlik').trim().slice(0, 100);

  if (request.requestKind === 'delete') {
    await deleteCaisseEntry(request.entryId);
    await resyncBarberDayArchiveAndSettlement({
      barberId: request.barberId,
      date: request.entryDate,
      rosterMembers,
    });
  } else {
    const nextBarberId = request.proposedBarberId || request.barberId;
    const nextBarberMeta = getCaisseBarberMeta(nextBarberId, rosterMembers);
    const nextAmount =
      request.proposedAmountMAD !== undefined
        ? clampAmount(request.proposedAmountMAD)
        : clampAmount(entry?.amountPaidMAD ?? request.originalAmountMAD);
    const nextExpected =
      entry && entry.creditAmountMAD > 0
        ? clampAmount(nextAmount + (Number(entry.creditAmountMAD) || 0))
        : nextAmount;

    await updateCaisseEntry(request.entryId, {
      barberId: nextBarberId,
      barberName: request.proposedBarberName || nextBarberMeta.name,
      ...(request.proposedType ? { type: request.proposedType } : {}),
      amountPaidMAD: nextAmount,
      expectedAmountMAD: nextExpected,
      note: request.proposedNote !== undefined ? request.proposedNote : entry?.note || '',
      ...(request.proposedPaymentMethod
        ? { paymentMethod: request.proposedPaymentMethod }
        : {}),
    });

    await resyncBarberDayArchiveAndSettlement({
      barberId: request.barberId,
      date: request.entryDate,
      rosterMembers,
    });
    if (nextBarberId !== request.barberId) {
      await resyncBarberDayArchiveAndSettlement({
        barberId: nextBarberId,
        date: request.entryDate,
        rosterMembers,
      });
    }
  }

  const updatePayload: Record<string, unknown> = {
    status: 'approved',
    reviewedBy: cleanReviewer,
    reviewedAt: nowIso,
    updatedAt: nowIso,
  };
  if (reviewerNote !== undefined) {
    const cleanNote = reviewerNote.trim().slice(0, 400);
    updatePayload.reviewerNote = cleanNote ? cleanNote : deleteField();
  }

  const path = `${CAISSE_ENTRY_REQUESTS_COLLECTION}/${request.id}`;
  try {
    await updateDoc(doc(db, CAISSE_ENTRY_REQUESTS_COLLECTION, request.id), updatePayload);
    entryRequestsCache = sortEntryRequestsDesc(
      entryRequestsCache.map((r) =>
        r.id === request.id
          ? {
              ...r,
              status: 'approved',
              reviewedBy: cleanReviewer,
              reviewedAt: nowIso,
              updatedAt: nowIso,
              ...(reviewerNote?.trim() ? { reviewerNote: reviewerNote.trim().slice(0, 400) } : {}),
            }
          : r
      )
    );
    notifyEntryRequestsListeners();
    emitRealtimeSyncHint('caisse');
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function rejectCaisseEntryChangeRequest(params: {
  requestId: string;
  reviewedBy: string;
  reviewerNote?: string;
}): Promise<void> {
  const nowIso = getTrustedNowIso().slice(0, 64);
  const cleanReviewer = String(params.reviewedBy || 'Hassan ait boumlik').trim().slice(0, 100);
  const updatePayload: Record<string, unknown> = {
    status: 'rejected',
    reviewedBy: cleanReviewer,
    reviewedAt: nowIso,
    updatedAt: nowIso,
  };
  if (params.reviewerNote !== undefined) {
    const cleanNote = params.reviewerNote.trim().slice(0, 400);
    updatePayload.reviewerNote = cleanNote ? cleanNote : deleteField();
  }

  const path = `${CAISSE_ENTRY_REQUESTS_COLLECTION}/${params.requestId}`;
  try {
    await updateDoc(doc(db, CAISSE_ENTRY_REQUESTS_COLLECTION, params.requestId), updatePayload);
    entryRequestsCache = sortEntryRequestsDesc(
      entryRequestsCache.map((r) =>
        r.id === params.requestId
          ? {
              ...r,
              status: 'rejected',
              reviewedBy: cleanReviewer,
              reviewedAt: nowIso,
              updatedAt: nowIso,
              ...(params.reviewerNote?.trim()
                ? { reviewerNote: params.reviewerNote.trim().slice(0, 400) }
                : {}),
            }
          : r
      )
    );
    notifyEntryRequestsListeners();
    emitRealtimeSyncHint('caisse');
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}



