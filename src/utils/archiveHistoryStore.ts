import {
  collection,
  getDocs,
  limit,
  orderBy,
  query,
  startAfter,
  where,
  type QueryDocumentSnapshot,
  type DocumentData,
} from 'firebase/firestore';
import * as XLSX from 'xlsx';
import { db, handleFirestoreError, OperationType } from './firebase';
import {
  readTtlCache,
  recordFirestoreRead,
  writeTtlCache,
} from './firestoreQuotaStore';

export type ArchiveHistoryKind = 'caisse' | 'bookings' | 'credits' | 'crm';

export interface ArchivePageResult<T = Record<string, unknown>> {
  items: T[];
  hasMore: boolean;
  lastDoc: QueryDocumentSnapshot<DocumentData> | null;
  fromCache: boolean;
  cachedAt?: number;
}

const ARCHIVE_CACHE_TTL_MS = 10 * 60 * 1000; // 10 minutes
const DEFAULT_PAGE_SIZE = 30;

export function getMonthDateBounds(monthYyyyMm: string): {
  startDate: string;
  endDate: string;
  startIso: string;
  endIso: string;
} {
  const match = /^(\d{4})-(\d{2})$/.exec((monthYyyyMm || '').trim());
  const now = new Date();
  const year = match ? Number(match[1]) : now.getFullYear();
  const monthIdx = match ? Math.max(0, Math.min(11, Number(match[2]) - 1)) : now.getMonth();
  const lastDay = new Date(year, monthIdx + 1, 0).getDate();
  const mm = String(monthIdx + 1).padStart(2, '0');
  const startDate = `${year}-${mm}-01`;
  const endDate = `${year}-${mm}-${String(lastDay).padStart(2, '0')}`;
  return {
    startDate,
    endDate,
    startIso: `${startDate}T00:00:00.000Z`,
    endIso: `${endDate}T23:59:59.999Z`,
  };
}

function buildArchiveCacheKey(
  kind: ArchiveHistoryKind,
  startDate: string,
  endDate: string,
  pageSize: number
): string {
  return `sb_archive_cache_v1_${kind}_${startDate}_${endDate}_${pageSize}`;
}

export function getCurrentMonthInputValue(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

export function getDateOffsetYmd(daysDelta: number): string {
  const d = new Date();
  d.setDate(d.getDate() + daysDelta);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
}

export async function fetchArchiveHistoryPage(params: {
  kind: ArchiveHistoryKind;
  startDate: string;
  endDate: string;
  pageSize?: number;
  cursor?: QueryDocumentSnapshot<DocumentData> | null;
  forceRefresh?: boolean;
}): Promise<ArchivePageResult<Record<string, unknown>>> {
  const pageSize = Math.max(10, Math.min(100, params.pageSize || DEFAULT_PAGE_SIZE));
  const isFirstPage = !params.cursor;
  const cacheKey = buildArchiveCacheKey(
    params.kind,
    params.startDate,
    params.endDate,
    pageSize
  );

  // Serve first-page history from TTL localStorage cache when fresh
  if (isFirstPage && !params.forceRefresh) {
    const cached = readTtlCache<{
      items: Record<string, unknown>[];
      hasMore: boolean;
    }>(cacheKey, ARCHIVE_CACHE_TTL_MS);
    if (cached.hit && !cached.expired && cached.value) {
      return {
        items: cached.value.items,
        hasMore: cached.value.hasMore,
        lastDoc: null,
        fromCache: true,
        cachedAt: cached.cachedAt,
      };
    }
  }

  const colName =
    params.kind === 'caisse'
      ? 'caisse_entries'
      : params.kind === 'bookings'
      ? 'bookings'
      : params.kind === 'credits'
      ? 'client_credits'
      : 'crm_clients';

  try {
    const colRef = collection(db, colName);
    const constraints = [];

    if (params.kind === 'caisse' || params.kind === 'bookings') {
      constraints.push(where('date', '>=', params.startDate));
      constraints.push(where('date', '<=', params.endDate));
      constraints.push(orderBy('date', 'desc'));
    } else if (params.kind === 'credits') {
      const startIso = `${params.startDate}T00:00:00.000Z`;
      const endIso = `${params.endDate}T23:59:59.999Z`;
      constraints.push(where('createdAt', '>=', startIso));
      constraints.push(where('createdAt', '<=', endIso));
      constraints.push(orderBy('createdAt', 'desc'));
    } else {
      constraints.push(orderBy('updatedAt', 'desc'));
    }

    if (params.cursor) {
      constraints.push(startAfter(params.cursor));
    }
    constraints.push(limit(pageSize));

    const snap = await getDocs(query(colRef, ...constraints));
    recordFirestoreRead(snap.docs.length, `archive_${params.kind}`);

    const items = snap.docs.map((d) => ({
      ...(d.data({ serverTimestamps: 'estimate' }) as Record<string, unknown>),
      id: d.id,
    }));
    const hasMore = snap.docs.length === pageSize;
    const lastDoc = snap.docs.length > 0 ? snap.docs[snap.docs.length - 1] : null;

    if (isFirstPage && items.length <= 100) {
      // Keep cache compact (omit large base64 receipt previews if present)
      const compactItems = items.map((row) => {
        if ('cihReceiptPreview' in row && typeof row.cihReceiptPreview === 'string') {
          const { cihReceiptPreview: _omit, ...rest } = row;
          return rest;
        }
        return row;
      });
      writeTtlCache(cacheKey, { items: compactItems, hasMore }, ARCHIVE_CACHE_TTL_MS);
    }

    return {
      items,
      hasMore,
      lastDoc,
      fromCache: false,
      cachedAt: Date.now(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, colName);
  }
}

function flattenForExport(kind: ArchiveHistoryKind, row: Record<string, unknown>): Record<string, string | number | boolean> {
  if (kind === 'caisse') {
    return {
      ID: String(row.id ?? ''),
      Date: String(row.date ?? ''),
      Barber: String(row.barberName ?? row.barberId ?? ''),
      Type: String(row.type ?? ''),
      Payment: String(row.paymentMethod ?? ''),
      ExpectedMAD: Number(row.expectedAmountMAD ?? 0) || 0,
      PaidMAD: Number(row.amountPaidMAD ?? 0) || 0,
      CreditMAD: Number(row.creditAmountMAD ?? 0) || 0,
      CreditRemainingMAD: Number(row.creditRemainingMAD ?? 0) || 0,
      Client: String(row.clientName ?? ''),
      Phone: String(row.clientPhone ?? ''),
      Note: String(row.note ?? ''),
      CreatedAt: String(row.createdAt ?? ''),
    };
  }
  if (kind === 'bookings') {
    return {
      ID: String(row.id ?? ''),
      Ticket: String(row.ticketNumber ?? ''),
      Date: String(row.date ?? ''),
      Time: String(row.timeSlot ?? ''),
      Barber: String(row.barberName ?? row.barberId ?? ''),
      Client: String(row.clientName ?? ''),
      Phone: String(row.clientPhone ?? ''),
      Status: String(row.status ?? ''),
      FinalTotalMAD: Number(row.finalTotalMAD ?? 0) || 0,
      AdvanceMAD: Number(row.advancePaidMAD ?? 0) || 0,
      Notes: String(row.adminNotes ?? row.clientNotes ?? ''),
      CreatedAt: String(row.createdAt ?? ''),
    };
  }
  if (kind === 'credits') {
    return {
      ID: String(row.id ?? ''),
      Client: String(row.clientName ?? ''),
      Phone: String(row.clientPhone ?? ''),
      Barber: String(row.barberName ?? row.barberId ?? ''),
      OriginalMAD: Number(row.originalAmountMAD ?? 0) || 0,
      OwedMAD: Number(row.amountOwedMAD ?? 0) || 0,
      Status: String(row.status ?? ''),
      Note: String(row.note ?? ''),
      CreatedAt: String(row.createdAt ?? ''),
      UpdatedAt: String(row.updatedAt ?? ''),
    };
  }
  return {
    ID: String(row.id ?? ''),
    Client: String(row.clientName ?? ''),
    Phone: String(row.phoneDisplay ?? row.normalizedPhone ?? ''),
    VIP: Boolean(row.isVip),
    VerifiedVisits: Number(row.verifiedVisits ?? 0) || 0,
    LoyaltyPoints: Number(row.loyaltyPoints ?? 0) || 0,
    NoShowCount: Number(row.noShowCount ?? 0) || 0,
    Banned: Boolean(row.isBanned),
    UpdatedAt: String(row.updatedAt ?? ''),
  };
}

export function exportArchiveToExcel(
  kind: ArchiveHistoryKind,
  rows: Record<string, unknown>[],
  rangeLabel: string
): void {
  if (typeof document === 'undefined' || rows.length === 0) return;
  const flatRows = rows.map((r) => flattenForExport(kind, r));
  const ws = XLSX.utils.json_to_sheet(flatRows);
  const wb = XLSX.utils.book_new();
  const safeSheet = kind.slice(0, 31);
  XLSX.utils.book_append_sheet(wb, ws, safeSheet);
  const safeRange = rangeLabel.replace(/[^a-zA-Z0-9_-]/g, '-');
  XLSX.writeFile(wb, `salon-boumlik-archive-${kind}-${safeRange}.xlsx`);
}

export function exportArchiveToJson(
  kind: ArchiveHistoryKind,
  rows: Record<string, unknown>[],
  rangeLabel: string
): void {
  if (typeof document === 'undefined') return;
  const payload = {
    exportedAt: new Date().toISOString(),
    kind,
    range: rangeLabel,
    count: rows.length,
    rows,
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: 'application/json;charset=utf-8',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const safeRange = rangeLabel.replace(/[^a-zA-Z0-9_-]/g, '-');
  a.href = url;
  a.download = `salon-boumlik-archive-${kind}-${safeRange}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
