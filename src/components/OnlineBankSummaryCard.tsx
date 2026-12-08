import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Landmark,
} from 'lucide-react';
import {
  CaisseBarberId,
  CaisseCycleSettlement,
  CaisseDailySettlement,
  CaisseEntry,
  ClientCreditRecord,
  RosterMemberAccount,
} from '../types';
import {
  getBarberLastDailyCloseInfo,
  getCaisseBarberMeta,
  isEntrySettledByCycles,
  matchesCaisseBarber,
  resolveCaisseBarberId,
} from '../utils/caisseStore';
import { getBarberIdentityTokens } from '../utils/barberIdentity';
import { useLanguage } from '../context/LanguageContext';
import { pickLang } from '../utils/i18n';
import {
  asDateString,
  asIsoString,
  asStr,
  safeCompareDesc,
  safeFormatTime,
} from '../utils/safeCoerce';

interface OnlineBankFeedItem {
  id: string;
  barberId: CaisseBarberId;
  barberArName: string;
  amountMAD: number;
  sourceKind: 'direct_income' | 'booking_deposit' | 'caisse_credit_repay' | 'manual_credit_repay';
  clientLabel: string;
  noteLabel: string;
  dateStr: string;
  isoStr: string;
  isOpenDaily: boolean;
  isOpenCycle: boolean;
}

interface OnlineBankSummaryCardProps {
  entries: CaisseEntry[];
  manualCredits: ClientCreditRecord[];
  cycles: CaisseCycleSettlement[];
  settlementsMap: Record<string, CaisseDailySettlement>;
  rosterMembers: RosterMemberAccount[];
  businessTodayStr: string;
  formatMAD: (val: number | string | undefined | null, boxKey?: string) => string;
  renderBoxEyeButton?: (boxKey: string, compact?: boolean) => React.ReactNode;
  onSelectBarber?: (barberId: CaisseBarberId) => void;
}

export const OnlineBankSummaryCard: React.FC<OnlineBankSummaryCardProps> = ({
  entries,
  manualCredits,
  cycles,
  settlementsMap,
  rosterMembers,
  businessTodayStr,
  formatMAD,
  renderBoxEyeButton,
  onSelectBarber,
}) => {
  const { lang } = useLanguage();
  const [scopeTab, setScopeTab] = useState<'open_daily' | 'open_cycle'>('open_daily');
  const [expanded, setExpanded] = useState<boolean>(true);
  const [showAllRows, setShowAllRows] = useState<boolean>(false);

  const { allOnlineItems, openDailyItems, openCycleItems } = useMemo(() => {
    const items: OnlineBankFeedItem[] = [];

    for (const entry of entries) {
      if (entry.paymentMethod !== 'online_bank') continue;
      if (entry.type !== 'income' && entry.type !== 'credit_repayment') continue;
      const amount = Math.max(0, Math.round(Number(entry.amountPaidMAD) || 0));
      if (amount <= 0) continue;

      const resolvedBarberId = resolveCaisseBarberId(
        entry.barberId,
        entry.barberName,
        rosterMembers
      );
      const barberMeta = getCaisseBarberMeta(resolvedBarberId, rosterMembers);
      const barberCycles = cycles.filter((c) =>
        matchesCaisseBarber(c.barberId, c.barberName, barberMeta.id, rosterMembers)
      );
      const lastClose = getBarberLastDailyCloseInfo(
        barberMeta.id,
        settlementsMap,
        rosterMembers
      );

      const inOpenCycle = !isEntrySettledByCycles(entry, barberCycles);
      let inOpenDaily = false;
      if (lastClose.closedIso) {
        if (entry.createdAt) {
          inOpenDaily = entry.createdAt > lastClose.closedIso;
        } else {
          inOpenDaily = lastClose.closedDate ? entry.date > lastClose.closedDate : true;
        }
      } else {
        inOpenDaily = inOpenCycle;
      }

      const rawNote = asStr(entry.note).trim();
      const ticketLabel = asStr(entry.sourceTicketNumber).trim();
      const isBooking =
        Boolean(entry.sourceBookingId) ||
        Boolean(ticketLabel) ||
        /موعد|رونديفو|rdv|booking/i.test(rawNote);
      const sourceKind: OnlineBankFeedItem['sourceKind'] =
        entry.type === 'credit_repayment'
          ? 'caisse_credit_repay'
          : isBooking
          ? 'booking_deposit'
          : 'direct_income';

      const combinedNote =
        ticketLabel && !rawNote.includes(ticketLabel)
          ? `${ticketLabel}${rawNote ? ` · ${rawNote}` : ''}`
          : rawNote;

      items.push({
        id: `entry_${entry.id}`,
        barberId: barberMeta.id,
        barberArName: barberMeta.arName,
        amountMAD: amount,
        sourceKind,
        clientLabel: asStr(entry.clientName).trim(),
        noteLabel: combinedNote,
        dateStr: asDateString(entry.date, businessTodayStr),
        isoStr:
          asIsoString(entry.createdAt) ||
          asIsoString(entry.updatedAt) ||
          `${asDateString(entry.date, businessTodayStr)}T00:00:00.000Z`,
        isOpenDaily: inOpenDaily,
        isOpenCycle: inOpenCycle,
      });
    }

    for (const mc of manualCredits) {
      const onlinePaid = Math.max(0, Math.round(Number(mc.onlineBankPaidMAD) || 0));
      if (onlinePaid <= 0 && mc.lastPaymentMethod !== 'online_bank') continue;
      const inferredPaid = Math.max(
        0,
        Math.round((Number(mc.originalAmountMAD) || 0) - (Number(mc.amountOwedMAD) || 0))
      );
      const effectiveOnline = onlinePaid > 0 ? onlinePaid : inferredPaid;
      if (effectiveOnline <= 0) continue;

      const resolvedBarberId = resolveCaisseBarberId(
        mc.barberId || '',
        mc.barberName,
        rosterMembers
      );
      const barberMeta = getCaisseBarberMeta(resolvedBarberId, rosterMembers);
      const paidIso =
        asIsoString(mc.lastPaidAt) ||
        asIsoString(mc.updatedAt) ||
        asIsoString(mc.createdAt);
      const paidDateStr =
        (paidIso ? paidIso.slice(0, 10) : '') ||
        asDateString(mc.creditDate, businessTodayStr);
      const lastClose = getBarberLastDailyCloseInfo(
        barberMeta.id,
        settlementsMap,
        rosterMembers
      );

      let inOpenDaily = false;
      if (lastClose.closedIso && paidIso) {
        inOpenDaily = paidIso > lastClose.closedIso;
      } else {
        inOpenDaily = paidDateStr === businessTodayStr;
      }

      items.push({
        id: `manual_${mc.id}`,
        barberId: barberMeta.id,
        barberArName: barberMeta.arName,
        amountMAD: effectiveOnline,
        sourceKind: 'manual_credit_repay',
        clientLabel: asStr(mc.clientName).trim(),
        noteLabel: asStr(mc.note).trim() || asStr(mc.lastPaidBy).trim(),
        dateStr: paidDateStr,
        isoStr: paidIso || `${paidDateStr}T00:00:00.000Z`,
        isOpenDaily: inOpenDaily,
        isOpenCycle: true,
      });
    }

    items.sort((a, b) => safeCompareDesc(a.isoStr, b.isoStr));

    return {
      allOnlineItems: items,
      openDailyItems: items.filter((i) => i.isOpenDaily),
      openCycleItems: items.filter((i) => i.isOpenCycle),
    };
  }, [entries, manualCredits, cycles, settlementsMap, rosterMembers, businessTodayStr]);

  const openDailyTotalMAD = useMemo(
    () => openDailyItems.reduce((sum, item) => sum + item.amountMAD, 0),
    [openDailyItems]
  );

  const openCycleTotalMAD = useMemo(
    () => openCycleItems.reduce((sum, item) => sum + item.amountMAD, 0),
    [openCycleItems]
  );

  const activeItems = scopeTab === 'open_daily' ? openDailyItems : openCycleItems;
  const activeTotalMAD = scopeTab === 'open_daily' ? openDailyTotalMAD : openCycleTotalMAD;

  const byBarberBreakdown = useMemo(() => {
    const map = new Map<
      CaisseBarberId,
      { barberId: CaisseBarberId; arName: string; amountMAD: number; count: number }
    >();
    for (const item of activeItems) {
      const prev = map.get(item.barberId);
      if (prev) {
        prev.amountMAD += item.amountMAD;
        prev.count += 1;
      } else {
        map.set(item.barberId, {
          barberId: item.barberId,
          arName: item.barberArName,
          amountMAD: item.amountMAD,
          count: 1,
        });
      }
    }
    return Array.from(map.values()).sort((a, b) => b.amountMAD - a.amountMAD);
  }, [activeItems]);

  const getSourceLabel = (sourceKind: OnlineBankFeedItem['sourceKind']): string => {
    switch (sourceKind) {
      case 'booking_deposit':
        return pickLang(lang, {
          ar: 'خلاص / تسبيق موعد',
          fr: 'Règlement RDV',
          amz: 'ⴰⵙⴼⵔⵓ ⵏ ⵓⵎⵙⴰⵙⴰ',
          en: 'Booking payment',
          es: 'Pago de cita',
        });
      case 'caisse_credit_repay':
        return pickLang(lang, {
          ar: 'خلاص كريدي لاكيس',
          fr: 'Remb. crédit caisse',
          amz: 'ⴰⵙⴼⵔⵓ ⵏ ⵓⴽⵔⵉⴷⵉ',
          en: 'Caisse credit paid',
          es: 'Pago crédito caja',
        });
      case 'manual_credit_repay':
        return pickLang(lang, {
          ar: 'خلاص سجل الكريدي',
          fr: 'Remb. registre crédit',
          amz: 'ⴰⵙⴼⵔⵓ ⵏ ⵓⵣⵎⵎⵉⵎ',
          en: 'Credit registry paid',
          es: 'Pago registro crédito',
        });
      case 'direct_income':
      default:
        return pickLang(lang, {
          ar: 'مدخول مباشر',
          fr: 'Encaissement direct',
          amz: 'ⴰⴽⵛⵓⵎ ⵓⵙⵔⵉⴷ',
          en: 'Direct income',
          es: 'Ingreso directo',
        });
    }
  };

  const displayedRows = showAllRows ? activeItems : activeItems.slice(0, 6);
  const hasAnyActivity = openDailyTotalMAD > 0 || openCycleTotalMAD > 0 || allOnlineItems.length > 0;

  return (
    <div
      className={`rounded-2xl border shadow-sm overflow-hidden transition-colors ${
        openDailyTotalMAD > 0
          ? 'bg-sky-50/80 dark:bg-[#101C2C] border-sky-300 dark:border-sky-500/45'
          : 'bg-white dark:bg-[#141720] border-stone-200 dark:border-zinc-800'
      }`}
    >
      {/* Header Row */}
      <div className="p-2.5 sm:px-4 sm:py-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
          <div
            className={`w-8 h-8 sm:w-9 sm:h-9 rounded-xl border flex items-center justify-center shrink-0 ${
              openDailyTotalMAD > 0
                ? 'bg-sky-600 text-white border-sky-700'
                : 'bg-sky-50 dark:bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-200 dark:border-sky-500/35'
            }`}
          >
            <Landmark className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 flex-wrap">
              <h4 className="text-xs sm:text-sm font-black text-zinc-900 dark:text-white leading-tight">
                {pickLang(lang, {
                  ar: 'تحويلات أونلاين / الكونط البنكي لحسن',
                  fr: 'Virements en ligne / Compte bancaire Hassan',
                  amz: 'ⴰⵙⵉⵡⴹ ⴰⵏⵍⴰⵢⵏ / ⴰⵎⵉⴹⴰⵏ ⵏ ⵃⴰⵙⴰⵏ',
                  en: "Online / Hassan's Bank Account",
                  es: 'Pagos Online / Cuenta Bancaria Hassan',
                })}
              </h4>
              {openDailyTotalMAD > 0 && (
                <span className="px-1.5 py-0.5 rounded-md bg-emerald-600 text-white text-[10px] font-black inline-flex items-center gap-1 shrink-0">
                  <CheckCircle2 className="w-3 h-3" />
                  <span>
                    {pickLang(lang, {
                      ar: 'وصل للكونط البنكي لحسن ✓',
                      fr: 'Reçu sur le compte ✓',
                      amz: 'ⵢⵓⵡⴹ ⵙ ⵓⵎⵉⴹⴰⵏ ✓',
                      en: 'Arrived in bank ✓',
                      es: 'Llegó al banco ✓',
                    })}
                  </span>
                </span>
              )}
            </div>
            <p className="text-[10px] sm:text-[11px] text-zinc-600 dark:text-zinc-400 leading-tight mt-0.5">
              {pickLang(lang, {
                ar: 'كتحسب للحلاق فـ حصته ونسبته، ومستثناة من المجر (لاكيس) لأنها دخلات مباشرة للبنك.',
                fr: 'Comptabilisé dans la part du coiffeur, exclu de la caisse physique.',
                amz: 'ⵉⵜⵜⵓⵙⵉⴹⵏ ⵉ ⵓⵃⵍⵍⴰⵇ, ⵓⵔ ⵉⵍⵍⵉ ⴳ ⵜⵙⵏⴷⵓⵇⵜ.',
                en: 'Credited to the recording barber and excluded from the physical cash drawer.',
                es: 'Acreditado al barbero y excluido de la caja física.',
              })}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <div className="px-2.5 py-1 rounded-xl bg-white dark:bg-zinc-900 border border-sky-200 dark:border-sky-500/35 flex items-center gap-1.5">
            <span className="text-[10px] font-bold text-sky-800 dark:text-sky-300">
              {scopeTab === 'open_daily'
                ? pickLang(lang, {
                    ar: 'اليوم المفتوح:',
                    fr: 'Jour ouvert :',
                    amz: 'ⴰⵙⵙ :',
                    en: 'Open daily:',
                    es: 'Hoy:',
                  })
                : pickLang(lang, {
                    ar: 'الدورة:',
                    fr: 'Cycle :',
                    amz: 'ⵜⴰⵙⵓⵜⵍⵜ :',
                    en: 'Cycle:',
                    es: 'Ciclo:',
                  })}
            </span>
            <strong
              dir="ltr"
              className="text-xs sm:text-sm font-mono font-black text-sky-900 dark:text-sky-200 tabular-nums"
            >
              {formatMAD(activeTotalMAD, 'online_bank_card')}
            </strong>
            {renderBoxEyeButton?.('online_bank_card', true)}
          </div>

          {hasAnyActivity && (
            <button
              type="button"
              onClick={() => setExpanded((prev) => !prev)}
              className="p-1.5 rounded-lg bg-white/80 dark:bg-zinc-900 border border-stone-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-white cursor-pointer"
              aria-label={expanded ? 'طي التفاصيل' : 'عرض التفاصيل'}
            >
              {expanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </button>
          )}
        </div>
      </div>

      {/* Body (auto-visible when there are online transactions & expanded) */}
      {expanded && (hasAnyActivity || openDailyTotalMAD > 0) && (
        <div className="px-2.5 pb-2.5 sm:px-4 sm:pb-3.5 pt-2 border-t border-sky-200/70 dark:border-sky-500/25 space-y-2">
          {/* Scope Switcher + Cycle Quick Numbers */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex items-center gap-1 p-0.5 rounded-xl bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-700">
              <button
                type="button"
                onClick={() => {
                  setScopeTab('open_daily');
                  setShowAllRows(false);
                }}
                className={`px-2.5 py-1 rounded-lg text-[10.5px] sm:text-[11px] font-black cursor-pointer transition-colors ${
                  scopeTab === 'open_daily'
                    ? 'bg-sky-600 text-white'
                    : 'text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-white'
                }`}
              >
                {pickLang(lang, {
                  ar: `الدورة اليومية (${openDailyItems.length})`,
                  fr: `Jour ouvert (${openDailyItems.length})`,
                  amz: `ⴰⵙⵙ (${openDailyItems.length})`,
                  en: `Open daily (${openDailyItems.length})`,
                  es: `Día abierto (${openDailyItems.length})`,
                })}
              </button>
              <button
                type="button"
                onClick={() => {
                  setScopeTab('open_cycle');
                  setShowAllRows(false);
                }}
                className={`px-2.5 py-1 rounded-lg text-[10.5px] sm:text-[11px] font-black cursor-pointer transition-colors ${
                  scopeTab === 'open_cycle'
                    ? 'bg-sky-600 text-white'
                    : 'text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-white'
                }`}
              >
                {pickLang(lang, {
                  ar: `الدورة الشهرية (${openCycleItems.length})`,
                  fr: `Cycle ouvert (${openCycleItems.length})`,
                  amz: `ⵜⴰⵙⵓⵜⵍⵜ (${openCycleItems.length})`,
                  en: `Open cycle (${openCycleItems.length})`,
                  es: `Ciclo abierto (${openCycleItems.length})`,
                })}
              </button>
            </div>

            <div className="text-[10.5px] font-bold text-zinc-600 dark:text-zinc-300 flex items-center gap-2">
              <span>
                {pickLang(lang, {
                  ar: 'إجمالي الدورة الشهرية المفتوحة:',
                  fr: 'Total cycle ouvert :',
                  amz: 'ⴰⵖⵔⵓⴷ ⵏ ⵜⵙⵓⵜⵍⵜ :',
                  en: 'Open cycle total:',
                  es: 'Total ciclo abierto:',
                })}{' '}
                <strong dir="ltr" className="font-mono font-black text-sky-800 dark:text-sky-300">
                  {formatMAD(openCycleTotalMAD, 'online_bank_card')}
                </strong>
              </span>
            </div>
          </div>

          {/* Per-Barber Calm Identity Chips */}
          {byBarberBreakdown.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              {byBarberBreakdown.map((bRow) => {
                const tone = getBarberIdentityTokens(bRow.barberId, bRow.arName);
                return (
                  <button
                    key={bRow.barberId}
                    type="button"
                    onClick={() => onSelectBarber?.(bRow.barberId)}
                    className={`px-2 py-1 rounded-lg border text-[10.5px] font-black inline-flex items-center gap-1.5 transition-all ${
                      onSelectBarber ? 'cursor-pointer hover:brightness-95' : ''
                    } ${tone.badgeClass}`}
                  >
                    <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${tone.dotClass}`} />
                    <span>{bRow.arName}:</span>
                    <span dir="ltr" className="font-mono font-black tabular-nums">
                      {formatMAD(bRow.amountMAD, 'online_bank_card')}
                    </span>
                    <span className="opacity-70 text-[10px]">({bRow.count})</span>
                  </button>
                );
              })}
            </div>
          )}

          {/* Live Itemized Feed */}
          {displayedRows.length === 0 ? (
            <div className="px-3 py-2 rounded-xl bg-white/80 dark:bg-zinc-900/70 border border-stone-200 dark:border-zinc-800 text-[11px] text-zinc-500 dark:text-zinc-400 font-bold">
              {pickLang(lang, {
                ar: 'لا توجد تحويلات أونلاين مسجلة في هذا النطاق حالياً.',
                fr: 'Aucun virement en ligne enregistré dans cette période.',
                amz: 'ⵓⵔ ⵍⵍⵉⵏ ⵉⵙⵉⵡⴹⵏ ⴰⵏⵍⴰⵢⵏ ⴷⴰ.',
                en: 'No online bank transactions recorded in this view yet.',
                es: 'No hay pagos online registrados en esta vista.',
              })}
            </div>
          ) : (
            <div className="space-y-1.5">
              {displayedRows.map((item) => {
                const bTone = getBarberIdentityTokens(item.barberId, item.barberArName);
                const timePart = safeFormatTime(item.isoStr);
                return (
                  <div
                    key={item.id}
                    className="p-2 sm:px-3 sm:py-2 rounded-xl bg-white dark:bg-zinc-900/90 border border-sky-200/80 dark:border-sky-500/25 flex flex-wrap items-center justify-between gap-2 text-xs"
                  >
                    <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                      <span
                        className={`px-1.5 py-0.5 rounded-md border text-[10px] font-black inline-flex items-center gap-1 shrink-0 ${bTone.badgeClass}`}
                      >
                        <span className={`w-1.5 h-1.5 rounded-full ${bTone.dotClass}`} />
                        <span>{item.barberArName}</span>
                      </span>

                      <span className="px-1.5 py-0.5 rounded-md bg-sky-50 dark:bg-sky-500/15 text-sky-800 dark:text-sky-200 border border-sky-200 dark:border-sky-500/30 text-[10px] font-black shrink-0">
                        {getSourceLabel(item.sourceKind)}
                      </span>

                      {(item.clientLabel || item.noteLabel) && (
                        <span className="text-[11px] text-zinc-700 dark:text-zinc-300 font-bold truncate max-w-[240px]">
                          {item.clientLabel}
                          {item.clientLabel && item.noteLabel ? ' · ' : ''}
                          {item.noteLabel}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-[10px] font-mono text-zinc-500 dark:text-zinc-400">
                        {item.dateStr}
                        {timePart ? ` · ${timePart}` : ''}
                      </span>

                      <span
                        dir="ltr"
                        className="px-2 py-0.5 rounded-lg bg-sky-100 dark:bg-sky-500/20 text-sky-900 dark:text-sky-200 border border-sky-300 dark:border-sky-500/40 font-mono font-black tabular-nums text-[11px]"
                      >
                        +{formatMAD(item.amountMAD, 'online_bank_card')}
                      </span>

                      <span className="hidden sm:inline-flex items-center gap-0.5 text-[10px] font-black text-emerald-700 dark:text-emerald-300">
                        <CheckCircle2 className="w-3 h-3" />
                        <span>للكونط ✓</span>
                      </span>
                    </div>
                  </div>
                );
              })}

              {activeItems.length > 6 && (
                <button
                  type="button"
                  onClick={() => setShowAllRows((prev) => !prev)}
                  className="w-full py-1.5 rounded-lg bg-white/80 dark:bg-zinc-900 border border-sky-200 dark:border-sky-500/30 text-[11px] font-black text-sky-800 dark:text-sky-300 hover:bg-sky-100/70 dark:hover:bg-sky-950/40 cursor-pointer"
                >
                  {showAllRows
                    ? pickLang(lang, {
                        ar: 'عرض أقل',
                        fr: 'Voir moins',
                        amz: 'ⵙⴽⵏ ⴷⵔⵓⵙ',
                        en: 'Show fewer',
                        es: 'Ver menos',
                      })
                    : pickLang(lang, {
                        ar: `عرض كل التحويلات (${activeItems.length})`,
                        fr: `Voir tout (${activeItems.length})`,
                        amz: `ⵙⴽⵏ ⴰⴽⴽⵯ (${activeItems.length})`,
                        en: `Show all (${activeItems.length})`,
                        es: `Ver todo (${activeItems.length})`,
                      })}
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
