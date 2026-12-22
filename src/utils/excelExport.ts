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
  computeBarberDayStats,
  getCaisseBarberMeta,
  getCaisseBarbersFromRoster,
  getEffectiveCommissionPercentForDate,
  getEffectiveEntryDate,
  getSalonBusinessDate,
  isEntryDateClockMismatch,
  matchesCaisseBarber,
  matchesCaisseFinancialBarber,
  summarizeBarberEntriesWithSettings,
} from './caisseStore';
import { buildUnifiedClientCreditAccounts } from './creditRegistryStore';
import { buildCrmClientSummaries } from './crmStore';

export type ExcelExportScope = 'all' | 'month' | 'year' | 'custom';

export interface ExcelExportFilter {
  scope: ExcelExportScope;
  month?: string; // YYYY-MM
  year?: string; // YYYY
  startDate?: string; // YYYY-MM-DD
  endDate?: string; // YYYY-MM-DD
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
  financialRows: number;
  monthlyAnnualRows: number;
  clientRows: number;
  completedBookingRows: number;
  pendingCancelledBookingRows: number;
  archiveRequestRows: number;
}

export interface ExcelFilterPreviewCounts {
  caisseEntries: number;
  completedBookings: number;
  pendingCancelledBookings: number;
  clients: number;
  archivesAndRequests: number;
}

type CellValue = string | number | boolean;

function extractYmd(raw?: string | null): string {
  const s = String(raw || '').trim();
  if (!s) return '';
  const match = s.match(/^(\d{4}-\d{2}-\d{2})/);
  return match ? match[1] : '';
}

export function matchesExcelDateFilter(
  rawDate: string | undefined | null,
  filter: ExcelExportFilter
): boolean {
  if (filter.scope === 'all') return true;
  const ymd = extractYmd(rawDate);
  if (!ymd) return false;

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
  if (filter.scope === 'all') return 'جميع البيانات (All Data)';
  if (filter.scope === 'month') return `شهر محدد: ${filter.month || '-'}`;
  if (filter.scope === 'year') return `سنة محددة: ${filter.year || '-'}`;
  const s = filter.startDate || '...';
  const e = filter.endDate || '...';
  return `فترة مخصصة: ${s} -> ${e}`;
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
      return 'مكتمل (Completed)';
    case 'confirmed':
      return 'مؤكد (Confirmed)';
    case 'pending':
      return 'قيد الانتظار (Pending)';
    case 'pending_quote':
      return 'بانتظار السعر (Quote)';
    case 'flexible_pending':
      return 'موعد مرن (Flexible)';
    case 'cancelled':
      return 'ملغى (Cancelled)';
    case 'rejected':
      return 'مرفوض (Rejected)';
    case 'no_show':
      return 'تغيب (No-Show)';
    default:
      return String(status);
  }
}

function translateCaisseEntryType(type: CaisseEntry['type']): string {
  switch (type) {
    case 'income':
      return 'مدخول خدمة (Income)';
    case 'expense':
      return 'مصروف / سحب (Expense)';
    case 'credit_repayment':
      return 'استخلاص كريدي (Credit Repayment)';
    case 'client_deposit':
      return 'أمانة / تسبيق زبون (Client Deposit)';
    case 'float_adjustment':
      return 'إيداع صرف بالمجر (Float In)';
    case 'float_return':
      return 'إرجاع صرف من المجر (Float Out)';
    case 'barber_adjustment':
      return 'تسوية حساب حلاق (Barber Adjustment)';
    case 'barber_balance_return':
      return 'إرجاع رصيد حلاق للمجر (Balance Return)';
    default:
      return String(type);
  }
}

function buildWorksheet(
  XLSX: typeof XLSXType,
  headers: string[],
  rows: CellValue[][],
  emptyNotice: string
): XLSXType.WorkSheet {
  const safeRows: CellValue[][] =
    rows.length > 0
      ? rows.map((row) =>
          row.map((cell) => (typeof cell === 'string' ? sanitizeText(cell) : cell))
        )
      : [[emptyNotice]];

  const aoa: CellValue[][] = [headers, ...safeRows];
  const ws = XLSX.utils.aoa_to_sheet(aoa);

  // RTL sheet view for clean Arabic presentation in Excel / LibreOffice / Google Sheets
  ws['!views'] = [{ rightToLeft: true }];

  // Compute readable column widths (scan headers + first 350 rows to keep older CPUs fast)
  const sampleRows = aoa.slice(0, 350);
  const colWidths: XLSXType.ColInfo[] = headers.map((header, colIdx) => {
    let maxLen = String(header || '').length;
    for (let r = 1; r < sampleRows.length; r++) {
      const cell = sampleRows[r]?.[colIdx];
      if (cell === undefined || cell === null) continue;
      const len = String(cell).length;
      if (len > maxLen) maxLen = len;
    }
    return {
      wch: Math.min(48, Math.max(14, maxLen + 4)),
    };
  });
  ws['!cols'] = colWidths;

  return ws;
}

function yieldToUi(): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, 12));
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

  const filteredBookings = bookings.filter((b) =>
    matchesExcelDateFilter(getEffectiveBookingDate(b), filter)
  );
  const completedBookings = filteredBookings.filter((b) => b.status === 'completed').length;
  const pendingCancelledBookings = filteredBookings.length - completedBookings;

  const filteredCaisseCount = caisseEntries.filter((e) =>
    matchesExcelDateFilter(getEffectiveEntryDate(e, e.date || e.createdAt), filter)
  ).length;

  const unifiedCredits = buildUnifiedClientCreditAccounts(
    manualCredits,
    caisseEntries,
    barberRoster
  );
  const aggregatedClients = buildCrmClientSummaries(bookings, crmClientsMap);
  const clients =
    filter.scope === 'all'
      ? Math.max(aggregatedClients.length, unifiedCredits.length)
      : aggregatedClients.filter(
          (c) =>
            c.bookings.some((b) =>
              matchesExcelDateFilter(getEffectiveBookingDate(b), filter)
            ) || matchesExcelDateFilter(c.lastVisitDate, filter)
        ).length;

  const cyclesCount = caisseCycles.filter((c) =>
    matchesExcelDateFilter(c.settledThroughDate || c.confirmedAt, filter)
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
    caisseEntries: filteredCaisseCount,
    completedBookings,
    pendingCancelledBookings,
    clients,
    archivesAndRequests:
      filteredCaisseCount + cyclesCount + periodReportsCount + archivesCount + requestsCount,
  };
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

  onProgress?.(10, 'جاري تحميل محرك Excel (.xlsx)...');
  const XLSX = await import('xlsx');
  await yieldToUi();

  const barbers = getCaisseBarbersFromRoster(barberRoster, caisseEntries);
  const scopeLabel = formatScopeLabel(filter);
  const filteredEntries = caisseEntries
    .filter((e) => matchesExcelDateFilter(getEffectiveEntryDate(e, e.date || e.createdAt), filter))
    .sort((a, b) => {
      const da = getEffectiveEntryDate(a, a.date || a.createdAt);
      const db = getEffectiveEntryDate(b, b.date || b.createdAt);
      return da === db ? a.createdAt.localeCompare(b.createdAt) : da.localeCompare(db);
    });

  // Precompute unified credit balances once
  const unifiedCredits = buildUnifiedClientCreditAccounts(
    manualCredits,
    caisseEntries,
    barberRoster
  );
  const totalAllTimeOpenCreditsMAD = roundMAD(
    unifiedCredits.reduce((sum, acc) => sum + (Number(acc.totalOwedMAD) || 0), 0)
  );

  // ---------------------------------------------------------------------------
  // Sheet 1: Financial_Summary
  // ---------------------------------------------------------------------------
  onProgress?.(25, 'جاري بناء ورقة الملخص المالي...');
  const financialHeaders = [
    'التاريخ / البند (Date / Metric)',
    'المداخيل الإجمالية MAD (Gross Income)',
    'نقداً / كاش MAD (Cash)',
    'تحويل بنكي CIH MAD (Bank Transfer)',
    'سحوبات ومصاريف MAD (Expenses)',
    'أمانات الزبناء MAD (Client Deposits)',
    'كريدي صادر MAD (Credits Issued)',
    'استخلاص كريدي MAD (Credit Repaid)',
    'صافي حصة المحل MAD (Shop Share)',
    'صافي حصص الحلاقين MAD (Barber Shares)',
    'صافي المجر النقدي MAD (Cash Drawer)',
    'عدد العمليات (Entries)',
  ];

  const uniqueEntryDates = Array.from(
    new Set(filteredEntries.map((e) => extractYmd(getEffectiveEntryDate(e, e.date || e.createdAt))).filter(Boolean))
  ).sort();
  const financialRows: CellValue[][] = [];

  let sumGrossIncome = 0;
  let sumCashIncome = 0;
  let sumBankIncome = 0;
  let sumExpenses = 0;
  let sumDeposits = 0;
  let sumCreditsIssued = 0;
  let sumRepayments = 0;
  let sumShopShare = 0;
  let sumBarberShares = 0;
  let sumDrawerCash = 0;
  let sumEntryCount = 0;

  for (const dayStr of uniqueEntryDates) {
    const dayEntries = filteredEntries.filter(
      (e) => extractYmd(getEffectiveEntryDate(e, e.date || e.createdAt)) === dayStr
    );
    let dayGross = 0;
    let dayBank = 0;
    let dayCash = 0;
    let dayExp = 0;
    let dayDep = 0;
    let dayCred = 0;
    let dayRepay = 0;
    let dayShop = 0;
    let dayBarberNet = 0;
    let dayDrawer = 0;

    for (const barber of barbers) {
      const pct = getEffectiveCommissionPercentForDate(barber.id, dayStr, caisseSettings);
      const stats = computeBarberDayStats(barber.id, dayStr, dayEntries, pct, barberRoster);
      dayGross += stats.incomeMAD;
      dayBank += stats.onlineBankIncomeMAD;
      dayCash += stats.cashIncomeMAD;
      dayExp += stats.expensesMAD;
      dayDep += stats.clientDepositMAD;
      dayCred += stats.creditsIssuedMAD;
      dayRepay += stats.repaymentIncomeMAD;
      dayShop += stats.shopShareMAD;
      dayBarberNet += stats.barberNetShareMAD;
      dayDrawer += stats.drawerCashMAD;
    }

    sumGrossIncome += dayGross;
    sumCashIncome += dayCash;
    sumBankIncome += dayBank;
    sumExpenses += dayExp;
    sumDeposits += dayDep;
    sumCreditsIssued += dayCred;
    sumRepayments += dayRepay;
    sumShopShare += dayShop;
    sumBarberShares += dayBarberNet;
    sumDrawerCash += dayDrawer;
    sumEntryCount += dayEntries.length;

    financialRows.push([
      dayStr,
      roundMAD(dayGross),
      roundMAD(dayCash),
      roundMAD(dayBank),
      roundMAD(dayExp),
      roundMAD(dayDep),
      roundMAD(dayCred),
      roundMAD(dayRepay),
      roundMAD(dayShop),
      roundMAD(dayBarberNet),
      roundMAD(dayDrawer),
      dayEntries.length,
    ]);
  }

  if (financialRows.length > 0) {
    financialRows.push([
      `إجمالي الفترة (${scopeLabel})`,
      roundMAD(sumGrossIncome),
      roundMAD(sumCashIncome),
      roundMAD(sumBankIncome),
      roundMAD(sumExpenses),
      roundMAD(sumDeposits),
      roundMAD(sumCreditsIssued),
      roundMAD(sumRepayments),
      roundMAD(sumShopShare),
      roundMAD(sumBarberShares),
      roundMAD(sumDrawerCash),
      sumEntryCount,
    ]);
    financialRows.push([
      'إجمالي الكريدي المفتوح حالياً بالصالون (All-Time Open Credits)',
      '',
      '',
      '',
      '',
      '',
      totalAllTimeOpenCreditsMAD,
      '',
      '',
      '',
      '',
      unifiedCredits.filter((c) => c.totalOwedMAD > 0).length,
    ]);
  }

  const wsFinancial = buildWorksheet(
    XLSX,
    financialHeaders,
    financialRows,
    `لا توجد سجلات مالية للفترة المحددة (${scopeLabel}) / No financial records for selected period`
  );
  await yieldToUi();

  // ---------------------------------------------------------------------------
  // Sheet 2: Monthly_Annual_Reports
  // ---------------------------------------------------------------------------
  onProgress?.(40, 'جاري تجميع التقارير الشهرية والسنوية للحلاقين...');
  const monthlyAnnualHeaders = [
    'نوع التجميع (Period Type)',
    'الفترة (Period)',
    'الحلاق (Barber)',
    'معرف الحلاق (Barber ID)',
    'نسبة الحلاق % (Commission %)',
    'المداخيل MAD (Income)',
    'نقداً / كاش MAD (Cash)',
    'تحويل بنكي CIH MAD (Bank)',
    'المصاريف MAD (Expenses)',
    'كريدي صادر MAD (Credits Issued)',
    'استخلاص كريدي MAD (Credit Repaid)',
    'صافي الحلاق MAD (Barber Share)',
    'حصة المحل MAD (Shop Share)',
    'عدد عمليات لاكيس (Entries)',
    'الحجوزات المكتملة (Completed Bookings)',
    'إيراد الحجوزات المكتملة MAD (Booking Revenue)',
  ];

  const monthlyAnnualRows: CellValue[][] = [];
  const filteredCompletedBookings = bookings.filter(
    (b) => b.status === 'completed' && matchesExcelDateFilter(getEffectiveBookingDate(b), filter)
  );

  // Collect all months & years across filtered Caisse entries and completed bookings
  const monthKeysSet = new Set<string>();
  const yearKeysSet = new Set<string>();
  for (const e of filteredEntries) {
    const ymd = extractYmd(getEffectiveEntryDate(e, e.date || e.createdAt));
    if (ymd.length >= 7) {
      monthKeysSet.add(ymd.slice(0, 7));
      yearKeysSet.add(ymd.slice(0, 4));
    }
  }
  for (const b of filteredCompletedBookings) {
    const ymd = getEffectiveBookingDate(b);
    if (ymd.length >= 7) {
      monthKeysSet.add(ymd.slice(0, 7));
      yearKeysSet.add(ymd.slice(0, 4));
    }
  }

  const sortedMonths = Array.from(monthKeysSet).sort().reverse();
  const sortedYears = Array.from(yearKeysSet).sort().reverse();

  const buildBarberPeriodRow = (
    periodTypeLabel: string,
    periodKey: string,
    barberId: string,
    barberArName: string
  ): CellValue[] | null => {
    const periodEntries = filteredEntries.filter(
      (e) =>
        extractYmd(getEffectiveEntryDate(e, e.date || e.createdAt)).startsWith(periodKey) &&
        matchesCaisseFinancialBarber(e, barberId, barberRoster)
    );
    const periodBookings = filteredCompletedBookings.filter(
      (b) =>
        getEffectiveBookingDate(b).startsWith(periodKey) &&
        matchesCaisseBarber(b.barberId, b.barberName, barberId, barberRoster)
    );

    if (periodEntries.length === 0 && periodBookings.length === 0) {
      return null;
    }

    const fallbackDate =
      periodKey.length === 7 ? `${periodKey}-01` : `${periodKey}-01-01`;
    const summary = summarizeBarberEntriesWithSettings(
      barberId,
      periodEntries,
      caisseSettings,
      fallbackDate,
      barberRoster
    );
    const creditRepaid = periodEntries
      .filter((e) => e.type === 'credit_repayment')
      .reduce((acc, e) => acc + (Number(e.amountPaidMAD) || 0), 0);
    const bookingRevenue = periodBookings.reduce(
      (acc, b) => acc + (Number(b.finalTotalMAD) || 0),
      0
    );

    return [
      periodTypeLabel,
      periodKey,
      barberArName,
      barberId,
      summary.commissionPercent,
      roundMAD(summary.incomeMAD),
      roundMAD(summary.cashIncomeMAD),
      roundMAD(summary.onlineBankIncomeMAD),
      roundMAD(summary.expensesMAD),
      roundMAD(summary.creditsIssuedMAD),
      roundMAD(creditRepaid),
      roundMAD(summary.barberNetOwedMAD),
      roundMAD(summary.shopShareMAD),
      periodEntries.length,
      periodBookings.length,
      roundMAD(bookingRevenue),
    ];
  };

  for (const monthKey of sortedMonths) {
    for (const barber of barbers) {
      const row = buildBarberPeriodRow('شهري (Monthly)', monthKey, barber.id, barber.arName);
      if (row) monthlyAnnualRows.push(row);
    }
  }

  for (const yearKey of sortedYears) {
    for (const barber of barbers) {
      const row = buildBarberPeriodRow('سنوي (Annual)', yearKey, barber.id, barber.arName);
      if (row) monthlyAnnualRows.push(row);
    }
  }

  // Also include saved official CaissePeriodReport snapshots matching the period
  const matchingSavedReports = caissePeriodReports
    .filter((r) =>
      matchesExcelDateFilter(r.periodEndDate || r.settledThroughDate || r.confirmedAt, filter)
    )
    .sort((a, b) => (b.settledThroughDate || '').localeCompare(a.settledThroughDate || ''));

  for (const rep of matchingSavedReports) {
    for (const bRow of rep.barberBreakdowns || []) {
      monthlyAnnualRows.push([
        rep.reportType === 'annual'
          ? 'تقرير سنوي مغلق (Saved Annual)'
          : 'تقرير شهري مغلق (Saved Monthly)',
        rep.periodLabel || `${rep.periodStartDate} -> ${rep.periodEndDate}`,
        bRow.arName || bRow.barberName,
        bRow.barberId,
        bRow.commissionPercent,
        roundMAD(bRow.incomeMAD),
        roundMAD(bRow.cashIncomeMAD ?? Math.max(0, bRow.incomeMAD - (bRow.onlineBankIncomeMAD || 0))),
        roundMAD(bRow.onlineBankIncomeMAD || 0),
        roundMAD(bRow.expensesMAD),
        roundMAD(bRow.creditsIssuedMAD),
        0,
        roundMAD(bRow.barberNetShareMAD),
        roundMAD(bRow.shopShareMAD),
        bRow.entryCount,
        '',
        '',
      ]);
    }
  }

  const wsMonthlyAnnual = buildWorksheet(
    XLSX,
    monthlyAnnualHeaders,
    monthlyAnnualRows,
    `لا توجد سجلات شهرية أو سنوية للفترة المحددة (${scopeLabel}) / No monthly or annual records for selected period`
  );
  await yieldToUi();

  // ---------------------------------------------------------------------------
  // Sheet 3: Clients
  // ---------------------------------------------------------------------------
  onProgress?.(55, 'جاري تجهيز سجل الزبناء والكريدي...');
  const clientsHeaders = [
    'اسم الزبون (Client Name)',
    'الهاتف (Phone)',
    'الفئة (VIP / Account Status)',
    'الزيارات المؤكدة (Verified Visits)',
    'إجمالي الحجوزات (Total Bookings)',
    'الغيابات (No-Shows)',
    'إجمالي الإنفاق MAD (Lifetime Spend)',
    'نقاط الولاء (Loyalty Points)',
    'الرصيد المفتوح للكريدي MAD (Open Credit)',
    'تفاصيل الكريدي حسب الحلاق (Credit Breakdown)',
    'آخر زيارة (Last Visit)',
    'ملاحظات (Notes)',
  ];

  const creditByNormPhone = new Map<string, (typeof unifiedCredits)[number]>();
  unifiedCredits.forEach((acc) => {
    const norm = acc.normalizedPhone || normalizeMoroccanPhoneDigits(acc.primaryPhone);
    if (norm) creditByNormPhone.set(norm, acc);
  });

  const crmClients = buildCrmClientSummaries(bookings, crmClientsMap);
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
          creditAcc.transactions.some((tx) => matchesExcelDateFilter(tx.date || tx.createdAt, filter)));

      if (!hasBookingInScope && !hasLastVisitInScope && !hasCreditInScope) {
        continue;
      }
    }

    const openCreditMAD = creditAcc ? roundMAD(creditAcc.totalOwedMAD) : 0;
    const creditBreakdown =
      creditAcc && creditAcc.barberBreakdowns.length > 0
        ? creditAcc.barberBreakdowns
            .map((b) => `${b.arName}: ${roundMAD(b.totalMAD)} MAD`)
            .join(' | ')
        : '';

    const statusLabel = client.isBanned
      ? 'محظور (Banned)'
      : client.isVip
      ? 'VIP'
      : 'عادي (Standard)';

    clientRows.push([
      client.clientName,
      client.phoneDisplay || norm,
      statusLabel,
      client.verifiedVisits,
      client.visitCount,
      client.noShowCount,
      roundMAD(client.lifetimeSpendMAD),
      client.loyaltyPoints,
      openCreditMAD,
      creditBreakdown,
      client.lastVisitDate || '',
      [client.rewardNote, client.banReason].filter(Boolean).join(' | '),
    ]);
  }

  // Include credit-only clients that do not have a CRM profile or booking yet
  for (const creditAcc of unifiedCredits) {
    const norm = creditAcc.normalizedPhone || normalizeMoroccanPhoneDigits(creditAcc.primaryPhone);
    if (norm && seenClientNorms.has(norm)) continue;
    if (
      filter.scope !== 'all' &&
      !matchesExcelDateFilter(creditAcc.latestDate, filter) &&
      !creditAcc.transactions.some((tx) => matchesExcelDateFilter(tx.date || tx.createdAt, filter))
    ) {
      continue;
    }

    const creditBreakdown =
      creditAcc.barberBreakdowns.length > 0
        ? creditAcc.barberBreakdowns
            .map((b) => `${b.arName}: ${roundMAD(b.totalMAD)} MAD`)
            .join(' | ')
        : '';

    clientRows.push([
      creditAcc.clientName,
      creditAcc.primaryPhone || norm,
      'سجل كريدي فقط (Credit Ledger)',
      0,
      0,
      0,
      0,
      0,
      roundMAD(creditAcc.totalOwedMAD),
      creditBreakdown,
      creditAcc.latestDate || '',
      '',
    ]);
  }

  const wsClients = buildWorksheet(
    XLSX,
    clientsHeaders,
    clientRows,
    `لا يوجد زبناء للفترة المحددة (${scopeLabel}) / No client records for selected period`
  );
  await yieldToUi();

  // ---------------------------------------------------------------------------
  // Sheets 4 & 5: Bookings_Completed & Bookings_Pending_Cancelled
  // ---------------------------------------------------------------------------
  onProgress?.(70, 'جاري تصنيف المواعيد المكتملة والمعلقة والملغاة...');
  const bookingHeaders = [
    'رقم التذكرة (Ticket #)',
    'التاريخ (Date)',
    'الوقت (Time)',
    'الحالة (Status)',
    'اسم الزبون (Client)',
    'الهاتف (Phone)',
    'الحلاق (Barber)',
    'الخدمات (Services)',
    'المبلغ الأصلي MAD (Subtotal)',
    'الخصم MAD (Savings)',
    'الإجمالي النهائي MAD (Final Total)',
    'طريقة الحجز (Method)',
    'إيصال CIH (Receipt)',
    'ملاحظات (Notes)',
    'تاريخ الإنشاء (Created At)',
  ];

  const completedRows: CellValue[][] = [];
  const pendingCancelledRows: CellValue[][] = [];

  const filteredBookingsAll = bookings
    .filter((b) => matchesExcelDateFilter(getEffectiveBookingDate(b), filter))
    .sort((a, b) => {
      const da = getEffectiveBookingDate(a);
      const db = getEffectiveBookingDate(b);
      if (da !== db) return db.localeCompare(da);
      return String(b.timeSlot || '').localeCompare(String(a.timeSlot || ''));
    });

  for (const b of filteredBookingsAll) {
    const effectiveDate = getEffectiveBookingDate(b);
    const effectiveTime = b.rescheduledTo?.time || b.timeSlot || '';
    const finalTotal = roundMAD(Number(b.finalTotalMAD) || 0);
    const originalTotal = roundMAD(
      b.originalTotalMAD !== undefined ? Number(b.originalTotalMAD) || 0 : finalTotal
    );
    const savings = roundMAD(Number(b.totalSavingsMAD) || 0);
    const barberMeta = getCaisseBarberMeta(b.barberId, barberRoster);
    const barberDisplay = b.barberName || barberMeta.arName || b.barberId;
    const notesCombined = [
      b.loyaltyRewardApplied || '',
      b.clientNotes || '',
      b.notes && b.notes !== b.clientNotes ? b.notes : '',
      b.adminNotes || '',
    ]
      .filter(Boolean)
      .join(' | ');

    const row: CellValue[] = [
      b.ticketNumber || b.id,
      effectiveDate,
      effectiveTime,
      translateBookingStatus(b.status),
      b.clientName || '',
      b.clientPhone || '',
      barberDisplay,
      formatServicesSummary(b),
      originalTotal,
      savings,
      finalTotal,
      b.bookingMethod || 'site',
      b.cihReceiptName || b.cihReceiptPreview ? 'نعم (Yes)' : 'لا (No)',
      notesCombined,
      extractYmd(b.createdAt) || b.createdAt || '',
    ];

    if (b.status === 'completed') {
      completedRows.push(row);
    } else {
      pendingCancelledRows.push(row);
    }
  }

  const wsCompleted = buildWorksheet(
    XLSX,
    bookingHeaders,
    completedRows,
    `لا توجد مواعيد مكتملة للفترة المحددة (${scopeLabel}) / No completed bookings for selected period`
  );
  const wsPendingCancelled = buildWorksheet(
    XLSX,
    bookingHeaders,
    pendingCancelledRows,
    `لا توجد مواعيد معلقة أو ملغاة للفترة المحددة (${scopeLabel}) / No pending or cancelled bookings for selected period`
  );
  await yieldToUi();

  // ---------------------------------------------------------------------------
  // Sheet 6: Archives_Caisse_Requests
  // ---------------------------------------------------------------------------
  onProgress?.(85, 'جاري تجهيز الأرشيف وسجل لاكيس وطلبات التعديل...');
  const archiveRequestHeaders = [
    'فئة السجل (Category)',
    'التاريخ (Date)',
    'الحلاق (Barber)',
    'النوع / الإجراء (Type / Action)',
    'الحالة (Status)',
    'وسيلة الدفع (Payment)',
    'المبلغ المدفوع / المحصل (MAD)',
    'المقترح / الكريدي المتبقي (MAD)',
    'الزبون (Client)',
    'الهاتف (Phone)',
    'التفاصيل / السبب (Details / Reason)',
    'بواسطة (Created / Requested By)',
    'المراجعة / التأكيد (Reviewed / Confirmed By)',
    'تاريخ الإنشاء / التأكيد (Timestamp)',
  ];

  const archiveRequestRows: CellValue[][] = [];

  // 6A) Cycle Settlements
  caisseCycles
    .filter((c) => matchesExcelDateFilter(c.settledThroughDate || c.confirmedAt, filter))
    .sort((a, b) => (b.settledThroughDate || '').localeCompare(a.settledThroughDate || ''))
    .forEach((c) => {
      const meta = getCaisseBarberMeta(c.barberId, barberRoster);
      archiveRequestRows.push([
        'تصفية دورة (Cycle Settlement)',
        c.settledThroughDate || extractYmd(c.confirmedAt),
        c.barberName || meta.arName,
        c.settlementPeriodScope || 'full_open',
        c.negativeResolution || 'settled',
        c.onlineBankIncomeMAD ? `كاش: ${c.cashIncomeMAD || 0} / بنك: ${c.onlineBankIncomeMAD}` : 'نقدي (Cash)',
        roundMAD(c.totalCollectedMAD),
        roundMAD(c.carryForwardBalanceMAD || 0),
        '',
        '',
        [
          `حصة الحلاق: ${roundMAD(c.barberSharePaidMAD)} MAD`,
          `حصة المحل: ${roundMAD(c.shopShareMAD)} MAD`,
          `مصاريف: ${roundMAD(c.expensesMAD)} MAD`,
          c.note || '',
        ]
          .filter(Boolean)
          .join(' | '),
        '',
        c.confirmedBy || 'حسن ايت بومليك',
        c.confirmedAt || '',
      ]);
    });

  // 6B) Saved Period Reports
  matchingSavedReports.forEach((rep) => {
    archiveRequestRows.push([
      'تقرير فترة مغلق (Period Report)',
      rep.settledThroughDate || rep.periodEndDate || extractYmd(rep.confirmedAt),
      'جميع الحلاقين (All)',
      rep.reportType === 'annual' ? 'سنوي (Annual)' : 'شهري (Monthly)',
      rep.periodLabel,
      rep.totalOnlineBankIncomeMAD
        ? `كاش: ${roundMAD(rep.totalCashIncomeMAD || 0)} / بنك: ${roundMAD(rep.totalOnlineBankIncomeMAD)}`
        : 'مختلط',
      roundMAD(rep.totalShopIncomeMAD),
      roundMAD(rep.totalOpenCreditsSnapshotMAD),
      '',
      '',
      [
        `حصة المحل: ${roundMAD(rep.totalShopShareMAD)} MAD`,
        `حصص الحلاقين: ${roundMAD(rep.totalBarberSharesMAD)} MAD`,
        `المصاريف: ${roundMAD(rep.totalExpensesMAD)} MAD`,
        rep.note || '',
      ]
        .filter(Boolean)
        .join(' | '),
      '',
      rep.confirmedBy || 'حسن ايت بومليك',
      rep.confirmedAt || '',
    ]);
  });

  // 6C) Daily Archives
  Object.values(caisseArchives)
    .filter((a) => matchesExcelDateFilter(a.date || a.archivedAt, filter))
    .sort((a, b) => (b.date || '').localeCompare(a.date || ''))
    .forEach((arch) => {
      const meta = getCaisseBarberMeta(arch.barberId, barberRoster);
      archiveRequestRows.push([
        'أرشيف يومي (Daily Archive)',
        arch.date,
        arch.barberName || meta.arName,
        `أرشيف (${arch.entryCount} عمليات)`,
        'مؤرشف (Archived)',
        '',
        roundMAD(arch.incomeMAD + arch.repaymentIncomeMAD),
        roundMAD(arch.creditsIssuedMAD),
        '',
        '',
        `مصاريف: ${roundMAD(arch.expensesMAD)} MAD | تسبيق زبناء: ${roundMAD(arch.clientDepositMAD || 0)} MAD`,
        'النظام',
        '',
        arch.archivedAt || '',
      ]);
    });

  // 6D) Caisse Entries
  filteredEntries.forEach((entry) => {
    const meta = getCaisseBarberMeta(entry.barberId, barberRoster);
    const effectiveEntryDate = getEffectiveEntryDate(entry, extractYmd(entry.createdAt));
    const isSkewed = isEntryDateClockMismatch(entry);
    archiveRequestRows.push([
      'عملية لاكيس (Caisse Entry)',
      effectiveEntryDate,
      entry.barberName || meta.arName,
      translateCaisseEntryType(entry.type),
      entry.creditStatus && entry.creditStatus !== 'none' ? `كريدي (${entry.creditStatus})` : 'مقيدة',
      entry.paymentMethod === 'online_bank' ? 'تحويل بنكي (CIH)' : 'كاش (Cash)',
      roundMAD(entry.amountPaidMAD),
      roundMAD(entry.creditRemainingMAD),
      entry.clientName || '',
      entry.clientPhone || '',
      [
        entry.serviceNames && entry.serviceNames.length > 0 ? entry.serviceNames.join(' + ') : '',
        entry.note || '',
        entry.sourceTicketNumber ? `تذكرة: ${entry.sourceTicketNumber}` : '',
        isSkewed ? `[تاريخ جهاز مصحّح: خام ${entry.date || '-'}]` : '',
      ]
        .filter(Boolean)
        .join(' | '),
      `${entry.createdByName || ''} (${entry.createdByRole || ''})`,
      '',
      entry.createdAt || '',
    ]);
  });

  // 6E) Entry Change Requests (Edit / Delete / Transfer logs)
  caisseEntryRequests
    .filter((req) => matchesExcelDateFilter(req.entryDate || req.createdAt, filter))
    .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))
    .forEach((req) => {
      const meta = getCaisseBarberMeta(req.barberId, barberRoster);
      const kindLabel =
        req.requestKind === 'delete'
          ? 'طلب حذف (Delete)'
          : req.proposedBarberId && req.proposedBarberId !== req.barberId
          ? 'طلب تحويل (Transfer)'
          : 'طلب تعديل (Edit)';
      const statusLabel =
        req.status === 'approved'
          ? 'مقبول (Approved)'
          : req.status === 'rejected'
          ? 'مرفوض (Rejected)'
          : 'قيد المراجعة (Pending)';
      archiveRequestRows.push([
        'طلب تعديل/حذف/تحويل (Change Request)',
        req.entryDate || extractYmd(req.createdAt),
        req.barberName || meta.arName,
        kindLabel,
        statusLabel,
        req.proposedPaymentMethod === 'online_bank'
          ? 'بنك (CIH)'
          : req.proposedPaymentMethod === 'cash'
          ? 'كاش'
          : '',
        roundMAD(req.originalAmountMAD),
        req.proposedAmountMAD !== undefined ? roundMAD(req.proposedAmountMAD) : '',
        '',
        '',
        [
          req.originalNote ? `الأصل: ${req.originalNote}` : '',
          req.proposedNote ? `المقترح: ${req.proposedNote}` : '',
          req.proposedBarberName ? `التحويل إلى: ${req.proposedBarberName}` : '',
          req.reason ? `السبب: ${req.reason}` : '',
          req.reviewerNote ? `ملاحظة المراجع: ${req.reviewerNote}` : '',
        ]
          .filter(Boolean)
          .join(' | '),
        `${req.requestedByName || ''} (${req.requestedByRole || ''})`,
        req.reviewedBy || '',
        req.reviewedAt || req.createdAt || '',
      ]);
    });

  const wsArchivesRequests = buildWorksheet(
    XLSX,
    archiveRequestHeaders,
    archiveRequestRows,
    `لا توجد سجلات أرشيف أو عمليات أو طلبات تعديل للفترة المحددة (${scopeLabel}) / No archive or request logs for selected period`
  );

  // ---------------------------------------------------------------------------
  // Assemble Workbook & Trigger Download
  // ---------------------------------------------------------------------------
  onProgress?.(95, 'جاري إنشاء وتنزيل ملف Excel...');
  await yieldToUi();

  const wb = XLSX.utils.book_new();
  wb.Props = {
    Title: `Salon Boumlik Report (${scopeLabel})`,
    Author: 'Salon Boumlik — Hassan Ait Boumlik',
    Company: 'Salon Boumlik Taroudant',
    CreatedDate: new Date(),
  };

  XLSX.utils.book_append_sheet(wb, wsFinancial, 'Financial_Summary');
  XLSX.utils.book_append_sheet(wb, wsMonthlyAnnual, 'Monthly_Annual_Reports');
  XLSX.utils.book_append_sheet(wb, wsClients, 'Clients');
  XLSX.utils.book_append_sheet(wb, wsCompleted, 'Bookings_Completed');
  XLSX.utils.book_append_sheet(wb, wsPendingCancelled, 'Bookings_Pending_Cancelled');
  XLSX.utils.book_append_sheet(wb, wsArchivesRequests, 'Archives_Caisse_Requests');

  const todayYmd = getSalonBusinessDate();
  const filename = `salon-boumlik-report-${todayYmd}.xlsx`;

  XLSX.writeFile(wb, filename, { compression: true });
  onProgress?.(100, 'تم تصدير ملف Excel بنجاح ✓');

  return {
    filename,
    sheetCount: 6,
    financialRows: financialRows.length,
    monthlyAnnualRows: monthlyAnnualRows.length,
    clientRows: clientRows.length,
    completedBookingRows: completedRows.length,
    pendingCancelledBookingRows: pendingCancelledRows.length,
    archiveRequestRows: archiveRequestRows.length,
  };
}
