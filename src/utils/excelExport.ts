import type * as XLSXType from 'xlsx';
import {
  AppointmentBooking,
  CaisseBarberSetting,
  CaisseCycleSettlement,
  CaisseDailyArchive,
  CaisseEntry,
  CaisseEntryChangeRequest,
  CaissePeriodReport,
  ClientCreditRecord,
  CrmClientProfile,
  RosterMemberAccount,
} from '../types';
import { normalizeMoroccanPhoneDigits } from './bookingStore';
import {
  computeClockSkewAndArchiveAudit,
  formatClockSkewRefNote,
  getAuthoritativeCaisseEntryDate,
  getAuthoritativeCycleDates,
  getCaisseBarberMeta,
  getCaisseBarbersFromRoster,
  getSalonBusinessDate,
  hasReliableServerTimestamp,
  isCaisseEntryClockSkewed,
  isTrialCaisseEntry,
  matchesCaisseBarber,
  matchesCaisseFinancialBarber,
  summarizeBarberEntriesWithSettings,
} from './caisseStore';
import { buildUnifiedClientCreditAccounts } from './creditRegistryStore';
import { buildCrmClientSummaries } from './crmStore';

export type ExcelExportScope = 'all' | 'day' | 'month' | 'year' | 'custom';

export type ExcelExportSection =
  | 'caisse'
  | 'barbers'
  | 'clients'
  | 'credits'
  | 'bookings'
  | 'loyalty'
  | 'settlements';

export const ALL_EXCEL_EXPORT_SECTIONS: ExcelExportSection[] = [
  'caisse',
  'barbers',
  'clients',
  'credits',
  'bookings',
  'loyalty',
  'settlements',
];

export interface ExcelExportFilter {
  scope: ExcelExportScope;
  day?: string; // YYYY-MM-DD
  month?: string; // YYYY-MM
  year?: string; // YYYY
  startDate?: string; // YYYY-MM-DD
  endDate?: string; // YYYY-MM-DD
  sections?: ExcelExportSection[];
  selectedBarberIds?: string[];
  includeTrialMonths?: boolean;
}

export interface ExcelExportPayload {
  filter: ExcelExportFilter;
  bookings: AppointmentBooking[];
  crmClientsMap: Record<string, CrmClientProfile>;
  caisseEntries: CaisseEntry[];
  caisseSettings: Record<string, CaisseBarberSetting>;
  caisseCycles: CaisseCycleSettlement[];
  caissePeriodReports: CaissePeriodReport[];
  caisseArchives: Record<string, CaisseDailyArchive>;
  caisseEntryRequests: CaisseEntryChangeRequest[];
  manualCredits: ClientCreditRecord[];
  barberRoster: RosterMemberAccount[];
}

export interface ExcelExportSummary {
  filename: string;
  sheetCount: number;
  includedSheets: string[];
  financialRows: number;
  monthlyAnnualRows: number;
  clientRows: number;
  creditRows: number;
  loyaltyRows: number;
  settlementRows: number;
  completedBookingRows: number;
  pendingCancelledBookingRows: number;
  archiveRequestRows: number;
  trialRows: number;
}

export interface ExcelFilterPreviewCounts {
  caisseEntries: number;
  trialEntries: number;
  completedBookings: number;
  pendingCancelledBookings: number;
  clients: number;
  credits: number;
  loyalty: number;
  settlements: number;
  archivesAndRequests: number;
}

type CellValue = string | number | boolean;

function extractYmd(raw?: string | null): string {
  const s = String(raw || '').trim();
  if (!s) return '';
  const match = s.match(/^(\d{4}-\d{2}-\d{2})/);
  return match ? match[1] : '';
}

export function getEffectiveExcelEntryDate(entry: CaisseEntry): string {
  return extractYmd(getAuthoritativeCaisseEntryDate(entry)) || extractYmd(entry.date || entry.createdAt);
}

export function matchesExcelDateFilter(
  rawDate: string | undefined | null,
  filter: ExcelExportFilter
): boolean {
  if (filter.scope === 'all') return true;
  const ymd = extractYmd(rawDate);
  if (!ymd) return false;

  if (filter.scope === 'day') {
    const targetDay = extractYmd(filter.day);
    return targetDay ? ymd === targetDay : true;
  }
  if (filter.scope === 'month') {
    const targetMonth = String(filter.month || '').trim();
    return targetMonth.length === 7 ? ymd.startsWith(targetMonth) : true;
  }
  if (filter.scope === 'year') {
    const targetYear = String(filter.year || '').trim();
    return targetYear.length === 4 ? ymd.startsWith(targetYear) : true;
  }
  if (filter.scope === 'custom') {
    const start = extractYmd(filter.startDate);
    const end = extractYmd(filter.endDate);
    if (start && end && start > end) {
      return ymd >= end && ymd <= start;
    }
    if (start && ymd < start) return false;
    if (end && ymd > end) return false;
    return true;
  }
  return true;
}

function getEffectiveBookingDate(booking: AppointmentBooking): string {
  return booking.rescheduledTo?.date || booking.date || extractYmd(booking.createdAt);
}

function formatScopeLabel(filter: ExcelExportFilter): string {
  if (filter.scope === 'all') return 'جميع البيانات';
  if (filter.scope === 'day') return `اليوم: ${filter.day || '-'}`;
  if (filter.scope === 'month') return `الشهر: ${filter.month || '-'}`;
  if (filter.scope === 'year') return `السنة: ${filter.year || '-'}`;
  const s = filter.startDate || '...';
  const e = filter.endDate || '...';
  return `فترة: ${s} -> ${e}`;
}

function resolveSelectedSections(filter: ExcelExportFilter): Set<ExcelExportSection> {
  if (!filter.sections) {
    return new Set(ALL_EXCEL_EXPORT_SECTIONS);
  }
  return new Set(filter.sections);
}

function isExplicitTrialMonthRequested(filter: ExcelExportFilter): boolean {
  if (filter.scope === 'month') {
    const m = String(filter.month || '');
    return m === '2026-10' || m === '2026-11';
  }
  if (filter.scope === 'day') {
    const d = extractYmd(filter.day);
    return d.startsWith('2026-10') || d.startsWith('2026-11');
  }
  if (filter.scope === 'custom') {
    const s = extractYmd(filter.startDate);
    const e = extractYmd(filter.endDate);
    return (
      s.startsWith('2026-10') ||
      s.startsWith('2026-11') ||
      e.startsWith('2026-10') ||
      e.startsWith('2026-11')
    );
  }
  return false;
}

function shouldSeparateTrialEntries(filter: ExcelExportFilter): boolean {
  if (filter.includeTrialMonths) return false;
  if (isExplicitTrialMonthRequested(filter)) return false;
  return filter.scope === 'all' || filter.scope === 'year';
}

function sanitizeText(raw: unknown): string {
  if (raw === undefined || raw === null) return '';
  let str = String(raw).replace(/\r\n|\r|\n/g, ' ').trim();
  if (/^[=@]/.test(str)) {
    str = `'${str}`;
  }
  return str;
}

function roundMAD(val: number): number {
  return Number.isFinite(val) ? Math.round(val * 100) / 100 : 0;
}

function makeUniqueSheetName(rawName: string, usedNames: Set<string>): string {
  const cleaned = String(rawName || 'Sheet')
    .replace(/[:\\/?*[\]]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const base = (cleaned || 'Sheet').slice(0, 31);
  if (!usedNames.has(base)) {
    usedNames.add(base);
    return base;
  }
  for (let i = 2; i < 99; i++) {
    const suffix = `_${i}`;
    const candidate = `${base.slice(0, 31 - suffix.length)}${suffix}`;
    if (!usedNames.has(candidate)) {
      usedNames.add(candidate);
      return candidate;
    }
  }
  const fallback = `${base.slice(0, 26)}_${Date.now().toString().slice(-4)}`;
  usedNames.add(fallback);
  return fallback;
}

function setFormulaCell(
  XLSX: typeof XLSXType,
  ws: XLSXType.WorkSheet,
  rowIndex0: number,
  colIndex0: number,
  formula: string,
  cachedValue: number
) {
  const addr = XLSX.utils.encode_cell({ r: rowIndex0, c: colIndex0 });
  ws[addr] = {
    t: 'n',
    f: formula,
    v: roundMAD(cachedValue),
  };
}

function formatServicesSummary(booking: AppointmentBooking): string {
  const cartItems = booking.cartItemsSummary || [];
  if (cartItems.length > 0) {
    return cartItems
      .map((item) => `${item.name} (${Number(item.finalPrice) || 0} MAD)`)
      .join(' + ');
  }
  const rawServices = booking.services || [];
  if (rawServices.length > 0) {
    return rawServices
      .map((srv) => `${srv.name?.ar || srv.name?.fr || srv.id} (${Number(srv.basePrice) || 0} MAD)`)
      .join(' + ');
  }
  return booking.notes || 'خدمة حلاقة';
}

function translateBookingStatus(status: AppointmentBooking['status']): string {
  switch (status) {
    case 'completed':
      return 'مكتمل';
    case 'confirmed':
      return 'مؤكد';
    case 'pending':
      return 'قيد الانتظار';
    case 'pending_quote':
      return 'بانتظار السعر';
    case 'flexible_pending':
      return 'موعد مرن';
    case 'cancelled':
      return 'ملغى';
    case 'rejected':
      return 'مرفوض';
    case 'no_show':
      return 'تغيب';
    default:
      return String(status);
  }
}

function translateCaisseEntryType(type: CaisseEntry['type']): string {
  switch (type) {
    case 'income':
      return 'مدخول خدمة';
    case 'expense':
      return 'مصروف / سحب';
    case 'credit_repayment':
      return 'استخلاص كريدي';
    case 'client_deposit':
      return 'أمانة / تسبيق زبون';
    case 'float_adjustment':
      return 'إيداع صرف بالمجر';
    case 'float_return':
      return 'إرجاع صرف من المجر';
    case 'barber_adjustment':
      return 'تسوية معزولة للحلاق';
    case 'barber_balance_return':
      return 'إرجاع رصيد للحساب';
    default:
      return String(type);
  }
}

function buildWorksheet(
  XLSX: typeof XLSXType,
  headers: string[],
  rows: CellValue[][],
  emptyNotice: string,
  extraColMinWidths?: number[]
): XLSXType.WorkSheet {
  const safeRows: CellValue[][] =
    rows.length > 0
      ? rows.map((row) =>
          row.map((cell) => (typeof cell === 'string' ? sanitizeText(cell) : cell))
        )
      : [[emptyNotice]];

  const aoa: CellValue[][] = [headers, ...safeRows];
  const ws = XLSX.utils.aoa_to_sheet(aoa);
  ws['!views'] = [{ rightToLeft: true }];

  const sampleRows = aoa.slice(0, 350);
  const colWidths: XLSXType.ColInfo[] = headers.map((header, colIdx) => {
    let maxLen = String(header || '').length;
    for (let r = 1; r < sampleRows.length; r++) {
      const cell = sampleRows[r]?.[colIdx];
      if (cell === undefined || cell === null) continue;
      const len = String(cell).length;
      if (len > maxLen) maxLen = len;
    }
    const minW = extraColMinWidths?.[colIdx] ?? 13;
    return {
      wch: Math.min(50, Math.max(minW, maxLen + 4)),
    };
  });
  ws['!cols'] = colWidths;

  return ws;
}

function yieldToUi(): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, 10));
}

function getFilteredBarbers(
  barberRoster: RosterMemberAccount[],
  caisseEntries: CaisseEntry[],
  selectedBarberIds?: string[]
) {
  const allBarbers = getCaisseBarbersFromRoster(barberRoster, caisseEntries);
  if (!selectedBarberIds || selectedBarberIds.length === 0) {
    return allBarbers;
  }
  const allow = new Set(selectedBarberIds);
  const picked = allBarbers.filter((b) => allow.has(b.id));
  return picked.length > 0 ? picked : allBarbers;
}

function entryMatchesSelectedBarbers(
  entry: CaisseEntry,
  selectedBarbers: Array<{ id: string }>,
  allBarbersCount: number,
  rosterMembers: RosterMemberAccount[]
): boolean {
  if (selectedBarbers.length >= allBarbersCount) return true;
  return selectedBarbers.some((b) => matchesCaisseFinancialBarber(entry, b.id, rosterMembers));
}

function bookingMatchesSelectedBarbers(
  booking: AppointmentBooking,
  selectedBarbers: Array<{ id: string }>,
  allBarbersCount: number,
  rosterMembers: RosterMemberAccount[]
): boolean {
  if (selectedBarbers.length >= allBarbersCount) return true;
  return selectedBarbers.some((b) =>
    matchesCaisseBarber(booking.barberId, booking.barberName, b.id, rosterMembers)
  );
}

export function getPlannedExcelSheetNames(payload: ExcelExportPayload): string[] {
  const { filter, caisseEntries, barberRoster } = payload;
  const sections = resolveSelectedSections(filter);
  const allBarbers = getCaisseBarbersFromRoster(barberRoster, caisseEntries);
  const selectedBarbers = getFilteredBarbers(barberRoster, caisseEntries, filter.selectedBarberIds);
  const used = new Set<string>();
  const names: string[] = [];

  const push = (label: string) => names.push(makeUniqueSheetName(label, used));

  if (sections.has('caisse') || sections.has('barbers')) {
    push('ملخص الفترة');
    for (const barber of selectedBarbers) {
      push(barber.arName || barber.name || barber.id);
    }
  }
  if (sections.has('caisse')) {
    push('عمليات_لاكيس');
  }
  if (sections.has('settlements')) {
    push('التصفيات');
  }
  if (sections.has('credits')) {
    push('الكريدي');
  }
  if (sections.has('loyalty')) {
    push('الولاء');
  }
  if (sections.has('clients')) {
    push('الزبناء');
  }
  if (sections.has('bookings')) {
    push('الحجوزات_المكتملة');
    push('الحجوزات_الأخرى');
  }
  if (
    shouldSeparateTrialEntries(filter) &&
    (sections.has('caisse') || sections.has('barbers')) &&
    caisseEntries.some(
      (e) =>
        isTrialCaisseEntry(e) &&
        entryMatchesSelectedBarbers(e, selectedBarbers, allBarbers.length, barberRoster)
    )
  ) {
    push('تجريبي (10-11)');
  }
  if (sections.has('caisse') || sections.has('barbers') || sections.has('settlements')) {
    const auditPreview = computeClockSkewAndArchiveAudit({
      entries: caisseEntries,
      archivesMap: payload.caisseArchives,
      cycles: payload.caisseCycles,
      rosterMembers: barberRoster,
    });
    if (auditPreview.totalAttentionCount > 0) {
      push('تدقيق_التوقيت');
    }
  }

  return names;
}

export function computeExcelFilterPreviewCounts(
  payload: ExcelExportPayload
): ExcelFilterPreviewCounts {
  const {
    filter,
    bookings,
    crmClientsMap,
    caisseEntries,
    caisseCycles,
    caissePeriodReports,
    caisseArchives,
    caisseEntryRequests,
    manualCredits,
    barberRoster,
  } = payload;

  const allBarbers = getCaisseBarbersFromRoster(barberRoster, caisseEntries);
  const selectedBarbers = getFilteredBarbers(barberRoster, caisseEntries, filter.selectedBarberIds);
  const separateTrial = shouldSeparateTrialEntries(filter);

  let activeCaisseCount = 0;
  let trialCount = 0;
  for (const e of caisseEntries) {
    if (!entryMatchesSelectedBarbers(e, selectedBarbers, allBarbers.length, barberRoster)) continue;
    const isTrial = isTrialCaisseEntry(e);
    if (separateTrial && isTrial) {
      trialCount++;
      continue;
    }
    const authDate = getEffectiveExcelEntryDate(e);
    if (matchesExcelDateFilter(authDate, filter)) {
      activeCaisseCount++;
    }
  }

  const filteredBookings = bookings.filter(
    (b) =>
      matchesExcelDateFilter(getEffectiveBookingDate(b), filter) &&
      bookingMatchesSelectedBarbers(b, selectedBarbers, allBarbers.length, barberRoster)
  );
  const completedBookings = filteredBookings.filter((b) => b.status === 'completed').length;
  const pendingCancelledBookings = filteredBookings.length - completedBookings;

  const unifiedCredits = buildUnifiedClientCreditAccounts(
    manualCredits,
    caisseEntries,
    barberRoster
  );
  const filteredCredits = unifiedCredits.filter((acc) => {
    const matchesPeriod =
      filter.scope === 'all' ||
      matchesExcelDateFilter(acc.latestDate, filter) ||
      acc.transactions.some((tx) =>
        matchesExcelDateFilter(extractYmd(tx.date || tx.createdAt), filter)
      );
    if (!matchesPeriod) return false;
    if (selectedBarbers.length >= allBarbers.length) return true;
    const allow = new Set(selectedBarbers.map((b) => b.id));
    return acc.barberBreakdowns.some((b) => allow.has(b.barberId));
  });

  const aggregatedClients = buildCrmClientSummaries(bookings, crmClientsMap);
  const filteredClients =
    filter.scope === 'all'
      ? aggregatedClients
      : aggregatedClients.filter(
          (c) =>
            c.bookings.some((b) =>
              matchesExcelDateFilter(getEffectiveBookingDate(b), filter)
            ) || matchesExcelDateFilter(c.lastVisitDate, filter)
        );
  const loyaltyCount = filteredClients.filter(
    (c) => c.loyaltyPoints > 0 || Boolean(c.rewardNote) || c.isVip
  ).length;

  const cyclesCount = caisseCycles.filter(
    (c) =>
      matchesExcelDateFilter(c.settledThroughDate || c.confirmedAt, filter) &&
      (selectedBarbers.length >= allBarbers.length ||
        selectedBarbers.some((b) =>
          matchesCaisseBarber(c.barberId, c.barberName, b.id, barberRoster)
        ))
  ).length;
  const periodReportsCount = caissePeriodReports.filter((r) =>
    matchesExcelDateFilter(r.periodEndDate || r.settledThroughDate || r.confirmedAt, filter)
  ).length;
  const archivesCount = Object.values(caisseArchives).filter((a) =>
    matchesExcelDateFilter(a.date || a.archivedAt, filter)
  ).length;
  const requestsCount = caisseEntryRequests.filter((req) =>
    matchesExcelDateFilter(req.entryDate || req.createdAt, filter)
  ).length;

  return {
    caisseEntries: activeCaisseCount,
    trialEntries: trialCount,
    completedBookings,
    pendingCancelledBookings,
    clients: Math.max(filteredClients.length, filter.scope === 'all' ? filteredCredits.length : 0),
    credits: filteredCredits.length,
    loyalty: loyaltyCount,
    settlements: cyclesCount + periodReportsCount,
    archivesAndRequests: activeCaisseCount + cyclesCount + periodReportsCount + archivesCount + requestsCount,
  };
}

function buildBarberDailySheet(
  XLSX: typeof XLSXType,
  barberId: string,
  barberArName: string,
  entries: CaisseEntry[],
  rosterMembers: RosterMemberAccount[],
  scopeLabel: string
): XLSXType.WorkSheet {
  const headers = [
    'اليوم',
    'حط',
    'هز',
    'تعديل معزول',
    'رجع للحساب',
    '2009_حط',
    '2009_هز',
    'عدد العمليات',
    'الصافي اليومي',
    'الصافي التراكمي',
    'ملاحظات الوقت',
  ];

  const barberEntries = entries.filter((e) =>
    matchesCaisseFinancialBarber(e, barberId, rosterMembers)
  );

  interface DailyBucket {
    putNormal: number;
    takeNormal: number;
    adjustment: number;
    balanceReturn: number;
    putSkewed: number;
    takeSkewed: number;
    count: number;
    notes: Set<string>;
  }

  const byDate = new Map<string, DailyBucket>();
  for (const e of barberEntries) {
    const effDate = getEffectiveExcelEntryDate(e) || 'غير محدد';
    let bucket = byDate.get(effDate);
    if (!bucket) {
      bucket = {
        putNormal: 0,
        takeNormal: 0,
        adjustment: 0,
        balanceReturn: 0,
        putSkewed: 0,
        takeSkewed: 0,
        count: 0,
        notes: new Set<string>(),
      };
      byDate.set(effDate, bucket);
    }

    const amt = Number(e.amountPaidMAD) || 0;
    const skewed = isCaisseEntryClockSkewed(e);
    const unresolvedSkew = skewed && !hasReliableServerTimestamp(e);
    bucket.count += 1;

    if (e.type === 'income' || e.type === 'credit_repayment') {
      if (unresolvedSkew) bucket.putSkewed += amt;
      else bucket.putNormal += amt;
    } else if (e.type === 'expense') {
      if (unresolvedSkew) bucket.takeSkewed += amt;
      else bucket.takeNormal += amt;
    } else if (e.type === 'barber_adjustment') {
      bucket.adjustment += e.adjustmentDirection === 'debit' ? -amt : amt;
    } else if (e.type === 'barber_balance_return') {
      bucket.balanceReturn += amt;
    }

    if (skewed) {
      const refNote = formatClockSkewRefNote(e);
      if (refNote) bucket.notes.add(refNote);
    }
  }

  const sortedDates = Array.from(byDate.keys()).sort();
  if (sortedDates.length === 0) {
    return buildWorksheet(
      XLSX,
      headers,
      [],
      `لا توجد عمليات للحلاق ${barberArName} في النطاق المحدد (${scopeLabel})`
    );
  }

  let runningNet = 0;
  let sumPut = 0;
  let sumTake = 0;
  let sumAdj = 0;
  let sumRet = 0;
  let sumSkewPut = 0;
  let sumSkewTake = 0;
  let sumCount = 0;

  const rows: CellValue[][] = [];
  const dailyNets: number[] = [];
  const runningNets: number[] = [];

  for (const dateKey of sortedDates) {
    const b = byDate.get(dateKey)!;
    const putN = roundMAD(b.putNormal);
    const takeN = roundMAD(b.takeNormal);
    const adj = roundMAD(b.adjustment);
    const ret = roundMAD(b.balanceReturn);
    const putS = roundMAD(b.putSkewed);
    const takeS = roundMAD(b.takeSkewed);
    const dailyNet = roundMAD(putN + putS - (takeN + takeS) + adj + ret);
    runningNet = roundMAD(runningNet + dailyNet);

    sumPut += putN;
    sumTake += takeN;
    sumAdj += adj;
    sumRet += ret;
    sumSkewPut += putS;
    sumSkewTake += takeS;
    sumCount += b.count;
    dailyNets.push(dailyNet);
    runningNets.push(runningNet);

    rows.push([
      dateKey,
      putN,
      takeN,
      adj,
      ret,
      putS,
      takeS,
      b.count,
      dailyNet,
      runningNet,
      Array.from(b.notes).join(' | '),
    ]);
  }

  // Bottom total row
  rows.push([
    'المجموع',
    roundMAD(sumPut),
    roundMAD(sumTake),
    roundMAD(sumAdj),
    roundMAD(sumRet),
    roundMAD(sumSkewPut),
    roundMAD(sumSkewTake),
    sumCount,
    roundMAD(runningNet),
    roundMAD(runningNet),
    '',
  ]);

  const ws = buildWorksheet(XLSX, headers, rows, '', [14, 12, 12, 13, 13, 12, 12, 13, 14, 15, 32]);

  // Inject live Excel formulas for الصافي اليومي (col 8 = I), الصافي التراكمي (col 9 = J), and bottom المجموع row
  const firstDataExcelRow = 2; // 1-indexed (row 1 is header)
  const lastDataExcelRow = firstDataExcelRow + sortedDates.length - 1;
  const totalExcelRow = lastDataExcelRow + 1;

  for (let i = 0; i < sortedDates.length; i++) {
    const r0 = i + 1; // 0-indexed row inside ws
    const rExcel = r0 + 1;
    setFormulaCell(
      XLSX,
      ws,
      r0,
      8,
      `(B${rExcel}+F${rExcel})-(C${rExcel}+G${rExcel})+D${rExcel}+E${rExcel}`,
      dailyNets[i]
    );
    const cumFormula = i === 0 ? `I${rExcel}` : `J${rExcel - 1}+I${rExcel}`;
    setFormulaCell(XLSX, ws, r0, 9, cumFormula, runningNets[i]);
  }

  const totalRow0 = totalExcelRow - 1;
  setFormulaCell(XLSX, ws, totalRow0, 1, `SUM(B${firstDataExcelRow}:B${lastDataExcelRow})`, sumPut);
  setFormulaCell(XLSX, ws, totalRow0, 2, `SUM(C${firstDataExcelRow}:C${lastDataExcelRow})`, sumTake);
  setFormulaCell(XLSX, ws, totalRow0, 3, `SUM(D${firstDataExcelRow}:D${lastDataExcelRow})`, sumAdj);
  setFormulaCell(XLSX, ws, totalRow0, 4, `SUM(E${firstDataExcelRow}:E${lastDataExcelRow})`, sumRet);
  setFormulaCell(XLSX, ws, totalRow0, 5, `SUM(F${firstDataExcelRow}:F${lastDataExcelRow})`, sumSkewPut);
  setFormulaCell(XLSX, ws, totalRow0, 6, `SUM(G${firstDataExcelRow}:G${lastDataExcelRow})`, sumSkewTake);
  setFormulaCell(XLSX, ws, totalRow0, 7, `SUM(H${firstDataExcelRow}:H${lastDataExcelRow})`, sumCount);
  setFormulaCell(XLSX, ws, totalRow0, 8, `SUM(I${firstDataExcelRow}:I${lastDataExcelRow})`, runningNet);
  setFormulaCell(XLSX, ws, totalRow0, 9, `J${lastDataExcelRow}`, runningNet);

  return ws;
}

export async function exportSalonExcelWorkbook(
  payload: ExcelExportPayload,
  onProgress?: (percent: number, message: string) => void
): Promise<ExcelExportSummary> {
  const {
    filter,
    bookings,
    crmClientsMap,
    caisseEntries,
    caisseSettings,
    caisseCycles,
    caissePeriodReports,
    caisseArchives,
    caisseEntryRequests,
    manualCredits,
    barberRoster,
  } = payload;

  const sections = resolveSelectedSections(filter);
  if (sections.size === 0) {
    throw new Error('يرجى اختيار قسم واحد على الأقل للتصدير.');
  }

  onProgress?.(10, 'جاري تحميل محرك Excel (.xlsx)...');
  const XLSX = await import('xlsx');
  await yieldToUi();

  const allBarbers = getCaisseBarbersFromRoster(barberRoster, caisseEntries);
  const selectedBarbers = getFilteredBarbers(barberRoster, caisseEntries, filter.selectedBarberIds);
  const selectedBarberIdSet = new Set(selectedBarbers.map((b) => b.id));
  const separateTrial = shouldSeparateTrialEntries(filter);
  const scopeLabel = formatScopeLabel(filter);

  // Separate active vs trial entries using server timestamp authority
  const activeEntries: CaisseEntry[] = [];
  const trialEntries: CaisseEntry[] = [];
  for (const e of caisseEntries) {
    if (!entryMatchesSelectedBarbers(e, selectedBarbers, allBarbers.length, barberRoster)) continue;
    if (separateTrial && isTrialCaisseEntry(e)) {
      trialEntries.push(e);
      continue;
    }
    const authDate = getEffectiveExcelEntryDate(e);
    if (matchesExcelDateFilter(authDate, filter)) {
      activeEntries.push(e);
    }
  }
  activeEntries.sort((a, b) => {
    const da = getEffectiveExcelEntryDate(a);
    const db = getEffectiveExcelEntryDate(b);
    return da === db
      ? String(a.firestoreServerCreatedAt || a.createdAt || '').localeCompare(
          String(b.firestoreServerCreatedAt || b.createdAt || '')
        )
      : da.localeCompare(db);
  });

  const unifiedCredits = buildUnifiedClientCreditAccounts(
    manualCredits,
    caisseEntries,
    barberRoster
  );
  const totalOpenCreditsMAD = roundMAD(
    unifiedCredits.reduce((sum, acc) => sum + (Number(acc.totalOwedMAD) || 0), 0)
  );

  const wb = XLSX.utils.book_new();
  wb.Props = {
    Title: `Salon Boumlik Report (${scopeLabel})`,
    Author: 'Salon Boumlik — Hassan Ait Boumlik',
    Company: 'Salon Boumlik Taroudant',
    CreatedDate: new Date(),
  };

  const usedSheetNames = new Set<string>();
  const includedSheets: string[] = [];
  const appendSheet = (rawName: string, ws: XLSXType.WorkSheet) => {
    const finalName = makeUniqueSheetName(rawName, usedSheetNames);
    XLSX.utils.book_append_sheet(wb, ws, finalName);
    includedSheets.push(finalName);
  };

  let financialRowsCount = 0;
  let monthlyAnnualRowsCount = 0;
  let clientRowsCount = 0;
  let creditRowsCount = 0;
  let loyaltyRowsCount = 0;
  let settlementRowsCount = 0;
  let completedBookingRowsCount = 0;
  let pendingCancelledBookingRowsCount = 0;
  let archiveRequestRowsCount = 0;

  // ---------------------------------------------------------------------------
  // 1. ملخص الفترة + Per-Barber RTL Sheets (when caisse or barbers is selected)
  // ---------------------------------------------------------------------------
  if (sections.has('caisse') || sections.has('barbers')) {
    onProgress?.(25, 'جاري بناء ملخص الفترة وأوراق الحلاقين...');

    const summaryHeaders = [
      'الحلاق',
      'الفترة',
      'نسبة الحلاق %',
      'المداخيل (حط)',
      'كاش',
      'بنك CIH',
      'السحوبات (هز)',
      'تعديل معزول',
      'رجع للحساب',
      'صافي الحلاق',
      'حصة المحل',
      'كريدي صادر',
      'عدد العمليات',
      'عمليات مصحّحة (2009)',
    ];

    const fallbackDate =
      filter.scope === 'day' && filter.day
        ? filter.day
        : filter.scope === 'month' && filter.month
        ? `${filter.month}-01`
        : filter.scope === 'year' && filter.year
        ? `${filter.year}-01-01`
        : getSalonBusinessDate();

    const summaryRows: CellValue[][] = [];
    let sIncome = 0;
    let sCash = 0;
    let sBank = 0;
    let sExp = 0;
    let sAdj = 0;
    let sRet = 0;
    let sBarberNet = 0;
    let sShop = 0;
    let sCred = 0;
    let sCount = 0;
    let sSkew = 0;

    for (const barber of selectedBarbers) {
      const bEntries = activeEntries.filter((e) =>
        matchesCaisseFinancialBarber(e, barber.id, barberRoster)
      );
      const summary = summarizeBarberEntriesWithSettings(
        barber.id,
        bEntries,
        caisseSettings,
        fallbackDate,
        barberRoster
      );
      const skewCount = bEntries.filter((e) => isCaisseEntryClockSkewed(e)).length;
      const bRet = roundMAD(summary.balanceReturnMAD || 0);
      const bAdj = roundMAD(summary.barberAdjustmentMAD || 0);

      sIncome += summary.incomeMAD;
      sCash += summary.cashIncomeMAD;
      sBank += summary.onlineBankIncomeMAD;
      sExp += summary.expensesMAD;
      sAdj += bAdj;
      sRet += bRet;
      sBarberNet += summary.barberNetOwedMAD;
      sShop += summary.shopShareMAD;
      sCred += summary.creditsIssuedMAD;
      sCount += bEntries.length;
      sSkew += skewCount;

      summaryRows.push([
        barber.arName || barber.name,
        scopeLabel,
        summary.commissionPercent,
        roundMAD(summary.incomeMAD),
        roundMAD(summary.cashIncomeMAD),
        roundMAD(summary.onlineBankIncomeMAD),
        roundMAD(summary.expensesMAD),
        bAdj,
        bRet,
        roundMAD(summary.barberNetOwedMAD),
        roundMAD(summary.shopShareMAD),
        roundMAD(summary.creditsIssuedMAD),
        bEntries.length,
        skewCount,
      ]);
    }

    if (summaryRows.length > 0) {
      summaryRows.push([
        'المجموع',
        scopeLabel,
        '',
        roundMAD(sIncome),
        roundMAD(sCash),
        roundMAD(sBank),
        roundMAD(sExp),
        roundMAD(sAdj),
        roundMAD(sRet),
        roundMAD(sBarberNet),
        roundMAD(sShop),
        roundMAD(sCred),
        sCount,
        sSkew,
      ]);
      summaryRows.push([
        'إجمالي الكريدي المفتوح بالصالون',
        'الكل',
        '',
        '',
        '',
        '',
        '',
        '',
        '',
        '',
        '',
        totalOpenCreditsMAD,
        unifiedCredits.filter((c) => c.totalOwedMAD > 0).length,
        '',
      ]);
    }

    financialRowsCount = summaryRows.length;
    const wsSummary = buildWorksheet(
      XLSX,
      summaryHeaders,
      summaryRows,
      `لا توجد عمليات للفترة المحددة (${scopeLabel})`
    );

    if (selectedBarbers.length > 0 && summaryRows.length >= 2) {
      const firstRow = 2;
      const lastRow = 1 + selectedBarbers.length;
      const totalRow0 = lastRow; // 0-indexed row of المجموع
      const sumCols = [3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13];
      const colLetters = ['D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L', 'M', 'N'];
      const cachedTotals = [sIncome, sCash, sBank, sExp, sAdj, sRet, sBarberNet, sShop, sCred, sCount, sSkew];
      sumCols.forEach((colIdx, idx) => {
        setFormulaCell(
          XLSX,
          wsSummary,
          totalRow0,
          colIdx,
          `SUM(${colLetters[idx]}${firstRow}:${colLetters[idx]}${lastRow})`,
          cachedTotals[idx]
        );
      });
    }

    appendSheet('ملخص الفترة', wsSummary);
    await yieldToUi();

    // Dedicated RTL sheet per selected barber
    for (const barber of selectedBarbers) {
      const wsBarber = buildBarberDailySheet(
        XLSX,
        barber.id,
        barber.arName || barber.name,
        activeEntries,
        barberRoster,
        scopeLabel
      );
      monthlyAnnualRowsCount += activeEntries.filter((e) =>
        matchesCaisseFinancialBarber(e, barber.id, barberRoster)
      ).length;
      appendSheet(barber.arName || barber.name || barber.id, wsBarber);
    }
    await yieldToUi();
  }

  // ---------------------------------------------------------------------------
  // 2. عمليات_لاكيس (raw ledger when caisse is selected)
  // ---------------------------------------------------------------------------
  if (sections.has('caisse')) {
    onProgress?.(45, 'جاري تجهيز سجل عمليات لاكيس...');
    const ledgerHeaders = [
      'التاريخ المعتمد (السيرفر)',
      'تاريخ الجهاز الخام',
      'الحلاق',
      'النوع',
      'الدفع',
      'المبلغ MAD',
      'الكريدي المتبقي MAD',
      'الزبون',
      'الهاتف',
      'التفاصيل',
      'ملاحظات الوقت',
      'بواسطة',
      'طابع السيرفر ISO',
    ];
    const ledgerRows: CellValue[][] = activeEntries.map((entry) => {
      const meta = getCaisseBarberMeta(entry.barberId, barberRoster);
      const effDate = getEffectiveExcelEntryDate(entry);
      const skewNote = formatClockSkewRefNote(entry);
      return [
        effDate,
        entry.date || '',
        entry.barberName || meta.arName,
        translateCaisseEntryType(entry.type),
        entry.paymentMethod === 'online_bank' ? 'تحويل بنكي (CIH)' : 'كاش',
        roundMAD(entry.amountPaidMAD),
        roundMAD(entry.creditRemainingMAD),
        entry.clientName || '',
        entry.clientPhone || '',
        [
          entry.serviceNames && entry.serviceNames.length > 0 ? entry.serviceNames.join(' + ') : '',
          entry.note || '',
          entry.sourceTicketNumber ? `تذكرة: ${entry.sourceTicketNumber}` : '',
        ]
          .filter(Boolean)
          .join(' | '),
        skewNote,
        `${entry.createdByName || ''} (${entry.createdByRole || ''})`,
        entry.firestoreServerCreatedAt || entry.createdAt || '',
      ];
    });
    archiveRequestRowsCount += ledgerRows.length;
    appendSheet(
      'عمليات_لاكيس',
      buildWorksheet(
        XLSX,
        ledgerHeaders,
        ledgerRows,
        `لا توجد عمليات لاكيس للفترة المحددة (${scopeLabel})`
      )
    );
    await yieldToUi();
  }

  // ---------------------------------------------------------------------------
  // 3. التصفيات (when settlements is selected)
  // ---------------------------------------------------------------------------
  const auditReport = computeClockSkewAndArchiveAudit({
    entries: caisseEntries,
    archivesMap: caisseArchives,
    cycles: caisseCycles,
    rosterMembers: barberRoster,
  });

  if (sections.has('settlements')) {
    onProgress?.(55, 'جاري تجهيز سجل التصفيات...');
    const settlementHeaders = [
      'فئة التصفية',
      'حالة المطابقة',
      'تاريخ التصفية',
      'الحلاق',
      'نطاق التصفية',
      'المدخول MAD',
      'السحب / المصاريف MAD',
      'إيداع / إرجاع صرف MAD',
      'صافي حصة الحلاق MAD',
      'حصة المحل MAD',
      'الرصيد المرحّل MAD',
      'الدفع (كاش/بنك)',
      'تأكيد بواسطة',
      'وقت التأكيد ISO',
      'ملاحظات',
    ];
    const settlementRows: CellValue[][] = [];

    caisseCycles
      .filter((c) => {
        const resolved = getAuthoritativeCycleDates(c);
        return (
          matchesExcelDateFilter(resolved.settledThroughDate || resolved.serverIso, filter) &&
          (selectedBarbers.length >= allBarbers.length ||
            selectedBarbers.some((b) =>
              matchesCaisseBarber(c.barberId, c.barberName, b.id, barberRoster)
            ))
        );
      })
      .sort((a, b) =>
        getAuthoritativeCycleDates(b).settledThroughDate.localeCompare(
          getAuthoritativeCycleDates(a).settledThroughDate
        )
      )
      .forEach((c) => {
        const meta = getCaisseBarberMeta(c.barberId, barberRoster);
        const resolved = getAuthoritativeCycleDates(c);
        const flag = auditReport.flaggedSettlements[`cycle_${c.id}`];
        const statusLabel = resolved.wasCorrected
          ? `مصحّح للسيرفر (خام: ${c.settledThroughDate})`
          : flag
          ? `${flag.label} (${flag.reason})`
          : 'مطابق';
        settlementRows.push([
          'تصفية دورة حلاق',
          statusLabel,
          resolved.settledThroughDate || extractYmd(resolved.serverIso),
          c.barberName || meta.arName,
          c.settlementPeriodScope || 'full_open',
          roundMAD(c.totalCollectedMAD),
          roundMAD(c.expensesMAD),
          roundMAD(c.floatMAD || 0),
          roundMAD(c.barberSharePaidMAD),
          roundMAD(c.shopShareMAD),
          roundMAD(c.carryForwardBalanceMAD || 0),
          c.onlineBankIncomeMAD
            ? `كاش: ${roundMAD(c.cashIncomeMAD || 0)} / بنك: ${roundMAD(c.onlineBankIncomeMAD)}`
            : 'كاش',
          c.confirmedBy || 'حسن ايت بومليك',
          resolved.serverIso || c.confirmedAt || '',
          c.note || '',
        ]);
      });

    caissePeriodReports
      .filter((r) =>
        matchesExcelDateFilter(r.periodEndDate || r.settledThroughDate || r.confirmedAt, filter)
      )
      .sort((a, b) => (b.settledThroughDate || '').localeCompare(a.settledThroughDate || ''))
      .forEach((rep) => {
        settlementRows.push([
          rep.reportType === 'annual' ? 'تقرير سنوي مغلق' : 'تقرير شهري مغلق',
          'مطابق',
          rep.settledThroughDate || rep.periodEndDate || extractYmd(rep.confirmedAt),
          'جميع الحلاقين',
          rep.periodLabel || `${rep.periodStartDate} -> ${rep.periodEndDate}`,
          roundMAD(rep.totalShopIncomeMAD),
          roundMAD(rep.totalExpensesMAD),
          0,
          roundMAD(rep.totalBarberSharesMAD),
          roundMAD(rep.totalShopShareMAD),
          roundMAD(rep.totalOpenCreditsSnapshotMAD),
          rep.totalOnlineBankIncomeMAD
            ? `كاش: ${roundMAD(rep.totalCashIncomeMAD || 0)} / بنك: ${roundMAD(rep.totalOnlineBankIncomeMAD)}`
            : 'مختلط',
          rep.confirmedBy || 'حسن ايت بومليك',
          rep.confirmedAt || '',
          rep.note || '',
        ]);
      });

    const skewedArchiveIds = new Set(auditReport.skewedArchives.map((a) => a.id));
    Object.values(caisseArchives)
      .filter((a) => matchesExcelDateFilter(a.date || a.archivedAt, filter))
      .sort((a, b) => (b.date || '').localeCompare(a.date || ''))
      .forEach((arch) => {
        const meta = getCaisseBarberMeta(arch.barberId, barberRoster);
        settlementRows.push([
          'أرشيف يومي',
          skewedArchiveIds.has(arch.id) ? 'مراجعة / غير مطابق' : 'مطابق',
          arch.date,
          arch.barberName || meta.arName,
          `${arch.entryCount} عمليات`,
          roundMAD(arch.incomeMAD + arch.repaymentIncomeMAD),
          roundMAD(arch.expensesMAD),
          0,
          0,
          0,
          roundMAD(arch.creditsIssuedMAD),
          '',
          'النظام',
          arch.archivedAt || '',
          `تسبيق زبناء: ${roundMAD(arch.clientDepositMAD || 0)} MAD`,
        ]);
      });

    caisseEntryRequests
      .filter((req) => matchesExcelDateFilter(req.entryDate || req.createdAt, filter))
      .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))
      .forEach((req) => {
        const meta = getCaisseBarberMeta(req.barberId, barberRoster);
        settlementRows.push([
          req.requestKind === 'delete' ? 'طلب حذف عملية' : 'طلب تعديل/تحويل',
          req.status === 'pending' ? 'قيد المراجعة' : 'مؤرشف',
          req.entryDate || extractYmd(req.createdAt),
          req.barberName || meta.arName,
          req.status,
          roundMAD(req.originalAmountMAD),
          req.proposedAmountMAD !== undefined ? roundMAD(req.proposedAmountMAD) : 0,
          0,
          0,
          0,
          0,
          '',
          req.reviewedBy || req.requestedByName || '',
          req.reviewedAt || req.createdAt || '',
          [req.reason, req.reviewerNote].filter(Boolean).join(' | '),
        ]);
      });

    settlementRowsCount = settlementRows.length;
    archiveRequestRowsCount += settlementRows.length;
    appendSheet(
      'التصفيات',
      buildWorksheet(
        XLSX,
        settlementHeaders,
        settlementRows,
        `لا توجد تصفيات أو تقارير للفترة المحددة (${scopeLabel})`
      )
    );
    await yieldToUi();
  }

  // ---------------------------------------------------------------------------
  // 4. الكريدي (when credits is selected)
  // ---------------------------------------------------------------------------
  if (sections.has('credits')) {
    onProgress?.(65, 'جاري تجهيز سجل الكريدي...');
    const creditHeaders = [
      'اسم الزبون',
      'الهاتف',
      'إجمالي الكريدي المفتوح MAD',
      'تفاصيل حسب الحلاق',
      'آخر تاريخ',
      'عدد المعاملات',
    ];
    const creditRows: CellValue[][] = [];
    for (const acc of unifiedCredits) {
      const matchesPeriod =
        filter.scope === 'all' ||
        matchesExcelDateFilter(acc.latestDate, filter) ||
        acc.transactions.some((tx) =>
          matchesExcelDateFilter(extractYmd(tx.date || tx.createdAt), filter)
        );
      if (!matchesPeriod) continue;
      if (
        selectedBarbers.length < allBarbers.length &&
        !acc.barberBreakdowns.some((b) => selectedBarberIdSet.has(b.barberId))
      ) {
        continue;
      }
      creditRows.push([
        acc.clientName,
        acc.primaryPhone || acc.normalizedPhone,
        roundMAD(acc.totalOwedMAD),
        acc.barberBreakdowns.map((b) => `${b.arName}: ${roundMAD(b.totalMAD)} MAD`).join(' | '),
        acc.latestDate || '',
        acc.transactions.length,
      ]);
    }
    creditRowsCount = creditRows.length;
    appendSheet(
      'الكريدي',
      buildWorksheet(
        XLSX,
        creditHeaders,
        creditRows,
        `لا توجد سجلات كريدي للفترة المحددة (${scopeLabel})`
      )
    );
    await yieldToUi();
  }

  // ---------------------------------------------------------------------------
  // 5. الولاء & الزبناء (CRM)
  // ---------------------------------------------------------------------------
  const crmClients =
    sections.has('clients') || sections.has('loyalty')
      ? buildCrmClientSummaries(bookings, crmClientsMap)
      : [];

  if (sections.has('loyalty')) {
    onProgress?.(72, 'جاري تجهيز سجل الولاء...');
    const loyaltyHeaders = [
      'اسم الزبون',
      'الهاتف',
      'الفئة',
      'نقاط الولاء',
      'الزيارات المؤكدة',
      'إجمالي الإنفاق MAD',
      'آخر زيارة',
      'ملاحظات المكافأة',
    ];
    const loyaltyRows: CellValue[][] = [];
    for (const client of crmClients) {
      if (client.loyaltyPoints <= 0 && !client.rewardNote && !client.isVip) continue;
      if (filter.scope !== 'all') {
        const hasInScope =
          client.bookings.some((b) => matchesExcelDateFilter(getEffectiveBookingDate(b), filter)) ||
          matchesExcelDateFilter(client.lastVisitDate, filter);
        if (!hasInScope) continue;
      }
      loyaltyRows.push([
        client.clientName,
        client.phoneDisplay || client.normalizedPhone,
        client.isVip ? 'VIP' : 'عادي',
        client.loyaltyPoints,
        client.verifiedVisits,
        roundMAD(client.lifetimeSpendMAD),
        client.lastVisitDate || '',
        client.rewardNote || '',
      ]);
    }
    loyaltyRowsCount = loyaltyRows.length;
    appendSheet(
      'الولاء',
      buildWorksheet(
        XLSX,
        loyaltyHeaders,
        loyaltyRows,
        `لا توجد بيانات ولاء للفترة المحددة (${scopeLabel})`
      )
    );
    await yieldToUi();
  }

  if (sections.has('clients')) {
    onProgress?.(78, 'جاري تجهيز دليل الزبناء...');
    const clientsHeaders = [
      'اسم الزبون',
      'الهاتف',
      'الحالة',
      'الزيارات المؤكدة',
      'إجمالي الحجوزات',
      'الغيابات',
      'إجمالي الإنفاق MAD',
      'نقاط الولاء',
      'رصيد الكريدي MAD',
      'آخر زيارة',
      'ملاحظات',
    ];
    const creditByNormPhone = new Map<string, (typeof unifiedCredits)[number]>();
    unifiedCredits.forEach((acc) => {
      const norm = acc.normalizedPhone || normalizeMoroccanPhoneDigits(acc.primaryPhone);
      if (norm) creditByNormPhone.set(norm, acc);
    });

    const seenClientNorms = new Set<string>();
    const clientRows: CellValue[][] = [];
    for (const client of crmClients) {
      const norm = client.normalizedPhone || normalizeMoroccanPhoneDigits(client.phoneDisplay);
      if (norm) seenClientNorms.add(norm);
      const creditAcc = norm ? creditByNormPhone.get(norm) : undefined;
      if (filter.scope !== 'all') {
        const hasBookingInScope = client.bookings.some((b) =>
          matchesExcelDateFilter(getEffectiveBookingDate(b), filter)
        );
        const hasLastVisitInScope = matchesExcelDateFilter(client.lastVisitDate, filter);
        const hasCreditInScope =
          creditAcc !== undefined &&
          (matchesExcelDateFilter(creditAcc.latestDate, filter) ||
            creditAcc.transactions.some((tx) =>
              matchesExcelDateFilter(extractYmd(tx.date || tx.createdAt), filter)
            ));
        if (!hasBookingInScope && !hasLastVisitInScope && !hasCreditInScope) continue;
      }
      clientRows.push([
        client.clientName,
        client.phoneDisplay || norm,
        client.isBanned ? 'محظور' : client.isVip ? 'VIP' : 'عادي',
        client.verifiedVisits,
        client.visitCount,
        client.noShowCount,
        roundMAD(client.lifetimeSpendMAD),
        client.loyaltyPoints,
        creditAcc ? roundMAD(creditAcc.totalOwedMAD) : 0,
        client.lastVisitDate || '',
        [client.rewardNote, client.banReason].filter(Boolean).join(' | '),
      ]);
    }
    for (const creditAcc of unifiedCredits) {
      const norm = creditAcc.normalizedPhone || normalizeMoroccanPhoneDigits(creditAcc.primaryPhone);
      if (norm && seenClientNorms.has(norm)) continue;
      if (filter.scope !== 'all' && !matchesExcelDateFilter(creditAcc.latestDate, filter)) continue;
      clientRows.push([
        creditAcc.clientName,
        creditAcc.primaryPhone || norm,
        'كريدي فقط',
        0,
        0,
        0,
        0,
        0,
        roundMAD(creditAcc.totalOwedMAD),
        creditAcc.latestDate || '',
        '',
      ]);
    }
    clientRowsCount = clientRows.length;
    appendSheet(
      'الزبناء',
      buildWorksheet(
        XLSX,
        clientsHeaders,
        clientRows,
        `لا يوجد زبناء للفترة المحددة (${scopeLabel})`
      )
    );
    await yieldToUi();
  }

  // ---------------------------------------------------------------------------
  // 6. الحجوزات (when bookings is selected)
  // ---------------------------------------------------------------------------
  if (sections.has('bookings')) {
    onProgress?.(85, 'جاري تصنيف الحجوزات...');
    const bookingHeaders = [
      'رقم التذكرة',
      'التاريخ',
      'الوقت',
      'الحالة',
      'الزبون',
      'الهاتف',
      'الحلاق',
      'الخدمات',
      'المبلغ الأصلي MAD',
      'الخصم MAD',
      'الإجمالي النهائي MAD',
      'طريقة الحجز',
      'إيصال CIH',
      'ملاحظات',
      'تاريخ الإنشاء',
    ];
    const completedRows: CellValue[][] = [];
    const otherRows: CellValue[][] = [];

    const filteredBookings = bookings
      .filter(
        (b) =>
          matchesExcelDateFilter(getEffectiveBookingDate(b), filter) &&
          bookingMatchesSelectedBarbers(b, selectedBarbers, allBarbers.length, barberRoster)
      )
      .sort((a, b) => {
        const da = getEffectiveBookingDate(a);
        const db = getEffectiveBookingDate(b);
        return da !== db ? db.localeCompare(da) : String(b.timeSlot || '').localeCompare(String(a.timeSlot || ''));
      });

    for (const b of filteredBookings) {
      const finalTotal = roundMAD(Number(b.finalTotalMAD) || 0);
      const originalTotal = roundMAD(
        b.originalTotalMAD !== undefined ? Number(b.originalTotalMAD) || 0 : finalTotal
      );
      const barberMeta = getCaisseBarberMeta(b.barberId, barberRoster);
      const row: CellValue[] = [
        b.ticketNumber || b.id,
        getEffectiveBookingDate(b),
        b.rescheduledTo?.time || b.timeSlot || '',
        translateBookingStatus(b.status),
        b.clientName || '',
        b.clientPhone || '',
        b.barberName || barberMeta.arName || b.barberId,
        formatServicesSummary(b),
        originalTotal,
        roundMAD(Number(b.totalSavingsMAD) || 0),
        finalTotal,
        b.bookingMethod || 'site',
        b.cihReceiptName || b.cihReceiptPreview ? 'نعم' : 'لا',
        [b.loyaltyRewardApplied, b.clientNotes, b.notes !== b.clientNotes ? b.notes : '', b.adminNotes]
          .filter(Boolean)
          .join(' | '),
        extractYmd(b.createdAt) || b.createdAt || '',
      ];
      if (b.status === 'completed') completedRows.push(row);
      else otherRows.push(row);
    }

    completedBookingRowsCount = completedRows.length;
    pendingCancelledBookingRowsCount = otherRows.length;
    appendSheet(
      'الحجوزات_المكتملة',
      buildWorksheet(
        XLSX,
        bookingHeaders,
        completedRows,
        `لا توجد حجوزات مكتملة للفترة المحددة (${scopeLabel})`
      )
    );
    appendSheet(
      'الحجوزات_الأخرى',
      buildWorksheet(
        XLSX,
        bookingHeaders,
        otherRows,
        `لا توجد حجوزات معلقة أو ملغاة للفترة المحددة (${scopeLabel})`
      )
    );
    await yieldToUi();
  }

  // ---------------------------------------------------------------------------
  // 7. تجريبي (10-11) isolated sheet
  // ---------------------------------------------------------------------------
  if (
    separateTrial &&
    (sections.has('caisse') || sections.has('barbers')) &&
    trialEntries.length > 0
  ) {
    onProgress?.(91, 'جاري عزل الشهور التجريبية (10 و11)...');
    const trialHeaders = [
      'التاريخ المعتمد',
      'تاريخ الجهاز الخام',
      'الحلاق',
      'النوع',
      'المبلغ MAD',
      'الدفع',
      'الزبون / الملاحظة',
      'ملاحظات الوقت',
    ];
    let trialIncome = 0;
    let trialExpenses = 0;
    const trialRows: CellValue[][] = trialEntries
      .sort((a, b) => getEffectiveExcelEntryDate(a).localeCompare(getEffectiveExcelEntryDate(b)))
      .map((entry) => {
        const meta = getCaisseBarberMeta(entry.barberId, barberRoster);
        const amt = roundMAD(entry.amountPaidMAD);
        if (entry.type === 'income' || entry.type === 'credit_repayment') trialIncome += amt;
        if (entry.type === 'expense') trialExpenses += amt;
        return [
          getEffectiveExcelEntryDate(entry),
          entry.date || '',
          entry.barberName || meta.arName,
          translateCaisseEntryType(entry.type),
          amt,
          entry.paymentMethod === 'online_bank' ? 'تحويل بنكي' : 'كاش',
          [entry.clientName, entry.note].filter(Boolean).join(' | '),
          formatClockSkewRefNote(entry),
        ];
      });
    trialRows.push([
      'المجموع (معزول عن الحسابات النشطة)',
      '',
      `${trialEntries.length} عملية`,
      `مدخول: ${roundMAD(trialIncome)} / سحب: ${roundMAD(trialExpenses)}`,
      roundMAD(trialIncome - trialExpenses),
      '',
      '',
      '',
    ]);
    appendSheet(
      'تجريبي (10-11)',
      buildWorksheet(XLSX, trialHeaders, trialRows, 'لا توجد عمليات تجريبية')
    );
  }

  // ---------------------------------------------------------------------------
  // 8. تدقيق_التوقيت (read-only audit sheet for 2009-* & missing server timestamps)
  // ---------------------------------------------------------------------------
  if (
    (sections.has('caisse') || sections.has('barbers') || sections.has('settlements')) &&
    auditReport.totalAttentionCount > 0
  ) {
    const auditHeaders = [
      'الفئة',
      'الحلاق',
      'التاريخ المعتمد (السيرفر)',
      'تاريخ الجهاز الخام',
      'المبلغ MAD',
      'الحالة / السبب',
      'ملاحظات',
    ];
    const auditRows: CellValue[][] = [];

    for (const item of auditReport.reBucketedEntries) {
      const meta = getCaisseBarberMeta(item.entry.barberId, barberRoster);
      auditRows.push([
        '2009-* أُعيد تصنيفها بالسيرفر',
        item.entry.barberName || meta.arName,
        item.effectiveServerDate,
        item.rawDate,
        roundMAD(item.entry.amountPaidMAD),
        'مُصحّحة تلقائياً لوقت السيرفر',
        [item.refNote, item.entry.note].filter(Boolean).join(' | '),
      ]);
    }
    for (const entry of auditReport.manualReviewSkewedNoServerTs) {
      const meta = getCaisseBarberMeta(entry.barberId, barberRoster);
      auditRows.push([
        'مراجعة يدوية (بدون وقت سيرفر)',
        entry.barberName || meta.arName,
        'غير متوفر',
        entry.date || '',
        roundMAD(entry.amountPaidMAD),
        'محفوظة بدون حذف — تحتاج مراجعة يدوية',
        [formatClockSkewRefNote(entry), entry.note].filter(Boolean).join(' | '),
      ]);
    }
    for (const arc of auditReport.skewedArchives) {
      const meta = getCaisseBarberMeta(arc.barberId, barberRoster);
      auditRows.push([
        'أرشيف يومي شاذ',
        arc.barberName || meta.arName,
        '',
        arc.date || '',
        roundMAD(arc.incomeMAD + arc.repaymentIncomeMAD),
        'مراجعة / غير مطابق',
        `عدد العمليات: ${arc.entryCount}`,
      ]);
    }
    for (const flag of Object.values(auditReport.flaggedSettlements)) {
      auditRows.push([
        flag.kind === 'daily' ? 'تصفية يومية' : 'تصفية دورة / شهرية',
        '',
        '',
        flag.settlementKey,
        '',
        flag.label,
        flag.reason,
      ]);
    }

    appendSheet(
      'تدقيق_التوقيت',
      buildWorksheet(XLSX, auditHeaders, auditRows, 'لا توجد ملاحظات تدقيق')
    );
  }

  onProgress?.(96, 'جاري حفظ وتنزيل ملف Excel...');
  await yieldToUi();

  const todayYmd = getSalonBusinessDate();
  const suffix =
    filter.scope === 'day' && filter.day
      ? filter.day
      : filter.scope === 'month' && filter.month
      ? filter.month
      : filter.scope === 'year' && filter.year
      ? filter.year
      : todayYmd;
  const filename = `salon-boumlik-report-${suffix}.xlsx`;

  XLSX.writeFile(wb, filename, { compression: true });
  onProgress?.(100, 'تم تصدير ملف Excel بنجاح ✓');

  return {
    filename,
    sheetCount: includedSheets.length,
    includedSheets,
    financialRows: financialRowsCount,
    monthlyAnnualRows: monthlyAnnualRowsCount,
    clientRows: clientRowsCount,
    creditRows: creditRowsCount,
    loyaltyRows: loyaltyRowsCount,
    settlementRows: settlementRowsCount,
    completedBookingRows: completedBookingRowsCount,
    pendingCancelledBookingRows: pendingCancelledBookingRowsCount,
    archiveRequestRows: archiveRequestRowsCount,
    trialRows: trialEntries.length,
  };
}
