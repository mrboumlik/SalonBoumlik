import { useEffect, useState } from 'react';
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
import {
  isQuotaSoftCapReached,
  recordFirestoreRead,
} from './firestoreQuotaStore';
import {
  CaisseBarberId,
  CaisseEntry,
  ClientCreditRecord,
  ClientCreditTransaction,
  ClientCreditTransactionType,
  CreditDisputeRecord,
  CreditDisputeStatus,
  CreditSettlementActionType,
  CreditSettlementRequest,
  CreditSettlementSourceType,
  ManualCreditStatus,
  PaymentMethod,
  RosterMemberAccount,
} from '../types';
import { normalizeMoroccanPhoneDigits } from './bookingStore';
import {
  coerceCaisseEntryDoc,
  getCaisseBarberMeta,
  getEffectiveCaisseCreditRemaining,
  getManualCreditBarberBalances,
  getManualCreditRemainingForBarber,
  computeEffectiveDateForWrite,
  getSalonBusinessDate,
  matchesCaisseBarber,
  recordCaisseCreditRepayment,
  resolveCaisseBarberId,
  updateCaisseEntry,
} from './caisseStore';
export { getManualCreditBarberBalances, getManualCreditRemainingForBarber };
import { db, handleFirestoreError, OperationType } from './firebase';
import {
  emitRealtimeSyncHint,
  registerRealtimeRefreshHandler,
  resetResilientRetry,
  scheduleResilientRetry,
} from './realtimeSync';
import {
  asDateString,
  asFiniteNum,
  asIsoString,
  asStr,
  asStrArray,
  safeCompareDesc,
} from './safeCoerce';
import { getTrustedNowIso, getTrustedNowMs } from './trustedTime';

const CLIENT_CREDITS_COLLECTION = 'client_credits';
const CREDIT_DISPUTES_COLLECTION = 'credit_disputes';
const CREDIT_SETTLEMENT_REQUESTS_COLLECTION = 'credit_settlement_requests';

let creditsCache: ClientCreditRecord[] = [];
let hasCreditsHydrated = false;
const creditsListeners = new Set<(records: ClientCreditRecord[]) => void>();
let creditsUnsub: (() => void) | null = null;
let creditsRefreshUnsub: (() => void) | null = null;

let disputesCache: CreditDisputeRecord[] = [];
let hasDisputesHydrated = false;
const disputesListeners = new Set<(records: CreditDisputeRecord[]) => void>();
let disputesUnsub: (() => void) | null = null;
let disputesRefreshUnsub: (() => void) | null = null;

let settlementRequestsCache: CreditSettlementRequest[] = [];
let hasSettlementRequestsHydrated = false;
const settlementRequestsListeners = new Set<(records: CreditSettlementRequest[]) => void>();
let settlementRequestsUnsub: (() => void) | null = null;
let settlementRequestsRefreshUnsub: (() => void) | null = null;

async function getCreditDocsFast(colName: string) {
  try {
    return await getDocsFromServer(collection(db, colName));
  } catch {
    return await getDocs(collection(db, colName));
  }
}

function coerceClientCreditBarberBalances(rawInput: unknown): Record<string, number> | undefined {
  if (!rawInput || typeof rawInput !== 'object' || Array.isArray(rawInput)) return undefined;
  const out: Record<string, number> = {};
  Object.entries(rawInput as Record<string, unknown>).forEach(([rawKey, rawVal]) => {
    const cleanKey = String(rawKey || '').trim().slice(0, 64);
    const val = asFiniteNum(rawVal, 0);
    if (cleanKey && val > 0) {
      out[cleanKey] = Math.min(100000, Math.round(val * 100) / 100);
    }
  });
  return Object.keys(out).length > 0 ? out : undefined;
}

function coerceClientCreditTransactions(rawInput: unknown): ClientCreditTransaction[] | undefined {
  if (!Array.isArray(rawInput)) return undefined;
  const list: ClientCreditTransaction[] = [];
  rawInput.slice(0, 120).forEach((item, idx) => {
    if (!item || typeof item !== 'object') return;
    const raw = item as Record<string, unknown>;
    const createdAt = asIsoString(raw.createdAt, '') || getTrustedNowIso();
    const rawType = asStr(raw.type, 'add');
    const type: ClientCreditTransactionType =
      rawType === 'payment' ||
      rawType === 'clear' ||
      rawType === 'edit' ||
      rawType === 'deposit'
        ? rawType
        : 'add';
    const barberId = asStr(raw.barberId, 'hassan') || 'hassan';
    const amountMAD = asFiniteNum(raw.amountMAD, 0);
    list.push({
      id: asStr(raw.id, `tx_${idx}`) || `tx_${idx}`,
      type,
      amountMAD: Math.max(0, Math.min(100000, Math.round(amountMAD * 100) / 100)),
      ...(raw.balanceAfterMAD !== undefined
        ? { balanceAfterMAD: Math.max(0, Math.min(100000, asFiniteNum(raw.balanceAfterMAD, 0))) }
        : {}),
      barberId,
      barberName: asStr(raw.barberName, ''),
      date: asDateString(raw.date, createdAt.slice(0, 10)) || createdAt.slice(0, 10),
      ...(raw.note !== undefined && asStr(raw.note, '').trim()
        ? { note: asStr(raw.note, '').trim().slice(0, 240) }
        : {}),
      ...(raw.paymentMethod === 'online_bank' || raw.paymentMethod === 'cash'
        ? { paymentMethod: raw.paymentMethod }
        : {}),
      ...(raw.source === 'manual' || raw.source === 'caisse' || raw.source === 'settlement_request'
        ? { source: raw.source }
        : {}),
      ...(raw.sourceId !== undefined && asStr(raw.sourceId, '').trim()
        ? { sourceId: asStr(raw.sourceId, '').trim().slice(0, 128) }
        : {}),
      createdAt,
      createdBy: asStr(raw.createdBy, 'الإدارة').slice(0, 100),
    });
  });
  return list.length > 0 ? list : undefined;
}

function coerceManualCreditDoc(rawInput: unknown, docId: string): ClientCreditRecord {
  const raw = (rawInput && typeof rawInput === 'object' ? rawInput : {}) as Record<string, unknown>;
  const id = asStr(raw.id, docId) || docId;
  const createdAt = asIsoString(raw.createdAt, '') || asIsoString(raw.updatedAt, '');
  const updatedAt = asIsoString(raw.updatedAt, createdAt);
  const additionalPhones = asStrArray(raw.additionalPhones);
  const normalizedAdditionalPhones = asStrArray(raw.normalizedAdditionalPhones);
  const barberBalances = coerceClientCreditBarberBalances(raw.barberBalances);
  const transactions = coerceClientCreditTransactions(raw.transactions);
  return {
    ...(raw as Partial<ClientCreditRecord>),
    id,
    clientName: asStr(raw.clientName, 'زبون'),
    clientPhone: asStr(raw.clientPhone, ''),
    normalizedPhone: asStr(raw.normalizedPhone, ''),
    additionalPhones: additionalPhones.length > 0 ? additionalPhones : undefined,
    normalizedAdditionalPhones:
      normalizedAdditionalPhones.length > 0 ? normalizedAdditionalPhones : undefined,
    barberId: raw.barberId !== undefined ? asStr(raw.barberId, '') : undefined,
    barberName: raw.barberName !== undefined ? asStr(raw.barberName, '') : undefined,
    ...(barberBalances ? { barberBalances } : {}),
    ...(transactions ? { transactions } : {}),
    amountOwedMAD: asFiniteNum(raw.amountOwedMAD, 0),
    originalAmountMAD: asFiniteNum(raw.originalAmountMAD, asFiniteNum(raw.amountOwedMAD, 0)),
    status: (asStr(raw.status, 'open') || 'open') as ManualCreditStatus,
    creditDate: raw.creditDate !== undefined ? asDateString(raw.creditDate, '') : undefined,
    note: raw.note !== undefined ? asStr(raw.note, '') : undefined,
    lastPaymentMethod:
      raw.lastPaymentMethod === 'online_bank'
        ? 'online_bank'
        : raw.lastPaymentMethod === 'cash'
        ? 'cash'
        : undefined,
    onlineBankPaidMAD:
      raw.onlineBankPaidMAD !== undefined ? asFiniteNum(raw.onlineBankPaidMAD, 0) : undefined,
    lastPaidAt: raw.lastPaidAt !== undefined ? asIsoString(raw.lastPaidAt, '') || undefined : undefined,
    lastPaidBy: raw.lastPaidBy !== undefined ? asStr(raw.lastPaidBy, '') || undefined : undefined,
    createdBy: asStr(raw.createdBy, ''),
    createdAt,
    updatedAt,
    firestoreServerCreatedAt:
      raw.firestoreServerCreatedAt !== undefined && raw.firestoreServerCreatedAt !== null
        ? asIsoString(raw.firestoreServerCreatedAt, '') || undefined
        : undefined,
    firestoreServerPaidAt:
      raw.firestoreServerPaidAt !== undefined && raw.firestoreServerPaidAt !== null
        ? asIsoString(raw.firestoreServerPaidAt, '') || undefined
        : undefined,
  };
}

function coerceCreditDisputeDoc(rawInput: unknown, docId: string): CreditDisputeRecord {
  const raw = (rawInput && typeof rawInput === 'object' ? rawInput : {}) as Record<string, unknown>;
  const id = asStr(raw.id, docId) || docId;
  const createdAt = asIsoString(raw.createdAt, '') || asIsoString(raw.updatedAt, '');
  const updatedAt = asIsoString(raw.updatedAt, createdAt);
  return {
    ...(raw as Partial<CreditDisputeRecord>),
    id,
    clientName: asStr(raw.clientName, 'زبون'),
    clientPhone: asStr(raw.clientPhone, ''),
    normalizedPhone: asStr(raw.normalizedPhone, ''),
    targetBarberId: raw.targetBarberId !== undefined ? asStr(raw.targetBarberId, '') : undefined,
    creditorSummary: asStr(raw.creditorSummary, ''),
    totalOwedSnapshotMAD: asFiniteNum(raw.totalOwedSnapshotMAD, 0),
    message: asStr(raw.message, ''),
    status: (asStr(raw.status, 'open') || 'open') as CreditDisputeStatus,
    staffNote: raw.staffNote !== undefined ? asStr(raw.staffNote, '') : undefined,
    createdAt,
    updatedAt,
  };
}

function coerceSettlementRequestDoc(rawInput: unknown, docId: string): CreditSettlementRequest {
  const raw = (rawInput && typeof rawInput === 'object' ? rawInput : {}) as Record<string, unknown>;
  const id = asStr(raw.id, docId) || docId;
  const createdAt = asIsoString(raw.createdAt, '') || asIsoString(raw.updatedAt, '');
  const updatedAt = asIsoString(raw.updatedAt, createdAt);
  return {
    ...(raw as Partial<CreditSettlementRequest>),
    id,
    sourceType: (asStr(raw.sourceType, 'manual') || 'manual') as CreditSettlementSourceType,
    sourceId: raw.sourceId !== undefined ? asStr(raw.sourceId, '') : undefined,
    barberId: asStr(raw.barberId, 'hassan'),
    barberName: asStr(raw.barberName, ''),
    clientName: asStr(raw.clientName, 'زبون'),
    clientPhone: asStr(raw.clientPhone, ''),
    normalizedPhone: asStr(raw.normalizedPhone, ''),
    actionType: (asStr(raw.actionType, 'pay') || 'pay') as CreditSettlementActionType,
    requestedAmountMAD: asFiniteNum(raw.requestedAmountMAD, 0),
    originalRemainingMAD: asFiniteNum(raw.originalRemainingMAD, 0),
    approvedAmountMAD:
      raw.approvedAmountMAD !== undefined ? asFiniteNum(raw.approvedAmountMAD, 0) : undefined,
    status: (asStr(raw.status, 'pending') || 'pending') as CreditSettlementRequest['status'],
    note: raw.note !== undefined ? asStr(raw.note, '') : undefined,
    paymentMethod:
      raw.paymentMethod === 'online_bank'
        ? 'online_bank'
        : raw.paymentMethod === 'cash'
        ? 'cash'
        : undefined,
    submittedBy: asStr(raw.submittedBy, ''),
    submittedRole: (asStr(raw.submittedRole, 'client') || 'client') as CreditSettlementRequest['submittedRole'],
    reviewedBy: raw.reviewedBy !== undefined ? asStr(raw.reviewedBy, '') : undefined,
    reviewedAt: raw.reviewedAt !== undefined ? asIsoString(raw.reviewedAt, '') : undefined,
    reviewerNote: raw.reviewerNote !== undefined ? asStr(raw.reviewerNote, '') : undefined,
    createdAt,
    updatedAt,
    firestoreServerCreatedAt:
      raw.firestoreServerCreatedAt !== undefined && raw.firestoreServerCreatedAt !== null
        ? asIsoString(raw.firestoreServerCreatedAt, '') || undefined
        : undefined,
  };
}

function sortByCreatedAtDesc<T extends { id?: string; createdAt?: string; updatedAt?: string }>(
  list: T[]
): T[] {
  return [...list].sort((a, b) => {
    const aKey = asIsoString(a.createdAt, '') || asIsoString(a.updatedAt, '');
    const bKey = asIsoString(b.createdAt, '') || asIsoString(b.updatedAt, '');
    if (aKey !== bKey) return safeCompareDesc(aKey, bKey);
    return safeCompareDesc(a.id, b.id);
  });
}

export function getEffectiveManualCreditRemaining(rec: ClientCreditRecord): number {
  if (!rec || rec.status === 'paid') return 0;
  const owed = Number(rec.amountOwedMAD);
  if (!Number.isFinite(owed) || owed <= 0) return 0;
  return Math.max(0, Math.round(owed * 100) / 100);
}

function notifyCreditsListeners() {
  creditsListeners.forEach((cb) => {
    try {
      cb(creditsCache);
    } catch (err) {
      console.warn('Client credits listener callback error:', err);
    }
  });
}

function notifyDisputesListeners() {
  disputesListeners.forEach((cb) => {
    try {
      cb(disputesCache);
    } catch (err) {
      console.warn('Credit disputes listener callback error:', err);
    }
  });
}

function notifySettlementRequestsListeners() {
  settlementRequestsListeners.forEach((cb) => {
    try {
      cb(settlementRequestsCache);
    } catch (err) {
      console.warn('Credit settlement requests listener callback error:', err);
    }
  });
}

function sanitizeCreditId(raw: string): string {
  const cleaned = String(raw || '')
    .replace(/[^a-zA-Z0-9_-]/g, '-')
    .slice(0, 128);
  if (cleaned.length >= 3) return cleaned;
  return `cred_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
}

function clampCreditAmount(val: number | undefined | null): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) return 0;
  return Math.max(0, Math.min(100000, Math.round(val * 100) / 100));
}

function ensureClientCreditsListener() {
  const creditsQuery = query(collection(db, CLIENT_CREDITS_COLLECTION), limit(250));
  if (!creditsRefreshUnsub) {
    creditsRefreshUnsub = registerRealtimeRefreshHandler(
      'client_credits',
      'credits',
      async () => {
        if (creditsListeners.size === 0) return;
        if (isQuotaSoftCapReached()) return;
        ensureClientCreditsListener();
        try {
          const snap = await (async () => {
            try {
              return await getDocsFromServer(creditsQuery);
            } catch {
              return await getDocs(creditsQuery);
            }
          })();
          recordFirestoreRead(snap.docs.length, 'credits_refresh');
          creditsCache = sortByCreatedAtDesc(
            snap.docs.map((d) => ({
              ...coerceManualCreditDoc(d.data({ serverTimestamps: 'estimate' }), d.id),
              serverTimestampPending: Boolean(d.metadata?.hasPendingWrites),
            }))
          );
          hasCreditsHydrated = true;
          notifyCreditsListeners();
        } catch (err) {
          console.warn('Client credits wake refresh warning:', err);
        }
      }
    );
  }
  if (creditsUnsub) return;

  creditsUnsub = onSnapshot(
    creditsQuery,
    (snapshot) => {
      resetResilientRetry('client_credits');
      if (!snapshot.metadata?.fromCache) {
        recordFirestoreRead(snapshot.docs.length, 'credits_stream', true);
      }
      creditsCache = sortByCreatedAtDesc(
        snapshot.docs.map((d) => ({
          ...coerceManualCreditDoc(d.data({ serverTimestamps: 'estimate' }), d.id),
          serverTimestampPending: Boolean(d.metadata?.hasPendingWrites),
        }))
      );
      hasCreditsHydrated = true;
      notifyCreditsListeners();
    },
    (error) => {
      if (creditsUnsub) {
        try {
          creditsUnsub();
        } catch {
          // Ignore
        }
        creditsUnsub = null;
      }
      scheduleResilientRetry(
        'client_credits',
        () => creditsListeners.size > 0,
        () => ensureClientCreditsListener(),
        error
      );
    }
  );
}

export function subscribeToManualClientCredits(
  cb: (records: ClientCreditRecord[]) => void
): () => void {
  creditsListeners.add(cb);
  ensureClientCreditsListener();
  if (hasCreditsHydrated) {
    cb(creditsCache);
  }
  return () => {
    creditsListeners.delete(cb);
    if (creditsListeners.size === 0) {
      resetResilientRetry('client_credits');
      if (creditsUnsub) {
        creditsUnsub();
        creditsUnsub = null;
      }
      if (creditsRefreshUnsub) {
        creditsRefreshUnsub();
        creditsRefreshUnsub = null;
      }
      hasCreditsHydrated = false;
    }
  };
}

export function useManualClientCredits(enabled = true): ClientCreditRecord[] {
  const [records, setRecords] = useState<ClientCreditRecord[]>(() =>
    enabled ? creditsCache : []
  );
  useEffect(() => {
    if (!enabled) {
      setRecords([]);
      return;
    }
    return subscribeToManualClientCredits(setRecords);
  }, [enabled]);
  return records;
}

function ensureCreditDisputesListener() {
  const disputesQuery = query(collection(db, CREDIT_DISPUTES_COLLECTION), limit(120));
  if (!disputesRefreshUnsub) {
    disputesRefreshUnsub = registerRealtimeRefreshHandler(
      'credit_disputes',
      'credits',
      async () => {
        if (disputesListeners.size === 0) return;
        if (isQuotaSoftCapReached()) return;
        ensureCreditDisputesListener();
        try {
          const snap = await (async () => {
            try {
              return await getDocsFromServer(disputesQuery);
            } catch {
              return await getDocs(disputesQuery);
            }
          })();
          recordFirestoreRead(snap.docs.length, 'disputes_refresh');
          disputesCache = sortByCreatedAtDesc(
            snap.docs.map((d) => coerceCreditDisputeDoc(d.data(), d.id))
          );
          hasDisputesHydrated = true;
          notifyDisputesListeners();
        } catch (err) {
          console.warn('Credit disputes wake refresh warning:', err);
        }
      }
    );
  }
  if (disputesUnsub) return;

  disputesUnsub = onSnapshot(
    disputesQuery,
    (snapshot) => {
      resetResilientRetry('credit_disputes');
      if (!snapshot.metadata?.fromCache) {
        recordFirestoreRead(snapshot.docs.length, 'disputes_stream', true);
      }
      disputesCache = sortByCreatedAtDesc(
        snapshot.docs.map((d) => coerceCreditDisputeDoc(d.data(), d.id))
      );
      hasDisputesHydrated = true;
      notifyDisputesListeners();
    },
    (error) => {
      if (disputesUnsub) {
        try {
          disputesUnsub();
        } catch {
          // Ignore
        }
        disputesUnsub = null;
      }
      scheduleResilientRetry(
        'credit_disputes',
        () => disputesListeners.size > 0,
        () => ensureCreditDisputesListener(),
        error
      );
    }
  );
}

export function subscribeToCreditDisputes(
  cb: (records: CreditDisputeRecord[]) => void
): () => void {
  disputesListeners.add(cb);
  ensureCreditDisputesListener();
  if (hasDisputesHydrated) {
    cb(disputesCache);
  }
  return () => {
    disputesListeners.delete(cb);
    if (disputesListeners.size === 0) {
      resetResilientRetry('credit_disputes');
      if (disputesUnsub) {
        disputesUnsub();
        disputesUnsub = null;
      }
      if (disputesRefreshUnsub) {
        disputesRefreshUnsub();
        disputesRefreshUnsub = null;
      }
      hasDisputesHydrated = false;
    }
  };
}

export function useCreditDisputes(): CreditDisputeRecord[] {
  const [records, setRecords] = useState<CreditDisputeRecord[]>(disputesCache);
  useEffect(() => subscribeToCreditDisputes(setRecords), []);
  return records;
}

function ensureCreditSettlementRequestsListener() {
  const pendingSettlementQuery = query(
    collection(db, CREDIT_SETTLEMENT_REQUESTS_COLLECTION),
    where('status', '==', 'pending'),
    limit(100)
  );
  if (!settlementRequestsRefreshUnsub) {
    settlementRequestsRefreshUnsub = registerRealtimeRefreshHandler(
      'credit_settlement_requests',
      'credits',
      async () => {
        if (settlementRequestsListeners.size === 0) return;
        if (isQuotaSoftCapReached()) return;
        ensureCreditSettlementRequestsListener();
        try {
          const snap = await (async () => {
            try {
              return await getDocsFromServer(pendingSettlementQuery);
            } catch {
              return await getDocs(pendingSettlementQuery);
            }
          })();
          recordFirestoreRead(snap.docs.length, 'settlement_reqs_refresh');
          settlementRequestsCache = sortByCreatedAtDesc(
            snap.docs.map((d) => coerceSettlementRequestDoc(d.data({ serverTimestamps: 'estimate' }), d.id))
          );
          hasSettlementRequestsHydrated = true;
          notifySettlementRequestsListeners();
        } catch (err) {
          console.warn('Credit settlement requests wake refresh warning:', err);
        }
      }
    );
  }
  if (settlementRequestsUnsub) return;

  settlementRequestsUnsub = onSnapshot(
    pendingSettlementQuery,
    (snapshot) => {
      resetResilientRetry('credit_settlement_requests');
      if (!snapshot.metadata?.fromCache) {
        recordFirestoreRead(snapshot.docs.length, 'settlement_reqs_stream', true);
      }
      settlementRequestsCache = sortByCreatedAtDesc(
        snapshot.docs.map((d) => coerceSettlementRequestDoc(d.data({ serverTimestamps: 'estimate' }), d.id))
      );
      hasSettlementRequestsHydrated = true;
      notifySettlementRequestsListeners();
    },
    (error) => {
      if (settlementRequestsUnsub) {
        try {
          settlementRequestsUnsub();
        } catch {
          // Ignore
        }
        settlementRequestsUnsub = null;
      }
      scheduleResilientRetry(
        'credit_settlement_requests',
        () => settlementRequestsListeners.size > 0,
        () => ensureCreditSettlementRequestsListener(),
        error
      );
    }
  );
}

export function subscribeToCreditSettlementRequests(
  cb: (records: CreditSettlementRequest[]) => void
): () => void {
  settlementRequestsListeners.add(cb);
  ensureCreditSettlementRequestsListener();
  if (hasSettlementRequestsHydrated) {
    cb(settlementRequestsCache);
  }
  return () => {
    settlementRequestsListeners.delete(cb);
    if (settlementRequestsListeners.size === 0) {
      resetResilientRetry('credit_settlement_requests');
      if (settlementRequestsUnsub) {
        settlementRequestsUnsub();
        settlementRequestsUnsub = null;
      }
      if (settlementRequestsRefreshUnsub) {
        settlementRequestsRefreshUnsub();
        settlementRequestsRefreshUnsub = null;
      }
      hasSettlementRequestsHydrated = false;
    }
  };
}

export function useCreditSettlementRequests(): CreditSettlementRequest[] {
  const [records, setRecords] = useState<CreditSettlementRequest[]>(
    settlementRequestsCache
  );
  useEffect(() => subscribeToCreditSettlementRequests(setRecords), []);
  return records;
}

function cleanAdditionalPhonesList(phones?: string[]): {
  displays: string[];
  normalized: string[];
} {
  const seen = new Set<string>();
  const displays: string[] = [];
  const normalized: string[] = [];

  (Array.isArray(phones) ? phones : []).forEach((raw) => {
    const clean = String(raw || '').trim().slice(0, 40);
    if (!clean) return;
    const norm = (normalizeMoroccanPhoneDigits(clean) || clean.replace(/\D/g, '')).slice(0, 32);
    const dedupKey = norm || clean.toLowerCase();
    if (seen.has(dedupKey)) return;
    seen.add(dedupKey);
    if (displays.length < 5) {
      displays.push(clean);
      if (norm) normalized.push(norm);
    }
  });

  return { displays, normalized };
}

export function normalizeCreditPhoneKey(rawPhone?: string): string {
  const clean = String(rawPhone || '').trim();
  if (!clean) return '';
  return (normalizeMoroccanPhoneDigits(clean) || clean.replace(/\D/g, '')).slice(0, 32);
}

export function doesManualCreditMatchPhone(
  rec: ClientCreditRecord,
  normPhone: string
): boolean {
  if (!normPhone || normPhone.length < 6) return false;
  if (rec.normalizedPhone && rec.normalizedPhone === normPhone) return true;
  if (rec.clientPhone && normalizeCreditPhoneKey(rec.clientPhone) === normPhone) return true;
  if (
    Array.isArray(rec.normalizedAdditionalPhones) &&
    rec.normalizedAdditionalPhones.some((np) => np && np === normPhone)
  ) {
    return true;
  }
  if (
    Array.isArray(rec.additionalPhones) &&
    rec.additionalPhones.some((p) => p && normalizeCreditPhoneKey(p) === normPhone)
  ) {
    return true;
  }
  return false;
}

export function findUnifiedManualCreditByPhone(
  rawPhone: string,
  records: ClientCreditRecord[] = creditsCache
): ClientCreditRecord | undefined {
  const norm = normalizeCreditPhoneKey(rawPhone);
  if (!norm || norm.length < 6) return undefined;
  const matches = records.filter((rec) => doesManualCreditMatchPhone(rec, norm));
  if (matches.length === 0) return undefined;
  // Prefer an open matching record first, otherwise the newest record for that phone
  return matches.find((r) => getEffectiveManualCreditRemaining(r) > 0) || matches[0];
}

function serializeTransactionsForFirestore(
  list: ClientCreditTransaction[]
): Record<string, unknown>[] {
  return list.slice(0, 100).map((tx) => {
    const out: Record<string, unknown> = {
      id: String(tx.id || `tx_${Date.now()}`).slice(0, 64),
      type: tx.type,
      amountMAD: clampCreditAmount(tx.amountMAD),
      barberId: String(tx.barberId || 'hassan').slice(0, 64),
      barberName: String(tx.barberName || '').slice(0, 100),
      date: String(tx.date || '').slice(0, 20),
      createdAt: String(tx.createdAt || getTrustedNowIso()).slice(0, 64),
      createdBy: String(tx.createdBy || 'الإدارة').slice(0, 100),
    };
    if (tx.balanceAfterMAD !== undefined) {
      out.balanceAfterMAD = clampCreditAmount(tx.balanceAfterMAD);
    }
    if (tx.note && tx.note.trim()) {
      out.note = tx.note.trim().slice(0, 240);
    }
    if (tx.paymentMethod === 'cash' || tx.paymentMethod === 'online_bank') {
      out.paymentMethod = tx.paymentMethod;
    }
    if (tx.source) {
      out.source = tx.source;
    }
    if (tx.sourceId) {
      out.sourceId = String(tx.sourceId).slice(0, 128);
    }
    return out;
  });
}

function buildManualRecordBaselineTransactions(
  rec: ClientCreditRecord,
  rosterMembers?: RosterMemberAccount[]
): ClientCreditTransaction[] {
  if (Array.isArray(rec.transactions) && rec.transactions.length > 0) {
    return [...rec.transactions];
  }
  const canonicalBarberId = resolveCaisseBarberId(
    rec.barberId || 'hassan',
    rec.barberName,
    rosterMembers
  );
  const barberLabel =
    rec.barberName || getCaisseBarberMeta(canonicalBarberId, rosterMembers).arName;
  const baseDate =
    asDateString(rec.creditDate, '') || asIsoString(rec.createdAt, '').slice(0, 10) || getSalonBusinessDate();
  const list: ClientCreditTransaction[] = [];
  const origAmt = clampCreditAmount(rec.originalAmountMAD || rec.amountOwedMAD);
  const currRem = getEffectiveManualCreditRemaining(rec);
  const paidDiff = Math.max(0, Math.round((origAmt - currRem) * 100) / 100);

  if (paidDiff > 0 && rec.lastPaidAt) {
    list.push({
      id: `legacy_pay_${rec.id}`,
      type: currRem <= 0 ? 'clear' : 'payment',
      amountMAD: paidDiff,
      balanceAfterMAD: currRem,
      barberId: canonicalBarberId,
      barberName: barberLabel,
      date: asIsoString(rec.lastPaidAt, '').slice(0, 10) || baseDate,
      ...(rec.lastPaymentMethod ? { paymentMethod: rec.lastPaymentMethod } : {}),
      source: 'manual',
      createdAt: rec.lastPaidAt,
      createdBy: rec.lastPaidBy || rec.createdBy || 'Hassan ait boumlik',
    });
  }

  if (origAmt > 0) {
    list.push({
      id: `legacy_init_${rec.id}`,
      type: 'add',
      amountMAD: origAmt,
      balanceAfterMAD: origAmt,
      barberId: canonicalBarberId,
      barberName: barberLabel,
      date: baseDate,
      ...(rec.note?.trim() ? { note: rec.note.trim().slice(0, 240) } : {}),
      source: 'manual',
      createdAt: rec.createdAt || rec.updatedAt || getTrustedNowIso(),
      createdBy: rec.createdBy || 'Hassan ait boumlik',
    });
  }

  return list;
}

function cleanBarberBalancesMap(
  rawMap: Record<string, number>,
  rosterMembers?: RosterMemberAccount[]
): Record<string, number> {
  const out: Record<string, number> = {};
  Object.entries(rawMap).forEach(([k, v]) => {
    const rounded = clampCreditAmount(v);
    if (k && rounded > 0) {
      const canonical = resolveCaisseBarberId(k, undefined, rosterMembers);
      out[canonical] = clampCreditAmount((out[canonical] || 0) + rounded);
    }
  });
  return out;
}

export async function appendTransactionToManualCredit(
  targetRecord: ClientCreditRecord,
  params: {
    amountMAD: number;
    barberId: CaisseBarberId;
    barberName?: string;
    creditDate?: string;
    note?: string;
    additionalPhones?: string[];
    clientNameOverride?: string;
    clientPhoneOverride?: string;
    actorName: string;
    rosterMembers?: RosterMemberAccount[];
  }
): Promise<ClientCreditRecord> {
  const amount = clampCreditAmount(params.amountMAD);
  if (amount <= 0) return targetRecord;
  const nowIso = getTrustedNowIso().slice(0, 64);
  const cleanBarberId = resolveCaisseBarberId(
    params.barberId || targetRecord.barberId || 'hassan',
    params.barberName,
    params.rosterMembers
  );
  const cleanBarberName = (
    params.barberName ||
    getCaisseBarberMeta(cleanBarberId, params.rosterMembers).arName
  )
    .trim()
    .slice(0, 100);
  const cleanDate = String(params.creditDate || '').trim().slice(0, 20) || getSalonBusinessDate();
  const cleanNote = String(params.note || '').trim().slice(0, 400);
  const cleanActor = String(params.actorName || 'Hassan ait boumlik').trim().slice(0, 100);

  const prevBalances = getManualCreditBarberBalances(targetRecord, params.rosterMembers);
  const nextBalances = cleanBarberBalancesMap(
    {
      ...prevBalances,
      [cleanBarberId]: (prevBalances[cleanBarberId] || 0) + amount,
    },
    params.rosterMembers
  );
  const prevOwed = getEffectiveManualCreditRemaining(targetRecord);
  const nextOwed = clampCreditAmount(prevOwed + amount);
  const nextOriginal = clampCreditAmount(
    Math.max(Number(targetRecord.originalAmountMAD) || 0, prevOwed) + amount
  );
  const nextStatus: ManualCreditStatus = nextOwed <= 0 ? 'paid' : 'open';

  const newTx: ClientCreditTransaction = {
    id: sanitizeCreditId(`tx_${getTrustedNowMs()}_${Math.random().toString(36).slice(2, 6)}`),
    type: 'add',
    amountMAD: amount,
    balanceAfterMAD: nextOwed,
    barberId: cleanBarberId,
    barberName: cleanBarberName,
    date: cleanDate,
    ...(cleanNote ? { note: cleanNote.slice(0, 240) } : {}),
    source: 'manual',
    createdAt: nowIso,
    createdBy: cleanActor,
  };
  const nextTransactions = [
    newTx,
    ...buildManualRecordBaselineTransactions(targetRecord, params.rosterMembers),
  ].slice(0, 100);

  // Merge phones if a new phone was supplied
  const mergedPhoneCandidates = [
    targetRecord.clientPhone,
    params.clientPhoneOverride || '',
    ...(targetRecord.additionalPhones || []),
    ...(params.additionalPhones || []),
  ]
    .map((p) => String(p || '').trim())
    .filter(Boolean);
  const primaryPhone = targetRecord.clientPhone || mergedPhoneCandidates[0] || '';
  const primaryNorm = normalizeCreditPhoneKey(primaryPhone);
  const extraClean = cleanAdditionalPhonesList(
    mergedPhoneCandidates.filter((p) => {
      if (!p) return false;
      const np = normalizeCreditPhoneKey(p);
      return primaryNorm ? np !== primaryNorm : p !== primaryPhone;
    })
  );

  const resolvedName =
    targetRecord.clientName && targetRecord.clientName !== 'زبون'
      ? targetRecord.clientName
      : String(params.clientNameOverride || targetRecord.clientName || 'زبون').trim().slice(0, 120) || 'زبون';

  const payload: Record<string, unknown> = {
    clientName: resolvedName,
    clientPhone: primaryPhone,
    normalizedPhone: primaryNorm,
    additionalPhones: extraClean.displays.length > 0 ? extraClean.displays : deleteField(),
    normalizedAdditionalPhones: extraClean.normalized.length > 0 ? extraClean.normalized : deleteField(),
    barberId: cleanBarberId,
    barberName: cleanBarberName,
    barberBalances: nextBalances,
    transactions: serializeTransactionsForFirestore(nextTransactions),
    amountOwedMAD: nextOwed,
    originalAmountMAD: nextOriginal,
    status: nextStatus,
    creditDate: cleanDate,
    updatedAt: nowIso,
  };
  if (cleanNote) {
    payload.note = cleanNote;
  }

  const updatedRec: ClientCreditRecord = {
    ...targetRecord,
    clientName: resolvedName,
    clientPhone: primaryPhone,
    normalizedPhone: primaryNorm,
    ...(extraClean.displays.length > 0 ? { additionalPhones: extraClean.displays } : {}),
    ...(extraClean.normalized.length > 0 ? { normalizedAdditionalPhones: extraClean.normalized } : {}),
    barberId: cleanBarberId,
    barberName: cleanBarberName,
    barberBalances: nextBalances,
    transactions: nextTransactions,
    amountOwedMAD: nextOwed,
    originalAmountMAD: nextOriginal,
    status: nextStatus,
    creditDate: cleanDate,
    ...(cleanNote ? { note: cleanNote } : {}),
    updatedAt: nowIso,
  };
  if (extraClean.displays.length === 0) delete updatedRec.additionalPhones;
  if (extraClean.normalized.length === 0) delete updatedRec.normalizedAdditionalPhones;

  try {
    await updateDoc(doc(db, CLIENT_CREDITS_COLLECTION, targetRecord.id), payload);
    creditsCache = sortByCreatedAtDesc(
      creditsCache.map((r) => (r.id === targetRecord.id ? updatedRec : r))
    );
    hasCreditsHydrated = true;
    notifyCreditsListeners();
    emitRealtimeSyncHint('credits');
    return updatedRec;
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.UPDATE,
      `${CLIENT_CREDITS_COLLECTION}/${targetRecord.id}`
    );
  }
}

export async function addManualClientCredit(input: {
  clientName: string;
  clientPhone?: string;
  additionalPhones?: string[];
  barberId?: CaisseBarberId;
  barberName?: string;
  amountOwedMAD: number;
  creditDate?: string;
  note?: string;
  createdBy: string;
  forceSeparateRecord?: boolean;
  rosterMembers?: RosterMemberAccount[];
}): Promise<ClientCreditRecord> {
  const nowIso = getTrustedNowIso().slice(0, 64);
  const cleanName = String(input.clientName || '').trim().slice(0, 120) || 'زبون';
  const cleanPhone = String(input.clientPhone || '').trim().slice(0, 40);
  const normalizedPhone = normalizeCreditPhoneKey(cleanPhone);
  const extra = cleanAdditionalPhonesList(input.additionalPhones);
  const amount = clampCreditAmount(input.amountOwedMAD);
  const cleanDate = String(input.creditDate || '').trim().slice(0, 20) || getSalonBusinessDate();
  const cleanBarberId = resolveCaisseBarberId(
    input.barberId || 'hassan',
    input.barberName,
    input.rosterMembers
  );
  const cleanBarberName = (
    String(input.barberName || '').trim() ||
    getCaisseBarberMeta(cleanBarberId, input.rosterMembers).arName
  ).slice(0, 100);
  const cleanActor = String(input.createdBy || 'Hassan ait boumlik').trim().slice(0, 100);

  // Consolidate automatically into existing unified account matching this phone number
  if (!input.forceSeparateRecord && (normalizedPhone.length >= 6 || extra.normalized.some((p) => p.length >= 6))) {
    let existingMatch =
      findUnifiedManualCreditByPhone(cleanPhone) ||
      extra.normalized
        .map((np) => findUnifiedManualCreditByPhone(np))
        .find(Boolean);

    if (!existingMatch && !hasCreditsHydrated && normalizedPhone.length >= 6) {
      try {
        const snap = await getDocs(
          query(collection(db, CLIENT_CREDITS_COLLECTION), where('normalizedPhone', '==', normalizedPhone))
        );
        if (!snap.empty) {
          existingMatch = coerceManualCreditDoc(snap.docs[0].data(), snap.docs[0].id);
        }
      } catch {
        // Non-fatal fallback to create
      }
    }

    if (existingMatch) {
      return appendTransactionToManualCredit(existingMatch, {
        amountMAD: amount,
        barberId: cleanBarberId,
        barberName: cleanBarberName,
        creditDate: cleanDate,
        note: input.note,
        additionalPhones: input.additionalPhones,
        clientNameOverride: cleanName,
        clientPhoneOverride: cleanPhone,
        actorName: cleanActor,
        rosterMembers: input.rosterMembers,
      });
    }
  }

  const id = sanitizeCreditId(
    `cred_${getTrustedNowMs()}_${Math.random().toString(36).slice(2, 6)}`
  );
  const initialTx: ClientCreditTransaction = {
    id: sanitizeCreditId(`tx_${getTrustedNowMs()}_${Math.random().toString(36).slice(2, 6)}`),
    type: 'add',
    amountMAD: amount,
    balanceAfterMAD: amount,
    barberId: cleanBarberId,
    barberName: cleanBarberName,
    date: cleanDate,
    ...(input.note?.trim() ? { note: input.note.trim().slice(0, 240) } : {}),
    source: 'manual',
    createdAt: nowIso,
    createdBy: cleanActor,
  };
  const barberBalances = amount > 0 ? { [cleanBarberId]: amount } : {};

  const record: ClientCreditRecord = {
    id,
    clientName: cleanName,
    clientPhone: cleanPhone,
    normalizedPhone,
    ...(extra.displays.length > 0 ? { additionalPhones: extra.displays } : {}),
    ...(extra.normalized.length > 0 ? { normalizedAdditionalPhones: extra.normalized } : {}),
    barberId: cleanBarberId,
    barberName: cleanBarberName,
    ...(Object.keys(barberBalances).length > 0 ? { barberBalances } : {}),
    transactions: [initialTx],
    amountOwedMAD: amount,
    originalAmountMAD: amount,
    status: amount <= 0 ? 'paid' : 'open',
    createdBy: cleanActor,
    createdAt: nowIso,
    updatedAt: nowIso,
    creditDate: cleanDate,
    ...(input.note?.trim() ? { note: input.note.trim().slice(0, 400) } : {}),
  };

  const creditDateMeta = computeEffectiveDateForWrite(cleanDate, getTrustedNowMs());
  record.effectiveDate = creditDateMeta.effectiveDate;
  if (creditDateMeta.clockSkewed) {
    record.clockSkewed = true;
  }

  try {
    await setDoc(doc(db, CLIENT_CREDITS_COLLECTION, id), {
      ...record,
      transactions: serializeTransactionsForFirestore([initialTx]),
      firestoreServerCreatedAt: serverTimestamp(),
    });
    creditsCache = sortByCreatedAtDesc([record, ...creditsCache.filter((r) => r.id !== id)]);
    hasCreditsHydrated = true;
    notifyCreditsListeners();
    emitRealtimeSyncHint('credits');
    return record;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `${CLIENT_CREDITS_COLLECTION}/${id}`);
  }
}

export async function updateManualClientCredit(
  creditId: string,
  current: ClientCreditRecord,
  patch: {
    clientName?: string;
    clientPhone?: string;
    additionalPhones?: string[];
    barberId?: CaisseBarberId;
    barberName?: string;
    amountOwedMAD?: number;
    creditDate?: string;
    note?: string;
  }
): Promise<void> {
  let freshCurrent = current;
  try {
    const snap = await getDoc(doc(db, CLIENT_CREDITS_COLLECTION, creditId));
    if (snap.exists()) {
      freshCurrent = coerceManualCreditDoc(snap.data(), snap.id);
    }
  } catch {
    // Offline fallback to caller snapshot
  }

  const nowIso = getTrustedNowIso().slice(0, 64);
  const nextName =
    patch.clientName !== undefined
      ? String(patch.clientName).trim().slice(0, 120) || freshCurrent.clientName
      : freshCurrent.clientName;
  const nextPhoneRaw =
    patch.clientPhone !== undefined
      ? String(patch.clientPhone).trim().slice(0, 40)
      : freshCurrent.clientPhone;
  const nextNormalized = normalizeCreditPhoneKey(nextPhoneRaw);

  const nextOwed =
    patch.amountOwedMAD !== undefined
      ? clampCreditAmount(patch.amountOwedMAD)
      : freshCurrent.amountOwedMAD;
  const nextOriginal = Math.max(freshCurrent.originalAmountMAD, nextOwed);
  const nextStatus: ManualCreditStatus =
    nextOwed <= 0 ? 'paid' : nextOwed < nextOriginal ? 'partial' : 'open';

  const resolvedBarberId = resolveCaisseBarberId(
    patch.barberId !== undefined ? patch.barberId || 'hassan' : freshCurrent.barberId || 'hassan',
    patch.barberName !== undefined ? patch.barberName : freshCurrent.barberName
  );
  const resolvedBarberName = (
    (patch.barberName !== undefined ? patch.barberName : freshCurrent.barberName) ||
    getCaisseBarberMeta(resolvedBarberId).arName
  )
    .trim()
    .slice(0, 100);

  // Reconcile per-barber balances cleanly if amount or barber changed
  const prevBalances = getManualCreditBarberBalances(freshCurrent);
  const balanceKeys = Object.keys(prevBalances);
  let nextBalances: Record<string, number> = {};
  if (nextOwed > 0) {
    if (balanceKeys.length <= 1) {
      nextBalances = { [resolvedBarberId]: nextOwed };
    } else {
      const prevSum = Object.values(prevBalances).reduce((s, v) => s + v, 0);
      if (Math.abs(prevSum - nextOwed) <= 0.05) {
        nextBalances = { ...prevBalances };
      } else {
        const diff = nextOwed - prevSum;
        nextBalances = {
          ...prevBalances,
          [resolvedBarberId]: Math.max(0, clampCreditAmount((prevBalances[resolvedBarberId] || 0) + diff)),
        };
        nextBalances = cleanBarberBalancesMap(nextBalances);
      }
    }
  }

  let nextTransactions = buildManualRecordBaselineTransactions(freshCurrent);
  if (patch.amountOwedMAD !== undefined && Math.abs(nextOwed - freshCurrent.amountOwedMAD) >= 0.01) {
    const editTx: ClientCreditTransaction = {
      id: sanitizeCreditId(`tx_${getTrustedNowMs()}_${Math.random().toString(36).slice(2, 6)}`),
      type: 'edit',
      amountMAD: Math.abs(Math.round((nextOwed - freshCurrent.amountOwedMAD) * 100) / 100),
      balanceAfterMAD: nextOwed,
      barberId: resolvedBarberId,
      barberName: resolvedBarberName,
      date: patch.creditDate?.trim() || freshCurrent.creditDate || getSalonBusinessDate(),
      note: `تعديل الرصيد: ${freshCurrent.amountOwedMAD} ← ${nextOwed} MAD`,
      source: 'manual',
      createdAt: nowIso,
      createdBy: 'Hassan ait boumlik',
    };
    nextTransactions = [editTx, ...nextTransactions].slice(0, 100);
  }

  const payload: Record<string, unknown> = {
    clientName: nextName,
    clientPhone: nextPhoneRaw,
    normalizedPhone: nextNormalized,
    barberBalances: nextBalances,
    transactions: serializeTransactionsForFirestore(nextTransactions),
    amountOwedMAD: nextOwed,
    originalAmountMAD: nextOriginal,
    status: nextStatus,
    updatedAt: nowIso,
  };

  const extra =
    patch.additionalPhones !== undefined ? cleanAdditionalPhonesList(patch.additionalPhones) : null;
  if (extra) {
    payload.additionalPhones = extra.displays.length > 0 ? extra.displays : deleteField();
    payload.normalizedAdditionalPhones = extra.normalized.length > 0 ? extra.normalized : deleteField();
  }

  if (patch.barberId !== undefined) {
    payload.barberId = resolvedBarberId;
    payload.barberName = resolvedBarberName;
  }

  if (patch.creditDate !== undefined) {
    const trimmedDate = patch.creditDate.trim().slice(0, 20);
    payload.creditDate = trimmedDate ? trimmedDate : deleteField();
  }

  if (patch.note !== undefined) {
    const trimmed = patch.note.trim().slice(0, 400);
    payload.note = trimmed ? trimmed : deleteField();
  }

  try {
    await updateDoc(doc(db, CLIENT_CREDITS_COLLECTION, creditId), payload);
    const updatedRec: ClientCreditRecord = {
      ...freshCurrent,
      clientName: nextName,
      clientPhone: nextPhoneRaw,
      normalizedPhone: nextNormalized,
      barberBalances: Object.keys(nextBalances).length > 0 ? nextBalances : undefined,
      transactions: nextTransactions,
      amountOwedMAD: nextOwed,
      originalAmountMAD: nextOriginal,
      status: nextStatus,
      updatedAt: nowIso,
    };
    if (extra) {
      if (extra.displays.length > 0) updatedRec.additionalPhones = extra.displays;
      else delete updatedRec.additionalPhones;
      if (extra.normalized.length > 0) updatedRec.normalizedAdditionalPhones = extra.normalized;
      else delete updatedRec.normalizedAdditionalPhones;
    }
    if (patch.barberId !== undefined) {
      updatedRec.barberId = resolvedBarberId;
      updatedRec.barberName = resolvedBarberName;
    }
    if (patch.creditDate !== undefined) {
      const trimmedDate = patch.creditDate.trim().slice(0, 20);
      if (trimmedDate) updatedRec.creditDate = trimmedDate;
      else delete updatedRec.creditDate;
    }
    if (patch.note !== undefined) {
      const trimmed = patch.note.trim().slice(0, 400);
      if (trimmed) updatedRec.note = trimmed;
      else delete updatedRec.note;
    }
    creditsCache = sortByCreatedAtDesc(
      creditsCache.map((r) => (r.id === creditId ? updatedRec : r))
    );
    hasCreditsHydrated = true;
    notifyCreditsListeners();
    emitRealtimeSyncHint('credits');
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `${CLIENT_CREDITS_COLLECTION}/${creditId}`);
  }
}

export async function recordManualCreditPayment(
  record: ClientCreditRecord,
  payAmountMAD: number,
  options?: {
    paymentMethod?: PaymentMethod;
    actorName?: string;
    barberId?: CaisseBarberId;
    actionType?: 'pay' | 'clear';
    note?: string;
    source?: 'manual' | 'caisse' | 'settlement_request';
    sourceId?: string;
    rosterMembers?: RosterMemberAccount[];
  }
): Promise<void> {
  const cleanPay = clampCreditAmount(payAmountMAD);
  if (cleanPay <= 0) return;
  let freshRecord = record;
  try {
    const snap = await getDoc(doc(db, CLIENT_CREDITS_COLLECTION, record.id));
    if (snap.exists()) {
      freshRecord = coerceManualCreditDoc(snap.data(), snap.id);
    }
  } catch {
    // Offline fallback to caller snapshot
  }

  const prevRemaining = getEffectiveManualCreditRemaining(freshRecord);
  const appliedPay = Math.min(prevRemaining, cleanPay);
  if (appliedPay <= 0) return;

  const nextRemaining = Math.max(
    0,
    Math.round((prevRemaining - appliedPay) * 100) / 100
  );
  const nextStatus: ManualCreditStatus = nextRemaining <= 0 ? 'paid' : 'partial';
  const nowIso = getTrustedNowIso().slice(0, 64);
  const payMethod: PaymentMethod =
    options?.paymentMethod === 'online_bank' ? 'online_bank' : 'cash';
  const prevOnlinePaid = clampCreditAmount(Number(freshRecord.onlineBankPaidMAD) || 0);
  const nextOnlinePaid =
    options?.actionType !== 'clear' && payMethod === 'online_bank'
      ? clampCreditAmount(prevOnlinePaid + appliedPay)
      : prevOnlinePaid;
  const cleanActor = String(options?.actorName || '').trim().slice(0, 100);

  // Deduct cleanly across per-barber balances (targeted barber first if provided)
  const prevBalances = getManualCreditBarberBalances(freshRecord, options?.rosterMembers);
  const nextBalances: Record<string, number> = { ...prevBalances };
  let remToDeduct = appliedPay;

  const targetCanonical = options?.barberId
    ? resolveCaisseBarberId(options.barberId, undefined, options.rosterMembers)
    : undefined;

  if (targetCanonical && (nextBalances[targetCanonical] || 0) > 0) {
    const take = Math.min(nextBalances[targetCanonical], remToDeduct);
    nextBalances[targetCanonical] = clampCreditAmount(nextBalances[targetCanonical] - take);
    remToDeduct = Math.max(0, Math.round((remToDeduct - take) * 100) / 100);
  }

  if (remToDeduct > 0) {
    const orderedKeys = Object.keys(nextBalances).sort((a, b) => {
      if (a === freshRecord.barberId) return -1;
      if (b === freshRecord.barberId) return 1;
      return (nextBalances[b] || 0) - (nextBalances[a] || 0);
    });
    for (const k of orderedKeys) {
      if (remToDeduct <= 0) break;
      const cur = nextBalances[k] || 0;
      if (cur <= 0) continue;
      const take = Math.min(cur, remToDeduct);
      nextBalances[k] = clampCreditAmount(cur - take);
      remToDeduct = Math.max(0, Math.round((remToDeduct - take) * 100) / 100);
    }
  }

  const cleanedBalances = nextRemaining > 0 ? cleanBarberBalancesMap(nextBalances, options?.rosterMembers) : {};
  const txBarberId =
    targetCanonical ||
    Object.keys(prevBalances)[0] ||
    resolveCaisseBarberId(freshRecord.barberId || 'hassan', freshRecord.barberName, options?.rosterMembers);
  const txBarberName = getCaisseBarberMeta(txBarberId, options?.rosterMembers).arName;

  const newTx: ClientCreditTransaction = {
    id: sanitizeCreditId(`tx_${getTrustedNowMs()}_${Math.random().toString(36).slice(2, 6)}`),
    type: options?.actionType === 'clear' ? 'clear' : 'payment',
    amountMAD: appliedPay,
    balanceAfterMAD: nextRemaining,
    barberId: txBarberId,
    barberName: txBarberName,
    date: getSalonBusinessDate(),
    ...(options?.note?.trim() ? { note: options.note.trim().slice(0, 240) } : {}),
    ...(options?.actionType === 'clear' ? {} : { paymentMethod: payMethod }),
    source: options?.source || 'manual',
    ...(options?.sourceId ? { sourceId: options.sourceId } : {}),
    createdAt: nowIso,
    createdBy: cleanActor || 'Hassan ait boumlik',
  };
  const nextTransactions = [
    newTx,
    ...buildManualRecordBaselineTransactions(freshRecord, options?.rosterMembers),
  ].slice(0, 100);

  const payload: Record<string, unknown> = {
    amountOwedMAD: nextRemaining,
    status: nextStatus,
    barberBalances: cleanedBalances,
    transactions: serializeTransactionsForFirestore(nextTransactions),
    lastPaymentMethod: payMethod,
    lastPaidAt: nowIso,
    updatedAt: nowIso,
    firestoreServerPaidAt: serverTimestamp(),
  };
  if (nextOnlinePaid > 0) {
    payload.onlineBankPaidMAD = nextOnlinePaid;
  }
  if (cleanActor) {
    payload.lastPaidBy = cleanActor;
  }

  try {
    await updateDoc(doc(db, CLIENT_CREDITS_COLLECTION, record.id), payload);
    creditsCache = sortByCreatedAtDesc(
      creditsCache.map((r) =>
        r.id === record.id
          ? {
              ...r,
              amountOwedMAD: nextRemaining,
              status: nextStatus,
              barberBalances: Object.keys(cleanedBalances).length > 0 ? cleanedBalances : undefined,
              transactions: nextTransactions,
              lastPaymentMethod: payMethod,
              lastPaidAt: nowIso,
              ...(nextOnlinePaid > 0 ? { onlineBankPaidMAD: nextOnlinePaid } : {}),
              ...(cleanActor ? { lastPaidBy: cleanActor } : {}),
              updatedAt: nowIso,
            }
          : r
      )
    );
    hasCreditsHydrated = true;
    notifyCreditsListeners();
    emitRealtimeSyncHint('credits');
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.UPDATE,
      `${CLIENT_CREDITS_COLLECTION}/${record.id}`
    );
  }
}

export async function deleteManualClientCredit(creditId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, CLIENT_CREDITS_COLLECTION, creditId));
    creditsCache = creditsCache.filter((r) => r.id !== creditId);
    hasCreditsHydrated = true;
    notifyCreditsListeners();
    emitRealtimeSyncHint('credits');
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.DELETE,
      `${CLIENT_CREDITS_COLLECTION}/${creditId}`
    );
  }
}

export async function submitClientCreditDispute(input: {
  clientName: string;
  clientPhone: string;
  totalOwedSnapshotMAD: number;
  creditorSummary: string;
  message: string;
  targetBarberId?: string;
}): Promise<CreditDisputeRecord> {
  const id = sanitizeCreditId(
    `disp_${getTrustedNowMs()}_${Math.random().toString(36).slice(2, 6)}`
  );
  const nowIso = getTrustedNowIso().slice(0, 64);
  const cleanPhone = String(input.clientPhone || '').trim().slice(0, 40);
  const normalizedPhone = (
    normalizeMoroccanPhoneDigits(cleanPhone) ||
    cleanPhone.replace(/\D/g, '') ||
    '0000'
  ).slice(0, 32);
  const cleanName = String(input.clientName || '').trim().slice(0, 120) || 'زبون';
  const cleanMsg = String(input.message || '').trim().slice(0, 600);
  const cleanCreditor = String(input.creditorSummary || '').trim().slice(0, 240) || 'صالون بومليك';

  const record: CreditDisputeRecord = {
    id,
    clientName: cleanName,
    clientPhone: cleanPhone.length >= 6 ? cleanPhone : normalizedPhone.padEnd(6, '0'),
    normalizedPhone: normalizedPhone.length >= 4 ? normalizedPhone : '0000',
    totalOwedSnapshotMAD: clampCreditAmount(input.totalOwedSnapshotMAD),
    creditorSummary: cleanCreditor,
    message: cleanMsg || 'استفسار حول الكريدي المسجل',
    status: 'open',
    createdAt: nowIso,
    updatedAt: nowIso,
    ...(input.targetBarberId?.trim()
      ? { targetBarberId: input.targetBarberId.trim().slice(0, 64) }
      : {}),
  };

  try {
    await setDoc(doc(db, CREDIT_DISPUTES_COLLECTION, id), record);
    disputesCache = sortByCreatedAtDesc([record, ...disputesCache.filter((d) => d.id !== id)]);
    hasDisputesHydrated = true;
    notifyDisputesListeners();
    emitRealtimeSyncHint('credits');
    return record;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `${CREDIT_DISPUTES_COLLECTION}/${id}`);
  }
}

export async function updateCreditDisputeStatus(
  disputeId: string,
  patch: {
    status: CreditDisputeStatus;
    staffNote?: string;
    resolvedBy?: string;
  }
): Promise<void> {
  const nowIso = getTrustedNowIso().slice(0, 64);
  const payload: Record<string, unknown> = {
    status: patch.status,
    updatedAt: nowIso,
  };

  if (patch.staffNote !== undefined) {
    const trimmed = patch.staffNote.trim().slice(0, 400);
    payload.staffNote = trimmed ? trimmed : deleteField();
  }
  if (patch.resolvedBy !== undefined) {
    const cleanActor = patch.resolvedBy.trim().slice(0, 100);
    payload.resolvedBy = cleanActor ? cleanActor : deleteField();
  }
  if (patch.status === 'resolved') {
    payload.resolvedAt = nowIso;
  } else {
    payload.resolvedAt = deleteField();
  }

  try {
    await updateDoc(doc(db, CREDIT_DISPUTES_COLLECTION, disputeId), payload);
    disputesCache = sortByCreatedAtDesc(
      disputesCache.map((d) => {
        if (d.id !== disputeId) return d;
        const next: CreditDisputeRecord = {
          ...d,
          status: patch.status,
          updatedAt: nowIso,
        };
        if (patch.staffNote !== undefined) {
          const trimmed = patch.staffNote.trim().slice(0, 400);
          if (trimmed) next.staffNote = trimmed;
          else delete next.staffNote;
        }
        if (patch.resolvedBy !== undefined) {
          const cleanActor = patch.resolvedBy.trim().slice(0, 100);
          if (cleanActor) next.resolvedBy = cleanActor;
          else delete next.resolvedBy;
        }
        if (patch.status === 'resolved') next.resolvedAt = nowIso;
        else delete next.resolvedAt;
        return next;
      })
    );
    hasDisputesHydrated = true;
    notifyDisputesListeners();
    emitRealtimeSyncHint('credits');
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `${CREDIT_DISPUTES_COLLECTION}/${disputeId}`);
  }
}

export async function deleteCreditDispute(disputeId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, CREDIT_DISPUTES_COLLECTION, disputeId));
    disputesCache = disputesCache.filter((d) => d.id !== disputeId);
    hasDisputesHydrated = true;
    notifyDisputesListeners();
    emitRealtimeSyncHint('credits');
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `${CREDIT_DISPUTES_COLLECTION}/${disputeId}`);
  }
}

export async function submitCreditSettlementRequest(input: {
  sourceType: CreditSettlementSourceType;
  sourceId?: string;
  barberId?: string;
  barberName?: string;
  clientName: string;
  clientPhone?: string;
  actionType: CreditSettlementActionType;
  originalRemainingMAD: number;
  requestedAmountMAD: number;
  note?: string;
  paymentMethod?: PaymentMethod;
  submittedBy: string;
  submittedRole: 'client' | 'barber' | 'caisse' | 'master';
}): Promise<CreditSettlementRequest> {
  const id = sanitizeCreditId(
    `csreq_${getTrustedNowMs()}_${Math.random().toString(36).slice(2, 6)}`
  );
  const nowIso = getTrustedNowIso().slice(0, 64);
  const cleanPhone = String(input.clientPhone || '').trim().slice(0, 40);
  const normalizedPhone = cleanPhone
    ? (normalizeMoroccanPhoneDigits(cleanPhone) || cleanPhone.replace(/\D/g, '')).slice(0, 32)
    : '';
  const cleanName = String(input.clientName || '').trim().slice(0, 120) || 'زبون';
  const orig = clampCreditAmount(input.originalRemainingMAD);
  const reqAmt = clampCreditAmount(input.requestedAmountMAD);
  const cleanSourceId = String(input.sourceId || '').trim().slice(0, 128);
  const cleanBarberId = String(input.barberId || '').trim().slice(0, 64);
  const cleanBarberName = String(input.barberName || '').trim().slice(0, 100);
  const cleanNote = String(input.note || '').trim().slice(0, 400);
  const resolvedPayMethod: PaymentMethod | undefined =
    input.actionType === 'pay' && (input.paymentMethod === 'online_bank' || input.paymentMethod === 'cash')
      ? input.paymentMethod
      : undefined;

  const record: CreditSettlementRequest = {
    id,
    sourceType: input.sourceType,
    ...(cleanSourceId ? { sourceId: cleanSourceId } : {}),
    ...(cleanBarberId ? { barberId: cleanBarberId } : {}),
    ...(cleanBarberName ? { barberName: cleanBarberName } : {}),
    clientName: cleanName,
    clientPhone: cleanPhone,
    normalizedPhone,
    actionType: input.actionType,
    originalRemainingMAD: orig,
    requestedAmountMAD: reqAmt,
    status: 'pending',
    ...(cleanNote ? { note: cleanNote } : {}),
    ...(resolvedPayMethod ? { paymentMethod: resolvedPayMethod } : {}),
    submittedBy: String(input.submittedBy || cleanName).trim().slice(0, 100),
    submittedRole: input.submittedRole,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  try {
    await setDoc(doc(db, CREDIT_SETTLEMENT_REQUESTS_COLLECTION, id), {
      ...record,
      firestoreServerCreatedAt: serverTimestamp(),
    });
    settlementRequestsCache = sortByCreatedAtDesc([
      record,
      ...settlementRequestsCache.filter((r) => r.id !== id),
    ]);
    hasSettlementRequestsHydrated = true;
    notifySettlementRequestsListeners();
    emitRealtimeSyncHint('credits');
    return record;
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.CREATE,
      `${CREDIT_SETTLEMENT_REQUESTS_COLLECTION}/${id}`
    );
  }
}

export async function confirmCreditSettlementRequest(params: {
  request: CreditSettlementRequest;
  approvedAmountMAD: number;
  reviewedBy: string;
  reviewerNote?: string;
  paymentMethod?: PaymentMethod;
  caisseEntries: CaisseEntry[];
  manualCredits: ClientCreditRecord[];
}): Promise<number> {
  const {
    request,
    approvedAmountMAD,
    reviewedBy,
    reviewerNote,
    paymentMethod,
    caisseEntries,
    manualCredits,
  } = params;
  const cleanApproved = clampCreditAmount(approvedAmountMAD);
  const nowIso = getTrustedNowIso().slice(0, 64);
  const todayBiz = getSalonBusinessDate();
  const cleanActor = String(reviewedBy || 'Hassan ait boumlik').trim().slice(0, 100);
  const effectiveMethod: PaymentMethod =
    paymentMethod === 'online_bank' || request.paymentMethod === 'online_bank'
      ? paymentMethod || 'online_bank'
      : 'cash';

  let remainingToApply = cleanApproved;
  let totalApplied = 0;

  const applyToCaisseEntry = async (entry: CaisseEntry, maxToApply: number): Promise<number> => {
    const curRem = getEffectiveCaisseCreditRemaining(entry);
    const applyAmt = Math.min(curRem, maxToApply);
    if (applyAmt <= 0) return 0;

    if (request.actionType === 'pay') {
      await recordCaisseCreditRepayment({
        creditEntry: entry,
        amountRepaidMAD: applyAmt,
        repaidDate: todayBiz,
        actorRole: 'master',
        actorName: cleanActor,
        paymentMethod: effectiveMethod,
      });
    } else {
      const nextRem = Math.max(0, Math.round((curRem - applyAmt) * 100) / 100);
      await updateCaisseEntry(entry.id, {
        creditRemainingMAD: nextRem,
        creditStatus: nextRem <= 0 ? 'paid' : 'partial',
        note: entry.note
          ? `${entry.note} · فك الكريدي (${applyAmt} MAD)`
          : `فك الكريدي (${applyAmt} MAD)`,
      });
    }
    return applyAmt;
  };

  if (cleanApproved > 0) {
    if (request.sourceType === 'caisse' && request.sourceId) {
      const target = caisseEntries.find((e) => e.id === request.sourceId);
      if (target) {
        const applied = await applyToCaisseEntry(target, remainingToApply);
        totalApplied += applied;
        remainingToApply = Math.max(0, remainingToApply - applied);
      }
    } else if (request.sourceType === 'manual' && request.sourceId) {
      const target = manualCredits.find((r) => r.id === request.sourceId);
      const owed = target
        ? request.barberId
          ? getManualCreditRemainingForBarber(target, request.barberId) || getEffectiveManualCreditRemaining(target)
          : getEffectiveManualCreditRemaining(target)
        : 0;
      if (target && owed > 0) {
        const applyAmt = Math.min(owed, remainingToApply);
        if (applyAmt > 0) {
          await recordManualCreditPayment(target, applyAmt, {
            paymentMethod: request.actionType === 'pay' ? effectiveMethod : 'cash',
            actorName: cleanActor,
            barberId: request.barberId,
            actionType: request.actionType,
            note: request.note,
            source: 'settlement_request',
            sourceId: request.id,
          });
          totalApplied += applyAmt;
          remainingToApply = Math.max(0, remainingToApply - applyAmt);
        }
      }
    } else {
      // 'aggregate': apply across matching open caisse entries and manual records by normalizedPhone (and optional barberId)
      const normPhone =
        request.normalizedPhone ||
        normalizeMoroccanPhoneDigits(request.clientPhone || '');
      if (normPhone) {
        const matchingCaisse = caisseEntries.filter((e) => {
          if (getEffectiveCaisseCreditRemaining(e) <= 0) return false;
          if (request.barberId && !matchesCaisseBarber(e.barberId, e.barberName, request.barberId)) {
            return false;
          }
          return normalizeMoroccanPhoneDigits(e.clientPhone || '') === normPhone;
        });
        for (const ce of matchingCaisse) {
          if (remainingToApply <= 0) break;
          const applied = await applyToCaisseEntry(ce, remainingToApply);
          totalApplied += applied;
          remainingToApply = Math.max(0, remainingToApply - applied);
        }

        const matchingManual = manualCredits.filter((r) => {
          if (getEffectiveManualCreditRemaining(r) <= 0) return false;
          if (
            request.barberId &&
            getManualCreditRemainingForBarber(r, request.barberId) <= 0
          ) {
            return false;
          }
          return doesManualCreditMatchPhone(r, normPhone);
        });
        for (const rec of matchingManual) {
          if (remainingToApply <= 0) break;
          const recOwed = request.barberId
            ? getManualCreditRemainingForBarber(rec, request.barberId)
            : getEffectiveManualCreditRemaining(rec);
          const applyAmt = Math.min(recOwed, remainingToApply);
          if (applyAmt > 0) {
            await recordManualCreditPayment(rec, applyAmt, {
              paymentMethod: request.actionType === 'pay' ? effectiveMethod : 'cash',
              actorName: cleanActor,
              barberId: request.barberId,
              actionType: request.actionType,
              note: request.note,
              source: 'settlement_request',
              sourceId: request.id,
            });
            totalApplied += applyAmt;
            remainingToApply = Math.max(0, remainingToApply - applyAmt);
          }
        }
      }
    }
  }

  const updatePayload: Record<string, unknown> = {
    status: 'confirmed',
    approvedAmountMAD: cleanApproved,
    reviewedBy: cleanActor,
    reviewedAt: nowIso,
    updatedAt: nowIso,
  };
  if (request.actionType === 'pay') {
    updatePayload.paymentMethod = effectiveMethod;
  }
  if (reviewerNote !== undefined) {
    const cleanRevNote = reviewerNote.trim().slice(0, 400);
    updatePayload.reviewerNote = cleanRevNote ? cleanRevNote : deleteField();
  }

  try {
    await updateDoc(
      doc(db, CREDIT_SETTLEMENT_REQUESTS_COLLECTION, request.id),
      updatePayload
    );
    settlementRequestsCache = sortByCreatedAtDesc(
      settlementRequestsCache.map((r) => {
        if (r.id !== request.id) return r;
        const next: CreditSettlementRequest = {
          ...r,
          status: 'confirmed',
          approvedAmountMAD: cleanApproved,
          ...(request.actionType === 'pay' ? { paymentMethod: effectiveMethod } : {}),
          reviewedBy: cleanActor,
          reviewedAt: nowIso,
          updatedAt: nowIso,
        };
        if (reviewerNote !== undefined) {
          const cleanRevNote = reviewerNote.trim().slice(0, 400);
          if (cleanRevNote) next.reviewerNote = cleanRevNote;
          else delete next.reviewerNote;
        }
        return next;
      })
    );
    hasSettlementRequestsHydrated = true;
    notifySettlementRequestsListeners();
    emitRealtimeSyncHint('credits');
    emitRealtimeSyncHint('caisse');
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.UPDATE,
      `${CREDIT_SETTLEMENT_REQUESTS_COLLECTION}/${request.id}`
    );
  }

  return Math.round(totalApplied * 100) / 100 || cleanApproved;
}

export async function rejectCreditSettlementRequest(params: {
  requestId: string;
  reviewedBy: string;
  reviewerNote?: string;
}): Promise<void> {
  const nowIso = getTrustedNowIso().slice(0, 64);
  const cleanReviewer = String(params.reviewedBy || 'Hassan ait boumlik').trim().slice(0, 100);
  const payload: Record<string, unknown> = {
    status: 'rejected',
    reviewedBy: cleanReviewer,
    reviewedAt: nowIso,
    updatedAt: nowIso,
  };
  if (params.reviewerNote !== undefined) {
    const cleanRevNote = params.reviewerNote.trim().slice(0, 400);
    payload.reviewerNote = cleanRevNote ? cleanRevNote : deleteField();
  }

  try {
    await updateDoc(
      doc(db, CREDIT_SETTLEMENT_REQUESTS_COLLECTION, params.requestId),
      payload
    );
    settlementRequestsCache = sortByCreatedAtDesc(
      settlementRequestsCache.map((r) => {
        if (r.id !== params.requestId) return r;
        const next: CreditSettlementRequest = {
          ...r,
          status: 'rejected',
          reviewedBy: cleanReviewer,
          reviewedAt: nowIso,
          updatedAt: nowIso,
        };
        if (params.reviewerNote !== undefined) {
          const cleanRevNote = params.reviewerNote.trim().slice(0, 400);
          if (cleanRevNote) next.reviewerNote = cleanRevNote;
          else delete next.reviewerNote;
        }
        return next;
      })
    );
    hasSettlementRequestsHydrated = true;
    notifySettlementRequestsListeners();
    emitRealtimeSyncHint('credits');
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.UPDATE,
      `${CREDIT_SETTLEMENT_REQUESTS_COLLECTION}/${params.requestId}`
    );
  }
}

export async function deleteCreditSettlementRequest(requestId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, CREDIT_SETTLEMENT_REQUESTS_COLLECTION, requestId));
    settlementRequestsCache = settlementRequestsCache.filter((r) => r.id !== requestId);
    hasSettlementRequestsHydrated = true;
    notifySettlementRequestsListeners();
    emitRealtimeSyncHint('credits');
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.DELETE,
      `${CREDIT_SETTLEMENT_REQUESTS_COLLECTION}/${requestId}`
    );
  }
}

export interface UnifiedCreditBarberBreakdown {
  barberId: string;
  barberName: string;
  arName: string;
  manualMAD: number;
  caisseMAD: number;
  totalMAD: number;
}

export interface UnifiedClientCreditAccount {
  accountKey: string;
  clientName: string;
  primaryPhone: string;
  normalizedPhone: string;
  allPhones: string[];
  manualRecords: ClientCreditRecord[];
  caisseEntries: CaisseEntry[];
  openCaisseEntries: CaisseEntry[];
  depositEntries: CaisseEntry[];
  clientDepositMAD: number;
  clientDepositCount: number;
  openManualMAD: number;
  openCaisseMAD: number;
  totalOwedMAD: number;
  barberBreakdowns: UnifiedCreditBarberBreakdown[];
  openBarberIds: string[];
  involvedBarberIds: string[];
  transactions: ClientCreditTransaction[];
  latestDate: string;
  latestActivityIso: string;
  status: ManualCreditStatus;
}

export function buildUnifiedClientCreditAccounts(
  manualCredits: ClientCreditRecord[],
  caisseEntries: CaisseEntry[],
  rosterMembers?: RosterMemberAccount[]
): UnifiedClientCreditAccount[] {
  interface MutableBucket {
    accountKey: string;
    names: string[];
    phones: string[];
    phoneSet: Set<string>;
    normPhones: Set<string>;
    manualRecords: ClientCreditRecord[];
    caisseEntries: CaisseEntry[];
    repaymentEntries: CaisseEntry[];
    depositEntries: CaisseEntry[];
  }

  const buckets = new Map<string, MutableBucket>();
  const normToBucketKey = new Map<string, string>();

  const registerPhoneInBucket = (bucket: MutableBucket, rawPhone?: string) => {
    const clean = String(rawPhone || '').trim();
    if (!clean) return;
    const norm = normalizeCreditPhoneKey(clean);
    const dedup = norm || clean.toLowerCase();
    if (!bucket.phoneSet.has(dedup)) {
      bucket.phoneSet.add(dedup);
      bucket.phones.push(clean);
    }
    if (norm.length >= 6) {
      bucket.normPhones.add(norm);
      if (!normToBucketKey.has(norm)) {
        normToBucketKey.set(norm, bucket.accountKey);
      }
    }
  };

  const getOrCreateBucket = (
    preferredKey: string,
    candidatePhones: string[],
    clientName?: string
  ): MutableBucket => {
    for (const ph of candidatePhones) {
      const norm = normalizeCreditPhoneKey(ph);
      if (norm.length >= 6 && normToBucketKey.has(norm)) {
        const existingKey = normToBucketKey.get(norm)!;
        const existing = buckets.get(existingKey);
        if (existing) {
          if (clientName && clientName.trim() && clientName.trim() !== 'زبون') {
            existing.names.push(clientName.trim());
          }
          candidatePhones.forEach((p) => registerPhoneInBucket(existing, p));
          return existing;
        }
      }
    }

    let bucket = buckets.get(preferredKey);
    if (!bucket) {
      bucket = {
        accountKey: preferredKey,
        names: [],
        phones: [],
        phoneSet: new Set(),
        normPhones: new Set(),
        manualRecords: [],
        caisseEntries: [],
        repaymentEntries: [],
        depositEntries: [],
      };
      buckets.set(preferredKey, bucket);
    }
    if (clientName && clientName.trim() && clientName.trim() !== 'زبون') {
      bucket.names.push(clientName.trim());
    }
    candidatePhones.forEach((p) => registerPhoneInBucket(bucket!, p));
    return bucket;
  };

  manualCredits.forEach((rec) => {
    const phones = [
      rec.clientPhone,
      ...(Array.isArray(rec.additionalPhones) ? rec.additionalPhones : []),
    ]
      .map((p) => String(p || '').trim())
      .filter(Boolean);
    const primaryNorm =
      (rec.normalizedPhone && rec.normalizedPhone.length >= 6 ? rec.normalizedPhone : '') ||
      phones.map((p) => normalizeCreditPhoneKey(p)).find((n) => n.length >= 6) ||
      '';
    const key = primaryNorm ? `phone:${primaryNorm}` : `manual:${rec.id}`;
    const bucket = getOrCreateBucket(key, phones, rec.clientName);
    bucket.manualRecords.push(rec);
  });

  // Caisse entries that created debt
  caisseEntries.forEach((ce) => {
    const hasDebtHistory =
      getEffectiveCaisseCreditRemaining(ce) > 0 || (Number(ce.creditAmountMAD) || 0) > 0;
    if (!hasDebtHistory) return;
    const phones = ce.clientPhone ? [ce.clientPhone] : [];
    const norm = normalizeCreditPhoneKey(ce.clientPhone);
    const key = norm.length >= 6 ? `phone:${norm}` : `caisse:${ce.id}`;
    const bucket = getOrCreateBucket(key, phones, ce.clientName);
    bucket.caisseEntries.push(ce);
  });

  // Caisse client_deposit ("فلوسو" / non-revenue advance deposits) linked to client profile
  caisseEntries.forEach((ce) => {
    if (ce.type !== 'client_deposit') return;
    const phones = ce.clientPhone ? [ce.clientPhone] : [];
    const norm = normalizeCreditPhoneKey(ce.clientPhone);
    const cleanName = (ce.clientName || '').trim().toLowerCase();
    let bucket: MutableBucket | undefined;
    if (norm.length >= 6 && normToBucketKey.has(norm)) {
      bucket = buckets.get(normToBucketKey.get(norm)!);
    } else if (!norm && cleanName) {
      for (const b of buckets.values()) {
        if (b.names.some((n) => n.trim().toLowerCase() === cleanName)) {
          bucket = b;
          break;
        }
      }
    }
    if (!bucket) {
      const key =
        norm.length >= 6
          ? `phone:${norm}`
          : cleanName
          ? `name:${cleanName}`
          : `deposit:${ce.id}`;
      bucket = getOrCreateBucket(key, phones, ce.clientName);
    } else if (ce.clientName && ce.clientName.trim() && ce.clientName.trim() !== 'زبون') {
      bucket.names.push(ce.clientName.trim());
    }
    bucket.depositEntries.push(ce);
  });

  // Attach credit_repayment Caisse entries matching existing client phones
  caisseEntries.forEach((ce) => {
    if (ce.type !== 'credit_repayment') return;
    const norm = normalizeCreditPhoneKey(ce.clientPhone);
    if (norm.length < 6) return;
    const bKey = normToBucketKey.get(norm);
    if (!bKey) return;
    const bucket = buckets.get(bKey);
    if (bucket) {
      bucket.repaymentEntries.push(ce);
    }
  });

  const accounts: UnifiedClientCreditAccount[] = [];

  buckets.forEach((bucket) => {
    const clientName = bucket.names[0] || 'زبون';
    const primaryPhone = bucket.phones[0] || '';
    const normalizedPhone =
      Array.from(bucket.normPhones)[0] || normalizeCreditPhoneKey(primaryPhone);

    const openCaisseEntries = bucket.caisseEntries.filter(
      (ce) => getEffectiveCaisseCreditRemaining(ce) > 0
    );

    const openManualMAD =
      Math.round(
        bucket.manualRecords.reduce((s, r) => s + getEffectiveManualCreditRemaining(r), 0) * 100
      ) / 100;
    const openCaisseMAD =
      Math.round(
        openCaisseEntries.reduce((s, ce) => s + getEffectiveCaisseCreditRemaining(ce), 0) * 100
      ) / 100;
    const totalOwedMAD = Math.round((openManualMAD + openCaisseMAD) * 100) / 100;
    const clientDepositMAD =
      Math.round(
        bucket.depositEntries.reduce((s, d) => s + (Number(d.amountPaidMAD) || 0), 0) * 100
      ) / 100;

    // Per-barber open breakdowns
    const barberMap = new Map<string, UnifiedCreditBarberBreakdown>();
    const involvedBarbers = new Set<string>();

    const ensureBarberRow = (rawBarberId: string, rawBarberName?: string) => {
      const canonical = resolveCaisseBarberId(rawBarberId || 'hassan', rawBarberName, rosterMembers);
      involvedBarbers.add(canonical);
      let row = barberMap.get(canonical);
      if (!row) {
        const meta = getCaisseBarberMeta(canonical, rosterMembers);
        row = {
          barberId: canonical,
          barberName: meta.name,
          arName: meta.arName,
          manualMAD: 0,
          caisseMAD: 0,
          totalMAD: 0,
        };
        barberMap.set(canonical, row);
      }
      return row;
    };

    bucket.manualRecords.forEach((rec) => {
      const fallbackBarber = resolveCaisseBarberId(
        rec.barberId || 'hassan',
        rec.barberName,
        rosterMembers
      );
      involvedBarbers.add(fallbackBarber);
      const balances = getManualCreditBarberBalances(rec, rosterMembers);
      Object.entries(balances).forEach(([bId, amt]) => {
        if (amt <= 0) return;
        const row = ensureBarberRow(bId);
        row.manualMAD = Math.round((row.manualMAD + amt) * 100) / 100;
        row.totalMAD = Math.round((row.manualMAD + row.caisseMAD) * 100) / 100;
      });
    });

    bucket.caisseEntries.forEach((ce) => {
      const canonical = resolveCaisseBarberId(ce.barberId, ce.barberName, rosterMembers);
      involvedBarbers.add(canonical);
      const rem = getEffectiveCaisseCreditRemaining(ce);
      if (rem > 0) {
        const row = ensureBarberRow(canonical, ce.barberName);
        row.caisseMAD = Math.round((row.caisseMAD + rem) * 100) / 100;
        row.totalMAD = Math.round((row.manualMAD + row.caisseMAD) * 100) / 100;
      }
    });

    bucket.depositEntries.forEach((de) => {
      const canonical = resolveCaisseBarberId(de.barberId, de.barberName, rosterMembers);
      involvedBarbers.add(canonical);
    });

    const barberBreakdowns = Array.from(barberMap.values())
      .filter((b) => b.totalMAD > 0)
      .sort((a, b) => b.totalMAD - a.totalMAD);
    const openBarberIds = barberBreakdowns.map((b) => b.barberId);

    // Unified chronological transaction timeline across manual + Caisse entries + client deposits
    const txList: ClientCreditTransaction[] = [];
    const seenTxIds = new Set<string>();

    bucket.manualRecords.forEach((rec) => {
      buildManualRecordBaselineTransactions(rec, rosterMembers).forEach((tx) => {
        const canonical = resolveCaisseBarberId(tx.barberId || 'hassan', tx.barberName, rosterMembers);
        involvedBarbers.add(canonical);
        if (seenTxIds.has(tx.id)) return;
        seenTxIds.add(tx.id);
        txList.push({
          ...tx,
          barberId: canonical,
          barberName: tx.barberName || getCaisseBarberMeta(canonical, rosterMembers).arName,
        });
      });
    });

    bucket.caisseEntries.forEach((ce) => {
      const canonical = resolveCaisseBarberId(ce.barberId, ce.barberName, rosterMembers);
      const meta = getCaisseBarberMeta(canonical, rosterMembers);
      const creditAmt = clampCreditAmount(ce.creditAmountMAD || ce.creditRemainingMAD);
      if (creditAmt > 0) {
        const txId = `caisse_add_${ce.id}`;
        if (!seenTxIds.has(txId)) {
          seenTxIds.add(txId);
          txList.push({
            id: txId,
            type: 'add',
            amountMAD: creditAmt,
            balanceAfterMAD: getEffectiveCaisseCreditRemaining(ce),
            barberId: canonical,
            barberName: meta.arName,
            date: ce.date || asIsoString(ce.createdAt, '').slice(0, 10),
            note: ce.note || (ce.serviceNames?.length ? ce.serviceNames.join(' + ') : 'كريدي من لاكيس'),
            source: 'caisse',
            sourceId: ce.id,
            createdAt: ce.createdAt || `${ce.date}T12:00:00.000Z`,
            createdBy: ce.createdByName || meta.arName,
          });
        }
      }
    });

    bucket.repaymentEntries.forEach((rep) => {
      const canonical = resolveCaisseBarberId(rep.barberId, rep.barberName, rosterMembers);
      const meta = getCaisseBarberMeta(canonical, rosterMembers);
      const txId = `caisse_rep_${rep.id}`;
      if (!seenTxIds.has(txId)) {
        seenTxIds.add(txId);
        txList.push({
          id: txId,
          type: 'payment',
          amountMAD: clampCreditAmount(rep.amountPaidMAD),
          barberId: canonical,
          barberName: meta.arName,
          date: rep.date || asIsoString(rep.createdAt, '').slice(0, 10),
          note: rep.note || 'أداء كريدي في لاكيس',
          paymentMethod: rep.paymentMethod || 'cash',
          source: 'caisse',
          sourceId: rep.id,
          createdAt: rep.createdAt || `${rep.date}T12:00:00.000Z`,
          createdBy: rep.createdByName || meta.arName,
        });
      }
    });

    bucket.depositEntries.forEach((dep) => {
      const canonical = resolveCaisseBarberId(dep.barberId, dep.barberName, rosterMembers);
      const meta = getCaisseBarberMeta(canonical, rosterMembers);
      const txId = `caisse_dep_${dep.id}`;
      if (!seenTxIds.has(txId)) {
        seenTxIds.add(txId);
        txList.push({
          id: txId,
          type: 'deposit',
          amountMAD: clampCreditAmount(dep.amountPaidMAD),
          barberId: canonical,
          barberName: meta.arName,
          date: dep.date || asIsoString(dep.createdAt, '').slice(0, 10),
          note: dep.note || 'فلوسو (رصيد مسبق في الحساب)',
          paymentMethod: dep.paymentMethod || 'cash',
          source: 'caisse',
          sourceId: dep.id,
          createdAt: dep.createdAt || `${dep.date}T12:00:00.000Z`,
          createdBy: dep.createdByName || meta.arName,
        });
      }
    });

    txList.sort((a, b) => safeCompareDesc(a.createdAt, b.createdAt));

    const allDates = [
      ...bucket.manualRecords.map(
        (r) => asDateString(r.creditDate, '') || asIsoString(r.createdAt, '').slice(0, 10)
      ),
      ...bucket.caisseEntries.map((c) => asDateString(c.date, '')),
      ...bucket.depositEntries.map((d) => asDateString(d.date, '')),
      ...txList.map((t) => asDateString(t.date, '')),
    ]
      .filter(Boolean)
      .sort()
      .reverse();

    const latestActivityIso =
      txList[0]?.createdAt ||
      bucket.manualRecords[0]?.updatedAt ||
      bucket.caisseEntries[0]?.updatedAt ||
      bucket.depositEntries[0]?.updatedAt ||
      '';

    const status: ManualCreditStatus =
      totalOwedMAD <= 0
        ? 'paid'
        : bucket.manualRecords.some((r) => r.status === 'partial') ||
          openCaisseEntries.some((c) => c.creditStatus === 'partial')
        ? 'partial'
        : 'open';

    accounts.push({
      accountKey: bucket.accountKey,
      clientName,
      primaryPhone,
      normalizedPhone,
      allPhones: bucket.phones,
      manualRecords: sortByCreatedAtDesc(bucket.manualRecords),
      caisseEntries: sortByCreatedAtDesc(bucket.caisseEntries),
      openCaisseEntries: sortByCreatedAtDesc(openCaisseEntries),
      depositEntries: sortByCreatedAtDesc(bucket.depositEntries),
      clientDepositMAD,
      clientDepositCount: bucket.depositEntries.length,
      openManualMAD,
      openCaisseMAD,
      totalOwedMAD,
      barberBreakdowns,
      openBarberIds,
      involvedBarberIds: Array.from(involvedBarbers),
      transactions: txList,
      latestDate: allDates[0] || getSalonBusinessDate(),
      latestActivityIso,
      status,
    });
  });

  return accounts.sort((a, b) => {
    const aOpen = a.totalOwedMAD > 0 ? 2 : a.clientDepositMAD > 0 ? 1 : 0;
    const bOpen = b.totalOwedMAD > 0 ? 2 : b.clientDepositMAD > 0 ? 1 : 0;
    if (aOpen !== bOpen) return bOpen - aOpen;
    return safeCompareDesc(a.latestActivityIso, b.latestActivityIso);
  });
}

export interface CreditorBreakdownItem {
  creditorKey: string;
  creditorLabel: string;
  barberId?: string;
  amountMAD: number;
  source: 'caisse' | 'manual' | 'combined';
}

export interface OutstandingPhoneCreditSummary {
  hasCredit: boolean;
  normalizedPhone: string;
  totalOwedMAD: number;
  caisseCreditMAD: number;
  manualCreditMAD: number;
  caisseItems: CaisseEntry[];
  manualItems: ClientCreditRecord[];
  matchedClientNames: string[];
  creditDates: string[];
  nearestCreditDate?: string;
  creditorBreakdowns: CreditorBreakdownItem[];
}

export function computeOutstandingCreditsForPhone(
  rawPhone: string,
  caisseEntries: CaisseEntry[],
  manualCredits: ClientCreditRecord[],
  rosterMembers?: RosterMemberAccount[]
): OutstandingPhoneCreditSummary {
  const norm = normalizeCreditPhoneKey(rawPhone || '');
  if (!norm || norm.length < 6) {
    return {
      hasCredit: false,
      normalizedPhone: norm,
      totalOwedMAD: 0,
      caisseCreditMAD: 0,
      manualCreditMAD: 0,
      caisseItems: [],
      manualItems: [],
      matchedClientNames: [],
      creditDates: [],
      creditorBreakdowns: [],
    };
  }

  const caisseItems = caisseEntries.filter(
    (entry) =>
      getEffectiveCaisseCreditRemaining(entry) > 0 &&
      normalizeCreditPhoneKey(entry.clientPhone || '') === norm
  );

  const manualItems = manualCredits.filter(
    (rec) => getEffectiveManualCreditRemaining(rec) > 0 && doesManualCreditMatchPhone(rec, norm)
  );

  const caisseCreditMAD =
    Math.round(
      caisseItems.reduce((sum, item) => sum + getEffectiveCaisseCreditRemaining(item), 0) * 100
    ) / 100;

  const manualCreditMAD =
    Math.round(
      manualItems.reduce((sum, item) => sum + getEffectiveManualCreditRemaining(item), 0) * 100
    ) / 100;

  const totalOwedMAD = Math.round((caisseCreditMAD + manualCreditMAD) * 100) / 100;

  const namesSet = new Set<string>();
  const datesSet = new Set<string>();
  manualItems.forEach((m) => {
    const cname = asStr(m.clientName, '').trim();
    if (cname) namesSet.add(cname);
    const d = asDateString(m.creditDate, '') || asIsoString(m.createdAt, '').slice(0, 10);
    if (d) datesSet.add(d);
  });
  caisseItems.forEach((c) => {
    const cname = asStr(c.clientName, '').trim();
    if (cname) namesSet.add(cname);
    const d = asDateString(c.date, '') || asIsoString(c.createdAt, '').slice(0, 10);
    if (d) datesSet.add(d);
  });

  const creditDates = Array.from(datesSet).sort().reverse();

  // Merge creditors by canonical barber across BOTH Caisse and Manual registries
  // so multi-barber breakdowns show each distinct barber and exact amount owed cleanly.
  const breakdownMap = new Map<string, CreditorBreakdownItem>();

  const addCreditorAmount = (
    rawBarberId: string,
    rawBarberName: string | undefined,
    amt: number,
    src: 'caisse' | 'manual'
  ) => {
    if (amt <= 0) return;
    const canonical = resolveCaisseBarberId(rawBarberId || 'hassan', rawBarberName, rosterMembers);
    const meta = getCaisseBarberMeta(canonical, rosterMembers);
    const label =
      canonical === 'hassan'
        ? 'إدارة الصالون (حسن أيت بومليك)'
        : meta.arName || rawBarberName || canonical;
    const prev = breakdownMap.get(canonical);
    if (prev) {
      prev.amountMAD = Math.round((prev.amountMAD + amt) * 100) / 100;
      if (prev.source !== src) {
        prev.source = 'combined';
      }
    } else {
      breakdownMap.set(canonical, {
        creditorKey: `barber_${canonical}`,
        creditorLabel: label,
        barberId: canonical,
        amountMAD: Math.round(amt * 100) / 100,
        source: src,
      });
    }
  };

  caisseItems.forEach((entry) => {
    addCreditorAmount(
      entry.barberId,
      entry.barberName,
      getEffectiveCaisseCreditRemaining(entry),
      'caisse'
    );
  });

  manualItems.forEach((rec) => {
    const balances = getManualCreditBarberBalances(rec, rosterMembers);
    Object.entries(balances).forEach(([bId, amt]) => {
      addCreditorAmount(
        bId,
        bId === rec.barberId ? rec.barberName : undefined,
        amt,
        'manual'
      );
    });
  });

  const creditorBreakdowns = Array.from(breakdownMap.values()).sort(
    (a, b) => b.amountMAD - a.amountMAD
  );

  return {
    hasCredit: totalOwedMAD > 0,
    normalizedPhone: norm,
    totalOwedMAD,
    caisseCreditMAD,
    manualCreditMAD,
    caisseItems,
    manualItems,
    matchedClientNames: Array.from(namesSet),
    creditDates,
    nearestCreditDate: creditDates[0],
    creditorBreakdowns,
  };
}

/**
 * Targeted credit lookup for public booking Step 1 (avoids subscribing to
 * the entire caisse_entries and client_credits financial ledgers).
 */
export async function fetchTargetedCreditsForPhone(
  rawPhone: string,
  rosterMembers?: RosterMemberAccount[]
): Promise<OutstandingPhoneCreditSummary> {
  const norm = normalizeMoroccanPhoneDigits(rawPhone || '');
  if (!norm || norm.length < 9) {
    return computeOutstandingCreditsForPhone('', [], [], rosterMembers);
  }

  try {
    const [caisseSnap, manualPrimarySnap, manualExtraSnap] = await Promise.all([
      getDocs(
        query(collection(db, 'caisse_entries'), where('creditStatus', 'in', ['open', 'partial']))
      ),
      getDocs(
        query(collection(db, CLIENT_CREDITS_COLLECTION), where('normalizedPhone', '==', norm))
      ),
      getDocs(
        query(
          collection(db, CLIENT_CREDITS_COLLECTION),
          where('normalizedAdditionalPhones', 'array-contains', norm)
        )
      ),
    ]);

    const caisseRows = caisseSnap.docs.map((d) => coerceCaisseEntryDoc(d.data(), d.id));
    const manualById = new Map<string, ClientCreditRecord>();
    manualPrimarySnap.docs.forEach((d) => {
      const rec = coerceManualCreditDoc(d.data(), d.id);
      manualById.set(rec.id, rec);
    });
    manualExtraSnap.docs.forEach((d) => {
      const rec = coerceManualCreditDoc(d.data(), d.id);
      manualById.set(rec.id, rec);
    });

    return computeOutstandingCreditsForPhone(
      rawPhone,
      caisseRows,
      Array.from(manualById.values()),
      rosterMembers
    );
  } catch {
    return computeOutstandingCreditsForPhone(rawPhone, [], [], rosterMembers);
  }
}


