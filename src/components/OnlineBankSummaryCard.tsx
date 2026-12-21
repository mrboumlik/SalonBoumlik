import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  ExternalLink,
  Landmark,
  Search,
  UserCheck,
  X,
} from 'lucide-react';
import {
  CaisseBarberId,
  CaisseCycleSettlement,
  CaisseDailySettlement,
  CaisseEntry,
  ClientCreditRecord,
  RosterMemberAccount,
  StaffRole,
} from '../types';
import {
  getAuthoritativeCaisseEntryDate,
  getAuthoritativeCaisseEntryIso,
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
} from '../utils/safeCoerce';
import {
  getMoroccoCalendarDateFromIso,
} from '../utils/trustedTime';
import { formatDateDMY, formatTimeHM, useTimeFormatMode } from '../utils/dateFormat';
import { ModalPortal } from './ModalPortal';

interface OnlineBankFeedItem {
  id: string;
  barberId: CaisseBarberId;
  barberArName: string;
  recordedByName: string;
  recordedByRole: StaffRole;
  amountMAD: number;
  sourceKind:
    | 'direct_income'
    | 'booking_deposit'
    | 'caisse_credit_repay'
    | 'manual_credit_repay';
  clientLabel: string;
  noteLabel: string;
  dateStr: string;
  isoStr: string;
  isServerConfirmed: boolean;
  isServerPending: boolean;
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
  useTimeFormatMode();
  const [modalOpen, setModalOpen] = useState<boolean>(false);
  const [scopeTab, setScopeTab] = useState<'open_daily' | 'open_cycle' | 'all_time'>(
    'open_daily'
  );
  const [barberFilter, setBarberFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');

  useEffect(() => {
    if (!modalOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setModalOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [modalOpen]);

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

      const authIso =
        getAuthoritativeCaisseEntryIso(entry) ||
        `${asDateString(entry.date, businessTodayStr)}T00:00:00.000Z`;
      const authDate = getAuthoritativeCaisseEntryDate(entry, businessTodayStr);

      const inOpenCycle = !isEntrySettledByCycles(entry, barberCycles);
      let inOpenDaily = false;
      if (lastClose.closedIso) {
        if (authIso) {
          inOpenDaily = authIso > lastClose.closedIso;
        } else {
          inOpenDaily = lastClose.closedDate ? authDate > lastClose.closedDate : true;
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

      const recordedByName = asStr(entry.createdByName).trim() || barberMeta.arName;
      const recordedByRole: StaffRole =
        entry.createdByRole === 'master' ||
        entry.createdByRole === 'caisse' ||
        entry.createdByRole === 'barber'
          ? entry.createdByRole
          : 'barber';

      items.push({
        id: `entry_${entry.id}`,
        barberId: barberMeta.id,
        barberArName: barberMeta.arName,
        recordedByName,
        recordedByRole,
        amountMAD: amount,
        sourceKind,
        clientLabel: asStr(entry.clientName).trim(),
        noteLabel: combinedNote,
        dateStr: authDate,
        isoStr: authIso,
        isServerConfirmed:
          Boolean(asIsoString(entry.firestoreServerCreatedAt)) &&
          !entry.serverTimestampPending,
        isServerPending: Boolean(entry.serverTimestampPending),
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
        asIsoString(mc.firestoreServerPaidAt) ||
        asIsoString(mc.lastPaidAt) ||
        asIsoString(mc.updatedAt) ||
        asIsoString(mc.createdAt);
      const paidDateStr =
        getMoroccoCalendarDateFromIso(paidIso, '') ||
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

      const recordedByName =
        asStr(mc.lastPaidBy).trim() ||
        asStr(mc.createdBy).trim() ||
        barberMeta.arName;

      items.push({
        id: `manual_${mc.id}`,
        barberId: barberMeta.id,
        barberArName: barberMeta.arName,
        recordedByName,
        recordedByRole: 'master',
        amountMAD: effectiveOnline,
        sourceKind: 'manual_credit_repay',
        clientLabel: asStr(mc.clientName).trim(),
        noteLabel: asStr(mc.note).trim(),
        dateStr: paidDateStr,
        isoStr: paidIso || `${paidDateStr}T00:00:00.000Z`,
        isServerConfirmed:
          Boolean(asIsoString(mc.firestoreServerPaidAt)) &&
          !mc.serverTimestampPending,
        isServerPending: Boolean(mc.serverTimestampPending),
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

  const allTimeTotalMAD = useMemo(
    () => allOnlineItems.reduce((sum, item) => sum + item.amountMAD, 0),
    [allOnlineItems]
  );

  const scopeItems = useMemo(() => {
    if (scopeTab === 'open_daily') return openDailyItems;
    if (scopeTab === 'open_cycle') return openCycleItems;
    return allOnlineItems;
  }, [scopeTab, openDailyItems, openCycleItems, allOnlineItems]);

  const scopeTotalMAD =
    scopeTab === 'open_daily'
      ? openDailyTotalMAD
      : scopeTab === 'open_cycle'
      ? openCycleTotalMAD
      : allTimeTotalMAD;

  const byBarberBreakdown = useMemo(() => {
    const map = new Map<
      CaisseBarberId,
      { barberId: CaisseBarberId; arName: string; amountMAD: number; count: number }
    >();
    const targetList = modalOpen ? scopeItems : openDailyItems;
    for (const item of targetList) {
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
  }, [modalOpen, scopeItems, openDailyItems]);

  const filteredModalItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return scopeItems.filter((item) => {
      if (barberFilter !== 'all' && item.barberId !== barberFilter) {
        return false;
      }
      if (!q) return true;
      return (
        item.recordedByName.toLowerCase().includes(q) ||
        item.barberArName.toLowerCase().includes(q) ||
        item.clientLabel.toLowerCase().includes(q) ||
        item.noteLabel.toLowerCase().includes(q) ||
        item.dateStr.toLowerCase().includes(q) ||
        String(item.amountMAD).includes(q)
      );
    });
  }, [scopeItems, barberFilter, searchQuery]);

  const filteredModalTotalMAD = useMemo(
    () => filteredModalItems.reduce((sum, i) => sum + i.amountMAD, 0),
    [filteredModalItems]
  );

  const getSourceLabel = (sourceKind: OnlineBankFeedItem['sourceKind']): string => {
    switch (sourceKind) {
      case 'booking_deposit':
        return pickLang(lang, {
          ar: 'خلاص / تسبيق موعد',
          fr: 'Règlement RDV',
          amz: 'ⴰⵙⴼⵔⵓ ⵏ ⵓⵎⵙⴰⵙⴰ',
          en: 'Booking payment',
          es: 'Pago de cita',
          zh: '预约付款 / 预付',
          pt: 'Pagamento de reserva',
          de: 'Terminzahlung',
          hi: 'बुकिंग भुगतान',
        });
      case 'caisse_credit_repay':
        return pickLang(lang, {
          ar: 'خلاص كريدي لاكيس',
          fr: 'Remb. crédit caisse',
          amz: 'ⴰⵙⴼⵔⵓ ⵏ ⵓⴽⵔⵉⴷⵉ',
          en: 'Caisse credit paid',
          es: 'Pago crédito caja',
          zh: '收银台赊账还款',
          pt: 'Crédito caixa pago',
          de: 'Kassen-Kredit bezahlt',
          hi: 'कैशियर उधार भुगतान',
        });
      case 'manual_credit_repay':
        return pickLang(lang, {
          ar: 'خلاص سجل الكريدي',
          fr: 'Remb. registre crédit',
          amz: 'ⴰⵙⴼⵔⵓ ⵏ ⵓⵣⵎⵎⵉⵎ',
          en: 'Credit registry paid',
          es: 'Pago registro crédito',
          zh: '赊账台账还款',
          pt: 'Crédito livro pago',
          de: 'Kreditbuch bezahlt',
          hi: 'उधार रजिस्टर भुगतान',
        });
      case 'direct_income':
      default:
        return pickLang(lang, {
          ar: 'مدخول مباشر',
          fr: 'Encaissement direct',
          amz: 'ⴰⴽⵛⵓⵎ ⵓⵙⵔⵉⴷ',
          en: 'Direct income',
          es: 'Ingreso directo',
          zh: '直接收款',
          pt: 'Receita direta',
          de: 'Direkte Einnahme',
          hi: 'सीधी आय',
        });
    }
  };

  const getRoleBadgeLabel = (role: StaffRole): string => {
    if (role === 'master') {
      return pickLang(lang, {
        ar: 'المشرف',
        fr: 'Admin',
        amz: 'ⴰⵏⴱⴷⴰⴷ',
        en: 'Admin',
        es: 'Admin',
        zh: '管理员',
        pt: 'Admin',
        de: 'Admin',
        hi: 'एडमिन',
      });
    }
    if (role === 'caisse') {
      return pickLang(lang, {
        ar: 'لاكيس',
        fr: 'Caisse',
        amz: 'ⵜⴰⵙⵏⴷⵓⵇⵜ',
        en: 'Caisse',
        es: 'Caja',
        zh: '收银台',
        pt: 'Caixa',
        de: 'Kasse',
        hi: 'कैशियर',
      });
    }
    return pickLang(lang, {
      ar: 'الحلاق',
      fr: 'Coiffeur',
      amz: 'ⴰⵃⵍⵍⴰⵇ',
      en: 'Barber',
      es: 'Barbero',
      zh: '理发师',
      pt: 'Barbeiro',
      de: 'Barbier',
      hi: 'नाई',
    });
  };

  const openModal = (initialScope: 'open_daily' | 'open_cycle' | 'all_time' = 'open_daily') => {
    setScopeTab(initialScope);
    setBarberFilter('all');
    setModalOpen(true);
  };

  return (
    <>
      <div
        role="button"
        tabIndex={0}
        onClick={() => openModal(openDailyTotalMAD > 0 ? 'open_daily' : 'open_cycle')}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            openModal(openDailyTotalMAD > 0 ? 'open_daily' : 'open_cycle');
          }
        }}
        className={`rounded-2xl border shadow-sm overflow-hidden transition-all cursor-pointer group ${
          openDailyTotalMAD > 0
            ? 'bg-sky-50/85 dark:bg-[#101C2C] border-sky-300 dark:border-sky-500/45 hover:border-sky-500 dark:hover:border-sky-400'
            : 'bg-white dark:bg-[#141720] border-stone-200 dark:border-zinc-800 hover:border-sky-300 dark:hover:border-sky-500/40'
        }`}
      >
        <div className="p-2.5 sm:px-4 sm:py-3 flex flex-wrap items-center justify-between gap-2.5">
          {/* Left: Icon + Title + Subtitle */}
          <div className="flex items-center gap-2.5 min-w-0">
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
                    ar: 'داز للبنك — تحويلات الكونط البنكي لحسن',
                    fr: 'Daz l-Bank — Virements compte bancaire Hassan',
                    amz: 'ⵉⵣⵔⵉ ⵙ ⵍⴱⴰⵏⴽ — ⴰⵎⵉⴹⴰⵏ ⵏ ⵃⴰⵙⴰⵏ',
                    en: "Bank Transfers — Hassan's Bank Account",
                    es: 'Transferencias — Cuenta Bancaria Hassan',
                    zh: '银行转账 — Hassan 银行账户',
                    pt: 'Transferências — Conta Bancária Hassan',
                    de: 'Überweisungen — Bankkonto Hassan',
                    hi: 'बैंक ट्रांसफ़र — हसन बैंक खाता',
                  })}
                </h4>
                {openDailyTotalMAD > 0 && (
                  <span className="px-1.5 py-0.5 rounded-md bg-emerald-600 text-white text-[10px] font-black inline-flex items-center gap-1 shrink-0">
                    <CheckCircle2 className="w-3 h-3" />
                    <span>
                      {pickLang(lang, {
                        ar: 'موثق للبنك ✓',
                        fr: 'Reçu banque ✓',
                        amz: 'ⵢⵓⵡⴹ ⵙ ⵍⴱⴰⵏⴽ ✓',
                        en: 'Bank settled ✓',
                        es: 'En banco ✓',
                        zh: '已入账银行 ✓',
                        pt: 'Confirmado no banco ✓',
                        de: 'Bank bestätigt ✓',
                        hi: 'बैंक में दर्ज ✓',
                      })}
                    </span>
                  </span>
                )}
              </div>
              <p className="text-[10px] sm:text-[11px] text-zinc-600 dark:text-zinc-400 leading-tight mt-0.5">
                {pickLang(lang, {
                  ar: 'مجموع الفلوس لي دازت للكونط البنكي (مستثناة من المجر). اضغط باش تشوف شكون لي دوزها، إيمتا والمبلغ.',
                  fr: 'Total viré en banque (hors caisse physique). Cliquez pour voir qui l’a enregistré, quand et le montant.',
                  amz: 'ⴰⵖⵔⵓⴷ ⵏ ⵉⵙⵉⵡⴹⵏ ⵙ ⵍⴱⴰⵏⴽ. ⴰⴷⵔ ⴰⴼⴰⴷ ⴰⴷ ⵜⵥⵕⴹ ⵎⴰⵏ ⵉⵙⴽⵔⵏ, ⵎⴰⵏⵜⵓⵔ ⴷ ⵓⵎⵓⴹⴰⵏ.',
                  en: 'Total transferred to the bank (excluded from drawer). Click to view who recorded it, server time & amount.',
                  es: 'Total transferido al banco (fuera de caja). Haz clic para ver quién lo registró, cuándo y el monto.',
                  zh: '转入银行总额（不计入现金抽屉）。点击查看经手人、时间与金额。',
                  pt: 'Total transferido ao banco (fora do caixa). Clique para ver quem registrou, hora e valor.',
                  de: 'Gesamtbetrag auf das Bankkonto (außerhalb der Kasse). Klicken für Erfasser, Zeit & Betrag.',
                  hi: 'बैंक खाते में भेजी गई कुल राशि (नकद दराज से अलग)। किसने, कब और कितनी राशि दर्ज की, देखने के लिए क्लिक करें।',
                })}
              </p>
            </div>
          </div>

          {/* Right: Summary KPIs + Eye Toggle + Click Details Pill */}
          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 shrink-0">
            <div className="px-2.5 py-1 rounded-xl bg-white dark:bg-zinc-900 border border-sky-200 dark:border-sky-500/35 flex items-center gap-1.5">
              <span className="text-[10px] font-bold text-sky-800 dark:text-sky-300">
                {pickLang(lang, {
                  ar: 'داز للبنك (اليوم):',
                  fr: "Aujourd'hui :",
                  amz: 'ⴰⵙⵙ-ⴰ :',
                  en: 'Today:',
                  es: 'Hoy:',
                  zh: '今日转账：',
                  pt: 'Hoje:',
                  de: 'Heute:',
                  hi: 'आज:',
                })}
              </span>
              <strong
                dir="ltr"
                className="text-xs sm:text-sm font-mono font-black text-sky-900 dark:text-sky-200 tabular-nums"
              >
                {formatMAD(openDailyTotalMAD, 'online_bank_card')}
              </strong>
              <span className="text-[10px] font-bold text-zinc-500 dark:text-zinc-400">
                ({openDailyItems.length})
              </span>
              <span
                onClick={(e) => e.stopPropagation()}
                className="inline-flex items-center"
              >
                {renderBoxEyeButton?.('online_bank_card', true)}
              </span>
            </div>

            <div className="px-2.5 py-1 rounded-xl bg-white/80 dark:bg-zinc-900/80 border border-stone-200 dark:border-zinc-700 flex items-center gap-1.5">
              <span className="text-[10px] font-bold text-zinc-600 dark:text-zinc-400">
                {pickLang(lang, {
                  ar: 'الدورة:',
                  fr: 'Cycle :',
                  amz: 'ⵜⴰⵙⵓⵜⵍⵜ :',
                  en: 'Cycle:',
                  es: 'Ciclo:',
                  zh: '周期：',
                  pt: 'Ciclo:',
                  de: 'Zyklus:',
                  hi: 'चक्र:',
                })}
              </span>
              <strong
                dir="ltr"
                className="text-xs font-mono font-black text-zinc-900 dark:text-zinc-100 tabular-nums"
              >
                {formatMAD(openCycleTotalMAD, 'online_bank_card')}
              </strong>
            </div>

            <span className="px-2.5 py-1 rounded-xl bg-sky-600 group-hover:bg-sky-700 text-white text-[10.5px] font-black inline-flex items-center gap-1 transition-colors">
              <span>
                {pickLang(lang, {
                  ar: 'عرض التفاصيل',
                  fr: 'Détails',
                  amz: 'ⵉⴼⵔⵓⵔⵉⵜⵏ',
                  en: 'View details',
                  es: 'Ver detalles',
                  zh: '查看详情',
                  pt: 'Ver detalhes',
                  de: 'Details',
                  hi: 'विवरण देखें',
                })}
              </span>
              <ExternalLink className="w-3 h-3" />
            </span>
          </div>
        </div>

        {/* Compact per-barber preview strip on the card when there are transfers today */}
        {byBarberBreakdown.length > 0 && (
          <div className="px-2.5 pb-2.5 sm:px-4 sm:pb-3 flex flex-wrap items-center gap-1.5">
            {byBarberBreakdown.map((bRow) => {
              const tone = getBarberIdentityTokens(bRow.barberId, bRow.arName);
              return (
                <span
                  key={bRow.barberId}
                  className={`px-2 py-0.5 rounded-lg border text-[10.5px] font-black inline-flex items-center gap-1.5 ${tone.badgeClass}`}
                >
                  <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${tone.dotClass}`} />
                  <span>{bRow.arName}:</span>
                  <span dir="ltr" className="font-mono font-black tabular-nums">
                    {formatMAD(bRow.amountMAD, 'online_bank_card')}
                  </span>
                  <span className="opacity-70 text-[10px]">({bRow.count})</span>
                </span>
              );
            })}
          </div>
        )}
      </div>

      {/* Solid Clickable Bank Transfer Details Modal */}
      {modalOpen && (
        <ModalPortal>
          <div
            className="fixed inset-0 z-[110] flex items-center justify-center p-3 sm:p-5 sb-modal-backdrop"
            onClick={() => setModalOpen(false)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-2xl max-h-[90vh] flex flex-col rounded-2xl bg-white dark:bg-[#13151B] border-2 border-sky-400 dark:border-sky-500/50 shadow-2xl overflow-hidden text-xs"
            >
              {/* Solid Header */}
              <div className="px-4 py-3.5 sm:px-5 sm:py-4 border-b border-stone-200 dark:border-zinc-800 bg-sky-50/70 dark:bg-[#101C2C] flex items-center justify-between gap-3 shrink-0">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-sky-600 text-white border border-sky-700 flex items-center justify-center shrink-0">
                    <Landmark className="w-4.5 h-4.5" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-sm sm:text-base font-black text-zinc-900 dark:text-white leading-tight truncate">
                      {pickLang(lang, {
                        ar: 'تفاصيل «داز للبنك» — الكونط البنكي لحسن',
                        fr: 'Détails « Daz l-Bank » — Compte bancaire Hassan',
                        amz: 'ⵉⴼⵔⵓⵔⵉⵜⵏ « ⵉⵣⵔⵉ ⵙ ⵍⴱⴰⵏⴽ » — ⵃⴰⵙⴰⵏ',
                        en: 'Bank Transfers ("داز للبنك") — Hassan Account',
                        es: 'Detalles de transferencias — Cuenta Hassan',
                        zh: '银行转账明细 — Hassan 账户',
                        pt: 'Detalhes das transferências — Conta Hassan',
                        de: 'Überweisungsdetails — Konto Hassan',
                        hi: 'बैंक ट्रांसफ़र विवरण — हसन खाता',
                      })}
                    </h3>
                    <p className="text-[10.5px] font-bold text-zinc-600 dark:text-zinc-400 mt-0.5">
                      {pickLang(lang, {
                        ar: 'توقيت المغرب (سيرفر موثق) · شكون لي دوزها · إيمتا · المبلغ',
                        fr: 'Heure du Maroc (serveur) · Enregistré par · Date/heure · Montant',
                        amz: 'ⴰⴽⵓⴷ ⵏ ⵍⵎⵖⵔⵉⴱ · ⵎⴰⵏ ⵉⵙⴽⵔⵏ · ⵎⴰⵏⵜⵓⵔ · ⴰⵎⵓⴹⴰⵏ',
                        en: 'Morocco server time · Recorded by · Timestamp · Amount',
                        es: 'Hora de Marruecos (servidor) · Registrado por · Fecha/hora · Monto',
                        zh: '摩洛哥服务器时间 · 经手人 · 时间戳 · 金额',
                        pt: 'Hora do Marrocos (servidor) · Registrado por · Data/hora · Valor',
                        de: 'Marokko-Serverzeit · Erfasst von · Zeitstempel · Betrag',
                        hi: 'मोरक्को सर्वर समय · दर्जकर्ता · समय · राशि',
                      })}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {renderBoxEyeButton?.('online_bank_card', true)}
                  <button
                    type="button"
                    onClick={() => setModalOpen(false)}
                    className="p-1.5 rounded-xl bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-700 text-zinc-500 hover:text-zinc-900 dark:hover:text-white cursor-pointer"
                    aria-label={pickLang(lang, {
                      ar: 'إغلاق',
                      fr: 'Fermer',
                      amz: 'ⵇⵇⵏ',
                      en: 'Close',
                      es: 'Cerrar',
                      zh: '关闭',
                      pt: 'Fechar',
                      de: 'Schließen',
                      hi: 'बंद करें',
                    })}
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Controls: Summary strip + 3 Scope Tabs + Barber Chips + Search */}
              <div className="p-3.5 sm:px-5 sm:py-3.5 border-b border-stone-200 dark:border-zinc-800 space-y-2.5 bg-white dark:bg-[#13151B] shrink-0">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  {/* Scope Tabs */}
                  <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-stone-100 dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800">
                    <button
                      type="button"
                      onClick={() => {
                        setScopeTab('open_daily');
                        setBarberFilter('all');
                      }}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-black cursor-pointer transition-colors ${
                        scopeTab === 'open_daily'
                          ? 'bg-sky-600 text-white'
                          : 'text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-white'
                      }`}
                    >
                      {pickLang(lang, {
                        ar: `اليوم المفتوح (${openDailyItems.length})`,
                        fr: `Jour ouvert (${openDailyItems.length})`,
                        amz: `ⴰⵙⵙ (${openDailyItems.length})`,
                        en: `Open daily (${openDailyItems.length})`,
                        es: `Día abierto (${openDailyItems.length})`,
                        zh: `今日未结 (${openDailyItems.length})`,
                        pt: `Dia aberto (${openDailyItems.length})`,
                        de: `Offener Tag (${openDailyItems.length})`,
                        hi: `आज खुला (${openDailyItems.length})`,
                      })}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setScopeTab('open_cycle');
                        setBarberFilter('all');
                      }}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-black cursor-pointer transition-colors ${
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
                        zh: `当前周期 (${openCycleItems.length})`,
                        pt: `Ciclo aberto (${openCycleItems.length})`,
                        de: `Offener Zyklus (${openCycleItems.length})`,
                        hi: `खुला चक्र (${openCycleItems.length})`,
                      })}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setScopeTab('all_time');
                        setBarberFilter('all');
                      }}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-black cursor-pointer transition-colors ${
                        scopeTab === 'all_time'
                          ? 'bg-sky-600 text-white'
                          : 'text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-white'
                      }`}
                    >
                      {pickLang(lang, {
                        ar: `كل التاريخ (${allOnlineItems.length})`,
                        fr: `Tout (${allOnlineItems.length})`,
                        amz: `ⴰⴽⴽⵯ (${allOnlineItems.length})`,
                        en: `All time (${allOnlineItems.length})`,
                        es: `Todo (${allOnlineItems.length})`,
                        zh: `全部记录 (${allOnlineItems.length})`,
                        pt: `Todo histórico (${allOnlineItems.length})`,
                        de: `Gesamt (${allOnlineItems.length})`,
                        hi: `सभी (${allOnlineItems.length})`,
                      })}
                    </button>
                  </div>

                  {/* Scope Total Badge */}
                  <div className="px-3 py-1.5 rounded-xl bg-sky-50 dark:bg-sky-950/35 border border-sky-200 dark:border-sky-500/35 flex items-center gap-2">
                    <span className="text-[11px] font-bold text-sky-900 dark:text-sky-200">
                      {pickLang(lang, {
                        ar: 'المجموع:',
                        fr: 'Total :',
                        amz: 'ⴰⵖⵔⵓⴷ :',
                        en: 'Total:',
                        es: 'Total:',
                        zh: '合计：',
                        pt: 'Total:',
                        de: 'Gesamt:',
                        hi: 'कुल:',
                      })}
                    </span>
                    <strong
                      dir="ltr"
                      className="text-sm font-mono font-black text-sky-700 dark:text-sky-300 tabular-nums"
                    >
                      {formatMAD(
                        barberFilter !== 'all' || searchQuery.trim()
                          ? filteredModalTotalMAD
                          : scopeTotalMAD,
                        'online_bank_card'
                      )}
                    </strong>
                  </div>
                </div>

                {/* Per-Barber Filter Chips */}
                {byBarberBreakdown.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setBarberFilter('all')}
                      className={`px-2.5 py-1 rounded-lg border text-[10.5px] font-black cursor-pointer transition-colors ${
                        barberFilter === 'all'
                          ? 'bg-zinc-900 text-white border-zinc-900 dark:bg-white dark:text-zinc-900 dark:border-white'
                          : 'bg-stone-50 dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 border-stone-200 dark:border-zinc-700'
                      }`}
                    >
                      {pickLang(lang, {
                        ar: `الكل (${scopeItems.length})`,
                        fr: `Tous (${scopeItems.length})`,
                        amz: `ⴰⴽⴽⵯ (${scopeItems.length})`,
                        en: `All (${scopeItems.length})`,
                        es: `Todos (${scopeItems.length})`,
                        zh: `全部 (${scopeItems.length})`,
                        pt: `Todos (${scopeItems.length})`,
                        de: `Alle (${scopeItems.length})`,
                        hi: `सभी (${scopeItems.length})`,
                      })}
                    </button>
                    {byBarberBreakdown.map((bRow) => {
                      const tone = getBarberIdentityTokens(bRow.barberId, bRow.arName);
                      const isActive = barberFilter === bRow.barberId;
                      return (
                        <button
                          key={bRow.barberId}
                          type="button"
                          onClick={() =>
                            setBarberFilter((prev) =>
                              prev === bRow.barberId ? 'all' : bRow.barberId
                            )
                          }
                          className={`px-2 py-1 rounded-lg border text-[10.5px] font-black inline-flex items-center gap-1.5 cursor-pointer transition-all ${
                            isActive
                              ? 'ring-2 ring-sky-500 ring-offset-1 dark:ring-offset-[#13151B]'
                              : ''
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

                {/* Search Input */}
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-zinc-400 absolute top-1/2 -translate-y-1/2 start-3 pointer-events-none" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder={pickLang(lang, {
                      ar: 'ابحث بشكون لي دوزها، الحلاق، الزبون، المبلغ، الملاحظة أو التاريخ...',
                      fr: 'Rechercher par auteur, coiffeur, client, montant ou date...',
                      amz: 'ⵔⵣⵓ ⵙ ⵢⵉⵙⵎ, ⴰⵃⵍⵍⴰⵇ, ⴰⵎⵙⴰⵖ, ⴰⵎⵓⴹⴰⵏ ⵏⵖ ⴰⵙⴰⴽⵓⴷ...',
                      en: 'Search by staff member, barber, client, amount, note, or date...',
                      es: 'Buscar por responsable, barbero, cliente, monto o fecha...',
                      zh: '按经手人、理发师、客户、金额、备注或日期搜索...',
                      pt: 'Buscar por responsável, barbeiro, cliente, valor, nota ou data...',
                      de: 'Nach Erfasser, Barbier, Kunde, Betrag, Notiz oder Datum suchen...',
                      hi: 'कर्मचारी, नाई, ग्राहक, राशि, नोट या तारीख से खोजें...',
                    })}
                    className="w-full bg-stone-50 dark:bg-zinc-900 border border-stone-200 dark:border-zinc-700 rounded-xl ps-8 pe-8 py-2 text-xs text-zinc-900 dark:text-white placeholder:text-zinc-400"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      className="absolute top-1/2 -translate-y-1/2 end-2.5 p-0.5 rounded text-zinc-400 hover:text-zinc-700 dark:hover:text-white cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              {/* Scrollable Feed of Bank Transfer Entries */}
              <div className="flex-1 overflow-y-auto p-3.5 sm:px-5 sm:py-4 space-y-2.5 bg-stone-50/70 dark:bg-[#0D0F14]">
                {filteredModalItems.length === 0 ? (
                  <div className="p-6 rounded-2xl bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 text-center text-xs font-bold text-zinc-500 dark:text-zinc-400">
                    {pickLang(lang, {
                      ar: 'لا توجد تحويلات «داز للبنك» مطابقة في هذا النطاق.',
                      fr: 'Aucun virement correspondant dans cette vue.',
                      amz: 'ⵓⵔ ⵍⵍⵉⵏ ⵉⵙⵉⵡⴹⵏ ⵉⵎⵙⴰⵙⴰⵏ ⴷⴰ.',
                      en: 'No matching bank transfers in this view.',
                      es: 'No hay transferencias coincidentes en esta vista.',
                      zh: '当前筛选范围内无匹配的银行转账记录。',
                      pt: 'Nenhuma transferência correspondente nesta visualização.',
                      de: 'Keine passenden Überweisungen in dieser Ansicht.',
                      hi: 'इस श्रेणी में कोई मिलान बैंक ट्रांसफ़र नहीं मिला।',
                    })}
                  </div>
                ) : (
                  filteredModalItems.map((item) => {
                    const bTone = getBarberIdentityTokens(item.barberId, item.barberArName);
                    const clockTime = formatTimeHM(item.isoStr);
                    return (
                      <div
                        key={item.id}
                        className="p-3 sm:px-4 sm:py-3 rounded-2xl bg-white dark:bg-zinc-900 border border-sky-200/80 dark:border-sky-500/25 shadow-2xs space-y-2"
                      >
                        {/* Row 1: Recorded By + Barber + Source + Amount */}
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                            {/* Who recorded it ("شكون لي دوزها") */}
                            <span className="px-2 py-0.5 rounded-lg bg-zinc-100 dark:bg-zinc-800 border border-stone-200 dark:border-zinc-700 text-zinc-900 dark:text-zinc-100 text-[11px] font-black inline-flex items-center gap-1">
                              <UserCheck className="w-3 h-3 text-sky-600 dark:text-sky-400 shrink-0" />
                              <span className="text-zinc-500 dark:text-zinc-400 font-bold">
                                {pickLang(lang, {
                                  ar: 'دوزها:',
                                  fr: 'Par :',
                                  amz: 'ⵙ :',
                                  en: 'By:',
                                  es: 'Por:',
                                  zh: '经手人：',
                                  pt: 'Por:',
                                  de: 'Von:',
                                  hi: 'द्वारा:',
                                })}
                              </span>
                              <span>{item.recordedByName}</span>
                              <span className="px-1 py-0.2 rounded bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-700 text-[9.5px] font-bold text-zinc-600 dark:text-zinc-300">
                                {getRoleBadgeLabel(item.recordedByRole)}
                              </span>
                            </span>

                            {/* Attributed barber */}
                            <span
                              className={`px-2 py-0.5 rounded-lg border text-[10.5px] font-black inline-flex items-center gap-1 shrink-0 ${bTone.badgeClass}`}
                            >
                              <span className={`w-1.5 h-1.5 rounded-full ${bTone.dotClass}`} />
                              <span>{item.barberArName}</span>
                            </span>

                            {/* Source kind */}
                            <span className="px-2 py-0.5 rounded-lg bg-sky-50 dark:bg-sky-500/15 text-sky-800 dark:text-sky-200 border border-sky-200 dark:border-sky-500/30 text-[10px] font-black shrink-0">
                              {getSourceLabel(item.sourceKind)}
                            </span>
                          </div>

                          {/* Amount ("المبلغ") */}
                          <span
                            dir="ltr"
                            className="px-2.5 py-1 rounded-xl bg-sky-100 dark:bg-sky-500/20 text-sky-900 dark:text-sky-100 border border-sky-300 dark:border-sky-500/40 font-mono font-black tabular-nums text-xs sm:text-sm shrink-0"
                          >
                            +{formatMAD(item.amountMAD, 'online_bank_card')}
                          </span>
                        </div>

                        {/* Row 2: Client/Note + Exact Server Date & Time ("إيمتا") + Server Pill */}
                        <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-stone-100 dark:border-zinc-800/80 text-[11px]">
                          <div className="text-zinc-700 dark:text-zinc-300 font-bold min-w-0 truncate max-w-full sm:max-w-[340px]">
                            {item.clientLabel || item.noteLabel ? (
                              <>
                                {item.clientLabel}
                                {item.clientLabel && item.noteLabel ? ' · ' : ''}
                                {item.noteLabel}
                              </>
                            ) : (
                              <span className="text-zinc-400 dark:text-zinc-500">—</span>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                            {/* Timestamp ("إيمتا") */}
                            <span
                              dir="ltr"
                              className="px-2 py-0.5 rounded-md bg-stone-100 dark:bg-zinc-800 text-zinc-800 dark:text-zinc-200 font-mono font-bold text-[10.5px] inline-flex items-center gap-1"
                            >
                              <Clock className="w-3 h-3 text-sky-600 dark:text-sky-400" />
                              <span>
                                {formatDateDMY(item.dateStr)}{clockTime ? ` · ${clockTime}` : ''}
                              </span>
                            </span>

                            {/* Server Verification Badge */}
                            {item.isServerPending ? (
                              <span className="px-1.5 py-0.5 rounded-md bg-amber-100 dark:bg-amber-500/20 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-500/35 text-[10px] font-black">
                                {pickLang(lang, {
                                  ar: 'جاري التثبيت...',
                                  fr: 'Synchronisation...',
                                  amz: 'ⴰⵙⵎⵢⵓⴷⴷⵓ...',
                                  en: 'Syncing...',
                                  es: 'Sincronizando...',
                                  zh: '正在同步...',
                                  pt: 'Sincronizando...',
                                  de: 'Synchronisiere...',
                                  hi: 'सिंक हो रहा है...',
                                })}
                              </span>
                            ) : item.isServerConfirmed ? (
                              <span className="px-1.5 py-0.5 rounded-md bg-emerald-100 dark:bg-emerald-500/20 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/35 text-[10px] font-black inline-flex items-center gap-0.5">
                                <CheckCircle2 className="w-3 h-3" />
                                <span>
                                  {pickLang(lang, {
                                    ar: 'موثق بالسيرفر ✓',
                                    fr: 'Horodatage serveur ✓',
                                    amz: 'ⵙⵉⵔⴼⵓⵔ ✓',
                                    en: 'Server verified ✓',
                                    es: 'Servidor verificado ✓',
                                    zh: '服务器已验证 ✓',
                                    pt: 'Verificado no servidor ✓',
                                    de: 'Server-verifiziert ✓',
                                    hi: 'सर्वर सत्यापित ✓',
                                  })}
                                </span>
                              </span>
                            ) : (
                              <span className="px-1.5 py-0.5 rounded-md bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 border border-zinc-200 dark:border-zinc-700 text-[10px] font-bold">
                                {pickLang(lang, {
                                  ar: 'مسجل',
                                  fr: 'Enregistré',
                                  amz: 'ⵉⵜⵜⵓⵣⵎⵎⴻⵎ',
                                  en: 'Recorded',
                                  es: 'Registrado',
                                  zh: '已记录',
                                  pt: 'Registrado',
                                  de: 'Erfasst',
                                  hi: 'दर्ज',
                                })}
                              </span>
                            )}

                            {onSelectBarber && (
                              <button
                                type="button"
                                onClick={() => {
                                  setModalOpen(false);
                                  onSelectBarber(item.barberId);
                                }}
                                className="px-2 py-0.5 rounded-md bg-sky-50 dark:bg-sky-500/15 text-sky-700 dark:text-sky-300 border border-sky-200 dark:border-sky-500/30 text-[10px] font-black hover:bg-sky-100 dark:hover:bg-sky-500/25 cursor-pointer"
                              >
                                {pickLang(lang, {
                                  ar: 'فتح الحساب',
                                  fr: 'Ouvrir',
                                  amz: 'ⵕⵥⵎ',
                                  en: 'Open',
                                  es: 'Abrir',
                                  zh: '打开',
                                  pt: 'Abrir',
                                  de: 'Öffnen',
                                  hi: 'खोलें',
                                })}
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        </ModalPortal>
      )}
    </>
  );
};
