import React, { useEffect, useMemo, useRef, useState, useTransition } from 'react';
import {
  AlertTriangle,
  Archive,
  ArrowRightLeft,
  BarChart3,
  Calculator,
  Calendar,
  CalendarRange,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  CloudOff,
  Coins,
  CreditCard,
  Edit3,
  Eye,
  EyeOff,
  FileSpreadsheet,
  History,
  Landmark,
  Lock,
  MessageCircle,
  MessageSquare,
  MinusCircle,
  Monitor,
  Plus,
  PlusCircle,
  RefreshCw,
  Scissors,
  Sliders,
  Smartphone,
  Timer,
  Trash2,
  User,
  Users,
  Wallet,
  WifiOff,
  X,
} from 'lucide-react';
import { stripLoyaltyNoteTag } from '../utils/loyaltyConfigStore';
import {
  AppointmentBooking,
  CaisseBarberId,
  CaisseEntry,
  CaisseEntryChangeRequest,
  CaisseEntryRequestKind,
  CaisseEntryType,
  CaissePeriodBalanceResolution,
  CaissePeriodReport,
  CaissePeriodReportBarberRow,
  ClientCreditRecord,
  CommissionPeriodOverride,
  PaymentMethod,
  StaffRole,
} from '../types';
import {
  BarberCycleBalance,
  approveCaisseEntryChangeRequest,
  closeAllBarbersDailyIntakeThrough,
  closeBarberDayIntake,
  computeAnnualCaisseRollup,
  computeBarberCycleBalance,
  computeBarberDailyInOutHistory,
  computeBarberDayStats,
  computeBarberOpenDailyStats,
  computeBarberPeriodSettlementPreview,
  computeClockSkewAndArchiveAudit,
  computeClosedDayCreatedAtOverride,
  computeMonthlyCaisseRollup,
  computeOpenPeriodReportPreview,
  computeShopDrawerTotals,
  confirmAnnualPeriodSettlement,
  confirmBarberCyclePayout,
  correctSingleCaisseEntryDate,
  deleteCaisseCycleSettlement,
  deleteCaisseEntry,
  deleteCaissePeriodReport,
  findBarberDaySettlement,
  formatClockSkewRefNote,
  getAuthoritativeCaisseEntryDate,
  getAuthoritativeCaisseEntryIso,
  getAuthoritativeCycleDates,
  getAuthoritativeSettlementCollectedMAD,
  getAuthoritativeSettlementDate,
  getAuthoritativeSettlementServerIso,
  getCaisseBarberMeta,
  getCaisseBarbersFromRoster,
  getEffectiveCaisseCreditRemaining,
  getEffectiveCommissionPercent,
  getEffectiveCommissionPercentForDate,
  getSalonBusinessDate,
  hasReliableServerTimestamp,
  isCaisseEntryClockSkewed,
  isClientDepositEntryType,
  isFloatEntryType,
  isTrialCaisseEntry,
  computeTrialMonthsRollup,
  matchesCaisseBarber,
  matchesCaisseFinancialBarber,
  persistServerDateCorrectionsToFirestore,
  queueCaisseCreditRepaymentInstant,
  queueCaisseEntryInstant,
  queueHassanFloatWithExpenseOffsetInstant,
  rejectCaisseEntryChangeRequest,
  resolveCaisseBarberId,
  resyncBarberDayArchiveAndSettlement,
  saveBarberDailyNoteReply,
  saveCaissePeriodReportSnapshot,
  saveMasterDailyBarberNote,
  submitCaisseEntryChangeRequest,
  updateBarberCommissionPercent,
  updateCaisseEntry,
  useBarberDailyNotes,
  useCaisseArchives,
  useCaisseCycles,
  useCaisseEntries,
  useCaisseEntryRequests,
  useCaisseOfflineStatus,
  useCaissePeriodReports,
  useCaisseSettlements,
  useCaisseSettings,
} from '../utils/caisseStore';
import {
  formatClockOffsetHumanAr,
  getTrustedNowMs,
  useTrustedTimeStatus,
} from '../utils/trustedTime';
import {
  getBarberSelectableServices,
  useBarberProfiles,
} from '../utils/barberProfileStore';
import {
  useShopPricingConfig,
} from '../utils/shopPricingStore';
import { useBarberRoster } from '../utils/barberRosterStore';
import {
  buildUnifiedClientCreditAccounts,
  computeOutstandingCreditsForPhone,
  getEffectiveManualCreditRemaining,
  getManualCreditBarberBalances,
  getManualCreditRemainingForBarber,
  normalizeCreditPhoneKey,
  recordManualCreditPayment,
  submitCreditSettlementRequest,
  updateCreditDisputeStatus,
  useCreditDisputes,
  useCreditSettlementRequests,
  useManualClientCredits,
} from '../utils/creditRegistryStore';
import { getBarberIdentityTokens } from '../utils/barberIdentity';
import { buildCreditWhatsAppReminderUrl } from '../utils/whatsappAutomation';
import { useLanguage } from '../context/LanguageContext';
import { pickLang } from '../utils/i18n';
import { asDateString, asIsoString, asStr, safeCompareDesc } from '../utils/safeCoerce';
import {
  formatDateDMY,
  formatTimeHM,
  formatDateTimeDMY,
  useTimeFormatMode,
} from '../utils/dateFormat';
import { showToast } from '../utils/notifications';
import { ModalPortal } from './ModalPortal';
import { OnlineBankSummaryCard } from './OnlineBankSummaryCard';
import { PaymentMethodToggle } from './PaymentMethodToggle';
import {
  CAISSE_QUICK_AMOUNTS,
  CaisseAmountField,
  evaluateAmountExpression,
} from './CaisseAmountField';
import { CaisseCalculatorModal } from './CaisseCalculatorModal';
import { ClearableSearchInput } from './SearchInputBar';
import { matchesClientSearch } from '../utils/searchMatch';
import { ClientCreditProfileModal } from './ClientCreditProfileModal';
import { CihBankTransferDetails } from './CihBankTransferDetails';
import { CaissePendingRequestsModal } from './CaissePendingRequestsModal';
import { AdminExcelExportModal } from './AdminExcelExportModal';
import { forceRealtimeRefresh, useRealtimeSyncSummary } from '../utils/realtimeSync';

const triggerCaisseResync = (manual = false) => {
  forceRealtimeRefresh('caisse', { manual });
  forceRealtimeRefresh('roster', { manual });
};

const CAISSE_SYNC_KEYS = [
  'caisse_entries',
  'caisse_settlements',
  'caisse_cycles',
  'caisse_period_reports',
  'barber_roster',
] as const;

interface AdminCaissePanelProps {
  sessionRole: StaffRole;
  ownBarberId: 'all' | CaisseBarberId;
  staffName: string;
  todayStr: string;
  bookings?: AppointmentBooking[];
  onAutoExitBarberSession?: () => void;
  cihModalOpen?: boolean;
  setCihModalOpen?: (open: boolean | ((prev: boolean) => boolean)) => void;
}

export const AdminCaissePanel: React.FC<AdminCaissePanelProps> = ({
  sessionRole,
  ownBarberId,
  staffName,
  bookings = [],
  onAutoExitBarberSession,
  cihModalOpen: propCihModalOpen,
  setCihModalOpen: propSetCihModalOpen,
}) => {
  const [localCihModalOpen, setLocalCihModalOpen] = useState<boolean>(false);
  const effectiveCihOpen = propCihModalOpen !== undefined ? propCihModalOpen : localCihModalOpen;
  const setEffectiveCihOpen = propSetCihModalOpen !== undefined ? propSetCihModalOpen : setLocalCihModalOpen;
  const { lang } = useLanguage();
  useTimeFormatMode();
  const entries = useCaisseEntries();
  const settingsMap = useCaisseSettings();
  const settlementsMap = useCaisseSettlements();
  const cycles = useCaisseCycles();
  const periodReports = useCaissePeriodReports();
  const archivesMap = useCaisseArchives();
  const dailyNotesMap = useBarberDailyNotes();
  const profilesMap = useBarberProfiles();
  const shopPricingConfig = useShopPricingConfig();
  const roster = useBarberRoster();
  const creditDisputes = useCreditDisputes();
  const manualCredits = useManualClientCredits();
  const creditSettlementRequests = useCreditSettlementRequests();
  const caisseEntryRequests = useCaisseEntryRequests(
    sessionRole === 'master' || sessionRole === 'caisse' || sessionRole === 'barber'
  );
  const caisseOffline = useCaisseOfflineStatus();
  const caisseSyncSummary = useRealtimeSyncSummary(CAISSE_SYNC_KEYS);
  const trustedTime = useTrustedTimeStatus();

  const pendingEntryRequests = useMemo(
    () => caisseEntryRequests.filter((r) => r.status === 'pending'),
    [caisseEntryRequests]
  );
  const pendingEntryRequestByEntryId = useMemo(() => {
    const map = new Map<string, CaisseEntryChangeRequest>();
    pendingEntryRequests.forEach((req) => {
      if (!map.has(req.entryId)) {
        map.set(req.entryId, req);
      }
    });
    return map;
  }, [pendingEntryRequests]);

  const [businessTodayStr, setBusinessTodayStr] = useState<string>(() =>
    getSalonBusinessDate()
  );

  // Keep today's server-calibrated Morocco calendar date in sync (never resets daily/monthly balances)
  useEffect(() => {
    const syncDate = () => {
      const nextBizDate = getSalonBusinessDate();
      setBusinessTodayStr((prev) => (prev !== nextBizDate ? nextBizDate : prev));
    };
    syncDate();
    const interval = setInterval(syncDate, 60000);
    return () => clearInterval(interval);
  }, [trustedTime.serverOffsetMs, trustedTime.isCalibrated]);

  const activeCaisseBarbers = useMemo(
    () => getCaisseBarbersFromRoster(roster),
    [roster]
  );

  const allCaisseBarbers = useMemo(
    () => getCaisseBarbersFromRoster(roster, entries),
    [roster, entries]
  );

  const initialBarberId: CaisseBarberId =
    sessionRole === 'barber' && ownBarberId !== 'all'
      ? ownBarberId
      : sessionRole === 'caisse'
      ? ''
      : activeCaisseBarbers[0]?.id || 'hassan';

  const [selectedBarberId, setSelectedBarberId] = useState<CaisseBarberId>(initialBarberId);

  useEffect(() => {
    if (sessionRole === 'barber' && ownBarberId !== 'all') {
      setSelectedBarberId(ownBarberId);
    }
  }, [sessionRole, ownBarberId]);

  const activeBarberId: CaisseBarberId =
    sessionRole === 'barber' && ownBarberId !== 'all' ? ownBarberId : selectedBarberId;

  // Immediately re-sync Caisse & Roster whenever the user opens the panel or switches account/barber
  useEffect(() => {
    triggerCaisseResync(false);
  }, [sessionRole, activeBarberId]);

  const fallbackMeta = getCaisseBarberMeta(
    activeBarberId || activeCaisseBarbers[0]?.id || 'hassan',
    roster
  );
  const activeBarberMeta = fallbackMeta;
  const activeTone = getBarberIdentityTokens(
    activeBarberMeta.id,
    activeBarberMeta.arName
  );

  const [selectedDate, setSelectedDate] = useState<string>(() => getSalonBusinessDate());
  const [selectedMonth, setSelectedMonth] = useState<string>(() =>
    getSalonBusinessDate().slice(0, 7)
  );
  const [selectedYear, setSelectedYear] = useState<string>(() =>
    getSalonBusinessDate().slice(0, 4)
  );
  const prevBusinessTodayRef = useRef<string>(businessTodayStr);

  // Keep live view aligned with server-calibrated calendar date (daily drawer & balances stay open until manual settlement)
  useEffect(() => {
    const prevToday = prevBusinessTodayRef.current;
    if (prevToday !== businessTodayStr) {
      if (selectedDate === prevToday) {
        setSelectedDate(businessTodayStr);
        setSelectedMonth(businessTodayStr.slice(0, 7));
        setSelectedYear(businessTodayStr.slice(0, 4));
      }
      prevBusinessTodayRef.current = businessTodayStr;
    }
  }, [businessTodayStr, selectedDate]);

  // Staff barbers see max 2 months of historical transactions (unpaid credits stay visible until settled)
  const twoMonthsCutoffDate = useMemo(() => {
    const [y, m, d] = businessTodayStr.split('-').map(Number);
    const dt = new Date(y || 2026, (m || 1) - 1, d || 1);
    dt.setMonth(dt.getMonth() - 2);
    const yyyy = dt.getFullYear();
    const mm = String(dt.getMonth() + 1).padStart(2, '0');
    const dd = String(dt.getDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
  }, [businessTodayStr]);

  useEffect(() => {
    if (sessionRole === 'barber' && selectedDate < twoMonthsCutoffDate) {
      setSelectedDate(twoMonthsCutoffDate);
    }
  }, [sessionRole, selectedDate, twoMonthsCutoffDate]);

  const isViewingOwnAccount =
    sessionRole === 'barber' ||
    (sessionRole === 'master' && activeBarberId === 'hassan');

  // Strict exclusion: Hassan Ait Boumlik (owner) must NEVER get the balance return/top-up feature
  const isActiveHassanAccount =
    !activeBarberId ||
    activeBarberId === 'hassan' ||
    Boolean(activeBarberMeta?.isOwner);

  // Interactive KPI Drill-Down Modal + Per-Entry Detail View
  type CaisseDrillKind =
    | 'income_day'
    | 'expenses'
    | 'net_balance'
    | 'credits_all'
    | 'shop_day'
    | 'shop_cycle'
    | 'float_day'
    | 'float_cycle'
    | 'shop_barber_day';
  const [drillModal, setDrillModal] = useState<{
    kind: CaisseDrillKind;
    barberId?: CaisseBarberId;
  } | null>(null);
  const [selectedDrillEntry, setSelectedDrillEntry] = useState<CaisseEntry | null>(null);
  const [drillSearch, setDrillSearch] = useState<string>('');

  const openDrillModal = (kind: CaisseDrillKind, barberId?: CaisseBarberId) => {
    setSelectedDrillEntry(null);
    setDrillSearch('');
    setDrillModal({ kind, barberId });
  };

  // Drawer Breakdown Modal Scope ('open_daily' = live open shift since last تصفية الحساب اليومي)
  const [drawerModalOpen, setDrawerModalOpen] = useState<boolean>(false);
  const [drawerModalScope, setDrawerModalScope] = useState<'open_daily' | 'day'>('open_daily');
  const [calculatorOpen, setCalculatorOpen] = useState<boolean>(false);
  const [excelModalOpen, setExcelModalOpen] = useState<boolean>(false);

  // Privacy Masking & Hassan PIN Reveal Gate:
  // - Strictly active ONLY inside the dedicated Caisse account (`sessionRole === 'caisse'`).
  // - Never hide Hassan's numbers or prompt for Hassan's PIN when logged in as Master or Barber.
  const canToggleCaissePrivacy = sessionRole === 'caisse';
  const [showCaisseAmounts, setShowCaisseAmounts] = useState<boolean>(false);
  const [revealedCards, setRevealedCards] = useState<Record<string, boolean>>({});
  const [hassanPinVerifiedInCaisse, setHassanPinVerifiedInCaisse] = useState<boolean>(false);
  const [hassanPinModalOpen, setHassanPinModalOpen] = useState<
    'global' | { boxKey: string } | { onSuccess: () => void } | null
  >(null);
  const [hassanPinInput, setHassanPinInput] = useState<string>('');
  const [hassanPinError, setHassanPinError] = useState<string>('');
  const [barberMonthlyDetailsExpanded, setBarberMonthlyDetailsExpanded] = useState<boolean>(false);
  const [barberNoteExpanded, setBarberNoteExpanded] = useState<boolean>(false);
  const [negativeOverrunWarning, setNegativeOverrunWarning] = useState<{
    barberName: string;
    overrunMAD: number;
    projectedBalanceMAD: number;
    withdrewMAD: number;
    maskAmount?: boolean;
  } | null>(null);
  const overrunWarnedRef = useRef<Record<string, boolean>>({});

  useEffect(() => {
    setShowCaisseAmounts(false);
    setRevealedCards({});
    setHassanPinVerifiedInCaisse(false);
    setHassanPinModalOpen(null);
    setHassanPinInput('');
    setHassanPinError('');
    setTxScopeFilter('open_daily');
    setDrawerModalScope('open_daily');
    setBalanceAdjustModalOpen(false);
    setBalanceReturnModalOpen(false);
    setNegativePayoutPrompt(null);
    setNegativeOverrunWarning(null);
    setBarberMonthlyDetailsExpanded(false);
    setBarberNoteExpanded(false);
    setCalculatorOpen(false);
    setEffectiveCihOpen(false);
    setEntryRequestTarget(null);
    setEntryRequestsModalOpen(false);
    setDailySettlePickerOpen(false);
  }, [sessionRole]);

  useEffect(() => {
    if (!activeBarberId || activeBarberId === 'hassan' || activeBarberMeta?.isOwner) {
      setBalanceReturnModalOpen(false);
    }
  }, [activeBarberId, activeBarberMeta?.isOwner]);

  const isHassanBox = (boxKey?: string): boolean => {
    if (sessionRole !== 'caisse') return false;
    if (boxKey) {
      if (
        boxKey === 'shop_barber_day_hassan' ||
        boxKey === 'monthly_barber_hassan' ||
        boxKey === 'annual_barber_hassan' ||
        boxKey === 'sum_float_cycle' ||
        boxKey === 'drawer_barber_hassan' ||
        boxKey === 'caisse_cum_hassan' ||
        boxKey === 'online_bank_card'
      ) {
        return true;
      }
      if (
        boxKey === 'drawer_total_chip' ||
        boxKey === 'drawer_float' ||
        boxKey === 'drawer_income' ||
        boxKey === 'drawer_expenses' ||
        boxKey === 'drawer_net_total' ||
        boxKey === 'other_barbers_summary' ||
        boxKey.startsWith('caisse_cum_') ||
        boxKey.startsWith('shop_barber_day_') ||
        boxKey.startsWith('monthly_barber_') ||
        boxKey.startsWith('annual_barber_') ||
        boxKey.startsWith('drawer_barber_')
      ) {
        return false;
      }
    }
    return activeBarberId === 'hassan';
  };

  const isBoxVisible = (boxKey?: string): boolean => {
    if (sessionRole !== 'caisse') return true;
    if (isHassanBox(boxKey) && !hassanPinVerifiedInCaisse) return false;
    if (showCaisseAmounts) return true;
    if (boxKey && revealedCards[boxKey]) return true;
    return false;
  };
  const amountsVisible = isBoxVisible();

  const revealAmountsForBarber = (
    targetBarberId: CaisseBarberId,
    mode: 'toggle' | 'reveal' = 'toggle'
  ) => {
    const isTargetHassan = targetBarberId === 'hassan';
    const currentlyShowing = isTargetHassan
      ? hassanPinVerifiedInCaisse && showCaisseAmounts
      : showCaisseAmounts;

    if (mode === 'toggle' && currentlyShowing) {
      setShowCaisseAmounts(false);
      setRevealedCards({});
      setHassanPinVerifiedInCaisse(false);
      return;
    }

    if (isTargetHassan && !hassanPinVerifiedInCaisse) {
      setHassanPinInput('');
      setHassanPinError('');
      setHassanPinModalOpen('global');
      return;
    }

    setShowCaisseAmounts(true);
    setRevealedCards({});
  };

  const handleToggleGlobalCaisseAmounts = () => {
    revealAmountsForBarber(activeBarberId, 'toggle');
  };

  const toggleBoxReveal = (boxKey: string, e: React.MouseEvent) => {
    e.stopPropagation();
    e.preventDefault();
    if (isBoxVisible(boxKey)) {
      if (showCaisseAmounts) {
        setShowCaisseAmounts(false);
      }
      setRevealedCards((prev) => ({ ...prev, [boxKey]: false }));
      if (isHassanBox(boxKey)) {
        setHassanPinVerifiedInCaisse(false);
      }
      return;
    }
    if (isHassanBox(boxKey) && !hassanPinVerifiedInCaisse) {
      setHassanPinInput('');
      setHassanPinError('');
      setHassanPinModalOpen({ boxKey });
      return;
    }
    setRevealedCards((prev) => ({ ...prev, [boxKey]: true }));
  };

  const unlockHassanRevealPin = (rawPin: string): boolean => {
    const masterAcc = roster.find((m) => m.id === 'hassan' || m.role === 'master');
    const expectedPin = (masterAcc?.pin || '').trim();
    if (!expectedPin || rawPin.trim() !== expectedPin) {
      return false;
    }
    setHassanPinVerifiedInCaisse(true);
    if (hassanPinModalOpen === 'global') {
      setShowCaisseAmounts(true);
      setRevealedCards({});
    } else if (hassanPinModalOpen && typeof hassanPinModalOpen === 'object') {
      if ('onSuccess' in hassanPinModalOpen && typeof hassanPinModalOpen.onSuccess === 'function') {
        hassanPinModalOpen.onSuccess();
      } else if ('boxKey' in hassanPinModalOpen) {
        setRevealedCards((prev) => ({ ...prev, [hassanPinModalOpen.boxKey]: true }));
      }
    }
    setHassanPinModalOpen(null);
    setHassanPinInput('');
    setHassanPinError('');
    return true;
  };

  const handleVerifyHassanRevealPin = (e: React.FormEvent) => {
    e.preventDefault();
    if (!unlockHassanRevealPin(hassanPinInput)) {
      setHassanPinError('رمز حسن غير صحيح، يرجى المحاولة مرة أخرى.');
    }
  };

  const formatMAD = (
    val: number | string | undefined | null,
    boxKey?: string
  ): string =>
    isBoxVisible(boxKey)
      ? `${Math.round(Number(val) || 0).toLocaleString('en-US')} MAD`
      : '••• MAD';
  const maskNum = (
    val: number | string | undefined | null,
    boxKey?: string
  ): string =>
    isBoxVisible(boxKey)
      ? Math.round(Number(val) || 0).toLocaleString('en-US')
      : '•••';
  const renderBoxEyeButton = (boxKey: string, compact = false) => {
    if (!canToggleCaissePrivacy) return null;
    const revealed = isBoxVisible(boxKey);
    return (
      <button
        type="button"
        onClick={(e) => toggleBoxReveal(boxKey, e)}
        title={revealed ? 'عوينة: إخفاء الرقم' : 'عوينة: إظهار الرقم'}
        aria-label={revealed ? 'إخفاء الرقم' : 'إظهار الرقم'}
        className={`${
          compact ? 'p-1 rounded-md' : 'p-1.5 rounded-lg'
        } border transition-colors cursor-pointer shrink-0 ${
          revealed && !showCaisseAmounts
            ? 'bg-amber-50 dark:bg-amber-500/20 border-amber-300 dark:border-amber-500/40 text-amber-800 dark:text-amber-300'
            : 'bg-zinc-100/80 dark:bg-zinc-800/80 border-zinc-200 dark:border-zinc-700 text-zinc-500 dark:text-zinc-300 hover:text-amber-600 dark:hover:text-amber-300'
        }`}
      >
        {revealed ? (
          <EyeOff className={compact ? 'w-3 h-3' : 'w-3.5 h-3.5'} />
        ) : (
          <Eye className={compact ? 'w-3 h-3' : 'w-3.5 h-3.5'} />
        )}
      </button>
    );
  };

  // 1-Minute Auto-Return (Caisse/Master -> Barber list) & 1-Minute Auto-Exit (Barber -> Logout)
  const [autoTimerSecondsLeft, setAutoTimerSecondsLeft] = useState<number | null>(null);
  const startPostEntryTimer = () => {
    setAutoTimerSecondsLeft(60);
  };

  // Duplicate amount confirmation modal state (10-minute window check)
  const [duplicateWarning, setDuplicateWarning] = useState<{
    kind: 'income' | 'expense' | 'client_deposit';
    amount: number;
    matchedTimeLabel: string;
    matchedNote?: string;
  } | null>(null);

  // Action Modals ('none' | 'income' | 'expense' | 'float')
  const [openForm, setOpenForm] = useState<'none' | 'income' | 'expense' | 'float'>('none');
  const [incomeEntryKind, setIncomeEntryKind] = useState<'income' | 'client_deposit'>('income');
  const [entryRequestTarget, setEntryRequestTarget] = useState<{
    entry: CaisseEntry;
    kind: 'edit' | 'delete' | 'transfer';
  } | null>(null);
  const [entryRequestAmount, setEntryRequestAmount] = useState<string>('');
  const [entryRequestNote, setEntryRequestNote] = useState<string>('');
  const [entryRequestClientName, setEntryRequestClientName] = useState<string>('');
  const [entryRequestClientPhone, setEntryRequestClientPhone] = useState<string>('');
  const [entryRequestTargetBarberId, setEntryRequestTargetBarberId] = useState<CaisseBarberId | ''>('');
  const [entryRequestAppendTransferTag, setEntryRequestAppendTransferTag] = useState<boolean>(true);
  const [entryRequestReason, setEntryRequestReason] = useState<string>('');
  const [entryRequestBusy, setEntryRequestBusy] = useState<boolean>(false);
  const [requestReviewBusyId, setRequestReviewBusyId] = useState<string | null>(null);
  const [entryRequestsModalOpen, setEntryRequestsModalOpen] = useState<boolean>(false);
  const hassanTabAutoPromptedRef = useRef<boolean>(false);

  // Auto-surface pending requests when opening Hassan's tab ("1 • حسن ايت بومليك")
  useEffect(() => {
    if (sessionRole !== 'caisse' && sessionRole !== 'master') {
      hassanTabAutoPromptedRef.current = false;
      return;
    }
    if (activeBarberId !== 'hassan') {
      hassanTabAutoPromptedRef.current = false;
      return;
    }
    if (!hassanTabAutoPromptedRef.current && pendingEntryRequests.length > 0) {
      hassanTabAutoPromptedRef.current = true;
      setEntryRequestsModalOpen(true);
    }
  }, [sessionRole, activeBarberId, pendingEntryRequests.length]);

  const executePendingEntryRequestDecision = async (
    req: CaisseEntryChangeRequest,
    decision: 'approve' | 'reject'
  ) => {
    setRequestReviewBusyId(req.id);
    try {
      const reviewerLabel =
        sessionRole === 'master' ? staffName : 'حسن ايت بومليك (تأكيد لاكيس)';
      if (decision === 'approve') {
        await approveCaisseEntryChangeRequest({
          request: req,
          entry: entries.find((e) => e.id === req.entryId),
          reviewedBy: reviewerLabel,
          rosterMembers: roster,
        });
        const isTransfer = Boolean(
          req.requestKind === 'edit' &&
            req.proposedBarberId &&
            req.proposedBarberId !== req.barberId
        );
        showToast(
          req.requestKind === 'delete'
            ? 'تم حذف العملية والموافقة على الطلب ✓'
            : isTransfer
            ? 'تم تحويل العملية والموافقة على الطلب ✓'
            : 'تم تعديل العملية والموافقة على الطلب ✓',
          '',
          'success'
        );
      } else {
        await rejectCaisseEntryChangeRequest({
          requestId: req.id,
          reviewedBy: reviewerLabel,
        });
        showToast('تم رفض الطلب', '', 'info');
      }
    } catch (err) {
      console.error('Failed to process caisse entry request:', err);
      showToast(
        decision === 'approve' ? 'تعذر تنفيذ الموافقة' : 'تعذر رفض الطلب',
        '',
        'warning'
      );
    } finally {
      setRequestReviewBusyId(null);
    }
  };

  const handlePendingEntryRequestAction = (
    req: CaisseEntryChangeRequest,
    decision: 'approve' | 'reject'
  ) => {
    if (sessionRole === 'master' || hassanPinVerifiedInCaisse) {
      void executePendingEntryRequestDecision(req, decision);
      return;
    }
    setHassanPinInput('');
    setHassanPinError('');
    setHassanPinModalOpen({
      onSuccess: () => {
        void executePendingEntryRequestDecision(req, decision);
      },
    });
  };

  const openEntryRequestModal = (
    entry: CaisseEntry,
    kind: 'edit' | 'delete' | 'transfer'
  ) => {
    setEntryRequestTarget({ entry, kind });
    setEntryRequestAmount(String(entry.amountPaidMAD || 0));
    setEntryRequestNote(entry.note || '');
    setEntryRequestClientName(entry.clientName || '');
    setEntryRequestClientPhone(entry.clientPhone || '');
    setEntryRequestReason('');
    if (kind === 'transfer') {
      const fromMeta = getCaisseBarberMeta(entry.barberId, roster);
      const candidate =
        activeCaisseBarbers.find((b) => b.id !== fromMeta.id) ||
        allCaisseBarbers.find((b) => b.id !== fromMeta.id);
      setEntryRequestTargetBarberId(candidate?.id || '');
      setEntryRequestAppendTransferTag(true);
    } else {
      setEntryRequestTargetBarberId('');
    }
  };

  const openQuickIncomeForm = (
    withCredit = false,
    kind: 'income' | 'client_deposit' = 'income'
  ) => {
    setDuplicateWarning(null);
    setIncomeEntryKind(kind);
    setHasCreditToggle(kind === 'client_deposit' ? false : withCredit);
    setIncomePaymentMethod('cash');
    setCaisseClientPickerOpen(kind === 'client_deposit');
    setCaisseClientSearch('');
    setOpenForm('income');
  };

  const openFloatModal = (mode: 'add' | 'return' = 'add') => {
    setDuplicateWarning(null);
    setFloatMode(mode);
    setOpenForm('float');
  };

  useEffect(() => {
    if (autoTimerSecondsLeft === null) return;
    if (autoTimerSecondsLeft <= 0) {
      pendingBarberKeyRef.current = null;
      setAutoTimerSecondsLeft(null);
      setOpenForm('none');
      setDrillModal(null);
      setSelectedDrillEntry(null);
      setDrawerModalOpen(false);
      setEditingEntry(null);
      setConfirmDeleteEntry(null);
      setTransferEntry(null);
      setPayoutConfirmOpen(false);
      setDuplicateWarning(null);
      setHassanPinModalOpen(null);
      setHassanPinVerifiedInCaisse(false);
      setShowCaisseAmounts(false);
      setRevealedCards({});
      setBalanceAdjustModalOpen(false);
      setNegativePayoutPrompt(null);
      setCalculatorOpen(false);
      setEffectiveCihOpen(false);
      setEntryRequestTarget(null);
      setEntryRequestsModalOpen(false);
      setCaisseCreditProfileKey(null);
      if (sessionRole === 'barber') {
        onAutoExitBarberSession?.();
      } else {
        setSelectedBarberId('');
      }
      return;
    }
    const timerId = window.setTimeout(() => {
      setAutoTimerSecondsLeft((prev) => (prev !== null ? prev - 1 : null));
    }, 1000);
    return () => window.clearTimeout(timerId);
  }, [autoTimerSecondsLeft, sessionRole, onAutoExitBarberSession]);

  // Income form state ("حطيت في المجر") — ZERO blocking validation on services or clientName
  const [selectedServiceIds, setSelectedServiceIds] = useState<string[]>([]);
  const [amountPaidInput, setAmountPaidInput] = useState<string>('');
  const [incomeNote, setIncomeNote] = useState<string>('');
  const [hasCreditToggle, setHasCreditToggle] = useState<boolean>(false);
  const [agreedTotalInput, setAgreedTotalInput] = useState<string>('');
  const [creditClientName, setCreditClientName] = useState<string>('');
  const [creditClientPhone, setCreditClientPhone] = useState<string>('');
  const [creditExpectedDate, setCreditExpectedDate] = useState<string>('');
  const [incomePaymentMethod, setIncomePaymentMethod] = useState<PaymentMethod>('cash');
  const [incomeSubmitting, setIncomeSubmitting] = useState<boolean>(false);
  const [caisseClientPickerOpen, setCaisseClientPickerOpen] = useState<boolean>(false);
  const [caisseClientSearch, setCaisseClientSearch] = useState<string>('');

  const incomeFormScrollRef = useRef<HTMLFormElement | null>(null);
  const creditFormContainerRef = useRef<HTMLDivElement | null>(null);
  const creditAmountFieldRef = useRef<HTMLInputElement | null>(null);

  // Smoothly scroll directly down to the credit form fields whenever Credit ("الكريدي") is selected
  useEffect(() => {
    if (openForm !== 'income' || !hasCreditToggle) {
      if (openForm !== 'income' || incomeEntryKind !== 'client_deposit') {
        setCaisseClientPickerOpen(false);
        setCaisseClientSearch('');
      }
      return;
    }
    let rafId = 0;
    const timerId = window.setTimeout(() => {
      rafId = window.requestAnimationFrame(() => {
        const containerEl = incomeFormScrollRef.current;
        const targetEl = creditFormContainerRef.current;
        if (containerEl && targetEl) {
          const rectC = containerEl.getBoundingClientRect();
          const rectT = targetEl.getBoundingClientRect();
          const nextTop = Math.max(0, containerEl.scrollTop + (rectT.top - rectC.top) - 16);
          try {
            if (typeof containerEl.scrollTo === 'function') {
              containerEl.scrollTo({ top: nextTop, behavior: 'smooth' });
            } else {
              containerEl.scrollTop = nextTop;
            }
          } catch {
            containerEl.scrollTop = nextTop;
          }
        } else if (containerEl) {
          const targetTop = Math.max(0, containerEl.scrollHeight - containerEl.clientHeight);
          containerEl.scrollTop = targetTop;
        } else if (targetEl) {
          try {
            targetEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
          } catch {
            // Ignore scroll fallback
          }
        }
        if (creditAmountFieldRef.current) {
          try {
            creditAmountFieldRef.current.focus({ preventScroll: true });
          } catch {
            creditAmountFieldRef.current.focus();
          }
        }
      });
    }, 60);
    return () => {
      window.clearTimeout(timerId);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [openForm, hasCreditToggle]);

  // Expense form state ("هزيت الفلوس")
  const [expenseAmount, setExpenseAmount] = useState<string>('');
  const [expenseNote, setExpenseNote] = useState<string>('');
  const [expenseSubmitting, setExpenseSubmitting] = useState<boolean>(false);

  // Float form state ("الصرف — فلوس الفكة في المجر")
  const [floatMode, setFloatMode] = useState<'add' | 'return'>('add');
  const [floatAmount, setFloatAmount] = useState<string>('');
  const [floatNote, setFloatNote] = useState<string>('');
  const [floatSubmitting, setFloatSubmitting] = useState<boolean>(false);

  // Expandable single-line transaction rows
  const [expandedEntryIds, setExpandedEntryIds] = useState<Record<string, boolean>>({});
  const [txScopeFilter, setTxScopeFilter] = useState<'open_daily' | 'day' | 'cycle' | 'all'>('open_daily');

  // Open Credits list: collapsed by default inside لاكيس الصالون when حسن ايت بومليك is selected (expands on click)
  const isHassanSelectedInCaisse =
    sessionRole === 'caisse' &&
    Boolean(activeBarberId) &&
    (activeBarberId === 'hassan' || Boolean(activeBarberMeta?.isOwner));
  const [openCreditsExpanded, setOpenCreditsExpanded] = useState<boolean>(
    () => !isHassanSelectedInCaisse
  );
  const [txLogExpanded, setTxLogExpanded] = useState<boolean>(
    () => !isHassanSelectedInCaisse
  );
  const [otherBarbersMobileOpen, setOtherBarbersMobileOpen] = useState<boolean>(true);
  const [openCreditsSearch, setOpenCreditsSearch] = useState<string>('');
  const [txLogSearch, setTxLogSearch] = useState<string>('');
  const [cycleSearch, setCycleSearch] = useState<string>('');
  const [archiveSearch, setArchiveSearch] = useState<string>('');
  useEffect(() => {
    setOpenCreditsExpanded(!isHassanSelectedInCaisse);
    setTxLogExpanded(!isHassanSelectedInCaisse);
  }, [isHassanSelectedInCaisse, activeBarberId]);

  // Repayment inline state + Pay/Clear settlement request state
  const [repayingEntryId, setRepayingEntryId] = useState<string | null>(null);
  const [repayAmountInput, setRepayAmountInput] = useState<string>('');
  const [repayPaymentMethod, setRepayPaymentMethod] = useState<PaymentMethod>('cash');
  const [repayBusy, setRepayBusy] = useState<boolean>(false);
  const [settleReqEntryId, setSettleReqEntryId] = useState<string | null>(null);
  const [settleReqAction, setSettleReqAction] = useState<'pay' | 'clear'>('pay');
  const [settleReqPaymentMethod, setSettleReqPaymentMethod] = useState<PaymentMethod>('cash');
  const [settleReqAmountInput, setSettleReqAmountInput] = useState<string>('');
  const [settleReqNoteInput, setSettleReqNoteInput] = useState<string>('');
  const [settleReqBusy, setSettleReqBusy] = useState<boolean>(false);
  // Manual credit record inline repayment & request states
  const [repayingManualId, setRepayingManualId] = useState<string | null>(null);
  const [repayManualAmountInput, setRepayManualAmountInput] = useState<string>('');
  const [repayManualPaymentMethod, setRepayManualPaymentMethod] = useState<PaymentMethod>('cash');
  const [repayManualBusy, setRepayManualBusy] = useState<boolean>(false);
  const [settleReqManualId, setSettleReqManualId] = useState<string | null>(null);
  const [settleReqManualAction, setSettleReqManualAction] = useState<'pay' | 'clear'>('pay');
  const [settleReqManualPaymentMethod, setSettleReqManualPaymentMethod] = useState<PaymentMethod>('cash');
  const [settleReqManualAmountInput, setSettleReqManualAmountInput] = useState<string>('');
  const [settleReqManualNoteInput, setSettleReqManualNoteInput] = useState<string>('');
  const [settleReqManualBusy, setSettleReqManualBusy] = useState<boolean>(false);
  const [expandedCreditTxLogIds, setExpandedCreditTxLogIds] = useState<Record<string, boolean>>({});
  const [caisseCreditProfileKey, setCaisseCreditProfileKey] = useState<string | null>(null);
  const [caisseCreditProfileInitialTab, setCaisseCreditProfileInitialTab] = useState<'add' | 'request'>('add');

  // Master Admin commission edit, period commission overrides & cycle payout confirmation
  const [commissionInput, setCommissionInput] = useState<string>('50');
  const [commissionBusy, setCommissionBusy] = useState<boolean>(false);
  const [commissionPeriodPanelOpen, setCommissionPeriodPanelOpen] = useState<boolean>(false);
  const [newPctScope, setNewPctScope] = useState<'month' | 'date_range'>('date_range');
  const [newPctMonth, setNewPctMonth] = useState<string>(() =>
    getSalonBusinessDate().slice(0, 7)
  );
  const [newPctStartDate, setNewPctStartDate] = useState<string>(() => getSalonBusinessDate());
  const [newPctEndDate, setNewPctEndDate] = useState<string>(() => getSalonBusinessDate());
  const [newPctValue, setNewPctValue] = useState<string>('50');
  const [newPctLabel, setNewPctLabel] = useState<string>('');

  // Master Daily Intake Close & Multi-Scope Cycle/Period Settlement
  const [dailyIntakeCloseBusy, setDailyIntakeCloseBusy] = useState<boolean>(false);
  const [dailySettlePickerOpen, setDailySettlePickerOpen] = useState<boolean>(false);
  const [dailySettleSelectedIds, setDailySettleSelectedIds] = useState<string[]>(['hassan']);
  const [dailySettleConfirmMode, setDailySettleConfirmMode] = useState<'single' | 'all' | null>(null);
  const [payoutConfirmOpen, setPayoutConfirmOpen] = useState<boolean>(false);
  const [payoutTargetMode, setPayoutTargetMode] = useState<'single' | 'all_barbers'>('all_barbers');
  const [payoutScope, setPayoutScope] = useState<'full_open' | 'month' | 'custom_range'>('full_open');
  const [payoutMonth, setPayoutMonth] = useState<string>(() =>
    getSalonBusinessDate().slice(0, 7)
  );
  const [payoutStartDate, setPayoutStartDate] = useState<string>(() =>
    `${getSalonBusinessDate().slice(0, 7)}-01`
  );
  const [payoutEndDate, setPayoutEndDate] = useState<string>(() => getSalonBusinessDate());
  const [payoutNote, setPayoutNote] = useState<string>('');
  const [payoutBusy, setPayoutBusy] = useState<boolean>(false);

  // Daily Per-Barber Master Note & Barber Reply
  const [masterNoteInput, setMasterNoteInput] = useState<string>('');
  const [masterNoteBusy, setMasterNoteBusy] = useState<boolean>(false);
  const [barberReplyInput, setBarberReplyInput] = useState<string>('');
  const [barberReplyBusy, setBarberReplyBusy] = useState<boolean>(false);

  // Transaction / Credit Edit Modal & Delete Confirmation states
  const [editingEntry, setEditingEntry] = useState<CaisseEntry | null>(null);
  const [editBarberId, setEditBarberId] = useState<CaisseBarberId>('hassan');
  const [editType, setEditType] = useState<CaisseEntryType>('income');
  const [editAdjustmentDirection, setEditAdjustmentDirection] = useState<'credit' | 'debit'>('credit');
  const [editPaid, setEditPaid] = useState<string>('');
  const [editCreditRem, setEditCreditRem] = useState<string>('');
  const [editClientName, setEditClientName] = useState<string>('');
  const [editClientPhone, setEditClientPhone] = useState<string>('');
  const [editRepayDate, setEditRepayDate] = useState<string>('');
  const [editNote, setEditNote] = useState<string>('');
  const [editDate, setEditDate] = useState<string>('');
  const [editPaymentMethod, setEditPaymentMethod] = useState<PaymentMethod>('cash');
  const [editBusy, setEditBusy] = useState<boolean>(false);
  const [confirmDeleteEntry, setConfirmDeleteEntry] = useState<CaisseEntry | null>(null);
  const [deleteEntryBusy, setDeleteEntryBusy] = useState<boolean>(false);
  const [transferEntry, setTransferEntry] = useState<CaisseEntry | null>(null);
  const [transferTargetBarberId, setTransferTargetBarberId] = useState<CaisseBarberId>('');
  const [transferNoteInput, setTransferNoteInput] = useState<string>('');
  const [transferAppendTag, setTransferAppendTag] = useState<boolean>(true);
  const [transferBusy, setTransferBusy] = useState<boolean>(false);
  const [confirmDeleteCycle, setConfirmDeleteCycle] =
    useState<import('../types').CaisseCycleSettlement | null>(null);
  const [deleteCycleBusy, setDeleteCycleBusy] = useState<boolean>(false);

  // Interactive Day Card Detail Modal (lists all "حط" & "هز" for a barber+date; Master Admin full CRUD even on "مغلق" days)
  const [dayDetailTarget, setDayDetailTarget] = useState<{
    barberId: CaisseBarberId;
    date: string;
  } | null>(null);
  const [dayDetailSearch, setDayDetailSearch] = useState<string>('');
  const [dayModalAddType, setDayModalAddType] = useState<'income' | 'expense' | 'credit_repayment'>('income');
  const [dayModalAddAmount, setDayModalAddAmount] = useState<string>('');
  const [dayModalAddNote, setDayModalAddNote] = useState<string>('');
  const [dayModalAddClientName, setDayModalAddClientName] = useState<string>('');
  const [dayModalPaymentMethod, setDayModalPaymentMethod] = useState<PaymentMethod>('cash');
  const [dayModalAddBusy, setDayModalAddBusy] = useState<boolean>(false);

  // Transaction Device / Account Origin Inspector Modal
  const [inspectOriginEntry, setInspectOriginEntry] = useState<CaisseEntry | null>(null);

  // Master-Only Isolated Barber Balance Adjust / Clear Negative Modal
  const [balanceAdjustModalOpen, setBalanceAdjustModalOpen] = useState<boolean>(false);
  const [balanceAdjustMode, setBalanceAdjustMode] = useState<'zero_negative' | 'set_target' | 'delta'>('zero_negative');
  const [balanceAdjustDirection, setBalanceAdjustDirection] = useState<'credit' | 'debit'>('credit');
  const [balanceAdjustAmount, setBalanceAdjustAmount] = useState<string>('');
  const [balanceAdjustNote, setBalanceAdjustNote] = useState<string>('');
  const [balanceAdjustDate, setBalanceAdjustDate] = useState<string>(() => getSalonBusinessDate());
  const [balanceAdjustBusy, setBalanceAdjustBusy] = useState<boolean>(false);

  // Non-Hassan Barber Balance Return / Top-Up Modal ("+ إرجاع سحب / إضافة للرصيد")
  const [balanceReturnModalOpen, setBalanceReturnModalOpen] = useState<boolean>(false);
  const [balanceReturnAmount, setBalanceReturnAmount] = useState<string>('');
  const [balanceReturnNote, setBalanceReturnNote] = useState<string>('');
  const [balanceReturnBusy, setBalanceReturnBusy] = useState<boolean>(false);

  // Monthly Settlement Balance Resolution Prompt Modal (handles BOTH unpaid positive remaining & negative shortfall)
  const [negativePayoutPrompt, setNegativePayoutPrompt] = useState<{
    mode: 'single' | 'all_barbers';
    scope: 'full_open' | 'month' | 'custom_range';
    barbers: Array<{
      barberId: CaisseBarberId;
      arName: string;
      negativeAmountMAD: number; // exact barberNetOwedMAD (negative OR positive unpaid)
      balanceKind: 'negative_shortfall' | 'positive_unpaid';
      cycleBalance: BarberCycleBalance;
      periodStartDate?: string;
      periodEndDate?: string;
    }>;
    resolutions: Record<string, 'cleared' | 'carried_forward'>;
    paidNowInputs: Record<string, string>;
  } | null>(null);

  // Manual Monthly & Annual Report States (no calendar-date auto-reset)
  const [selectedMonthlyReportId, setSelectedMonthlyReportId] = useState<string | null>(null);
  const [selectedAnnualReportId, setSelectedAnnualReportId] = useState<string | null>(null);
  const [showCalendarMonthRef, setShowCalendarMonthRef] = useState<boolean>(false);
  const [showCalendarYearRef, setShowCalendarYearRef] = useState<boolean>(false);
  const [annualSettleModalOpen, setAnnualSettleModalOpen] = useState<boolean>(false);
  const [annualSettleNote, setAnnualSettleNote] = useState<string>('');
  const [annualSettleBusy, setAnnualSettleBusy] = useState<boolean>(false);
  const [confirmDeletePeriodReport, setConfirmDeletePeriodReport] =
    useState<CaissePeriodReport | null>(null);
  const [deletePeriodReportBusy, setDeletePeriodReportBusy] = useState<boolean>(false);

  // Master Accountant Sub-tabs ('periods' | 'annual' | 'settlements' | 'trial' | 'archives' | 'cycles')
  const [accountantTab, setAccountantTab] = useState<
    'periods' | 'annual' | 'settlements' | 'trial' | 'archives' | 'cycles'
  >('periods');

  // Isolated Settlements & Trial Filter States
  const [settlementTypeFilter, setSettlementTypeFilter] = useState<'all' | 'daily' | 'cycle' | 'flagged'>('all');
  const [settlementBarberFilter, setSettlementBarberFilter] = useState<string>('all');
  const [trialSearch, setTrialSearch] = useState<string>('');
  const [trialEntriesExpanded, setTrialEntriesExpanded] = useState<boolean>(false);
  const [dayStripSearch, setDayStripSearch] = useState<string>('');
  const [showAllDaysInStrip, setShowAllDaysInStrip] = useState<boolean>(false);
  const [auditRebucketedOpen, setAuditRebucketedOpen] = useState<boolean>(false);
  const [auditManualOpen, setAuditManualOpen] = useState<boolean>(true);
  const [auditLegacyOpen, setAuditLegacyOpen] = useState<boolean>(false);
  const [inlineFixDates, setInlineFixDates] = useState<Record<string, string>>({});
  const [inlineFixBusyId, setInlineFixBusyId] = useState<string | null>(null);
  const [isSyncingServerDates, setIsSyncingServerDates] = useState<boolean>(false);
  const [, startUiTransition] = useTransition();

  const scrollToAuditSection = (id: string) => {
    setTimeout(() => {
      const el = document.getElementById(id);
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 60);
  };

  // Read-only audit across ALL caisse entries, archives, daily settlements, and cycles (ZERO Firestore writes/deletes)
  const timestampAudit = useMemo(
    () =>
      computeClockSkewAndArchiveAudit({
        entries,
        archivesMap,
        settlementsMap,
        cycles,
        rosterMembers: roster,
      }),
    [entries, archivesMap, settlementsMap, cycles, roster]
  );

  const handlePersistServerDates = async () => {
    if (isSyncingServerDates || sessionRole !== 'master') return;
    setIsSyncingServerDates(true);
    try {
      const res = await persistServerDateCorrectionsToFirestore({
        entries,
        settlementsMap,
        cycles,
        settingsMap,
        rosterMembers: roster,
      });
      const total = res.updatedEntries + res.updatedSettlements + res.updatedCycles;
      if (total > 0) {
        showToast(
          `تم تصحيح وحفظ ${total} سجل بتوقيت السيرفر ✓`,
          `عمليات: ${res.updatedEntries} · تصفيات يومية: ${res.updatedSettlements} · دورات: ${res.updatedCycles}`,
          'success'
        );
      } else {
        showToast('جميع السجلات التي فيها وقت سيرفر مصحّحة بالفعل ✓', '', 'success');
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'تعذر حفظ التصحيح';
      showToast('تعذر تصحيح التواريخ', msg, 'warning');
    } finally {
      setIsSyncingServerDates(false);
    }
  };

  const handleSaveInlineEntryDate = async (entry: CaisseEntry) => {
    if (sessionRole !== 'master' || inlineFixBusyId) return;
    const chosen = (
      inlineFixDates[entry.id] ??
      (getAuthoritativeCaisseEntryDate(entry) >= '2026-01-01'
        ? getAuthoritativeCaisseEntryDate(entry)
        : businessTodayStr)
    ).trim();
    if (!chosen || !/^\d{4}-\d{2}-\d{2}$/.test(chosen)) {
      showToast('اختر تاريخاً صحيحاً أولاً', '', 'warning');
      return;
    }
    setInlineFixBusyId(entry.id);
    try {
      await correctSingleCaisseEntryDate({ entry, newDate: chosen });
      showToast(
        `تم تصحيح تاريخ العملية وحفظه ✓`,
        `${getCaisseBarberMeta(entry.barberId, roster).arName} · ${formatMAD(entry.amountPaidMAD)} ← ${formatDateDMY(chosen)}`,
        'success'
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'تعذر حفظ التاريخ';
      showToast('تعذر تصحيح التاريخ', msg, 'warning');
    } finally {
      setInlineFixBusyId(null);
    }
  };

  const formatEntryTypeShortAr = (type: CaisseEntry['type'], adjDir?: string): string => {
    if (type === 'income') return 'حط (مدخول)';
    if (type === 'credit_repayment') return 'خلاص كريدي';
    if (type === 'expense') return 'هز (سحب)';
    if (type === 'barber_balance_return') return 'رجع للحساب';
    if (type === 'float_adjustment') return 'إضافة الصرف';
    if (type === 'float_return') return 'رجوع الصرف';
    if (type === 'client_deposit') return 'رصيد زبون';
    if (type === 'barber_adjustment') return adjDir === 'debit' ? 'خصم/تعديل' : 'إضافة لحسابه';
    return type;
  };

  // Audit of all 2009-* / clock-skewed returns & credits back to each barber's account (computed only on Archives tab)
  const barberReturnsFrom2009 = useMemo(() => {
    if (accountantTab !== 'archives') return [];
    const byBarber = new Map<
      string,
      {
        barberId: string;
        arName: string;
        balanceReturnMAD: number;
        floatReturnMAD: number;
        adjustmentNetMAD: number;
        creditRepayMAD: number;
        creditedByServerCount: number;
        manualPendingCount: number;
        entries: CaisseEntry[];
      }
    >();
    const returnTypes = new Set([
      'barber_balance_return',
      'float_return',
      'barber_adjustment',
      'credit_repayment',
    ]);
    for (const e of entries) {
      if (!returnTypes.has(e.type)) continue;
      if (!isCaisseEntryClockSkewed(e)) continue;
      const bId = resolveCaisseBarberId(e.barberId, e.barberName, roster);
      let row = byBarber.get(bId);
      if (!row) {
        row = {
          barberId: bId,
          arName: getCaisseBarberMeta(bId, roster).arName,
          balanceReturnMAD: 0,
          floatReturnMAD: 0,
          adjustmentNetMAD: 0,
          creditRepayMAD: 0,
          creditedByServerCount: 0,
          manualPendingCount: 0,
          entries: [],
        };
        byBarber.set(bId, row);
      }
      const amt = Number(e.amountPaidMAD) || 0;
      if (e.type === 'barber_balance_return') row.balanceReturnMAD += amt;
      else if (e.type === 'float_return') row.floatReturnMAD += amt;
      else if (e.type === 'credit_repayment') row.creditRepayMAD += amt;
      else if (e.type === 'barber_adjustment') {
        row.adjustmentNetMAD += e.adjustmentDirection === 'debit' ? -amt : amt;
      }
      if (hasReliableServerTimestamp(e) || getAuthoritativeCaisseEntryDate(e) >= '2026-01-01') {
        row.creditedByServerCount += 1;
      } else {
        row.manualPendingCount += 1;
      }
      row.entries.push(e);
    }
    return Array.from(byBarber.values()).sort(
      (a, b) =>
        b.balanceReturnMAD +
        b.creditRepayMAD +
        b.floatReturnMAD -
        (a.balanceReturnMAD + a.creditRepayMAD + a.floatReturnMAD)
    );
  }, [accountantTab, entries, roster]);

  // Exact Last Settlement per barber + combined totals with currently open cycle (computed only when visible)
  const lastSettlementTotals = useMemo(() => {
    if (accountantTab !== 'archives' && accountantTab !== 'periods') {
      return {
        perBarber: [],
        totalLastCycleCollectedMAD: 0,
        totalLastCycleShopMAD: 0,
        totalLastCycleBarberPaidMAD: 0,
        totalLastCycleExpensesMAD: 0,
        totalCombinedIncomeMAD: 0,
        totalCombinedShopMAD: 0,
        totalOpenReturnMAD: 0,
      };
    }
    const perBarber = allCaisseBarbers.map((b) => {
      const bCycles = cycles
        .filter((c) => matchesCaisseBarber(c.barberId, c.barberName, b.id, roster))
        .sort((a, z) => {
          const ka = getAuthoritativeCycleDates(a).serverIso || a.settledThroughIso || '';
          const kz = getAuthoritativeCycleDates(z).serverIso || z.settledThroughIso || '';
          return kz.localeCompare(ka);
        });
      const latestCycle = bCycles[0] || null;
      const latestCycleResolved = latestCycle ? getAuthoritativeCycleDates(latestCycle) : null;

      const bDaily = Object.values(settlementsMap)
        .filter((s) => matchesCaisseBarber(s.barberId, s.barberName, b.id, roster))
        .sort((a, z) => {
          const ka = getAuthoritativeSettlementServerIso(a) || getAuthoritativeSettlementDate(a);
          const kz = getAuthoritativeSettlementServerIso(z) || getAuthoritativeSettlementDate(z);
          return kz.localeCompare(ka);
        });
      const latestDaily = bDaily[0] || null;

      const openBal = computeBarberCycleBalance(
        b.id,
        entries,
        settingsMap,
        cycles,
        businessTodayStr,
        manualCredits,
        roster
      );

      const cycleCollectedMAD = Math.round(Number(latestCycle?.totalCollectedMAD) || 0);
      const cycleShopMAD = Math.round(Number(latestCycle?.shopShareMAD) || 0);
      const cycleBarberPaidMAD = Math.round(Number(latestCycle?.barberSharePaidMAD) || 0);
      const cycleExpensesMAD = Math.round(Number(latestCycle?.expensesMAD) || 0);

      const dailyCollectedMAD = latestDaily
        ? Math.round(getAuthoritativeSettlementCollectedMAD(latestDaily))
        : 0;
      const dailyDate = latestDaily ? getAuthoritativeSettlementDate(latestDaily) : '';

      return {
        barberId: b.id,
        arName: b.arName,
        latestCycleDate:
          latestCycleResolved?.settledThroughDate || latestCycle?.settledThroughDate || '',
        cycleCollectedMAD,
        cycleShopMAD,
        cycleBarberPaidMAD,
        cycleExpensesMAD,
        dailyDate,
        dailyCollectedMAD,
        openIncomeMAD: openBal.incomeMAD,
        openShopMAD: openBal.shopShareMAD,
        openBarberOwedMAD: openBal.barberNetOwedMAD,
        openExpensesMAD: openBal.expensesMAD,
        openReturnMAD: openBal.balanceReturnMAD,
        combinedIncomeWithLastCycleMAD: openBal.incomeMAD + cycleCollectedMAD,
        combinedShopWithLastCycleMAD: openBal.shopShareMAD + cycleShopMAD,
      };
    });
    return {
      perBarber,
      totalLastCycleCollectedMAD: perBarber.reduce((s, r) => s + r.cycleCollectedMAD, 0),
      totalLastCycleShopMAD: perBarber.reduce((s, r) => s + r.cycleShopMAD, 0),
      totalLastCycleBarberPaidMAD: perBarber.reduce((s, r) => s + r.cycleBarberPaidMAD, 0),
      totalLastCycleExpensesMAD: perBarber.reduce((s, r) => s + r.cycleExpensesMAD, 0),
      totalCombinedIncomeMAD: perBarber.reduce((s, r) => s + r.combinedIncomeWithLastCycleMAD, 0),
      totalCombinedShopMAD: perBarber.reduce((s, r) => s + r.combinedShopWithLastCycleMAD, 0),
      totalOpenReturnMAD: perBarber.reduce((s, r) => s + r.openReturnMAD, 0),
    };
  }, [accountantTab, allCaisseBarbers, cycles, settlementsMap, entries, settingsMap, businessTodayStr, manualCredits, roster]);

  // Services available for the active barber (filters out hidden services, price-hidden inside Caisse)
  const barberServices = useMemo(
    () =>
      activeBarberId
        ? getBarberSelectableServices(
            activeBarberId,
            profilesMap,
            shopPricingConfig,
            businessTodayStr
          )
        : [],
    [activeBarberId, profilesMap, shopPricingConfig, businessTodayStr]
  );

  // Base Commission & Date-Effective Commission sync
  const baseCommissionPct = activeBarberId
    ? getEffectiveCommissionPercent(activeBarberId, settingsMap)
    : 50;
  const effectivePct = activeBarberId
    ? getEffectiveCommissionPercentForDate(activeBarberId, selectedDate, settingsMap)
    : 50;
  const activePeriodOverrides = useMemo(
    () => (activeBarberId ? settingsMap[activeBarberId]?.periodOverrides || [] : []),
    [activeBarberId, settingsMap]
  );

  useEffect(() => {
    setCommissionInput(String(baseCommissionPct));
    setNewPctValue(String(baseCommissionPct));
  }, [baseCommissionPct, activeBarberId]);

  // Daily Note sync for activeBarberId + selectedDate
  const currentDailyNoteKey = activeBarberId ? `${activeBarberId}_${selectedDate}` : '';
  const currentDailyNote = currentDailyNoteKey ? dailyNotesMap[currentDailyNoteKey] : undefined;

  useEffect(() => {
    setMasterNoteInput(currentDailyNote?.masterNote || '');
    setBarberReplyInput(currentDailyNote?.barberReply || '');
  }, [currentDailyNoteKey, currentDailyNote?.masterNote, currentDailyNote?.barberReply]);

  // Day Stats & Cumulative Open Cycle Balance (never auto-resets at 00:00 or 03:00!)
  const selectedDayStats = useMemo(
    () =>
      activeBarberId
        ? computeBarberDayStats(activeBarberId, selectedDate, entries, effectivePct, roster)
        : {
            barberId: 'hassan',
            date: selectedDate,
            incomeMAD: 0,
            directIncomeMAD: 0,
            repaymentIncomeMAD: 0,
            onlineBankIncomeMAD: 0,
            cashIncomeMAD: 0,
            clientDepositMAD: 0,
            cashClientDepositMAD: 0,
            onlineBankClientDepositMAD: 0,
            creditsIssuedMAD: 0,
            grossExpensesMAD: 0,
            balanceReturnMAD: 0,
            expensesMAD: 0,
            floatInMAD: 0,
            floatOutMAD: 0,
            floatMAD: 0,
            barberAdjustmentMAD: 0,
            commissionPercent: 50,
            extraPercentAbove50: 0,
            barberGrossShareMAD: 0,
            barberNetShareMAD: 0,
            shopShareMAD: 0,
            drawerCashMAD: 0,
            entryCount: 0,
          },
    [activeBarberId, selectedDate, entries, effectivePct, roster]
  );

  const selectedDaySettlement = activeBarberId
    ? findBarberDaySettlement(activeBarberId, selectedDate, settlementsMap, roster)
    : undefined;

  const isLiveOpenDailyView = selectedDate === businessTodayStr;

  const activeBarberOpenDailyStats = useMemo(
    () =>
      activeBarberId
        ? computeBarberOpenDailyStats({
            barberId: activeBarberId,
            entries,
            settingsMap,
            settlementsMap,
            cycles,
            rosterMembers: roster,
            referenceDate: businessTodayStr,
          })
        : {
            barberId: 'hassan',
            date: businessTodayStr,
            incomeMAD: 0,
            directIncomeMAD: 0,
            repaymentIncomeMAD: 0,
            onlineBankIncomeMAD: 0,
            cashIncomeMAD: 0,
            clientDepositMAD: 0,
            cashClientDepositMAD: 0,
            onlineBankClientDepositMAD: 0,
            creditsIssuedMAD: 0,
            grossExpensesMAD: 0,
            balanceReturnMAD: 0,
            expensesMAD: 0,
            floatInMAD: 0,
            floatOutMAD: 0,
            floatMAD: 0,
            barberAdjustmentMAD: 0,
            commissionPercent: 50,
            extraPercentAbove50: 0,
            barberGrossShareMAD: 0,
            barberNetShareMAD: 0,
            shopShareMAD: 0,
            drawerCashMAD: 0,
            entryCount: 0,
            lastDailyCloseIso: null,
            lastDailyCloseDate: null,
            lastClosedIncomeMAD: 0,
            lastClosedExpensesMAD: 0,
            lastClosedShopShareMAD: 0,
            isDailySettledClean: false,
            includedDates: [] as string[],
            isMultiDayWindow: false,
            hasClockSkew: false,
            openEntries: [] as CaisseEntry[],
          },
    [activeBarberId, entries, settingsMap, settlementsMap, cycles, roster, businessTodayStr]
  );

  // Authoritative daily stats:
  // - On live view (`selectedDate === businessTodayStr`), read directly from `activeBarberOpenDailyStats` (anchored to last "تصفية الحساب اليومي", resets cleanly to 0 on daily settlement).
  // - When inspecting a historical past date, read that date's stats cleanly.
  const displayedDayIntakeStats = useMemo(() => {
    if (isLiveOpenDailyView) {
      return {
        isIntakeClosed: activeBarberOpenDailyStats.isDailySettledClean,
        hasAnyDailyClose: Boolean(activeBarberOpenDailyStats.lastDailyCloseIso),
        lastDailyCloseDate: activeBarberOpenDailyStats.lastDailyCloseDate,
        displayedIncomeMAD: activeBarberOpenDailyStats.incomeMAD,
        displayedOnlineBankMAD: activeBarberOpenDailyStats.onlineBankIncomeMAD,
        displayedCashIncomeMAD: activeBarberOpenDailyStats.cashIncomeMAD,
        displayedClientDepositMAD: activeBarberOpenDailyStats.clientDepositMAD,
        displayedCashClientDepositMAD: activeBarberOpenDailyStats.cashClientDepositMAD,
        displayedOnlineBankClientDepositMAD: activeBarberOpenDailyStats.onlineBankClientDepositMAD,
        displayedExpensesMAD: activeBarberOpenDailyStats.expensesMAD,
        displayedBalanceReturnMAD: activeBarberOpenDailyStats.balanceReturnMAD,
        displayedFloatInMAD: activeBarberOpenDailyStats.floatInMAD,
        displayedFloatOutMAD: activeBarberOpenDailyStats.floatOutMAD,
        displayedFloatMAD: activeBarberOpenDailyStats.floatMAD,
        displayedShopShareMAD: activeBarberOpenDailyStats.shopShareMAD,
        displayedDrawerCashMAD: activeBarberOpenDailyStats.drawerCashMAD,
        closedAtAmountMAD: activeBarberOpenDailyStats.lastClosedIncomeMAD,
        closedExpensesMAD: activeBarberOpenDailyStats.lastClosedExpensesMAD,
        closedShopShareMAD: activeBarberOpenDailyStats.lastClosedShopShareMAD,
        postCloseEntryCount: activeBarberOpenDailyStats.entryCount,
      };
    }

    if (!selectedDaySettlement?.intakeClosed) {
      return {
        isIntakeClosed: false,
        hasAnyDailyClose: false,
        lastDailyCloseDate: null as string | null,
        displayedIncomeMAD: selectedDayStats.incomeMAD,
        displayedOnlineBankMAD: selectedDayStats.onlineBankIncomeMAD,
        displayedCashIncomeMAD: selectedDayStats.cashIncomeMAD,
        displayedClientDepositMAD: selectedDayStats.clientDepositMAD,
        displayedCashClientDepositMAD: selectedDayStats.cashClientDepositMAD,
        displayedOnlineBankClientDepositMAD: selectedDayStats.onlineBankClientDepositMAD,
        displayedExpensesMAD: selectedDayStats.expensesMAD,
        displayedBalanceReturnMAD: selectedDayStats.balanceReturnMAD,
        displayedFloatInMAD: selectedDayStats.floatInMAD,
        displayedFloatOutMAD: selectedDayStats.floatOutMAD,
        displayedFloatMAD: selectedDayStats.floatMAD,
        displayedShopShareMAD: selectedDayStats.shopShareMAD,
        displayedDrawerCashMAD: selectedDayStats.drawerCashMAD,
        closedAtAmountMAD: 0,
        closedExpensesMAD: 0,
        closedShopShareMAD: 0,
        postCloseEntryCount: selectedDayStats.entryCount,
      };
    }

    const closedIso = selectedDaySettlement.confirmedAt || selectedDaySettlement.updatedAt;
    const postCloseEntries = entries.filter(
      (e) =>
        matchesCaisseFinancialBarber(e, activeBarberId, roster) &&
        getAuthoritativeCaisseEntryDate(e) === selectedDate &&
        (!closedIso || getAuthoritativeCaisseEntryIso(e) > closedIso)
    );
    let postIncome = 0;
    let postOnlineBank = 0;
    let postClientDeposit = 0;
    let postOnlineBankClientDeposit = 0;
    let postExpenses = 0;
    let postBalanceReturn = 0;
    let postFloatIn = 0;
    let postFloatOut = 0;
    postCloseEntries.forEach((e) => {
      if (e.type === 'income' || e.type === 'credit_repayment') {
        const paidAmt = Number(e.amountPaidMAD) || 0;
        postIncome += paidAmt;
        if (e.paymentMethod === 'online_bank') {
          postOnlineBank += paidAmt;
        }
      } else if (isClientDepositEntryType(e.type)) {
        const depAmt = Number(e.amountPaidMAD) || 0;
        postClientDeposit += depAmt;
        if (e.paymentMethod === 'online_bank') {
          postOnlineBankClientDeposit += depAmt;
        }
      } else if (e.type === 'expense') {
        postExpenses += Number(e.amountPaidMAD) || 0;
      } else if (e.type === 'barber_balance_return') {
        postBalanceReturn += Number(e.amountPaidMAD) || 0;
      } else if (e.type === 'float_adjustment') {
        postFloatIn += Number(e.amountPaidMAD) || 0;
      } else if (e.type === 'float_return') {
        postFloatOut += Number(e.amountPaidMAD) || 0;
      }
    });
    const postFloat = Math.round(postFloatIn - postFloatOut);
    const roundedPostOnline = Math.round(postOnlineBank);
    const roundedPostIncome = Math.round(postIncome);
    const roundedPostClientDeposit = Math.round(postClientDeposit);
    const roundedPostOnlineClientDeposit = Math.round(postOnlineBankClientDeposit);
    const postCashClientDeposit = Math.max(0, roundedPostClientDeposit - roundedPostOnlineClientDeposit);
    const pct = Math.max(0, Math.min(100, effectivePct));
    const postBarberGross = Math.round(postIncome * (pct / 100));
    const postShopShare = Math.max(0, Math.round(postIncome - postBarberGross));
    return {
      isIntakeClosed: postCloseEntries.length === 0,
      hasAnyDailyClose: true,
      lastDailyCloseDate: selectedDaySettlement.date || selectedDate,
      displayedIncomeMAD: roundedPostIncome,
      displayedOnlineBankMAD: roundedPostOnline,
      displayedCashIncomeMAD: Math.max(0, roundedPostIncome - roundedPostOnline),
      displayedClientDepositMAD: roundedPostClientDeposit,
      displayedCashClientDepositMAD: postCashClientDeposit,
      displayedOnlineBankClientDepositMAD: roundedPostOnlineClientDeposit,
      displayedExpensesMAD: Math.max(0, Math.round(postExpenses - postBalanceReturn)),
      displayedBalanceReturnMAD: Math.round(postBalanceReturn),
      displayedFloatInMAD: Math.round(postFloatIn),
      displayedFloatOutMAD: Math.round(postFloatOut),
      displayedFloatMAD: postFloat,
      displayedShopShareMAD: postShopShare,
      displayedDrawerCashMAD: Math.round(
        postIncome - postOnlineBank + postCashClientDeposit + postFloat - postExpenses + postBalanceReturn
      ),
      closedAtAmountMAD:
        Number(selectedDaySettlement.grossIntakeClosedMAD) || selectedDayStats.incomeMAD,
      closedExpensesMAD:
        selectedDayStats.expensesMAD || Number(selectedDaySettlement.expensesMAD) || 0,
      closedShopShareMAD:
        selectedDayStats.shopShareMAD || Number(selectedDaySettlement.shopShareMAD) || 0,
      postCloseEntryCount: postCloseEntries.length,
    };
  }, [
    isLiveOpenDailyView,
    activeBarberOpenDailyStats,
    selectedDaySettlement,
    selectedDayStats,
    entries,
    activeBarberId,
    selectedDate,
    roster,
    effectivePct,
  ]);

  const hassanFloatModalSummary = useMemo(() => {
    if (isLiveOpenDailyView) {
      const hassanOpen = computeBarberOpenDailyStats({
        barberId: 'hassan',
        entries,
        settingsMap,
        settlementsMap,
        cycles,
        rosterMembers: roster,
        referenceDate: businessTodayStr,
      });
      const floatEntries = hassanOpen.openEntries.filter((e) => isFloatEntryType(e.type));
      return {
        scopeLabel: 'الدورة اليومية المفتوحة',
        floatInMAD: hassanOpen.floatInMAD,
        floatOutMAD: hassanOpen.floatOutMAD,
        floatMAD: hassanOpen.floatMAD,
        entries: floatEntries,
      };
    }

    const hassanSettlement = findBarberDaySettlement('hassan', selectedDate, settlementsMap, roster);
    const closedIso = hassanSettlement?.intakeClosed
      ? hassanSettlement.confirmedAt || hassanSettlement.updatedAt
      : null;
    const floatEntries = entries.filter(
      (e) =>
        matchesCaisseFinancialBarber(e, 'hassan', roster) &&
        getAuthoritativeCaisseEntryDate(e) === selectedDate &&
        isFloatEntryType(e.type) &&
        (!closedIso || getAuthoritativeCaisseEntryIso(e) > closedIso)
    );
    let floatInMAD = 0;
    let floatOutMAD = 0;
    floatEntries.forEach((e) => {
      const amt = Number(e.amountPaidMAD) || 0;
      if (e.type === 'float_adjustment') {
        floatInMAD += amt;
      } else if (e.type === 'float_return') {
        floatOutMAD += amt;
      }
    });
    return {
      scopeLabel: formatDateDMY(selectedDate),
      floatInMAD: Math.round(floatInMAD),
      floatOutMAD: Math.round(floatOutMAD),
      floatMAD: Math.round(floatInMAD - floatOutMAD),
      entries: floatEntries,
    };
  }, [
    isLiveOpenDailyView,
    entries,
    settingsMap,
    settlementsMap,
    cycles,
    roster,
    businessTodayStr,
    selectedDate,
  ]);

  const dailySettleBarberRows = useMemo(
    () =>
      activeCaisseBarbers.map((barber) => {
        const openStats = computeBarberOpenDailyStats({
          barberId: barber.id,
          entries,
          settingsMap,
          settlementsMap,
          cycles,
          rosterMembers: roster,
          referenceDate: businessTodayStr,
        });
        return { barber, openStats };
      }),
    [activeCaisseBarbers, entries, settingsMap, settlementsMap, cycles, roster, businessTodayStr]
  );

  const cycleBalance = useMemo(
    () =>
      activeBarberId
        ? computeBarberCycleBalance(
            activeBarberId,
            entries,
            settingsMap,
            cycles,
            selectedDate,
            manualCredits,
            roster
          )
        : {
            barberId: 'hassan',
            lastSettledIso: null,
            lastSettledDate: null,
            commissionPercent: 50,
            incomeMAD: 0,
            repaymentIncomeMAD: 0,
            onlineBankIncomeMAD: 0,
            cashIncomeMAD: 0,
            clientDepositMAD: 0,
            cashClientDepositMAD: 0,
            onlineBankClientDepositMAD: 0,
            grossExpensesMAD: 0,
            balanceReturnMAD: 0,
            expensesMAD: 0,
            floatInMAD: 0,
            floatOutMAD: 0,
            floatMAD: 0,
            barberAdjustmentMAD: 0,
            carryForwardMAD: 0,
            drawerCashMAD: 0,
            creditsIssuedMAD: 0,
            barberGrossShareMAD: 0,
            shopShareMAD: 0,
            barberNetOwedMAD: 0,
            openCreditsAllTimeMAD: 0,
            openCycleEntries: [] as CaisseEntry[],
          },
    [activeBarberId, entries, settingsMap, cycles, selectedDate, manualCredits, roster]
  );

  const currentAvailBalanceForWarning = activeBarberId
    ? isHassanSelectedInCaisse
      ? Math.round(displayedDayIntakeStats.displayedDrawerCashMAD)
      : Math.round(cycleBalance.barberNetOwedMAD)
    : 0;

  useEffect(() => {
    if (!activeBarberId) return;
    const warnKey = `${sessionRole}:${activeBarberId}`;
    if (currentAvailBalanceForWarning >= 0) {
      overrunWarnedRef.current[warnKey] = false;
    }
  }, [sessionRole, activeBarberId, currentAvailBalanceForWarning]);

  const payoutPreview = useMemo(
    () =>
      activeBarberId
        ? computeBarberPeriodSettlementPreview({
            barberId: activeBarberId,
            entries,
            settingsMap,
            cycles,
            scope: payoutScope,
            month: payoutMonth,
            startDate: payoutStartDate,
            endDate: payoutEndDate,
            referenceDate: businessTodayStr,
            rosterMembers: roster,
          })
        : {
            cycleBalance,
            periodStartDate: undefined as string | undefined,
            periodEndDate: undefined as string | undefined,
          },
    [
      activeBarberId,
      entries,
      settingsMap,
      cycles,
      payoutScope,
      payoutMonth,
      payoutStartDate,
      payoutEndDate,
      businessTodayStr,
      cycleBalance,
      roster,
    ]
  );

  const allBarbersPayoutPreview = useMemo(() => {
    const items = allCaisseBarbers.map((b) => {
      const preview = computeBarberPeriodSettlementPreview({
        barberId: b.id,
        entries,
        settingsMap,
        cycles,
        scope: payoutScope,
        month: payoutMonth,
        startDate: payoutStartDate,
        endDate: payoutEndDate,
        referenceDate: businessTodayStr,
        rosterMembers: roster,
      });
      return { barber: b, preview };
    });
    const barbersWithOpenEntries = items.filter(
      (item) =>
        item.preview.cycleBalance.openCycleEntries.length > 0 ||
        item.preview.cycleBalance.carryForwardMAD !== 0 ||
        item.preview.cycleBalance.barberNetOwedMAD !== 0
    );
    const totalIncomeMAD = barbersWithOpenEntries.reduce(
      (s, x) => s + x.preview.cycleBalance.incomeMAD,
      0
    );
    const totalOnlineBankMAD = barbersWithOpenEntries.reduce(
      (s, x) => s + x.preview.cycleBalance.onlineBankIncomeMAD,
      0
    );
    const totalCashMAD = Math.max(0, totalIncomeMAD - totalOnlineBankMAD);
    const totalShopShareMAD = barbersWithOpenEntries.reduce(
      (s, x) => s + x.preview.cycleBalance.shopShareMAD,
      0
    );
    const totalBarberNetOwedMAD = barbersWithOpenEntries.reduce(
      (s, x) => s + x.preview.cycleBalance.barberNetOwedMAD,
      0
    );
    const totalEntryCount = barbersWithOpenEntries.reduce(
      (s, x) => s + x.preview.cycleBalance.openCycleEntries.length,
      0
    );
    return {
      items,
      barbersWithOpenEntries,
      totalIncomeMAD: Math.round(totalIncomeMAD * 100) / 100,
      totalOnlineBankMAD: Math.round(totalOnlineBankMAD * 100) / 100,
      totalCashMAD: Math.round(totalCashMAD * 100) / 100,
      totalShopShareMAD: Math.round(totalShopShareMAD * 100) / 100,
      totalBarberNetOwedMAD: Math.round(totalBarberNetOwedMAD * 100) / 100,
      totalEntryCount,
    };
  }, [
    allCaisseBarbers,
    entries,
    settingsMap,
    cycles,
    payoutScope,
    payoutMonth,
    payoutStartDate,
    payoutEndDate,
    businessTodayStr,
    roster,
  ]);

  const allDailyInOutHistory = useMemo(() => {
    if (!activeBarberId) return [];
    const list = computeBarberDailyInOutHistory(
      activeBarberId,
      entries,
      settlementsMap,
      180,
      roster
    );
    if (sessionRole === 'barber') {
      return list.filter((row) => row.date >= twoMonthsCutoffDate);
    }
    return list;
  }, [activeBarberId, entries, settlementsMap, roster, sessionRole, twoMonthsCutoffDate]);

  const dailyInOutHistory = useMemo(() => {
    let list = allDailyInOutHistory;
    if (dayStripSearch.trim()) {
      const q = dayStripSearch.trim().toLowerCase();
      list = list.filter(
        (r) =>
          r.date.toLowerCase().includes(q) ||
          (r.rawDates && r.rawDates.some((rd) => rd.toLowerCase().includes(q)))
      );
    } else if (!showAllDaysInStrip) {
      list = list.slice(0, 12);
    }
    return list;
  }, [allDailyInOutHistory, dayStripSearch, showAllDaysInStrip]);

  const isolatedSettlements = useMemo(() => {
    const list: Array<{
      id: string;
      kind: 'daily' | 'cycle';
      title: string;
      barberId: string;
      barberName: string;
      arName: string;
      dateOrPeriod: string;
      collectedAmountMAD: number;
      expensesMAD: number;
      barberSharePaidMAD: number;
      shopShareMAD: number;
      carryForwardMAD?: number;
      confirmedBy: string;
      confirmedAt: string;
      note?: string;
      serverCorrected?: { rawDate: string; serverDate: string };
      reconciledLive?: {
        serverDate: string;
        previousIncomeMAD: number;
        previousExpensesMAD: number;
        previousBarberMAD: number;
        previousShopMAD: number;
        differsFromSnapshot: boolean;
      };
      auditFlag?: { label: 'مراجعة / غير مطابق'; reason: string };
      rawDaily?: import('../types').CaisseDailySettlement;
      rawCycle?: import('../types').CaisseCycleSettlement;
    }> = [];

    // Daily Settlements (caisse_settlements) — ALWAYS display authoritative server date & real reconciled totals
    Object.values(settlementsMap).forEach((s) => {
      const bMeta = getCaisseBarberMeta(s.barberId, roster);
      const id = `daily_${s.id}`;
      const authDate = getAuthoritativeSettlementDate(s);
      const serverIso = getAuthoritativeSettlementServerIso(s);
      const collectedMAD = getAuthoritativeSettlementCollectedMAD(s);
      const flag = timestampAudit.flaggedSettlements[id];
      const serverCorrected = timestampAudit.serverCorrectedSettlements[id];

      // Directly reconcile any daily settlement impacted by re-bucketed 2009-* entries on its server date
      const isImpactedBySkewRebucket = Boolean(
        flag?.reason?.includes('2009-*') && authDate && authDate >= '2026-01-01'
      );
      let displayCollectedMAD = collectedMAD;
      let displayExpensesMAD = s.expensesMAD ?? 0;
      let displayBarberShareMAD = s.barberShareMAD ?? 0;
      let displayShopShareMAD = s.shopShareMAD ?? 0;
      let reconciledLive:
        | {
            serverDate: string;
            previousIncomeMAD: number;
            previousExpensesMAD: number;
            previousBarberMAD: number;
            previousShopMAD: number;
            differsFromSnapshot: boolean;
          }
        | undefined;

      if (isImpactedBySkewRebucket && authDate) {
        const resolvedBarberId = resolveCaisseBarberId(s.barberId, s.barberName, roster);
        const pct = getEffectiveCommissionPercentForDate(resolvedBarberId, authDate, settingsMap);
        const liveDay = computeBarberDayStats(resolvedBarberId, authDate, entries, pct, roster);
        const differsFromSnapshot =
          liveDay.incomeMAD !== Math.round(collectedMAD) ||
          liveDay.expensesMAD !== Math.round(s.expensesMAD ?? 0) ||
          liveDay.barberNetShareMAD !== Math.round(s.barberShareMAD ?? 0) ||
          liveDay.shopShareMAD !== Math.round(s.shopShareMAD ?? 0);
        reconciledLive = {
          serverDate: authDate,
          previousIncomeMAD: Math.round(collectedMAD),
          previousExpensesMAD: Math.round(s.expensesMAD ?? 0),
          previousBarberMAD: Math.round(s.barberShareMAD ?? 0),
          previousShopMAD: Math.round(s.shopShareMAD ?? 0),
          differsFromSnapshot,
        };
        displayCollectedMAD = liveDay.incomeMAD;
        displayExpensesMAD = liveDay.expensesMAD;
        displayBarberShareMAD = liveDay.barberNetShareMAD;
        displayShopShareMAD = liveDay.shopShareMAD;
      }

      list.push({
        id,
        kind: 'daily',
        title: `تصفية حساب يومية (${bMeta.arName})`,
        barberId: s.barberId,
        barberName: s.barberName,
        arName: bMeta.arName,
        dateOrPeriod: authDate ? formatDateDMY(authDate) : s.date,
        collectedAmountMAD: displayCollectedMAD,
        expensesMAD: displayExpensesMAD,
        barberSharePaidMAD: displayBarberShareMAD,
        shopShareMAD: displayShopShareMAD,
        carryForwardMAD: s.carryOverOwedMAD,
        confirmedBy: s.confirmedBy,
        confirmedAt: serverIso || s.confirmedAt,
        note: s.note,
        serverCorrected,
        reconciledLive,
        auditFlag: flag ? { label: flag.label, reason: flag.reason } : undefined,
        rawDaily: s,
      });
    });

    // Cycle Settlements (caisse_cycles) — ALWAYS use authoritative server dates when raw dates are skewed
    cycles.forEach((c) => {
      const bMeta = getCaisseBarberMeta(c.barberId, roster);
      const id = `cycle_${c.id}`;
      const resolved = getAuthoritativeCycleDates(c);
      const flag = timestampAudit.flaggedSettlements[id];
      const serverCorrected = timestampAudit.serverCorrectedSettlements[id];
      const periodLabel =
        resolved.periodStartDate && resolved.periodEndDate
          ? `${formatDateDMY(resolved.periodStartDate)} ← ${formatDateDMY(resolved.periodEndDate)}`
          : `حتى ${formatDateDMY(resolved.settledThroughDate)}`;
      list.push({
        id,
        kind: 'cycle',
        title: `تصفية دورة / شهرية (${bMeta.arName})`,
        barberId: c.barberId,
        barberName: c.barberName,
        arName: bMeta.arName,
        dateOrPeriod: periodLabel,
        collectedAmountMAD: c.totalCollectedMAD ?? 0,
        expensesMAD: c.expensesMAD ?? 0,
        barberSharePaidMAD: c.barberSharePaidMAD ?? 0,
        shopShareMAD: c.shopShareMAD ?? 0,
        carryForwardMAD: c.carryForwardBalanceMAD,
        confirmedBy: c.confirmedBy,
        confirmedAt: resolved.serverIso || c.confirmedAt,
        note: c.note,
        serverCorrected,
        auditFlag: flag ? { label: flag.label, reason: flag.reason } : undefined,
        rawCycle: c,
      });
    });

    return list.sort((a, b) => (b.confirmedAt || '').localeCompare(a.confirmedAt || ''));
  }, [settlementsMap, cycles, roster, timestampAudit, entries, settingsMap]);

  const trialMonthsCount = useMemo(
    () => entries.reduce((acc, e) => (isTrialCaisseEntry(e) ? acc + 1 : acc), 0),
    [entries]
  );

  const trialMonthsRollup = useMemo(() => {
    if (accountantTab !== 'trial') {
      return {
        totalIncomeMAD: 0,
        totalExpensesMAD: 0,
        totalBarberSharesMAD: 0,
        totalShopShareMAD: 0,
        totalEntryCount: trialMonthsCount,
        byBarber: [],
        entries: [] as CaisseEntry[],
      };
    }
    return computeTrialMonthsRollup(entries, roster, settingsMap);
  }, [accountantTab, trialMonthsCount, entries, roster, settingsMap]);

  // Master All-Barbers Rollups (computed lazily only when their section is open)
  const monthlyRollup = useMemo(
    () =>
      accountantTab === 'periods' && showCalendarMonthRef
        ? computeMonthlyCaisseRollup(
            selectedMonth,
            entries,
            settingsMap,
            settlementsMap,
            roster,
            manualCredits
          )
        : {
            month: selectedMonth,
            periods: [],
            byBarber: [],
            grandTotalIncomeMAD: 0,
            grandTotalOnlineBankIncomeMAD: 0,
            grandTotalCashIncomeMAD: 0,
            grandTotalExpensesMAD: 0,
            grandTotalShopShareMAD: 0,
            grandTotalBarberSharesMAD: 0,
            grandTotalOpenCreditsMAD: 0,
          },
    [accountantTab, showCalendarMonthRef, selectedMonth, entries, settingsMap, settlementsMap, roster, manualCredits]
  );

  const allTimeOpenCreditsByBarber = useMemo(() => {
    const map: Record<string, number> = {};
    entries.forEach((e) => {
      const rem = getEffectiveCaisseCreditRemaining(e);
      if (rem > 0) {
        const resolvedId = resolveCaisseBarberId(e.barberId, e.barberName, roster);
        map[resolvedId] = (map[resolvedId] || 0) + rem;
      }
    });
    manualCredits.forEach((r) => {
      const rem = getEffectiveManualCreditRemaining(r);
      if (rem > 0) {
        const resolvedId = resolveCaisseBarberId(r.barberId || 'hassan', r.barberName, roster);
        map[resolvedId] = (map[resolvedId] || 0) + rem;
      }
    });
    return map;
  }, [entries, manualCredits, roster]);

  const annualRollup = useMemo(
    () =>
      accountantTab === 'annual'
        ? computeAnnualCaisseRollup(selectedYear, entries, settingsMap, roster)
        : {
            year: selectedYear,
            byBarber: [],
            grandTotalIncomeMAD: 0,
            grandTotalOnlineBankIncomeMAD: 0,
            grandTotalCashIncomeMAD: 0,
            grandTotalExpensesMAD: 0,
            grandTotalShopShareMAD: 0,
            grandTotalBarberSharesMAD: 0,
            grandTotalCreditsIssuedMAD: 0,
          },
    [accountantTab, selectedYear, entries, settingsMap, roster]
  );

  // Manual-Only Open Monthly & Annual Cycles (never auto-reset on calendar month-end or Jan 1)
  const openMonthlyPreview = useMemo(
    () =>
      computeOpenPeriodReportPreview({
        reportType: 'monthly',
        entries,
        settingsMap,
        periodReports,
        cycles,
        rosterMembers: roster,
        manualCredits,
        referenceDate: businessTodayStr,
      }),
    [entries, settingsMap, periodReports, cycles, roster, manualCredits, businessTodayStr]
  );

  const openAnnualPreview = useMemo(
    () =>
      computeOpenPeriodReportPreview({
        reportType: 'annual',
        entries,
        settingsMap,
        periodReports,
        cycles,
        rosterMembers: roster,
        manualCredits,
        referenceDate: businessTodayStr,
      }),
    [entries, settingsMap, periodReports, cycles, roster, manualCredits, businessTodayStr]
  );

  const savedMonthlyReports = useMemo(
    () => periodReports.filter((r) => r.reportType === 'monthly'),
    [periodReports]
  );

  const savedAnnualReports = useMemo(
    () => periodReports.filter((r) => r.reportType === 'annual'),
    [periodReports]
  );

  const activeViewedMonthlyReport = useMemo(
    () =>
      savedMonthlyReports.find((r) => r.id === selectedMonthlyReportId) ||
      savedMonthlyReports[0] ||
      null,
    [savedMonthlyReports, selectedMonthlyReportId]
  );

  const activeViewedAnnualReport = useMemo(
    () =>
      savedAnnualReports.find((r) => r.id === selectedAnnualReportId) ||
      savedAnnualReports[0] ||
      null,
    [savedAnnualReports, selectedAnnualReportId]
  );

  const todayShopSummary = useMemo(() => {
    const perBarber = allCaisseBarbers.map((b) => {
      const pct = getEffectiveCommissionPercentForDate(b.id, selectedDate, settingsMap);
      const dayStats = computeBarberDayStats(b.id, selectedDate, entries, pct, roster);
      return { barber: b, dayStats };
    });
    const totalIncome = perBarber.reduce((s, x) => s + x.dayStats.incomeMAD, 0);
    const totalOnlineBank = perBarber.reduce((s, x) => s + x.dayStats.onlineBankIncomeMAD, 0);
    const totalCash = Math.max(0, totalIncome - totalOnlineBank);
    const totalShopShare = perBarber.reduce((s, x) => s + x.dayStats.shopShareMAD, 0);
    const totalExpenses = perBarber.reduce((s, x) => s + x.dayStats.expensesMAD, 0);
    return { perBarber, totalIncome, totalOnlineBank, totalCash, totalShopShare, totalExpenses };
  }, [allCaisseBarbers, selectedDate, entries, settingsMap, roster]);

  // Single Authoritative "الحساب في المجر" / "المجر اليوم" (Total Physical Cash in Drawer across ALL open shifts since each barber's last "تصفية الحساب اليومي")
  const liveOpenDailyDrawerSummary = useMemo(
    () =>
      computeShopDrawerTotals({
        entries,
        settingsMap,
        cycles,
        rosterMembers: roster,
        scope: 'open_daily',
        date: businessTodayStr,
        settlementsMap,
        respectDailyIntakeClose: true,
      }),
    [entries, settingsMap, cycles, roster, businessTodayStr, settlementsMap]
  );

  const selectedDayDrawerSummary = useMemo(
    () =>
      computeShopDrawerTotals({
        entries,
        settingsMap,
        cycles,
        rosterMembers: roster,
        scope: 'day',
        date: selectedDate,
        settlementsMap,
        respectDailyIntakeClose: true,
      }),
    [entries, settingsMap, cycles, roster, selectedDate, settlementsMap]
  );

  const activeDrawerSummary =
    sessionRole !== 'caisse' && drawerModalScope === 'day'
      ? selectedDayDrawerSummary
      : liveOpenDailyDrawerSummary;

  // Open Credits across ALL dates (NEVER subject to 2-month cap until paid)
  const openCreditsList = useMemo(() => {
    return entries.filter((e) => {
      if (getEffectiveCaisseCreditRemaining(e) <= 0) return false;
      return matchesCaisseBarber(e.barberId, e.barberName, activeBarberId, roster);
    });
  }, [entries, activeBarberId, roster]);

  const openManualCreditsForBarber = useMemo(() => {
    return manualCredits.filter(
      (r) => getManualCreditRemainingForBarber(r, activeBarberId, roster) > 0
    );
  }, [manualCredits, activeBarberId, roster]);

  const knownCreditClientsForCaisse = useMemo(() => {
    const byPhone = new Map<string, { name: string; phone: string; owedMAD: number }>();
    const addCandidate = (rawName?: string, rawPhone?: string, owedDelta = 0) => {
      const name = String(rawName || '').trim();
      const phone = String(rawPhone || '').trim();
      const norm = normalizeCreditPhoneKey(phone);
      if (!name && !norm) return;
      const key = norm.length >= 6 ? `p:${norm}` : `n:${name.toLowerCase()}`;
      if (!key || key === 'n:') return;
      const prev = byPhone.get(key);
      if (prev) {
        if (name && name !== 'زبون' && (prev.name === 'زبون' || !prev.name)) {
          prev.name = name;
        }
        if (phone && !prev.phone) prev.phone = phone;
        prev.owedMAD = Math.round((prev.owedMAD + owedDelta) * 100) / 100;
      } else {
        byPhone.set(key, {
          name: name || 'زبون',
          phone,
          owedMAD: Math.round(owedDelta * 100) / 100,
        });
      }
    };

    manualCredits.forEach((rec) => {
      addCandidate(rec.clientName, rec.clientPhone, getEffectiveManualCreditRemaining(rec));
    });
    entries.forEach((ce) => {
      if (ce.clientName || ce.clientPhone) {
        addCandidate(ce.clientName, ce.clientPhone, getEffectiveCaisseCreditRemaining(ce));
      }
    });
    bookings.forEach((b) => {
      if (b.clientName || b.clientPhone) {
        addCandidate(b.clientName, b.clientPhone, 0);
      }
    });

    return Array.from(byPhone.values()).sort((a, b) => {
      if ((b.owedMAD > 0 ? 1 : 0) !== (a.owedMAD > 0 ? 1 : 0)) {
        return (b.owedMAD > 0 ? 1 : 0) - (a.owedMAD > 0 ? 1 : 0);
      }
      return a.name.localeCompare(b.name, 'ar');
    });
  }, [manualCredits, entries, bookings]);

  const combinedOpenCreditsCount = openCreditsList.length + openManualCreditsForBarber.length;

  // Filtered Transaction Log (Barbers capped at last 2 months, except open unpaid credits)
  const visibleEntries = useMemo(() => {
    const passesBarberArchiveCap = (e: CaisseEntry) => {
      if (sessionRole !== 'barber') return true;
      const isOpenCredit = getEffectiveCaisseCreditRemaining(e) > 0;
      return isOpenCredit || getAuthoritativeCaisseEntryDate(e) >= twoMonthsCutoffDate;
    };

    const effectiveFilter =
      sessionRole === 'caisse' && txScopeFilter === 'cycle' ? 'open_daily' : txScopeFilter;

    if (effectiveFilter === 'open_daily') {
      return activeBarberOpenDailyStats.openEntries.filter(passesBarberArchiveCap);
    }
    if (effectiveFilter === 'day') {
      return entries.filter((e) => {
        const authDate = getAuthoritativeCaisseEntryDate(e);
        return (
          matchesCaisseFinancialBarber(e, activeBarberId, roster) &&
          (authDate === selectedDate ||
            (selectedDate.startsWith('2009') &&
              !hasReliableServerTimestamp(e) &&
              e.date === selectedDate)) &&
          passesBarberArchiveCap(e)
        );
      });
    }
    if (effectiveFilter === 'cycle') {
      return cycleBalance.openCycleEntries.filter(passesBarberArchiveCap);
    }
    const allForBarber = entries.filter(
      (e) =>
        matchesCaisseFinancialBarber(e, activeBarberId, roster) &&
        passesBarberArchiveCap(e)
    );
    // Keep full list accessible when searching; cap initial default render for speed
    return txLogSearch.trim() ? allForBarber : allForBarber.slice(0, 80);
  }, [
    entries,
    activeBarberId,
    roster,
    selectedDate,
    txScopeFilter,
    txLogSearch,
    activeBarberOpenDailyStats.openEntries,
    cycleBalance.openCycleEntries,
    sessionRole,
    twoMonthsCutoffDate,
  ]);

  const filteredOpenCreditsList = useMemo(() => {
    if (!openCreditsSearch.trim()) return openCreditsList;
    return openCreditsList.filter((ce) =>
      matchesClientSearch(openCreditsSearch, {
        names: [ce.clientName, ce.barberName, ce.createdByName],
        phones: [ce.clientPhone],
        extraTexts: [
          ce.note,
          ce.sourceTicketNumber,
          ce.date,
          ...(ce.serviceNames || []),
        ],
      })
    );
  }, [openCreditsList, openCreditsSearch]);

  const filteredOpenManualCreditsForBarber = useMemo(() => {
    if (!openCreditsSearch.trim()) return openManualCreditsForBarber;
    return openManualCreditsForBarber.filter((rec) =>
      matchesClientSearch(openCreditsSearch, {
        names: [rec.clientName, rec.barberName, rec.createdBy],
        phones: [
          rec.clientPhone,
          rec.normalizedPhone,
          ...(Array.isArray(rec.additionalPhones) ? rec.additionalPhones : []),
          ...(Array.isArray(rec.normalizedAdditionalPhones) ? rec.normalizedAdditionalPhones : []),
        ],
        extraTexts: [rec.note, rec.creditDate],
      })
    );
  }, [openManualCreditsForBarber, openCreditsSearch]);

  const unifiedCreditAccounts = useMemo(
    () =>
      caisseCreditProfileKey
        ? buildUnifiedClientCreditAccounts(manualCredits, entries, roster)
        : [],
    [caisseCreditProfileKey, manualCredits, entries, roster]
  );

  const caisseCreditProfileAccount = useMemo(
    () =>
      caisseCreditProfileKey
        ? unifiedCreditAccounts.find((a) => a.accountKey === caisseCreditProfileKey) || null
        : null,
    [caisseCreditProfileKey, unifiedCreditAccounts]
  );

  const openProfileForCaisseEntry = (
    ce: CaisseEntry,
    initialTab: 'add' | 'request' = 'add'
  ) => {
    const allAccounts = buildUnifiedClientCreditAccounts(manualCredits, entries, roster);
    const norm = normalizeCreditPhoneKey(ce.clientPhone || '');
    const matched =
      (norm.length >= 6 &&
        allAccounts.find(
          (a) =>
            a.normalizedPhone === norm ||
            a.allPhones.some((p) => normalizeCreditPhoneKey(p) === norm)
        )) ||
      allAccounts.find((a) => a.caisseEntries.some((x) => x.id === ce.id));
    if (matched) {
      setCaisseCreditProfileInitialTab(initialTab);
      setCaisseCreditProfileKey(matched.accountKey);
    }
  };

  const openProfileForManualRecord = (
    rec: ClientCreditRecord,
    initialTab: 'add' | 'request' = 'add'
  ) => {
    const allAccounts = buildUnifiedClientCreditAccounts(manualCredits, entries, roster);
    const norm = normalizeCreditPhoneKey(rec.clientPhone || '');
    const matched =
      (norm.length >= 6 &&
        allAccounts.find(
          (a) =>
            a.normalizedPhone === norm ||
            a.allPhones.some((p) => normalizeCreditPhoneKey(p) === norm)
        )) ||
      allAccounts.find((a) => a.manualRecords.some((m) => m.id === rec.id));
    if (matched) {
      setCaisseCreditProfileInitialTab(initialTab);
      setCaisseCreditProfileKey(matched.accountKey);
    }
  };

  const filteredVisibleEntries = useMemo(() => {
    if (!txLogSearch.trim()) return visibleEntries;
    return visibleEntries.filter((entry) =>
      matchesClientSearch(txLogSearch, {
        names: [entry.clientName, entry.barberName, entry.createdByName],
        phones: [entry.clientPhone],
        extraTexts: [
          entry.note,
          entry.sourceTicketNumber,
          entry.date,
          getAuthoritativeCaisseEntryDate(entry),
          entry.firestoreServerCreatedAt,
          entry.deviceClockISO,
          ...(entry.serviceNames || []),
        ],
      })
    );
  }, [visibleEntries, txLogSearch]);

  // Daily Archives list sorted descending (Barbers capped at last 2 months)
  const sortedArchives = useMemo(() => {
    return Object.values(archivesMap)
      .filter((a) => {
        if (sessionRole === 'barber') {
          return a.barberId === activeBarberId && a.date >= twoMonthsCutoffDate;
        }
        return true;
      })
      .sort((a, b) => safeCompareDesc(a.date, b.date))
      .slice(0, 60);
  }, [archivesMap, sessionRole, activeBarberId, twoMonthsCutoffDate]);

  // Drill-down modal dataset matching the clicked KPI / Summary box
  const drillViewData = useMemo(() => {
    if (!drillModal) return null;
    const boxKeyForDrill =
      drillModal.kind === 'income_day'
        ? 'kpi_income'
        : drillModal.kind === 'expenses'
        ? 'kpi_expenses'
        : drillModal.kind === 'net_balance'
        ? 'kpi_net'
        : drillModal.kind === 'credits_all'
        ? 'kpi_credits'
        : drillModal.kind === 'shop_day'
        ? 'sum_shop_day'
        : drillModal.kind === 'shop_cycle'
        ? 'sum_shop_cycle'
        : drillModal.kind === 'float_day' || drillModal.kind === 'float_cycle'
        ? 'float_cycle_card'
        : `shop_barber_day_${drillModal.barberId || activeBarberId}`;
    const fmt = (val: number | string | undefined | null) =>
      isBoxVisible(boxKeyForDrill)
        ? `${Math.round(Number(val) || 0).toLocaleString('en-US')} MAD`
        : '••• MAD';
    const closedIso =
      !isLiveOpenDailyView && selectedDaySettlement?.intakeClosed
        ? selectedDaySettlement.confirmedAt || selectedDaySettlement.updatedAt
        : null;

    if (drillModal.kind === 'income_day') {
      const list = isLiveOpenDailyView
        ? activeBarberOpenDailyStats.openEntries.filter(
            (e) => e.type === 'income' || e.type === 'credit_repayment'
          )
        : entries.filter(
            (e) =>
              matchesCaisseFinancialBarber(e, activeBarberId, roster) &&
              getAuthoritativeCaisseEntryDate(e) === selectedDate &&
              (e.type === 'income' || e.type === 'credit_repayment') &&
              (!closedIso || getAuthoritativeCaisseEntryIso(e) > closedIso)
          );
      return {
        title: isViewingOwnAccount
          ? `تفاصيل شحال حطيت (${isLiveOpenDailyView ? 'الدورة اليومية المفتوحة' : formatDateDMY(selectedDate)})`
          : `تفاصيل شحال حط ${activeBarberMeta.arName} (${isLiveOpenDailyView ? 'الدورة اليومية المفتوحة' : formatDateDMY(selectedDate)})`,
        totalLabel: fmt(displayedDayIntakeStats.displayedIncomeMAD),
        subtitle: displayedDayIntakeStats.hasAnyDailyClose
          ? `آخر تصفية يومية (${fmt(displayedDayIntakeStats.closedAtAmountMAD)}) · العمليات المفتوحة حالياً (${list.length})`
          : `${list.length} عملية مفتوحة منذ آخر تصفية يومية`,
        accentCls: 'text-emerald-700 dark:text-emerald-400',
        list,
        closedIso,
        canShowAmounts: isBoxVisible(boxKeyForDrill),
      };
    }

    if (drillModal.kind === 'expenses') {
      const list = isLiveOpenDailyView
        ? activeBarberOpenDailyStats.openEntries.filter(
            (e) => e.type === 'expense' || e.type === 'barber_balance_return'
          )
        : entries.filter(
            (e) =>
              matchesCaisseFinancialBarber(e, activeBarberId, roster) &&
              getAuthoritativeCaisseEntryDate(e) === selectedDate &&
              (e.type === 'expense' || e.type === 'barber_balance_return') &&
              (!closedIso || getAuthoritativeCaisseEntryIso(e) > closedIso)
          );
      const totalAmt = displayedDayIntakeStats.displayedExpensesMAD;
      return {
        title:
          sessionRole === 'caisse' || !isViewingOwnAccount
            ? `تفاصيل شحال هز ${activeBarberMeta.arName} (${isLiveOpenDailyView ? 'الدورة اليومية المفتوحة' : formatDateDMY(selectedDate)})`
            : `تفاصيل شحال هزيت (${isLiveOpenDailyView ? 'الدورة اليومية المفتوحة' : formatDateDMY(selectedDate)})`,
        totalLabel: fmt(totalAmt),
        subtitle:
          sessionRole === 'caisse'
            ? `${list.length} عملية في الدورة اليومية المفتوحة${
                cycleBalance.balanceReturnMAD > 0
                  ? ` · إرجاع للرصيد بالدورة: +${fmt(cycleBalance.balanceReturnMAD)}`
                  : ''
              }`
            : displayedDayIntakeStats.hasAnyDailyClose
            ? `عمليات مفتوحة (${list.length}) · التراكمي الشهري المفتوح: ${fmt(cycleBalance.expensesMAD)}`
            : `سحوبات مفتوحة (${list.length} عملية) · التراكمي بالدورة: ${fmt(cycleBalance.expensesMAD)}`,
        accentCls: 'text-rose-700 dark:text-rose-400',
        list,
        closedIso,
        canShowAmounts: isBoxVisible(boxKeyForDrill),
      };
    }

    if (drillModal.kind === 'net_balance') {
      const isHassanCaisseDrawer =
        sessionRole === 'caisse' &&
        (activeBarberId === 'hassan' || Boolean(activeBarberMeta?.isOwner));
      if (isHassanCaisseDrawer) {
        const list = isLiveOpenDailyView
          ? activeBarberOpenDailyStats.openEntries
          : entries.filter(
              (e) =>
                matchesCaisseFinancialBarber(e, activeBarberId, roster) &&
                getAuthoritativeCaisseEntryDate(e) === selectedDate &&
                (!closedIso || getAuthoritativeCaisseEntryIso(e) > closedIso)
            );
        const drawerVal = displayedDayIntakeStats.displayedDrawerCashMAD;
        return {
          title: `تفاصيل المجر كامل — ${activeBarberMeta.arName}`,
          totalLabel: fmt(drawerVal),
          subtitle: `المداخيل (${fmt(displayedDayIntakeStats.displayedIncomeMAD)})${
            displayedDayIntakeStats.displayedCashClientDepositMAD > 0
              ? ` + فلوسو (${fmt(displayedDayIntakeStats.displayedCashClientDepositMAD)})`
              : ''
          } + فلوس الصرف (${fmt(
            displayedDayIntakeStats.displayedFloatMAD
          )}) − مصاريف حسن فقط (${fmt(displayedDayIntakeStats.displayedExpensesMAD)})${
            displayedDayIntakeStats.displayedOnlineBankMAD > 0
              ? ` − أونلاين للكونط (${fmt(displayedDayIntakeStats.displayedOnlineBankMAD)})`
              : ''
          }`,
          accentCls:
            drawerVal < 0
              ? 'text-rose-700 dark:text-rose-400'
              : 'text-emerald-700 dark:text-emerald-400',
          list,
          closedIso,
          canShowAmounts: isBoxVisible(boxKeyForDrill),
        };
      }

      const list = cycleBalance.openCycleEntries;
      const netVal = cycleBalance.barberNetOwedMAD;
      const excessBalanceTopUp = Math.max(
        0,
        Math.round(cycleBalance.balanceReturnMAD - cycleBalance.grossExpensesMAD)
      );
      return {
        title:
          sessionRole === 'caisse'
            ? `تفاصيل شحال بقى ليه في الحساب كامل — ${activeBarberMeta.arName}`
            : isViewingOwnAccount
            ? 'تفاصيل شحال بقى ليا (الحساب الشهري/التراكمي)'
            : `تفاصيل شحال كيتسال ${activeBarberMeta.arName} (الحساب الشهري/التراكمي)`,
        totalLabel: fmt(netVal),
        subtitle: `المداخيل بالدورة: ${fmt(cycleBalance.incomeMAD)} · حصة الحلاق (${cycleBalance.commissionPercent}%): ${fmt(cycleBalance.barberGrossShareMAD)}${
          activeBarberId === 'hassan' && cycleBalance.floatMAD !== 0
            ? ` + الصرف الشخصي: ${fmt(cycleBalance.floatMAD)}`
            : ''
        } − السحوبات: ${fmt(cycleBalance.expensesMAD)}${
          cycleBalance.balanceReturnMAD > 0
            ? excessBalanceTopUp > 0
              ? ` · إضافة للرصيد: +${fmt(cycleBalance.balanceReturnMAD)}`
              : ` · إرجاع من السحوبات: +${fmt(cycleBalance.balanceReturnMAD)}`
            : ''
        }${
          cycleBalance.carryForwardMAD !== 0
            ? cycleBalance.carryForwardMAD > 0
              ? ` · رصيد مدوّر من الشهر الفايت: +${fmt(cycleBalance.carryForwardMAD)}`
              : ` · فارق سالب مدوّر من الشهر الفايت: ${fmt(cycleBalance.carryForwardMAD)}`
            : ''
        }${
          cycleBalance.barberAdjustmentMAD !== 0
            ? cycleBalance.barberAdjustmentMAD > 0
              ? ` · رصيد مدوّر/مضاف من الشهر الفايت: +${fmt(cycleBalance.barberAdjustmentMAD)}`
              : ` · خصم/تعديل رصيد: ${fmt(cycleBalance.barberAdjustmentMAD)}`
            : ''
        }`,
        accentCls:
          netVal < 0 ? 'text-rose-700 dark:text-rose-400' : 'text-amber-700 dark:text-amber-300',
        list,
        closedIso: null,
        canShowAmounts: isBoxVisible(boxKeyForDrill),
      };
    }

    if (drillModal.kind === 'credits_all') {
      const totalCred =
        openCreditsList.reduce((s, e) => s + getEffectiveCaisseCreditRemaining(e), 0) +
        openManualCreditsForBarber.reduce((s, r) => s + getEffectiveManualCreditRemaining(r), 0);
      return {
        title: `تفاصيل الكريدي المفتوح — ${activeBarberMeta.arName}`,
        totalLabel: fmt(totalCred),
        subtitle: `${combinedOpenCreditsCount} كريدي مفتوح عبر كل التواريخ حتى الأداء`,
        accentCls: 'text-orange-700 dark:text-orange-400',
        list: openCreditsList,
        manualList: openManualCreditsForBarber,
        closedIso: null,
        canShowAmounts: isBoxVisible(boxKeyForDrill),
      };
    }

    if (drillModal.kind === 'shop_day') {
      const list = isLiveOpenDailyView
        ? activeBarberOpenDailyStats.openEntries.filter(
            (e) => e.type === 'income' || e.type === 'credit_repayment'
          )
        : entries.filter(
            (e) =>
              matchesCaisseFinancialBarber(e, activeBarberId, roster) &&
              getAuthoritativeCaisseEntryDate(e) === selectedDate &&
              (e.type === 'income' || e.type === 'credit_repayment') &&
              (!closedIso || getAuthoritativeCaisseEntryIso(e) > closedIso)
          );
      return {
        title: `تفاصيل حصة المحل من ${activeBarberMeta.arName} (${isLiveOpenDailyView ? 'الدورة اليومية المفتوحة' : formatDateDMY(selectedDate)})`,
        totalLabel: fmt(displayedDayIntakeStats.displayedShopShareMAD),
        subtitle: displayedDayIntakeStats.isIntakeClosed
          ? `تمت التصفية اليومية (${fmt(displayedDayIntakeStats.closedShopShareMAD)}) · 0 عملية مفتوحة`
          : `من إجمالي دخل ${fmt(displayedDayIntakeStats.displayedIncomeMAD)} (نسبة المحل ${Math.max(0, 100 - selectedDayStats.commissionPercent)}%)`,
        accentCls: 'text-emerald-700 dark:text-emerald-400',
        list,
        closedIso,
        canShowAmounts: isBoxVisible(boxKeyForDrill),
      };
    }

    if (drillModal.kind === 'shop_cycle') {
      const list = cycleBalance.openCycleEntries.filter(
        (e) => e.type === 'income' || e.type === 'credit_repayment'
      );
      return {
        title: `تفاصيل حصة المحل في الدورة المفتوحة (${activeBarberMeta.arName})`,
        totalLabel: fmt(cycleBalance.shopShareMAD),
        subtitle: `من إجمالي ${fmt(cycleBalance.incomeMAD)} عبر ${list.length} عملية في الدورة`,
        accentCls: 'text-emerald-700 dark:text-emerald-400',
        list,
        closedIso: null,
        canShowAmounts: isBoxVisible(boxKeyForDrill),
      };
    }

    if (drillModal.kind === 'float_day') {
      const list = isLiveOpenDailyView
        ? activeBarberOpenDailyStats.openEntries.filter(
            (e) => e.type === 'float_adjustment' || e.type === 'float_return'
          )
        : entries.filter(
            (e) =>
              matchesCaisseFinancialBarber(e, activeBarberId, roster) &&
              getAuthoritativeCaisseEntryDate(e) === selectedDate &&
              (e.type === 'float_adjustment' || e.type === 'float_return') &&
              (!closedIso || getAuthoritativeCaisseEntryIso(e) > closedIso)
          );
      return {
        title: `تفاصيل الصرف (${isLiveOpenDailyView ? 'الدورة اليومية المفتوحة' : formatDateDMY(selectedDate)}) — حساب حسن الشخصي`,
        totalLabel: fmt(displayedDayIntakeStats.displayedFloatMAD),
        subtitle: `${list.length} عملية (مضاف: ${fmt(displayedDayIntakeStats.displayedFloatInMAD)} · مرجوع: ${fmt(displayedDayIntakeStats.displayedFloatOutMAD)} · غير محسوب في المداخيل)`,
        accentCls: 'text-amber-700 dark:text-amber-300',
        list,
        closedIso,
        canShowAmounts: isBoxVisible(boxKeyForDrill),
      };
    }

    if (drillModal.kind === 'float_cycle') {
      const list = cycleBalance.openCycleEntries.filter(
        (e) => e.type === 'float_adjustment' || e.type === 'float_return'
      );
      return {
        title: `تفاصيل فلوس الصرف (الدورة المفتوحة) — حساب حسن الشخصي`,
        totalLabel: fmt(cycleBalance.floatMAD),
        subtitle: `${list.length} عملية (مضاف: ${fmt(cycleBalance.floatInMAD)} · مرجوع: ${fmt(cycleBalance.floatOutMAD)} · غير محسوب في المداخيل)`,
        accentCls: 'text-amber-700 dark:text-amber-300',
        list,
        closedIso: null,
        canShowAmounts: isBoxVisible(boxKeyForDrill),
      };
    }

    // 'shop_barber_day'
    const targetId = drillModal.barberId || activeBarberId;
    const targetMeta = getCaisseBarberMeta(targetId, roster);
    const pct = getEffectiveCommissionPercentForDate(targetId, selectedDate, settingsMap);
    const targetDayStats = computeBarberDayStats(targetId, selectedDate, entries, pct, roster);
    const list = entries.filter(
      (e) =>
        matchesCaisseFinancialBarber(e, targetId, roster) &&
        getAuthoritativeCaisseEntryDate(e) === selectedDate
    );
    return {
      title: `حساب المحل والعمليات — ${targetMeta.arName} (${formatDateDMY(selectedDate)})`,
      totalLabel: fmt(targetDayStats.shopShareMAD),
      subtitle: `إجمالي الدخل: ${fmt(targetDayStats.incomeMAD)} · حصة الحلاق (${pct}%): ${fmt(targetDayStats.barberGrossShareMAD)} · المصروف: ${fmt(targetDayStats.expensesMAD)}`,
      accentCls: 'text-emerald-700 dark:text-emerald-400',
      list,
      closedIso: null,
      canShowAmounts: isBoxVisible(boxKeyForDrill),
    };
  }, [
    drillModal,
    showCaisseAmounts,
    revealedCards,
    hassanPinVerifiedInCaisse,
    entries,
    activeBarberId,
    activeBarberMeta.arName,
    selectedDate,
    isLiveOpenDailyView,
    activeBarberOpenDailyStats,
    isViewingOwnAccount,
    selectedDaySettlement,
    displayedDayIntakeStats,
    sessionRole,
    cycleBalance,
    selectedDayStats,
    openCreditsList,
    openManualCreditsForBarber,
    combinedOpenCreditsCount,
    roster,
    settingsMap,
  ]);

  const toggleServiceSelection = (srvId: string) => {
    setSelectedServiceIds((prev) =>
      prev.includes(srvId) ? prev.filter((id) => id !== srvId) : [...prev, srvId]
    );
  };

  const toggleEntryExpanded = (id: string) => {
    setExpandedEntryIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  // Open Credit Disputes relevant to this barber (or general)
  const openBarberDisputes = useMemo(() => {
    const openPhones = new Set<string>();
    openCreditsList.forEach((ce) => {
      const digits = (ce.clientPhone || '').replace(/\D+/g, '').slice(-9);
      if (digits.length >= 6) openPhones.add(digits);
    });
    openManualCreditsForBarber.forEach((rec) => {
      [rec.clientPhone, ...(rec.additionalPhones || [])].forEach((ph) => {
        const digits = String(ph || '').replace(/\D+/g, '').slice(-9);
        if (digits.length >= 6) openPhones.add(digits);
      });
    });
    return creditDisputes.filter((d) => {
      if (d.status === 'resolved') return false;
      if (
        d.targetBarberId &&
        matchesCaisseBarber(d.targetBarberId, undefined, activeBarberId, roster)
      ) {
        return true;
      }
      const dDigits = (d.normalizedPhone || d.clientPhone || '').replace(/\D+/g, '').slice(-9);
      return dDigits.length >= 6 && openPhones.has(dDigits);
    });
  }, [creditDisputes, openCreditsList, openManualCreditsForBarber, activeBarberId, roster]);

  const dayDetailView = useMemo(() => {
    if (!dayDetailTarget) return null;
    const { barberId, date } = dayDetailTarget;
    const meta = getCaisseBarberMeta(barberId, roster);
    const pct = getEffectiveCommissionPercentForDate(barberId, date, settingsMap);
    const dayStats = computeBarberDayStats(barberId, date, entries, pct, roster);
    const daySettlement = findBarberDaySettlement(barberId, date, settlementsMap, roster);
    const isClosed = Boolean(daySettlement?.intakeClosed);

    const dayEntries = entries
      .filter((e) => {
        if (!matchesCaisseFinancialBarber(e, barberId, roster)) return false;
        const authDate = getAuthoritativeCaisseEntryDate(e);
        return (
          authDate === date ||
          (date.startsWith('2009') && !hasReliableServerTimestamp(e) && e.date === date)
        );
      })
      .slice()
      .sort((a, b) =>
        getAuthoritativeCaisseEntryIso(a).localeCompare(getAuthoritativeCaisseEntryIso(b))
      );

    const depositEntries = dayEntries.filter(
      (e) =>
        e.type === 'income' ||
        e.type === 'credit_repayment' ||
        e.type === 'float_adjustment' ||
        e.type === 'barber_balance_return' ||
        (e.type === 'barber_adjustment' && e.adjustmentDirection !== 'debit')
    );

    const withdrawalEntries = dayEntries.filter(
      (e) =>
        e.type === 'expense' ||
        e.type === 'float_return' ||
        (e.type === 'barber_adjustment' && e.adjustmentDirection === 'debit')
    );

    return {
      barberId,
      date,
      meta,
      pct,
      dayStats,
      daySettlement,
      isClosed,
      dayEntries,
      depositEntries,
      withdrawalEntries,
    };
  }, [dayDetailTarget, entries, settingsMap, settlementsMap, roster]);

  const filteredOpenBarberDisputes = useMemo(() => {
    if (!openCreditsSearch.trim()) return openBarberDisputes;
    return openBarberDisputes.filter((disp) =>
      matchesClientSearch(openCreditsSearch, {
        names: [disp.clientName, disp.creditorSummary],
        phones: [disp.clientPhone, disp.normalizedPhone],
        extraTexts: [disp.message, disp.staffNote],
      })
    );
  }, [openBarberDisputes, openCreditsSearch]);

  const openDayDetailModal = (barberId: CaisseBarberId, date: string) => {
    setDayDetailSearch('');
    setDayDetailTarget({ barberId, date });
    setDayModalAddType('income');
    setDayModalAddAmount('');
    setDayModalAddNote('');
    setDayModalAddClientName('');
    setDayModalPaymentMethod('cash');
  };

  const handleAddEntryInDayModal = (e: React.FormEvent) => {
    e.preventDefault();
    if (sessionRole !== 'master' || !dayDetailTarget || dayModalAddBusy) return;
    const amt = Math.round(evaluateAmountExpression(dayModalAddAmount));
    if (amt <= 0) {
      showToast(
        'أدخل مبلغاً أكبر من 0',
        'يرجى تحديد مبلغ العملية بالدرهم قبل الحفظ.',
        'warning'
      );
      return;
    }

    const usedMethod: PaymentMethod | undefined =
      dayModalAddType === 'expense' ? undefined : dayModalPaymentMethod;
    setDayModalAddBusy(true);
    try {
      const { barberId, date } = dayDetailTarget;
      const meta = getCaisseBarberMeta(barberId, roster);
      const createdAtOverride = computeClosedDayCreatedAtOverride({
        barberId,
        date,
        entries,
        settlementsMap,
        rosterMembers: roster,
        businessTodayStr,
      });

      const createdEntry = queueCaisseEntryInstant({
        barberId,
        barberName: meta.name,
        type: dayModalAddType,
        date,
        expectedAmountMAD: amt,
        amountPaidMAD: amt,
        creditAmountMAD: 0,
        creditRemainingMAD: 0,
        creditStatus: 'none',
        paymentMethod: usedMethod,
        clientName: dayModalAddClientName.trim() || undefined,
        note: dayModalAddNote.trim() || undefined,
        createdByRole: 'master',
        createdByName: staffName,
        createdAtOverride,
      });

      void resyncBarberDayArchiveAndSettlement({
        barberId,
        date,
        settingsMap,
        settlementsMap,
        rosterMembers: roster,
        currentBusinessDate: businessTodayStr,
      });

      setDayModalAddAmount('');
      setDayModalAddNote('');
      setDayModalAddClientName('');
      setDayModalPaymentMethod('cash');
      showToast(
        createdEntry.offlineCreated
          ? 'تم الحفظ في الكاش المحلي (بدون إنترنت) ✓'
          : usedMethod === 'online_bank'
          ? `تمت إضافة العملية أونلاين ليوم ${date} ✓`
          : `تمت إضافة العملية ليوم ${date} ✓`,
        createdEntry.offlineCreated
          ? `${amt} MAD · ستتم المزامنة تلقائياً فور عودة الإنترنت`
          : usedMethod === 'online_bank'
          ? `أونلاين / كونط حسن: ${amt} MAD`
          : `${dayModalAddType === 'expense' ? 'سحب (هز)' : 'إيداع (حط)'}: ${amt} MAD`,
        createdEntry.offlineCreated ? 'info' : 'success'
      );
    } catch (err) {
      console.error('Failed to add entry in day modal:', err);
      showToast('تعذر حفظ العملية', 'يرجى المحاولة مرة أخرى.', 'warning');
    } finally {
      setDayModalAddBusy(false);
    }
  };

  const openEditModalForEntry = (entry: CaisseEntry) => {
    setEditingEntry(entry);
    setEditBarberId(entry.barberId);
    setEditType(entry.type);
    setEditAdjustmentDirection(entry.adjustmentDirection === 'debit' ? 'debit' : 'credit');
    setEditPaid(String(entry.amountPaidMAD));
    setEditCreditRem(String(entry.creditRemainingMAD));
    setEditClientName(entry.clientName || '');
    setEditClientPhone(entry.clientPhone || '');
    setEditRepayDate(entry.expectedRepaymentDate || '');
    setEditDate(entry.date);
    setEditNote(entry.note || '');
    setEditPaymentMethod(entry.paymentMethod === 'online_bank' ? 'online_bank' : 'cash');
  };

  const canTransferEntry = (entry: CaisseEntry): boolean =>
    (sessionRole === 'master' || isHassanSelectedInCaisse) && !isFloatEntryType(entry.type);

  const openTransferModalForEntry = (entry: CaisseEntry, bypassPinCheck = false) => {
    if (isFloatEntryType(entry.type)) return;
    if (
      sessionRole !== 'master' &&
      !(isHassanSelectedInCaisse && (bypassPinCheck || hassanPinVerifiedInCaisse))
    ) {
      return;
    }
    const fromMeta = getCaisseBarberMeta(entry.barberId, roster);
    const candidate =
      activeCaisseBarbers.find((b) => b.id !== fromMeta.id) ||
      allCaisseBarbers.find((b) => b.id !== fromMeta.id);
    setTransferEntry(entry);
    setTransferTargetBarberId(candidate?.id || '');
    setTransferNoteInput(entry.note || '');
    setTransferAppendTag(true);
  };

  const runWithHassanDirectAuth = (action: () => void) => {
    if (sessionRole === 'master' || hassanPinVerifiedInCaisse) {
      action();
      return;
    }
    setHassanPinInput('');
    setHassanPinError('');
    setHassanPinModalOpen({ onSuccess: action });
  };

  const triggerEntryAction = (
    entry: CaisseEntry,
    action: 'edit' | 'delete' | 'transfer',
    opts?: { closeDrillModalOnDirectEdit?: boolean }
  ) => {
    if (action === 'transfer' && isFloatEntryType(entry.type)) return;
    if (sessionRole === 'master') {
      if (action === 'transfer') openTransferModalForEntry(entry, true);
      else if (action === 'delete') setConfirmDeleteEntry(entry);
      else {
        openEditModalForEntry(entry);
        if (opts?.closeDrillModalOnDirectEdit) {
          setSelectedDrillEntry(null);
          setDrillModal(null);
        }
      }
      return;
    }
    if (isHassanSelectedInCaisse) {
      runWithHassanDirectAuth(() => {
        if (action === 'transfer') openTransferModalForEntry(entry, true);
        else if (action === 'delete') setConfirmDeleteEntry(entry);
        else {
          openEditModalForEntry(entry);
          if (opts?.closeDrillModalOnDirectEdit) {
            setSelectedDrillEntry(null);
            setDrillModal(null);
          }
        }
      });
      return;
    }
    const existingReq = pendingEntryRequestByEntryId.get(entry.id);
    if (existingReq) {
      showToast(
        'هذه العملية قيد مراجعة حسن بالفعل',
        'تم إرسال طلب مسبق لهذه العملية وهو بانتظار موافقة حسن.',
        'info'
      );
      return;
    }
    openEntryRequestModal(entry, action);
  };

  // Computed live remaining credit in income form
  const paidNum = Math.max(0, evaluateAmountExpression(amountPaidInput));
  const agreedNum = hasCreditToggle
    ? Math.max(paidNum, Number(agreedTotalInput) || paidNum)
    : paidNum;
  const computedCreditRemaining = hasCreditToggle ? Math.max(0, agreedNum - paidNum) : 0;

  const findRecentDuplicateEntry = (
    kind: 'income' | 'expense' | 'client_deposit',
    amt: number
  ): CaisseEntry | undefined => {
    const roundedAmt = Math.round(amt);
    if (roundedAmt <= 0 || !activeBarberId) return undefined;
    const nowMs = getTrustedNowMs();
    const tenMinutesMs = 10 * 60 * 1000;
    return entries.find((entry) => {
      if (!matchesCaisseBarber(entry.barberId, entry.barberName, activeBarberId, roster)) return false;
      if (getAuthoritativeCaisseEntryDate(entry) !== selectedDate) return false;
      if (entry.type !== kind) return false;
      if (Math.round(Number(entry.amountPaidMAD) || 0) !== roundedAmt) return false;
      const createdMs = Date.parse(entry.createdAt || '');
      return (
        Number.isFinite(createdMs) &&
        nowMs - createdMs >= 0 &&
        nowMs - createdMs <= tenMinutesMs
      );
    });
  };

  // Submit Income ("حطيت في المجر") or Client Deposit ("فلوسو — رصيد الزبون") — Synchronous instant local commit + immediate modal close
  const handleSubmitIncome = (
    e?: React.FormEvent,
    bypassDuplicateCheck = false
  ) => {
    if (e) e.preventDefault();
    const isClientDeposit = incomeEntryKind === 'client_deposit';

    if (paidNum <= 0 && (isClientDeposit || computedCreditRemaining <= 0)) {
      showToast(
        pickLang(lang, {
          ar: 'أدخل المبلغ أولا',
          fr: 'Entrez un montant',
          amz: 'ⵙⴽⵛⵎ ⴰⵜⵉⴳ',
          en: 'Enter an amount first',
          es: 'Ingresa un monto primero',
          zh: '请先输入金额',
          pt: 'Digite o valor primeiro',
          de: 'Bitte zuerst Betrag eingeben',
          hi: 'पहले राशि दर्ज करें',
        }),
        pickLang(lang, {
          ar: isClientDeposit
            ? 'يجب أن يكون مبلغ فلوسو أكبر من 0.'
            : 'يجب أن يكون المبلغ الموضوع أو مبلغ الكريدي أكبر من 0.',
          fr: 'Le montant encaissé ou le crédit doit être supérieur à 0.',
          amz: 'ⴰⵜⵉⴳ ⵉⵅⵚⵚⴰ ⴰⴷ ⵉⴳ ⵓⴳⴳⴰⵔ ⵏ 0.',
          en: 'Collected cash or credit amount must be greater than 0.',
          es: 'El monto o crédito debe ser mayor que 0.',
          zh: '实收金额或赊账金额必须大于 0。',
          pt: 'O valor recebido ou o crédito deve ser maior que 0.',
          de: 'Der kassierte Betrag oder Kredit muss größer als 0 sein.',
          hi: 'प्राप्त नकद या उधार राशि 0 से अधिक होनी चाहिए।',
        }),
        'warning'
      );
      return;
    }

    if (isClientDeposit && !creditClientName.trim() && !creditClientPhone.trim()) {
      showToast(
        'حدد الزبون أولا',
        'اختر الزبون أو أدخل اسمه/هاتفه لتقييد فلوسو في سجل العمليات ديالو.',
        'warning'
      );
      return;
    }

    if (!bypassDuplicateCheck && paidNum > 0) {
      const dupKind = isClientDeposit ? 'client_deposit' : 'income';
      const dup = findRecentDuplicateEntry(dupKind, paidNum);
      if (dup) {
        const matchedTimeLabel = formatTimeHM(dup.createdAt);
        setDuplicateWarning({
          kind: dupKind,
          amount: Math.round(paidNum),
          matchedTimeLabel,
          matchedNote: dup.note || dup.clientName || dup.serviceNames?.join(' + ') || undefined,
        });
        return;
      }
    }

    const pickedNames = isClientDeposit
      ? []
      : selectedServiceIds
          .map((sid) => {
            const found = barberServices.find((s) => s.id === sid);
            if (!found) return sid;
            const fallbackEn = found.nameEn || found.nameFr || found.nameAr;
            return pickLang(lang, {
              ar: found.nameAr,
              fr: found.nameFr || fallbackEn,
              amz: found.nameAr,
              en: fallbackEn,
              es: fallbackEn,
              zh: fallbackEn,
              pt: fallbackEn,
              de: fallbackEn,
              hi: fallbackEn,
            });
          })
          .filter(Boolean);

    const usedMethod: PaymentMethod = incomePaymentMethod;
    try {
      const createdEntry = queueCaisseEntryInstant({
        barberId: activeBarberId,
        barberName: activeBarberMeta.name,
        type: isClientDeposit ? 'client_deposit' : 'income',
        date: selectedDate,
        serviceIds: isClientDeposit ? [] : selectedServiceIds,
        serviceNames: pickedNames,
        expectedAmountMAD: isClientDeposit ? paidNum : agreedNum,
        amountPaidMAD: paidNum,
        creditAmountMAD: isClientDeposit ? 0 : computedCreditRemaining,
        creditRemainingMAD: isClientDeposit ? 0 : computedCreditRemaining,
        creditStatus: isClientDeposit
          ? 'none'
          : computedCreditRemaining > 0
          ? paidNum > 0
            ? 'partial'
            : 'open'
          : 'none',
        paymentMethod: usedMethod,
        clientName: creditClientName.trim() || undefined,
        clientPhone: creditClientPhone.trim() || undefined,
        expectedRepaymentDate: isClientDeposit ? undefined : creditExpectedDate.trim() || undefined,
        note:
          incomeNote.trim() ||
          (isClientDeposit ? 'فلوسو (رصيد الزبون — أمانة)' : undefined),
        createdByRole: sessionRole,
        createdByName: staffName,
      });

      // Close modal & clear form immediately in the exact same turn
      setOpenForm('none');
      setIncomeEntryKind('income');
      setDuplicateWarning(null);
      setSelectedServiceIds([]);
      setAmountPaidInput('');
      setIncomeNote('');
      setHasCreditToggle(false);
      setAgreedTotalInput('');
      setCreditClientName('');
      setCreditClientPhone('');
      setCreditExpectedDate('');
      setIncomePaymentMethod('cash');
      setIncomeSubmitting(false);
      startPostEntryTimer();

      if (isClientDeposit) {
        showToast(
          createdEntry.offlineCreated
            ? 'تم حفظ فلوسو الزبون في الكاش المحلي (بدون إنترنت) ✓'
            : usedMethod === 'online_bank'
            ? 'تم تسجيل فلوسو الزبون أونلاين (كونط حسن) ✓'
            : 'تم تسجيل فلوسو في رصيد الزبون والمجر ✓',
          createdEntry.offlineCreated
            ? `${formatMAD(paidNum)} · ستتم المزامنة تلقائياً فور عودة الإنترنت`
            : `${creditClientName.trim() || creditClientPhone.trim()} — ${formatMAD(paidNum)} (غير محسوب كمدخول حلاقة)`,
          createdEntry.offlineCreated ? 'info' : 'success'
        );
      } else {
        showToast(
          createdEntry.offlineCreated
            ? 'تم الحفظ في الكاش المحلي (بدون إنترنت) ✓'
            : usedMethod === 'online_bank'
            ? pickLang(lang, {
                ar: 'تم التسجيل أونلاين لكونط حسن ✓',
                fr: 'Enregistré en ligne (Compte Hassan) ✓',
                amz: 'ⵉⵜⵜⵓⵣⵎⵎⴻⵎ ⴰⵏⵜⵉⵔⵏⵉⵜ ✓',
                en: 'Recorded online (Hassan Bank) ✓',
                es: 'Registrado en línea (Cuenta Hassan) ✓',
                zh: '已记录在线转账（Hassan 账户）✓',
                pt: 'Registrado online (Conta Hassan) ✓',
                de: 'Online verbucht (Hassan-Konto) ✓',
                hi: 'ऑनलाइन दर्ज किया गया (Hassan खाता) ✓',
              })
            : pickLang(lang, {
                ar: 'تم التسجيل في لاكيس ✓',
                fr: 'Enregistré en Caisse ✓',
                amz: 'ⵉⵜⵜⵓⵣⵎⵎⴻⵎ ⴳ ⵍⴰⴽⵉⵙ ✓',
                en: 'Recorded in Caisse ✓',
                es: 'Registrado en Caja ✓',
                zh: '已记入收银台 ✓',
                pt: 'Registrado no Caixa ✓',
                de: 'In Kasse verbucht ✓',
                hi: 'कैश में दर्ज किया गया ✓',
              }),
          createdEntry.offlineCreated
            ? `${formatMAD(paidNum)} · ستتم المزامنة تلقائياً فور عودة الإنترنت`
            : usedMethod === 'online_bank'
            ? `${formatMAD(paidNum)} — محسوب للحلاق وخارج المجر`
            : formatMAD(paidNum),
          createdEntry.offlineCreated ? 'info' : 'success'
        );
      }
    } catch (err) {
      console.error('Failed to add Caisse income:', err);
      setIncomeSubmitting(false);
    }
  };

  // Submit Expense ("هزيت الفلوس") — Synchronous instant local commit + immediate modal close
  const handleSubmitExpense = (
    e?: React.FormEvent,
    bypassDuplicateCheck = false
  ) => {
    if (e) e.preventDefault();
    const amt = Math.max(0, evaluateAmountExpression(expenseAmount));
    if (amt <= 0) {
      showToast(
        pickLang(lang, {
          ar: 'أدخل مبلغ المصروف',
          fr: 'Entrez le montant',
          amz: 'ⵙⴽⵛⵎ ⴰⵜⵉⴳ',
          en: 'Enter expense amount',
          es: 'Ingresa el monto',
          zh: '请输入支出金额',
          pt: 'Digite o valor da despesa',
          de: 'Ausgabenbetrag eingeben',
          hi: 'खर्च राशि दर्ज करें',
        }),
        '',
        'warning'
      );
      return;
    }

    if (!bypassDuplicateCheck) {
      const dup = findRecentDuplicateEntry('expense', amt);
      if (dup) {
        const matchedTimeLabel = formatTimeHM(dup.createdAt);
        setDuplicateWarning({
          kind: 'expense',
          amount: Math.round(amt),
          matchedTimeLabel,
          matchedNote: dup.note || undefined,
        });
        return;
      }
    }

    try {
      const availableChange = isHassanSelectedInCaisse
        ? Math.max(0, Math.round(displayedDayIntakeStats.displayedFloatMAD))
        : 0;
      const floatReturnAmt = isHassanSelectedInCaisse
        ? Math.min(Math.round(amt), availableChange)
        : 0;
      const drawerExpenseAmt = Math.max(0, Math.round(amt) - floatReturnAmt);
      const rawNote = expenseNote.trim();
      const hassanMeta = getCaisseBarberMeta('hassan', roster);

      let anyOfflineCreated = false;

      if (floatReturnAmt > 0) {
        const floatEntry = queueCaisseEntryInstant({
          barberId: 'hassan',
          barberName: hassanMeta.name,
          type: 'float_return',
          date: selectedDate,
          expectedAmountMAD: floatReturnAmt,
          amountPaidMAD: floatReturnAmt,
          creditAmountMAD: 0,
          creditRemainingMAD: 0,
          creditStatus: 'none',
          note: rawNote ? `${rawNote} (رجع الصرف)` : 'رجع الصرف من المجر',
          createdByRole: sessionRole,
          createdByName: staffName,
        });
        if (floatEntry.offlineCreated) anyOfflineCreated = true;
      }

      if (drawerExpenseAmt > 0) {
        const expenseEntry = queueCaisseEntryInstant({
          barberId: activeBarberId,
          barberName: activeBarberMeta.name,
          type: 'expense',
          date: selectedDate,
          expectedAmountMAD: drawerExpenseAmt,
          amountPaidMAD: drawerExpenseAmt,
          creditAmountMAD: 0,
          creditRemainingMAD: 0,
          creditStatus: 'none',
          note:
            floatReturnAmt > 0
              ? rawNote
                ? `${rawNote} (هزيت من المجر)`
                : 'هزيت الفلوس من لاكيس'
              : rawNote || 'هزيت الفلوس من لاكيس',
          createdByRole: sessionRole,
          createdByName: staffName,
        });
        if (expenseEntry.offlineCreated) anyOfflineCreated = true;
      }

      // Close modal & reset state immediately
      const warnKey = `${sessionRole}:${activeBarberId}`;
      const projectedAfterExpense = Math.round(currentAvailBalanceForWarning - drawerExpenseAmt);
      if (drawerExpenseAmt > 0 && projectedAfterExpense < 0 && !overrunWarnedRef.current[warnKey]) {
        overrunWarnedRef.current[warnKey] = true;
        setNegativeOverrunWarning({
          barberName: activeBarberMeta.arName,
          overrunMAD: Math.abs(projectedAfterExpense),
          projectedBalanceMAD: projectedAfterExpense,
          withdrewMAD: drawerExpenseAmt,
          maskAmount: isHassanBox('kpi_net') && !hassanPinVerifiedInCaisse,
        });
      }

      setOpenForm('none');
      setDuplicateWarning(null);
      setExpenseAmount('');
      setExpenseNote('');
      setExpenseSubmitting(false);
      startPostEntryTimer();

      if (floatReturnAmt > 0 && drawerExpenseAmt === 0) {
        showToast(
          anyOfflineCreated
            ? 'تم حفظ رجع الصرف في الكاش المحلي (بدون إنترنت) ✓'
            : 'تم خصم المبلغ من الصرف (رجع الصرف) ✓',
          anyOfflineCreated
            ? `${formatMAD(floatReturnAmt, 'drawer_float')} · ستتم المزامنة تلقائياً فور عودة الإنترنت`
            : `${formatMAD(floatReturnAmt, 'drawer_float')} · دون إضافته في "شحال هز"`,
          anyOfflineCreated ? 'info' : 'success'
        );
      } else if (floatReturnAmt > 0 && drawerExpenseAmt > 0) {
        showToast(
          anyOfflineCreated
            ? 'تم حفظ رجع الصرف والسحب في الكاش المحلي (بدون إنترنت) ✓'
            : 'تم خصم الصرف وتسجيل الباقي في هزيت من المجر ✓',
          `رجع الصرف: ${formatMAD(floatReturnAmt, 'drawer_float')} · هزيت: ${formatMAD(drawerExpenseAmt)}`,
          anyOfflineCreated ? 'info' : 'success'
        );
      } else {
        showToast(
          anyOfflineCreated
            ? 'تم حفظ السحب في الكاش المحلي (بدون إنترنت) ✓'
            : pickLang(lang, {
                ar: 'تم تسجيل السحب / المصروف ✓',
                fr: 'Retrait enregistré ✓',
                amz: 'ⵉⵜⵜⵓⵣⵎⵎⴻⵎ ⵓⵙⵙⵓⴼⵖ ✓',
                en: 'Expense recorded ✓',
                es: 'Gasto registrado ✓',
                zh: '已记录取款 / 支出 ✓',
                pt: 'Retirada registrada ✓',
                de: 'Ausgabe verbucht ✓',
                hi: 'खर्च दर्ज किया गया ✓',
              }),
          anyOfflineCreated
            ? `${formatMAD(amt)} · ستتم المزامنة تلقائياً فور عودة الإنترنت`
            : formatMAD(amt),
          anyOfflineCreated ? 'info' : 'success'
        );
      }
    } catch (err) {
      console.error('Failed to add expense:', err);
      setExpenseSubmitting(false);
    }
  };

  // Submit Float Adjustment / Return ("الصرف — إضافة أو إرجاع فلوس الفكة في المجر" -> دائماً لحساب حسن الشخصي)
  const handleSubmitFloat = (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Math.max(0, evaluateAmountExpression(floatAmount));
    if (amt <= 0) {
      showToast('أدخل مبلغ الصرف أولاً', '', 'warning');
      return;
    }
    const hassanMeta = getCaisseBarberMeta('hassan', roster);
    const targetDate = isLiveOpenDailyView ? businessTodayStr : selectedDate;
    const targetType: CaisseEntryType =
      floatMode === 'return' ? 'float_return' : 'float_adjustment';
    const defaultNote =
      floatMode === 'return'
        ? 'إرجاع فلوس الصرف من المجر (حسن)'
        : 'إضافة فلوس الصرف للمجر (حسن)';
    try {
      if (isHassanSelectedInCaisse && floatMode === 'add') {
        const closedIso =
          !isLiveOpenDailyView && selectedDaySettlement?.intakeClosed
            ? selectedDaySettlement.confirmedAt || selectedDaySettlement.updatedAt
            : null;
        const openExpenseEntries = isLiveOpenDailyView
          ? activeBarberOpenDailyStats.openEntries.filter(
              (entry) => entry.type === 'expense' && (Number(entry.amountPaidMAD) || 0) > 0
            )
          : entries.filter(
              (entry) =>
                matchesCaisseFinancialBarber(entry, activeBarberId, roster) &&
                getAuthoritativeCaisseEntryDate(entry) === selectedDate &&
                entry.type === 'expense' &&
                (Number(entry.amountPaidMAD) || 0) > 0 &&
                (!closedIso || getAuthoritativeCaisseEntryIso(entry) > closedIso)
            );

        const result = queueHassanFloatWithExpenseOffsetInstant({
          addedAmountMAD: Math.round(amt),
          date: targetDate,
          openExpenseEntries,
          actorRole: sessionRole,
          actorName: staffName,
          note: floatNote.trim() || undefined,
        });

        setOpenForm('none');
        setFloatAmount('');
        setFloatNote('');
        setFloatSubmitting(false);
        if (activeBarberId) startPostEntryTimer();

        if (result.offsetAppliedMAD > 0 && result.remainingFloatMAD > 0) {
          showToast(
            result.offlineCreated
              ? 'تم حفظ تصفية «شحال هز» والباقي في الكاش المحلي (بدون إنترنت) ✓'
              : 'تمت تصفية «شحال هز» وإضافة الباقي في الصرف ✓',
            result.offlineCreated
              ? `تصفية شحال هز: ${result.offsetAppliedMAD} MAD · الصرف الباقي: +${result.remainingFloatMAD} MAD · ستتم المزامنة تلقائياً فور عودة الإنترنت`
              : `تصفية شحال هز: ${result.offsetAppliedMAD} MAD · الصرف الباقي: +${result.remainingFloatMAD} MAD`,
            result.offlineCreated ? 'info' : 'success'
          );
        } else if (result.offsetAppliedMAD > 0 && result.remainingFloatMAD === 0) {
          showToast(
            result.offlineCreated
              ? 'تم حفظ تصفية «شحال هز» في الكاش المحلي (بدون إنترنت) ✓'
              : 'تمت تصفية «شحال هز» من مبلغ الصرف ✓',
            result.offlineCreated
              ? `خُصم ${result.offsetAppliedMAD} MAD من شحال هز · ستتم المزامنة تلقائياً فور عودة الإنترنت`
              : `خُصم ${result.offsetAppliedMAD} MAD من شحال هز`,
            result.offlineCreated ? 'info' : 'success'
          );
        } else {
          showToast(
            result.offlineCreated
              ? 'تم حفظ الصرف في الكاش المحلي (بدون إنترنت) ✓'
              : pickLang(lang, {
                  ar: 'تمت إضافة فلوس الصرف (حساب حسن) ✓',
                  fr: 'Fond de caisse ajouté (Hassan) ✓',
                  amz: 'ⵜⵜⵓⵔⵏⴰⵏ ⵉⴷⵔⵉⵎⵏ ⵏ ⵓⵙⵏⴼⵍ ✓',
                  en: 'Float added (Hassan) ✓',
                  es: 'Fondo de cambio añadido (Hassan) ✓',
                  zh: '已添加备用零钱（Hassan 账户）✓',
                  pt: 'Troco adicionado (Hassan) ✓',
                  de: 'Wechselgeld hinzugefügt (Hassan) ✓',
                  hi: 'चेंज राशि जोड़ी गई (Hassan) ✓',
                }),
            result.offlineCreated
              ? `+${result.remainingFloatMAD} MAD · ستتم المزامنة تلقائياً فور عودة الإنترنت`
              : `+${result.remainingFloatMAD} MAD`,
            result.offlineCreated ? 'info' : 'success'
          );
        }
        return;
      }

      const createdEntry = queueCaisseEntryInstant({
        barberId: 'hassan',
        barberName: hassanMeta.name,
        type: targetType,
        date: targetDate,
        expectedAmountMAD: amt,
        amountPaidMAD: amt,
        creditAmountMAD: 0,
        creditRemainingMAD: 0,
        creditStatus: 'none',
        note: floatNote.trim() || defaultNote,
        createdByRole: sessionRole,
        createdByName: staffName,
      });
      setOpenForm('none');
      setFloatAmount('');
      setFloatNote('');
      setFloatSubmitting(false);
      if (activeBarberId) startPostEntryTimer();
      showToast(
        createdEntry.offlineCreated
          ? 'تم حفظ الصرف في الكاش المحلي (بدون إنترنت) ✓'
          : floatMode === 'return'
          ? 'تم تسجيل إرجاع الصرف (حساب حسن) ✓'
          : pickLang(lang, {
              ar: 'تمت إضافة فلوس الصرف (حساب حسن) ✓',
              fr: 'Fond de caisse ajouté (Hassan) ✓',
              amz: 'ⵜⵜⵓⵔⵏⴰⵏ ⵉⴷⵔⵉⵎⵏ ⵏ ⵓⵙⵏⴼⵍ ✓',
              en: 'Float added (Hassan) ✓',
              es: 'Fondo de cambio añadido (Hassan) ✓',
              zh: '已添加备用零钱（Hassan 账户）✓',
              pt: 'Troco adicionado (Hassan) ✓',
              de: 'Wechselgeld hinzugefügt (Hassan) ✓',
              hi: 'चेंज राशि जोड़ी गई (Hassan) ✓',
            }),
        createdEntry.offlineCreated
          ? `${floatMode === 'return' ? '-' : '+'}${amt} MAD · ستتم المزامنة تلقائياً فور عودة الإنترنت`
          : `${floatMode === 'return' ? '-' : '+'}${amt} MAD`,
        createdEntry.offlineCreated ? 'info' : 'success'
      );
    } catch (err) {
      console.error('Failed to add float:', err);
      setFloatSubmitting(false);
    }
  };

  // Atomic Credit Repayment (Synchronous instant local commit)
  const handleConfirmRepay = (creditEntry: CaisseEntry) => {
    const amt = Math.max(0, Number(repayAmountInput) || 0);
    if (amt <= 0) return;
    const usedMethod: PaymentMethod = repayPaymentMethod;
    try {
      const repayment = queueCaisseCreditRepaymentInstant({
        creditEntry,
        amountRepaidMAD: amt,
        repaidDate: businessTodayStr,
        paymentMethod: usedMethod,
        actorRole: sessionRole,
        actorName: staffName,
      });
      setRepayingEntryId(null);
      setRepayAmountInput('');
      setRepayPaymentMethod('cash');
      setRepayBusy(false);
      showToast(
        repayment.offlineCreated
          ? 'تم حفظ خلاص الكريدي في الكاش المحلي (بدون إنترنت) ✓'
          : usedMethod === 'online_bank'
          ? 'تم تسجيل خلاص الكريدي أونلاين لكونط حسن ✓'
          : pickLang(lang, {
              ar: 'تم تسجيل خلاص الكريدي ✓',
              fr: 'Remboursement enregistré ✓',
              amz: 'ⵉⵜⵜⵓⵣⵎⵎⴻⵎ ⵓⴼⵔⵓ ⵏ ⵓⴽⵔⵉⴷⵉ ✓',
              en: 'Credit repayment recorded ✓',
              es: 'Pago de crédito registrado ✓',
              zh: '已记录赊账还款 ✓',
              pt: 'Pagamento de crédito registrado ✓',
              de: 'Kreditrückzahlung verbucht ✓',
              hi: 'उधार भुगतान दर्ज किया गया ✓',
            }),
        repayment.offlineCreated
          ? `${amt} MAD · ستتم المزامنة تلقائياً فور عودة الإنترنت`
          : `${amt} MAD`,
        repayment.offlineCreated ? 'info' : 'success'
      );
    } catch (err) {
      console.error('Credit repayment failed:', err);
      setRepayBusy(false);
    }
  };

  // Master: Commission Update
  const handleSaveCommission = async () => {
    if (sessionRole !== 'master') return;
    const pct = Math.max(0, Math.min(100, Number(commissionInput) || 50));
    setCommissionBusy(true);
    try {
      await updateBarberCommissionPercent(
        activeBarberId,
        pct,
        staffName,
        activePeriodOverrides
      );
      showToast(
        pickLang(lang, {
          ar: `تم تحديث نسبة ${activeBarberMeta.arName} إلى ${pct}%`,
          fr: `Commission mise à jour : ${pct}%`,
          amz: `ⵜⵜⵓⵙⴷⵖⵉ ⵜⴰⴼⵓⵍⵜ : ${pct}%`,
          en: `Commission updated to ${pct}%`,
          es: `Comisión actualizada a ${pct}%`,
          zh: `${activeBarberMeta.name} 提成比例已更新为 ${pct}%`,
          pt: `Comissão atualizada para ${pct}%`,
          de: `Provision aktualisiert auf ${pct}%`,
          hi: `कमीशन ${pct}% पर अपडेट किया गया`,
        }),
        '',
        'success'
      );
    } catch (err) {
      console.error('Failed to save commission:', err);
    } finally {
      setCommissionBusy(false);
    }
  };

  const handleAddPeriodCommissionOverride = async () => {
    if (sessionRole !== 'master' || !activeBarberId) return;
    const pct = Math.max(0, Math.min(100, Math.round(Number(newPctValue) || 50)));
    const nextRule: CommissionPeriodOverride = {
      id: `cpo_${Date.now().toString(36)}`,
      label:
        newPctLabel.trim() ||
        (newPctScope === 'month'
          ? `نسبة شهر ${newPctMonth}`
          : `فترة ${newPctStartDate} → ${newPctEndDate || newPctStartDate}`),
      scope: newPctScope,
      ...(newPctScope === 'month'
        ? { month: newPctMonth }
        : {
            startDate: newPctStartDate,
            endDate: newPctEndDate || newPctStartDate,
          }),
      commissionPercent: pct,
    };
    const nextOverrides = [...activePeriodOverrides, nextRule];
    setCommissionBusy(true);
    try {
      await updateBarberCommissionPercent(
        activeBarberId,
        baseCommissionPct,
        staffName,
        nextOverrides
      );
      setNewPctLabel('');
      showToast(`تم تفعيل نسبة ${pct}% للفترة المحددة ✓`, '', 'success');
    } catch (err) {
      console.error('Failed to add commission period override:', err);
    } finally {
      setCommissionBusy(false);
    }
  };

  const handleDeletePeriodCommissionOverride = async (overrideId: string) => {
    if (sessionRole !== 'master' || !activeBarberId) return;
    const nextOverrides = activePeriodOverrides.filter((o) => o.id !== overrideId);
    setCommissionBusy(true);
    try {
      await updateBarberCommissionPercent(
        activeBarberId,
        baseCommissionPct,
        staffName,
        nextOverrides
      );
      showToast('تم حذف نسبة الفترة المحددة', '', 'info');
    } catch (err) {
      console.error('Failed to delete commission override:', err);
    } finally {
      setCommissionBusy(false);
    }
  };

  // Master: Close Daily Cycle ("تصفية الحساب اليومي / جمع حساب اليوم" — resets open daily drawer to 0 across all accounts)
  const handleCloseDayIntake = async () => {
    if (sessionRole !== 'master' || !activeBarberId) return;
    setDailyIntakeCloseBusy(true);
    try {
      const targetCloseDate = isLiveOpenDailyView ? businessTodayStr : selectedDate;
      const targetDayStats = isLiveOpenDailyView ? activeBarberOpenDailyStats : selectedDayStats;
      const targetExistingSettlement = findBarberDaySettlement(
        activeBarberId,
        targetCloseDate,
        settlementsMap,
        roster
      );
      let maxEntryCreatedAt = new Date(getTrustedNowMs()).toISOString().slice(0, 64);
      if (
        isLiveOpenDailyView &&
        activeBarberOpenDailyStats.lastDailyCloseIso &&
        activeBarberOpenDailyStats.lastDailyCloseIso >= maxEntryCreatedAt
      ) {
        const prevMs = Date.parse(activeBarberOpenDailyStats.lastDailyCloseIso);
        if (Number.isFinite(prevMs)) {
          maxEntryCreatedAt = new Date(prevMs + 1).toISOString().slice(0, 64);
        }
      }
      const sourceList = isLiveOpenDailyView ? activeBarberOpenDailyStats.openEntries : entries;
      for (const e of sourceList) {
        const entryIso = getAuthoritativeCaisseEntryIso(e);
        if (
          (isLiveOpenDailyView || getAuthoritativeCaisseEntryDate(e) === targetCloseDate) &&
          matchesCaisseFinancialBarber(e, activeBarberId, roster) &&
          entryIso &&
          entryIso > maxEntryCreatedAt
        ) {
          maxEntryCreatedAt = entryIso.slice(0, 64);
        }
      }
      await closeBarberDayIntake({
        barberId: activeBarberId,
        barberName: activeBarberMeta.name,
        date: targetCloseDate,
        dayStats: targetDayStats,
        carryOverOwedMAD: Math.max(0, cycleBalance.barberNetOwedMAD),
        confirmedBy: staffName,
        existingSettlement: targetExistingSettlement,
        maxEntryCreatedAt,
      });
      showToast(
        `تمت تصفية الحساب اليومي (${activeBarberMeta.arName} · ${targetCloseDate}) ✓`,
        'تم تصفير رصيد المجر اليومي إلى 0 MAD · الرصيد الشهري/التراكمي محفوظ',
        'success'
      );
    } catch (err) {
      console.error('Failed to close daily intake:', err);
    } finally {
      setDailyIntakeCloseBusy(false);
    }
  };

  // Master: Close ALL Barbers' Daily Cycles ("تصفية الحساب اليومي للجميع" — resets entire drawer to 0 MAD while preserving monthly/cycle balances)
  const handleCloseAllBarbersDayIntake = async () => {
    if (sessionRole !== 'master') return;
    setDailyIntakeCloseBusy(true);
    try {
      const targetCloseDate = isLiveOpenDailyView ? businessTodayStr : selectedDate;
      const closedCount = await closeAllBarbersDailyIntakeThrough({
        barbers: allCaisseBarbers,
        throughDate: targetCloseDate,
        entries,
        settingsMap,
        settlementsMap,
        cycles,
        rosterMembers: roster,
        manualCredits,
        confirmedBy: staffName,
      });
      showToast(
        closedCount > 0
          ? `تمت تصفية الحساب اليومي للجميع (${closedCount}) ✓`
          : `حساب المجر مصفّر ومغلق بالفعل (${targetCloseDate}) ✓`,
        'تم تصفير المجر اليومي إلى 0 MAD مع حفظ الرصيد الشهري والتراكمي',
        'success'
      );
    } catch (err) {
      console.error('Failed to close all barbers daily intake:', err);
    } finally {
      setDailyIntakeCloseBusy(false);
    }
  };

  // Caisse (Hassan selected): Open barber selection modal & settle chosen barbers' daily accounts manually
  const openDailySettlePickerModal = () => {
    setDailySettleSelectedIds(['hassan']);
    setDailySettlePickerOpen(true);
  };

  const toggleDailySettleBarberId = (barberId: string) => {
    setDailySettleSelectedIds((prev) =>
      prev.includes(barberId) ? prev.filter((id) => id !== barberId) : [...prev, barberId]
    );
  };

  const handleConfirmSelectedBarbersDailySettle = async () => {
    if (!isHassanSelectedInCaisse && sessionRole !== 'master') return;
    const selectedBarbers = activeCaisseBarbers.filter((b) =>
      dailySettleSelectedIds.includes(b.id)
    );
    if (selectedBarbers.length === 0) {
      showToast('اختر حلاقاً واحداً على الأقل للتصفية اليومية', '', 'warning');
      return;
    }
    setDailyIntakeCloseBusy(true);
    try {
      const targetCloseDate = isLiveOpenDailyView ? businessTodayStr : selectedDate;
      const closedCount = await closeAllBarbersDailyIntakeThrough({
        barbers: selectedBarbers,
        throughDate: targetCloseDate,
        entries,
        settingsMap,
        settlementsMap,
        cycles,
        rosterMembers: roster,
        manualCredits,
        confirmedBy: staffName,
      });
      setDailySettlePickerOpen(false);
      const selectedNames = selectedBarbers.map((b) => b.arName).join('، ');
      showToast(
        closedCount > 0
          ? `تمت تصفية الحساب اليومي (${closedCount}) ✓`
          : `الحساب اليومي مصفّر ومغلق بالفعل ✓`,
        closedCount > 0
          ? `${selectedNames} · تم تصفير المجر اليومي إلى 0 MAD`
          : selectedNames,
        'success'
      );
    } catch (err) {
      console.error('Failed to close selected barbers daily intake:', err);
      showToast('تعذر إتمام التصفية اليومية، يرجى المحاولة مرة أخرى', '', 'warning');
    } finally {
      setDailyIntakeCloseBusy(false);
    }
  };

  // Helper to get fresh per-barber previews for a given scope without stale state closures
  const computeAllBarbersPreviewForScope = (
    effectiveScope: 'full_open' | 'month' | 'custom_range'
  ) => {
    if (effectiveScope === payoutScope) {
      return allBarbersPayoutPreview;
    }
    const items = allCaisseBarbers.map((b) => ({
      barber: b,
      preview: computeBarberPeriodSettlementPreview({
        barberId: b.id,
        entries,
        settingsMap,
        cycles,
        scope: effectiveScope,
        month: payoutMonth,
        startDate: payoutStartDate,
        endDate: payoutEndDate,
        referenceDate: businessTodayStr,
        rosterMembers: roster,
      }),
    }));
    const barbersWithOpenEntries = items.filter(
      (item) =>
        item.preview.cycleBalance.openCycleEntries.length > 0 ||
        item.preview.cycleBalance.carryForwardMAD !== 0 ||
        item.preview.cycleBalance.barberNetOwedMAD !== 0
    );
    const scopedIncomeMAD = barbersWithOpenEntries.reduce(
      (s, x) => s + x.preview.cycleBalance.incomeMAD,
      0
    );
    const scopedOnlineBankMAD = barbersWithOpenEntries.reduce(
      (s, x) => s + x.preview.cycleBalance.onlineBankIncomeMAD,
      0
    );
    const scopedCashMAD = Math.max(0, scopedIncomeMAD - scopedOnlineBankMAD);
    return {
      items,
      barbersWithOpenEntries,
      totalIncomeMAD: Math.round(scopedIncomeMAD * 100) / 100,
      totalOnlineBankMAD: Math.round(scopedOnlineBankMAD * 100) / 100,
      totalCashMAD: Math.round(scopedCashMAD * 100) / 100,
      totalShopShareMAD: Math.round(barbersWithOpenEntries.reduce((s, x) => s + x.preview.cycleBalance.shopShareMAD, 0) * 100) / 100,
      totalBarberNetOwedMAD: Math.round(barbersWithOpenEntries.reduce((s, x) => s + x.preview.cycleBalance.barberNetOwedMAD, 0) * 100) / 100,
      totalEntryCount: barbersWithOpenEntries.reduce((s, x) => s + x.preview.cycleBalance.openCycleEntries.length, 0),
    };
  };

  // Execute Monthly / Cycle Payout Settlement After Balance Resolution Prompt (Positive Unpaid or Negative Shortfall)
  const executePayoutWithResolutions = async (
    targetMode: 'single' | 'all_barbers',
    resolutionsByBarber: Record<string, 'cleared' | 'carried_forward'>,
    paidNowByBarber: Record<string, string> = {},
    scopeOverride?: 'full_open' | 'month' | 'custom_range'
  ) => {
    if (sessionRole !== 'master') return;
    const effectiveScope = scopeOverride ?? payoutScope;
    setPayoutBusy(true);
    try {
      if (targetMode === 'all_barbers') {
        const previewBundle = computeAllBarbersPreviewForScope(effectiveScope);
        const targets = previewBundle.barbersWithOpenEntries;
        if (targets.length === 0 && openMonthlyPreview.openEntries.length === 0) {
          showToast('لا توجد عمليات مفتوحة للتصفية حالياً', '', 'info');
          return;
        }

        let unifiedSettledIso = new Date(getTrustedNowMs()).toISOString().slice(0, 64);
        if (
          openMonthlyPreview.lastReport?.settledThroughIso &&
          unifiedSettledIso <= openMonthlyPreview.lastReport.settledThroughIso
        ) {
          const prevMs = Date.parse(openMonthlyPreview.lastReport.settledThroughIso);
          if (Number.isFinite(prevMs)) {
            unifiedSettledIso = new Date(prevMs + 2).toISOString().slice(0, 64);
          }
        }
        for (const e of openMonthlyPreview.openEntries) {
          if (e.createdAt && e.createdAt >= unifiedSettledIso) {
            const eMs = Date.parse(e.createdAt);
            unifiedSettledIso = Number.isFinite(eMs)
              ? new Date(eMs + 1).toISOString().slice(0, 64)
              : e.createdAt.slice(0, 64);
          }
        }
        for (const item of targets) {
          const lastIso = item.preview.cycleBalance.lastSettledIso;
          if (lastIso && unifiedSettledIso <= lastIso) {
            const lMs = Date.parse(lastIso);
            if (Number.isFinite(lMs)) {
              unifiedSettledIso = new Date(lMs + 2).toISOString().slice(0, 64);
            }
          }
        }

        const settledByBarberId: Record<string, import('../types').CaisseCycleSettlement> = {};

        for (const item of targets) {
          const cb = item.preview.cycleBalance;
          const owed = Math.round(cb.barberNetOwedMAD);
          const chosenRes: 'cleared' | 'carried_forward' =
            owed === 0
              ? 'cleared'
              : resolutionsByBarber[cb.barberId] ||
                (owed < 0 ? 'carried_forward' : 'cleared');

          let paidNowVal: number | undefined = undefined;
          let carryForwardVal: number | undefined = undefined;
          if (owed < 0 && chosenRes === 'carried_forward') {
            carryForwardVal = owed;
          } else if (owed > 0 && chosenRes === 'carried_forward') {
            const rawPaid = Number(paidNowByBarber[cb.barberId] ?? '0');
            const cleanPaid = Number.isFinite(rawPaid)
              ? Math.max(0, Math.min(owed, Math.round(rawPaid)))
              : 0;
            paidNowVal = cleanPaid;
            carryForwardVal = Math.max(0, owed - cleanPaid);
          }

          const settledDoc = await confirmBarberCyclePayout({
            cycleBalance: cb,
            confirmedBy: staffName,
            businessDate: businessTodayStr,
            settlementPeriodScope: effectiveScope,
            periodStartDate: item.preview.periodStartDate,
            periodEndDate: item.preview.periodEndDate,
            negativeResolution: chosenRes,
            carryForwardBalanceMAD: carryForwardVal,
            paidNowMAD: paidNowVal,
            settledThroughIsoOverride:
              effectiveScope === 'full_open' ? unifiedSettledIso : undefined,
            note: payoutNote.trim() || undefined,
          });
          settledByBarberId[cb.barberId] = settledDoc;
        }

        let createdReport: CaissePeriodReport | null = null;
        if (effectiveScope === 'full_open') {
          const reportBreakdowns: CaissePeriodReportBarberRow[] = openMonthlyPreview.byBarber.map(
            (row) => {
              const settled = settledByBarberId[row.barberId];
              const settledPaid = settled ? Math.round(settled.barberSharePaidMAD) : 0;
              const totalPaid = Math.round(row.midPeriodPaidMAD + settledPaid);
              const carryOut = settled ? Math.round(settled.carryForwardBalanceMAD ?? 0) : 0;
              const balRes: CaissePeriodBalanceResolution = settled
                ? settled.negativeResolution === 'carried_forward'
                  ? 'carried_forward'
                  : 'cleared'
                : row.midPeriodPaidMAD > 0
                ? 'cleared'
                : 'none';
              return {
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
                paidMAD: totalPaid,
                carryForwardOutMAD: carryOut,
                balanceResolution: balRes,
                entryCount: row.entryCount,
              };
            }
          );

          createdReport = await saveCaissePeriodReportSnapshot({
            reportType: 'monthly',
            preview: openMonthlyPreview,
            settledThroughIso: unifiedSettledIso,
            businessDate: businessTodayStr,
            confirmedBy: staffName,
            barberBreakdownsOverride: reportBreakdowns,
            note: payoutNote.trim() || undefined,
          });
          setSelectedMonthlyReportId(createdReport.id);
          setAccountantTab('periods');
        }

        setNegativePayoutPrompt(null);
        setPayoutConfirmOpen(false);
        setPayoutNote('');
        showToast(
          createdReport
            ? `تمت تصفية الحساب الشهري وإصدار التقرير الشهري ✓`
            : `تمت تصفية حسابات جميع الحلاقين معاً (${targets.length}) ✓`,
          createdReport
            ? `إجمالي المحل: ${createdReport.totalShopIncomeMAD} MAD${
                (createdReport.totalOnlineBankIncomeMAD ?? 0) > 0
                  ? ` (داز للبنك: ${createdReport.totalOnlineBankIncomeMAD} MAD)`
                  : ''
              } · مدفوع: ${createdReport.totalPaidToBarbersMAD} MAD`
            : `${previewBundle.totalBarberNetOwedMAD} MAD${
                previewBundle.totalOnlineBankMAD > 0
                  ? ` (داز للبنك: ${previewBundle.totalOnlineBankMAD} MAD)`
                  : ''
              }`,
          'success'
        );
      } else {
        const singlePreview =
          effectiveScope === payoutScope
            ? payoutPreview
            : activeBarberId
            ? computeBarberPeriodSettlementPreview({
                barberId: activeBarberId,
                entries,
                settingsMap,
                cycles,
                scope: effectiveScope,
                month: payoutMonth,
                startDate: payoutStartDate,
                endDate: payoutEndDate,
                referenceDate: businessTodayStr,
                rosterMembers: roster,
              })
            : {
                cycleBalance,
                periodStartDate: undefined as string | undefined,
                periodEndDate: undefined as string | undefined,
              };
        const targetCycle = singlePreview.cycleBalance;
        const owed = Math.round(targetCycle.barberNetOwedMAD);
        const chosenRes: 'cleared' | 'carried_forward' =
          owed === 0
            ? 'cleared'
            : resolutionsByBarber[targetCycle.barberId] ||
              (owed < 0 ? 'carried_forward' : 'cleared');

        let paidNowVal: number | undefined = undefined;
        let carryForwardVal: number | undefined = undefined;
        if (owed < 0 && chosenRes === 'carried_forward') {
          carryForwardVal = owed;
        } else if (owed > 0 && chosenRes === 'carried_forward') {
          const rawPaid = Number(paidNowByBarber[targetCycle.barberId] ?? '0');
          const cleanPaid = Number.isFinite(rawPaid)
            ? Math.max(0, Math.min(owed, Math.round(rawPaid)))
            : 0;
          paidNowVal = cleanPaid;
          carryForwardVal = Math.max(0, owed - cleanPaid);
        }

        const settledDoc = await confirmBarberCyclePayout({
          cycleBalance: targetCycle,
          confirmedBy: staffName,
          businessDate: businessTodayStr,
          settlementPeriodScope: effectiveScope,
          periodStartDate: singlePreview.periodStartDate,
          periodEndDate: singlePreview.periodEndDate,
          negativeResolution: chosenRes,
          carryForwardBalanceMAD: carryForwardVal,
          paidNowMAD: paidNowVal,
          note: payoutNote.trim() || undefined,
        });
        setNegativePayoutPrompt(null);
        setPayoutConfirmOpen(false);
        setPayoutNote('');
        const carriedOut = settledDoc.carryForwardBalanceMAD ?? 0;
        showToast(
          pickLang(lang, {
            ar: `تمت تصفية حساب ${activeBarberMeta.arName} ✓`,
            fr: `Compte de ${activeBarberMeta.name} soldé ✓`,
            amz: `ⵉⵜⵜⵓⵙⴼⴹ ⵓⵙⵉⴹⵏ ⵏ ${activeBarberMeta.arName} ✓`,
            en: `Payout settled for ${activeBarberMeta.name} ✓`,
            es: `Cuenta liquidada para ${activeBarberMeta.name} ✓`,
            zh: `已结清 ${activeBarberMeta.name} 账户 ✓`,
            pt: `Conta de ${activeBarberMeta.name} acertada ✓`,
            de: `Abrechnung für ${activeBarberMeta.name} erledigt ✓`,
            hi: `${activeBarberMeta.name} का हिसाब निपट गया ✓`,
          }),
          chosenRes === 'carried_forward' && carriedOut !== 0
            ? `مدفوع: ${settledDoc.barberSharePaidMAD} MAD · مرحل للدورة الجاية: ${carriedOut} MAD`
            : `${settledDoc.barberSharePaidMAD} MAD`,
          'success'
        );
      }
    } catch (err) {
      console.error('Failed to confirm payout settlement:', err);
      showToast('تعذر إتمام تصفية الحساب الشهري، يرجى المحاولة مرة أخرى', '', 'warning');
    } finally {
      setPayoutBusy(false);
    }
  };

  // Master: Confirm Manual Monthly / Period Settlement (Single Barber OR All Barbers Together + Monthly Report)
  const handleConfirmPayout = async (overrideOpts?: {
    targetMode?: 'single' | 'all_barbers';
    scope?: 'full_open' | 'month' | 'custom_range';
  }) => {
    if (sessionRole !== 'master') return;
    const effectiveMode = overrideOpts?.targetMode ?? payoutTargetMode;
    const effectiveScope = overrideOpts?.scope ?? payoutScope;

    if (effectiveMode === 'all_barbers') {
      const previewBundle = computeAllBarbersPreviewForScope(effectiveScope);
      const targets = previewBundle.barbersWithOpenEntries;
      if (targets.length === 0 && openMonthlyPreview.openEntries.length === 0) {
        showToast('لا توجد عمليات مفتوحة للتصفية حالياً', '', 'info');
        return;
      }
      const nonZeroItems = targets.filter(
        (item) => Math.round(item.preview.cycleBalance.barberNetOwedMAD) !== 0
      );
      if (nonZeroItems.length > 0) {
        const initResolutions: Record<string, 'cleared' | 'carried_forward'> = {};
        const initPaidNow: Record<string, string> = {};
        nonZeroItems.forEach((item) => {
          const owed = Math.round(item.preview.cycleBalance.barberNetOwedMAD);
          initResolutions[item.barber.id] = owed < 0 ? 'carried_forward' : 'cleared';
          initPaidNow[item.barber.id] = '0';
        });
        setNegativePayoutPrompt({
          mode: 'all_barbers',
          scope: effectiveScope,
          barbers: nonZeroItems.map((item) => {
            const owed = Math.round(item.preview.cycleBalance.barberNetOwedMAD);
            return {
              barberId: item.barber.id,
              arName: item.barber.arName,
              negativeAmountMAD: owed,
              balanceKind: owed < 0 ? 'negative_shortfall' : 'positive_unpaid',
              cycleBalance: item.preview.cycleBalance,
              periodStartDate: item.preview.periodStartDate,
              periodEndDate: item.preview.periodEndDate,
            };
          }),
          resolutions: initResolutions,
          paidNowInputs: initPaidNow,
        });
        return;
      }
      await executePayoutWithResolutions('all_barbers', {}, {}, effectiveScope);
    } else {
      const singlePreview =
        effectiveScope === payoutScope
          ? payoutPreview
          : activeBarberId
          ? computeBarberPeriodSettlementPreview({
              barberId: activeBarberId,
              entries,
              settingsMap,
              cycles,
              scope: effectiveScope,
              month: payoutMonth,
              startDate: payoutStartDate,
              endDate: payoutEndDate,
              referenceDate: businessTodayStr,
              rosterMembers: roster,
            })
          : {
              cycleBalance,
              periodStartDate: undefined as string | undefined,
              periodEndDate: undefined as string | undefined,
            };
      const targetCycle = singlePreview.cycleBalance;
      const owed = Math.round(targetCycle.barberNetOwedMAD);
      if (owed !== 0) {
        setNegativePayoutPrompt({
          mode: 'single',
          scope: effectiveScope,
          barbers: [
            {
              barberId: targetCycle.barberId,
              arName: activeBarberMeta.arName,
              negativeAmountMAD: owed,
              balanceKind: owed < 0 ? 'negative_shortfall' : 'positive_unpaid',
              cycleBalance: targetCycle,
              periodStartDate: singlePreview.periodStartDate,
              periodEndDate: singlePreview.periodEndDate,
            },
          ],
          resolutions: {
            [targetCycle.barberId]: owed < 0 ? 'carried_forward' : 'cleared',
          },
          paidNowInputs: {
            [targetCycle.barberId]: '0',
          },
        });
        return;
      }
      await executePayoutWithResolutions('single', {}, {}, effectiveScope);
    }
  };

  // Master: Confirm Manual Annual Settlement ("تصفية الحساب السنوي" -> saves "التقرير السنوي" & resets open annual cycle)
  const handleConfirmAnnualSettlement = async () => {
    if (sessionRole !== 'master') return;
    if (openAnnualPreview.entryCount === 0 && openAnnualPreview.totalShopIncomeMAD === 0) {
      showToast('لا توجد عمليات مفتوحة في الدورة السنوية الحالية', '', 'info');
      return;
    }
    setAnnualSettleBusy(true);
    try {
      const report = await confirmAnnualPeriodSettlement({
        preview: openAnnualPreview,
        confirmedBy: staffName,
        businessDate: businessTodayStr,
        note: annualSettleNote.trim() || undefined,
      });
      setAnnualSettleModalOpen(false);
      setAnnualSettleNote('');
      setSelectedAnnualReportId(report.id);
      setAccountantTab('annual');
      showToast(
        'تمت تصفية الحساب السنوي وإصدار التقرير السنوي ✓',
        `المجموع لي دخل المحل: ${report.totalShopIncomeMAD} MAD${
          (report.totalOnlineBankIncomeMAD ?? 0) > 0
            ? ` (داز للبنك: ${report.totalOnlineBankIncomeMAD} MAD)`
            : ''
        } · صافي المحل: ${report.totalShopShareMAD} MAD`,
        'success'
      );
    } catch (err) {
      console.error('Failed to confirm annual settlement:', err);
      showToast('تعذر إتمام تصفية الحساب السنوي، يرجى المحاولة مرة أخرى', '', 'warning');
    } finally {
      setAnnualSettleBusy(false);
    }
  };

  const handleConfirmDeletePeriodReport = async () => {
    if (sessionRole !== 'master' || !confirmDeletePeriodReport) return;
    setDeletePeriodReportBusy(true);
    try {
      const targetId = confirmDeletePeriodReport.id;
      const targetType = confirmDeletePeriodReport.reportType;
      await deleteCaissePeriodReport(targetId);
      if (targetType === 'monthly' && selectedMonthlyReportId === targetId) {
        setSelectedMonthlyReportId(null);
      }
      if (targetType === 'annual' && selectedAnnualReportId === targetId) {
        setSelectedAnnualReportId(null);
      }
      setConfirmDeletePeriodReport(null);
      showToast('تم حذف التقرير المحفوظ ✓', '', 'info');
    } catch (err) {
      console.error('Failed to delete period report:', err);
      showToast('تعذر حذف التقرير، يرجى المحاولة مرة أخرى', '', 'warning');
    } finally {
      setDeletePeriodReportBusy(false);
    }
  };

  // Master: Isolated Edit / Clear of Barber Balance (Zeroes negative balance or sets/adjusts isolated barber balance without altering shop totals or other barbers)
  const openBalanceAdjustModal = (preferredMode?: 'zero_negative' | 'set_target' | 'delta') => {
    if (sessionRole !== 'master' || !activeBarberId) return;
    const isNeg = cycleBalance.barberNetOwedMAD < 0;
    const mode = preferredMode || (isNeg ? 'zero_negative' : 'set_target');
    setBalanceAdjustMode(mode);
    setBalanceAdjustDirection('credit');
    setBalanceAdjustAmount(
      mode === 'zero_negative' && isNeg
        ? String(Math.abs(Math.round(cycleBalance.barberNetOwedMAD)))
        : mode === 'set_target'
        ? '0'
        : ''
    );
    setBalanceAdjustNote(
      mode === 'zero_negative' && isNeg
        ? `تصفية الرصيد السالب (${cycleBalance.barberNetOwedMAD} MAD) — دفع المبلغ معزولاً`
        : ''
    );
    setBalanceAdjustDate(businessTodayStr);
    setBalanceAdjustModalOpen(true);
  };

  const handleSubmitBalanceAdjustment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (sessionRole !== 'master' || !activeBarberId) return;
    const currentBal = Math.round(cycleBalance.barberNetOwedMAD);
    let direction: 'credit' | 'debit' = 'credit';
    let amt = 0;
    let autoNote = '';

    if (balanceAdjustMode === 'zero_negative') {
      if (currentBal >= 0) {
        showToast('رصيد الحلاق ليس سالباً حالياً', '', 'info');
        return;
      }
      direction = 'credit';
      amt = Math.abs(currentBal);
      autoNote = `تصفير الرصيد السالب (${currentBal} MAD) — أداء الحلاق معزول`;
    } else if (balanceAdjustMode === 'set_target') {
      const targetVal = Math.round(Number(balanceAdjustAmount) || 0);
      const diff = targetVal - currentBal;
      if (diff === 0) {
        showToast('الرصيد يطابق هذا المبلغ بالفعل', '', 'info');
        return;
      }
      direction = diff > 0 ? 'credit' : 'debit';
      amt = Math.abs(diff);
      autoNote = `تعديل رصيد ${activeBarberMeta.arName} من ${currentBal} إلى ${targetVal} MAD (معزول)`;
    } else {
      amt = Math.max(0, Math.round(Number(balanceAdjustAmount) || 0));
      direction = balanceAdjustDirection;
      autoNote =
        direction === 'credit'
          ? `رصيد مدوّر من الشهر الفايت (+${amt} MAD لـ ${activeBarberMeta.arName}) — داز ليه وبقى ليه حتى يبغيه`
          : `خصم / تعديل رصيد (−${amt} MAD على ${activeBarberMeta.arName})`;
    }

    if (amt <= 0) {
      showToast('أدخل مبلغاً أكبر من 0', '', 'warning');
      return;
    }

    try {
      const createdEntry = queueCaisseEntryInstant({
        barberId: activeBarberId,
        barberName: activeBarberMeta.name,
        type: 'barber_adjustment',
        adjustmentDirection: direction,
        date: balanceAdjustDate || businessTodayStr,
        expectedAmountMAD: amt,
        amountPaidMAD: amt,
        creditAmountMAD: 0,
        creditRemainingMAD: 0,
        creditStatus: 'none',
        note: balanceAdjustNote.trim() || autoNote,
        createdByRole: 'master',
        createdByName: staffName,
      });
      setBalanceAdjustModalOpen(false);
      setBalanceAdjustAmount('');
      setBalanceAdjustNote('');
      setBalanceAdjustBusy(false);
      showToast(
        createdEntry.offlineCreated
          ? 'تم حفظ التسوية في الكاش المحلي (بدون إنترنت) ✓'
          : `تم تعديل رصيد ${activeBarberMeta.arName} بشكل معزول ✓`,
        createdEntry.offlineCreated
          ? `${direction === 'credit' ? '+' : '-'}${amt} MAD · ستتم المزامنة تلقائياً فور عودة الإنترنت`
          : `${direction === 'credit' ? '+' : '-'}${amt} MAD (دون المساس بباقي الحلاقين أو المحل)`,
        createdEntry.offlineCreated ? 'info' : 'success'
      );
    } catch (err) {
      console.error('Failed to adjust barber balance:', err);
      setBalanceAdjustBusy(false);
    }
  };

  // Non-Hassan Barber: Return part of withdrawal or add funds back into remaining balance
  // Reconciles withdrawals ("شحال هز") & remaining balance ("شحال بقى ليه") without inflating haircut income or shop share.
  const openBalanceReturnModal = () => {
    if (!activeBarberId || isActiveHassanAccount) return;
    setBalanceReturnAmount('');
    setBalanceReturnNote('');
    setBalanceReturnBusy(false);
    setBalanceReturnModalOpen(true);
  };

  const handleSubmitBalanceReturn = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeBarberId || isActiveHassanAccount || balanceReturnBusy) return;
    const amt = Math.max(0, Math.round(evaluateAmountExpression(balanceReturnAmount)));
    if (amt <= 0) {
      showToast(
        pickLang(lang, {
          ar: 'أدخل مبلغاً أكبر من 0',
          fr: 'Entrez un montant supérieur à 0',
          amz: 'ⵙⴽⵛⵎ ⴰⵜⵉⴳ ⵓⴳⴳⴰⵔ ⵏ 0',
          en: 'Enter an amount greater than 0',
          es: 'Ingresa un monto mayor que 0',
          zh: '请输入大于 0 的金额',
          pt: 'Digite um valor maior que 0',
          de: 'Betrag größer als 0 eingeben',
          hi: '0 से अधिक राशि दर्ज करें',
        }),
        '',
        'warning'
      );
      return;
    }

    const openExpensesBefore = Math.max(0, Math.round(cycleBalance.expensesMAD));
    const autoNote =
      openExpensesBefore > 0
        ? amt <= openExpensesBefore
          ? `إرجاع من السحوبات (+${amt} MAD لرصيد ${activeBarberMeta.arName})`
          : `إرجاع السحوبات (${openExpensesBefore} MAD) + إضافة للرصيد المتبقي (+${amt - openExpensesBefore} MAD)`
        : `إضافة للرصيد المتبقي لـ ${activeBarberMeta.arName} (+${amt} MAD)`;

    const targetDate = isLiveOpenDailyView ? businessTodayStr : selectedDate;
    const createdAtOverride =
      sessionRole === 'master' && !isLiveOpenDailyView
        ? computeClosedDayCreatedAtOverride({
            barberId: activeBarberId,
            date: targetDate,
            entries,
            settlementsMap,
            rosterMembers: roster,
            businessTodayStr,
          })
        : undefined;

    setBalanceReturnBusy(true);
    try {
      const createdEntry = queueCaisseEntryInstant({
        barberId: activeBarberId,
        barberName: activeBarberMeta.name,
        type: 'barber_balance_return',
        date: targetDate,
        expectedAmountMAD: amt,
        amountPaidMAD: amt,
        creditAmountMAD: 0,
        creditRemainingMAD: 0,
        creditStatus: 'none',
        note: (balanceReturnNote.trim() || autoNote).slice(0, 400),
        createdByRole: sessionRole,
        createdByName: staffName,
        createdAtOverride,
      });

      if (sessionRole === 'master' && !isLiveOpenDailyView) {
        void resyncBarberDayArchiveAndSettlement({
          barberId: activeBarberId,
          date: targetDate,
          settingsMap,
          settlementsMap,
          rosterMembers: roster,
          currentBusinessDate: businessTodayStr,
        });
      }

      setBalanceReturnModalOpen(false);
      setBalanceReturnAmount('');
      setBalanceReturnNote('');
      setBalanceReturnBusy(false);
      startPostEntryTimer();

      const nextExpenses = Math.max(0, openExpensesBefore - amt);
      const nextNetOwed = Math.round(cycleBalance.barberNetOwedMAD + amt);
      showToast(
        createdEntry.offlineCreated
          ? 'تم حفظ الإرجاع / الإضافة في الكاش المحلي ✓'
          : pickLang(lang, {
              ar: 'تمت إضافة المبلغ لرصيد الحلاق وتحديث السحوبات ✓',
              fr: 'Montant ajouté au solde et retraits mis à jour ✓',
              amz: 'ⵉⵜⵜⵓⵔⵏⴰ ⵡⴰⵜⵉⴳ ⵖⵔ ⵓⵎⵓⵔ ⵏ ⵓⵎⵣⵣⴰⴳ ✓',
              en: 'Added to barber balance & reconciled withdrawals ✓',
              es: 'Añadido al saldo del barbero y conciliado ✓',
              zh: '已加入理发师余额并冲减支取 ✓',
              pt: 'Adicionado ao saldo do barbeiro e conciliado ✓',
              de: 'Zum Barbier-Saldo addiert & verrechnet ✓',
              hi: 'नाई के बैलेंस में जोड़ा और निकासी समायोजित की गई ✓',
            }),
        createdEntry.offlineCreated
          ? `+${amt} MAD · ستتم المزامنة تلقائياً فور عودة الإنترنت`
          : isBoxVisible('kpi_net') && isBoxVisible('kpi_expenses')
          ? `+${amt} MAD · السحوبات: ${nextExpenses} MAD · الباقي: ${nextNetOwed} MAD`
          : `+${amt} MAD (${activeBarberMeta.arName})`,
        createdEntry.offlineCreated ? 'info' : 'success'
      );
    } catch (err) {
      console.error('Failed to add barber balance return:', err);
      setBalanceReturnBusy(false);
    }
  };

  const handleSubmitCaisseCreditSettlementRequest = async (entry: CaisseEntry) => {
    const rawNum = Math.max(0, Number(settleReqAmountInput) || 0);
    const maxRem = getEffectiveCaisseCreditRemaining(entry);
    const cleanAmt = Math.min(maxRem, rawNum > 0 ? rawNum : maxRem);
    if (cleanAmt <= 0) {
      showToast('أدخل مبلغاً أكبر من 0', '', 'warning');
      return;
    }
    setSettleReqBusy(true);
    try {
      await submitCreditSettlementRequest({
        sourceType: 'caisse',
        sourceId: entry.id,
        barberId: entry.barberId,
        barberName: activeBarberMeta.arName || entry.barberName,
        clientName: entry.clientName || 'زبون',
        clientPhone: entry.clientPhone || '',
        actionType: settleReqAction,
        paymentMethod: settleReqAction === 'pay' ? settleReqPaymentMethod : undefined,
        originalRemainingMAD: maxRem,
        requestedAmountMAD: cleanAmt,
        note: settleReqNoteInput.trim() || undefined,
        submittedBy: staffName,
        submittedRole: sessionRole === 'master' ? 'master' : sessionRole === 'caisse' ? 'caisse' : 'barber',
      });
      setSettleReqEntryId(null);
      setSettleReqPaymentMethod('cash');
      setSettleReqNoteInput('');
      showToast(
        settleReqAction === 'pay'
          ? 'تم إرسال طلب خلاص الكريدي للمشرف حسن ✓'
          : 'تم إرسال طلب فك الكريدي للمشرف حسن ✓',
        `${cleanAmt} MAD`,
        'success'
      );
    } catch (err) {
      console.error('Failed to submit credit settlement request:', err);
    } finally {
      setSettleReqBusy(false);
    }
  };

  const handleConfirmManualCreditRepay = async (rec: ClientCreditRecord) => {
    if (sessionRole !== 'master') return;
    const barberShare = getManualCreditRemainingForBarber(rec, activeBarberId, roster);
    const maxRem = barberShare > 0 ? barberShare : getEffectiveManualCreditRemaining(rec);
    const amt = Math.min(maxRem, Math.max(0, Number(repayManualAmountInput) || 0));
    if (amt <= 0) return;
    const usedMethod: PaymentMethod = repayManualPaymentMethod;
    setRepayManualBusy(true);
    try {
      await recordManualCreditPayment(rec, amt, {
        paymentMethod: usedMethod,
        actorName: staffName,
        barberId: activeBarberId,
        rosterMembers: roster,
      });
      setRepayingManualId(null);
      setRepayManualAmountInput('');
      setRepayManualPaymentMethod('cash');
      showToast(
        usedMethod === 'online_bank'
          ? 'تم تسجيل خلاص الكريدي أونلاين لكونط حسن ✓'
          : pickLang(lang, {
              ar: 'تم تسجيل خلاص الكريدي ✓',
              fr: 'Remboursement enregistré ✓',
              amz: 'ⵉⵜⵜⵓⵣⵎⵎⴻⵎ ⵓⴼⵔⵓ ⵏ ⵓⴽⵔⵉⴷⵉ ✓',
              en: 'Credit payment recorded ✓',
              es: 'Pago de crédito registrado ✓',
              zh: '已记录赊账还款 ✓',
              pt: 'Pagamento de crédito registrado ✓',
              de: 'Kreditrückzahlung verbucht ✓',
              hi: 'उधार भुगतान दर्ज किया गया ✓',
            }),
        `${amt} MAD`,
        'success'
      );
    } catch (err) {
      console.error('Manual credit repayment failed:', err);
    } finally {
      setRepayManualBusy(false);
    }
  };

  const handleSubmitManualCreditSettlementRequest = async (rec: ClientCreditRecord) => {
    const rawNum = Math.max(0, Number(settleReqManualAmountInput) || 0);
    const barberShare = getManualCreditRemainingForBarber(rec, activeBarberId, roster);
    const maxRem = barberShare > 0 ? barberShare : getEffectiveManualCreditRemaining(rec);
    const cleanAmt = Math.min(maxRem, rawNum > 0 ? rawNum : maxRem);
    if (cleanAmt <= 0) {
      showToast('أدخل مبلغاً أكبر من 0', '', 'warning');
      return;
    }
    setSettleReqManualBusy(true);
    try {
      await submitCreditSettlementRequest({
        sourceType: 'manual',
        sourceId: rec.id,
        barberId: activeBarberId || rec.barberId || 'hassan',
        barberName: activeBarberMeta.arName || rec.barberName,
        clientName: rec.clientName || 'زبون',
        clientPhone: rec.clientPhone || '',
        actionType: settleReqManualAction,
        paymentMethod: settleReqManualAction === 'pay' ? settleReqManualPaymentMethod : undefined,
        originalRemainingMAD: maxRem,
        requestedAmountMAD: cleanAmt,
        note: settleReqManualNoteInput.trim() || undefined,
        submittedBy: staffName,
        submittedRole:
          sessionRole === 'master' ? 'master' : sessionRole === 'caisse' ? 'caisse' : 'barber',
      });
      setSettleReqManualId(null);
      setSettleReqManualPaymentMethod('cash');
      setSettleReqManualNoteInput('');
      showToast(
        settleReqManualAction === 'pay'
          ? 'تم إرسال طلب خلاص الكريدي للمشرف حسن ✓'
          : 'تم إرسال طلب فك الكريدي للمشرف حسن ✓',
        `${cleanAmt} MAD`,
        'success'
      );
    } catch (err) {
      console.error('Failed to submit manual credit settlement request:', err);
    } finally {
      setSettleReqManualBusy(false);
    }
  };

  // Master: Save Daily Note for Active Barber
  const handleSaveMasterDailyNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (sessionRole !== 'master' || !activeBarberId) return;
    setMasterNoteBusy(true);
    try {
      await saveMasterDailyBarberNote({
        barberId: activeBarberId,
        barberName: activeBarberMeta.name,
        date: selectedDate,
        masterNote: masterNoteInput,
        masterUpdatedBy: staffName,
        existingNote: currentDailyNote,
      });
      showToast(`تم حفظ الملاحظة اليومية لـ ${activeBarberMeta.arName} ✓`, formatDateDMY(selectedDate), 'success');
    } catch (err) {
      console.error('Failed to save master daily note:', err);
    } finally {
      setMasterNoteBusy(false);
    }
  };

  // Barber: Save Reply / Response Back to Master Admin
  const handleSaveBarberNoteReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeBarberId) return;
    setBarberReplyBusy(true);
    try {
      await saveBarberDailyNoteReply({
        barberId: activeBarberId,
        barberName: activeBarberMeta.name,
        date: selectedDate,
        barberReply: barberReplyInput,
        barberRepliedBy: staffName,
        existingNote: currentDailyNote,
      });
      showToast('تم إرسال الرد للإدارة (Hassan) ✓', formatDateDMY(selectedDate), 'success');
    } catch (err) {
      console.error('Failed to save barber note reply:', err);
    } finally {
      setBarberReplyBusy(false);
    }
  };

  // Save Entry / Credit Edit (Master Admin or PIN-verified Hassan in Caisse, or owning Barber for their drawer)
  const handleSaveEntryEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingEntry) return;
    const canDirectHassanEdit =
      sessionRole === 'master' || (isHassanSelectedInCaisse && hassanPinVerifiedInCaisse);
    const canEdit =
      canDirectHassanEdit ||
      (sessionRole === 'barber' && editingEntry.barberId === activeBarberId);
    if (!canEdit) return;
    setEditBusy(true);
    try {
      const effectiveType = canDirectHassanEdit ? editType : editingEntry.type;
      const effectiveBarberId = isFloatEntryType(effectiveType)
        ? 'hassan'
        : canDirectHassanEdit
        ? editBarberId
        : editingEntry.barberId;
      const effectiveBarberMeta = getCaisseBarberMeta(effectiveBarberId, roster);
      const nextPaid = Math.max(0, Number(editPaid) || 0);
      const isCreditCapable = effectiveType === 'income' || effectiveType === 'credit_repayment';
      const hasPaymentMethod = isCreditCapable || effectiveType === 'client_deposit';
      const nextCreditRem = isCreditCapable ? Math.max(0, Number(editCreditRem) || 0) : 0;
      const nextCreditOrig = isCreditCapable
        ? Math.max(Number(editingEntry.creditAmountMAD) || 0, nextCreditRem)
        : 0;
      const nextExpected = isCreditCapable
        ? Math.max(nextPaid + nextCreditRem, nextPaid)
        : nextPaid;
      const targetNewDate = canDirectHassanEdit ? editDate || editingEntry.date : editingEntry.date;
      await updateCaisseEntry(editingEntry.id, {
        barberId: effectiveBarberId,
        barberName: effectiveBarberMeta.name,
        type: effectiveType,
        adjustmentDirection:
          effectiveType === 'barber_adjustment' ? editAdjustmentDirection : undefined,
        amountPaidMAD: nextPaid,
        expectedAmountMAD: nextExpected,
        creditAmountMAD: nextCreditOrig,
        creditRemainingMAD: nextCreditRem,
        creditStatus: !isCreditCapable
          ? 'none'
          : nextCreditRem > 0
          ? nextPaid > 0
            ? 'partial'
            : 'open'
          : nextCreditOrig > 0
          ? 'paid'
          : 'none',
        clientName: editClientName.trim() || '',
        clientPhone: editClientPhone.trim() || '',
        expectedRepaymentDate: editRepayDate.trim() || '',
        paymentMethod: hasPaymentMethod ? editPaymentMethod : undefined,
        date: targetNewDate,
        note: editNote.trim(),
      });
      if (canDirectHassanEdit) {
        await resyncBarberDayArchiveAndSettlement({
          barberId: editingEntry.barberId,
          date: editingEntry.date,
          settingsMap,
          settlementsMap,
          rosterMembers: roster,
          currentBusinessDate: businessTodayStr,
        });
        if (effectiveBarberId !== editingEntry.barberId || targetNewDate !== editingEntry.date) {
          await resyncBarberDayArchiveAndSettlement({
            barberId: effectiveBarberId,
            date: targetNewDate,
            settingsMap,
            settlementsMap,
            rosterMembers: roster,
            currentBusinessDate: businessTodayStr,
          });
        }
      }
      setEditingEntry(null);
      showToast(
        pickLang(lang, {
          ar: 'تم تعديل البيانات بنجاح ✓',
          fr: 'Opération modifiée ✓',
          amz: 'ⵜⵜⵓⵙⵏⴼⵍ ⵜⵎⵀⵍⴰ ✓',
          en: 'Credit / entry updated ✓',
          es: 'Operación actualizada ✓',
          zh: '记录已修改 ✓',
          pt: 'Lançamento atualizado ✓',
          de: 'Eintrag aktualisiert ✓',
          hi: 'प्रविष्टि अपडेट हो गई ✓',
        }),
        '',
        'success'
      );
    } catch (err) {
      console.error('Failed to update entry:', err);
    } finally {
      setEditBusy(false);
    }
  };

  const handleConfirmDeleteEntry = async () => {
    const canDirectDelete =
      sessionRole === 'master' || (isHassanSelectedInCaisse && hassanPinVerifiedInCaisse);
    if (!canDirectDelete || !confirmDeleteEntry) return;
    const deletedEntry = confirmDeleteEntry;
    const targetId = deletedEntry.id;
    setDeleteEntryBusy(true);
    try {
      await deleteCaisseEntry(targetId);
      await resyncBarberDayArchiveAndSettlement({
        barberId: deletedEntry.barberId,
        date: deletedEntry.date,
        settingsMap,
        settlementsMap,
        rosterMembers: roster,
        currentBusinessDate: businessTodayStr,
      });
      setConfirmDeleteEntry(null);
      if (editingEntry?.id === targetId) setEditingEntry(null);
      if (selectedDrillEntry?.id === targetId) setSelectedDrillEntry(null);
      showToast(
        pickLang(lang, {
          ar: 'تم حذف العملية',
          fr: 'Opération supprimée',
          amz: 'ⵜⵜⵓⴽⴽⵙ ⵜⵎⵀⵍⴰ',
          en: 'Entry deleted',
          es: 'Operación eliminada',
          zh: '已删除记录',
          pt: 'Lançamento excluído',
          de: 'Eintrag gelöscht',
          hi: 'प्रविष्टि हटाई गई',
        }),
        '',
        'info'
      );
    } catch (err) {
      console.error('Failed to delete entry:', err);
    } finally {
      setDeleteEntryBusy(false);
    }
  };

  const handleConfirmTransferEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    const canDirectTransfer =
      sessionRole === 'master' || (isHassanSelectedInCaisse && hassanPinVerifiedInCaisse);
    if (!canDirectTransfer || !transferEntry || !transferTargetBarberId) return;
    if (isFloatEntryType(transferEntry.type)) return;

    const fromMeta = getCaisseBarberMeta(transferEntry.barberId, roster);
    const toMeta = getCaisseBarberMeta(transferTargetBarberId, roster);
    if (fromMeta.id === toMeta.id) {
      setTransferEntry(null);
      return;
    }

    const baseNote = transferNoteInput.trim();
    const transferTag = `[ترونسفير من ${fromMeta.arName} ← ${toMeta.arName}]`;
    const finalNote = transferAppendTag
      ? (baseNote ? `${baseNote} · ${transferTag}` : transferTag).slice(0, 400)
      : baseNote.slice(0, 400);

    const movedEntry = transferEntry;
    setTransferBusy(true);
    try {
      await updateCaisseEntry(movedEntry.id, {
        barberId: toMeta.id,
        barberName: toMeta.name,
        type: movedEntry.type,
        note: finalNote,
      });
      await resyncBarberDayArchiveAndSettlement({
        barberId: fromMeta.id,
        date: movedEntry.date,
        settingsMap,
        settlementsMap,
        rosterMembers: roster,
        currentBusinessDate: businessTodayStr,
      });
      await resyncBarberDayArchiveAndSettlement({
        barberId: toMeta.id,
        date: movedEntry.date,
        settingsMap,
        settlementsMap,
        rosterMembers: roster,
        currentBusinessDate: businessTodayStr,
      });
      setTransferEntry(null);
      if (editingEntry?.id === movedEntry.id) setEditingEntry(null);
      if (selectedDrillEntry?.id === movedEntry.id) setSelectedDrillEntry(null);

      const badge = formatEntryTypeBadge(movedEntry.type, movedEntry.adjustmentDirection);
      showToast(
        `تم تحويل العملية إلى ${toMeta.arName} ✓`,
        `${badge.label} (${movedEntry.amountPaidMAD} MAD): من ${fromMeta.arName} إلى ${toMeta.arName}.`,
        'success'
      );
    } catch (err) {
      console.error('Failed to transfer entry:', err);
      showToast('تعذر تحويل العملية', 'يرجى المحاولة مرة أخرى.', 'warning');
    } finally {
      setTransferBusy(false);
    }
  };

  const handleConfirmDeleteCycle = async () => {
    if (sessionRole !== 'master' || !confirmDeleteCycle) return;
    setDeleteCycleBusy(true);
    try {
      await deleteCaisseCycleSettlement(confirmDeleteCycle.id);
      setConfirmDeleteCycle(null);
      showToast('تم حذف سجل تصفية الحساب', '', 'info');
    } catch (err) {
      console.error('Failed to delete cycle settlement:', err);
    } finally {
      setDeleteCycleBusy(false);
    }
  };

  const isNegativeClearAdjustmentNote = (note?: string): boolean => {
    const clean = String(note || '').trim();
    return Boolean(
      clean &&
        (clean.includes('الرصيد السالب') ||
          clean.includes('تصفير الرصيد السالب') ||
          clean.includes('الفارق السالب'))
    );
  };

  const formatEntryTypeBadge = (
    type: CaisseEntryType,
    adjustmentDirection?: 'credit' | 'debit',
    note?: string
  ) => {
    if (type === 'income') {
      return {
        label: pickLang(lang, {
          ar: 'مدخول',
          fr: 'Entrée',
          amz: 'ⴰⴽⵛⵓⵎ',
          en: 'Income',
          es: 'Ingreso',
          zh: '收入',
          pt: 'Entrada',
          de: 'Einnahme',
          hi: 'आय',
        }),
        cls: 'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30',
        sign: '+',
      };
    }
    if (type === 'client_deposit') {
      return {
        label: pickLang(lang, {
          ar: 'فلوسو الزبون',
          fr: 'Solde client',
          amz: 'ⵉⴷⵔⵉⵎⵏ ⵏ ⵓⵎⵙⴰⵖ',
          en: 'Client Deposit',
          es: 'Saldo cliente',
          zh: '客户预存款',
          pt: 'Saldo cliente',
          de: 'Kundenguthaben',
          hi: 'ग्राहक जमा',
        }),
        cls: 'bg-teal-50 text-teal-800 border-teal-300 dark:bg-teal-500/15 dark:text-teal-300 dark:border-teal-500/40',
        sign: '+',
      };
    }
    if (type === 'credit_repayment') {
      return {
        label: pickLang(lang, {
          ar: 'خلاص كريدي',
          fr: 'Remb. crédit',
          amz: 'ⴰⴼⵔⵓ ⵏ ⵓⴽⵔⵉⴷⵉ',
          en: 'Credit Paid',
          es: 'Pago crédito',
          zh: '赊账还款',
          pt: 'Pgto Crédito',
          de: 'Kredit bezahlt',
          hi: 'उधार भुगतान',
        }),
        cls: 'bg-sky-50 text-sky-800 border-sky-200 dark:bg-sky-500/15 dark:text-sky-300 dark:border-sky-500/30',
        sign: '+',
      };
    }
    if (type === 'float_adjustment') {
      return {
        label: pickLang(lang, {
          ar: 'إضافة صرف',
          fr: 'Fond de caisse +',
          amz: 'ⵉⴷⵔⵉⵎⵏ ⵏ ⵓⵙⵏⴼⵍ +',
          en: 'Float +',
          es: 'Fondo +',
          zh: '备用金 +',
          pt: 'Troco +',
          de: 'Wechselgeld +',
          hi: 'चेंज +',
        }),
        cls: 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30',
        sign: '+',
      };
    }
    if (type === 'float_return') {
      return {
        label: pickLang(lang, {
          ar: 'إرجاع صرف',
          fr: 'Retour fond -',
          amz: 'ⴰⵙⵓⵔⵉ ⵏ ⵓⵙⵏⴼⵍ -',
          en: 'Float Return -',
          es: 'Devolución -',
          zh: '退回备用金 -',
          pt: 'Retorno Troco -',
          de: 'Wechselgeld -',
          hi: 'चेंज वापसी -',
        }),
        cls: 'bg-amber-50 text-amber-900 border-amber-300 dark:bg-amber-500/20 dark:text-amber-200 dark:border-amber-500/40',
        sign: '-',
      };
    }
    if (type === 'barber_balance_return') {
      return {
        label: pickLang(lang, {
          ar: 'إرجاع سحب / إضافة للرصيد',
          fr: 'Retour retrait / solde',
          amz: 'ⴰⵙⵓⵔⵉ / ⵜⴰⵎⵔⵏⵉⵡⵜ ⵏ ⵓⵎⵓⵔ',
          en: 'Balance Return / Top-up',
          es: 'Devolución / recarga saldo',
          zh: '退回支取 / 余额充值',
          pt: 'Devolução / Saldo +',
          de: 'Rückzahlung / Guthaben +',
          hi: 'वापसी / बैलेंस टॉप-अप',
        }),
        cls: 'bg-teal-50 text-teal-800 border-teal-200 dark:bg-teal-500/15 dark:text-teal-300 dark:border-teal-500/30',
        sign: '+',
      };
    }
    if (type === 'barber_adjustment') {
      const isDebit = adjustmentDirection === 'debit';
      const isNegClear = !isDebit && isNegativeClearAdjustmentNote(note);
      return {
        label: isDebit
          ? 'خصم / تعديل رصيد (−)'
          : isNegClear
          ? 'تصفير رصيد سالب (+)'
          : 'رصيد مدوّر من الشهر الفايت (+)',
        cls: isDebit
          ? 'bg-rose-50 text-rose-800 border-rose-200 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-500/30'
          : isNegClear
          ? 'bg-indigo-50 text-indigo-800 border-indigo-200 dark:bg-indigo-500/15 dark:text-indigo-300 dark:border-indigo-500/30'
          : 'bg-amber-50 text-amber-900 border-amber-300 dark:bg-amber-500/15 dark:text-amber-200 dark:border-amber-500/35',
        sign: isDebit ? '-' : '+',
      };
    }
    return {
      label: pickLang(lang, {
        ar: 'سحب / مصروف',
        fr: 'Retrait',
        amz: 'ⴰⵙⵙⵓⴼⵖ',
        en: 'Expense',
        es: 'Gasto',
        zh: '支取 / 支出',
        pt: 'Retirada',
        de: 'Ausgabe',
        hi: 'निकासी / खर्च',
      }),
      cls: 'bg-rose-50 text-rose-800 border-rose-200 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-500/30',
      sign: '-',
    };
  };

  // Global Caisse Keyboard Shortcuts (Win 7 / Supermium / QWERTY / AZERTY / Arabic-friendly)
  const pendingBarberKeyRef = useRef<{ barberId: CaisseBarberId; expiresAt: number } | null>(null);
  const caisseKeyDownRef = useRef<(e: KeyboardEvent) => void>(() => {});
  caisseKeyDownRef.current = (e: KeyboardEvent) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;

    const rawKey = e.key || '';
    const code = e.code || '';

    const isEditableNode = (node: EventTarget | null): boolean => {
      const el = node instanceof HTMLElement ? node : null;
      if (!el) return false;
      const tag = el.tagName;
      return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable;
    };
    const isEditableFocused =
      isEditableNode(e.target) || isEditableNode(document.activeElement);

    // 1. Escape closes the topmost open Caisse sub-modal cleanly first
    if (rawKey === 'Escape' || rawKey === 'Esc') {
      pendingBarberKeyRef.current = null;
      if (e.repeat) {
        e.preventDefault();
        e.stopPropagation();
        return;
      }

      if (negativeOverrunWarning) {
        e.preventDefault();
        e.stopPropagation();
        setNegativeOverrunWarning(null);
        return;
      }
      if (inspectOriginEntry) {
        e.preventDefault();
        e.stopPropagation();
        setInspectOriginEntry(null);
        return;
      }
      if (effectiveCihOpen) {
        e.preventDefault();
        e.stopPropagation();
        setEffectiveCihOpen(false);
        return;
      }
      if (entryRequestTarget) {
        e.preventDefault();
        e.stopPropagation();
        if (!entryRequestBusy) setEntryRequestTarget(null);
        return;
      }
      if (
        (sessionRole === 'master' || (isHassanSelectedInCaisse && hassanPinVerifiedInCaisse)) &&
        confirmDeleteEntry
      ) {
        e.preventDefault();
        e.stopPropagation();
        if (!deleteEntryBusy) setConfirmDeleteEntry(null);
        return;
      }
      if (sessionRole === 'master' && confirmDeletePeriodReport) {
        e.preventDefault();
        e.stopPropagation();
        if (!deletePeriodReportBusy) setConfirmDeletePeriodReport(null);
        return;
      }
      if (sessionRole === 'master' && annualSettleModalOpen) {
        e.preventDefault();
        e.stopPropagation();
        if (!annualSettleBusy) setAnnualSettleModalOpen(false);
        return;
      }
      if (sessionRole === 'master' && negativePayoutPrompt) {
        e.preventDefault();
        e.stopPropagation();
        if (!payoutBusy) setNegativePayoutPrompt(null);
        return;
      }
      if (sessionRole === 'caisse' && calculatorOpen) {
        e.preventDefault();
        e.stopPropagation();
        setCalculatorOpen(false);
        return;
      }
      if (duplicateWarning) {
        e.preventDefault();
        e.stopPropagation();
        setDuplicateWarning(null);
        return;
      }
      if (sessionRole === 'master' && confirmDeleteCycle) {
        e.preventDefault();
        e.stopPropagation();
        if (!deleteCycleBusy) setConfirmDeleteCycle(null);
        return;
      }
      if (
        (sessionRole === 'master' || (isHassanSelectedInCaisse && hassanPinVerifiedInCaisse)) &&
        transferEntry
      ) {
        e.preventDefault();
        e.stopPropagation();
        if (!transferBusy) setTransferEntry(null);
        return;
      }
      if (
        editingEntry &&
        (sessionRole === 'master' ||
          (isHassanSelectedInCaisse && hassanPinVerifiedInCaisse) ||
          (sessionRole === 'barber' && editingEntry.barberId === activeBarberId))
      ) {
        e.preventDefault();
        e.stopPropagation();
        if (!editBusy) setEditingEntry(null);
        return;
      }
      if (hassanPinModalOpen) {
        e.preventDefault();
        e.stopPropagation();
        setHassanPinModalOpen(null);
        setHassanPinInput('');
        setHassanPinError('');
        return;
      }
      if (entryRequestsModalOpen) {
        e.preventDefault();
        e.stopPropagation();
        if (!requestReviewBusyId) setEntryRequestsModalOpen(false);
        return;
      }
      if (balanceReturnModalOpen && !isActiveHassanAccount) {
        e.preventDefault();
        e.stopPropagation();
        if (!balanceReturnBusy) setBalanceReturnModalOpen(false);
        return;
      }
      if (sessionRole === 'master' && balanceAdjustModalOpen && activeBarberId) {
        e.preventDefault();
        e.stopPropagation();
        if (!balanceAdjustBusy) setBalanceAdjustModalOpen(false);
        return;
      }
      if (isHassanSelectedInCaisse && dailySettlePickerOpen) {
        e.preventDefault();
        e.stopPropagation();
        if (!dailyIntakeCloseBusy) setDailySettlePickerOpen(false);
        return;
      }
      if (openForm !== 'none') {
        e.preventDefault();
        e.stopPropagation();
        setOpenForm('none');
        setDuplicateWarning(null);
        return;
      }
      if ((sessionRole === 'master' || sessionRole === 'caisse') && drawerModalOpen) {
        e.preventDefault();
        e.stopPropagation();
        setDrawerModalOpen(false);
        return;
      }
      if (drillModal) {
        e.preventDefault();
        e.stopPropagation();
        setSelectedDrillEntry(null);
        setDrillModal(null);
        return;
      }
      if (dayDetailTarget) {
        e.preventDefault();
        e.stopPropagation();
        setDayDetailTarget(null);
        return;
      }
      // No Caisse sub-modal open -> let AdminDashboard handle Escape cleanly
      return;
    }

    // 1b. Enter submits active Caisse Income / Expense / Duplicate modal even when focus is outside a text input
    if ((rawKey === 'Enter' || code === 'NumpadEnter') && !e.isComposing && !e.repeat) {
      const targetEl = e.target instanceof HTMLElement ? e.target : null;
      const activeEl = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      const focusNode = targetEl || activeEl;
      const tag = focusNode?.tagName || '';
      const isInteractiveNonSubmit =
        tag === 'TEXTAREA' ||
        tag === 'SELECT' ||
        tag === 'A' ||
        (tag === 'INPUT' && (focusNode as HTMLInputElement).type === 'date') ||
        (tag === 'BUTTON' && (focusNode as HTMLButtonElement).type !== 'submit') ||
        Boolean(focusNode?.closest('[data-no-enter-submit="true"]')) ||
        Boolean(focusNode?.isContentEditable);

      if (
        duplicateWarning &&
        !hassanPinModalOpen &&
        !effectiveCihOpen &&
        !entryRequestTarget &&
        !isInteractiveNonSubmit
      ) {
        e.preventDefault();
        e.stopPropagation();
        if (duplicateWarning.kind === 'expense') {
          void handleSubmitExpense(undefined, true);
        } else {
          void handleSubmitIncome(undefined, true);
        }
        return;
      }

      if (
        (openForm === 'income' || openForm === 'expense') &&
        !duplicateWarning &&
        !hassanPinModalOpen &&
        !effectiveCihOpen &&
        !entryRequestTarget &&
        !caisseClientPickerOpen &&
        !isInteractiveNonSubmit
      ) {
        e.preventDefault();
        e.stopPropagation();
        if (openForm === 'income') {
          void handleSubmitIncome(undefined, false);
        } else {
          void handleSubmitExpense(undefined, false);
        }
        return;
      }
    }

    // 2. Single-key & two-key sequence shortcuts (when NOT typing in an input/textarea/select and NO sub-modal open)
    if (e.repeat || isEditableFocused) {
      pendingBarberKeyRef.current = null;
      return;
    }

    const hasOpenCaisseSubModal = Boolean(
      negativeOverrunWarning ||
        inspectOriginEntry ||
        effectiveCihOpen ||
        entryRequestTarget ||
        entryRequestsModalOpen ||
        ((sessionRole === 'master' || (isHassanSelectedInCaisse && hassanPinVerifiedInCaisse)) &&
          confirmDeleteEntry) ||
        ((sessionRole === 'master' || (isHassanSelectedInCaisse && hassanPinVerifiedInCaisse)) &&
          transferEntry) ||
        (sessionRole === 'master' && confirmDeletePeriodReport) ||
        (sessionRole === 'master' && annualSettleModalOpen) ||
        (sessionRole === 'master' && negativePayoutPrompt) ||
        (sessionRole === 'caisse' && calculatorOpen) ||
        duplicateWarning ||
        (sessionRole === 'master' && confirmDeleteCycle) ||
        editingEntry ||
        hassanPinModalOpen ||
        (balanceReturnModalOpen && !isActiveHassanAccount) ||
        (sessionRole === 'master' && balanceAdjustModalOpen) ||
        (isHassanSelectedInCaisse && dailySettlePickerOpen) ||
        openForm !== 'none' ||
        ((sessionRole === 'master' || sessionRole === 'caisse') && drawerModalOpen) ||
        drillModal ||
        dayDetailTarget
    );
    if (hasOpenCaisseSubModal) {
      pendingBarberKeyRef.current = null;
      return;
    }

    // Do not fire Caisse shortcuts if any sub-modal is open above /admin
    if (document.querySelectorAll('body > .sb-modal-backdrop').length > 0) {
      pendingBarberKeyRef.current = null;
      return;
    }

    const lowerKey = rawKey.toLowerCase();
    const nowMs = Date.now();
    const activePending =
      pendingBarberKeyRef.current && pendingBarberKeyRef.current.expiresAt >= nowMs
        ? pendingBarberKeyRef.current
        : null;

    // Ordered barbers: 1, 2, 3, 4 (supports QWERTY, Shift-free AZERTY Digit1..4, and Numpad1..4)
    const barberKeyIndex: Record<string, number> = {
      '1': 0,
      '2': 1,
      '3': 2,
      '4': 3,
    };
    const barberCodeIndex: Record<string, number> = {
      Digit1: 0,
      Numpad1: 0,
      Digit2: 1,
      Numpad2: 1,
      Digit3: 2,
      Numpad3: 2,
      Digit4: 3,
      Numpad4: 3,
    };
    const matchedBarberIdx =
      rawKey in barberKeyIndex
        ? barberKeyIndex[rawKey]
        : code in barberCodeIndex
        ? barberCodeIndex[code]
        : -1;

    if (matchedBarberIdx >= 0 && (sessionRole === 'caisse' || sessionRole === 'master')) {
      const targetBarber = activeCaisseBarbers[matchedBarberIdx];
      if (targetBarber) {
        e.preventDefault();
        setAutoTimerSecondsLeft(null);
        setSelectedBarberId(targetBarber.id);
        pendingBarberKeyRef.current = {
          barberId: targetBarber.id,
          expiresAt: nowMs + 950,
        };
      }
      return;
    }

    // 0 -> return to barber selection screen
    if (
      (rawKey === '0' || code === 'Digit0' || code === 'Numpad0') &&
      (sessionRole === 'caisse' || sessionRole === 'master')
    ) {
      e.preventDefault();
      pendingBarberKeyRef.current = null;
      setAutoTimerSecondsLeft(null);
      setSelectedBarberId('');
      return;
    }

    const targetBarberForAction = activePending?.barberId || activeBarberId;

    // z (standalone or [barberKey] -> z): toggle/reveal masked figures ("إظهار")
    const isRevealShortcut =
      lowerKey === 'z' || (code === 'KeyZ' && lowerKey !== 'w');
    if (isRevealShortcut) {
      pendingBarberKeyRef.current = null;
      if (canToggleCaissePrivacy) {
        e.preventDefault();
        if (activePending) {
          revealAmountsForBarber(activePending.barberId, 'reveal');
        } else {
          revealAmountsForBarber(activeBarberId, 'toggle');
        }
      }
      return;
    }

    // e (standalone or [barberKey] -> e): open/focus change ("الصرف")
    const isFloatShortcut =
      lowerKey === 'e' || (code === 'KeyE' && rawKey === 'ث');
    if (isFloatShortcut) {
      pendingBarberKeyRef.current = null;
      if (
        sessionRole === 'caisse' ||
        sessionRole === 'master' ||
        targetBarberForAction === 'hassan'
      ) {
        e.preventDefault();
        openFloatModal('add');
      }
      return;
    }

    // a (standalone or [barberKey] -> a, or optional NumpadAdd / +): opens "غانحط في المجر"
    const isIncomeShortcut =
      lowerKey === 'a' ||
      (code === 'KeyA' && rawKey === 'ش') ||
      code === 'NumpadAdd' ||
      rawKey === '+';
    if (isIncomeShortcut && Boolean(targetBarberForAction)) {
      pendingBarberKeyRef.current = null;
      e.preventDefault();
      openQuickIncomeForm(false);
      return;
    }

    // r (standalone or [barberKey] -> r, or optional NumpadSubtract / -): opens "غانهز من المجر"
    const isExpenseShortcut =
      lowerKey === 'r' ||
      (code === 'KeyR' && rawKey === 'ق') ||
      code === 'NumpadSubtract' ||
      rawKey === '-';
    if (isExpenseShortcut && Boolean(targetBarberForAction)) {
      pendingBarberKeyRef.current = null;
      e.preventDefault();
      setDuplicateWarning(null);
      setOpenForm('expense');
      return;
    }

    pendingBarberKeyRef.current = null;
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      caisseKeyDownRef.current(e);
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, []);

  const drawerBreakdownModalNode =
    (sessionRole === 'master' || sessionRole === 'caisse') && drawerModalOpen ? (
      <ModalPortal>
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center p-4 sb-modal-backdrop"
          onClick={() => setDrawerModalOpen(false)}
        >
          <div
            className="w-full max-w-3xl max-h-[88vh] flex flex-col rounded-2xl bg-white dark:bg-[#141720] border border-stone-200 dark:border-zinc-800 shadow-2xl overflow-hidden text-xs"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="p-4 sm:p-5 border-b border-zinc-100 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-3 bg-emerald-50/50 dark:bg-emerald-950/20">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
                  <Wallet className="w-4 h-4" />
                </div>
                <div>
                  <h4 className="text-sm sm:text-base font-black text-zinc-900 dark:text-white">
                    {sessionRole === 'caisse'
                      ? 'المجر اليوم (الدورة اليومية المفتوحة)'
                      : 'الحساب في المجر — المجموع والتفريق'}
                  </h4>
                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                    {sessionRole === 'caisse'
                      ? 'صرف حسن + المداخيل − السحوبات في الدورة اليومية المفتوحة (يتصفر عند تصفية الحساب اليومي)'
                      : 'الرصيد الفعلي في المجر (يتصفر تلقائياً بعد تصفية الحساب اليومي مع حفظ الرصيد الشهري)'}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                {canToggleCaissePrivacy && (
                  <button
                    type="button"
                    onClick={handleToggleGlobalCaisseAmounts}
                    className={`min-h-[34px] px-3 py-1 rounded-xl border text-xs font-black flex items-center gap-1.5 cursor-pointer transition-colors ${
                      amountsVisible
                        ? 'bg-amber-50 dark:bg-amber-500/15 border-amber-300 dark:border-amber-500/40 text-amber-900 dark:text-amber-300'
                        : 'bg-zinc-900 dark:bg-amber-500 border-zinc-900 dark:border-amber-400 text-white dark:text-zinc-950'
                    }`}
                  >
                    {amountsVisible ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    <span>{amountsVisible ? 'إخفاء' : 'إظهار'}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setDrawerModalOpen(false)}
                  className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Body */}
            <div className="p-4 sm:p-5 overflow-y-auto space-y-4 flex-1">
              {/* Scope Switcher (Master Only; Caisse shows open daily cycle strictly) */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                {sessionRole === 'master' ? (
                  <div className="flex items-center gap-1.5 p-1 rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800">
                    <button
                      type="button"
                      onClick={() => setDrawerModalScope('open_daily')}
                      className={`px-3 py-1.5 rounded-lg font-black text-xs cursor-pointer transition-colors ${
                        drawerModalScope === 'open_daily'
                          ? 'bg-emerald-600 text-white shadow-2xs'
                          : 'text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-white'
                      }`}
                    >
                      الدورة اليومية المفتوحة (فـ المجر حالياً)
                    </button>
                    <button
                      type="button"
                      onClick={() => setDrawerModalScope('day')}
                      className={`px-3 py-1.5 rounded-lg font-black text-xs cursor-pointer transition-colors ${
                        drawerModalScope === 'day'
                          ? 'bg-emerald-600 text-white shadow-2xs'
                          : 'text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-white'
                      }`}
                    >
                      تاريخ محدد ({formatDateDMY(selectedDate)})
                    </button>
                  </div>
                ) : (
                  <span className="px-3 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/35 text-emerald-800 dark:text-emerald-200 font-black text-xs">
                    الدورة اليومية المفتوحة (في المجر حالياً)
                  </span>
                )}

                <span className="text-[11px] font-mono text-zinc-500">
                  {activeDrawerSummary.entryCount} عملية مفتوحة
                </span>
              </div>

              {/* Grand Formula Summary */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div className="p-3 rounded-xl bg-amber-50/70 dark:bg-amber-950/25 border border-amber-200 dark:border-amber-500/35">
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-[11px] text-amber-800 dark:text-amber-300 font-bold block">
                      فلوس الصرف (+)
                    </span>
                    {renderBoxEyeButton('drawer_float', true)}
                  </div>
                  <strong dir="ltr" className="text-base font-mono font-black text-amber-900 dark:text-amber-200 tabular-nums">
                    {formatMAD(activeDrawerSummary.totalFloatMAD, 'drawer_float')}
                  </strong>
                </div>

                <div className="p-3 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/25 border border-emerald-200 dark:border-emerald-500/35">
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-[11px] text-emerald-800 dark:text-emerald-300 font-bold block">
                      مجموع المداخيل (+)
                    </span>
                    {renderBoxEyeButton('drawer_income', true)}
                  </div>
                  <strong dir="ltr" className="text-base font-mono font-black text-emerald-700 dark:text-emerald-400 tabular-nums">
                    {formatMAD(activeDrawerSummary.totalIncomeMAD, 'drawer_income')}
                  </strong>
                  {activeDrawerSummary.totalOnlineBankIncomeMAD > 0 && (
                    <span className="block text-[10px] font-bold text-sky-700 dark:text-sky-300 mt-0.5">
                      منها أونلاين (كونط حسن): {formatMAD(activeDrawerSummary.totalOnlineBankIncomeMAD, 'drawer_income')}
                    </span>
                  )}
                </div>

                <div className="p-3 rounded-xl bg-rose-50/70 dark:bg-rose-950/25 border border-rose-200 dark:border-rose-500/35">
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-[11px] text-rose-800 dark:text-rose-300 font-bold block">
                      السحوبات والمصاريف (−)
                    </span>
                    {renderBoxEyeButton('drawer_expenses', true)}
                  </div>
                  <strong dir="ltr" className="text-base font-mono font-black text-rose-700 dark:text-rose-400 tabular-nums">
                    {formatMAD(activeDrawerSummary.totalExpensesMAD, 'drawer_expenses')}
                  </strong>
                </div>

                <div className="p-3 rounded-xl bg-zinc-900 dark:bg-emerald-600 text-white border border-zinc-900 dark:border-emerald-500">
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-[11px] text-zinc-300 dark:text-emerald-100 font-bold block">
                      {sessionRole === 'caisse' ? 'المجموع فـ المجر حالياً' : 'المجموع فـ المجر ككل'}
                    </span>
                    {renderBoxEyeButton('drawer_net_total', true)}
                  </div>
                  <strong dir="ltr" className="text-lg font-mono font-black text-white tabular-nums">
                    {formatMAD(activeDrawerSummary.netTotalMAD, 'drawer_net_total')}
                  </strong>
                  {activeDrawerSummary.totalOnlineBankIncomeMAD > 0 && (
                    <span className="block text-[10px] font-bold text-sky-300 dark:text-emerald-100 mt-0.5">
                      (نقدي بالمجر بدون أونلاين)
                    </span>
                  )}
                </div>
              </div>

              {activeDrawerSummary.totalClientDepositMAD > 0 && (
                <div className="p-3 rounded-xl bg-teal-50/80 dark:bg-teal-950/30 border border-teal-200 dark:border-teal-500/40 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 rounded-md bg-teal-600 text-white font-black text-[10px]">
                      فلوسو الزبون (أمانة)
                    </span>
                    <span className="font-bold text-teal-950 dark:text-teal-200">
                      مجموع إيداعات الزبناء المضافة للمجر (لا تُحسب كمدخول حلاقة):
                    </span>
                  </div>
                  <div className="flex items-center gap-2 font-mono font-black text-teal-800 dark:text-teal-300 tabular-nums">
                    <span dir="ltr">{formatMAD(activeDrawerSummary.totalClientDepositMAD, 'drawer_income')}</span>
                    {activeDrawerSummary.totalOnlineBankClientDepositMAD > 0 && (
                      <span className="text-[10px] font-sans font-bold text-sky-700 dark:text-sky-300">
                        (نقداً: {formatMAD(activeDrawerSummary.totalCashClientDepositMAD, 'drawer_income')} · أونلاين: {formatMAD(activeDrawerSummary.totalOnlineBankClientDepositMAD, 'drawer_income')})
                      </span>
                    )}
                  </div>
                </div>
              )}

              {activeDrawerSummary.totalBalanceReturnMAD > 0 && (
                <div className="p-3 rounded-xl bg-teal-50/80 dark:bg-teal-950/30 border border-teal-200 dark:border-teal-500/40 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 rounded-md bg-teal-700 text-white font-black text-[10px]">
                      فلوسو (إيداع الحلاق فـ المجر)
                    </span>
                    <span className="font-bold text-teal-950 dark:text-teal-200">
                      مجموع ما أضافه الحلاقون من أموالهم الخاصة للمجر (لا تُحسب كمدخول حلاقة):
                    </span>
                  </div>
                  <div className="font-mono font-black text-teal-800 dark:text-teal-300 tabular-nums">
                    <span dir="ltr">{formatMAD(activeDrawerSummary.totalBalanceReturnMAD, 'drawer_income')}</span>
                  </div>
                </div>
              )}

              {/* Per-Person / Source Breakdown ("التفريق") */}
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs font-black text-zinc-900 dark:text-white">
                  <span>التفريق حسب كل حلاق ومصدر فـ المجر:</span>
                  <span className="text-[11px] font-normal text-zinc-500">
                    اضغط على أي حلاق لفتح حسابه
                  </span>
                </div>

                <div className="overflow-x-auto rounded-xl border border-zinc-200 dark:border-zinc-800">
                  <table className="w-full text-xs text-start border-collapse">
                    <thead>
                      <tr className="bg-zinc-50 dark:bg-zinc-900 border-b border-zinc-200 dark:border-zinc-800 text-zinc-500 dark:text-zinc-400">
                        <th className="py-2.5 px-3 text-start">الحلاق / المصدر</th>
                        <th className="py-2.5 px-2 text-start">الصرف</th>
                        <th className="py-2.5 px-2 text-start">شحال دخل (المداخيل)</th>
                        <th className="py-2.5 px-2 text-start text-teal-700 dark:text-teal-300 font-bold">
                          لي زاد لحسابو (فلوسو)
                        </th>
                        <th className="py-2.5 px-2 text-start">شحال هز (السحوبات)</th>
                        {sessionRole === 'master' && (
                          <th className="py-2.5 px-2 text-start">فلوس المحل</th>
                        )}
                        <th className="py-2.5 px-3 text-start">شحال بقى في المجر</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800 font-mono tabular-nums">
                      {activeDrawerSummary.byBarber.map((row) => {
                        const bTone = getBarberIdentityTokens(row.barberId, row.arName);
                        const rowBoxKey = `drawer_barber_${row.barberId}`;
                        return (
                          <tr
                            key={row.barberId}
                            onClick={() => {
                              setSelectedBarberId(row.barberId);
                              setDrawerModalOpen(false);
                            }}
                            className={`hover:bg-zinc-50 dark:hover:bg-zinc-900/70 cursor-pointer transition-colors ${bTone.borderLeftClass}`}
                          >
                            <td className="py-2.5 px-3 font-sans">
                              <div className="flex items-center gap-2">
                                <span className={`w-3 h-3 rounded-full shrink-0 ${bTone.dotClass}`} />
                                <div>
                                  <div className="font-black text-zinc-900 dark:text-white flex items-center gap-1.5 flex-wrap">
                                    <span>{row.arName}</span>
                                    <span className={`px-1.5 py-0.5 rounded text-[9px] font-black border ${bTone.badgeClass}`}>
                                      {bTone.shortLabelAr}
                                    </span>
                                    {renderBoxEyeButton(rowBoxKey, true)}
                                  </div>
                                  <div className="text-[10px] font-mono text-zinc-400">
                                    {row.entryCount} عمليات
                                  </div>
                                </div>
                              </div>
                            </td>
                            <td className="py-2.5 px-2 text-amber-700 dark:text-amber-300 font-bold">
                              {row.barberId === 'hassan' ? formatMAD(row.floatMAD, rowBoxKey) : '—'}
                            </td>
                            <td className="py-2.5 px-2 text-emerald-700 dark:text-emerald-400 font-bold">
                              <div>{formatMAD(row.incomeMAD, rowBoxKey)}</div>
                              {row.clientDepositMAD > 0 && (
                                <div className="text-[10px] text-teal-700 dark:text-teal-300 font-bold">
                                  فلوس الزبون: +{formatMAD(row.clientDepositMAD, rowBoxKey)}
                                </div>
                              )}
                              {row.onlineBankIncomeMAD > 0 && (
                                <div className="text-[10px] text-sky-700 dark:text-sky-300 font-bold">
                                  للبنك: {formatMAD(row.onlineBankIncomeMAD, rowBoxKey)}
                                </div>
                              )}
                            </td>
                            <td className="py-2.5 px-2 font-bold">
                              {row.balanceReturnMAD > 0 ? (
                                <span className="font-mono font-black text-teal-700 dark:text-teal-300">
                                  +{formatMAD(row.balanceReturnMAD, rowBoxKey)}
                                </span>
                              ) : (
                                <span className="text-zinc-400 dark:text-zinc-500 font-normal">
                                  {formatMAD(0, rowBoxKey)}
                                </span>
                              )}
                            </td>
                            <td className="py-2.5 px-2 text-rose-600 dark:text-rose-400 font-bold">
                              {formatMAD(row.expensesMAD, rowBoxKey)}
                            </td>
                            {sessionRole === 'master' && (
                              <td className="py-2.5 px-2 text-zinc-700 dark:text-zinc-300">
                                {formatMAD(row.shopShareMAD, rowBoxKey)}
                              </td>
                            )}
                            <td
                              dir="ltr"
                              className={`py-2.5 px-3 font-black ${
                                row.netDrawerContributionMAD < 0
                                  ? 'text-rose-700 dark:text-rose-400'
                                  : 'text-zinc-900 dark:text-white'
                              }`}
                            >
                              {formatMAD(row.netDrawerContributionMAD, rowBoxKey)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                    <tfoot>
                      <tr className="bg-zinc-50 dark:bg-zinc-900 border-t-2 border-zinc-200 dark:border-zinc-700 font-mono font-black tabular-nums">
                        <td className="py-2.5 px-3 font-sans text-zinc-900 dark:text-white">
                          المجموع الكلي
                        </td>
                        <td className="py-2.5 px-2 text-amber-700 dark:text-amber-300">
                          {formatMAD(activeDrawerSummary.totalFloatMAD, 'drawer_float')}
                        </td>
                        <td className="py-2.5 px-2 text-emerald-700 dark:text-emerald-400">
                          <div>{formatMAD(activeDrawerSummary.totalIncomeMAD, 'drawer_income')}</div>
                          {activeDrawerSummary.totalClientDepositMAD > 0 && (
                            <div className="text-[10px] text-teal-700 dark:text-teal-300">
                              فلوس الزبون: +{formatMAD(activeDrawerSummary.totalClientDepositMAD, 'drawer_income')}
                            </div>
                          )}
                          {activeDrawerSummary.totalOnlineBankIncomeMAD > 0 && (
                            <div className="text-[10px] text-sky-700 dark:text-sky-300">
                              للبنك: {formatMAD(activeDrawerSummary.totalOnlineBankIncomeMAD, 'drawer_income')}
                            </div>
                          )}
                        </td>
                        <td className="py-2.5 px-2 text-teal-700 dark:text-teal-300 font-black">
                          {activeDrawerSummary.totalBalanceReturnMAD > 0 ? (
                            `+${formatMAD(activeDrawerSummary.totalBalanceReturnMAD, 'drawer_income')}`
                          ) : (
                            formatMAD(0, 'drawer_income')
                          )}
                        </td>
                        <td className="py-2.5 px-2 text-rose-600 dark:text-rose-400">
                          {formatMAD(activeDrawerSummary.totalExpensesMAD, 'drawer_expenses')}
                        </td>
                        {sessionRole === 'master' && (
                          <td className="py-2.5 px-2 text-emerald-700 dark:text-emerald-400">
                            {formatMAD(activeDrawerSummary.totalShopShareMAD, 'drawer_net_total')}
                          </td>
                        )}
                        <td dir="ltr" className="py-2.5 px-3 text-emerald-700 dark:text-emerald-400 text-sm">
                          {formatMAD(activeDrawerSummary.netTotalMAD, 'drawer_net_total')}
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </div>
            </div>
          </div>
        </div>
      </ModalPortal>
    ) : null;

  const cihBankModalNode = propCihModalOpen === undefined && effectiveCihOpen ? (
    <ModalPortal>
      <div
        className="fixed inset-0 z-[115] flex items-center justify-center p-3 sm:p-5 sb-modal-backdrop"
        onClick={() => setEffectiveCihOpen(false)}
      >
        <div
          onClick={(e) => e.stopPropagation()}
          className="w-[92vw] max-w-[780px] max-h-[90vh] overflow-y-auto rounded-2xl bg-white dark:bg-[#141720] border border-sky-300 dark:border-sky-500/40 p-4 sm:p-5 space-y-3.5 shadow-2xl text-xs"
        >
          <div className="flex items-center justify-between gap-2 border-b border-zinc-100 dark:border-zinc-800 pb-2.5">
            <span className="font-black text-sm text-zinc-900 dark:text-white flex items-center gap-2 min-w-0">
              <Landmark className="w-4 h-4 text-sky-600 shrink-0" />
              <span className="truncate">التحويل البنكي — دفع / QR</span>
            </span>
            <button
              type="button"
              onClick={() => setEffectiveCihOpen(false)}
              aria-label="إغلاق"
              className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <CihBankTransferDetails lang={lang} showInstructions showQrInline />
        </div>
      </div>
    </ModalPortal>
  ) : null;

  const entryRequestModalNode = entryRequestTarget ? (() => {
    const reqFromMeta = getCaisseBarberMeta(entryRequestTarget.entry.barberId, roster);
    const reqDestBarbers = allCaisseBarbers.filter((b) => b.id !== reqFromMeta.id);
    const isTransferReq = entryRequestTarget.kind === 'transfer';
    const isDeleteReq = entryRequestTarget.kind === 'delete';

    return (
    <ModalPortal>
      <div
        className="fixed inset-0 z-[115] flex items-center justify-center p-4 sb-modal-backdrop"
        onClick={() => !entryRequestBusy && setEntryRequestTarget(null)}
      >
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!entryRequestTarget) return;
            if (isTransferReq && !entryRequestTargetBarberId) return;
            setEntryRequestBusy(true);
            try {
              if (isTransferReq && entryRequestTargetBarberId) {
                const toMeta = getCaisseBarberMeta(entryRequestTargetBarberId, roster);
                const baseNote = entryRequestNote.trim();
                const transferTag = `[ترونسفير من ${reqFromMeta.arName} ← ${toMeta.arName}]`;
                const finalNote = entryRequestAppendTransferTag
                  ? (baseNote ? `${baseNote} · ${transferTag}` : transferTag).slice(0, 400)
                  : baseNote.slice(0, 400);
                await submitCaisseEntryChangeRequest({
                  entry: entryRequestTarget.entry,
                  requestKind: 'edit',
                  requestedByRole: sessionRole,
                  requestedByName: staffName,
                  proposedBarberId: toMeta.id,
                  proposedBarberName: toMeta.name,
                  proposedNote: finalNote,
                  reason:
                    entryRequestReason.trim() ||
                    `طلب تحويل العملية من ${reqFromMeta.arName} إلى ${toMeta.arName}`,
                });
                setEntryRequestTarget(null);
                showToast(
                  `تم إرسال طلب التحويل إلى ${toMeta.arName} لمراجعة حسن ✓`,
                  'سيظهر للعملية إشعار «قيد مراجعة حسن» حتى الموافقة.',
                  'success'
                );
                return;
              }

              const parsedAmt = Math.max(0, Number(entryRequestAmount) || 0);
              const extraClientChanges =
                entryRequestTarget.kind === 'edit'
                  ? [
                      entryRequestClientName.trim() !==
                        (entryRequestTarget.entry.clientName || '').trim() &&
                      entryRequestClientName.trim()
                        ? `الزبون: ${entryRequestClientName.trim()}`
                        : '',
                      entryRequestClientPhone.trim() !==
                        (entryRequestTarget.entry.clientPhone || '').trim() &&
                      entryRequestClientPhone.trim()
                        ? `الهاتف: ${entryRequestClientPhone.trim()}`
                        : '',
                    ]
                      .filter(Boolean)
                      .join(' · ')
                  : '';
              const combinedReason = [entryRequestReason.trim(), extraClientChanges]
                .filter(Boolean)
                .join(' | ');
              await submitCaisseEntryChangeRequest({
                entry: entryRequestTarget.entry,
                requestKind: isDeleteReq ? 'delete' : 'edit',
                requestedByRole: sessionRole,
                requestedByName: staffName,
                proposedAmountMAD:
                  entryRequestTarget.kind === 'edit' ? parsedAmt : undefined,
                proposedNote:
                  entryRequestTarget.kind === 'edit' ? entryRequestNote.trim() : undefined,
                reason: combinedReason || undefined,
              });
              setEntryRequestTarget(null);
              showToast(
                isDeleteReq
                  ? 'تم إرسال طلب الحذف لمراجعة حسن ✓'
                  : 'تم إرسال طلب التعديل لمراجعة حسن ✓',
                'سيظهر للعملية إشعار «قيد مراجعة حسن» حتى الموافقة.',
                'success'
              );
            } catch (err) {
              console.error('Failed to submit entry request:', err);
              showToast('تعذر إرسال الطلب', 'يرجى المحاولة مرة أخرى.', 'warning');
            } finally {
              setEntryRequestBusy(false);
            }
          }}
          onClick={(e) => e.stopPropagation()}
          className={`w-full max-w-md rounded-2xl bg-white dark:bg-[#141720] border-2 ${
            isTransferReq
              ? 'border-indigo-400 dark:border-indigo-500/50'
              : isDeleteReq
              ? 'border-rose-400 dark:border-rose-500/50'
              : 'border-amber-400 dark:border-amber-500/50'
          } p-5 space-y-4 shadow-2xl text-xs`}
        >
          <div className="flex items-center justify-between border-b border-zinc-100 dark:border-zinc-800 pb-2.5">
            <span className="font-black text-sm text-zinc-900 dark:text-white flex items-center gap-2">
              {isDeleteReq ? (
                <Trash2 className="w-4 h-4 text-rose-500" />
              ) : isTransferReq ? (
                <ArrowRightLeft className="w-4 h-4 text-indigo-500" />
              ) : (
                <Edit3 className="w-4 h-4 text-amber-500" />
              )}
              <span>
                {isDeleteReq
                  ? 'طلب حذف عملية (مراجعة حسن)'
                  : isTransferReq
                  ? 'طلب تحويل عملية — ترونسفير (مراجعة حسن)'
                  : 'طلب تعديل عملية (مراجعة حسن)'}
              </span>
            </span>
            <button
              type="button"
              disabled={entryRequestBusy}
              onClick={() => setEntryRequestTarget(null)}
              className="p-1 text-zinc-400 hover:text-zinc-900 dark:hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="p-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 space-y-1 text-[11px]">
            <div className="flex items-center justify-between gap-2 font-bold text-zinc-800 dark:text-zinc-200">
              <span>{reqFromMeta.arName}</span>
              <span dir="ltr" className="font-mono font-black">
                {formatMAD(entryRequestTarget.entry.amountPaidMAD)}
              </span>
            </div>
            <div className="text-zinc-500 dark:text-zinc-400 font-mono">
              {formatDateDMY(entryRequestTarget.entry.date)}
              {entryRequestTarget.entry.clientName
                ? ` · ${entryRequestTarget.entry.clientName}`
                : ''}
              {entryRequestTarget.entry.note ? ` · ${entryRequestTarget.entry.note}` : ''}
            </div>
          </div>

          {isTransferReq && (
            <div className="space-y-3">
              <div className="space-y-1.5">
                <label className="block font-black text-zinc-700 dark:text-zinc-300">
                  اختر الحساب المستلم للتحويل إليه:
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {reqDestBarbers.map((dest) => {
                    const destTone = getBarberIdentityTokens(dest.id, dest.arName);
                    const isSelected = entryRequestTargetBarberId === dest.id;
                    return (
                      <button
                        key={dest.id}
                        type="button"
                        onClick={() => setEntryRequestTargetBarberId(dest.id)}
                        className={`p-2.5 rounded-xl border text-start flex items-center justify-between gap-2 transition-all cursor-pointer ${
                          isSelected
                            ? 'bg-indigo-50 dark:bg-indigo-950/50 border-indigo-500 ring-1 ring-indigo-500/40'
                            : 'bg-zinc-50 dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 hover:border-zinc-300 dark:hover:border-zinc-700'
                        }`}
                      >
                        <span className="flex items-center gap-2 min-w-0">
                          <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${destTone.dotClass}`} />
                          <span className="font-bold text-zinc-900 dark:text-white truncate">
                            {dest.arName}
                          </span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2">
                <label className="block font-bold text-zinc-700 dark:text-zinc-300">
                  ملاحظة العملية
                </label>
                <input
                  type="text"
                  value={entryRequestNote}
                  onChange={(e) => setEntryRequestNote(e.target.value)}
                  placeholder="ملاحظة اختيارية..."
                  className="w-full bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 rounded-xl px-3 py-2 text-zinc-900 dark:text-white"
                />
                <label className="flex items-center gap-2 text-[11px] text-zinc-600 dark:text-zinc-300 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={entryRequestAppendTransferTag}
                    onChange={(e) => setEntryRequestAppendTransferTag(e.target.checked)}
                    className="rounded border-zinc-300 dark:border-zinc-700"
                  />
                  <span>إضافة توضيح التحويل في الملاحظة (ترونسفير)</span>
                </label>
              </div>
            </div>
          )}

          {entryRequestTarget.kind === 'edit' && (
            <div className="space-y-3">
              <div>
                <label className="block font-bold text-zinc-700 dark:text-zinc-300 mb-1">
                  المبلغ الصحيح المطلوب (MAD)
                </label>
                <input
                  type="number"
                  min={0}
                  step="any"
                  value={entryRequestAmount}
                  onChange={(e) => setEntryRequestAmount(e.target.value)}
                  className="w-full bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 rounded-xl px-3 py-2 font-mono font-bold text-zinc-900 dark:text-white"
                  required
                />
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block font-bold text-zinc-700 dark:text-zinc-300 mb-1">
                    اسم الزبون
                  </label>
                  <input
                    type="text"
                    value={entryRequestClientName}
                    onChange={(e) => setEntryRequestClientName(e.target.value)}
                    placeholder="اختياري..."
                    className="w-full bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 rounded-xl px-3 py-2 text-zinc-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block font-bold text-zinc-700 dark:text-zinc-300 mb-1">
                    الهاتف
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    value={entryRequestClientPhone}
                    onChange={(e) => setEntryRequestClientPhone(e.target.value)}
                    placeholder="06..."
                    className="w-full bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 rounded-xl px-3 py-2 font-mono text-zinc-900 dark:text-white"
                  />
                </div>
              </div>
              <div>
                <label className="block font-bold text-zinc-700 dark:text-zinc-300 mb-1">
                  الملاحظة المعدّلة
                </label>
                <input
                  type="text"
                  value={entryRequestNote}
                  onChange={(e) => setEntryRequestNote(e.target.value)}
                  placeholder="ملاحظة..."
                  className="w-full bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 rounded-xl px-3 py-2 text-zinc-900 dark:text-white"
                />
              </div>
            </div>
          )}

          <div>
            <label className="block font-bold text-zinc-700 dark:text-zinc-300 mb-1">
              سبب الطلب (يظهر لحسن للموافقة)
            </label>
            <textarea
              rows={2}
              value={entryRequestReason}
              onChange={(e) => setEntryRequestReason(e.target.value)}
              placeholder={
                isDeleteReq
                  ? 'مثال: عملية مسجلة بالغلط أو مكررة...'
                  : isTransferReq
                  ? 'مثال: العملية خاصة بحساب الحلاق الآخر...'
                  : 'مثال: المبلغ الصحيح أو اسم الزبون...'
              }
              className="w-full bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 rounded-xl px-3 py-2 text-zinc-900 dark:text-white"
            />
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              disabled={entryRequestBusy}
              onClick={() => setEntryRequestTarget(null)}
              className="px-3.5 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 font-bold cursor-pointer"
            >
              إلغاء
            </button>
            <button
              type="submit"
              disabled={entryRequestBusy || (isTransferReq && !entryRequestTargetBarberId)}
              className={`px-4 py-2 rounded-xl text-white font-black cursor-pointer disabled:opacity-60 ${
                isDeleteReq
                  ? 'bg-rose-600 hover:bg-rose-500'
                  : isTransferReq
                  ? 'bg-indigo-600 hover:bg-indigo-500'
                  : 'bg-amber-600 hover:bg-amber-500'
              }`}
            >
              {entryRequestBusy ? 'جاري الإرسال...' : 'إرسال لحسن ✓'}
            </button>
          </div>
        </form>
      </div>
    </ModalPortal>
    );
  })() : null;

  const isActionPinPrompt =
    Boolean(
      hassanPinModalOpen &&
        typeof hassanPinModalOpen === 'object' &&
        'onSuccess' in hassanPinModalOpen
    );

  const hassanPinModalNode = hassanPinModalOpen ? (
    <ModalPortal>
      <div
        className="fixed inset-0 z-[125] flex items-center justify-center p-4 sb-modal-backdrop"
        onClick={() => {
          setHassanPinModalOpen(null);
          setHassanPinInput('');
          setHassanPinError('');
        }}
      >
        <form
          onSubmit={handleVerifyHassanRevealPin}
          onClick={(e) => e.stopPropagation()}
          className="w-full max-w-sm rounded-2xl bg-white dark:bg-[#141720] border-2 border-amber-400 dark:border-amber-500/50 p-5 space-y-4 shadow-2xl text-xs"
        >
          <div className="flex items-center justify-between border-b border-zinc-100 dark:border-zinc-800 pb-2.5">
            <span className="font-black text-sm text-zinc-900 dark:text-white flex items-center gap-2">
              <Lock className="w-4 h-4 text-amber-600 dark:text-amber-400" />
              <span>
                {isActionPinPrompt
                  ? 'تأكيد رمز حسن ايت بومليك'
                  : 'إظهار أرقام حسن ايت بومليك'}
              </span>
            </span>
            <button
              type="button"
              onClick={() => {
                setHassanPinModalOpen(null);
                setHassanPinInput('');
                setHassanPinError('');
              }}
              className="p-1 text-zinc-400 hover:text-zinc-900 dark:hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <p className="text-[11px] text-zinc-600 dark:text-zinc-300 leading-relaxed">
            {isActionPinPrompt
              ? 'أدخل رمز الدخول الخاص بحسن لتأكيد وتنفيذ التغييرات أو الموافقة في لاكيس:'
              : 'أدخل رمز الدخول الخاص بحسن للكشف عن الأرقام السرية الخاصة بحسابه:'}
          </p>
          <input
            type="password"
            inputMode="numeric"
            value={hassanPinInput}
            onChange={(e) => {
              const nextVal = e.target.value;
              setHassanPinInput(nextVal);
              const masterAcc = roster.find((m) => m.id === 'hassan' || m.role === 'master');
              const expectedPin = (masterAcc?.pin || '').trim();
              if (expectedPin && nextVal.trim() === expectedPin) {
                unlockHassanRevealPin(nextVal);
                return;
              }
              if (expectedPin && nextVal.trim().length >= expectedPin.length) {
                setHassanPinError('رمز حسن غير صحيح، يرجى المحاولة مرة أخرى.');
              } else {
                setHassanPinError('');
              }
            }}
            placeholder="أدخل الرمز..."
            autoFocus
            className="w-full bg-zinc-50 dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-700 focus:border-amber-500 rounded-xl px-3.5 py-2.5 text-center font-mono text-base font-black tracking-widest text-zinc-900 dark:text-white outline-none"
          />
          {hassanPinError && (
            <div className="text-[11px] font-bold text-rose-600 dark:text-rose-400">
              {hassanPinError}
            </div>
          )}
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                setHassanPinModalOpen(null);
                setHassanPinInput('');
                setHassanPinError('');
              }}
              className="px-3.5 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 font-bold cursor-pointer"
            >
              إلغاء
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 text-white font-black cursor-pointer"
            >
              {isActionPinPrompt ? 'تأكيد المتابعة ✓' : 'كشف الأرقام ✓'}
            </button>
          </div>
        </form>
      </div>
    </ModalPortal>
  ) : null;

  const pendingEntryRequestsModalNode = (
    <CaissePendingRequestsModal
      isOpen={entryRequestsModalOpen}
      onClose={() => setEntryRequestsModalOpen(false)}
      pendingRequests={pendingEntryRequests}
      entries={entries}
      roster={roster}
      busyRequestId={requestReviewBusyId}
      requiresHassanPin={sessionRole !== 'master' && !hassanPinVerifiedInCaisse}
      onApprove={(req) => handlePendingEntryRequestAction(req, 'approve')}
      onReject={(req) => handlePendingEntryRequestAction(req, 'reject')}
    />
  );

  const negativeOverrunModalNode = negativeOverrunWarning ? (
    <ModalPortal>
      <div
        className="fixed inset-0 z-[120] flex items-center justify-center p-4 sb-modal-backdrop"
        onClick={() => setNegativeOverrunWarning(null)}
      >
        <div
          onClick={(e) => e.stopPropagation()}
          className="w-full max-w-sm rounded-2xl bg-white dark:bg-[#141720] border-2 border-rose-400 dark:border-rose-500/60 p-5 space-y-4 shadow-2xl text-xs"
        >
          <div className="flex items-start justify-between gap-2 border-b border-zinc-100 dark:border-zinc-800 pb-2.5">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-xl bg-rose-100 dark:bg-rose-500/20 text-rose-700 dark:text-rose-300 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-4 h-4" />
              </div>
              <span className="font-black text-sm text-zinc-900 dark:text-white">
                تنبيه تجاوز الرصيد ({negativeOverrunWarning.barberName})
              </span>
            </div>
            <button
              type="button"
              onClick={() => setNegativeOverrunWarning(null)}
              className="p-1 text-zinc-400 hover:text-zinc-900 dark:hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="space-y-2.5">
            <p className="text-[12px] text-zinc-700 dark:text-zinc-200 leading-relaxed font-semibold">
              السحب المسجّل (
              <span dir="ltr" className="font-mono font-black text-rose-700 dark:text-rose-300">
                {negativeOverrunWarning.withdrewMAD.toLocaleString('en-US')} MAD
              </span>
              ) فاق الرصيد المتاح في الحساب، وصبح الحساب دابا بالسالب.
            </p>
            <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/35 border border-rose-200 dark:border-rose-500/40 flex items-center justify-between gap-2">
              <span className="font-bold text-rose-900 dark:text-rose-200">
                بشحال فايت الرصيد:
              </span>
              <span dir="ltr" className="font-mono font-black text-base text-rose-700 dark:text-rose-300 tabular-nums">
                {negativeOverrunWarning.maskAmount
                  ? '••• MAD'
                  : `${negativeOverrunWarning.overrunMAD.toLocaleString('en-US')} MAD`}
              </span>
            </div>
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400 leading-relaxed">
              تقدر تكمل خدمتك عادي — تم تسجيل العملية وحفظها بنجاح.
            </p>
          </div>

          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => setNegativeOverrunWarning(null)}
              className="w-full sm:w-auto px-5 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-black cursor-pointer transition-colors"
            >
              فهمت، متابعة ✓
            </button>
          </div>
        </div>
      </div>
    </ModalPortal>
  ) : null;

  const caisseCalculatorModalNode =
    sessionRole === 'caisse' ? (
      <CaisseCalculatorModal
        isOpen={calculatorOpen}
        onClose={() => setCalculatorOpen(false)}
        barberLabel={activeBarberId ? activeBarberMeta.arName : 'لاكيس الصالون'}
        onApplyToIncome={
          activeBarberId
            ? (amountStr) => {
                setCalculatorOpen(false);
                setAmountPaidInput(amountStr);
                openQuickIncomeForm(false);
              }
            : undefined
        }
        onApplyToExpense={
          activeBarberId
            ? (amountStr) => {
                setCalculatorOpen(false);
                setExpenseAmount(amountStr);
                setDuplicateWarning(null);
                setOpenForm('expense');
              }
            : undefined
        }
      />
    ) : null;

  const renderEntryPaymentBadge = (entry: CaisseEntry) => {
    if (entry.paymentMethod !== 'online_bank') return null;
    if (entry.type !== 'income' && entry.type !== 'credit_repayment') return null;
    return (
      <span
        title="أداء أونلاين / لكونط حسن البنكي (محسوب للحلاق وخارج المجر)"
        className="px-1.5 py-0.5 rounded-md text-[10px] font-black border border-sky-300 bg-sky-50 text-sky-900 dark:border-sky-500/40 dark:bg-sky-500/15 dark:text-sky-200 inline-flex items-center gap-1 shrink-0"
      >
        <Landmark className="w-3 h-3 shrink-0" />
        <span>أونلاين / الكونط</span>
      </span>
    );
  };

  const renderEntryOriginBadge = (entry: CaisseEntry) => {
    const paymentBadge = renderEntryPaymentBadge(entry);
    if (sessionRole === 'barber') {
      if (!entry.offlinePending && !paymentBadge) return null;
      return (
        <span className="inline-flex items-center gap-1 shrink-0">
          {paymentBadge}
          {entry.offlinePending && (
            <span
              title="محفوظ محلياً — في انتظار المزامنة مع السحابة"
              className="px-1.5 py-0.5 rounded-md text-[10px] font-bold border border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-500/40 dark:bg-amber-500/15 dark:text-amber-200 inline-flex items-center gap-1 shrink-0"
            >
              <CloudOff className="w-3 h-3 shrink-0" />
              <span>
                {caisseOffline.isOnline && caisseOffline.isSyncing && !caisseOffline.lastSyncError
                  ? 'قيد المزامنة'
                  : 'معلق'}
              </span>
            </span>
          )}
        </span>
      );
    }
    const isPc = entry.deviceKind === 'pc';
    const isPhone = entry.deviceKind === 'phone';
    const badgeCls = isPc
      ? 'bg-indigo-50 text-indigo-800 border-indigo-200 hover:bg-indigo-100 dark:bg-indigo-500/15 dark:text-indigo-200 dark:border-indigo-500/35'
      : isPhone
      ? 'bg-teal-50 text-teal-800 border-teal-200 hover:bg-teal-100 dark:bg-teal-500/15 dark:text-teal-200 dark:border-teal-500/35'
      : 'bg-zinc-100 text-zinc-600 border-zinc-200 hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-300 dark:border-zinc-700';
    return (
      <span className="inline-flex items-center gap-1 shrink-0">
        {paymentBadge}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setInspectOriginEntry(entry);
          }}
          title="اضغط لعرض تفاصيل الجهاز والحساب المسجّل للعملية"
          className={`px-1.5 py-0.5 rounded-md text-[10px] font-bold border inline-flex items-center gap-1 cursor-pointer transition-colors ${badgeCls}`}
        >
          {isPc ? (
            <>
              <Monitor className="w-3 h-3 shrink-0" />
              <span>بيسي (PC)</span>
            </>
          ) : isPhone ? (
            <>
              <Smartphone className="w-3 h-3 shrink-0" />
              <span>تيليفون</span>
            </>
          ) : (
            <>
              <Clock className="w-3 h-3 shrink-0" />
              <span>قديم</span>
            </>
          )}
        </button>
        {entry.offlinePending && (
          <span
            title="محفوظ محلياً — في انتظار المزامنة مع السحابة"
            className="px-1.5 py-0.5 rounded-md text-[10px] font-bold border border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-500/40 dark:bg-amber-500/15 dark:text-amber-200 inline-flex items-center gap-1"
          >
            <CloudOff className="w-3 h-3 shrink-0" />
            <span>
              {caisseOffline.isOnline && caisseOffline.isSyncing && !caisseOffline.lastSyncError
                ? 'قيد المزامنة'
                : 'معلق'}
            </span>
          </span>
        )}
      </span>
    );
  };

  const floatModalNode = openForm === 'float' ? (
    <ModalPortal>
      <div
        className="fixed inset-0 z-[100] flex items-center justify-center p-3 sm:p-5 sb-modal-backdrop"
        onClick={() => setOpenForm('none')}
      >
        <form
          onSubmit={handleSubmitFloat}
          onClick={(e) => e.stopPropagation()}
          className="w-full max-w-xl max-h-[90vh] overflow-y-auto p-5 sm:p-6 rounded-2xl bg-white dark:bg-[#141720] border-2 border-amber-400 dark:border-amber-500/50 shadow-2xl space-y-4 text-xs"
        >
          <div className="flex items-center justify-between border-b border-zinc-100 dark:border-zinc-800 pb-2.5">
            <span className="font-black text-sm text-amber-700 dark:text-amber-300 flex items-center gap-2">
              <Coins className="w-4 h-4 shrink-0" />
              <span>الصرف (فلوس الفكة في المجر) — حساب حسن ايت بومليك الشخصي</span>
            </span>
            <button
              type="button"
              onClick={() => setOpenForm('none')}
              className="p-1 rounded-lg text-zinc-400 hover:text-zinc-900 dark:hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="px-3 py-2 rounded-xl bg-amber-50/70 dark:bg-amber-950/25 border border-amber-200 dark:border-amber-500/35 text-[11px] font-bold text-amber-900 dark:text-amber-200 leading-relaxed">
            يُضاف/يُرجع من المجر ويُحتسب ضمن الرصيد الشخصي لحسن ايت بومليك دون دخوله في المداخيل أو نسبة الحلاقة.
          </div>

          {/* Summary Strip: Net Held & Total Added/Returned */}
          <div className="p-3.5 rounded-xl bg-amber-50/60 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-500/35 space-y-2">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-2">
                <span className="font-black text-amber-950 dark:text-amber-200 text-xs">
                  المجموع ديال فلوس الصرف في المجر
                </span>
                <span className="px-2 py-0.5 rounded-md bg-white dark:bg-zinc-900 border border-amber-200 dark:border-amber-500/30 text-[10px] font-bold text-amber-800 dark:text-amber-300">
                  {hassanFloatModalSummary.scopeLabel}
                </span>
                {renderBoxEyeButton('drawer_float', true)}
              </div>
              <strong
                dir="ltr"
                className="font-mono font-black text-base sm:text-lg text-amber-800 dark:text-amber-300 tabular-nums"
              >
                {formatMAD(hassanFloatModalSummary.floatMAD, 'drawer_float')}
              </strong>
            </div>

            <div className="grid grid-cols-3 gap-2 pt-1.5 border-t border-amber-200/70 dark:border-amber-500/25 text-[11px]">
              <div className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-zinc-900/80 border border-emerald-200/80 dark:border-emerald-500/25">
                <span className="block text-[10px] font-bold text-zinc-500 dark:text-zinc-400">
                  اللي حطيت (+)
                </span>
                <strong dir="ltr" className="font-mono font-black text-emerald-700 dark:text-emerald-400 tabular-nums">
                  +{formatMAD(hassanFloatModalSummary.floatInMAD, 'drawer_float')}
                </strong>
              </div>
              <div className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-zinc-900/80 border border-rose-200/80 dark:border-rose-500/25">
                <span className="block text-[10px] font-bold text-zinc-500 dark:text-zinc-400">
                  اللي رجعت (−)
                </span>
                <strong dir="ltr" className="font-mono font-black text-rose-700 dark:text-rose-400 tabular-nums">
                  −{formatMAD(hassanFloatModalSummary.floatOutMAD, 'drawer_float')}
                </strong>
              </div>
              <div className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-zinc-900/80 border border-zinc-200 dark:border-zinc-800">
                <span className="block text-[10px] font-bold text-zinc-500 dark:text-zinc-400">
                  عدد العمليات
                </span>
                <strong dir="ltr" className="font-mono font-black text-zinc-900 dark:text-white tabular-nums">
                  {hassanFloatModalSummary.entries.length}
                </strong>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setFloatMode('add')}
              className={`py-2 px-3 rounded-xl border font-black text-xs cursor-pointer transition-colors ${
                floatMode === 'add'
                  ? 'bg-amber-600 text-white border-amber-600'
                  : 'bg-zinc-50 dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-800'
              }`}
            >
              + إضافة صرف للمجر
            </button>
            <button
              type="button"
              onClick={() => setFloatMode('return')}
              className={`py-2 px-3 rounded-xl border font-black text-xs cursor-pointer transition-colors ${
                floatMode === 'return'
                  ? 'bg-rose-600 text-white border-rose-600'
                  : 'bg-zinc-50 dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-800'
              }`}
            >
              − إرجاع / سحب صرف
            </button>
          </div>

          <div className="space-y-3">
            <CaisseAmountField
              label="المبلغ (MAD) *"
              value={floatAmount}
              onChange={setFloatAmount}
              quickAmounts={[50, 100, 200, 500]}
              accent="amber"
              placeholder="0"
              required
              autoFocus
              unitOnChips
            />
            <div>
              <label className="block font-bold text-zinc-700 dark:text-zinc-300 mb-1">
                ملاحظة (اختيارية)
              </label>
              <input
                type="text"
                value={floatNote}
                onChange={(e) => setFloatNote(e.target.value)}
                placeholder={
                  floatMode === 'return' ? 'إرجاع الصرف بعد انتهاء العمل' : 'فلوس الفكة / الصرف لليوم'
                }
                className="w-full bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl px-3.5 py-2.5 text-xs text-zinc-900 dark:text-white"
              />
            </div>

            {isHassanSelectedInCaisse &&
              floatMode === 'add' &&
              Math.round(displayedDayIntakeStats.displayedExpensesMAD) > 0 && (() => {
                const openExp = Math.max(
                  0,
                  Math.round(displayedDayIntakeStats.displayedExpensesMAD)
                );
                const typedAmt = Math.max(0, Math.round(evaluateAmountExpression(floatAmount)));
                const offsetPreview = Math.min(typedAmt, openExp);
                const remainingPreview = Math.max(0, typedAmt - offsetPreview);
                return (
                  <div className="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/25 border border-rose-200 dark:border-rose-500/35 text-[11px] font-bold text-rose-900 dark:text-rose-200 space-y-1">
                    <div>
                      ملاحظة: كاين سحب مفتوح فـ «شحال هز» بقيمة{' '}
                      <span dir="ltr" className="font-mono font-black">
                        {formatMAD(openExp, 'kpi_expenses')}
                      </span>
                      ؛ غادي يتصفّى هو الأول والباقي يتزاد في «الصرف».
                    </div>
                    {typedAmt > 0 && (
                      <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-rose-200/70 dark:border-rose-500/25 text-[10px]">
                        <span className="px-2 py-0.5 rounded-md bg-white dark:bg-zinc-900 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-500/30 font-mono font-black">
                          تصفية شحال هز: {offsetPreview} MAD
                        </span>
                        <span className="px-2 py-0.5 rounded-md bg-white dark:bg-zinc-900 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-500/30 font-mono font-black">
                          الصرف الباقي: {remainingPreview} MAD
                        </span>
                      </div>
                    )}
                  </div>
                );
              })()}
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setOpenForm('none')}
              className="px-4 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 font-bold text-xs cursor-pointer"
            >
              إلغاء
            </button>
            <button
              type="submit"
              disabled={floatSubmitting}
              className={`px-5 py-2 rounded-xl text-white font-black text-xs cursor-pointer ${
                floatMode === 'return'
                  ? 'bg-rose-600 hover:bg-rose-500'
                  : 'bg-amber-600 hover:bg-amber-500'
              }`}
            >
              {floatSubmitting
                ? 'جاري الحفظ...'
                : floatMode === 'return'
                ? 'تأكيد إرجاع الصرف ✓'
                : 'حفظ إضافة الصرف ✓'}
            </button>
          </div>

          {/* Change Transactions List Inside Modal */}
          <div className="pt-3.5 border-t border-zinc-200 dark:border-zinc-800 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="font-black text-zinc-900 dark:text-white text-xs flex items-center gap-1.5">
                <History className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                <span>العمليات ({hassanFloatModalSummary.entries.length})</span>
              </span>
              <span className="text-[10px] font-bold text-zinc-500 dark:text-zinc-400">
                {hassanFloatModalSummary.scopeLabel}
              </span>
            </div>

            {hassanFloatModalSummary.entries.length === 0 ? (
              <div className="py-5 px-3 rounded-xl bg-zinc-50 dark:bg-zinc-900/60 border border-zinc-200 dark:border-zinc-800 text-center text-[11px] font-bold text-zinc-500 dark:text-zinc-400">
                لا توجد عمليات صرف مسجلة في هذه الدورة بعد.
              </div>
            ) : (
              <div className="max-h-56 overflow-y-auto space-y-1.5 pe-0.5">
                {hassanFloatModalSummary.entries.map((entry) => {
                  const badge = formatEntryTypeBadge(entry.type, entry.adjustmentDirection);
                  const isReturn = entry.type === 'float_return';
                  const timePart = formatTimeHM(getAuthoritativeCaisseEntryIso(entry));
                  const noteLabel =
                    entry.note?.trim() ||
                    (isReturn ? 'إرجاع فلوس الصرف من المجر' : 'إضافة فلوس الصرف للمجر');

                  return (
                    <div
                      key={entry.id}
                      className="p-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-900/75 border border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span
                            className={`px-1.5 py-0.5 rounded text-[10px] font-bold border shrink-0 ${badge.cls}`}
                          >
                            {badge.label}
                          </span>
                          {renderEntryOriginBadge(entry)}
                          <span className="font-bold text-zinc-900 dark:text-zinc-100 truncate">
                            {noteLabel}
                          </span>
                        </div>
                        <div className="text-[10px] font-mono text-zinc-500 dark:text-zinc-400 flex items-center gap-2 flex-wrap">
                          <span>
                            {formatDateDMY(entry.date)}
                            {timePart ? ` · ${timePart}` : ''}
                          </span>
                          {entry.createdByName && (
                            <span className="font-sans">· {entry.createdByName}</span>
                          )}
                        </div>
                      </div>

                      <span
                        dir="ltr"
                        className={`font-mono font-black text-xs sm:text-sm tabular-nums shrink-0 ${
                          isReturn
                            ? 'text-rose-700 dark:text-rose-400'
                            : 'text-emerald-700 dark:text-emerald-400'
                        }`}
                      >
                        {isReturn ? '−' : '+'}
                        {formatMAD(entry.amountPaidMAD, 'drawer_float')}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </form>
      </div>
    </ModalPortal>
  ) : null;

  const dailySettlePickerModalNode =
    (isHassanSelectedInCaisse || sessionRole === 'master') && dailySettlePickerOpen ? (
      <ModalPortal>
        <div
          className="fixed inset-0 z-[105] flex items-center justify-center p-3 sm:p-5 sb-modal-backdrop"
          onClick={() => {
            if (!dailyIntakeCloseBusy) setDailySettlePickerOpen(false);
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg max-h-[90vh] overflow-y-auto p-5 sm:p-6 rounded-2xl bg-white dark:bg-[#141720] border-2 border-zinc-900 dark:border-amber-500/50 shadow-2xl space-y-4 text-xs"
          >
            <div className="flex items-center justify-between border-b border-zinc-100 dark:border-zinc-800 pb-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-zinc-900 dark:bg-amber-500/20 text-white dark:text-amber-300 flex items-center justify-center shrink-0">
                  <Lock className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h4 className="font-black text-sm text-zinc-900 dark:text-white truncate">
                    تصفية الحساب اليومي — اختيار الحلاقين
                  </h4>
                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                    اختر الحلاق أو الحلاقين المراد تصفية حسابهم اليومي يدوياً
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={dailyIntakeCloseBusy}
                onClick={() => setDailySettlePickerOpen(false)}
                className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-900 dark:hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setDailySettleSelectedIds(activeCaisseBarbers.map((b) => b.id))}
                className="px-2.5 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-500/15 dark:hover:bg-emerald-500/25 border border-emerald-200 dark:border-emerald-500/35 text-emerald-800 dark:text-emerald-200 font-black text-[11px] cursor-pointer transition-colors"
              >
                تحديد الكل ({activeCaisseBarbers.length})
              </button>
              <button
                type="button"
                onClick={() => setDailySettleSelectedIds(['hassan'])}
                className="px-2.5 py-1.5 rounded-lg bg-amber-50 hover:bg-amber-100 dark:bg-amber-500/15 dark:hover:bg-amber-500/25 border border-amber-200 dark:border-amber-500/35 text-amber-800 dark:text-amber-200 font-black text-[11px] cursor-pointer transition-colors"
              >
                حسن فقط
              </button>
              <button
                type="button"
                onClick={() => setDailySettleSelectedIds([])}
                className="px-2.5 py-1.5 rounded-lg bg-zinc-100 hover:bg-zinc-200 dark:bg-zinc-800 dark:hover:bg-zinc-700 border border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300 font-bold text-[11px] cursor-pointer transition-colors"
              >
                إلغاء التحديد
              </button>
            </div>

            <div className="space-y-2">
              {dailySettleBarberRows.map(({ barber, openStats }) => {
                const isSelected = dailySettleSelectedIds.includes(barber.id);
                const bTone = getBarberIdentityTokens(barber.id, barber.arName);
                const hasOpen = openStats.entryCount > 0;
                const boxKey = `shop_barber_day_${barber.id}`;

                return (
                  <button
                    key={barber.id}
                    type="button"
                    onClick={() => toggleDailySettleBarberId(barber.id)}
                    aria-pressed={isSelected}
                    className={`w-full p-3 rounded-xl border text-start flex items-center justify-between gap-2.5 cursor-pointer transition-all ${
                      isSelected
                        ? 'bg-emerald-50/75 dark:bg-emerald-950/30 border-emerald-500 dark:border-emerald-500/60 shadow-2xs'
                        : 'bg-zinc-50 dark:bg-zinc-900/70 border-zinc-200 dark:border-zinc-800 hover:border-zinc-400 dark:hover:border-zinc-600'
                    } ${bTone.borderLeftClass}`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
                          isSelected
                            ? 'bg-emerald-600 border-emerald-600 text-white'
                            : 'bg-white dark:bg-zinc-950 border-zinc-300 dark:border-zinc-700 text-transparent'
                        }`}
                      >
                        <Check className="w-3.5 h-3.5" />
                      </span>
                      <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${bTone.dotClass}`} />
                      <div className="min-w-0">
                        <div className="font-black text-zinc-900 dark:text-white text-xs sm:text-sm truncate">
                          {barber.arName}
                        </div>
                        <div className="text-[10px] font-mono text-zinc-500 dark:text-zinc-400">
                          {hasOpen
                            ? `${openStats.entryCount} عملية مفتوحة`
                            : 'مصفّى بالفعل ✓ (0 عمليات مفتوحة)'}
                        </div>
                      </div>
                    </div>

                    <div className="text-end shrink-0 space-y-0.5">
                      <span
                        dir="ltr"
                        className={`font-mono font-black text-xs tabular-nums block ${
                          hasOpen
                            ? 'text-zinc-900 dark:text-white'
                            : 'text-emerald-700 dark:text-emerald-400'
                        }`}
                      >
                        {formatMAD(openStats.drawerCashMAD, boxKey)}
                      </span>
                      <span className="text-[10px] text-zinc-500 dark:text-zinc-400 block">
                        {hasOpen ? 'في المجر' : 'مصفّى'}
                      </span>
                      {openStats.balanceReturnMAD > 0 && (
                        <span
                          dir="ltr"
                          className="text-[10px] font-mono font-bold text-teal-700 dark:text-teal-300 block"
                        >
                          لي زاد لحسابو: +{formatMAD(openStats.balanceReturnMAD, boxKey)}
                        </span>
                      )}
                      {openStats.onlineBankIncomeMAD > 0 && (
                        <span
                          dir="ltr"
                          className="text-[10px] font-mono font-bold text-sky-700 dark:text-sky-300 block"
                        >
                          داز للبنك: {formatMAD(openStats.onlineBankIncomeMAD, boxKey)}
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="px-3 py-2 rounded-xl bg-amber-50/70 dark:bg-amber-950/25 border border-amber-200 dark:border-amber-500/35 text-[11px] font-bold text-amber-900 dark:text-amber-200 leading-relaxed">
              سيتم تسجيل سجل تصفية يومي جديد قابل للتدقيق (Append-only) وتصفير المجر اليومي للحلاقين المختارين إلى 0 MAD فقط — لن يُحذف أو يُعدّل أي سجل في المداخيل أو الكريدي أو الحجوزات أو الأرصدة الشهرية.
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={dailyIntakeCloseBusy}
                onClick={() => setDailySettlePickerOpen(false)}
                className="px-4 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 font-bold text-xs cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="button"
                disabled={dailyIntakeCloseBusy || dailySettleSelectedIds.length === 0}
                onClick={handleConfirmSelectedBarbersDailySettle}
                className="px-5 py-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 dark:bg-amber-500 dark:hover:bg-amber-400 text-white dark:text-zinc-950 font-black text-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-50 transition-colors"
              >
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                <span>
                  {dailyIntakeCloseBusy
                    ? 'جاري التصفية...'
                    : `تأكيد تصفية الحساب اليومي (${dailySettleSelectedIds.length})`}
                </span>
              </button>
            </div>
          </div>
        </div>
      </ModalPortal>
    ) : null;

  const dailySettleConfirmModalNode = dailySettleConfirmMode ? (
    <ModalPortal>
      <div
        className="fixed inset-0 z-[130] bg-black/75 flex items-center justify-center p-4"
        onClick={() => {
          if (!dailyIntakeCloseBusy) setDailySettleConfirmMode(null);
        }}
      >
        <div
          dir="rtl"
          lang="ar"
          onClick={(e) => e.stopPropagation()}
          className="w-full max-w-md rounded-2xl bg-white dark:bg-zinc-900 border border-emerald-300 dark:border-emerald-500/40 p-5 shadow-2xl space-y-4"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <span className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/35 text-emerald-700 dark:text-emerald-300 flex items-center justify-center shrink-0">
                <Lock className="w-5 h-5" />
              </span>
              <div>
                <h3 className="text-sm font-black text-zinc-900 dark:text-white">
                  {dailySettleConfirmMode === 'all'
                    ? 'تأكيد تصفية الحساب اليومي للجميع'
                    : `تأكيد تصفية الحساب اليومي — ${activeBarberMeta.arName}`}
                </h3>
                <p className="text-[11px] font-mono text-zinc-500 dark:text-zinc-400">
                  {isLiveOpenDailyView
                    ? `الدورة المفتوحة • ${formatDateDMY(businessTodayStr)}`
                    : formatDateDMY(selectedDate)}
                </p>
              </div>
            </div>
            <button
              type="button"
              disabled={dailyIntakeCloseBusy}
              onClick={() => setDailySettleConfirmMode(null)}
              className="w-8 h-8 rounded-lg bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 p-3 space-y-1.5 text-xs">
            {dailySettleConfirmMode === 'all' ? (
              <>
                <div className="flex items-center justify-between">
                  <span className="text-zinc-600 dark:text-zinc-400">مجموع الحساب في المجر:</span>
                  <span dir="ltr" className="font-mono font-black text-emerald-700 dark:text-emerald-300">
                    {formatMAD(liveOpenDailyDrawerSummary.netTotalMAD)}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-zinc-600 dark:text-zinc-400">إجمالي المداخيل المفتوحة:</span>
                  <span dir="ltr" className="font-mono font-bold text-zinc-900 dark:text-white">
                    {formatMAD(liveOpenDailyDrawerSummary.totalIncomeMAD)}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-zinc-600 dark:text-zinc-400">عدد العمليات المفتوحة:</span>
                  <span className="font-mono font-bold text-zinc-900 dark:text-white">
                    {liveOpenDailyDrawerSummary.entryCount}
                  </span>
                </div>
              </>
            ) : (
              <>
                <div className="flex items-center justify-between">
                  <span className="text-zinc-600 dark:text-zinc-400">الحساب في المجر المفتوح:</span>
                  <span dir="ltr" className="font-mono font-black text-emerald-700 dark:text-emerald-300">
                    {formatMAD(displayedDayIntakeStats.displayedDrawerCashMAD)}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-zinc-600 dark:text-zinc-400">المداخيل / حصة المحل:</span>
                  <span dir="ltr" className="font-mono font-bold text-zinc-900 dark:text-white">
                    {formatMAD(displayedDayIntakeStats.displayedIncomeMAD)} / {formatMAD(displayedDayIntakeStats.displayedShopShareMAD)}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-zinc-600 dark:text-zinc-400">السحوبات المفتوحة:</span>
                  <span dir="ltr" className="font-mono font-bold text-rose-700 dark:text-rose-400">
                    {formatMAD(displayedDayIntakeStats.displayedExpensesMAD)}
                  </span>
                </div>
              </>
            )}
          </div>

          <div className="px-3 py-2 rounded-xl bg-amber-50/80 dark:bg-amber-950/25 border border-amber-200 dark:border-amber-500/35 text-[11px] font-bold text-amber-900 dark:text-amber-200 leading-relaxed">
            سيتم تسجيل سجل تصفية جديد قابل للتدقيق (Append-only) وتصفير المجر اليومي إلى 0 MAD فقط — لن يُحذف أو يُعدّل أي سجل في المداخيل أو الكريدي أو الحجوزات أو الحساب الشهري.
          </div>

          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              disabled={dailyIntakeCloseBusy}
              onClick={() => setDailySettleConfirmMode(null)}
              className="px-4 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 font-bold text-xs cursor-pointer"
            >
              إلغاء
            </button>
            <button
              type="button"
              disabled={dailyIntakeCloseBusy}
              onClick={async () => {
                const mode = dailySettleConfirmMode;
                setDailySettleConfirmMode(null);
                if (mode === 'all') {
                  await handleCloseAllBarbersDayIntake();
                } else if (mode === 'single') {
                  await handleCloseDayIntake();
                }
              }}
              className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
              <span>{dailyIntakeCloseBusy ? 'جاري التصفية...' : 'تأكيد التصفية اليومية'}</span>
            </button>
          </div>
        </div>
      </div>
    </ModalPortal>
  ) : null;

  const inspectOriginModalNode = inspectOriginEntry ? (
    <ModalPortal>
      <div
        className="fixed inset-0 z-[125] flex items-center justify-center p-4 sb-modal-backdrop"
        onClick={() => setInspectOriginEntry(null)}
      >
        <div
          onClick={(e) => e.stopPropagation()}
          className="w-full max-w-md rounded-2xl bg-white dark:bg-[#141720] border border-stone-200 dark:border-zinc-800 shadow-2xl overflow-hidden text-xs"
        >
          <div className="p-4 border-b border-stone-200 dark:border-zinc-800 bg-stone-50 dark:bg-zinc-900 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div
                className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 ${
                  inspectOriginEntry.deviceKind === 'pc'
                    ? 'bg-indigo-50 border-indigo-200 text-indigo-700 dark:bg-indigo-500/15 dark:border-indigo-500/35 dark:text-indigo-300'
                    : inspectOriginEntry.deviceKind === 'phone'
                    ? 'bg-teal-50 border-teal-200 text-teal-700 dark:bg-teal-500/15 dark:border-teal-500/35 dark:text-teal-300'
                    : 'bg-zinc-100 border-zinc-200 text-zinc-600 dark:bg-zinc-800 dark:border-zinc-700 dark:text-zinc-300'
                }`}
              >
                {inspectOriginEntry.deviceKind === 'pc' ? (
                  <Monitor className="w-4 h-4" />
                ) : inspectOriginEntry.deviceKind === 'phone' ? (
                  <Smartphone className="w-4 h-4" />
                ) : (
                  <Clock className="w-4 h-4" />
                )}
              </div>
              <div className="min-w-0">
                <h4 className="text-sm font-black text-zinc-900 dark:text-white truncate">
                  تفاصيل الجهاز ومصدر العملية
                </h4>
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                  {inspectOriginEntry.deviceKind === 'pc'
                    ? 'تم التسجيل من حاسوب (PC)'
                    : inspectOriginEntry.deviceKind === 'phone'
                    ? 'تم التسجيل من هاتف محمول (Phone)'
                    : 'عملية مسجلة قبل تحديث تتبع الأجهزة'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setInspectOriginEntry(null)}
              className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-900 dark:hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="p-4 space-y-2.5">
            <div className="grid grid-cols-2 gap-2">
              <div className="p-2.5 rounded-xl bg-stone-50 dark:bg-zinc-900/90 border border-stone-200 dark:border-zinc-800">
                <span className="text-[10px] text-zinc-500 block mb-0.5">نوع الجهاز</span>
                <strong className="text-zinc-900 dark:text-white inline-flex items-center gap-1">
                  {inspectOriginEntry.deviceKind === 'pc'
                    ? 'بيسي (PC)'
                    : inspectOriginEntry.deviceKind === 'phone'
                    ? 'تيليفون (Phone)'
                    : 'غير محدد'}
                </strong>
              </div>
              <div className="p-2.5 rounded-xl bg-stone-50 dark:bg-zinc-900/90 border border-stone-200 dark:border-zinc-800">
                <span className="text-[10px] text-zinc-500 block mb-0.5">معرّف الجهاز</span>
                <strong dir="ltr" className="font-mono text-zinc-900 dark:text-white">
                  {inspectOriginEntry.deviceId || '—'}
                </strong>
              </div>
              <div className="p-2.5 rounded-xl bg-stone-50 dark:bg-zinc-900/90 border border-stone-200 dark:border-zinc-800">
                <span className="text-[10px] text-zinc-500 block mb-0.5">النظام والمتصفح</span>
                <strong dir="ltr" className="text-zinc-900 dark:text-white">
                  {inspectOriginEntry.devicePlatform || inspectOriginEntry.deviceBrowser
                    ? `${inspectOriginEntry.devicePlatform || ''} ${
                        inspectOriginEntry.deviceBrowser
                          ? `· ${inspectOriginEntry.deviceBrowser}`
                          : ''
                      }`.trim()
                    : 'غير مسجل'}
                </strong>
              </div>
              <div className="p-2.5 rounded-xl bg-stone-50 dark:bg-zinc-900/90 border border-stone-200 dark:border-zinc-800">
                <span className="text-[10px] text-zinc-500 block mb-0.5">حالة المزامنة</span>
                {inspectOriginEntry.offlinePending ? (
                  <strong className="text-amber-700 dark:text-amber-300 inline-flex items-center gap-1">
                    <CloudOff className="w-3.5 h-3.5" />
                    <span>محفوظ محلياً (معلق)</span>
                  </strong>
                ) : (
                  <strong className="text-emerald-700 dark:text-emerald-400 inline-flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>
                      {inspectOriginEntry.offlineCreated
                        ? 'مزامن (سُجّل بدون إنترنت)'
                        : 'مزامن مع السحابة ✓'}
                    </span>
                  </strong>
                )}
              </div>
            </div>

            <div className="p-3 rounded-xl bg-stone-50 dark:bg-zinc-900/90 border border-stone-200 dark:border-zinc-800 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-zinc-500">الحساب المسجِّل:</span>
                <strong className="text-zinc-900 dark:text-white">
                  {inspectOriginEntry.createdByRole === 'caisse'
                    ? 'لاكيس الصالون'
                    : inspectOriginEntry.createdByRole === 'master'
                    ? 'المشرف العام'
                    : 'حساب الحلاق'}{' '}
                  ({inspectOriginEntry.createdByName})
                </strong>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-zinc-500">الحلاق المعني:</span>
                <strong className="text-zinc-900 dark:text-white">
                  {getCaisseBarberMeta(inspectOriginEntry.barberId, roster).arName}
                </strong>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-zinc-500">يوم العمل المسجّل:</span>
                <strong dir="ltr" className="font-mono text-zinc-900 dark:text-white">
                  {formatDateDMY(inspectOriginEntry.date)}
                </strong>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-zinc-500">توقيت الخادم المعتمد:</span>
                <strong dir="ltr" className="font-mono text-zinc-900 dark:text-white">
                  {formatTimeHM(
                    inspectOriginEntry.firestoreServerCreatedAt || inspectOriginEntry.createdAt
                  )}
                </strong>
              </div>
              {inspectOriginEntry.deviceClockISO && (
                <div className="flex items-center justify-between gap-2">
                  <span className="text-zinc-500">ساعة الجهاز لحظتها:</span>
                  <span dir="ltr" className="font-mono text-zinc-600 dark:text-zinc-300">
                    {formatDateTimeDMY(inspectOriginEntry.deviceClockISO)}
                  </span>
                </div>
              )}
              {typeof inspectOriginEntry.serverClockOffsetMs === 'number' &&
                Math.abs(inspectOriginEntry.serverClockOffsetMs) > 120000 && (
                  <div className="mt-1 p-2 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-500/35 text-[11px] font-bold text-amber-800 dark:text-amber-200">
                    ساعة الجهاز كانت متقدمة/متأخرة بحوالي{' '}
                    {formatClockOffsetHumanAr(inspectOriginEntry.serverClockOffsetMs)} — تم تصحيح التاريخ
                    والساعة تلقائياً بتوقيت الخادم الموثوق.
                  </div>
                )}
            </div>
          </div>
        </div>
      </div>
    </ModalPortal>
  ) : null;

  const showSyncBanner =
    !caisseOffline.isOnline ||
    caisseOffline.delayedPendingCount > 0 ||
    Boolean(caisseOffline.lastSyncError);

  const offlineAndClockStatusBannerNode =
    showSyncBanner || trustedTime.isDrifted ? (
      <div className="space-y-2">
        {showSyncBanner && (
          <div
            className={`p-3.5 rounded-2xl border flex flex-wrap items-center justify-between gap-3 text-xs ${
              !caisseOffline.isOnline || Boolean(caisseOffline.lastSyncError)
                ? 'bg-amber-50 dark:bg-amber-950/30 border-amber-300 dark:border-amber-500/45 text-amber-900 dark:text-amber-200'
                : 'bg-sky-50 dark:bg-sky-950/30 border-sky-300 dark:border-sky-500/45 text-sky-900 dark:text-sky-200'
            }`}
          >
            <div className="flex items-start gap-2.5 min-w-0">
              {!caisseOffline.isOnline ? (
                <WifiOff className="w-4 h-4 shrink-0 mt-0.5 text-amber-700 dark:text-amber-300" />
              ) : (
                <CloudOff className="w-4 h-4 shrink-0 mt-0.5 text-sky-700 dark:text-sky-300" />
              )}
              <div className="space-y-0.5">
                <div className="font-black">
                  {!caisseOffline.isOnline
                    ? 'العمل بدون إنترنت مفعّل — جميع عمليات لاكيس تُحفظ بأمان على الجهاز'
                    : caisseOffline.isSyncing
                    ? `جاري مزامنة ${caisseOffline.pendingCount} عمليات معلقة مع السحابة...`
                    : caisseOffline.lastSyncError
                    ? `الشبكة ضعيفة أو متقطعة — ${caisseOffline.pendingCount} عمليات محفوظة محلياً وستُرفع تلقائياً`
                    : `توجد ${caisseOffline.pendingCount} عمليات معلقة بانتظار المزامنة`}
                </div>
                {caisseOffline.pendingCount > 0 && (
                  <p className="text-[11px] opacity-90">
                    عدد العمليات المعلقة حالياً:{' '}
                    <strong className="font-mono">{caisseOffline.pendingCount}</strong> (ستتم
                    مزامنتها تلقائياً بتوقيت الخادم فور توفر الاتصال)
                  </p>
                )}
              </div>
            </div>
            {caisseOffline.pendingCount > 0 && (
              <button
                type="button"
                disabled={caisseOffline.isSyncing}
                onClick={() => void caisseOffline.flushNow()}
                className={`px-3.5 py-2 rounded-xl text-white font-black text-xs inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60 shrink-0 ${
                  caisseOffline.isOnline
                    ? 'bg-sky-700 hover:bg-sky-600'
                    : 'bg-amber-700 hover:bg-amber-600'
                }`}
              >
                <RefreshCw className={`w-3.5 h-3.5 ${caisseOffline.isSyncing ? 'animate-spin' : ''}`} />
                <span>
                  {caisseOffline.isSyncing
                    ? 'جاري المزامنة...'
                    : caisseOffline.isOnline
                    ? 'مزامنة الآن'
                    : 'فحص الاتصال والمزامنة'}
                </span>
              </button>
            )}
          </div>
        )}

        {trustedTime.isDrifted && (
          <div className="px-3.5 py-2.5 rounded-2xl bg-indigo-50 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-500/35 text-indigo-900 dark:text-indigo-200 text-xs flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Clock className="w-4 h-4 shrink-0 text-indigo-600 dark:text-indigo-400" />
              <span>
                <strong>حماية التوقيت التلقائية:</strong> ساعة هذا الجهاز مختلفة بحوالي{' '}
                <strong>{formatClockOffsetHumanAr(trustedTime.serverOffsetMs)}</strong> — يعتمد
                التطبيق الآن توقيت الخادم الموثوق ({formatDateDMY(businessTodayStr)}) لجميع العمليات.
              </span>
            </div>
            <button
              type="button"
              onClick={() => void trustedTime.refreshServerTime()}
              className="px-2.5 py-1 rounded-lg bg-white dark:bg-zinc-900 border border-indigo-200 dark:border-indigo-700 font-bold text-[11px] cursor-pointer"
            >
              تحديث التوقيت
            </button>
          </div>
        )}
      </div>
    ) : null;

  const excelExportModalNode =
    sessionRole === 'master' ? (
      <AdminExcelExportModal
        isOpen={excelModalOpen}
        onClose={() => setExcelModalOpen(false)}
        bookings={bookings}
        caisseEntries={entries}
        caisseSettings={settingsMap}
        caisseCycles={cycles}
        caissePeriodReports={periodReports}
        caisseArchives={archivesMap}
        caisseEntryRequests={caisseEntryRequests}
        manualCredits={manualCredits}
        barberRoster={roster}
      />
    ) : null;

  if ((sessionRole === 'caisse' || sessionRole === 'master') && !activeBarberId) {
    const gridBarbers = sessionRole === 'master' ? allCaisseBarbers : activeCaisseBarbers;
    const selectorDrawerSummary = liveOpenDailyDrawerSummary;
    const overdrawnMainRows = selectorDrawerSummary.byBarber.filter(
      (r) =>
        r.netDrawerContributionMAD < 0 ||
        (sessionRole === 'master' && r.barberNetShareMAD < 0)
    );
    const hasMainCaisseOverdrawn =
      selectorDrawerSummary.netTotalMAD < 0 || overdrawnMainRows.length > 0;
    return (
      <div className="space-y-2 sm:space-y-3 pb-24">
        {offlineAndClockStatusBannerNode}
        <div className="p-2.5 sm:px-4 sm:py-3.5 rounded-2xl bg-white dark:bg-[#141720] border border-stone-200 dark:border-zinc-800 shadow-sm space-y-2 sm:space-y-2.5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 sm:gap-2.5">
            <div className="flex items-center gap-2 sm:gap-2.5">
              <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/30 flex items-center justify-center text-emerald-700 dark:text-emerald-300 shrink-0">
                <Wallet className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <h3 className="text-sm sm:text-base font-black text-zinc-900 dark:text-white leading-tight">
                  لاكيس الصالون — اختر الحلاق
                </h3>
                <p className="text-[10.5px] sm:text-[11px] text-zinc-500 dark:text-zinc-400 leading-tight mt-0.5">
                  اضغط على اسم الحلاق لتسجيل المداخيل، السحوبات، أو خلاص الكريدي ليوم{' '}
                  <span className="font-mono font-bold">{formatDateDMY(businessTodayStr)}</span>.
                </p>
              </div>
            </div>

            {(sessionRole === 'master' || sessionRole === 'caisse') && (
              <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-1.5 sm:gap-2 w-full sm:w-auto shrink-0">
                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => {
                    setDrawerModalScope('open_daily');
                    setDrawerModalOpen(true);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setDrawerModalScope('open_daily');
                      setDrawerModalOpen(true);
                    }
                  }}
                  className="col-span-2 sm:col-span-1 min-h-[36px] sm:min-h-[38px] px-3 sm:px-3.5 py-1.5 rounded-xl border border-emerald-300 dark:border-emerald-500/45 bg-emerald-50 dark:bg-emerald-500/15 hover:bg-emerald-100 dark:hover:bg-emerald-500/25 text-emerald-900 dark:text-emerald-200 text-xs font-black flex items-center justify-between sm:justify-start gap-2 cursor-pointer transition-colors shadow-2xs"
                  title={
                    sessionRole === 'caisse'
                      ? 'عرض تفاصيل المجر للدورة اليومية المفتوحة'
                      : 'عرض تفاصيل الحساب في المجر حالياً'
                  }
                >
                  <span className="flex items-center gap-1.5 min-w-0">
                    <Wallet className="w-4 h-4 text-emerald-700 dark:text-emerald-300 shrink-0" />
                    <span className="truncate">
                      {sessionRole === 'caisse'
                        ? 'المجر اليوم (الحساب المفتوح):'
                        : 'الحساب في المجر:'}
                    </span>
                  </span>
                  <span className="flex items-center gap-1.5 shrink-0">
                    <span dir="ltr" className="font-mono font-black tabular-nums">
                      {formatMAD(liveOpenDailyDrawerSummary.netTotalMAD, 'drawer_total_chip')}
                    </span>
                    {renderBoxEyeButton('drawer_total_chip', true)}
                  </span>
                </div>

                {sessionRole === 'master' && (
                  <>
                    <button
                      type="button"
                      disabled={dailyIntakeCloseBusy}
                      onClick={openDailySettlePickerModal}
                      title="اختيار الحلاقين لتصفية الحساب اليومي يدوياً إلى 0 MAD"
                      className="min-h-[36px] sm:min-h-[38px] px-2.5 sm:px-3.5 py-1.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 dark:bg-amber-500 dark:hover:bg-amber-400 text-white dark:text-zinc-950 font-black text-xs flex items-center justify-center gap-1.5 cursor-pointer transition-colors shadow-2xs shrink-0 disabled:opacity-60"
                    >
                      <Lock className="w-3.5 h-3.5 shrink-0" />
                      <span>{dailyIntakeCloseBusy ? 'جاري التصفية...' : 'تصفية الحساب اليومي'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setExcelModalOpen(true)}
                      title="تصدير التقارير الشاملة Excel (.xlsx)"
                      className="min-h-[36px] sm:min-h-[38px] px-2.5 sm:px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs flex items-center justify-center gap-1.5 cursor-pointer transition-colors shadow-2xs shrink-0"
                    >
                      <FileSpreadsheet className="w-3.5 h-3.5 shrink-0" />
                      <span>Excel (.xlsx)</span>
                    </button>
                  </>
                )}

                {sessionRole === 'caisse' && (
                  <button
                    type="button"
                    onClick={() => openFloatModal('add')}
                    className="min-h-[36px] sm:min-h-[38px] px-2.5 sm:px-3 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-xs font-black flex items-center justify-center gap-1 cursor-pointer transition-colors"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>الصرف (حسن)</span>
                  </button>
                )}

                {sessionRole === 'caisse' && (
                  <button
                    type="button"
                    onClick={() => setCalculatorOpen(true)}
                    title="فتح الحاسبة السريعة"
                    aria-label="فتح الحاسبة"
                    className="min-h-[36px] sm:min-h-[38px] px-2.5 sm:px-3.5 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-zinc-800 dark:hover:bg-zinc-700 text-white border border-slate-700 dark:border-zinc-600 text-xs font-black flex items-center justify-center gap-1.5 cursor-pointer transition-colors shadow-2xs"
                  >
                    <Calculator className="w-4 h-4 text-amber-400 shrink-0" />
                    <span>الحاسبة</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setEffectiveCihOpen(true)}
                  title="معلومات التحويل البنكي ورمز QR — CIH Bank"
                  className="min-h-[36px] sm:min-h-[38px] px-2.5 sm:px-3 py-1.5 rounded-xl bg-sky-50 hover:bg-sky-100 dark:bg-sky-950/35 dark:hover:bg-sky-900/50 text-sky-800 dark:text-sky-200 border border-sky-200 dark:border-sky-500/40 text-xs font-black flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                >
                  <Landmark className="w-3.5 h-3.5 shrink-0" />
                  <span>CIH / QR</span>
                </button>

                {canToggleCaissePrivacy && (
                  <button
                    type="button"
                    onClick={handleToggleGlobalCaisseAmounts}
                    title={amountsVisible ? 'إخفاء الأرقام' : 'إظهار الأرقام'}
                    aria-label={amountsVisible ? 'إخفاء الأرقام' : 'إظهار الأرقام'}
                    className={`min-h-[36px] sm:min-h-[38px] px-3 sm:px-4 py-1.5 sm:py-2 rounded-xl border text-xs font-black flex items-center justify-center gap-1.5 shrink-0 cursor-pointer transition-colors ${
                      amountsVisible
                        ? 'bg-amber-50 dark:bg-amber-500/15 border-amber-300 dark:border-amber-500/40 text-amber-900 dark:text-amber-300'
                        : 'bg-zinc-900 dark:bg-amber-500 border-zinc-900 dark:border-amber-400 text-white dark:text-zinc-950 shadow-xs'
                    }`}
                  >
                    {amountsVisible ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    <span>{amountsVisible ? 'إخفاء' : 'إظهار'}</span>
                  </button>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Main Caisse Overdrawn / Exceeded Funds Alert */}
        {hasMainCaisseOverdrawn && (
          <div
            role="alert"
            className="p-3.5 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-300 dark:border-rose-500/50 text-rose-800 dark:text-rose-200 text-xs flex items-start gap-2.5 shadow-2xs"
          >
            <AlertTriangle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
            <div className="space-y-0.5">
              <div className="font-black">
                تنبيه: السحوبات والمصاريف تجاوزت المستحقات المتاحة في الصندوق
              </div>
              <p className="text-[11px] leading-relaxed">
                {overdrawnMainRows.length > 0 && (
                  <>
                    الحسابات المتأثرة:{' '}
                    <strong>{overdrawnMainRows.map((r) => r.arName).join('، ')}</strong> ·{' '}
                  </>
                )}
                صافي المجر في الدورة المفتوحة:{' '}
                <strong dir="ltr" className="font-mono inline-block">
                  {formatMAD(selectorDrawerSummary.netTotalMAD, 'drawer_total_chip')}
                </strong>
              </p>
            </div>
          </div>
        )}

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 sm:gap-2.5">
          {gridBarbers.map((b) => {
            const bTone = getBarberIdentityTokens(b.id, b.arName);
            const barberNumIdx = activeCaisseBarbers.findIndex((ab) => ab.id === b.id);
            const barberNumLabel =
              barberNumIdx >= 0 && barberNumIdx < 4 ? `${barberNumIdx + 1} • ` : '';
            const barberDrawerRow = selectorDrawerSummary.byBarber.find(
              (r) => r.barberId === b.id
            );
            const openCount = barberDrawerRow?.entryCount ?? 0;
            const isOverdrawn = Boolean(
              barberDrawerRow &&
                (barberDrawerRow.netDrawerContributionMAD < 0 ||
                  (sessionRole === 'master' && barberDrawerRow.barberNetShareMAD < 0))
            );
            return (
              <button
                key={b.id}
                type="button"
                onClick={() => {
                  setAutoTimerSecondsLeft(null);
                  setSelectedBarberId(b.id);
                }}
                className={`p-2.5 sm:p-4 rounded-xl sm:rounded-2xl border text-start transition-all shadow-sm hover:shadow-md cursor-pointer space-y-1 sm:space-y-1.5 ${
                  isOverdrawn
                    ? `bg-rose-50 dark:bg-[#2B141A] border-rose-400 dark:border-rose-500/60 ${bTone.topAccentClass} ${bTone.borderLeftClass}`
                    : `${bTone.cardSurfaceClass} ${bTone.topAccentClass} ${bTone.borderLeftClass} hover:brightness-98`
                }`}
              >
                <div className="flex items-center justify-between gap-1.5">
                  <span className={`px-1.5 sm:px-2 py-0.5 rounded-lg text-[10px] sm:text-[11px] font-black border inline-flex items-center gap-1 sm:gap-1.5 ${bTone.badgeClass}`}>
                    <span className={`w-1.5 h-1.5 sm:w-2 sm:h-2 rounded-full shrink-0 ${bTone.dotClass}`} />
                    <span>{bTone.shortLabelAr}</span>
                  </span>
                  <span className="text-[10px] sm:text-[11px] font-mono font-bold text-zinc-600 dark:text-zinc-300">
                    {openCount} عملية
                  </span>
                </div>
                <div className="text-xs sm:text-base font-black text-zinc-900 dark:text-white flex items-center justify-between gap-1">
                  <span className="truncate">
                    {barberNumLabel}
                    {b.arName}
                  </span>
                  {isOverdrawn && (
                    <span className="px-1.5 py-0.5 rounded bg-rose-100 dark:bg-rose-500/20 text-rose-700 dark:text-rose-300 text-[9px] sm:text-[10px] font-black shrink-0">
                      تجاوز
                    </span>
                  )}
                </div>
                <div className="text-[10px] sm:text-[11px] font-medium text-zinc-600 dark:text-zinc-400 truncate">{b.name}</div>
              </button>
            );
          })}
        </div>

        {sessionRole === 'master' && (
          <OnlineBankSummaryCard
            entries={entries}
            manualCredits={manualCredits}
            cycles={cycles}
            settlementsMap={settlementsMap}
            rosterMembers={roster}
            businessTodayStr={businessTodayStr}
            formatMAD={formatMAD}
            renderBoxEyeButton={renderBoxEyeButton}
            onSelectBarber={(bId) => {
              setAutoTimerSecondsLeft(null);
              setSelectedBarberId(bId);
            }}
          />
        )}

        {drawerBreakdownModalNode}
        {hassanPinModalNode}
        {floatModalNode}
        {dailySettlePickerModalNode}
        {caisseCalculatorModalNode}
        {inspectOriginModalNode}
        {cihBankModalNode}
        {entryRequestModalNode}
        {pendingEntryRequestsModalNode}
        {excelExportModalNode}
      </div>
    );
  }

  const isAccountOverdrawn =
    sessionRole === 'caisse'
      ? displayedDayIntakeStats.displayedDrawerCashMAD < 0
      : cycleBalance.barberNetOwedMAD < 0 ||
        displayedDayIntakeStats.displayedDrawerCashMAD < 0 ||
        cycleBalance.drawerCashMAD < 0;

  return (
    <div className="space-y-2 sm:space-y-3 pb-24">
      {offlineAndClockStatusBannerNode}
      {/* Top Header + Barber Switcher (Master / Caisse) + Date Picker */}
      <div
        className={`p-2.5 sm:px-4 sm:py-3 rounded-2xl border shadow-sm space-y-1.5 sm:space-y-2 ${activeTone.cardSurfaceClass} ${activeTone.topAccentClass} ${activeTone.borderLeftClass}`}
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2 sm:gap-2.5">
            <div className={`w-7 h-7 sm:w-8 sm:h-8 rounded-xl border flex items-center justify-center shrink-0 ${activeTone.iconBoxClass}`}>
              <Wallet className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <h3 className="text-sm sm:text-base font-black text-zinc-900 dark:text-white leading-tight">
                  {sessionRole === 'barber'
                    ? 'لاكيس والحسابات ديالي'
                    : sessionRole === 'caisse'
                    ? 'لاكيس الصالون'
                    : pickLang(lang, {
                        ar: 'لاكيس والحسابات الشاملة',
                        fr: 'Caisse & Comptabilité Salon',
                        amz: 'ⵍⴰⴽⵉⵙ & ⵉⵙⵉⴹⴰⵏ',
                        en: 'Salon Caisse & Accounting',
                        es: 'Caja y Contabilidad',
                        zh: '沙龙收银与账目管理',
                        pt: 'Caixa e Contabilidade do Salão',
                        de: 'Salon-Kasse & Buchhaltung',
                        hi: 'सैलून कैश और हिसाब-किताब',
                      })}
                </h3>
                <span className={`px-2 py-0.5 rounded-lg text-[10.5px] sm:text-[11px] font-black border inline-flex items-center gap-1.5 ${activeTone.badgeClass}`}>
                  <span className={`w-1.5 h-1.5 sm:w-2 sm:h-2 rounded-full ${activeTone.dotClass}`} />
                  <span>{activeBarberMeta.arName}</span>
                </span>
                {(sessionRole === 'caisse' || sessionRole === 'master') && (
                  <button
                    type="button"
                    onClick={() => {
                      setAutoTimerSecondsLeft(null);
                      setSelectedBarberId('');
                    }}
                    className="px-2 py-0.5 rounded-lg text-[10.5px] sm:text-[11px] font-bold bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-zinc-700 dark:text-zinc-200 border border-zinc-200 dark:border-zinc-700 cursor-pointer"
                  >
                    قائمة الحلاقين
                  </button>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 mt-0.5">
                <p className="text-[10px] sm:text-[10.5px] text-zinc-500 dark:text-zinc-400 leading-tight font-mono tabular-nums">
                  {sessionRole === 'caisse'
                    ? `تاريخ اليوم: ${formatDateDMY(businessTodayStr)} · التصفية يدوياً فقط`
                    : pickLang(lang, {
                        ar: `تاريخ اليوم: ${formatDateDMY(businessTodayStr)} · النسبة: ${effectivePct}% · التصفية يدوياً فقط`,
                        fr: `Date du jour : ${formatDateDMY(businessTodayStr)} · Part : ${effectivePct}% · Clôture manuelle`,
                        amz: `ⴰⵙⵙ ⴰⴷ : ${formatDateDMY(businessTodayStr)} · ${effectivePct}%`,
                        en: `Today: ${formatDateDMY(businessTodayStr)} · Rate: ${effectivePct}% · Manual settlement only`,
                        es: `Hoy: ${formatDateDMY(businessTodayStr)} · ${effectivePct}% · Cierre manual`,
                        zh: `今日：${formatDateDMY(businessTodayStr)} · 比例：${effectivePct}% · 仅支持手动结算`,
                        pt: `Hoje: ${formatDateDMY(businessTodayStr)} · Taxa: ${effectivePct}% · Acerto manual`,
                        de: `Heute: ${formatDateDMY(businessTodayStr)} · Satz: ${effectivePct}% · Nur manuelle Abrechnung`,
                        hi: `आज: ${formatDateDMY(businessTodayStr)} · दर: ${effectivePct}% · केवल मैन्युअल निपटान`,
                      })}
                </p>

                <button
                  type="button"
                  onClick={() => triggerCaisseResync(true)}
                  title="إعادة مزامنة الحسابات مباشرة من الخادم الآن"
                  className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md border text-[9.5px] font-bold cursor-pointer transition-colors ${
                    caisseSyncSummary.isOffline || !caisseOffline.isOnline
                      ? 'bg-rose-50 dark:bg-rose-950/40 border-rose-300 dark:border-rose-500/40 text-rose-700 dark:text-rose-300'
                      : caisseSyncSummary.allSyncedFromServer && !caisseSyncSummary.anyError
                      ? 'bg-emerald-50 dark:bg-emerald-950/35 border-emerald-300 dark:border-emerald-500/40 text-emerald-700 dark:text-emerald-300'
                      : 'bg-amber-50 dark:bg-amber-950/35 border-amber-300 dark:border-amber-500/40 text-amber-800 dark:text-amber-300'
                  }`}
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                      caisseSyncSummary.isOffline || !caisseOffline.isOnline
                        ? 'bg-rose-500'
                        : caisseSyncSummary.allSyncedFromServer && !caisseSyncSummary.anyError
                        ? 'bg-emerald-500 animate-pulse'
                        : 'bg-amber-500'
                    }`}
                  />
                  <span>
                    {caisseSyncSummary.isOffline || !caisseOffline.isOnline
                      ? 'غير متصل'
                      : caisseSyncSummary.allSyncedFromServer && !caisseSyncSummary.anyError
                      ? 'Live synced'
                      : 'جاري المزامنة'}
                  </span>
                  {caisseSyncSummary.lastSyncedAtMs > 0 && (
                    <span dir="ltr" className="font-mono opacity-85">
                      · {formatTimeHM(caisseSyncSummary.lastSyncedAtMs, '24h')}
                    </span>
                  )}
                  <RefreshCw className="w-2.5 h-2.5 opacity-80 shrink-0" />
                </button>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-1.5 w-full sm:w-auto">
            {(sessionRole === 'master' || sessionRole === 'caisse') && (
              <div
                role="button"
                tabIndex={0}
                onClick={() => {
                  setDrawerModalScope('open_daily');
                  setDrawerModalOpen(true);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setDrawerModalScope('open_daily');
                    setDrawerModalOpen(true);
                  }
                }}
                className="col-span-2 sm:col-span-1 min-h-[34px] sm:min-h-[32px] px-2.5 py-1 rounded-xl border border-emerald-300 dark:border-emerald-500/45 bg-emerald-50 dark:bg-emerald-500/15 hover:bg-emerald-100 dark:hover:bg-emerald-500/25 text-emerald-900 dark:text-emerald-200 text-xs font-black flex items-center justify-between sm:justify-start gap-1.5 cursor-pointer transition-colors"
                title={
                  sessionRole === 'caisse'
                    ? 'عرض المجموع والتفريق فـ المجر للدورة اليومية المفتوحة'
                    : 'عرض المجموع والتفريق فـ الحساب في المجر حالياً'
                }
              >
                <span className="flex items-center gap-1.5 min-w-0">
                  <Wallet className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-300 shrink-0" />
                  <span className="truncate">
                    {sessionRole === 'caisse'
                      ? 'المجر اليوم (المفتوح):'
                      : 'الحساب في المجر:'}
                  </span>
                </span>
                <span className="flex items-center gap-1.5 shrink-0">
                  <span dir="ltr" className="font-mono font-black tabular-nums">
                    {formatMAD(liveOpenDailyDrawerSummary.netTotalMAD, 'drawer_total_chip')}
                  </span>
                  {renderBoxEyeButton('drawer_total_chip', true)}
                </span>
              </div>
            )}

            {isHassanSelectedInCaisse && (
              <button
                type="button"
                disabled={dailyIntakeCloseBusy}
                onClick={openDailySettlePickerModal}
                title="اختيار الحلاقين لتصفية الحساب اليومي يدوياً إلى 0 MAD"
                className="min-h-[34px] sm:min-h-[32px] px-2.5 sm:px-3 py-1 rounded-xl bg-zinc-900 hover:bg-zinc-800 dark:bg-amber-500 dark:hover:bg-amber-400 text-white dark:text-zinc-950 font-black text-[11px] sm:text-xs flex items-center justify-center gap-1.5 cursor-pointer transition-colors shadow-2xs shrink-0 disabled:opacity-60"
              >
                <Lock className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">{dailyIntakeCloseBusy ? 'جاري التصفية...' : 'تصفية الحساب اليومي'}</span>
              </button>
            )}

            {sessionRole === 'caisse' && (
              <button
                type="button"
                onClick={() => setCalculatorOpen(true)}
                title="فتح الحاسبة السريعة"
                aria-label="فتح الحاسبة"
                className="min-h-[34px] sm:min-h-[32px] px-2.5 sm:px-3 py-1 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-zinc-800 dark:hover:bg-zinc-700 text-white border border-slate-700 dark:border-zinc-600 text-[11px] sm:text-xs font-black flex items-center justify-center gap-1.5 cursor-pointer transition-colors shadow-2xs"
              >
                <Calculator className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                <span>الحاسبة</span>
              </button>
            )}

            {(sessionRole === 'master' || sessionRole === 'caisse') && (
              <button
                type="button"
                onClick={() => setEffectiveCihOpen(true)}
                title="معلومات التحويل البنكي ورمز QR — CIH Bank"
                className="min-h-[34px] sm:min-h-[32px] px-2.5 py-1 rounded-xl bg-sky-50 hover:bg-sky-100 dark:bg-sky-950/35 dark:hover:bg-sky-900/50 text-sky-800 dark:text-sky-200 border border-sky-200 dark:border-sky-500/40 text-[11px] sm:text-xs font-black flex items-center justify-center gap-1 cursor-pointer transition-colors"
              >
                <Landmark className="w-3.5 h-3.5 shrink-0" />
                <span>CIH / QR</span>
              </button>
            )}

            {sessionRole === 'master' && (
              <button
                type="button"
                onClick={() => setExcelModalOpen(true)}
                title="تصدير التقرير الشامل Excel (.xlsx) — الإدارة فقط"
                className="min-h-[34px] sm:min-h-[32px] px-2.5 py-1 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] sm:text-xs font-black flex items-center justify-center gap-1 cursor-pointer transition-colors shadow-2xs shrink-0"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 shrink-0" />
                <span>Excel (.xlsx)</span>
              </button>
            )}

            {(isHassanSelectedInCaisse ||
              (sessionRole === 'master' &&
                Boolean(activeBarberId) &&
                (activeBarberId === 'hassan' || Boolean(activeBarberMeta?.isOwner)))) && (
              <button
                type="button"
                onClick={() => setEntryRequestsModalOpen(true)}
                title="طلبات تعديل وحذف وتحويل العمليات"
                className={`min-h-[34px] sm:min-h-[32px] px-2.5 py-1 rounded-xl border text-[11px] sm:text-xs font-black flex items-center justify-center gap-1 cursor-pointer transition-colors shrink-0 ${
                  pendingEntryRequests.length > 0
                    ? 'bg-amber-100 hover:bg-amber-200 dark:bg-amber-500/20 dark:hover:bg-amber-500/30 border-amber-400 dark:border-amber-500/60 text-amber-950 dark:text-amber-200 shadow-2xs'
                    : 'bg-stone-100 hover:bg-stone-200 dark:bg-zinc-900 dark:hover:bg-zinc-800 border-stone-300 dark:border-zinc-700 text-zinc-700 dark:text-zinc-200'
                }`}
              >
                <Edit3 className="w-3.5 h-3.5 shrink-0" />
                <span>طلبات التعديل</span>
                <span
                  className={`px-1.5 py-0.5 rounded-md font-mono text-[10px] font-black tabular-nums ${
                    pendingEntryRequests.length > 0
                      ? 'bg-amber-600 text-white'
                      : 'bg-zinc-200 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300'
                  }`}
                >
                  {pendingEntryRequests.length}
                </span>
              </button>
            )}

            {canToggleCaissePrivacy && (
              <button
                type="button"
                onClick={handleToggleGlobalCaisseAmounts}
                title={amountsVisible ? 'إخفاء الأرقام' : 'إظهار الأرقام'}
                aria-label={amountsVisible ? 'إخفاء الأرقام' : 'إظهار الأرقام'}
                className={`min-h-[34px] sm:min-h-[32px] px-2.5 sm:px-3 py-1 rounded-xl border text-[11px] sm:text-xs font-black flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                  amountsVisible
                    ? 'bg-amber-50 dark:bg-amber-500/15 border-amber-300 dark:border-amber-500/40 text-amber-900 dark:text-amber-300'
                    : 'bg-zinc-900 dark:bg-amber-500 border-zinc-900 dark:border-amber-400 text-white dark:text-zinc-950 shadow-xs'
                }`}
              >
                {amountsVisible ? (
                  <EyeOff className="w-3.5 h-3.5" />
                ) : activeBarberId === 'hassan' && !hassanPinVerifiedInCaisse ? (
                  <Lock className="w-3.5 h-3.5" />
                ) : (
                  <Eye className="w-3.5 h-3.5" />
                )}
                <span>{amountsVisible ? 'إخفاء' : 'إظهار'}</span>
              </button>
            )}

            <div className="min-h-[34px] sm:min-h-[32px] flex items-center justify-center sm:justify-start gap-1.5 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl px-2 py-1">
              <Calendar className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
              <input
                type="date"
                value={selectedDate}
                min={sessionRole === 'barber' ? twoMonthsCutoffDate : undefined}
                onChange={(e) => {
                  const v = e.target.value;
                  if (!v) return;
                  const safeV =
                    sessionRole === 'barber' && v < twoMonthsCutoffDate
                      ? twoMonthsCutoffDate
                      : v;
                  setSelectedDate(safeV);
                  setSelectedMonth(safeV.slice(0, 7));
                  setSelectedYear(safeV.slice(0, 4));
                }}
                className="bg-transparent text-[11px] sm:text-xs font-mono font-bold text-zinc-900 dark:text-white outline-none max-w-full"
              />
            </div>

            {selectedDate !== businessTodayStr && (
              <button
                type="button"
                onClick={() => setSelectedDate(businessTodayStr)}
                className="col-span-2 sm:col-span-1 min-h-[32px] px-2.5 py-1 rounded-xl bg-amber-50 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-500/30 text-amber-800 dark:text-amber-200 text-xs font-bold flex items-center justify-center cursor-pointer"
              >
                {pickLang(lang, {
                  ar: 'الرجوع لليوم',
                  fr: 'Aujourd’hui',
                  amz: 'ⴰⵙⵙⴰ',
                  en: 'Back to Today',
                  es: 'Hoy',
                  zh: '回到今天',
                  pt: 'Voltar para Hoje',
                  de: 'Zurück zu Heute',
                  hi: 'आज पर लौटें',
                })}
              </button>
            )}
          </div>
        </div>

        {/* Master Admin & Caisse: Barber Selector (+ Master Commission Control) */}
        {(sessionRole === 'master' || sessionRole === 'caisse') && (
          <div className="pt-1.5 sm:pt-2 border-t border-zinc-100 dark:border-zinc-800 flex flex-col lg:flex-row lg:items-center justify-between gap-2">
            <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-1.5">
              {(sessionRole === 'master' ? allCaisseBarbers : activeCaisseBarbers).map((b) => {
                const bTone = getBarberIdentityTokens(b.id, b.arName);
                const isSelected = activeBarberId === b.id;
                const barberNumIdx = activeCaisseBarbers.findIndex((ab) => ab.id === b.id);
                const barberNumPrefix =
                  barberNumIdx >= 0 && barberNumIdx < 4 ? `${barberNumIdx + 1} • ` : '';
                return (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => setSelectedBarberId(b.id)}
                    className={`px-2 sm:px-2.5 py-1.5 sm:py-1 rounded-xl text-[11px] sm:text-xs font-black border flex items-center gap-1.5 min-w-0 transition-all cursor-pointer ${
                      isSelected
                        ? `${bTone.activeTabClass} shadow-xs`
                        : bTone.softButtonClass
                    }`}
                  >
                    <span className={`w-2 h-2 rounded-full shrink-0 ${isSelected ? 'bg-current' : bTone.dotClass}`} />
                    <span className="truncate">
                      {barberNumPrefix}
                      {b.arName}
                    </span>
                  </button>
                );
              })}
            </div>

            {sessionRole === 'master' && (
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <div className="flex items-center gap-1.5 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl px-2.5 py-1">
                  <Sliders className="w-3.5 h-3.5 text-zinc-400" />
                  <span className="text-zinc-600 dark:text-zinc-400 font-semibold">نسبة الحلاق %</span>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={commissionInput}
                    onChange={(e) => setCommissionInput(e.target.value)}
                    className="w-12 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 rounded-md px-1.5 py-0.5 text-center font-mono font-bold text-zinc-900 dark:text-white"
                  />
                  <button
                    type="button"
                    disabled={commissionBusy}
                    onClick={handleSaveCommission}
                    className="px-2.5 py-0.5 rounded-md bg-zinc-900 dark:bg-zinc-800 text-white font-bold text-[11px] cursor-pointer"
                  >
                    {commissionBusy ? '...' : 'حفظ'}
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => setCommissionPeriodPanelOpen((p) => !p)}
                  className={`px-2.5 py-1 rounded-xl border font-bold text-[11px] flex items-center gap-1 cursor-pointer ${
                    commissionPeriodPanelOpen || activePeriodOverrides.length > 0
                      ? 'bg-amber-50 dark:bg-amber-500/15 border-amber-300 dark:border-amber-500/40 text-amber-800 dark:text-amber-300'
                      : 'bg-zinc-50 dark:bg-zinc-950 border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300'
                  }`}
                >
                  <CalendarRange className="w-3.5 h-3.5" />
                  <span>نسبة لفترة / شهر ({activePeriodOverrides.length})</span>
                </button>
              </div>
            )}
          </div>
        )}

        {/* Master Only: Period & Month % Commission Overrides Drawer */}
        {sessionRole === 'master' && commissionPeriodPanelOpen && (
          <div className="pt-3 border-t border-zinc-100 dark:border-zinc-800 space-y-3 text-xs">
            <div className="font-black text-zinc-800 dark:text-zinc-200">
              تطبيق نسبة مئوية خاصة ({activeBarberMeta.arName}) لشهر أو فترة محددة (من - إلى):
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2 items-end">
              <div>
                <label className="block text-[11px] font-bold text-zinc-500 mb-1">النطاق:</label>
                <select
                  value={newPctScope}
                  onChange={(e) =>
                    setNewPctScope(e.target.value === 'month' ? 'month' : 'date_range')
                  }
                  className="w-full bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg px-2.5 py-1.5 font-bold text-zinc-900 dark:text-white"
                >
                  <option value="date_range">فترة تواريخ (من → إلى)</option>
                  <option value="month">شهر كامل (YYYY-MM)</option>
                </select>
              </div>
              {newPctScope === 'month' ? (
                <div className="lg:col-span-2">
                  <label className="block text-[11px] font-bold text-zinc-500 mb-1">الشهر:</label>
                  <input
                    type="month"
                    value={newPctMonth}
                    onChange={(e) => setNewPctMonth(e.target.value)}
                    className="w-full bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg px-2.5 py-1.5 font-mono text-zinc-900 dark:text-white"
                  />
                </div>
              ) : (
                <>
                  <div>
                    <label className="block text-[11px] font-bold text-zinc-500 mb-1">من تاريخ:</label>
                    <input
                      type="date"
                      value={newPctStartDate}
                      onChange={(e) => setNewPctStartDate(e.target.value)}
                      className="w-full bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg px-2.5 py-1.5 font-mono text-zinc-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-zinc-500 mb-1">إلى تاريخ:</label>
                    <input
                      type="date"
                      value={newPctEndDate}
                      onChange={(e) => setNewPctEndDate(e.target.value)}
                      className="w-full bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg px-2.5 py-1.5 font-mono text-zinc-900 dark:text-white"
                    />
                  </div>
                </>
              )}
              <div>
                <label className="block text-[11px] font-bold text-zinc-500 mb-1">النسبة %:</label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={newPctValue}
                  onChange={(e) => setNewPctValue(e.target.value)}
                  className="w-full bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg px-2.5 py-1.5 font-mono font-black text-zinc-900 dark:text-white"
                />
              </div>
              <button
                type="button"
                disabled={commissionBusy}
                onClick={handleAddPeriodCommissionOverride}
                className="min-h-[34px] px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-white font-black cursor-pointer"
              >
                إضافة النسبة ✓
              </button>
            </div>

            {activePeriodOverrides.length > 0 && (
              <div className="flex flex-wrap gap-2 pt-1">
                {activePeriodOverrides.map((ov) => (
                  <div
                    key={ov.id}
                    className="px-2.5 py-1 rounded-lg bg-amber-50 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-500/35 text-amber-900 dark:text-amber-200 flex items-center gap-2 font-mono text-[11px]"
                  >
                    <span className="font-bold">
                      {ov.scope === 'month' ? ov.month : `${ov.startDate} → ${ov.endDate || ov.startDate}`}
                    </span>
                    <span className="px-1.5 py-0.5 rounded bg-white/80 dark:bg-zinc-900 font-black">
                      {ov.commissionPercent}%
                    </span>
                    <button
                      type="button"
                      onClick={() => handleDeletePeriodCommissionOverride(ov.id)}
                      className="text-rose-600 dark:text-rose-400 font-bold hover:underline cursor-pointer"
                    >
                      حذف
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

      </div>

      {/* Req #1 & #2: "تصفية الحساب اليومي (جمع حساب اليوم)" + "تصفية الحساب الشهري" Side by Side ABOVE "غانحط في المجر" & "غانهز من المجر" */}
      {sessionRole === 'master' && (
        <div className="px-3 py-2 rounded-2xl bg-white dark:bg-zinc-900/90 border border-zinc-200 dark:border-zinc-800 flex flex-col xl:flex-row xl:items-center justify-between gap-2 shadow-xs">
          <div className="flex items-center gap-2 text-xs min-w-0">
            <div className="w-7 h-7 rounded-xl bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/35 text-emerald-700 dark:text-emerald-300 flex items-center justify-center shrink-0">
              <Lock className="w-3.5 h-3.5" />
            </div>
            <div className="min-w-0">
              <div className="font-black text-zinc-900 dark:text-white flex items-center gap-2 flex-wrap">
                <span>تصفية الحساب اليومي (جمع حساب اليوم) — {activeBarberMeta.arName}</span>
                {displayedDayIntakeStats.isIntakeClosed && (
                  <span className="px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/35 text-emerald-700 dark:text-emerald-300 text-[10px] font-black">
                    تمت التصفية ✓
                  </span>
                )}
              </div>
              <div className="text-[11px] font-mono text-zinc-500 dark:text-zinc-400 tabular-nums">
                في المجر ({isLiveOpenDailyView ? 'المفتوح' : formatDateDMY(selectedDate)}): {formatMAD(displayedDayIntakeStats.displayedDrawerCashMAD)} · حط: {formatMAD(displayedDayIntakeStats.displayedIncomeMAD)}{displayedDayIntakeStats.displayedOnlineBankMAD > 0 ? ` (داز للبنك: ${formatMAD(displayedDayIntakeStats.displayedOnlineBankMAD)})` : ''} · هز: {formatMAD(displayedDayIntakeStats.displayedExpensesMAD)} | الشهري المفتوح: {formatMAD(cycleBalance.barberNetOwedMAD)}{cycleBalance.onlineBankIncomeMAD > 0 ? ` (بنك: ${formatMAD(cycleBalance.onlineBankIncomeMAD)})` : ''}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-1.5 shrink-0">
            <button
              type="button"
              disabled={dailyIntakeCloseBusy}
              onClick={() => setDailySettleConfirmMode('single')}
              className={`min-h-[36px] px-3 py-1.5 rounded-xl font-black text-xs flex items-center justify-center gap-1.5 cursor-pointer border transition-colors ${
                displayedDayIntakeStats.isIntakeClosed
                  ? 'bg-emerald-600 hover:bg-emerald-500 border-emerald-600 text-white'
                  : 'bg-zinc-900 hover:bg-zinc-800 dark:bg-zinc-800 dark:hover:bg-zinc-700 border-zinc-900 dark:border-zinc-700 text-white'
              }`}
            >
              <Lock className="w-3.5 h-3.5 shrink-0" />
              <span>
                {dailyIntakeCloseBusy
                  ? 'جاري التصفية...'
                  : displayedDayIntakeStats.isIntakeClosed
                  ? 'إعادة تصفية الحساب اليومي ✓'
                  : 'تصفية الحساب اليومي'}
              </span>
            </button>

            <button
              type="button"
              disabled={dailyIntakeCloseBusy}
              onClick={() => setDailySettleConfirmMode('all')}
              title="تصفية وتصفير الحساب اليومي لجميع الحلاقين معاً"
              className="min-h-[36px] px-2.5 py-1.5 rounded-xl font-black text-xs flex items-center justify-center gap-1.5 cursor-pointer border border-emerald-300 dark:border-emerald-500/40 bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/35 dark:hover:bg-emerald-900/50 text-emerald-900 dark:text-emerald-200 transition-colors"
            >
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
              <span>تصفية اليوم للجميع</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setPayoutTargetMode('all_barbers');
                setPayoutScope('full_open');
                setPayoutConfirmOpen((p) => !p);
              }}
              className={`min-h-[36px] px-3 py-1.5 rounded-xl font-black text-xs flex items-center justify-center gap-1.5 cursor-pointer border transition-colors ${
                payoutConfirmOpen
                  ? 'bg-amber-600 hover:bg-amber-500 border-amber-600 text-white shadow-sm'
                  : 'bg-amber-500 hover:bg-amber-400 border-amber-500 text-zinc-950 shadow-xs'
              }`}
            >
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
              <span>
                تصفية الحساب الشهري (
                <span dir="ltr" className="font-mono inline-block">
                  {formatMAD(allBarbersPayoutPreview.totalBarberNetOwedMAD)}
                </span>
                )
              </span>
            </button>

            <button
              type="button"
              onClick={() => setAnnualSettleModalOpen(true)}
              className="min-h-[36px] px-3 py-1.5 rounded-xl font-black text-xs flex items-center justify-center gap-1.5 cursor-pointer border border-indigo-300 dark:border-indigo-500/40 bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950/35 dark:hover:bg-indigo-900/50 text-indigo-900 dark:text-indigo-200 transition-colors"
            >
              <BarChart3 className="w-3.5 h-3.5 shrink-0" />
              <span>
                تصفية الحساب السنوي (
                <span dir="ltr" className="font-mono inline-block">
                  {formatMAD(openAnnualPreview.totalShopIncomeMAD)}
                </span>
                )
              </span>
            </button>
          </div>
        </div>
      )}

      {/* Master Payout Settlement Confirmation Drawer (Opens Directly Below Top Bar) */}
      {sessionRole === 'master' && payoutConfirmOpen && (
        <div className="p-4 rounded-2xl bg-amber-50/80 dark:bg-amber-950/25 border border-amber-300 dark:border-amber-500/40 space-y-3 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-black text-amber-900 dark:text-amber-200">
                تصفية الحساب الشهري / الدورة:
              </span>
              <div className="flex items-center gap-1 p-0.5 rounded-lg bg-white dark:bg-zinc-900 border border-amber-200 dark:border-zinc-700">
                <button
                  type="button"
                  onClick={() => setPayoutTargetMode('single')}
                  className={`px-2.5 py-1 rounded-md font-black cursor-pointer ${
                    payoutTargetMode === 'single'
                      ? 'bg-emerald-600 text-white'
                      : 'text-zinc-700 dark:text-zinc-300'
                  }`}
                >
                  حلاق واحد ({activeBarberMeta.arName})
                </button>
                <button
                  type="button"
                  onClick={() => setPayoutTargetMode('all_barbers')}
                  className={`px-2.5 py-1 rounded-md font-black cursor-pointer ${
                    payoutTargetMode === 'all_barbers'
                      ? 'bg-emerald-600 text-white'
                      : 'text-zinc-700 dark:text-zinc-300'
                  }`}
                >
                  جميع الحلاقين معاً ({allBarbersPayoutPreview.barbersWithOpenEntries.length})
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: 'full_open', label: 'كل الحساب المفتوح' },
                  { id: 'month', label: 'تصفية شهر كامل' },
                  { id: 'custom_range', label: 'فترة مخصصة (من → إلى)' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setPayoutScope(opt.id)}
                  className={`px-2.5 py-1 rounded-lg border font-bold cursor-pointer ${
                    payoutScope === opt.id
                      ? 'bg-zinc-900 dark:bg-amber-500 text-white dark:text-zinc-950 border-zinc-900 dark:border-amber-400'
                      : 'bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 border-amber-200 dark:border-zinc-700'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {payoutScope === 'month' && (
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-bold text-zinc-700 dark:text-zinc-300">اختر الشهر:</span>
              <input
                type="month"
                value={payoutMonth}
                onChange={(e) => e.target.value && setPayoutMonth(e.target.value)}
                className="bg-white dark:bg-zinc-950 border border-amber-200 dark:border-zinc-700 rounded-lg px-2.5 py-1 font-mono font-bold text-zinc-900 dark:text-white"
              />
            </div>
          )}

          {payoutScope === 'custom_range' && (
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-bold text-zinc-700 dark:text-zinc-300">من:</span>
              <input
                type="date"
                value={payoutStartDate}
                onChange={(e) => setPayoutStartDate(e.target.value)}
                className="bg-white dark:bg-zinc-950 border border-amber-200 dark:border-zinc-700 rounded-lg px-2.5 py-1 font-mono text-zinc-900 dark:text-white"
              />
              <span className="font-bold text-zinc-700 dark:text-zinc-300">إلى:</span>
              <input
                type="date"
                value={payoutEndDate}
                onChange={(e) => setPayoutEndDate(e.target.value)}
                className="bg-white dark:bg-zinc-950 border border-amber-200 dark:border-zinc-700 rounded-lg px-2.5 py-1 font-mono text-zinc-900 dark:text-white"
              />
            </div>
          )}

          {payoutTargetMode === 'all_barbers' ? (
            <div className="space-y-2">
              <div className="p-2.5 rounded-xl bg-white dark:bg-zinc-900 border border-amber-200 dark:border-zinc-800 space-y-2">
                <div className="font-black text-zinc-900 dark:text-white flex flex-wrap items-center justify-between gap-2">
                  <span>ملخص تصفية جميع الحلاقين معاً ({allBarbersPayoutPreview.barbersWithOpenEntries.length} حساب نشط):</span>
                  <span className="font-mono text-emerald-700 dark:text-emerald-400">
                    صافي المستحقات: {formatMAD(allBarbersPayoutPreview.totalBarberNetOwedMAD)}
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-1.5">
                  {allBarbersPayoutPreview.items.map(({ barber, preview }) => {
                    const bTone = getBarberIdentityTokens(barber.id, barber.arName);
                    const count = preview.cycleBalance.openCycleEntries.length;
                    const isIncluded =
                      count > 0 ||
                      preview.cycleBalance.carryForwardMAD !== 0 ||
                      preview.cycleBalance.barberNetOwedMAD !== 0;
                    return (
                      <div
                        key={barber.id}
                        className={`px-2.5 py-1.5 rounded-lg border text-[11px] flex items-center justify-between gap-2 ${
                          isIncluded
                            ? `${bTone.cardSurfaceClass} ${bTone.borderLeftClass}`
                            : 'bg-zinc-50 dark:bg-zinc-950 border-zinc-200 dark:border-zinc-800 opacity-60'
                        }`}
                      >
                        <div className="min-w-0">
                          <span className="font-bold text-zinc-900 dark:text-white truncate flex items-center gap-1.5">
                            <span className={`w-2 h-2 rounded-full shrink-0 ${bTone.dotClass}`} />
                            <span className="truncate">{barber.arName} ({count})</span>
                          </span>
                          {preview.cycleBalance.onlineBankIncomeMAD > 0 && (
                            <span className="block text-[10px] font-mono text-sky-700 dark:text-sky-300 font-bold mt-0.5">
                              داز للبنك: {formatMAD(preview.cycleBalance.onlineBankIncomeMAD)}
                            </span>
                          )}
                        </div>
                        <span
                          dir="ltr"
                          className={`font-mono font-black shrink-0 ${
                            preview.cycleBalance.barberNetOwedMAD < 0
                              ? 'text-rose-700 dark:text-rose-400'
                              : 'text-zinc-800 dark:text-zinc-200'
                          }`}
                        >
                          {formatMAD(preview.cycleBalance.barberNetOwedMAD)}
                        </span>
                      </div>
                    );
                  })}
                </div>
                <p className="text-[11px] text-zinc-600 dark:text-zinc-400">
                  مجموع المداخيل: <strong className="font-mono">{formatMAD(allBarbersPayoutPreview.totalIncomeMAD)}</strong>
                  {allBarbersPayoutPreview.totalOnlineBankMAD > 0 && (
                    <>
                      {' '}
                      (<span className="text-emerald-700 dark:text-emerald-400 font-bold">كاش: <strong className="font-mono">{formatMAD(allBarbersPayoutPreview.totalCashMAD)}</strong></span> ·{' '}
                      <span className="text-sky-700 dark:text-sky-300 font-bold">داز للبنك: <strong className="font-mono">{formatMAD(allBarbersPayoutPreview.totalOnlineBankMAD)}</strong></span>)
                    </>
                  )}{' '}
                  · حصة المحل: <strong className="font-mono">{formatMAD(allBarbersPayoutPreview.totalShopShareMAD)}</strong> ·
                  <span className="font-mono"> {allBarbersPayoutPreview.totalEntryCount} عملية</span>. (السجل التاريخي والإحصائيات السنوية لن تُحذف أبداً).
                </p>
              </div>
            </div>
          ) : (
            <p className="text-zinc-700 dark:text-zinc-300">
              الصافي المستحق للحلاق:{' '}
              <strong dir="ltr" className="font-mono inline-block">
                {formatMAD(payoutPreview.cycleBalance.barberNetOwedMAD)}
              </strong>{' '}
              · مجموع المداخيل:{' '}
              <strong className="font-mono">{formatMAD(payoutPreview.cycleBalance.incomeMAD)}</strong>
              {payoutPreview.cycleBalance.onlineBankIncomeMAD > 0 && (
                <>
                  {' '}
                  (<span className="text-emerald-700 dark:text-emerald-400 font-bold">كاش: <strong className="font-mono">{formatMAD(payoutPreview.cycleBalance.cashIncomeMAD)}</strong></span> ·{' '}
                  <span className="text-sky-700 dark:text-sky-300 font-bold">داز للبنك: <strong className="font-mono">{formatMAD(payoutPreview.cycleBalance.onlineBankIncomeMAD)}</strong></span>)
                </>
              )}{' '}
              · حصة المحل:{' '}
              <strong className="font-mono">{formatMAD(payoutPreview.cycleBalance.shopShareMAD)}</strong> ·{' '}
              <span className="font-mono">{payoutPreview.cycleBalance.openCycleEntries.length} عملية</span>.
              (السجل التاريخي والإحصائيات السنوية لن تُحذف أبداً).
            </p>
          )}
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={payoutNote}
              onChange={(e) => setPayoutNote(e.target.value)}
              placeholder="ملاحظة التصفية (اختيارية)..."
              className="flex-1 bg-white dark:bg-zinc-950 border border-amber-200 dark:border-zinc-700 rounded-xl px-3 py-2 text-xs text-zinc-900 dark:text-white"
            />
            <button
              type="button"
              disabled={
                payoutBusy ||
                (payoutTargetMode === 'all_barbers' &&
                  allBarbersPayoutPreview.barbersWithOpenEntries.length === 0 &&
                  openMonthlyPreview.openEntries.length === 0)
              }
              onClick={() => void handleConfirmPayout()}
              className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs cursor-pointer disabled:opacity-60"
            >
              {payoutBusy
                ? '...'
                : payoutTargetMode === 'all_barbers'
                ? payoutScope === 'full_open'
                  ? 'تصفية الحساب الشهري وإصدار التقرير الشهري ✓'
                  : 'تأكيد تصفية جميع الحلاقين معاً ✓'
                : payoutScope === 'full_open'
                ? 'تصفية حساب هذا الحلاق ✓'
                : 'تأكيد تصفية الفترة المختارة ✓'}
            </button>
            <button
              type="button"
              onClick={() => setPayoutConfirmOpen(false)}
              className="px-3 py-2 rounded-xl bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300 font-bold text-xs cursor-pointer"
            >
              إلغاء
            </button>
          </div>
        </div>
      )}

      {/* Quick Darija Action Buttons Directly Above Countdown Banner & Account Cards */}
      <div className={`grid gap-1.5 sm:gap-2 ${activeBarberId === 'hassan' ? 'grid-cols-3' : 'grid-cols-2'}`}>
        <button
          type="button"
          onClick={() => openQuickIncomeForm(false)}
          className={`min-h-[38px] sm:min-h-[40px] px-1.5 sm:px-3 py-1.5 sm:py-2 rounded-xl font-black text-[11px] sm:text-sm flex items-center justify-center gap-1 sm:gap-1.5 border transition-all cursor-pointer shadow-xs whitespace-nowrap ${
            openForm === 'income'
              ? 'bg-emerald-600 text-white border-emerald-600 shadow-md'
              : 'bg-white dark:bg-zinc-900 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/35 hover:bg-emerald-50 dark:hover:bg-emerald-950/30'
          }`}
        >
          <PlusCircle className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
          <span>غانحط في المجر</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setDuplicateWarning(null);
            setOpenForm('expense');
          }}
          className={`min-h-[38px] sm:min-h-[40px] px-1.5 sm:px-3 py-1.5 sm:py-2 rounded-xl font-black text-[11px] sm:text-sm flex items-center justify-center gap-1 sm:gap-1.5 border transition-all cursor-pointer shadow-xs whitespace-nowrap ${
            openForm === 'expense'
              ? 'bg-rose-600 text-white border-rose-600 shadow-md'
              : 'bg-white dark:bg-zinc-900 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-500/35 hover:bg-rose-50 dark:hover:bg-rose-950/30'
          }`}
        >
          <MinusCircle className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
          <span>غانهز من المجر</span>
        </button>

        {activeBarberId === 'hassan' && (
          <button
            type="button"
            onClick={() => openFloatModal('add')}
            className={`min-h-[38px] sm:min-h-[40px] px-1.5 sm:px-3 py-1.5 sm:py-2 rounded-xl font-black text-[11px] sm:text-sm flex items-center justify-center gap-1 sm:gap-1.5 border transition-all cursor-pointer shadow-xs whitespace-nowrap ${
              openForm === 'float'
                ? 'bg-amber-600 text-white border-amber-600 shadow-md'
                : 'bg-white dark:bg-zinc-900 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-500/35 hover:bg-amber-50 dark:hover:bg-amber-950/30'
            }`}
          >
            <Coins className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
            <span>الصرف</span>
          </button>
        )}
      </div>

      {/* 1-Minute Post-Entry Auto-Return / Barber Auto-Exit Countdown Banner (Positioned below action buttons, above cards) */}
      {autoTimerSecondsLeft !== null && (
        <div
          role="status"
          className="p-3 sm:p-3.5 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-500/45 flex flex-wrap items-center justify-between gap-2.5 text-xs shadow-xs"
        >
          <div className="flex items-center gap-2.5 text-amber-950 dark:text-amber-100">
            <span className="w-8 h-8 rounded-xl bg-amber-500 text-white font-mono font-black flex items-center justify-center shrink-0 tabular-nums">
              {autoTimerSecondsLeft}
            </span>
            <div className="space-y-0.5">
              <div className="font-black flex items-center gap-1.5">
                <Timer className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                <span>
                  {sessionRole === 'barber'
                    ? `سيتم إغلاق جلستك والرجوع تلقائياً خلال ${autoTimerSecondsLeft} ثانية`
                    : `سيتم الرجوع إلى قائمة الحلاقين تلقائياً خلال ${autoTimerSecondsLeft} ثانية`}
                </span>
              </div>
              <p className="text-[11px] text-amber-800/80 dark:text-amber-300/80">
                لحماية الخصوصية بعد تقييد العملية. اضغط "البقاء هنا" لإلغاء المؤقت.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setAutoTimerSecondsLeft(null)}
            className="min-h-[36px] px-3.5 py-1.5 rounded-xl bg-zinc-900 dark:bg-amber-500 text-white dark:text-zinc-950 font-black text-xs cursor-pointer shrink-0"
          >
            البقاء هنا (إلغاء المؤقت)
          </button>
        </div>
      )}

      {/* Overdrawn / Negative Drawer or Balance Alert (All Barber Accounts, Hassan, & Caisse) */}
      {isAccountOverdrawn && (
        <div
          role="alert"
          className="p-3.5 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-300 dark:border-rose-500/50 text-rose-800 dark:text-rose-200 text-xs flex flex-wrap items-center justify-between gap-2.5 shadow-2xs"
        >
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
            <div className="space-y-0.5">
              <div className="font-black">
                تنبيه: السحوبات والمصاريف تجاوزت المستحقات المتاحة في الصندوق
              </div>
              <p className="text-[11px] leading-relaxed">
                {sessionRole === 'caisse' ? (
                  <>
                    صافي الحساب اليومي المفتوح:{' '}
                    <strong dir="ltr" className="font-mono inline-block">
                      {formatMAD(displayedDayIntakeStats.displayedDrawerCashMAD, 'kpi_net')}
                    </strong>
                  </>
                ) : (
                  <>
                    الرصيد الحالي:{' '}
                    <strong dir="ltr" className="font-mono inline-block">
                      {formatMAD(
                        cycleBalance.barberNetOwedMAD < 0
                          ? cycleBalance.barberNetOwedMAD
                          : cycleBalance.drawerCashMAD < 0
                          ? cycleBalance.drawerCashMAD
                          : displayedDayIntakeStats.displayedDrawerCashMAD,
                        'kpi_net'
                      )}
                    </strong>
                  </>
                )}
                . سيبقى هذا الفارق السالب مسجلاً حتى تغطيته أو تصفيته من الإدارة.
              </p>
            </div>
          </div>

          {sessionRole === 'master' && cycleBalance.barberNetOwedMAD < 0 && (
            <button
              type="button"
              onClick={() => openBalanceAdjustModal('zero_negative')}
              className="px-3 py-1.5 rounded-xl bg-rose-700 hover:bg-rose-600 text-white font-black text-[11px] flex items-center gap-1.5 shrink-0 cursor-pointer transition-colors"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>تصفية / تعديل الرصيد السالب (معزول)</span>
            </button>
          )}
        </div>
      )}

      {/* Req #3 (Swapped Up): Monthly/Cumulative Balance & Recent Days Summary Block */}
      {sessionRole !== 'caisse' && activeBarberId && (() => {
        const adjVal = Math.round(cycleBalance.barberAdjustmentMAD || 0);
        const isSettledZero =
          cycleBalance.barberNetOwedMAD === 0 &&
          ((cycleBalance.openCycleEntries.length === 0 && cycleBalance.carryForwardMAD === 0) ||
            adjVal !== 0);
        const showFullMonthlyDetails =
          sessionRole === 'master' || barberMonthlyDetailsExpanded;

        return (
        <div className={`p-2.5 sm:p-3 rounded-2xl border space-y-1.5 sm:space-y-2 text-xs shadow-xs ${activeTone.cardSurfaceClass} ${activeTone.topAccentClass} ${activeTone.borderLeftClass}`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="font-black text-zinc-900 dark:text-white flex items-center gap-1.5 sm:gap-2 flex-wrap">
              <Calendar className="w-4 h-4 text-zinc-700 dark:text-zinc-300" />
              <span>
                {isViewingOwnAccount
                  ? 'الحساب الشهري وملخص الأيام الأخيرة'
                  : `الحساب الشهري وملخص الأيام الأخيرة (${activeBarberMeta.arName})`}
              </span>
              {sessionRole === 'master' && (
                <span className={`px-2 py-0.5 rounded-md text-[10px] font-black border ${activeTone.badgeClass}`}>
                  {activeBarberMeta.arName}
                </span>
              )}
            </h4>
            <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
              <button
                type="button"
                onClick={() => openDrillModal('net_balance')}
                title="اضغط لعرض التفاصيل"
                className={`px-2.5 py-1 rounded-lg border font-mono font-black text-[11px] tabular-nums inline-flex items-center gap-1.5 cursor-pointer hover:brightness-95 active:scale-[0.99] transition-all ${
                  isSettledZero
                    ? 'bg-emerald-50 dark:bg-emerald-500/15 border-emerald-200 dark:border-emerald-500/35 text-emerald-700 dark:text-emerald-300'
                    : cycleBalance.barberNetOwedMAD < 0
                    ? 'bg-rose-50 dark:bg-rose-950/35 border-rose-200 dark:border-rose-500/40 text-rose-700 dark:text-rose-300'
                    : 'bg-amber-50 dark:bg-amber-500/15 border-amber-200 dark:border-amber-500/35 text-amber-900 dark:text-amber-200'
                }`}
              >
                <span>
                  {isSettledZero
                    ? `الرصيد المفتوح: ${formatMAD(0, 'kpi_net')} (تمت التصفية ✓)`
                    : isViewingOwnAccount
                    ? `رصيدي المفتوح المستحق: ${formatMAD(cycleBalance.barberNetOwedMAD, 'kpi_net')}`
                    : `المستحق المفتوح لـ ${activeBarberMeta.arName}: ${formatMAD(cycleBalance.barberNetOwedMAD, 'kpi_net')}`}
                </span>
              </button>
              {cycleBalance.lastSettledDate && (
                <span className="text-[10px] font-mono text-zinc-500 dark:text-zinc-400">
                  آخر تصفية شهرية: {cycleBalance.lastSettledDate}
                </span>
              )}
              {sessionRole === 'master' && (
                <button
                  type="button"
                  onClick={() => setAccountantTab('settlements')}
                  className="px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-700/50 font-bold text-[11px] flex items-center gap-1 cursor-pointer transition-colors"
                  title="عرض جميع التصفيات المسجلة كدفعات معزولة"
                >
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                  <span>سجل التصفيات ({isolatedSettlements.length})</span>
                </button>
              )}
              {sessionRole === 'barber' && (
                <button
                  type="button"
                  onClick={() => setBarberMonthlyDetailsExpanded((prev) => !prev)}
                  className="px-2.5 py-1 rounded-lg bg-zinc-100 dark:bg-zinc-800 hover:bg-amber-500/15 border border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-200 font-bold text-[11px] cursor-pointer transition-colors"
                >
                  {barberMonthlyDetailsExpanded
                    ? 'إخفاء تفاصيل الشهر والأيام ▲'
                    : `تفاصيل الشهر والأيام (${dailyInOutHistory.length}) ▼`}
                </button>
              )}
              {sessionRole === 'master' && (
                <button
                  type="button"
                  onClick={() => openBalanceAdjustModal()}
                  className="px-2.5 py-1 rounded-lg bg-zinc-100 dark:bg-zinc-800 hover:bg-amber-500 hover:text-white border border-zinc-200 dark:border-zinc-700 text-zinc-800 dark:text-zinc-200 font-bold text-[11px] flex items-center gap-1 cursor-pointer transition-colors"
                  title="تعديل أو مسح الرصيد السالب لهذا الحلاق فقط دون المساس بباقي الحسابات"
                >
                  <Edit3 className="w-3 h-3" />
                  <span>تعديل الرصيد (معزول)</span>
                </button>
              )}
            </div>
          </div>

          {/* Open Monthly/Cycle Breakdown Strip (Remains intact across daily closes; resets only on "تصفية الحساب الشهري") */}
          {showFullMonthlyDetails && (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 sm:gap-2">
                <div className="px-2 py-1 sm:px-2.5 sm:py-1.5 rounded-xl bg-zinc-50 dark:bg-zinc-950/70 border border-zinc-200 dark:border-zinc-800">
                  <span className="text-[10px] text-zinc-500 dark:text-zinc-400 block">مداخيل الدورة المفتوحة</span>
                  <span dir="ltr" className="font-mono font-black text-emerald-700 dark:text-emerald-400 tabular-nums block">
                    {formatMAD(cycleBalance.incomeMAD, 'kpi_net')}
                  </span>
                  {cycleBalance.onlineBankIncomeMAD > 0 && (
                    <span className="text-[9.5px] font-mono text-sky-700 dark:text-sky-300 font-bold block mt-0.5">
                      كاش: {formatMAD(cycleBalance.cashIncomeMAD, 'kpi_net')} · داز للبنك: {formatMAD(cycleBalance.onlineBankIncomeMAD, 'kpi_net')}
                    </span>
                  )}
                </div>
                <div className="px-2 py-1 sm:px-2.5 sm:py-1.5 rounded-xl bg-zinc-50 dark:bg-zinc-950/70 border border-zinc-200 dark:border-zinc-800">
                  <span className="text-[10px] text-zinc-500 dark:text-zinc-400 block">سحوبات الدورة المفتوحة</span>
                  <span dir="ltr" className="font-mono font-black text-rose-600 dark:text-rose-400 tabular-nums">
                    {formatMAD(cycleBalance.expensesMAD, 'kpi_net')}
                  </span>
                </div>
                <div className="px-2 py-1 sm:px-2.5 sm:py-1.5 rounded-xl bg-zinc-50 dark:bg-zinc-950/70 border border-zinc-200 dark:border-zinc-800">
                  <span className="text-[10px] text-zinc-500 dark:text-zinc-400 block">
                    حصة الحلاق ({cycleBalance.commissionPercent}%)
                  </span>
                  <span dir="ltr" className="font-mono font-black text-amber-700 dark:text-amber-300 tabular-nums">
                    {formatMAD(cycleBalance.barberGrossShareMAD, 'kpi_net')}
                  </span>
                </div>
                <div className="px-2 py-1 sm:px-2.5 sm:py-1.5 rounded-xl bg-zinc-50 dark:bg-zinc-950/70 border border-zinc-200 dark:border-zinc-800">
                  <span className="text-[10px] text-zinc-500 dark:text-zinc-400 block">
                    {sessionRole === 'master' ? 'حصة المحل بالدورة' : 'صافي الرصيد التراكمي'}
                  </span>
                  <span dir="ltr" className="font-mono font-black text-zinc-900 dark:text-white tabular-nums">
                    {formatMAD(
                      sessionRole === 'master' ? cycleBalance.shopShareMAD : cycleBalance.barberNetOwedMAD,
                      'kpi_net'
                    )}
                  </span>
                </div>
              </div>

              {allDailyInOutHistory.length > 0 && (
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-1.5 text-[10px] text-zinc-500 dark:text-zinc-400">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-bold">سجل الأيام (اضغط على أي يوم لعرض تفاصيل حط وهز)</span>
                      <button
                        type="button"
                        onClick={() => setShowAllDaysInStrip((p) => !p)}
                        className="px-2 py-0.5 rounded-md bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 font-bold hover:bg-zinc-200 dark:hover:bg-zinc-700 cursor-pointer text-[9.5px] transition-colors"
                      >
                        {showAllDaysInStrip ? 'عرض الأحدث (12)' : `عرض جميع الأيام (${allDailyInOutHistory.length})`}
                      </button>
                    </div>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <input
                        type="text"
                        value={dayStripSearch}
                        onChange={(e) => setDayStripSearch(e.target.value)}
                        placeholder="بحث في الأيام (مثال 2026-12 أو 2009)..."
                        className="px-2 py-0.5 rounded-md bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 text-[10px] text-zinc-800 dark:text-zinc-200 w-44"
                      />
                      {dayStripSearch && (
                        <button
                          type="button"
                          onClick={() => setDayStripSearch('')}
                          className="text-zinc-400 hover:text-zinc-600 text-[10px] px-1 font-bold cursor-pointer"
                        >
                          ✕
                        </button>
                      )}
                      {sessionRole === 'master' && (
                        <span className="font-bold text-amber-700 dark:text-amber-300 hidden sm:inline">
                          صلاحية المشرف: تعديل / إضافة / حذف حتى في الأيام المغلقة
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="flex sm:grid overflow-x-auto sm:overflow-visible gap-1.5 sm:gap-2 pb-1 sm:pb-0 sm:grid-cols-3 lg:grid-cols-6 snap-x sm:snap-none">
                    {dailyInOutHistory.map((row) => (
                      <button
                        key={row.date}
                        type="button"
                        onClick={() => openDayDetailModal(activeBarberId, row.date)}
                        className={`min-w-[126px] sm:min-w-0 shrink-0 sm:shrink snap-start p-2 rounded-xl border text-start transition-all cursor-pointer space-y-0.5 hover:shadow-sm ${
                          dayDetailTarget?.date === row.date && dayDetailTarget?.barberId === activeBarberId
                            ? 'bg-amber-50 dark:bg-amber-500/15 border-amber-400 dark:border-amber-400'
                            : row.date === selectedDate
                            ? 'bg-amber-50/80 dark:bg-amber-500/10 border-amber-300 dark:border-amber-500/40'
                            : 'bg-zinc-50 dark:bg-zinc-950/70 border-zinc-200 dark:border-zinc-800 hover:border-amber-300 dark:hover:border-amber-500/40'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="font-mono font-bold text-[11px] text-zinc-900 dark:text-white">
                            {formatDateDMY(row.date)}
                          </span>
                          <div className="flex items-center gap-0.5 shrink-0">
                            {row.hasClockSkew && (
                              <span
                                title={row.rawDates?.join(', ') || 'تاريخ جهاز مختلف'}
                                className="px-1 py-0.5 rounded bg-orange-100 dark:bg-orange-500/20 text-orange-800 dark:text-orange-300 text-[8px] font-black"
                              >
                                ⚠️
                              </span>
                            )}
                            {row.isIntakeClosed ? (
                              <span className="px-1.5 py-0.5 rounded bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-[9px] font-black">
                                مغلق
                              </span>
                            ) : (
                              <span className="px-1.5 py-0.5 rounded bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300 text-[9px] font-black">
                                مفتوح
                              </span>
                            )}
                          </div>
                        </div>
                        <div className="text-[11px] font-mono tabular-nums text-emerald-700 dark:text-emerald-400 font-bold">
                          حط: {formatMAD(row.incomeMAD, 'kpi_income')}
                        </div>
                        <div className="text-[11px] font-mono tabular-nums text-rose-600 dark:text-rose-400 font-bold">
                          هز: {formatMAD(row.expensesMAD, 'kpi_expenses')}
                        </div>
                        <div className="text-[9px] font-bold text-zinc-400 dark:text-zinc-500 flex items-center justify-between pt-0.5">
                          <span>{row.entryCount} عملية</span>
                          <span className="text-amber-700 dark:text-amber-300">تفاصيل ←</span>
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
        );
      })()}

      {/* Unified Multi-Day Settlement Window Banner (No Fragmented Payout Math) */}
      {isLiveOpenDailyView && activeBarberOpenDailyStats.isMultiDayWindow && (
        <div
          dir="rtl"
          className="px-3 py-2 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-500/35 text-[11px] text-amber-900 dark:text-amber-200 flex flex-wrap items-center justify-between gap-2"
        >
          <div className="flex items-center gap-1.5 font-black">
            <span>
              فترة مفتوحة موحّدة: {activeBarberOpenDailyStats.includedDates.length} أيام (رصيد واحد حتى تصفية الحساب)
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-1 font-mono text-[10px]">
            {activeBarberOpenDailyStats.includedDates.map((d) => (
              <span
                key={d}
                className="px-1.5 py-0.5 rounded bg-white dark:bg-zinc-900 border border-amber-200/80 dark:border-amber-500/30 text-amber-800 dark:text-amber-300 font-bold"
              >
                {formatDateDMY(d)}
              </span>
            ))}
            {activeBarberOpenDailyStats.hasClockSkew && (
              <span className="px-1.5 py-0.5 rounded bg-orange-100 dark:bg-orange-500/20 text-orange-800 dark:text-orange-300 font-bold">
                توقيت السيرفر مُعتمد
              </span>
            )}
          </div>
        </div>
      )}

      {/* Interactive Darija KPI Cards + Quick '+' Actions Inside Each Card */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-1.5 sm:gap-2.5 items-stretch">
        {/* 1. شحال حط (الدورة اليومية المفتوحة / التاريخ المحدد) */}
        <div
          role="button"
          tabIndex={0}
          onClick={() => openDrillModal('income_day')}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              openDrillModal('income_day');
            }
          }}
          className={`p-2.5 sm:p-3.5 rounded-xl sm:rounded-2xl border hover:border-emerald-500 hover:shadow-md active:scale-[0.99] transition-all text-start shadow-xs flex flex-col justify-between gap-1 cursor-pointer group ${activeTone.cardSurfaceClass} ${activeTone.topAccentClass} ${activeTone.borderLeftClass}`}
        >
          <div className="flex items-start justify-between gap-1">
            <span className="text-[10.5px] sm:text-[11px] font-bold text-zinc-700 dark:text-zinc-300 leading-tight block">
              {isLiveOpenDailyView
                ? isViewingOwnAccount
                  ? 'شحال حطيت (الدورة اليومية)'
                  : `شحال حط ${activeBarberMeta.arName} (الدورة اليومية)`
                : isViewingOwnAccount
                ? `شحال حطيت (${formatDateDMY(selectedDate)})`
                : `شحال حط ${activeBarberMeta.arName} (${formatDateDMY(selectedDate)})`}
            </span>
            <span className="flex items-center gap-0.5 sm:gap-1 shrink-0">
              {displayedDayIntakeStats.isIntakeClosed && (
                <span className="px-1 sm:px-1.5 py-0.5 rounded bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-[8.5px] sm:text-[9px] font-black">
                  مصفّى ✓
                </span>
              )}
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  openQuickIncomeForm(false);
                }}
                title="إضافة سريعة (غانحط في المجر)"
                aria-label="إضافة سريعة في المجر"
                className="w-5 h-5 sm:w-6 sm:h-6 rounded-md sm:rounded-lg bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/35 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-600 hover:text-white flex items-center justify-center cursor-pointer transition-colors"
              >
                <Plus className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
              </button>
              {renderBoxEyeButton('kpi_income', true)}
            </span>
          </div>
          <div className="text-base sm:text-2xl font-black font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
            {maskNum(displayedDayIntakeStats.displayedIncomeMAD, 'kpi_income')}{' '}
            <span className="text-[10.5px] sm:text-xs font-bold">MAD</span>
          </div>
          <span className="text-[9.5px] sm:text-[10px] text-zinc-600 dark:text-zinc-400 block font-mono tabular-nums leading-snug">
            {displayedDayIntakeStats.hasAnyDailyClose
              ? `بعد آخر تصفية (${formatDateDMY(displayedDayIntakeStats.lastDailyCloseDate)}) · ${displayedDayIntakeStats.postCloseEntryCount} عملية مفتوحة`
              : `${displayedDayIntakeStats.postCloseEntryCount} عملية مفتوحة · اضغط للتفاصيل`}
          </span>
        </div>

        {/* 2. شحال هز (الدورة اليومية المفتوحة -> يتصفر إلى 0 بعد التصفية اليومية، مع بقاء التراكمي الشهري محفوظاً) */}
        <div
          role="button"
          tabIndex={0}
          onClick={() => openDrillModal('expenses')}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              openDrillModal('expenses');
            }
          }}
          className={`p-2.5 sm:p-3.5 rounded-xl sm:rounded-2xl border hover:border-rose-500 hover:shadow-md active:scale-[0.99] transition-all text-start shadow-xs flex flex-col justify-between gap-1 cursor-pointer group ${activeTone.cardSurfaceClass} ${activeTone.topAccentClass} ${activeTone.borderLeftClass}`}
        >
          <div className="flex items-start justify-between gap-1">
            <span className="text-[10.5px] sm:text-[11px] font-bold text-zinc-700 dark:text-zinc-300 leading-tight block">
              {isLiveOpenDailyView
                ? sessionRole === 'caisse'
                  ? `شحال هز ${activeBarberMeta.arName} (الدورة اليومية)`
                  : isViewingOwnAccount
                  ? 'شحال هزيت (الدورة اليومية)'
                  : `شحال هز ${activeBarberMeta.arName} (الدورة اليومية)`
                : sessionRole === 'caisse'
                ? `شحال هز ${activeBarberMeta.arName} (${formatDateDMY(selectedDate)})`
                : isViewingOwnAccount
                ? `شحال هزيت (${formatDateDMY(selectedDate)})`
                : `شحال هز ${activeBarberMeta.arName} (${formatDateDMY(selectedDate)})`}
            </span>
            <span className="flex items-center gap-0.5 sm:gap-1 shrink-0">
              {displayedDayIntakeStats.isIntakeClosed && (
                <span className="px-1 sm:px-1.5 py-0.5 rounded bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-[8.5px] sm:text-[9px] font-black">
                  مصفّى ✓
                </span>
              )}
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setDuplicateWarning(null);
                  setOpenForm('expense');
                }}
                title="تسجيل سحب / مصروف سريع"
                aria-label="تسجيل سحب سريع"
                className="w-5 h-5 sm:w-6 sm:h-6 rounded-md sm:rounded-lg bg-rose-50 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-500/35 text-rose-700 dark:text-rose-300 hover:bg-rose-600 hover:text-white flex items-center justify-center cursor-pointer transition-colors"
              >
                <Plus className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
              </button>
              {renderBoxEyeButton('kpi_expenses', true)}
            </span>
          </div>
          <div className="text-base sm:text-2xl font-black font-mono tabular-nums text-rose-700 dark:text-rose-400">
            {maskNum(displayedDayIntakeStats.displayedExpensesMAD, 'kpi_expenses')}{' '}
            <span className="text-[10.5px] sm:text-xs font-bold">MAD</span>
          </div>
          <span className="text-[9.5px] sm:text-[10px] text-zinc-400 dark:text-zinc-500 block font-mono tabular-nums leading-snug">
            {sessionRole === 'caisse'
              ? 'سحوبات الدورة اليومية المفتوحة · اضغط للتفاصيل'
              : displayedDayIntakeStats.hasAnyDailyClose
              ? `تمت التصفية (${formatDateDMY(displayedDayIntakeStats.lastDailyCloseDate)}) · الشهري: ${formatMAD(cycleBalance.expensesMAD, 'kpi_expenses')}`
              : `التراكمي الشهري المفتوح: ${formatMAD(cycleBalance.expensesMAD, 'kpi_expenses')}`}
          </span>
        </div>

        {/* 3. في لاكيس الصالون: "المجر كامل" لحسن فقط ((المداخيل + الصرف) - مصاريف حسن فقط)، و"شحال بقى ليه في الحساب كامل" لباقي الحلاقين | للمشرف والحلاق: الصافي التراكمي */}
        {sessionRole === 'caisse' ? (
          activeBarberId === 'hassan' || activeBarberMeta.isOwner ? (
            <div
              role="button"
              tabIndex={0}
              onClick={() => openDrillModal('net_balance')}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  openDrillModal('net_balance');
                }
              }}
              className={`p-2.5 sm:p-3.5 rounded-xl sm:rounded-2xl border shadow-xs hover:shadow-md hover:border-emerald-500 active:scale-[0.99] transition-all text-start flex flex-col justify-between gap-1 cursor-pointer group ${
                displayedDayIntakeStats.displayedDrawerCashMAD < 0
                  ? `bg-rose-50 dark:bg-[#2B141A] border-rose-400 dark:border-rose-500/60 ${activeTone.topAccentClass} ${activeTone.borderLeftClass}`
                  : `${activeTone.softSurfaceClass} ${activeTone.topAccentClass} ${activeTone.borderLeftClass}`
              }`}
            >
              <div className="flex items-start justify-between gap-1">
                <span className="text-[10.5px] sm:text-[11px] font-bold text-zinc-800 dark:text-zinc-200 leading-tight block">
                  {`المجر كامل (${activeBarberMeta.arName})`}
                </span>
                <span className="flex items-center gap-0.5 sm:gap-1 shrink-0">
                  {renderBoxEyeButton('kpi_net', true)}
                </span>
              </div>
              <div
                dir="ltr"
                className={`inline-flex items-baseline gap-1 text-base sm:text-2xl font-black font-mono tabular-nums ${
                  displayedDayIntakeStats.displayedDrawerCashMAD < 0
                    ? 'text-rose-700 dark:text-rose-400'
                    : 'text-emerald-800 dark:text-emerald-300'
                }`}
              >
                <span>{maskNum(displayedDayIntakeStats.displayedDrawerCashMAD, 'kpi_net')}</span>
                <span
                  className={`text-[10.5px] sm:text-xs font-bold ${
                    displayedDayIntakeStats.displayedDrawerCashMAD < 0
                      ? 'text-rose-600 dark:text-rose-400'
                      : 'text-emerald-700 dark:text-emerald-400'
                  }`}
                >
                  MAD
                </span>
              </div>
              <span
                className={`text-[9.5px] sm:text-[10px] block font-mono tabular-nums leading-snug ${
                  displayedDayIntakeStats.displayedDrawerCashMAD < 0
                    ? 'text-rose-700 dark:text-rose-300 font-bold'
                    : 'text-zinc-700 dark:text-zinc-300'
                }`}
              >
                {displayedDayIntakeStats.displayedDrawerCashMAD < 0
                  ? 'رصيد المجر سالب — اضغط للتفاصيل'
                  : `المداخيل (${formatMAD(displayedDayIntakeStats.displayedIncomeMAD, 'kpi_net')})${
                      displayedDayIntakeStats.displayedCashClientDepositMAD > 0
                        ? ` + فلوسو (${formatMAD(displayedDayIntakeStats.displayedCashClientDepositMAD, 'kpi_net')})`
                        : ''
                    } + الصرف (${formatMAD(displayedDayIntakeStats.displayedFloatMAD, 'kpi_net')}) − مصاريف حسن (${formatMAD(displayedDayIntakeStats.displayedExpensesMAD, 'kpi_net')})${
                      displayedDayIntakeStats.displayedOnlineBankMAD > 0
                        ? ` − أونلاين (${formatMAD(displayedDayIntakeStats.displayedOnlineBankMAD, 'kpi_net')})`
                        : ''
                    }`}
              </span>
            </div>
          ) : (
            <div
              role="button"
              tabIndex={0}
              onClick={() => openDrillModal('net_balance')}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  openDrillModal('net_balance');
                }
              }}
              className={`p-2.5 sm:p-3.5 rounded-xl sm:rounded-2xl border shadow-xs hover:shadow-md hover:border-amber-500 active:scale-[0.99] transition-all text-start flex flex-col justify-between gap-1 cursor-pointer group ${
                cycleBalance.barberNetOwedMAD < 0
                  ? `bg-rose-50 dark:bg-[#2B141A] border-rose-400 dark:border-rose-500/60 ${activeTone.topAccentClass} ${activeTone.borderLeftClass}`
                  : `${activeTone.softSurfaceClass} ${activeTone.topAccentClass} ${activeTone.borderLeftClass}`
              }`}
            >
              <div className="flex items-start justify-between gap-1">
                <span className="text-[10.5px] sm:text-[11px] font-bold text-zinc-800 dark:text-zinc-200 leading-tight block">
                  {`شحال بقى ليه في الحساب كامل (${activeBarberMeta.arName})`}
                </span>
                <span className="flex items-center gap-0.5 sm:gap-1 shrink-0">
                  {!isActiveHassanAccount && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        openBalanceReturnModal();
                      }}
                      title={pickLang(lang, {
                        ar: 'إرجاع سحب أو إضافة لـ شحال بقى ليه',
                        fr: 'Retour retrait ou ajout au solde',
                        amz: 'ⴰⵙⵓⵔⵉ / ⵜⴰⵎⵔⵏⵉⵡⵜ ⵏ ⵓⵎⵓⵔ',
                        en: 'Return withdrawal or add to balance',
                        es: 'Devolver retiro o añadir al saldo',
                        zh: '退回支取或增加余额',
                        pt: 'Devolver retirada ou adicionar ao saldo',
                        de: 'Entnahme zurückbuchen oder zum Saldo hinzufügen',
                        hi: 'निकासी वापस करें या शेष में जोड़ें',
                      })}
                      aria-label="إرجاع سحب أو إضافة للرصيد"
                      className="w-5 h-5 sm:w-6 sm:h-6 rounded-md sm:rounded-lg bg-teal-50 dark:bg-teal-500/15 border border-teal-300 dark:border-teal-500/40 text-teal-800 dark:text-teal-300 hover:bg-teal-600 hover:text-white flex items-center justify-center cursor-pointer transition-colors"
                    >
                      <Plus className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                    </button>
                  )}
                  {renderBoxEyeButton('kpi_net', true)}
                </span>
              </div>
              <div
                dir="ltr"
                className={`inline-flex items-baseline gap-1 text-base sm:text-2xl font-black font-mono tabular-nums ${
                  cycleBalance.barberNetOwedMAD < 0
                    ? 'text-rose-700 dark:text-rose-400'
                    : 'text-zinc-900 dark:text-white'
                }`}
              >
                <span>{maskNum(cycleBalance.barberNetOwedMAD, 'kpi_net')}</span>
                <span
                  className={`text-[10.5px] sm:text-xs font-bold ${
                    cycleBalance.barberNetOwedMAD < 0
                      ? 'text-rose-600 dark:text-rose-400'
                      : 'text-amber-700 dark:text-amber-400'
                  }`}
                >
                  MAD
                </span>
              </div>
              <span
                className={`text-[9.5px] sm:text-[10px] block font-mono tabular-nums leading-snug ${
                  cycleBalance.barberNetOwedMAD < 0
                    ? 'text-rose-700 dark:text-rose-300 font-bold'
                    : 'text-zinc-700 dark:text-zinc-300'
                }`}
              >
                {cycleBalance.barberNetOwedMAD < 0
                  ? 'رصيد سالب — اضغط لتفاصيل الحساب الكامل'
                  : `حصة ${cycleBalance.commissionPercent}% (${formatMAD(cycleBalance.barberGrossShareMAD, 'kpi_net')}) − سحوبات (${formatMAD(cycleBalance.expensesMAD, 'kpi_net')})${
                      cycleBalance.balanceReturnMAD > 0
                        ? ` · إرجاع/إضافة: +${formatMAD(cycleBalance.balanceReturnMAD, 'kpi_net')}`
                        : ''
                    }${
                      cycleBalance.carryForwardMAD !== 0
                        ? ` · مرحل: ${formatMAD(cycleBalance.carryForwardMAD, 'kpi_net')}`
                        : ''
                    } · اضغط للتفاصيل`}
              </span>
            </div>
          )
        ) : (
          <div
            role="button"
            tabIndex={0}
            onClick={() => openDrillModal('net_balance')}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                openDrillModal('net_balance');
              }
            }}
            className={`p-2.5 sm:p-3.5 rounded-xl sm:rounded-2xl border shadow-xs hover:shadow-md hover:border-amber-500 active:scale-[0.99] transition-all text-start flex flex-col justify-between gap-1 cursor-pointer group ${
              cycleBalance.barberNetOwedMAD < 0
                ? `bg-rose-50 dark:bg-[#2B141A] border-rose-400 dark:border-rose-500/60 ${activeTone.topAccentClass} ${activeTone.borderLeftClass}`
                : `${activeTone.softSurfaceClass} ${activeTone.topAccentClass} ${activeTone.borderLeftClass}`
            }`}
          >
            <div className="flex items-start justify-between gap-1">
              <span className="text-[10.5px] sm:text-[11px] font-bold text-zinc-700 dark:text-zinc-300 leading-tight block">
                {isViewingOwnAccount
                  ? 'شحال بقى ليا (الصافي التراكمي)'
                  : `شحال كيتسال ${activeBarberMeta.arName} (الصافي التراكمي)`}
              </span>
              <span className="flex items-center gap-0.5 sm:gap-1 shrink-0">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    if (!isActiveHassanAccount) {
                      openBalanceReturnModal();
                    } else {
                      openQuickIncomeForm(false);
                    }
                  }}
                  title={
                    !isActiveHassanAccount
                      ? pickLang(lang, {
                          ar: 'إرجاع سحب أو إضافة للرصيد المتبقي',
                          fr: 'Retour retrait ou ajout au solde',
                          amz: 'ⴰⵙⵓⵔⵉ / ⵜⴰⵎⵔⵏⵉⵡⵜ ⵏ ⵓⵎⵓⵔ',
                          en: 'Return withdrawal or add to remaining balance',
                          es: 'Devolver retiro o añadir al saldo',
                          zh: '退回支取或增加剩余余额',
                          pt: 'Devolver retirada ou adicionar ao saldo restante',
                          de: 'Entnahme zurückbuchen oder zum Restsaldo hinzufügen',
                          hi: 'निकासी वापस करें या शेष राशि में जोड़ें',
                        })
                      : 'إضافة سريعة (غانحط في المجر)'
                  }
                  aria-label={!isActiveHassanAccount ? 'إرجاع سحب أو إضافة للرصيد' : 'إضافة سريعة'}
                  className={
                    !isActiveHassanAccount
                      ? 'w-5 h-5 sm:w-6 sm:h-6 rounded-md sm:rounded-lg bg-teal-50 dark:bg-teal-500/15 border border-teal-300 dark:border-teal-500/40 text-teal-800 dark:text-teal-300 hover:bg-teal-600 hover:text-white flex items-center justify-center cursor-pointer transition-colors'
                      : 'w-5 h-5 sm:w-6 sm:h-6 rounded-md sm:rounded-lg bg-white/80 dark:bg-zinc-900 border border-amber-300 dark:border-amber-500/40 text-amber-800 dark:text-amber-300 hover:bg-amber-600 hover:text-white flex items-center justify-center cursor-pointer transition-colors'
                  }
                >
                  <Plus className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                </button>
                {renderBoxEyeButton('kpi_net', true)}
              </span>
            </div>
            <div
              dir="ltr"
              className={`inline-flex items-baseline gap-1 text-base sm:text-2xl font-black font-mono tabular-nums ${
                cycleBalance.barberNetOwedMAD < 0
                  ? 'text-rose-700 dark:text-rose-400'
                  : 'text-zinc-900 dark:text-white'
              }`}
            >
              <span>{maskNum(cycleBalance.barberNetOwedMAD, 'kpi_net')}</span>
              <span
                className={`text-[10.5px] sm:text-xs font-bold ${
                  cycleBalance.barberNetOwedMAD < 0
                    ? 'text-rose-600 dark:text-rose-400'
                    : 'text-amber-600 dark:text-amber-400'
                }`}
              >
                MAD
              </span>
            </div>
            <span
              className={`text-[9.5px] sm:text-[10px] block font-mono tabular-nums leading-snug ${
                cycleBalance.barberNetOwedMAD < 0
                  ? 'text-rose-700 dark:text-rose-300 font-bold'
                  : 'text-zinc-500 dark:text-zinc-400'
              }`}
            >
              {cycleBalance.barberNetOwedMAD < 0
                ? 'رصيد سالب — السحوبات تجاوزت المستحقات · اضغط للتفاصيل'
                : `في المجر حالياً: ${formatMAD(displayedDayIntakeStats.displayedDrawerCashMAD, 'kpi_net')}${
                    displayedDayIntakeStats.displayedOnlineBankMAD > 0
                      ? ` · أونلاين (كونط حسن): ${formatMAD(displayedDayIntakeStats.displayedOnlineBankMAD, 'kpi_net')}`
                      : ''
                  }${
                    activeBarberId === 'hassan' && cycleBalance.floatMAD !== 0
                      ? ` · يتضمن الصرف الشخصي: ${formatMAD(cycleBalance.floatMAD, 'kpi_net')} (غير محسوب في المداخيل)`
                      : ''
                  }${
                    !isActiveHassanAccount && cycleBalance.balanceReturnMAD > 0
                      ? ` · إرجاع/إضافة: +${formatMAD(cycleBalance.balanceReturnMAD, 'kpi_net')}`
                      : ''
                  }${cycleBalance.lastSettledDate ? ` · من بعد ${cycleBalance.lastSettledDate}` : ''}`}
            </span>
          </div>
        )}

        {/* 4. مجموع الكريدي */}
        <div
          role="button"
          tabIndex={0}
          onClick={() => openDrillModal('credits_all')}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              openDrillModal('credits_all');
            }
          }}
          className={`p-2.5 sm:p-3.5 rounded-xl sm:rounded-2xl border hover:border-orange-500 hover:shadow-md active:scale-[0.99] transition-all text-start shadow-xs flex flex-col justify-between gap-1 cursor-pointer group ${activeTone.cardSurfaceClass} ${activeTone.topAccentClass} ${activeTone.borderLeftClass}`}
        >
          <div className="flex items-start justify-between gap-1">
            <span className="text-[10.5px] sm:text-[11px] font-bold text-zinc-700 dark:text-zinc-300 leading-tight block">
              مجموع الكريدي (كل التواريخ)
            </span>
            <span className="flex items-center gap-0.5 sm:gap-1 shrink-0">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  openQuickIncomeForm(true);
                }}
                title="تسجيل كريدي جديد سريع"
                aria-label="تسجيل كريدي جديد"
                className="w-5 h-5 sm:w-6 sm:h-6 rounded-md sm:rounded-lg bg-orange-50 dark:bg-orange-500/15 border border-orange-200 dark:border-orange-500/35 text-orange-700 dark:text-orange-300 hover:bg-orange-600 hover:text-white flex items-center justify-center cursor-pointer transition-colors"
              >
                <Plus className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
              </button>
              {renderBoxEyeButton('kpi_credits', true)}
            </span>
          </div>
          <div className="text-base sm:text-2xl font-black font-mono tabular-nums text-orange-700 dark:text-orange-400">
            {maskNum(cycleBalance.openCreditsAllTimeMAD, 'kpi_credits')}{' '}
            <span className="text-[10.5px] sm:text-xs font-bold">MAD</span>
          </div>
          <span className="text-[9.5px] sm:text-[10px] text-zinc-400 dark:text-zinc-500 block font-mono tabular-nums leading-snug">
            {combinedOpenCreditsCount} كريدي مفتوح · اضغط للتفاصيل
          </span>
        </div>
      </div>

      {/* Lower Balanced Desktop Row (Hassan Caisse): Formula + Float (Col 1) | Other 3 Barbers Summary (Cols 2–4) */}
      {isHassanSelectedInCaisse && (
        <div className="grid grid-cols-1 lg:grid-cols-4 gap-2 sm:gap-2.5 items-stretch">
          <div className="lg:col-span-1 flex flex-col gap-2 sm:gap-2.5 h-full">
            {(() => {
              const formulaVisible = isBoxVisible('kpi_income');
              const incomeVal = Math.round(displayedDayIntakeStats.displayedIncomeMAD);
              const clientDepCashVal = Math.round(displayedDayIntakeStats.displayedCashClientDepositMAD);
              const onlineBankVal = Math.round(displayedDayIntakeStats.displayedOnlineBankMAD);
              const floatVal = Math.round(displayedDayIntakeStats.displayedFloatMAD);
              const expenseVal = Math.round(displayedDayIntakeStats.displayedExpensesMAD);
              const balanceReturnVal = Math.round(displayedDayIntakeStats.displayedBalanceReturnMAD ?? 0);
              const totalVal = incomeVal + clientDepCashVal + balanceReturnVal - onlineBankVal + floatVal - expenseVal;
              const halfIncomeVal = incomeVal / 2;
              const fmtNum = (n: number) =>
                formulaVisible ? n.toLocaleString('en-US') : '•••';
              const fmtHalf = (n: number) => {
                if (!formulaVisible) return '•••';
                return Number.isInteger(n)
                  ? n.toLocaleString('en-US')
                  : Number(n.toFixed(2)).toLocaleString('en-US', { maximumFractionDigits: 2 });
              };
              const floatStr =
                formulaVisible && floatVal < 0 ? `(${fmtNum(floatVal)})` : fmtNum(floatVal);

              return (
                <div className="p-2.5 sm:p-3 rounded-xl sm:rounded-2xl bg-white dark:bg-zinc-900/95 border border-stone-200 dark:border-zinc-800 shadow-2xs space-y-1.5">
                  <div className="flex flex-wrap items-center gap-1 text-[10px] font-black">
                    <span className="text-emerald-700 dark:text-emerald-400">حط</span>
                    {clientDepCashVal > 0 && (
                      <>
                        <span className="text-zinc-400">+</span>
                        <span className="text-teal-700 dark:text-teal-300">فلوس الزبون</span>
                      </>
                    )}
                    {balanceReturnVal > 0 && (
                      <>
                        <span className="text-zinc-400">+</span>
                        <span className="text-teal-700 dark:text-teal-300">لي زاد لحسابو</span>
                      </>
                    )}
                    <span className="text-zinc-400">+</span>
                    <span className="text-amber-700 dark:text-amber-300">الصرف</span>
                    <span className="text-zinc-400">−</span>
                    <span className="text-rose-700 dark:text-rose-400">هز</span>
                    {onlineBankVal > 0 && (
                      <>
                        <span className="text-zinc-400">−</span>
                        <span className="text-sky-700 dark:text-sky-300">أونلاين</span>
                      </>
                    )}
                    <span className="text-zinc-400">=</span>
                    <span className="text-sky-700 dark:text-sky-300">المجموع</span>
                    <span className="text-zinc-300 dark:text-zinc-700 mx-0.5">|</span>
                    <span className="text-emerald-700 dark:text-emerald-400">المداخيل</span>
                    <span className="text-zinc-400">÷ 2 =</span>
                    <span className="text-violet-700 dark:text-violet-300">النصف</span>
                  </div>

                  <div
                    dir="ltr"
                    className="flex items-center flex-wrap gap-1 font-mono font-black text-xs sm:text-[13px] tabular-nums"
                  >
                    <span
                      title="حط"
                      className="px-1.5 py-0.5 rounded-md bg-emerald-100 dark:bg-emerald-500/20 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/35"
                    >
                      {fmtNum(incomeVal)}
                    </span>
                    {clientDepCashVal > 0 && (
                      <>
                        <span className="text-zinc-500 dark:text-zinc-400">+</span>
                        <span
                          title="فلوسو الزبون نقداً"
                          className="px-1.5 py-0.5 rounded-md bg-teal-100 dark:bg-teal-500/20 text-teal-800 dark:text-teal-300 border border-teal-200 dark:border-teal-500/35"
                        >
                          {fmtNum(clientDepCashVal)}
                        </span>
                      </>
                    )}
                    {balanceReturnVal > 0 && (
                      <>
                        <span className="text-zinc-500 dark:text-zinc-400">+</span>
                        <span
                          title="لي زاد لحسابو (فلوسو في المجر)"
                          className="px-1.5 py-0.5 rounded-md bg-teal-100 dark:bg-teal-500/20 text-teal-800 dark:text-teal-300 border border-teal-200 dark:border-teal-500/35"
                        >
                          {fmtNum(balanceReturnVal)}
                        </span>
                      </>
                    )}
                    <span className="text-zinc-500 dark:text-zinc-400">+</span>
                    <span
                      title="الصرف"
                      className="px-1.5 py-0.5 rounded-md bg-amber-100 dark:bg-amber-500/20 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-500/35"
                    >
                      {floatStr}
                    </span>
                    <span className="text-zinc-500 dark:text-zinc-400">−</span>
                    <span
                      title="هز"
                      className="px-1.5 py-0.5 rounded-md bg-rose-100 dark:bg-rose-500/20 text-rose-800 dark:text-rose-300 border border-rose-200 dark:border-rose-500/35"
                    >
                      {fmtNum(expenseVal)}
                    </span>
                    {onlineBankVal > 0 && (
                      <>
                        <span className="text-zinc-500 dark:text-zinc-400">−</span>
                        <span
                          title="أونلاين (كونط حسن)"
                          className="px-1.5 py-0.5 rounded-md bg-sky-100 dark:bg-sky-500/20 text-sky-800 dark:text-sky-300 border border-sky-200 dark:border-sky-500/35"
                        >
                          {fmtNum(onlineBankVal)}
                        </span>
                      </>
                    )}
                    <span className="text-zinc-500 dark:text-zinc-400">=</span>
                    <span
                      title="المجموع بالمجر"
                      className="px-1.5 py-0.5 rounded-md bg-sky-100 dark:bg-sky-500/20 text-sky-800 dark:text-sky-300 border border-sky-200 dark:border-sky-500/35"
                    >
                      {fmtNum(totalVal)}
                    </span>
                  </div>

                  <div
                    dir="ltr"
                    className="flex items-center flex-wrap gap-1 font-mono font-black text-xs sm:text-[13px] tabular-nums pt-0.5 border-t border-zinc-100 dark:border-zinc-800"
                  >
                    <span
                      title="المداخيل فقط (حط)"
                      className="px-1.5 py-0.5 rounded-md bg-emerald-100 dark:bg-emerald-500/20 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/35"
                    >
                      {fmtNum(incomeVal)}
                    </span>
                    <span className="text-zinc-500 dark:text-zinc-400">÷ 2 =</span>
                    <span
                      title="النصف من المداخيل فقط (÷ 2)"
                      className="px-2 py-0.5 rounded-md bg-violet-100 dark:bg-violet-500/20 text-violet-800 dark:text-violet-300 border border-violet-200 dark:border-violet-500/35"
                    >
                      {fmtHalf(halfIncomeVal)} MAD
                    </span>
                  </div>
                </div>
              );
            })()}

            {/* Compact Hassan Personal Float ("الصرف") Card Fitted Under Formula to Eliminate Desktop Gap */}
            <div className="flex-1 p-2.5 sm:p-3 rounded-xl sm:rounded-2xl bg-amber-50/60 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-500/35 flex flex-col justify-between gap-1.5 sm:gap-2 text-xs shadow-2xs">
              <div
                role="button"
                tabIndex={0}
                onClick={() => openDrillModal('float_day')}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    openDrillModal('float_day');
                  }
                }}
                className="cursor-pointer space-y-1"
              >
                <div className="flex items-center justify-between gap-1.5">
                  <span className="font-black text-[11px] text-amber-950 dark:text-amber-200 flex items-center gap-1.5 min-w-0">
                    <Coins className="w-3.5 h-3.5 text-amber-700 dark:text-amber-300 shrink-0" />
                    <span className="truncate">
                      {`الصرف — حساب حسن (${isLiveOpenDailyView ? 'المفتوح' : formatDateDMY(selectedDate)})`}
                    </span>
                  </span>
                  {renderBoxEyeButton('float_cycle_card', true)}
                </div>
                <div dir="ltr" className="font-mono font-black text-base text-amber-800 dark:text-amber-300 tabular-nums">
                  {formatMAD(displayedDayIntakeStats.displayedFloatMAD, 'float_cycle_card')}
                </div>
                <div className="text-[10.5px] font-mono text-zinc-600 dark:text-zinc-400 flex flex-wrap items-center gap-1.5">
                  <span className="text-emerald-700 dark:text-emerald-400 font-bold">
                    مضاف +{formatMAD(displayedDayIntakeStats.displayedFloatInMAD, 'float_cycle_card')}
                  </span>
                  <span>·</span>
                  <span className="text-rose-700 dark:text-rose-400 font-bold">
                    مرجوع −{formatMAD(displayedDayIntakeStats.displayedFloatOutMAD, 'float_cycle_card')}
                  </span>
                </div>
                {displayedDayIntakeStats.displayedBalanceReturnMAD > 0 && (
                  <div className="text-[10.5px] font-mono text-teal-700 dark:text-teal-300 font-bold flex items-center justify-between pt-1 border-t border-amber-200/50 dark:border-amber-500/20">
                    <span>لي زاد لحسابو (فلوسو):</span>
                    <span dir="ltr" className="font-black">+{formatMAD(displayedDayIntakeStats.displayedBalanceReturnMAD, 'float_cycle_card')}</span>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 gap-1.5 pt-1 border-t border-amber-200/70 dark:border-amber-500/25">
                <button
                  type="button"
                  onClick={() => openFloatModal('add')}
                  className="min-h-[32px] px-2 py-1 rounded-xl bg-amber-600 hover:bg-amber-500 text-white font-black text-[11px] flex items-center justify-center gap-1 cursor-pointer transition-colors"
                >
                  <Plus className="w-3 h-3 shrink-0" />
                  <span>إضافة صرف</span>
                </button>
                <button
                  type="button"
                  onClick={() => openFloatModal('return')}
                  className="min-h-[32px] px-2 py-1 rounded-xl bg-white dark:bg-zinc-900 border border-amber-300 dark:border-amber-500/40 text-amber-900 dark:text-amber-200 hover:bg-amber-100 dark:hover:bg-amber-950/40 font-black text-[11px] flex items-center justify-center gap-1 cursor-pointer transition-colors"
                >
                  <MinusCircle className="w-3 h-3 shrink-0" />
                  <span>إرجاع صرف</span>
                </button>
              </div>
            </div>
          </div>

          <div className="lg:col-span-3 h-full">
          {(() => {
            const summarySource = isLiveOpenDailyView
              ? liveOpenDailyDrawerSummary
              : selectedDayDrawerSummary;
            const otherBarbers = activeCaisseBarbers.filter(
              (b) => b.id !== 'hassan' && !b.isOwner
            );
            if (otherBarbers.length === 0) return null;

            const barberBreakdownRows = otherBarbers.map((b) => {
              const row = summarySource.byBarber.find((r) => r.barberId === b.id);
              const tone = getBarberIdentityTokens(b.id, b.arName);
              const incomeMAD = Math.round(row?.incomeMAD ?? 0);
              const shopShareMAD = Math.round(row?.shopShareMAD ?? 0);
              const expensesMAD = Math.round(row?.expensesMAD ?? 0);
              const balanceReturnMAD = Math.round(row?.balanceReturnMAD ?? 0);
              const remainingDrawerMAD = Math.round(row?.netDrawerContributionMAD ?? 0);
              return {
                barber: b,
                tone,
                incomeMAD,
                shopShareMAD,
                expensesMAD,
                balanceReturnMAD,
                remainingDrawerMAD,
              };
            });

            const combinedIncomeMAD = barberBreakdownRows.reduce(
              (sum, r) => sum + r.incomeMAD,
              0
            );
            const combinedExpensesMAD = barberBreakdownRows.reduce(
              (sum, r) => sum + r.expensesMAD,
              0
            );
            const combinedBalanceReturnMAD = barberBreakdownRows.reduce(
              (sum, r) => sum + r.balanceReturnMAD,
              0
            );
            const combinedShopShareMAD = barberBreakdownRows.reduce(
              (sum, r) => sum + r.shopShareMAD,
              0
            );
            const combinedRemainingMAD = Math.round(
              barberBreakdownRows.reduce((sum, r) => sum + r.remainingDrawerMAD, 0)
            );
            const boxKey = 'other_barbers_summary';

            return (
              <div className="h-full p-2.5 sm:p-3 rounded-xl sm:rounded-2xl bg-white dark:bg-zinc-900/95 border border-stone-200 dark:border-zinc-800 shadow-2xs flex flex-col justify-between gap-1.5 sm:gap-2">
                {/* Compact Header */}
                <div className="flex flex-wrap items-center justify-between gap-1.5 text-[11px]">
                  <div className="flex items-center gap-1.5 font-black text-zinc-900 dark:text-white min-w-0">
                    <Users className="w-3.5 h-3.5 text-zinc-600 dark:text-zinc-300 shrink-0" />
                    <span className="truncate">
                      {pickLang(lang, {
                        ar: 'حساب باقي الحلاقين (بدون حسن)',
                        fr: 'Récapitulatif des 3 autres barbiers',
                        amz: 'ⴰⵙⵉⴹⵏ ⵏ 3 ⵉⵎⵣⵣⴰⴳⵏ ⵢⴰⴹⵏⵉⵏ',
                        en: 'Other 3 Barbers Summary',
                        es: 'Resumen de los otros 3 barberos',
                        zh: '其他3位理发师汇总',
                        pt: 'Resumo dos outros 3 barbeiros',
                        de: 'Übersicht der anderen 3 Friseure',
                        hi: 'अन्य 3 नाइयों का सारांश',
                      })}
                    </span>
                    <span className="hidden sm:inline-block px-1.5 py-0.5 rounded bg-stone-100 dark:bg-zinc-800 border border-stone-200 dark:border-zinc-700 text-[10px] font-mono font-bold text-zinc-600 dark:text-zinc-300">
                      {isLiveOpenDailyView
                        ? pickLang(lang, {
                            ar: 'الدورة المفتوحة',
                            fr: 'En cours',
                            amz: 'ⵉⵕⵥⵎ',
                            en: 'Open shift',
                            es: 'Abierto',
                            zh: '当前班次',
                            pt: 'Turno aberto',
                            de: 'Offene Schicht',
                            hi: 'खुली शिफ्ट',
                          })
                        : formatDateDMY(selectedDate)}
                    </span>
                    {renderBoxEyeButton(boxKey, true)}
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <div className="flex items-center gap-1 text-[10px] font-bold text-sky-800 dark:text-sky-300 bg-sky-50 dark:bg-sky-950/35 border border-sky-200 dark:border-sky-500/35 px-2 py-0.5 rounded-lg">
                      <span>
                        {pickLang(lang, {
                          ar: 'مجموع فلوس المحل:',
                          fr: 'Part salon :',
                          amz: 'ⴰⵎⵓⵔ ⵏ ⵓⵙⴰⵍⵓⵏ :',
                          en: 'Shop share:',
                          es: 'Parte salón:',
                          zh: '门店分成：',
                          pt: 'Parte do salão:',
                          de: 'Salon-Anteil:',
                          hi: 'सैलून हिस्सा:',
                        })}
                      </span>
                      <span dir="ltr" className="font-mono font-black tabular-nums">
                        {formatMAD(combinedShopShareMAD, boxKey)}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => setOtherBarbersMobileOpen((prev) => !prev)}
                      aria-expanded={otherBarbersMobileOpen}
                      aria-label={otherBarbersMobileOpen ? 'طي ملخص الحلاقين' : 'عرض ملخص الحلاقين'}
                      className="sm:hidden w-6 h-6 rounded-lg bg-stone-100 dark:bg-zinc-800 border border-stone-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-200 flex items-center justify-center cursor-pointer"
                    >
                      {otherBarbersMobileOpen ? (
                        <ChevronUp className="w-3.5 h-3.5" />
                      ) : (
                        <ChevronDown className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                </div>

                {/* Per-Barber Compact Grid (Anouar, Lahcen, Hamza) */}
                <div className={`${otherBarbersMobileOpen ? 'grid' : 'hidden sm:grid'} grid-cols-1 sm:grid-cols-3 gap-1.5 sm:gap-2 items-stretch`}>
                  {barberBreakdownRows.map((item) => (
                    <button
                      key={item.barber.id}
                      type="button"
                      onClick={() => {
                        setAutoTimerSecondsLeft(null);
                        setSelectedBarberId(item.barber.id);
                      }}
                      className={`h-full p-2 sm:p-2.5 rounded-xl border text-start transition-all hover:shadow-xs cursor-pointer flex flex-col justify-between gap-1 sm:gap-1.5 ${item.tone.cardSurfaceClass} ${item.tone.borderLeftClass}`}
                    >
                      <div className="flex items-center justify-between gap-1 sm:pb-1 sm:border-b border-black/5 dark:border-white/10">
                        <span className="font-black text-[11px] text-zinc-900 dark:text-white flex items-center gap-1.5 truncate">
                          <span className={`w-2 h-2 rounded-full shrink-0 ${item.tone.dotClass}`} />
                          <span className="truncate">
                            {lang === 'ar' || lang === 'amz'
                              ? item.barber.arName
                              : item.barber.name}
                          </span>
                        </span>
                      </div>

                      <div className="grid grid-cols-2 gap-1.5 pt-1 border-t border-black/5 dark:border-white/10 sm:border-t-0 sm:pt-0 sm:block sm:space-y-0.5 text-[10px] sm:text-[10.5px]">
                        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-0 sm:gap-1">
                          <span className="text-zinc-600 dark:text-zinc-400 font-bold truncate">
                            {pickLang(lang, {
                              ar: 'شحال دخل',
                              fr: 'Entrées',
                              amz: 'ⵎⴰⵏⵛⴽ ⵉⴽⵛⵎ',
                              en: 'Brought in',
                              es: 'Ingresos',
                              zh: '收入',
                              pt: 'Entradas',
                              de: 'Einnahmen',
                              hi: 'आमदनी',
                            })}
                          </span>
                          <span
                            dir="ltr"
                            className="font-mono font-black tabular-nums text-emerald-700 dark:text-emerald-400"
                          >
                            {formatMAD(item.incomeMAD, boxKey)}
                          </span>
                        </div>

                        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-0 sm:gap-1">
                          <span className="text-teal-700 dark:text-teal-300 font-bold truncate">
                            {pickLang(lang, {
                              ar: 'لي زاد لحسابو (فلوسو)',
                              fr: 'Ajouté à son compte',
                              amz: 'ⵎⴰⵏⵛⴽ ⵉⵔⵏⴰ ⵉ ⵓⵎⵉⴹⴰⵏ',
                              en: 'Added to account (own funds)',
                              es: 'Añadido a su cuenta',
                              zh: '转入自己账户',
                              pt: 'Adicionado à conta',
                              de: 'Auf eigenes Konto',
                              hi: 'अपने खाते में जोड़ा',
                            })}
                          </span>
                          <span
                            dir="ltr"
                            className={`font-mono font-black tabular-nums ${
                              item.balanceReturnMAD > 0
                                ? 'text-teal-700 dark:text-teal-300 font-black'
                                : 'text-zinc-400 dark:text-zinc-500'
                            }`}
                          >
                            {item.balanceReturnMAD > 0
                              ? `+${formatMAD(item.balanceReturnMAD, boxKey)}`
                              : formatMAD(0, boxKey)}
                          </span>
                        </div>

                        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-0 sm:gap-1">
                          <span className="text-zinc-600 dark:text-zinc-400 font-bold truncate">
                            {pickLang(lang, {
                              ar: 'شحال هز',
                              fr: 'Retraits',
                              amz: 'ⵎⴰⵏⵛⴽ ⵉⴽⴽⵙ',
                              en: 'Withdrawn',
                              es: 'Retiros',
                              zh: '支取',
                              pt: 'Retiradas',
                              de: 'Entnahmen',
                              hi: 'निकासी',
                            })}
                          </span>
                          <span
                            dir="ltr"
                            className="font-mono font-black tabular-nums text-rose-700 dark:text-rose-400"
                          >
                            {formatMAD(item.expensesMAD, boxKey)}
                          </span>
                        </div>

                        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-0 sm:gap-1">
                          <span className="text-zinc-600 dark:text-zinc-400 font-bold truncate">
                            {pickLang(lang, {
                              ar: 'فلوس المحل',
                              fr: 'Part salon',
                              amz: 'ⴰⵎⵓⵔ ⵏ ⵓⵙⴰⵍⵓⵏ',
                              en: 'Shop share',
                              es: 'Parte salón',
                              zh: '门店分成',
                              pt: 'Parte do salão',
                              de: 'Salon-Anteil',
                              hi: 'सैलून हिस्सा',
                            })}
                          </span>
                          <span
                            dir="ltr"
                            className="font-mono font-black tabular-nums text-sky-700 dark:text-sky-300"
                          >
                            {formatMAD(item.shopShareMAD, boxKey)}
                          </span>
                        </div>

                        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-0 sm:gap-1 sm:pt-0.5 sm:border-t border-black/5 dark:border-white/10">
                          <span className="text-zinc-800 dark:text-zinc-200 font-black truncate">
                            {pickLang(lang, {
                              ar: 'شحال بقى في المجر',
                              fr: 'Reste caisse',
                              amz: 'ⵎⴰⵏⵛⴽ ⵉⵇⵇⵉⵎⵏ',
                              en: 'In drawer',
                              es: 'En caja',
                              zh: '抽屉余额',
                              pt: 'No caixa',
                              de: 'In der Kasse',
                              hi: 'दराज में शेष',
                            })}
                          </span>
                          <span
                            dir="ltr"
                            className={`font-mono font-black tabular-nums ${
                              item.remainingDrawerMAD < 0
                                ? 'text-rose-700 dark:text-rose-400'
                                : 'text-zinc-900 dark:text-white'
                            }`}
                          >
                            {formatMAD(item.remainingDrawerMAD, boxKey)}
                          </span>
                        </div>
                      </div>
                    </button>
                  ))}
                </div>

                {/* Combined 3-Barber Total − Withdrawn = Remaining in Drawer */}
                <div className="px-2 py-1.5 sm:px-2.5 sm:py-2 rounded-xl bg-stone-50 dark:bg-zinc-950 border border-stone-200 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-x-2 gap-y-1 text-[10.5px] sm:text-[11px]">
                  <div className="flex flex-wrap items-center gap-1 sm:gap-1.5 font-bold">
                    <span className="text-zinc-700 dark:text-zinc-300">
                      {pickLang(lang, {
                        ar: 'مجموع التلاتة:',
                        fr: 'Total des 3 :',
                        amz: 'ⴰⵖⵔⵓⴷ (3) :',
                        en: '3-barber total:',
                        es: 'Total (3):',
                        zh: '3位合计：',
                        pt: 'Total dos 3:',
                        de: 'Summe (3):',
                        hi: '3 नाइयों का कुल:',
                      })}
                    </span>
                    <span
                      dir="ltr"
                      className="px-1.5 py-0.5 rounded-md bg-emerald-100 dark:bg-emerald-500/20 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/35 font-mono font-black tabular-nums"
                    >
                      {formatMAD(combinedIncomeMAD, boxKey)}
                    </span>

                    {combinedBalanceReturnMAD > 0 && (
                      <>
                        <span className="text-zinc-400 font-black">+</span>
                        <span className="text-teal-700 dark:text-teal-300">
                          {pickLang(lang, {
                            ar: 'لي زادو لحسابهم:',
                            fr: 'Ajouté à leurs comptes :',
                            amz: 'ⵎⴰⵏⵛⴽ ⵔⵏⴰⵏ :',
                            en: 'Added to account:',
                            es: 'Añadido a cuentas:',
                            zh: '转入各自账户：',
                            pt: 'Adicionado às contas:',
                            de: 'Auf Konten zugebucht:',
                            hi: 'खातों में जोड़ा गया:',
                          })}
                        </span>
                        <span
                          dir="ltr"
                          className="px-1.5 py-0.5 rounded-md bg-teal-100 dark:bg-teal-500/20 text-teal-800 dark:text-teal-300 border border-teal-200 dark:border-teal-500/35 font-mono font-black tabular-nums"
                        >
                          +{formatMAD(combinedBalanceReturnMAD, boxKey)}
                        </span>
                      </>
                    )}

                    <span className="text-zinc-400 font-black">−</span>

                    <span className="text-zinc-700 dark:text-zinc-300">
                      {pickLang(lang, {
                        ar: 'ناقص شحال هزو:',
                        fr: 'Moins retraits :',
                        amz: 'ⵏⴰⵇⵉⵚ ⵎⴰⵏⵛⴽ ⴽⴽⵙⵏ :',
                        en: 'Minus withdrawn:',
                        es: 'Menos retiros:',
                        zh: '减去支取：',
                        pt: 'Menos retiradas:',
                        de: 'Minus Entnahmen:',
                        hi: 'निकासी घटाकर:',
                      })}
                    </span>
                    <span
                      dir="ltr"
                      className="px-1.5 py-0.5 rounded-md bg-rose-100 dark:bg-rose-500/20 text-rose-800 dark:text-rose-300 border border-rose-200 dark:border-rose-500/35 font-mono font-black tabular-nums"
                    >
                      {formatMAD(combinedExpensesMAD, boxKey)}
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5 font-black">
                    <span className="text-zinc-500 dark:text-zinc-400">=</span>
                    <span className="text-zinc-900 dark:text-white">
                      {pickLang(lang, {
                        ar: 'شحال بقى ليهم في المجر:',
                        fr: 'Reste pour eux en caisse :',
                        amz: 'ⵎⴰⵏⵛⴽ ⴰⵙⵏ ⵉⵇⵇⵉⵎⵏ ⴳ ⵜⵙⵏⴷⵓⵇⵜ :',
                        en: 'Left for them in drawer:',
                        es: 'Les queda en caja:',
                        zh: '抽屉应留金额：',
                        pt: 'Resta para eles no caixa:',
                        de: 'Für sie in der Kasse:',
                        hi: 'दराज में उनके लिए शेष:',
                      })}
                    </span>
                    <span
                      dir="ltr"
                      className={`px-2 py-0.5 rounded-md border font-mono font-black tabular-nums ${
                        combinedRemainingMAD < 0
                          ? 'bg-rose-100 dark:bg-rose-500/20 text-rose-800 dark:text-rose-300 border-rose-300 dark:border-rose-500/40'
                          : 'bg-sky-100 dark:bg-sky-500/20 text-sky-900 dark:text-sky-200 border-sky-300 dark:border-sky-500/40'
                      }`}
                    >
                      {formatMAD(combinedRemainingMAD, boxKey)}
                    </span>
                  </div>
                </div>
              </div>
            );
          })()}
          </div>
        </div>
      )}

      {(sessionRole === 'master' || isHassanSelectedInCaisse) && (
        <OnlineBankSummaryCard
          entries={entries}
          manualCredits={manualCredits}
          cycles={cycles}
          settlementsMap={settlementsMap}
          rosterMembers={roster}
          businessTodayStr={businessTodayStr}
          formatMAD={formatMAD}
          renderBoxEyeButton={renderBoxEyeButton}
          onSelectBarber={
            sessionRole === 'master'
              ? (bId) => {
                  setAutoTimerSecondsLeft(null);
                  setSelectedBarberId(bId);
                }
              : undefined
          }
        />
      )}

      {/* Dedicated "الصرف (فلوس الفكة في المجر)" Tracking Section — Shown standalone when Master/Barber views Hassan */}
      {activeBarberId === 'hassan' && !isHassanSelectedInCaisse && (
        <div className="p-3.5 sm:p-4 rounded-2xl bg-amber-50/60 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-500/35 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
          <div
            role="button"
            tabIndex={0}
            onClick={() => openDrillModal('float_day')}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                openDrillModal('float_day');
              }
            }}
            className="flex items-center gap-3 cursor-pointer flex-1 min-w-0"
          >
            <div className="w-9 h-9 rounded-xl bg-amber-100 dark:bg-amber-500/20 border border-amber-300 dark:border-amber-500/40 text-amber-800 dark:text-amber-300 flex items-center justify-center shrink-0">
              <Coins className="w-4 h-4" />
            </div>
            <div className="min-w-0 space-y-0.5">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-black text-amber-950 dark:text-amber-200">
                  {`الصرف — حساب حسن الشخصي (${isLiveOpenDailyView ? 'الدورة اليومية المفتوحة' : formatDateDMY(selectedDate)})`}
                </span>
                <span dir="ltr" className="font-mono font-black text-sm text-amber-800 dark:text-amber-300 tabular-nums">
                  {formatMAD(displayedDayIntakeStats.displayedFloatMAD, 'float_cycle_card')}
                </span>
                {renderBoxEyeButton('float_cycle_card', true)}
              </div>
              <div className="text-[11px] font-mono text-zinc-600 dark:text-zinc-400 flex flex-wrap items-center gap-2">
                <span className="text-emerald-700 dark:text-emerald-400 font-bold">
                  مضاف +{formatMAD(displayedDayIntakeStats.displayedFloatInMAD, 'float_cycle_card')}
                </span>
                <span>·</span>
                <span className="text-rose-700 dark:text-rose-400 font-bold">
                  مرجوع −{formatMAD(displayedDayIntakeStats.displayedFloatOutMAD, 'float_cycle_card')}
                </span>
                {sessionRole !== 'caisse' && (
                  <>
                    <span>·</span>
                    <span className="text-amber-700 dark:text-amber-300 font-bold">
                      التراكمي الشهري: {formatMAD(cycleBalance.floatMAD, 'float_cycle_card')}
                    </span>
                  </>
                )}
                <span>·</span>
                <span className="font-sans text-zinc-500 dark:text-zinc-400">
                  خاص برصيد حسن · غير محسوب في المداخيل
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => openFloatModal('add')}
              className="min-h-[36px] px-3 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-500 text-white font-black text-[11px] flex items-center gap-1 cursor-pointer transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>إضافة صرف</span>
            </button>
            <button
              type="button"
              onClick={() => openFloatModal('return')}
              className="min-h-[36px] px-3 py-1.5 rounded-xl bg-white dark:bg-zinc-900 border border-amber-300 dark:border-amber-500/40 text-amber-900 dark:text-amber-200 hover:bg-amber-100 dark:hover:bg-amber-950/40 font-black text-[11px] flex items-center gap-1 cursor-pointer transition-colors"
            >
              <MinusCircle className="w-3.5 h-3.5" />
              <span>إرجاع صرف</span>
            </button>
          </div>
        </div>
      )}

      {/* Master-Only Daily (resets to 0 after daily close) + Cumulative Open Cycle Strip */}
      {sessionRole === 'master' && (
        <div className="p-3.5 rounded-2xl bg-white dark:bg-zinc-900/80 border border-zinc-200 dark:border-zinc-800">
          <div
            className={`grid gap-2 text-xs items-stretch ${
              activeBarberId === 'hassan'
                ? 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-5'
                : 'grid-cols-2 lg:grid-cols-4'
            }`}
          >
            <div
              role="button"
              tabIndex={0}
              onClick={() => openDrillModal('income_day')}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  openDrillModal('income_day');
                }
              }}
              className="p-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 hover:border-amber-400 text-start transition-colors cursor-pointer flex flex-col justify-between gap-1"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-zinc-500 dark:text-zinc-400 block text-[11px]">
                  {isLiveOpenDailyView
                    ? isViewingOwnAccount
                      ? 'اللي دخلت (المفتوح)'
                      : `اللي دخل ${activeBarberMeta.arName} (المفتوح)`
                    : isViewingOwnAccount
                    ? `اللي دخلت (${formatDateDMY(selectedDate)})`
                    : `اللي دخل ${activeBarberMeta.arName} (${formatDateDMY(selectedDate)})`}
                </span>
                {renderBoxEyeButton('sum_income_day', true)}
              </div>
              <span className="font-mono font-black text-base text-zinc-900 dark:text-white tabular-nums">
                {formatMAD(displayedDayIntakeStats.displayedIncomeMAD, 'sum_income_day')}
              </span>
            </div>

            <div
              role="button"
              tabIndex={0}
              onClick={() => {
                setDrawerModalScope(isLiveOpenDailyView ? 'open_daily' : 'day');
                setDrawerModalOpen(true);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  setDrawerModalScope(isLiveOpenDailyView ? 'open_daily' : 'day');
                  setDrawerModalOpen(true);
                }
              }}
              className="p-2.5 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/25 border border-emerald-200 dark:border-emerald-500/35 hover:border-emerald-400 text-start transition-colors cursor-pointer flex flex-col justify-between gap-1"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-emerald-800 dark:text-emerald-300 block text-[11px] font-bold">
                  الحساب في المجر ({isLiveOpenDailyView ? 'المفتوح' : formatDateDMY(selectedDate)})
                </span>
                {renderBoxEyeButton('kpi_net', true)}
              </div>
              <span className="font-mono font-black text-base text-emerald-700 dark:text-emerald-400 tabular-nums">
                {formatMAD(displayedDayIntakeStats.displayedDrawerCashMAD, 'kpi_net')}
              </span>
            </div>

            <div
              role="button"
              tabIndex={0}
              onClick={() => openDrillModal('shop_day')}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  openDrillModal('shop_day');
                }
              }}
              className="p-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 hover:border-emerald-400 text-start transition-colors cursor-pointer flex flex-col justify-between gap-1"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-zinc-500 dark:text-zinc-400 block text-[11px]">
                  حصة المحل ({isLiveOpenDailyView ? 'المفتوح' : formatDateDMY(selectedDate)})
                </span>
                {renderBoxEyeButton('sum_shop_day', true)}
              </div>
              <span className="font-mono font-black text-base text-zinc-900 dark:text-white tabular-nums">
                {formatMAD(displayedDayIntakeStats.displayedShopShareMAD, 'sum_shop_day')}
              </span>
            </div>

            <div
              role="button"
              tabIndex={0}
              onClick={() => openDrillModal('shop_cycle')}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  openDrillModal('shop_cycle');
                }
              }}
              className="p-2.5 rounded-xl bg-emerald-50/60 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-500/30 hover:border-emerald-400 text-start transition-colors cursor-pointer flex flex-col justify-between gap-1"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-zinc-500 dark:text-zinc-400 block text-[11px]">
                  حصة المحل في الدورة المفتوحة
                </span>
                {renderBoxEyeButton('sum_shop_cycle', true)}
              </div>
              <span className="font-mono font-black text-base text-emerald-700 dark:text-emerald-400 tabular-nums">
                {formatMAD(cycleBalance.shopShareMAD, 'sum_shop_cycle')}
              </span>
            </div>

            {activeBarberId === 'hassan' && (
              <div
                role="button"
                tabIndex={0}
                onClick={() => openDrillModal('float_cycle')}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    openDrillModal('float_cycle');
                  }
                }}
                className="col-span-2 sm:col-span-1 p-2.5 rounded-xl bg-amber-50/60 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-500/30 hover:border-amber-400 text-start transition-colors cursor-pointer flex flex-col justify-between gap-1"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-zinc-500 dark:text-zinc-400 block text-[11px]">
                    فلوس الصرف (الدورة)
                  </span>
                  {renderBoxEyeButton('sum_float_cycle', true)}
                </div>
                <span className="font-mono font-black text-base text-amber-700 dark:text-amber-300 tabular-nums">
                  {formatMAD(cycleBalance.floatMAD, 'sum_float_cycle')}
                </span>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Req #3 (Swapped Down): Daily Per-Barber Master Note & Barber Reply Card */}
      {sessionRole !== 'caisse' && activeBarberId && (
        sessionRole === 'barber' && !currentDailyNote?.masterNote && !barberNoteExpanded ? (
          <div className={`px-3 py-2 rounded-xl border shadow-2xs flex flex-wrap items-center justify-between gap-2 text-xs ${activeTone.cardSurfaceClass} ${activeTone.borderLeftClass}`}>
            <div className="flex items-center gap-2 text-zinc-600 dark:text-zinc-300 font-bold">
              <MessageSquare className="w-3.5 h-3.5 text-zinc-500 dark:text-zinc-400 shrink-0" />
              <span>ملاحظة الإدارة اليومية ({formatDateDMY(selectedDate)}): لا توجد ملاحظة</span>
            </div>
            <button
              type="button"
              onClick={() => setBarberNoteExpanded(true)}
              className="px-2.5 py-1 rounded-lg bg-zinc-100 dark:bg-zinc-800 hover:bg-amber-500/15 border border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-200 font-bold text-[11px] cursor-pointer transition-colors"
            >
              إرسال رد / ملاحظة ▼
            </button>
          </div>
        ) : (
        <div className={`p-3 sm:p-4 rounded-2xl border shadow-xs space-y-3 text-xs ${activeTone.cardSurfaceClass} ${activeTone.topAccentClass} ${activeTone.borderLeftClass}`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="font-black text-zinc-900 dark:text-white flex items-center gap-2 flex-wrap">
              <MessageSquare className="w-4 h-4 text-zinc-700 dark:text-zinc-300" />
              <span>
                {sessionRole === 'master'
                  ? `ملاحظة يومية للحلاق (${activeBarberMeta.arName} · ${formatDateDMY(selectedDate)})`
                  : `ملاحظة الإدارة اليومية (${formatDateDMY(selectedDate)})`}
              </span>
              {sessionRole === 'master' && (
                <span className={`px-2 py-0.5 rounded-md text-[10px] font-black border ${activeTone.badgeClass}`}>
                  {activeBarberMeta.arName}
                </span>
              )}
            </div>
            <div className="flex items-center gap-2">
              {currentDailyNote?.masterUpdatedAt && (
                <span className="text-[10px] font-mono text-zinc-400">
                  آخر تحديث: {formatTimeHM(currentDailyNote.masterUpdatedAt)}
                </span>
              )}
              {sessionRole === 'barber' && !currentDailyNote?.masterNote && (
                <button
                  type="button"
                  onClick={() => setBarberNoteExpanded(false)}
                  className="px-2 py-0.5 rounded-lg bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 font-bold text-[10px] cursor-pointer"
                >
                  طي ▲
                </button>
              )}
            </div>
          </div>

          {sessionRole === 'master' ? (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
              <form onSubmit={handleSaveMasterDailyNote} className="space-y-2">
                <textarea
                  rows={2}
                  value={masterNoteInput}
                  onChange={(e) => setMasterNoteInput(e.target.value)}
                  placeholder={`اكتب ملاحظة أو توجيه يومي لـ ${activeBarberMeta.arName}...`}
                  className="w-full bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl px-3 py-2 text-xs text-zinc-900 dark:text-white outline-none focus:border-amber-500"
                />
                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={masterNoteBusy}
                    className="px-3.5 py-1.5 rounded-xl bg-zinc-900 dark:bg-amber-500 text-white dark:text-zinc-950 font-black text-[11px] cursor-pointer disabled:opacity-60"
                  >
                    {masterNoteBusy ? 'جاري الحفظ...' : 'حفظ الملاحظة للحلاق ✓'}
                  </button>
                </div>
              </form>

              <div className="p-3 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 space-y-1">
                <div className="text-[11px] font-black text-zinc-600 dark:text-zinc-400">
                  رد / إجابة الحلاق على الملاحظة:
                </div>
                {currentDailyNote?.barberReply ? (
                  <>
                    <p className="text-xs font-bold text-emerald-800 dark:text-emerald-300 leading-relaxed">
                      « {currentDailyNote.barberReply} »
                    </p>
                    <div className="text-[10px] font-mono text-zinc-400">
                      {currentDailyNote.barberRepliedBy || activeBarberMeta.arName} ·{' '}
                      {currentDailyNote.barberRepliedAt
                        ? formatDateTimeDMY(currentDailyNote.barberRepliedAt)
                        : ''}
                    </div>
                  </>
                ) : (
                  <p className="text-[11px] text-zinc-400">لم يرد الحلاق على ملاحظة هذا اليوم بعد.</p>
                )}
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              {currentDailyNote?.masterNote && (
                <div className="p-3 rounded-xl bg-amber-50/70 dark:bg-amber-950/25 border border-amber-200 dark:border-amber-500/35">
                  <p className="text-xs font-bold text-amber-950 dark:text-amber-100 leading-relaxed">
                    {currentDailyNote.masterNote}
                  </p>
                </div>
              )}

              <form onSubmit={handleSaveBarberNoteReply} className="space-y-2">
                <label className="block font-bold text-zinc-700 dark:text-zinc-300 text-[11px]">
                  الرد / الإجابة للإدارة:
                </label>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={barberReplyInput}
                    onChange={(e) => setBarberReplyInput(e.target.value)}
                    placeholder="اكتب ردك أو تأكيدك للمشرف العام (Hassan)..."
                    className="flex-1 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl px-3 py-2 text-xs text-zinc-900 dark:text-white outline-none focus:border-amber-500"
                  />
                  <button
                    type="submit"
                    disabled={barberReplyBusy}
                    className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs cursor-pointer disabled:opacity-60"
                  >
                    {barberReplyBusy ? '...' : 'إرسال الرد للإدارة ✓'}
                  </button>
                </div>
              </form>
            </div>
          )}
        </div>
        )
      )}

      {/* Centered Modal 1: غانحط في المجر (Prices strictly hidden on services; quick suggestion chips on amount input) */}
      {openForm === 'income' && (
        <ModalPortal>
          <div
            className="fixed inset-0 z-[100] flex items-center justify-center p-3 sm:p-5 sb-modal-backdrop"
            onClick={() => {
              setOpenForm('none');
              setDuplicateWarning(null);
            }}
          >
            <form
              ref={incomeFormScrollRef}
              onSubmit={(e) => handleSubmitIncome(e, false)}
              onClick={(e) => e.stopPropagation()}
              className={`w-full max-w-xl max-h-[92vh] overflow-y-auto scroll-smooth p-5 sm:p-6 rounded-2xl bg-white dark:bg-[#141720] border-2 border-emerald-400 dark:border-emerald-500/50 shadow-2xl space-y-4 text-xs ${activeTone.topAccentClass} ${activeTone.borderLeftClass}`}
            >
            <div className={`-mx-5 sm:-mx-6 -mt-5 sm:-mt-6 px-5 sm:px-6 py-3.5 rounded-t-2xl flex items-center justify-between gap-2 ${activeTone.headerBandClass}`}>
              <span className="font-black text-sm text-emerald-800 dark:text-emerald-200 flex items-center gap-2 flex-wrap">
                <PlusCircle className="w-4 h-4 shrink-0" />
                <span>{incomeEntryKind === 'client_deposit' ? 'فلوسو (رصيد الزبون)' : 'غانحط في المجر'}</span>
                <span className={`px-2.5 py-0.5 rounded-lg text-[11px] font-black border inline-flex items-center gap-1.5 ${activeTone.badgeClass}`}>
                  <span className={`w-2 h-2 rounded-full ${activeTone.dotClass}`} />
                  <span>{activeBarberMeta.arName}</span>
                </span>
              </span>
              <button
                type="button"
                onClick={() => {
                  setOpenForm('none');
                  setDuplicateWarning(null);
                }}
                className="p-1 rounded-lg text-zinc-500 hover:text-zinc-900 dark:hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Deposit Type Switcher: Service Revenue vs Client Account Deposit ("فلوسو") */}
            <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800">
              <button
                type="button"
                onClick={() => {
                  setIncomeEntryKind('income');
                  setDuplicateWarning(null);
                }}
                className={`py-2 px-3 rounded-lg font-black text-xs transition-all cursor-pointer ${
                  incomeEntryKind === 'income'
                    ? 'bg-emerald-600 text-white shadow-xs'
                    : 'text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-white'
                }`}
              >
                مدخول خدمة (حط في المجر)
              </button>
              <button
                type="button"
                onClick={() => {
                  setIncomeEntryKind('client_deposit');
                  setHasCreditToggle(false);
                  setCaisseClientPickerOpen(true);
                  setDuplicateWarning(null);
                }}
                className={`py-2 px-3 rounded-lg font-black text-xs transition-all cursor-pointer ${
                  incomeEntryKind === 'client_deposit'
                    ? 'bg-teal-600 text-white shadow-xs'
                    : 'text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-white'
                }`}
              >
                فلوسو (رصيد الزبون — أمانة)
              </button>
            </div>

            {incomeEntryKind === 'client_deposit' && (
              <div className="p-3 rounded-xl bg-teal-50/90 dark:bg-teal-950/35 border border-teal-200 dark:border-teal-500/40 text-[11px] font-bold text-teal-950 dark:text-teal-200 leading-relaxed">
                هاد المبلغ كيتزاد فالمجر (أو كونط حسن إذا كان أونلاين) وكيتسجل فـ «سجل العمليات ديالو» ديال الزبون كرصيد خاص، وما كيتحسبش كمدخول حلاقة ولا فنسبة الحلاق.
              </div>
            )}

            {/* Service Selection Grid — STRICTLY NO PRICES SHOWN */}
            {incomeEntryKind === 'income' && (
            <div className="space-y-2">
              <div className="text-[11px] font-bold text-zinc-600 dark:text-zinc-400">
                الخدمات المنجزة (اختيارية):
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {barberServices.map((srv) => {
                  const isSelected = selectedServiceIds.includes(srv.id);
                  const fallbackEn = srv.nameEn || srv.nameFr || srv.nameAr;
                  const label = pickLang(lang, {
                    ar: srv.nameAr,
                    amz: srv.nameAr,
                    fr: srv.nameFr || srv.nameAr,
                    en: fallbackEn,
                    es: fallbackEn,
                    zh: fallbackEn,
                    pt: fallbackEn,
                    de: fallbackEn,
                    hi: fallbackEn,
                  });
                  return (
                    <button
                      key={srv.id}
                      type="button"
                      onClick={() => toggleServiceSelection(srv.id)}
                      className={`min-h-[42px] px-3 py-2 rounded-xl border text-start font-bold text-xs flex items-center justify-between gap-1.5 transition-all cursor-pointer ${
                        isSelected
                          ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                          : 'bg-zinc-50 dark:bg-zinc-900 text-zinc-800 dark:text-zinc-200 border-zinc-200 dark:border-zinc-800 hover:border-emerald-400'
                      }`}
                    >
                      <span className="truncate">{label}</span>
                      {isSelected && <Check className="w-3.5 h-3.5 shrink-0" />}
                    </button>
                  );
                })}
              </div>
            </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <CaisseAmountField
                label={incomeEntryKind === 'client_deposit' ? 'شحال حط الزبون فحسابو (MAD) *' : 'شحال حط في المجر (MAD) *'}
                value={amountPaidInput}
                onChange={(next) => {
                  setAmountPaidInput(next);
                  setDuplicateWarning(null);
                }}
                quickAmounts={CAISSE_QUICK_AMOUNTS}
                accent="emerald"
                placeholder="0"
                autoFocus={!hasCreditToggle}
              />

              <div>
                <label className="block font-bold text-zinc-700 dark:text-zinc-300 mb-1.5">
                  ملاحظة (اختيارية)
                </label>
                <input
                  type="text"
                  value={incomeNote}
                  onChange={(e) => setIncomeNote(e.target.value)}
                  placeholder={incomeEntryKind === 'client_deposit' ? 'مثال: أمانة فحسابو / تسبيق...' : 'مثال: زبون عابر / صباغة...'}
                  className="w-full bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl px-3.5 py-2.5 text-xs text-zinc-900 dark:text-white outline-none"
                />
              </div>
            </div>

            <div className="space-y-2">
              <PaymentMethodToggle
                value={incomePaymentMethod}
                onChange={setIncomePaymentMethod}
              />
              {incomePaymentMethod === 'online_bank' && (
                <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-sky-50/90 dark:bg-sky-950/30 border border-sky-200 dark:border-sky-500/35 text-[11px]">
                  <span className="font-bold text-sky-900 dark:text-sky-200">
                    التحويل لحساب حسن (CIH Bank)
                  </span>
                  <button
                    type="button"
                    onClick={() => setEffectiveCihOpen(true)}
                    className="px-2.5 py-1 rounded-lg bg-sky-600 hover:bg-sky-500 text-white font-black text-[10.5px] inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Landmark className="w-3 h-3" />
                    <span>عرض RIB &amp; QR</span>
                  </button>
                </div>
              )}
            </div>

            {/* Client Selection for فلوسو (Non-Revenue Deposit) */}
            {incomeEntryKind === 'client_deposit' && (
              <div className="p-3.5 rounded-xl bg-teal-50/60 dark:bg-teal-950/25 border border-teal-200 dark:border-teal-500/35 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] font-black text-teal-900 dark:text-teal-200">
                    اختر الزبون أو أدخل اسمه/هاتفه:
                  </span>
                  {knownCreditClientsForCaisse.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setCaisseClientPickerOpen((p) => !p)}
                      className="px-2.5 py-1 rounded-lg bg-white dark:bg-zinc-900 border border-teal-300 dark:border-teal-500/40 text-teal-800 dark:text-teal-200 font-bold text-[10.5px] inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Users className="w-3 h-3" />
                      <span>
                        {caisseClientPickerOpen
                          ? 'إخفاء القائمة'
                          : `زبون مسجل (${knownCreditClientsForCaisse.length})`}
                      </span>
                    </button>
                  )}
                </div>

                {caisseClientPickerOpen && knownCreditClientsForCaisse.length > 0 && (
                  <div className="space-y-2" data-no-enter-submit="true">
                    <ClearableSearchInput
                      value={caisseClientSearch}
                      onChange={setCaisseClientSearch}
                      placeholder="ابحث بالاسم أو رقم الهاتف (06 / +212)..."
                      inputClassName="w-full bg-white dark:bg-zinc-950 border border-teal-300 dark:border-teal-500/40 rounded-lg ps-8 pe-8 py-1.5 text-xs text-zinc-900 dark:text-white focus:outline-none focus:border-teal-500"
                    />
                    <div className="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto p-2 rounded-lg bg-white/90 dark:bg-zinc-950/80 border border-teal-200/80 dark:border-zinc-800">
                      {knownCreditClientsForCaisse
                        .filter((c) =>
                          !caisseClientSearch.trim()
                            ? true
                            : matchesClientSearch(caisseClientSearch.trim(), {
                                names: [c.name],
                                phones: [c.phone],
                              })
                        )
                        .slice(0, 24)
                        .map((c, idx) => (
                          <button
                            key={`${c.phone}-${c.name}-${idx}`}
                            type="button"
                            onClick={() => {
                              setCreditClientName(c.name);
                              if (c.phone) setCreditClientPhone(c.phone);
                              setCaisseClientPickerOpen(false);
                              setCaisseClientSearch('');
                            }}
                            className="px-2 py-1 rounded-md bg-teal-50 dark:bg-zinc-900 hover:bg-teal-100 dark:hover:bg-zinc-800 border border-teal-200 dark:border-zinc-700 text-[11px] font-bold text-zinc-900 dark:text-white inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            <span>{c.name}</span>
                            {c.phone && (
                              <span dir="ltr" className="font-mono text-[10px] text-zinc-500">
                                {c.phone}
                              </span>
                            )}
                          </button>
                        ))}
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                      اسم الزبون *
                    </label>
                    <input
                      type="text"
                      value={creditClientName}
                      onChange={(e) => setCreditClientName(e.target.value)}
                      placeholder="اسم الزبون..."
                      className="w-full bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-700 rounded-lg px-2.5 py-2 text-xs text-zinc-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                      رقم الهاتف (للربط التلقائي)
                    </label>
                    <input
                      type="text"
                      dir="ltr"
                      value={creditClientPhone}
                      onChange={(e) => setCreditClientPhone(e.target.value)}
                      placeholder="06..."
                      className="w-full bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-700 rounded-lg px-2.5 py-2 text-xs font-mono text-zinc-900 dark:text-white"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* Optional Credit Toggle ("واش عندو كريدي؟") — easy dual input for barbers */}
            {incomeEntryKind === 'income' && (
            <div className="space-y-3">
              <button
                type="button"
                onClick={() => setHasCreditToggle((p) => !p)}
                className={`w-full min-h-[42px] px-3 py-2 rounded-xl border font-bold text-xs flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                  hasCreditToggle
                    ? 'bg-orange-50 dark:bg-orange-950/35 border-orange-300 dark:border-orange-500/45 text-orange-800 dark:text-orange-200'
                    : 'bg-zinc-50 dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300'
                }`}
              >
                <span className="flex items-center gap-2">
                  <CreditCard className="w-4 h-4 text-orange-500" />
                  <span>واش عندو كريدي؟ (تسجيل باقي على الزبون)</span>
                </span>
                <span className="px-2 py-0.5 rounded-md text-[10px] font-black bg-black/5 dark:bg-white/10">
                  {hasCreditToggle ? 'مفعل ✓' : 'اختياري'}
                </span>
              </button>

              {hasCreditToggle && (
                <div
                  ref={creditFormContainerRef}
                  className="p-3.5 rounded-xl bg-orange-50/70 dark:bg-orange-950/25 border border-orange-200 dark:border-orange-500/35 space-y-3 scroll-mt-4"
                >
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
                    <div>
                      <label className="block font-bold text-orange-900 dark:text-orange-200 mb-1">
                        مبلغ الكريدي الباقي (MAD)
                      </label>
                      <input
                        ref={creditAmountFieldRef}
                        type="number"
                        min={0}
                        value={computedCreditRemaining > 0 ? String(computedCreditRemaining) : ''}
                        onChange={(e) => {
                          const rem = Math.max(0, Number(e.target.value) || 0);
                          setAgreedTotalInput(String(paidNum + rem));
                        }}
                        placeholder="0"
                        className="w-full bg-white dark:bg-zinc-950 border border-orange-300 dark:border-orange-500/50 rounded-lg px-3 py-2 font-mono font-black text-orange-700 dark:text-orange-300"
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-zinc-700 dark:text-zinc-300 mb-1">
                        أو الإجمالي المتفق عليه (MAD)
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={agreedTotalInput}
                        onChange={(e) => setAgreedTotalInput(e.target.value)}
                        placeholder={String(paidNum)}
                        className="w-full bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-700 rounded-lg px-3 py-2 font-mono font-bold text-zinc-900 dark:text-white"
                      />
                    </div>
                    <div className="p-2 rounded-lg bg-white/80 dark:bg-zinc-900/80 border border-orange-200/80 dark:border-zinc-800 flex items-center justify-between">
                      <span className="text-[11px] font-bold text-zinc-600 dark:text-zinc-400">
                        الكريدي المسجل:
                      </span>
                      <span className="text-base font-black font-mono tabular-nums text-orange-700 dark:text-orange-300">
                        {computedCreditRemaining} MAD
                      </span>
                    </div>
                  </div>

                  {/* Quick Toggle: Instant Search Existing Client vs New Client */}
                  {knownCreditClientsForCaisse.length > 0 && (
                    <div className="space-y-2" data-no-enter-submit="true">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-[11px] font-bold text-zinc-600 dark:text-zinc-300">
                          بحث سريع عن زبون مسجل أو كتابة زبون جديد:
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setCaisseClientPickerOpen((p) => {
                              if (p) setCaisseClientSearch('');
                              return !p;
                            });
                          }}
                          className="px-2.5 py-1 rounded-lg bg-white dark:bg-zinc-900 border border-orange-200 dark:border-orange-500/40 text-orange-800 dark:text-orange-200 font-bold text-[10.5px] inline-flex items-center gap-1 cursor-pointer hover:bg-orange-100/60"
                        >
                          <Users className="w-3 h-3" />
                          <span>
                            {caisseClientPickerOpen
                              ? 'إغلاق القائمة'
                              : `زبون مسجل (${knownCreditClientsForCaisse.length})`}
                          </span>
                        </button>
                      </div>

                      {caisseClientPickerOpen && (
                        <ClearableSearchInput
                          value={caisseClientSearch}
                          onChange={setCaisseClientSearch}
                          autoFocus
                          placeholder="ابحث بالاسم أو رقم الهاتف (06 / +212)..."
                          inputClassName="w-full bg-white dark:bg-zinc-950 border border-orange-300 dark:border-orange-500/40 rounded-lg ps-8 pe-8 py-1.5 text-xs text-zinc-900 dark:text-white focus:outline-none focus:border-orange-500"
                        />
                      )}

                      {(caisseClientPickerOpen ||
                        creditClientName.trim().length >= 2 ||
                        creditClientPhone.replace(/\D/g, '').length >= 4) &&
                        (() => {
                          const q = caisseClientPickerOpen
                            ? caisseClientSearch.trim()
                            : creditClientPhone.trim() || creditClientName.trim();
                          const matches = knownCreditClientsForCaisse
                            .filter((c) =>
                              !q
                                ? true
                                : matchesClientSearch(q, {
                                    names: [c.name],
                                    phones: [c.phone],
                                  })
                            )
                            .slice(0, caisseClientPickerOpen ? 24 : 6);
                          if (matches.length === 0) {
                            return caisseClientPickerOpen && q ? (
                              <div className="p-2.5 rounded-lg bg-white/90 dark:bg-zinc-950/80 border border-orange-200/80 dark:border-zinc-800 text-[11px] text-zinc-500 dark:text-zinc-400">
                                لا يوجد زبون مسجل مطابق لـ "{q}" — يمكنك كتابته كزبون جديد في الحقول أسفله.
                              </div>
                            ) : null;
                          }
                          // Hide exact already-selected match when not manually expanded
                          if (
                            !caisseClientPickerOpen &&
                            matches.length === 1 &&
                            matches[0].name === creditClientName.trim() &&
                            normalizeCreditPhoneKey(matches[0].phone) ===
                              normalizeCreditPhoneKey(creditClientPhone)
                          ) {
                            return null;
                          }
                          return (
                            <div className="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto p-2 rounded-lg bg-white/90 dark:bg-zinc-950/80 border border-orange-200/80 dark:border-zinc-800">
                              {matches.map((c, idx) => (
                                <button
                                  key={`${c.phone}-${c.name}-${idx}`}
                                  type="button"
                                  onClick={() => {
                                    setCreditClientName(c.name);
                                    if (c.phone) setCreditClientPhone(c.phone);
                                    setCaisseClientPickerOpen(false);
                                    setCaisseClientSearch('');
                                  }}
                                  className="px-2 py-1 rounded-md bg-orange-50 dark:bg-zinc-900 hover:bg-orange-100 dark:hover:bg-zinc-800 border border-orange-200 dark:border-zinc-700 text-[11px] font-bold text-zinc-900 dark:text-white inline-flex items-center gap-1.5 cursor-pointer"
                                >
                                  <span>{c.name}</span>
                                  {c.phone && (
                                    <span dir="ltr" className="font-mono text-[10px] text-zinc-500">
                                      {c.phone}
                                    </span>
                                  )}
                                  {c.owedMAD > 0 && (
                                    <span className="font-mono text-[10px] text-orange-700 dark:text-orange-300 font-black tabular-nums">
                                      ({c.owedMAD} MAD)
                                    </span>
                                  )}
                                </button>
                              ))}
                            </div>
                          );
                        })()}
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <div>
                      <label className="block font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                        اسم الزبون
                      </label>
                      <input
                        type="text"
                        value={creditClientName}
                        onChange={(e) => setCreditClientName(e.target.value)}
                        placeholder="اسم الزبون..."
                        className="w-full bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-700 rounded-lg px-2.5 py-2 text-xs text-zinc-900 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                        رقم الهاتف (لتنبيه الكريدي)
                      </label>
                      <input
                        type="text"
                        dir="ltr"
                        value={creditClientPhone}
                        onChange={(e) => setCreditClientPhone(e.target.value)}
                        placeholder="06..."
                        className="w-full bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-700 rounded-lg px-2.5 py-2 text-xs font-mono text-zinc-900 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                        تاريخ الأداء المتوقع
                      </label>
                      <input
                        type="date"
                        value={creditExpectedDate}
                        onChange={(e) => setCreditExpectedDate(e.target.value)}
                        className="w-full bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-700 rounded-lg px-2.5 py-2 text-xs font-mono text-zinc-900 dark:text-white"
                      />
                    </div>
                  </div>

                  {(() => {
                    const crossSummary = computeOutstandingCreditsForPhone(
                      creditClientPhone,
                      entries,
                      manualCredits,
                      roster
                    );
                    if (!crossSummary.hasCredit) return null;
                    return (
                      <div className="p-2.5 rounded-lg bg-amber-50 dark:bg-amber-950/35 border border-amber-300 dark:border-amber-500/40 text-[11px] text-amber-900 dark:text-amber-200 space-y-1">
                        <div className="font-black flex items-center gap-1.5">
                          <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                          <span>
                            معلومة فقط: هاد الرقم ديجا عليه كريدي مفتوح ({crossSummary.totalOwedMAD} MAD):
                          </span>
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {crossSummary.creditorBreakdowns.map((b) => (
                            <span
                              key={b.creditorKey}
                              className="px-2 py-0.5 rounded bg-white dark:bg-zinc-900 border border-amber-200 dark:border-amber-500/35 font-bold"
                            >
                              {b.creditorLabel}: {b.amountMAD} MAD
                            </span>
                          ))}
                        </div>
                      </div>
                    );
                  })()}
                </div>
              )}
            </div>
            )}

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  setOpenForm('none');
                  setDuplicateWarning(null);
                }}
                className="px-4 py-2.5 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 font-bold text-xs cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="submit"
                disabled={incomeSubmitting}
                className={`px-5 py-2.5 rounded-xl text-white font-black text-xs flex items-center gap-1.5 shadow-sm cursor-pointer disabled:opacity-60 ${
                  incomeEntryKind === 'client_deposit'
                    ? 'bg-teal-600 hover:bg-teal-500'
                    : incomePaymentMethod === 'online_bank'
                    ? 'bg-sky-600 hover:bg-sky-500'
                    : 'bg-emerald-600 hover:bg-emerald-500'
                }`}
              >
                {incomeSubmitting ? (
                  <RefreshCw className="w-4 h-4 animate-spin" />
                ) : (
                  <Check className="w-4 h-4" />
                )}
                <span>
                  {incomeEntryKind === 'client_deposit'
                    ? incomePaymentMethod === 'online_bank'
                      ? 'تأكيد فلوسو (أونلاين كونط حسن)'
                      : 'تأكيد فلوسو فـ المجر وحساب الزبون'
                    : incomePaymentMethod === 'online_bank'
                    ? 'تأكيد وحساب أونلاين (كونط حسن)'
                    : 'تأكيد وحط في المجر'}
                </span>
              </button>
            </div>
          </form>
        </div>
        </ModalPortal>
      )}

      {/* Centered Modal 2: غانهز من المجر (Expense / Withdrawal) */}
      {openForm === 'expense' && (
        <ModalPortal>
          <div
            className="fixed inset-0 z-[100] flex items-center justify-center p-3 sm:p-5 sb-modal-backdrop"
            onClick={() => {
              setOpenForm('none');
              setDuplicateWarning(null);
            }}
          >
            <form
              onSubmit={(e) => handleSubmitExpense(e, false)}
              onClick={(e) => e.stopPropagation()}
              className={`w-full max-w-lg max-h-[90vh] overflow-y-auto p-5 sm:p-6 rounded-2xl bg-white dark:bg-[#141720] border-2 border-rose-400 dark:border-rose-500/50 shadow-2xl space-y-4 text-xs ${activeTone.topAccentClass} ${activeTone.borderLeftClass}`}
            >
            <div className={`-mx-5 sm:-mx-6 -mt-5 sm:-mt-6 px-5 sm:px-6 py-3.5 rounded-t-2xl flex items-center justify-between gap-2 ${activeTone.headerBandClass}`}>
              <span className="font-black text-sm text-rose-800 dark:text-rose-200 flex items-center gap-2 flex-wrap">
                <MinusCircle className="w-4 h-4 shrink-0" />
                <span>غانهز من المجر</span>
                <span className={`px-2.5 py-0.5 rounded-lg text-[11px] font-black border inline-flex items-center gap-1.5 ${activeTone.badgeClass}`}>
                  <span className={`w-2 h-2 rounded-full ${activeTone.dotClass}`} />
                  <span>{activeBarberMeta.arName}</span>
                </span>
              </span>
              <button
                type="button"
                onClick={() => {
                  setOpenForm('none');
                  setDuplicateWarning(null);
                }}
                className="p-1 rounded-lg text-zinc-500 hover:text-zinc-900 dark:hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              {bookings.length > 0 && (
                <div>
                  <label className="block font-bold text-zinc-700 dark:text-zinc-300 mb-1">
                    جلب مبلغ من موعد (اختياري)
                  </label>
                  <select
                    defaultValue=""
                    onChange={(e) => {
                      const picked = bookings.find((b) => b.id === e.target.value);
                      if (!picked) return;
                      const amt = Math.max(0, Math.round(Number(picked.finalTotalMAD) || 0));
                      setExpenseAmount(String(amt));
                      setExpenseNote(
                        `موعد ${picked.ticketNumber} · ${picked.clientName} (${picked.barberName})`
                      );
                      setDuplicateWarning(null);
                    }}
                    className="w-full bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl px-3 py-2 text-xs text-zinc-900 dark:text-white outline-none"
                  >
                    <option value="">— اختر موعداً لتعبئة المبلغ تلقائياً —</option>
                    {bookings
                      .filter(
                        (b) =>
                          b.status !== 'cancelled' &&
                          b.status !== 'rejected' &&
                          Number(b.finalTotalMAD) >= 0
                      )
                      .sort((a, b) => {
                        const aToday = a.date === businessTodayStr ? 1 : 0;
                        const bToday = b.date === businessTodayStr ? 1 : 0;
                        if (aToday !== bToday) return bToday - aToday;
                        const aBarber = a.barberId === activeBarberId ? 1 : 0;
                        const bBarber = b.barberId === activeBarberId ? 1 : 0;
                        if (aBarber !== bBarber) return bBarber - aBarber;
                        return safeCompareDesc(`${a.date} ${a.timeSlot}`, `${b.date} ${b.timeSlot}`);
                      })
                      .slice(0, 25)
                      .map((b) => (
                        <option key={b.id} value={b.id}>
                          {formatDateDMY(b.date)} {b.timeSlot === 'FLEXIBLE' ? 'مرن' : formatTimeHM(b.timeSlot)} · {b.ticketNumber} · {b.clientName} ({b.barberName}) — {Math.round(Number(b.finalTotalMAD) || 0)} MAD
                        </option>
                      ))}
                  </select>
                </div>
              )}

              <CaisseAmountField
                label="شحال هزيت (MAD) *"
                value={expenseAmount}
                onChange={(next) => {
                  setExpenseAmount(next);
                  setDuplicateWarning(null);
                }}
                quickAmounts={CAISSE_QUICK_AMOUNTS}
                accent="rose"
                placeholder="0"
                required
                autoFocus
              />
              {isHassanSelectedInCaisse &&
                Math.round(displayedDayIntakeStats.displayedFloatMAD) > 0 &&
                (() => {
                  const availFloat = Math.max(
                    0,
                    Math.round(displayedDayIntakeStats.displayedFloatMAD)
                  );
                  const typedAmt = Math.max(0, Math.round(evaluateAmountExpression(expenseAmount)));
                  const fromFloat = Math.min(typedAmt, availFloat);
                  const fromDrawer = Math.max(0, typedAmt - fromFloat);
                  const showFloatNums = isBoxVisible('drawer_float');
                  return (
                    <div className="p-2.5 rounded-xl bg-amber-50/80 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-500/40 text-[11px] font-bold text-amber-950 dark:text-amber-200 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span>الصرف المتاح حالياً في المجر:</span>
                        <strong dir="ltr" className="font-mono font-black tabular-nums">
                          {formatMAD(availFloat, 'drawer_float')}
                        </strong>
                      </div>
                      {typedAmt > 0 && (
                        <div className="text-[10px] font-semibold text-amber-900 dark:text-amber-300 leading-relaxed">
                          {fromDrawer === 0
                            ? `سيُخصم المبلغ كاملاً (${showFloatNums ? `${fromFloat} MAD` : '••• MAD'}) من الصرف (رجع الصرف) ولن يُسجّل في "شحال هز".`
                            : `سيُخصم ${showFloatNums ? `${fromFloat} MAD` : '••• MAD'} من الصرف (رجع الصرف) ويُسجّل الباقي ${showFloatNums ? `${fromDrawer} MAD` : '••• MAD'} في "هزيت من المجر".`}
                        </div>
                      )}
                    </div>
                  );
                })()}
              <div>
                <label className="block font-bold text-zinc-700 dark:text-zinc-300 mb-1">
                  السبب / ملاحظة (اختيارية)
                </label>
                <input
                  type="text"
                  value={expenseNote}
                  onChange={(e) => setExpenseNote(e.target.value)}
                  placeholder="مثال: تسبيق، قهوة، مستلزمات..."
                  className="w-full bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl px-3.5 py-2.5 text-xs text-zinc-900 dark:text-white outline-none"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setOpenForm('none');
                  setDuplicateWarning(null);
                }}
                className="px-4 py-2.5 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 font-bold text-xs cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="submit"
                disabled={expenseSubmitting}
                className="px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-black text-xs flex items-center gap-1.5 cursor-pointer"
              >
                <Check className="w-4 h-4" />
                <span>تسجيل السحب</span>
              </button>
            </div>
          </form>
        </div>
        </ModalPortal>
      )}

      {floatModalNode}
      {dailySettlePickerModalNode}

      {/* Open Credits Section (Persists Across ALL Dates Until Repaid; Collapsed by Default for Hassan in Caisse) */}
      {(openCreditsList.length > 0 ||
        openManualCreditsForBarber.length > 0 ||
        openBarberDisputes.length > 0) && (
        <div className="p-2.5 sm:p-4 rounded-xl sm:rounded-2xl bg-white dark:bg-zinc-900/90 border border-orange-200 dark:border-orange-500/35 space-y-2 sm:space-y-3">
          <button
            type="button"
            onClick={() => setOpenCreditsExpanded((prev) => !prev)}
            aria-expanded={openCreditsExpanded}
            className="w-full flex flex-wrap items-center justify-between gap-2 text-start cursor-pointer group rounded-xl p-1 -m-1 hover:bg-orange-50/70 dark:hover:bg-orange-950/25 transition-colors"
          >
            <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap min-w-0">
              <CreditCard className="w-4 h-4 text-orange-500 shrink-0" />
              <span className="text-xs sm:text-sm font-black text-orange-800 dark:text-orange-300">
                الكريدي المفتوح (مستمر عبر كل الأيام حتى الأداء)
              </span>
              {combinedOpenCreditsCount > 0 && (
                <span className="px-1.5 sm:px-2 py-0.5 rounded-md bg-orange-100 dark:bg-orange-500/20 text-orange-800 dark:text-orange-200 border border-orange-200 dark:border-orange-500/35 text-[10px] font-black tabular-nums">
                  {combinedOpenCreditsCount}{' '}
                  {combinedOpenCreditsCount === 1 ? 'ملف' : 'ملفات'}
                </span>
              )}
              {openBarberDisputes.length > 0 && (
                <span className="px-1.5 sm:px-2 py-0.5 rounded-md bg-amber-100 dark:bg-amber-500/20 text-amber-800 dark:text-amber-200 border border-amber-300 dark:border-amber-500/40 text-[10px] font-black tabular-nums">
                  {openBarberDisputes.length} اعتراض
                </span>
              )}
            </div>

            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              <span className="text-xs sm:text-sm font-mono font-black text-orange-700 dark:text-orange-300 tabular-nums">
                {formatMAD(cycleBalance.openCreditsAllTimeMAD, 'kpi_credits')}
              </span>
              <span className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-orange-50 dark:bg-orange-500/15 border border-orange-200 dark:border-orange-500/35 text-[10.5px] sm:text-[11px] font-bold text-orange-800 dark:text-orange-200 group-hover:bg-orange-100 dark:group-hover:bg-orange-500/25 transition-colors">
                <span>{openCreditsExpanded ? 'إخفاء' : 'عرض التفاصيل'}</span>
                {openCreditsExpanded ? (
                  <ChevronUp className="w-3.5 h-3.5" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5" />
                )}
              </span>
            </div>
          </button>

          {openCreditsExpanded && (
            <div className="space-y-2 sm:space-y-3 pt-1">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <ClearableSearchInput
                  value={openCreditsSearch}
                  onChange={setOpenCreditsSearch}
                  placeholder="بحث بالاسم أو رقم الهاتف (عربي / فرنسي / 06 / +212)..."
                  className="w-full sm:w-80"
                />
                {openCreditsSearch.trim() && (
                  <span className="text-[11px] font-bold text-orange-700 dark:text-orange-300 font-mono tabular-nums">
                    النتائج: {filteredOpenCreditsList.length + filteredOpenManualCreditsForBarber.length}
                  </span>
                )}
              </div>

              {filteredOpenBarberDisputes.length > 0 && (
            <div className="p-2.5 sm:p-3 rounded-xl bg-amber-50/90 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-500/40 space-y-2 text-xs">
              <div className="font-black text-amber-900 dark:text-amber-200 flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                <span>اعتراضات أو استفسارات زبناء حول الكريدي ({filteredOpenBarberDisputes.length}):</span>
              </div>
              {filteredOpenBarberDisputes.map((disp) => (
                <div
                  key={disp.id}
                  className="p-2 sm:p-2.5 rounded-lg bg-white dark:bg-zinc-900/90 border border-amber-200 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-2"
                >
                  <div className="space-y-0.5 min-w-0 flex-1">
                    <div className="font-bold text-zinc-900 dark:text-white flex items-center gap-2 flex-wrap">
                      <span>{disp.clientName}</span>
                      <span dir="ltr" className="font-mono text-[11px] text-zinc-500">{disp.clientPhone}</span>
                      <span className="text-[10px] font-mono text-orange-700 dark:text-orange-300">
                        ({formatMAD(disp.totalOwedSnapshotMAD, 'kpi_credits')})
                      </span>
                    </div>
                    <p className="text-[11px] text-zinc-700 dark:text-zinc-300">{disp.message}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      void updateCreditDisputeStatus(disp.id, {
                        status: 'resolved',
                        resolvedBy: staffName,
                      })
                    }
                    className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-[11px] shrink-0 cursor-pointer"
                  >
                    تمت المعالجة ✓
                  </button>
                </div>
              ))}
            </div>
          )}

          {openCreditsSearch.trim() &&
          filteredOpenCreditsList.length === 0 &&
          filteredOpenManualCreditsForBarber.length === 0 &&
          filteredOpenBarberDisputes.length === 0 ? (
            <div className="py-5 px-4 text-center rounded-xl bg-orange-50/40 dark:bg-zinc-950/60 border border-orange-200/70 dark:border-zinc-800 space-y-2 text-xs">
              <p className="font-bold text-zinc-700 dark:text-zinc-300">
                لا توجد ملفات كريدي مطابقة لـ "{openCreditsSearch.trim()}"
              </p>
              <button
                type="button"
                onClick={() => setOpenCreditsSearch('')}
                className="px-3 py-1 rounded-lg bg-orange-100 hover:bg-orange-200 dark:bg-orange-500/20 text-orange-800 dark:text-orange-200 font-bold text-[11px] cursor-pointer"
              >
                عرض الكل
              </button>
            </div>
          ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 max-h-[60vh] sm:max-h-none overflow-y-auto sm:overflow-visible pe-0.5 sm:pe-0">
            {filteredOpenCreditsList.map((ce) => {
              const effRem = getEffectiveCaisseCreditRemaining(ce);
              const isRepaying = repayingEntryId === ce.id;
              const isReqOpen = settleReqEntryId === ce.id;
              const entryReqs = creditSettlementRequests.filter(
                (r) => r.sourceType === 'caisse' && r.sourceId === ce.id
              );
              const latestReq = entryReqs[0];
              const canEditCredit =
                sessionRole === 'master' ||
                (sessionRole === 'barber' &&
                  matchesCaisseBarber(ce.barberId, ce.barberName, activeBarberId, roster));
              const waUrl = buildCreditWhatsAppReminderUrl({
                clientPhone: ce.clientPhone,
                clientName: ce.clientName,
                amountOwedMAD: effRem,
                creditorName: activeBarberMeta.arName,
                creditDate: ce.date,
                note: ce.note,
                lang,
              });
              return (
                <div
                  key={ce.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => openProfileForCaisseEntry(ce, 'add')}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      openProfileForCaisseEntry(ce, 'add');
                    }
                  }}
                  className="p-2.5 sm:p-3 rounded-xl bg-orange-50/60 dark:bg-zinc-950/80 border border-orange-200/80 dark:border-zinc-800 hover:border-orange-400 dark:hover:border-orange-500/50 cursor-pointer transition-colors space-y-1.5 sm:space-y-2 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-black text-zinc-900 dark:text-white">
                        {ce.clientName || 'زبون'}
                      </span>
                      {ce.clientPhone && (
                        <span dir="ltr" className="font-mono text-zinc-500 dark:text-zinc-400">
                          {ce.clientPhone}
                        </span>
                      )}
                      <span className="text-[11px] font-mono text-zinc-500 dark:text-zinc-400">
                        · {formatDateDMY(ce.date)}
                      </span>
                      {ce.expectedRepaymentDate && (
                        <span className="text-[10px] px-2 py-0.5 rounded-md bg-white dark:bg-zinc-900 border border-orange-200 dark:border-zinc-700 text-orange-700 dark:text-orange-300 font-mono">
                          موعد الأداء: {formatDateDMY(ce.expectedRepaymentDate)}
                        </span>
                      )}
                      {latestReq && (
                        <span
                          className={`text-[10px] px-2 py-0.5 rounded-md font-black border ${
                            latestReq.status === 'pending'
                              ? 'bg-amber-50 dark:bg-amber-500/15 border-amber-300 dark:border-amber-500/40 text-amber-800 dark:text-amber-300'
                              : latestReq.status === 'confirmed'
                              ? 'bg-emerald-50 dark:bg-emerald-500/15 border-emerald-300 dark:border-emerald-500/40 text-emerald-800 dark:text-emerald-300'
                              : 'bg-rose-50 dark:bg-rose-500/15 border-rose-300 dark:border-rose-500/40 text-rose-800 dark:text-rose-300'
                          }`}
                        >
                          {latestReq.status === 'pending'
                            ? `طلب (${latestReq.actionType === 'pay' ? 'خلاص' : 'فك'}: ${latestReq.requestedAmountMAD} MAD) بانتظار المشرف`
                            : latestReq.status === 'confirmed'
                            ? `مؤكد من المشرف: ${latestReq.approvedAmountMAD ?? latestReq.requestedAmountMAD} MAD ✓`
                            : 'تم النفي من المشرف ✕'}
                        </span>
                      )}
                    </div>

                    <div
                      className="flex items-center gap-1.5 flex-wrap"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <span className="font-mono font-black text-orange-700 dark:text-orange-300 tabular-nums me-1">
                        الباقي: {formatMAD(effRem, 'kpi_credits')}
                      </span>
                      <button
                        type="button"
                        onClick={() => openProfileForCaisseEntry(ce, 'add')}
                        className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-zinc-900 border border-orange-200 dark:border-zinc-700 text-zinc-800 dark:text-zinc-200 font-bold text-[11px] inline-flex items-center gap-1 hover:bg-orange-50 dark:hover:bg-zinc-800 cursor-pointer"
                        title="فتح ملف الزبون والسجل الكامل"
                      >
                        <History className="w-3 h-3 text-orange-600" />
                        <span>الملف</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => openProfileForCaisseEntry(ce, 'add')}
                        className="px-2.5 py-1.5 rounded-lg bg-orange-600 hover:bg-orange-500 text-white font-black text-[11px] inline-flex items-center gap-1 cursor-pointer"
                        title="إضافة كريدي جديد لهذا الزبون"
                      >
                        <Plus className="w-3 h-3" />
                        <span>إضافة</span>
                      </button>
                      {waUrl && (
                        <a
                          href={waUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[11px] inline-flex items-center gap-1 shadow-xs transition-colors"
                          title="إرسال تذكير مباشر عبر واتساب"
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                          <span>واتساب</span>
                        </a>
                      )}
                      {canEditCredit && (
                        <button
                          type="button"
                          onClick={() => openEditModalForEntry(ce)}
                          className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-200 font-bold text-[11px] flex items-center gap-1 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                          title="تعديل بيانات ومبلغ الكريدي"
                        >
                          <Edit3 className="w-3 h-3" />
                          <span>تعديل</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setSettleReqEntryId(null);
                          setRepayPaymentMethod('cash');
                          if (isRepaying) {
                            setRepayingEntryId(null);
                          } else {
                            setRepayingEntryId(ce.id);
                            setRepayAmountInput(String(effRem));
                          }
                        }}
                        className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-[11px] cursor-pointer"
                      >
                        خلص الكريدي
                      </button>
                      {sessionRole !== 'master' && (
                        <button
                          type="button"
                          onClick={() => {
                            setRepayingEntryId(null);
                            setSettleReqPaymentMethod('cash');
                            if (isReqOpen) {
                              setSettleReqEntryId(null);
                            } else {
                              setSettleReqEntryId(ce.id);
                              setSettleReqAction('clear');
                              setSettleReqAmountInput(String(effRem));
                              setSettleReqNoteInput('');
                            }
                          }}
                          className="px-2.5 py-1.5 rounded-lg bg-amber-50 dark:bg-amber-500/15 border border-amber-300 dark:border-amber-500/40 text-amber-900 dark:text-amber-200 font-bold text-[11px] cursor-pointer hover:bg-amber-100"
                        >
                          يخلص ولا يفك من الكريدي
                        </button>
                      )}
                    </div>
                  </div>

                  {ce.note && (
                    <div className="text-[11px] text-zinc-600 dark:text-zinc-400">
                      ملاحظة: {ce.note}
                    </div>
                  )}

                  {isRepaying && (
                    <div
                      onClick={(e) => e.stopPropagation()}
                      className="pt-2 border-t border-orange-200/60 dark:border-zinc-800 space-y-2"
                    >
                      <PaymentMethodToggle
                        compact
                        value={repayPaymentMethod}
                        onChange={setRepayPaymentMethod}
                      />
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          type="number"
                          min={1}
                          max={effRem}
                          value={repayAmountInput}
                          onChange={(e) => setRepayAmountInput(e.target.value)}
                          className="w-28 bg-white dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-700 rounded-lg px-2.5 py-1.5 font-mono font-bold text-zinc-900 dark:text-white"
                        />
                        <button
                          type="button"
                          disabled={repayBusy}
                          onClick={() => handleConfirmRepay(ce)}
                          className={`px-3.5 py-1.5 rounded-lg text-white font-black text-xs cursor-pointer ${
                            repayPaymentMethod === 'online_bank'
                              ? 'bg-sky-600 hover:bg-sky-500'
                              : 'bg-emerald-600 hover:bg-emerald-500'
                          }`}
                        >
                          {repayBusy
                            ? '...'
                            : repayPaymentMethod === 'online_bank'
                            ? `تأكيد الأداء أونلاين (كونط حسن)`
                            : `تأكيد الأداء ليوم ${formatDateDMY(businessTodayStr)}`}
                        </button>
                        <button
                          type="button"
                          onClick={() => setRepayingEntryId(null)}
                          className="px-2.5 py-1.5 rounded-lg bg-zinc-200 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 text-xs cursor-pointer"
                        >
                          إلغاء
                        </button>
                      </div>
                    </div>
                  )}

                  {isReqOpen && (
                    <div
                      onClick={(e) => e.stopPropagation()}
                      className="pt-2 border-t border-orange-200/60 dark:border-zinc-800 space-y-2"
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setSettleReqAction('pay');
                            setSettleReqPaymentMethod('cash');
                          }}
                          className={`px-2.5 py-1 rounded-lg border text-[11px] font-black cursor-pointer ${
                            settleReqAction === 'pay'
                              ? 'bg-emerald-600 text-white border-emerald-600'
                              : 'bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-700'
                          }`}
                        >
                          يخلص الكريدي (طلب تأكيد الأداء)
                        </button>
                        <button
                          type="button"
                          onClick={() => setSettleReqAction('clear')}
                          className={`px-2.5 py-1 rounded-lg border text-[11px] font-black cursor-pointer ${
                            settleReqAction === 'clear'
                              ? 'bg-amber-600 text-white border-amber-600'
                              : 'bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-700'
                          }`}
                        >
                          يفك من الكريدي (إسقاط / تسوية للمشرف)
                        </button>
                      </div>
                      {settleReqAction === 'pay' && (
                        <PaymentMethodToggle
                          compact
                          value={settleReqPaymentMethod}
                          onChange={setSettleReqPaymentMethod}
                        />
                      )}
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          type="number"
                          min={1}
                          max={effRem}
                          value={settleReqAmountInput}
                          onChange={(e) => setSettleReqAmountInput(e.target.value)}
                          className="w-28 bg-white dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-700 rounded-lg px-2.5 py-1.5 font-mono font-bold text-zinc-900 dark:text-white"
                        />
                        <input
                          type="text"
                          value={settleReqNoteInput}
                          onChange={(e) => setSettleReqNoteInput(e.target.value)}
                          placeholder="ملاحظة للمشرف حسن (اختيارية)..."
                          className="flex-1 min-w-[160px] bg-white dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-700 rounded-lg px-2.5 py-1.5 text-xs text-zinc-900 dark:text-white"
                        />
                        <button
                          type="button"
                          disabled={settleReqBusy}
                          onClick={() => void handleSubmitCaisseCreditSettlementRequest(ce)}
                          className="px-3.5 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-white font-black text-xs cursor-pointer disabled:opacity-60"
                        >
                          {settleReqBusy ? '...' : 'إرسال للمشرف حسن ✓'}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}

            {filteredOpenManualCreditsForBarber.map((rec) => {
              const effRem = getManualCreditRemainingForBarber(rec, activeBarberId, roster);
              const totalUnifiedRem = getEffectiveManualCreditRemaining(rec);
              const barberBalances = getManualCreditBarberBalances(rec, roster);
              const allPhones = [rec.clientPhone, ...(rec.additionalPhones || [])]
                .map((p) => String(p || '').trim())
                .filter(Boolean);
              const dateLabel = asDateString(rec.creditDate, '') || asIsoString(rec.createdAt, '').slice(0, 10);
              const isManualRepaying = repayingManualId === rec.id;
              const isManualReqOpen = settleReqManualId === rec.id;
              const isTxExpanded = Boolean(expandedCreditTxLogIds[rec.id]);
              const txHistory = Array.isArray(rec.transactions) ? rec.transactions : [];
              const manualReqs = creditSettlementRequests.filter(
                (r) =>
                  r.sourceType === 'manual' &&
                  r.sourceId === rec.id &&
                  (!r.barberId || matchesCaisseBarber(r.barberId, r.barberName, activeBarberId, roster))
              );
              const latestManualReq = manualReqs[0];
              const waUrl = buildCreditWhatsAppReminderUrl({
                clientPhone: allPhones[0] || '',
                clientName: rec.clientName,
                amountOwedMAD: effRem,
                creditorName: activeBarberMeta.arName,
                creditDate: dateLabel,
                note: rec.note,
                lang,
              });
              return (
                <div
                  key={`manual_${rec.id}`}
                  role="button"
                  tabIndex={0}
                  onClick={() => openProfileForManualRecord(rec, 'add')}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      openProfileForManualRecord(rec, 'add');
                    }
                  }}
                  className="p-2.5 sm:p-3 rounded-xl bg-amber-50/60 dark:bg-zinc-950/80 border border-amber-200/90 dark:border-zinc-800 hover:border-amber-400 dark:hover:border-amber-500/50 cursor-pointer transition-colors space-y-1.5 sm:space-y-2 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-black text-zinc-900 dark:text-white">
                        {rec.clientName || 'زبون'}
                      </span>
                      <span className="text-[10px] px-2 py-0.5 rounded-md bg-amber-100 dark:bg-amber-500/20 text-amber-800 dark:text-amber-300 font-bold">
                        سجل الكريدي
                      </span>
                      {Object.keys(barberBalances).length > 1 && (
                        <span className="text-[10px] px-2 py-0.5 rounded-md bg-orange-100 dark:bg-orange-500/20 text-orange-800 dark:text-orange-200 font-bold">
                          ملف موحد ({totalUnifiedRem} MAD عند {Object.keys(barberBalances).length} حلاقين)
                        </span>
                      )}
                      {allPhones.map((ph, idx) => (
                        <span
                          key={`${ph}-${idx}`}
                          dir="ltr"
                          className="font-mono text-zinc-500 dark:text-zinc-400"
                        >
                          {ph}
                        </span>
                      ))}
                      <span className="text-[11px] font-mono text-zinc-500 dark:text-zinc-400">
                        · {formatDateDMY(dateLabel)}
                      </span>
                      {latestManualReq && (
                        <span
                          className={`text-[10px] px-2 py-0.5 rounded-md font-black border ${
                            latestManualReq.status === 'pending'
                              ? 'bg-amber-50 dark:bg-amber-500/15 border-amber-300 dark:border-amber-500/40 text-amber-800 dark:text-amber-300'
                              : latestManualReq.status === 'confirmed'
                              ? 'bg-emerald-50 dark:bg-emerald-500/15 border-emerald-300 dark:border-emerald-500/40 text-emerald-800 dark:text-emerald-300'
                              : 'bg-rose-50 dark:bg-rose-500/15 border-rose-300 dark:border-rose-500/40 text-rose-800 dark:text-rose-300'
                          }`}
                        >
                          {latestManualReq.status === 'pending'
                            ? `طلب (${latestManualReq.actionType === 'pay' ? 'خلاص' : 'فك'}: ${latestManualReq.requestedAmountMAD} MAD) بانتظار المشرف`
                            : latestManualReq.status === 'confirmed'
                            ? `مؤكد من المشرف: ${latestManualReq.approvedAmountMAD ?? latestManualReq.requestedAmountMAD} MAD ✓`
                            : 'تم النفي من المشرف ✕'}
                        </span>
                      )}
                    </div>

                    <div
                      className="flex items-center gap-1.5 flex-wrap"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <span className="font-mono font-black text-orange-700 dark:text-orange-300 tabular-nums me-1">
                        الباقي: {formatMAD(effRem, 'kpi_credits')}
                      </span>
                      <button
                        type="button"
                        onClick={() => openProfileForManualRecord(rec, 'add')}
                        className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-zinc-900 border border-amber-200 dark:border-zinc-700 text-zinc-800 dark:text-zinc-200 font-bold text-[11px] inline-flex items-center gap-1 hover:bg-amber-50 dark:hover:bg-zinc-800 cursor-pointer"
                        title="فتح ملف الزبون والسجل الكامل"
                      >
                        <History className="w-3 h-3 text-orange-600" />
                        <span>الملف</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => openProfileForManualRecord(rec, 'add')}
                        className="px-2.5 py-1.5 rounded-lg bg-orange-600 hover:bg-orange-500 text-white font-black text-[11px] inline-flex items-center gap-1 cursor-pointer"
                        title="إضافة كريدي جديد لهذا الزبون"
                      >
                        <Plus className="w-3 h-3" />
                        <span>إضافة</span>
                      </button>
                      {waUrl && (
                        <a
                          href={waUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[11px] inline-flex items-center gap-1 shadow-xs transition-colors"
                          title="إرسال تذكير مباشر عبر واتساب"
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                          <span>واتساب</span>
                        </a>
                      )}
                      {sessionRole === 'master' ? (
                        <button
                          type="button"
                          onClick={() => {
                            setRepayManualPaymentMethod('cash');
                            if (isManualRepaying) {
                              setRepayingManualId(null);
                            } else {
                              setRepayingManualId(rec.id);
                              setRepayManualAmountInput(String(effRem));
                            }
                          }}
                          className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-[11px] cursor-pointer"
                        >
                          خلص الكريدي
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setSettleReqManualPaymentMethod('cash');
                            if (isManualReqOpen) {
                              setSettleReqManualId(null);
                            } else {
                              setSettleReqManualId(rec.id);
                              setSettleReqManualAction('pay');
                              setSettleReqManualAmountInput(String(effRem));
                              setSettleReqManualNoteInput('');
                            }
                          }}
                          className="px-2.5 py-1.5 rounded-lg bg-amber-50 dark:bg-amber-500/15 border border-amber-300 dark:border-amber-500/40 text-amber-900 dark:text-amber-200 font-bold text-[11px] cursor-pointer hover:bg-amber-100"
                        >
                          يخلص ولا يفك من الكريدي
                        </button>
                      )}
                    </div>
                  </div>

                  {rec.note && (
                    <div className="text-[11px] text-zinc-600 dark:text-zinc-400">
                      ملاحظة: {rec.note}
                    </div>
                  )}

                  {txHistory.length > 0 && (
                    <div onClick={(e) => e.stopPropagation()}>
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedCreditTxLogIds((prev) => ({
                            ...prev,
                            [rec.id]: !prev[rec.id],
                          }))
                        }
                        className="text-[11px] font-bold text-amber-800 dark:text-amber-300 inline-flex items-center gap-1 cursor-pointer hover:underline"
                      >
                        <History className="w-3 h-3" />
                        <span>
                          {isTxExpanded
                            ? `إخفاء سجل العمليات (${txHistory.length}) ▴`
                            : `عرض سجل العمليات (${txHistory.length}) ▾`}
                        </span>
                      </button>
                      {isTxExpanded && (
                        <div className="mt-1.5 space-y-1 border-t border-amber-200/70 dark:border-zinc-800 pt-1.5">
                          {txHistory.slice(0, 10).map((tx) => (
                            <div
                              key={tx.id}
                              className="flex flex-wrap items-center justify-between gap-2 text-[10.5px] px-2 py-1 rounded-lg bg-white/80 dark:bg-zinc-900/70 border border-amber-100 dark:border-zinc-800"
                            >
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span
                                  className={`px-1.5 py-0.5 rounded font-black ${
                                    tx.type === 'add'
                                      ? 'bg-orange-100 dark:bg-orange-500/20 text-orange-800 dark:text-orange-200'
                                      : tx.type === 'payment'
                                      ? 'bg-emerald-100 dark:bg-emerald-500/20 text-emerald-800 dark:text-emerald-200'
                                      : 'bg-zinc-200 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300'
                                  }`}
                                >
                                  {tx.type === 'add'
                                    ? `+${tx.amountMAD} MAD`
                                    : tx.type === 'payment'
                                    ? `أداء -${tx.amountMAD} MAD`
                                    : tx.type === 'clear'
                                    ? `فك -${tx.amountMAD} MAD`
                                    : `تعديل ${tx.amountMAD} MAD`}
                                </span>
                                <span className="font-bold text-zinc-700 dark:text-zinc-300">
                                  {tx.barberName}
                                </span>
                                {tx.note && (
                                  <span className="text-zinc-500 dark:text-zinc-400">
                                    · {tx.note}
                                  </span>
                                )}
                              </div>
                              <span className="font-mono text-zinc-400">{formatDateDMY(tx.date)}</span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {isManualRepaying && sessionRole === 'master' && (
                    <div
                      onClick={(e) => e.stopPropagation()}
                      className="pt-2 border-t border-amber-200/60 dark:border-zinc-800 space-y-2"
                    >
                      <PaymentMethodToggle
                        compact
                        value={repayManualPaymentMethod}
                        onChange={setRepayManualPaymentMethod}
                      />
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          type="number"
                          min={1}
                          max={effRem}
                          value={repayManualAmountInput}
                          onChange={(e) => setRepayManualAmountInput(e.target.value)}
                          className="w-28 bg-white dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-700 rounded-lg px-2.5 py-1.5 font-mono font-bold text-zinc-900 dark:text-white"
                        />
                        <button
                          type="button"
                          disabled={repayManualBusy}
                          onClick={() => void handleConfirmManualCreditRepay(rec)}
                          className={`px-3.5 py-1.5 rounded-lg text-white font-black text-xs cursor-pointer ${
                            repayManualPaymentMethod === 'online_bank'
                              ? 'bg-sky-600 hover:bg-sky-500'
                              : 'bg-emerald-600 hover:bg-emerald-500'
                          }`}
                        >
                          {repayManualBusy
                            ? '...'
                            : repayManualPaymentMethod === 'online_bank'
                            ? 'تأكيد الأداء أونلاين (الكونط) ✓'
                            : 'تأكيد الأداء ✓'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setRepayingManualId(null)}
                          className="px-2.5 py-1.5 rounded-lg bg-zinc-200 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 text-xs cursor-pointer"
                        >
                          إلغاء
                        </button>
                      </div>
                    </div>
                  )}

                  {isManualReqOpen && sessionRole !== 'master' && (
                    <div
                      onClick={(e) => e.stopPropagation()}
                      className="pt-2 border-t border-amber-200/60 dark:border-zinc-800 space-y-2"
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setSettleReqManualAction('pay');
                            setSettleReqManualPaymentMethod('cash');
                          }}
                          className={`px-2.5 py-1 rounded-lg border text-[11px] font-black cursor-pointer ${
                            settleReqManualAction === 'pay'
                              ? 'bg-emerald-600 text-white border-emerald-600'
                              : 'bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-700'
                          }`}
                        >
                          يخلص الكريدي (طلب تأكيد الأداء)
                        </button>
                        <button
                          type="button"
                          onClick={() => setSettleReqManualAction('clear')}
                          className={`px-2.5 py-1 rounded-lg border text-[11px] font-black cursor-pointer ${
                            settleReqManualAction === 'clear'
                              ? 'bg-amber-600 text-white border-amber-600'
                              : 'bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-700'
                          }`}
                        >
                          يفك من الكريدي (إسقاط / تسوية للمشرف)
                        </button>
                      </div>
                      {settleReqManualAction === 'pay' && (
                        <PaymentMethodToggle
                          compact
                          value={settleReqManualPaymentMethod}
                          onChange={setSettleReqManualPaymentMethod}
                        />
                      )}
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          type="number"
                          min={1}
                          max={effRem}
                          value={settleReqManualAmountInput}
                          onChange={(e) => setSettleReqManualAmountInput(e.target.value)}
                          className="w-28 bg-white dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-700 rounded-lg px-2.5 py-1.5 font-mono font-bold text-zinc-900 dark:text-white"
                        />
                        <input
                          type="text"
                          value={settleReqManualNoteInput}
                          onChange={(e) => setSettleReqManualNoteInput(e.target.value)}
                          placeholder="ملاحظة للمشرف حسن (اختيارية)..."
                          className="flex-1 min-w-[160px] bg-white dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-700 rounded-lg px-2.5 py-1.5 text-xs text-zinc-900 dark:text-white"
                        />
                        <button
                          type="button"
                          disabled={settleReqManualBusy}
                          onClick={() => void handleSubmitManualCreditSettlementRequest(rec)}
                          className="px-3.5 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-white font-black text-xs cursor-pointer disabled:opacity-60"
                        >
                          {settleReqManualBusy ? '...' : 'إرسال للمشرف حسن ✓'}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
          )}
            </div>
          )}
        </div>
      )}

      {/* Master Admin Only: Pending Caisse Operations Edit/Delete Requests Queue */}
      {sessionRole === 'master' && pendingEntryRequests.length > 0 && (
        <div className="p-3 sm:p-4 rounded-2xl bg-amber-50/80 dark:bg-amber-950/30 border-2 border-amber-300 dark:border-amber-500/45 space-y-2.5 text-xs shadow-xs">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <span className="font-black text-amber-950 dark:text-amber-200 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
              <span>طلبات تعديل وحذف العمليات — بانتظار موافقة حسن ({pendingEntryRequests.length})</span>
            </span>
          </div>
          <div className="space-y-2">
            {pendingEntryRequests.map((req) => {
              const bMeta = getCaisseBarberMeta(req.barberId, roster);
              const isBusy = requestReviewBusyId === req.id;
              const isTransferReq = Boolean(
                req.requestKind === 'edit' &&
                  req.proposedBarberId &&
                  req.proposedBarberId !== req.barberId
              );
              const toMeta =
                isTransferReq && req.proposedBarberId
                  ? getCaisseBarberMeta(req.proposedBarberId, roster)
                  : null;
              return (
                <div
                  key={req.id}
                  className="p-3 rounded-xl bg-white dark:bg-zinc-900 border border-amber-200 dark:border-amber-500/35 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span
                        className={`px-2 py-0.5 rounded-md text-[10px] font-black border ${
                          req.requestKind === 'delete'
                            ? 'bg-rose-50 text-rose-800 border-rose-200 dark:bg-rose-500/15 dark:text-rose-300'
                            : isTransferReq
                            ? 'bg-indigo-50 text-indigo-800 border-indigo-200 dark:bg-indigo-500/15 dark:text-indigo-300'
                            : 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-500/15 dark:text-amber-300'
                        }`}
                      >
                        {req.requestKind === 'delete'
                          ? 'طلب حذف'
                          : isTransferReq
                          ? 'طلب تحويل'
                          : 'طلب تعديل'}
                      </span>
                      <span className="font-black text-zinc-900 dark:text-white">{bMeta.arName}</span>
                      <span className="text-[10.5px] font-mono text-zinc-500">{req.entryDate}</span>
                      <span className="text-[10.5px] text-zinc-500">· من: {req.requestedByName}</span>
                    </div>
                    {isTransferReq && toMeta && (
                      <div className="text-[11px] font-black text-indigo-700 dark:text-indigo-300">
                        تحويل من {bMeta.arName} ← {toMeta.arName}
                      </div>
                    )}
                    <div className="text-[11px] text-zinc-700 dark:text-zinc-300 font-mono">
                      الأصل: <strong>{req.originalAmountMAD} MAD</strong>
                      {req.requestKind === 'edit' &&
                        !isTransferReq &&
                        req.proposedAmountMAD !== undefined && (
                        <>
                          {' '}→ المطلوب: <strong className="text-emerald-700 dark:text-emerald-300">{req.proposedAmountMAD} MAD</strong>
                        </>
                      )}
                      {req.originalNote ? ` · (${req.originalNote})` : ''}
                      {req.proposedNote && req.proposedNote !== req.originalNote
                        ? ` → (${req.proposedNote})`
                        : ''}
                    </div>
                    {req.reason && (
                      <div className="text-[11px] text-amber-900 dark:text-amber-300 font-bold">
                        السبب: {req.reason}
                      </div>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={async () => {
                        setRequestReviewBusyId(req.id);
                        try {
                          await approveCaisseEntryChangeRequest({
                            request: req,
                            entry: entries.find((e) => e.id === req.entryId),
                            reviewedBy: staffName,
                            rosterMembers: roster,
                          });
                          showToast(
                            req.requestKind === 'delete'
                              ? 'تم حذف العملية والموافقة على الطلب ✓'
                              : isTransferReq
                              ? 'تم تحويل العملية والموافقة على الطلب ✓'
                              : 'تم تعديل العملية والموافقة على الطلب ✓',
                            '',
                            'success'
                          );
                        } catch (err) {
                          console.error('Failed to approve caisse entry request:', err);
                          showToast('تعذر تنفيذ الموافقة', '', 'warning');
                        } finally {
                          setRequestReviewBusyId(null);
                        }
                      }}
                      className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-black text-[11px] cursor-pointer disabled:opacity-60"
                    >
                      {isBusy ? '...' : 'موافقة وتطبيق ✓'}
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={async () => {
                        setRequestReviewBusyId(req.id);
                        try {
                          await rejectCaisseEntryChangeRequest({
                            requestId: req.id,
                            reviewedBy: staffName,
                          });
                          showToast('تم رفض الطلب', '', 'info');
                        } catch (err) {
                          console.error('Failed to reject caisse entry request:', err);
                          showToast('تعذر رفض الطلب', '', 'warning');
                        } finally {
                          setRequestReviewBusyId(null);
                        }
                      }}
                      className="px-2.5 py-1.5 rounded-lg bg-zinc-100 hover:bg-zinc-200 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-200 font-bold text-[11px] cursor-pointer disabled:opacity-60"
                    >
                      رفض ✕
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Compact Single-Line Expandable Transaction Log (Collapsed by Default for Hassan in Caisse) */}
      <div className={`p-2.5 sm:p-4 rounded-xl sm:rounded-2xl border space-y-2 sm:space-y-3 ${activeTone.cardSurfaceClass} ${activeTone.topAccentClass} ${activeTone.borderLeftClass}`}>
        <button
          type="button"
          onClick={() => setTxLogExpanded((prev) => !prev)}
          aria-expanded={txLogExpanded}
          className={`w-full flex flex-wrap items-center justify-between gap-2 text-start cursor-pointer group rounded-xl p-1 -m-1 hover:bg-zinc-100/70 dark:hover:bg-zinc-800/40 transition-colors ${
            txLogExpanded ? 'pb-2 sm:pb-2.5 border-b border-zinc-200/70 dark:border-zinc-800 rounded-b-none' : ''
          }`}
        >
          <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap min-w-0">
            <History className="w-4 h-4 text-zinc-700 dark:text-zinc-300 shrink-0" />
            <span className="text-xs sm:text-sm font-black text-zinc-900 dark:text-white">
              سجل العمليات
            </span>
            <span className={`px-2 py-0.5 rounded-md text-[10px] font-black border ${activeTone.badgeClass}`}>
              {activeBarberMeta.arName}
            </span>
            <span className="text-xs font-mono font-bold text-zinc-500 dark:text-zinc-400 tabular-nums">
              ({visibleEntries.length})
            </span>
          </div>

          <span className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-zinc-100 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-[10.5px] sm:text-[11px] font-bold text-zinc-700 dark:text-zinc-200 group-hover:bg-zinc-200/80 dark:group-hover:bg-zinc-700/80 transition-colors shrink-0">
            <span>{txLogExpanded ? 'إخفاء' : 'عرض السجل'}</span>
            {txLogExpanded ? (
              <ChevronUp className="w-3.5 h-3.5" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5" />
            )}
          </span>
        </button>

        {txLogExpanded && (
          <div className="space-y-2 sm:space-y-3 pt-0.5 sm:pt-1">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 flex-1 min-w-[200px]">
                <ClearableSearchInput
                  value={txLogSearch}
                  onChange={setTxLogSearch}
                  placeholder="بحث في السجل بالاسم أو الهاتف أو الملاحظة..."
                  className="w-full sm:w-72"
                />
                {sessionRole === 'barber' && (
                  <p className="text-[10px] text-zinc-500 dark:text-zinc-400">
                    الأرشيف الشخصي يعرض آخر شهرين فقط (من {formatDateDMY(twoMonthsCutoffDate)}) — الكريدي المفتوح يبقى ظاهراً دائماً حتى الأداء.
                  </p>
                )}
              </div>

              <div className="flex items-center gap-1 bg-zinc-100 dark:bg-zinc-950 p-1 rounded-xl text-[10.5px] sm:text-[11px] font-bold overflow-x-auto max-w-full whitespace-nowrap">
                {(
                  (sessionRole === 'caisse'
                    ? [
                        { id: 'open_daily', label: `الدورة اليومية (${activeBarberOpenDailyStats.entryCount})` },
                        { id: 'day', label: selectedDate === businessTodayStr ? `تاريخ اليوم (${formatDateDMY(selectedDate)})` : formatDateDMY(selectedDate) },
                        { id: 'all', label: 'الأحدث' },
                      ]
                    : [
                        { id: 'open_daily', label: `الدورة اليومية (${activeBarberOpenDailyStats.entryCount})` },
                        { id: 'day', label: selectedDate === businessTodayStr ? `تاريخ اليوم (${formatDateDMY(selectedDate)})` : formatDateDMY(selectedDate) },
                        { id: 'cycle', label: 'الشهرية المفتوحة' },
                        { id: 'all', label: 'الأحدث' },
                      ]) as ReadonlyArray<{ id: 'open_daily' | 'day' | 'cycle' | 'all'; label: string }>
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setTxScopeFilter(tab.id)}
                    className={`px-2 sm:px-2.5 py-1 rounded-lg transition-colors cursor-pointer shrink-0 ${
                      (sessionRole === 'caisse' && txScopeFilter === 'cycle' ? 'open_daily' : txScopeFilter) ===
                      tab.id
                        ? 'bg-white dark:bg-zinc-800 text-zinc-900 dark:text-white shadow-xs'
                        : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            {filteredVisibleEntries.length === 0 ? (
              <div className="py-6 sm:py-8 text-center text-xs text-zinc-500 dark:text-zinc-400 space-y-2">
                <p>
                  {txLogSearch.trim()
                    ? `لا توجد عمليات مطابقة للبحث "${txLogSearch.trim()}".`
                    : 'لا توجد عمليات مسجلة في هذا العرض بعد.'}
                </p>
                {txLogSearch.trim() && (
                  <button
                    type="button"
                    onClick={() => setTxLogSearch('')}
                    className="px-3 py-1 rounded-lg bg-zinc-100 hover:bg-zinc-200 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-200 font-bold text-[11px] cursor-pointer"
                  >
                    إعادة عرض الكل
                  </button>
                )}
              </div>
            ) : (
              <div className="divide-y divide-zinc-100 dark:divide-zinc-800/80 max-h-[54vh] sm:max-h-none overflow-y-auto sm:overflow-visible pe-0.5 sm:pe-0">
            {filteredVisibleEntries.map((entry) => {
              const badge = formatEntryTypeBadge(entry.type, entry.adjustmentDirection, entry.note);
              const isExpanded = Boolean(expandedEntryIds[entry.id]);
              const pendingReq = pendingEntryRequestByEntryId.get(entry.id);
              const isCarriedOverCreditEntry =
                entry.type === 'barber_adjustment' &&
                entry.adjustmentDirection !== 'debit' &&
                !isNegativeClearAdjustmentNote(entry.note);
              const primaryLabel =
                entry.serviceNames && entry.serviceNames.length > 0
                  ? entry.serviceNames.join(' + ')
                  : isCarriedOverCreditEntry
                  ? `رصيد مدوّر من الشهر الفايت — داز ليه وبقى ليه حتى يبغيه`
                  : entry.clientName && isClientDepositEntryType(entry.type)
                  ? `${entry.clientName}${stripLoyaltyNoteTag(entry.note) ? ` · ${stripLoyaltyNoteTag(entry.note)}` : ''}`
                  : stripLoyaltyNoteTag(entry.note) || entry.clientName || badge.label;
              const timePart = formatTimeHM(getAuthoritativeCaisseEntryIso(entry));
              const isNegativeAmount =
                entry.type === 'expense' ||
                entry.type === 'float_return' ||
                (entry.type === 'barber_adjustment' && entry.adjustmentDirection === 'debit');

              return (
                <div key={entry.id} className="py-1.5 sm:py-2 first:pt-0 last:pb-0">
                  {/* Single-Line Compact Row */}
                  <div
                    role="button"
                    tabIndex={0}
                    onClick={() => toggleEntryExpanded(entry.id)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        toggleEntryExpanded(entry.id);
                      }
                    }}
                    className="w-full min-h-[38px] sm:min-h-[42px] px-1.5 sm:px-2.5 py-1.5 sm:py-2 rounded-xl hover:bg-zinc-50 dark:hover:bg-zinc-800/50 flex items-center justify-between gap-2 text-start transition-colors cursor-pointer"
                  >
                    <div className="flex items-center gap-2 min-w-0 flex-1 flex-wrap">
                      <span
                        className={`px-2 py-0.5 rounded-md text-[10px] font-bold border shrink-0 ${badge.cls}`}
                      >
                        {badge.label}
                      </span>
                      {pendingReq && (
                        <span className="px-1.5 py-0.5 rounded-md bg-amber-100 dark:bg-amber-500/20 text-amber-900 dark:text-amber-300 border border-amber-300 dark:border-amber-500/40 text-[10px] font-black shrink-0">
                          قيد مراجعة حسن (
                          {pendingReq.requestKind === 'delete'
                            ? 'حذف'
                            : pendingReq.proposedBarberId &&
                              pendingReq.proposedBarberId !== pendingReq.barberId
                            ? 'تحويل'
                            : 'تعديل'}
                          )
                        </span>
                      )}
                      {renderEntryOriginBadge(entry)}
                      <span className="text-xs font-bold text-zinc-900 dark:text-zinc-100 truncate">
                        {primaryLabel}
                      </span>
                      {Number(entry.creditRemainingMAD) > 0 && entry.creditStatus !== 'paid' && (
                        <span className="px-1.5 py-0.5 rounded bg-orange-100 dark:bg-orange-500/20 text-orange-800 dark:text-orange-300 text-[10px] font-mono font-bold shrink-0">
                          كريدي {maskNum(entry.creditRemainingMAD)}
                        </span>
                      )}
                      {isCaisseEntryClockSkewed(entry) && (
                        <span
                          title={formatClockSkewRefNote(entry)}
                          className="px-1.5 py-0.5 rounded bg-orange-50 dark:bg-orange-950/35 border border-orange-200 dark:border-orange-500/35 text-orange-800 dark:text-orange-300 text-[9.5px] font-mono font-bold shrink-0"
                        >
                          {formatClockSkewRefNote(entry)}
                        </span>
                      )}
                      <span className="text-[10px] font-mono text-zinc-400 shrink-0 hidden sm:inline">
                        {formatDateDMY(getAuthoritativeCaisseEntryDate(entry))} · {timePart}
                      </span>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {canTransferEntry(entry) && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            triggerEntryAction(entry, 'transfer');
                          }}
                          className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-500/35 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 text-[10px] font-bold cursor-pointer"
                          title="تحويل العملية (ترونسفير) لحلاق آخر"
                        >
                          <ArrowRightLeft className="w-3 h-3" />
                          <span>ترونسفير</span>
                        </button>
                      )}
                      <span
                        dir="ltr"
                        className={`text-xs sm:text-sm font-black font-mono tabular-nums ${
                          isNegativeAmount
                            ? 'text-rose-700 dark:text-rose-400'
                            : isClientDepositEntryType(entry.type)
                            ? 'text-teal-700 dark:text-teal-300'
                            : 'text-emerald-700 dark:text-emerald-400'
                        }`}
                      >
                        {badge.sign}
                        {formatMAD(entry.amountPaidMAD)}
                      </span>
                      {isExpanded ? (
                        <ChevronUp className="w-3.5 h-3.5 text-zinc-400" />
                      ) : (
                        <ChevronDown className="w-3.5 h-3.5 text-zinc-400" />
                      )}
                    </div>
                  </div>

                  {/* Expanded Row Details */}
                  {isExpanded && (
                    <div className="mt-1.5 mx-2 p-3 rounded-xl bg-zinc-50 dark:bg-zinc-950/90 border border-zinc-200 dark:border-zinc-800 space-y-2 text-[11px]">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-zinc-600 dark:text-zinc-400">
                        <span>
                          التاريخ الفعلي:{' '}
                          <strong className="font-mono text-zinc-900 dark:text-white">
                            {formatDateDMY(getAuthoritativeCaisseEntryDate(entry))}
                          </strong>{' '}
                          · {timePart}
                        </span>
                        <span>
                          سجله: <strong className="text-zinc-900 dark:text-white">{entry.createdByName}</strong>
                        </span>
                      </div>

                      {isCaisseEntryClockSkewed(entry) && (
                        <div className="p-2 rounded-lg bg-orange-50 dark:bg-orange-950/30 border border-orange-200 dark:border-orange-500/35 text-[10.5px] space-y-0.5">
                          <div className="font-black text-orange-800 dark:text-orange-300">
                            ⚠️ {formatClockSkewRefNote(entry)} — مُعتمد: وقت السيرفر
                          </div>
                          <div className="flex flex-wrap items-center gap-x-4 gap-y-0.5 font-mono text-zinc-700 dark:text-zinc-300">
                            <span>
                              وقت الحاسوب / الجهاز:{' '}
                              <strong className="text-orange-700 dark:text-orange-300">
                                {entry.date}
                                {entry.deviceClockISO ? ` (${entry.deviceClockISO.slice(11, 19)})` : entry.createdAt ? ` (${entry.createdAt.slice(11, 19)})` : ''}
                              </strong>
                            </span>
                            <span>
                              وقت السيرفر:{' '}
                              <strong className="text-emerald-700 dark:text-emerald-300">
                                {entry.firestoreServerCreatedAt
                                  ? `${getAuthoritativeCaisseEntryDate(entry)} (${entry.firestoreServerCreatedAt.slice(11, 19)})`
                                  : getAuthoritativeCaisseEntryDate(entry)}
                              </strong>
                            </span>
                          </div>
                        </div>
                      )}

                      {entry.serviceNames && entry.serviceNames.length > 0 && (
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Scissors className="w-3 h-3 text-zinc-400" />
                          {entry.serviceNames.map((sn, i) => (
                            <span
                              key={i}
                              className="px-2 py-0.5 rounded-md bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 text-zinc-800 dark:text-zinc-200 font-semibold"
                            >
                              {sn}
                            </span>
                          ))}
                        </div>
                      )}

                      {(entry.clientName || entry.clientPhone) && (
                        <div className="flex items-center gap-2 text-zinc-700 dark:text-zinc-300">
                          <User className="w-3.5 h-3.5 text-zinc-400" />
                          <span>{entry.clientName || 'زبون'}</span>
                          {entry.clientPhone && (
                            <span dir="ltr" className="font-mono text-zinc-500">
                              {entry.clientPhone}
                            </span>
                          )}
                        </div>
                      )}

                      {isClientDepositEntryType(entry.type) && (
                        <div className="p-2 rounded-lg bg-teal-50 dark:bg-teal-950/30 border border-teal-200 dark:border-teal-500/35 text-teal-900 dark:text-teal-200 font-bold">
                          فلوسو (رصيد الزبون — أمانة): مضاف في المجر/البنك بدون احتسابه كمدخول حلاقة.
                        </div>
                      )}

                      {Number(entry.creditAmountMAD) > 0 && (
                        <div className="text-orange-700 dark:text-orange-300 font-mono">
                          الإجمالي المتفق عليه: {formatMAD(entry.expectedAmountMAD)} · أصل الكريدي:{' '}
                          {formatMAD(entry.creditAmountMAD)} · الباقي: {formatMAD(entry.creditRemainingMAD)}
                        </div>
                      )}

                      {(Number(entry.loyaltyPointsRedeemed) > 0 || Number(entry.loyaltyDiscountMAD) > 0) && (
                        <div className="inline-flex flex-wrap items-center gap-1.5 px-2 py-1 rounded-lg bg-amber-50 dark:bg-amber-950/35 border border-amber-300 dark:border-amber-500/40 text-amber-900 dark:text-amber-200 font-mono font-bold text-[11px]">
                          <Coins className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                          <span>
                            {Number(entry.loyaltyPointsRedeemed) > 0
                              ? `-${entry.loyaltyPointsRedeemed} pts`
                              : ''}
                            {Number(entry.loyaltyPointsRedeemed) > 0 && Number(entry.loyaltyDiscountMAD) > 0
                              ? ' · '
                              : ''}
                            {Number(entry.loyaltyDiscountMAD) > 0
                              ? `-${formatMAD(entry.loyaltyDiscountMAD || 0)}`
                              : ''}
                          </span>
                          {entry.loyaltyRewardLabel && (
                            <span className="font-sans text-[10px] opacity-80">
                              ({entry.loyaltyRewardLabel})
                            </span>
                          )}
                        </div>
                      )}

                      {stripLoyaltyNoteTag(entry.note) && (
                        <div className="text-zinc-600 dark:text-zinc-300">
                          ملاحظة: {stripLoyaltyNoteTag(entry.note)}
                        </div>
                      )}

                      {isCarriedOverCreditEntry && (
                        <div className="p-2 rounded-lg bg-amber-50/90 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-500/35 text-amber-950 dark:text-amber-200 font-bold">
                          توضيح المصدر: رصيد مدوّر من الشهر الفايت — داز{' '}
                          {isViewingOwnAccount ? 'ليك وبقى ليك' : `لـ ${activeBarberMeta.arName} وبقى ليه`}{' '}
                          في الحساب حتى {isViewingOwnAccount ? 'تبغيه' : 'يبغيه'}.
                        </div>
                      )}

                      {/* Edit, Transfer, Delete & Caisse/Barber Change Request Actions */}
                      <div className="pt-2 border-t border-zinc-200 dark:border-zinc-800 flex flex-wrap items-center justify-end gap-2">
                        {(sessionRole === 'master' ||
                          isHassanSelectedInCaisse ||
                          (sessionRole === 'barber' &&
                            entry.barberId === activeBarberId &&
                            (entry.type === 'income' ||
                              Number(entry.creditAmountMAD) > 0 ||
                              Number(entry.creditRemainingMAD) > 0))) && (
                          <button
                            type="button"
                            onClick={() => {
                              if (sessionRole === 'master' || isHassanSelectedInCaisse) {
                                triggerEntryAction(entry, 'edit');
                              } else {
                                openEditModalForEntry(entry);
                              }
                            }}
                            className="px-2.5 py-1 rounded-lg bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-zinc-800 dark:text-zinc-200 font-bold flex items-center gap-1 cursor-pointer"
                          >
                            <Edit3 className="w-3 h-3" />
                            <span>تعديل</span>
                          </button>
                        )}
                        {canTransferEntry(entry) && (
                          <button
                            type="button"
                            onClick={() => triggerEntryAction(entry, 'transfer')}
                            className="px-2.5 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-500/35 text-indigo-700 dark:text-indigo-300 font-bold flex items-center gap-1 cursor-pointer hover:bg-indigo-100"
                          >
                            <ArrowRightLeft className="w-3 h-3" />
                            <span>تحويل / ترونسفير</span>
                          </button>
                        )}
                        {(sessionRole === 'master' || isHassanSelectedInCaisse) && (
                          <button
                            type="button"
                            onClick={() => triggerEntryAction(entry, 'delete')}
                            className="px-2.5 py-1 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-500/30 text-rose-700 dark:text-rose-300 font-bold flex items-center gap-1 cursor-pointer"
                          >
                            <Trash2 className="w-3 h-3" />
                            <span>حذف</span>
                          </button>
                        )}
                        {sessionRole !== 'master' && !isHassanSelectedInCaisse && !pendingReq && (
                          <>
                            <button
                              type="button"
                              onClick={() => openEntryRequestModal(entry, 'edit')}
                              className="px-2.5 py-1 rounded-lg bg-amber-50 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-500/40 text-amber-800 dark:text-amber-300 font-bold flex items-center gap-1 cursor-pointer hover:bg-amber-100"
                            >
                              <Edit3 className="w-3 h-3" />
                              <span>طلب تعديل</span>
                            </button>
                            {!isFloatEntryType(entry.type) && (
                              <button
                                type="button"
                                onClick={() => openEntryRequestModal(entry, 'transfer')}
                                className="px-2.5 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-500/35 text-indigo-700 dark:text-indigo-300 font-bold flex items-center gap-1 cursor-pointer hover:bg-indigo-100"
                              >
                                <ArrowRightLeft className="w-3 h-3" />
                                <span>طلب تحويل</span>
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => openEntryRequestModal(entry, 'delete')}
                              className="px-2.5 py-1 rounded-lg bg-rose-50 dark:bg-rose-950/35 border border-rose-200 dark:border-rose-500/35 text-rose-700 dark:text-rose-300 font-bold flex items-center gap-1 cursor-pointer hover:bg-rose-100"
                            >
                              <Trash2 className="w-3 h-3" />
                              <span>طلب حذف</span>
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Entry & Credit Edit Modal (Master Admin / PIN-verified Hassan full edit & delete + owning Barber credit edit) */}
      {editingEntry &&
        (sessionRole === 'master' ||
          (isHassanSelectedInCaisse && hassanPinVerifiedInCaisse) ||
          (sessionRole === 'barber' && editingEntry.barberId === activeBarberId)) && (
        <ModalPortal>
          <div className="fixed inset-0 z-[110] flex items-center justify-center p-4 sb-modal-backdrop">
            <form
              onSubmit={handleSaveEntryEdit}
              className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl bg-white dark:bg-[#141720] border border-stone-200 dark:border-zinc-800 p-5 sm:p-6 space-y-4 shadow-2xl text-xs"
            >
            <div className="flex items-center justify-between border-b border-zinc-100 dark:border-zinc-800 pb-2.5">
              <span className="font-black text-sm text-zinc-900 dark:text-white flex items-center gap-2">
                <Edit3 className="w-4 h-4 text-amber-500" />
                <span>تعديل بيانات العملية والكريدي</span>
              </span>
              <button
                type="button"
                onClick={() => setEditingEntry(null)}
                className="p-1 text-zinc-400 hover:text-zinc-900 dark:hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {(sessionRole === 'master' || (isHassanSelectedInCaisse && hassanPinVerifiedInCaisse)) && (
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-zinc-600 dark:text-zinc-400 mb-1">
                    الحلاق / الحساب
                  </label>
                  <select
                    value={isFloatEntryType(editType) ? 'hassan' : editBarberId}
                    disabled={isFloatEntryType(editType)}
                    onChange={(e) => setEditBarberId(e.target.value)}
                    className="w-full bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 rounded-xl px-3 py-2 font-bold text-zinc-900 dark:text-white disabled:opacity-65"
                  >
                    {allCaisseBarbers.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.arName}
                      </option>
                    ))}
                  </select>
                  {isFloatEntryType(editType) && (
                    <span className="block mt-1 text-[10px] font-bold text-amber-700 dark:text-amber-300">
                      الصرف مسجل دائماً لحساب حسن ايت بومليك
                    </span>
                  )}
                </div>
                <div>
                  <label className="block font-bold text-zinc-600 dark:text-zinc-400 mb-1">
                    نوع العملية
                  </label>
                  <select
                    value={editType}
                    onChange={(e) => {
                      const nextType = e.target.value as CaisseEntryType;
                      setEditType(nextType);
                      if (isFloatEntryType(nextType)) {
                        setEditBarberId('hassan');
                      }
                    }}
                    className="w-full bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 rounded-xl px-3 py-2 font-bold text-zinc-900 dark:text-white"
                  >
                    <option value="income">مدخول (+)</option>
                    <option value="client_deposit">فلوسو / رصيد الزبون (+)</option>
                    <option value="expense">سحب / مصروف (−)</option>
                    <option value="barber_balance_return">إرجاع سحب / إضافة للرصيد (+)</option>
                    <option value="credit_repayment">خلاص كريدي (+)</option>
                    <option value="float_adjustment">إضافة صرف (+)</option>
                    <option value="float_return">إرجاع صرف (−)</option>
                    <option value="barber_adjustment">تسوية رصيد حلاق معزولة (±)</option>
                  </select>
                </div>
              </div>
            )}

            {(sessionRole === 'master' || (isHassanSelectedInCaisse && hassanPinVerifiedInCaisse)) &&
              editType === 'barber_adjustment' && (
              <div className="p-3 rounded-xl bg-indigo-50/70 dark:bg-indigo-950/25 border border-indigo-200 dark:border-indigo-500/35 space-y-2">
                <div className="text-[11px] font-bold text-indigo-900 dark:text-indigo-200">
                  تسوية معزولة للحلاق المختار فقط (لا تغير حصة المحل أو المجر العام أو باقي الحلاقين):
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setEditAdjustmentDirection('credit')}
                    className={`px-3 py-2 rounded-xl border font-black text-xs cursor-pointer ${
                      editAdjustmentDirection === 'credit'
                        ? 'bg-emerald-600 text-white border-emerald-600'
                        : 'bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-700'
                    }`}
                  >
                    + إضافة / مسح دين عن الحلاق
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditAdjustmentDirection('debit')}
                    className={`px-3 py-2 rounded-xl border font-black text-xs cursor-pointer ${
                      editAdjustmentDirection === 'debit'
                        ? 'bg-rose-600 text-white border-rose-600'
                        : 'bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-700'
                    }`}
                  >
                    − خصم / دين على الحلاق
                  </button>
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-bold text-zinc-600 dark:text-zinc-400 mb-1">
                  المبلغ المؤدى (MAD)
                </label>
                <input
                  type="number"
                  min={0}
                  step="any"
                  value={editPaid}
                  onChange={(e) => setEditPaid(e.target.value)}
                  className="w-full bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 rounded-xl px-3 py-2 font-mono font-bold text-zinc-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block font-bold text-orange-700 dark:text-orange-300 mb-1">
                  الكريدي المتبقي (MAD)
                </label>
                <input
                  type="number"
                  min={0}
                  step="any"
                  value={editCreditRem}
                  onChange={(e) => setEditCreditRem(e.target.value)}
                  disabled={editType !== 'income' && editType !== 'credit_repayment'}
                  className="w-full bg-zinc-50 dark:bg-zinc-900 border border-orange-300 dark:border-orange-500/40 rounded-xl px-3 py-2 font-mono font-black text-zinc-900 dark:text-white disabled:opacity-50"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-bold text-zinc-600 dark:text-zinc-400 mb-1">
                  اسم الزبون
                </label>
                <input
                  type="text"
                  value={editClientName}
                  onChange={(e) => setEditClientName(e.target.value)}
                  placeholder="اسم الزبون..."
                  className="w-full bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 rounded-xl px-3 py-2 text-zinc-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block font-bold text-zinc-600 dark:text-zinc-400 mb-1">
                  رقم الهاتف
                </label>
                <input
                  type="text"
                  dir="ltr"
                  value={editClientPhone}
                  onChange={(e) => setEditClientPhone(e.target.value)}
                  placeholder="06..."
                  className="w-full bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 rounded-xl px-3 py-2 font-mono text-zinc-900 dark:text-white"
                />
              </div>
            </div>

            <div
              className={
                sessionRole === 'master' || (isHassanSelectedInCaisse && hassanPinVerifiedInCaisse)
                  ? 'grid grid-cols-2 gap-3'
                  : ''
              }
            >
              {(sessionRole === 'master' || (isHassanSelectedInCaisse && hassanPinVerifiedInCaisse)) && (
                <div>
                  <label className="block font-bold text-zinc-600 dark:text-zinc-400 mb-1">
                    تاريخ العملية
                  </label>
                  <input
                    type="date"
                    value={editDate}
                    onChange={(e) => setEditDate(e.target.value)}
                    className="w-full bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 rounded-xl px-3 py-2 font-mono text-zinc-900 dark:text-white"
                  />
                </div>
              )}
              <div>
                <label className="block font-bold text-zinc-600 dark:text-zinc-400 mb-1">
                  موعد الأداء المتوقع
                </label>
                <input
                  type="date"
                  value={editRepayDate}
                  onChange={(e) => setEditRepayDate(e.target.value)}
                  className="w-full bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 rounded-xl px-3 py-2 font-mono text-zinc-900 dark:text-white"
                />
              </div>
            </div>

            {((sessionRole === 'master' || (isHassanSelectedInCaisse && hassanPinVerifiedInCaisse)
              ? editType
              : editingEntry.type) === 'income' ||
              (sessionRole === 'master' || (isHassanSelectedInCaisse && hassanPinVerifiedInCaisse)
                ? editType
                : editingEntry.type) === 'credit_repayment') && (
              <PaymentMethodToggle
                compact
                value={editPaymentMethod}
                onChange={setEditPaymentMethod}
              />
            )}

            <div>
              <label className="block font-bold text-zinc-600 dark:text-zinc-400 mb-1">
                ملاحظة / تفاصيل العملية
              </label>
              <input
                type="text"
                value={editNote}
                onChange={(e) => setEditNote(e.target.value)}
                placeholder="ملاحظة الأداء أو التعديل..."
                className="w-full bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 rounded-xl px-3 py-2 text-zinc-900 dark:text-white"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <div>
                {(sessionRole === 'master' || (isHassanSelectedInCaisse && hassanPinVerifiedInCaisse)) && (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteEntry(editingEntry)}
                    className="px-3 py-2 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-500/35 text-rose-700 dark:text-rose-300 font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>حذف العملية</span>
                  </button>
                )}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setEditingEntry(null)}
                  className="px-3.5 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 font-bold cursor-pointer"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={editBusy}
                  className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 text-white font-black cursor-pointer"
                >
                  {editBusy ? '...' : 'حفظ التعديلات ✓'}
                </button>
              </div>
            </div>
          </form>
        </div>
        </ModalPortal>
      )}

      {/* Master Admin Only: Comprehensive Accountant & Reporting Suite */}
      {sessionRole === 'master' && (
        <div className="p-5 sm:p-6 rounded-2xl bg-white dark:bg-[#141720] border border-stone-200 dark:border-zinc-800 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-zinc-100 dark:border-zinc-800 pb-3">
            <div>
              <h4 className="text-sm font-black text-zinc-900 dark:text-white flex items-center gap-2">
                <BarChart3 className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                <span>تقرير المحاسب العام (الإدارة فقط)</span>
              </h4>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                حساب كل نهار لي ديال المحل · الدورة الشهرية المفتوحة والتقرير الشهري · التقرير السنوي · الأرشيف اليومي (التصفية يدوية 100%)
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 text-xs font-bold">
              {(
                [
                  { id: 'periods', label: 'التقرير الشهري والنهار', icon: CalendarRange },
                  { id: 'annual', label: 'التقرير السنوي', icon: BarChart3 },
                  { id: 'settlements', label: `التصفيات (${isolatedSettlements.length})`, icon: CheckCircle2 },
                  { id: 'trial', label: `تجريبي (شهر 10 و11) (${trialMonthsCount})`, icon: Archive },
                  { id: 'cycles', label: 'دورات التصفية', icon: History },
                  {
                    id: 'archives',
                    label:
                      timestampAudit.totalAttentionCount > 0
                        ? `الأرشيف والتدقيق (${timestampAudit.totalAttentionCount})`
                        : 'الأرشيف اليومي',
                    icon: Archive,
                  },
                ] as const
              ).map((t) => {
                const Icon = t.icon;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => startUiTransition(() => setAccountantTab(t.id))}
                    className={`px-3 py-1.5 rounded-xl flex items-center gap-1.5 border cursor-pointer active:scale-[0.98] ${
                      accountantTab === t.id
                        ? 'bg-zinc-900 dark:bg-amber-500 text-white dark:text-zinc-950 border-zinc-900 dark:border-amber-400'
                        : 'bg-zinc-50 dark:bg-zinc-950 text-zinc-600 dark:text-zinc-300 border-zinc-200 dark:border-zinc-800'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{t.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {accountantTab === 'periods' && (
            <div className="space-y-4">
              {/* Today / Selected Date Shop Share Breakdown ("حساب كل نهار لي ديال المحل") */}
              <div className="p-3.5 rounded-xl bg-emerald-50/60 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-500/30 space-y-2.5 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-black text-emerald-900 dark:text-emerald-200">
                    حساب كل نهار لي ديال المحل ({formatDateDMY(selectedDate)}):
                  </span>
                  <div className="flex flex-wrap items-center gap-3 font-mono tabular-nums">
                    <span className="text-zinc-600 dark:text-zinc-300">
                      إجمالي الصالون: <strong>{formatMAD(todayShopSummary.totalIncome)}</strong>
                      {todayShopSummary.totalOnlineBank > 0 && (
                        <span className="text-[11px] text-sky-700 dark:text-sky-300 ms-1.5 font-bold">
                          (كاش: {formatMAD(todayShopSummary.totalCash)} · داز للبنك: {formatMAD(todayShopSummary.totalOnlineBank)})
                        </span>
                      )}
                    </span>
                    <span className="text-emerald-700 dark:text-emerald-300 font-black text-sm">
                      حصة المحل: {formatMAD(todayShopSummary.totalShopShare)}
                    </span>
                  </div>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {todayShopSummary.perBarber.map(({ barber, dayStats }) => {
                    const bTone = getBarberIdentityTokens(barber.id);
                    const boxKey = `shop_barber_day_${barber.id}`;
                    return (
                      <div
                        key={barber.id}
                        role="button"
                        tabIndex={0}
                        onClick={() => openDrillModal('shop_barber_day', barber.id)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            openDrillModal('shop_barber_day', barber.id);
                          }
                        }}
                        className={`p-2.5 rounded-xl border hover:border-amber-500 text-start transition-colors cursor-pointer space-y-1 ${bTone.cardSurfaceClass} ${bTone.topAccentClass} ${bTone.borderLeftClass}`}
                      >
                        <div className="flex items-center justify-between gap-1.5 font-bold text-zinc-900 dark:text-zinc-100">
                          <span className="flex items-center gap-1.5 min-w-0">
                            <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${bTone.dotClass}`} />
                            <span className="truncate font-black">{barber.arName}</span>
                          </span>
                          {renderBoxEyeButton(boxKey, true)}
                        </div>
                        <div className="text-[11px] font-mono tabular-nums text-emerald-700 dark:text-emerald-400 font-bold">
                          المحل: {formatMAD(dayStats.shopShareMAD, boxKey)}
                        </div>
                        <div className="text-[10px] font-mono tabular-nums text-zinc-500">
                          الدخل: {maskNum(dayStats.incomeMAD, boxKey)} · المصروف: {maskNum(dayStats.expensesMAD, boxKey)}
                        </div>
                        {dayStats.onlineBankIncomeMAD > 0 && (
                          <div className="text-[10px] font-mono tabular-nums text-sky-700 dark:text-sky-300 font-bold">
                            بنك: {maskNum(dayStats.onlineBankIncomeMAD, boxKey)} MAD
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Manual-Only Active Open Monthly Period ("الدورة الشهرية المفتوحة — لا تتصفر بنهاية الشهر") */}
              <div className="p-4 rounded-2xl bg-amber-50/50 dark:bg-amber-950/15 border border-amber-200 dark:border-amber-500/30 space-y-3 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="font-black text-sm text-zinc-900 dark:text-white flex flex-wrap items-center gap-2">
                      <span>الدورة الشهرية المفتوحة (تصفية يدوية فقط)</span>
                      <span dir="ltr" className="px-2 py-0.5 rounded-md bg-white dark:bg-zinc-900 border border-amber-200 dark:border-amber-500/35 font-mono text-[11px] text-amber-800 dark:text-amber-300">
                        {formatDateDMY(openMonthlyPreview.periodStartDate)} → الآن ({openMonthlyPreview.entryCount} عملية)
                      </span>
                    </div>
                    <p className="text-[11px] text-zinc-600 dark:text-zinc-400 mt-0.5">
                      لا ينتهي الشهر الحسابي تلقائياً في نهاية الشهر الميلادي — يستمر الحساب مفتوحاً حتى تضغط على «تصفية الحساب الشهري» لإصدار التقرير الشهري وبدء دورة جديدة.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setPayoutTargetMode('all_barbers');
                      setPayoutScope('full_open');
                      setPayoutConfirmOpen(true);
                      void handleConfirmPayout({ targetMode: 'all_barbers', scope: 'full_open' });
                    }}
                    disabled={
                      payoutBusy ||
                      (allBarbersPayoutPreview.barbersWithOpenEntries.length === 0 &&
                        openMonthlyPreview.openEntries.length === 0)
                    }
                    className="px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-zinc-950 font-black inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 shadow-xs"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>تصفية الحساب الشهري وإصدار التقرير الشهري</span>
                  </button>
                </div>

                {/* Open Monthly Totals Strip */}
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 items-stretch">
                  <div className="p-2.5 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 flex flex-col justify-between gap-0.5">
                    <span className="text-[10px] text-zinc-500 block">إجمالي مداخيل الدورة</span>
                    <strong className="text-sm font-mono font-black text-zinc-900 dark:text-white tabular-nums">
                      {formatMAD(openMonthlyPreview.totalShopIncomeMAD)}
                    </strong>
                    {openMonthlyPreview.totalOnlineBankIncomeMAD > 0 && (
                      <span className="text-[10px] font-mono tabular-nums text-sky-700 dark:text-sky-300 font-bold">
                        كاش: {maskNum(openMonthlyPreview.totalCashIncomeMAD)} · داز للبنك: {maskNum(openMonthlyPreview.totalOnlineBankIncomeMAD)}
                      </span>
                    )}
                  </div>
                  <div className="p-2.5 rounded-xl bg-white dark:bg-zinc-900 border border-emerald-200 dark:border-emerald-500/35 flex flex-col justify-between">
                    <span className="text-[10px] text-emerald-800 dark:text-emerald-300 block">صافي حصة المحل</span>
                    <strong className="text-sm font-mono font-black text-emerald-700 dark:text-emerald-400 tabular-nums">
                      {formatMAD(openMonthlyPreview.totalShopShareMAD)}
                    </strong>
                  </div>
                  <div className="p-2.5 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 flex flex-col justify-between">
                    <span className="text-[10px] text-zinc-500 block">مجموع حصص الحلاقين</span>
                    <strong className="text-sm font-mono font-black text-zinc-900 dark:text-white tabular-nums">
                      {formatMAD(openMonthlyPreview.totalBarberSharesMAD)}
                    </strong>
                  </div>
                  <div className="p-2.5 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 flex flex-col justify-between">
                    <span className="text-[10px] text-zinc-500 block">المصاريف</span>
                    <strong className="text-sm font-mono font-black text-rose-600 dark:text-rose-400 tabular-nums">
                      {formatMAD(openMonthlyPreview.totalExpensesMAD)}
                    </strong>
                  </div>
                  <div className="col-span-2 sm:col-span-1 p-2.5 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 flex flex-col justify-between">
                    <span className="text-[10px] text-zinc-500 block">الكريدي المفتوح للناس</span>
                    <strong className="text-sm font-mono font-black text-orange-600 dark:text-orange-400 tabular-nums">
                      {formatMAD(openMonthlyPreview.totalOpenCreditsSnapshotMAD)}
                    </strong>
                  </div>
                </div>

                {/* Per-Barber Open Monthly Cards */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 items-stretch">
                  {openMonthlyPreview.byBarber.map((row) => {
                    const bTone = getBarberIdentityTokens(row.barberId);
                    const boxKey = `open_monthly_barber_${row.barberId}`;
                    return (
                      <div
                        key={row.barberId}
                        className={`p-3 rounded-xl border flex flex-col justify-between gap-1.5 ${bTone.cardSurfaceClass} ${bTone.topAccentClass} ${bTone.borderLeftClass}`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="font-black text-zinc-900 dark:text-white flex items-center gap-1.5">
                            <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${bTone.dotClass}`} />
                            <span>{row.arName}</span>
                          </span>
                          <span className="flex items-center gap-1">
                            <span className={`px-1.5 py-0.5 rounded text-[10px] font-mono font-black border ${bTone.badgeClass}`}>
                              {row.commissionPercent}%
                            </span>
                            {renderBoxEyeButton(boxKey, true)}
                          </span>
                        </div>
                        <div className="flex justify-between font-mono tabular-nums">
                          <span className="text-zinc-500">شحال دخل المحل:</span>
                          <strong className="text-emerald-700 dark:text-emerald-400">
                            {formatMAD(row.shopShareMAD, boxKey)}
                          </strong>
                        </div>
                        <div className="flex justify-between font-mono tabular-nums">
                          <span className="text-zinc-500">الرصيد المفتوح للحلاق:</span>
                          <strong
                            dir="ltr"
                            className={
                              row.currentCycleNetOwedMAD < 0
                                ? 'text-rose-600 dark:text-rose-400'
                                : row.currentCycleNetOwedMAD > 0
                                ? 'text-amber-700 dark:text-amber-300'
                                : 'text-emerald-700 dark:text-emerald-400'
                            }
                          >
                            {formatMAD(row.currentCycleNetOwedMAD, boxKey)}
                          </strong>
                        </div>
                        {row.carryForwardInMAD !== 0 && (
                          <div className="text-[10px] font-mono text-amber-800 dark:text-amber-300">
                            مرحل من الدورة السابقة: {maskNum(row.carryForwardInMAD, boxKey)} MAD
                          </div>
                        )}
                        <div className="text-[10px] text-zinc-400 font-mono tabular-nums pt-0.5 border-t border-zinc-200/70 dark:border-zinc-800 flex justify-between">
                          <span>المداخيل: {maskNum(row.incomeMAD, boxKey)}</span>
                          <span>الكريدي: {maskNum(row.openCreditsMAD, boxKey)}</span>
                        </div>
                        {row.onlineBankIncomeMAD > 0 && (
                          <div className="flex justify-between text-[10px] font-mono tabular-nums text-sky-700 dark:text-sky-300 font-bold">
                            <span>داز للبنك:</span>
                            <span>{formatMAD(row.onlineBankIncomeMAD, boxKey)}</span>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                {/* Open Monthly Table */}
                <div className="overflow-x-auto bg-white dark:bg-zinc-900 rounded-xl border border-zinc-200 dark:border-zinc-800 p-2">
                  <table className="w-full text-xs text-start border-collapse">
                    <thead>
                      <tr className="border-b border-zinc-200 dark:border-zinc-800 text-zinc-500 dark:text-zinc-400">
                        <th className="py-2 px-2 text-start">الحلاق / الكرسي</th>
                        <th className="py-2 px-2 text-start">المداخيل</th>
                        <th className="py-2 px-2 text-start">داز للبنك</th>
                        <th className="py-2 px-2 text-start">المصاريف</th>
                        <th className="py-2 px-2 text-start">صافي الحلاق</th>
                        <th className="py-2 px-2 text-start">مرحل / مفتوح الآن</th>
                        <th className="py-2 px-2 text-start">شحال دخل المحل</th>
                        <th className="py-2 px-2 text-start">شحال كيتسال ديال الكريدي</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800 font-mono tabular-nums">
                      {openMonthlyPreview.byBarber.map((row) => (
                        <tr key={row.barberId}>
                          <td className="py-2 px-2 font-sans font-bold text-zinc-900 dark:text-white">
                            {row.arName} ({row.commissionPercent}%)
                          </td>
                          <td className="py-2 px-2 text-zinc-800 dark:text-zinc-200">{formatMAD(row.incomeMAD)}</td>
                          <td className="py-2 px-2 text-sky-700 dark:text-sky-300 font-bold">
                            {formatMAD(row.onlineBankIncomeMAD)}
                          </td>
                          <td className="py-2 px-2 text-rose-600 dark:text-rose-400">{formatMAD(row.expensesMAD)}</td>
                          <td className="py-2 px-2 text-zinc-900 dark:text-white font-bold">{formatMAD(row.barberNetShareMAD)}</td>
                          <td
                            dir="ltr"
                            className={`py-2 px-2 font-black ${
                              row.currentCycleNetOwedMAD < 0
                                ? 'text-rose-600 dark:text-rose-400'
                                : 'text-amber-700 dark:text-amber-300'
                            }`}
                          >
                            {formatMAD(row.currentCycleNetOwedMAD)}
                          </td>
                          <td className="py-2 px-2 text-emerald-700 dark:text-emerald-400 font-black">
                            {formatMAD(row.shopShareMAD)}
                          </td>
                          <td className="py-2 px-2 text-orange-600 dark:text-orange-400 font-bold">
                            {formatMAD(row.openCreditsMAD)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot>
                      <tr className="border-t-2 border-zinc-200 dark:border-zinc-700 font-mono font-black tabular-nums">
                        <td className="py-2 px-2 font-sans text-zinc-900 dark:text-white">
                          المجموع في الدورة المفتوحة
                        </td>
                        <td className="py-2 px-2 text-zinc-900 dark:text-white">{formatMAD(openMonthlyPreview.totalShopIncomeMAD)}</td>
                        <td className="py-2 px-2 text-sky-700 dark:text-sky-300">
                          {formatMAD(openMonthlyPreview.totalOnlineBankIncomeMAD)}
                        </td>
                        <td className="py-2 px-2 text-rose-600 dark:text-rose-400">{formatMAD(openMonthlyPreview.totalExpensesMAD)}</td>
                        <td className="py-2 px-2 text-zinc-900 dark:text-white">{formatMAD(openMonthlyPreview.totalBarberSharesMAD)}</td>
                        <td className="py-2 px-2 text-amber-700 dark:text-amber-300">
                          {formatMAD(allBarbersPayoutPreview.totalBarberNetOwedMAD)}
                        </td>
                        <td className="py-2 px-2 text-emerald-700 dark:text-emerald-400">{formatMAD(openMonthlyPreview.totalShopShareMAD)}</td>
                        <td className="py-2 px-2 text-orange-600 dark:text-orange-400">{formatMAD(openMonthlyPreview.totalOpenCreditsSnapshotMAD)}</td>
                      </tr>
                      {lastSettlementTotals.totalLastCycleCollectedMAD > 0 && (
                        <tr className="border-t border-emerald-200 dark:border-emerald-700/50 bg-emerald-50/70 dark:bg-emerald-950/25 font-mono font-black tabular-nums text-[11px]">
                          <td className="py-2 px-2 font-sans text-emerald-900 dark:text-emerald-200">
                            الحساب الكلي شامل آخر تصفية دورات
                          </td>
                          <td className="py-2 px-2 text-emerald-900 dark:text-emerald-100">
                            {formatMAD(
                              openMonthlyPreview.totalShopIncomeMAD +
                                lastSettlementTotals.totalLastCycleCollectedMAD
                            )}
                          </td>
                          <td className="py-2 px-2 text-sky-700 dark:text-sky-300">—</td>
                          <td className="py-2 px-2 text-rose-700 dark:text-rose-300">
                            {formatMAD(
                              openMonthlyPreview.totalExpensesMAD +
                                lastSettlementTotals.totalLastCycleExpensesMAD
                            )}
                          </td>
                          <td className="py-2 px-2 text-emerald-900 dark:text-emerald-100">
                            {formatMAD(
                              openMonthlyPreview.totalBarberSharesMAD +
                                lastSettlementTotals.totalLastCycleBarberPaidMAD
                            )}
                          </td>
                          <td className="py-2 px-2 text-amber-700 dark:text-amber-300">
                            {formatMAD(allBarbersPayoutPreview.totalBarberNetOwedMAD)}
                          </td>
                          <td className="py-2 px-2 text-emerald-700 dark:text-emerald-300">
                            {formatMAD(
                              openMonthlyPreview.totalShopShareMAD +
                                lastSettlementTotals.totalLastCycleShopMAD
                            )}
                          </td>
                          <td className="py-2 px-2 text-orange-600 dark:text-orange-400">
                            {formatMAD(openMonthlyPreview.totalOpenCreditsSnapshotMAD)}
                          </td>
                        </tr>
                      )}
                    </tfoot>
                  </table>
                </div>
              </div>

              {/* Closed Manual Monthly Reports ("التقرير الشهري") */}
              <div className="p-4 rounded-2xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 space-y-3 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-black text-sm text-zinc-900 dark:text-white flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                    <span>التقارير الشهرية المصدّرة («التقرير الشهري» — {savedMonthlyReports.length})</span>
                  </span>
                </div>

                {savedMonthlyReports.length === 0 ? (
                  <div className="py-5 text-center text-zinc-500 dark:text-zinc-400">
                    لم يتم إصدار أي تقرير شهري بعد — عند الضغط على «تصفية الحساب الشهري» سيتم حفظ التقرير الشهري هنا تلقائياً وبدء دورة جديدة.
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div className="flex flex-wrap gap-1.5">
                      {savedMonthlyReports.map((rep) => {
                        const isSelected = activeViewedMonthlyReport?.id === rep.id;
                        return (
                          <button
                            key={rep.id}
                            type="button"
                            onClick={() => setSelectedMonthlyReportId(rep.id)}
                            className={`px-3 py-1.5 rounded-xl border font-bold cursor-pointer transition-colors ${
                              isSelected
                                ? 'bg-zinc-900 dark:bg-amber-500 text-white dark:text-zinc-950 border-zinc-900 dark:border-amber-400'
                                : 'bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-700'
                            }`}
                          >
                            <span dir="ltr" className="font-mono">
                              {formatDateDMY(rep.periodStartDate)} → {formatDateDMY(rep.periodEndDate)}
                            </span>{' '}
                            · <span className="font-mono">{formatMAD(rep.totalShopIncomeMAD)}</span>
                          </button>
                        );
                      })}
                    </div>

                    {activeViewedMonthlyReport && (
                      <div className="p-3.5 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 space-y-3">
                        <div className="flex flex-wrap items-start justify-between gap-2 border-b border-zinc-100 dark:border-zinc-800 pb-2.5">
                          <div>
                            <div className="font-black text-zinc-900 dark:text-white text-sm">
                              {activeViewedMonthlyReport.periodLabel}
                            </div>
                            <div className="text-[11px] text-zinc-500 dark:text-zinc-400 font-mono">
                              تمت التصفية بواسطة {activeViewedMonthlyReport.confirmedBy} ·{' '}
                              {formatDateDMY(activeViewedMonthlyReport.settledThroughDate)} ({activeViewedMonthlyReport.entryCount} عملية)
                              {activeViewedMonthlyReport.note ? ` · ${activeViewedMonthlyReport.note}` : ''}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => setConfirmDeletePeriodReport(activeViewedMonthlyReport)}
                            className="px-2.5 py-1.5 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-500/35 text-rose-700 dark:text-rose-300 font-bold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>حذف التقرير</span>
                          </button>
                        </div>

                        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 items-stretch">
                          {(() => {
                            const repOnlineBank =
                              activeViewedMonthlyReport.totalOnlineBankIncomeMAD ??
                              activeViewedMonthlyReport.barberBreakdowns.reduce(
                                (s, r) => s + (r.onlineBankIncomeMAD ?? 0),
                                0
                              );
                            const repCash =
                              activeViewedMonthlyReport.totalCashIncomeMAD ??
                              Math.max(0, activeViewedMonthlyReport.totalShopIncomeMAD - repOnlineBank);
                            return (
                              <div className="p-2 rounded-lg bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 flex flex-col justify-between gap-0.5">
                                <span className="text-[10px] text-zinc-500 block">إجمالي المحل</span>
                                <strong className="font-mono font-black text-zinc-900 dark:text-white">
                                  {formatMAD(activeViewedMonthlyReport.totalShopIncomeMAD)}
                                </strong>
                                {repOnlineBank > 0 && (
                                  <span className="text-[10px] font-mono tabular-nums text-sky-700 dark:text-sky-300 font-bold">
                                    كاش: {maskNum(repCash)} · داز للبنك: {maskNum(repOnlineBank)}
                                  </span>
                                )}
                              </div>
                            );
                          })()}
                          <div className="p-2 rounded-lg bg-emerald-50/70 dark:bg-emerald-950/25 border border-emerald-200 dark:border-emerald-500/30 flex flex-col justify-between">
                            <span className="text-[10px] text-emerald-800 dark:text-emerald-300 block">حصة المحل</span>
                            <strong className="font-mono font-black text-emerald-700 dark:text-emerald-400">
                              {formatMAD(activeViewedMonthlyReport.totalShopShareMAD)}
                            </strong>
                          </div>
                          <div className="p-2 rounded-lg bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 flex flex-col justify-between">
                            <span className="text-[10px] text-zinc-500 block">المدفوع للحلاقين</span>
                            <strong className="font-mono font-black text-zinc-900 dark:text-white">
                              {formatMAD(activeViewedMonthlyReport.totalPaidToBarbersMAD)}
                            </strong>
                          </div>
                          <div className="p-2 rounded-lg bg-amber-50/70 dark:bg-amber-950/25 border border-amber-200 dark:border-amber-500/30 flex flex-col justify-between">
                            <span className="text-[10px] text-amber-800 dark:text-amber-300 block">الباقي المرحل</span>
                            <strong dir="ltr" className="font-mono font-black text-amber-800 dark:text-amber-300">
                              {formatMAD(activeViewedMonthlyReport.totalCarryForwardOutMAD)}
                            </strong>
                          </div>
                          <div className="col-span-2 sm:col-span-1 p-2 rounded-lg bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 flex flex-col justify-between">
                            <span className="text-[10px] text-zinc-500 block">المصاريف</span>
                            <strong className="font-mono font-black text-rose-600 dark:text-rose-400">
                              {formatMAD(activeViewedMonthlyReport.totalExpensesMAD)}
                            </strong>
                          </div>
                        </div>

                        <div className="overflow-x-auto">
                          <table className="w-full text-xs text-start border-collapse">
                            <thead>
                              <tr className="border-b border-zinc-200 dark:border-zinc-800 text-zinc-500">
                                <th className="py-1.5 px-2 text-start">الحلاق</th>
                                <th className="py-1.5 px-2 text-start">المداخيل</th>
                                <th className="py-1.5 px-2 text-start">داز للبنك</th>
                                <th className="py-1.5 px-2 text-start">المصاريف</th>
                                <th className="py-1.5 px-2 text-start">حصة المحل</th>
                                <th className="py-1.5 px-2 text-start">المدفوع</th>
                                <th className="py-1.5 px-2 text-start">الباقي المرحل</th>
                                <th className="py-1.5 px-2 text-start">الوضعية</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800 font-mono tabular-nums">
                              {activeViewedMonthlyReport.barberBreakdowns.map((bRow) => (
                                <tr key={bRow.barberId}>
                                  <td className="py-1.5 px-2 font-sans font-bold text-zinc-900 dark:text-white">
                                    {bRow.arName} ({bRow.commissionPercent}%)
                                  </td>
                                  <td className="py-1.5 px-2">{formatMAD(bRow.incomeMAD)}</td>
                                  <td className="py-1.5 px-2 text-sky-700 dark:text-sky-300 font-bold">
                                    {formatMAD(bRow.onlineBankIncomeMAD ?? 0)}
                                  </td>
                                  <td className="py-1.5 px-2 text-rose-600 dark:text-rose-400">{formatMAD(bRow.expensesMAD)}</td>
                                  <td className="py-1.5 px-2 text-emerald-700 dark:text-emerald-400 font-bold">{formatMAD(bRow.shopShareMAD)}</td>
                                  <td className="py-1.5 px-2 font-bold">{formatMAD(bRow.paidMAD)}</td>
                                  <td
                                    dir="ltr"
                                    className={`py-1.5 px-2 font-bold ${
                                      bRow.carryForwardOutMAD < 0
                                        ? 'text-rose-600 dark:text-rose-400'
                                        : bRow.carryForwardOutMAD > 0
                                        ? 'text-amber-700 dark:text-amber-300'
                                        : 'text-zinc-500'
                                    }`}
                                  >
                                    {formatMAD(bRow.carryForwardOutMAD)}
                                  </td>
                                  <td className="py-1.5 px-2 font-sans text-[11px]">
                                    {bRow.balanceResolution === 'carried_forward' ? (
                                      <span className="px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-500/20 text-amber-800 dark:text-amber-300 font-bold">
                                        مرحل للدورة الجاية
                                      </span>
                                    ) : (
                                      <span className="px-1.5 py-0.5 rounded bg-emerald-100 dark:bg-emerald-500/20 text-emerald-800 dark:text-emerald-300 font-bold">
                                        مصفي إلى 0 ✓
                                      </span>
                                    )}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Optional Collapsible Calendar Month 10-Day Reference View */}
              <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 overflow-hidden text-xs">
                <button
                  type="button"
                  onClick={() => setShowCalendarMonthRef((v) => !v)}
                  className="w-full px-3.5 py-2.5 bg-zinc-50 dark:bg-zinc-950 flex items-center justify-between gap-2 font-bold text-zinc-700 dark:text-zinc-300 cursor-pointer"
                >
                  <span>معاينة مرجعية حسب الشهر الميلادي (1–10 / 11–20 / 21–نهاية الشهر — للمراجعة فقط)</span>
                  {showCalendarMonthRef ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                </button>
                {showCalendarMonthRef && (
                  <div className="p-3.5 space-y-3 bg-white dark:bg-zinc-900 border-t border-zinc-200 dark:border-zinc-800">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-black text-zinc-800 dark:text-zinc-200">
                        تقسيم الشهر الميلادي ({selectedMonth}):
                      </span>
                      <input
                        type="month"
                        value={selectedMonth}
                        onChange={(e) => e.target.value && setSelectedMonth(e.target.value)}
                        className="bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg px-2.5 py-1 font-mono font-bold text-zinc-900 dark:text-white"
                      />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      {monthlyRollup.periods.map((p) => {
                        const boxKey = `period_box_${p.periodIndex}`;
                        return (
                          <div
                            key={p.periodIndex}
                            className="p-3 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 space-y-1"
                          >
                            <div className="flex items-center justify-between gap-1">
                              <div className="font-black text-zinc-900 dark:text-white">{p.labelAr}</div>
                              {renderBoxEyeButton(boxKey, true)}
                            </div>
                            <div className="text-[10px] font-mono text-zinc-400">{p.rangeLabel}</div>
                            <div className="pt-1 flex justify-between font-mono tabular-nums">
                              <span className="text-zinc-500">المداخيل:</span>
                              <strong className="text-zinc-900 dark:text-white">{formatMAD(p.incomeMAD, boxKey)}</strong>
                            </div>
                            <div className="flex justify-between font-mono tabular-nums">
                              <span className="text-zinc-500">داز للبنك:</span>
                              <strong className="text-sky-700 dark:text-sky-300">{formatMAD(p.onlineBankIncomeMAD, boxKey)}</strong>
                            </div>
                            <div className="flex justify-between font-mono tabular-nums">
                              <span className="text-zinc-500">حصة المحل:</span>
                              <strong className="text-emerald-700 dark:text-emerald-400">{formatMAD(p.shopShareMAD, boxKey)}</strong>
                            </div>
                            <div className="flex justify-between font-mono tabular-nums">
                              <span className="text-zinc-500">المصاريف:</span>
                              <strong className="text-rose-600 dark:text-rose-400">{formatMAD(p.expensesMAD, boxKey)}</strong>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {accountantTab === 'annual' && (
            <div className="space-y-4 text-xs">
              {/* Manual-Only Active Annual Cycle ("الدورة السنوية المفتوحة") */}
              <div className="p-4 rounded-2xl bg-indigo-50/50 dark:bg-indigo-950/15 border border-indigo-200 dark:border-indigo-500/35 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="font-black text-sm text-zinc-900 dark:text-white flex flex-wrap items-center gap-2">
                      <span>الدورة السنوية المفتوحة (تصفية يدوية فقط)</span>
                      <span dir="ltr" className="px-2 py-0.5 rounded-md bg-white dark:bg-zinc-900 border border-indigo-200 dark:border-indigo-500/35 font-mono text-[11px] text-indigo-800 dark:text-indigo-300">
                        {formatDateDMY(openAnnualPreview.periodStartDate)} → الآن ({openAnnualPreview.entryCount} عملية)
                      </span>
                    </div>
                    <p className="text-[11px] text-zinc-600 dark:text-zinc-400 mt-0.5">
                      يعرض المجموع لي دخل المحل في السنة وكل حلاق المجموع ديالو في السنة — لا يتصفر تلقائياً، فقط عند الضغط على «تصفية الحساب السنوي».
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setAnnualSettleModalOpen(true)}
                    disabled={openAnnualPreview.entryCount === 0 && openAnnualPreview.totalShopIncomeMAD === 0}
                    className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-black inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 shadow-xs"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>تصفية الحساب السنوي</span>
                  </button>
                </div>

                {/* Annual KPI Strip */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="p-3 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800">
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[11px] text-zinc-500 block font-bold">المجموع لي دخل المحل في السنة</span>
                      {renderBoxEyeButton('annual_income', true)}
                    </div>
                    <strong className="text-lg font-mono font-black text-zinc-900 dark:text-white tabular-nums">
                      {formatMAD(openAnnualPreview.totalShopIncomeMAD, 'annual_income')}
                    </strong>
                    {openAnnualPreview.totalOnlineBankIncomeMAD > 0 && (
                      <span className="block text-[10px] font-mono tabular-nums text-sky-700 dark:text-sky-300 font-bold mt-0.5">
                        كاش: {maskNum(openAnnualPreview.totalCashIncomeMAD, 'annual_income')} · داز للبنك:{' '}
                        {maskNum(openAnnualPreview.totalOnlineBankIncomeMAD, 'annual_income')}
                      </span>
                    )}
                  </div>
                  <div className="p-3 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/25 border border-emerald-200 dark:border-emerald-500/30">
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[11px] text-emerald-800 dark:text-emerald-300 block font-bold">
                        صافي حصة المحل في السنة
                      </span>
                      {renderBoxEyeButton('annual_shop', true)}
                    </div>
                    <strong className="text-lg font-mono font-black text-emerald-700 dark:text-emerald-400 tabular-nums">
                      {formatMAD(openAnnualPreview.totalShopShareMAD, 'annual_shop')}
                    </strong>
                  </div>
                  <div className="p-3 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800">
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[11px] text-zinc-500 block font-bold">مجموع حصص الحلاقين في السنة</span>
                      {renderBoxEyeButton('annual_barbers', true)}
                    </div>
                    <strong className="text-lg font-mono font-black text-zinc-900 dark:text-white tabular-nums">
                      {formatMAD(openAnnualPreview.totalBarberSharesMAD, 'annual_barbers')}
                    </strong>
                  </div>
                  <div className="p-3 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800">
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[11px] text-zinc-500 block font-bold">المصاريف والكريدي في السنة</span>
                      {renderBoxEyeButton('annual_expenses', true)}
                    </div>
                    <strong className="text-lg font-mono font-black text-rose-600 dark:text-rose-400 tabular-nums">
                      {formatMAD(openAnnualPreview.totalExpensesMAD, 'annual_expenses')}
                    </strong>
                    <span className="block text-[10px] font-mono text-orange-600 dark:text-orange-400">
                      كريدي مسجل: {maskNum(openAnnualPreview.totalCreditsIssuedMAD, 'annual_expenses')} MAD
                    </span>
                  </div>
                </div>

                {/* Each Barber's Annual Total ("كل حلاق المجموع ديالو في السنة") */}
                <div className="space-y-1.5">
                  <div className="font-black text-zinc-800 dark:text-zinc-200">
                    كل حلاق المجموع ديالو في السنة:
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                    {openAnnualPreview.byBarber.map((row) => {
                      const bTone = getBarberIdentityTokens(row.barberId);
                      const boxKey = `annual_barber_${row.barberId}`;
                      return (
                        <div
                          key={row.barberId}
                          className={`p-3 rounded-xl border space-y-1 ${bTone.cardSurfaceClass} ${bTone.topAccentClass} ${bTone.borderLeftClass}`}
                        >
                          <div className="flex items-center justify-between gap-1">
                            <div className="font-black text-zinc-900 dark:text-white flex items-center gap-1.5">
                              <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${bTone.dotClass}`} />
                              <span>{row.arName}</span>
                            </div>
                            {renderBoxEyeButton(boxKey, true)}
                          </div>
                          <div className="flex justify-between font-mono tabular-nums">
                            <span className="text-zinc-500">المجموع السنوي:</span>
                            <strong className="text-zinc-900 dark:text-white">{formatMAD(row.incomeMAD, boxKey)}</strong>
                          </div>
                          <div className="flex justify-between font-mono tabular-nums">
                            <span className="text-zinc-500">داز للبنك:</span>
                            <strong className="text-sky-700 dark:text-sky-300">
                              {formatMAD(row.onlineBankIncomeMAD, boxKey)}
                            </strong>
                          </div>
                          <div className="flex justify-between font-mono tabular-nums">
                            <span className="text-zinc-500">حصة الحلاق:</span>
                            <strong>{formatMAD(row.barberNetShareMAD, boxKey)}</strong>
                          </div>
                          <div className="flex justify-between font-mono tabular-nums">
                            <span className="text-zinc-500">حصة المحل:</span>
                            <strong className="text-emerald-700 dark:text-emerald-400">
                              {formatMAD(row.shopShareMAD, boxKey)}
                            </strong>
                          </div>
                          <div className="flex justify-between font-mono tabular-nums text-[10px] text-zinc-500 pt-0.5 border-t border-zinc-200/70 dark:border-zinc-800">
                            <span>المصاريف: {maskNum(row.expensesMAD, boxKey)}</span>
                            <span>الكريدي: {maskNum(row.creditsIssuedMAD, boxKey)}</span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Closed Manual Annual Reports ("التقرير السنوي") */}
              <div className="p-4 rounded-2xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 space-y-3">
                <div className="font-black text-sm text-zinc-900 dark:text-white flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                  <span>التقارير السنوية المصدّرة («التقرير السنوي» — {savedAnnualReports.length})</span>
                </div>

                {savedAnnualReports.length === 0 ? (
                  <div className="py-5 text-center text-zinc-500 dark:text-zinc-400">
                    لا يوجد تقرير سنوي مغلق بعد — عند الضغط على «تصفية الحساب السنوي» يتم حفظ التقرير السنوي الكامل هنا وبدء سنة جديدة.
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div className="flex flex-wrap gap-1.5">
                      {savedAnnualReports.map((rep) => {
                        const isSelected = activeViewedAnnualReport?.id === rep.id;
                        return (
                          <button
                            key={rep.id}
                            type="button"
                            onClick={() => setSelectedAnnualReportId(rep.id)}
                            className={`px-3 py-1.5 rounded-xl border font-bold cursor-pointer transition-colors ${
                              isSelected
                                ? 'bg-indigo-600 text-white border-indigo-600'
                                : 'bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-700'
                            }`}
                          >
                            <span dir="ltr" className="font-mono">
                              {formatDateDMY(rep.periodStartDate)} → {formatDateDMY(rep.periodEndDate)}
                            </span>{' '}
                            · <span className="font-mono">{formatMAD(rep.totalShopIncomeMAD)}</span>
                          </button>
                        );
                      })}
                    </div>

                    {activeViewedAnnualReport && (
                      <div className="p-3.5 rounded-xl bg-white dark:bg-zinc-900 border border-indigo-200 dark:border-indigo-500/35 space-y-3">
                        <div className="flex flex-wrap items-start justify-between gap-2 border-b border-zinc-100 dark:border-zinc-800 pb-2.5">
                          <div>
                            <div className="font-black text-zinc-900 dark:text-white text-sm">
                              {activeViewedAnnualReport.periodLabel}
                            </div>
                            <div className="text-[11px] text-zinc-500 dark:text-zinc-400 font-mono">
                              تمت التصفية بواسطة {activeViewedAnnualReport.confirmedBy} ·{' '}
                              {formatDateDMY(activeViewedAnnualReport.settledThroughDate)} ({activeViewedAnnualReport.entryCount} عملية)
                              {activeViewedAnnualReport.note ? ` · ${activeViewedAnnualReport.note}` : ''}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => setConfirmDeletePeriodReport(activeViewedAnnualReport)}
                            className="px-2.5 py-1.5 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-500/35 text-rose-700 dark:text-rose-300 font-bold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>حذف التقرير</span>
                          </button>
                        </div>

                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                          {(() => {
                            const repAnnualBank =
                              activeViewedAnnualReport.totalOnlineBankIncomeMAD ??
                              activeViewedAnnualReport.barberBreakdowns.reduce(
                                (s, r) => s + (r.onlineBankIncomeMAD ?? 0),
                                0
                              );
                            const repAnnualCash =
                              activeViewedAnnualReport.totalCashIncomeMAD ??
                              Math.max(0, activeViewedAnnualReport.totalShopIncomeMAD - repAnnualBank);
                            return (
                              <div className="p-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800">
                                <span className="text-[10px] text-zinc-500 block font-bold">المجموع لي دخل المحل في السنة</span>
                                <strong className="text-base font-mono font-black text-zinc-900 dark:text-white">
                                  {formatMAD(activeViewedAnnualReport.totalShopIncomeMAD)}
                                </strong>
                                {repAnnualBank > 0 && (
                                  <span className="block text-[10px] font-mono tabular-nums text-sky-700 dark:text-sky-300 font-bold mt-0.5">
                                    كاش: {maskNum(repAnnualCash)} · داز للبنك: {maskNum(repAnnualBank)}
                                  </span>
                                )}
                              </div>
                            );
                          })()}
                          <div className="p-2.5 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/25 border border-emerald-200 dark:border-emerald-500/30">
                            <span className="text-[10px] text-emerald-800 dark:text-emerald-300 block font-bold">صافي حصة المحل</span>
                            <strong className="text-base font-mono font-black text-emerald-700 dark:text-emerald-400">
                              {formatMAD(activeViewedAnnualReport.totalShopShareMAD)}
                            </strong>
                          </div>
                          <div className="p-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800">
                            <span className="text-[10px] text-zinc-500 block font-bold">مجموع حصص الحلاقين</span>
                            <strong className="text-base font-mono font-black text-zinc-900 dark:text-white">
                              {formatMAD(activeViewedAnnualReport.totalBarberSharesMAD)}
                            </strong>
                          </div>
                          <div className="p-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800">
                            <span className="text-[10px] text-zinc-500 block font-bold">المصاريف / الكريدي</span>
                            <strong className="text-base font-mono font-black text-rose-600 dark:text-rose-400">
                              {formatMAD(activeViewedAnnualReport.totalExpensesMAD)}
                            </strong>
                            <span className="block text-[10px] font-mono text-orange-600 dark:text-orange-400">
                              كريدي: {formatMAD(activeViewedAnnualReport.totalCreditsIssuedMAD)}
                            </span>
                          </div>
                        </div>

                        <div className="overflow-x-auto">
                          <table className="w-full text-xs text-start border-collapse">
                            <thead>
                              <tr className="border-b border-zinc-200 dark:border-zinc-800 text-zinc-500">
                                <th className="py-1.5 px-2 text-start">الحلاق (المجموع ديالو في السنة)</th>
                                <th className="py-1.5 px-2 text-start">الدخل السنوي</th>
                                <th className="py-1.5 px-2 text-start">داز للبنك</th>
                                <th className="py-1.5 px-2 text-start">المصاريف</th>
                                <th className="py-1.5 px-2 text-start">الكريدي</th>
                                <th className="py-1.5 px-2 text-start">صافي الحلاق</th>
                                <th className="py-1.5 px-2 text-start">شحال دخل للمحل</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800 font-mono tabular-nums">
                              {activeViewedAnnualReport.barberBreakdowns.map((bRow) => (
                                <tr key={bRow.barberId}>
                                  <td className="py-1.5 px-2 font-sans font-bold text-zinc-900 dark:text-white">
                                    {bRow.arName}
                                  </td>
                                  <td className="py-1.5 px-2 font-black">{formatMAD(bRow.incomeMAD)}</td>
                                  <td className="py-1.5 px-2 text-sky-700 dark:text-sky-300 font-bold">
                                    {formatMAD(bRow.onlineBankIncomeMAD ?? 0)}
                                  </td>
                                  <td className="py-1.5 px-2 text-rose-600 dark:text-rose-400">{formatMAD(bRow.expensesMAD)}</td>
                                  <td className="py-1.5 px-2 text-orange-600 dark:text-orange-400">{formatMAD(bRow.creditsIssuedMAD)}</td>
                                  <td className="py-1.5 px-2 font-bold">{formatMAD(bRow.barberNetShareMAD)}</td>
                                  <td className="py-1.5 px-2 text-emerald-700 dark:text-emerald-400 font-black">
                                    {formatMAD(bRow.shopShareMAD)}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Optional Collapsible Calendar Year Reference */}
              <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 overflow-hidden">
                <button
                  type="button"
                  onClick={() => setShowCalendarYearRef((v) => !v)}
                  className="w-full px-3.5 py-2.5 bg-zinc-50 dark:bg-zinc-950 flex items-center justify-between gap-2 font-bold text-zinc-700 dark:text-zinc-300 cursor-pointer"
                >
                  <span>معاينة مرجعية حسب السنة الميلادية ({selectedYear} — للمراجعة فقط)</span>
                  {showCalendarYearRef ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                </button>
                {showCalendarYearRef && (
                  <div className="p-3.5 space-y-3 bg-white dark:bg-zinc-900 border-t border-zinc-200 dark:border-zinc-800">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-black text-zinc-900 dark:text-white">
                        الإجمالي حسب السنة الميلادية ({selectedYear}):
                      </span>
                      <select
                        value={selectedYear}
                        onChange={(e) => setSelectedYear(e.target.value)}
                        className="bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg px-3 py-1.5 font-mono font-bold text-zinc-900 dark:text-white"
                      >
                        {['2025', '2026', '2027'].map((yr) => (
                          <option key={yr} value={yr}>
                            {yr}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                      {annualRollup.byBarber.map((row) => {
                        const bTone = getBarberIdentityTokens(row.barberId);
                        return (
                          <div
                            key={row.barberId}
                            className={`p-3 rounded-xl border space-y-1 ${bTone.cardSurfaceClass} ${bTone.topAccentClass} ${bTone.borderLeftClass}`}
                          >
                            <div className="font-black text-zinc-900 dark:text-white">{row.arName}</div>
                            <div className="flex justify-between font-mono tabular-nums">
                              <span className="text-zinc-500">الدخل:</span>
                              <strong>{formatMAD(row.incomeMAD)}</strong>
                            </div>
                            <div className="flex justify-between font-mono tabular-nums">
                              <span className="text-zinc-500">داز للبنك:</span>
                              <strong className="text-sky-700 dark:text-sky-300">{formatMAD(row.onlineBankIncomeMAD)}</strong>
                            </div>
                            <div className="flex justify-between font-mono tabular-nums">
                              <span className="text-zinc-500">حصة المحل:</span>
                              <strong className="text-emerald-700 dark:text-emerald-400">{formatMAD(row.shopShareMAD)}</strong>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {accountantTab === 'cycles' && (
            <div className="space-y-2 text-xs">
              <ClearableSearchInput
                value={cycleSearch}
                onChange={setCycleSearch}
                placeholder="بحث باسم الحلاق أو التاريخ أو الملاحظة..."
                className="w-full sm:w-80"
              />
              {(() => {
                const filteredCycles = cycles.slice(0, 30).filter((cyc) => {
                  if (!cycleSearch.trim()) return true;
                  const bMeta = getCaisseBarberMeta(cyc.barberId, roster);
                  return matchesClientSearch(cycleSearch, {
                    names: [bMeta.arName, bMeta.name, cyc.barberName],
                    extraTexts: [cyc.settledThroughDate, cyc.periodStartDate, cyc.periodEndDate, cyc.note],
                  });
                });
                if (filteredCycles.length === 0) {
                  return (
                    <div className="py-6 text-center text-zinc-500 space-y-2">
                      <p>
                        {cycleSearch.trim()
                          ? `لا توجد سجلات تصفية مطابقة لـ "${cycleSearch.trim()}".`
                          : 'لا توجد عمليات تصفية حساب مسجلة بعد.'}
                      </p>
                      {cycleSearch.trim() && (
                        <button
                          type="button"
                          onClick={() => setCycleSearch('')}
                          className="px-3 py-1 rounded-lg bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-200 font-bold text-[11px] cursor-pointer"
                        >
                          عرض الكل
                        </button>
                      )}
                    </div>
                  );
                }
                return filteredCycles.map((cyc) => (
                  <div
                    key={cyc.id}
                    className="p-3 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-2"
                  >
                    <div>
                      <span className="font-black text-zinc-900 dark:text-white">
                        {getCaisseBarberMeta(cyc.barberId, roster).arName}
                      </span>{' '}
                      <span className="text-zinc-500 font-mono">· {formatDateDMY(cyc.settledThroughDate)}</span>
                      {cyc.periodStartDate && cyc.periodEndDate && (
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-50 dark:bg-amber-500/15 text-amber-800 dark:text-amber-300 font-mono ms-1">
                          {formatDateDMY(cyc.periodStartDate)} → {formatDateDMY(cyc.periodEndDate)}
                        </span>
                      )}
                      {cyc.note && <span className="text-zinc-400"> · {cyc.note}</span>}
                    </div>
                    <div className="flex flex-wrap items-center gap-2.5 font-mono tabular-nums">
                      {(cyc.onlineBankIncomeMAD ?? 0) > 0 && (
                        <span className="text-sky-700 dark:text-sky-300 font-bold">
                          داز للبنك: <strong>{formatMAD(cyc.onlineBankIncomeMAD ?? 0)}</strong>
                        </span>
                      )}
                      <span>مدفوع للحلاق: <strong>{formatMAD(cyc.barberSharePaidMAD)}</strong></span>
                      <span className="text-emerald-700 dark:text-emerald-400">
                        المحل: <strong>{formatMAD(cyc.shopShareMAD)}</strong>
                      </span>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteCycle(cyc)}
                        className="p-1.5 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-500/35 text-rose-700 dark:text-rose-300 hover:bg-rose-100 cursor-pointer"
                        title="حذف سجل تصفية الحساب"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ));
              })()}
            </div>
          )}

          {accountantTab === 'settlements' && (
            <div className="space-y-3 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  {(
                    [
                      { id: 'all', label: `الكل (${isolatedSettlements.length})` },
                      {
                        id: 'daily',
                        label: `يومية (${isolatedSettlements.filter((s) => s.kind === 'daily').length})`,
                      },
                      {
                        id: 'cycle',
                        label: `شهرية / دورة (${isolatedSettlements.filter((s) => s.kind === 'cycle').length})`,
                      },
                      {
                        id: 'flagged',
                        label: `مراجعة / غير مطابق (${isolatedSettlements.filter((s) => Boolean(s.auditFlag)).length})`,
                      },
                    ] as const
                  ).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setSettlementTypeFilter(f.id)}
                      className={`px-2.5 py-1 rounded-lg border font-bold text-[11px] cursor-pointer transition-colors ${
                        settlementTypeFilter === f.id
                          ? f.id === 'flagged'
                            ? 'bg-orange-600 text-white border-orange-600'
                            : 'bg-emerald-600 text-white border-emerald-600'
                          : f.id === 'flagged' && timestampAudit.totalFlaggedSettlements > 0
                          ? 'bg-orange-50 dark:bg-orange-950/35 text-orange-800 dark:text-orange-300 border-orange-300 dark:border-orange-500/45'
                          : 'bg-zinc-50 dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-700'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
                <select
                  value={settlementBarberFilter}
                  onChange={(e) => setSettlementBarberFilter(e.target.value)}
                  className="px-2.5 py-1 rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 text-[11px] font-bold text-zinc-800 dark:text-zinc-200"
                >
                  <option value="all">جميع الحلاقين</option>
                  {allCaisseBarbers.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.arName}
                    </option>
                  ))}
                </select>
              </div>
              {sessionRole === 'master' && timestampAudit.pendingFirestoreCorrectionCount > 0 && (
                <div className="p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-300 dark:border-emerald-500/40 flex flex-wrap items-center justify-between gap-2">
                  <div className="text-[11px] font-bold text-emerald-900 dark:text-emerald-200">
                    تم اعتماد وقت السيرفر مباشرةً لـ{' '}
                    <span className="font-mono font-black">
                      {timestampAudit.pendingFirestoreCorrectionCount}
                    </span>{' '}
                    سجل قديم (2009-* / مداخيل ناقصة) مع الاحتفاظ بتاريخ الجهاز الخام كمرجع.
                  </div>
                  <button
                    type="button"
                    disabled={isSyncingServerDates}
                    onClick={() => void handlePersistServerDates()}
                    className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-black text-[11px] cursor-pointer disabled:opacity-60 shrink-0"
                  >
                    {isSyncingServerDates
                      ? 'جاري الحفظ...'
                      : `تصحيح وحفظ الكل في قاعدة البيانات (${timestampAudit.pendingFirestoreCorrectionCount})`}
                  </button>
                </div>
              )}
              {(() => {
                const filtered = isolatedSettlements.filter((s) => {
                  if (settlementTypeFilter === 'flagged' && !s.auditFlag) return false;
                  if (
                    (settlementTypeFilter === 'daily' || settlementTypeFilter === 'cycle') &&
                    s.kind !== settlementTypeFilter
                  ) {
                    return false;
                  }
                  if (settlementBarberFilter !== 'all' && s.barberId !== settlementBarberFilter) return false;
                  return true;
                });
                if (filtered.length === 0) {
                  return (
                    <div className="py-8 text-center text-zinc-500">
                      لا توجد تصفيات مطابقة لهذا الاختيار.
                    </div>
                  );
                }
                return (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                    {filtered.slice(0, 60).map((s) => (
                      <div
                        key={s.id}
                        className={`p-3 rounded-xl border space-y-2 ${
                          s.reconciledLive
                            ? 'bg-emerald-50/40 dark:bg-emerald-950/15 border-emerald-300 dark:border-emerald-500/40'
                            : s.auditFlag
                            ? 'bg-orange-50/40 dark:bg-orange-950/20 border-orange-300 dark:border-orange-500/45'
                            : 'bg-zinc-50 dark:bg-zinc-950 border-zinc-200 dark:border-zinc-800'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span
                              className={`px-2 py-0.5 rounded-md text-[10px] font-black border ${
                                s.kind === 'daily'
                                  ? 'bg-sky-50 dark:bg-sky-950/40 text-sky-800 dark:text-sky-300 border-sky-200 dark:border-sky-700/50'
                                  : 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-700/50'
                              }`}
                            >
                              {s.kind === 'daily' ? 'تصفية يومية' : 'تصفية شهرية / دورة'}
                            </span>
                            {s.serverCorrected && (
                              <span
                                title={`تاريخ الجهاز الخام: ${s.serverCorrected.rawDate}`}
                                className="px-2 py-0.5 rounded-md text-[10px] font-black border bg-emerald-100 dark:bg-emerald-500/20 text-emerald-800 dark:text-emerald-200 border-emerald-300 dark:border-emerald-500/40"
                              >
                                ✓ مصحّح للسيرفر (خام: {s.serverCorrected.rawDate})
                              </span>
                            )}
                            {s.reconciledLive && (
                              <span
                                className="px-2 py-0.5 rounded-md text-[10px] font-black border bg-emerald-100 dark:bg-emerald-500/20 text-emerald-800 dark:text-emerald-200 border-emerald-300 dark:border-emerald-500/40"
                              >
                                ✓ مُحتسب مباشرة مع عمليات 2009-* بتوقيت السيرفر
                              </span>
                            )}
                            {s.auditFlag && !s.reconciledLive && (
                              <span
                                title={s.auditFlag.reason}
                                className="px-2 py-0.5 rounded-md text-[10px] font-black border bg-orange-100 dark:bg-orange-500/20 text-orange-800 dark:text-orange-200 border-orange-300 dark:border-orange-500/40"
                              >
                                ⚠️ {s.auditFlag.label}
                              </span>
                            )}
                            <span className="font-black text-zinc-900 dark:text-white">{s.arName}</span>
                          </div>
                          <span dir="ltr" className="font-mono font-bold text-[11px] text-zinc-700 dark:text-zinc-200">
                            {s.dateOrPeriod}
                          </span>
                        </div>
                        {s.reconciledLive ? (
                          <div className="px-2.5 py-1.5 rounded-lg bg-emerald-100/70 dark:bg-emerald-950/40 text-emerald-900 dark:text-emerald-200 text-[10.5px] font-bold">
                            تم إدماج عمليات 2009-* مباشرة في حساب يوم{' '}
                            <span dir="ltr" className="font-mono">{formatDateDMY(s.reconciledLive.serverDate)}</span>
                            {s.reconciledLive.differsFromSnapshot ? (
                              <span className="block text-[10px] font-normal opacity-90 mt-0.5">
                                قبل إعادة التصنيف: مداخيل {formatMAD(s.reconciledLive.previousIncomeMAD)} · سحوبات{' '}
                                {formatMAD(s.reconciledLive.previousExpensesMAD)} · حصة الحلاق{' '}
                                {formatMAD(s.reconciledLive.previousBarberMAD)} · حصة المحل{' '}
                                {formatMAD(s.reconciledLive.previousShopMAD)}
                              </span>
                            ) : (
                              <span> — الأرقام مطابقة تماماً بتوقيت السيرفر.</span>
                            )}
                          </div>
                        ) : s.auditFlag ? (
                          <div className="px-2.5 py-1.5 rounded-lg bg-orange-100/70 dark:bg-orange-950/40 text-orange-900 dark:text-orange-200 text-[10.5px] font-bold">
                            {s.auditFlag.reason}
                          </div>
                        ) : null}
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 font-mono tabular-nums text-[11px]">
                          <div className="p-1.5 rounded-lg bg-white dark:bg-zinc-900 border border-zinc-100 dark:border-zinc-800">
                            <span className="block text-[9px] text-zinc-500 font-sans">المداخيل</span>
                            <strong className="text-emerald-700 dark:text-emerald-400">
                              {formatMAD(s.collectedAmountMAD)}
                            </strong>
                          </div>
                          <div className="p-1.5 rounded-lg bg-white dark:bg-zinc-900 border border-zinc-100 dark:border-zinc-800">
                            <span className="block text-[9px] text-zinc-500 font-sans">السحوبات</span>
                            <strong className="text-rose-600 dark:text-rose-400">
                              {formatMAD(s.expensesMAD)}
                            </strong>
                          </div>
                          <div className="p-1.5 rounded-lg bg-white dark:bg-zinc-900 border border-zinc-100 dark:border-zinc-800">
                            <span className="block text-[9px] text-zinc-500 font-sans">حصة الحلاق</span>
                            <strong className="text-zinc-900 dark:text-white">
                              {formatMAD(s.barberSharePaidMAD)}
                            </strong>
                          </div>
                          <div className="p-1.5 rounded-lg bg-white dark:bg-zinc-900 border border-zinc-100 dark:border-zinc-800">
                            <span className="block text-[9px] text-zinc-500 font-sans">حصة المحل</span>
                            <strong className="text-emerald-700 dark:text-emerald-400">
                              {formatMAD(s.shopShareMAD)}
                            </strong>
                          </div>
                        </div>
                        <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] text-zinc-500">
                          <span>
                            أكدها: <strong className="text-zinc-700 dark:text-zinc-300">{s.confirmedBy}</strong>
                          </span>
                          <span className="font-mono">
                            وقت السيرفر:{' '}
                            <span dir="ltr" className="font-bold text-emerald-700 dark:text-emerald-300">
                              {s.confirmedAt ? s.confirmedAt.replace('T', ' ').slice(0, 19) : '—'}
                            </span>
                          </span>
                        </div>
                        {s.note && (
                          <div className="text-[10.5px] text-zinc-600 dark:text-zinc-400 border-t border-zinc-200/70 dark:border-zinc-800 pt-1">
                            {s.note}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                );
              })()}
            </div>
          )}

          {accountantTab === 'trial' && (
            <div className="space-y-3 text-xs">
              <div className="p-3 rounded-xl bg-amber-50/70 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-500/35 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="font-black text-amber-900 dark:text-amber-200">
                    سجل تجريبي معزول — شهرا 2026-10 و 2026-11
                  </div>
                  <p className="text-[11px] text-amber-800/80 dark:text-amber-300/80">
                    هاد العمليات معزولة تماماً وما كتأثرش على حساب دورة 2026-12 الحالية. تبقى محفوظة وقابلة للتصدير.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setExcelModalOpen(true)}
                  className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[11px] flex items-center gap-1.5 cursor-pointer"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                  <span>تصدير Excel</span>
                </button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono tabular-nums">
                <div className="p-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800">
                  <span className="block text-[10px] font-sans text-zinc-500">إجمالي المداخيل</span>
                  <strong className="text-sm text-emerald-700 dark:text-emerald-400">
                    {formatMAD(trialMonthsRollup.totalIncomeMAD)}
                  </strong>
                </div>
                <div className="p-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800">
                  <span className="block text-[10px] font-sans text-zinc-500">إجمالي المصاريف</span>
                  <strong className="text-sm text-rose-600 dark:text-rose-400">
                    {formatMAD(trialMonthsRollup.totalExpensesMAD)}
                  </strong>
                </div>
                <div className="p-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800">
                  <span className="block text-[10px] font-sans text-zinc-500">حصص الحلاقين</span>
                  <strong className="text-sm text-zinc-900 dark:text-white">
                    {formatMAD(trialMonthsRollup.totalBarberSharesMAD)}
                  </strong>
                </div>
                <div className="p-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800">
                  <span className="block text-[10px] font-sans text-zinc-500">حصة المحل</span>
                  <strong className="text-sm text-emerald-700 dark:text-emerald-400">
                    {formatMAD(trialMonthsRollup.totalShopShareMAD)}
                  </strong>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                {trialMonthsRollup.byBarber
                  .filter((b) => b.entryCount > 0)
                  .map((b) => (
                    <button
                      key={b.barberId}
                      type="button"
                      onClick={() =>
                        startUiTransition(() => {
                          setTrialSearch(b.arName);
                          setTrialEntriesExpanded(true);
                        })
                      }
                      className="w-full text-start p-2.5 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 hover:border-amber-400 dark:hover:border-amber-500/60 space-y-1 cursor-pointer active:scale-[0.99]"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-black text-zinc-900 dark:text-white">{b.arName}</span>
                        <span className="text-[10px] font-mono text-zinc-500">{b.entryCount} عملية</span>
                      </div>
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] font-mono tabular-nums">
                        <span className="text-emerald-700 dark:text-emerald-400">حط: {formatMAD(b.incomeMAD)}</span>
                        <span className="text-rose-600 dark:text-rose-400">هز: {formatMAD(b.expensesMAD)}</span>
                        <span className="text-zinc-700 dark:text-zinc-300">المحل: {formatMAD(b.shopShareMAD)}</span>
                      </div>
                    </button>
                  ))}
              </div>

              <div className="border border-zinc-200 dark:border-zinc-800 rounded-xl overflow-hidden">
                <button
                  type="button"
                  onClick={() => setTrialEntriesExpanded((p) => !p)}
                  className="w-full px-3 py-2 bg-zinc-50 dark:bg-zinc-900 flex items-center justify-between font-bold text-zinc-800 dark:text-zinc-200 cursor-pointer"
                >
                  <span>سجل العمليات التجريبية ({trialMonthsRollup.totalEntryCount})</span>
                  <span>{trialEntriesExpanded ? 'إخفاء ▲' : 'عرض التفاصيل ▼'}</span>
                </button>
                {trialEntriesExpanded && (
                  <div className="p-3 space-y-2">
                    <ClearableSearchInput
                      value={trialSearch}
                      onChange={setTrialSearch}
                      placeholder="بحث بالاسم أو التاريخ أو الملاحظة..."
                      className="w-full sm:w-80"
                    />
                    <div className="divide-y divide-zinc-100 dark:divide-zinc-800 max-h-96 overflow-y-auto">
                      {trialMonthsRollup.entries
                        .filter((e) => {
                          if (!trialSearch.trim()) return true;
                          return matchesClientSearch(trialSearch, {
                            names: [e.barberName, e.clientName, e.createdByName],
                            extraTexts: [
                              e.date,
                              getAuthoritativeCaisseEntryDate(e),
                              e.note,
                              ...(e.serviceNames || []),
                            ],
                          });
                        })
                        .slice(0, 100)
                        .map((e) => {
                          const effDate = getAuthoritativeCaisseEntryDate(e);
                          return (
                            <div
                              key={e.id}
                              className="py-2 flex flex-wrap items-center justify-between gap-2 text-[11px]"
                            >
                              <div className="min-w-0">
                                <span className="font-bold text-zinc-900 dark:text-white">
                                  {getCaisseBarberMeta(e.barberId, roster).arName}
                                </span>{' '}
                                <span className="font-mono text-zinc-500">· {formatDateDMY(effDate)}</span>
                                {isCaisseEntryClockSkewed(e) && (
                                  <span className="ms-1 text-[10px] font-mono text-orange-700 dark:text-orange-300">
                                    (جهاز: {e.date})
                                  </span>
                                )}
                                {e.note && <span className="ms-1.5 text-zinc-500">· {e.note}</span>}
                              </div>
                              <span className="font-mono font-bold tabular-nums text-zinc-900 dark:text-white">
                                {formatMAD(e.amountPaidMAD)}
                              </span>
                            </div>
                          );
                        })}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {accountantTab === 'archives' && (
            <div className="space-y-3 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-[11px] text-zinc-600 dark:text-zinc-400">
                  <AlertTriangle className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                  <span>
                    فحص شامل لجميع العمليات والأرشيفات والتصفيات (بدون أي حذف أو تصفير على Firestore).
                  </span>
                </div>
                {sessionRole === 'master' && timestampAudit.pendingFirestoreCorrectionCount > 0 && (
                  <button
                    type="button"
                    disabled={isSyncingServerDates}
                    onClick={() => void handlePersistServerDates()}
                    className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-black text-[11px] cursor-pointer disabled:opacity-60 shrink-0"
                  >
                    {isSyncingServerDates
                      ? 'جاري الحفظ...'
                      : `تصحيح وحفظ الكل بتوقيت السيرفر (${timestampAudit.pendingFirestoreCorrectionCount})`}
                  </button>
                )}
              </div>

              {/* Audit Summary KPI Strip — every card is interactive */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    startUiTransition(() => setAuditRebucketedOpen(true));
                    scrollToAuditSection('audit-rebucketed-section');
                  }}
                  className="text-start p-2.5 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/25 border border-emerald-200 dark:border-emerald-500/30 hover:border-emerald-400 active:scale-[0.98] cursor-pointer"
                >
                  <div className="text-[10px] font-bold text-emerald-800 dark:text-emerald-300">
                    2009-* أُعيد تصنيفها بالسيرفر
                  </div>
                  <div className="text-base font-black font-mono text-emerald-700 dark:text-emerald-400">
                    {timestampAudit.reBucketedEntries.length}
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    startUiTransition(() => setAuditManualOpen(true));
                    scrollToAuditSection('audit-manual-section');
                  }}
                  className="text-start p-2.5 rounded-xl bg-orange-50/80 dark:bg-orange-950/25 border border-orange-200 dark:border-orange-500/35 hover:border-orange-400 active:scale-[0.98] cursor-pointer"
                >
                  <div className="text-[10px] font-bold text-orange-800 dark:text-orange-300">
                    مراجعة يدوية (شاذ بدون سيرفر)
                  </div>
                  <div className="text-base font-black font-mono text-orange-700 dark:text-orange-400">
                    {timestampAudit.manualReviewSkewedNoServerTs.length}
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    startUiTransition(() => {
                      setSettlementTypeFilter('flagged');
                      setSettlementBarberFilter('all');
                      setAccountantTab('settlements');
                    })
                  }
                  className="text-start p-2.5 rounded-xl bg-amber-50/80 dark:bg-amber-950/25 border border-amber-200 dark:border-amber-500/35 hover:border-amber-400 active:scale-[0.98] cursor-pointer"
                >
                  <div className="text-[10px] font-bold text-amber-800 dark:text-amber-300">
                    تصفيات: مراجعة / غير مطابق
                  </div>
                  <div className="text-base font-black font-mono text-amber-700 dark:text-amber-400">
                    {timestampAudit.totalFlaggedSettlements}
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    startUiTransition(() => setAuditLegacyOpen(true));
                    scrollToAuditSection('audit-legacy-section');
                  }}
                  className="text-start p-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 hover:border-zinc-400 active:scale-[0.98] cursor-pointer"
                >
                  <div className="text-[10px] font-bold text-zinc-700 dark:text-zinc-300">
                    سجلات قديمة بدون طابع سيرفر
                  </div>
                  <div className="text-base font-black font-mono text-zinc-800 dark:text-zinc-200">
                    {timestampAudit.manualReviewLegacyNoServerTs.length}
                  </div>
                </button>
              </div>

              {/* Barber Balance Returns / Repayments from 2009-* */}
              {barberReturnsFrom2009.length > 0 && (
                <div className="rounded-xl border border-sky-200 dark:border-sky-500/35 bg-sky-50/50 dark:bg-sky-950/20 p-3 space-y-2">
                  <div className="font-black text-sky-900 dark:text-sky-200 text-[11.5px]">
                    ملخص «رجع للحساب» وخلاص الكريدي والتعديلات من عمليات 2009-* (تُحسب بتوقيت السيرفر وتُرد لكل حلاق)
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {barberReturnsFrom2009.map((r) => (
                      <button
                        key={r.barberId}
                        type="button"
                        onClick={() =>
                          startUiTransition(() => {
                            setSelectedBarberId(r.barberId);
                            setTxScopeFilter('all');
                            setAccountantTab('settlements');
                            setSettlementBarberFilter(r.barberId);
                            setSettlementTypeFilter('all');
                          })
                        }
                        className="w-full text-start p-2.5 rounded-lg bg-white dark:bg-zinc-900 border border-sky-200/70 dark:border-sky-500/25 hover:border-sky-400 active:scale-[0.99] space-y-1 text-[11px] cursor-pointer"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-black text-zinc-900 dark:text-white">{r.arName}</span>
                          <span className="text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                            مُحتسب بالسيرفر: {r.creditedByServerCount}
                            {r.manualPendingCount > 0 ? ` · يدوي: ${r.manualPendingCount}` : ''}
                          </span>
                        </div>
                        <div className="flex flex-wrap gap-x-3 gap-y-0.5 font-mono tabular-nums text-[10.5px] text-zinc-700 dark:text-zinc-300">
                          {r.balanceReturnMAD > 0 && (
                            <span>
                              رجع للحساب: <strong className="text-emerald-700 dark:text-emerald-400">+{formatMAD(r.balanceReturnMAD)}</strong>
                            </span>
                          )}
                          {r.creditRepayMAD > 0 && (
                            <span>
                              خلاص كريدي: <strong className="text-sky-700 dark:text-sky-300">+{formatMAD(r.creditRepayMAD)}</strong>
                            </span>
                          )}
                          {r.floatReturnMAD > 0 && (
                            <span>
                              رجوع الصرف: <strong className="text-amber-700 dark:text-amber-300">{formatMAD(r.floatReturnMAD)}</strong>
                            </span>
                          )}
                          {r.adjustmentNetMAD !== 0 && (
                            <span>
                              تعديل رصيد: <strong dir="ltr">{r.adjustmentNetMAD > 0 ? `+${formatMAD(r.adjustmentNetMAD)}` : formatMAD(r.adjustmentNetMAD)}</strong>
                            </span>
                          )}
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Last Settlement & Combined Total Accounting Summary */}
              <div className="rounded-xl border border-emerald-300/70 dark:border-emerald-500/35 bg-emerald-50/40 dark:bg-emerald-950/15 p-3 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-black text-emerald-900 dark:text-emerald-200 text-[11.5px]">
                    الحساب الكلي شامل آخر تصفية لكل حلاق
                  </span>
                  <span className="font-mono text-[11px] font-black text-emerald-800 dark:text-emerald-300">
                    إجمالي شامل آخر دورة: {formatMAD(lastSettlementTotals.totalCombinedIncomeMAD)} · المحل: {formatMAD(lastSettlementTotals.totalCombinedShopMAD)}
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {lastSettlementTotals.perBarber.map((b) => (
                    <button
                      key={b.barberId}
                      type="button"
                      onClick={() =>
                        startUiTransition(() => {
                          setSelectedBarberId(b.barberId);
                          setSettlementBarberFilter(b.barberId);
                          setSettlementTypeFilter('all');
                          setAccountantTab('settlements');
                        })
                      }
                      className="w-full text-start p-2.5 rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 hover:border-emerald-400 active:scale-[0.99] text-[10.5px] space-y-1 cursor-pointer"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <strong className="text-zinc-900 dark:text-white text-[11px]">{b.arName}</strong>
                        <span className="font-mono text-emerald-700 dark:text-emerald-400 font-black">
                          الكل: {formatMAD(b.combinedIncomeWithLastCycleMAD)}
                        </span>
                      </div>
                      <div className="font-mono tabular-nums text-zinc-600 dark:text-zinc-400 flex flex-wrap gap-x-3 gap-y-0.5">
                        <span>المفتوح: {formatMAD(b.openIncomeMAD)}</span>
                        {b.openReturnMAD > 0 && (
                          <span className="text-sky-700 dark:text-sky-300">رجع للحساب: +{formatMAD(b.openReturnMAD)}</span>
                        )}
                        <span>
                          آخر دورة{b.latestCycleDate ? ` (${formatDateDMY(b.latestCycleDate)})` : ''}: {formatMAD(b.cycleCollectedMAD)}
                        </span>
                        {b.dailyCollectedMAD > 0 && (
                          <span>
                            آخر تصفية يومية{b.dailyDate ? ` (${formatDateDMY(b.dailyDate)})` : ''}: {formatMAD(b.dailyCollectedMAD)}
                          </span>
                        )}
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              {/* Manual Review: Skewed entries with NO server timestamp — inline date correction */}
              {timestampAudit.manualReviewSkewedNoServerTs.length > 0 && (
                <div id="audit-manual-section" className="rounded-xl border border-orange-300 dark:border-orange-500/45 bg-orange-50/50 dark:bg-orange-950/20 overflow-hidden scroll-mt-4">
                  <button
                    type="button"
                    onClick={() => setAuditManualOpen((p) => !p)}
                    className="w-full px-3 py-2 flex items-center justify-between font-black text-orange-900 dark:text-orange-200 cursor-pointer"
                  >
                    <span>
                      ⚠️ قائمة المراجعة اليدوية — صحّح تاريخ كل عملية ({timestampAudit.manualReviewSkewedNoServerTs.length})
                    </span>
                    <span>{auditManualOpen ? 'إخفاء ▲' : 'عرض ▼'}</span>
                  </button>
                  {auditManualOpen && (
                    <div className="px-3 pb-3 divide-y divide-orange-200/70 dark:divide-orange-500/20 max-h-96 overflow-y-auto">
                      {timestampAudit.manualReviewSkewedNoServerTs.map((e) => {
                        const dateVal = inlineFixDates[e.id] ?? businessTodayStr;
                        const isBusy = inlineFixBusyId === e.id;
                        return (
                          <div key={e.id} className="py-2.5 space-y-2 text-[11px]">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="min-w-0">
                                <span className="font-black text-zinc-900 dark:text-white">
                                  {getCaisseBarberMeta(e.barberId, roster).arName}
                                </span>{' '}
                                <span className="px-1.5 py-0.5 rounded bg-zinc-200/70 dark:bg-zinc-800 text-[10px] font-bold text-zinc-800 dark:text-zinc-200">
                                  {formatEntryTypeShortAr(e.type, e.adjustmentDirection)}
                                </span>{' '}
                                <span dir="ltr" className="font-mono text-orange-800 dark:text-orange-300">
                                  {formatClockSkewRefNote(e) || `[خام: ${e.date}]`}
                                </span>
                                {e.note && <span className="block text-[10px] text-zinc-600 dark:text-zinc-400 mt-0.5">{e.note}</span>}
                              </div>
                              <span className="font-mono font-black text-zinc-900 dark:text-white shrink-0">
                                {formatMAD(e.amountPaidMAD)}
                              </span>
                            </div>
                            {sessionRole === 'master' && (
                              <div className="flex flex-wrap items-center gap-1.5">
                                <input
                                  type="date"
                                  dir="ltr"
                                  value={dateVal}
                                  onChange={(ev) =>
                                    setInlineFixDates((prev) => ({ ...prev, [e.id]: ev.target.value }))
                                  }
                                  className="px-2 py-1 rounded-lg border border-orange-300 dark:border-orange-500/50 bg-white dark:bg-zinc-900 text-zinc-900 dark:text-white font-mono text-[11px]"
                                />
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => void handleSaveInlineEntryDate(e)}
                                  className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-black text-[10.5px] cursor-pointer disabled:opacity-60"
                                >
                                  {isBusy ? 'جاري الحفظ...' : 'حفظ التاريخ ✓'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => openEditModalForEntry(e)}
                                  className="px-2.5 py-1 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-800 dark:text-zinc-200 font-bold text-[10.5px] cursor-pointer"
                                >
                                  تعديل كامل
                                </button>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* Re-bucketed 2009-* entries corrected by server timestamp — also editable individually */}
              {timestampAudit.reBucketedEntries.length > 0 && (
                <div id="audit-rebucketed-section" className="rounded-xl border border-emerald-200 dark:border-emerald-500/35 bg-emerald-50/40 dark:bg-emerald-950/15 overflow-hidden scroll-mt-4">
                  <button
                    type="button"
                    onClick={() => setAuditRebucketedOpen((p) => !p)}
                    className="w-full px-3 py-2 flex items-center justify-between font-black text-emerald-900 dark:text-emerald-200 cursor-pointer"
                  >
                    <span>
                      ✓ عمليات 2009-* أُعيد تصنيفها تلقائياً لوقت السيرفر ({timestampAudit.reBucketedEntries.length})
                    </span>
                    <span>{auditRebucketedOpen ? 'إخفاء ▲' : 'عرض ▼'}</span>
                  </button>
                  {auditRebucketedOpen && (
                    <div className="px-3 pb-3 divide-y divide-emerald-200/70 dark:divide-emerald-500/20 max-h-96 overflow-y-auto">
                      {timestampAudit.reBucketedEntries.slice(0, 150).map((item) => {
                        const e = item.entry;
                        const dateVal = inlineFixDates[e.id] ?? item.effectiveServerDate;
                        const isBusy = inlineFixBusyId === e.id;
                        return (
                          <div key={e.id} className="py-2 space-y-1.5 text-[11px]">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="min-w-0">
                                <span className="font-bold text-zinc-900 dark:text-white">
                                  {getCaisseBarberMeta(e.barberId, roster).arName}
                                </span>{' '}
                                <span className="px-1.5 py-0.5 rounded bg-emerald-100 dark:bg-emerald-900/40 text-[10px] font-bold text-emerald-900 dark:text-emerald-200">
                                  {formatEntryTypeShortAr(e.type, e.adjustmentDirection)}
                                </span>{' '}
                                <span dir="ltr" className="font-mono text-emerald-800 dark:text-emerald-300 font-bold">
                                  ← {formatDateDMY(item.effectiveServerDate)}
                                </span>{' '}
                                <span dir="ltr" className="font-mono text-orange-700 dark:text-orange-300 text-[10px]">
                                  {item.refNote}
                                </span>
                              </div>
                              <span className="font-mono font-black text-zinc-900 dark:text-white shrink-0">
                                {formatMAD(e.amountPaidMAD)}
                              </span>
                            </div>
                            {sessionRole === 'master' && (
                              <div className="flex flex-wrap items-center gap-1.5">
                                <input
                                  type="date"
                                  dir="ltr"
                                  value={dateVal}
                                  onChange={(ev) =>
                                    setInlineFixDates((prev) => ({ ...prev, [e.id]: ev.target.value }))
                                  }
                                  className="px-2 py-0.5 rounded-lg border border-emerald-300 dark:border-emerald-600/50 bg-white dark:bg-zinc-900 text-zinc-900 dark:text-white font-mono text-[10.5px]"
                                />
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => void handleSaveInlineEntryDate(e)}
                                  className="px-2 py-0.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-black text-[10px] cursor-pointer disabled:opacity-60"
                                >
                                  {isBusy ? '...' : 'حفظ التاريخ ✓'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => openEditModalForEntry(e)}
                                  className="px-2 py-0.5 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-200 font-bold text-[10px] cursor-pointer"
                                >
                                  تعديل كامل
                                </button>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* Legacy unskewed records with no server timestamp — also editable individually */}
              {timestampAudit.manualReviewLegacyNoServerTs.length > 0 && (
                <div id="audit-legacy-section" className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-900/50 overflow-hidden scroll-mt-4">
                  <button
                    type="button"
                    onClick={() => setAuditLegacyOpen((p) => !p)}
                    className="w-full px-3 py-2 flex items-center justify-between font-bold text-zinc-700 dark:text-zinc-300 cursor-pointer"
                  >
                    <span>
                      سجلات قديمة محفوظة بدون طابع سيرفر ({timestampAudit.manualReviewLegacyNoServerTs.length}) — للمراجعة والتعديل
                    </span>
                    <span>{auditLegacyOpen ? 'إخفاء ▲' : 'عرض ▼'}</span>
                  </button>
                  {auditLegacyOpen && (
                    <div className="px-3 pb-3 divide-y divide-zinc-200/70 dark:divide-zinc-800 max-h-80 overflow-y-auto">
                      {timestampAudit.manualReviewLegacyNoServerTs.slice(0, 100).map((e) => {
                        const eff = getAuthoritativeCaisseEntryDate(e);
                        const dateVal = inlineFixDates[e.id] ?? (eff >= '2026-01-01' ? eff : businessTodayStr);
                        const isBusy = inlineFixBusyId === e.id;
                        return (
                          <div key={e.id} className="py-2 space-y-1.5 text-[11px]">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="min-w-0">
                                <span className="font-bold text-zinc-900 dark:text-white">
                                  {getCaisseBarberMeta(e.barberId, roster).arName}
                                </span>{' '}
                                <span className="px-1.5 py-0.5 rounded bg-zinc-200/70 dark:bg-zinc-800 text-[10px] font-bold text-zinc-700 dark:text-zinc-300">
                                  {formatEntryTypeShortAr(e.type, e.adjustmentDirection)}
                                </span>{' '}
                                <span dir="ltr" className="font-mono text-zinc-500">· {formatDateDMY(eff)}</span>
                                {e.note && <span className="text-zinc-500"> · {e.note}</span>}
                              </div>
                              <span className="font-mono font-bold text-zinc-800 dark:text-zinc-200 shrink-0">
                                {formatMAD(e.amountPaidMAD)}
                              </span>
                            </div>
                            {sessionRole === 'master' && (
                              <div className="flex flex-wrap items-center gap-1.5">
                                <input
                                  type="date"
                                  dir="ltr"
                                  value={dateVal}
                                  onChange={(ev) =>
                                    setInlineFixDates((prev) => ({ ...prev, [e.id]: ev.target.value }))
                                  }
                                  className="px-2 py-0.5 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-900 dark:text-white font-mono text-[10.5px]"
                                />
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => void handleSaveInlineEntryDate(e)}
                                  className="px-2 py-0.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-black text-[10px] cursor-pointer disabled:opacity-60"
                                >
                                  {isBusy ? '...' : 'حفظ التاريخ ✓'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => openEditModalForEntry(e)}
                                  className="px-2 py-0.5 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-200 font-bold text-[10px] cursor-pointer"
                                >
                                  تعديل كامل
                                </button>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              <ClearableSearchInput
                value={archiveSearch}
                onChange={setArchiveSearch}
                placeholder="بحث باسم الحلاق أو التاريخ..."
                className="w-full sm:w-80"
              />
              {(() => {
                const filteredArchives = sortedArchives.filter((arc) => {
                  if (!archiveSearch.trim()) return true;
                  const bMeta = getCaisseBarberMeta(arc.barberId, roster);
                  return matchesClientSearch(archiveSearch, {
                    names: [bMeta.arName, bMeta.name],
                    extraTexts: [arc.date],
                  });
                });
                if (filteredArchives.length === 0) {
                  return (
                    <div className="py-6 text-center text-zinc-500 space-y-2">
                      <p>
                        {archiveSearch.trim()
                          ? `لا توجد سجلات أرشيف مطابقة لـ "${archiveSearch.trim()}".`
                          : 'لا توجد سجلات مؤرشفة للأيام السابقة بعد.'}
                      </p>
                      {archiveSearch.trim() && (
                        <button
                          type="button"
                          onClick={() => setArchiveSearch('')}
                          className="px-3 py-1 rounded-lg bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-200 font-bold text-[11px] cursor-pointer"
                        >
                          عرض الكل
                        </button>
                      )}
                    </div>
                  );
                }
                const skewedArchiveIds = new Set(timestampAudit.skewedArchives.map((a) => a.id));
                return filteredArchives.map((arc) => {
                  const isSkewedArc = skewedArchiveIds.has(arc.id);
                  return (
                    <div
                      key={arc.id}
                      className={`p-3 rounded-xl border flex flex-wrap items-center justify-between gap-2 ${
                        isSkewedArc
                          ? 'bg-orange-50/40 dark:bg-orange-950/20 border-orange-300 dark:border-orange-500/45'
                          : 'bg-zinc-50 dark:bg-zinc-950 border-zinc-200 dark:border-zinc-800'
                      }`}
                    >
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-mono font-black text-zinc-900 dark:text-white">
                          {formatDateDMY(arc.date)}
                        </span>
                        {isSkewedArc && (
                          <span className="px-1.5 py-0.5 rounded bg-orange-100 dark:bg-orange-500/20 text-orange-800 dark:text-orange-200 text-[10px] font-black border border-orange-300 dark:border-orange-500/40">
                            ⚠️ مراجعة / غير مطابق
                          </span>
                        )}
                        <span>·</span>
                        <span className="font-bold">{getCaisseBarberMeta(arc.barberId, roster).arName}</span>
                        <span>·</span>
                        <span className="text-zinc-500 font-mono">{arc.entryCount} عمليات</span>
                      </div>
                      <div className="flex items-center gap-3 font-mono tabular-nums">
                        <span className="text-emerald-700 dark:text-emerald-400">
                          +{formatMAD(arc.incomeMAD + arc.repaymentIncomeMAD)}
                        </span>
                        <span className="text-rose-600 dark:text-rose-400">-{formatMAD(arc.expensesMAD)}</span>
                      </div>
                    </div>
                  );
                });
              })()}
            </div>
          )}
        </div>
      )}

      {/* Interactive Drill-Down Modal for Caisse KPI & Summary Boxes (List -> Detailed Entry Breakdown) */}
      {drillModal && drillViewData && (
        <ModalPortal>
          <div
            className="fixed inset-0 z-[100] flex items-center justify-center p-4 sb-modal-backdrop"
            onClick={() => {
              setSelectedDrillEntry(null);
              setDrillModal(null);
            }}
          >
            <div
              className={`w-full max-w-2xl max-h-[86vh] flex flex-col rounded-2xl bg-white dark:bg-[#141720] border border-stone-200 dark:border-zinc-800 shadow-2xl overflow-hidden text-xs ${activeTone.topAccentClass} ${activeTone.borderLeftClass}`}
              onClick={(e) => e.stopPropagation()}
            >
            {/* Modal Header */}
            <div className={`p-4 flex items-start justify-between gap-3 ${activeTone.headerBandClass}`}>
              <div className="min-w-0 space-y-0.5">
                <h4 className="text-sm font-black text-zinc-900 dark:text-white">
                  {drillViewData.title}
                </h4>
                <p className="text-[11px] text-zinc-600 dark:text-zinc-300">
                  {drillViewData.subtitle}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span
                  dir="ltr"
                  className={`font-mono font-black text-base tabular-nums ${drillViewData.accentCls}`}
                >
                  {drillViewData.totalLabel}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedDrillEntry(null);
                    setDrillModal(null);
                  }}
                  className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Modal Body: Either Clickable List OR Single Entry Detail Card */}
            <div className="p-4 overflow-y-auto space-y-2.5 flex-1">
              {selectedDrillEntry ? (
                (() => {
                  const badge = formatEntryTypeBadge(
                    selectedDrillEntry.type,
                    selectedDrillEntry.adjustmentDirection,
                    selectedDrillEntry.note
                  );
                  const entryMeta = getCaisseBarberMeta(selectedDrillEntry.barberId, roster);
                  const isOpenCred =
                    (Number(selectedDrillEntry.creditRemainingMAD) || 0) > 0 &&
                    selectedDrillEntry.creditStatus !== 'paid';
                  const waUrl = isOpenCred
                    ? buildCreditWhatsAppReminderUrl({
                        clientPhone: selectedDrillEntry.clientPhone,
                        clientName: selectedDrillEntry.clientName,
                        amountOwedMAD: selectedDrillEntry.creditRemainingMAD,
                        creditorName: entryMeta.arName,
                        creditDate: selectedDrillEntry.date,
                        note: selectedDrillEntry.note,
                        lang,
                      })
                    : null;
                  const selectedPendingReq = pendingEntryRequestByEntryId.get(selectedDrillEntry.id);
                  const isRequestModeItem =
                    sessionRole !== 'master' && !isHassanSelectedInCaisse;
                  const exactTime = formatTimeHM(getAuthoritativeCaisseEntryIso(selectedDrillEntry));

                  return (
                    <div className="space-y-3">
                      <button
                        type="button"
                        onClick={() => setSelectedDrillEntry(null)}
                        className="px-3 py-1.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-800 dark:text-zinc-200 font-bold text-xs cursor-pointer inline-flex items-center gap-1.5"
                      >
                        <span>← رجوع لقائمة المبالغ</span>
                      </button>

                      <div className="p-4 rounded-2xl bg-zinc-50 dark:bg-zinc-900/90 border border-zinc-200 dark:border-zinc-800 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200/70 dark:border-zinc-800 pb-2.5">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className={`px-2.5 py-0.5 rounded-md text-[11px] font-bold border ${badge.cls}`}>
                              {badge.label}
                            </span>
                            {selectedPendingReq && (
                              <span className="px-2 py-0.5 rounded-md bg-amber-100 dark:bg-amber-500/20 text-amber-900 dark:text-amber-300 border border-amber-300 dark:border-amber-500/40 text-[10px] font-black shrink-0">
                                قيد مراجعة حسن (
                                {selectedPendingReq.requestKind === 'delete'
                                  ? 'حذف'
                                  : selectedPendingReq.proposedBarberId &&
                                    selectedPendingReq.proposedBarberId !== selectedPendingReq.barberId
                                  ? 'تحويل'
                                  : 'تعديل'}
                                )
                              </span>
                            )}
                            {renderEntryOriginBadge(selectedDrillEntry)}
                            <span className="font-bold text-zinc-900 dark:text-white">
                              {entryMeta.arName}
                            </span>
                          </div>
                          <span
                            dir="ltr"
                            className={`text-lg font-black font-mono tabular-nums ${
                              selectedDrillEntry.type === 'expense' ||
                              selectedDrillEntry.type === 'float_return' ||
                              (selectedDrillEntry.type === 'barber_adjustment' &&
                                selectedDrillEntry.adjustmentDirection === 'debit')
                                ? 'text-rose-700 dark:text-rose-400'
                                : 'text-emerald-700 dark:text-emerald-400'
                            }`}
                          >
                            {badge.sign}
                            {drillViewData.canShowAmounts
                              ? `${Math.round(Number(selectedDrillEntry.amountPaidMAD) || 0).toLocaleString('en-US')} MAD`
                              : '••• MAD'}
                          </span>
                        </div>

                        <div className="grid grid-cols-2 gap-2 text-[11px]">
                          <div className="p-2.5 rounded-xl bg-white dark:bg-zinc-950 border border-zinc-200/70 dark:border-zinc-800">
                            <span className="text-zinc-400 block">التاريخ والساعة</span>
                            <strong dir="ltr" className="font-mono text-zinc-900 dark:text-white">
                              {formatDateDMY(selectedDrillEntry.date)} · {exactTime}
                            </strong>
                          </div>
                          <div className="p-2.5 rounded-xl bg-white dark:bg-zinc-950 border border-zinc-200/70 dark:border-zinc-800">
                            <span className="text-zinc-400 block">سجله</span>
                            <strong className="text-zinc-900 dark:text-white">
                              {selectedDrillEntry.createdByName}
                            </strong>
                          </div>
                        </div>

                        {selectedDrillEntry.serviceNames && selectedDrillEntry.serviceNames.length > 0 && (
                          <div className="space-y-1">
                            <span className="text-[11px] font-bold text-zinc-500">الخدمات:</span>
                            <div className="flex flex-wrap gap-1.5">
                              {selectedDrillEntry.serviceNames.map((sn, i) => (
                                <span
                                  key={i}
                                  className="px-2.5 py-1 rounded-lg bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 font-bold text-zinc-800 dark:text-zinc-200"
                                >
                                  {sn}
                                </span>
                              ))}
                            </div>
                          </div>
                        )}

                        {(selectedDrillEntry.clientName || selectedDrillEntry.clientPhone) && (
                          <div className="p-2.5 rounded-xl bg-white dark:bg-zinc-950 border border-zinc-200/70 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2 font-bold text-zinc-900 dark:text-white">
                              <User className="w-4 h-4 text-zinc-400" />
                              <span>{selectedDrillEntry.clientName || 'زبون'}</span>
                            </div>
                            {selectedDrillEntry.clientPhone && (
                              <span dir="ltr" className="font-mono text-zinc-500 dark:text-zinc-300">
                                {selectedDrillEntry.clientPhone}
                              </span>
                            )}
                          </div>
                        )}

                        {Number(selectedDrillEntry.creditAmountMAD) > 0 && (
                          <div className="p-2.5 rounded-xl bg-orange-50/80 dark:bg-orange-950/25 border border-orange-200 dark:border-orange-500/30 font-mono text-[11px] text-orange-800 dark:text-orange-200 space-y-0.5">
                            <div>الإجمالي المتفق عليه: {formatMAD(selectedDrillEntry.expectedAmountMAD)}</div>
                            <div>أصل الكريدي: {formatMAD(selectedDrillEntry.creditAmountMAD)}</div>
                            <div className="font-black">
                              الباقي المستحق حالياً: {formatMAD(selectedDrillEntry.creditRemainingMAD)}
                            </div>
                            {selectedDrillEntry.expectedRepaymentDate && (
                              <div>موعد الأداء: {formatDateDMY(selectedDrillEntry.expectedRepaymentDate)}</div>
                            )}
                          </div>
                        )}

                        {selectedDrillEntry.note && (
                          <div className="p-2.5 rounded-xl bg-white dark:bg-zinc-950 border border-zinc-200/70 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300">
                            <span className="font-bold text-zinc-500">ملاحظة: </span>
                            {selectedDrillEntry.note}
                          </div>
                        )}

                        {selectedDrillEntry.type === 'barber_adjustment' &&
                          selectedDrillEntry.adjustmentDirection !== 'debit' &&
                          !isNegativeClearAdjustmentNote(selectedDrillEntry.note) && (
                            <div className="p-2.5 rounded-xl bg-amber-50/90 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-500/40 text-amber-950 dark:text-amber-100 space-y-0.5">
                              <div className="font-black text-xs">
                                مصدر هاد الرصيد (رصيد مدوّر من الشهر الفايت):
                              </div>
                              <p className="text-[11px] leading-relaxed">
                                هاد المبلغ هو رصيد مدوّر من الشهر الفايت — داز{' '}
                                {isViewingOwnAccount
                                  ? 'ليك وبقى ليك في الحساب حتى تبغيه'
                                  : `لـ ${entryMeta.arName} وبقى ليه في الحساب حتى يبغيه`}.
                              </p>
                            </div>
                          )}

                        <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                          {waUrl && (
                            <a
                              href={waUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold inline-flex items-center gap-1.5 shadow-xs transition-colors"
                            >
                              <MessageCircle className="w-4 h-4" />
                              <span>تذكير واتساب للزبون</span>
                            </a>
                          )}
                          <button
                            type="button"
                            onClick={() =>
                              triggerEntryAction(selectedDrillEntry, 'edit', {
                                closeDrillModalOnDirectEdit: true,
                              })
                            }
                            title={isRequestModeItem ? 'طلب تعديل العملية (مراجعة حسن)' : 'تعديل العملية'}
                            className="px-3 py-2 rounded-xl bg-zinc-900 dark:bg-amber-500 text-white dark:text-zinc-950 font-black inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            <span>{isRequestModeItem ? 'طلب تعديل' : 'تعديل العملية'}</span>
                          </button>
                          {!isFloatEntryType(selectedDrillEntry.type) && (
                            <button
                              type="button"
                              onClick={() => triggerEntryAction(selectedDrillEntry, 'transfer')}
                              title={
                                isRequestModeItem
                                  ? 'طلب تحويل العملية (مراجعة حسن)'
                                  : 'تحويل العملية (ترونسفير) لحلاق آخر'
                              }
                              className="px-3 py-2 rounded-xl bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-500/35 text-indigo-700 dark:text-indigo-300 font-black inline-flex items-center gap-1.5 cursor-pointer hover:bg-indigo-100"
                            >
                              <ArrowRightLeft className="w-3.5 h-3.5" />
                              <span>{isRequestModeItem ? 'طلب تحويل' : 'تحويل / ترونسفير'}</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => triggerEntryAction(selectedDrillEntry, 'delete')}
                            title={isRequestModeItem ? 'طلب حذف العملية (مراجعة حسن)' : 'حذف العملية'}
                            className="px-3 py-2 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-500/35 text-rose-700 dark:text-rose-300 font-black inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>{isRequestModeItem ? 'طلب حذف' : 'حذف العملية'}</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })()
              ) : (
                <>
                  {drillModal.kind === 'net_balance' &&
                    sessionRole === 'caisse' &&
                    (activeBarberId === 'hassan' || activeBarberMeta.isOwner ? (
                      <div className="p-3 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-500/35 grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px] font-mono tabular-nums">
                        <div className="p-2 rounded-lg bg-white dark:bg-zinc-900 border border-stone-200/80 dark:border-zinc-800">
                          <span className="text-zinc-500 dark:text-zinc-400 block text-[10px]">
                            مداخيل حسن
                          </span>
                          <strong className="text-emerald-700 dark:text-emerald-400">
                            {drillViewData.canShowAmounts
                              ? `${Math.round(displayedDayIntakeStats.displayedIncomeMAD).toLocaleString('en-US')} MAD`
                              : '••• MAD'}
                          </strong>
                        </div>
                        <div className="p-2 rounded-lg bg-white dark:bg-zinc-900 border border-stone-200/80 dark:border-zinc-800">
                          <span className="text-zinc-500 dark:text-zinc-400 block text-[10px]">
                            فلوس الصرف (حسن)
                          </span>
                          <strong className="text-amber-700 dark:text-amber-300">
                            {drillViewData.canShowAmounts
                              ? `${Math.round(displayedDayIntakeStats.displayedFloatMAD).toLocaleString('en-US')} MAD`
                              : '••• MAD'}
                          </strong>
                        </div>
                        <div className="p-2 rounded-lg bg-white dark:bg-zinc-900 border border-stone-200/80 dark:border-zinc-800">
                          <span className="text-zinc-500 dark:text-zinc-400 block text-[10px]">
                            مصاريف حسن فقط
                          </span>
                          <strong className="text-rose-700 dark:text-rose-400">
                            {drillViewData.canShowAmounts
                              ? `${Math.round(displayedDayIntakeStats.displayedExpensesMAD).toLocaleString('en-US')} MAD`
                              : '••• MAD'}
                          </strong>
                        </div>
                        <div className="p-2 rounded-lg bg-white dark:bg-zinc-900 border border-emerald-300 dark:border-emerald-500/40">
                          <span className="text-zinc-500 dark:text-zinc-400 block text-[10px]">
                            المجر كامل (حسن)
                          </span>
                          <strong
                            dir="ltr"
                            className={
                              displayedDayIntakeStats.displayedDrawerCashMAD < 0
                                ? 'text-rose-700 dark:text-rose-400'
                                : 'text-emerald-700 dark:text-emerald-400'
                            }
                          >
                            {drillViewData.canShowAmounts
                              ? `${Math.round(displayedDayIntakeStats.displayedDrawerCashMAD).toLocaleString('en-US')} MAD`
                              : '••• MAD'}
                          </strong>
                        </div>
                      </div>
                    ) : (
                      <div className="p-3 rounded-xl bg-amber-50/70 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-500/35 grid grid-cols-2 sm:grid-cols-3 gap-2 text-[11px] font-mono tabular-nums">
                        <div className="p-2 rounded-lg bg-white dark:bg-zinc-900 border border-stone-200/80 dark:border-zinc-800">
                          <span className="text-zinc-500 dark:text-zinc-400 block text-[10px]">
                            إجمالي المداخيل (الدورة)
                          </span>
                          <strong className="text-emerald-700 dark:text-emerald-400">
                            {drillViewData.canShowAmounts
                              ? `${Math.round(cycleBalance.incomeMAD).toLocaleString('en-US')} MAD`
                              : '••• MAD'}
                          </strong>
                        </div>
                        <div className="p-2 rounded-lg bg-white dark:bg-zinc-900 border border-stone-200/80 dark:border-zinc-800">
                          <span className="text-zinc-500 dark:text-zinc-400 block text-[10px]">
                            حصة الحلاق ({cycleBalance.commissionPercent}%)
                          </span>
                          <strong className="text-zinc-900 dark:text-white">
                            {drillViewData.canShowAmounts
                              ? `${Math.round(cycleBalance.barberGrossShareMAD).toLocaleString('en-US')} MAD`
                              : '••• MAD'}
                          </strong>
                        </div>
                        <div className="p-2 rounded-lg bg-white dark:bg-zinc-900 border border-stone-200/80 dark:border-zinc-800">
                          <span className="text-zinc-500 dark:text-zinc-400 block text-[10px]">
                            مجموع السحوبات (الدورة)
                          </span>
                          <strong className="text-rose-700 dark:text-rose-400">
                            {drillViewData.canShowAmounts
                              ? `${Math.round(cycleBalance.expensesMAD).toLocaleString('en-US')} MAD`
                              : '••• MAD'}
                          </strong>
                        </div>
                        {cycleBalance.carryForwardMAD !== 0 && (
                          <div className="p-2 rounded-lg bg-white dark:bg-zinc-900 border border-stone-200/80 dark:border-zinc-800">
                            <span className="text-zinc-500 dark:text-zinc-400 block text-[10px]">
                              {cycleBalance.carryForwardMAD > 0
                                ? 'رصيد مدوّر من الشهر الفايت'
                                : 'فارق سالب مدوّر من الشهر الفايت'}
                            </span>
                            <strong
                              dir="ltr"
                              className={
                                cycleBalance.carryForwardMAD > 0
                                  ? 'text-emerald-700 dark:text-emerald-400'
                                  : 'text-rose-700 dark:text-rose-300'
                              }
                            >
                              {cycleBalance.carryForwardMAD > 0 ? '+' : ''}
                              {drillViewData.canShowAmounts
                                ? `${Math.round(cycleBalance.carryForwardMAD).toLocaleString('en-US')} MAD`
                                : '••• MAD'}
                            </strong>
                          </div>
                        )}
                        {cycleBalance.barberAdjustmentMAD !== 0 && (
                          <div className="p-2 rounded-lg bg-white dark:bg-zinc-900 border border-stone-200/80 dark:border-zinc-800">
                            <span className="text-zinc-500 dark:text-zinc-400 block text-[10px]">
                              {cycleBalance.barberAdjustmentMAD > 0
                                ? cycleBalance.barberNetOwedMAD === 0
                                  ? 'تصفية رصيد سالب'
                                  : 'رصيد مدوّر / مضاف من الشهر الفايت'
                                : 'خصم / تعديل للرصيد'}
                            </span>
                            <strong
                              dir="ltr"
                              className={
                                cycleBalance.barberAdjustmentMAD > 0
                                  ? 'text-amber-700 dark:text-amber-300'
                                  : 'text-rose-700 dark:text-rose-300'
                              }
                            >
                              {cycleBalance.barberAdjustmentMAD > 0 ? '+' : ''}
                              {drillViewData.canShowAmounts
                                ? `${Math.round(cycleBalance.barberAdjustmentMAD).toLocaleString('en-US')} MAD`
                                : '••• MAD'}
                            </strong>
                          </div>
                        )}
                        {cycleBalance.balanceReturnMAD > 0 && (
                          <div className="p-2 rounded-lg bg-white dark:bg-zinc-900 border border-teal-200 dark:border-teal-500/35">
                            <span className="text-zinc-500 dark:text-zinc-400 block text-[10px]">
                              إرجاع سحوبات / إضافة للرصيد
                            </span>
                            <strong dir="ltr" className="text-teal-700 dark:text-teal-300">
                              +
                              {drillViewData.canShowAmounts
                                ? `${Math.round(cycleBalance.balanceReturnMAD).toLocaleString('en-US')} MAD`
                                : '••• MAD'}
                            </strong>
                          </div>
                        )}
                        <div className="p-2 rounded-lg bg-white dark:bg-zinc-900 border border-amber-300 dark:border-amber-500/40 flex items-start justify-between gap-1.5">
                          <div className="min-w-0">
                            <span className="text-zinc-500 dark:text-zinc-400 block text-[10px]">
                              شحال بقى ليه في الحساب كامل
                            </span>
                            <strong
                              dir="ltr"
                              className={
                                cycleBalance.barberNetOwedMAD < 0
                                  ? 'text-rose-700 dark:text-rose-400'
                                  : 'text-amber-700 dark:text-amber-300'
                              }
                            >
                              {drillViewData.canShowAmounts
                                ? `${Math.round(cycleBalance.barberNetOwedMAD).toLocaleString('en-US')} MAD`
                                : '••• MAD'}
                            </strong>
                          </div>
                          {!isActiveHassanAccount && (
                            <button
                              type="button"
                              onClick={() => openBalanceReturnModal()}
                              title="إرجاع سحب أو إضافة للرصيد المتبقي"
                              aria-label="إرجاع سحب أو إضافة للرصيد"
                              className="w-6 h-6 rounded-lg bg-teal-50 dark:bg-teal-500/15 border border-teal-300 dark:border-teal-500/40 text-teal-800 dark:text-teal-300 hover:bg-teal-600 hover:text-white flex items-center justify-center shrink-0 cursor-pointer transition-colors"
                            >
                              <Plus className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  {drillModal.kind === 'net_balance' &&
                    !(
                      sessionRole === 'caisse' &&
                      (activeBarberId === 'hassan' || activeBarberMeta.isOwner)
                    ) &&
                    (cycleBalance.carryForwardMAD !== 0 ||
                      (cycleBalance.barberAdjustmentMAD > 0 && cycleBalance.barberNetOwedMAD > 0)) && (
                      <div
                        className={`p-3 rounded-xl border text-[11px] space-y-1 ${
                          cycleBalance.carryForwardMAD < 0
                            ? 'bg-rose-50/80 dark:bg-rose-950/25 border-rose-200 dark:border-rose-500/35 text-rose-900 dark:text-rose-200'
                            : 'bg-amber-50/90 dark:bg-amber-950/30 border-amber-300 dark:border-amber-500/40 text-amber-950 dark:text-amber-100'
                        }`}
                      >
                        <div className="font-black text-xs flex items-center justify-between gap-2 flex-wrap">
                          <span>
                            {cycleBalance.carryForwardMAD < 0
                              ? 'توضيح الفارق السالب المدوّر من الشهر الفايت:'
                              : 'مصدر الرصيد المدوّر من الشهر الفايت:'}
                          </span>
                          <span dir="ltr" className="font-mono font-black">
                            {drillViewData.canShowAmounts
                              ? `${
                                  cycleBalance.carryForwardMAD !== 0
                                    ? `${cycleBalance.carryForwardMAD > 0 ? '+' : ''}${Math.round(cycleBalance.carryForwardMAD).toLocaleString('en-US')}`
                                    : `+${Math.round(cycleBalance.barberAdjustmentMAD).toLocaleString('en-US')}`
                                } MAD`
                              : '••• MAD'}
                          </span>
                        </div>
                        <p className="leading-relaxed">
                          {cycleBalance.carryForwardMAD < 0
                            ? `هاد الفارق السالب بقى مدوّر من الشهر الفايت${
                                cycleBalance.lastSettledDate ? ` (${cycleBalance.lastSettledDate})` : ''
                              } في الحساب المفتوح حتى يتصفّى.`
                            : `رصيد مدوّر من الشهر الفايت${
                                cycleBalance.lastSettledDate ? ` (${cycleBalance.lastSettledDate})` : ''
                              } — داز ${
                                isViewingOwnAccount
                                  ? 'ليك وبقى ليك في الحساب حتى تبغيه وتهزّو'
                                  : `لـ ${activeBarberMeta.arName} وبقى ليه في الحساب حتى يبغيه ويهزّو`
                              }.`}
                        </p>
                      </div>
                    )}
                  {drillModal.kind === 'net_balance' &&
                    sessionRole !== 'caisse' &&
                    !isActiveHassanAccount && (
                      <div className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-teal-50/70 dark:bg-teal-950/25 border border-teal-200 dark:border-teal-500/35 text-[11px]">
                        <span className="font-bold text-teal-900 dark:text-teal-200">
                          إرجاع جزء من السحوبات أو إضافة مبلغ للرصيد المتبقي ({activeBarberMeta.arName})
                        </span>
                        <button
                          type="button"
                          onClick={() => openBalanceReturnModal()}
                          className="px-2.5 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-500 text-white font-black text-[11px] inline-flex items-center gap-1 shrink-0 cursor-pointer transition-colors"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>إرجاع / إضافة</span>
                        </button>
                      </div>
                    )}
                  <ClearableSearchInput
                    value={drillSearch}
                    onChange={setDrillSearch}
                    placeholder="بحث بالاسم أو رقم الهاتف (06 / +212) أو الخدمة..."
                    className="w-full"
                  />
                  {(() => {
                    const hasQ = Boolean(drillSearch.trim());
                    const filteredDrillList = hasQ
                      ? drillViewData.list.filter((item) =>
                          matchesClientSearch(drillSearch, {
                            names: [item.clientName, item.barberName, item.createdByName],
                            phones: [item.clientPhone],
                            extraTexts: [
                              item.note,
                              item.sourceTicketNumber,
                              item.date,
                              ...(item.serviceNames || []),
                            ],
                          })
                        )
                      : drillViewData.list;
                    const filteredDrillManualList = hasQ
                      ? (drillViewData.manualList || []).filter((rec) =>
                          matchesClientSearch(drillSearch, {
                            names: [rec.clientName, rec.barberName, rec.createdBy],
                            phones: [
                              rec.clientPhone,
                              rec.normalizedPhone,
                              ...(Array.isArray(rec.additionalPhones) ? rec.additionalPhones : []),
                              ...(Array.isArray(rec.normalizedAdditionalPhones) ? rec.normalizedAdditionalPhones : []),
                            ],
                            extraTexts: [rec.note, rec.creditDate],
                          })
                        )
                      : drillViewData.manualList || [];
                    return (
                      <>
                        {drillModal.kind === 'net_balance' &&
                          cycleBalance.carryForwardMAD !== 0 &&
                          (!hasQ ||
                            'رصيد مدوّر من الشهر الفايت داز ليه وبقى ليه حتى يبغيه'.includes(
                              drillSearch.trim()
                            ) ||
                            String(Math.abs(Math.round(cycleBalance.carryForwardMAD))).includes(
                              drillSearch.trim()
                            )) && (
                            <div className="p-2.5 rounded-xl border bg-amber-50/75 dark:bg-amber-950/25 border-amber-200 dark:border-amber-500/40 flex items-center justify-between gap-2">
                              <div className="min-w-0 space-y-0.5">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <span
                                    className={`px-1.5 py-0.5 rounded text-[10px] font-bold border ${
                                      cycleBalance.carryForwardMAD > 0
                                        ? 'bg-amber-100 text-amber-900 border-amber-300 dark:bg-amber-500/20 dark:text-amber-200 dark:border-amber-500/40'
                                        : 'bg-rose-100 text-rose-800 border-rose-300 dark:bg-rose-500/20 dark:text-rose-200 dark:border-rose-500/40'
                                    }`}
                                  >
                                    {cycleBalance.carryForwardMAD > 0
                                      ? 'رصيد مدوّر من الشهر الفايت (+)'
                                      : 'فارق سالب مدوّر (−)'}
                                  </span>
                                  <span className="font-bold text-zinc-900 dark:text-white">
                                    {cycleBalance.carryForwardMAD > 0
                                      ? `رصيد مدوّر من الشهر الفايت — داز ${
                                          isViewingOwnAccount
                                            ? 'ليك وبقى ليك حتى تبغيه'
                                            : `لـ ${activeBarberMeta.arName} وبقى ليه حتى يبغيه`
                                        }`
                                      : 'فارق سالب مدوّر من الدورة السابقة'}
                                  </span>
                                </div>
                                <div className="text-[10px] font-mono text-zinc-500 dark:text-zinc-400">
                                  {cycleBalance.lastSettledDate
                                    ? `من تصفية ${cycleBalance.lastSettledDate}`
                                    : 'من الدورة السابقة'}{' '}
                                  · متبقي بالحساب المفتوح
                                </div>
                              </div>
                              <span
                                dir="ltr"
                                className={`font-mono font-black text-sm tabular-nums shrink-0 ${
                                  cycleBalance.carryForwardMAD > 0
                                    ? 'text-emerald-700 dark:text-emerald-400'
                                    : 'text-rose-700 dark:text-rose-400'
                                }`}
                              >
                                {cycleBalance.carryForwardMAD > 0 ? '+' : ''}
                                {drillViewData.canShowAmounts
                                  ? `${Math.round(cycleBalance.carryForwardMAD).toLocaleString('en-US')} MAD`
                                  : '••• MAD'}
                              </span>
                            </div>
                          )}
                        {filteredDrillList.length === 0 &&
                          filteredDrillManualList.length === 0 &&
                          !(drillModal.kind === 'net_balance' && cycleBalance.carryForwardMAD !== 0) && (
                          <div className="py-10 text-center text-zinc-500 dark:text-zinc-400 space-y-2">
                            <p>
                              {hasQ
                                ? `لا توجد نتائج مطابقة للبحث "${drillSearch.trim()}".`
                                : 'لا توجد عمليات مسجلة في هذا البند بعد.'}
                            </p>
                            {hasQ && (
                              <button
                                type="button"
                                onClick={() => setDrillSearch('')}
                                className="px-3 py-1 rounded-lg bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-200 font-bold text-[11px] cursor-pointer"
                              >
                                عرض الكل
                              </button>
                            )}
                          </div>
                        )}
                        {filteredDrillList.map((item) => {
                    const badge = formatEntryTypeBadge(item.type, item.adjustmentDirection, item.note);
                    const effCredRem = getEffectiveCaisseCreditRemaining(item);
                    const itemPendingReq = pendingEntryRequestByEntryId.get(item.id);
                    const isRequestModeRow =
                      sessionRole !== 'master' && !isHassanSelectedInCaisse;
                    const itemTime = formatTimeHM(getAuthoritativeCaisseEntryIso(item));
                    const isCarriedOverItem =
                      item.type === 'barber_adjustment' &&
                      item.adjustmentDirection !== 'debit' &&
                      !isNegativeClearAdjustmentNote(item.note);
                    const label =
                      item.serviceNames && item.serviceNames.length > 0
                        ? item.serviceNames.join(' + ')
                        : isCarriedOverItem
                        ? `رصيد مدوّر من الشهر الفايت — داز ${
                            isViewingOwnAccount
                              ? 'ليك وبقى ليك حتى تبغيه'
                              : `لـ ${activeBarberMeta.arName} وبقى ليه حتى يبغيه`
                          }`
                        : item.clientName || item.note?.trim() || badge.label;
                    const waUrl =
                      effCredRem > 0
                        ? buildCreditWhatsAppReminderUrl({
                            clientPhone: item.clientPhone,
                            clientName: item.clientName,
                            amountOwedMAD: effCredRem,
                            creditorName: getCaisseBarberMeta(item.barberId, roster).arName,
                            creditDate: item.date,
                            note: item.note,
                            lang,
                          })
                        : null;
                    const isBeforeDayClose =
                      drillViewData.closedIso && item.createdAt <= drillViewData.closedIso;
                    const displayVal =
                      drillModal.kind === 'credits_all'
                        ? effCredRem
                        : item.amountPaidMAD;

                    return (
                      <div
                        key={item.id}
                        className={`p-2.5 rounded-xl border flex items-center justify-between gap-2 transition-colors ${
                          isBeforeDayClose
                            ? 'bg-zinc-100/70 dark:bg-zinc-900/40 border-zinc-200 dark:border-zinc-800 opacity-70'
                            : 'bg-zinc-50 dark:bg-zinc-900/80 border-zinc-200 dark:border-zinc-800 hover:border-amber-400'
                        }`}
                      >
                        <div
                          role="button"
                          tabIndex={0}
                          onClick={() => setSelectedDrillEntry(item)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              setSelectedDrillEntry(item);
                            }
                          }}
                          className="flex-1 min-w-0 flex items-center justify-between gap-2 text-start cursor-pointer"
                        >
                          <div className="min-w-0 space-y-0.5">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold border ${badge.cls}`}>
                                {badge.label}
                              </span>
                              {itemPendingReq && (
                                <span className="px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-500/20 text-amber-900 dark:text-amber-300 border border-amber-300 dark:border-amber-500/40 text-[9.5px] font-black">
                                  قيد مراجعة حسن (
                                  {itemPendingReq.requestKind === 'delete'
                                    ? 'حذف'
                                    : itemPendingReq.proposedBarberId &&
                                      itemPendingReq.proposedBarberId !== itemPendingReq.barberId
                                    ? 'تحويل'
                                    : 'تعديل'}
                                  )
                                </span>
                              )}
                              {renderEntryOriginBadge(item)}
                              <span className="font-bold text-zinc-900 dark:text-white truncate">
                                {label}
                              </span>
                              {isBeforeDayClose && (
                                <span className="px-1.5 py-0.5 rounded bg-emerald-100 dark:bg-emerald-500/20 text-emerald-800 dark:text-emerald-300 text-[9px] font-bold">
                                  ضمن إغلاق اليوم
                                </span>
                              )}
                            </div>
                            <div className="text-[10px] font-mono text-zinc-500 flex items-center gap-2 flex-wrap">
                              <span>{formatDateDMY(item.date)} · {itemTime}</span>
                              {item.clientName && <span>· {item.clientName}</span>}
                              {effCredRem > 0 && (
                                <span className="text-orange-700 dark:text-orange-300 font-bold">
                                  كريدي:{' '}
                                  {drillViewData.canShowAmounts
                                    ? `${Math.round(effCredRem).toLocaleString('en-US')} MAD`
                                    : '••• MAD'}
                                </span>
                              )}
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            <span
                              dir="ltr"
                              className={`font-mono font-black text-sm tabular-nums ${
                                item.type === 'expense' ||
                                item.type === 'float_return' ||
                                (item.type === 'barber_adjustment' &&
                                  item.adjustmentDirection === 'debit')
                                  ? 'text-rose-700 dark:text-rose-400'
                                  : 'text-emerald-700 dark:text-emerald-400'
                              }`}
                            >
                              {badge.sign}
                              {drillViewData.canShowAmounts
                                ? `${Math.round(Number(displayVal) || 0).toLocaleString('en-US')} MAD`
                                : '••• MAD'}
                            </span>
                            <Eye className="w-3.5 h-3.5 text-zinc-400" />
                          </div>
                        </div>

                        {waUrl && (
                          <a
                            href={waUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="p-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white shrink-0 shadow-xs transition-colors"
                            title="تذكير مباشر عبر واتساب"
                          >
                            <MessageCircle className="w-3.5 h-3.5" />
                          </a>
                        )}
                        {!isFloatEntryType(item.type) && (
                          <button
                            type="button"
                            onClick={() => triggerEntryAction(item, 'transfer')}
                            className="p-2 rounded-lg bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-500/35 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 shrink-0 cursor-pointer"
                            title={
                              itemPendingReq
                                ? 'قيد مراجعة حسن حالياً'
                                : isRequestModeRow
                                ? 'طلب تحويل العملية (ترونسفير) — مراجعة حسن'
                                : 'تحويل العملية (ترونسفير) لحلاق آخر'
                            }
                          >
                            <ArrowRightLeft className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            triggerEntryAction(item, 'edit', {
                              closeDrillModalOnDirectEdit: true,
                            })
                          }
                          className="p-2 rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-200 hover:border-amber-400 shrink-0 cursor-pointer"
                          title={
                            itemPendingReq
                              ? 'قيد مراجعة حسن حالياً'
                              : isRequestModeRow
                              ? 'طلب تعديل العملية — مراجعة حسن'
                              : 'تعديل العملية'
                          }
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => triggerEntryAction(item, 'delete')}
                          className="p-2 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-500/35 text-rose-700 dark:text-rose-300 hover:bg-rose-100 shrink-0 cursor-pointer"
                          title={
                            itemPendingReq
                              ? 'قيد مراجعة حسن حالياً'
                              : isRequestModeRow
                              ? 'طلب حذف العملية — مراجعة حسن'
                              : 'حذف العملية'
                          }
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    );
                  })}

                  {filteredDrillManualList.map((rec) => {
                    const effRem = getEffectiveManualCreditRemaining(rec);
                    const allPhones = [rec.clientPhone, ...(rec.additionalPhones || [])]
                      .map((p) => String(p || '').trim())
                      .filter(Boolean);
                    const dateLabel = asDateString(rec.creditDate, '') || asIsoString(rec.createdAt, '').slice(0, 10);
                    const waUrl = buildCreditWhatsAppReminderUrl({
                      clientPhone: allPhones[0] || '',
                      clientName: rec.clientName,
                      amountOwedMAD: effRem,
                      creditorName: rec.barberName || activeBarberMeta.arName,
                      creditDate: dateLabel,
                      note: rec.note,
                      lang,
                    });
                    return (
                      <div
                        key={`drill_manual_${rec.id}`}
                        className="p-2.5 rounded-xl border bg-amber-50/60 dark:bg-zinc-900/80 border-amber-200 dark:border-zinc-800 flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0 space-y-0.5 flex-1">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="px-1.5 py-0.5 rounded text-[10px] font-bold border bg-amber-100 dark:bg-amber-500/20 border-amber-300 dark:border-amber-500/40 text-amber-800 dark:text-amber-300">
                              سجل الكريدي
                            </span>
                            <span className="font-bold text-zinc-900 dark:text-white truncate">
                              {rec.clientName}
                            </span>
                          </div>
                          <div className="text-[10px] font-mono text-zinc-500 flex items-center gap-2 flex-wrap">
                            <span>{formatDateDMY(dateLabel)}</span>
                            {allPhones.map((ph, idx) => (
                              <span key={`${ph}-${idx}`} dir="ltr">
                                · {ph}
                              </span>
                            ))}
                            {rec.note && <span className="font-sans">· {rec.note}</span>}
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <span
                            dir="ltr"
                            className="font-mono font-black text-sm tabular-nums text-orange-700 dark:text-orange-300"
                          >
                            {drillViewData.canShowAmounts
                              ? `${Math.round(effRem).toLocaleString('en-US')} MAD`
                              : '••• MAD'}
                          </span>
                          {waUrl && (
                            <a
                              href={waUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="p-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white shrink-0 shadow-xs transition-colors"
                              title="تذكير مباشر عبر واتساب"
                            >
                              <MessageCircle className="w-3.5 h-3.5" />
                            </a>
                          )}
                        </div>
                      </div>
                    );
                  })}
                      </>
                    );
                  })()}
                </>
              )}
            </div>
          </div>
        </div>
        </ModalPortal>
      )}

      {drawerBreakdownModalNode}
      {pendingEntryRequestsModalNode}
      {hassanPinModalNode}
      {negativeOverrunModalNode}

      {/* Master Admin: Isolated Barber Balance Adjust / Clear Negative Modal */}
      {sessionRole === 'master' && balanceAdjustModalOpen && activeBarberId && (
        <ModalPortal>
          <div
            className="fixed inset-0 z-[110] flex items-center justify-center p-4 sb-modal-backdrop"
            onClick={() => !balanceAdjustBusy && setBalanceAdjustModalOpen(false)}
          >
            <form
              onSubmit={handleSubmitBalanceAdjustment}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md max-h-[90vh] overflow-y-auto rounded-2xl bg-white dark:bg-[#141720] border-2 border-indigo-400 dark:border-indigo-500/50 p-5 space-y-4 shadow-2xl text-xs"
            >
              <div className="flex items-center justify-between border-b border-zinc-100 dark:border-zinc-800 pb-2.5">
                <span className="font-black text-sm text-zinc-900 dark:text-white flex items-center gap-2">
                  <Edit3 className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                  <span>تعديل / تصفية الرصيد (معزول) — {activeBarberMeta.arName}</span>
                </span>
                <button
                  type="button"
                  onClick={() => !balanceAdjustBusy && setBalanceAdjustModalOpen(false)}
                  className="p-1 text-zinc-400 hover:text-zinc-900 dark:hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-3 rounded-xl bg-indigo-50/80 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-500/35 text-[11px] text-indigo-950 dark:text-indigo-200 space-y-1">
                <div className="font-bold">
                  الرصيد المفتوح الحالي لـ {activeBarberMeta.arName}:{' '}
                  <strong
                    dir="ltr"
                    className={`font-mono ${
                      cycleBalance.barberNetOwedMAD < 0
                        ? 'text-rose-700 dark:text-rose-400'
                        : 'text-emerald-700 dark:text-emerald-400'
                    }`}
                  >
                    {Math.round(cycleBalance.barberNetOwedMAD)} MAD
                  </strong>
                </div>
                <p className="text-[10px] leading-relaxed">
                  هذا التعديل معزول 100% لحساب {activeBarberMeta.arName} فقط — لن يغير رصيد باقي الحلاقين أو المجر اليومي أو حصة المحل.
                </p>
              </div>

              <div className="grid grid-cols-3 gap-1.5">
                {cycleBalance.barberNetOwedMAD < 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setBalanceAdjustMode('zero_negative');
                      setBalanceAdjustAmount(String(Math.abs(Math.round(cycleBalance.barberNetOwedMAD))));
                      setBalanceAdjustNote(
                        `تصفية الرصيد السالب (${cycleBalance.barberNetOwedMAD} MAD) — دفع المبلغ معزولاً`
                      );
                    }}
                    className={`px-2 py-2 rounded-xl border font-black text-[11px] cursor-pointer ${
                      balanceAdjustMode === 'zero_negative'
                        ? 'bg-emerald-600 text-white border-emerald-600'
                        : 'bg-zinc-50 dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-700'
                    }`}
                  >
                    تصفير السالب إلى 0
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setBalanceAdjustMode('set_target');
                    setBalanceAdjustAmount('0');
                  }}
                  className={`px-2 py-2 rounded-xl border font-black text-[11px] cursor-pointer ${
                    balanceAdjustMode === 'set_target'
                      ? 'bg-indigo-600 text-white border-indigo-600'
                      : 'bg-zinc-50 dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-700'
                  } ${cycleBalance.barberNetOwedMAD >= 0 ? 'col-span-1' : ''}`}
                >
                  تحديد الرصيد الجديد
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setBalanceAdjustMode('delta');
                    setBalanceAdjustAmount('');
                  }}
                  className={`px-2 py-2 rounded-xl border font-black text-[11px] cursor-pointer ${
                    balanceAdjustMode === 'delta'
                      ? 'bg-indigo-600 text-white border-indigo-600'
                      : 'bg-zinc-50 dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-700'
                  }`}
                >
                  إضافة أو خصم (+ / −)
                </button>
              </div>

              {balanceAdjustMode === 'zero_negative' && cycleBalance.barberNetOwedMAD < 0 ? (
                <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/25 border border-emerald-200 dark:border-emerald-500/35 text-xs font-bold text-emerald-900 dark:text-emerald-200">
                  سيتم تسجيل مسح دين معزول بقيمة{' '}
                  <span dir="ltr" className="font-mono font-black">
                    +{Math.abs(Math.round(cycleBalance.barberNetOwedMAD))} MAD
                  </span>{' '}
                  ليصبح رصيد {activeBarberMeta.arName} المفتوح <span className="font-mono">0 MAD</span>.
                </div>
              ) : balanceAdjustMode === 'set_target' ? (
                <div>
                  <label className="block font-bold text-zinc-700 dark:text-zinc-300 mb-1">
                    الرصيد المستهدف الجديد لـ {activeBarberMeta.arName} (MAD)
                  </label>
                  <input
                    type="number"
                    step="1"
                    value={balanceAdjustAmount}
                    onChange={(e) => setBalanceAdjustAmount(e.target.value)}
                    placeholder="0"
                    required
                    className="w-full bg-zinc-50 dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-700 rounded-xl px-3 py-2 font-mono font-black text-base text-zinc-900 dark:text-white"
                  />
                </div>
              ) : (
                <div className="space-y-2.5">
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setBalanceAdjustDirection('credit')}
                      className={`px-3 py-2 rounded-xl border font-black text-xs cursor-pointer ${
                        balanceAdjustDirection === 'credit'
                          ? 'bg-emerald-600 text-white border-emerald-600'
                          : 'bg-zinc-50 dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-700'
                      }`}
                    >
                      + إضافة لرصيده (تخفيف السالب)
                    </button>
                    <button
                      type="button"
                      onClick={() => setBalanceAdjustDirection('debit')}
                      className={`px-3 py-2 rounded-xl border font-black text-xs cursor-pointer ${
                        balanceAdjustDirection === 'debit'
                          ? 'bg-rose-600 text-white border-rose-600'
                          : 'bg-zinc-50 dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-700'
                      }`}
                    >
                      − خصم من رصيده
                    </button>
                  </div>
                  <div>
                    <label className="block font-bold text-zinc-700 dark:text-zinc-300 mb-1">
                      المبلغ (MAD)
                    </label>
                    <input
                      type="number"
                      min={1}
                      step="1"
                      value={balanceAdjustAmount}
                      onChange={(e) => setBalanceAdjustAmount(e.target.value)}
                      placeholder="0"
                      required
                      className="w-full bg-zinc-50 dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-700 rounded-xl px-3 py-2 font-mono font-black text-base text-zinc-900 dark:text-white"
                    />
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block font-bold text-zinc-600 dark:text-zinc-400 mb-1">
                    التاريخ
                  </label>
                  <input
                    type="date"
                    value={balanceAdjustDate}
                    onChange={(e) => setBalanceAdjustDate(e.target.value)}
                    className="w-full bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 rounded-xl px-3 py-2 font-mono text-zinc-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block font-bold text-zinc-600 dark:text-zinc-400 mb-1">
                    ملاحظة / سبب التعديل
                  </label>
                  <input
                    type="text"
                    value={balanceAdjustNote}
                    onChange={(e) => setBalanceAdjustNote(e.target.value)}
                    placeholder="مثال: خلص اللي كان عليه..."
                    className="w-full bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 rounded-xl px-3 py-2 text-zinc-900 dark:text-white"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  disabled={balanceAdjustBusy}
                  onClick={() => setBalanceAdjustModalOpen(false)}
                  className="px-3.5 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 font-bold cursor-pointer"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={balanceAdjustBusy}
                  className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-black cursor-pointer disabled:opacity-60"
                >
                  {balanceAdjustBusy ? 'جاري الحفظ...' : 'حفظ التعديل المعزول ✓'}
                </button>
              </div>
            </form>
          </div>
        </ModalPortal>
      )}

      {/* Non-Hassan Barber: Return Withdrawal / Add Funds Back Into Remaining Balance */}
      {balanceReturnModalOpen && activeBarberId && !isActiveHassanAccount && (() => {
        const typedReturnAmt = Math.max(
          0,
          Math.round(evaluateAmountExpression(balanceReturnAmount))
        );
        const currentExpenses = Math.max(0, Math.round(cycleBalance.expensesMAD));
        const currentNetOwed = Math.round(cycleBalance.barberNetOwedMAD);
        const projectedExpenses = Math.max(0, currentExpenses - typedReturnAmt);
        const projectedNetOwed = Math.round(currentNetOwed + typedReturnAmt);
        const canShowExp = isBoxVisible('kpi_expenses');
        const canShowNet = isBoxVisible('kpi_net');

        return (
          <ModalPortal>
            <div
              className="fixed inset-0 z-[115] flex items-center justify-center p-4 sb-modal-backdrop"
              onClick={() => !balanceReturnBusy && setBalanceReturnModalOpen(false)}
            >
              <form
                onSubmit={handleSubmitBalanceReturn}
                onClick={(e) => e.stopPropagation()}
                className={`w-full max-w-md max-h-[92vh] overflow-y-auto rounded-2xl bg-white dark:bg-[#141720] border-2 border-teal-400 dark:border-teal-500/50 p-5 space-y-4 shadow-2xl text-xs ${activeTone.topAccentClass} ${activeTone.borderLeftClass}`}
              >
                <div
                  className={`-mx-5 -mt-5 px-5 py-3.5 rounded-t-2xl flex items-center justify-between gap-2 ${activeTone.headerBandClass}`}
                >
                  <span className="font-black text-sm text-teal-900 dark:text-teal-200 flex items-center gap-2 flex-wrap">
                    <PlusCircle className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0" />
                    <span>
                      {isViewingOwnAccount
                        ? 'إرجاع سحب / إضافة لـ شحال بقى ليا'
                        : 'إرجاع سحب / إضافة للرصيد المتبقي'}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-lg text-[11px] font-black border inline-flex items-center gap-1.5 ${activeTone.badgeClass}`}
                    >
                      <span className={`w-2 h-2 rounded-full ${activeTone.dotClass}`} />
                      <span>{activeBarberMeta.arName}</span>
                    </span>
                  </span>
                  <button
                    type="button"
                    disabled={balanceReturnBusy}
                    onClick={() => setBalanceReturnModalOpen(false)}
                    className="p-1 rounded-lg text-zinc-500 hover:text-zinc-900 dark:hover:text-white cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {/* Current Summary Strip */}
                <div className="grid grid-cols-2 gap-2 text-[11px]">
                  <div className="p-2.5 rounded-xl bg-rose-50/75 dark:bg-rose-950/25 border border-rose-200 dark:border-rose-500/35">
                    <span className="block text-[10px] font-bold text-rose-800 dark:text-rose-300">
                      السحوبات الحالية (شحال هز)
                    </span>
                    <strong dir="ltr" className="font-mono font-black text-sm text-rose-700 dark:text-rose-400 tabular-nums">
                      {formatMAD(currentExpenses, 'kpi_expenses')}
                    </strong>
                  </div>
                  <div className="p-2.5 rounded-xl bg-amber-50/75 dark:bg-amber-950/25 border border-amber-200 dark:border-amber-500/35">
                    <span className="block text-[10px] font-bold text-amber-900 dark:text-amber-300">
                      {isViewingOwnAccount ? 'شحال بقى ليا دابا' : 'شحال بقى ليه في الحساب'}
                    </span>
                    <strong
                      dir="ltr"
                      className={`font-mono font-black text-sm tabular-nums ${
                        currentNetOwed < 0
                          ? 'text-rose-700 dark:text-rose-400'
                          : 'text-zinc-900 dark:text-white'
                      }`}
                    >
                      {formatMAD(currentNetOwed, 'kpi_net')}
                    </strong>
                  </div>
                </div>

                <CaisseAmountField
                  label="المبلغ المرجوع أو المضاف للرصيد (MAD) *"
                  value={balanceReturnAmount}
                  onChange={setBalanceReturnAmount}
                  quickAmounts={CAISSE_QUICK_AMOUNTS}
                  accent="emerald"
                  placeholder="0"
                  required
                  autoFocus
                />

                {currentExpenses > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setBalanceReturnAmount(String(currentExpenses))}
                      className="px-2.5 py-1.5 rounded-lg bg-teal-50 dark:bg-teal-950/40 border border-teal-300 dark:border-teal-500/40 text-teal-800 dark:text-teal-200 font-black text-[11px] hover:bg-teal-100 cursor-pointer transition-colors"
                    >
                      {canShowExp
                        ? `إرجاع كل السحوبات (${currentExpenses} MAD)`
                        : 'إرجاع كامل السحوبات المفتوحة'}
                    </button>
                  </div>
                )}

                {typedReturnAmt > 0 && (
                  <div className="p-3 rounded-xl bg-teal-50/80 dark:bg-teal-950/30 border border-teal-200 dark:border-teal-500/40 space-y-1.5 text-[11px]">
                    <div className="flex items-center justify-between gap-2 font-bold">
                      <span className="text-zinc-700 dark:text-zinc-300">السحوبات (شحال هز) بعد العملية:</span>
                      <span dir="ltr" className="font-mono font-black tabular-nums text-rose-700 dark:text-rose-400">
                        {canShowExp
                          ? `${currentExpenses} → ${projectedExpenses} MAD`
                          : '••• MAD'}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2 font-bold">
                      <span className="text-zinc-700 dark:text-zinc-300">
                        {isViewingOwnAccount ? 'شحال بقى ليا بعد العملية:' : 'شحال بقى ليه بعد العملية:'}
                      </span>
                      <span dir="ltr" className="font-mono font-black tabular-nums text-emerald-700 dark:text-emerald-400">
                        {canShowNet
                          ? `${currentNetOwed} → ${projectedNetOwed} MAD`
                          : '••• MAD'}
                      </span>
                    </div>
                    <p className="text-[10px] font-bold text-teal-800 dark:text-teal-300 pt-1 border-t border-teal-200/70 dark:border-teal-500/30">
                      لا يُحسب كمدخول حلاقة ولا يُقتطع منه نصيب المحل — يُرجع السحب ويزيد في الرصيد المتبقي فقط.
                    </p>
                  </div>
                )}

                <div>
                  <label className="block font-bold text-zinc-700 dark:text-zinc-300 mb-1">
                    ملاحظة / سبب الإرجاع أو الإضافة (اختيارية)
                  </label>
                  <input
                    type="text"
                    value={balanceReturnNote}
                    onChange={(e) => setBalanceReturnNote(e.target.value)}
                    placeholder="مثال: هزيت 100 ورجعت 50 للمجر / إضافة للرصيد..."
                    className="w-full bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 rounded-xl px-3.5 py-2 text-xs text-zinc-900 dark:text-white outline-none focus:border-teal-500"
                  />
                </div>

                <div className="flex justify-end gap-2 pt-1">
                  <button
                    type="button"
                    disabled={balanceReturnBusy}
                    onClick={() => setBalanceReturnModalOpen(false)}
                    className="px-4 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 font-bold cursor-pointer"
                  >
                    إلغاء
                  </button>
                  <button
                    type="submit"
                    disabled={balanceReturnBusy}
                    className="px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-500 text-white font-black flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                  >
                    <Check className="w-4 h-4" />
                    <span>{balanceReturnBusy ? 'جاري الحفظ...' : 'تأكيد الإرجاع / الإضافة ✓'}</span>
                  </button>
                </div>
              </form>
            </div>
          </ModalPortal>
        );
      })()}

      {/* Master Admin: Prompt on Monthly Settlement When Barber(s) Have Unpaid Positive Balance OR Negative Shortfall */}
      {sessionRole === 'master' && negativePayoutPrompt && (
        <ModalPortal>
          <div
            className="fixed inset-0 z-[115] flex items-center justify-center p-4 sb-modal-backdrop"
            onClick={() => !payoutBusy && setNegativePayoutPrompt(null)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl bg-white dark:bg-[#141720] border-2 border-amber-400 dark:border-amber-500/60 p-5 space-y-4 shadow-2xl text-xs"
            >
              <div className="flex items-start justify-between gap-2 border-b border-zinc-100 dark:border-zinc-800 pb-2.5">
                <div className="flex items-start gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-amber-100 dark:bg-amber-500/20 text-amber-800 dark:text-amber-300 flex items-center justify-center shrink-0">
                    <AlertTriangle className="w-5 h-5" />
                  </div>
                  <div>
                    <h4 className="font-black text-sm text-zinc-900 dark:text-white">
                      تأكيد الأرصدة عند تصفية الحساب الشهري
                    </h4>
                    <p className="text-[11px] text-zinc-600 dark:text-zinc-300 mt-0.5">
                      {negativePayoutPrompt.barbers.length === 1
                        ? negativePayoutPrompt.barbers[0].balanceKind === 'negative_shortfall'
                          ? `الحلاق ${negativePayoutPrompt.barbers[0].arName} عندو فارق سالب بقيمة ${negativePayoutPrompt.barbers[0].negativeAmountMAD} MAD. واش عطاك المبلغ باش نحيدوه، ولا غادي يدوز للدورة الجاية؟`
                          : `الحلاق ${negativePayoutPrompt.barbers[0].arName} باقي مستحق له +${negativePayoutPrompt.barbers[0].negativeAmountMAD} MAD. واش خدا فلوسو دابا (تصفير إلى 0) ولا مازال ماخداهمش وتبقى باينة في الدورة الجاية؟`
                        : 'اختار وضعية كل حلاق عندو باقي مستحق غير مدفوع أو فارق سالب قبل إغلاق الشهر وإصدار التقرير الشهري:'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={payoutBusy}
                  onClick={() => setNegativePayoutPrompt(null)}
                  className="p-1 text-zinc-400 hover:text-zinc-900 dark:hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {negativePayoutPrompt.barbers.length === 1 ? (
                <div className="space-y-3">
                  {(() => {
                    const bItem = negativePayoutPrompt.barbers[0];
                    const isNeg = bItem.balanceKind === 'negative_shortfall';
                    const paidInputVal = negativePayoutPrompt.paidNowInputs[bItem.barberId] ?? '0';
                    const parsedPaid = Number(paidInputVal);
                    const cleanPaid =
                      !isNeg && Number.isFinite(parsedPaid)
                        ? Math.max(0, Math.min(bItem.negativeAmountMAD, Math.round(parsedPaid)))
                        : 0;
                    const remainingAfterPartial = Math.max(0, bItem.negativeAmountMAD - cleanPaid);
                    return (
                      <>
                        <div
                          className={`p-3.5 rounded-xl border flex items-center justify-between gap-2 ${
                            isNeg
                              ? 'bg-rose-50/80 dark:bg-rose-950/30 border-rose-200 dark:border-rose-500/40'
                              : 'bg-amber-50/80 dark:bg-amber-950/30 border-amber-200 dark:border-amber-500/40'
                          }`}
                        >
                          <div>
                            <span className="font-black text-zinc-900 dark:text-white block">
                              {bItem.arName}
                            </span>
                            <span className="text-[10px] text-zinc-500 dark:text-zinc-400 block">
                              {isNeg ? 'فارق / عجز سالب' : 'مبلغ مستحق متبقي للحلاق'}
                            </span>
                            {bItem.cycleBalance.onlineBankIncomeMAD > 0 && (
                              <span className="text-[10px] font-mono tabular-nums text-sky-700 dark:text-sky-300 font-bold block mt-0.5">
                                المداخيل: {formatMAD(bItem.cycleBalance.incomeMAD)} (كاش:{' '}
                                {formatMAD(bItem.cycleBalance.cashIncomeMAD)} · داز للبنك:{' '}
                                {formatMAD(bItem.cycleBalance.onlineBankIncomeMAD)})
                              </span>
                            )}
                          </div>
                          <span
                            dir="ltr"
                            className={`font-mono font-black text-base ${
                              isNeg
                                ? 'text-rose-700 dark:text-rose-400'
                                : 'text-amber-800 dark:text-amber-300'
                            }`}
                          >
                            {bItem.negativeAmountMAD > 0 ? `+${bItem.negativeAmountMAD}` : bItem.negativeAmountMAD} MAD
                          </span>
                        </div>

                        {!isNeg && (
                          <div className="p-3 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 space-y-1.5">
                            <label className="block font-bold text-zinc-700 dark:text-zinc-300">
                              إذا خدا طرف من الفلوس فقط — شحال خدا دابا؟ (اتركه 0 إذا مازال ما خدا والو):
                            </label>
                            <div className="flex items-center gap-2">
                              <input
                                type="number"
                                min={0}
                                max={bItem.negativeAmountMAD}
                                step={1}
                                value={paidInputVal}
                                onChange={(e) =>
                                  setNegativePayoutPrompt((prev) =>
                                    prev
                                      ? {
                                          ...prev,
                                          paidNowInputs: {
                                            ...prev.paidNowInputs,
                                            [bItem.barberId]: e.target.value,
                                          },
                                        }
                                      : null
                                  )
                                }
                                className="w-32 bg-white dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 rounded-lg px-2.5 py-1.5 font-mono font-black text-zinc-900 dark:text-white"
                              />
                              <span className="text-[11px] text-zinc-600 dark:text-zinc-400 font-mono">
                                الباقي لي غايبقى في الحساب: +{remainingAfterPartial} MAD
                              </span>
                            </div>
                          </div>
                        )}

                        <div className="grid grid-cols-1 gap-2.5">
                          <button
                            type="button"
                            disabled={payoutBusy}
                            onClick={() =>
                              void executePayoutWithResolutions(
                                negativePayoutPrompt.mode,
                                { [bItem.barberId]: 'cleared' },
                                negativePayoutPrompt.paidNowInputs,
                                negativePayoutPrompt.scope
                              )
                            }
                            className="w-full px-4 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs text-start flex items-center justify-between gap-2 cursor-pointer disabled:opacity-60"
                          >
                            <span>
                              {isNeg
                                ? 'عطاني المبلغ باش نحيدها (تصفير إلى 0 MAD ✓)'
                                : `تم تسليم المبلغ بالكامل (+${bItem.negativeAmountMAD} MAD) وتصفير الحساب إلى 0 ✓`}
                            </span>
                            <CheckCircle2 className="w-4 h-4 shrink-0" />
                          </button>
                          <button
                            type="button"
                            disabled={payoutBusy}
                            onClick={() =>
                              void executePayoutWithResolutions(
                                negativePayoutPrompt.mode,
                                { [bItem.barberId]: 'carried_forward' },
                                negativePayoutPrompt.paidNowInputs,
                                negativePayoutPrompt.scope
                              )
                            }
                            className="w-full px-4 py-3 rounded-xl bg-amber-600 hover:bg-amber-500 text-white font-black text-xs text-start flex items-center justify-between gap-2 cursor-pointer disabled:opacity-60"
                          >
                            <span>
                              {isNeg
                                ? `لا، باقي عليه — تبقى باينة وتدوز للدورة الجاية (${bItem.negativeAmountMAD} MAD)`
                                : `مازال ماخداش فلوسو — تبقى باينة وتدوز للدورة الجاية (+${remainingAfterPartial} MAD)`}
                            </span>
                            <Calendar className="w-4 h-4 shrink-0" />
                          </button>
                        </div>

                        <div className="flex justify-end">
                          <button
                            type="button"
                            disabled={payoutBusy}
                            onClick={() => setNegativePayoutPrompt(null)}
                            className="px-3.5 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 font-bold cursor-pointer"
                          >
                            رجوع / إلغاء
                          </button>
                        </div>
                      </>
                    );
                  })()}
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        const next: Record<string, 'cleared' | 'carried_forward'> = {};
                        negativePayoutPrompt.barbers.forEach((b) => {
                          next[b.barberId] = 'cleared';
                        });
                        setNegativePayoutPrompt((prev) =>
                          prev ? { ...prev, resolutions: next } : null
                        );
                      }}
                      className="px-2.5 py-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/35 text-emerald-800 dark:text-emerald-200 font-black text-[11px] cursor-pointer"
                    >
                      الكل: تصفير إلى 0 (تم الأداء/التسوية)
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const next: Record<string, 'cleared' | 'carried_forward'> = {};
                        negativePayoutPrompt.barbers.forEach((b) => {
                          next[b.barberId] = 'carried_forward';
                        });
                        setNegativePayoutPrompt((prev) =>
                          prev ? { ...prev, resolutions: next } : null
                        );
                      }}
                      className="px-2.5 py-1.5 rounded-lg bg-amber-50 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-500/35 text-amber-900 dark:text-amber-200 font-black text-[11px] cursor-pointer"
                    >
                      الكل: تبقى باينة وتدوز للدورة الجاية
                    </button>
                  </div>

                  <div className="space-y-2">
                    {negativePayoutPrompt.barbers.map((nb) => {
                      const isNeg = nb.balanceKind === 'negative_shortfall';
                      const choice =
                        negativePayoutPrompt.resolutions[nb.barberId] ||
                        (isNeg ? 'carried_forward' : 'cleared');
                      const paidVal = negativePayoutPrompt.paidNowInputs[nb.barberId] ?? '0';
                      const cleanPaid =
                        !isNeg && Number.isFinite(Number(paidVal))
                          ? Math.max(0, Math.min(nb.negativeAmountMAD, Math.round(Number(paidVal))))
                          : 0;
                      const remCarry = Math.max(0, nb.negativeAmountMAD - cleanPaid);
                      return (
                        <div
                          key={nb.barberId}
                          className="p-3 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 space-y-2"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div>
                              <span className="font-black text-zinc-900 dark:text-white flex items-center gap-1.5">
                                <span>{nb.arName}</span>
                                <span
                                  className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                                    isNeg
                                      ? 'bg-rose-100 dark:bg-rose-500/20 text-rose-700 dark:text-rose-300'
                                      : 'bg-amber-100 dark:bg-amber-500/20 text-amber-800 dark:text-amber-300'
                                  }`}
                                >
                                  {isNeg ? 'فارق سالب' : 'باقي مستحق'}
                                </span>
                              </span>
                              {nb.cycleBalance.onlineBankIncomeMAD > 0 && (
                                <span className="text-[10px] font-mono tabular-nums text-sky-700 dark:text-sky-300 font-bold block mt-0.5">
                                  المداخيل: {formatMAD(nb.cycleBalance.incomeMAD)} (كاش:{' '}
                                  {formatMAD(nb.cycleBalance.cashIncomeMAD)} · داز للبنك:{' '}
                                  {formatMAD(nb.cycleBalance.onlineBankIncomeMAD)})
                                </span>
                              )}
                            </div>
                            <span
                              dir="ltr"
                              className={`font-mono font-black ${
                                isNeg
                                  ? 'text-rose-700 dark:text-rose-400'
                                  : 'text-amber-800 dark:text-amber-300'
                              }`}
                            >
                              {nb.negativeAmountMAD > 0 ? `+${nb.negativeAmountMAD}` : nb.negativeAmountMAD} MAD
                            </span>
                          </div>
                          <div className="grid grid-cols-2 gap-2">
                            <button
                              type="button"
                              onClick={() =>
                                setNegativePayoutPrompt((prev) =>
                                  prev
                                    ? {
                                        ...prev,
                                        resolutions: {
                                          ...prev.resolutions,
                                          [nb.barberId]: 'cleared',
                                        },
                                      }
                                    : null
                                )
                              }
                              className={`px-2.5 py-1.5 rounded-lg border font-black text-[11px] cursor-pointer ${
                                choice === 'cleared'
                                  ? 'bg-emerald-600 text-white border-emerald-600'
                                  : 'bg-white dark:bg-zinc-950 text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-700'
                              }`}
                            >
                              {isNeg ? 'عطاني باش نحيدها (0 MAD)' : 'خدا فلوسو وتصفّى لـ 0'}
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setNegativePayoutPrompt((prev) =>
                                  prev
                                    ? {
                                        ...prev,
                                        resolutions: {
                                          ...prev.resolutions,
                                          [nb.barberId]: 'carried_forward',
                                        },
                                      }
                                    : null
                                )
                              }
                              className={`px-2.5 py-1.5 rounded-lg border font-black text-[11px] cursor-pointer ${
                                choice === 'carried_forward'
                                  ? 'bg-amber-600 text-white border-amber-600'
                                  : 'bg-white dark:bg-zinc-950 text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-700'
                              }`}
                            >
                              {isNeg
                                ? `دوز للدورة الجاية (${nb.negativeAmountMAD})`
                                : `باقي ماخداش (+${remCarry})`}
                            </button>
                          </div>
                          {!isNeg && choice === 'carried_forward' && (
                            <div className="flex items-center gap-2 pt-1 text-[11px]">
                              <span className="text-zinc-600 dark:text-zinc-400">خدا دابا (اختياري):</span>
                              <input
                                type="number"
                                min={0}
                                max={nb.negativeAmountMAD}
                                step={1}
                                value={paidVal}
                                onChange={(e) =>
                                  setNegativePayoutPrompt((prev) =>
                                    prev
                                      ? {
                                          ...prev,
                                          paidNowInputs: {
                                            ...prev.paidNowInputs,
                                            [nb.barberId]: e.target.value,
                                          },
                                        }
                                      : null
                                  )
                                }
                                className="w-24 bg-white dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 rounded-lg px-2 py-1 font-mono font-bold text-zinc-900 dark:text-white"
                              />
                              <span className="font-mono text-amber-800 dark:text-amber-300">
                                الباقي المرحل: +{remCarry} MAD
                              </span>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  <div className="flex justify-end gap-2 pt-1">
                    <button
                      type="button"
                      disabled={payoutBusy}
                      onClick={() => setNegativePayoutPrompt(null)}
                      className="px-3.5 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 font-bold cursor-pointer"
                    >
                      إلغاء
                    </button>
                    <button
                      type="button"
                      disabled={payoutBusy}
                      onClick={() =>
                        void executePayoutWithResolutions(
                          negativePayoutPrompt.mode,
                          negativePayoutPrompt.resolutions,
                          negativePayoutPrompt.paidNowInputs,
                          negativePayoutPrompt.scope
                        )
                      }
                      className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black cursor-pointer disabled:opacity-60"
                    >
                      {payoutBusy ? 'جاري التصفية...' : 'تأكيد وتصفية الحساب الشهري ✓'}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </ModalPortal>
      )}

      {/* Master Admin: Manual Annual Settlement Confirmation Modal ("تصفية الحساب السنوي") */}
      {sessionRole === 'master' && annualSettleModalOpen && (
        <ModalPortal>
          <div
            className="fixed inset-0 z-[115] flex items-center justify-center p-4 sb-modal-backdrop"
            onClick={() => !annualSettleBusy && setAnnualSettleModalOpen(false)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl bg-white dark:bg-[#141720] border-2 border-indigo-400 dark:border-indigo-500/60 p-5 space-y-4 shadow-2xl text-xs"
            >
              <div className="flex items-start justify-between gap-2 border-b border-zinc-100 dark:border-zinc-800 pb-2.5">
                <div className="flex items-start gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-indigo-100 dark:bg-indigo-500/20 text-indigo-700 dark:text-indigo-300 flex items-center justify-center shrink-0">
                    <BarChart3 className="w-5 h-5" />
                  </div>
                  <div>
                    <h4 className="font-black text-sm text-zinc-900 dark:text-white">
                      تصفية الحساب السنوي وإصدار التقرير السنوي
                    </h4>
                    <p className="text-[11px] text-zinc-600 dark:text-zinc-300 mt-0.5">
                      سيتم إغلاق الدورة السنوية الحالية ({formatDateDMY(openAnnualPreview.periodStartDate)} → {formatDateDMY(businessTodayStr)}) وحفظ التقرير السنوي الشامل، ثم بدء دورة سنوية جديدة من الصفر.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={annualSettleBusy}
                  onClick={() => setAnnualSettleModalOpen(false)}
                  className="p-1 text-zinc-400 hover:text-zinc-900 dark:hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div className="p-3 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800">
                  <span className="text-[10px] text-zinc-500 block font-bold">المجموع لي دخل المحل في السنة</span>
                  <strong className="text-base font-mono font-black text-zinc-900 dark:text-white">
                    {formatMAD(openAnnualPreview.totalShopIncomeMAD)}
                  </strong>
                  {openAnnualPreview.totalOnlineBankIncomeMAD > 0 && (
                    <span className="block text-[10px] font-mono tabular-nums text-sky-700 dark:text-sky-300 font-bold mt-0.5">
                      كاش: {formatMAD(openAnnualPreview.totalCashIncomeMAD)} · داز للبنك:{' '}
                      {formatMAD(openAnnualPreview.totalOnlineBankIncomeMAD)}
                    </span>
                  )}
                </div>
                <div className="p-3 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/25 border border-emerald-200 dark:border-emerald-500/30">
                  <span className="text-[10px] text-emerald-800 dark:text-emerald-300 block font-bold">صافي حصة المحل</span>
                  <strong className="text-base font-mono font-black text-emerald-700 dark:text-emerald-400">
                    {formatMAD(openAnnualPreview.totalShopShareMAD)}
                  </strong>
                </div>
              </div>

              <div className="space-y-1.5">
                <span className="font-bold text-zinc-700 dark:text-zinc-300 block">
                  ملخص كل حلاق في السنة ({openAnnualPreview.entryCount} عملية):
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                  {openAnnualPreview.byBarber.map((bRow) => (
                    <div
                      key={bRow.barberId}
                      className="px-3 py-2 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-2"
                    >
                      <div>
                        <span className="font-bold text-zinc-900 dark:text-white block">{bRow.arName}</span>
                        {bRow.onlineBankIncomeMAD > 0 && (
                          <span className="text-[10px] font-mono tabular-nums text-sky-700 dark:text-sky-300 font-bold block">
                            داز للبنك: {formatMAD(bRow.onlineBankIncomeMAD)}
                          </span>
                        )}
                      </div>
                      <span className="font-mono font-black text-zinc-900 dark:text-white">
                        {formatMAD(bRow.incomeMAD)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <label className="block font-bold text-zinc-600 dark:text-zinc-400 mb-1">
                  ملاحظة التقرير السنوي (اختيارية)
                </label>
                <input
                  type="text"
                  value={annualSettleNote}
                  onChange={(e) => setAnnualSettleNote(e.target.value)}
                  placeholder="مثال: تصفية حساب السنة..."
                  className="w-full bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 rounded-xl px-3 py-2 text-zinc-900 dark:text-white"
                />
              </div>

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  disabled={annualSettleBusy}
                  onClick={() => setAnnualSettleModalOpen(false)}
                  className="px-3.5 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 font-bold cursor-pointer"
                >
                  إلغاء
                </button>
                <button
                  type="button"
                  disabled={
                    annualSettleBusy ||
                    (openAnnualPreview.entryCount === 0 && openAnnualPreview.totalShopIncomeMAD === 0)
                  }
                  onClick={() => void handleConfirmAnnualSettlement()}
                  className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-black cursor-pointer disabled:opacity-60"
                >
                  {annualSettleBusy ? 'جاري التصفية...' : 'تأكيد تصفية الحساب السنوي ✓'}
                </button>
              </div>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* Small Solid Confirmation Modal ("موافقة") for Duplicate Deposit / Withdrawal Warning */}
      {duplicateWarning && (
        <ModalPortal>
          <div
            className="fixed inset-0 z-[110] flex items-center justify-center p-4 sb-modal-backdrop"
            onClick={() => setDuplicateWarning(null)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-sm rounded-2xl bg-white dark:bg-[#141720] border-2 border-amber-400 dark:border-amber-500/60 p-5 space-y-4 shadow-2xl text-xs"
            >
              <div className="flex items-start gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-amber-100 dark:bg-amber-500/20 text-amber-700 dark:text-amber-300 flex items-center justify-center shrink-0">
                  <AlertTriangle className="w-5 h-5" />
                </div>
                <div className="space-y-1">
                  <h4 className="font-black text-sm text-zinc-900 dark:text-white">
                    تنبيه: نفس المبلغ مسجل من قبل
                  </h4>
                  <p className="text-[11px] text-zinc-600 dark:text-zinc-300 leading-relaxed">
                    لقد قمت بتسجيل مبلغ{' '}
                    <strong dir="ltr" className="font-mono text-amber-700 dark:text-amber-300">
                      {duplicateWarning.amount} MAD
                    </strong>{' '}
                    من قبل
                    {duplicateWarning.matchedTimeLabel
                      ? ` عند الساعة ${duplicateWarning.matchedTimeLabel}`
                      : ''}
                    {duplicateWarning.matchedNote ? ` (${duplicateWarning.matchedNote})` : ''}.
                    هل تريد تأكيد التسجيل مرة أخرى؟
                  </p>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setDuplicateWarning(null)}
                  className="px-3.5 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 font-bold cursor-pointer"
                >
                  إلغاء / تعديل
                </button>
                <button
                  type="button"
                  disabled={incomeSubmitting || expenseSubmitting}
                  onClick={() => {
                    if (duplicateWarning.kind === 'expense') {
                      void handleSubmitExpense(undefined, true);
                    } else {
                      void handleSubmitIncome(undefined, true);
                    }
                  }}
                  className="px-5 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 text-white font-black cursor-pointer disabled:opacity-60"
                >
                  موافقة ✓
                </button>
              </div>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* Interactive Day Detail Modal (All "حط" deposits & "هز" withdrawals for barber+date; Master-only CRUD even when "مغلق") */}
      {dayDetailTarget && dayDetailView && (
        <ModalPortal>
          <div
            className="fixed inset-0 z-[100] flex items-center justify-center p-4 sb-modal-backdrop"
            onClick={() => setDayDetailTarget(null)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className={`w-full max-w-2xl max-h-[88vh] flex flex-col rounded-2xl bg-white dark:bg-[#141720] border border-stone-200 dark:border-zinc-800 ${getBarberIdentityTokens(dayDetailTarget.barberId, dayDetailView.meta.arName).topAccentClass} ${getBarberIdentityTokens(dayDetailTarget.barberId, dayDetailView.meta.arName).borderLeftClass} shadow-2xl overflow-hidden text-xs`}
            >
              {/* Modal Header */}
              <div className={`p-4 flex items-start justify-between gap-3 ${getBarberIdentityTokens(dayDetailTarget.barberId, dayDetailView.meta.arName).headerBandClass}`}>
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={`w-6 h-6 rounded-lg border flex items-center justify-center shrink-0 ${getBarberIdentityTokens(dayDetailTarget.barberId, dayDetailView.meta.arName).iconBoxClass}`}>
                      <Calendar className="w-3.5 h-3.5 shrink-0" />
                    </span>
                    <h4 className="text-sm font-black text-zinc-900 dark:text-white">
                      تفاصيل يوم <span dir="ltr" className="font-mono">{formatDateDMY(dayDetailView.date)}</span>
                    </h4>
                    <span className={`px-2 py-0.5 rounded-md border text-[11px] font-black inline-flex items-center gap-1 ${getBarberIdentityTokens(dayDetailTarget.barberId, dayDetailView.meta.arName).badgeClass}`}>
                      <span className={`w-2 h-2 rounded-full ${getBarberIdentityTokens(dayDetailTarget.barberId, dayDetailView.meta.arName).dotClass}`} />
                      {dayDetailView.meta.arName}
                    </span>
                    {dayDetailView.isClosed ? (
                      <span className="px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/35 text-emerald-700 dark:text-emerald-300 text-[10px] font-black">
                        مغلق ✓
                      </span>
                    ) : (
                      <span className="px-2 py-0.5 rounded-md bg-amber-50 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-500/35 text-amber-700 dark:text-amber-300 text-[10px] font-black">
                        مفتوح
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-zinc-600 dark:text-zinc-300">
                    {sessionRole === 'master'
                      ? 'صلاحية المشرف العام: يمكنك إضافة أو تعديل أو حذف أي عملية في هذا اليوم حتى لو كان مغلقاً.'
                      : 'عرض تفصيلي لعمليات الإيداع (حط) والسحب (هز) المسجلة في هذا اليوم.'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setDayDetailTarget(null)}
                  className="p-1.5 rounded-lg text-zinc-500 hover:text-zinc-900 dark:hover:text-white hover:bg-white/70 dark:hover:bg-zinc-800 cursor-pointer shrink-0"
                  aria-label="Close"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Day Summary Strip */}
              <div className="px-4 py-3 bg-zinc-50 dark:bg-zinc-950/70 border-b border-zinc-100 dark:border-zinc-800 grid grid-cols-3 gap-2">
                <div className="p-2.5 rounded-xl bg-white dark:bg-zinc-900 border border-emerald-200/80 dark:border-emerald-500/30">
                  <span className="text-[10px] font-bold text-zinc-500 dark:text-zinc-400 block">
                    مجموع الإيداع (حط)
                  </span>
                  <span dir="ltr" className="text-sm font-black font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                    +{formatMAD(dayDetailView.dayStats.incomeMAD, 'kpi_income')}
                  </span>
                </div>
                <div className="p-2.5 rounded-xl bg-white dark:bg-zinc-900 border border-rose-200/80 dark:border-rose-500/30">
                  <span className="text-[10px] font-bold text-zinc-500 dark:text-zinc-400 block">
                    مجموع السحب (هز)
                  </span>
                  <span dir="ltr" className="text-sm font-black font-mono tabular-nums text-rose-600 dark:text-rose-400">
                    -{formatMAD(dayDetailView.dayStats.expensesMAD, 'kpi_expenses')}
                  </span>
                </div>
                <div className="p-2.5 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800">
                  <span className="text-[10px] font-bold text-zinc-500 dark:text-zinc-400 block">
                    صافي اليوم ({dayDetailView.dayEntries.length} عملية)
                  </span>
                  <span
                    dir="ltr"
                    className={`text-sm font-black font-mono tabular-nums ${
                      dayDetailView.dayStats.incomeMAD - dayDetailView.dayStats.expensesMAD < 0
                        ? 'text-rose-600 dark:text-rose-400'
                        : 'text-zinc-900 dark:text-white'
                    }`}
                  >
                    {formatMAD(
                      dayDetailView.dayStats.incomeMAD - dayDetailView.dayStats.expensesMAD,
                      'kpi_net'
                    )}
                  </span>
                </div>
              </div>

              {/* Scrollable Modal Body */}
              <div className="p-4 overflow-y-auto space-y-4 flex-1">
                {/* Master-Admin-Only Inline Add Form for this Specific Day (Even if "مغلق") */}
                {sessionRole === 'master' && (
                  <form
                    onSubmit={handleAddEntryInDayModal}
                    className="p-3.5 rounded-2xl bg-amber-50/70 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-500/35 space-y-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-black text-zinc-900 dark:text-white flex items-center gap-1.5">
                        <PlusCircle className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                        <span>إضافة عملية جديدة ليوم {formatDateDMY(dayDetailView.date)}</span>
                      </span>
                      <span className="text-[10px] font-bold text-amber-800 dark:text-amber-300">
                        المشرف العام فقط
                      </span>
                    </div>

                    <div className="grid grid-cols-3 gap-1.5">
                      <button
                        type="button"
                        onClick={() => setDayModalAddType('income')}
                        className={`px-2.5 py-2 rounded-xl border font-black text-[11px] cursor-pointer transition-colors ${
                          dayModalAddType === 'income'
                            ? 'bg-emerald-600 text-white border-emerald-600'
                            : 'bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-700'
                        }`}
                      >
                        + حط (مدخول)
                      </button>
                      <button
                        type="button"
                        onClick={() => setDayModalAddType('expense')}
                        className={`px-2.5 py-2 rounded-xl border font-black text-[11px] cursor-pointer transition-colors ${
                          dayModalAddType === 'expense'
                            ? 'bg-rose-600 text-white border-rose-600'
                            : 'bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-700'
                        }`}
                      >
                        − هز (سحب / مصروف)
                      </button>
                      <button
                        type="button"
                        onClick={() => setDayModalAddType('credit_repayment')}
                        className={`px-2.5 py-2 rounded-xl border font-black text-[11px] cursor-pointer transition-colors ${
                          dayModalAddType === 'credit_repayment'
                            ? 'bg-teal-600 text-white border-teal-600'
                            : 'bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-700'
                        }`}
                      >
                        + خلاص كريدي
                      </button>
                    </div>

                    <div className="space-y-2.5">
                      <CaisseAmountField
                        value={dayModalAddAmount}
                        onChange={setDayModalAddAmount}
                        quickAmounts={CAISSE_QUICK_AMOUNTS}
                        accent={dayModalAddType === 'expense' ? 'rose' : 'emerald'}
                        placeholder="المبلغ (MAD) *"
                        required
                        compact
                      />
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <input
                          type="text"
                          value={dayModalAddClientName}
                          onChange={(e) => setDayModalAddClientName(e.target.value)}
                          placeholder="اسم الزبون (اختياري)"
                          className="w-full bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 rounded-xl px-3 py-2 text-zinc-900 dark:text-white"
                        />
                        <input
                          type="text"
                          value={dayModalAddNote}
                          onChange={(e) => setDayModalAddNote(e.target.value)}
                          placeholder="تفاصيل / ملاحظة (اختياري)"
                          className="w-full bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 rounded-xl px-3 py-2 text-zinc-900 dark:text-white"
                        />
                      </div>
                      {dayModalAddType !== 'expense' && (
                        <PaymentMethodToggle
                          compact
                          value={dayModalPaymentMethod}
                          onChange={setDayModalPaymentMethod}
                        />
                      )}
                    </div>

                    <div className="flex justify-end">
                      <button
                        type="submit"
                        disabled={dayModalAddBusy}
                        className="px-4 py-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 dark:bg-amber-500 dark:hover:bg-amber-400 text-white dark:text-zinc-950 font-black inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>
                          {dayModalAddBusy
                            ? 'جاري الحفظ...'
                            : `حفظ العملية في ${formatDateDMY(dayDetailView.date)}`}
                        </span>
                      </button>
                    </div>
                  </form>
                )}

                {dayDetailView.dayEntries.length === 0 ? (
                  <div className="py-10 text-center text-zinc-500 dark:text-zinc-400">
                    لا توجد عمليات مسجلة لهذا الحلاق في يوم {formatDateDMY(dayDetailView.date)}.
                  </div>
                ) : (() => {
                  const hasDayQ = Boolean(dayDetailSearch.trim());
                  const filterDayItem = (item: CaisseEntry) =>
                    !hasDayQ ||
                    matchesClientSearch(dayDetailSearch, {
                      names: [item.clientName, item.barberName, item.createdByName],
                      phones: [item.clientPhone],
                      extraTexts: [
                        item.note,
                        item.sourceTicketNumber,
                        ...(item.serviceNames || []),
                      ],
                    });
                  const filteredDeposits = dayDetailView.depositEntries.filter(filterDayItem);
                  const filteredWithdrawals = dayDetailView.withdrawalEntries.filter(filterDayItem);
                  return (
                  <div className="space-y-4">
                    <ClearableSearchInput
                      value={dayDetailSearch}
                      onChange={setDayDetailSearch}
                      placeholder="بحث داخل اليوم بالاسم أو الهاتف أو الملاحظة..."
                      className="w-full"
                    />
                    {hasDayQ && filteredDeposits.length === 0 && filteredWithdrawals.length === 0 ? (
                      <div className="py-8 text-center text-zinc-500 dark:text-zinc-400 space-y-2">
                        <p>لا توجد عمليات مطابقة للبحث "{dayDetailSearch.trim()}".</p>
                        <button
                          type="button"
                          onClick={() => setDayDetailSearch('')}
                          className="px-3 py-1 rounded-lg bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-200 font-bold text-[11px] cursor-pointer"
                        >
                          عرض الكل
                        </button>
                      </div>
                    ) : (
                      <>
                    {/* Deposits ("حط") Section */}
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <h5 className="font-black text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5">
                          <PlusCircle className="w-4 h-4" />
                          <span>الإيداعات في المجر — حط ({filteredDeposits.length})</span>
                        </h5>
                        <span dir="ltr" className="font-mono font-black text-emerald-700 dark:text-emerald-400 tabular-nums">
                          +{formatMAD(dayDetailView.dayStats.incomeMAD, 'kpi_income')}
                        </span>
                      </div>
                      {filteredDeposits.length === 0 ? (
                        <div className="p-3 rounded-xl bg-zinc-50 dark:bg-zinc-900/50 border border-zinc-200 dark:border-zinc-800 text-zinc-500 text-center">
                          {hasDayQ ? 'لا توجد إيداعات مطابقة للبحث.' : 'لا توجد إيداعات (حط) في هذا اليوم.'}
                        </div>
                      ) : (
                        <div className="space-y-1.5">
                          {filteredDeposits.map((item) => {
                            const badge = formatEntryTypeBadge(item.type, item.adjustmentDirection);
                            const itemPendingReq = pendingEntryRequestByEntryId.get(item.id);
                            const isRequestModeRow =
                              sessionRole !== 'master' && !isHassanSelectedInCaisse;
                            const timePart = formatTimeHM(getAuthoritativeCaisseEntryIso(item));
                            const label =
                              item.serviceNames && item.serviceNames.length > 0
                                ? item.serviceNames.join(' + ')
                                : item.clientName || item.note?.trim() || badge.label;
                            const effCred = getEffectiveCaisseCreditRemaining(item);
                            return (
                              <div
                                key={item.id}
                                className="p-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-900/80 border border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-2"
                              >
                                <div className="min-w-0 flex-1 space-y-0.5">
                                  <div className="flex items-center gap-1.5 flex-wrap">
                                    <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold border ${badge.cls}`}>
                                      {badge.label}
                                    </span>
                                    {itemPendingReq && (
                                      <span className="px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-500/20 text-amber-900 dark:text-amber-300 border border-amber-300 dark:border-amber-500/40 text-[9.5px] font-black">
                                        قيد مراجعة حسن (
                                        {itemPendingReq.requestKind === 'delete'
                                          ? 'حذف'
                                          : itemPendingReq.proposedBarberId &&
                                            itemPendingReq.proposedBarberId !== itemPendingReq.barberId
                                          ? 'تحويل'
                                          : 'تعديل'}
                                        )
                                      </span>
                                    )}
                                    {renderEntryOriginBadge(item)}
                                    <span className="font-bold text-zinc-900 dark:text-white truncate">
                                      {label}
                                    </span>
                                    {effCred > 0 && (
                                      <span className="px-1.5 py-0.5 rounded bg-orange-100 dark:bg-orange-500/20 text-orange-800 dark:text-orange-300 text-[10px] font-mono font-bold">
                                        كريدي {maskNum(effCred)} MAD
                                      </span>
                                    )}
                                  </div>
                                  <div className="text-[10px] text-zinc-500 flex items-center gap-2 flex-wrap">
                                    {timePart && <span className="font-mono">{timePart}</span>}
                                    {isCaisseEntryClockSkewed(item) && (
                                      <span className="px-1.5 py-0.5 rounded bg-orange-50 dark:bg-orange-950/35 border border-orange-200 dark:border-orange-500/35 text-orange-800 dark:text-orange-300 font-mono">
                                        {formatClockSkewRefNote(item)}
                                        {' · '}سيرفر:{' '}
                                        {item.firestoreServerCreatedAt
                                          ? `${getAuthoritativeCaisseEntryDate(item)} ${item.firestoreServerCreatedAt.slice(11, 16)}`
                                          : getAuthoritativeCaisseEntryDate(item)}
                                      </span>
                                    )}
                                    {item.clientName && <span>· {item.clientName}</span>}
                                    {(Number(item.loyaltyPointsRedeemed) > 0 ||
                                      Number(item.loyaltyDiscountMAD) > 0) && (
                                      <span className="px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-500/20 text-amber-800 dark:text-amber-300 font-mono font-bold">
                                        {Number(item.loyaltyPointsRedeemed) > 0
                                          ? `-${item.loyaltyPointsRedeemed} pts`
                                          : ''}
                                        {Number(item.loyaltyPointsRedeemed) > 0 &&
                                        Number(item.loyaltyDiscountMAD) > 0
                                          ? ' / '
                                          : ''}
                                        {Number(item.loyaltyDiscountMAD) > 0
                                          ? `-${maskNum(item.loyaltyDiscountMAD || 0)} MAD`
                                          : ''}
                                      </span>
                                    )}
                                    {stripLoyaltyNoteTag(item.note) && (
                                      <span>· {stripLoyaltyNoteTag(item.note)}</span>
                                    )}
                                  </div>
                                </div>
                                <div className="flex items-center gap-1.5 shrink-0">
                                  <span
                                    dir="ltr"
                                    className="font-mono font-black text-sm tabular-nums text-emerald-700 dark:text-emerald-400"
                                  >
                                    {badge.sign}
                                    {formatMAD(item.amountPaidMAD, 'kpi_income')}
                                  </span>
                                  {!isFloatEntryType(item.type) && (
                                    <button
                                      type="button"
                                      onClick={() => triggerEntryAction(item, 'transfer')}
                                      className="p-1.5 rounded-lg bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-500/35 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 cursor-pointer"
                                      title={
                                        itemPendingReq
                                          ? 'قيد مراجعة حسن حالياً'
                                          : isRequestModeRow
                                          ? 'طلب تحويل العملية (ترونسفير) — مراجعة حسن'
                                          : 'تحويل العملية (ترونسفير) لحلاق آخر'
                                      }
                                    >
                                      <ArrowRightLeft className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => triggerEntryAction(item, 'edit')}
                                    className="p-1.5 rounded-lg bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-200 hover:border-amber-400 cursor-pointer"
                                    title={
                                      itemPendingReq
                                        ? 'قيد مراجعة حسن حالياً'
                                        : isRequestModeRow
                                        ? 'طلب تعديل العملية — مراجعة حسن'
                                        : 'تعديل العملية'
                                    }
                                  >
                                    <Edit3 className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => triggerEntryAction(item, 'delete')}
                                    className="p-1.5 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-500/35 text-rose-700 dark:text-rose-300 hover:bg-rose-100 cursor-pointer"
                                    title={
                                      itemPendingReq
                                        ? 'قيد مراجعة حسن حالياً'
                                        : isRequestModeRow
                                        ? 'طلب حذف العملية — مراجعة حسن'
                                        : 'حذف العملية'
                                    }
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    {/* Withdrawals / Expenses ("هز") Section */}
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <h5 className="font-black text-rose-600 dark:text-rose-400 flex items-center gap-1.5">
                          <MinusCircle className="w-4 h-4" />
                          <span>السحوبات والمصاريف — هز ({filteredWithdrawals.length})</span>
                        </h5>
                        <span dir="ltr" className="font-mono font-black text-rose-600 dark:text-rose-400 tabular-nums">
                          -{formatMAD(dayDetailView.dayStats.expensesMAD, 'kpi_expenses')}
                        </span>
                      </div>
                      {filteredWithdrawals.length === 0 ? (
                        <div className="p-3 rounded-xl bg-zinc-50 dark:bg-zinc-900/50 border border-zinc-200 dark:border-zinc-800 text-zinc-500 text-center">
                          {hasDayQ ? 'لا توجد سحوبات مطابقة للبحث.' : 'لا توجد سحوبات (هز) في هذا اليوم.'}
                        </div>
                      ) : (
                        <div className="space-y-1.5">
                          {filteredWithdrawals.map((item) => {
                            const badge = formatEntryTypeBadge(item.type, item.adjustmentDirection);
                            const itemPendingReq = pendingEntryRequestByEntryId.get(item.id);
                            const isRequestModeRow =
                              sessionRole !== 'master' && !isHassanSelectedInCaisse;
                            const timePart = formatTimeHM(getAuthoritativeCaisseEntryIso(item));
                            const label =
                              item.note?.trim() || item.clientName || badge.label;
                            return (
                              <div
                                key={item.id}
                                className="p-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-900/80 border border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-2"
                              >
                                <div className="min-w-0 flex-1 space-y-0.5">
                                  <div className="flex items-center gap-1.5 flex-wrap">
                                    <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold border ${badge.cls}`}>
                                      {badge.label}
                                    </span>
                                    {itemPendingReq && (
                                      <span className="px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-500/20 text-amber-900 dark:text-amber-300 border border-amber-300 dark:border-amber-500/40 text-[9.5px] font-black">
                                        قيد مراجعة حسن (
                                        {itemPendingReq.requestKind === 'delete'
                                          ? 'حذف'
                                          : itemPendingReq.proposedBarberId &&
                                            itemPendingReq.proposedBarberId !== itemPendingReq.barberId
                                          ? 'تحويل'
                                          : 'تعديل'}
                                        )
                                      </span>
                                    )}
                                    {renderEntryOriginBadge(item)}
                                    <span className="font-bold text-zinc-900 dark:text-white truncate">
                                      {label}
                                    </span>
                                  </div>
                                  <div className="text-[10px] text-zinc-500 flex items-center gap-2 flex-wrap">
                                    {timePart && <span className="font-mono">{timePart}</span>}
                                    {isCaisseEntryClockSkewed(item) && (
                                      <span className="px-1.5 py-0.5 rounded bg-orange-50 dark:bg-orange-950/35 border border-orange-200 dark:border-orange-500/35 text-orange-800 dark:text-orange-300 font-mono">
                                        {formatClockSkewRefNote(item)}
                                        {' · '}سيرفر:{' '}
                                        {item.firestoreServerCreatedAt
                                          ? `${getAuthoritativeCaisseEntryDate(item)} ${item.firestoreServerCreatedAt.slice(11, 16)}`
                                          : getAuthoritativeCaisseEntryDate(item)}
                                      </span>
                                    )}
                                    <span>· سجله: {item.createdByName}</span>
                                  </div>
                                </div>
                                <div className="flex items-center gap-1.5 shrink-0">
                                  <span
                                    dir="ltr"
                                    className="font-mono font-black text-sm tabular-nums text-rose-600 dark:text-rose-400"
                                  >
                                    {badge.sign}
                                    {formatMAD(item.amountPaidMAD, 'kpi_expenses')}
                                  </span>
                                  {!isFloatEntryType(item.type) && (
                                    <button
                                      type="button"
                                      onClick={() => triggerEntryAction(item, 'transfer')}
                                      className="p-1.5 rounded-lg bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-500/35 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 cursor-pointer"
                                      title={
                                        itemPendingReq
                                          ? 'قيد مراجعة حسن حالياً'
                                          : isRequestModeRow
                                          ? 'طلب تحويل العملية (ترونسفير) — مراجعة حسن'
                                          : 'تحويل العملية (ترونسفير) لحلاق آخر'
                                      }
                                    >
                                      <ArrowRightLeft className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => triggerEntryAction(item, 'edit')}
                                    className="p-1.5 rounded-lg bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-200 hover:border-amber-400 cursor-pointer"
                                    title={
                                      itemPendingReq
                                        ? 'قيد مراجعة حسن حالياً'
                                        : isRequestModeRow
                                        ? 'طلب تعديل العملية — مراجعة حسن'
                                        : 'تعديل العملية'
                                    }
                                  >
                                    <Edit3 className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => triggerEntryAction(item, 'delete')}
                                    className="p-1.5 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-500/35 text-rose-700 dark:text-rose-300 hover:bg-rose-100 cursor-pointer"
                                    title={
                                      itemPendingReq
                                        ? 'قيد مراجعة حسن حالياً'
                                        : isRequestModeRow
                                        ? 'طلب حذف العملية — مراجعة حسن'
                                        : 'حذف العملية'
                                    }
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                      </>
                    )}
                  </div>
                  );
                })()}
              </div>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* Solid Confirmation Modal: Delete Caisse Entry (Master Admin or PIN-verified Hassan in Caisse) */}
      {(sessionRole === 'master' || (isHassanSelectedInCaisse && hassanPinVerifiedInCaisse)) &&
        confirmDeleteEntry && (
        <ModalPortal>
          <div
            className="fixed inset-0 z-[120] flex items-center justify-center p-4 sb-modal-backdrop"
            onClick={() => !deleteEntryBusy && setConfirmDeleteEntry(null)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-sm rounded-2xl bg-white dark:bg-[#141720] border-2 border-rose-400 dark:border-rose-500/50 p-5 space-y-4 shadow-2xl text-xs"
            >
              <div className="flex items-start gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-rose-100 dark:bg-rose-500/20 text-rose-700 dark:text-rose-300 flex items-center justify-center shrink-0">
                  <Trash2 className="w-4 h-4" />
                </div>
                <div className="space-y-1">
                  <h4 className="font-black text-sm text-zinc-900 dark:text-white">
                    تأكيد حذف العملية
                  </h4>
                  <p className="text-[11px] text-zinc-600 dark:text-zinc-300 leading-relaxed">
                    هل أنت متأكد من حذف هذه العملية (
                    <strong dir="ltr" className="font-mono">
                      {confirmDeleteEntry.amountPaidMAD} MAD
                    </strong>{' '}
                    · {getCaisseBarberMeta(confirmDeleteEntry.barberId, roster).arName} ·{' '}
                    <span className="font-mono">{formatDateDMY(confirmDeleteEntry.date)}</span>)؟ سيتم تحديث
                    جميع الحسابات تلقائياً.
                  </p>
                </div>
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  disabled={deleteEntryBusy}
                  onClick={() => setConfirmDeleteEntry(null)}
                  className="px-3.5 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 font-bold cursor-pointer"
                >
                  إلغاء
                </button>
                <button
                  type="button"
                  disabled={deleteEntryBusy}
                  onClick={() => void handleConfirmDeleteEntry()}
                  className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-black cursor-pointer disabled:opacity-60"
                >
                  {deleteEntryBusy ? 'جاري الحذف...' : 'تأكيد الحذف ✓'}
                </button>
              </div>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* Solid Modal: Transfer Operation Between Barber Accounts ("ترونسفير") */}
      {(sessionRole === 'master' || (isHassanSelectedInCaisse && hassanPinVerifiedInCaisse)) &&
        transferEntry &&
        !isFloatEntryType(transferEntry.type) && (() => {
        const fromMeta = getCaisseBarberMeta(transferEntry.barberId, roster);
        const fromTone = getBarberIdentityTokens(fromMeta.id, fromMeta.arName);
        const entryBadge = formatEntryTypeBadge(
          transferEntry.type,
          transferEntry.adjustmentDirection
        );
        const destinationBarbers = allCaisseBarbers.filter((b) => b.id !== fromMeta.id);

        return (
          <ModalPortal>
            <div
              className="fixed inset-0 z-[120] flex items-center justify-center p-4 sb-modal-backdrop"
              onClick={() => !transferBusy && setTransferEntry(null)}
            >
              <form
                onSubmit={handleConfirmTransferEntry}
                onClick={(e) => e.stopPropagation()}
                className="w-full max-w-md rounded-2xl bg-white dark:bg-[#141720] border-2 border-indigo-400 dark:border-indigo-500/50 p-5 space-y-4 shadow-2xl text-xs"
              >
                <div className="flex items-center justify-between border-b border-zinc-200 dark:border-zinc-800 pb-3">
                  <div className="flex items-center gap-2 text-indigo-700 dark:text-indigo-300 font-black text-sm">
                    <ArrowRightLeft className="w-4 h-4" />
                    <span>تحويل العملية (ترونسفير) لحساب حلاق آخر</span>
                  </div>
                  <button
                    type="button"
                    disabled={transferBusy}
                    onClick={() => setTransferEntry(null)}
                    className="p-1 text-zinc-400 hover:text-zinc-900 dark:hover:text-white cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="p-3 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 space-y-2">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold border ${entryBadge.cls}`}>
                      {entryBadge.label}
                    </span>
                    <span dir="ltr" className="font-mono font-black text-sm text-zinc-900 dark:text-white">
                      {entryBadge.sign}
                      {transferEntry.amountPaidMAD} MAD
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-zinc-600 dark:text-zinc-300">
                    <span className="inline-flex items-center gap-1.5 font-bold">
                      <span>الحساب الحالي:</span>
                      <span className={`w-2 h-2 rounded-full ${fromTone.dotClass}`} />
                      <strong className="text-zinc-900 dark:text-white">{fromMeta.arName}</strong>
                    </span>
                    <span className="font-mono">{formatDateDMY(transferEntry.date)}</span>
                  </div>
                  {(transferEntry.clientName || transferEntry.note) && (
                    <div className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                      {transferEntry.clientName ? `${transferEntry.clientName} · ` : ''}
                      {transferEntry.note || ''}
                    </div>
                  )}
                </div>

                <div className="space-y-1.5">
                  <label className="block font-black text-zinc-700 dark:text-zinc-300">
                    اختر الحساب المستلم للتحويل إليه:
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {destinationBarbers.map((dest) => {
                      const destTone = getBarberIdentityTokens(dest.id, dest.arName);
                      const isSelected = transferTargetBarberId === dest.id;
                      const destCfg = settingsMap[dest.id];
                      const pct =
                        typeof destCfg?.commissionPercent === 'number'
                          ? destCfg.commissionPercent
                          : dest.isOwner
                          ? 100
                          : 50;
                      return (
                        <button
                          key={dest.id}
                          type="button"
                          onClick={() => setTransferTargetBarberId(dest.id)}
                          className={`p-2.5 rounded-xl border text-start flex items-center justify-between gap-2 transition-all cursor-pointer ${
                            isSelected
                              ? 'bg-indigo-50 dark:bg-indigo-950/50 border-indigo-500 ring-1 ring-indigo-500/40'
                              : 'bg-zinc-50 dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 hover:border-zinc-300 dark:hover:border-zinc-700'
                          }`}
                        >
                          <span className="flex items-center gap-2 min-w-0">
                            <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${destTone.dotClass}`} />
                            <span className="font-bold text-zinc-900 dark:text-white truncate">
                              {dest.arName}
                            </span>
                          </span>
                          <span className="text-[10px] font-mono text-zinc-500 shrink-0">
                            {pct}%
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-2">
                  <label className="block font-bold text-zinc-700 dark:text-zinc-300">
                    ملاحظة العملية
                  </label>
                  <input
                    type="text"
                    value={transferNoteInput}
                    onChange={(e) => setTransferNoteInput(e.target.value)}
                    placeholder="ملاحظة اختيارية..."
                    className="w-full bg-zinc-50 dark:bg-black border border-zinc-300 dark:border-zinc-700 rounded-xl px-3 py-2 text-zinc-900 dark:text-white"
                  />
                  <label className="flex items-center gap-2 text-[11px] text-zinc-600 dark:text-zinc-300 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={transferAppendTag}
                      onChange={(e) => setTransferAppendTag(e.target.checked)}
                      className="rounded border-zinc-300 dark:border-zinc-700"
                    />
                    <span>إضافة توضيح التحويل في الملاحظة (ترونسفير)</span>
                  </label>
                </div>

                <div className="flex justify-end gap-2 pt-1">
                  <button
                    type="button"
                    disabled={transferBusy}
                    onClick={() => setTransferEntry(null)}
                    className="px-3.5 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 font-bold cursor-pointer"
                  >
                    إلغاء
                  </button>
                  <button
                    type="submit"
                    disabled={transferBusy || !transferTargetBarberId}
                    className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-black inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                  >
                    <ArrowRightLeft className="w-3.5 h-3.5" />
                    <span>{transferBusy ? 'جاري التحويل...' : 'تأكيد التحويل ✓'}</span>
                  </button>
                </div>
              </form>
            </div>
          </ModalPortal>
        );
      })()}

      {/* Solid Confirmation Modal: Delete Cycle Settlement (Master Admin) */}
      {sessionRole === 'master' && confirmDeleteCycle && (
        <ModalPortal>
          <div
            className="fixed inset-0 z-[110] flex items-center justify-center p-4 sb-modal-backdrop"
            onClick={() => !deleteCycleBusy && setConfirmDeleteCycle(null)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-sm rounded-2xl bg-white dark:bg-[#141720] border-2 border-rose-400 dark:border-rose-500/50 p-5 space-y-4 shadow-2xl text-xs"
            >
              <div className="flex items-start gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-rose-100 dark:bg-rose-500/20 text-rose-700 dark:text-rose-300 flex items-center justify-center shrink-0">
                  <Trash2 className="w-4 h-4" />
                </div>
                <div className="space-y-1">
                  <h4 className="font-black text-sm text-zinc-900 dark:text-white">
                    حذف سجل تصفية الحساب
                  </h4>
                  <p className="text-[11px] text-zinc-600 dark:text-zinc-300 leading-relaxed">
                    هل تريد حذف تصفية حساب{' '}
                    <strong>{getCaisseBarberMeta(confirmDeleteCycle.barberId, roster).arName}</strong>{' '}
                    بتاريخ <span className="font-mono">{formatDateDMY(confirmDeleteCycle.settledThroughDate)}</span>{' '}
                    (مدفوع: <span dir="ltr" className="font-mono">{confirmDeleteCycle.barberSharePaidMAD} MAD</span>)؟
                  </p>
                </div>
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  disabled={deleteCycleBusy}
                  onClick={() => setConfirmDeleteCycle(null)}
                  className="px-3.5 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 font-bold cursor-pointer"
                >
                  إلغاء
                </button>
                <button
                  type="button"
                  disabled={deleteCycleBusy}
                  onClick={() => void handleConfirmDeleteCycle()}
                  className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-black cursor-pointer disabled:opacity-60"
                >
                  {deleteCycleBusy ? 'جاري الحذف...' : 'حذف التصفية ✓'}
                </button>
              </div>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* Solid Confirmation Modal: Delete Saved Monthly / Annual Period Report (Master Admin) */}
      {sessionRole === 'master' && confirmDeletePeriodReport && (
        <ModalPortal>
          <div
            className="fixed inset-0 z-[115] flex items-center justify-center p-4 sb-modal-backdrop"
            onClick={() => !deletePeriodReportBusy && setConfirmDeletePeriodReport(null)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-sm rounded-2xl bg-white dark:bg-[#141720] border-2 border-rose-400 dark:border-rose-500/50 p-5 space-y-4 shadow-2xl text-xs"
            >
              <div className="flex items-start gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-rose-100 dark:bg-rose-500/20 text-rose-700 dark:text-rose-300 flex items-center justify-center shrink-0">
                  <Trash2 className="w-4 h-4" />
                </div>
                <div className="space-y-1">
                  <h4 className="font-black text-sm text-zinc-900 dark:text-white">
                    حذف التقرير المحفوظ
                  </h4>
                  <p className="text-[11px] text-zinc-600 dark:text-zinc-300 leading-relaxed">
                    هل تريد حذف{' '}
                    <strong>{confirmDeletePeriodReport.periodLabel}</strong>{' '}
                    (إجمالي المحل:{' '}
                    <span dir="ltr" className="font-mono">
                      {confirmDeletePeriodReport.totalShopIncomeMAD} MAD
                    </span>
                    )؟
                  </p>
                </div>
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  disabled={deletePeriodReportBusy}
                  onClick={() => setConfirmDeletePeriodReport(null)}
                  className="px-3.5 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 font-bold cursor-pointer"
                >
                  إلغاء
                </button>
                <button
                  type="button"
                  disabled={deletePeriodReportBusy}
                  onClick={() => void handleConfirmDeletePeriodReport()}
                  className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-black cursor-pointer disabled:opacity-60"
                >
                  {deletePeriodReportBusy ? 'جاري الحذف...' : 'حذف التقرير ✓'}
                </button>
              </div>
            </div>
          </div>
        </ModalPortal>
      )}
      {caisseCalculatorModalNode}
      {dailySettleConfirmModalNode}
      {inspectOriginModalNode}
      {cihBankModalNode}
      {entryRequestModalNode}
      {excelExportModalNode}
      <ClientCreditProfileModal
        account={caisseCreditProfileAccount}
        onClose={() => setCaisseCreditProfileKey(null)}
        onAccountKeyChange={(nextKey) => setCaisseCreditProfileKey(nextKey)}
        roster={roster}
        staffName={staffName}
        sessionRole={sessionRole}
        defaultBarberId={activeBarberId || undefined}
        initialTab={caisseCreditProfileInitialTab}
        allowSettlementRequest={sessionRole !== 'master'}
        isAmountHidden={!isBoxVisible('kpi_credits')}
        formatAmount={(amt) => formatMAD(amt, 'kpi_credits')}
      />
    </div>
  );
};
