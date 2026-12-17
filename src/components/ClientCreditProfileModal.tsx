import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  History,
  MessageCircle,
  Plus,
  RefreshCw,
  Send,
  Wallet,
  X,
} from 'lucide-react';
import {
  CreditSettlementActionType,
  PaymentMethod,
  RosterMemberAccount,
  StaffRole,
} from '../types';
import {
  addManualClientCredit,
  appendTransactionToManualCredit,
  submitCreditSettlementRequest,
  UnifiedClientCreditAccount,
} from '../utils/creditRegistryStore';
import {
  getCaisseBarberMeta,
  getCaisseBarbersFromRoster,
  getSalonBusinessDate,
  matchesCaisseBarber,
} from '../utils/caisseStore';
import { buildCreditWhatsAppReminderUrl } from '../utils/whatsappAutomation';
import { showToast } from '../utils/notifications';
import { asDateString, asIsoString } from '../utils/safeCoerce';
import { useLanguage } from '../context/LanguageContext';
import { ModalPortal } from './ModalPortal';
import { PaymentMethodToggle } from './PaymentMethodToggle';

function formatCreditTxTimestamp(createdAt?: string, fallbackDate?: string): string {
  const datePart = asDateString(fallbackDate, '') || asIsoString(createdAt, '').slice(0, 10);
  const rawIso = asIsoString(createdAt, '');
  if (rawIso) {
    const parsed = new Date(rawIso);
    if (!Number.isNaN(parsed.getTime())) {
      try {
        const hhmm = parsed.toLocaleTimeString('fr-MA', {
          timeZone: 'Africa/Casablanca',
          hour: '2-digit',
          minute: '2-digit',
          hour12: false,
        });
        const ymd = parsed.toLocaleDateString('en-CA', { timeZone: 'Africa/Casablanca' });
        if (ymd && hhmm) return `${ymd} · ${hhmm}`;
      } catch {
        const hhmmLocal = `${String(parsed.getHours()).padStart(2, '0')}:${String(
          parsed.getMinutes()
        ).padStart(2, '0')}`;
        if (datePart) return `${datePart} · ${hhmmLocal}`;
      }
    }
  }
  return datePart || '—';
}

export interface ClientCreditProfileModalProps {
  account: UnifiedClientCreditAccount | null;
  onClose: () => void;
  onAccountKeyChange?: (nextAccountKey: string) => void;
  roster: RosterMemberAccount[];
  staffName: string;
  sessionRole: StaffRole;
  defaultBarberId?: string;
  initialTab?: 'add' | 'request';
  allowSettlementRequest?: boolean;
  /** Optional privacy mask formatter (e.g., Caisse PIN eye mask). Defaults to plain `${Math.round(v)} MAD`. */
  formatAmount?: (amountMAD: number) => string;
  isAmountHidden?: boolean;
}

export const ClientCreditProfileModal: React.FC<ClientCreditProfileModalProps> = ({
  account,
  onClose,
  onAccountKeyChange,
  roster,
  staffName,
  sessionRole,
  defaultBarberId,
  initialTab = 'add',
  allowSettlementRequest = true,
  formatAmount,
  isAmountHidden = false,
}) => {
  const { lang } = useLanguage();
  const barberOptions = useMemo(() => getCaisseBarbersFromRoster(roster), [roster]);

  const resolvedDefaultBarberId = useMemo(() => {
    if (defaultBarberId && defaultBarberId !== 'all') return defaultBarberId;
    if (account?.openBarberIds[0]) return account.openBarberIds[0];
    if (account?.involvedBarberIds[0]) return account.involvedBarberIds[0];
    return barberOptions[0]?.id || 'hassan';
  }, [defaultBarberId, account, barberOptions]);

  const [activeTab, setActiveTab] = useState<'add' | 'request'>(initialTab);
  const [addAmount, setAddAmount] = useState<string>('');
  const [addBarberId, setAddBarberId] = useState<string>(resolvedDefaultBarberId);
  const [addDate, setAddDate] = useState<string>(() => getSalonBusinessDate());
  const [addNote, setAddNote] = useState<string>('');
  const [addBusy, setAddBusy] = useState<boolean>(false);

  const [reqAction, setReqAction] = useState<CreditSettlementActionType>('pay');
  const [reqPaymentMethod, setReqPaymentMethod] = useState<PaymentMethod>('cash');
  const [reqBarberId, setReqBarberId] = useState<string>(resolvedDefaultBarberId);
  const [reqAmount, setReqAmount] = useState<string>('');
  const [reqNote, setReqNote] = useState<string>('');
  const [reqBusy, setReqBusy] = useState<boolean>(false);

  const [txScope, setTxScope] = useState<'all' | 'barber'>('all');
  const addAmountInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!account) return;
    setActiveTab(initialTab);
    setAddAmount('');
    setAddNote('');
    setAddDate(getSalonBusinessDate());
    setAddBarberId(resolvedDefaultBarberId);
    setReqAction('pay');
    setReqPaymentMethod('cash');
    setReqBarberId(resolvedDefaultBarberId);
    const matchingRow = account.barberBreakdowns.find((b) =>
      matchesCaisseBarber(b.barberId, b.arName, resolvedDefaultBarberId, roster)
    );
    setReqAmount(String(matchingRow?.totalMAD ?? account.totalOwedMAD ?? ''));
    setReqNote('');
    setTxScope('all');
  }, [account?.accountKey, initialTab, resolvedDefaultBarberId, roster]);

  if (!account) return null;

  const displayMoney = (val: number): string =>
    formatAmount ? formatAmount(val) : `${Math.round(val * 100) / 100} MAD`;

  const focusAddAmount = () => {
    setActiveTab('add');
    window.setTimeout(() => {
      try {
        addAmountInputRef.current?.focus();
      } catch {
        // Ignore focus error on legacy browsers
      }
    }, 40);
  };

  const handleAddCreditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Math.max(0, Number(addAmount) || 0);
    if (amt <= 0) {
      showToast('أدخل مبلغاً أكبر من 0 درهم.', '', 'warning');
      return;
    }
    setAddBusy(true);
    try {
      const targetBarberId = addBarberId || resolvedDefaultBarberId || 'hassan';
      const targetMeta = getCaisseBarberMeta(targetBarberId, roster);
      const primaryManual = account.manualRecords[0];
      if (primaryManual) {
        await appendTransactionToManualCredit(primaryManual, {
          amountMAD: amt,
          barberId: targetBarberId,
          barberName: targetMeta.arName,
          creditDate: addDate.trim() || undefined,
          note: addNote.trim() || undefined,
          clientNameOverride: account.clientName,
          clientPhoneOverride: account.primaryPhone || undefined,
          additionalPhones: account.allPhones.slice(1),
          actorName: staffName,
          rosterMembers: roster,
        });
      } else {
        const createdRec = await addManualClientCredit({
          clientName: account.clientName,
          clientPhone: account.primaryPhone,
          additionalPhones: account.allPhones.slice(1),
          barberId: targetBarberId,
          barberName: targetMeta.arName,
          amountOwedMAD: amt,
          creditDate: addDate.trim() || undefined,
          note: addNote.trim() || undefined,
          createdBy: staffName,
          rosterMembers: roster,
        });
        if (!account.normalizedPhone && createdRec?.id) {
          onAccountKeyChange?.(`manual:${createdRec.id}`);
        }
      }
      setAddAmount('');
      setAddNote('');
      showToast(
        `تمت إضافة +${amt} MAD إلى ملف ${account.clientName} (${targetMeta.arName}) ✓`,
        '',
        'success'
      );
    } catch (err) {
      console.error('Failed to add credit inside client profile modal:', err);
    } finally {
      setAddBusy(false);
    }
  };

  const selectedReqBreakdown =
    account.barberBreakdowns.find((b) =>
      matchesCaisseBarber(b.barberId, b.arName, reqBarberId, roster)
    ) || account.barberBreakdowns[0];
  const maxReqMAD = selectedReqBreakdown ? selectedReqBreakdown.totalMAD : account.totalOwedMAD;

  const handleSubmitSettlementReq = async (e: React.FormEvent) => {
    e.preventDefault();
    if (maxReqMAD <= 0) return;
    const reqBarber = selectedReqBreakdown?.barberId || reqBarberId || 'hassan';
    const reqMeta = getCaisseBarberMeta(reqBarber, roster);
    const amt = Math.min(maxReqMAD, Math.max(0, Number(reqAmount) || maxReqMAD));
    if (amt <= 0) {
      showToast('أدخل مبلغاً صحيحاً.', '', 'warning');
      return;
    }

    const matchingCaisse = account.openCaisseEntries.filter((ce) =>
      matchesCaisseBarber(ce.barberId, ce.barberName, reqBarber, roster)
    );
    const matchingManual = account.manualRecords;
    const sourceType: 'caisse' | 'manual' | 'aggregate' =
      matchingCaisse.length === 1 && matchingManual.length === 0
        ? 'caisse'
        : matchingManual.length === 1 && matchingCaisse.length === 0
        ? 'manual'
        : account.primaryPhone
        ? 'aggregate'
        : matchingCaisse.length > 0
        ? 'caisse'
        : 'manual';
    const sourceId =
      sourceType === 'caisse'
        ? matchingCaisse[0]?.id
        : sourceType === 'manual'
        ? matchingManual[0]?.id
        : undefined;

    setReqBusy(true);
    try {
      await submitCreditSettlementRequest({
        sourceType,
        sourceId,
        barberId: reqBarber,
        barberName: reqMeta.arName,
        clientName: account.clientName,
        clientPhone: account.primaryPhone || undefined,
        actionType: reqAction,
        paymentMethod: reqAction === 'pay' ? reqPaymentMethod : undefined,
        originalRemainingMAD: maxReqMAD,
        requestedAmountMAD: amt,
        note: reqNote.trim() || undefined,
        submittedBy: staffName,
        submittedRole: sessionRole === 'caisse' ? 'caisse' : 'barber',
      });
      setReqNote('');
      showToast('تم إرسال طلبك (يخلص/يفك الكريدي) للمشرف العام بنجاح ✓', '', 'success');
    } catch (err) {
      console.error('Failed to submit credit settlement request from profile:', err);
    } finally {
      setReqBusy(false);
    }
  };

  const canShowSettlementRequestTab =
    allowSettlementRequest && sessionRole !== 'master' && account.totalOwedMAD > 0;

  const activeBarberFilterMeta = getCaisseBarberMeta(
    defaultBarberId && defaultBarberId !== 'all' ? defaultBarberId : resolvedDefaultBarberId,
    roster
  );
  const filteredTransactions =
    txScope === 'barber' && defaultBarberId && defaultBarberId !== 'all'
      ? account.transactions.filter(
          (tx) =>
            !tx.barberId ||
            matchesCaisseBarber(tx.barberId, tx.barberName, defaultBarberId, roster)
        )
      : account.transactions;

  const creditorStr =
    account.barberBreakdowns.length > 0
      ? account.barberBreakdowns.map((b) => `${b.arName} (${b.totalMAD} MAD)`).join(' + ')
      : 'صالون بومليك';
  const waUrl = buildCreditWhatsAppReminderUrl({
    clientPhone: account.primaryPhone,
    clientName: account.clientName,
    amountOwedMAD: account.totalOwedMAD,
    creditorName: creditorStr,
    creditDate: account.latestDate,
    lang,
  });

  return (
    <ModalPortal>
      <div
        className="fixed inset-0 z-[106] flex items-center justify-center p-3 sm:p-4 sb-modal-backdrop"
        onClick={onClose}
      >
        <div
          onClick={(e) => e.stopPropagation()}
          className="bg-white dark:bg-[#141720] border border-stone-200 dark:border-zinc-800 rounded-2xl max-w-2xl w-full max-h-[92vh] flex flex-col overflow-hidden shadow-2xl text-xs"
        >
          {/* Header */}
          <div className="px-4 sm:px-6 py-4 border-b border-stone-200 dark:border-zinc-800 bg-stone-50/70 dark:bg-zinc-900/70 flex flex-wrap items-start justify-between gap-3 shrink-0">
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h4 className="text-base font-black text-zinc-900 dark:text-white truncate">
                  {account.clientName}
                </h4>
                <span aria-hidden="true" className="text-[11px] text-zinc-400">
                  ·
                </span>
                <span
                  className={`text-[11px] font-black ${
                    account.totalOwedMAD <= 0
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : account.status === 'partial'
                      ? 'text-amber-700 dark:text-amber-300'
                      : 'text-orange-700 dark:text-orange-300'
                  }`}
                >
                  {account.totalOwedMAD <= 0
                    ? account.clientDepositMAD > 0
                      ? 'خالص ✓ · عندو فلوسو'
                      : 'خالص ✓'
                    : account.status === 'partial'
                    ? 'دفعة جزئية'
                    : 'كريدي مفتوح'}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2 text-[11px] text-zinc-600 dark:text-zinc-400">
                {account.allPhones.length > 0 ? (
                  <span dir="ltr" className="font-mono font-bold text-zinc-700 dark:text-zinc-300">
                    {account.allPhones.join(' · ')}
                  </span>
                ) : (
                  <span>بدون رقم هاتف</span>
                )}
                <span aria-hidden="true">·</span>
                <span className="font-mono">{account.latestDate}</span>
                <span aria-hidden="true">·</span>
                <span>{account.transactions.length} عملية</span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 shrink-0">
              <div className="px-3 py-1.5 rounded-xl bg-orange-50 dark:bg-orange-500/15 border border-orange-200 dark:border-orange-500/35 font-mono font-black text-sm text-orange-800 dark:text-orange-200 tabular-nums">
                {displayMoney(account.totalOwedMAD)}
              </div>
              {account.clientDepositMAD > 0 && (
                <div
                  className="px-3 py-1.5 rounded-xl bg-teal-50 dark:bg-teal-500/15 border border-teal-300 dark:border-teal-500/40 font-mono font-black text-sm text-teal-800 dark:text-teal-200 tabular-nums inline-flex items-center gap-1.5"
                  title="فلوسو (رصيد الزبون الخاص — أمانة في المجر أو الكونط)"
                >
                  <Wallet className="w-3.5 h-3.5 shrink-0" />
                  <span>فلوسو: {displayMoney(account.clientDepositMAD)}</span>
                </div>
              )}
              <button
                type="button"
                onClick={focusAddAmount}
                className="px-2.5 py-1.5 rounded-xl bg-orange-600 hover:bg-orange-500 text-white font-black text-[11px] inline-flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>إضافة كريدي</span>
              </button>
              {waUrl && (
                <a
                  href={waUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-2.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold inline-flex items-center gap-1"
                  title="تذكير واتساب"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">واتساب</span>
                </a>
              )}
              <button
                type="button"
                onClick={onClose}
                className="p-1.5 rounded-lg text-zinc-500 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-200/70 dark:hover:bg-zinc-800 cursor-pointer"
                aria-label="إغلاق"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Body */}
          <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
            {/* Client Wallet Balance ("فلوسو" / Non-Revenue Deposit) */}
            {account.clientDepositMAD > 0 && (
              <div className="px-3.5 py-2.5 rounded-xl bg-teal-50/90 dark:bg-teal-950/30 border border-teal-300 dark:border-teal-500/40 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <Wallet className="w-4 h-4 text-teal-700 dark:text-teal-300 shrink-0" />
                  <div className="min-w-0">
                    <div className="font-black text-teal-900 dark:text-teal-100">
                      فلوسو (رصيد الزبون الخاص — أمانة)
                    </div>
                    <div className="text-[10.5px] text-teal-700 dark:text-teal-300">
                      مبلغ محطوط في حساب الزبون ({account.clientDepositCount} عملية إيداع من لاكيس) — لا يُحسب كمدخول حلاقة
                    </div>
                  </div>
                </div>
                <span
                  dir="ltr"
                  className="font-mono font-black text-sm text-teal-800 dark:text-teal-200 tabular-nums shrink-0"
                >
                  +{displayMoney(account.clientDepositMAD)}
                </span>
              </div>
            )}

            {/* Per-Barber Breakdown */}
            {account.barberBreakdowns.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {account.barberBreakdowns.map((b) => {
                  const isFocused =
                    Boolean(defaultBarberId && defaultBarberId !== 'all') &&
                    matchesCaisseBarber(b.barberId, b.arName, defaultBarberId!, roster);
                  return (
                    <div
                      key={b.barberId}
                      className={`px-3 py-2 rounded-xl border flex items-center justify-between gap-2 ${
                        isFocused
                          ? 'bg-orange-50/70 dark:bg-orange-950/25 border-orange-200 dark:border-orange-500/40'
                          : 'bg-stone-50 dark:bg-zinc-900/70 border-stone-200 dark:border-zinc-800'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="font-black text-zinc-900 dark:text-white truncate">
                          {b.arName}
                        </div>
                        {(b.manualMAD > 0 || b.caisseMAD > 0) && (
                          <div className="text-[10px] text-zinc-500 dark:text-zinc-400">
                            {[
                              b.manualMAD > 0 ? `السجل: ${displayMoney(b.manualMAD)}` : '',
                              b.caisseMAD > 0 ? `لاكيس: ${displayMoney(b.caisseMAD)}` : '',
                            ]
                              .filter(Boolean)
                              .join(' · ')}
                          </div>
                        )}
                      </div>
                      <span
                        dir="ltr"
                        className="font-mono font-black text-sm text-orange-700 dark:text-orange-300 tabular-nums shrink-0"
                      >
                        {displayMoney(b.totalMAD)}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Direct Add Credit (+ Option for Settlement Request to Master Admin) */}
            <div className="rounded-2xl border border-stone-200 dark:border-zinc-800 bg-stone-50/50 dark:bg-zinc-900/50 p-3.5 sm:p-4 space-y-3">
              {canShowSettlementRequestTab ? (
                <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-stone-200/70 dark:bg-zinc-950 border border-stone-200 dark:border-zinc-800">
                  <button
                    type="button"
                    onClick={() => setActiveTab('add')}
                    className={`py-2 px-3 rounded-lg font-black text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                      activeTab === 'add'
                        ? 'bg-white dark:bg-zinc-800 text-orange-700 dark:text-orange-300 shadow-xs'
                        : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white'
                    }`}
                  >
                    <Plus className="w-3.5 h-3.5 shrink-0" />
                    <span>إضافة كريدي جديد (+)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('request')}
                    className={`py-2 px-3 rounded-lg font-black text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                      activeTab === 'request'
                        ? 'bg-white dark:bg-zinc-800 text-emerald-700 dark:text-emerald-300 shadow-xs'
                        : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white'
                    }`}
                  >
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                    <span>طلب خلاص / فك (للمشرف)</span>
                  </button>
                </div>
              ) : (
                <div className="flex items-center justify-between">
                  <span className="font-black text-xs text-orange-800 dark:text-orange-200 inline-flex items-center gap-1.5">
                    <Plus className="w-3.5 h-3.5" />
                    <span>إضافة كريدي جديد في هذا الملف</span>
                  </span>
                </div>
              )}

              {activeTab === 'add' || !canShowSettlementRequestTab ? (
                <form onSubmit={handleAddCreditSubmit} className="space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label className="block font-bold text-zinc-700 dark:text-zinc-300 mb-1">
                        المبلغ المضاف (MAD) *
                      </label>
                      <input
                        ref={addAmountInputRef}
                        type="number"
                        min={1}
                        step="1"
                        required
                        value={addAmount}
                        onChange={(e) => setAddAmount(e.target.value)}
                        placeholder="50"
                        className="w-full bg-white dark:bg-zinc-950 border border-orange-300 dark:border-orange-500/40 rounded-xl px-3 py-2 font-mono font-black text-zinc-900 dark:text-white tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-zinc-700 dark:text-zinc-300 mb-1">
                        الحلاق المستحق *
                      </label>
                      <select
                        value={addBarberId}
                        onChange={(e) => setAddBarberId(e.target.value)}
                        className="w-full bg-white dark:bg-zinc-950 border border-stone-200 dark:border-zinc-700 rounded-xl px-3 py-2 font-bold text-zinc-900 dark:text-white"
                      >
                        {barberOptions.map((b) => (
                          <option key={b.id} value={b.id}>
                            {b.isOwner ? `${b.arName} (الإدارة)` : b.arName}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label className="block font-bold text-zinc-700 dark:text-zinc-300 mb-1">
                        التاريخ
                      </label>
                      <input
                        type="date"
                        value={addDate}
                        onChange={(e) => setAddDate(e.target.value)}
                        className="w-full bg-white dark:bg-zinc-950 border border-stone-200 dark:border-zinc-700 rounded-xl px-3 py-2 font-mono text-zinc-900 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-zinc-700 dark:text-zinc-300 mb-1">
                        السبب / تفاصيل الخدمة
                      </label>
                      <input
                        type="text"
                        value={addNote}
                        onChange={(e) => setAddNote(e.target.value)}
                        placeholder="مثال: حسانة + لحية / سبب الكريدي..."
                        className="w-full bg-white dark:bg-zinc-950 border border-stone-200 dark:border-zinc-700 rounded-xl px-3 py-2 text-zinc-900 dark:text-white"
                      />
                    </div>
                  </div>

                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={addBusy}
                      className="px-4 py-2 rounded-xl bg-orange-600 hover:bg-orange-500 text-white font-black inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                    >
                      {addBusy ? (
                        <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Plus className="w-3.5 h-3.5" />
                      )}
                      <span>إضافة للحساب دون مس السجل القديم ✓</span>
                    </button>
                  </div>
                </form>
              ) : (
                <form onSubmit={handleSubmitSettlementReq} className="space-y-3">
                  {account.barberBreakdowns.length > 1 && (
                    <div>
                      <label className="block font-bold text-zinc-700 dark:text-zinc-300 mb-1">
                        الحلاق المعني بالطلب
                      </label>
                      <select
                        value={reqBarberId}
                        onChange={(e) => {
                          const nextBId = e.target.value;
                          setReqBarberId(nextBId);
                          const matched = account.barberBreakdowns.find((b) =>
                            matchesCaisseBarber(b.barberId, b.arName, nextBId, roster)
                          );
                          if (matched) setReqAmount(String(matched.totalMAD));
                        }}
                        className="w-full bg-white dark:bg-zinc-950 border border-stone-200 dark:border-zinc-700 rounded-xl px-3 py-2 font-bold text-zinc-900 dark:text-white"
                      >
                        {account.barberBreakdowns.map((b) => (
                          <option key={b.barberId} value={b.barberId}>
                            {b.arName} ({displayMoney(b.totalMAD)})
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setReqAction('pay');
                        setReqPaymentMethod('cash');
                      }}
                      className={`py-2 px-3 rounded-xl font-black border cursor-pointer ${
                        reqAction === 'pay'
                          ? 'bg-emerald-600 text-white border-emerald-600'
                          : 'bg-white dark:bg-zinc-950 text-zinc-700 dark:text-zinc-300 border-stone-200 dark:border-zinc-700'
                      }`}
                    >
                      يخلص الكريدي (أداء)
                    </button>
                    <button
                      type="button"
                      onClick={() => setReqAction('clear')}
                      className={`py-2 px-3 rounded-xl font-black border cursor-pointer ${
                        reqAction === 'clear'
                          ? 'bg-amber-600 text-white border-amber-600'
                          : 'bg-white dark:bg-zinc-950 text-zinc-700 dark:text-zinc-300 border-stone-200 dark:border-zinc-700'
                      }`}
                    >
                      يفك من الكريدي (تسوية)
                    </button>
                  </div>

                  {reqAction === 'pay' && (
                    <PaymentMethodToggle
                      compact
                      value={reqPaymentMethod}
                      onChange={setReqPaymentMethod}
                    />
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label className="block font-bold text-zinc-700 dark:text-zinc-300 mb-1">
                        المبلغ المطلوب (MAD) — الأقصى: {displayMoney(maxReqMAD)}
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={Math.max(1, maxReqMAD)}
                        value={reqAmount}
                        onChange={(e) => setReqAmount(e.target.value)}
                        className="w-full bg-white dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700 rounded-xl px-3 py-2 font-mono font-black text-zinc-900 dark:text-white tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-zinc-700 dark:text-zinc-300 mb-1">
                        ملاحظة للمشرف العام (اختياري)
                      </label>
                      <input
                        type="text"
                        value={reqNote}
                        onChange={(e) => setReqNote(e.target.value)}
                        placeholder="مثال: خلص نقداً اليوم..."
                        className="w-full bg-white dark:bg-zinc-950 border border-stone-200 dark:border-zinc-700 rounded-xl px-3 py-2 text-zinc-900 dark:text-white"
                      />
                    </div>
                  </div>

                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={reqBusy || maxReqMAD <= 0}
                      className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>إرسال الطلب للمشرف العام ✓</span>
                    </button>
                  </div>
                </form>
              )}
            </div>

            {/* Full Chronological Transaction Log */}
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h5 className="font-black text-sm text-zinc-900 dark:text-white flex items-center gap-2">
                  <History className="w-4 h-4 text-orange-600 dark:text-orange-400" />
                  <span>السجل الكامل للعمليات ({filteredTransactions.length})</span>
                </h5>

                {defaultBarberId && defaultBarberId !== 'all' && account.barberBreakdowns.length > 1 && (
                  <div className="inline-flex items-center rounded-lg bg-stone-100 dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 p-0.5 text-[11px]">
                    <button
                      type="button"
                      onClick={() => setTxScope('all')}
                      className={`px-2 py-1 rounded-md font-bold cursor-pointer ${
                        txScope === 'all'
                          ? 'bg-white dark:bg-zinc-800 text-zinc-900 dark:text-white shadow-2xs'
                          : 'text-zinc-500 dark:text-zinc-400'
                      }`}
                    >
                      الكل ({account.transactions.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setTxScope('barber')}
                      className={`px-2 py-1 rounded-md font-bold cursor-pointer ${
                        txScope === 'barber'
                          ? 'bg-white dark:bg-zinc-800 text-orange-700 dark:text-orange-300 shadow-2xs'
                          : 'text-zinc-500 dark:text-zinc-400'
                      }`}
                    >
                      {activeBarberFilterMeta.arName}
                    </button>
                  </div>
                )}
              </div>

              {filteredTransactions.length === 0 ? (
                <div className="p-6 text-center rounded-xl bg-stone-50 dark:bg-zinc-900/50 border border-stone-200 dark:border-zinc-800 text-zinc-500 dark:text-zinc-400">
                  لا توجد عمليات مسجلة بعد لهذا الحساب.
                </div>
              ) : (
                <div className="divide-y divide-stone-200/80 dark:divide-zinc-800 rounded-xl border border-stone-200 dark:border-zinc-800 bg-white dark:bg-zinc-950/60 overflow-hidden">
                  {filteredTransactions.map((tx) => (
                    <div
                      key={tx.id}
                      className="p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`px-2 py-0.5 rounded-md font-black text-[11px] font-mono tabular-nums ${
                              tx.type === 'deposit'
                                ? 'bg-teal-100 dark:bg-teal-500/20 text-teal-800 dark:text-teal-200 border border-teal-300/70 dark:border-teal-500/35'
                                : tx.type === 'add'
                                ? 'bg-orange-100 dark:bg-orange-500/20 text-orange-800 dark:text-orange-200'
                                : tx.type === 'payment'
                                ? 'bg-emerald-100 dark:bg-emerald-500/20 text-emerald-800 dark:text-emerald-200'
                                : tx.type === 'clear'
                                ? 'bg-amber-100 dark:bg-amber-500/20 text-amber-800 dark:text-amber-200'
                                : 'bg-zinc-200 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300'
                            }`}
                          >
                            {isAmountHidden
                              ? tx.type === 'deposit'
                                ? 'فلوسو ••• MAD'
                                : tx.type === 'add'
                                ? 'إضافة ••• MAD'
                                : tx.type === 'payment'
                                ? 'أداء ••• MAD'
                                : tx.type === 'clear'
                                ? 'تسوية ••• MAD'
                                : 'تعديل ••• MAD'
                              : tx.type === 'deposit'
                              ? `فلوسو +${tx.amountMAD} MAD`
                              : tx.type === 'add'
                              ? `إضافة +${tx.amountMAD} MAD`
                              : tx.type === 'payment'
                              ? `أداء -${tx.amountMAD} MAD`
                              : tx.type === 'clear'
                              ? `تسوية -${tx.amountMAD} MAD`
                              : `تعديل ${tx.amountMAD} MAD`}
                          </span>
                          <span className="font-bold text-zinc-900 dark:text-white">
                            {tx.barberName}
                          </span>
                          {(tx.type === 'payment' || tx.type === 'deposit') && (
                            <span
                              className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                                tx.paymentMethod === 'online_bank'
                                  ? 'bg-sky-100 dark:bg-sky-500/20 text-sky-800 dark:text-sky-200'
                                  : 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-800 dark:text-emerald-300'
                              }`}
                            >
                              {tx.paymentMethod === 'online_bank'
                                ? 'أونلاين / الكونط'
                                : 'نقداً / لاكيس'}
                            </span>
                          )}
                          {tx.source === 'caisse' && (
                            <span className="text-[10px] font-bold text-emerald-700 dark:text-emerald-400">
                              · لاكيس
                            </span>
                          )}
                        </div>

                        {tx.note && (
                          <div className="text-[11px] text-zinc-700 dark:text-zinc-300">
                            {tx.note}
                          </div>
                        )}

                        <div className="flex flex-wrap items-center gap-1.5 text-[10.5px] text-zinc-500 dark:text-zinc-400">
                          <span dir="ltr" className="font-mono tabular-nums">
                            {formatCreditTxTimestamp(tx.createdAt, tx.date)}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>بواسطة: {tx.createdBy}</span>
                        </div>
                      </div>

                      {tx.balanceAfterMAD !== undefined && (
                        <div className="text-start sm:text-end shrink-0">
                          <div className="text-[10px] text-zinc-500 dark:text-zinc-400">
                            الباقي بعد العملية
                          </div>
                          <div
                            dir="ltr"
                            className="font-mono font-black text-xs text-zinc-900 dark:text-white tabular-nums"
                          >
                            {displayMoney(tx.balanceAfterMAD)}
                          </div>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </ModalPortal>
  );
};
