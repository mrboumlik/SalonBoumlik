import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ClipboardCheck,
  Copy,
  Info,
  ShieldCheck,
  Terminal,
} from 'lucide-react';
import {
  CaisseBarberSetting,
  CaisseCycleSettlement,
  CaisseDailySettlement,
  CaisseEntry,
  ClientCreditRecord,
  RosterMemberAccount,
} from '../types';
import {
  computeCaisseAccountingDiagnostics,
  getCaisseBarberMeta,
  getEffectiveEntryDate,
  isEntryDateClockMismatch,
  resolveCaisseBarberId,
} from '../utils/caisseStore';
import { getBarberIdentityTokens } from '../utils/barberIdentity';

interface CaisseAccountingDiagnosticCardProps {
  entries: CaisseEntry[];
  settingsMap: Record<string, CaisseBarberSetting>;
  settlementsMap: Record<string, CaisseDailySettlement>;
  cycles: CaisseCycleSettlement[];
  rosterMembers: RosterMemberAccount[];
  manualCredits: ClientCreditRecord[];
  referenceDate: string;
}

const fmtNum = (val: number): string => {
  const n = Number(val) || 0;
  return Number.isInteger(n) ? n.toLocaleString('en-US') : n.toFixed(2);
};

export const CaisseAccountingDiagnosticCard: React.FC<CaisseAccountingDiagnosticCardProps> = ({
  entries,
  settingsMap,
  settlementsMap,
  cycles,
  rosterMembers,
  manualCredits,
  referenceDate,
}) => {
  const [expanded, setExpanded] = useState(false);
  const [showSkewedPreview, setShowSkewedPreview] = useState(false);
  const [copied, setCopied] = useState(false);
  const [logged, setLogged] = useState(false);

  const report = useMemo(
    () =>
      computeCaisseAccountingDiagnostics({
        entries,
        settingsMap,
        settlementsMap,
        cycles,
        rosterMembers,
        manualCredits,
        referenceDate,
      }),
    [entries, settingsMap, settlementsMap, cycles, rosterMembers, manualCredits, referenceDate]
  );

  const skewedEntriesByBarber = useMemo(() => {
    const groups = new Map<
      string,
      {
        barberId: string;
        arName: string;
        netImpactMAD: number;
        items: Array<{
          id: string;
          rawDate: string;
          effectiveDate: string;
          type: CaisseEntry['type'];
          amountPaidMAD: number;
          note: string;
          hasServerTs: boolean;
        }>;
      }
    >();

    for (const entry of entries) {
      if (!isEntryDateClockMismatch(entry)) continue;
      const bId = resolveCaisseBarberId(entry.barberId, entry.barberName, rosterMembers) || entry.barberId || 'unknown';
      const meta = getCaisseBarberMeta(bId, rosterMembers);
      const effDate = getEffectiveEntryDate(entry, entry.date);
      const existing = groups.get(bId) || {
        barberId: bId,
        arName: meta.arName || entry.barberName || bId,
        netImpactMAD: 0,
        items: [],
      };
      const amt = Number(entry.amountPaidMAD) || 0;
      if (entry.type === 'income' || entry.type === 'credit_repayment' || entry.type === 'barber_balance_return') {
        existing.netImpactMAD += amt;
      } else if (entry.type === 'expense') {
        existing.netImpactMAD -= amt;
      }
      existing.items.push({
        id: entry.id,
        rawDate: entry.date || '—',
        effectiveDate: effDate || '—',
        type: entry.type,
        amountPaidMAD: amt,
        note: String(entry.note || '').trim(),
        hasServerTs: Boolean(entry.firestoreServerCreatedAt),
      });
      groups.set(bId, existing);
    }

    return Array.from(groups.values())
      .map((g) => ({
        ...g,
        items: g.items.sort((a, b) => b.effectiveDate.localeCompare(a.effectiveDate)),
      }))
      .sort((a, b) => b.items.length - a.items.length);
  }, [entries, rosterMembers]);

  const totalSkewedPreviewCount = useMemo(
    () => skewedEntriesByBarber.reduce((sum, g) => sum + g.items.length, 0),
    [skewedEntriesByBarber]
  );

  const statusBadgeClasses =
    report.status === 'diff'
      ? 'bg-rose-50 dark:bg-rose-500/15 border-rose-300 dark:border-rose-500/40 text-rose-700 dark:text-rose-300'
      : report.status === 'warn'
      ? 'bg-amber-50 dark:bg-amber-500/15 border-amber-300 dark:border-amber-500/40 text-amber-800 dark:text-amber-200'
      : report.hasAuditNotices
      ? 'bg-emerald-50 dark:bg-emerald-500/15 border-emerald-300 dark:border-emerald-500/40 text-emerald-700 dark:text-emerald-300'
      : 'bg-emerald-50 dark:bg-emerald-500/15 border-emerald-300 dark:border-emerald-500/40 text-emerald-700 dark:text-emerald-300';

  const statusLabel =
    report.status === 'diff'
      ? 'DIFF'
      : report.status === 'warn'
      ? 'WARN'
      : report.hasAuditNotices
      ? 'OK · INFO'
      : 'OK';

  const handleLogToConsole = () => {
    console.info('[CaisseAccountingDiagnostic] Read-only audit report:', report);
    setLogged(true);
    setTimeout(() => setLogged(false), 2000);
  };

  const handleCopyJson = async () => {
    try {
      await navigator.clipboard.writeText(JSON.stringify(report, null, 2));
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      console.info('[CaisseAccountingDiagnostic] Report JSON:', JSON.stringify(report, null, 2));
    }
  };

  return (
    <div className="rounded-2xl bg-white dark:bg-zinc-900/80 border border-zinc-200 dark:border-zinc-800 overflow-hidden text-xs">
      <button
        type="button"
        onClick={() => setExpanded((prev) => !prev)}
        className="w-full px-3 py-2 flex flex-wrap items-center justify-between gap-2 hover:bg-zinc-50 dark:hover:bg-zinc-800/60 transition-colors cursor-pointer"
      >
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-6 h-6 rounded-lg bg-zinc-100 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 flex items-center justify-center text-zinc-700 dark:text-zinc-200 shrink-0">
            <ShieldCheck className="w-3.5 h-3.5" />
          </div>
          <span className="font-black text-zinc-900 dark:text-white">
            فحص الحسابات · Vérif. calculs
          </span>
          <span className={`px-2 py-0.5 rounded-md border font-mono font-black text-[10px] ${statusBadgeClasses}`}>
            {statusLabel}
          </span>
          <span className="text-[11px] font-mono text-zinc-500 dark:text-zinc-400 hidden sm:inline">
            (قراءة فقط · {report.totalEntries} عملية)
          </span>
        </div>

        <div className="flex items-center gap-2 text-[11px] font-mono text-zinc-600 dark:text-zinc-300">
          {report.totalClockMismatchCount > 0 && (
            <span className="px-1.5 py-0.5 rounded bg-sky-50 dark:bg-sky-500/15 border border-sky-200 dark:border-sky-500/30 text-sky-800 dark:text-sky-200 font-bold">
              تاريخ جهاز:{report.totalClockMismatchCount}
            </span>
          )}
          <span dir="ltr" className="hidden md:inline tabular-nums">
            Cycle Raw: {fmtNum(report.totalRawNetOwedMAD)} | Disp: {fmtNum(report.totalDisplayedNetOwedMAD)} MAD
          </span>
          {expanded ? (
            <ChevronUp className="w-4 h-4 text-zinc-500" />
          ) : (
            <ChevronDown className="w-4 h-4 text-zinc-500" />
          )}
        </div>
      </button>

      {expanded && (
        <div className="border-t border-zinc-200 dark:border-zinc-800 p-3 space-y-3 bg-zinc-50/50 dark:bg-zinc-950/30">
          {/* Integrity & Informational Notices */}
          <div className="flex flex-wrap items-center gap-2 text-[11px]">
            <div
              className={`px-2.5 py-1 rounded-lg border flex items-center gap-1.5 font-bold ${
                report.ledgerMatch
                  ? 'bg-emerald-50 dark:bg-emerald-500/10 border-emerald-200 dark:border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
                  : 'bg-rose-50 dark:bg-rose-500/10 border-rose-200 dark:border-rose-500/30 text-rose-700 dark:text-rose-300'
              }`}
            >
              {report.ledgerMatch ? (
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
              ) : (
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              )}
              <span>
                {report.ledgerMatch
                  ? 'تطابق تام بين أرقام caisse_entries الخام والبطاقات المعروضة'
                  : 'يوجد فرق حسابي يتطلب مراجعة بين السجل الخام والبطاقات المعروضة'}
              </span>
            </div>

            <div
              className={`px-2.5 py-1 rounded-lg border flex items-center gap-1.5 font-bold ${
                report.monthlyPeriodExpensesMatch
                  ? 'bg-emerald-50 dark:bg-emerald-500/10 border-emerald-200 dark:border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
                  : 'bg-rose-50 dark:bg-rose-500/10 border-rose-200 dark:border-rose-500/30 text-rose-700 dark:text-rose-300'
              }`}
            >
              {report.monthlyPeriodExpensesMatch ? (
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
              ) : (
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              )}
              <span>
                مصاريف الفترات الشهرية ({report.currentMonth}): {fmtNum(report.monthlyPeriodExpensesSumMAD)} / {fmtNum(report.monthlyGrandTotalExpensesMAD)} MAD
              </span>
            </div>

            {report.totalClockMismatchCount > 0 && (
              <div className="px-2.5 py-1 rounded-lg border bg-sky-50 dark:bg-sky-500/10 border-sky-200 dark:border-sky-500/30 text-sky-800 dark:text-sky-200 font-bold flex items-center gap-1.5">
                <Info className="w-3.5 h-3.5 shrink-0" />
                <span>
                  {report.totalClockMismatchCount} عملية بتاريخ جهاز خاطئ (مثل 2009) — مُسترجَعة بالقراءة فقط حسب تاريخ الخادم
                </span>
              </div>
            )}

            {report.totalReversedOverrideCount > 0 && (
              <div className="px-2.5 py-1 rounded-lg border bg-sky-50 dark:bg-sky-500/10 border-sky-200 dark:border-sky-500/30 text-sky-800 dark:text-sky-200 font-bold flex items-center gap-1.5">
                <Info className="w-3.5 h-3.5 shrink-0" />
                <span>
                  {report.totalReversedOverrideCount} نسبة مخصصة بنطاق معكوس (تُقرأ بالترتيب الصحيح دون تعديل قاعدة البيانات)
                </span>
              </div>
            )}

            {report.totalUnassignedManualCreditsMAD > 0 && (
              <div className="px-2.5 py-1 rounded-lg border bg-zinc-100 dark:bg-zinc-800 border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-200 font-bold">
                كريدي يدوي بدون حلاق محدد (يُنسب لحسن): {fmtNum(report.totalUnassignedManualCreditsMAD)} MAD
              </div>
            )}

            {report.totalRoundingDriftMAD !== 0 && (
              <div className="px-2.5 py-1 rounded-lg border bg-zinc-100 dark:bg-zinc-800 border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-200 font-mono">
                فرق التقريب اليومي: {report.totalRoundingDriftMAD > 0 ? '+' : ''}
                {fmtNum(report.totalRoundingDriftMAD)} MAD
              </div>
            )}
          </div>

          {/* 1. Open Cycle Raw vs Displayed Table */}
          <div className="space-y-1">
            <div className="text-[11px] font-black text-zinc-800 dark:text-zinc-200">
              1) تطابق الدورة المفتوحة (مجموع caisse_entries الخام مقابل المعروض)
            </div>
            <div className="overflow-x-auto rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900">
              <table className="w-full text-[11px] font-mono tabular-nums border-collapse">
                <thead>
                  <tr className="bg-zinc-100 dark:bg-zinc-800/80 text-zinc-700 dark:text-zinc-200 border-b border-zinc-200 dark:border-zinc-700">
                    <th className="px-2 py-2 text-right font-black">الحلاق (%)</th>
                    <th className="px-2 py-2 text-center font-black">مفتوحة</th>
                    <th className="px-2 py-2 text-center font-black">مداخيل خام / معروضة</th>
                    <th className="px-2 py-2 text-center font-black">كاش / بنك</th>
                    <th className="px-2 py-2 text-center font-black">مصاريف خام / معروضة</th>
                    <th className="px-2 py-2 text-center font-black">صرف (Float)</th>
                    <th className="px-2 py-2 text-center font-black">تعديل / مرحّل</th>
                    <th className="px-2 py-2 text-center font-black">كريدي (الكل)</th>
                    <th className="px-2 py-2 text-center font-black">حصة خام / مُقرّبة</th>
                    <th className="px-2 py-2 text-center font-black">الصافي الخام</th>
                    <th className="px-2 py-2 text-center font-black">المعروض</th>
                    <th className="px-2 py-2 text-center font-black">الحالة</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-200/70 dark:divide-zinc-800">
                  {report.barbers.map((b) => {
                    const bTone = getBarberIdentityTokens(b.barberId, b.arName);
                    return (
                      <tr
                        key={b.barberId}
                        className={`hover:bg-zinc-50 dark:hover:bg-zinc-800/40 transition-colors ${bTone.borderLeftClass}`}
                      >
                        <td className="px-2 py-2 text-right font-sans font-bold text-zinc-900 dark:text-white whitespace-nowrap">
                          <div className="flex items-center gap-1.5">
                            <span className={`w-2 h-2 rounded-full shrink-0 ${bTone.dotClass}`} />
                            <span>
                              {b.arName}{' '}
                              <span className="font-mono text-[10px] text-zinc-500">
                                ({b.commissionPercent}%)
                              </span>
                            </span>
                          </div>
                          <div className="font-mono text-[10px] text-zinc-400">
                            {b.lastSettledDate ? `آخر تصفية: ${b.lastSettledDate}` : 'بلا تصفية سابقة'}
                          </div>
                        </td>
                        <td className="px-2 py-2 text-center">
                          {b.openEntryCount}
                          <span className="text-zinc-400">/{b.totalEntryCount}</span>
                        </td>
                        <td className="px-2 py-2 text-center whitespace-nowrap">
                          <span className="text-zinc-700 dark:text-zinc-200">{fmtNum(b.incomeMAD)}</span>
                          {' / '}
                          <span className="font-black text-emerald-700 dark:text-emerald-400">
                            {fmtNum(b.displayedIncomeMAD)}
                          </span>
                        </td>
                        <td className="px-2 py-2 text-center whitespace-nowrap">
                          <span className="text-emerald-700 dark:text-emerald-400">
                            {fmtNum(b.cashIncomeMAD)}
                          </span>
                          {' / '}
                          <span className="text-sky-700 dark:text-sky-400">
                            {fmtNum(b.onlineBankIncomeMAD)}
                          </span>
                          {b.creditRepaymentMAD > 0 && (
                            <div className="text-[10px] text-zinc-400">
                              سداد:{fmtNum(b.creditRepaymentMAD)}
                            </div>
                          )}
                        </td>
                        <td className="px-2 py-2 text-center whitespace-nowrap">
                          <div>
                            {fmtNum(b.netExpensesMAD)} /{' '}
                            <span className="font-black text-rose-600 dark:text-rose-400">
                              {fmtNum(b.displayedNetExpensesMAD)}
                            </span>
                          </div>
                          {b.balanceReturnMAD > 0 && (
                            <div className="text-[10px] text-zinc-400">
                              {fmtNum(b.grossExpensesMAD)}−{fmtNum(b.balanceReturnMAD)}
                            </div>
                          )}
                        </td>
                        <td className="px-2 py-2 text-center whitespace-nowrap">
                          <div className={b.hasNegativeFloat ? 'text-rose-600 font-bold' : ''}>
                            {fmtNum(b.floatNetMAD)}
                          </div>
                          {(b.floatInMAD > 0 || b.floatOutMAD > 0) && (
                            <div className="text-[10px] text-zinc-400">
                              +{fmtNum(b.floatInMAD)}/−{fmtNum(b.floatOutMAD)}
                            </div>
                          )}
                        </td>
                        <td className="px-2 py-2 text-center whitespace-nowrap">
                          {fmtNum(b.barberAdjustmentMAD)} / {fmtNum(b.carryForwardMAD)}
                        </td>
                        <td className="px-2 py-2 text-center whitespace-nowrap">
                          <div>{fmtNum(b.caisseOpenCreditsMAD + b.manualOpenCreditsMAD)}</div>
                          <div className="text-[10px] text-zinc-400">
                            C:{fmtNum(b.caisseOpenCreditsMAD)} M:{fmtNum(b.manualOpenCreditsMAD)}
                          </div>
                        </td>
                        <td className="px-2 py-2 text-center whitespace-nowrap">
                          <div>
                            {fmtNum(b.rawGrossShareMAD)} / {fmtNum(b.dayRoundedGrossShareMAD)}
                          </div>
                          {b.roundingDriftMAD !== 0 && (
                            <div className="text-[10px] text-sky-700 dark:text-sky-300">
                              Δ{b.roundingDriftMAD > 0 ? '+' : ''}
                              {fmtNum(b.roundingDriftMAD)}
                            </div>
                          )}
                        </td>
                        <td className="px-2 py-2 text-center font-bold text-zinc-700 dark:text-zinc-200">
                          {fmtNum(b.rawNetOwedMAD)}
                        </td>
                        <td className="px-2 py-2 text-center font-black text-zinc-900 dark:text-white">
                          {fmtNum(b.displayedNetOwedMAD)}
                        </td>
                        <td className="px-2 py-2 text-center">
                          <span
                            className={`px-1.5 py-0.5 rounded font-black text-[10px] border ${
                              b.status === 'diff'
                                ? 'bg-rose-50 dark:bg-rose-500/15 border-rose-300 dark:border-rose-500/40 text-rose-700 dark:text-rose-300'
                                : b.status === 'warn'
                                ? 'bg-amber-50 dark:bg-amber-500/15 border-amber-300 dark:border-amber-500/40 text-amber-800 dark:text-amber-200'
                                : 'bg-emerald-50 dark:bg-emerald-500/15 border-emerald-300 dark:border-emerald-500/40 text-emerald-700 dark:text-emerald-300'
                            }`}
                          >
                            {b.status === 'ok' && b.auditNotices.length > 0 ? 'OK*' : b.status.toUpperCase()}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* 2. Separate Scope Comparison (explains raw date vs server date vs annual) */}
          <div className="space-y-1">
            <div className="text-[11px] font-black text-zinc-800 dark:text-zinc-200">
              2) فصل النطاقات بدقة (الدورة المفتوحة ≠ الشهر بتاريخ الجهاز ≠ الإجمالي السنوي / الكلي)
            </div>
            <div className="overflow-x-auto rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900">
              <table className="w-full text-[11px] font-mono tabular-nums border-collapse">
                <thead>
                  <tr className="bg-zinc-100 dark:bg-zinc-800/80 text-zinc-700 dark:text-zinc-200 border-b border-zinc-200 dark:border-zinc-700">
                    <th className="px-2 py-2 text-right font-black">الحلاق</th>
                    <th className="px-2 py-2 text-center font-black">الدورة المفتوحة (دخل / مصاريف)</th>
                    <th className="px-2 py-2 text-center font-black">شهر {report.currentMonth} — تاريخ الخادم</th>
                    <th className="px-2 py-2 text-center font-black">شهر {report.currentMonth} — التاريخ الخام المخزن</th>
                    <th className="px-2 py-2 text-center font-black">كل التواريخ / السنوي (منفصل)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-200/70 dark:divide-zinc-800">
                  {report.barbers.map((b) => (
                    <tr key={`scope_${b.barberId}`} className="hover:bg-zinc-50 dark:hover:bg-zinc-800/40">
                      <td className="px-2 py-1.5 text-right font-sans font-bold text-zinc-900 dark:text-white whitespace-nowrap">
                        {b.arName}
                      </td>
                      <td className="px-2 py-1.5 text-center whitespace-nowrap">
                        <span className="text-emerald-700 dark:text-emerald-400 font-bold">
                          {fmtNum(b.incomeMAD)}
                        </span>
                        {' / '}
                        <span className="text-rose-600 dark:text-rose-400">{fmtNum(b.netExpensesMAD)}</span>
                        <span className="text-[10px] text-zinc-400 ms-1">({b.openEntryCount})</span>
                      </td>
                      <td className="px-2 py-1.5 text-center whitespace-nowrap">
                        <span className="text-emerald-700 dark:text-emerald-400 font-bold">
                          {fmtNum(b.monthSafeIncomeMAD)}
                        </span>
                        {' / '}
                        <span className="text-rose-600 dark:text-rose-400">{fmtNum(b.monthSafeExpensesMAD)}</span>
                        <span className="text-[10px] text-zinc-400 ms-1">({b.monthSafeEntryCount})</span>
                      </td>
                      <td className="px-2 py-1.5 text-center whitespace-nowrap">
                        <span className="text-zinc-700 dark:text-zinc-200 font-bold">
                          {fmtNum(b.monthRawIncomeMAD)}
                        </span>
                        {' / '}
                        <span className="text-rose-600 dark:text-rose-400">{fmtNum(b.monthRawExpensesMAD)}</span>
                        <span className="text-[10px] text-zinc-400 ms-1">({b.monthRawEntryCount})</span>
                        {b.monthSafeIncomeMAD !== b.monthRawIncomeMAD && (
                          <div className="text-[9.5px] text-sky-700 dark:text-sky-300 font-sans">
                            فرق ساعة الجهاز: +{fmtNum(b.monthSafeIncomeMAD - b.monthRawIncomeMAD)} MAD
                          </div>
                        )}
                      </td>
                      <td className="px-2 py-1.5 text-center whitespace-nowrap text-indigo-700 dark:text-indigo-300">
                        <span className="font-bold">{fmtNum(b.allTimeIncomeMAD)}</span>
                        {' / '}
                        <span>{fmtNum(b.allTimeExpensesMAD)}</span>
                        <span className="text-[10px] text-zinc-400 ms-1">({b.allTimeEntryCount})</span>
                      </td>
                    </tr>
                  ))}
                  <tr className="bg-zinc-100/80 dark:bg-zinc-800/60 font-black">
                    <td className="px-2 py-1.5 text-right font-sans text-zinc-900 dark:text-white">
                      المجموع
                    </td>
                    <td className="px-2 py-1.5 text-center whitespace-nowrap">
                      {fmtNum(report.totalOpenCycleIncomeMAD)} / {fmtNum(report.totalOpenCycleExpensesMAD)}
                    </td>
                    <td className="px-2 py-1.5 text-center whitespace-nowrap">
                      {fmtNum(report.totalMonthSafeIncomeMAD)} / {fmtNum(report.totalMonthSafeExpensesMAD)}
                    </td>
                    <td className="px-2 py-1.5 text-center whitespace-nowrap">
                      {fmtNum(report.totalMonthRawIncomeMAD)} / {fmtNum(report.totalMonthRawExpensesMAD)}
                    </td>
                    <td className="px-2 py-1.5 text-center whitespace-nowrap text-indigo-700 dark:text-indigo-300">
                      {fmtNum(report.totalAllTimeIncomeMAD)} / {fmtNum(report.totalAllTimeExpensesMAD)}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          {/* 3. Read-only Preview of Clock-Skewed Historical Entries (ZERO auto-migration) */}
          <div className="rounded-xl border border-sky-200/80 dark:border-sky-500/30 bg-sky-50/40 dark:bg-sky-950/20 overflow-hidden">
            <button
              type="button"
              onClick={() => setShowSkewedPreview((prev) => !prev)}
              className="w-full px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-right hover:bg-sky-100/60 dark:hover:bg-sky-900/30 transition-colors cursor-pointer"
            >
              <div className="flex items-center gap-1.5 text-[11px] font-black text-sky-900 dark:text-sky-200">
                <Info className="w-3.5 h-3.5 shrink-0" />
                <span>
                  3) معاينة السجلات بتاريخ جهاز غير متزامن (قراءة فقط — دون أي تعديل تلقائي)
                </span>
                <span className="px-1.5 py-0.5 rounded bg-white dark:bg-zinc-900 border border-sky-200 dark:border-sky-500/40 font-mono text-[10px]">
                  {totalSkewedPreviewCount}
                </span>
              </div>
              {showSkewedPreview ? (
                <ChevronUp className="w-3.5 h-3.5 text-sky-700 dark:text-sky-300" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5 text-sky-700 dark:text-sky-300" />
              )}
            </button>

            {showSkewedPreview && (
              <div className="border-t border-sky-200/80 dark:border-sky-500/30 p-2.5 space-y-2.5 bg-white dark:bg-zinc-900/90">
                <div className="text-[10.5px] text-zinc-600 dark:text-zinc-300 leading-relaxed">
                  <strong>لا يتم تشغيل أي ترحيل أو تعديل تلقائي:</strong> جميع السجلات التاريخية تبقى محفوظة كما هي في Firestore (صفر حذف وصفر تعديل). تُعرض هنا فقط للمعاينة اليدوية، ويُعتمد تاريخ الخادم (<code className="font-mono">firestoreServerCreatedAt</code>) في الحسابات والعرض والتصدير فقط.
                </div>

                {skewedEntriesByBarber.length === 0 ? (
                  <div className="text-[11px] text-emerald-700 dark:text-emerald-400 font-bold py-2 text-center">
                    لا توجد سجلات بتاريخ جهاز غير متزامن حالياً.
                  </div>
                ) : (
                  <div className="space-y-2 max-h-80 overflow-y-auto pe-1">
                    {skewedEntriesByBarber.map((group) => {
                      const gTone = getBarberIdentityTokens(group.barberId, group.arName);
                      return (
                        <div
                          key={`skew_${group.barberId}`}
                          className={`rounded-lg border border-zinc-200 dark:border-zinc-800 overflow-hidden ${gTone.borderLeftClass}`}
                        >
                          <div className="px-2.5 py-1.5 bg-zinc-50 dark:bg-zinc-800/60 flex flex-wrap items-center justify-between gap-2 text-[10.5px] font-bold">
                            <span className="flex items-center gap-1.5 text-zinc-900 dark:text-white">
                              <span className={`w-2 h-2 rounded-full ${gTone.dotClass}`} />
                              <span>{group.arName}</span>
                              <span className="font-mono text-zinc-500">({group.items.length} سجل)</span>
                            </span>
                            <span
                              dir="ltr"
                              className={`font-mono ${
                                group.netImpactMAD < 0
                                  ? 'text-rose-700 dark:text-rose-400'
                                  : 'text-emerald-700 dark:text-emerald-400'
                              }`}
                            >
                              Net Impact: {group.netImpactMAD > 0 ? '+' : ''}
                              {fmtNum(group.netImpactMAD)} MAD
                            </span>
                          </div>
                          <div className="overflow-x-auto">
                            <table className="w-full text-[10px] font-mono tabular-nums border-collapse">
                              <thead>
                                <tr className="bg-zinc-100/70 dark:bg-zinc-900 text-zinc-500 border-b border-zinc-200/70 dark:border-zinc-800">
                                  <th className="px-2 py-1 text-right">ID</th>
                                  <th className="px-2 py-1 text-center">خام ← فعلي (خادم)</th>
                                  <th className="px-2 py-1 text-center">النوع</th>
                                  <th className="px-2 py-1 text-center">المبلغ</th>
                                  <th className="px-2 py-1 text-right font-sans">ملاحظة</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/70">
                                {group.items.map((item) => (
                                  <tr key={item.id} className="hover:bg-zinc-50 dark:hover:bg-zinc-800/40">
                                    <td className="px-2 py-1 text-zinc-500 whitespace-nowrap max-w-[130px] truncate" title={item.id}>
                                      {item.id}
                                    </td>
                                    <td className="px-2 py-1 text-center whitespace-nowrap" dir="ltr">
                                      <span className="text-amber-700 dark:text-amber-300 line-through">
                                        {item.rawDate}
                                      </span>
                                      <span className="mx-1 text-zinc-400">→</span>
                                      <span className="font-bold text-sky-700 dark:text-sky-300">
                                        {item.effectiveDate}
                                      </span>
                                      {!item.hasServerTs && (
                                        <span className="ms-1 text-[9px] text-amber-600" title="بدون طابع خادم">
                                          (legacy)
                                        </span>
                                      )}
                                    </td>
                                    <td className="px-2 py-1 text-center whitespace-nowrap text-zinc-600 dark:text-zinc-300">
                                      {item.type}
                                    </td>
                                    <td className="px-2 py-1 text-center whitespace-nowrap font-bold">
                                      {fmtNum(item.amountPaidMAD)}
                                    </td>
                                    <td className="px-2 py-1 text-right font-sans text-zinc-600 dark:text-zinc-300 max-w-[180px] truncate" title={item.note}>
                                      {item.note || '—'}
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
            <span className="text-zinc-500 dark:text-zinc-400">
              قراءة فقط — لا يغيّر ولا يحذف أي سجل في Firestore. الرمز <strong className="font-mono">OK*</strong> يعني أن الأرقام مطابقة 100% مع وجود ملاحظة معلوماتية (تاريخ جهاز قديم أو فرق تقريب يومي).
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleLogToConsole}
                className="px-2.5 py-1 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-800 dark:text-zinc-200 font-bold flex items-center gap-1 cursor-pointer"
              >
                <Terminal className="w-3.5 h-3.5" />
                <span>{logged ? 'تمت الطباعة ✓' : 'طباعة console.info'}</span>
              </button>
              <button
                type="button"
                onClick={handleCopyJson}
                className="px-2.5 py-1 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-800 dark:text-zinc-200 font-bold flex items-center gap-1 cursor-pointer"
              >
                {copied ? (
                  <>
                    <ClipboardCheck className="w-3.5 h-3.5 text-emerald-600" />
                    <span>تم النسخ ✓</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>نسخ JSON</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
