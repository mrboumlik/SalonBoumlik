import React, { useState, useEffect, useRef, useMemo } from 'react';
import { 
  X, 
  Lock, 
  Unlock, 
  CheckCircle2, 
  Clock, 
  Clock3, 
  XCircle, 
  Trash2, 
  Phone, 
  MessageCircle, 
  Calendar, 
  User, 
  Filter, 
  Search, 
  AlertCircle,
  AlertTriangle,
  TrendingUp,
  Scissors,
  Check,
  RotateCcw,
  Save,
  ShieldCheck,
  Users,
  QrCode,
  Archive,
  CalendarDays,
  Sparkles,
  Camera,
  RefreshCw,
  Sliders,
  Bell,
  BellOff,
  Volume2,
  VolumeX,
  Building2,
  MapPin,
  Settings,
  Star,
  ExternalLink,
  Image as ImageIcon,
  Award,
  Ban,
  ListPlus,
  UserCheck,
  Upload,
  Repeat,
  Coins,
  CalendarClock,
  BarChart3,
  Wallet,
  CreditCard,
  ScanLine,
  ChevronDown,
  ChevronUp,
  UserCog,
  UserPlus,
  Tag,
  KeyRound,
  Eye,
  MoreHorizontal,
  MessageSquare,
  Home,
  History,
  Fingerprint,
  ScanFace,
  Plus,
  LayoutGrid,
  Landmark,
  Edit3,
  Palette
} from 'lucide-react';
import { AdminControlHubPanel } from './AdminControlHubPanel';
import { BarberBiometricSettingsCard } from './BarberBiometricSettingsCard';
import { LiveBrandedQr } from './LiveBrandedQr';
import { normalizeSafeHttpUrl } from '../utils/liveQrGenerator';
import {
  BARBER_LATEST_UPDATE_NOTICE,
  BiometricMethod,
  detectWebAuthnSupport,
  dismissBarberBiometricSetup,
  hasSeenBarberUpdate,
  markBarberUpdateSeen,
  registerBarberBiometricCredential,
  setBarberBiometricMethod,
  shouldShowBarberFirstTimeBiometricSetup,
  useBarberBiometrics,
  verifyBarberBiometricCredential,
  WebAuthnSupportInfo,
} from '../utils/barberBiometricStore';
import { Html5Qrcode } from 'html5-qrcode';
import { 
  sendDualAlert,
  playNotificationSound,
  showToast
} from '../utils/notifications';
import { registerStaffPushSubscription } from '../utils/webPushClient';
import { 
  subscribeToBookings,
  updateBookingStatus, 
  updateBookingAdminNote,
  assignFlexibleBookingSlot,
  rescheduleBookingToNearestSlot,
  deleteBooking,
  matchesUniversalBookingQuery,
  normalizeMoroccanPhoneDigits,
  getBookingByTicket,
  checkInBookingByQr,
  markBookingCaisseLogged,
  recordBookingAdvanceDeposit,
} from '../utils/bookingStore';
import {
  buildClientTicketWhatsAppMessage,
  buildCreditWhatsAppReminderUrl,
  formatMoroccanWhatsAppNumber,
} from '../utils/whatsappAutomation';
import {
  useSalonProfileSettings,
  saveSalonProfileSettings,
  setWhatsappBookingConfirmEnabled,
} from '../utils/salonSettingsStore';
import {
  useBarberSchedules,
  getRankedAvailableSlotsForBarber,
  clampBookingHorizonDays,
  DEFAULT_BOOKING_HORIZON_DAYS,
} from '../utils/barberScheduleStore';
import {
  useCrmClients,
  getCrmDocId,
  findCrmProfileByPhone,
  toggleClientVip,
  recordClientNoShow,
  setClientBanStatus,
  confirmClientAttendance,
} from '../utils/crmStore';
import { computeLoyaltyProgress, getVerifiedVisitsCount } from '../utils/loyaltyEngine';
import {
  computePointsCashValueMAD,
  formatMADValue,
  useLoyaltyConfig,
} from '../utils/loyaltyConfigStore';
import { useWaitlist, addToWaitlist } from '../utils/waitlistStore';
import { useShiftRequests } from '../utils/shiftPlannerStore';
import { useFirestoreReviews } from '../utils/reviewsStore';
import {
  FinancialAnalyticsPanel,
  BarberSchedulePanel,
  CrmLoyaltyBlacklistPanel,
  WaitlistManagementPanel,
  LiveQueuePanel,
  getLiveQueueBookings,
  computeDailyCompletedRevenue,
} from './AdminEnterprisePanels';
import { AdminShiftPlannerPanel } from './AdminShiftPlannerPanel';
import { WeeklyWorkloadBarChart } from './WeeklyWorkloadBarChart';
import { LoyaltyPointsAdminPanel } from './LoyaltyPointsAdminPanel';
import { SmartRemindersPanel } from './SmartRemindersPanel';
import { ResourcePlanningSummaryCharts } from './ResourcePlanningSummaryCharts';
import { AdminCaissePanel } from './AdminCaissePanel';
import { BarberProfileServicesPanel } from './BarberProfileServicesPanel';
import { BrandMark } from './BrandMark';
import { MasterShopPricingPanel } from './MasterShopPricingPanel';
import { AdminBookingTrackingConfigPanel } from './AdminBookingTrackingConfigPanel';
import { AdminSiteBrandStudioPanel } from './AdminSiteBrandStudioPanel';
import { MasterTeamAccessPanel } from './MasterTeamAccessPanel';
import { MasterClientCreditsPanel } from './MasterClientCreditsPanel';
import { MasterReviewsModerationPanel } from './MasterReviewsModerationPanel';
import { ClearableSearchInput } from './SearchInputBar';
import { BookingSection } from './BookingSection';
import {
  useShopPricingConfig,
  resolveEffectiveServicePrices,
  getEffectiveStandaloneNoWaitRules,
} from '../utils/shopPricingStore';
import { calculateCartPricing } from '../utils/pricingEngine';
import { getBarberIdentityTokens } from '../utils/barberIdentity';
import { useBarberRoster, authenticateStaffPin } from '../utils/barberRosterStore';
import { useBarberProfiles, getMergedBarbers } from '../utils/barberProfileStore';
import {
  safeStorageGet,
  safeStorageRemove,
  safeStorageSet,
} from '../utils/safeBrowser';
import {
  approveCaisseEntryChangeRequest,
  getCaisseBarberMeta,
  getEffectiveCaisseCreditRemaining,
  getSalonBusinessDate,
  matchesCaisseBarber,
  queueCaisseEntryInstant,
  rejectCaisseEntryChangeRequest,
  resolveCaisseBarberId,
  useCaisseEntries,
  useCaisseEntryRequests,
} from '../utils/caisseStore';
import {
  formatMoroccoCalendarDate,
  getTrustedNowDate,
  useTrustedTimeStatus,
} from '../utils/trustedTime';
import {
  addManualClientCredit,
  buildUnifiedClientCreditAccounts,
  computeOutstandingCreditsForPhone,
  getEffectiveManualCreditRemaining,
  getManualCreditRemainingForBarber,
  submitCreditSettlementRequest,
  useCreditDisputes,
  useCreditSettlementRequests,
  useManualClientCredits,
} from '../utils/creditRegistryStore';
import {
  ClientQrTarget,
  parseScannedQrResult,
  scanQrImageFile,
} from '../utils/clientQr';
import { ClientQrModal } from './ClientQrModal';
import { AdminQrCheckInGeneratorModal } from './AdminQrCheckInGeneratorModal';
import { CihBankTransferDetails } from './CihBankTransferDetails';
import { CihBankLogo } from './CihBankLogo';
import { AppointmentBooking, BookingStatus, CaisseEntryChangeRequest, CreditSettlementActionType, PaymentMethod, StaffRole } from '../types';
import { SALON_INFO } from '../data/barbershopData';
import { useLanguage } from '../context/LanguageContext';
import { pickLang } from '../utils/i18n';
import { asDateString, asIsoString, safeCompareAsc, safeCompareDesc } from '../utils/safeCoerce';
import { matchesClientSearch } from '../utils/searchMatch';
import { ModalPortal } from './ModalPortal';
import { PaymentMethodToggle } from './PaymentMethodToggle';
import { QuickScrollControl } from './QuickScrollControl';
import { ClientCreditProfileModal } from './ClientCreditProfileModal';
import { bootstrapStaffRealtimeSync } from '../utils/bootstrapRealtimeSync';
import { CaissePendingRequestsModal } from './CaissePendingRequestsModal';
import { TimeFormatToggle } from './TimeFormatToggle';
import { formatDateDMY, formatTimeHM, useTimeFormatMode } from '../utils/dateFormat';

interface AdminDashboardProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenClientTracking?: (searchQuery: string) => void;
}

interface StaffSession {
  barberId: string;
  name: string;
  role: StaffRole;
  title: string;
  memberId?: string;
}

const ADMIN_SESSION_STORAGE_KEY = 'salon_boumlik_admin_session_v1';
const ADMIN_NOTIFS_ENABLED_KEY = 'salon_boumlik_admin_notifs_enabled';
const ADMIN_PIN_THROTTLE_KEY = 'salon_boumlik_pin_throttle_v1';
const MAX_PIN_ATTEMPTS_BEFORE_LOCK = 5;
const PIN_LOCK_DURATION_MS = 30 * 1000;

interface PinThrottleState {
  failedCount: number;
  lockedUntilMs: number;
}

const readPinThrottleState = (): PinThrottleState => {
  try {
    const raw = safeStorageGet(ADMIN_PIN_THROTTLE_KEY, 'session');
    if (!raw) return { failedCount: 0, lockedUntilMs: 0 };
    const parsed = JSON.parse(raw) as Partial<PinThrottleState> | null;
    const failedCount =
      typeof parsed?.failedCount === 'number' && parsed.failedCount > 0 ? parsed.failedCount : 0;
    const lockedUntilMs =
      typeof parsed?.lockedUntilMs === 'number' && parsed.lockedUntilMs > Date.now()
        ? parsed.lockedUntilMs
        : 0;
    return { failedCount, lockedUntilMs };
  } catch {
    return { failedCount: 0, lockedUntilMs: 0 };
  }
};

interface StoredAdminSession {
  session: StaffSession;
  expiresAt: number; // timestamp
}

const getLocalTodayDateStr = (): string => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

const formatBarberCreditTxTime = (createdAt?: string, fallbackDate?: string): string => {
  const rawIso = asIsoString(createdAt, '');
  if (rawIso) {
    const dateStr = formatDateDMY(rawIso) || formatDateDMY(asDateString(fallbackDate, ''));
    const timeStr = formatTimeHM(rawIso);
    if (dateStr && timeStr) return `${dateStr} · ${timeStr}`;
    if (dateStr) return dateStr;
  }
  return formatDateDMY(asDateString(fallbackDate, '')) || '—';
};

const parseBookingStartMinutes = (timeSlot?: string): number => {
  if (!timeSlot) return 24 * 60 + 1;
  const clean = timeSlot.trim();
  if (clean === 'FLEXIBLE') return 24 * 60;
  const match = clean.match(/^(\d{1,2}):(\d{2})/);
  if (!match) return 24 * 60 + 1;
  return Number(match[1]) * 60 + Number(match[2]);
};

const readInitialAdminSession = (): StaffSession | null => {
  try {
    const raw = safeStorageGet(ADMIN_SESSION_STORAGE_KEY, 'local');
    if (raw) {
      const stored = JSON.parse(raw) as Partial<StoredAdminSession> | null;
      const s = stored?.session;
      if (
        stored &&
        typeof stored.expiresAt === 'number' &&
        stored.expiresAt > Date.now() &&
        s &&
        typeof s === 'object' &&
        typeof s.barberId === 'string' &&
        s.barberId.trim().length > 0 &&
        typeof s.name === 'string' &&
        (s.role === 'master' || s.role === 'barber' || s.role === 'caisse')
      ) {
        return s;
      }
      safeStorageRemove(ADMIN_SESSION_STORAGE_KEY, 'local');
    }
  } catch (e) {
    console.warn('Error reading admin session:', e);
    safeStorageRemove(ADMIN_SESSION_STORAGE_KEY, 'local');
  }
  return null;
};

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  isOpen,
  onClose,
  onOpenClientTracking,
}) => {
  const { lang, isRtl } = useLanguage();
  useTimeFormatMode();
  const langRef = useRef(lang);
  useEffect(() => {
    langRef.current = lang;
  }, [lang]);

  const [pinInput, setPinInput] = useState('');
  const initialSessionRef = useRef<StaffSession | null>(readInitialAdminSession());

  // Initialize session from localStorage with 7-day expiration check
  const [session, setSession] = useState<StaffSession | null>(initialSessionRef.current);

  const [pinError, setPinError] = useState(false);
  const [pinThrottle, setPinThrottle] = useState<PinThrottleState>(() => readPinThrottleState());
  const [pinLockSecondsLeft, setPinLockSecondsLeft] = useState<number>(() => {
    const initial = readPinThrottleState();
    return initial.lockedUntilMs > Date.now()
      ? Math.ceil((initial.lockedUntilMs - Date.now()) / 1000)
      : 0;
  });
  const barberBiometricsMap = useBarberBiometrics();
  const [webAuthnSupport, setWebAuthnSupport] = useState<WebAuthnSupportInfo | null>(null);
  const [biometricLoginBusyId, setBiometricLoginBusyId] = useState<string | null>(null);
  const [biometricLoginError, setBiometricLoginError] = useState<string>('');
  const [isBarberSecurityModalOpen, setIsBarberSecurityModalOpen] = useState<boolean>(false);
  const [firstTimeBiometricSetupBarberId, setFirstTimeBiometricSetupBarberId] = useState<string | null>(null);
  const [firstTimeBiometricSetupBusy, setFirstTimeBiometricSetupBusy] = useState<boolean>(false);
  const [firstTimeBiometricSetupError, setFirstTimeBiometricSetupError] = useState<string>('');
  const [barberUpdateNoticeOpen, setBarberUpdateNoticeOpen] = useState<boolean>(false);
  const evaluatedEntrySessionRef = useRef<string>('');
  const [bookings, setBookings] = useState<AppointmentBooking[]>([]);
  
  // Notification toggle state: stored safely with storage fallback
  const [notificationsEnabled, setNotificationsEnabled] = useState<boolean>(() => {
    const saved = safeStorageGet(ADMIN_NOTIFS_ENABLED_KEY, 'local');
    if (saved === null) return true;
    return saved === 'true';
  });

  // Track known booking IDs, CIH receipts, and waitlist entries across real-time Firestore snapshot updates
  const knownBookingIdsRef = useRef<Set<string>>(new Set());
  const knownCihReceiptMapRef = useRef<Record<string, string>>({});
  const hasLoadedInitialSnapshotRef = useRef<boolean>(false);
  const knownWaitlistIdsRef = useRef<Set<string>>(new Set());
  const hasLoadedWaitlistRef = useRef<boolean>(false);
  const knownReviewIdsRef = useRef<Set<string>>(new Set());
  const hasLoadedReviewsRef = useRef<boolean>(false);
  const [unseenReviewsCount, setUnseenReviewsCount] = useState(0);
  const notificationsEnabledRef = useRef<boolean>(notificationsEnabled);

  useEffect(() => {
    notificationsEnabledRef.current = notificationsEnabled;
  }, [notificationsEnabled]);

  // Enterprise Workspace View — Master lands on unified Control Hub; Barbers & Caisse ALWAYS land Caisse-first!
  type WorkspaceSectionType =
    | 'hub'
    | 'bookings'
    | 'queue'
    | 'summary'
    | 'schedules'
    | 'shifts'
    | 'crm'
    | 'loyalty'
    | 'analytics'
    | 'waitlist'
    | 'reviews'
    | 'caisse'
    | 'profile'
    | 'pricing'
    | 'staff'
    | 'credits'
    | 'booking_tracking_config'
    | 'site_brand_studio';

  const [workspaceSection, setWorkspaceSection] = useState<WorkspaceSectionType>(() =>
    initialSessionRef.current?.role === 'barber' || initialSessionRef.current?.role === 'caisse'
      ? 'caisse'
      : 'hub'
  );

  const [expandedBookingIds, setExpandedBookingIds] = useState<Record<string, boolean>>({});
  const [openBookingActionsId, setOpenBookingActionsId] = useState<string | null>(null);
  const [showPastTodaySlots, setShowPastTodaySlots] = useState(false);
  type BookingKpiModalKind =
    | 'today_all'
    | 'pending'
    | 'confirmed'
    | 'rejected'
    | 'queue_active'
    | 'queue_future'
    | 'queue_done';
  const [bookingKpiModal, setBookingKpiModal] = useState<BookingKpiModalKind | null>(null);
  const [bookingKpiSearch, setBookingKpiSearch] = useState('');
  useEffect(() => {
    setBookingKpiSearch('');
  }, [bookingKpiModal]);
  const [deleteTargetBooking, setDeleteTargetBooking] = useState<AppointmentBooking | null>(null);
  const [deleteBookingCreditAck, setDeleteBookingCreditAck] = useState(false);
  const [deleteBookingBusy, setDeleteBookingBusy] = useState(false);
  const [rejectTargetBookingId, setRejectTargetBookingId] = useState<string | null>(null);
  const [rejectReasonInput, setRejectReasonInput] = useState<string>('');
  const [rejectBookingBusy, setRejectBookingBusy] = useState(false);
  const [noShowTargetBooking, setNoShowTargetBooking] = useState<AppointmentBooking | null>(null);
  const [noShowBusy, setNoShowBusy] = useState(false);

  // Mount staff/financial Firestore listeners strictly when a staff session is authenticated
  useEffect(() => {
    if (!session) return;
    return bootstrapStaffRealtimeSync();
  }, [Boolean(session)]);

  useEffect(() => {
    if (pinThrottle.lockedUntilMs <= Date.now()) {
      setPinLockSecondsLeft(0);
      return;
    }
    const updateCountdown = () => {
      const remainingMs = pinThrottle.lockedUntilMs - Date.now();
      if (remainingMs <= 0) {
        setPinLockSecondsLeft(0);
        setPinThrottle({ failedCount: 0, lockedUntilMs: 0 });
        safeStorageRemove(ADMIN_PIN_THROTTLE_KEY, 'session');
      } else {
        setPinLockSecondsLeft(Math.ceil(remainingMs / 1000));
      }
    };
    updateCountdown();
    const timerId = window.setInterval(updateCountdown, 500);
    return () => window.clearInterval(timerId);
  }, [pinThrottle.lockedUntilMs]);

  // Version 2.0 Live Enterprise Hooks
  const barberRoster = useBarberRoster();
  const barberProfiles = useBarberProfiles();
  const mergedBarbers = getMergedBarbers(barberProfiles, barberRoster);
  // Ensure Hassan (owner) is always slot 1 (index 0) across Bookings & Caisse
  const orderedAdminBarbers = [...mergedBarbers].sort((a, b) => {
    const aHassan = a.id === 'hassan' ? 0 : 1;
    const bHassan = b.id === 'hassan' ? 0 : 1;
    return aHassan - bHassan;
  });
  const barberSchedules = useBarberSchedules();
  const crmClientsMap = useCrmClients(Boolean(session));
  const waitlistEntries = useWaitlist();
  const shiftRequests = useShiftRequests();
  const { reviews: firestoreReviews, isLoading: isReviewsLoading } = useFirestoreReviews();
  const caisseEntries = useCaisseEntries(Boolean(session));
  const caisseEntryRequests = useCaisseEntryRequests(session?.role === 'master');
  const pendingEntryRequests = useMemo(
    () => caisseEntryRequests.filter((r) => r.status === 'pending'),
    [caisseEntryRequests]
  );
  const manualCredits = useManualClientCredits(Boolean(session));
  const creditDisputes = useCreditDisputes();
  const settlementRequests = useCreditSettlementRequests();

  // Real-time session sync against live Firestore roster (keeps role/name synced across devices & revokes archived staff)
  useEffect(() => {
    if (!session || barberRoster.length === 0) return;
    const matched = barberRoster.find(
      (m) =>
        (session.memberId && m.id === session.memberId) ||
        (session.role === 'barber' && m.id === session.barberId) ||
        (session.role === 'caisse' && m.role === 'caisse' && m.nameFr === session.name)
    );
    if (!matched) return;
    if (session.role !== 'master' && matched.status === 'archived') {
      safeStorageRemove(ADMIN_SESSION_STORAGE_KEY, 'local');
      setSession(null);
      setPinInput('');
      setPinError(false);
      return;
    }
    const nextBarberId =
      matched.role === 'master' || matched.role === 'caisse'
        ? 'all'
        : matched.id;
    const nextName = matched.nameAr || matched.nameFr || session.name;
    const nextRole = matched.role;
    const nextTitle =
      nextRole === 'master'
        ? 'Master Admin / المؤسس وخبير الحلاقة'
        : nextRole === 'caisse'
        ? 'لاكيس / Caisse Salon'
        : 'Barbier / حلاق';
    if (
      session.barberId !== nextBarberId ||
      session.name !== nextName ||
      session.role !== nextRole ||
      session.memberId !== matched.id
    ) {
      const updatedSession: StaffSession = {
        ...session,
        barberId: nextBarberId,
        name: nextName,
        role: nextRole,
        title: nextTitle,
        memberId: matched.id,
      };
      setSession(updatedSession);
      try {
        const raw = safeStorageGet(ADMIN_SESSION_STORAGE_KEY, 'local');
        const parsed: StoredAdminSession | null = raw ? JSON.parse(raw) : null;
        safeStorageSet(
          ADMIN_SESSION_STORAGE_KEY,
          JSON.stringify({
            session: updatedSession,
            expiresAt: parsed?.expiresAt || Date.now() + 7 * 24 * 60 * 60 * 1000,
          }),
          'local'
        );
      } catch {
        // Ignore storage errors
      }
    }
  }, [barberRoster, session]);

  // Non-blocking booking card & Caisse prompt settlement request state
  const [bookingSettlementOpenId, setBookingSettlementOpenId] = useState<string | null>(null);
  const [bookingSettlementAction, setBookingSettlementAction] = useState<CreditSettlementActionType>('pay');
  const [bookingSettlementPaymentMethod, setBookingSettlementPaymentMethod] = useState<PaymentMethod>('cash');
  const [bookingSettlementTargetBarberId, setBookingSettlementTargetBarberId] = useState<string>('all');
  const [bookingSettlementAmount, setBookingSettlementAmount] = useState<string>('');
  const [bookingSettlementNote, setBookingSettlementNote] = useState<string>('');
  const [bookingSettlementBusy, setBookingSettlementBusy] = useState<boolean>(false);

  // Barber-scoped Credit tab settlement request state
  const [barberCreditReqKey, setBarberCreditReqKey] = useState<string | null>(null);
  const [barberCreditReqAction, setBarberCreditReqAction] = useState<CreditSettlementActionType>('pay');
  const [barberCreditReqPaymentMethod, setBarberCreditReqPaymentMethod] = useState<PaymentMethod>('cash');
  const [barberCreditReqAmount, setBarberCreditReqAmount] = useState<string>('');
  const [barberCreditReqNote, setBarberCreditReqNote] = useState<string>('');
  const [barberCreditReqBusy, setBarberCreditReqBusy] = useState<boolean>(false);
  const [expandedBarberCreditHistoryKeys, setExpandedBarberCreditHistoryKeys] = useState<Record<string, boolean>>({});
  const [barberCreditsSearch, setBarberCreditsSearch] = useState<string>('');
  const [barberCreditProfileKey, setBarberCreditProfileKey] = useState<string | null>(null);
  const [barberCreditProfileTab, setBarberCreditProfileTab] = useState<'add' | 'request'>('add');

  // Prompt modal settlement mini-panel
  const [promptCreditActionOpen, setPromptCreditActionOpen] = useState<boolean>(false);
  const [promptCreditActionType, setPromptCreditActionType] = useState<CreditSettlementActionType>('pay');
  const [promptCreditPaymentMethod, setPromptCreditPaymentMethod] = useState<PaymentMethod>('cash');
  const [promptCreditActionTargetBarber, setPromptCreditActionTargetBarber] = useState<string>('all');
  const [promptCreditActionAmount, setPromptCreditActionAmount] = useState<string>('');
  const [promptCreditActionNote, setPromptCreditActionNote] = useState<string>('');
  const [promptCreditActionBusy, setPromptCreditActionBusy] = useState<boolean>(false);

  // Date Views: 'today' (Upcoming Queue) or 'archive'
  const [activeTab, setActiveTab] = useState<'today' | 'archive'>('today');
  const [showSmartReminders, setShowSmartReminders] = useState(false);
  const [archiveDateFilter, setArchiveDateFilter] = useState<string>('');

  // Status Filter: 'all', 'pending', 'confirmed', 'completed', 'rejected'
  const [statusFilter, setStatusFilter] = useState<
    'all' | 'pending' | 'confirmed' | 'completed' | 'rejected'
  >('all');
  const [masterBarberFilter, setMasterBarberFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  
  // QR Scanner Modal & Camera Controls
  const [isScannerOpen, setIsScannerOpen] = useState(false);
  const [cameraFacingMode, setCameraFacingMode] = useState<'environment' | 'user'>('environment');
  const [scannerCameraError, setScannerCameraError] = useState<string | null>(null);
  const [scannedTicketNotice, setScannedTicketNotice] = useState<string | null>(null);
  const [scannedLookupQuery, setScannedLookupQuery] = useState<string | null>(null);
  const [scannerActionMode, setScannerActionMode] = useState<'checkin' | 'tracking' | 'filter'>('checkin');
  const [qrTargetClient, setQrTargetClient] = useState<ClientQrTarget | null>(null);
  const [isQrGeneratorOpen, setIsQrGeneratorOpen] = useState(false);
  const [isCihBankModalOpen, setIsCihBankModalOpen] = useState(false);
  const [isMasterEntryRequestsOpen, setIsMasterEntryRequestsOpen] = useState(false);
  const [masterEntryRequestBusyId, setMasterEntryRequestBusyId] = useState<string | null>(null);
  const masterEntryRequestsPromptedRef = useRef<boolean>(false);

  useEffect(() => {
    if (!isOpen || session?.role !== 'master') {
      masterEntryRequestsPromptedRef.current = false;
      if (!session) setIsMasterEntryRequestsOpen(false);
      return;
    }
    if (!masterEntryRequestsPromptedRef.current && pendingEntryRequests.length > 0) {
      masterEntryRequestsPromptedRef.current = true;
      setIsMasterEntryRequestsOpen(true);
    }
  }, [isOpen, session?.role, pendingEntryRequests.length]);
  const [sentToCreditBookingIds, setSentToCreditBookingIds] = useState<Record<string, boolean>>({});
  const [archiveCreditBusyId, setArchiveCreditBusyId] = useState<string | null>(null);
  const [archiveCreditAmountPrompt, setArchiveCreditAmountPrompt] = useState<{
    booking: AppointmentBooking;
    amount: string;
    note: string;
  } | null>(null);

  // Arrival Check-In Confirmation Modal (from QR Check-In scan)
  const [checkInConfirmModal, setCheckInConfirmModal] = useState<{
    booking: AppointmentBooking;
    tokenMatched: boolean;
  } | null>(null);

  // Attendance-to-Caisse Prompt Modal (triggered ONLY on Attended/Completed — never on booking creation)
  const [caissePromptBooking, setCaissePromptBooking] = useState<AppointmentBooking | null>(null);
  const [caissePromptPaid, setCaissePromptPaid] = useState<string>('');
  const [caissePromptExpected, setCaissePromptExpected] = useState<string>('');
  const [caissePromptHasCredit, setCaissePromptHasCredit] = useState<boolean>(false);
  const [caissePromptPaymentMethod, setCaissePromptPaymentMethod] = useState<PaymentMethod>('cash');
  const [caissePromptClientName, setCaissePromptClientName] = useState<string>('');
  const [caissePromptClientPhone, setCaissePromptClientPhone] = useState<string>('');
  const [caissePromptRepayDate, setCaissePromptRepayDate] = useState<string>('');
  const [caissePromptNote, setCaissePromptNote] = useState<string>('');
  const [caissePromptLoyaltyPoints, setCaissePromptLoyaltyPoints] = useState<string>('');
  const [caissePromptLoyaltyDiscountMAD, setCaissePromptLoyaltyDiscountMAD] = useState<string>('');
  const [caissePromptLoyaltyLabel, setCaissePromptLoyaltyLabel] = useState<string>('');
  const [caissePromptBusy, setCaissePromptBusy] = useState<boolean>(false);
  const loyaltyConfig = useLoyaltyConfig();

  // Appointment Advance Deposit ("تسبيق") Modal
  const [advancePromptBooking, setAdvancePromptBooking] = useState<AppointmentBooking | null>(null);
  const [advancePromptAmount, setAdvancePromptAmount] = useState<string>('');
  const [advancePromptBarberId, setAdvancePromptBarberId] = useState<string>('hassan');
  const [advancePromptNote, setAdvancePromptNote] = useState<string>('');
  const [advancePromptPaymentMethod, setAdvancePromptPaymentMethod] = useState<PaymentMethod>('cash');
  const [advancePromptBusy, setAdvancePromptBusy] = useState<boolean>(false);

  // Reschedule dialog state
  const [reschedulingBooking, setReschedulingBooking] = useState<AppointmentBooking | null>(null);
  const [newDate, setNewDate] = useState('');
  const [newTime, setNewTime] = useState('17:00');
  const [rescheduleNote, setRescheduleNote] = useState('');

  // Per-booking client note state
  const [notesState, setNotesState] = useState<Record<string, string>>({});
  const [savedNoteId, setSavedNoteId] = useState<string | null>(null);

  // Google Business & Salon Links Settings
  const salonSettings = useSalonProfileSettings();
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [quickActionBusyId, setQuickActionBusyId] = useState<string | null>(null);
  const [lateActionBusyId, setLateActionBusyId] = useState<string | null>(null);
  const [flexAssignBusyId, setFlexAssignBusyId] = useState<string | null>(null);
  const [flexCustomTargetId, setFlexCustomTargetId] = useState<string | null>(null);
  const [flexCustomDate, setFlexCustomDate] = useState('');
  const [flexCustomTime, setFlexCustomTime] = useState('16:00');
  const [isWalkInModalOpen, setIsWalkInModalOpen] = useState(false);
  const [walkInBarberId, setWalkInBarberId] = useState<string>('hassan');
  const [walkInServiceIds, setWalkInServiceIds] = useState<string[]>(['haircut']);
  const shopPricingConfig = useShopPricingConfig();

  const [mapsUrlInput, setMapsUrlInput] = useState(salonSettings.googleMapsUrl);
  const [reviewUrlInput, setReviewUrlInput] = useState(salonSettings.googleReviewUrl);
  const [salonPhoneInput, setSalonPhoneInput] = useState(salonSettings.salonPhone || SALON_INFO.phone);
  const [salonWhatsappInput, setSalonWhatsappInput] = useState(
    salonSettings.salonWhatsapp || SALON_INFO.whatsappNumber
  );
  const [additionalPhonesText, setAdditionalPhonesText] = useState(
    (salonSettings.additionalPhones || []).join('\n')
  );
  const [bookingHorizonInput, setBookingHorizonInput] = useState<string>(
    String(salonSettings.bookingHorizonDays ?? DEFAULT_BOOKING_HORIZON_DAYS)
  );
  const [whatsappConfirmEnabledInput, setWhatsappConfirmEnabledInput] = useState<boolean>(
    salonSettings.whatsappBookingConfirmEnabled ?? true
  );
  const [whatsappConfirmToggleBusy, setWhatsappConfirmToggleBusy] = useState(false);
  const [savingProfileLinks, setSavingProfileLinks] = useState(false);
  const [profileLinksSaved, setProfileLinksSaved] = useState(false);
  const [profileLinksError, setProfileLinksError] = useState<string | null>(null);

  // CIH Bank Transfer Receipt Preview Modal
  const [previewReceipt, setPreviewReceipt] = useState<{
    ticketNumber: string;
    clientName: string;
    fileName: string;
    src: string;
  } | null>(null);

  useEffect(() => {
    setMapsUrlInput(salonSettings.googleMapsUrl);
    setReviewUrlInput(salonSettings.googleReviewUrl);
    setSalonPhoneInput(salonSettings.salonPhone || SALON_INFO.phone);
    setSalonWhatsappInput(salonSettings.salonWhatsapp || SALON_INFO.whatsappNumber);
    setAdditionalPhonesText((salonSettings.additionalPhones || []).join('\n'));
    setBookingHorizonInput(
      String(salonSettings.bookingHorizonDays ?? DEFAULT_BOOKING_HORIZON_DAYS)
    );
    setWhatsappConfirmEnabledInput(salonSettings.whatsappBookingConfirmEnabled ?? true);
  }, [
    salonSettings.googleMapsUrl,
    salonSettings.googleReviewUrl,
    salonSettings.salonPhone,
    salonSettings.salonWhatsapp,
    salonSettings.additionalPhones,
    salonSettings.bookingHorizonDays,
    salonSettings.whatsappBookingConfirmEnabled,
  ]);

  const trustedTimeMeta = useTrustedTimeStatus();
  const [nowClock, setNowClock] = useState<Date>(() => getTrustedNowDate());
  useEffect(() => {
    setNowClock(getTrustedNowDate());
    const interval = setInterval(() => setNowClock(getTrustedNowDate()), 30000);
    return () => clearInterval(interval);
  }, [trustedTimeMeta.serverOffsetMs, trustedTimeMeta.isCalibrated]);

  const todayStr = formatMoroccoCalendarDate(nowClock) || getLocalTodayDateStr();
  const nowMinutes = nowClock.getHours() * 60 + nowClock.getMinutes();

  const walkInShopPricing = resolveEffectiveServicePrices({
    dateStr: todayStr,
    shopConfig: shopPricingConfig,
  });
  const walkInPricingResult = calculateCartPricing({
    selectedIds: walkInServiceIds,
    colorConfig: { tone: 'grey_white', coverage: 'full' },
    proteinPrice: 200,
    lang,
    effectiveServicePrices: walkInShopPricing.priceMap,
    colorTierPrices: walkInShopPricing.colorTierPrices,
    hairColorLockedBySpecialRule: walkInShopPricing.hairColorLockedBySpecialRule,
    specialRuleLabel: walkInShopPricing.activeSpecialRuleLabels[0],
    hiddenServiceIds: shopPricingConfig.hiddenServiceIds,
    serviceBundles: shopPricingConfig.serviceBundles,
    standaloneNoWaitRules: getEffectiveStandaloneNoWaitRules(shopPricingConfig),
  });

  // Check for newly created bookings pushed by Firestore onSnapshot and trigger dual alert
  const handleSnapshotBookings = (currentList: AppointmentBooking[]) => {
    setBookings(currentList);

    // Populate initial note values for any unseen bookings without overwriting active edits
    setNotesState((prev) => {
      const next = { ...prev };
      currentList.forEach((b) => {
        if (next[b.id] === undefined) {
          next[b.id] = b.adminNotes || '';
        }
      });
      return next;
    });

    if (!hasLoadedInitialSnapshotRef.current) {
      hasLoadedInitialSnapshotRef.current = true;
      knownBookingIdsRef.current = new Set(currentList.map((b) => b.id));
      const initialCih: Record<string, string> = {};
      currentList.forEach((b) => {
        if (b.cihReceiptUploadedAt || b.cihReceiptName) {
          initialCih[b.id] = b.cihReceiptUploadedAt || b.cihReceiptName || '1';
        }
      });
      knownCihReceiptMapRef.current = initialCih;
      return;
    }

    const prevKnown = knownBookingIdsRef.current;
    const prevCihMap = knownCihReceiptMapRef.current;
    const newItems = currentList.filter((b) => !prevKnown.has(b.id));
    const newlyUploadedCih = currentList.filter((b) => {
      if (!prevKnown.has(b.id)) return false;
      const sig = b.cihReceiptUploadedAt || b.cihReceiptName || '';
      return Boolean(sig && prevCihMap[b.id] !== sig);
    });

    const matchesCurrentStaffScope = (b: AppointmentBooking) => {
      if (!session || session.role === 'master' || session.role === 'caisse') return true;
      return (
        b.barberId === session.barberId ||
        b.barberName.toLowerCase().includes(session.name.toLowerCase().split(' ')[0])
      );
    };

    if (newItems.length > 0) {
      newItems.forEach((nb) => {
        prevKnown.add(nb.id);
        if (nb.cihReceiptUploadedAt || nb.cihReceiptName) {
          prevCihMap[nb.id] = nb.cihReceiptUploadedAt || nb.cihReceiptName || '1';
        }
      });

      if (notificationsEnabledRef.current) {
        const curLang = langRef.current;
        newItems.filter(matchesCurrentStaffScope).forEach((nb) => {
          const isFlex = nb.status === 'flexible_pending' || nb.timeSlot === 'FLEXIBLE';
          const timeText = isFlex
            ? pickLang(curLang, {
                ar: 'وقت مرن — بانتظار اختيارك',
                fr: 'Horaire flexible — en attente',
                amz: 'ⴰⴽⵓⴷ ⵉⴼⵙⵙⵓⵙⵏ — ⴳ ⵓⵔⴰⵊⵓ',
                en: 'Flexible time — awaiting choice',
                es: 'Horario flexible — pendiente',
                zh: '灵活时间 — 等待选择',
                pt: 'Horário flexível — a aguardar',
                de: 'Flexible Zeit — Auswahl ausstehend',
                hi: 'लचीला समय — चयन प्रतीक्षित',
              })
            : formatTimeHM(nb.timeSlot);
          const dispNbDate = formatDateDMY(nb.date);
          sendDualAlert(
            isFlex
              ? pickLang(curLang, {
                  ar: `⏳ طلب وقت مرن (${nb.ticketNumber}) • صالون بومليك`,
                  fr: `⏳ Demande horaire flexible (${nb.ticketNumber}) • Salon Boumlik`,
                  amz: `⏳ ⵜⵓⵜⵜⵔⴰ ⵏ ⵡⴰⴽⵓⴷ ⵉⴼⵙⵙⵓⵙⵏ (${nb.ticketNumber}) • Salon Boumlik`,
                  en: `⏳ Flexible Time Request (${nb.ticketNumber}) • Salon Boumlik`,
                  es: `⏳ Solicitud de horario flexible (${nb.ticketNumber}) • Salon Boumlik`,
                  zh: `⏳ 灵活时间请求 (${nb.ticketNumber}) • Salon Boumlik`,
                  pt: `⏳ Pedido de horário flexível (${nb.ticketNumber}) • Salon Boumlik`,
                  de: `⏳ Flexible Zeitanfrage (${nb.ticketNumber}) • Salon Boumlik`,
                  hi: `⏳ लचीला समय अनुरोध (${nb.ticketNumber}) • Salon Boumlik`,
                })
              : pickLang(curLang, {
                  ar: `🔔 موعد جديد (${nb.ticketNumber}) • صالون بومليك`,
                  fr: `🔔 Nouveau rendez-vous (${nb.ticketNumber}) • Salon Boumlik`,
                  amz: `🔔 ⴰⵙⵉⵀⴰⵔ ⴰⵎⴰⵢⵏⵓ (${nb.ticketNumber}) • Salon Boumlik`,
                  en: `🔔 New Appointment (${nb.ticketNumber}) • Salon Boumlik`,
                  es: `🔔 Nueva cita (${nb.ticketNumber}) • Salon Boumlik`,
                  zh: `🔔 新预约 (${nb.ticketNumber}) • Salon Boumlik`,
                  pt: `🔔 Nova marcação (${nb.ticketNumber}) • Salon Boumlik`,
                  de: `🔔 Neuer Termin (${nb.ticketNumber}) • Salon Boumlik`,
                  hi: `🔔 नई बुकिंग (${nb.ticketNumber}) • Salon Boumlik`,
                }),
            {
              body: nb.cihReceiptName
                ? pickLang(curLang, {
                    ar: `حجز #${nb.ticketNumber} - ${nb.clientName} مع ${nb.barberName} (${dispNbDate} ${timeText}) مع إيصال CIH.`,
                    fr: `Ticket #${nb.ticketNumber} - ${nb.clientName} avec ${nb.barberName} (${dispNbDate} ${timeText}) avec reçu CIH.`,
                    amz: `ⴰⵏⵜⵜⵉⴽⵉ #${nb.ticketNumber} - ${nb.clientName} ⴷ ${nb.barberName} (${dispNbDate} ${timeText}) ⵙ ⵜⴰⵡⵔⵉⵇⵜ CIH.`,
                    en: `Booking #${nb.ticketNumber} - ${nb.clientName} with ${nb.barberName} (${dispNbDate} ${timeText}) with CIH receipt.`,
                    es: `Reserva #${nb.ticketNumber} - ${nb.clientName} con ${nb.barberName} (${dispNbDate} ${timeText}) con recibo CIH.`,
                    zh: `预约 #${nb.ticketNumber} - ${nb.clientName} 与 ${nb.barberName} (${dispNbDate} ${timeText}) 附 CIH 回执。`,
                    pt: `Marcação #${nb.ticketNumber} - ${nb.clientName} com ${nb.barberName} (${dispNbDate} ${timeText}) com recibo CIH.`,
                    de: `Buchung #${nb.ticketNumber} - ${nb.clientName} bei ${nb.barberName} (${dispNbDate} ${timeText}) mit CIH-Beleg.`,
                    hi: `बुकिंग #${nb.ticketNumber} - ${nb.clientName} (${nb.barberName}, ${dispNbDate} ${timeText}) CIH रसीद सहित।`,
                  })
                : pickLang(curLang, {
                    ar: `حجز #${nb.ticketNumber} - ${nb.clientName} مع ${nb.barberName} (${dispNbDate} ${timeText}).`,
                    fr: `Ticket #${nb.ticketNumber} - ${nb.clientName} avec ${nb.barberName} (${dispNbDate} ${timeText}).`,
                    amz: `ⴰⵏⵜⵜⵉⴽⵉ #${nb.ticketNumber} - ${nb.clientName} ⴷ ${nb.barberName} (${dispNbDate} ${timeText}).`,
                    en: `Booking #${nb.ticketNumber} - ${nb.clientName} with ${nb.barberName} (${dispNbDate} ${timeText}).`,
                    es: `Reserva #${nb.ticketNumber} - ${nb.clientName} con ${nb.barberName} (${dispNbDate} ${timeText}).`,
                    zh: `预约 #${nb.ticketNumber} - ${nb.clientName} 与 ${nb.barberName} (${dispNbDate} ${timeText})。`,
                    pt: `Marcação #${nb.ticketNumber} - ${nb.clientName} com ${nb.barberName} (${dispNbDate} ${timeText}).`,
                    de: `Buchung #${nb.ticketNumber} - ${nb.clientName} bei ${nb.barberName} (${dispNbDate} ${timeText}).`,
                    hi: `बुकिंग #${nb.ticketNumber} - ${nb.clientName} (${nb.barberName}, ${dispNbDate} ${timeText})।`,
                  }),
              type: 'info',
              tag: `sb-admin-booking-${nb.id}`,
              data: { ticketNumber: nb.ticketNumber, url: '/admin' },
            }
          );
        });
      }
    }

    if (newlyUploadedCih.length > 0) {
      newlyUploadedCih.forEach((b) => {
        prevCihMap[b.id] = b.cihReceiptUploadedAt || b.cihReceiptName || '1';
      });

      if (notificationsEnabledRef.current) {
        const curLang = langRef.current;
        newlyUploadedCih.filter(matchesCurrentStaffScope).forEach((b) => {
          sendDualAlert(
            pickLang(curLang, {
              ar: `🧾 إيصال تحويل CIH جديد (${b.ticketNumber})`,
              fr: `🧾 Nouveau reçu de virement CIH (${b.ticketNumber})`,
              amz: `🧾 ⵜⴰⵡⵔⵉⵇⵜ ⵜⴰⵎⴰⵢⵏⵓⵜ CIH (${b.ticketNumber})`,
              en: `🧾 New CIH Bank Receipt (${b.ticketNumber})`,
              es: `🧾 Nuevo recibo CIH (${b.ticketNumber})`,
              zh: `🧾 新的 CIH 银行回执 (${b.ticketNumber})`,
              pt: `🧾 Novo recibo bancário CIH (${b.ticketNumber})`,
              de: `🧾 Neuer CIH-Bankbeleg (${b.ticketNumber})`,
              hi: `🧾 नई CIH बैंक रसीद (${b.ticketNumber})`,
            }),
            {
              body: pickLang(curLang, {
                ar: `قام الزبون ${b.clientName} بإرفاق إيصال التحويل البنكي CIH لموعد ${formatDateDMY(b.date)} (${formatTimeHM(b.timeSlot)}).`,
                fr: `${b.clientName} a joint un reçu de virement CIH pour le ${formatDateDMY(b.date)} (${formatTimeHM(b.timeSlot)}).`,
                amz: `${b.clientName} ⵉⵔⵏⴰ ⵜⴰⵡⵔⵉⵇⵜ CIH ⵉ ⵡⴰⵙⵙ ${formatDateDMY(b.date)} (${formatTimeHM(b.timeSlot)}).`,
                en: `${b.clientName} attached a CIH bank transfer receipt for ${formatDateDMY(b.date)} (${formatTimeHM(b.timeSlot)}).`,
                es: `${b.clientName} adjuntó un recibo bancario CIH para el ${formatDateDMY(b.date)} (${formatTimeHM(b.timeSlot)}).`,
                zh: `${b.clientName} 已为 ${formatDateDMY(b.date)} (${formatTimeHM(b.timeSlot)}) 附上 CIH 转账回执。`,
                pt: `${b.clientName} anexou um comprovativo CIH para ${formatDateDMY(b.date)} (${formatTimeHM(b.timeSlot)}).`,
                de: `${b.clientName} hat einen CIH-Überweisungsbeleg für ${formatDateDMY(b.date)} (${formatTimeHM(b.timeSlot)}) angehängt.`,
                hi: `${b.clientName} ने ${formatDateDMY(b.date)} (${formatTimeHM(b.timeSlot)}) के लिए CIH बैंक रसीद संलग्न की है।`,
              }),
              type: 'success',
              tag: `sb-admin-cih-${b.id}`,
              data: { ticketNumber: b.ticketNumber, url: '/admin' },
            }
          );
        });
      }
    }
  };

  // Real-time Firestore synchronization via onSnapshot whenever staff session is active
  useEffect(() => {
    if (!session) {
      hasLoadedInitialSnapshotRef.current = false;
      knownBookingIdsRef.current = new Set();
      knownCihReceiptMapRef.current = {};
      hasLoadedWaitlistRef.current = false;
      knownWaitlistIdsRef.current = new Set();
      hasLoadedReviewsRef.current = false;
      knownReviewIdsRef.current = new Set();
      setUnseenReviewsCount(0);
      return;
    }

    // Silently keep push subscription synced if permission was already granted by staff
    if (
      session.role !== 'caisse' &&
      typeof window !== 'undefined' &&
      'Notification' in window &&
      Notification.permission === 'granted'
    ) {
      void registerStaffPushSubscription({
        role: session.role,
        barberId: session.barberId,
        staffName: session.name,
      });
    }

    const unsubscribe = subscribeToBookings(
      (liveBookings) => {
        handleSnapshotBookings(liveBookings);
      },
      (error) => {
        console.error('AdminDashboard Firestore stream error:', error);
      }
    );

    return () => {
      unsubscribe();
    };
  }, [session]);

  // Real-time Staff Waitlist Alert Listener (Master Admin + Assigned Barber)
  useEffect(() => {
    if (!session) return;
    if (!hasLoadedWaitlistRef.current) {
      hasLoadedWaitlistRef.current = true;
      knownWaitlistIdsRef.current = new Set(waitlistEntries.map((w) => w.id));
      return;
    }

    const prevKnown = knownWaitlistIdsRef.current;
    const newEntries = waitlistEntries.filter(
      (w) => !prevKnown.has(w.id) && w.status === 'waiting'
    );
    waitlistEntries.forEach((w) => prevKnown.add(w.id));

    if (newEntries.length > 0 && notificationsEnabledRef.current) {
      const curLang = langRef.current;
      newEntries
        .filter(
          (w) =>
            session.role === 'master' ||
            session.role === 'caisse' ||
            w.barberId === session.barberId
        )
        .forEach((w) => {
          sendDualAlert(
            pickLang(curLang, {
              ar: '📋 زبون جديد في قائمة الانتظار!',
              fr: '📋 Nouveau client en liste d’attente !',
              amz: '📋 ⴰⵎⵣⴷⴰⵖ ⴰⵎⴰⵢⵏⵓ ⴳ ⵜⵍⴳⴰⵎⵜ ⵏ ⵓⵔⴰⵊⵓ !',
              en: '📋 New Client on the Waitlist!',
              es: '📋 ¡Nuevo cliente en lista de espera!',
              zh: '📋 候补名单中有新客户！',
              pt: '📋 Novo cliente na lista de espera!',
              de: '📋 Neuer Kunde auf der Warteliste!',
              hi: '📋 प्रतीक्षा सूची में नया ग्राहक!',
            }),
            {
              body: `${w.clientName} (${w.barberName} • ${formatDateDMY(w.date)} ${w.preferredTime ? formatTimeHM(w.preferredTime) : ''})`,
              type: 'info',
              tag: `sb-admin-wl-${w.id}`,
              data: { url: '/admin' },
            }
          );
        });
    }
  }, [waitlistEntries, session]);

  // Real-time Master Admin New Review / Comment Alert Listener
  useEffect(() => {
    if (!session || session.role !== 'master' || isReviewsLoading) return;
    if (!hasLoadedReviewsRef.current) {
      hasLoadedReviewsRef.current = true;
      knownReviewIdsRef.current = new Set(firestoreReviews.map((r) => r.id));
      return;
    }

    const prevKnown = knownReviewIdsRef.current;
    const newReviews = firestoreReviews.filter(
      (r) => !prevKnown.has(r.id) && !r.id.startsWith('seed-rev-')
    );
    firestoreReviews.forEach((r) => prevKnown.add(r.id));

    if (newReviews.length > 0) {
      if (workspaceSection !== 'reviews') {
        setUnseenReviewsCount((prev) => prev + newReviews.length);
      }
      if (notificationsEnabledRef.current) {
        const curLang = langRef.current;
        newReviews.forEach((r) => {
          const authorText =
            r.isAnonymous || r.author === 'بدون اسم'
              ? pickLang(curLang, {
                  ar: 'زبون (بدون اسم)',
                  fr: 'Client (Sans nom)',
                  amz: 'ⴰⵎⵣⴷⴰⵖ (ⵡⴰⵔ ⵉⵙⵎ)',
                  en: 'Client (Anonymous)',
                  es: 'Cliente (Anónimo)',
                  zh: '客户（匿名）',
                  pt: 'Cliente (Anónimo)',
                  de: 'Kunde (Anonym)',
                  hi: 'ग्राहक (गुमनाम)',
                })
              : r.author;
          const commentStr =
            typeof r.comment === 'string'
              ? r.comment
              : r.comment?.ar || r.comment?.fr || '';
          const shortComment =
            commentStr.length > 90 ? `${commentStr.slice(0, 90)}…` : commentStr;
          const barberLabel =
            r.allBarbers || r.barberId === 'all'
              ? pickLang(curLang, {
                  ar: 'جميع الحلاقين',
                  fr: 'Tous les barbiers',
                  amz: 'ⴰⴽⴽⵯ ⵉⵎⴽⵔⴰⴹⵏ',
                  en: 'All Barbers',
                  es: 'Todos los barberos',
                  zh: '所有理发师',
                  pt: 'Todos os barbeiros',
                  de: 'Alle Barbiere',
                  hi: 'सभी नाई',
                })
              : r.barberName || 'Salon Boumlik';

          sendDualAlert(
            pickLang(curLang, {
              ar: `⭐ تقييم وتعليق جديد (${r.rating}/5) • صالون بومليك`,
              fr: `⭐ Nouvel avis client (${r.rating}/5) • Salon Boumlik`,
              amz: `⭐ ⵜⴰⵏⵏⴰⵢⵜ ⵜⴰⵎⴰⵢⵏⵓⵜ (${r.rating}/5) • Salon Boumlik`,
              en: `⭐ New Client Review (${r.rating}/5) • Salon Boumlik`,
              es: `⭐ Nueva reseña (${r.rating}/5) • Salon Boumlik`,
              zh: `⭐ 新客户评价 (${r.rating}/5) • Salon Boumlik`,
              pt: `⭐ Nova avaliação (${r.rating}/5) • Salon Boumlik`,
              de: `⭐ Neue Kundenbewertung (${r.rating}/5) • Salon Boumlik`,
              hi: `⭐ नई ग्राहक समीक्षा (${r.rating}/5) • Salon Boumlik`,
            }),
            {
              body: `${authorText} (${barberLabel}): "${shortComment}"`,
              type: 'info',
              tag: `sb-admin-review-${r.id}`,
              data: { url: '/admin' },
            }
          );
        });
      }
    }
  }, [firestoreReviews, isReviewsLoading, session, workspaceSection]);

  useEffect(() => {
    if (workspaceSection === 'reviews' && unseenReviewsCount > 0) {
      setUnseenReviewsCount(0);
    }
  }, [workspaceSection, unseenReviewsCount]);

  // Handler to open scanner with instant browser native permission request (navigator.mediaDevices.getUserMedia)
  const handleOpenScanner = async () => {
    setScannerCameraError(null);
    setIsScannerOpen(true);

    if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: cameraFacingMode },
        });
        // Immediately stop temporary test tracks after obtaining permission
        stream.getTracks().forEach((track) => track.stop());
      } catch (err: any) {
        console.warn('Initial camera permission request warning:', err);
      }
    }
  };

  // Switch between Rear (environment) and Front (user) camera
  const handleToggleCamera = () => {
    setCameraFacingMode((prev) => (prev === 'environment' ? 'user' : 'environment'));
  };

  // Unified QR Scan Result Handler (Booking Check-In QR, Client Profile QR, or Ticket QR)
  const handleDecodedQrResult = async (rawDecodedText: string) => {
    const parsed = parseScannedQrResult(rawDecodedText);
    const lookup = parsed.query || rawDecodedText.trim();
    if (!lookup) return;

    setSearchQuery(lookup);
    setScannedLookupQuery(lookup);

    // 1. Unique Check-In QR Scan for Arrival Registration
    if (
      parsed.kind === 'checkin' ||
      (scannerActionMode === 'checkin' && parsed.kind === 'ticket')
    ) {
      setScannedTicketNotice(
        pickLang(lang, {
          ar: `تم مسح رمز الوصول Check-In للتذكرة: ${lookup}`,
          fr: `QR Check-In scanné pour le ticket : ${lookup}`,
          amz: `ⵉⵜⵜⵓⵙⴽⴰⵏⴰ QR ⵏ ⵡⴰⴽⵛⵓⵎ : ${lookup}`,
          en: `Check-In QR scanned for ticket: ${lookup}`,
          es: `QR de llegada escaneado para el ticket: ${lookup}`,
          zh: `已扫描票号 ${lookup} 的签到二维码`,
          pt: `QR Check-In lido para o bilhete: ${lookup}`,
          de: `Check-in-QR für Ticket gescannt: ${lookup}`,
          hi: `टिकट ${lookup} का चेक-इन QR स्कैन हो गया`,
        })
      );
      try {
        const cleanTarget = lookup.replace(/[^a-zA-Z0-9-]/g, '').toLowerCase();
        const parsedPhoneDigits = (parsed.checkInToken || lookup).replace(/\D/g, '').slice(-9);
        let matched =
          bookings.find((b) => {
            const bPhoneDigits = String(b.clientPhone || '').replace(/\D/g, '').slice(-9);
            return (
              b.ticketNumber.replace(/[^a-zA-Z0-9-]/g, '').toLowerCase() === cleanTarget ||
              (parsed.checkInToken && b.checkInToken === parsed.checkInToken) ||
              (parsedPhoneDigits.length >= 8 && bPhoneDigits === parsedPhoneDigits)
            );
          }) || null;
        if (!matched) {
          matched = (await getBookingByTicket(lookup)) || null;
        }

        if (matched) {
          const updated = await checkInBookingByQr(matched.id);
          const resolvedBooking = updated || matched;
          const bPhoneDigits = String(resolvedBooking.clientPhone || '').replace(/\D/g, '').slice(-9);
          const tokenMatched =
            !parsed.checkInToken ||
            !resolvedBooking.checkInToken ||
            parsed.checkInToken === resolvedBooking.checkInToken ||
            (parsedPhoneDigits.length >= 8 && bPhoneDigits === parsedPhoneDigits);
          setCheckInConfirmModal({ booking: resolvedBooking, tokenMatched });
          playNotificationSound();
          sendDualAlert(
            pickLang(lang, {
              ar: `✓ تم تسجيل وصول ${resolvedBooking.clientName}`,
              fr: `✓ Arrivée enregistrée : ${resolvedBooking.clientName}`,
              amz: `✓ ⵉⵜⵜⵓⵣⵎⵎⴻⵎ ⵓⵙⵉⴹ ⵏ ${resolvedBooking.clientName}`,
              en: `✓ Checked in ${resolvedBooking.clientName}`,
              es: `✓ Llegada registrada: ${resolvedBooking.clientName}`,
              zh: `✓ 已登记 ${resolvedBooking.clientName} 到店`,
              pt: `✓ Chegada registada: ${resolvedBooking.clientName}`,
              de: `✓ Eingecheckt: ${resolvedBooking.clientName}`,
              hi: `✓ ${resolvedBooking.clientName} का चेक-इन दर्ज`,
            }),
            {
              body: `${resolvedBooking.ticketNumber} • ${resolvedBooking.barberName}`,
              type: 'success',
              skipSound: true,
            }
          );
          return;
        }
      } catch (err) {
        console.error('QR Check-in lookup failed:', err);
      }
    }

    setScannedTicketNotice(
      parsed.kind === 'client'
        ? pickLang(lang, {
            ar: `تم مسح رمز ملف الزبون: ${lookup}`,
            fr: `Profil client scanné : ${lookup}`,
            amz: `ⵉⵜⵜⵓⵙⴽⴰⵏⴰ ⵓⵙⴷⴰⵡ ⵏ ⵓⵎⵣⴷⴰⵖ : ${lookup}`,
            en: `Client profile QR scanned: ${lookup}`,
            es: `QR de perfil de cliente escaneado: ${lookup}`,
            zh: `已扫描客户档案二维码：${lookup}`,
            pt: `QR do perfil do cliente lido: ${lookup}`,
            de: `Kundenprofil-QR gescannt: ${lookup}`,
            hi: `ग्राहक प्रोफ़ाइल QR स्कैन किया गया: ${lookup}`,
          })
        : pickLang(lang, {
            ar: `تم مسح التذكرة / الرمز: ${lookup}`,
            fr: `Ticket / Code scanné : ${lookup}`,
            amz: `ⵉⵜⵜⵓⵙⴽⴰⵏⴰ ⵓⵏⵜⵜⵉⴽⵉ : ${lookup}`,
            en: `Ticket / Code scanned: ${lookup}`,
            es: `Ticket / Código escaneado: ${lookup}`,
            zh: `已扫描票号 / 代码：${lookup}`,
            pt: `Bilhete / Código lido: ${lookup}`,
            de: `Ticket / Code gescannt: ${lookup}`,
            hi: `टिकट / कोड स्कैन किया गया: ${lookup}`,
          })
    );

    const shouldOpenTracking =
      Boolean(onOpenClientTracking) &&
      (parsed.kind === 'client' || scannerActionMode === 'tracking');

    if (shouldOpenTracking && onOpenClientTracking) {
      onOpenClientTracking(lookup);
      sendDualAlert(
        pickLang(lang, {
          ar: 'تم فتح نافذة تتبع الزبون ✓',
          fr: 'Suivi client ouvert ✓',
          amz: 'ⵉⵏⵏⵓⵔⵣⵎ ⵓⴹⴼⴰⵕ ⵏ ⵓⵎⵣⴷⴰⵖ ✓',
          en: 'Client Tracking Opened ✓',
          es: 'Seguimiento de cliente abierto ✓',
          zh: '已打开客户追踪窗口 ✓',
          pt: 'Acompanhamento do cliente aberto ✓',
          de: 'Kundenverfolgung geöffnet ✓',
          hi: 'ग्राहक ट्रैकिंग खोली गई ✓',
        }),
        {
          body: pickLang(lang, {
            ar: `عرض الملف والولاء المباشر لـ: ${lookup}`,
            fr: `Affichage du profil et de la fidélité pour : ${lookup}`,
            amz: `ⴰⵙⴼⵙⵔ ⵏ ⵓⵙⴷⴰⵡ ⴷ ⵜⵉⵖⵓⴷⴰ ⵉ : ${lookup}`,
            en: `Showing live profile & loyalty for: ${lookup}`,
            es: `Mostrando perfil y fidelidad en vivo para: ${lookup}`,
            zh: `显示 ${lookup} 的实时档案与积分`,
            pt: `A mostrar perfil e fidelidade para: ${lookup}`,
            de: `Live-Profil & Treuestatus für: ${lookup}`,
            hi: `${lookup} की लाइव प्रोफ़ाइल और लॉयल्टी दिखाई जा रही है`,
          }),
          type: 'success',
          skipSound: true,
        }
      );
    }
  };

  const handleAdminQrImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setScannerCameraError(null);
    try {
      const decodedText = await scanQrImageFile(file, 'admin-qr-file-temp');
      setIsScannerOpen(false);
      handleDecodedQrResult(decodedText);
    } catch (err) {
      console.error('Admin QR image scan error:', err);
      setScannerCameraError(
        pickLang(lang, {
          ar: 'تعذر قراءة رمز QR من هذه الصورة. تأكد من وضوح الرمز.',
          fr: 'Impossible de lire le QR depuis cette image. Vérifiez la netteté.',
          amz: 'ⵓⵔ ⵉⵣⵎⵉⵔ ⴰⴷ ⵉⵖⵔ QR ⵙⴳ ⵜⵡⵍⴰⴼⵜ ⴰⴷ.',
          en: 'Unable to read QR code from this image. Please check clarity.',
          es: 'No se pudo leer el código QR de esta imagen. Verifica la claridad.',
          zh: '无法从此图片读取二维码，请确认图像清晰。',
          pt: 'Não foi possível ler o código QR desta imagem. Verifique a nitidez.',
          de: 'QR-Code konnte nicht aus diesem Bild gelesen werden. Bitte Schärfe prüfen.',
          hi: 'इस छवि से QR कोड पढ़ा नहीं जा सका। कृपया स्पष्टता जांचें।',
        })
      );
    } finally {
      if (e.target) e.target.value = '';
    }
  };

  // QR Scanner initialization using Html5Qrcode with forced rear/environment camera by default
  useEffect(() => {
    if (!isScannerOpen) return;

    let html5Qr: Html5Qrcode | null = null;
    let isStopped = false;

    const timer = setTimeout(async () => {
      try {
        const container = document.getElementById('qr-reader-container');
        if (!container) return;

        html5Qr = new Html5Qrcode('qr-reader-container');

        const config = {
          fps: 10,
          qrbox: { width: 250, height: 250 },
          aspectRatio: 1.0,
        };

        await html5Qr.start(
          { facingMode: cameraFacingMode },
          config,
          (decodedText) => {
            if (isStopped) return;
            isStopped = true;
            if (html5Qr && html5Qr.isScanning) {
              html5Qr.stop().then(() => html5Qr?.clear()).catch(console.error);
            }
            setIsScannerOpen(false);
            handleDecodedQrResult(decodedText);
          },
          () => {
            // scanning frame noise, ignore
          }
        );
      } catch (err: any) {
        console.error('Html5Qrcode scanner failed to start:', err);
        const errStr = String(err?.message || err?.name || '').toLowerCase();
        const isPermissionDenied =
          err?.name === 'NotAllowedError' ||
          err?.name === 'PermissionDeniedError' ||
          errStr.includes('notallowed') ||
          errStr.includes('permission denied') ||
          errStr.includes('denied');

        setScannerCameraError(
          isPermissionDenied
            ? pickLang(lang, {
                ar: 'تم رفض إذن الكاميرا من المتصفح (NotAllowedError). يرجى الضغط على أيقونة القفل أو الكاميرا في شريط العنوان (URL bar) بالسماح للوصف بالوصول للكاميرا، أو استخدام خيار "رفع صورة QR من الجهاز" أدناه.',
                fr: 'Permission de caméra refusée (NotAllowedError). Veuillez autoriser l’accès à la caméra dans la barre d’adresse ou utiliser l’option d’importation d’image ci-dessous.',
                amz: 'ⵜⵓⴷⵔⴰ ⵜⵎⴰⵣⵉⵔⵜ ⵏ ⵜⴽⴰⵎⵉⵕⴰ. ⵙⵙⵔⵅ ⴰⴽⵛⵛⵓⵎ ⵖⵔ ⵜⴽⴰⵎⵉⵕⴰ ⴳ ⵓⴼⵓⵍⵍⵓⵙ ⵏ ⵜⵓⵙⵏⴰ.',
                en: 'Camera permission denied (NotAllowedError). Please allow camera access in your browser address bar icon or use the "Upload QR Image" option below.',
                es: 'Permiso de cámara denegado. Por favor permite el acceso en la barra de direcciones o usa "Subir imagen QR".',
                zh: '相机权限被拒绝。请在浏览器地址栏中允许相机访问或使用下方的“上传二维码图片”功能。',
                pt: 'Permissão de câmara negada. Permita o acesso na barra de endereços do navegador.',
                de: 'Kameraberechtigung verweigert. Bitte erlauben Sie den Kamerazugriff in der Adressleiste.',
                hi: 'कैमरा अनुमति अस्वीकार कर दी गई। कृपया ब्राउज़र पता बार में कैमरा एक्सेस की अनुमति दें।',
              })
            : err?.message ||
              pickLang(lang, {
                ar: 'تعذر الوصول إلى الكاميرا. يرجى التحقق من أذونات المتصفح أو رفع صورة QR بدلاً من ذلك.',
                fr: 'Impossible d’accéder à la caméra. Vérifiez les autorisations du navigateur.',
                amz: 'ⵓⵔ ⵉⵣⵎⵉⵔ ⴰⴷ ⵉⵍⴽⵎ ⵜⴰⴽⴰⵎⵉⵕⴰ.',
                en: 'Unable to access camera. Please check your browser permissions or upload a QR image.',
                es: 'No se puede acceder a la cámara. Verifica los permisos del navegador.',
                zh: '无法访问相机，请检查浏览器权限。',
                pt: 'Não foi possível aceder à câmara.',
                de: 'Kamerazugriff fehlgeschlagen.',
                hi: 'कैमरे तक पहुंच नहीं हो सकी।',
              })
        );
      }
    }, 250);

    return () => {
      isStopped = true;
      clearTimeout(timer);
      if (html5Qr && html5Qr.isScanning) {
        html5Qr.stop().then(() => html5Qr?.clear()).catch(console.error);
      }
    };
  }, [isScannerOpen, cameraFacingMode, scannerActionMode]);

  const adminEscapeHandlerRef = useRef<(e: KeyboardEvent) => void>(() => {});
  adminEscapeHandlerRef.current = (e: KeyboardEvent) => {
    if (!isOpen) return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;

    const isEditableNode = (node: EventTarget | null): boolean => {
      const el = node instanceof HTMLElement ? node : null;
      if (!el) return false;
      const tag = el.tagName;
      return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable;
    };

    const lowerKey = (e.key || '').toLowerCase();
    if ((lowerKey === 'b' || e.code === 'KeyB') && session && !isEditableNode(e.target) && !isEditableNode(document.activeElement)) {
      e.preventDefault();
      e.stopPropagation();
      setIsCihBankModalOpen((prev) => !prev);
      return;
    }

    // Quick 0 / 1-4 barber filter shortcuts in Bookings view (Slot 1 = حسن ايت بومليك)
    if (e.key !== 'Escape' && e.key !== 'Esc') {
      if (
        !e.repeat &&
        session &&
        (session.role === 'master' || session.role === 'caisse') &&
        workspaceSection === 'bookings' &&
        !isCihBankModalOpen &&
        !archiveCreditAmountPrompt &&
        !isEditableNode(e.target) &&
        !isEditableNode(document.activeElement) &&
        document.querySelectorAll('body > .sb-modal-backdrop').length === 0
      ) {
        const keyMap: Record<string, number> = {
          '0': 0,
          Digit0: 0,
          Numpad0: 0,
          '1': 1,
          Digit1: 1,
          Numpad1: 1,
          '2': 2,
          Digit2: 2,
          Numpad2: 2,
          '3': 3,
          Digit3: 3,
          Numpad3: 3,
          '4': 4,
          Digit4: 4,
          Numpad4: 4,
        };
        const slot = keyMap[e.key] ?? keyMap[e.code];
        if (slot !== undefined) {
          if (slot === 0) {
            e.preventDefault();
            setMasterBarberFilter('all');
            return;
          }
          const targetBarber = orderedAdminBarbers[slot - 1];
          if (targetBarber) {
            e.preventDefault();
            setMasterBarberFilter(targetBarber.id);
            return;
          }
        }
      }
      return;
    }

    if (e.defaultPrevented) return;
    if (e.repeat) {
      e.preventDefault();
      return;
    }

    if (archiveCreditAmountPrompt) {
      e.preventDefault();
      if (!archiveCreditBusyId) setArchiveCreditAmountPrompt(null);
      return;
    }
    if (isCihBankModalOpen) {
      e.preventDefault();
      e.stopPropagation();
      setIsCihBankModalOpen(false);
      return;
    }

    // Close AdminDashboard secondary modals in strict top-down priority order
    if (deleteTargetBooking && session?.role === 'master') {
      e.preventDefault();
      if (!deleteBookingBusy) setDeleteTargetBooking(null);
      return;
    }
    if (rejectTargetBookingId) {
      e.preventDefault();
      if (!rejectBookingBusy) setRejectTargetBookingId(null);
      return;
    }
    if (qrTargetClient) {
      e.preventDefault();
      setQrTargetClient(null);
      return;
    }
    if (isQrGeneratorOpen) {
      e.preventDefault();
      setIsQrGeneratorOpen(false);
      return;
    }
    if (
      isWalkInModalOpen &&
      (session?.role === 'master' || session?.role === 'barber' || session?.role === 'caisse')
    ) {
      e.preventDefault();
      setIsWalkInModalOpen(false);
      return;
    }
    if (bookingKpiModal) {
      e.preventDefault();
      setBookingKpiModal(null);
      return;
    }
    if (caissePromptBooking) {
      e.preventDefault();
      if (!caissePromptBusy) setCaissePromptBooking(null);
      return;
    }
    if (advancePromptBooking) {
      e.preventDefault();
      if (!advancePromptBusy) setAdvancePromptBooking(null);
      return;
    }
    if (checkInConfirmModal) {
      e.preventDefault();
      setCheckInConfirmModal(null);
      return;
    }
    if (previewReceipt) {
      e.preventDefault();
      setPreviewReceipt(null);
      return;
    }
    if (reschedulingBooking) {
      e.preventDefault();
      setReschedulingBooking(null);
      return;
    }
    if (noShowTargetBooking) {
      e.preventDefault();
      if (!noShowBusy) setNoShowTargetBooking(null);
      return;
    }
    if (barberUpdateNoticeOpen) {
      e.preventDefault();
      setBarberUpdateNoticeOpen(false);
      return;
    }
    if (firstTimeBiometricSetupBarberId) {
      e.preventDefault();
      if (!firstTimeBiometricSetupBusy) {
        closeFirstTimeBiometricSetup();
      }
      return;
    }
    if (isBarberSecurityModalOpen) {
      e.preventDefault();
      setIsBarberSecurityModalOpen(false);
      return;
    }
    if (isScannerOpen) {
      e.preventDefault();
      setIsScannerOpen(false);
      return;
    }

    // If any child panel modal backdrop is still mounted above /admin, let it handle Escape
    if (document.querySelectorAll('body > .sb-modal-backdrop').length > 0) return;

    // Blur focused inputs cleanly without leaving the dedicated /admin page
    if (isEditableNode(e.target) || isEditableNode(document.activeElement)) {
      e.preventDefault();
      if (document.activeElement instanceof HTMLElement) {
        document.activeElement.blur();
      }
      return;
    }
  };

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      adminEscapeHandlerRef.current(e);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    detectWebAuthnSupport().then((info) => {
      if (active) setWebAuthnSupport(info);
    });
    return () => {
      active = false;
    };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen || !session || (session.role !== 'barber' && session.role !== 'master')) {
      if (!session) {
        evaluatedEntrySessionRef.current = '';
      }
      return;
    }
    const effectiveBarberKey =
      session.memberId || (session.role === 'master' ? 'hassan' : session.barberId);
    if (!effectiveBarberKey) return;
    if (evaluatedEntrySessionRef.current === effectiveBarberKey) return;
    evaluatedEntrySessionRef.current = effectiveBarberKey;

    if (shouldShowBarberFirstTimeBiometricSetup(effectiveBarberKey)) {
      setFirstTimeBiometricSetupError('');
      setFirstTimeBiometricSetupBarberId(effectiveBarberKey);
      return;
    }

    if (!hasSeenBarberUpdate(effectiveBarberKey, BARBER_LATEST_UPDATE_NOTICE.id)) {
      markBarberUpdateSeen(effectiveBarberKey, BARBER_LATEST_UPDATE_NOTICE.id);
      setBarberUpdateNoticeOpen(true);
    }
  }, [isOpen, session]);

  if (!isOpen) return null;

  const closeFirstTimeBiometricSetup = () => {
    const id = firstTimeBiometricSetupBarberId;
    if (id) {
      dismissBarberBiometricSetup(id);
    }
    setFirstTimeBiometricSetupBarberId(null);
    setFirstTimeBiometricSetupError('');
    if (id && !hasSeenBarberUpdate(id, BARBER_LATEST_UPDATE_NOTICE.id)) {
      markBarberUpdateSeen(id, BARBER_LATEST_UPDATE_NOTICE.id);
      setBarberUpdateNoticeOpen(true);
    }
  };

  const completeStaffLogin = (
    matched: ReturnType<typeof authenticateStaffPin>
  ): boolean => {
    const newSession: StaffSession | null = matched
      ? {
          barberId:
            matched.role === 'master' || matched.role === 'caisse'
              ? 'all'
              : matched.barberId || matched.memberId,
          name: matched.name,
          role: matched.role,
          title:
            matched.role === 'master'
              ? 'Master Admin / المؤسس وخبير الحلاقة'
              : matched.role === 'caisse'
                ? 'لاكيس / Caisse Salon'
                : 'Barbier / حلاق',
          memberId: matched.memberId,
        }
      : null;

    if (!newSession) return false;

    // Persist session for 7 days (7 * 24 * 60 * 60 * 1000 ms)
    const stored: StoredAdminSession = {
      session: newSession,
      expiresAt: Date.now() + 7 * 24 * 60 * 60 * 1000,
    };
    safeStorageSet(ADMIN_SESSION_STORAGE_KEY, JSON.stringify(stored), 'local');

    setSession(newSession);
    setWorkspaceSection(
      newSession.role === 'barber' || newSession.role === 'caisse'
        ? 'caisse'
        : 'hub'
    );
    setPinError(false);
    setPinInput('');
    setPinThrottle({ failedCount: 0, lockedUntilMs: 0 });
    setPinLockSecondsLeft(0);
    safeStorageRemove(ADMIN_PIN_THROTTLE_KEY, 'session');
    setBiometricLoginError('');

    // Silently register push subscription ONLY if staff already granted permission
    if (
      newSession.role !== 'caisse' &&
      typeof window !== 'undefined' &&
      'Notification' in window &&
      Notification.permission === 'granted'
    ) {
      void registerStaffPushSubscription({
        role: newSession.role,
        barberId: newSession.barberId,
        staffName: newSession.name,
      });
    }
    return true;
  };

  // RBAC Authentication via Firestore-backed dynamic roster + PIN brute-force cooldown
  const handlePinSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (pinThrottle.lockedUntilMs > Date.now()) {
      setPinError(true);
      return;
    }

    const matched = authenticateStaffPin(pinInput, barberRoster);
    if (completeStaffLogin(matched)) return;

    // Invalid PIN — increment session failure counter and enforce 30s lock at 5 failures
    const nextCount = (pinThrottle.failedCount || 0) + 1;
    if (nextCount >= MAX_PIN_ATTEMPTS_BEFORE_LOCK) {
      const nextThrottle: PinThrottleState = {
        failedCount: 0,
        lockedUntilMs: Date.now() + PIN_LOCK_DURATION_MS,
      };
      setPinThrottle(nextThrottle);
      setPinLockSecondsLeft(Math.ceil(PIN_LOCK_DURATION_MS / 1000));
      safeStorageSet(ADMIN_PIN_THROTTLE_KEY, JSON.stringify(nextThrottle), 'session');
    } else {
      const nextThrottle: PinThrottleState = {
        failedCount: nextCount,
        lockedUntilMs: 0,
      };
      setPinThrottle(nextThrottle);
      safeStorageSet(ADMIN_PIN_THROTTLE_KEY, JSON.stringify(nextThrottle), 'session');
    }
    setPinError(true);
    setPinInput('');
  };

  const handleBiometricBarberSignIn = async (memberId: string) => {
    const targetMember = barberRoster.find(
      (m) =>
        m.id === memberId &&
        m.status !== 'archived' &&
        (m.role === 'barber' || m.role === 'master')
    );
    const rec = barberBiometricsMap[memberId];
    if (!targetMember || !rec?.credentialIdB64) {
      setBiometricLoginError(
        pickLang(lang, {
          ar: 'الحساب أو البصمة غير متوفرة حالياً، يرجى الدخول برمز PIN.',
          fr: 'Empreinte/Visage indisponible, connectez-vous avec votre code PIN.',
          amz: 'ⴰⴽⵛⵓⵎ ⵙ PIN ⵉⵙⵡⵓⵔⵉ.',
          en: 'Biometric passkey unavailable, please sign in with your PIN.',
          es: 'Biometría no disponible, entra con tu PIN.',
          zh: '生物识别密钥不可用，请使用 PIN 码登录。',
          pt: 'Biometria indisponível, entre com o seu código PIN.',
          de: 'Biometrie nicht verfügbar, bitte mit PIN anmelden.',
          hi: 'बायोमेट्रिक उपलब्ध नहीं है, कृपया PIN से लॉग इन करें।',
        })
      );
      return;
    }

    setBiometricLoginError('');
    setBiometricLoginBusyId(memberId);
    try {
      const res = await verifyBarberBiometricCredential(rec);
      if (!res.ok) {
        if (res.errorCode === 'unsupported' || res.errorCode === 'blocked_iframe') {
          setBiometricLoginError(
            pickLang(lang, {
              ar: 'هذا المتصفح لا يدعم التحقق بالبصمة/الوجه — أدخل رمز PIN للدخول الفوري.',
              fr: 'Navigateur non compatible biométrie — saisissez votre PIN pour entrer.',
              amz: 'ⵉⵎⵙⵙⵉⴳⴳⵣ ⴰⴷ ⵓⵔ ⵉⵜⵜⴰⵡⵙ ⵜⴰⴱⴰⵚⵎⵜ — ⵙⴽⵛⵎ PIN.',
              en: 'This browser does not support biometric prompt — enter your PIN to unlock instantly.',
              es: 'Este navegador no soporta biometría — escribe tu PIN para entrar al instante.',
              zh: '当前浏览器不支持生物识别，请输入 PIN 码立即解锁。',
              pt: 'Este navegador não suporta biometria — insira o seu PIN.',
              de: 'Dieser Browser unterstützt keine Biometrie — PIN zum Entsperren eingeben.',
              hi: 'यह ब्राउज़र बायोमेट्रिक का समर्थन नहीं करता — तुरंत खोलने के लिए PIN दर्ज करें।',
            })
          );
        } else if (res.errorCode === 'cancelled') {
          setBiometricLoginError(
            pickLang(lang, {
              ar: 'تم إلغاء التحقق. يمكنك إعادة المحاولة أو كتابة رمز PIN.',
              fr: 'Vérification annulée. Réessayez ou tapez votre PIN.',
              amz: 'ⵉⵜⵜⵓⵙⵔⵓⵙ ⵓⵙⵏⵜⵎ.',
              en: 'Verification cancelled. Try again or enter PIN.',
              es: 'Verificación cancelada. Reintenta o ingresa PIN.',
              zh: '验证已取消，请重试或输入 PIN 码。',
              pt: 'Verificação cancelada. Tente novamente ou insira o PIN.',
              de: 'Überprüfung abgebrochen. Erneut versuchen oder PIN eingeben.',
              hi: 'सत्यापन रद्द किया गया। पुनः प्रयास करें या PIN दर्ज करें।',
            })
          );
        } else {
          setBiometricLoginError(
            pickLang(lang, {
              ar: 'تعذر التحقق بالبصمة أو الوجه. استعمل رمز PIN للدخول.',
              fr: 'Échec de vérification biométrique. Utilisez le code PIN.',
              amz: 'ⴰⵙⵏⵜⵎ ⵓⵔ ⵉⵎⵓⵔⵙ. ⵙⵎⵔⵙ PIN.',
              en: 'Biometric verification failed. Please enter your PIN.',
              es: 'Falló la verificación biométrica. Usa tu PIN.',
              zh: '生物识别验证失败，请使用 PIN 码登录。',
              pt: 'Falha na verificação biométrica. Use o código PIN.',
              de: 'Biometrische Überprüfung fehlgeschlagen. Bitte PIN eingeben.',
              hi: 'बायोमेट्रिक सत्यापन विफल रहा। कृपया PIN दर्ज करें।',
            })
          );
        }
        return;
      }

      completeStaffLogin({
        role: targetMember.role,
        name:
          targetMember.role === 'master'
            ? `${targetMember.nameFr} (Master Admin)`
            : `${targetMember.nameFr} (${targetMember.nameAr})`,
        barberId: targetMember.id,
        barberName: targetMember.nameFr,
        memberId: targetMember.id,
      });
    } finally {
      setBiometricLoginBusyId(null);
    }
  };

  const handleLogout = () => {
    safeStorageRemove(ADMIN_SESSION_STORAGE_KEY, 'local');
    evaluatedEntrySessionRef.current = '';
    masterEntryRequestsPromptedRef.current = false;
    setSession(null);
    setPinInput('');
    setPinError(false);
    setBiometricLoginError('');
    setIsBarberSecurityModalOpen(false);
    setFirstTimeBiometricSetupBarberId(null);
    setBarberUpdateNoticeOpen(false);
    setIsMasterEntryRequestsOpen(false);
  };

  const handleMasterApproveEntryRequest = async (req: CaisseEntryChangeRequest) => {
    setMasterEntryRequestBusyId(req.id);
    try {
      await approveCaisseEntryChangeRequest({
        request: req,
        entry: caisseEntries.find((e) => e.id === req.entryId),
        reviewedBy: session?.name || 'Hassan ait boumlik',
        rosterMembers: barberRoster,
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
    } catch (err) {
      console.error('Failed to approve entry request in master dashboard:', err);
      showToast('تعذر تنفيذ الموافقة', '', 'warning');
    } finally {
      setMasterEntryRequestBusyId(null);
    }
  };

  const handleMasterRejectEntryRequest = async (req: CaisseEntryChangeRequest) => {
    setMasterEntryRequestBusyId(req.id);
    try {
      await rejectCaisseEntryChangeRequest({
        requestId: req.id,
        reviewedBy: session?.name || 'Hassan ait boumlik',
      });
      showToast('تم رفض الطلب', '', 'info');
    } catch (err) {
      console.error('Failed to reject entry request in master dashboard:', err);
      showToast('تعذر رفض الطلب', '', 'warning');
    } finally {
      setMasterEntryRequestBusyId(null);
    }
  };

  // Toggle Notifications with explicit user-gesture PushManager subscription & chime
  const handleToggleNotifications = async () => {
    if (!notificationsEnabled) {
      const subResult =
        session && session.role !== 'caisse'
          ? await registerStaffPushSubscription({
              role: session.role,
              barberId: session.barberId,
              staffName: session.name,
            })
          : { granted: false, subscribed: false };

      setNotificationsEnabled(true);
      safeStorageSet(ADMIN_NOTIFS_ENABLED_KEY, 'true', 'local');

      playNotificationSound();
      showToast(
        subResult.subscribed
          ? pickLang(lang, {
              ar: 'تم تفعيل الإشعارات الفورية والخلفية ✓',
              fr: 'Notifications push activées ✓',
              amz: 'ⵜⵓⵏⵏⵓⵏⵉⵏ ⵉⵜⵜⵓⵙⵎⵔⵏ ✓',
              en: 'Push notifications enabled ✓',
              es: 'Notificaciones push activadas ✓',
              zh: '推送通知已启用 ✓',
              pt: 'Notificações push ativadas ✓',
              de: 'Push-Benachrichtigungen aktiviert ✓',
              hi: 'पुश सूचनाएं सक्षम की गईं ✓',
            })
          : pickLang(lang, {
              ar: 'تم تفعيل التنبيهات الصوتية بنجاح ✓',
              fr: 'Alertes sonores activées ✓',
              amz: 'ⵉⵙⵙⵎⵔ ⵓⵙⵖⵔⵜ ⴰⵎⵙⵍⵉ ✓',
              en: 'Sound alerts enabled ✓',
              es: 'Alertas de sonido activadas ✓',
              zh: '声音提醒已启用 ✓',
              pt: 'Alertas sonoros ativados ✓',
              de: 'Tonalarme aktiviert ✓',
              hi: 'ध्वनि अलर्ट सक्षम किए गए ✓',
            }),
        subResult.subscribed
          ? pickLang(lang, {
              ar: 'ستصلك إشعارات الحجوزات الجديدة، إيصالات CIH، وقائمة الانتظار حتى عند إغلاق المتصفح.',
              fr: 'Vous recevrez les alertes de réservations, reçus CIH et file d’attente même navigateur fermé.',
              amz: 'ⴰⴷ ⵜⴰⵎⵥⵜ ⵜⵓⵏⵏⵓⵏⵉⵏ ⵏ ⵉⵙⵉⵀⴰⵔⵏ ⵉⵎⴰⵢⵏⵓⵜⵏ ⴷ CIH.',
              en: 'You will receive alerts for new bookings, CIH receipts, and waitlist updates even in background.',
              es: 'Recibirás alertas de nuevas reservas, recibos CIH y lista de espera en segundo plano.',
              zh: '即使关闭浏览器，您也会收到新预约、CIH 回执和候补更新通知。',
              pt: 'Receberá alertas de novas marcações, recibos CIH e lista de espera mesmo em segundo plano.',
              de: 'Sie erhalten Benachrichtigungen zu Buchungen, CIH-Belegen und Warteliste auch im Hintergrund.',
              hi: 'ब्राउज़र बंद होने पर भी आपको नई बुकिंग, CIH रसीद और प्रतीक्षा सूची अलर्ट मिलेंगे।',
            })
          : pickLang(lang, {
              ar: 'ستصلك تنبيهات صوتية داخل لوحة التحكم عند وصول حجوزات جديدة.',
              fr: 'Vous entendrez une alerte sonore dans le tableau de bord à chaque nouvelle réservation.',
              amz: 'ⴰⴷ ⵜⴰⵎⵥⵜ ⵉⵙⵖⵔⵜⵏ ⵉⵎⵙⵍⵉⵢⵏ ⴳ ⵜⴼⵍⵡⵉⵜ.',
              en: 'You will hear sound alerts in the dashboard when new bookings arrive.',
              es: 'Escucharás alertas de sonido en el panel al llegar nuevas reservas.',
              zh: '新预约到达时，控制台将发出声音提示。',
              pt: 'Ouvirá alertas sonoros no painel quando chegarem novas marcações.',
              de: 'Sie hören bei neuen Buchungen einen Signalton im Dashboard.',
              hi: 'नई बुकिंग आने पर डैशबोर्ड में ध्वनि अलर्ट सुनाई देगा।',
            }),
        'success'
      );
    } else {
      setNotificationsEnabled(false);
      safeStorageSet(ADMIN_NOTIFS_ENABLED_KEY, 'false', 'local');
      showToast(
        pickLang(lang, {
          ar: 'تم إيقاف الإشعارات مؤقتاً',
          fr: 'Notifications suspendues',
          amz: 'ⵜⵓⵏⵏⵓⵏⵉⵏ ⵜⵜⵓⵙⴱⴷⴷⵏⵜ',
          en: 'Notifications paused',
          es: 'Notificaciones pausadas',
          zh: '通知已暂停',
          pt: 'Notificações pausadas',
          de: 'Benachrichtigungen pausiert',
          hi: 'सूचनाएं रोकी गईं',
        }),
        pickLang(lang, {
          ar: 'تم كتم التنبيهات التلقائية.',
          fr: 'Alertes automatiques mises en sourdine.',
          amz: 'ⵉⵙⵖⵔⵜⵏ ⵜⵜⵓⵙⴽⵏⴼⵏ.',
          en: 'Automatic alerts muted.',
          es: 'Alertas automáticas silenciadas.',
          zh: '自动提醒已静音。',
          pt: 'Alertas automáticos silenciados.',
          de: 'Automatische Hinweise stummgeschaltet.',
          hi: 'स्वचालित अलर्ट म्यूट किए गए।',
        }),
        'warning'
      );
    }
  };

  const handleConfirm = async (id: string) => {
    try {
      await updateBookingStatus(
        id,
        'confirmed',
        pickLang(lang, {
          ar: `تم التأكيد بواسطة ${session?.name || 'الصالون'}. مكانك محجوز.`,
          fr: `Confirmé par ${session?.name || 'le salon'}. Votre créneau est réservé.`,
          amz: `ⵉⵜⵜⵓⵙⵏⵜⵎ ⵙⵖⵓⵔ ${session?.name || 'ⴰⵙⴰⵍⵓⵏ'}. ⴰⴷⵖⴰⵔ ⵏⵏⴽ ⵉⵜⵜⵓⵃⴹⴰ.`,
          en: `Confirmed by ${session?.name || 'the salon'}. Your slot is reserved.`,
          es: `Confirmado por ${session?.name || 'el salón'}. Tu horario está reservado.`,
          zh: `已由 ${session?.name || '沙龙'} 确认，您的时段已保留。`,
          pt: `Confirmado por ${session?.name || 'o salão'}. O seu horário está reservado.`,
          de: `Bestätigt von ${session?.name || 'dem Salon'}. Ihr Termin ist reserviert.`,
          hi: `${session?.name || 'सैलून'} द्वारा पुष्ट। आपका स्लॉट आरक्षित है।`,
        })
      );
    } catch (err) {
      console.error('Failed to confirm booking:', err);
      sendDualAlert(
        pickLang(lang, {
          ar: 'خطأ في التحديث',
          fr: 'Erreur de mise à jour',
          amz: 'ⵜⴰⵣⴳⴰⵍⵜ ⴳ ⵓⵙⴷⵖⵉ',
          en: 'Update error',
          es: 'Error al actualizar',
          zh: '更新失败',
          pt: 'Erro ao atualizar',
          de: 'Aktualisierungsfehler',
          hi: 'अपडेट त्रुटि',
        }),
        {
          body: pickLang(lang, {
            ar: 'تعذر تحديث حالة الموعد في قاعدة البيانات.',
            fr: 'Impossible de mettre à jour le rendez-vous dans la base.',
            amz: 'ⵓⵔ ⵉⵣⵎⵉⵔ ⴰⴷ ⵉⵙⴷⵖⵉ ⴰⵙⵉⵀⴰⵔ.',
            en: 'Failed to update booking status in database.',
            es: 'No se pudo actualizar el estado de la cita.',
            zh: '无法在数据库中更新预约状态。',
            pt: 'Não foi possível atualizar a marcação na base de dados.',
            de: 'Buchungsstatus konnte nicht aktualisiert werden.',
            hi: 'डेटाबेस में बुकिंग स्थिति अपडेट नहीं हो सकी।',
          }),
          type: 'warning',
        }
      );
    }
  };

  const handleConfirmDeleteBooking = async () => {
    if (!deleteTargetBooking || session?.role !== 'master') return;
    const creditSummary = computeOutstandingCreditsForPhone(
      deleteTargetBooking.clientPhone,
      caisseEntries,
      manualCredits,
      barberRoster
    );
    if (creditSummary.hasCredit && !deleteBookingCreditAck) {
      return;
    }
    setDeleteBookingBusy(true);
    try {
      await deleteBooking(deleteTargetBooking.id);
      showToast(
        pickLang(lang, {
          ar: 'تم حذف الموعد بنجاح (سجلات الكريدي والمجر تبقى محفوظة)',
          fr: 'Rendez-vous supprimé (les crédits et la caisse restent conservés)',
          amz: 'ⵉⵜⵜⵓⴽⴽⵙ ⵓⵙⵉⵀⴰⵔ (ⵉⴽⵔⵉⴷⵉⵢⵏ ⴷ ⵍⴰⴽⵉⵙ ⵇⵇⵉⵎⵏ)',
          en: 'Appointment deleted (credit and Caisse records are preserved)',
          es: 'Cita eliminada (los créditos y la caja se conservan)',
          zh: '预约已删除（赊账与收银记录已保留）',
          pt: 'Marcação eliminada (créditos e caixa preservados)',
          de: 'Termin gelöscht (Kredit- & Kasseneinträge bleiben erhalten)',
          hi: 'बुकिंग हटाई गई (उधार और कैश रिकॉर्ड सुरक्षित हैं)',
        }),
        'success'
      );
      setDeleteTargetBooking(null);
      setDeleteBookingCreditAck(false);
    } catch (err) {
      console.error('Failed to delete booking:', err);
      sendDualAlert(
        pickLang(lang, {
          ar: 'تعذر حذف الموعد',
          fr: 'Impossible de supprimer le RDV',
          amz: 'ⵓⵔ ⵉⵣⵎⵉⵔ ⴰⴷ ⵉⴽⴽⵙ ⴰⵙⵉⵀⴰⵔ',
          en: 'Failed to delete booking',
          es: 'No se pudo eliminar la cita',
          zh: '无法删除预约',
          pt: 'Não foi possível eliminar a marcação',
          de: 'Termin konnte nicht gelöscht werden',
          hi: 'बुकिंग हटाई नहीं जा सकी',
        }),
        {
          body: pickLang(lang, {
            ar: 'حدث خطأ أثناء حذف الموعد من قاعدة البيانات.',
            fr: 'Une erreur est survenue lors de la suppression.',
            amz: 'ⵜⵍⵍⴰ ⵜⴰⵣⴳⴰⵍⵜ ⴳ ⵓⴽⴽⵓⵙ ⵏ ⵓⵙⵉⵀⴰⵔ.',
            en: 'An error occurred while deleting the booking.',
            es: 'Ocurrió un error al eliminar la cita.',
            zh: '删除预约时出错。',
            pt: 'Ocorreu um erro ao eliminar a marcação.',
            de: 'Fehler beim Löschen des Termins.',
            hi: 'डेटाबेस से बुकिंग हटाते समय त्रुटि हुई।',
          }),
          type: 'warning',
        }
      );
    } finally {
      setDeleteBookingBusy(false);
    }
  };

  const handleReject = (id: string) => {
    setRejectReasonInput(
      pickLang(lang, {
        ar: 'الموعد غير متاح، يرجى اختيار توقيت آخر.',
        fr: 'Créneau indisponible, veuillez choisir un autre horaire.',
        amz: 'ⴰⴽⵓⴷ ⴰⴷ ⵓⵔ ⵉⵍⵍⵉ, ⵙⵜⵉ ⴰⴽⵓⴷ ⵢⴰⴹⵏ.',
        en: 'Slot unavailable, please pick another time.',
        es: 'Horario no disponible, elige otro horario.',
        zh: '该时段不可用，请选择其他时间。',
        pt: 'Horário indisponível, escolha outra hora.',
        de: 'Termin nicht verfügbar, bitte andere Zeit wählen.',
        hi: 'यह समय उपलब्ध नहीं है, कृपया कोई अन्य समय चुनें।',
      })
    );
    setRejectTargetBookingId(id);
  };

  const handleConfirmRejectModal = async () => {
    if (!rejectTargetBookingId || rejectBookingBusy) return;
    setRejectBookingBusy(true);
    try {
      await updateBookingStatus(
        rejectTargetBookingId,
        'rejected',
        rejectReasonInput.trim() ||
          pickLang(lang, {
            ar: 'غير متاح',
            fr: 'Non disponible',
            amz: 'ⵓⵔ ⵉⵍⵍⵉ',
            en: 'Unavailable',
            es: 'No disponible',
            zh: '不可用',
            pt: 'Indisponível',
            de: 'Nicht verfügbar',
            hi: 'उपलब्ध नहीं',
          })
      );
      setRejectTargetBookingId(null);
    } catch (err) {
      console.error('Failed to reject booking:', err);
      sendDualAlert(
        pickLang(lang, {
          ar: 'تعذر رفض الموعد',
          fr: 'Impossible de refuser le RDV',
          amz: 'ⵓⵔ ⵉⵜⵜⵓⴳⵉ ⵓⵙⵉⵀⵍ',
          en: 'Could not reject booking',
          es: 'No se pudo rechazar la cita',
          zh: '无法拒绝预约',
          pt: 'Não foi possível recusar a marcação',
          de: 'Termin konnte nicht abgelehnt werden',
          hi: 'बुकिंग अस्वीकार नहीं हो सकी',
        }),
        {
          body: pickLang(lang, {
            ar: 'حدث خطأ أثناء تحديث الحالة.',
            fr: 'Une erreur est survenue lors de la mise à jour.',
            amz: 'ⵜⵍⵍⴰ ⵜⴰⵣⴳⴰⵍⵜ.',
            en: 'An error occurred updating the status.',
            es: 'Ocurrió un error al actualizar el estado.',
            zh: '更新状态时出错。',
            pt: 'Ocorreu um erro ao atualizar o estado.',
            de: 'Fehler beim Aktualisieren des Status.',
            hi: 'स्थिति अपडेट करने में त्रुटि हुई।',
          }),
          type: 'warning',
        }
      );
    } finally {
      setRejectBookingBusy(false);
    }
  };

  const getBookingPaymentBreakdown = (b: AppointmentBooking) => {
    const totalMAD = Math.max(0, Math.round(Number(b.finalTotalMAD) || 0));
    const advancePaidMAD = Math.max(0, Math.round(Number(b.advancePaidMAD) || 0));
    const remainingDueMAD = totalMAD > 0 ? Math.max(0, totalMAD - advancePaidMAD) : 0;
    return { totalMAD, advancePaidMAD, remainingDueMAD };
  };

  const openAdvancePromptForBooking = (booking: AppointmentBooking) => {
    if (booking.caisseLoggedAt) {
      sendDualAlert(
        pickLang(lang, {
          ar: 'تمت تصفية حساب هذا الموعد مسبقاً',
          fr: 'Ce rendez-vous est déjà réglé en Caisse',
          amz: 'ⴰⵙⵉⵀⴰⵔ ⴰⴷ ⵉⵜⵜⵓⴼⵔⴰ ⵢⴰⴷ',
          en: 'This booking is already settled in Caisse',
          es: 'Esta cita ya está liquidada en Caja',
          zh: '此预约已在收银台结清',
          pt: 'Esta marcação já está liquidada no Caixa',
          de: 'Dieser Termin wurde bereits in der Kasse beglichen',
          hi: 'यह बुकिंग कैश में पहले ही निपट चुकी है',
        }),
        { type: 'info', skipSound: true }
      );
      return;
    }
    const { remainingDueMAD, totalMAD, advancePaidMAD } = getBookingPaymentBreakdown(booking);
    const defaultBarberId = resolveCaisseBarberId(
      booking.barberId,
      booking.barberName,
      barberRoster
    );
    const suggestedAdvance =
      totalMAD > 0 && remainingDueMAD > 0
        ? String(Math.min(50, remainingDueMAD))
        : '';
    setAdvancePromptBooking(booking);
    setAdvancePromptAmount(suggestedAdvance);
    setAdvancePromptBarberId(defaultBarberId);
    setAdvancePromptPaymentMethod('cash');
    const dispPromptDate = formatDateDMY(booking.date);
    const dispPromptTime = booking.timeSlot === 'FLEXIBLE' ? 'مرن' : formatTimeHM(booking.timeSlot);
    const dispPromptTimeRaw = booking.timeSlot === 'FLEXIBLE' ? 'FLEXIBLE' : formatTimeHM(booking.timeSlot);
    setAdvancePromptNote(
      pickLang(lang, {
        ar: `تسبيق موعد ${booking.ticketNumber} (${dispPromptDate} ${dispPromptTime}) — ${booking.clientName}${advancePaidMAD > 0 ? ` · دفعة إضافية` : ''}`,
        fr: `Acompte RDV ${booking.ticketNumber} (${dispPromptDate} ${dispPromptTimeRaw}) — ${booking.clientName}`,
        amz: `ⵜⴰⵣⵡⴰⵔⴰ ⵏ ⵓⵙⵉⵀⴰⵔ ${booking.ticketNumber} — ${booking.clientName}`,
        en: `Advance deposit ${booking.ticketNumber} (${dispPromptDate} ${dispPromptTimeRaw}) — ${booking.clientName}`,
        es: `Anticipo cita ${booking.ticketNumber} (${dispPromptDate} ${dispPromptTimeRaw}) — ${booking.clientName}`,
        zh: `预约定金 ${booking.ticketNumber} (${dispPromptDate} ${dispPromptTimeRaw}) — ${booking.clientName}`,
        pt: `Sinal marcação ${booking.ticketNumber} (${dispPromptDate} ${dispPromptTimeRaw}) — ${booking.clientName}`,
        de: `Anzahlung Termin ${booking.ticketNumber} (${dispPromptDate} ${dispPromptTimeRaw}) — ${booking.clientName}`,
        hi: `अग्रिम जमा ${booking.ticketNumber} (${dispPromptDate} ${dispPromptTimeRaw}) — ${booking.clientName}`,
      })
    );
  };

  const handleConfirmAdvanceDeposit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!advancePromptBooking || !session) return;

    const depositAmount = Math.max(0, Math.round(Number(advancePromptAmount) || 0));
    if (depositAmount <= 0 || depositAmount > 50000) {
      sendDualAlert(
        pickLang(lang, {
          ar: 'أدخل مبلغ التسبيق أولاً',
          fr: 'Entrez le montant de l’acompte',
          amz: 'ⵙⴽⵛⵎ ⴰⵜⵉⴳ ⵏ ⵜⵣⵡⴰⵔⴰ',
          en: 'Enter the deposit amount first',
          es: 'Ingresa el monto del anticipo',
          zh: '请先输入定金金额',
          pt: 'Introduza primeiro o valor do sinal',
          de: 'Bitte zuerst Anzahlungsbetrag eingeben',
          hi: 'कृपया पहले अग्रिम राशि दर्ज करें',
        }),
        { type: 'warning', skipSound: true }
      );
      return;
    }

    const targetBarberId = resolveCaisseBarberId(
      advancePromptBarberId || advancePromptBooking.barberId,
      advancePromptBooking.barberName,
      barberRoster
    );
    const barberMeta = getCaisseBarberMeta(targetBarberId, barberRoster, lang);
    const serviceIds = (advancePromptBooking.services || []).map((s) => s.id).filter(Boolean);
    const serviceNames = (advancePromptBooking.services || [])
      .map((s) => s.name?.[lang] || s.name?.ar || s.name?.fr || s.id)
      .filter(Boolean);

    const bookingSnapshot = advancePromptBooking;
    const usedMethod: PaymentMethod = advancePromptPaymentMethod;
    setAdvancePromptBusy(true);
    try {
      const timeLabel =
        bookingSnapshot.timeSlot === 'FLEXIBLE'
          ? pickLang(lang, {
              ar: 'مرن',
              fr: 'Flexible',
              amz: 'ⵉⴼⵙⵙⵓⵙ',
              en: 'Flexible',
              es: 'Flexible',
              zh: '灵活',
              pt: 'Flexível',
              de: 'Flexibel',
              hi: 'लचीला',
            })
          : formatTimeHM(bookingSnapshot.timeSlot);
      const dispSnapDate = formatDateDMY(bookingSnapshot.date);
      const defaultDepositNote = pickLang(lang, {
        ar: `تسبيق موعد ${bookingSnapshot.ticketNumber} (${dispSnapDate} ${timeLabel}) — ${bookingSnapshot.clientName}`,
        fr: `Acompte RDV ${bookingSnapshot.ticketNumber} (${dispSnapDate} ${timeLabel}) — ${bookingSnapshot.clientName}`,
        amz: `ⵜⴰⵣⵡⴰⵔⴰ ${bookingSnapshot.ticketNumber} (${dispSnapDate} ${timeLabel}) — ${bookingSnapshot.clientName}`,
        en: `Deposit ${bookingSnapshot.ticketNumber} (${dispSnapDate} ${timeLabel}) — ${bookingSnapshot.clientName}`,
        es: `Anticipo ${bookingSnapshot.ticketNumber} (${dispSnapDate} ${timeLabel}) — ${bookingSnapshot.clientName}`,
        zh: `定金 ${bookingSnapshot.ticketNumber} (${dispSnapDate} ${timeLabel}) — ${bookingSnapshot.clientName}`,
        pt: `Sinal ${bookingSnapshot.ticketNumber} (${dispSnapDate} ${timeLabel}) — ${bookingSnapshot.clientName}`,
        de: `Anzahlung ${bookingSnapshot.ticketNumber} (${dispSnapDate} ${timeLabel}) — ${bookingSnapshot.clientName}`,
        hi: `अग्रिम ${bookingSnapshot.ticketNumber} (${dispSnapDate} ${timeLabel}) — ${bookingSnapshot.clientName}`,
      });
      const entry = queueCaisseEntryInstant({
        barberId: targetBarberId,
        barberName: barberMeta.name,
        type: 'income',
        date: getSalonBusinessDate(),
        serviceIds,
        serviceNames:
          serviceNames.length > 0
            ? [
                pickLang(lang, {
                  ar: `تسبيق: ${serviceNames.join(' + ')}`,
                  fr: `Acompte : ${serviceNames.join(' + ')}`,
                  amz: `ⵜⴰⵣⵡⴰⵔⴰ: ${serviceNames.join(' + ')}`,
                  en: `Deposit: ${serviceNames.join(' + ')}`,
                  es: `Anticipo: ${serviceNames.join(' + ')}`,
                  zh: `定金：${serviceNames.join(' + ')}`,
                  pt: `Sinal: ${serviceNames.join(' + ')}`,
                  de: `Anzahlung: ${serviceNames.join(' + ')}`,
                  hi: `अग्रिम: ${serviceNames.join(' + ')}`,
                }),
              ]
            : [
                pickLang(lang, {
                  ar: 'تسبيق موعد',
                  fr: 'Acompte RDV',
                  amz: 'ⵜⴰⵣⵡⴰⵔⴰ ⵏ ⵓⵙⵉⵀⴰⵔ',
                  en: 'Appointment deposit',
                  es: 'Anticipo cita',
                  zh: '预约定金',
                  pt: 'Sinal de marcação',
                  de: 'Termin-Anzahlung',
                  hi: 'बुकिंग अग्रिम',
                }),
              ],
        expectedAmountMAD: depositAmount,
        amountPaidMAD: depositAmount,
        creditAmountMAD: 0,
        creditRemainingMAD: 0,
        creditStatus: 'none',
        paymentMethod: usedMethod,
        clientName: bookingSnapshot.clientName,
        clientPhone: bookingSnapshot.clientPhone,
        sourceBookingId: bookingSnapshot.id,
        sourceTicketNumber: bookingSnapshot.ticketNumber,
        note: advancePromptNote.trim() || defaultDepositNote,
        createdByRole: session.role,
        createdByName: session.name,
      });

      setAdvancePromptBooking(null);
      setAdvancePromptPaymentMethod('cash');
      setAdvancePromptBusy(false);

      void recordBookingAdvanceDeposit(bookingSnapshot.id, depositAmount, entry.id).catch((err) => {
        console.warn('Background recordBookingAdvanceDeposit warning:', err);
      });

      const barberLabel =
        mergedBarbers.find((m) => m.id === targetBarberId)?.name?.[lang] ||
        barberMeta.arName;
      const prevAdvance = Math.max(0, Math.round(Number(bookingSnapshot.advancePaidMAD) || 0));
      const newTotalAdvance = prevAdvance + depositAmount;
      const totalPrice = Math.max(0, Math.round(Number(bookingSnapshot.finalTotalMAD) || 0));
      const newRemaining = totalPrice > 0 ? Math.max(0, totalPrice - newTotalAdvance) : 0;

      sendDualAlert(
        usedMethod === 'online_bank'
          ? pickLang(lang, {
              ar: `تم تسجيل التسبيق أونلاين (${depositAmount} MAD) لكونط حسن ✓`,
              fr: `Acompte en ligne (${depositAmount} MAD) enregistré (Compte Hassan) ✓`,
              amz: `ⵉⵜⵜⵓⵣⵎⵎⴻⵎ ⵓⵙⵔⴰⵙ ⴰⵏⵜⵉⵔⵏⵉⵜ (${depositAmount} MAD) ✓`,
              en: `Online deposit (${depositAmount} MAD) recorded (Hassan Bank) ✓`,
              es: `Anticipo en línea (${depositAmount} MAD) registrado (Cuenta Hassan) ✓`,
              zh: `线上定金 (${depositAmount} MAD) 已记入 Hassan 账户 ✓`,
              pt: `Sinal online (${depositAmount} MAD) registado (Conta Hassan) ✓`,
              de: `Online-Anzahlung (${depositAmount} MAD) erfasst (Konto Hassan) ✓`,
              hi: `ऑनलाइन अग्रिम (${depositAmount} MAD) हसन खाते में दर्ज ✓`,
            })
          : pickLang(lang, {
              ar: `تم تسجيل التسبيق (${depositAmount} MAD) في لاكيس ✓`,
              fr: `Acompte (${depositAmount} MAD) enregistré en Caisse ✓`,
              amz: `ⵉⵜⵜⵓⵣⵎⵎⴻⵎ ⵓⵙⵔⴰⵙ (${depositAmount} MAD) ⴳ ⵍⴰⴽⵉⵙ ✓`,
              en: `Advance deposit (${depositAmount} MAD) recorded in Caisse ✓`,
              es: `Anticipo (${depositAmount} MAD) registrado en Caja ✓`,
              zh: `定金 (${depositAmount} MAD) 已录入收银台 ✓`,
              pt: `Sinal (${depositAmount} MAD) registado no Caixa ✓`,
              de: `Anzahlung (${depositAmount} MAD) in der Kasse erfasst ✓`,
              hi: `अग्रिम राशि (${depositAmount} MAD) कैश में दर्ज ✓`,
            }),
        {
          body:
            usedMethod === 'online_bank'
              ? pickLang(lang, {
                  ar: `تم احتساب ${depositAmount} MAD لـ ${barberLabel} وأُرسل لكونط حسن البنكي (بدون زيادة في المجر) · الباقي: ${newRemaining} MAD.`,
                  fr: `${depositAmount} MAD crédités à ${barberLabel} et versés sur le compte Hassan · Reste : ${newRemaining} MAD.`,
                  amz: `${depositAmount} MAD ⵉ ${barberLabel} ⵖⵔ ⵍⴽⵓⵏⵟ ⵏ ⵃⴰⵙⴰⵏ · ⵉⵇⵇⵉⵎ: ${newRemaining} MAD.`,
                  en: `${depositAmount} MAD credited to ${barberLabel} & sent to Hassan Bank · Remaining: ${newRemaining} MAD.`,
                  es: `${depositAmount} MAD acreditados a ${barberLabel} y enviados a Cuenta Hassan · Restante: ${newRemaining} MAD.`,
                  zh: `已将 ${depositAmount} MAD 记入 ${barberLabel} 并转入 Hassan 银行 · 剩余：${newRemaining} MAD。`,
                  pt: `${depositAmount} MAD creditados a ${barberLabel} e enviados para a Conta Hassan · Restante: ${newRemaining} MAD.`,
                  de: `${depositAmount} MAD für ${barberLabel} auf Konto Hassan gutgeschrieben · Restbetrag: ${newRemaining} MAD.`,
                  hi: `${barberLabel} के लिए ${depositAmount} MAD हसन बैंक खाते में दर्ज · शेष: ${newRemaining} MAD।`,
                })
              : totalPrice > 0
              ? pickLang(lang, {
                  ar: `تمت إضافة ${depositAmount} MAD لـ ${barberLabel} · مجموع التسبيق: ${newTotalAdvance} MAD · الباقي عليه: ${newRemaining} MAD.`,
                  fr: `${depositAmount} MAD ajoutés pour ${barberLabel} · Total acompte : ${newTotalAdvance} MAD · Reste : ${newRemaining} MAD.`,
                  amz: `ⵉⵜⵜⵓⵔⵏⴰ ${depositAmount} MAD ⵉ ${barberLabel} · ⵜⴰⵣⵡⴰⵔⴰ: ${newTotalAdvance} MAD · ⵉⵇⵇⵉⵎ: ${newRemaining} MAD.`,
                  en: `Added ${depositAmount} MAD for ${barberLabel} · Total deposit: ${newTotalAdvance} MAD · Remaining: ${newRemaining} MAD.`,
                  es: `Añadidos ${depositAmount} MAD para ${barberLabel} · Total anticipo: ${newTotalAdvance} MAD · Restante: ${newRemaining} MAD.`,
                  zh: `已为 ${barberLabel} 添加 ${depositAmount} MAD · 定金总额：${newTotalAdvance} MAD · 剩余：${newRemaining} MAD。`,
                  pt: `Adicionados ${depositAmount} MAD para ${barberLabel} · Sinal total: ${newTotalAdvance} MAD · Restante: ${newRemaining} MAD.`,
                  de: `${depositAmount} MAD für ${barberLabel} hinzugefügt · Anzahlung gesamt: ${newTotalAdvance} MAD · Rest: ${newRemaining} MAD.`,
                  hi: `${barberLabel} के लिए ${depositAmount} MAD जोड़े गए · कुल अग्रिम: ${newTotalAdvance} MAD · शेष: ${newRemaining} MAD।`,
                })
              : pickLang(lang, {
                  ar: `تمت إضافة ${depositAmount} MAD لـ ${barberLabel} · مجموع التسبيق: ${newTotalAdvance} MAD.`,
                  fr: `${depositAmount} MAD ajoutés pour ${barberLabel} · Total acompte : ${newTotalAdvance} MAD.`,
                  amz: `ⵉⵜⵜⵓⵔⵏⴰ ${depositAmount} MAD ⵉ ${barberLabel} · ⵜⴰⵣⵡⴰⵔⴰ: ${newTotalAdvance} MAD.`,
                  en: `Added ${depositAmount} MAD for ${barberLabel} · Total deposit: ${newTotalAdvance} MAD.`,
                  es: `Añadidos ${depositAmount} MAD para ${barberLabel} · Total anticipo: ${newTotalAdvance} MAD.`,
                  zh: `已为 ${barberLabel} 添加 ${depositAmount} MAD · 定金总额：${newTotalAdvance} MAD。`,
                  pt: `Adicionados ${depositAmount} MAD para ${barberLabel} · Sinal total: ${newTotalAdvance} MAD.`,
                  de: `${depositAmount} MAD für ${barberLabel} hinzugefügt · Anzahlung gesamt: ${newTotalAdvance} MAD.`,
                  hi: `${barberLabel} के लिए ${depositAmount} MAD जोड़े गए · कुल अग्रिम: ${newTotalAdvance} MAD।`,
                }),
          type: entry.offlineCreated ? 'info' : 'success',
          skipSound: true,
        }
      );
    } catch (err) {
      console.error('Failed to record advance deposit:', err);
      sendDualAlert(
        pickLang(lang, {
          ar: 'تعذر تسجيل التسبيق في لاكيس',
          fr: 'Échec d’enregistrement de l’acompte',
          amz: 'ⵓⵔ ⵉⵣⵎⵉⵔ ⴰⴷ ⵉⵣⵎⵎⴻⵎ ⵜⴰⵣⵡⴰⵔⴰ',
          en: 'Failed to record advance deposit',
          es: 'No se pudo registrar el anticipo',
          zh: '收银台定金记录失败',
          pt: 'Falha ao registar sinal no Caixa',
          de: 'Anzahlung konnte nicht in der Kasse erfasst werden',
          hi: 'कैश में अग्रिम दर्ज नहीं हो सका',
        }),
        { type: 'warning' }
      );
    } finally {
      setAdvancePromptBusy(false);
    }
  };

  const openCaissePromptForBooking = (booking: AppointmentBooking) => {
    if (booking.caisseLoggedAt) {
      sendDualAlert(
        pickLang(lang, {
          ar: 'مسجل مسبقاً في لاكيس',
          fr: 'Déjà enregistré en Caisse',
          amz: 'ⵉⵜⵜⵓⵣⵎⵎⴻⵎ ⵢⴰⴷ ⴳ ⵍⴰⴽⵉⵙ',
          en: 'Already Logged in Caisse',
          es: 'Ya registrado en Caja',
          zh: '已录入收银台',
          pt: 'Já registado no Caixa',
          de: 'Bereits in der Kasse erfasst',
          hi: 'कैश में पहले ही दर्ज',
        }),
        {
          body: pickLang(lang, {
            ar: `تم إدخال مبلغ تذكرة ${booking.ticketNumber} في صندوق لاكيس مسبقاً.`,
            fr: `Le montant du ticket ${booking.ticketNumber} est déjà enregistré en Caisse.`,
            amz: `ⴰⵜⵉⴳ ⵏ ⵓⵏⵜⵜⵉⴽⵉ ${booking.ticketNumber} ⵉⵍⵍⴰ ⵢⴰⴷ ⴳ ⵍⴰⴽⵉⵙ.`,
            en: `Ticket ${booking.ticketNumber} amount was already recorded in Caisse.`,
            es: `El importe del ticket ${booking.ticketNumber} ya está en Caja.`,
            zh: `票号 ${booking.ticketNumber} 的金额已录入收银台。`,
            pt: `O valor do bilhete ${booking.ticketNumber} já foi registado no Caixa.`,
            de: `Betrag für Ticket ${booking.ticketNumber} wurde bereits erfasst.`,
            hi: `टिकट ${booking.ticketNumber} की राशि पहले ही कैश में दर्ज है।`,
          }),
          type: 'info',
          skipSound: true,
        }
      );
      return;
    }
    const { totalMAD: baseTotal, advancePaidMAD, remainingDueMAD } =
      getBookingPaymentBreakdown(booking);
    const prefillAmount = advancePaidMAD > 0 ? remainingDueMAD : baseTotal;
    setCaissePromptBooking(booking);
    setCaissePromptPaid(advancePaidMAD > 0 || prefillAmount > 0 ? String(prefillAmount) : '');
    setCaissePromptExpected(advancePaidMAD > 0 || prefillAmount > 0 ? String(prefillAmount) : '');
    setCaissePromptHasCredit(false);
    setCaissePromptPaymentMethod('cash');
    setPromptCreditActionOpen(false);
    setPromptCreditPaymentMethod('cash');
    setPromptCreditActionTargetBarber('all');
    setPromptCreditActionAmount('');
    setPromptCreditActionNote('');
    setCaissePromptClientName(booking.clientName || '');
    setCaissePromptClientPhone(booking.clientPhone || '');
    setCaissePromptRepayDate('');
    const matchedCrm = booking.clientPhone
      ? findCrmProfileByPhone(booking.clientPhone, crmClientsMap)
      : undefined;
    const prefilledDiscount = Math.max(0, Math.min(prefillAmount, matchedCrm?.customDiscountMAD || 0));
    setCaissePromptLoyaltyPoints('');
    setCaissePromptLoyaltyDiscountMAD(prefilledDiscount > 0 ? String(prefilledDiscount) : '');
    setCaissePromptLoyaltyLabel(booking.loyaltyRewardApplied || '');
    setCaissePromptNote(
      advancePaidMAD > 0
        ? pickLang(lang, {
            ar: `باقي موعد ${booking.ticketNumber} (بعد تسبيق ${advancePaidMAD} MAD)`,
            fr: `Solde ticket ${booking.ticketNumber} (après acompte ${advancePaidMAD} MAD)`,
            amz: `ⴰⵙⵎⵓⵜⵜⴳ ${booking.ticketNumber} (بعد ${advancePaidMAD} MAD)`,
            en: `Remaining balance ${booking.ticketNumber} (after ${advancePaidMAD} MAD deposit)`,
            es: `Saldo cita ${booking.ticketNumber} (tras anticipo ${advancePaidMAD} MAD)`,
            zh: `预约尾款 ${booking.ticketNumber}（已付定金 ${advancePaidMAD} MAD）`,
            pt: `Saldo marcação ${booking.ticketNumber} (após sinal ${advancePaidMAD} MAD)`,
            de: `Restbetrag ${booking.ticketNumber} (nach Anzahlung ${advancePaidMAD} MAD)`,
            hi: `शेष राशि ${booking.ticketNumber} (${advancePaidMAD} MAD अग्रिम के बाद)`,
          })
        : pickLang(lang, {
            ar: `موعد ${booking.ticketNumber}`,
            fr: `Ticket ${booking.ticketNumber}`,
            amz: `ⴰⵙⵉⵀⴰⵔ ${booking.ticketNumber}`,
            en: `Booking ${booking.ticketNumber}`,
            es: `Cita ${booking.ticketNumber}`,
            zh: `预约 ${booking.ticketNumber}`,
            pt: `Marcação ${booking.ticketNumber}`,
            de: `Termin ${booking.ticketNumber}`,
            hi: `बुकिंग ${booking.ticketNumber}`,
          })
    );
  };

  const handleConfirmCaisseFromBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!caissePromptBooking || !session) return;

    const paid = Math.max(0, Number(caissePromptPaid) || 0);
    const expected = caissePromptHasCredit
      ? Math.max(paid, Number(caissePromptExpected) || paid)
      : paid;
    const creditTotal = caissePromptHasCredit ? Math.max(0, expected - paid) : 0;

    const { advancePaidMAD: bookingAdvancePaid, remainingDueMAD: bookingRemainingDue } =
      getBookingPaymentBreakdown(caissePromptBooking);

    if (paid <= 0 && creditTotal <= 0) {
      if (bookingAdvancePaid > 0 && bookingRemainingDue === 0) {
        const bookingSnapshot = caissePromptBooking;
        setCaissePromptBusy(true);
        try {
          setCaissePromptBooking(null);
          void markBookingCaisseLogged(
            bookingSnapshot.id,
            bookingSnapshot.advanceCaisseEntryId || 'advance_settled'
          ).catch((err) => {
            console.warn('Background markBookingCaisseLogged warning:', err);
          });
          sendDualAlert(
            pickLang(lang, {
              ar: 'تمت تصفية حساب الموعد ✓',
              fr: 'Solde du rendez-vous clôturé ✓',
              amz: 'ⵉⵜⵜⵓⴼⵔⴰ ⵓⵙⵉⵀⴰⵔ ✓',
              en: 'Appointment balance settled ✓',
              es: 'Saldo de cita liquidado ✓',
              zh: '预约账目已结清 ✓',
              pt: 'Saldo da marcação liquidado ✓',
              de: 'Terminbetrag beglichen ✓',
              hi: 'बुकिंग का हिसाब पूरा हुआ ✓',
            }),
            {
              body: pickLang(lang, {
                ar: `المبلغ الإجمالي مؤدى بالكامل مسبقاً عبر التسبيق (${bookingAdvancePaid} MAD) بدون تكرار.`,
                fr: `Le montant total était déjà couvert par l’acompte (${bookingAdvancePaid} MAD) sans doublon.`,
                amz: `ⴰⵜⵉⴳ ⵉⵜⵜⵓⴼⵔⴰ ⵢⴰⴷ ⵙ ⵜⵣⵡⴰⵔⴰ (${bookingAdvancePaid} MAD).`,
                en: `Total was already fully covered by deposit (${bookingAdvancePaid} MAD) with no duplicate entry.`,
                es: `El total ya estaba cubierto por el anticipo (${bookingAdvancePaid} MAD) sin duplicar.`,
                zh: `总额已由定金 (${bookingAdvancePaid} MAD) 全额覆盖，未重复录入。`,
                pt: `O total já estava coberto pelo sinal (${bookingAdvancePaid} MAD) sem duplicação.`,
                de: `Gesamtbetrag war bereits durch Anzahlung (${bookingAdvancePaid} MAD) gedeckt.`,
                hi: `कुल राशि पहले ही अग्रिम (${bookingAdvancePaid} MAD) से पूरी हो चुकी थी।`,
              }),
              type: 'success',
              skipSound: true,
            }
          );
        } finally {
          setCaissePromptBusy(false);
        }
        return;
      }
      sendDualAlert(
        pickLang(lang, {
          ar: 'أدخل المبلغ أولاً',
          fr: 'Entrez un montant d’abord',
          amz: 'ⵙⴽⵛⵎ ⴰⵜⵉⴳ ⵜⴰⵣⵡⴰⵔⴰ',
          en: 'Enter an amount first',
          es: 'Ingresa un monto primero',
          zh: '请先输入金额',
          pt: 'Introduza primeiro um valor',
          de: 'Bitte zuerst Betrag eingeben',
          hi: 'कृपया पहले राशि दर्ज करें',
        }),
        {
          body: pickLang(lang, {
            ar: 'أدخل المبلغ الموضوع في لاكيس أو قيمة الكريدي.',
            fr: 'Saisissez le montant encaissé ou la valeur du crédit.',
            amz: 'ⵙⴽⵛⵎ ⴰⵜⵉⴳ ⵏ ⵍⴰⴽⵉⵙ ⵏⵖ ⴰⴽⵔⵉⴷⵉ.',
            en: 'Enter the amount placed in Caisse or credit value.',
            es: 'Ingresa el monto cobrado o el valor del crédito.',
            zh: '请输入收入现金或赊账金额。',
            pt: 'Introduza o valor recebido no Caixa ou o valor do crédito.',
            de: 'Bitte Kassenbetrag oder Kreditwert eingeben.',
            hi: 'कैश में जमा राशि या उधार मूल्य दर्ज करें।',
          }),
          type: 'warning',
          skipSound: true,
        }
      );
      return;
    }

    const targetBarberId = resolveCaisseBarberId(
      caissePromptBooking.barberId,
      caissePromptBooking.barberName,
      barberRoster
    );
    const barberMeta = getCaisseBarberMeta(targetBarberId, barberRoster, lang);
    const serviceIds = (caissePromptBooking.services || [])
      .map((s) => s.id)
      .filter(Boolean);
    const serviceNames = (caissePromptBooking.services || [])
      .map((s) => s.name?.[lang] || s.name?.ar || s.name?.fr || s.id)
      .filter(Boolean);

    const bookingSnapshot = caissePromptBooking;
    const usedMethod: PaymentMethod = caissePromptPaymentMethod;
    setCaissePromptBusy(true);
    try {
      const entry = queueCaisseEntryInstant({
        barberId: targetBarberId,
        barberName: barberMeta.name,
        type: 'income',
        date: getSalonBusinessDate(),
        serviceIds,
        serviceNames,
        expectedAmountMAD: expected,
        amountPaidMAD: paid,
        creditAmountMAD: creditTotal,
        creditRemainingMAD: creditTotal,
        creditStatus:
          creditTotal > 0 ? (paid > 0 ? 'partial' : 'open') : 'none',
        paymentMethod: usedMethod,
        clientName: caissePromptClientName.trim() || bookingSnapshot.clientName,
        clientPhone: caissePromptClientPhone.trim() || bookingSnapshot.clientPhone,
        expectedRepaymentDate: caissePromptRepayDate || undefined,
        sourceBookingId: bookingSnapshot.id,
        sourceTicketNumber: bookingSnapshot.ticketNumber,
        note: caissePromptNote.trim() || `${bookingSnapshot.ticketNumber}`,
        loyaltyPointsRedeemed: Math.max(0, Math.round(Number(caissePromptLoyaltyPoints) || 0)) || undefined,
        loyaltyDiscountMAD: Math.max(0, Number(caissePromptLoyaltyDiscountMAD) || 0) || undefined,
        loyaltyRewardLabel: caissePromptLoyaltyLabel.trim() || undefined,
        createdByRole: session.role,
        createdByName: session.name,
      });

      // Instant modal close without waiting on network
      setCaissePromptBooking(null);
      setCaissePromptPaymentMethod('cash');
      setCaissePromptBusy(false);

      void markBookingCaisseLogged(bookingSnapshot.id, entry.id).catch((err) => {
        console.warn('Background markBookingCaisseLogged warning:', err);
      });

      const barberLabel =
        mergedBarbers.find((m) => m.id === targetBarberId)?.name?.[lang] ||
        barberMeta.arName;

      sendDualAlert(
        entry.offlineCreated
          ? pickLang(lang, {
              ar: 'تم الحفظ في الكاش المحلي (بدون إنترنت) ✓',
              fr: 'Enregistré en cache local (hors ligne) ✓',
              amz: 'ⵉⵜⵜⵓⵃⴹⴰ ⴳ ⵓⴽⴰⵛ ⴰⴷⵖⴰⵔⴰⵏ ✓',
              en: 'Saved to local cache (offline) ✓',
              es: 'Guardado en caché local (sin conexión) ✓',
              zh: '已保存到本地缓存（离线）✓',
              pt: 'Guardado em cache local (offline) ✓',
              de: 'Im lokalen Cache gespeichert (offline) ✓',
              hi: 'लोकल कैश में सहेजा गया (ऑफ़लाइन) ✓',
            })
          : usedMethod === 'online_bank'
          ? pickLang(lang, {
              ar: 'تم تسجيل الدفع أونلاين (لكونط حسن) ✓',
              fr: 'Paiement en ligne enregistré (Compte Hassan) ✓',
              amz: 'ⵉⵜⵜⵓⵣⵎⵎⴻⵎ ⵓⴼⵔⴰ ⴰⵏⵜⵉⵔⵏⵉⵜ ✓',
              en: 'Online bank payment logged (Hassan Bank) ✓',
              es: 'Pago en línea registrado (Cuenta Hassan) ✓',
              zh: '线上银行付款已记录（Hassan 账户）✓',
              pt: 'Pagamento online registado (Conta Hassan) ✓',
              de: 'Online-Zahlung erfasst (Konto Hassan) ✓',
              hi: 'ऑनलाइन भुगतान दर्ज (हसन खाता) ✓',
            })
          : pickLang(lang, {
              ar: 'تم تسجيل مدخول الموعد في لاكيس ✓',
              fr: 'Revenu du RDV enregistré en Caisse ✓',
              amz: 'ⵉⵜⵜⵓⵣⵎⵎⴻⵎ ⵓⴽⵛⵓⵎ ⵏ ⵓⵙⵉⵀⴰⵔ ⴳ ⵍⴰⴽⵉⵙ ✓',
              en: 'Appointment revenue logged in Caisse ✓',
              es: 'Ingreso de la cita registrado en Caja ✓',
              zh: '预约收入已录入收银台 ✓',
              pt: 'Receita da marcação registada no Caixa ✓',
              de: 'Termin-Einnahme in Kasse erfasst ✓',
              hi: 'बुकिंग आय कैश में दर्ज ✓',
            }),
        {
          body: entry.offlineCreated
            ? pickLang(lang, {
                ar: `${paid} MAD · ستتم المزامنة تلقائياً فور عودة الإنترنت.`,
                fr: `${paid} MAD · Synchronisation automatique dès le retour d’Internet.`,
                amz: `${paid} MAD · ⴰⴷ ⵉⵜⵜⵓⵎⵢⴰⵡⴰⵏ ⵉⵖ ⵉⴷⵡⵍ ⵍⴰⵏⵜⵉⵔⵏⵉⵜ.`,
                en: `${paid} MAD · Will sync automatically once internet returns.`,
                es: `${paid} MAD · Se sincronizará automáticamente al volver Internet.`,
                zh: `${paid} MAD · 恢复网络后将自动同步。`,
                pt: `${paid} MAD · Sincronizará automaticamente ao voltar a internet.`,
                de: `${paid} MAD · Automatische Synchronisierung bei Internetverbindung.`,
                hi: `${paid} MAD · इंटरनेट वापस आते ही स्वतः सिंक हो जाएगा।`,
              })
            : usedMethod === 'online_bank'
            ? pickLang(lang, {
                ar: `تم احتساب ${paid} MAD لحساب ${barberLabel} وأُضيف لكونط حسن البنكي (بدون زيادة في المجر)${creditTotal > 0 ? ` + ${creditTotal} MAD كريدي` : ''}.`,
                fr: `${paid} MAD crédités à ${barberLabel} et versés sur le compte Hassan${creditTotal > 0 ? ` + ${creditTotal} MAD crédit` : ''}.`,
                amz: `${paid} MAD ⵉ ${barberLabel} ⵖⵔ ⵍⴽⵓⵏⵟ ⵏ ⵃⴰⵙⴰⵏ.`,
                en: `${paid} MAD credited to ${barberLabel} & sent to Hassan Bank${creditTotal > 0 ? ` + ${creditTotal} MAD credit` : ''}.`,
                es: `${paid} MAD acreditados a ${barberLabel} y enviados a Cuenta Hassan.`,
                zh: `已将 ${paid} MAD 记入 ${barberLabel} 并转入 Hassan 银行${creditTotal > 0 ? ` + ${creditTotal} MAD 赊账` : ''}。`,
                pt: `${paid} MAD creditados a ${barberLabel} e enviados para a Conta Hassan${creditTotal > 0 ? ` + ${creditTotal} MAD crédito` : ''}.`,
                de: `${paid} MAD für ${barberLabel} auf Konto Hassan gutgeschrieben${creditTotal > 0 ? ` + ${creditTotal} MAD Kredit` : ''}.`,
                hi: `${barberLabel} के लिए ${paid} MAD हसन बैंक खाते में दर्ज${creditTotal > 0 ? ` + ${creditTotal} MAD उधार` : ''}।`,
              })
            : creditTotal > 0
            ? pickLang(lang, {
                ar: `${paid} MAD في لاكيس + ${creditTotal} MAD كريدي على ${bookingSnapshot.clientName}.`,
                fr: `${paid} MAD en Caisse + ${creditTotal} MAD en crédit pour ${bookingSnapshot.clientName}.`,
                amz: `${paid} MAD ⴳ ⵍⴰⴽⵉⵙ + ${creditTotal} MAD ⴰⴽⵔⵉⴷⵉ ⵉ ${bookingSnapshot.clientName}.`,
                en: `${paid} MAD in Caisse + ${creditTotal} MAD credit for ${bookingSnapshot.clientName}.`,
                es: `${paid} MAD en Caja + ${creditTotal} MAD crédito para ${bookingSnapshot.clientName}.`,
                zh: `收银台 ${paid} MAD + ${bookingSnapshot.clientName} 赊账 ${creditTotal} MAD。`,
                pt: `${paid} MAD no Caixa + ${creditTotal} MAD crédito para ${bookingSnapshot.clientName}.`,
                de: `${paid} MAD in Kasse + ${creditTotal} MAD Kredit für ${bookingSnapshot.clientName}.`,
                hi: `कैश में ${paid} MAD + ${bookingSnapshot.clientName} पर ${creditTotal} MAD उधार।`,
              })
            : pickLang(lang, {
                ar: `تمت إضافة ${paid} MAD لصندوق ${barberLabel}.`,
                fr: `${paid} MAD ajoutés à la Caisse de ${barberLabel}.`,
                amz: `ⵉⵜⵜⵓⵔⵏⴰ ${paid} MAD ⵉ ⵍⴰⴽⵉⵙ ⵏ ${barberLabel}.`,
                en: `Added ${paid} MAD to ${barberLabel}'s Caisse.`,
                es: `${paid} MAD añadidos a la Caja de ${barberLabel}.`,
                zh: `已向 ${barberLabel} 的收银添加 ${paid} MAD。`,
                pt: `${paid} MAD adicionados ao Caixa de ${barberLabel}.`,
                de: `${paid} MAD zur Kasse von ${barberLabel} hinzugefügt.`,
                hi: `${barberLabel} के कैश में ${paid} MAD जोड़े गए।`,
              }),
          type: entry.offlineCreated ? 'info' : 'success',
          skipSound: true,
        }
      );
    } catch (err) {
      console.error('Failed to add booking revenue to Caisse:', err);
      sendDualAlert(
        pickLang(lang, {
          ar: 'تعذر التسجيل في لاكيس',
          fr: 'Échec de l’enregistrement en Caisse',
          amz: 'ⵓⵔ ⵉⵣⵎⵉⵔ ⴰⴷ ⵉⵣⵎⵎⴻⵎ ⴳ ⵍⴰⴽⵉⵙ',
          en: 'Failed to log in Caisse',
          es: 'Error al registrar en Caja',
          zh: '收银台录入失败',
          pt: 'Falha ao registar no Caixa',
          de: 'Kassenbuchung fehlgeschlagen',
          hi: 'कैश में दर्ज करने में विफल',
        }),
        {
          body: pickLang(lang, {
            ar: 'حدث خطأ أثناء إضافة العملية إلى صندوق لاكيس.',
            fr: 'Erreur lors de l’ajout de l’opération en Caisse.',
            amz: 'ⵜⴰⵣⴳⴰⵍⵜ ⴳ ⵜⵎⵀⵍⴰ ⵏ ⵍⴰⴽⵉⵙ.',
            en: 'An error occurred while adding the entry to Caisse.',
            es: 'Error al añadir la operación a Caja.',
            zh: '向收银台添加记录时发生错误。',
            pt: 'Ocorreu um erro ao adicionar a operação ao Caixa.',
            de: 'Fehler beim Hinzufügen zur Kasse.',
            hi: 'कैश में प्रविष्टि जोड़ते समय त्रुटि हुई।',
          }),
          type: 'warning',
        }
      );
    } finally {
      setCaissePromptBusy(false);
    }
  };

  const handleMarkCompleted = async (booking: AppointmentBooking) => {
    if (booking.status === 'completed') {
      sendDualAlert(
        pickLang(lang, {
          ar: 'تم تأكيد الحضور مسبقاً',
          fr: 'Présence déjà confirmée',
          amz: 'ⵜⵉⵍⵉⵏⵜ ⵜⵜⵓⵙⵏⵜⵎ ⵢⴰⴷ',
          en: 'Attendance already confirmed',
          es: 'Asistencia ya confirmada',
          zh: '已确认到店',
          pt: 'Presença já confirmada',
          de: 'Anwesenheit bereits bestätigt',
          hi: 'उपस्थिति पहले ही पुष्ट हो चुकी है',
        }),
        {
          body: pickLang(lang, {
            ar: `تذكرة ${booking.ticketNumber} مسجلة كحاضر ومكتملة بالفعل (بدون تكرار النقاط).`,
            fr: `Le ticket ${booking.ticketNumber} est déjà complété (aucun point en double).`,
            amz: `ⴰⵏⵜⵜⵉⴽⵉ ${booking.ticketNumber} ⵉⵙⵎⴷ ⵢⴰⴷ.`,
            en: `Ticket ${booking.ticketNumber} is already completed (no duplicate points).`,
            es: `El ticket ${booking.ticketNumber} ya está completado (sin puntos duplicados).`,
            zh: `票号 ${booking.ticketNumber} 已完成（不会重复计分）。`,
            pt: `O bilhete ${booking.ticketNumber} já foi concluído (sem pontos duplicados).`,
            de: `Ticket ${booking.ticketNumber} wurde bereits abgeschlossen (keine doppelten Punkte).`,
            hi: `टिकट ${booking.ticketNumber} पहले से पूर्ण है (कोई अतिरिक्त अंक नहीं)।`,
          }),
          type: 'info',
          skipSound: true,
        }
      );
      return;
    }

    setQuickActionBusyId(booking.id);
    try {
      const result = await confirmClientAttendance(booking, bookings, crmClientsMap);
      if (result.alreadyCompleted) {
        sendDualAlert(
          pickLang(lang, {
            ar: 'تم تأكيد الحضور مسبقاً',
            fr: 'Présence déjà confirmée',
            amz: 'ⵜⵉⵍⵉⵏⵜ ⵜⵜⵓⵙⵏⵜⵎ ⵢⴰⴷ',
            en: 'Attendance already confirmed',
            es: 'Asistencia ya confirmada',
            zh: '已确认到店',
            pt: 'Presença já confirmada',
            de: 'Anwesenheit bereits bestätigt',
            hi: 'उपस्थिति पहले ही पुष्ट हो चुकी है',
          }),
          {
            body: pickLang(lang, {
              ar: `لا يمكن احتساب نفس الزيارة مرتين للزبون ${booking.clientName}.`,
              fr: `Impossible de compter la même visite deux fois pour ${booking.clientName}.`,
              amz: `ⵓⵔ ⵉⵣⵎⵉⵔ ⴰⴷ ⵉⵜⵜⵓⵃⵙⴰⴱ ⵓⵔⵣⴰⴼ ⵙⵏⴰⵜ ⵜⵉⴽⴽⴰⵍ ⵉ ${booking.clientName}.`,
              en: `Cannot count the same visit twice for ${booking.clientName}.`,
              es: `No se puede contar la misma visita dos veces para ${booking.clientName}.`,
              zh: `无法为 ${booking.clientName} 重复计算同一访问。`,
              pt: `Não é possível contar a mesma visita duas vezes para ${booking.clientName}.`,
              de: `Derselbe Besuch kann für ${booking.clientName} nicht doppelt gezählt werden.`,
              hi: `${booking.clientName} के लिए एक ही विज़िट को दो बार नहीं गिना जा सकता।`,
            }),
            type: 'info',
            skipSound: true,
          }
        );
        return;
      }

      if (result.unlockedMilestone) {
        sendDualAlert(
          pickLang(lang, {
            ar: `🎉 تأكيد الحضور + إنجاز ${result.unlockedMilestone} زيارات!`,
            fr: `🎉 Présence confirmée + Palier ${result.unlockedMilestone} visites !`,
            amz: `🎉 ⵜⵉⵍⵉⵏⵜ + ${result.unlockedMilestone} ⵉⵔⵣⴰⴼⵏ !`,
            en: `🎉 Attendance Confirmed + ${result.unlockedMilestone} Visits Milestone!`,
            es: `🎉 Asistencia confirmada + ¡Meta de ${result.unlockedMilestone} visitas!`,
            zh: `🎉 已确认到店 + 达成 ${result.unlockedMilestone} 次到店里程碑！`,
            pt: `🎉 Presença confirmada + Marco de ${result.unlockedMilestone} visitas!`,
            de: `🎉 Anwesenheit bestätigt + Meilenstein von ${result.unlockedMilestone} Besuchen!`,
            hi: `🎉 उपस्थिति पुष्ट + ${result.unlockedMilestone} विज़िट मील का पत्थर!`,
          }),
          {
            body: pickLang(lang, {
              ar: `${booking.clientName}: أصبح لديه ${result.newVerifiedVisits} زيارة مؤكدة وتم فتح مكافأة المستوى ${result.unlockedMilestone / 5}!`,
              fr: `${booking.clientName} : ${result.newVerifiedVisits} visites vérifiées, récompense Palier ${result.unlockedMilestone / 5} débloquée !`,
              amz: `${booking.clientName}: ${result.newVerifiedVisits} ⵉⵔⵣⴰⴼⵏ, ⵜⴰⵔⵔⴰⴳⵜ ⵏ ⵓⵙⵡⵉⵔ ${result.unlockedMilestone / 5}!`,
              en: `${booking.clientName}: ${result.newVerifiedVisits} verified visits — Tier ${result.unlockedMilestone / 5} reward unlocked!`,
              es: `${booking.clientName}: ${result.newVerifiedVisits} visitas verificadas — ¡Nivel ${result.unlockedMilestone / 5} desbloqueado!`,
              zh: `${booking.clientName}：已累计 ${result.newVerifiedVisits} 次核验到店，已解锁第 ${result.unlockedMilestone / 5} 级奖励！`,
              pt: `${booking.clientName}: ${result.newVerifiedVisits} visitas verificadas — Prémio Nível ${result.unlockedMilestone / 5} desbloqueado!`,
              de: `${booking.clientName}: ${result.newVerifiedVisits} bestätigte Besuche — Belohnung Stufe ${result.unlockedMilestone / 5} freigeschaltet!`,
              hi: `${booking.clientName}: ${result.newVerifiedVisits} सत्यापित विज़िट — टियर ${result.unlockedMilestone / 5} इनाम अनलॉक!`,
            }),
            type: 'success',
          }
        );
      } else {
        const progress = computeLoyaltyProgress(result.newVerifiedVisits, lang);
        sendDualAlert(
          pickLang(lang, {
            ar: `تم تأكيد الحضور وإضافة +${result.pointsEarned} نقطة ولاء ✓`,
            fr: `Présence confirmée (+${result.pointsEarned} pts ajoutés) ✓`,
            amz: `ⵜⵉⵍⵉⵏⵜ ⵜⵜⵓⵙⵏⵜⵎ (+${result.pointsEarned} pts) ✓`,
            en: `Attendance Confirmed (+${result.pointsEarned} pts added) ✓`,
            es: `Asistencia confirmada (+${result.pointsEarned} pts) ✓`,
            zh: `已确认到店并增加 +${result.pointsEarned} 积分 ✓`,
            pt: `Presença confirmada (+${result.pointsEarned} pts) ✓`,
            de: `Anwesenheit bestätigt (+${result.pointsEarned} Pkt.) ✓`,
            hi: `उपस्थिति पुष्ट (+${result.pointsEarned} अंक जोड़े गए) ✓`,
          }),
          {
            body: pickLang(lang, {
              ar: `${booking.clientName}: ${result.newVerifiedVisits} زيارة مؤكدة (${progress.verifiedVisits}/${progress.nextMilestone} للمكافأة التالية).`,
              fr: `${booking.clientName} : ${result.newVerifiedVisits} visites vérifiées (${progress.verifiedVisits}/${progress.nextMilestone} pour la récompense).`,
              amz: `${booking.clientName}: ${result.newVerifiedVisits} ⵉⵔⵣⴰⴼⵏ (${progress.verifiedVisits}/${progress.nextMilestone}).`,
              en: `${booking.clientName}: ${result.newVerifiedVisits} verified visits (${progress.verifiedVisits}/${progress.nextMilestone} to next reward).`,
              es: `${booking.clientName}: ${result.newVerifiedVisits} visitas (${progress.verifiedVisits}/${progress.nextMilestone} para el premio).`,
              zh: `${booking.clientName}：${result.newVerifiedVisits} 次核验到店（距离下次奖励 ${progress.verifiedVisits}/${progress.nextMilestone}）。`,
              pt: `${booking.clientName}: ${result.newVerifiedVisits} visitas (${progress.verifiedVisits}/${progress.nextMilestone} para o próximo prémio).`,
              de: `${booking.clientName}: ${result.newVerifiedVisits} Besuche (${progress.verifiedVisits}/${progress.nextMilestone} bis zur nächsten Prämie).`,
              hi: `${booking.clientName}: ${result.newVerifiedVisits} सत्यापित विज़िट (अगले इनाम के लिए ${progress.verifiedVisits}/${progress.nextMilestone})।`,
            }),
            type: 'success',
            skipSound: true,
          }
        );
      }

      // Prompt staff to optionally record completed appointment payment into Caisse (never auto-added on booking)
      if (!booking.caisseLoggedAt) {
        openCaissePromptForBooking(booking);
      }
    } catch (err) {
      console.error('Failed to confirm attendance / mark completed:', err);
      sendDualAlert(
        pickLang(lang, {
          ar: 'خطأ في التحديث',
          fr: 'Erreur de mise à jour',
          amz: 'ⵜⴰⵣⴳⴰⵍⵜ ⴳ ⵓⵙⴷⵖⵉ',
          en: 'Update error',
          es: 'Error al actualizar',
          zh: '更新失败',
          pt: 'Erro ao atualizar',
          de: 'Aktualisierungsfehler',
          hi: 'अपडेट त्रुटि',
        }),
        {
          body: pickLang(lang, {
            ar: 'تعذر تأكيد الحضور أو تحديث رصيد الولاء في السحابة.',
            fr: 'Impossible de confirmer la présence ou de synchroniser la fidélité.',
            amz: 'ⵓⵔ ⵉⵣⵎⵉⵔ ⴰⴷ ⵉⵙⵏⵜⵎ ⵜⵉⵍⵉⵏⵜ.',
            en: 'Failed to confirm attendance or update loyalty balance.',
            es: 'No se pudo confirmar la asistencia ni actualizar la fidelidad.',
            zh: '无法确认到店或更新云端积分余额。',
            pt: 'Não foi possível confirmar a presença ou atualizar a fidelidade.',
            de: 'Anwesenheit oder Treuepunkte konnten nicht aktualisiert werden.',
            hi: 'उपस्थिति की पुष्टि या लॉयल्टी बैलेंस अपडेट नहीं हो सका।',
          }),
          type: 'warning',
        }
      );
    } finally {
      setQuickActionBusyId((prev) => (prev === booking.id ? null : prev));
    }
  };

  const handleQuickCancel = async (booking: AppointmentBooking) => {
    if (booking.status === 'cancelled') return;

    setQuickActionBusyId(booking.id);
    try {
      const note =
        notesState[booking.id]?.trim() ||
        booking.adminNotes?.trim() ||
        pickLang(lang, {
          ar: `تم إلغاء الموعد بواسطة ${session?.name || 'الإدارة'}.`,
          fr: `Rendez-vous annulé par ${session?.name || 'le salon'}.`,
          amz: `ⴰⵙⵉⵀⴰⵔ ⵉⵜⵜⵓⵙⵔ ⵙⵖⵓⵔ ${session?.name || 'ⴰⵙⴰⵍⵓⵏ'}.`,
          en: `Appointment cancelled by ${session?.name || 'admin'}.`,
          es: `Cita cancelada por ${session?.name || 'el salón'}.`,
          zh: `已由 ${session?.name || '管理员'} 取消预约。`,
          pt: `Marcação cancelada por ${session?.name || 'administração'}.`,
          de: `Termin storniert von ${session?.name || 'Admin'}.`,
          hi: `${session?.name || 'प्रबंधन'} द्वारा बुकिंग रद्द की गई।`,
        });
      await updateBookingStatus(booking.id, 'cancelled', note);
      sendDualAlert(
        pickLang(lang, {
          ar: 'تم إلغاء الموعد',
          fr: 'Rendez-vous annulé',
          amz: 'ⴰⵙⵉⵀⴰⵔ ⵉⵜⵜⵓⵙⵔ',
          en: 'Appointment Cancelled',
          es: 'Cita cancelada',
          zh: '预约已取消',
          pt: 'Marcação cancelada',
          de: 'Termin storniert',
          hi: 'बुकिंग रद्द',
        }),
        {
          body: pickLang(lang, {
            ar: `تم تحديث حالة تذكرة ${booking.ticketNumber} (${booking.clientName}) إلى ملغى بنقرة واحدة.`,
            fr: `Ticket ${booking.ticketNumber} (${booking.clientName}) annulé en un clic.`,
            amz: `ⴰⵏⵜⵜⵉⴽⵉ ${booking.ticketNumber} (${booking.clientName}) ⵉⵜⵜⵓⵙⵔ.`,
            en: `Ticket ${booking.ticketNumber} (${booking.clientName}) marked as cancelled.`,
            es: `Ticket ${booking.ticketNumber} (${booking.clientName}) marcado como cancelado.`,
            zh: `票号 ${booking.ticketNumber}（${booking.clientName}）已标记为取消。`,
            pt: `Bilhete ${booking.ticketNumber} (${booking.clientName}) marcado como cancelado.`,
            de: `Ticket ${booking.ticketNumber} (${booking.clientName}) als storniert markiert.`,
            hi: `टिकट ${booking.ticketNumber} (${booking.clientName}) रद्द के रूप में चिह्नित।`,
          }),
          type: 'warning',
          skipSound: true,
        }
      );
    } catch (err) {
      console.error('Failed to cancel booking:', err);
      sendDualAlert(
        pickLang(lang, {
          ar: 'خطأ في التحديث',
          fr: 'Erreur de mise à jour',
          amz: 'ⵜⴰⵣⴳⴰⵍⵜ ⴳ ⵓⵙⴷⵖⵉ',
          en: 'Update error',
          es: 'Error al actualizar',
          zh: '更新失败',
          pt: 'Erro ao atualizar',
          de: 'Aktualisierungsfehler',
          hi: 'अपडेट त्रुटि',
        }),
        {
          body: pickLang(lang, {
            ar: 'تعذر إلغاء الموعد في قاعدة البيانات.',
            fr: 'Impossible d’annuler le rendez-vous.',
            amz: 'ⵓⵔ ⵉⵣⵎⵉⵔ ⴰⴷ ⵉⵙⵔ ⴰⵙⵉⵀⴰⵔ.',
            en: 'Failed to cancel appointment.',
            es: 'No se pudo cancelar la cita.',
            zh: '无法在数据库中取消预约。',
            pt: 'Não foi possível cancelar a marcação.',
            de: 'Termin konnte nicht storniert werden.',
            hi: 'डेटाबेस में बुकिंग रद्द नहीं की जा सकी।',
          }),
          type: 'warning',
        }
      );
    } finally {
      setQuickActionBusyId((prev) => (prev === booking.id ? null : prev));
    }
  };

  const handleRecordNoShow = (booking: AppointmentBooking) => {
    setNoShowTargetBooking(booking);
  };

  const handleConfirmRecordNoShow = async () => {
    const booking = noShowTargetBooking;
    if (!booking || noShowBusy) return;
    setNoShowBusy(true);
    try {
      const updatedProfile = await recordClientNoShow(booking, crmClientsMap);
      setNoShowTargetBooking(null);
      sendDualAlert(
        updatedProfile.isBanned
          ? pickLang(lang, {
              ar: 'تم تسجيل التغيب + الحظر التلقائي 🚫',
              fr: 'No-Show enregistré + Blocage auto 🚫',
              amz: 'No-Show + ⴰⴳⴷⴰⵍ ⴰⵡⵓⵔⵎⴰⵏ 🚫',
              en: 'No-Show Logged + Auto-Banned 🚫',
              es: 'No-Show registrado + Bloqueo automático 🚫',
              zh: '已记录爽约 + 自动封禁 🚫',
              pt: 'Falta registada + Bloqueio automático 🚫',
              de: 'Nichterscheinen erfasst + Automatisch gesperrt 🚫',
              hi: 'अनुपस्थिति दर्ज + स्वतः प्रतिबंधित 🚫',
            })
          : pickLang(lang, {
              ar: `تم تسجيل التغيب (${updatedProfile.noShowCount}/2) ⚠️`,
              fr: `Absence enregistrée (${updatedProfile.noShowCount}/2) ⚠️`,
              amz: `ⵜⴰⵏⵖⵓⴱⴰ ⵜⵜⵓⵣⵎⵎⴻⵎ (${updatedProfile.noShowCount}/2) ⚠️`,
              en: `No-Show Logged (${updatedProfile.noShowCount}/2) ⚠️`,
              es: `Ausencia registrada (${updatedProfile.noShowCount}/2) ⚠️`,
              zh: `已记录爽约 (${updatedProfile.noShowCount}/2) ⚠️`,
              pt: `Falta registada (${updatedProfile.noShowCount}/2) ⚠️`,
              de: `Nichterscheinen erfasst (${updatedProfile.noShowCount}/2) ⚠️`,
              hi: `अनुपस्थिति दर्ज (${updatedProfile.noShowCount}/2) ⚠️`,
            }),
        {
          body: updatedProfile.isBanned
            ? pickLang(lang, {
                ar: `تم إدراج رقم ${booking.clientPhone} في القائمة السوداء تلقائياً بعد تغيّبين.`,
                fr: `Le numéro ${booking.clientPhone} a été bloqué automatiquement après 2 absences.`,
                amz: `ⵓⵟⵟⵓⵏ ${booking.clientPhone} ⵉⵜⵜⵓⴳⴷⵍ ⵙ ⵓⵡⵓⵔⵎⴰⵏ.`,
                en: `Phone ${booking.clientPhone} was auto-blacklisted after 2 no-shows.`,
                es: `El número ${booking.clientPhone} fue bloqueado automáticamente tras 2 ausencias.`,
                zh: `号码 ${booking.clientPhone} 因连续 2 次爽约已被自动加入黑名单。`,
                pt: `O número ${booking.clientPhone} foi bloqueado automaticamente após 2 faltas.`,
                de: `Nummer ${booking.clientPhone} wurde nach 2 Ausfällen automatisch gesperrt.`,
                hi: `2 अनुपस्थितियों के बाद ${booking.clientPhone} को स्वतः ब्लैकलिस्ट कर दिया गया।`,
              })
            : pickLang(lang, {
                ar: `الزبون ${booking.clientName} لديه الآن مخالفة تغيّب واحدة.`,
                fr: `${booking.clientName} a maintenant 1 absence enregistrée.`,
                amz: `${booking.clientName} ⵉⵍⴰ ⵢⵉⵡⵜ ⵜⵏⵖⵓⴱⴰ.`,
                en: `${booking.clientName} now has 1 no-show strike.`,
                es: `${booking.clientName} ahora tiene 1 ausencia registrada.`,
                zh: `客户 ${booking.clientName} 目前有 1 次爽约记录。`,
                pt: `${booking.clientName} tem agora 1 falta registada.`,
                de: `${booking.clientName} hat nun 1 Vermerk wegen Nichterscheinens.`,
                hi: `ग्राहक ${booking.clientName} की अब 1 अनुपस्थिति दर्ज है।`,
              }),
          type: 'warning',
        }
      );
    } catch (err) {
      console.error('Failed to record no-show:', err);
      sendDualAlert(
        pickLang(lang, {
          ar: 'خطأ في تسجيل التغيب',
          fr: 'Erreur d’enregistrement',
          amz: 'ⵜⴰⵣⴳⴰⵍⵜ ⴳ ⵓⵣⵎⵎⴻⵎ',
          en: 'Failed to log no-show',
          es: 'Error al registrar ausencia',
          zh: '记录爽约失败',
          pt: 'Erro ao registar falta',
          de: 'Fehler beim Erfassen',
          hi: 'अनुपस्थिति दर्ज करने में विफल',
        }),
        {
          body: pickLang(lang, {
            ar: 'تعذر تحديث سجل CRM.',
            fr: 'Impossible de mettre à jour le CRM.',
            amz: 'ⵓⵔ ⵉⵣⵎⵉⵔ ⴰⴷ ⵉⵙⴷⵖⵉ CRM.',
            en: 'Failed to update CRM record.',
            es: 'No se pudo actualizar el CRM.',
            zh: '无法更新 CRM 记录。',
            pt: 'Não foi possível atualizar o registo CRM.',
            de: 'CRM-Eintrag konnte nicht aktualisiert werden.',
            hi: 'CRM रिकॉर्ड अपडेट नहीं हो सका।',
          }),
          type: 'warning',
        }
      );
    } finally {
      setNoShowBusy(false);
    }
  };

  const handleOpenReschedule = (booking: AppointmentBooking) => {
    setReschedulingBooking(booking);
    setNewDate(booking.date);
    setNewTime(booking.timeSlot);
    setRescheduleNote(
      pickLang(lang, {
        ar: 'تم تعديل الموعد لتفادي الانتظار بالصالون.',
        fr: 'Décalé pour vous éviter l’attente au salon.',
        amz: 'ⵉⵜⵜⵓⵙⵏⴼⵍ ⵡⴰⴽⵓⴷ ⴰⴼⴰⴷ ⴰⴷ ⵓⵔ ⵜⵔⴰⵊⵓⵜ.',
        en: 'Rescheduled to save you waiting time at the shop.',
        es: 'Reprogramado para evitar esperas en el salón.',
        zh: '已重新安排，以减少您在店内的等待时间。',
        pt: 'Reagendado para lhe poupar tempo de espera no salão.',
        de: 'Verschoben, um Ihnen Wartezeit im Salon zu ersparen.',
        hi: 'सैलून में प्रतीक्षा समय बचाने के लिए समय बदला गया है।',
      })
    );
  };

  const handleSaveReschedule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reschedulingBooking) return;

    const targetBooking = reschedulingBooking;
    const targetId = targetBooking.id;
    setReschedulingBooking(null);
    try {
      await updateBookingStatus(targetId, 'rescheduled', rescheduleNote, {
        date: newDate,
        time: newTime,
      });
    } catch (err) {
      console.error('Failed to reschedule booking:', err);
      sendDualAlert(
        pickLang(lang, {
          ar: 'خطأ في تعديل الموعد',
          fr: 'Erreur de report',
          amz: 'ⵜⴰⵣⴳⴰⵍⵜ ⴳ ⵓⵙⵏⴼⵍ',
          en: 'Reschedule error',
          es: 'Error al reprogramar',
          zh: '改期失败',
          pt: 'Erro ao reagendar',
          de: 'Fehler beim Verschieben',
          hi: 'समय बदलने में त्रुटि',
        }),
        {
          body: pickLang(lang, {
            ar: 'تعذر حفظ التوقيت الجديد في قاعدة البيانات.',
            fr: 'Impossible d’enregistrer le nouvel horaire.',
            amz: 'ⵓⵔ ⵉⵣⵎⵉⵔ ⴰⴷ ⵉⵃⴹⵓ ⴰⴽⵓⴷ ⴰⵎⴰⵢⵏⵓ.',
            en: 'Failed to save the new time in database.',
            es: 'No se pudo guardar el nuevo horario.',
            zh: '无法在数据库中保存新时间。',
            pt: 'Não foi possível guardar o novo horário.',
            de: 'Neue Uhrzeit konnte nicht gespeichert werden.',
            hi: 'डेटाबेस में नया समय सहेजा नहीं जा सका।',
          }),
          type: 'warning',
        }
      );
    }
  };

  const handleAssignFlexibleTime = async (
    booking: AppointmentBooking,
    assignedDate: string,
    assignedTime: string
  ) => {
    if (!assignedDate || !assignedTime) return;
    setFlexAssignBusyId(booking.id);
    try {
      const staffLabel = session?.name || booking.barberName;
      const customNote =
        notesState[booking.id]?.trim() ||
        pickLang(lang, {
          ar: `تم اختيار أفضل وقت متاح لك (${assignedDate} الساعة ${assignedTime}) بواسطة ${staffLabel}.`,
          fr: `Meilleur créneau attribué (${assignedDate} à ${assignedTime}) par ${staffLabel}.`,
          amz: `ⵉⵜⵜⵓⵙⵜⵉ ⵡⴰⴽⵓⴷ ⴰⵎⵓⴼⴰⵢ (${assignedDate} · ${assignedTime}) ⵙⵖⵓⵔ ${staffLabel}.`,
          en: `Best available slot assigned (${assignedDate} at ${assignedTime}) by ${staffLabel}.`,
          es: `Mejor horario asignado (${assignedDate} a las ${assignedTime}) por ${staffLabel}.`,
          zh: `已由 ${staffLabel} 为您分配最佳可用时段（${assignedDate} ${assignedTime}）。`,
          pt: `Melhor horário atribuído (${assignedDate} às ${assignedTime}) por ${staffLabel}.`,
          de: `Beste verfügbare Zeit (${assignedDate} um ${assignedTime}) zugewiesen von ${staffLabel}.`,
          hi: `${staffLabel} द्वारा सर्वोत्तम उपलब्ध समय (${assignedDate} को ${assignedTime}) आवंटित किया गया।`,
        });

      await assignFlexibleBookingSlot(booking.id, assignedDate, assignedTime, customNote);
      setFlexCustomTargetId(null);

      sendDualAlert(
        pickLang(lang, {
          ar: `تم تعيين الوقت وإشعار الزبون (${assignedTime}) ✓`,
          fr: `Horaire attribué et client notifié (${assignedTime}) ✓`,
          amz: `ⴰⴽⵓⴷ ⵉⵜⵜⵓⵙⵏⵜⵎ (${assignedTime}) ✓`,
          en: `Slot Assigned & Client Notified (${assignedTime}) ✓`,
          es: `Horario asignado y cliente notificado (${assignedTime}) ✓`,
          zh: `已分配时段并通知客户 (${assignedTime}) ✓`,
          pt: `Horário atribuído e cliente notificado (${assignedTime}) ✓`,
          de: `Zeit zugewiesen & Kunde benachrichtigt (${assignedTime}) ✓`,
          hi: `स्लॉट आवंटित और ग्राहक को सूचित (${assignedTime}) ✓`,
        }),
        {
          body: pickLang(lang, {
            ar: `تم تحديد موعد ${booking.clientName} يوم ${assignedDate} الساعة ${assignedTime} وتأكيده مع إرسال إشعار فوري للزبون.`,
            fr: `RDV de ${booking.clientName} fixé le ${assignedDate} à ${assignedTime} et confirmé.`,
            amz: `ⴰⵙⵉⵀⴰⵔ ⵏ ${booking.clientName} ⴰⵙⵙ ${assignedDate} (${assignedTime}) ⵉⵜⵜⵓⵙⵏⵜⵎ.`,
            en: `${booking.clientName}'s appointment set for ${assignedDate} at ${assignedTime} and confirmed.`,
            es: `Cita de ${booking.clientName} fijada para el ${assignedDate} a las ${assignedTime}.`,
            zh: `${booking.clientName} 的预约已定于 ${assignedDate} ${assignedTime} 并已确认。`,
            pt: `Marcação de ${booking.clientName} definida para ${assignedDate} às ${assignedTime} e confirmada.`,
            de: `Termin für ${booking.clientName} am ${assignedDate} um ${assignedTime} festgelegt und bestätigt.`,
            hi: `${booking.clientName} की बुकिंग ${assignedDate} को ${assignedTime} के लिए तय और पुष्ट की गई।`,
          }),
          type: 'success',
          skipSound: true,
        }
      );
    } catch (err) {
      console.error('Failed to assign flexible slot:', err);
      sendDualAlert(
        pickLang(lang, {
          ar: 'خطأ في تعيين الموعد',
          fr: 'Erreur d’attribution',
          amz: 'ⵜⴰⵣⴳⴰⵍⵜ ⴳ ⵓⵙⵜⴰⵢ',
          en: 'Assignment error',
          es: 'Error al asignar',
          zh: '分配失败',
          pt: 'Erro ao atribuir',
          de: 'Zuweisungsfehler',
          hi: 'आवंटन त्रुटि',
        }),
        {
          body: pickLang(lang, {
            ar: 'تعذر تحديث التوقيت في قاعدة البيانات.',
            fr: 'Impossible de mettre à jour l’horaire.',
            amz: 'ⵓⵔ ⵉⵣⵎⵉⵔ ⴰⴷ ⵉⵙⴷⵖⵉ ⴰⴽⵓⴷ.',
            en: 'Failed to update the time slot.',
            es: 'No se pudo actualizar el horario.',
            zh: '无法在数据库中更新时段。',
            pt: 'Não foi possível atualizar o horário.',
            de: 'Zeitfenster konnte nicht aktualisiert werden.',
            hi: 'समय स्लॉट अपडेट नहीं हो सका।',
          }),
          type: 'warning',
        }
      );
    } finally {
      setFlexAssignBusyId((prev) => (prev === booking.id ? null : prev));
    }
  };

  const handlePostponeLateBookingToNearest = async (booking: AppointmentBooking) => {
    setLateActionBusyId(booking.id);
    try {
      const parseSlotMin = (hhmm?: string) => {
        if (!hhmm || !/^\d{1,2}:\d{2}$/.test(hhmm.trim())) return nowMinutes;
        const [h, m] = hhmm.trim().split(':').map(Number);
        return h * 60 + m;
      };

      const minSearchDate = booking.date >= todayStr ? booking.date : todayStr;
      const bookingStartMin =
        booking.timeSlot && booking.timeSlot !== 'FLEXIBLE'
          ? parseSlotMin(booking.timeSlot)
          : nowMinutes;
      const hintMin = Math.min(22 * 60, Math.max(nowMinutes + 15, bookingStartMin + 30));
      const hintTime = `${String(Math.floor(hintMin / 60)).padStart(2, '0')}:${String(hintMin % 60).padStart(2, '0')}`;

      const candidates = getRankedAvailableSlotsForBarber(
        booking.barberId,
        minSearchDate,
        hintTime,
        barberSchedules,
        bookings,
        booking.totalDurationMinutes || 30
      );

      const forwardEligible = candidates
        .filter((slot) => {
          if (slot.date === booking.date && slot.time === booking.timeSlot) return false;
          if (slot.date === todayStr) {
            return parseSlotMin(slot.time) > Math.max(nowMinutes - 5, bookingStartMin);
          }
          if (slot.date === booking.date && booking.timeSlot !== 'FLEXIBLE') {
            return parseSlotMin(slot.time) > bookingStartMin;
          }
          return true;
        })
        .sort((a, b) => {
          if (a.date !== b.date) return safeCompareAsc(a.date, b.date);
          return parseSlotMin(a.time) - parseSlotMin(b.time);
        });

      const picked = forwardEligible[0];
      if (!picked) {
        sendDualAlert(
          pickLang(lang, {
            ar: 'لا يوجد وقت متاح قريباً',
            fr: 'Aucun créneau proche disponible',
            amz: 'ⵓⵔ ⵉⵍⵍⵉ ⵡⴰⴽⵓⴷ ⵉⵇⵇⵏⵏ',
            en: 'No nearby open slot found',
            es: 'No hay hueco cercano disponible',
            zh: '附近暂无可用时段',
            pt: 'Nenhum horário próximo disponível',
            de: 'Kein zeitnaher freier Termin gefunden',
            hi: 'पास में कोई खाली समय नहीं मिला',
          }),
          {
            body: pickLang(lang, {
              ar: 'يمكنك تحويل الزبون للطابور أو اختيار توقيت يدوي.',
              fr: 'Vous pouvez placer le client en liste d’attente ou choisir un horaire manuel.',
              amz: 'ⵜⵣⵎⵔⴷ ⴰⴷ ⵜⵙⵙⵉⴷⴷ ⴰⵎⵙⴰⵖ ⵉ ⵜⴰⵍⴳⴰⵎⵜ.',
              en: 'Consider moving the client to the queue or picking another day manually.',
              es: 'Puedes pasarlo a la cola o elegir otro horario manualmente.',
              zh: '可将客户移入候补队列或手动选择其他日期。',
              pt: 'Pode passar o cliente para a lista de espera ou escolher outro horário.',
              de: 'Kunde auf die Warteliste setzen oder anderen Tag manuell wählen.',
              hi: 'ग्राहक को प्रतीक्षा सूची में डालें या मैन्युअल रूप से दूसरा समय चुनें।',
            }),
            type: 'warning',
          }
        );
        return;
      }

      const staffLabel = session?.name || booking.barberName;
      const dispOrigSlot = formatTimeHM(booking.timeSlot);
      const dispPickedDate = formatDateDMY(picked.date);
      const dispPickedTime = formatTimeHM(picked.time);
      const noteText = pickLang(lang, {
        ar: `بسبب التأخر عن الموعد (${dispOrigSlot})، تم تأجيله إلى أقرب وقت متاح (${dispPickedDate} · ${dispPickedTime}) بواسطة ${staffLabel}.`,
        fr: `Suite au retard (${dispOrigSlot}), déplacé au créneau le plus proche (${dispPickedDate} · ${dispPickedTime}) par ${staffLabel}.`,
        amz: `ⵙ ⵓⵙⵔⴰⴳ ⵏ ⵓⵎⴰⵟⵟⵍ (${dispOrigSlot}), ⵉⵜⵜⵓⵙⵏⴼⵍ ⵉ (${dispPickedDate} · ${dispPickedTime}).`,
        en: `Moved due to late arrival (${dispOrigSlot}) to nearest slot (${dispPickedDate} · ${dispPickedTime}) by ${staffLabel}.`,
        es: `Movido por retraso (${dispOrigSlot}) al horario más cercano (${dispPickedDate} · ${dispPickedTime}).`,
        zh: `因迟到（${dispOrigSlot}），已由 ${staffLabel} 改期至最近时段（${dispPickedDate} · ${dispPickedTime}）。`,
        pt: `Movido por atraso (${dispOrigSlot}) para o horário mais próximo (${dispPickedDate} · ${dispPickedTime}) por ${staffLabel}.`,
        de: `Wegen Verspätung (${dispOrigSlot}) auf nächsten freien Termin (${dispPickedDate} · ${dispPickedTime}) verschoben von ${staffLabel}.`,
        hi: `देरी (${dispOrigSlot}) के कारण ${staffLabel} द्वारा निकटतम स्लॉट (${dispPickedDate} · ${dispPickedTime}) पर स्थानांतरित।`,
      });

      await rescheduleBookingToNearestSlot(booking.id, picked.date, picked.time, noteText);
      sendDualAlert(
        pickLang(lang, {
          ar: `تم تأجيل الموعد لأقرب وقت (${dispPickedTime}) ✓`,
          fr: `Déplacé au créneau le plus proche (${dispPickedTime}) ✓`,
          amz: `ⵉⵜⵜⵓⵙⵏⴼⵍ ⵉ ⵡⴰⴽⵓⴷ (${dispPickedTime}) ✓`,
          en: `Moved to Nearest Slot (${dispPickedTime}) ✓`,
          es: `Movido al hueco cercano (${dispPickedTime}) ✓`,
          zh: `已移至最近可用时段 (${dispPickedTime}) ✓`,
          pt: `Movido para o horário mais próximo (${dispPickedTime}) ✓`,
          de: `Auf nächsten Termin verschoben (${dispPickedTime}) ✓`,
          hi: `निकटतम स्लॉट (${dispPickedTime}) में स्थानांतरित ✓`,
        }),
        {
          body: pickLang(lang, {
            ar: `تم تحرير الموعد القديم ونقل ${booking.clientName} إلى ${dispPickedDate} الساعة ${dispPickedTime}.`,
            fr: `L’ancien créneau est libéré et ${booking.clientName} est déplacé au ${dispPickedDate} à ${dispPickedTime}.`,
            amz: `ⴰⴽⵓⴷ ⴰⵣⴰⵢⴽⵓ ⵉⵔⵥⵎ, ${booking.clientName} ⵉⵜⵜⵓⵙⵏⴼⵍ ⵉ ${dispPickedDate} · ${dispPickedTime}.`,
            en: `Original slot freed and ${booking.clientName} moved to ${dispPickedDate} at ${dispPickedTime}.`,
            es: `El hueco anterior quedó libre y ${booking.clientName} pasó al ${dispPickedDate} a las ${dispPickedTime}.`,
            zh: `原时段已释放，${booking.clientName} 已移至 ${dispPickedDate} ${dispPickedTime}。`,
            pt: `O horário anterior foi libertado e ${booking.clientName} passou para ${dispPickedDate} às ${dispPickedTime}.`,
            de: `Alter Termin freigegeben, ${booking.clientName} auf ${dispPickedDate} um ${dispPickedTime} verschoben.`,
            hi: `पुराना समय खाली हो गया और ${booking.clientName} को ${dispPickedDate} को ${dispPickedTime} पर ले जाया गया।`,
          }),
          type: 'success',
          skipSound: true,
        }
      );
    } catch (err) {
      console.error('Failed to postpone late booking to nearest slot:', err);
      showToast(
        pickLang(lang, {
          ar: 'تعذر تأجيل الموعد، يرجى المحاولة مجدداً.',
          fr: 'Impossible de décaler le rendez-vous.',
          amz: 'ⵓⵔ ⵉⵣⵎⵉⵔ ⴰⴷ ⵉⵙⵏⴼⵍ ⴰⵙⵉⵀⴰⵔ.',
          en: 'Failed to move booking to nearest slot.',
          es: 'No se pudo mover la cita.',
          zh: '无法将预约移至最近时段，请重试。',
          pt: 'Não foi possível mover a marcação.',
          de: 'Termin konnte nicht verschoben werden.',
          hi: 'बुकिंग को निकटतम स्लॉट पर नहीं ले जाया जा सका।',
        }),
        'warning'
      );
    } finally {
      setLateActionBusyId((prev) => (prev === booking.id ? null : prev));
    }
  };

  const handleMoveLateBookingToWaitlist = async (booking: AppointmentBooking) => {
    setLateActionBusyId(booking.id);
    try {
      const targetDate = booking.date >= todayStr ? booking.date : todayStr;
      const servicesSummary =
        (booking.cartItemsSummary || []).map((i) => i.name).filter(Boolean).join(', ') ||
        pickLang(lang, {
          ar: 'حلاقة وعناية',
          fr: 'Coupe & soins',
          amz: 'ⴰⵙⵙⴼⵔⵓ',
          en: 'Haircut & Grooming',
          es: 'Corte y cuidado',
          zh: '理发与护理',
          pt: 'Corte e cuidados',
          de: 'Haarschnitt & Pflege',
          hi: 'हेयरकट और ग्रूमिंग',
        });

      await addToWaitlist({
        barberId: booking.barberId,
        barberName: booking.barberName,
        date: targetDate,
        preferredTime:
          booking.timeSlot === 'FLEXIBLE'
            ? pickLang(lang, {
                ar: 'أي توقيت متاح',
                fr: 'Tout horaire libre',
                amz: 'ⴰⴽⵓⴷ ⵉⵔⵥⵎⵏ',
                en: 'Any open slot',
                es: 'Cualquier hueco',
                zh: '任何空闲时段',
                pt: 'Qualquer horário livre',
                de: 'Jeder freie Termin',
                hi: 'कोई भी खाली समय',
              })
            : (() => {
                const dispLateSlot = formatTimeHM(booking.timeSlot);
                return pickLang(lang, {
                  ar: `بعد ${dispLateSlot} (متأخر)`,
                  fr: `Après ${dispLateSlot} (retard)`,
                  amz: `ⴷⴼⴼⵉⵔ ${dispLateSlot} (ⴰⵎⴰⵟⵟⵍ)`,
                  en: `After ${dispLateSlot} (late)`,
                  es: `Después de ${dispLateSlot} (retraso)`,
                  zh: `${dispLateSlot} 之后（迟到）`,
                  pt: `Após ${dispLateSlot} (atraso)`,
                  de: `Nach ${dispLateSlot} (verspätet)`,
                  hi: `${dispLateSlot} के बाद (देरी)`,
                });
              })(),
        clientName: booking.clientName,
        clientPhone: booking.clientPhone,
        servicesSummary,
      });

      const staffLabel = session?.name || booking.barberName;
      const dispOrigSlot = formatTimeHM(booking.timeSlot);
      const noteText = pickLang(lang, {
        ar: `بسبب التأخر عن الموعد (${dispOrigSlot})، تم تحويل ${booking.clientName} إلى طابور الانتظار وتحرير الحصة بواسطة ${staffLabel}.`,
        fr: `Suite au retard (${dispOrigSlot}), ${booking.clientName} a été placé en liste d’attente et le créneau libéré par ${staffLabel}.`,
        amz: `ⵙ ⵓⵙⵔⴰⴳ ⵏ ⵓⵎⴰⵟⵟⵍ, ${booking.clientName} ⵉⵜⵜⵓⵙⵙⵉⴷ ⵉ ⵜⴰⵍⴳⴰⵎⵜ ⵏ ⵓⴳⴰⵏⵉ.`,
        en: `Moved ${booking.clientName} to Smart Waitlist due to late arrival (${dispOrigSlot}) and freed slot by ${staffLabel}.`,
        es: `Pasado a lista de espera por retraso (${dispOrigSlot}) y liberado el horario por ${staffLabel}.`,
        zh: `因迟到（${dispOrigSlot}），${staffLabel} 已将 ${booking.clientName} 移入候补队列并释放该时段。`,
        pt: `Por atraso (${dispOrigSlot}), ${booking.clientName} passou para a lista de espera por ${staffLabel}.`,
        de: `Wegen Verspätung (${dispOrigSlot}) wurde ${booking.clientName} von ${staffLabel} auf die Warteliste gesetzt.`,
        hi: `देरी (${dispOrigSlot}) के कारण ${staffLabel} द्वारा ${booking.clientName} को प्रतीक्षा सूची में डाला गया।`,
      });

      await updateBookingStatus(booking.id, 'cancelled', noteText);

      sendDualAlert(
        pickLang(lang, {
          ar: 'تم التحويل للطابور وتحرير الموعد ✓',
          fr: 'Placé en attente & créneau libéré ✓',
          amz: 'ⵉⵜⵜⵓⵙⵙⵉⴷ ⵉ ⵜⴰⵍⴳⴰⵎⵜ ✓',
          en: 'Moved to Queue & Slot Freed ✓',
          es: 'Pasado a cola y hueco libre ✓',
          zh: '已移入队列并释放时段 ✓',
          pt: 'Passado para a fila e horário livre ✓',
          de: 'In Warteschlange verschoben & Termin frei ✓',
          hi: 'प्रतीक्षा सूची में डाला और स्लॉट खाली हुआ ✓',
        }),
        {
          body: pickLang(lang, {
            ar: `تمت إضافة ${booking.clientName} لقائمة الانتظار وتحرير ساعة ${dispOrigSlot}.`,
            fr: `${booking.clientName} a rejoint la liste d’attente et ${dispOrigSlot} est libre.`,
            amz: `${booking.clientName} ⵉⵍⵍⴰ ⴳ ⵜⴰⵍⴳⴰⵎⵜ ⵏ ⵓⴳⴰⵏⵉ.`,
            en: `${booking.clientName} added to waitlist and ${dispOrigSlot} slot opened.`,
            es: `${booking.clientName} en lista de espera y horario ${dispOrigSlot} liberado.`,
            zh: `${booking.clientName} 已加入候补，${dispOrigSlot} 时段已空出。`,
            pt: `${booking.clientName} adicionado à lista de espera e ${dispOrigSlot} ficou livre.`,
            de: `${booking.clientName} auf Warteliste gesetzt, ${dispOrigSlot} ist wieder frei.`,
            hi: `${booking.clientName} को प्रतीक्षा सूची में जोड़ा गया और ${dispOrigSlot} स्लॉट खुल गया।`,
          }),
          type: 'success',
          skipSound: true,
        }
      );
    } catch (err) {
      console.error('Failed to move late booking to waitlist:', err);
      showToast(
        pickLang(lang, {
          ar: 'تعذر التحويل للطابور، يرجى المحاولة مجدداً.',
          fr: 'Impossible de transférer en attente.',
          amz: 'ⵓⵔ ⵉⵣⵎⵉⵔ ⴰⴷ ⵉⵙⵙⵉⴷ ⵉ ⵜⴰⵍⴳⴰⵎⵜ.',
          en: 'Failed to move booking to waitlist.',
          es: 'No se pudo pasar a lista de espera.',
          zh: '无法移入候补队列，请重试。',
          pt: 'Não foi possível transferir para a fila.',
          de: 'Übertragung in Warteschlange fehlgeschlagen.',
          hi: 'प्रतीक्षा सूची में स्थानांतरित नहीं हो सका।',
        }),
        'warning'
      );
    } finally {
      setLateActionBusyId((prev) => (prev === booking.id ? null : prev));
    }
  };

  const handleSaveClientNote = async (bookingId: string) => {
    const note = notesState[bookingId] || '';
    try {
      await updateBookingAdminNote(bookingId, note);
      setSavedNoteId(bookingId);
      setTimeout(() => setSavedNoteId(null), 2500);
    } catch (err) {
      console.error('Failed to save admin note:', err);
      sendDualAlert(
        pickLang(lang, {
          ar: 'خطأ في الحفظ',
          fr: 'Erreur d’enregistrement',
          amz: 'ⵜⴰⵣⴳⴰⵍⵜ ⴳ ⵓⵃⴹⵓ',
          en: 'Save error',
          es: 'Error al guardar',
          zh: '保存失败',
          pt: 'Erro ao guardar',
          de: 'Speicherfehler',
          hi: 'सहेजने में त्रुटि',
        }),
        {
          body: pickLang(lang, {
            ar: 'تعذر حفظ الملاحظة للزبون.',
            fr: 'Impossible d’enregistrer la note.',
            amz: 'ⵓⵔ ⵉⵣⵎⵉⵔ ⴰⴷ ⵉⵃⴹⵓ ⵜⴰⵏⵏⴰⵢⵜ.',
            en: 'Failed to save client note.',
            es: 'No se pudo guardar la nota.',
            zh: '无法保存客户备注。',
            pt: 'Não foi possível guardar a nota.',
            de: 'Kundennotiz konnte nicht gespeichert werden.',
            hi: 'ग्राहक नोट सहेजा नहीं जा सका।',
          }),
          type: 'warning',
        }
      );
    }
  };

  const handleSaveGoogleLinks = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileLinksError(null);
    setSavingProfileLinks(true);
    try {
      const parsedAdditionalPhones = additionalPhonesText
        .split(/[\n,،]+/)
        .map((s) => s.trim())
        .filter((s) => s.length >= 6);
      await saveSalonProfileSettings(mapsUrlInput, reviewUrlInput, {
        salonPhone: salonPhoneInput.trim() || SALON_INFO.phone,
        salonWhatsapp: salonWhatsappInput.trim() || SALON_INFO.whatsappNumber,
        additionalPhones: parsedAdditionalPhones,
        bookingHorizonDays: clampBookingHorizonDays(
          bookingHorizonInput,
          DEFAULT_BOOKING_HORIZON_DAYS
        ),
        whatsappBookingConfirmEnabled: whatsappConfirmEnabledInput,
      });
      setProfileLinksSaved(true);
      setTimeout(() => setProfileLinksSaved(false), 2500);
      sendDualAlert(
        pickLang(lang, {
          ar: 'تم تحديث روابط Google Business',
          fr: 'Liens Google Business mis à jour',
          amz: 'ⵉⵙⵖⵡⴰⵏ ⵏ Google Business ⵜⵜⵓⵙⴷⵖⵉⵏ',
          en: 'Google Business Links Updated',
          es: 'Enlaces de Google Business actualizados',
          zh: 'Google Business 链接已更新',
          pt: 'Ligações Google Business atualizadas',
          de: 'Google Business-Links aktualisiert',
          hi: 'Google Business लिंक अपडेट किए गए',
        }),
        {
          body: pickLang(lang, {
            ar: 'تمت مزامنة روابط الخرائط والتقييم في الموقع بالكامل.',
            fr: 'Liens Maps et Avis synchronisés sur tout le site.',
            amz: 'ⵉⵙⵖⵡⴰⵏ ⵜⵜⵓⵙⵎⵙⴰⵙⴰⵏ ⴳ ⵓⵙⵉⵜ ⴰⴽⴽⵯ.',
            en: 'Maps and Review links synced across the site.',
            es: 'Enlaces de Maps y Reseñas sincronizados.',
            zh: '地图与评价链接已全站同步。',
            pt: 'Ligações de Mapas e Avaliações sincronizadas.',
            de: 'Maps- und Bewertungslinks websiteweit synchronisiert.',
            hi: 'मैप्स और समीक्षा लिंक पूरी साइट पर सिंक किए गए।',
          }),
          type: 'success',
          skipSound: true,
        }
      );
    } catch (err: any) {
      setProfileLinksError(
        err?.message ||
          pickLang(lang, {
            ar: 'يجب أن تبدأ الروابط بـ https://',
            fr: 'Les liens doivent commencer par https://',
            amz: 'ⵉⵙⵖⵡⴰⵏ ⴰⴷ ⴱⴷⵓⵏ ⵙ https://',
            en: 'URLs must start with https://',
            es: 'Las URLs deben comenzar con https://',
            zh: '网址必须以 https:// 开头',
            pt: 'Os URLs devem começar por https://',
            de: 'URLs müssen mit https:// beginnen',
            hi: 'URL की शुरुआत https:// से होनी चाहिए',
          })
      );
    } finally {
      setSavingProfileLinks(false);
    }
  };

  // Helper to find barber color
  const getBarberColor = (booking: AppointmentBooking) => {
    if (booking.barberColor) return booking.barberColor;
    const found = mergedBarbers.find((b) => b.id === booking.barberId);
    return found?.themeColor || '#D97706';
  };

  // RBAC & Date Filtering:
  const visibleBookings = bookings.filter((b) => {
    if (!session) return false;

    // 1. RBAC Constraint
    if (session.role === 'barber') {
      const isAssigned = b.barberId === session.barberId || 
        b.barberName.toLowerCase().includes(session.name.toLowerCase().split(' ')[0]);
      if (!isAssigned) return false;
    } else if (session.role === 'master' || session.role === 'caisse') {
      if (masterBarberFilter !== 'all') {
        const matches = b.barberId === masterBarberFilter || 
          b.barberName.toLowerCase().includes(masterBarberFilter.toLowerCase().split('-')[0]);
        if (!matches) return false;
      }
    }

    // 2. Date View: 'today' (Today remaining + Upcoming Days/Next Week) or 'archive'
    if (activeTab === 'today') {
      if (b.date < todayStr) return false;
    } else {
      // Archive View
      if (archiveDateFilter && b.date !== archiveDateFilter) {
        return false;
      }
    }

    // 3. Status Filter (Pending / Flexible Pending, Confirmed, Completed, Rejected)
    if (statusFilter !== 'all') {
      if (statusFilter === 'pending' && !['pending', 'flexible_pending', 'pending_quote'].includes(b.status)) return false;
      if (statusFilter === 'confirmed' && b.status !== 'confirmed') return false;
      if (statusFilter === 'completed' && b.status !== 'completed') return false;
      if (statusFilter === 'rejected' && !['rejected', 'cancelled', 'no_show'].includes(b.status)) return false;
    }

    // 4. Universal Dual Search (Ticket ID, normalized phone, or client/barber name)
    if (searchQuery.trim() && !matchesUniversalBookingQuery(b, searchQuery)) {
      return false;
    }

    return true;
  });

  const isTerminalStatus = (status: AppointmentBooking['status']) =>
    ['completed', 'rejected', 'cancelled', 'no_show'].includes(status);

  const isBookingSlotPassedToday = (b: AppointmentBooking): boolean => {
    if (b.date !== todayStr) return false;
    const rawSlot = (b.timeSlot || '').trim();
    if (!rawSlot || rawSlot === 'FLEXIBLE') return false;
    const startMin = parseBookingStartMinutes(rawSlot);
    if (startMin >= 24 * 60) return false;
    const duration = Math.max(30, Number(b.totalDurationMinutes) || 60);
    return startMin + duration < nowMinutes;
  };

  // Chronological Partitioning for activeTab === 'today'
  const todayActiveQueue = visibleBookings
    .filter(
      (b) =>
        b.date === todayStr &&
        !isTerminalStatus(b.status) &&
        !isBookingSlotPassedToday(b)
    )
    .sort((a, b) => {
      const diff = parseBookingStartMinutes(a.timeSlot) - parseBookingStartMinutes(b.timeSlot);
      if (diff !== 0) return diff;
      return safeCompareAsc(a.createdAt, b.createdAt);
    });

  const futureUpcomingQueue = visibleBookings
    .filter((b) => b.date > todayStr && !isTerminalStatus(b.status))
    .sort((a, b) => {
      const dateCmp = safeCompareAsc(a.date, b.date);
      if (dateCmp !== 0) return dateCmp;
      const timeDiff = parseBookingStartMinutes(a.timeSlot) - parseBookingStartMinutes(b.timeSlot);
      if (timeDiff !== 0) return timeDiff;
      return safeCompareAsc(a.createdAt, b.createdAt);
    });

  const todayActiveIdSet = new Set(todayActiveQueue.map((b) => b.id));
  const futureUpcomingIdSet = new Set(futureUpcomingQueue.map((b) => b.id));

  const todayPastOrDoneQueue = visibleBookings
    .filter((b) => !todayActiveIdSet.has(b.id) && !futureUpcomingIdSet.has(b.id))
    .sort((a, b) => {
      const dateCmp = safeCompareDesc(a.date, b.date);
      if (dateCmp !== 0) return dateCmp;
      return parseBookingStartMinutes(b.timeSlot) - parseBookingStartMinutes(a.timeSlot);
    });

  const sortedArchiveBookings = [...visibleBookings].sort((a, b) => {
    const dateCmp = safeCompareDesc(a.date, b.date);
    if (dateCmp !== 0) return dateCmp;
    return parseBookingStartMinutes(b.timeSlot) - parseBookingStartMinutes(a.timeSlot);
  });

  const archiveSearchMatchesCount =
    activeTab === 'today' && searchQuery.trim()
      ? bookings.filter((b) => matchesUniversalBookingQuery(b, searchQuery)).length
      : 0;

  // KPI Calculations (Scoped strictly to own barber when role === 'barber')
  const kpiSourceBookings =
    session?.role === 'barber'
      ? bookings.filter(
          (b) =>
            b.barberId === session.barberId ||
            b.barberName.toLowerCase().includes(session.name.toLowerCase().split(' ')[0])
        )
      : bookings;
  const todayTickets = kpiSourceBookings.filter((b) => b.date === todayStr);
  const pendingCount = todayTickets.filter((b) =>
    ['pending', 'flexible_pending', 'pending_quote'].includes(b.status)
  ).length;
  const confirmedCount = todayTickets.filter((b) => b.status === 'confirmed').length;
  const rejectedCount = todayTickets.filter((b) => b.status === 'rejected').length;

  const dailyRevenue = session
    ? computeDailyCompletedRevenue(bookings, todayStr, session.role, session.barberId)
    : null;

  const activeSessionTone = getBarberIdentityTokens(
    session?.barberId === 'all' ? 'hassan' : session?.barberId
  );

  const backToSiteLabel = pickLang(lang, {
    ar: 'العودة للموقع الرئيسي',
    fr: 'Retour au site',
    amz: 'ⴰⵖⵓⵍ ⵖⵔ ⵓⵙⵉⵜ',
    en: 'Back to Site',
    es: 'Volver al sitio',
    zh: '返回主站',
    pt: 'Voltar ao site',
    de: 'Zurück zur Website',
    hi: 'मुख्य साइट पर लौटें',
  });

  return (
    <div
      dir={isRtl ? 'rtl' : 'ltr'}
      className="min-h-screen w-full max-w-full overflow-x-clip box-border bg-stone-50 dark:bg-[#0B0C10] text-slate-900 dark:text-zinc-100 flex flex-col font-body relative"
    >
      {/* Dedicated /admin Sticky Header */}
      <header className="sticky top-0 z-30 w-full max-w-full overflow-x-clip shadow-xs">
        {/* Subtle Per-Barber Identity Accent Line */}
        <div
          className="h-1.5 w-full transition-colors"
          style={{ backgroundColor: session ? activeSessionTone.accentHex : '#D97706' }}
        />

        <div
          className={`px-3 sm:px-6 lg:px-8 py-2.5 sm:py-4 box-border ${
            session && session.role !== 'caisse'
              ? activeSessionTone.headerBandClass
              : 'border-b border-stone-200 dark:border-zinc-800 bg-white dark:bg-[#141720]'
          }`}
        >
          <div className="w-full max-w-7xl mx-auto flex flex-col sm:flex-row sm:flex-wrap sm:items-center sm:justify-between gap-2.5 sm:gap-3 min-w-0">
            <div className="flex items-start sm:items-center gap-2.5 sm:gap-3 min-w-0 flex-1">
              <a
                href="/"
                onClick={(e) => {
                  e.preventDefault();
                  onClose();
                }}
                title={backToSiteLabel}
                aria-label={backToSiteLabel}
                className="flex-shrink-0 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-500/50"
              >
                <BrandMark variant="mark" className="w-9 h-9 sm:w-10 sm:h-10 flex-shrink-0" />
              </a>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap min-w-0">
                  <h1 className="text-sm sm:text-lg font-black text-zinc-900 dark:text-white font-display leading-tight break-words min-w-0">
                    {pickLang(lang, {
                      ar: 'فضاء الإدارة • صالون بومليك',
                      fr: 'ESPACE GESTION • SALON BOUMLIK',
                      amz: 'ⴰⵙⴰⵢⵔⴰⵔ ⵏ ⵓⵙⵡⵓⴷⴷⵓ • SALON BOUMLIK',
                      en: 'MANAGEMENT PORTAL • SALON BOUMLIK',
                      es: 'PANEL DE GESTIÓN • SALON BOUMLIK',
                      zh: '管理中心 • SALON BOUMLIK',
                      pt: 'PAINEL DE GESTÃO • SALON BOUMLIK',
                      de: 'VERWALTUNG • SALON BOUMLIK',
                      hi: 'प्रबंधन पोर्टल • SALON BOUMLIK',
                    })}
                  </h1>
                  {session && (
                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded-lg border inline-flex items-center gap-1 max-w-full min-w-0 ${activeSessionTone.badgeClass}`}>
                      <ShieldCheck className="w-3 h-3 shrink-0" />
                      <span className="truncate">
                        {session.name} (
                        {session.role === 'master'
                          ? pickLang(lang, {
                              ar: 'المشرف العام',
                              fr: 'Master Admin',
                              amz: 'ⴰⵏⵎⵀⴰⵍ',
                              en: 'Master Admin',
                              es: 'Admin Maestro',
                              zh: '总管理员',
                              pt: 'Admin Geral',
                              de: 'Hauptadmin',
                              hi: 'मुख्य व्यवस्थापक',
                            })
                          : session.role === 'caisse'
                            ? pickLang(lang, {
                                ar: 'لاكيس',
                                fr: 'Caisse',
                                amz: 'ⵍⴰⴽⵉⵙ',
                                en: 'Caisse',
                                es: 'Caja',
                                zh: '收银台',
                                pt: 'Caixa',
                                de: 'Kasse',
                                hi: 'कैश',
                              })
                            : pickLang(lang, {
                                ar: 'حلاق',
                                fr: 'Barbier',
                                amz: 'ⴰⵎⴽⵕⴰⴹ',
                                en: 'Barber',
                                es: 'Barbero',
                                zh: '理发师',
                                pt: 'Barbeiro',
                                de: 'Barbier',
                                hi: 'नाई',
                              })}
                        )
                      </span>
                    </span>
                  )}
                </div>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  {session?.role === 'master'
                    ? pickLang(lang, {
                        ar: 'الإدارة الشاملة للحجوزات وملاحظات الزبناء في الوقت الفعلي',
                        fr: 'Gestion globale des réservations & notes clients en temps réel',
                        amz: 'ⴰⵙⵡⵓⴷⴷⵓ ⴰⵎⴰⵜⴰⵢ ⵏ ⵉⵙⵉⵀⴰⵔⵏ ⴳ ⵡⴰⴽⵓⴷ ⴰⵏⵉⵍⴰⵡ',
                        en: 'Global real-time booking & client notes management',
                        es: 'Gestión global en tiempo real de reservas y notas',
                        zh: '实时全局预约与客户备注管理',
                        pt: 'Gestão global de marcações e notas em tempo real',
                        de: 'Globale Echtzeit-Verwaltung für Termine & Kundennotizen',
                        hi: 'रीयल-टाइम बुकिंग और ग्राहक नोट्स का संपूर्ण प्रबंधन',
                      })
                    : session?.role === 'caisse'
                      ? pickLang(lang, {
                          ar: 'صندوق لاكيس اليومي ومتابعة حجوزات الزبناء',
                          fr: 'Caisse quotidienne & suivi des rendez-vous du salon',
                          amz: 'ⵍⴰⴽⵉⵙ ⵏ ⵡⴰⵙⵙ ⴷ ⵉⵙⵉⵀⴰⵔⵏ',
                          en: 'Daily Caisse counter & salon booking tracking',
                          es: 'Caja diaria y seguimiento de citas del salón',
                          zh: '每日收银台与沙龙预约追踪',
                          pt: 'Caixa diário e acompanhamento das marcações do salão',
                          de: 'Tägliche Kasse & Terminübersicht des Salons',
                          hi: 'दैनिक कैश काउंटर और सैलून बुकिंग ट्रैकिंग',
                        })
                      : pickLang(lang, {
                          ar: `لوحة التحكم الشخصية: ${session?.name || 'الطاقم'}`,
                          fr: `Tableau de bord personnel : ${session?.name || 'vous'}`,
                          amz: `ⵜⴰⴼⵍⵡⵉⵜ ⵏⵏⴽ: ${session?.name || 'ⴽⵢⵢ'}`,
                          en: `Personal dashboard: ${session?.name || 'you'}`,
                          es: `Panel personal: ${session?.name || 'ti'}`,
                          zh: `个人控制台：${session?.name || '您'}`,
                          pt: `Painel pessoal: ${session?.name || 'equipa'}`,
                          de: `Persönliches Dashboard: ${session?.name || 'Sie'}`,
                          hi: `व्यक्तिगत डैशबोर्ड: ${session?.name || 'स्टाफ़'}`,
                        })}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 w-full sm:w-auto min-w-0">
              {session?.role === 'master' && (
                <button
                  type="button"
                  onClick={() => setIsMasterEntryRequestsOpen(true)}
                  className={`min-h-[36px] sm:min-h-[38px] px-2.5 sm:px-3 py-1.5 rounded-xl border text-[11px] sm:text-xs font-black inline-flex items-center gap-1.5 whitespace-nowrap transition-colors cursor-pointer shrink-0 ${
                    pendingEntryRequests.length > 0
                      ? 'bg-amber-100 hover:bg-amber-200 dark:bg-amber-500/20 dark:hover:bg-amber-500/30 border-amber-400 dark:border-amber-500/60 text-amber-950 dark:text-amber-200 shadow-2xs'
                      : 'bg-stone-100 hover:bg-stone-200 dark:bg-zinc-900 dark:hover:bg-zinc-800 border-stone-300 dark:border-zinc-700 text-zinc-700 dark:text-zinc-200'
                  }`}
                  title="طلبات تعديل وحذف وتحويل العمليات"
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
              {(session?.role === 'barber' || session?.role === 'master') && (() => {
                const ownId =
                  session.memberId || (session.role === 'master' ? 'hassan' : session.barberId);
                const activeMethod = barberBiometricsMap[ownId]?.preferredMethod || 'fingerprint';
                return (
                  <button
                    type="button"
                    onClick={() => setIsBarberSecurityModalOpen(true)}
                    className="min-h-[36px] sm:min-h-[38px] px-2.5 sm:px-3 py-1.5 rounded-xl bg-amber-50 hover:bg-amber-100 dark:bg-amber-500/15 dark:hover:bg-amber-500/25 border border-amber-200 dark:border-amber-500/35 text-amber-900 dark:text-amber-200 text-[11px] sm:text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors cursor-pointer shrink-0"
                    title={pickLang(lang, {
                      ar: 'إعدادات القفل بالبصمة أو الوجه',
                      fr: 'Sécurité Empreinte / Visage',
                      amz: 'ⵜⴰⵏⴼⵔⵓⵜ ⵏ ⵜⴱⴰⵚⵎⵜ ⵏⵖ ⵓⴷⵎ',
                      en: 'Fingerprint / Face ID Settings',
                      es: 'Ajustes Huella / Facial',
                      zh: '指纹 / 面部解锁设置',
                      pt: 'Definições Impressão Digital / Face ID',
                      de: 'Fingerabdruck / Face-ID Einstellungen',
                      hi: 'फ़िंगरप्रिंट / फेस लॉक सेटिंग्स',
                    })}
                  >
                    {activeMethod === 'face' ? (
                      <ScanFace className="w-3.5 h-3.5 shrink-0" />
                    ) : (
                      <Fingerprint className="w-3.5 h-3.5 shrink-0" />
                    )}
                    <span className="hidden sm:inline">
                      {pickLang(lang, {
                        ar: 'القفل والأمان',
                        fr: 'Sécurité & Biométrie',
                        amz: 'ⵜⴰⵏⴼⵔⵓⵜ',
                        en: 'Lock & Security',
                        es: 'Seguridad',
                        zh: '锁定与安全',
                        pt: 'Segurança',
                        de: 'Sicherheit',
                        hi: 'लॉक और सुरक्षा',
                      })}
                    </span>
                  </button>
                );
              })()}
              {session && (
                <button
                  type="button"
                  onClick={handleLogout}
                  className="min-h-[36px] sm:min-h-[38px] px-2.5 sm:px-3 py-1.5 rounded-xl bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-zinc-700 dark:text-zinc-300 text-[11px] sm:text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer shrink-0"
                  title={pickLang(lang, {
                    ar: 'تسجيل الخروج',
                    fr: 'Déconnexion',
                    amz: 'ⵓⴼⵓⵖ',
                    en: 'Logout',
                    es: 'Cerrar sesión',
                    zh: '退出登录',
                    pt: 'Terminar sessão',
                    de: 'Abmelden',
                    hi: 'लॉग आउट',
                  })}
                >
                  {pickLang(lang, {
                    ar: 'خروج',
                    fr: 'Déconnexion',
                    amz: 'ⵓⴼⵓⵖ',
                    en: 'Logout',
                    es: 'Salir',
                    zh: '退出',
                    pt: 'Sair',
                    de: 'Abmelden',
                    hi: 'बाहर निकलें',
                  })}
                </button>
              )}
              <a
                href="/"
                onClick={(e) => {
                  e.preventDefault();
                  onClose();
                }}
                className="min-h-[36px] sm:min-h-[38px] px-2.5 sm:px-3.5 py-1.5 rounded-xl bg-white hover:bg-stone-100 dark:bg-zinc-800 dark:hover:bg-zinc-700 border border-stone-300 dark:border-zinc-700 text-slate-800 dark:text-zinc-100 text-[11px] sm:text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors cursor-pointer shadow-2xs shrink-0"
              >
                <Home className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                <span>{backToSiteLabel}</span>
              </a>
            </div>
          </div>
        </div>
      </header>

      {/* SECURE PIN SCREEN (Password input type, no exposed PINs in placeholder) */}
      {!session ? (
        <main className="flex-1 flex items-center justify-center p-4 sm:p-8">
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-[#141720] border border-stone-200 dark:border-zinc-800 shadow-lg p-7 sm:p-10 text-center space-y-6">
            <div className="w-16 h-16 rounded-2xl bg-stone-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 mx-auto flex items-center justify-center text-amber-600 dark:text-amber-400 shadow-md">
              <Lock className="w-8 h-8" />
            </div>

            <div className="space-y-1">
              <h3 className="text-xl font-bold text-zinc-900 dark:text-white">
                {pickLang(lang, {
                  ar: 'فضاء الطاقم والإدارة',
                  fr: 'Espace Staff & Direction',
                  amz: 'ⴰⵙⴰⵢⵔⴰⵔ ⵏ ⵜⵔⴰⴱⴱⵓⵜ',
                  en: 'Staff & Management Access',
                  es: 'Acceso Personal y Dirección',
                  zh: '员工与管理入口',
                  pt: 'Acesso Equipa e Direção',
                  de: 'Team- & Verwaltungszugang',
                  hi: 'स्टाफ़ और प्रबंधन प्रवेश',
                })}
              </h3>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                {pickLang(lang, {
                  ar: 'دخول مؤمن لفريق صالون بومليك. أدخل رمزك السري (PIN) — حسابات الحلاقين تُفتح فورياً.',
                  fr: "Accès sécurisé pour l'équipe Salon Boumlik. Entrez votre PIN (ouverture instantanée pour les barbiers).",
                  amz: 'ⴰⴽⵛⵓⵎ ⵉⵜⵜⵓⵃⴹⴰⵏ ⵉ ⵜⵔⴰⴱⴱⵓⵜ ⵏ Salon Boumlik. ⵙⴽⵛⵎ ⵓⵟⵟⵓⵏ ⵏⵏⴽ.',
                  en: 'Secured access for Salon Boumlik team. Enter your PIN (barbers unlock instantly).',
                  es: 'Acceso seguro para el equipo de Salon Boumlik. Ingresa tu PIN (apertura inmediata para barberos).',
                  zh: 'Salon Boumlik 团队安全入口。请输入 PIN 码（理发师可立即解锁）。',
                  pt: 'Acesso seguro para a equipa Salon Boumlik. Introduza o seu PIN (abertura imediata para barbeiros).',
                  de: 'Sicherer Zugang für das Salon Boumlik Team. PIN eingeben (Barbiere sofort entsperrt).',
                  hi: 'Salon Boumlik टीम के लिए सुरक्षित प्रवेश। अपना PIN दर्ज करें (नाई तुरंत अनलॉक होंगे)।',
                })}
              </p>
            </div>

            <form onSubmit={handlePinSubmit} className="space-y-4">
              <div>
                <input
                  type="password"
                  value={pinInput}
                  disabled={pinLockSecondsLeft > 0}
                  onChange={(e) => {
                    if (pinThrottle.lockedUntilMs > Date.now() || pinLockSecondsLeft > 0) {
                      return;
                    }
                    const nextVal = e.target.value;
                    setPinInput(nextVal);
                    setPinError(false);
                    setBiometricLoginError('');

                    const clean = nextVal.trim();
                    if (clean.length >= 3) {
                      const matched = authenticateStaffPin(clean, barberRoster);
                      if (matched && matched.role === 'barber') {
                        const hasLongerPinCollision =
                          barberRoster.some(
                            (m) =>
                              m.status !== 'archived' &&
                              m.id !== matched.memberId &&
                              Boolean(m.pin) &&
                              m.pin.length > clean.length &&
                              m.pin.startsWith(clean)
                          ) ||
                          ('0635392503'.startsWith(clean) && clean.length < 10);

                        if (!hasLongerPinCollision) {
                          completeStaffLogin(matched);
                        }
                      }
                    }
                  }}
                  placeholder="••••"
                  className="w-full text-center text-2xl font-mono tracking-widest bg-white dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-800 rounded-xl px-4 py-3 text-zinc-900 dark:text-white placeholder-zinc-400 dark:placeholder-zinc-600 focus:outline-none focus:border-amber-500 disabled:opacity-60 disabled:cursor-not-allowed"
                  autoFocus
                  required
                />
              </div>

              {(pinError || pinLockSecondsLeft > 0) && (
                <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-500/40 text-red-700 dark:text-red-300 text-xs flex items-center justify-center gap-1.5">
                  <AlertCircle className="w-4 h-4 text-red-500 dark:text-red-400 flex-shrink-0" />
                  <span>
                    {pinLockSecondsLeft > 0
                      ? pickLang(lang, {
                          ar: `تم تجاوز عدد المحاولات. يرجى الانتظار ${pinLockSecondsLeft} ثانية ثم إعادة المحاولة.`,
                          fr: `Trop de tentatives. Veuillez patienter ${pinLockSecondsLeft} secondes avant de réessayer.`,
                          amz: `ⴳⴳⵓⵜⵏⵜ ⵜⵉⵔⵎⵉⵜⵉⵏ. ⵔⴰⵊⵓ ${pinLockSecondsLeft} ⵏ ⵜⵙⵉⵏⵉⵏ.`,
                          en: `Too many failed attempts. Please wait ${pinLockSecondsLeft}s before trying again.`,
                          es: `Demasiados intentos. Espera ${pinLockSecondsLeft}s antes de volver a intentar.`,
                          zh: `尝试次数过多，请等待 ${pinLockSecondsLeft} 秒后重试。`,
                          pt: `Demasiadas tentativas. Aguarde ${pinLockSecondsLeft}s antes de tentar novamente.`,
                          de: `Zu viele Fehlversuche. Bitte ${pinLockSecondsLeft}s warten.`,
                          hi: `बहुत अधिक विफल प्रयास। कृपया पुनः प्रयास से पहले ${pinLockSecondsLeft} सेकंड प्रतीक्षा करें।`,
                        })
                      : pickLang(lang, {
                          ar: 'رمز PIN غير صحيح. حاول مجدداً.',
                          fr: 'Code PIN invalide. Veuillez réessayer.',
                          amz: 'ⵓⵟⵟⵓⵏ PIN ⵓⵔ ⵉⵖⵓⴷⴰ. ⴰⵔⵎ ⴷⴰⵖ.',
                          en: 'Invalid PIN code. Please try again.',
                          es: 'Código PIN inválido. Inténtalo de nuevo.',
                          zh: 'PIN 码无效，请重试。',
                          pt: 'Código PIN inválido. Tente novamente.',
                          de: 'Ungültiger PIN-Code. Bitte erneut versuchen.',
                          hi: 'अमान्य PIN कोड। कृपया पुनः प्रयास करें।',
                        })}
                  </span>
                </div>
              )}

              <button
                type="submit"
                disabled={pinLockSecondsLeft > 0}
                className="w-full py-3 rounded-xl bg-amber-600 hover:bg-amber-500 dark:bg-amber-500 dark:hover:bg-amber-400 disabled:opacity-50 disabled:cursor-not-allowed text-white dark:text-black font-black text-sm transition-colors shadow-lg shadow-amber-500/20 cursor-pointer"
              >
                {pickLang(lang, {
                  ar: 'الدخول إلى لوحة التحكم',
                  fr: 'Connexion au Tableau de Bord',
                  amz: 'ⴰⴽⵛⵓⵎ ⵖⵔ ⵜⴼⵍⵡⵉⵜ',
                  en: 'Sign In to Dashboard',
                  es: 'Entrar al Panel',
                  zh: '登录控制台',
                  pt: 'Entrar no Painel',
                  de: 'Im Dashboard anmelden',
                  hi: 'डैशबोर्ड में साइन इन करें',
                })}
              </button>
            </form>

            {(() => {
              const enrolledBarbers = barberRoster
                .filter((member) => {
                  if (member.status === 'archived') return false;
                  if (member.role !== 'barber' && member.role !== 'master') return false;
                  const rec = barberBiometricsMap[member.id];
                  return Boolean(rec && rec.credentialIdB64 && rec.quickUnlockEnabled !== false);
                })
                .sort((a, b) => {
                  if (a.role === 'master' && b.role !== 'master') return -1;
                  if (b.role === 'master' && a.role !== 'master') return 1;
                  return 0;
                });
              if (enrolledBarbers.length === 0) return null;

              return (
                <div className="pt-4 border-t border-stone-200 dark:border-zinc-800 space-y-2.5 text-start">
                  <div className="flex items-center justify-between text-[11px] font-bold text-zinc-500 dark:text-zinc-400">
                    <span>
                      {pickLang(lang, {
                        ar: 'الدخول السريع المفعّل على هذا الجهاز:',
                        fr: 'Accès biométrique activé sur cet appareil :',
                        amz: 'ⴰⴽⵛⵓⵎ ⴰⵔⵓⵔⴰⴷ ⵉⵙⵡⵓⵔⵉⵏ ⴳ ⵡⴰⵍⵍⴰⵍ :',
                        en: 'Quick biometric unlock on this device:',
                        es: 'Desbloqueo biométrico en este dispositivo:',
                        zh: '此设备已启用的快速生物识别解锁：',
                        pt: 'Desbloqueio biométrico rápido neste dispositivo:',
                        de: 'Biometrische Schnellentsperrung auf diesem Gerät:',
                        hi: 'इस डिवाइस पर त्वरित बायोमेट्रिक अनलॉक:',
                      })}
                    </span>
                  </div>

                  <div className="space-y-2">
                    {enrolledBarbers.map((member) => {
                      const rec = barberBiometricsMap[member.id];
                      const activeMethod: BiometricMethod = rec?.preferredMethod || 'fingerprint';
                      const tone = getBarberIdentityTokens(member.id, member.nameAr);
                      const isBusy = biometricLoginBusyId === member.id;
                      const isFace = activeMethod === 'face';

                      return (
                        <div
                          key={member.id}
                          className={`p-2 rounded-xl border flex items-center justify-between gap-2 ${tone.softSurfaceClass}`}
                        >
                          <button
                            type="button"
                            disabled={biometricLoginBusyId !== null}
                            onClick={() => handleBiometricBarberSignIn(member.id)}
                            className="flex-1 min-h-[38px] px-2.5 py-1.5 rounded-lg bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-700 hover:border-amber-500 text-zinc-900 dark:text-white font-black text-xs flex items-center justify-center gap-2 cursor-pointer transition-all disabled:opacity-60"
                          >
                            {isBusy ? (
                              <RefreshCw className="w-4 h-4 animate-spin text-amber-600" />
                            ) : isFace ? (
                              <ScanFace className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                            ) : (
                              <Fingerprint className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                            )}
                            <span className="truncate">
                              {isFace
                                ? pickLang(lang, {
                                    ar: `الدخول بالوجه — ${member.nameAr}`,
                                    fr: `Visage (Face ID) — ${member.nameFr}`,
                                    amz: `ⴰⴽⴰⵣ ⵏ ⵡⵓⴷⵎ — ${member.nameAr}`,
                                    en: `Face ID — ${member.nameEn || member.nameFr}`,
                                    es: `Facial — ${member.nameFr}`,
                                    zh: `面部解锁 — ${member.nameEn || member.nameFr}`,
                                    pt: `Face ID — ${member.nameFr}`,
                                    de: `Face ID — ${member.nameFr}`,
                                    hi: `फेस आईडी — ${member.nameEn || member.nameFr}`,
                                  })
                                : pickLang(lang, {
                                    ar: `الدخول بالبصمة — ${member.nameAr}`,
                                    fr: `Empreinte — ${member.nameFr}`,
                                    amz: `ⵜⴰⴱⴰⵚⵎⵜ — ${member.nameAr}`,
                                    en: `Fingerprint — ${member.nameEn || member.nameFr}`,
                                    es: `Huella — ${member.nameFr}`,
                                    zh: `指纹解锁 — ${member.nameEn || member.nameFr}`,
                                    pt: `Impressão Digital — ${member.nameFr}`,
                                    de: `Fingerabdruck — ${member.nameFr}`,
                                    hi: `फ़िंगरप्रिंट — ${member.nameEn || member.nameFr}`,
                                  })}
                            </span>
                            {member.role === 'master' && (
                              <span className="px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-500/20 text-amber-800 dark:text-amber-300 text-[10px] font-bold shrink-0">
                                {pickLang(lang, {
                                  ar: 'المشرف العام',
                                  fr: 'Admin',
                                  amz: 'ⴰⵏⴱⴷⴰⴷ',
                                  en: 'Master',
                                  es: 'Admin',
                                  zh: '总管理',
                                  pt: 'Admin',
                                  de: 'Admin',
                                  hi: 'मुख्य',
                                })}
                              </span>
                            )}
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              setBarberBiometricMethod(
                                member.id,
                                isFace ? 'fingerprint' : 'face'
                              )
                            }
                            className="min-h-[38px] px-2.5 py-1.5 rounded-lg bg-stone-100 hover:bg-stone-200 dark:bg-zinc-800 dark:hover:bg-zinc-700 border border-stone-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-200 text-[11px] font-bold flex items-center gap-1 shrink-0 cursor-pointer"
                            title={pickLang(lang, {
                              ar: 'التبديل بين البصمة والتعرف على الوجه',
                              fr: 'Basculer entre Empreinte et Visage',
                              amz: 'ⵙⵏⴼⵍ ⴳⵔ ⵜⴱⴰⵚⵎⵜ ⴷ ⵡⵓⴷⵎ',
                              en: 'Switch between Fingerprint & Face ID',
                              es: 'Cambiar entre Huella y Facial',
                              zh: '在指纹和面部识别间切换',
                              pt: 'Alternar entre Impressão Digital e Face ID',
                              de: 'Zwischen Fingerabdruck & Face ID wechseln',
                              hi: 'फ़िंगरप्रिंट और फेस आईडी के बीच स्विच करें',
                            })}
                          >
                            {isFace ? (
                              <Fingerprint className="w-3.5 h-3.5" />
                            ) : (
                              <ScanFace className="w-3.5 h-3.5" />
                            )}
                            <span>
                              {isFace
                                ? pickLang(lang, {
                                    ar: 'البصمة',
                                    fr: 'Empreinte',
                                    amz: 'ⵜⴰⴱⴰⵚⵎⵜ',
                                    en: 'Finger',
                                    es: 'Huella',
                                    zh: '指纹',
                                    pt: 'Digital',
                                    de: 'Finger',
                                    hi: 'फ़िंगर',
                                  })
                                : pickLang(lang, {
                                    ar: 'الوجه',
                                    fr: 'Visage',
                                    amz: 'ⵓⴷⵎ',
                                    en: 'Face',
                                    es: 'Facial',
                                    zh: '面部',
                                    pt: 'Rosto',
                                    de: 'Gesicht',
                                    hi: 'फेस',
                                  })}
                            </span>
                          </button>
                        </div>
                      );
                    })}
                  </div>

                  {biometricLoginError && (
                    <div className="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/35 border border-rose-200 dark:border-rose-500/40 text-rose-700 dark:text-rose-300 text-[11px] font-semibold flex items-start gap-1.5">
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>{biometricLoginError}</span>
                    </div>
                  )}
                </div>
              );
            })()}
          </div>
        </main>
      ) : (
        /* AUTHENTICATED STAFF DASHBOARD */
        <main className="flex-1 w-full max-w-7xl mx-auto min-w-0 overflow-x-clip box-border px-3 sm:px-6 lg:px-8 py-4 sm:py-6 lg:py-8 pb-24 space-y-5 sm:space-y-6">

            {/* DAILY REVENUE SUMMARY CARD (Shown for Master Admin on Bookings tab only — clean Caisse-first for barbers) */}
            {dailyRevenue && session.role === 'master' && workspaceSection === 'bookings' && (
              <div className="p-3.5 sm:p-5 rounded-2xl max-w-full min-w-0 overflow-x-clip bg-emerald-50/80 dark:bg-gradient-to-br dark:from-emerald-950/35 dark:via-zinc-900/95 dark:to-zinc-950 border border-emerald-200 dark:border-emerald-500/35">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 min-w-0">
                  <div className="flex items-start sm:items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-emerald-100 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/30 flex items-center justify-center text-emerald-700 dark:text-emerald-400 flex-shrink-0">
                      <TrendingUp className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-sm sm:text-base font-black text-zinc-900 dark:text-white">
                          {pickLang(lang, {
                            ar: 'الأرباح اليومية',
                            fr: 'Revenus du Jour',
                            amz: 'ⵉⴽⵛⵓⵎⵏ ⵏ ⵡⴰⵙⵙ',
                            en: 'Daily Revenue',
                            es: 'Ingresos Diarios',
                            zh: '今日营收',
                            pt: 'Receita Diária',
                            de: 'Tagesumsatz',
                            hi: 'दैनिक आय',
                          })}
                        </h3>
                        <span className="text-[11px] font-mono text-emerald-700 dark:text-emerald-400 tabular-nums">
                          {formatDateDMY(todayStr)}
                        </span>
                      </div>
                      <p className="text-[11px] text-zinc-600 dark:text-zinc-400 mt-0.5">
                        {session.role === 'master'
                          ? pickLang(lang, {
                              ar: 'إجمالي مداخيل المواعيد المكتملة اليوم بناءً على الخدمات المختارة في نموذج الحجز',
                              fr: 'Total des rendez-vous terminés aujourd’hui selon les prestations choisies',
                              amz: 'ⴰⵎⵖⵔⵓⴷ ⵏ ⵉⵙⵉⵀⴰⵔⵏ ⵉⵙⵎⴷⵏ ⴰⵙⵙⴰ',
                              en: 'Total completed booking revenue today based on selected services',
                              es: 'Ingresos totales de citas completadas hoy según los servicios elegidos',
                              zh: '今日已完成预约服务总营收',
                              pt: 'Total das marcações concluídas hoje segundo os serviços escolhidos',
                              de: 'Gesamtumsatz abgeschlossener Termine heute basierend auf gewählten Leistungen',
                              hi: 'चयनित सेवाओं के आधार पर आज पूर्ण हुई बुकिंग की कुल आय',
                            })
                          : pickLang(lang, {
                              ar: `مداخيل مواعيدك المكتملة اليوم (${session.name}) بناءً على الخدمات المنجزة`,
                              fr: `Revenus de vos RDV terminés aujourd’hui (${session.name})`,
                              amz: `ⵉⴽⵛⵓⵎⵏ ⵏ ⵉⵙⵉⵀⴰⵔⵏ ⵏⵏⴽ ⴰⵙⵙⴰ (${session.name})`,
                              en: `Your completed appointment revenue today (${session.name})`,
                              es: `Tus ingresos de citas completadas hoy (${session.name})`,
                              zh: `您今日已完成预约营收 (${session.name})`,
                              pt: `A sua receita de marcações concluídas hoje (${session.name})`,
                              de: `Ihr Umsatz aus abgeschlossenen Terminen heute (${session.name})`,
                              hi: `आज आपकी पूर्ण हुई बुकिंग आय (${session.name})`,
                            })}
                      </p>
                    </div>
                  </div>

                  <div className="sm:text-end flex sm:flex-col items-baseline sm:items-end justify-between gap-2 pt-2 sm:pt-0 border-t sm:border-t-0 border-emerald-200 dark:border-emerald-500/15">
                    <div className="text-2xl sm:text-3xl font-black text-zinc-900 dark:text-white font-mono tabular-nums tracking-tight">
                      {dailyRevenue.servicesRevenueMAD.toLocaleString('en-US')}{' '}
                      <span className="text-xs sm:text-sm font-bold text-emerald-700 dark:text-emerald-400">MAD</span>
                    </div>
                    <div className="text-[11px] text-zinc-700 dark:text-zinc-300 font-mono tabular-nums">
                      {dailyRevenue.completedCount}{' '}
                      {pickLang(lang, {
                        ar: 'مواعيد مكتملة',
                        fr: 'RDV terminés',
                        amz: 'ⵉⵙⵉⵀⴰⵔⵏ ⵉⵙⵎⴷⵏ',
                        en: 'completed',
                        es: 'completadas',
                        zh: '已完成',
                        pt: 'concluídas',
                        de: 'abgeschlossen',
                        hi: 'पूर्ण',
                      })}{' '}
                      · {dailyRevenue.servicesCount}{' '}
                      {pickLang(lang, {
                        ar: 'خدمات منجزة',
                        fr: 'prestations',
                        amz: 'ⵜⵉⵡⵓⵔⵉⵡⵉⵏ',
                        en: 'services',
                        es: 'servicios',
                        zh: '项服务',
                        pt: 'serviços',
                        de: 'Leistungen',
                        hi: 'सेवाएं',
                      })}
                      {dailyRevenue.netCollectedMAD !== dailyRevenue.servicesRevenueMAD && (
                        <span className="text-emerald-700 dark:text-emerald-300">
                          {' '}·{' '}
                          {pickLang(lang, {
                            ar: 'الصافي',
                            fr: 'Net',
                            amz: 'ⴰⵣⴷⴷⴰⴳ',
                            en: 'Net',
                            es: 'Neto',
                            zh: '净额',
                            pt: 'Líquido',
                            de: 'Netto',
                            hi: 'शुद्ध',
                          })}
                          : {dailyRevenue.netCollectedMAD.toLocaleString('en-US')} MAD
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {dailyRevenue.topServices.length > 0 && (
                  <div className="mt-3 pt-2.5 border-t border-emerald-200 dark:border-emerald-500/15 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-zinc-700 dark:text-zinc-300">
                    <span className="text-emerald-700 dark:text-emerald-400 font-bold flex items-center gap-1">
                      <Scissors className="w-3.5 h-3.5" />
                      <span>
                        {pickLang(lang, {
                          ar: 'الخدمات المكتملة اليوم:',
                          fr: 'Prestations réalisées aujourd’hui :',
                          amz: 'ⵜⵉⵡⵓⵔⵉⵡⵉⵏ ⵏ ⵡⴰⵙⵙⴰ:',
                          en: 'Services completed today:',
                          es: 'Servicios completados hoy:',
                          zh: '今日已完成服务：',
                          pt: 'Serviços concluídos hoje:',
                          de: 'Heute abgeschlossene Leistungen:',
                          hi: 'आज पूर्ण हुई सेवाएं:',
                        })}
                      </span>
                    </span>
                    {dailyRevenue.topServices.slice(0, 4).map((srv, idx) => (
                      <span key={srv.name} className="inline-flex items-center gap-1">
                        {idx > 0 && <span className="text-zinc-400 dark:text-zinc-600" aria-hidden="true">·</span>}
                        <span className="font-semibold text-zinc-900 dark:text-white">{srv.name}</span>
                        <span className="font-mono text-zinc-600 dark:text-zinc-400 tabular-nums">
                          ({srv.count}× · {srv.revenue} MAD)
                        </span>
                      </span>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Enterprise Workspace Navigation Tabs (4 clear scannable hubs for Master Admin; streamlined Caisse-first tabs untouched for Barbers & Caisse) */}
            {session.role === 'master' ? (() => {
              const masterGroup: 'hub' | 'finance' | 'operations' | 'team_config' =
                workspaceSection === 'hub' || workspaceSection === 'site_brand_studio'
                  ? 'hub'
                  : ['caisse', 'analytics', 'summary'].includes(workspaceSection)
                  ? 'finance'
                  : ['credits', 'pricing', 'staff', 'profile', 'schedules', 'shifts'].includes(workspaceSection)
                  ? 'team_config'
                  : 'operations';

              const liveQueueCount = getLiveQueueBookings(
                bookings,
                todayStr,
                session.role,
                session.barberId,
                'all'
              ).length;
              const waitingCount = waitlistEntries.filter((w) => w.status === 'waiting').length;
              const pendingShiftCount = shiftRequests.filter((r) => r.status === 'pending').length;
              const openManualDebtorsCount = manualCredits.filter(
                (r) => getEffectiveManualCreditRemaining(r) > 0
              ).length;
              const openCaisseCreditsCount = caisseEntries.filter(
                (e) => getEffectiveCaisseCreditRemaining(e) > 0
              ).length;
              const openDisputesCount = creditDisputes.filter(
                (d) => d.status !== 'resolved'
              ).length;
              const totalOpenCreditsCount =
                openManualDebtorsCount + openCaisseCreditsCount + openDisputesCount;

              return (
                <div className="space-y-2.5 pb-3 border-b border-zinc-200 dark:border-zinc-800 max-w-full min-w-0">
                  {/* 4 Scannable Primary Master Workspace Sections */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 max-w-full min-w-0">
                    <button
                      type="button"
                      onClick={() => setWorkspaceSection('hub')}
                      className={`min-h-[44px] min-w-0 px-3 sm:px-3.5 py-2 rounded-xl text-xs font-black flex items-center justify-between gap-2 transition-all cursor-pointer border ${
                        masterGroup === 'hub'
                          ? 'bg-slate-900 dark:bg-amber-500 text-white dark:text-zinc-950 border-slate-900 dark:border-amber-400 shadow-sm'
                          : 'bg-white dark:bg-zinc-900 text-slate-800 dark:text-zinc-200 border-zinc-200 dark:border-zinc-800 hover:bg-amber-50/70 dark:hover:bg-zinc-800'
                      }`}
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <LayoutGrid className="w-4 h-4 shrink-0" />
                        <span className="truncate">
                          {pickLang(lang, {
                            ar: 'مركز التحكم',
                            fr: 'Centre Admin',
                            amz: 'ⴰⵎⵎⴰⵙ Admin',
                            en: 'Admin Hub',
                            es: 'Centro Admin',
                            zh: '管理控制中心',
                            pt: 'Centro Admin',
                            de: 'Admin-Hub',
                            hi: 'एडमिन हब',
                          })}
                        </span>
                      </span>
                      <ShieldCheck className="w-3.5 h-3.5 opacity-80 shrink-0" />
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        if (masterGroup !== 'finance') setWorkspaceSection('caisse');
                      }}
                      className={`min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-black flex items-center justify-between gap-2 transition-all cursor-pointer border ${
                        masterGroup === 'finance'
                          ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm'
                          : 'bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-200 border-zinc-200 dark:border-zinc-800 hover:bg-emerald-50/70 dark:hover:bg-zinc-800'
                      }`}
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <Wallet className="w-4 h-4 shrink-0" />
                        <span className="truncate">
                          {pickLang(lang, {
                            ar: 'لاكيس والحسابات',
                            fr: 'Caisse & Comptes',
                            amz: 'ⵍⴰⴽⵉⵙ & ⵉⵙⵉⴹⴰⵏ',
                            en: 'Caisse & Drawer',
                            es: 'Caja y Cuentas',
                            zh: '收银台与账务',
                            pt: 'Caixa e Contas',
                            de: 'Kasse & Konten',
                            hi: 'कैश और खाते',
                          })}
                        </span>
                      </span>
                      <span className="text-[10px] opacity-80 font-mono shrink-0">MAD</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        if (masterGroup !== 'operations') setWorkspaceSection('bookings');
                      }}
                      className={`min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-black flex items-center justify-between gap-2 transition-all cursor-pointer border ${
                        masterGroup === 'operations'
                          ? 'bg-amber-600 dark:bg-amber-500 text-white dark:text-zinc-950 border-amber-600 dark:border-amber-400 shadow-sm'
                          : 'bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-200 border-zinc-200 dark:border-zinc-800 hover:bg-amber-50/70 dark:hover:bg-zinc-800'
                      }`}
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <CalendarDays className="w-4 h-4 shrink-0" />
                        <span className="truncate">
                          {pickLang(lang, {
                            ar: 'الحجوزات والزبناء',
                            fr: 'RDV & Clients',
                            amz: 'ⵉⵙⵉⵀⴰⵔⵏ & ⵉⵎⵣⴷⴰⵖⵏ',
                            en: 'Bookings & Queue',
                            es: 'Citas y Clientes',
                            zh: '预约与客户',
                            pt: 'Marcações e Clientes',
                            de: 'Termine & Kunden',
                            hi: 'बुकिंग और ग्राहक',
                          })}
                        </span>
                      </span>
                      <span className="px-1.5 py-0.5 rounded-full text-[10px] font-mono bg-black/10 dark:bg-white/10 shrink-0">
                        {todayTickets.length}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        if (masterGroup !== 'team_config') setWorkspaceSection('credits');
                      }}
                      className={`min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-black flex items-center justify-between gap-2 transition-all cursor-pointer border ${
                        masterGroup === 'team_config'
                          ? 'bg-orange-600 text-white border-orange-600 shadow-sm'
                          : 'bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-200 border-zinc-200 dark:border-zinc-800 hover:bg-orange-50/70 dark:hover:bg-zinc-800'
                      }`}
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <CreditCard className="w-4 h-4 shrink-0" />
                        <span className="truncate">
                          {pickLang(lang, {
                            ar: 'الكريدي، الطاقم وQR',
                            fr: 'Crédits, Équipe & QR',
                            amz: 'ⴰⴽⵔⵉⴷⵉ, ⵜⴰⵔⴰⴱⴱⵓⵜ & QR',
                            en: 'Credits, Team & QR',
                            es: 'Créditos, Equipo y QR',
                            zh: '赊账、团队与QR',
                            pt: 'Fiados, Equipa e QR',
                            de: 'Kredite, Team & QR',
                            hi: 'उधार, टीम व QR',
                          })}
                        </span>
                      </span>
                      {totalOpenCreditsCount > 0 && (
                        <span className="px-1.5 py-0.5 rounded-full text-[10px] font-mono bg-orange-500 text-white shrink-0">
                          {totalOpenCreditsCount}
                        </span>
                      )}
                    </button>
                  </div>

                  {/* Quick Direct Jump Bar inside Hub or Sub-Tabs for Active Group */}
                  {masterGroup === 'hub' ? (
                    <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-stretch sm:items-center gap-1.5 p-2 rounded-xl max-w-full min-w-0 bg-zinc-100/80 dark:bg-zinc-900/70 border border-zinc-200 dark:border-zinc-800">
                      <button
                        type="button"
                        onClick={() => setWorkspaceSection('credits')}
                        className="min-h-[36px] min-w-0 px-2.5 sm:px-3 py-1.5 rounded-lg text-[11px] sm:text-xs font-bold flex items-center gap-1.5 text-start cursor-pointer bg-white dark:bg-zinc-950 text-orange-700 dark:text-orange-300 border border-orange-200 dark:border-orange-500/40 hover:border-orange-400"
                      >
                        <CreditCard className="w-3.5 h-3.5 shrink-0" />
                        <span className="min-w-0 line-clamp-2 break-words leading-tight">
                          {pickLang(lang, {
                            ar: 'سجل الكريدي',
                            fr: 'Crédits clients',
                            amz: 'ⴰⴽⵔⵉⴷⵉ',
                            en: 'Client Credits',
                            es: 'Créditos',
                            zh: '客户赊账',
                            pt: 'Fiados',
                            de: 'Kredite',
                            hi: 'उधार बही',
                          })}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setWorkspaceSection('caisse')}
                        className="min-h-[36px] min-w-0 px-2.5 sm:px-3 py-1.5 rounded-lg text-[11px] sm:text-xs font-bold flex items-center gap-1.5 text-start cursor-pointer bg-white dark:bg-zinc-950 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/40 hover:border-emerald-400"
                      >
                        <Wallet className="w-3.5 h-3.5 shrink-0" />
                        <span className="min-w-0 line-clamp-2 break-words leading-tight">
                          {pickLang(lang, {
                            ar: 'صندوق لاكيس',
                            fr: 'Caisse',
                            amz: 'ⵍⴰⴽⵉⵙ',
                            en: 'Caisse Drawer',
                            es: 'Caja',
                            zh: '收银台',
                            pt: 'Caixa',
                            de: 'Kasse',
                            hi: 'कैश',
                          })}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setWorkspaceSection('bookings')}
                        className="min-h-[36px] min-w-0 px-2.5 sm:px-3 py-1.5 rounded-lg text-[11px] sm:text-xs font-bold flex items-center gap-1.5 text-start cursor-pointer bg-white dark:bg-zinc-950 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-500/40 hover:border-amber-400"
                      >
                        <CalendarDays className="w-3.5 h-3.5 shrink-0" />
                        <span className="min-w-0 line-clamp-2 break-words leading-tight">
                          {pickLang(lang, {
                            ar: 'الحجوزات',
                            fr: 'Réservations',
                            amz: 'ⵉⵙⵉⵀⴰⵔⵏ',
                            en: 'Bookings',
                            es: 'Reservas',
                            zh: '预约管理',
                            pt: 'Marcações',
                            de: 'Termine',
                            hi: 'बुकिंग',
                          })}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setWorkspaceSection('staff')}
                        className="min-h-[36px] min-w-0 px-2.5 sm:px-3 py-1.5 rounded-lg text-[11px] sm:text-xs font-bold flex items-center gap-1.5 text-start cursor-pointer bg-white dark:bg-zinc-950 text-slate-800 dark:text-zinc-200 border border-zinc-200 dark:border-zinc-700 hover:border-blue-400"
                      >
                        <QrCode className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                        <span className="min-w-0 line-clamp-2 break-words leading-tight">
                          {pickLang(lang, {
                            ar: 'الحلاقون وQR',
                            fr: 'Barbiers & QR',
                            amz: 'ⵉⵎⴽⵕⴰⴹⵏ & QR',
                            en: 'Barbers & QR',
                            es: 'Barberos y QR',
                            zh: '理发师与二维码',
                            pt: 'Barbeiros e QR',
                            de: 'Friseure & QR',
                            hi: 'नाई और QR',
                          })}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setWorkspaceSection('pricing')}
                        className="min-h-[36px] min-w-0 px-2.5 sm:px-3 py-1.5 rounded-lg text-[11px] sm:text-xs font-bold flex items-center gap-1.5 text-start cursor-pointer bg-white dark:bg-zinc-950 text-slate-800 dark:text-zinc-200 border border-zinc-200 dark:border-zinc-700 hover:border-amber-400"
                      >
                        <Tag className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                        <span className="min-w-0 line-clamp-2 break-words leading-tight">
                          {pickLang(lang, {
                            ar: 'الأثمنة والخدمات',
                            fr: 'Tarifs',
                            amz: 'ⴰⵜⵉⴳⵏ',
                            en: 'Prices',
                            es: 'Precios',
                            zh: '价目表',
                            pt: 'Preços',
                            de: 'Preise',
                            hi: 'कीमतें',
                          })}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setWorkspaceSection('schedules')}
                        className="min-h-[36px] min-w-0 px-2.5 sm:px-3 py-1.5 rounded-lg text-[11px] sm:text-xs font-bold flex items-center gap-1.5 text-start cursor-pointer bg-white dark:bg-zinc-950 text-slate-800 dark:text-zinc-200 border border-zinc-200 dark:border-zinc-700 hover:border-amber-400"
                      >
                        <Clock className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                        <span className="min-w-0 line-clamp-2 break-words leading-tight">
                          {pickLang(lang, {
                            ar: 'أوقات العمل',
                            fr: 'Horaires',
                            amz: 'ⵉⴽⵓⴷⵏ',
                            en: 'Schedules',
                            es: 'Horarios',
                            zh: '营业时间',
                            pt: 'Horários',
                            de: 'Zeiten',
                            hi: 'कार्य समय',
                          })}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setWorkspaceSection('booking_tracking_config')}
                        className="min-h-[36px] min-w-0 px-2.5 sm:px-3 py-1.5 rounded-lg text-[11px] sm:text-xs font-bold flex items-center gap-1.5 text-start cursor-pointer bg-white dark:bg-zinc-950 text-slate-800 dark:text-zinc-200 border border-zinc-200 dark:border-zinc-700 hover:border-amber-400"
                      >
                        <Sliders className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                        <span className="min-w-0 line-clamp-2 break-words leading-tight">
                          {pickLang(lang, {
                            ar: 'الحجز والتتبع',
                            fr: 'Config RDV',
                            amz: 'ⵓⵙⵉⵀⴰⵔ',
                            en: 'Booking & Tracking',
                            es: 'Config Citas',
                            zh: '预约与追踪',
                            pt: 'Config. Marcações',
                            de: 'Buchung & Tracking',
                            hi: 'बुकिंग और ट्रैकिंग',
                          })}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setWorkspaceSection('site_brand_studio')}
                        className={`min-h-[36px] min-w-0 px-2.5 sm:px-3 py-1.5 rounded-lg text-[11px] sm:text-xs font-bold flex items-center gap-1.5 text-start cursor-pointer border ${
                          workspaceSection === 'site_brand_studio'
                            ? 'bg-amber-600 text-white border-amber-600'
                            : 'bg-white dark:bg-zinc-950 text-slate-800 dark:text-zinc-200 border-zinc-200 dark:border-zinc-700 hover:border-amber-400'
                        }`}
                      >
                        <Palette
                          className={`w-3.5 h-3.5 shrink-0 ${
                            workspaceSection === 'site_brand_studio'
                              ? 'text-white'
                              : 'text-amber-600'
                          }`}
                        />
                        <span className="min-w-0 line-clamp-2 break-words leading-tight">
                          {pickLang(lang, {
                            ar: 'تخصيص الموقع والهوية',
                            fr: 'Studio Site & Marque',
                            amz: 'ⴰⵙⵏⴼⵍ ⵏ ⵓⵙⵉⵜ',
                            en: 'Site & Brand Studio',
                            es: 'Estudio Marca',
                            zh: '品牌与站点设置',
                            pt: 'Estúdio da Marca',
                            de: 'Marken-Studio',
                            hi: 'ब्रांड स्टूडियो',
                          })}
                        </span>
                      </button>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:flex lg:flex-wrap items-stretch lg:items-center gap-1.5 p-2 rounded-xl max-w-full min-w-0 bg-zinc-100/80 dark:bg-zinc-900/70 border border-zinc-200 dark:border-zinc-800">
                    {masterGroup === 'finance' && (
                      <>
                        <button
                          type="button"
                          onClick={() => setWorkspaceSection('caisse')}
                          className={`min-h-[34px] px-3 py-1.5 rounded-lg text-xs font-black flex items-center gap-1.5 cursor-pointer border ${
                            workspaceSection === 'caisse'
                              ? 'bg-emerald-600 text-white border-emerald-600'
                              : 'bg-white dark:bg-zinc-950 text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-800'
                          }`}
                        >
                          <Wallet className="w-3.5 h-3.5" />
                          <span>
                            {pickLang(lang, {
                              ar: 'صندوق لاكيس والحسابات',
                              fr: 'Caisse & Comptabilité',
                              amz: 'ⵍⴰⴽⵉⵙ & ⵉⵙⵉⴹⴰⵏ',
                              en: 'Caisse & Accounting',
                              es: 'Caja y Contabilidad',
                              zh: '收银台与账务',
                              pt: 'Caixa e Contabilidade',
                              de: 'Kasse & Buchhaltung',
                              hi: 'कैश और लेखा',
                            })}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setWorkspaceSection('analytics')}
                          className={`min-h-[34px] px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer border ${
                            workspaceSection === 'analytics'
                              ? 'bg-emerald-600 text-white border-emerald-600'
                              : 'bg-white dark:bg-zinc-950 text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-800'
                          }`}
                        >
                          <TrendingUp className="w-3.5 h-3.5" />
                          <span>
                            {pickLang(lang, {
                              ar: 'التحليلات المالية',
                              fr: 'Analyses financières',
                              amz: 'ⵜⵉⵙⵍⴹⵉⵏ ⵏ ⵓⴷⵔⵉⵎ',
                              en: 'Financial Analytics',
                              es: 'Analíticas financieras',
                              zh: '财务分析',
                              pt: 'Análise Financeira',
                              de: 'Finanzanalyse',
                              hi: 'वित्तीय विश्लेषण',
                            })}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setWorkspaceSection('summary')}
                          className={`min-h-[34px] px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer border ${
                            workspaceSection === 'summary'
                              ? 'bg-amber-600 text-white border-amber-600'
                              : 'bg-white dark:bg-zinc-950 text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-800'
                          }`}
                        >
                          <BarChart3 className="w-3.5 h-3.5" />
                          <span>
                            {pickLang(lang, {
                              ar: 'ملخص الموارد والأداء',
                              fr: 'Synthèse ressources & perf.',
                              amz: 'ⵜⴰⴳⴹⵡⵉⵜ ⵏ ⵉⵙⵓⴳⴰⵎ',
                              en: 'Resources & Performance',
                              es: 'Resumen de recursos',
                              zh: '资源与绩效概览',
                              pt: 'Resumo de Recursos',
                              de: 'Ressourcen & Leistung',
                              hi: 'संसाधन और प्रदर्शन सारांश',
                            })}
                          </span>
                        </button>
                      </>
                    )}

                    {masterGroup === 'operations' && (
                      <>
                        <button
                          type="button"
                          onClick={() => setWorkspaceSection('bookings')}
                          className={`min-h-[34px] px-3 py-1.5 rounded-lg text-xs font-black flex items-center gap-1.5 cursor-pointer border ${
                            workspaceSection === 'bookings'
                              ? 'bg-amber-600 dark:bg-amber-500 text-white dark:text-black border-amber-600'
                              : 'bg-white dark:bg-zinc-950 text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-800'
                          }`}
                        >
                          <CalendarDays className="w-3.5 h-3.5" />
                          <span>
                            {pickLang(lang, {
                              ar: 'الحجوزات',
                              fr: 'Réservations',
                              amz: 'ⵉⵙⵉⵀⴰⵔⵏ',
                              en: 'Bookings',
                              es: 'Reservas',
                              zh: '预约列表',
                              pt: 'Agendamentos',
                              de: 'Termine',
                              hi: 'बुकिंग',
                            })}{' '}
                            ({bookings.length})
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setWorkspaceSection('queue')}
                          className={`min-h-[34px] px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer border ${
                            workspaceSection === 'queue'
                              ? 'bg-emerald-600 text-white border-emerald-600'
                              : 'bg-white dark:bg-zinc-950 text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-800'
                          }`}
                        >
                          <Users className="w-3.5 h-3.5" />
                          <span>
                            {pickLang(lang, {
                              ar: 'الطابور المباشر',
                              fr: 'File en direct',
                              amz: 'ⴰⴱⵔⵉⴷ ⵓⵙⵔⵉⴷ',
                              en: 'Live Queue',
                              es: 'Cola en vivo',
                              zh: '实时排队',
                              pt: 'Fila ao Vivo',
                              de: 'Live-Warteschlange',
                              hi: 'लाइव कतार',
                            })}{' '}
                            ({liveQueueCount})
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setWorkspaceSection('crm')}
                          className={`min-h-[34px] px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer border ${
                            workspaceSection === 'crm'
                              ? 'bg-amber-600 text-white border-amber-600'
                              : 'bg-white dark:bg-zinc-950 text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-800'
                          }`}
                        >
                          <Award className="w-3.5 h-3.5" />
                          <span>
                            {pickLang(lang, {
                              ar: 'ملفات الزبناء (CRM)',
                              fr: 'Clients (CRM)',
                              amz: 'ⵉⴼⴰⵢⵍⵓⵜⵏ (CRM)',
                              en: 'Clients (CRM)',
                              es: 'Clientes (CRM)',
                              zh: '客户档案 (CRM)',
                              pt: 'Clientes (CRM)',
                              de: 'Kunden (CRM)',
                              hi: 'ग्राहक फ़ाइलें (CRM)',
                            })}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setWorkspaceSection('loyalty')}
                          className={`min-h-[34px] px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer border ${
                            workspaceSection === 'loyalty'
                              ? 'bg-amber-500 text-black border-amber-500'
                              : 'bg-white dark:bg-zinc-950 text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-800'
                          }`}
                        >
                          <Coins className="w-3.5 h-3.5" />
                          <span>
                            {pickLang(lang, {
                              ar: 'نقاط الولاء',
                              fr: 'Points fidélité',
                              amz: 'ⵜⵉⵏⵇⵇⵉⴹⵉⵏ',
                              en: 'Loyalty Points',
                              es: 'Puntos fidelidad',
                              zh: '积分奖励',
                              pt: 'Pontos Fidelidade',
                              de: 'Treuepunkte',
                              hi: 'लॉयल्टी पॉइंट्स',
                            })}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setWorkspaceSection('waitlist')}
                          className={`min-h-[34px] px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer border ${
                            workspaceSection === 'waitlist'
                              ? 'bg-blue-600 text-white border-blue-600'
                              : 'bg-white dark:bg-zinc-950 text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-800'
                          }`}
                        >
                          <ListPlus className="w-3.5 h-3.5" />
                          <span>
                            {pickLang(lang, {
                              ar: 'قائمة الانتظار',
                              fr: "Liste d'attente",
                              amz: 'ⵜⴰⵍⴳⴰⵎⵜ ⵏ ⵓⵔⴰⵊⵓ',
                              en: 'Waitlist',
                              es: 'Lista de espera',
                              zh: '候补名单',
                              pt: 'Lista de Espera',
                              de: 'Warteliste',
                              hi: 'प्रतीक्षा सूची',
                            })}
                          </span>
                          {waitingCount > 0 && (
                            <span className="px-1.5 rounded-full bg-blue-600 text-white text-[10px] font-mono">
                              {waitingCount}
                            </span>
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setWorkspaceSection('reviews');
                            setUnseenReviewsCount(0);
                          }}
                          className={`min-h-[34px] px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer border ${
                            workspaceSection === 'reviews'
                              ? 'bg-rose-600 text-white border-rose-600'
                              : 'bg-white dark:bg-zinc-950 text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-800'
                          }`}
                        >
                          <MessageSquare className="w-3.5 h-3.5" />
                          <span>
                            {pickLang(lang, {
                              ar: 'آراء وتعليقات الزبناء',
                              fr: 'Avis clients',
                              amz: 'ⵜⴰⵏⵏⴰⵢⵉⵏ ⵏ ⵉⵎⵣⴷⴰⵖⵏ',
                              en: 'Client Reviews',
                              es: 'Reseñas',
                              zh: '客户评价',
                              pt: 'Avaliações',
                              de: 'Bewertungen',
                              hi: 'ग्राहक समीक्षाएँ',
                            })}{' '}
                            ({firestoreReviews.length})
                          </span>
                          {unseenReviewsCount > 0 && (
                            <span className="px-1.5 rounded-full bg-rose-600 text-white text-[10px] font-mono">
                              +{unseenReviewsCount}
                            </span>
                          )}
                        </button>
                      </>
                    )}

                    {masterGroup === 'team_config' && (
                      <>
                        <button
                          type="button"
                          onClick={() => setWorkspaceSection('credits')}
                          className={`min-h-[34px] px-3 py-1.5 rounded-lg text-xs font-black flex items-center gap-1.5 cursor-pointer border ${
                            workspaceSection === 'credits'
                              ? 'bg-orange-600 text-white border-orange-600'
                              : 'bg-white dark:bg-zinc-950 text-orange-700 dark:text-orange-300 border-orange-200 dark:border-orange-500/40'
                          }`}
                        >
                          <CreditCard className="w-3.5 h-3.5" />
                          <span>
                            {pickLang(lang, {
                              ar: 'الناس لي كانتسالهم',
                              fr: 'Crédits clients',
                              amz: 'ⴰⴽⵔⵉⴷⵉ ⵏ ⵉⵎⵣⴷⴰⵖⵏ',
                              en: 'Client Credits',
                              es: 'Créditos de clientes',
                              zh: '客户赊账账本',
                              pt: 'Fiados de Clientes',
                              de: 'Kundenkredite',
                              hi: 'ग्राहक उधार खाते',
                            })}
                          </span>
                          {totalOpenCreditsCount > 0 && (
                            <span className="px-1.5 rounded-full bg-orange-500/20 text-[10px] font-mono">
                              {totalOpenCreditsCount}
                            </span>
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => setWorkspaceSection('pricing')}
                          className={`min-h-[34px] px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer border ${
                            workspaceSection === 'pricing'
                              ? 'bg-amber-600 text-white border-amber-600'
                              : 'bg-white dark:bg-zinc-950 text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-800'
                          }`}
                        >
                          <Tag className="w-3.5 h-3.5" />
                          <span>
                            {pickLang(lang, {
                              ar: 'أثمنة المحل والباقات',
                              fr: 'Tarifs & Forfaits',
                              amz: 'ⴰⵜⵉⴳⵏ ⵏ ⵓⵙⴰⵍⵓⵏ',
                              en: 'Shop Prices & Packages',
                              es: 'Precios y Paquetes',
                              zh: '门店价格与套餐',
                              pt: 'Preços e Pacotes',
                              de: 'Salonpreise & Pakete',
                              hi: 'दुकान के दाम और पैकेज',
                            })}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setWorkspaceSection('staff')}
                          className={`min-h-[34px] px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer border ${
                            workspaceSection === 'staff'
                              ? 'bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-950 border-zinc-900'
                              : 'bg-white dark:bg-zinc-950 text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-800'
                          }`}
                        >
                          <KeyRound className="w-3.5 h-3.5" />
                          <span>
                            {pickLang(lang, {
                              ar: 'الفريق وكلمات المرور',
                              fr: 'Équipe & Mots de passe',
                              amz: 'ⵜⴰⵔⴰⴱⴱⵓⵜ & ⵉⵡⴰⵍⵉⵡⵏ',
                              en: 'Team & Passwords',
                              es: 'Equipo y Contraseñas',
                              zh: '团队与密码',
                              pt: 'Equipe e Senhas',
                              de: 'Team & Passwörter',
                              hi: 'टीम और पासवर्ड',
                            })}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setWorkspaceSection('profile')}
                          className={`min-h-[34px] px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer border ${
                            workspaceSection === 'profile'
                              ? 'bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-950 border-zinc-900'
                              : 'bg-white dark:bg-zinc-950 text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-800'
                          }`}
                        >
                          <UserCog className="w-3.5 h-3.5" />
                          <span>
                            {pickLang(lang, {
                              ar: 'ملفات وخدمات الحلاقين',
                              fr: 'Profils & Services barbiers',
                              amz: 'ⵉⴼⴰⵢⵍⵓⵜⵏ ⵏ ⵉⵎⴽⵕⴰⴹⵏ',
                              en: 'Barber Profiles & Services',
                              es: 'Perfiles y Servicios',
                              zh: '理发师资料与服务',
                              pt: 'Perfis e Serviços',
                              de: 'Friseurprofile & Services',
                              hi: 'नाई प्रोफ़ाइल और सेवाएँ',
                            })}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setWorkspaceSection('schedules')}
                          className={`min-h-[34px] px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer border ${
                            workspaceSection === 'schedules'
                              ? 'bg-amber-600 text-white border-amber-600'
                              : 'bg-white dark:bg-zinc-950 text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-800'
                          }`}
                        >
                          <Clock className="w-3.5 h-3.5" />
                          <span>
                            {pickLang(lang, {
                              ar: 'أوقات العمل',
                              fr: 'Horaires',
                              amz: 'ⵉⴽⵓⴷⵏ',
                              en: 'Schedules',
                              es: 'Horarios',
                              zh: '营业时间',
                              pt: 'Horários',
                              de: 'Arbeitszeiten',
                              hi: 'कार्य समय',
                            })}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setWorkspaceSection('shifts')}
                          className={`min-h-[34px] px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer border ${
                            workspaceSection === 'shifts'
                              ? 'bg-amber-600 text-white border-amber-600'
                              : 'bg-white dark:bg-zinc-950 text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-800'
                          }`}
                        >
                          <Repeat className="w-3.5 h-3.5" />
                          <span>
                            {pickLang(lang, {
                              ar: 'المناوبات',
                              fr: 'Shifts',
                              amz: 'ⵜⵉⵙⵙⵓⵔⵉⵏ',
                              en: 'Shifts',
                              es: 'Turnos',
                              zh: '排班调整',
                              pt: 'Turnos',
                              de: 'Schichten',
                              hi: 'शिफ्ट्स',
                            })}{' '}
                            ({pendingShiftCount})
                          </span>
                        </button>
                      </>
                    )}
                    </div>
                  )}
                </div>
              );
            })() : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:flex lg:flex-wrap items-stretch lg:items-center gap-2 max-w-full min-w-0 pb-3 border-b border-zinc-200 dark:border-zinc-800">
                <button
                  type="button"
                  onClick={() => setWorkspaceSection('caisse')}
                  className={`min-h-[38px] px-3.5 py-2 rounded-xl text-xs font-black flex items-center gap-2 transition-all cursor-pointer border ${
                    workspaceSection === 'caisse'
                      ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm'
                      : 'bg-white dark:bg-zinc-900 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/40 hover:bg-emerald-50 dark:hover:bg-emerald-950/40'
                  }`}
                >
                  <Wallet className="w-4 h-4 shrink-0" />
                  <span>
                    {session.role === 'barber'
                      ? pickLang(lang, {
                          ar: 'لاكيس والحسابات ديالي',
                          fr: 'Ma Caisse & Comptabilité',
                          amz: 'ⵍⴰⴽⵉⵙ ⴷ ⵉⵙⵉⴹⴰⵏ ⵉⵏⵓ',
                          en: 'My Caisse & Accounting',
                          es: 'Mi Caja y Contabilidad',
                          zh: '我的收银与账务',
                          pt: 'Meu Caixa e Contas',
                          de: 'Meine Kasse & Konten',
                          hi: 'मेरा कैश और हिसाब',
                        })
                      : pickLang(lang, {
                          ar: 'لاكيس والحسابات',
                          fr: 'Caisse & Comptabilité',
                          amz: 'ⵍⴰⴽⵉⵙ & ⵉⵙⵉⴹⴰⵏ',
                          en: 'Caisse & Accounting',
                          es: 'Caja y Contabilidad',
                          zh: '收银台与账务',
                          pt: 'Caixa e Contabilidade',
                          de: 'Kasse & Buchhaltung',
                          hi: 'कैश और लेखा',
                        })}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setWorkspaceSection('bookings')}
                  className={`min-h-[38px] px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer border ${
                    workspaceSection === 'bookings'
                      ? 'bg-amber-600 dark:bg-amber-500 text-white dark:text-black border-amber-600 dark:border-amber-400 shadow-sm'
                      : 'bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-white border-zinc-200 dark:border-zinc-800'
                  }`}
                >
                  <CalendarDays className="w-4 h-4" />
                  <span>
                    {session.role === 'caisse'
                      ? pickLang(lang, {
                          ar: 'حجوزات الصالون',
                          fr: 'Réservations Salon',
                          amz: 'ⵉⵙⵉⵀⴰⵔⵏ ⵏ ⵓⵙⴰⵍⵓⵏ',
                          en: 'Salon Bookings',
                          es: 'Reservas del Salón',
                          zh: '门店预约',
                          pt: 'Agendamentos do Salão',
                          de: 'Salon-Termine',
                          hi: 'सैलून बुकिंग',
                        })
                      : pickLang(lang, {
                          ar: 'حجوزاتي',
                          fr: 'Mes Réservations',
                          amz: 'ⵉⵙⵉⵀⴰⵔⵏ ⵉⵏⵓ',
                          en: 'My Bookings',
                          es: 'Mis Reservas',
                          zh: '我的预约',
                          pt: 'Meus Agendamentos',
                          de: 'Meine Termine',
                          hi: 'मेरी बुकिंग',
                        })}{' '}
                    ({kpiSourceBookings.length})
                  </span>
                  {(() => {
                    const awaitingApprovalCount = kpiSourceBookings.filter((b) =>
                      ['pending', 'pending_quote', 'flexible_pending'].includes(b.status)
                    ).length;
                    return awaitingApprovalCount > 0 ? (
                      <span className="px-1.5 py-0.5 rounded-full text-[10px] font-mono tabular-nums bg-amber-500/20 text-amber-800 dark:text-amber-300 border border-amber-400/40">
                        {awaitingApprovalCount}
                      </span>
                    ) : null;
                  })()}
                </button>

                {session.role === 'caisse' && (
                  <button
                    type="button"
                    onClick={() => {
                      setWalkInBarberId(
                        masterBarberFilter !== 'all' ? masterBarberFilter : 'hassan'
                      );
                      setIsWalkInModalOpen(true);
                    }}
                    className="min-h-[38px] px-3.5 py-2 rounded-xl text-xs font-black flex items-center gap-1.5 transition-all cursor-pointer border bg-emerald-600 hover:bg-emerald-500 text-white border-emerald-500 shadow-sm"
                  >
                    <UserPlus className="w-4 h-4 shrink-0" />
                    <span>
                      {pickLang(lang, {
                        ar: 'حجز مباشر بالصالون (بدون حد)',
                        fr: 'Réservation directe salon (sans limite)',
                        amz: 'ⴰⵙⵉⵀⴰⵔ ⵓⵙⵔⵉⴷ (ⵡⴰⵔ ⵜⵉⵍⵉⵙⵜ)',
                        en: 'Direct Walk-In Booking (Unrestricted)',
                        es: 'Reserva directa salón (sin límite)',
                        zh: '门店直接开单预约（无限制）',
                        pt: 'Agendamento Direto no Salão (Sem limites)',
                        de: 'Direkte Walk-In-Buchung (Unbeschränkt)',
                        hi: 'सीधी वॉक-इन बुकिंग (बिना सीमा)',
                      })}
                    </span>
                  </button>
                )}

                {session.role !== 'caisse' && (() => {
                  const barberOpenCaisseCount = caisseEntries.filter(
                    (e) =>
                      matchesCaisseBarber(e.barberId, e.barberName, session.barberId, barberRoster) &&
                      getEffectiveCaisseCreditRemaining(e) > 0
                  ).length;
                  const barberOpenManualCount = manualCredits.filter(
                    (r) =>
                      matchesCaisseBarber(
                        r.barberId || 'hassan',
                        r.barberName,
                        session.barberId,
                        barberRoster
                      ) && getEffectiveManualCreditRemaining(r) > 0
                  ).length;
                  const barberCreditsTotalCount = barberOpenCaisseCount + barberOpenManualCount;
                  return (
                    <button
                      type="button"
                      onClick={() => setWorkspaceSection('credits')}
                      className={`min-h-[38px] px-3.5 py-2 rounded-xl text-xs font-black flex items-center gap-1.5 transition-all cursor-pointer border ${
                        workspaceSection === 'credits'
                          ? 'bg-orange-600 text-white border-orange-600 shadow-sm'
                          : 'bg-white dark:bg-zinc-900 text-orange-700 dark:text-orange-300 border-orange-200 dark:border-orange-500/40 hover:bg-orange-50 dark:hover:bg-orange-950/30'
                      }`}
                    >
                      <CreditCard className="w-4 h-4" />
                      <span>
                        {pickLang(lang, {
                          ar: 'الكريدي ديالي',
                          fr: 'Mes Crédits',
                          amz: 'ⴰⴽⵔⵉⴷⵉ ⵉⵏⵓ',
                          en: 'My Credits',
                          es: 'Mis Créditos',
                          zh: '我的赊账',
                          pt: 'Meus Fiados',
                          de: 'Meine Kredite',
                          hi: 'मेरा उधार',
                        })}
                      </span>
                      {barberCreditsTotalCount > 0 && (
                        <span className="px-1.5 py-0.5 rounded-full text-[10px] font-mono bg-orange-500/20">
                          {barberCreditsTotalCount}
                        </span>
                      )}
                    </button>
                  );
                })()}

                {session.role !== 'caisse' && (
                  <>
                    <button
                      type="button"
                      onClick={() => setWorkspaceSection('profile')}
                      className={`min-h-[38px] px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer border ${
                        workspaceSection === 'profile'
                          ? 'bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-950 border-zinc-900 dark:border-zinc-100 shadow-sm'
                          : 'bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 border-zinc-200 dark:border-zinc-800'
                      }`}
                    >
                      <UserCog className="w-4 h-4" />
                      <span>
                        {pickLang(lang, {
                          ar: 'ملفي، خدماتي والأسعار',
                          fr: 'Mon Profil, Services & Tarifs',
                          amz: 'ⴰⴼⴰⵢⵍⵓ & ⵡⴰⵜⵉⴳⵏ ⵉⵏⵓ',
                          en: 'My Profile, Services & Prices',
                          es: 'Mi Perfil, Servicios y Precios',
                          zh: '我的资料、服务与价格',
                          pt: 'Meu Perfil, Serviços e Preços',
                          de: 'Mein Profil, Services & Preise',
                          hi: 'मेरी प्रोफ़ाइल, सेवाएँ और कीमतें',
                        })}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setWorkspaceSection('schedules')}
                      className={`min-h-[38px] px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer border ${
                        workspaceSection === 'schedules'
                          ? 'bg-amber-600 dark:bg-amber-500 text-white dark:text-black border-amber-600'
                          : 'bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-800'
                      }`}
                    >
                      <Clock className="w-4 h-4" />
                      <span>
                        {pickLang(lang, {
                          ar: 'أوقات العمل',
                          fr: 'Horaires',
                          amz: 'ⵉⴽⵓⴷⵏ',
                          en: 'Schedules',
                          es: 'Horarios',
                          zh: '工作时间',
                          pt: 'Horários',
                          de: 'Arbeitszeiten',
                          hi: 'कार्य समय',
                        })}
                      </span>
                    </button>

                    {(() => {
                      const pendingShiftCount = shiftRequests.filter(
                        (r) =>
                          r.status === 'pending' &&
                          (r.barberId === session.barberId ||
                            r.swapWithBarberId === session.barberId)
                      ).length;
                      return (
                        <button
                          type="button"
                          onClick={() => setWorkspaceSection('shifts')}
                          className={`min-h-[38px] px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer border ${
                            workspaceSection === 'shifts'
                              ? 'bg-amber-600 dark:bg-amber-500 text-white dark:text-black border-amber-600'
                              : 'bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-800'
                          }`}
                        >
                          <Repeat className="w-4 h-4" />
                          <span>
                            {pickLang(lang, {
                              ar: 'المناوبات',
                              fr: 'Shifts',
                              amz: 'ⵜⵉⵙⵙⵓⵔⵉⵏ',
                              en: 'Shifts',
                              es: 'Turnos',
                              zh: '排班',
                              pt: 'Turnos',
                              de: 'Schichten',
                              hi: 'शिफ्ट्स',
                            })}
                          </span>
                          {pendingShiftCount > 0 && (
                            <span className="px-1.5 py-0.5 rounded-full text-[10px] font-mono tabular-nums bg-amber-500/20 text-amber-700 dark:text-amber-300">
                              {pendingShiftCount}
                            </span>
                          )}
                        </button>
                      );
                    })()}
                  </>
                )}
              </div>
            )}

            {/* Navigation Tabs: Today's View vs. Archive / History + QR Scanner Button */}
            <div className="flex flex-col lg:flex-row lg:flex-wrap lg:items-center lg:justify-between gap-2.5 sm:gap-3 max-w-full min-w-0 pb-3 border-b border-zinc-200 dark:border-zinc-800">
              {workspaceSection === 'bookings' ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:flex lg:flex-wrap items-stretch lg:items-center gap-2 w-full lg:w-auto min-w-0">
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab('today');
                      setArchiveDateFilter('');
                    }}
                    className={`min-h-[38px] min-w-0 px-3 sm:px-4 py-2 rounded-xl text-xs font-bold flex items-center justify-start sm:justify-center gap-2 text-start transition-all cursor-pointer border ${
                      activeTab === 'today'
                        ? 'bg-amber-600 dark:bg-amber-500 text-white dark:text-black border-amber-600 dark:border-amber-400 shadow-sm'
                        : 'bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white border-zinc-200 dark:border-zinc-800'
                    }`}
                  >
                    <CalendarDays className="w-4 h-4 shrink-0" />
                    <span className="min-w-0 line-clamp-2 break-words leading-tight">
                      {pickLang(lang, {
                        ar: `المواعيد القادمة (${formatDateDMY(todayStr)})`,
                        fr: `Rendez-vous à venir (${formatDateDMY(todayStr)})`,
                        amz: `ⵉⵙⵉⵀⴰⵔⵏ ⴷ ⵉⴷⴷⴰⵏ (${formatDateDMY(todayStr)})`,
                        en: `Upcoming Queue (${formatDateDMY(todayStr)})`,
                        es: `Próximas citas (${formatDateDMY(todayStr)})`,
                        zh: `即将到来预约 (${formatDateDMY(todayStr)})`,
                        pt: `Próximos Agendamentos (${formatDateDMY(todayStr)})`,
                        de: `Anstehende Termine (${formatDateDMY(todayStr)})`,
                        hi: `आगामी अपॉइंटमेंट (${formatDateDMY(todayStr)})`,
                      })}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setActiveTab('archive')}
                    className={`min-h-[38px] min-w-0 px-3 sm:px-4 py-2 rounded-xl text-xs font-bold flex items-center justify-start sm:justify-center gap-2 text-start transition-all cursor-pointer border ${
                      activeTab === 'archive'
                        ? 'bg-amber-600 dark:bg-amber-500 text-white dark:text-black border-amber-600 dark:border-amber-400 shadow-sm'
                        : 'bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white border-zinc-200 dark:border-zinc-800'
                    }`}
                  >
                    <Archive className="w-4 h-4 shrink-0" />
                    <span className="min-w-0 line-clamp-2 break-words leading-tight">
                      {pickLang(lang, {
                        ar: 'الأرشيف والسجل الكامل',
                        fr: 'Archives & Historique',
                        amz: 'ⴰⵕⵛⵉⴼ ⴷ ⵓⵎⵣⵔⵓⵢ',
                        en: 'Archive & Full History',
                        es: 'Archivo e Historial',
                        zh: '存档与完整记录',
                        pt: 'Arquivo e Histórico',
                        de: 'Archiv & Verlauf',
                        hi: 'आर्काइव और पूरा इतिहास',
                      })}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setShowSmartReminders((prev) => !prev)}
                    className={`min-h-[38px] min-w-0 px-3 sm:px-4 py-2 rounded-xl text-xs font-bold flex items-center justify-start sm:justify-center gap-2 text-start transition-all cursor-pointer border ${
                      showSmartReminders
                        ? 'bg-emerald-600 text-white border-emerald-500 shadow-sm'
                        : 'bg-white dark:bg-zinc-900 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-500/10 border-emerald-300 dark:border-emerald-500/40'
                    }`}
                  >
                    <Bell className="w-4 h-4 shrink-0" />
                    <span className="min-w-0 line-clamp-2 break-words leading-tight">
                      {pickLang(lang, {
                        ar: 'التذكيرات الذكية',
                        fr: 'Rappels Intelligents',
                        amz: 'ⵉⵙⴽⵜⵉⵢⵏ ⵉⵎⵉⵖⵉⵙⵏ',
                        en: 'Smart Reminders',
                        es: 'Recordatorios',
                        zh: '智能提醒',
                        pt: 'Lembretes',
                        de: 'Erinnerungen',
                        hi: 'स्मार्ट रिमाइंडर',
                      })}
                    </span>
                  </button>

                  {(session.role === 'master' || session.role === 'barber' || session.role === 'caisse') && (
                    <button
                      type="button"
                      onClick={() => {
                        setWalkInBarberId(
                          session.role === 'barber'
                            ? session.barberId || 'hassan'
                            : masterBarberFilter !== 'all'
                            ? masterBarberFilter
                            : 'hassan'
                        );
                        setIsWalkInModalOpen(true);
                      }}
                      className="min-h-[38px] min-w-0 px-3 sm:px-4 py-2 rounded-xl text-xs font-black flex items-center justify-start sm:justify-center gap-2 text-start transition-all cursor-pointer border bg-emerald-600 hover:bg-emerald-500 text-white border-emerald-500 shadow-sm"
                    >
                      <UserPlus className="w-4 h-4 shrink-0" />
                      <span className="min-w-0 line-clamp-2 break-words leading-tight">
                        {pickLang(lang, {
                          ar: 'حجز مباشر بالصالون (بدون حد)',
                          fr: 'Réservation directe salon (sans limite)',
                          amz: 'ⴰⵙⵉⵀⴰⵔ ⵓⵙⵔⵉⴷ (ⵡⴰⵔ ⵜⵉⵍⵉⵙⵜ)',
                          en: 'Direct Walk-In Booking (No Cap)',
                          es: 'Reserva directa salón (sin límite)',
                          zh: '门店直接开单预约（无限制）',
                          pt: 'Agendamento Direto (Sem Limite)',
                          de: 'Direkte Walk-In-Buchung (Ohne Limit)',
                          hi: 'सीधी वॉक-इन बुकिंग (कोई सीमा नहीं)',
                        })}
                      </span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => setIsCihBankModalOpen(true)}
                    className="min-h-[38px] min-w-0 px-3 sm:px-3.5 py-2 rounded-xl text-xs font-black flex items-center justify-start sm:justify-center gap-1.5 transition-all cursor-pointer border bg-sky-50 hover:bg-sky-100 dark:bg-sky-950/50 dark:hover:bg-sky-900/60 text-sky-900 dark:text-sky-200 border-sky-300 dark:border-sky-500/40"
                    title="بيانات التحويل البنكي CIH Bank ورمز QR"
                  >
                    <Landmark className="w-4 h-4 text-sky-600 dark:text-sky-400 shrink-0" />
                    <span className="whitespace-nowrap">CIH / QR</span>
                  </button>

                  {session.role === 'master' && (
                    <button
                      type="button"
                      onClick={() => setIsMasterEntryRequestsOpen(true)}
                      className={`min-h-[38px] min-w-0 px-3 sm:px-3.5 py-2 rounded-xl text-xs font-black flex items-center justify-start sm:justify-center gap-1.5 transition-all cursor-pointer border ${
                        pendingEntryRequests.length > 0
                          ? 'bg-amber-100 hover:bg-amber-200 dark:bg-amber-500/20 dark:hover:bg-amber-500/30 border-amber-400 dark:border-amber-500/60 text-amber-950 dark:text-amber-200 shadow-2xs'
                          : 'bg-stone-100 hover:bg-stone-200 dark:bg-zinc-900 dark:hover:bg-zinc-800 border-stone-300 dark:border-zinc-700 text-zinc-700 dark:text-zinc-200'
                      }`}
                      title="طلبات تعديل وحذف وتحويل العمليات"
                    >
                      <Edit3 className="w-3.5 h-3.5 shrink-0" />
                      <span className="whitespace-nowrap">طلبات التعديل</span>
                      <span
                        className={`px-1.5 py-0.5 rounded-md font-mono text-[10px] font-black tabular-nums shrink-0 ${
                          pendingEntryRequests.length > 0
                            ? 'bg-amber-600 text-white'
                            : 'bg-zinc-200 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300'
                        }`}
                      >
                        {pendingEntryRequests.length}
                      </span>
                    </button>
                  )}
                </div>
              ) : (
                <div className="text-xs text-zinc-400 font-semibold min-w-0 break-words leading-relaxed">
                  {workspaceSection === 'hub' &&
                    pickLang(lang, {
                      ar: '🛡️ مركز التحكم الشامل — نظرة عامة على الحجوزات، الحلاقين، الكريدي، لاكيس وQR',
                      fr: '🛡️ Centre de contrôle — vue directe RDV, barbiers, crédits, caisse & QR',
                      amz: '🛡️ ⴰⵎⵎⴰⵙ ⵏ ⵓⵙⵡⵓⴷⴷⵓ — ⵉⵙⵉⵀⴰⵔⵏ, ⴰⴽⵔⵉⴷⵉ, ⵍⴰⴽⵉⵙ & QR',
                      en: '🛡️ Unified Admin Hub — live bookings, barbers, credit ledger, caisse & QR links',
                      es: '🛡️ Centro Admin — citas, barberos, créditos, caja y QR en vivo',
                      zh: '🛡️ 总管理中心 — 实时掌握预约、理发师、赊账、收银与二维码',
                      pt: '🛡️ Centro Admin — agenda, barbeiros, fiados, caixa e QR ao vivo',
                      de: '🛡️ Admin-Hub — Termine, Friseure, Kredite, Kasse & QR-Links live',
                      hi: '🛡️ एकीकृत एडमिन हब — बुकिंग, नाई, उधार, कैश और QR लिंक',
                    })}
                  {workspaceSection === 'queue' &&
                    pickLang(lang, {
                      ar: '⚡ الطابور المباشر لمواعيد اليوم — معرفة التالي في الدور لحظياً',
                      fr: '⚡ File d’attente en direct du jour — suivi du tour en temps réel',
                      amz: '⚡ ⴰⴱⵔⵉⴷ ⵓⵙⵔⵉⴷ ⵏ ⵉⵙⵉⵀⴰⵔⵏ ⵏ ⵡⴰⵙⵙⴰ',
                      en: '⚡ Live queue for today — track who is next in real time',
                      es: '⚡ Cola en vivo de hoy — sigue el turno en tiempo real',
                      zh: '⚡ 今日实时排队 — 实时掌握下一位到店客户',
                      pt: '⚡ Fila ao vivo de hoje — acompanhe o próximo em tempo real',
                      de: '⚡ Heutige Live-Warteschlange — Nächsten Kunden in Echtzeit sehen',
                      hi: '⚡ आज की लाइव कतार — रीयल-टाइम में अगला नंबर देखें',
                    })}
                  {workspaceSection === 'summary' &&
                    pickLang(lang, {
                      ar: '📊 ملخص الموارد، التوزيع الأسبوعي والأداء العام',
                      fr: '📊 Synthèse des ressources, charge hebdomadaire et avis',
                      amz: '📊 ⵜⴰⴳⴹⵡⵉⵜ ⵏ ⵉⵙⵓⴳⴰⵎ ⴷ ⵜⵡⵓⵔⵉ',
                      en: '📊 Resource planning summary, weekly load & reviews',
                      es: '📊 Resumen de recursos, carga semanal y reseñas',
                      zh: '📊 资源规划摘要、每周工作量与评价概览',
                      pt: '📊 Resumo de recursos, carga semanal e avaliações',
                      de: '📊 Ressourcenplanung, Wochenauslastung & Bewertungen',
                      hi: '📊 संसाधन योजना, साप्ताहिक कार्यभार और समीक्षा सारांश',
                    })}
                  {workspaceSection === 'analytics' &&
                    pickLang(lang, {
                      ar: '📈 إحصائيات الأرباح والخدمات (خاص بالمشرف العام)',
                      fr: '📈 Statistiques revenus et prestations (Master Admin)',
                      amz: '📈 ⵜⵉⵙⵍⴹⵉⵏ ⵏ ⵉⴽⵛⵓⵎⵏ ⴷ ⵜⵡⵓⵔⵉⵡⵉⵏ',
                      en: '📈 Revenue & service analytics (Master Admin)',
                      es: '📈 Estadísticas de ingresos y servicios',
                      zh: '📈 营收与服务统计分析（仅总管理员）',
                      pt: '📈 Estatísticas de receita e serviços (Admin Geral)',
                      de: '📈 Umsatz- & Leistungsstatistik (Hauptadmin)',
                      hi: '📈 राजस्व और सेवा विश्लेषण (मुख्य व्यवस्थापक)',
                    })}
                  {workspaceSection === 'crm' &&
                    pickLang(lang, {
                      ar: '👑 إدارة الولاء، الزيارات والقائمة السوداء',
                      fr: '👑 Gestion fidélité, visites et liste noire',
                      amz: '👑 ⴰⵙⵡⵓⴷⴷⵓ ⵏ ⵜⵉⵖⵓⴷⴰ ⴷ ⵉⵔⵣⴰⴼⵏ',
                      en: '👑 Loyalty, verified visits & blacklist management',
                      es: '👑 Gestión de fidelidad, visitas y lista negra',
                      zh: '👑 会员忠诚度、确认到店次数与黑名单管理',
                      pt: '👑 Gestão de fidelidade, visitas e lista de bloqueio',
                      de: '👑 Treueprogramm, bestätigte Besuche & Sperrliste',
                      hi: '👑 लॉयल्टी, सत्यापित विज़िट और ब्लैकलिस्ट प्रबंधन',
                    })}
                  {workspaceSection === 'loyalty' &&
                    pickLang(lang, {
                      ar: '🪙 إدارة نقاط الولاء حسب الخدمة (+3 إلى +22 نقطة/زيارة) والمكافآت التدريجية',
                      fr: '🪙 Points fidélité par prestation (+3 à +22 pts/visite) et récompenses progressives',
                      amz: '🪙 ⴰⵙⵡⵓⴷⴷⵓ ⵏ ⵜⵏⵇⵇⵉⴹⵉⵏ ⵙ ⵜⵡⵓⵔⵉ (+3–22 pts)',
                      en: '🪙 Service-based loyalty points (+3 to +22 pts/visit) & progressive rewards',
                      es: '🪙 Puntos de fidelidad por servicio (+3 a +22 pts/visita) y premios progresivos',
                      zh: '🪙 按服务项管理积分（每次 +3 至 +22 分）及阶梯奖励',
                      pt: '🪙 Pontos de fidelidade por serviço (+3 a +22 pts/visita) e prêmios progressivos',
                      de: '🪙 Treuepunkte je Service (+3 bis +22 Pkt./Besuch) & Stufenprämien',
                      hi: '🪙 सेवा के अनुसार लॉयल्टी पॉइंट्स (+3 से +22 अंक/विज़िट) और क्रमिक पुरस्कार',
                    })}
                  {workspaceSection === 'schedules' &&
                    pickLang(lang, {
                      ar: '🕒 تخصيص ساعات الراحة وأيام العطل لكل حلاق',
                      fr: '🕒 Configurer les pauses et jours de congé par barbier',
                      amz: '🕒 ⴰⵙⵖⵉⵡⵙ ⵏ ⵉⴽⵓⴷⵏ ⵏ ⵓⵙⵓⵏⴼⵓ ⵏ ⴽⵓ ⴰⵎⴽⵕⴰⴹ',
                      en: '🕒 Customize break hours and off days for each barber',
                      es: '🕒 Personaliza pausas y días libres de cada barbero',
                      zh: '🕒 为每位理发师自定义休息时段与休假日',
                      pt: '🕒 Personalizar pausas e folgas de cada barbeiro',
                      de: '🕒 Pausenzeiten und freie Tage je Friseur anpassen',
                      hi: '🕒 प्रत्येक नाई के लिए ब्रेक और अवकाश के दिन तय करें',
                    })}
                  {workspaceSection === 'shifts' &&
                    pickLang(lang, {
                      ar: '⇄ طلبات الإجازة وتبديل المناوبات مع التحديث الفوري لصفحة الحجز',
                      fr: '⇄ Demandes de congé et échanges de créneaux synchronisés en direct',
                      amz: '⇄ ⵜⵓⵜⵜⵔⵉⵡⵉⵏ ⵏ ⵓⵙⵓⵏⴼⵓ ⴷ ⵓⵙⵏⴼⵍ ⵏ ⵜⵉⵙⵙⵓⵔⵉⵏ',
                      en: '⇄ Leave requests & shift swaps synced live with booking slots',
                      es: '⇄ Solicitudes de días libres y cambios de turno en vivo',
                      zh: '⇄ 请假与换班申请实时同步至预约时段',
                      pt: '⇄ Pedidos de folga e trocas de turno sincronizados ao vivo',
                      de: '⇄ Urlaubsanträge & Schichttausch live mit Buchungen synchronisiert',
                      hi: '⇄ अवकाश और शिफ्ट बदलाव अनुरोध बुकिंग स्लॉट के साथ लाइव सिंक',
                    })}
                  {workspaceSection === 'waitlist' &&
                    pickLang(lang, {
                      ar: '📋 متابعة المسجلين في قائمة الانتظار الذكية',
                      fr: '📋 Suivi des clients inscrits sur la liste d’attente',
                      amz: '📋 ⴰⴹⴼⴰⵕ ⵏ ⵜⵍⴳⴰⵎⵜ ⵏ ⵓⵔⴰⵊⵓ',
                      en: '📋 Manage clients registered on the smart waitlist',
                      es: '📋 Seguimiento de la lista de espera inteligente',
                      zh: '📋 管理智能候补名单中的登记客户',
                      pt: '📋 Acompanhar clientes na lista de espera inteligente',
                      de: '📋 Kunden auf der smarten Warteliste verwalten',
                      hi: '📋 स्मार्ट प्रतीक्षा सूची में पंजीकृत ग्राहकों का प्रबंधन करें',
                    })}
                  {workspaceSection === 'reviews' &&
                    pickLang(lang, {
                      ar: '⭐ مراقبة وإدارة تعليقات الزبناء وحذف أي تعليق غير مناسب فوراً',
                      fr: '⭐ Modération des avis clients et suppression immédiate des commentaires inappropriés',
                      amz: '⭐ ⴰⵙⵡⵓⴷⴷⵓ ⵏ ⵜⵏⵏⴰⵢⵉⵏ ⵏ ⵉⵎⵣⴷⴰⵖⵏ',
                      en: '⭐ Monitor client reviews and remove inappropriate comments immediately',
                      es: '⭐ Modera reseñas y elimina comentarios inapropiados al instante',
                      zh: '⭐ 监控并管理客户评价，及时删除不当评论',
                      pt: '⭐ Moderar avaliações e remover comentários inadequados na hora',
                      de: '⭐ Kundenbewertungen prüfen und unpassende Kommentare sofort entfernen',
                      hi: '⭐ ग्राहक समीक्षाओं की निगरानी करें और अनुपयुक्त टिप्पणियाँ तुरंत हटाएँ',
                    })}
                  {workspaceSection === 'caisse' &&
                    pickLang(lang, {
                      ar: '💰 صندوق لاكيس والحسابات المعزول — المداخيل، المصاريف، الكريدي وتصفية الحسابات',
                      fr: '💰 Caisse & Comptabilité isolée — revenus, dépenses, crédits et clôture',
                      amz: '💰 ⵍⴰⴽⵉⵙ & ⵉⵙⵉⴹⴰⵏ — ⵉⴽⵛⵓⵎⵏ, ⵉⵎⵙⴰⵔⴰⵜⵏ ⴷ ⵓⴽⵔⵉⴷⵉ',
                      en: '💰 Isolated Caisse & Accounting — income, expenses, credits & settlements',
                      es: '💰 Caja y Contabilidad aislada — ingresos, gastos, créditos y cierres',
                      zh: '💰 独立收银台与账务 — 收入、支出、赊账与结账清算',
                      pt: '💰 Caixa e Contabilidade isolados — entradas, despesas, fiados e fechamentos',
                      de: '💰 Isolierte Kasse & Buchhaltung — Einnahmen, Ausgaben, Kredite & Abrechnung',
                      hi: '💰 पृथक कैश और लेखा — आय, व्यय, उधार और हिसाब निपटान',
                    })}
                  {workspaceSection === 'pricing' &&
                    pickLang(lang, {
                      ar: '🏷️ إدارة أثمنة المحل الرسمية، استرجاع الأثمنة الافتراضية، وعروض الأيام والأعياد (المشرف العام فقط)',
                      fr: '🏷️ Tarifs officiels du salon, réinitialisation et règles spéciales jours/Aïd (Master Admin)',
                      amz: '🏷️ ⴰⵜⵉⴳⵏ ⵏ ⵓⵙⴰⵍⵓⵏ ⴷ ⵉⵍⵓⴳⴰⵏ ⵏ ⵓⵙⴼⵓⴳⵍⵓ',
                      en: '🏷️ Official salon pricing, default restore & special weekday/Eid rules (Master Admin only)',
                      es: '🏷️ Precios oficiales del salón y reglas especiales (Solo Admin Maestro)',
                      zh: '🏷️ 管理门店官方价目表、恢复默认价格及周末/节日规则（仅总管理员）',
                      pt: '🏷️ Preços oficiais do salão, restauração padrão e regras especiais (Admin Geral)',
                      de: '🏷️ Offizielle Salonpreise, Standard-Reset & Feiertagsregeln (nur Hauptadmin)',
                      hi: '🏷️ सैलून की आधिकारिक कीमतें, डिफ़ॉल्ट रीसेट और विशेष दिन/ईद नियम (केवल मुख्य व्यवस्थापक)',
                    })}
                  {workspaceSection === 'staff' &&
                    pickLang(lang, {
                      ar: '🔐 إدارة كلمات مرور الطاقم ولاكيس + إضافة أو استبدال الحلاقين (المشرف العام فقط)',
                      fr: '🔐 Gestion des mots de passe équipe & Caisse + ajout ou remplacement de barbiers',
                      amz: '🔐 ⴰⵙⵡⵓⴷⴷⵓ ⵏ ⵉⵡⴰⵍⵉⵡⵏ ⵏ ⵜⵔⴰⴱⴱⵓⵜ & PIN',
                      en: '🔐 Team & Caisse PIN management + add or replace barbers (Master Admin only)',
                      es: '🔐 Gestión de contraseñas del equipo y Caja + añadir o reemplazar barberos',
                      zh: '🔐 团队与收银台密码管理 + 新增或替换理发师（仅总管理员）',
                      pt: '🔐 Senhas da equipe e do Caixa + adicionar ou substituir barbeiros (Admin Geral)',
                      de: '🔐 Team- & Kassen-PINs verwalten + Friseure hinzufügen/ersetzen (nur Hauptadmin)',
                      hi: '🔐 टीम और कैश पिन प्रबंधन + नाई जोड़ना या बदलना (केवल मुख्य व्यवस्थापक)',
                    })}
                  {workspaceSection === 'credits' &&
                    pickLang(lang, {
                      ar: '📒 الناس لي كانتسالهم — كشف الكريدي اليدوي ومستحقات المواعيد مع تنبيه تلقائي برقم الهاتف',
                      fr: '📒 Carnet des crédits clients — suivi manuel, caisse et alertes automatiques par téléphone',
                      amz: '📒 ⴰⵍⵓⴳ ⵏ ⵓⴽⵔⵉⴷⵉ — ⴰⴹⴼⴰⵕ ⵏ ⵓⴽⵔⵉⴷⵉ ⴷ ⵜⵎⴰⵜⴰⵔⵜ ⵙ ⵜⵉⵍⵉⴼⵓⵏ',
                      en: '📒 Client Credit Ledger — unified manual & appointment credits with automatic phone alerts',
                      es: '📒 Registro de créditos — deudas manuales y citas con alerta automática por teléfono',
                      zh: '📒 客户赊账账本 — 统一手动赊账与预约欠款，按手机号自动提醒',
                      pt: '📒 Caderno de fiados — débitos manuais e agendamentos com alerta automático por telefone',
                      de: '📒 Kundenkreditbuch — manuelle & Termin-Kredite mit automatischem Telefonhinweis',
                      hi: '📒 ग्राहक उधार बही — फ़ोन नंबर से स्वचालित अलर्ट के साथ मैन्युअल और बुकिंग उधार खाते',
                    })}
                </div>
              )}

              {/* Notification Alert Toggle & QR Scanner Tool */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:flex lg:flex-wrap items-stretch lg:items-center gap-2 w-full lg:w-auto min-w-0">
                <button
                  type="button"
                  onClick={handleToggleNotifications}
                  className={`min-h-[38px] min-w-0 px-3 py-2 rounded-xl text-xs font-bold flex items-center justify-start lg:justify-center gap-2 text-start border transition-all cursor-pointer shadow-xs ${
                    notificationsEnabled
                      ? 'bg-emerald-50 dark:bg-emerald-600/20 border-emerald-200 dark:border-emerald-500/50 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-600/30'
                      : 'bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white'
                  }`}
                  title={pickLang(lang, {
                    ar: 'تفعيل أو كتم التنبيهات الصوتية والمنبثقة عند وصول حجز جديد',
                    fr: 'Activer ou couper les alertes sonores et notifications',
                    amz: 'ⵙⵎⵔ ⵏⵖ ⵙⵙⵏⵙ ⵜⵓⵏⵏⵓⵏⵉⵏ',
                    en: 'Enable or mute sound and push alerts',
                    es: 'Activar o silenciar alertas y notificaciones',
                    zh: '开启或静音新预约声音及弹窗提醒',
                    pt: 'Ativar ou silenciar alertas sonoros e notificações',
                    de: 'Ton- und Push-Benachrichtigungen ein- oder ausschalten',
                    hi: 'नई बुकिंग की ध्वनि और पॉप-अप सूचनाएँ चालू या बंद करें',
                  })}
                >
                  {notificationsEnabled ? (
                    <>
                      <Volume2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 animate-pulse shrink-0" />
                      <span className="min-w-0 line-clamp-2 break-words leading-tight">
                        {pickLang(lang, {
                          ar: 'الإشعارات (مفعّلة ✓)',
                          fr: 'Notifications (Activées ✓)',
                          amz: 'ⵜⵓⵏⵏⵓⵏⵉⵏ (ⵜⵜⵓⵙⵎⵔⵏⵜ ✓)',
                          en: 'Alerts (ON ✓)',
                          es: 'Alertas (ON ✓)',
                          zh: '通知提醒 (已开启 ✓)',
                          pt: 'Alertas (ATIVADOS ✓)',
                          de: 'Benachrichtigungen (EIN ✓)',
                          hi: 'सूचनाएँ (चालू ✓)',
                        })}
                      </span>
                    </>
                  ) : (
                    <>
                      <VolumeX className="w-4 h-4 text-zinc-400 shrink-0" />
                      <span className="min-w-0 line-clamp-2 break-words leading-tight">
                        {pickLang(lang, {
                          ar: 'الإشعارات (معطّلة)',
                          fr: 'Notifications (Désactivées)',
                          amz: 'ⵜⵓⵏⵏⵓⵏⵉⵏ (ⵅⵙⵉⵏⵜ)',
                          en: 'Alerts (OFF)',
                          es: 'Alertas (OFF)',
                          zh: '通知提醒 (已关闭)',
                          pt: 'Alertas (DESATIVADOS)',
                          de: 'Benachrichtigungen (AUS)',
                          hi: 'सूचनाएँ (बंद)',
                        })}
                      </span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={handleOpenScanner}
                  className="min-h-[38px] min-w-0 px-3 sm:px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs flex items-center justify-start lg:justify-center gap-1.5 text-start shadow-sm transition-colors cursor-pointer"
                >
                  <Camera className="w-4 h-4 shrink-0" />
                  <span className="min-w-0 line-clamp-2 break-words leading-tight">
                    {pickLang(lang, {
                      ar: 'ماسح QR',
                      fr: 'Scanner QR',
                      amz: 'ⴰⵙⴽⴰⵏⴰⵔ QR',
                      en: 'QR Scanner',
                      es: 'Escáner QR',
                      zh: '二维码扫描器',
                      pt: 'Leitor de QR',
                      de: 'QR-Scanner',
                      hi: 'QR स्कैनर',
                    })}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setIsQrGeneratorOpen(true)}
                  className="min-h-[38px] min-w-0 px-3 sm:px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-black font-black text-xs flex items-center justify-start lg:justify-center gap-1.5 text-start shadow-sm transition-colors cursor-pointer"
                >
                  <QrCode className="w-4 h-4 shrink-0" />
                  <span className="min-w-0 line-clamp-2 break-words leading-tight">
                    {pickLang(lang, {
                      ar: 'توليد QR الوصول والولاء',
                      fr: 'Générer QR Arrivée & Fidélité',
                      amz: 'ⴰⵙⵏⵓⵍⴼⵓ ⵏ QR ⵏ ⵡⴰⴽⵛⵓⵎ',
                      en: 'Generate Check-In QR',
                      es: 'Generar QR Llegada',
                      zh: '生成到店签到与积分二维码',
                      pt: 'Gerar QR de Check-In e Fidelidade',
                      de: 'Check-In & Treue-QR erstellen',
                      hi: 'चेक-इन और लॉयल्टी QR बनाएँ',
                    })}
                  </span>
                </button>

                {session.role === 'master' && (
                  <button
                    type="button"
                    disabled={whatsappConfirmToggleBusy}
                    onClick={async () => {
                      const nextEnabled = !(salonSettings.whatsappBookingConfirmEnabled ?? true);
                      setWhatsappConfirmToggleBusy(true);
                      setWhatsappConfirmEnabledInput(nextEnabled);
                      try {
                        await setWhatsappBookingConfirmEnabled(nextEnabled);
                        sendDualAlert(
                          pickLang(lang, {
                            ar: nextEnabled
                              ? 'تم تفعيل تأكيد الواتساب التلقائي للزبناء'
                              : 'تم إيقاف خطوة تأكيد الواتساب (حجز مباشر)',
                            fr: nextEnabled
                              ? 'Confirmation WhatsApp client activée'
                              : 'Confirmation WhatsApp client désactivée',
                            amz: nextEnabled
                              ? 'ⵜⵓⵔⵎ ⵜⵏⵜⵜⴰⵎⵜ ⵏ WhatsApp'
                              : 'ⵜⴱⴷⴷ ⵜⵏⵜⵜⴰⵎⵜ ⵏ WhatsApp',
                            en: nextEnabled
                              ? 'Client WhatsApp Confirmation Enabled'
                              : 'Client WhatsApp Confirmation Disabled',
                            es: nextEnabled
                              ? 'Confirmación por WhatsApp Activada'
                              : 'Confirmación por WhatsApp Desactivada',
                            zh: nextEnabled
                              ? '已启用客户 WhatsApp 确认步骤'
                              : '已关闭 WhatsApp 确认步骤（直接预约）',
                            pt: nextEnabled
                              ? 'Confirmação por WhatsApp ativada'
                              : 'Confirmação por WhatsApp desativada',
                            de: nextEnabled
                              ? 'WhatsApp-Kundenbestätigung aktiviert'
                              : 'WhatsApp-Kundenbestätigung deaktiviert',
                            hi: nextEnabled
                              ? 'ग्राहक व्हाट्सएप पुष्टि चालू की गई'
                              : 'व्हाट्सएप पुष्टि बंद की गई (सीधी बुकिंग)',
                          }),
                          {
                            type: 'success',
                            skipSound: true,
                          }
                        );
                      } catch (err: any) {
                        setWhatsappConfirmEnabledInput(!nextEnabled);
                        setProfileLinksError(err?.message || 'Update failed');
                      } finally {
                        setWhatsappConfirmToggleBusy(false);
                      }
                    }}
                    className={`min-h-[38px] min-w-0 px-3 py-2 rounded-xl text-xs font-bold flex items-center justify-start lg:justify-center gap-1.5 text-start border transition-colors cursor-pointer disabled:opacity-60 ${
                      (salonSettings.whatsappBookingConfirmEnabled ?? true)
                        ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-500/40 text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100'
                        : 'bg-stone-100 dark:bg-zinc-900 border-stone-300 dark:border-zinc-700 text-stone-700 dark:text-zinc-300 hover:bg-stone-200'
                    }`}
                  >
                    <MessageCircle className="w-4 h-4 shrink-0" />
                    <span className="min-w-0 line-clamp-2 break-words leading-tight">
                      {pickLang(lang, {
                        ar:
                          (salonSettings.whatsappBookingConfirmEnabled ?? true)
                            ? 'تأكيد واتساب: مفعّل (ON)'
                            : 'تأكيد واتساب: متوقف (OFF)',
                        fr:
                          (salonSettings.whatsappBookingConfirmEnabled ?? true)
                            ? 'Confirm. WhatsApp: ON'
                            : 'Confirm. WhatsApp: OFF',
                        amz:
                          (salonSettings.whatsappBookingConfirmEnabled ?? true)
                            ? 'WhatsApp: ON'
                            : 'WhatsApp: OFF',
                        en:
                          (salonSettings.whatsappBookingConfirmEnabled ?? true)
                            ? 'WhatsApp Confirm: ON'
                            : 'WhatsApp Confirm: OFF',
                        es:
                          (salonSettings.whatsappBookingConfirmEnabled ?? true)
                            ? 'Confirm. WhatsApp: ON'
                            : 'Confirm. WhatsApp: OFF',
                        zh:
                          (salonSettings.whatsappBookingConfirmEnabled ?? true)
                            ? 'WhatsApp 确认：开启'
                            : 'WhatsApp 确认：关闭',
                        pt:
                          (salonSettings.whatsappBookingConfirmEnabled ?? true)
                            ? 'Confirm. WhatsApp: ON'
                            : 'Confirm. WhatsApp: OFF',
                        de:
                          (salonSettings.whatsappBookingConfirmEnabled ?? true)
                            ? 'WhatsApp-Bestät.: EIN'
                            : 'WhatsApp-Bestät.: AUS',
                        hi:
                          (salonSettings.whatsappBookingConfirmEnabled ?? true)
                            ? 'व्हाट्सएप पुष्टि: चालू'
                            : 'व्हाट्सएप पुष्टि: बंद',
                      })}
                    </span>
                  </button>
                )}

                {session.role !== 'caisse' && (
                  <button
                    type="button"
                    onClick={() => setIsSettingsOpen((prev) => !prev)}
                    className={`min-h-[38px] min-w-0 sm:col-span-2 lg:col-span-1 px-3 py-2 rounded-xl text-xs font-bold flex items-center justify-start lg:justify-center gap-1.5 text-start border transition-colors cursor-pointer ${
                      isSettingsOpen
                        ? 'bg-amber-500 text-black border-amber-400 shadow-sm'
                        : 'bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                    }`}
                  >
                    <Settings className="w-4 h-4 shrink-0" />
                    <span className="min-w-0 line-clamp-2 break-words leading-tight">
                      {pickLang(lang, {
                        ar: 'إعدادات Google Business & Maps',
                        fr: 'Paramètres Google Business & Maps',
                        amz: 'ⵜⵉⵙⵖⴰⵍ Google Business & Maps',
                        en: 'Google Business & Maps Settings',
                        es: 'Ajustes Google Business & Maps',
                        zh: 'Google Business 与地图设置',
                        pt: 'Ajustes Google Business & Maps',
                        de: 'Google Business & Maps-Einstellungen',
                        hi: 'Google Business और Maps सेटिंग्स',
                      })}
                    </span>
                  </button>
                )}
              </div>
            </div>

            {/* Collapsible Settings Panel (Google Business Profile & Maps Links) */}
            {isSettingsOpen && session.role !== 'caisse' && (
              <div className="p-3.5 sm:p-5 rounded-2xl max-w-full min-w-0 overflow-x-clip bg-white dark:bg-[#141720] border border-amber-300 dark:border-amber-500/40 shadow-lg">
                {/* Google Business Profile & Google Maps Links Configuration */}
                <form onSubmit={handleSaveGoogleLinks} className="p-3.5 sm:p-5 rounded-xl max-w-full min-w-0 bg-stone-50 dark:bg-[#0D1017] border border-stone-200 dark:border-zinc-800 space-y-3.5 text-xs flex flex-col justify-between">
                  <div className="space-y-3 min-w-0">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-200 dark:border-zinc-800 pb-2.5 min-w-0">
                      <div className="flex items-center gap-2 font-bold text-blue-700 dark:text-blue-400 min-w-0">
                        <MapPin className="w-4 h-4 shrink-0" />
                        <span className="break-words">
                          {pickLang(lang, {
                            ar: 'روابط Google Business و Maps',
                            fr: 'Liens Google Business & Maps',
                            amz: 'ⵉⵙⵖⵡⴰⵏ Google Business & Maps',
                            en: 'Google Business & Maps Links',
                            es: 'Enlaces Google Business & Maps',
                            zh: 'Google Business 与地图链接',
                            pt: 'Links Google Business & Maps',
                            de: 'Google Business & Maps-Links',
                            hi: 'Google Business और Maps लिंक',
                          })}
                        </span>
                      </div>
                      <a
                        href={mapsUrlInput}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-[11px] font-bold text-blue-700 dark:text-blue-300 hover:underline flex items-center gap-1"
                      >
                        <span>
                          {pickLang(lang, {
                            ar: 'معاينة',
                            fr: 'Aperçu',
                            amz: 'ⴰⵙⴽⵏ',
                            en: 'Preview',
                            es: 'Vista previa',
                            zh: '预览',
                            pt: 'Visualizar',
                            de: 'Vorschau',
                            hi: 'पूर्वावलोकन',
                          })}
                        </span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 dark:text-zinc-400 mb-1">
                        {pickLang(lang, {
                          ar: 'رابط خرائط Google Maps المباشر للصالون',
                          fr: 'Lien direct Google Maps du salon',
                          amz: 'ⴰⵙⵖⵏ ⵓⵙⵔⵉⴷ Google Maps',
                          en: 'Direct Google Maps Salon Link',
                          es: 'Enlace directo Google Maps del salón',
                          zh: '门店 Google Maps 直达链接',
                          pt: 'Link direto do Google Maps do salão',
                          de: 'Direkter Google Maps-Link des Salons',
                          hi: 'सैलून का सीधा Google Maps लिंक',
                        })}
                      </label>
                      <input
                        type="url"
                        dir="ltr"
                        required
                        disabled={session.role !== 'master'}
                        value={mapsUrlInput}
                        onChange={(e) => setMapsUrlInput(e.target.value)}
                        className="w-full bg-white dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700 rounded-lg px-3 py-2 text-slate-900 dark:text-white font-mono text-[11px] disabled:opacity-60"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 dark:text-zinc-400 mb-1">
                        {pickLang(lang, {
                          ar: 'رابط ملف Google Business وتقييمات الزبناء 5★',
                          fr: 'Lien avis Google Business 5★',
                          amz: 'ⴰⵙⵖⵏ ⵏ ⵜⴰⵏⵏⴰⵢⵉⵏ Google 5★',
                          en: 'Google Business 5★ Reviews Link',
                          es: 'Enlace de reseñas Google Business 5★',
                          zh: 'Google Business 5★ 好评链接',
                          pt: 'Link de avaliações 5★ do Google Business',
                          de: 'Google Business 5★-Bewertungslink',
                          hi: 'Google Business 5★ समीक्षा लिंक',
                        })}
                      </label>
                      <input
                        type="url"
                        dir="ltr"
                        required
                        disabled={session.role !== 'master'}
                        value={reviewUrlInput}
                        onChange={(e) => setReviewUrlInput(e.target.value)}
                        className="w-full bg-white dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700 rounded-lg px-3 py-2 text-slate-900 dark:text-white font-mono text-[11px] disabled:opacity-60"
                      />
                    </div>

                    {/* Live Google Maps & Google Review QR Previews */}
                    <div className="grid grid-cols-2 gap-2.5 pt-2 border-t border-stone-200 dark:border-zinc-800/80">
                      <div className="p-2.5 rounded-xl bg-white dark:bg-zinc-950 border border-stone-200 dark:border-zinc-800 flex flex-col items-center gap-1.5 min-w-0">
                        <div className="w-20 h-20 rounded-lg bg-white p-1 border border-stone-200 flex items-center justify-center shrink-0">
                          <LiveBrandedQr
                            payload={normalizeSafeHttpUrl(mapsUrlInput)}
                            kind="maps"
                            alt="Google Maps QR Preview"
                            pixelSize={320}
                          />
                        </div>
                        <span className="text-[10px] font-bold text-slate-700 dark:text-zinc-300 text-center">
                          Google Maps QR
                        </span>
                      </div>
                      <div className="p-2.5 rounded-xl bg-white dark:bg-zinc-950 border border-stone-200 dark:border-zinc-800 flex flex-col items-center gap-1.5 min-w-0">
                        <div className="w-20 h-20 rounded-lg bg-white p-1 border border-stone-200 flex items-center justify-center shrink-0">
                          <LiveBrandedQr
                            payload={normalizeSafeHttpUrl(reviewUrlInput)}
                            kind="review"
                            alt="Google Review QR Preview"
                            pixelSize={320}
                          />
                        </div>
                        <span className="text-[10px] font-bold text-slate-700 dark:text-zinc-300 text-center">
                          Google Review QR
                        </span>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-stone-200 dark:border-zinc-800/80">
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 dark:text-zinc-400 mb-1 flex items-center gap-1">
                          <Phone className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                          <span>
                            {pickLang(lang, {
                              ar: 'رقم الهاتف الرسمي في الموقع',
                              fr: 'Téléphone officiel du site',
                              amz: 'ⵜⵉⵍⵉⴼⵓⵏ ⵜⵓⵏⵚⵉⴱⵜ',
                              en: 'Official Website Phone Number',
                              es: 'Teléfono oficial del sitio',
                              zh: '网站官方联系电话',
                              pt: 'Telefone oficial do site',
                              de: 'Offizielle Website-Telefonnummer',
                              hi: 'वेबसाइट का आधिकारिक फ़ोन नंबर',
                            })}
                          </span>
                        </label>
                        <input
                          type="tel"
                          dir="ltr"
                          disabled={session.role !== 'master'}
                          value={salonPhoneInput}
                          onChange={(e) => setSalonPhoneInput(e.target.value)}
                          placeholder="+212 635 392 503"
                          className="w-full bg-white dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700 rounded-lg px-3 py-2 text-slate-900 dark:text-white font-mono text-[11px] disabled:opacity-60"
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 dark:text-zinc-400 mb-1 flex items-center gap-1">
                          <MessageCircle className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                          <span>
                            {pickLang(lang, {
                              ar: 'رقم واتساب الرسمي (مثال: 212635392503)',
                              fr: 'WhatsApp officiel (ex : 212635392503)',
                              amz: 'WhatsApp ⵓⵏⵚⵉⴱ (212635392503)',
                              en: 'Official WhatsApp (e.g. 212635392503)',
                              es: 'WhatsApp oficial (ej: 212635392503)',
                              zh: '官方 WhatsApp 号码（如 212635392503）',
                              pt: 'WhatsApp oficial (ex: 212635392503)',
                              de: 'Offizielles WhatsApp (z. B. 212635392503)',
                              hi: 'आधिकारिक व्हाट्सएप (उदा: 212635392503)',
                            })}
                          </span>
                        </label>
                        <input
                          type="tel"
                          dir="ltr"
                          disabled={session.role !== 'master'}
                          value={salonWhatsappInput}
                          onChange={(e) => setSalonWhatsappInput(e.target.value)}
                          placeholder="212635392503"
                          className="w-full bg-white dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700 rounded-lg px-3 py-2 text-slate-900 dark:text-white font-mono text-[11px] disabled:opacity-60"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 dark:text-zinc-400 mb-1">
                        {pickLang(lang, {
                          ar: 'أرقام هواتف إضافية للعرض في الموقع (رقم في كل سطر — اختياري)',
                          fr: 'Numéros supplémentaires à afficher (un par ligne — optionnel)',
                          amz: 'ⵓⵟⵟⵓⵏⵏ ⵢⴰⴹⵏ ⵉ ⵓⴼⵙⴰⵔ (ⵢⴰⵏ ⴳ ⵓⵣⵔⵉⴳ)',
                          en: 'Additional display phone numbers (one per line — optional)',
                          es: 'Teléfonos adicionales para mostrar (uno por línea — opcional)',
                          zh: '网站展示的备用联系电话（每行一个 — 可选）',
                          pt: 'Números adicionais para exibição (um por linha — opcional)',
                          de: 'Zusätzliche Telefonnummern für die Website (eine pro Zeile — optional)',
                          hi: 'वेबसाइट पर दिखाने के लिए अतिरिक्त फ़ोन नंबर (प्रति पंक्ति एक — वैकल्पिक)',
                        })}
                      </label>
                      <textarea
                        dir="ltr"
                        rows={2}
                        disabled={session.role !== 'master'}
                        value={additionalPhonesText}
                        onChange={(e) => setAdditionalPhonesText(e.target.value)}
                        placeholder="+212 600 000 000"
                        className="w-full bg-white dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700 rounded-lg px-3 py-2 text-slate-900 dark:text-white font-mono text-[11px] disabled:opacity-60"
                      />
                    </div>

                    <div className="pt-2 border-t border-stone-200 dark:border-zinc-800/80 space-y-1.5">
                      <label className="block text-[11px] font-semibold text-slate-700 dark:text-zinc-300">
                        {pickLang(lang, {
                          ar: 'الحد الأقصى للأيام المتاحة للحجز المسبق (الافتراضي: 5 أيام)',
                          fr: 'Horizon maximum de réservation à l’avance (défaut : 5 jours)',
                          amz: 'ⴰⵏⴰⵡ ⴰⵎⴰⵜⴰⵢ ⵏ ⵓⵙⵔⵓⵙ (5 ⵓⵙⵙⴰⵏ)',
                          en: 'Maximum Advance Booking Horizon (Default: 5 days)',
                          es: 'Límite máximo de reserva anticipada (Defecto: 5 días)',
                          zh: '提前预约最大开放天数（默认：5 天）',
                          pt: 'Limite máximo de agendamento antecipado (Padrão: 5 dias)',
                          de: 'Maximaler Buchungsvorlauf in Tagen (Standard: 5 Tage)',
                          hi: 'अग्रिम बुकिंग की अधिकतम सीमा (डिफ़ॉल्ट: 5 दिन)',
                        })}
                      </label>
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          type="number"
                          min={1}
                          max={60}
                          dir="ltr"
                          disabled={session.role !== 'master'}
                          value={bookingHorizonInput}
                          onChange={(e) => setBookingHorizonInput(e.target.value)}
                          className="w-24 bg-white dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700 rounded-lg px-3 py-1.5 text-slate-900 dark:text-white font-mono text-xs font-bold disabled:opacity-60"
                        />
                        {[3, 5, 7, 14, 30].map((preset) => (
                          <button
                            key={preset}
                            type="button"
                            disabled={session.role !== 'master'}
                            onClick={() => setBookingHorizonInput(String(preset))}
                            className={`px-2.5 py-1 rounded-lg border text-[11px] font-mono font-bold cursor-pointer disabled:opacity-60 ${
                              Number(bookingHorizonInput) === preset
                                ? 'bg-blue-600 text-white border-blue-600'
                                : 'bg-white dark:bg-zinc-900 border-stone-300 dark:border-zinc-700 text-slate-700 dark:text-zinc-300'
                            }`}
                          >
                            {preset}d
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="pt-2.5 border-t border-stone-200 dark:border-zinc-800/80 flex flex-wrap items-center justify-between gap-3">
                      <div className="space-y-0.5 max-w-md">
                        <div className="text-[11px] font-bold text-slate-800 dark:text-zinc-200 flex items-center gap-1.5">
                          <MessageCircle className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 flex-shrink-0" />
                          <span>
                            {pickLang(lang, {
                              ar: 'إرسال طلب الحجز عبر واتساب للزبناء الخارجيين',
                              fr: 'Envoi WhatsApp des demandes clients externes',
                              amz: 'ⴰⵣⵏ ⵏ ⵓⵙⵓⵜⵔ ⵙ WhatsApp',
                              en: 'External Client WhatsApp Booking Request',
                              es: 'Envío de solicitud por WhatsApp para clientes externos',
                              zh: '外部客户通过 WhatsApp 发送预约请求',
                              pt: 'Envio de pedido por WhatsApp para clientes externos',
                              de: 'Externe Kunden-Buchungsanfrage per WhatsApp',
                              hi: 'बाहरी ग्राहकों के लिए व्हाट्सएप बुकिंग अनुरोध',
                            })}
                          </span>
                        </div>
                        <p className="text-[10px] text-slate-500 dark:text-zinc-400 leading-relaxed">
                          {pickLang(lang, {
                            ar: 'عند التفعيل، يضغط الزبون على زر "إرسال طلب الحجز عبر واتساب" مع رمز التذكرة، ويُسجل الطلب بانتظار موافقة الحلاق. عند الإيقاف، يُرسل الطلب مباشرة بدون فتح واتساب.',
                            fr: 'Activé : le client envoie sa demande via WhatsApp avec le code, en attente de validation du barbier. Désactivé : demande envoyée directement sans WhatsApp.',
                            amz: 'ⵉⵖ ⵉⵔⵎ: ⴰⴷ ⵉⵣⵏ ⴰⵙⵓⵜⵔ ⵙ WhatsApp ⴷ ⵓⴽⵓⴷ, ⵉⵜⵜⵔⴰⵊⵓ ⴰⵙⵏⵜⵎ ⵏ ⵓⵎⴽⵕⴰⴹ. ⵉⵖ ⵉⴱⴷⴷ: ⴰⵣⵏ ⵓⵙⵔⵉⴷ.',
                            en: 'ON: client sends booking request via WhatsApp with ticket code, awaiting barber approval. OFF: direct request without WhatsApp.',
                            es: 'Activado: el cliente envía la solicitud por WhatsApp esperando aprobación del barbero. Desactivado: envío directo sin WhatsApp.',
                            zh: '开启后：客户通过 WhatsApp 发送含工单编号的预约请求，等待理发师确认。关闭后：直接提交预约，不跳转 WhatsApp。',
                            pt: 'ATIVADO: o cliente envia o pedido via WhatsApp com o código, aguardando aprovação. DESATIVADO: pedido direto sem WhatsApp.',
                            de: 'EIN: Kunde sendet Anfrage mit Ticketcode per WhatsApp bis zur Bestätigung. AUS: Direkte Anfrage ohne WhatsApp.',
                            hi: 'चालू: ग्राहक टिकट कोड के साथ व्हाट्सएप से अनुरोध भेजता है। बंद: बिना व्हाट्सएप खोले सीधा अनुरोध सबमिट होता है।',
                          })}
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={session.role !== 'master'}
                        onClick={() => setWhatsappConfirmEnabledInput((prev) => !prev)}
                        className={`px-3 py-1.5 rounded-lg border text-[11px] font-black cursor-pointer disabled:opacity-60 transition-colors ${
                          whatsappConfirmEnabledInput
                            ? 'bg-emerald-600 text-white border-emerald-600'
                            : 'bg-stone-200 dark:bg-zinc-800 text-stone-700 dark:text-zinc-300 border-stone-300 dark:border-zinc-700'
                        }`}
                      >
                        {whatsappConfirmEnabledInput ? 'ON ✓' : 'OFF'}
                      </button>
                    </div>

                    {profileLinksError && (
                      <div className="p-2.5 rounded-lg bg-rose-50 dark:bg-red-950/60 border border-rose-200 dark:border-red-500/40 text-rose-700 dark:text-red-300 text-[11px] font-semibold">
                        {profileLinksError}
                      </div>
                    )}
                  </div>

                  <div className="flex items-center justify-between pt-2.5 border-t border-stone-200 dark:border-zinc-800/80">
                    <span className="text-[11px] text-slate-500 dark:text-zinc-400">
                      {session.role === 'master'
                        ? pickLang(lang, {
                            ar: 'يتم التحديث الفوري في الهيدر، الفوتر وقسم التقييمات.',
                            fr: 'Mis à jour en direct dans l’en-tête, pied de page et avis.',
                            amz: 'ⴰⵙⴷⵖⵉ ⵓⵙⵔⵉⴷ ⴳ ⵓⵙⵉⵜ ⴰⴽⴽⵯ.',
                            en: 'Syncs live across header, footer and reviews.',
                            es: 'Se actualiza en vivo en todo el sitio.',
                            zh: '实时同步至页眉、页脚和评价板块。',
                            pt: 'Sincroniza ao vivo no cabeçalho, rodapé e avaliações.',
                            de: 'Wird live in Header, Footer und Bewertungen aktualisiert.',
                            hi: 'हेडर, फ़ुटर और समीक्षा अनुभाग में लाइव सिंक होता है।',
                          })
                        : pickLang(lang, {
                            ar: 'متاح لتعديل المشرف العام فقط (Hassan).',
                            fr: 'Réservé au Master Admin (Hassan).',
                            amz: 'ⵉ ⵓⵏⵎⵀⴰⵍ ⴽⴰ (Hassan).',
                            en: 'Master Admin only (Hassan).',
                            es: 'Solo disponible para el Admin Maestro (Hassan).',
                            zh: '仅总管理员 (Hassan) 可编辑。',
                            pt: 'Disponível apenas para o Admin Geral (Hassan).',
                            de: 'Nur für den Hauptadmin (Hassan) bearbeitbar.',
                            hi: 'केवल मुख्य व्यवस्थापक (Hassan) द्वारा संपादन योग्य।',
                          })}
                    </span>
                    {session.role === 'master' && (
                      <button
                        type="submit"
                        disabled={savingProfileLinks}
                        className="px-3.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                      >
                        <Save className="w-3.5 h-3.5" />
                        <span>
                          {savingProfileLinks
                            ? '...'
                            : profileLinksSaved
                              ? pickLang(lang, {
                                  ar: 'تم التحديث ✓',
                                  fr: 'Mis à jour ✓',
                                  amz: 'ⵉⵜⵜⵓⵙⴷⵖⵉ ✓',
                                  en: 'Updated ✓',
                                  es: 'Actualizado ✓',
                                  zh: '已更新 ✓',
                                  pt: 'Atualizado ✓',
                                  de: 'Aktualisiert ✓',
                                  hi: 'अपडेट किया गया ✓',
                                })
                              : pickLang(lang, {
                                  ar: 'حفظ ونشر الروابط',
                                  fr: 'Enregistrer & Publier',
                                  amz: 'ⵃⴹⵓ & ⴼⵙⵔ',
                                  en: 'Save & Publish',
                                  es: 'Guardar y Publicar',
                                  zh: '保存并发布链接',
                                  pt: 'Salvar e Publicar',
                                  de: 'Speichern & Veröffentlichen',
                                  hi: 'सहेजें और प्रकाशित करें',
                                })}
                        </span>
                      </button>
                    )}
                  </div>
                </form>
                <div className="mt-4">
                  <TimeFormatToggle />
                </div>
              </div>
            )}

            {workspaceSection === 'hub' && session.role === 'master' && (
              <AdminControlHubPanel
                bookings={bookings}
                todayStr={todayStr}
                barberRoster={barberRoster}
                barberProfiles={barberProfiles}
                barberSchedules={barberSchedules}
                caisseEntries={caisseEntries}
                manualCredits={manualCredits}
                creditDisputes={creditDisputes}
                settlementRequests={settlementRequests}
                salonSettings={salonSettings}
                onNavigateSection={(section, barberFilter) => {
                  if (barberFilter) {
                    setMasterBarberFilter(barberFilter);
                  }
                  setWorkspaceSection(section);
                }}
                onOpenSettings={() => setIsSettingsOpen((prev) => !prev)}
                onOpenQrGenerator={() => setIsQrGeneratorOpen(true)}
                onOpenWalkIn={(barberId) => {
                  setWalkInBarberId(
                    barberId || (masterBarberFilter !== 'all' ? masterBarberFilter : 'hassan')
                  );
                  setIsWalkInModalOpen(true);
                }}
              />
            )}

            {workspaceSection === 'queue' && session.role === 'master' && (
              <LiveQueuePanel
                bookings={bookings}
                crmMap={crmClientsMap}
                todayStr={todayStr}
                role={session.role}
                ownBarberId={session.barberId}
                busyId={quickActionBusyId}
                onConfirm={handleConfirm}
                onMarkCompleted={handleMarkCompleted}
                onQuickCancel={handleQuickCancel}
                onOpenClientTracking={onOpenClientTracking}
                onShowClientQr={setQrTargetClient}
                lateBusyId={lateActionBusyId}
                onPostponeLateToNearest={handlePostponeLateBookingToNearest}
                onMoveLateToWaitlist={handleMoveLateBookingToWaitlist}
              />
            )}

            {workspaceSection === 'summary' && session.role === 'master' && (
              <ResourcePlanningSummaryCharts
                bookings={bookings}
                reviews={firestoreReviews}
                role={session.role}
                ownBarberId={session.barberId}
              />
            )}

            {workspaceSection === 'analytics' && session.role === 'master' && (
              <FinancialAnalyticsPanel
                bookings={bookings}
                role={session.role}
                ownBarberId={session.barberId}
              />
            )}

            {workspaceSection === 'schedules' && session.role !== 'caisse' && (
              <BarberSchedulePanel
                schedules={barberSchedules}
                bookings={bookings}
                role={session.role}
                ownBarberId={session.barberId}
              />
            )}

            {workspaceSection === 'shifts' && session.role !== 'caisse' && (
              <AdminShiftPlannerPanel
                requests={shiftRequests}
                schedules={barberSchedules}
                bookings={bookings}
                role={session.role}
                ownBarberId={session.barberId}
                reviewerName={session.name}
                todayStr={todayStr}
              />
            )}

            {workspaceSection === 'crm' && session.role === 'master' && (
              <CrmLoyaltyBlacklistPanel
                bookings={bookings}
                crmMap={crmClientsMap}
                onOpenClientTracking={onOpenClientTracking}
              />
            )}

            {workspaceSection === 'loyalty' && session.role === 'master' && (
              <LoyaltyPointsAdminPanel
                bookings={bookings}
                crmMap={crmClientsMap}
                onOpenClientTracking={onOpenClientTracking}
              />
            )}

            {workspaceSection === 'waitlist' && session.role === 'master' && (
              <WaitlistManagementPanel
                entries={waitlistEntries}
                role={session.role}
                ownBarberId={session.barberId}
              />
            )}

            {workspaceSection === 'reviews' && session.role === 'master' && (
              <MasterReviewsModerationPanel reviews={firestoreReviews} />
            )}

            {workspaceSection === 'caisse' && (
              <AdminCaissePanel
                sessionRole={session.role}
                ownBarberId={session.barberId}
                staffName={session.name}
                todayStr={todayStr}
                bookings={bookings}
                onAutoExitBarberSession={handleLogout}
                cihModalOpen={isCihBankModalOpen}
                setCihModalOpen={setIsCihBankModalOpen}
              />
            )}

            {workspaceSection === 'profile' && session.role !== 'caisse' && (
              <BarberProfileServicesPanel
                sessionRole={session.role}
                ownBarberId={session.barberId}
                staffName={session.name}
                sessionMemberId={session.memberId}
              />
            )}

            {workspaceSection === 'pricing' && session.role === 'master' && (
              <MasterShopPricingPanel staffName={session.name} />
            )}

            {workspaceSection === 'booking_tracking_config' && session.role === 'master' && (
              <AdminBookingTrackingConfigPanel staffName={session.name} />
            )}

            {workspaceSection === 'site_brand_studio' && session.role === 'master' && (
              <AdminSiteBrandStudioPanel staffName={session.name} />
            )}

            {workspaceSection === 'staff' && session.role === 'master' && (
              <MasterTeamAccessPanel staffName={session.name} />
            )}

            {workspaceSection === 'credits' && session.role === 'master' && (
              <MasterClientCreditsPanel staffName={session.name} />
            )}

            {workspaceSection === 'credits' && session.role === 'barber' && (() => {
              const allUnifiedAccounts = buildUnifiedClientCreditAccounts(
                manualCredits,
                caisseEntries,
                barberRoster
              );
              const myUnifiedCredits = allUnifiedAccounts
                .map((acc) => {
                  const barberShare = acc.barberBreakdowns.find((b) =>
                    matchesCaisseBarber(b.barberId, b.arName, session.barberId, barberRoster)
                  );
                  if (!barberShare || barberShare.totalMAD <= 0) return null;
                  return { acc, barberShare };
                })
                .filter(Boolean) as Array<{
                  acc: ReturnType<typeof buildUnifiedClientCreditAccounts>[number];
                  barberShare: ReturnType<typeof buildUnifiedClientCreditAccounts>[number]['barberBreakdowns'][number];
                }>;

              const myTotalOwedMAD =
                Math.round(
                  myUnifiedCredits.reduce((s, item) => s + item.barberShare.totalMAD, 0) * 100
                ) / 100;
              const mySettlementReqs = settlementRequests.filter((req) =>
                matchesCaisseBarber(req.barberId, req.barberName, session.barberId, barberRoster)
              );

              const handleSubmitBarberCreditRequest = async (params: {
                sourceType: 'caisse' | 'manual' | 'aggregate';
                sourceId?: string;
                clientName: string;
                clientPhone?: string;
                maxAmount: number;
              }) => {
                const amt = Math.max(0, Number(barberCreditReqAmount) || params.maxAmount);
                if (amt <= 0) return;
                setBarberCreditReqBusy(true);
                try {
                  await submitCreditSettlementRequest({
                    sourceType: params.sourceType,
                    sourceId: params.sourceId,
                    barberId: session.barberId,
                    barberName: session.name,
                    clientName: params.clientName,
                    clientPhone: params.clientPhone,
                    actionType: barberCreditReqAction,
                    paymentMethod: barberCreditReqAction === 'pay' ? barberCreditReqPaymentMethod : undefined,
                    originalRemainingMAD: params.maxAmount,
                    requestedAmountMAD: amt,
                    note: barberCreditReqNote.trim() || undefined,
                    submittedBy: session.name,
                    submittedRole: 'barber',
                  });
                  setBarberCreditReqKey(null);
                  setBarberCreditReqPaymentMethod('cash');
                  setBarberCreditReqAmount('');
                  setBarberCreditReqNote('');
                  showToast(
                    pickLang(lang, {
                      ar: 'تم إرسال طلبك (يخلص/يفك الكريدي) للمشرف العام بنجاح ✓',
                      fr: 'Demande de règlement de crédit envoyée au gérant ✓',
                      amz: 'ⵜⵓⵣⵉⵏⵜ ⵏ ⵓⴼⵔⴰ ⵏ ⵓⴽⵔⵉⴷⵉ ⵜⵜⵓⵣⵏ ✓',
                      en: 'Credit settlement request sent to Master Admin ✓',
                      es: 'Solicitud de liquidación de crédito enviada ✓',
                      zh: '赊账结清/核销请求已成功发送至总管理员 ✓',
                      pt: 'Pedido de pagamento/quitação de fiado enviado ✓',
                      de: 'Kreditbereinigungsanfrage an Hauptadmin gesendet ✓',
                      hi: 'उधार निपटान अनुरोध मुख्य व्यवस्थापक को सफलतापूर्वक भेजा गया ✓',
                    }),
                    '',
                    'success'
                  );
                } catch (err) {
                  console.error('Failed to submit barber credit request:', err);
                } finally {
                  setBarberCreditReqBusy(false);
                }
              };

              const filteredBarberCredits = !barberCreditsSearch.trim()
                ? myUnifiedCredits
                : myUnifiedCredits.filter(({ acc, barberShare }) =>
                    matchesClientSearch(barberCreditsSearch, {
                      names: [
                        acc.clientName,
                        barberShare.arName,
                        ...acc.barberBreakdowns.map((b) => b.arName),
                      ],
                      phones: acc.allPhones.length ? acc.allPhones : [acc.primaryPhone],
                      extraTexts: [
                        acc.normalizedPhone,
                        acc.transactions.map((tx) => tx.note || '').join(' '),
                      ],
                    })
                  );

              const barberCreditProfileAccount = barberCreditProfileKey
                ? allUnifiedAccounts.find((a) => a.accountKey === barberCreditProfileKey) || null
                : null;

              const openBarberCreditProfile = (
                acc: ReturnType<typeof buildUnifiedClientCreditAccounts>[number],
                initialTab: 'add' | 'request' = 'add'
              ) => {
                setBarberCreditProfileTab(initialTab);
                setBarberCreditProfileKey(acc.accountKey);
              };

              return (
                <div className="space-y-4 pb-20 text-xs">
                  <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-zinc-900/90 border border-orange-300 dark:border-orange-500/40 shadow-sm space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h3 className="text-base font-black text-zinc-900 dark:text-white flex items-center gap-2">
                          <CreditCard className="w-5 h-5 text-orange-600 dark:text-orange-400" />
                          <span>
                            {pickLang(lang, {
                              ar: `الكريدي الخاص بي (${session.name})`,
                              fr: `Mes Crédits (${session.name})`,
                              amz: `ⴰⴽⵔⵉⴷⵉ ⵉⵏⵓ (${session.name})`,
                              en: `My Credits (${session.name})`,
                              es: `Mis Créditos (${session.name})`,
                              zh: `我的赊账记录 (${session.name})`,
                              pt: `Meus Fiados (${session.name})`,
                              de: `Meine Kredite (${session.name})`,
                              hi: `मेरा उधार खाता (${session.name})`,
                            })}
                          </span>
                        </h3>
                        <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                          {pickLang(lang, {
                            ar: 'هنا تظهر فقط ملفات الكريدي المسجلة باسمك (مجمّعة لكل زبون برقم هاتفه). كل طلب خلاص أو فك يمر عبر موافقة المشرف العام.',
                            fr: 'Affiche uniquement vos dossiers crédit (regroupés par client et numéro). Toute demande de paiement passe par la validation du gérant.',
                            amz: 'ⴷⴰ ⴷ-ⵜⵜⵓⵙⴽⴰⵏⵏ ⵉⴼⴰⵢⵍⵓⵜⵏ ⵏ ⵓⴽⵔⵉⴷⵉ ⵏⵏⴽ ⴽⴰ (ⵙ ⵓⵟⵟⵓⵏ ⵏ ⵓⵎⵣⴷⴰⵖ). ⴽⵓ ⵜⵓⵜⵜⵔⴰ ⵏ ⵓⴼⵔⴰ ⴷⴰ ⵜⵣⵔⵉ ⵖⵓⵔ ⵓⵏⵎⵀⴰⵍ.',
                            en: 'Shows only credits under your name (grouped by client phone). Every payment or clearance request requires Master Admin approval.',
                            es: 'Muestra solo los créditos a tu nombre (agrupados por teléfono). Cada solicitud requiere aprobación del administrador.',
                            zh: '仅显示您名下的赊账档案（按客户手机号归集）。所有还款或核销请求需经总管理员批准。',
                            pt: 'Mostra apenas fiados em seu nome (agrupados por telefone). Todo pedido de baixa requer aprovação do gerente.',
                            de: 'Zeigt nur Kredite unter Ihrem Namen (gruppiert nach Telefonnummer). Jede Zahlungsanfrage erfordert die Freigabe durch den Hauptadmin.',
                            hi: 'यहाँ केवल आपके नाम के उधार खाते दिखते हैं (ग्राहक के फ़ोन नंबर से समूहीकृत)। हर भुगतान या निपटान अनुरोध के लिए मुख्य व्यवस्थापक की स्वीकृति आवश्यक है।',
                          })}
                        </p>
                      </div>
                      <div className="px-3 py-1.5 rounded-xl bg-orange-50 dark:bg-orange-500/15 border border-orange-200 dark:border-orange-500/35 font-mono font-black text-base text-orange-800 dark:text-orange-200 tabular-nums">
                        {myTotalOwedMAD} MAD
                      </div>
                    </div>
                    {myUnifiedCredits.length > 0 && (
                      <ClearableSearchInput
                        value={barberCreditsSearch}
                        onChange={setBarberCreditsSearch}
                        placeholder={pickLang(lang, {
                          ar: 'ابحث باسم الزبون أو رقم الهاتف...',
                          fr: 'Rechercher par nom ou téléphone...',
                          amz: 'ⵔⵣⵓ ⵙ ⵢⵉⵙⵎ ⵏⵖ ⵜⵉⵍⵉⴼⵓⵏ...',
                          en: 'Search by client name or phone...',
                          es: 'Buscar por nombre o teléfono...',
                          zh: '按客户姓名或电话号码搜索...',
                          pt: 'Buscar por nome do cliente ou telefone...',
                          de: 'Nach Kundenname oder Telefonnummer suchen...',
                          hi: 'ग्राहक के नाम या फ़ोन नंबर से खोजें...',
                        })}
                      />
                    )}
                  </div>

                  {mySettlementReqs.length > 0 && (
                    <div className="p-4 rounded-2xl bg-white dark:bg-[#141720] border border-stone-200 dark:border-zinc-800 space-y-2.5">
                      <div className="font-black text-sm text-zinc-900 dark:text-white">
                        {pickLang(lang, {
                          ar: `حالة طلبات خلاص أو فك الكريدي (${mySettlementReqs.length})`,
                          fr: `Statut des demandes de règlement (${mySettlementReqs.length})`,
                          amz: `ⴰⴷⴷⴰⴷ ⵏ ⵜⵓⵜⵜⵔⵉⵡⵉⵏ ⵏ ⵓⴽⵔⵉⴷⵉ (${mySettlementReqs.length})`,
                          en: `Credit Settlement Requests (${mySettlementReqs.length})`,
                          es: `Estado de solicitudes de crédito (${mySettlementReqs.length})`,
                          zh: `赊账结清/核销请求状态 (${mySettlementReqs.length})`,
                          pt: `Status dos pedidos de acerto (${mySettlementReqs.length})`,
                          de: `Status der Kreditbereinigungsanfragen (${mySettlementReqs.length})`,
                          hi: `उधार निपटान अनुरोधों की स्थिति (${mySettlementReqs.length})`,
                        })}
                      </div>
                      <div className="space-y-2">
                        {mySettlementReqs.slice(0, 12).map((req) => (
                          <div
                            key={req.id}
                            className="p-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-950/70 border border-zinc-200 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-2"
                          >
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-black text-zinc-900 dark:text-white">
                                {req.clientName}
                              </span>
                              <span
                                className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${
                                  req.actionType === 'pay'
                                    ? 'bg-emerald-100 dark:bg-emerald-500/20 text-emerald-800 dark:text-emerald-300'
                                    : 'bg-amber-100 dark:bg-amber-500/20 text-amber-800 dark:text-amber-300'
                                }`}
                              >
                                {req.actionType === 'pay'
                                  ? pickLang(lang, { ar: 'يخلص', fr: 'Paiement', amz: 'ⴰⴼⵔⴰ', en: 'Payment', es: 'Pago', zh: '还款', pt: 'Pagamento', de: 'Zahlung', hi: 'भुगतान' })
                                  : pickLang(lang, { ar: 'يفك من الكريدي', fr: 'Solder', amz: 'ⴰⵙⵉⴼⴹ', en: 'Clear Credit', es: 'Saldar', zh: '核销赊账', pt: 'Quitar fiado', de: 'Bereinigen', hi: 'उधार साफ़ करें' })}{' '}
                                ({req.requestedAmountMAD} MAD)
                              </span>
                              {req.reviewerNote && (
                                <span className="text-[11px] text-zinc-500">{req.reviewerNote}</span>
                              )}
                            </div>
                            <span
                              className={`px-2.5 py-0.5 rounded-md text-[10px] font-black ${
                                req.status === 'confirmed'
                                  ? 'bg-emerald-600 text-white'
                                  : req.status === 'rejected'
                                  ? 'bg-rose-600 text-white'
                                  : 'bg-amber-500 text-black'
                              }`}
                            >
                              {req.status === 'confirmed'
                                ? `${pickLang(lang, { ar: 'تم التأكيد ✓', fr: 'Confirmé ✓', amz: 'ⵉⵜⵜⵓⵙⵏⵜⵎ ✓', en: 'Confirmed ✓', es: 'Confirmado ✓', zh: '已确认 ✓', pt: 'Confirmado ✓', de: 'Bestätigt ✓', hi: 'पुष्ट ✓' })} (${req.approvedAmountMAD ?? req.requestedAmountMAD} MAD)`
                                : req.status === 'rejected'
                                ? pickLang(lang, { ar: 'تم الرفض ✕', fr: 'Refusé ✕', amz: 'ⵉⵜⵜⵓⴳⵉ ✕', en: 'Rejected ✕', es: 'Rechazado ✕', zh: '已拒绝 ✕', pt: 'Recusado ✕', de: 'Abgelehnt ✕', hi: 'अस्वीकृत ✕' })
                                : pickLang(lang, { ar: 'بانتظار المشرف', fr: 'En attente gérant', amz: 'ⴳ ⵓⵔⴰⵊⵓ', en: 'Awaiting Admin', es: 'Esperando admin', zh: '等待管理员审批', pt: 'Aguardando admin', de: 'Wartet auf Admin', hi: 'व्यवस्थापक की प्रतीक्षा में' })}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {myUnifiedCredits.length === 0 ? (
                    <div className="p-8 text-center rounded-2xl bg-white dark:bg-zinc-900/60 border border-zinc-200 dark:border-zinc-800 text-zinc-500 dark:text-zinc-400">
                      {pickLang(lang, {
                        ar: 'لا يوجد أي كريدي مفتوح مسجل باسمك حالياً ✓',
                        fr: 'Aucun crédit ouvert sous votre nom actuellement ✓',
                        amz: 'ⵓⵔ ⵉⵍⵍⵉ ⴽⵔⴰ ⵏ ⵓⴽⵔⵉⴷⵉ ⵉⵕⵥⵎⵏ ⵙ ⵢⵉⵙⵎ ⵏⵏⴽ ✓',
                        en: 'No open credits under your name right now ✓',
                        es: 'No hay créditos abiertos a tu nombre ahora ✓',
                        zh: '您名下当前暂无未结清赊账 ✓',
                        pt: 'Nenhum fiado em aberto no seu nome no momento ✓',
                        de: 'Aktuell keine offenen Kredite auf Ihren Namen ✓',
                        hi: 'फिलहाल आपके नाम कोई बकाया उधार नहीं है ✓',
                      })}
                    </div>
                  ) : filteredBarberCredits.length === 0 ? (
                    <div className="p-8 text-center rounded-2xl bg-white dark:bg-zinc-900/60 border border-zinc-200 dark:border-zinc-800 text-zinc-500 dark:text-zinc-400">
                      {pickLang(lang, {
                        ar: `لم يتم العثور على زبون يطابق "${barberCreditsSearch}"`,
                        fr: `Aucun client trouvé pour "${barberCreditsSearch}"`,
                        amz: `ⵓⵔ ⵉⵜⵜⵓⴼⴰ ⵓⵎⵣⴷⴰⵖ ⵉⵎⵙⴰⵙⴰⵏ ⴷ "${barberCreditsSearch}"`,
                        en: `No client matching "${barberCreditsSearch}"`,
                        es: `No se encontró ningún cliente para "${barberCreditsSearch}"`,
                        zh: `未找到匹配 "${barberCreditsSearch}" 的客户`,
                        pt: `Nenhum cliente encontrado para "${barberCreditsSearch}"`,
                        de: `Kein Kunde passend zu „${barberCreditsSearch}“ gefunden`,
                        hi: `"${barberCreditsSearch}" से मेल खाने वाला कोई ग्राहक नहीं मिला`,
                      })}
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {filteredBarberCredits.map(({ acc, barberShare }) => {
                        const rowKey = `barber_acc_${acc.accountKey}`;
                        const effRem = barberShare.totalMAD;
                        const isOpen = barberCreditReqKey === rowKey;
                        const isHistoryOpen = Boolean(expandedBarberCreditHistoryKeys[acc.accountKey]);

                        const matchingCaisse = acc.openCaisseEntries.filter(
                          (e) =>
                            matchesCaisseBarber(e.barberId, e.barberName, session.barberId, barberRoster) &&
                            getEffectiveCaisseCreditRemaining(e) > 0
                        );
                        const matchingManual = acc.manualRecords.filter(
                          (r) =>
                            getManualCreditRemainingForBarber(r, session.barberId, barberRoster) > 0
                        );
                        const matchingSourceIds = new Set<string>([
                          ...matchingCaisse.map((e) => e.id),
                          ...matchingManual.map((r) => r.id),
                        ]);

                        const requestTarget: {
                          sourceType: 'caisse' | 'manual' | 'aggregate';
                          sourceId?: string;
                        } =
                          matchingCaisse.length === 1 && matchingManual.length === 0
                            ? { sourceType: 'caisse', sourceId: matchingCaisse[0].id }
                            : matchingManual.length === 1 && matchingCaisse.length === 0
                            ? { sourceType: 'manual', sourceId: matchingManual[0].id }
                            : acc.primaryPhone
                            ? { sourceType: 'aggregate' }
                            : matchingCaisse.length > 0
                            ? { sourceType: 'caisse', sourceId: matchingCaisse[0].id }
                            : { sourceType: 'manual', sourceId: matchingManual[0]?.id };

                        const hasPending = mySettlementReqs.some(
                          (r) =>
                            r.status === 'pending' &&
                            ((r.sourceId && matchingSourceIds.has(r.sourceId)) ||
                              (Boolean(acc.normalizedPhone) &&
                                r.normalizedPhone === acc.normalizedPhone))
                        );

                        const myTransactions = acc.transactions.filter(
                          (tx) =>
                            !tx.barberId ||
                            matchesCaisseBarber(tx.barberId, tx.barberName, session.barberId, barberRoster)
                        );

                        const waUrl = buildCreditWhatsAppReminderUrl({
                          clientPhone: acc.primaryPhone,
                          clientName: acc.clientName,
                          amountOwedMAD: effRem,
                          creditorName: session.name,
                          creditDate: acc.latestDate,
                          lang,
                        });

                        return (
                          <div
                            key={rowKey}
                            role="button"
                            tabIndex={0}
                            onClick={() => openBarberCreditProfile(acc, 'add')}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                openBarberCreditProfile(acc, 'add');
                              }
                            }}
                            className="p-3.5 rounded-2xl bg-white dark:bg-[#141720] border border-stone-200 dark:border-zinc-800 hover:border-orange-300 dark:hover:border-orange-500/50 cursor-pointer transition-all space-y-2.5"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div>
                                <div className="font-black text-sm text-zinc-900 dark:text-white flex flex-wrap items-center gap-2">
                                  <span>{acc.clientName}</span>
                                  {barberShare.caisseMAD > 0 && (
                                    <span className="text-[10px] px-2 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 font-bold">
                                      {pickLang(lang, { ar: 'من لاكيس', fr: 'Depuis Caisse', amz: 'ⵙⴳ ⵍⴰⴽⵉⵙ', en: 'From Caisse', es: 'Desde Caja', zh: '来自收银台', pt: 'Do Caixa', de: 'Aus Kasse', hi: 'कैश से' })} ({barberShare.caisseMAD} MAD)
                                    </span>
                                  )}
                                  {barberShare.manualMAD > 0 && (
                                    <span className="text-[10px] px-2 py-0.5 rounded bg-amber-100 dark:bg-amber-500/20 text-amber-800 dark:text-amber-300 font-bold">
                                      {pickLang(lang, { ar: 'سجل الكريدي', fr: 'Carnet Crédit', amz: 'ⴰⵍⵓⴳ ⵏ ⵓⴽⵔⵉⴷⵉ', en: 'Credit Ledger', es: 'Registro Crédito', zh: '赊账账本', pt: 'Caderno de Fiado', de: 'Kreditbuch', hi: 'उधार बही' })} ({barberShare.manualMAD} MAD)
                                    </span>
                                  )}
                                  {acc.openBarberIds.length >= 2 && (
                                    <span className="text-[10px] px-2 py-0.5 rounded bg-indigo-50 dark:bg-indigo-500/15 border border-indigo-200 dark:border-indigo-500/35 text-indigo-800 dark:text-indigo-200 font-bold">
                                      {pickLang(lang, {
                                        ar: `حساب موحد (إجمالي الصالون: ${acc.totalOwedMAD} MAD)`,
                                        fr: `Compte unifié (Total salon : ${acc.totalOwedMAD} MAD)`,
                                        amz: `ⴰⵎⵉⴹⴰⵏ ⵉⵎⵓⵏⵏ (ⴰⵎⵖⵔⵓⴷ: ${acc.totalOwedMAD} MAD)`,
                                        en: `Unified Account (Salon Total: ${acc.totalOwedMAD} MAD)`,
                                        es: `Cuenta unificada (Total salón: ${acc.totalOwedMAD} MAD)`,
                                        zh: `合并账户（门店总计：${acc.totalOwedMAD} MAD）`,
                                        pt: `Conta unificada (Total salão: ${acc.totalOwedMAD} MAD)`,
                                        de: `Sammelkonto (Salon gesamt: ${acc.totalOwedMAD} MAD)`,
                                        hi: `एकीकृत खाता (सैलून कुल: ${acc.totalOwedMAD} MAD)`,
                                      })}
                                    </span>
                                  )}
                                  {hasPending && (
                                    <span className="text-[10px] px-2 py-0.5 rounded bg-amber-100 dark:bg-amber-500/20 text-amber-800 dark:text-amber-300 font-bold">
                                      {pickLang(lang, { ar: 'طلب معلق', fr: 'Demande en attente', amz: 'ⵜⵓⵜⵜⵔⴰ ⴳ ⵓⵔⴰⵊⵓ', en: 'Pending Request', es: 'Solicitud pendiente', zh: '待审批请求', pt: 'Pedido pendente', de: 'Anfrage offen', hi: 'लंबित अनुरोध' })}
                                    </span>
                                  )}
                                </div>
                                <div className="text-[11px] font-mono text-zinc-500 mt-0.5 flex flex-wrap items-center gap-2">
                                  {acc.allPhones.map((ph, idx) => (
                                    <span key={`${ph}-${idx}`} dir="ltr">
                                      {ph}
                                    </span>
                                  ))}
                                  <span>· {acc.latestDate}</span>
                                </div>
                              </div>
                              <div
                                className="flex flex-wrap items-center gap-1.5"
                                onClick={(e) => e.stopPropagation()}
                              >
                                <span className="px-3 py-1 rounded-xl bg-orange-50 dark:bg-orange-500/15 border border-orange-200 dark:border-orange-500/30 font-mono font-black text-orange-800 dark:text-orange-200 tabular-nums">
                                  {effRem} MAD
                                </span>
                                <button
                                  type="button"
                                  onClick={() => openBarberCreditProfile(acc, 'add')}
                                  className="px-2.5 py-1.5 rounded-lg bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-zinc-800 dark:text-zinc-200 font-bold inline-flex items-center gap-1 cursor-pointer"
                                  title={pickLang(lang, {
                                    ar: 'فتح ملف الزبون والسجل الكامل',
                                    fr: 'Ouvrir la fiche client & historique complet',
                                    amz: 'ⴰⵕⵥⵥⵓⵎ ⵏ ⵓⴼⴰⵢⵍⵓ & ⵓⵎⵣⵔⵓⵢ',
                                    en: 'Open client profile & full log',
                                    es: 'Abrir ficha del cliente e historial',
                                    zh: '打开客户档案与完整记录',
                                    pt: 'Abrir perfil do cliente e histórico',
                                    de: 'Kundenprofil & Verlauf öffnen',
                                    hi: 'ग्राहक प्रोफ़ाइल और पूरा लॉग खोलें',
                                  })}
                                >
                                  <History className="w-3.5 h-3.5 text-orange-600 dark:text-orange-400" />
                                  <span>
                                    {pickLang(lang, { ar: 'الملف والسجل', fr: 'Fiche & Journal', amz: 'ⴰⴼⴰⵢⵍⵓ & ⵓⵎⵣⵔⵓⵢ', en: 'Profile & Log', es: 'Perfil e Historial', zh: '档案与明细', pt: 'Perfil e Histórico', de: 'Profil & Verlauf', hi: 'प्रोफ़ाइल व लॉग' })}
                                  </span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => openBarberCreditProfile(acc, 'add')}
                                  className="px-2.5 py-1.5 rounded-lg bg-orange-600 hover:bg-orange-500 text-white font-black inline-flex items-center gap-1 cursor-pointer"
                                  title={pickLang(lang, {
                                    ar: 'إضافة كريدي جديد لهذا الزبون',
                                    fr: 'Ajouter un nouveau crédit pour ce client',
                                    amz: 'ⵔⵏⵓ ⴰⴽⵔⵉⴷⵉ ⴰⵎⴰⵢⵏⵓ ⵉ ⵓⵎⵣⴷⴰⵖ ⴰⴷ',
                                    en: 'Add new credit for this client',
                                    es: 'Añadir nuevo crédito a este cliente',
                                    zh: '为该客户新增赊账',
                                    pt: 'Adicionar novo fiado para este cliente',
                                    de: 'Neuen Kredit für diesen Kunden hinzufügen',
                                    hi: 'इस ग्राहक के लिए नया उधार जोड़ें',
                                  })}
                                >
                                  <Plus className="w-3.5 h-3.5" />
                                  <span>
                                    {pickLang(lang, { ar: 'إضافة', fr: 'Ajouter', amz: 'ⵔⵏⵓ', en: 'Add', es: 'Añadir', zh: '新增', pt: 'Adicionar', de: 'Hinzufügen', hi: 'जोड़ें' })}
                                  </span>
                                </button>
                                {waUrl && (
                                  <a
                                    href={waUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold inline-flex items-center gap-1"
                                  >
                                    <MessageCircle className="w-3.5 h-3.5" />
                                    <span>
                                      {pickLang(lang, { ar: 'واتساب', fr: 'WhatsApp', amz: 'WhatsApp', en: 'WhatsApp', es: 'WhatsApp', zh: 'WhatsApp', pt: 'WhatsApp', de: 'WhatsApp', hi: 'व्हाट्सएप' })}
                                    </span>
                                  </a>
                                )}
                                <button
                                  type="button"
                                  onClick={() => {
                                    setBarberCreditReqKey(isOpen ? null : rowKey);
                                    setBarberCreditReqAction('pay');
                                    setBarberCreditReqPaymentMethod('cash');
                                    setBarberCreditReqAmount(String(effRem));
                                    setBarberCreditReqNote('');
                                  }}
                                  className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-white font-black cursor-pointer"
                                >
                                  {pickLang(lang, {
                                    ar: 'يخلص ولا يفك من الكريدي',
                                    fr: 'Payer ou solder le crédit',
                                    amz: 'ⴰⴼⵔⴰ ⵏⵖ ⴰⵙⵉⴼⴹ ⵏ ⵓⴽⵔⵉⴷⵉ',
                                    en: 'Pay or clear credit',
                                    es: 'Pagar o saldar crédito',
                                    zh: '付款或核销赊账',
                                    pt: 'Pagar ou quitar fiado',
                                    de: 'Kredit zahlen oder bereinigen',
                                    hi: 'उधार चुकाएँ या साफ़ करें',
                                  })}
                                </button>
                              </div>
                            </div>

                            {isOpen && (
                              <div
                                onClick={(e) => e.stopPropagation()}
                                className="p-3 rounded-xl bg-zinc-50 dark:bg-zinc-950/80 border border-zinc-200 dark:border-zinc-800 space-y-2"
                              >
                                <div className="grid grid-cols-2 gap-2">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setBarberCreditReqAction('pay');
                                      setBarberCreditReqPaymentMethod('cash');
                                    }}
                                    className={`py-1.5 px-2 rounded-lg font-black border cursor-pointer ${
                                      barberCreditReqAction === 'pay'
                                        ? 'bg-emerald-600 text-white border-emerald-600'
                                        : 'bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-700'
                                    }`}
                                  >
                                    {pickLang(lang, {
                                      ar: 'يخلص الكريدي (أداء)',
                                      fr: 'Payer le crédit (Encaissement)',
                                      amz: 'ⴰⴼⵔⴰ ⵏ ⵓⴽⵔⵉⴷⵉ',
                                      en: 'Pay Credit (Payment)',
                                      es: 'Pagar crédito (Pago)',
                                      zh: '偿还赊账（付款）',
                                      pt: 'Pagar fiado (Pagamento)',
                                      de: 'Kredit bezahlen',
                                      hi: 'उधार चुकाएँ (भुगतान)',
                                    })}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setBarberCreditReqAction('clear')}
                                    className={`py-1.5 px-2 rounded-lg font-black border cursor-pointer ${
                                      barberCreditReqAction === 'clear'
                                        ? 'bg-amber-600 text-white border-amber-600'
                                        : 'bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-700'
                                    }`}
                                  >
                                    {pickLang(lang, {
                                      ar: 'يفك من الكريدي (تسوية)',
                                      fr: 'Solder le crédit (Régularisation)',
                                      amz: 'ⴰⵙⵉⴼⴹ ⵏ ⵓⴽⵔⵉⴷⵉ',
                                      en: 'Clear Credit (Settlement)',
                                      es: 'Saldar crédito (Ajuste)',
                                      zh: '核销赊账（结算）',
                                      pt: 'Quitar fiado (Acerto)',
                                      de: 'Kredit bereinigen',
                                      hi: 'उधार साफ़ करें (निपटान)',
                                    })}
                                  </button>
                                </div>
                                {barberCreditReqAction === 'pay' && (
                                  <PaymentMethodToggle
                                    compact
                                    value={barberCreditReqPaymentMethod}
                                    onChange={setBarberCreditReqPaymentMethod}
                                  />
                                )}
                                <div className="flex flex-wrap items-center gap-2">
                                  <input
                                    type="number"
                                    min={1}
                                    max={effRem}
                                    value={barberCreditReqAmount}
                                    onChange={(e) => setBarberCreditReqAmount(e.target.value)}
                                    className="w-28 bg-white dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-700 rounded-lg px-2.5 py-1.5 font-mono font-bold text-zinc-900 dark:text-white"
                                  />
                                  <input
                                    type="text"
                                    value={barberCreditReqNote}
                                    onChange={(e) => setBarberCreditReqNote(e.target.value)}
                                    placeholder={pickLang(lang, {
                                      ar: 'ملاحظة للمشرف العام (اختياري)...',
                                      fr: 'Note pour le gérant (optionnel)...',
                                      amz: 'ⵜⴰⵏⵏⴰⵢⵜ ⵉ ⵓⵎⵙⵡⵓⵔⵉ (ⴰⴼⵔⴰⵏ)...',
                                      en: 'Note for Master Admin (optional)...',
                                      es: 'Nota para el administrador (opcional)...',
                                      zh: '给总管理员的备注（可选）...',
                                      pt: 'Observação para o gerente (opcional)...',
                                      de: 'Notiz für Hauptadmin (optional)...',
                                      hi: 'मुख्य व्यवस्थापक के लिए नोट (वैकल्पिक)...',
                                    })}
                                    className="flex-1 min-w-[160px] bg-white dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-700 rounded-lg px-2.5 py-1.5 text-zinc-900 dark:text-white"
                                  />
                                  <button
                                    type="button"
                                    disabled={barberCreditReqBusy}
                                    onClick={() =>
                                      void handleSubmitBarberCreditRequest({
                                        sourceType: requestTarget.sourceType,
                                        sourceId: requestTarget.sourceId,
                                        clientName: acc.clientName,
                                        clientPhone: acc.primaryPhone || undefined,
                                        maxAmount: effRem,
                                      })
                                    }
                                    className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-black cursor-pointer disabled:opacity-50"
                                  >
                                    {pickLang(lang, {
                                      ar: 'إرسال للمشرف ✓',
                                      fr: 'Envoyer au gérant ✓',
                                      amz: 'ⴰⵣⵏ ⵉ ⵓⵎⵙⵡⵓⵔⵉ ✓',
                                      en: 'Send to Admin ✓',
                                      es: 'Enviar al admin ✓',
                                      zh: '发送给管理员 ✓',
                                      pt: 'Enviar ao admin ✓',
                                      de: 'An Admin senden ✓',
                                      hi: 'व्यवस्थापक को भेजें ✓',
                                    })}
                                  </button>
                                </div>
                              </div>
                            )}

                            {/* Progressive Disclosure: Per-barber transaction history (collapsed by default) */}
                            {myTransactions.length > 0 && (
                              <div
                                onClick={(e) => e.stopPropagation()}
                                className="pt-1 border-t border-stone-100 dark:border-zinc-800/80"
                              >
                                <button
                                  type="button"
                                  onClick={() =>
                                    setExpandedBarberCreditHistoryKeys((prev) => ({
                                      ...prev,
                                      [acc.accountKey]: !prev[acc.accountKey],
                                    }))
                                  }
                                  className="inline-flex items-center gap-1.5 text-[11px] font-bold text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-white cursor-pointer"
                                >
                                  <History className="w-3.5 h-3.5 text-orange-500" />
                                  <span>
                                    {pickLang(lang, {
                                      ar: `سجل العمليات (${myTransactions.length})`,
                                      fr: `Historique des opérations (${myTransactions.length})`,
                                      amz: `ⴰⵎⵣⵔⵓⵢ ⵏ ⵜⵎⵀⴰⵍ (${myTransactions.length})`,
                                      en: `Transaction Log (${myTransactions.length})`,
                                      es: `Historial de operaciones (${myTransactions.length})`,
                                      zh: `交易明细记录 (${myTransactions.length})`,
                                      pt: `Histórico de transações (${myTransactions.length})`,
                                      de: `Transaktionsverlauf (${myTransactions.length})`,
                                      hi: `लेनदेन लॉग (${myTransactions.length})`,
                                    })}
                                  </span>
                                  {isHistoryOpen ? (
                                    <ChevronUp className="w-3.5 h-3.5" />
                                  ) : (
                                    <ChevronDown className="w-3.5 h-3.5" />
                                  )}
                                </button>
                                {isHistoryOpen && (
                                  <div className="mt-2 space-y-1.5">
                                    {myTransactions.slice(0, 12).map((tx) => (
                                      <div
                                        key={tx.id}
                                        className="flex flex-wrap items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-zinc-50 dark:bg-zinc-950/70 border border-zinc-200 dark:border-zinc-800 text-[11px]"
                                      >
                                        <div className="flex flex-wrap items-center gap-1.5">
                                          <span
                                            className={`px-1.5 py-0.5 rounded text-[10px] font-black ${
                                              tx.type === 'add'
                                                ? 'bg-orange-100 dark:bg-orange-500/20 text-orange-800 dark:text-orange-200'
                                                : tx.type === 'payment'
                                                ? 'bg-emerald-100 dark:bg-emerald-500/20 text-emerald-800 dark:text-emerald-200'
                                                : tx.type === 'clear'
                                                ? 'bg-amber-100 dark:bg-amber-500/20 text-amber-800 dark:text-amber-200'
                                                : 'bg-zinc-200 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300'
                                            }`}
                                          >
                                            {tx.type === 'add'
                                              ? pickLang(lang, { ar: '+ كريدي', fr: '+ Crédit', amz: '+ ⴰⴽⵔⵉⴷⵉ', en: '+ Credit', es: '+ Crédito', zh: '+ 赊账', pt: '+ Fiado', de: '+ Kredit', hi: '+ उधार' })
                                              : tx.type === 'payment'
                                              ? pickLang(lang, { ar: 'خلاص', fr: 'Paiement', amz: 'ⴰⴼⵔⴰ', en: 'Payment', es: 'Pago', zh: '还款', pt: 'Pagamento', de: 'Zahlung', hi: 'भुगतान' })
                                              : tx.type === 'clear'
                                              ? pickLang(lang, { ar: 'تسوية', fr: 'Régularisation', amz: 'ⴰⵙⵉⴼⴹ', en: 'Cleared', es: 'Saldado', zh: '核销', pt: 'Quitado', de: 'Bereinigt', hi: 'निपटान' })
                                              : pickLang(lang, { ar: 'تعديل', fr: 'Modifié', amz: 'ⴰⵙⵏⴼⵍ', en: 'Edited', es: 'Editado', zh: '修改', pt: 'Editado', de: 'Bearbeitet', hi: 'संशोधित' })}
                                          </span>
                                          {tx.paymentMethod && (
                                            <span
                                              className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                                                tx.paymentMethod === 'online_bank'
                                                  ? 'bg-sky-100 dark:bg-sky-500/20 text-sky-800 dark:text-sky-200'
                                                  : 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-800 dark:text-emerald-200'
                                              }`}
                                            >
                                              {tx.paymentMethod === 'online_bank'
                                                ? pickLang(lang, { ar: 'أونلاين / الكونط', fr: 'En ligne / Banque', amz: 'ⴰⵏⵜⵉⵔⵏⵉⵜ / ⵍⴱⴰⵏⴽ', en: 'Online / Bank', es: 'En línea / Banco', zh: '在线 / 银行', pt: 'Online / Banco', de: 'Online / Bank', hi: 'ऑनलाइन / बैंक' })
                                                : pickLang(lang, { ar: 'نقداً / لاكيس', fr: 'Espèces / Caisse', amz: 'ⵉⵇⴰⵔⵉⴹⵏ / ⵍⴰⴽⵉⵙ', en: 'Cash / Caisse', es: 'Efectivo / Caja', zh: '现金 / 收银台', pt: 'Dinheiro / Caixa', de: 'Bar / Kasse', hi: 'नकद / कैश' })}
                                            </span>
                                          )}
                                          <span dir="ltr" className="font-mono text-zinc-500">
                                            {formatBarberCreditTxTime(tx.createdAt, tx.date)}
                                          </span>
                                          {tx.note && (
                                            <span className="text-zinc-600 dark:text-zinc-300">
                                              · {tx.note}
                                            </span>
                                          )}
                                          {tx.createdBy && (
                                            <span className="text-zinc-400">
                                              · {tx.createdBy}
                                            </span>
                                          )}
                                        </div>
                                        <div className="flex items-center gap-2">
                                          {typeof tx.balanceAfterMAD === 'number' && (
                                            <span className="text-[10px] font-mono text-zinc-500">
                                              {pickLang(lang, { ar: 'الباقي:', fr: 'Reste :', amz: 'ⵉⵇⵇⵉⵎ:', en: 'Remaining:', es: 'Resta:', zh: '剩余：', pt: 'Restante:', de: 'Rest:', hi: 'शेष:' })} {tx.balanceAfterMAD} MAD
                                            </span>
                                          )}
                                          <span className="font-mono font-black text-zinc-900 dark:text-white tabular-nums">
                                            {tx.type === 'add' ? '+' : tx.type === 'edit' ? '' : '-'}
                                            {tx.amountMAD} MAD
                                          </span>
                                        </div>
                                      </div>
                                    ))}
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}

                  <ClientCreditProfileModal
                    account={barberCreditProfileAccount}
                    onClose={() => setBarberCreditProfileKey(null)}
                    onAccountKeyChange={(nextKey) => setBarberCreditProfileKey(nextKey)}
                    roster={barberRoster}
                    staffName={session.name}
                    sessionRole={session.role}
                    defaultBarberId={session.barberId}
                    initialTab={barberCreditProfileTab}
                    allowSettlementRequest={true}
                  />
                </div>
              );
            })()}

            {workspaceSection === 'bookings' && (
              <>
            {showSmartReminders && (
              <SmartRemindersPanel
                bookings={bookings}
                crmMap={crmClientsMap}
                lang={lang}
                barberFilterId={
                  session.role === 'barber'
                    ? session.barberId || 'hassan'
                    : masterBarberFilter
                }
              />
            )}
            {scannedTicketNotice && (
              <div className="p-3.5 bg-blue-50 dark:bg-blue-950/50 border border-blue-200 dark:border-blue-500/40 rounded-xl text-xs text-blue-900 dark:text-blue-200 flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold">{scannedTicketNotice}</span>
                <div className="flex items-center gap-2">
                  {onOpenClientTracking && scannedLookupQuery && (
                    <button
                      type="button"
                      onClick={() => onOpenClientTracking(scannedLookupQuery)}
                      className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-black font-black text-[11px] flex items-center gap-1 cursor-pointer"
                    >
                      <ExternalLink className="w-3 h-3" />
                      <span>
                        {pickLang(lang, {
                          ar: 'فتح نافذة التتبع',
                          fr: 'Ouvrir le suivi',
                          amz: 'ⴰⵕⵥⵥⵓⵎ ⵏ ⵓⴹⴼⴰⵕ',
                          en: 'Open Tracking',
                          es: 'Abrir seguimiento',
                          zh: '打开进度追踪',
                          pt: 'Abrir Acompanhamento',
                          de: 'Verfolgung öffnen',
                          hi: 'ट्रैकिंग खोलें',
                        })}
                      </span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setScannedTicketNotice(null);
                      setScannedLookupQuery(null);
                    }}
                    className="p-1 text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            )}

            {/* Archive Filter & Summary Bar (Shown only in Archive tab) */}
            {activeTab === 'archive' && (
              <div className="p-3.5 rounded-xl bg-white dark:bg-[#141720] border border-amber-300/70 dark:border-amber-500/30 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-zinc-800 dark:text-zinc-200 font-black flex items-center gap-1.5">
                    <Archive className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                    <span>
                      {pickLang(lang, {
                        ar: `الأرشيف (${sortedArchiveBookings.length} موعد)`,
                        fr: `Archives (${sortedArchiveBookings.length} RDV)`,
                        amz: `ⴰⵕⵛⵉⴼ (${sortedArchiveBookings.length})`,
                        en: `Archive (${sortedArchiveBookings.length} bookings)`,
                        es: `Archivo (${sortedArchiveBookings.length} citas)`,
                        zh: `存档记录 (${sortedArchiveBookings.length} 条)`,
                        pt: `Arquivo (${sortedArchiveBookings.length} agend.)`,
                        de: `Archiv (${sortedArchiveBookings.length} Termine)`,
                        hi: `आर्काइव (${sortedArchiveBookings.length} बुकिंग)`,
                      })}
                    </span>
                  </span>
                  <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
                    {pickLang(lang, {
                      ar: '· يمكنك إرسال أي موعد غير مؤدى للكريدي بضغطة واحدة',
                      fr: '· Envoi rapide d’un RDV impayé vers le registre Crédit en un clic',
                      amz: '· ⴰⵣⵏ ⵉ ⵓⴽⵔⵉⴷⵉ ⵙ ⵢⴰⵜ ⵜⵓⵙⴷⵉⵜ',
                      en: '· One-step Send to Credit for unpaid archived bookings',
                      es: '· Envío rápido a Crédito en un clic',
                      zh: '· 支持一键将未结账归档预约转入赊账',
                      pt: '· Envio rápido para Crédito em um clique',
                      de: '· Ein-Klick-Transfer ins Kreditregister',
                      hi: '· एक क्लिक में उधार रजिस्टर में भेजें',
                    })}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="date"
                    value={archiveDateFilter}
                    onChange={(e) => setArchiveDateFilter(e.target.value)}
                    className="bg-zinc-50 dark:bg-black border border-zinc-200 dark:border-zinc-700 rounded-lg px-3 py-1.5 text-xs text-zinc-900 dark:text-white"
                  />
                  {(archiveDateFilter || searchQuery.trim() || statusFilter !== 'all' || masterBarberFilter !== 'all') && (
                    <button
                      type="button"
                      onClick={() => {
                        setArchiveDateFilter('');
                        setSearchQuery('');
                        setStatusFilter('all');
                        setMasterBarberFilter('all');
                      }}
                      className="px-2.5 py-1.5 rounded-lg bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-white text-xs font-bold cursor-pointer"
                    >
                      {pickLang(lang, {
                        ar: 'عرض الكل',
                        fr: 'Tout afficher',
                        amz: 'ⵙⴼⵙⵔ ⴰⴽⴽⵯ',
                        en: 'Reset filters',
                        es: 'Ver todo',
                        zh: '重置筛选',
                        pt: 'Mostrar tudo',
                        de: 'Alle anzeigen',
                        hi: 'सभी दिखाएँ',
                      })}
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* TODAY'S KPI METRICS (Interactive -> Centered Modal) */}
            {activeTab === 'today' && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <button
                  type="button"
                  onClick={() => setBookingKpiModal('today_all')}
                  className="text-start p-3.5 rounded-xl bg-white dark:bg-zinc-900/80 border border-zinc-200 dark:border-zinc-800 hover:border-zinc-400 dark:hover:border-zinc-600 shadow-2xs transition-all cursor-pointer group"
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-[10px] text-zinc-500 dark:text-zinc-400 uppercase font-bold tracking-wider block">
                      {pickLang(lang, {
                        ar: 'تذاكر اليوم',
                        fr: 'Tickets du jour',
                        amz: 'ⵉⵏⵜⵜⵉⴽⵉⵜⵏ ⵏ ⵡⴰⵙⵙⴰ',
                        en: "Today's Tickets",
                        es: 'Tickets de hoy',
                        zh: '今日工单',
                        pt: 'Tickets de Hoje',
                        de: 'Heutige Tickets',
                        hi: 'आज के टिकट',
                      })}
                    </span>
                    <Eye className="w-3.5 h-3.5 text-zinc-400 group-hover:text-zinc-700 dark:group-hover:text-zinc-200 transition-colors shrink-0" />
                  </div>
                  <span className="text-2xl font-black text-zinc-900 dark:text-white font-mono">{todayTickets.length}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setBookingKpiModal('pending')}
                  className="text-start p-3.5 rounded-xl bg-white dark:bg-zinc-900/80 border border-zinc-200 dark:border-zinc-800 hover:border-amber-400 dark:hover:border-amber-500/60 shadow-2xs transition-all cursor-pointer group"
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-[10px] text-amber-700 dark:text-amber-400 uppercase font-bold tracking-wider block">
                      {pickLang(lang, {
                        ar: 'قيد المراجعة (معلق)',
                        fr: 'En attente',
                        amz: 'ⴳ ⵓⵔⴰⵊⵓ',
                        en: 'Pending',
                        es: 'Pendientes',
                        zh: '待审核',
                        pt: 'Pendentes',
                        de: 'Ausstehend',
                        hi: 'लंबित',
                      })}
                    </span>
                    <Eye className="w-3.5 h-3.5 text-amber-500/70 group-hover:text-amber-700 dark:group-hover:text-amber-300 transition-colors shrink-0" />
                  </div>
                  <span className="text-2xl font-black text-amber-700 dark:text-amber-400 font-mono">{pendingCount}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setBookingKpiModal('confirmed')}
                  className="text-start p-3.5 rounded-xl bg-white dark:bg-zinc-900/80 border border-zinc-200 dark:border-zinc-800 hover:border-emerald-400 dark:hover:border-emerald-500/60 shadow-2xs transition-all cursor-pointer group"
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-[10px] text-emerald-700 dark:text-emerald-400 uppercase font-bold tracking-wider block">
                      {pickLang(lang, {
                        ar: 'مؤكد ومقبول',
                        fr: 'Confirmés',
                        amz: 'ⵉⵜⵜⵓⵙⵏⵜⵎⵏ',
                        en: 'Confirmed',
                        es: 'Confirmados',
                        zh: '已确认',
                        pt: 'Confirmados',
                        de: 'Bestätigt',
                        hi: 'पुष्ट',
                      })}
                    </span>
                    <Eye className="w-3.5 h-3.5 text-emerald-500/70 group-hover:text-emerald-700 dark:group-hover:text-emerald-300 transition-colors shrink-0" />
                  </div>
                  <span className="text-2xl font-black text-emerald-700 dark:text-emerald-400 font-mono">{confirmedCount}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setBookingKpiModal('rejected')}
                  className="text-start p-3.5 rounded-xl bg-white dark:bg-zinc-900/80 border border-zinc-200 dark:border-zinc-800 hover:border-rose-400 dark:hover:border-red-500/60 shadow-2xs transition-all cursor-pointer group"
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-[10px] text-rose-700 dark:text-red-400 uppercase font-bold tracking-wider block">
                      {pickLang(lang, {
                        ar: 'مرفوض / ملغى',
                        fr: 'Refusés / Annulés',
                        amz: 'ⵉⵜⵜⵓⵙⵔⵏ',
                        en: 'Rejected / Cancelled',
                        es: 'Rechazados / Cancelados',
                        zh: '已拒绝 / 已取消',
                        pt: 'Recusados / Cancelados',
                        de: 'Abgelehnt / Storniert',
                        hi: 'अस्वीकृत / रद्द',
                      })}
                    </span>
                    <Eye className="w-3.5 h-3.5 text-rose-500/70 group-hover:text-rose-700 dark:group-hover:text-red-300 transition-colors shrink-0" />
                  </div>
                  <span className="text-2xl font-black text-rose-700 dark:text-red-400 font-mono">{rejectedCount}</span>
                </button>
              </div>
            )}

            {/* WEEKLY TEAM WORKLOAD BAR CHART (Master Admin only — hidden from individual barbers) */}
            {activeTab === 'today' && session.role === 'master' && (
              <WeeklyWorkloadBarChart bookings={bookings} todayStr={todayStr} />
            )}

            {/* Filter Toolbar & Status Tabs */}
            <div className="p-4 rounded-xl bg-white dark:bg-zinc-900/60 border border-zinc-200 dark:border-zinc-800 space-y-3 shadow-2xs">
              <div className="flex flex-col sm:flex-row gap-3 items-center justify-between">
                
                {/* Search Input */}
                <ClearableSearchInput
                  value={searchQuery}
                  onChange={setSearchQuery}
                  placeholder={pickLang(lang, {
                    ar: 'بحث بالاسم أو الهاتف (06 / +212) أو التذكرة #SB...',
                    fr: 'Rechercher par nom, tél (06 / +212) ou ticket #SB...',
                    amz: 'ⵔⵣⵓ ⵙ ⵢⵉⵙⵎ, ⵓⵟⵟⵓⵏ ⵏⵖ #SB...',
                    en: 'Search by name, phone (06 / +212) or ticket #SB...',
                    es: 'Buscar por nombre, teléfono o ticket #SB...',
                    zh: '按姓名、电话 (06 / +212) 或工单 #SB 搜索...',
                    pt: 'Buscar por nome, telefone (06 / +212) ou ticket #SB...',
                    de: 'Nach Name, Telefon (06 / +212) oder Ticket #SB suchen...',
                    hi: 'नाम, फ़ोन (06 / +212) या टिकट #SB से खोजें...',
                  })}
                  className="w-full sm:w-80"
                />

                {/* Highly Visible Status Toggle Tabs */}
                <div className="flex items-center gap-1.5 overflow-x-auto w-full sm:w-auto">
                  <button
                    onClick={() => setStatusFilter('all')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap cursor-pointer border ${
                      statusFilter === 'all'
                        ? 'bg-zinc-900 dark:bg-zinc-200 text-white dark:text-black border-zinc-900 dark:border-zinc-200 shadow-xs'
                        : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-400 border-zinc-200 dark:border-zinc-700 hover:text-zinc-900 dark:hover:text-white'
                    }`}
                  >
                    {pickLang(lang, {
                      ar: 'الكل',
                      fr: 'Tous',
                      amz: 'ⴰⴽⴽⵯ',
                      en: 'All',
                      es: 'Todos',
                      zh: '全部',
                      pt: 'Todos',
                      de: 'Alle',
                      hi: 'सभी',
                    })}
                  </button>

                  <button
                    onClick={() => setStatusFilter('pending')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap cursor-pointer border ${
                      statusFilter === 'pending'
                        ? 'bg-amber-500 text-black border-amber-400 shadow-xs'
                        : 'bg-zinc-100 dark:bg-zinc-800 text-amber-700 dark:text-amber-400 border-zinc-200 dark:border-zinc-700 hover:bg-amber-50 dark:hover:bg-zinc-700'
                    }`}
                  >
                    {pickLang(lang, {
                      ar: 'معلق',
                      fr: 'En attente',
                      amz: 'ⴳ ⵓⵔⴰⵊⵓ',
                      en: 'Pending',
                      es: 'Pendiente',
                      zh: '待处理',
                      pt: 'Pendente',
                      de: 'Ausstehend',
                      hi: 'लंबित',
                    })}
                  </button>

                  <button
                    onClick={() => setStatusFilter('confirmed')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap cursor-pointer border ${
                      statusFilter === 'confirmed'
                        ? 'bg-emerald-600 text-white border-emerald-500 shadow-xs'
                        : 'bg-zinc-100 dark:bg-zinc-800 text-emerald-700 dark:text-emerald-400 border-zinc-200 dark:border-zinc-700 hover:bg-emerald-50 dark:hover:bg-zinc-700'
                    }`}
                  >
                    {pickLang(lang, {
                      ar: 'مقبول',
                      fr: 'Confirmé',
                      amz: 'ⵉⵜⵜⵓⵙⵏⵜⵎ',
                      en: 'Confirmed',
                      es: 'Confirmado',
                      zh: '已确认',
                      pt: 'Confirmado',
                      de: 'Bestätigt',
                      hi: 'पुष्ट',
                    })}
                  </button>

                  <button
                    onClick={() => setStatusFilter('completed')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap cursor-pointer border ${
                      statusFilter === 'completed'
                        ? 'bg-teal-600 text-white border-teal-500 shadow-xs'
                        : 'bg-zinc-100 dark:bg-zinc-800 text-teal-700 dark:text-teal-400 border-zinc-200 dark:border-zinc-700 hover:bg-teal-50 dark:hover:bg-zinc-700'
                    }`}
                  >
                    {pickLang(lang, {
                      ar: 'مكتمل',
                      fr: 'Terminé',
                      amz: 'ⵉⵙⵎⴷ',
                      en: 'Completed',
                      es: 'Completado',
                      zh: '已完成',
                      pt: 'Concluído',
                      de: 'Abgeschlossen',
                      hi: 'पूर्ण',
                    })}
                  </button>

                  <button
                    onClick={() => setStatusFilter('rejected')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap cursor-pointer border ${
                      statusFilter === 'rejected'
                        ? 'bg-red-600 text-white border-red-500 shadow-xs'
                        : 'bg-zinc-100 dark:bg-zinc-800 text-rose-700 dark:text-red-400 border-zinc-200 dark:border-zinc-700 hover:bg-rose-50 dark:hover:bg-zinc-700'
                    }`}
                  >
                    {pickLang(lang, {
                      ar: 'مرفوض / ملغى / تغيب',
                      fr: 'Refusé / Annulé / Absent',
                      amz: 'ⵉⵜⵜⵓⵙⵔ / ⵉⵏⵖⵓⴱⴰ',
                      en: 'Rejected / Cancelled / No-Show',
                      es: 'Rechazado / Cancelado',
                      zh: '已拒绝 / 已取消 / 爽约',
                      pt: 'Recusado / Cancelado / Falta',
                      de: 'Abgelehnt / Storniert / Nicht erschienen',
                      hi: 'अस्वीकृत / रद्द / अनुपस्थित',
                    })}
                  </button>
                </div>
              </div>

              {/* Master Admin & Caisse: Barber Filter Tabs with Subtle Identity Indicators */}
              {(session.role === 'master' || session.role === 'caisse') && (
                <div className="pt-2 border-t border-zinc-200 dark:border-zinc-800 flex items-center gap-2 overflow-x-auto text-xs">
                  <span className="text-zinc-500 dark:text-zinc-400 font-semibold text-[11px] flex items-center gap-1 flex-shrink-0">
                    <Users className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                    <span>
                      {pickLang(lang, {
                        ar: 'تصفية حسب الحلاق :',
                        fr: 'Filtrer par barbier :',
                        amz: 'ⴰⵙⵜⴰⵢ ⵙ ⵓⵎⴽⵕⴰⴹ :',
                        en: 'Filter by barber:',
                        es: 'Filtrar por barbero:',
                        zh: '按理发师筛选：',
                        pt: 'Filtrar por barbeiro:',
                        de: 'Nach Friseur filtern:',
                        hi: 'नाई के अनुसार फ़िल्टर करें:',
                      })}
                    </span>
                  </span>

                  <button
                    onClick={() => setMasterBarberFilter('all')}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer border ${
                      masterBarberFilter === 'all'
                        ? 'bg-zinc-900 dark:bg-zinc-200 text-white dark:text-black border-zinc-900 dark:border-zinc-200'
                        : 'bg-zinc-50 dark:bg-zinc-950 text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white border-zinc-200 dark:border-zinc-800'
                    }`}
                  >
                    {pickLang(lang, {
                      ar: 'كل الحلاقين',
                      fr: 'Tous les barbiers',
                      amz: 'ⵉⵎⴽⵕⴰⴹⵏ ⴰⴽⴽⵯ',
                      en: 'All Barbers',
                      es: 'Todos los barberos',
                      zh: '全部理发师',
                      pt: 'Todos os barbeiros',
                      de: 'Alle Friseure',
                      hi: 'सभी नाई',
                    })}{' '}
                    ({bookings.length})
                  </button>

                  {orderedAdminBarbers.map((b, idx) => {
                    const count = bookings.filter(
                      (item) => item.barberId === b.id || item.barberName.toLowerCase().includes(b.name.fr.toLowerCase().split(' ')[0])
                    ).length;
                    const tone = getBarberIdentityTokens(b.id, b.name.ar, b.colorName);
                    const isActive = masterBarberFilter === b.id;

                    return (
                      <button
                        key={b.id}
                        type="button"
                        onClick={() => setMasterBarberFilter(b.id)}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-black transition-all flex items-center gap-1.5 cursor-pointer border ${
                          isActive
                            ? `${tone.activeTabClass} shadow-xs`
                            : tone.softButtonClass
                        }`}
                      >
                        <span
                          className={`w-2.5 h-2.5 rounded-full inline-block ${
                            isActive ? 'bg-white dark:bg-current' : tone.dotClass
                          }`}
                        />
                        {idx < 4 && (
                          <span className="font-mono text-[10px] opacity-80">
                            {idx + 1}
                          </span>
                        )}
                        <span className="truncate">{b.name[lang] || b.name.ar || b.name.fr}</span>
                        <span className="opacity-75 font-mono">({count})</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Remaining Clients & Upcoming Days Summary Bar (Interactive -> Centered Modal) */}
            {activeTab === 'today' && (
              <div className="p-3 rounded-xl bg-white dark:bg-zinc-900/90 border border-zinc-200 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setBookingKpiModal('queue_active')}
                    className="px-2.5 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-500/15 dark:hover:bg-emerald-500/25 border border-emerald-200 dark:border-emerald-500/30 text-emerald-800 dark:text-emerald-300 font-black font-mono tabular-nums inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                  >
                    <span>
                      {pickLang(lang, {
                        ar: `باقي اليوم: ${todayActiveQueue.length} زبناء`,
                        fr: `Reste aujourd'hui : ${todayActiveQueue.length} clients`,
                        amz: `ⵉⵇⵇⵉⵎ ⴰⵙⵙⴰ: ${todayActiveQueue.length}`,
                        en: `Left today: ${todayActiveQueue.length} clients`,
                        es: `Restan hoy: ${todayActiveQueue.length} clientes`,
                        zh: `今日剩余：${todayActiveQueue.length} 位客户`,
                        pt: `Restantes hoje: ${todayActiveQueue.length} clientes`,
                        de: `Heute verbleibend: ${todayActiveQueue.length} Kunden`,
                        hi: `आज शेष: ${todayActiveQueue.length} ग्राहक`,
                      })}
                    </span>
                    <Eye className="w-3.5 h-3.5 opacity-75" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setBookingKpiModal('queue_future')}
                    className="px-2.5 py-1.5 rounded-lg bg-amber-50 hover:bg-amber-100 dark:bg-amber-500/15 dark:hover:bg-amber-500/25 border border-amber-200 dark:border-amber-500/30 text-amber-800 dark:text-amber-300 font-bold font-mono tabular-nums inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                  >
                    <span>
                      {pickLang(lang, {
                        ar: `الأيام القادمة / الأسبوع المقبل: ${futureUpcomingQueue.length}`,
                        fr: `Prochains jours / semaine : ${futureUpcomingQueue.length}`,
                        amz: `ⵓⵙⵙⴰⵏ ⴷ ⵉⴷⴷⴰⵏ: ${futureUpcomingQueue.length}`,
                        en: `Upcoming days / next week: ${futureUpcomingQueue.length}`,
                        es: `Próximos días / semana: ${futureUpcomingQueue.length}`,
                        zh: `未来几天/下周：${futureUpcomingQueue.length}`,
                        pt: `Próximos dias / semana: ${futureUpcomingQueue.length}`,
                        de: `Kommende Tage / Woche: ${futureUpcomingQueue.length}`,
                        hi: `आने वाले दिन / अगला सप्ताह: ${futureUpcomingQueue.length}`,
                      })}
                    </span>
                    <Eye className="w-3.5 h-3.5 opacity-75" />
                  </button>
                  {todayPastOrDoneQueue.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setBookingKpiModal('queue_done')}
                      className="px-2.5 py-1.5 rounded-lg bg-zinc-100 hover:bg-zinc-200 dark:bg-zinc-800 dark:hover:bg-zinc-700 text-zinc-700 dark:text-zinc-200 font-semibold font-mono tabular-nums inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                    >
                      <span>
                        {pickLang(lang, {
                          ar: `مرت / منتهية: ${todayPastOrDoneQueue.length}`,
                          fr: `Passés / terminés : ${todayPastOrDoneQueue.length}`,
                          amz: `ⵣⵔⵉⵏ / ⵙⵎⴷⵏ: ${todayPastOrDoneQueue.length}`,
                          en: `Passed / completed: ${todayPastOrDoneQueue.length}`,
                          es: `Pasados / terminados: ${todayPastOrDoneQueue.length}`,
                          zh: `已过/已完成：${todayPastOrDoneQueue.length}`,
                          pt: `Passados / concluídos: ${todayPastOrDoneQueue.length}`,
                          de: `Vorbei / erledigt: ${todayPastOrDoneQueue.length}`,
                          hi: `बीते / पूर्ण: ${todayPastOrDoneQueue.length}`,
                        })}
                      </span>
                      <Eye className="w-3.5 h-3.5 opacity-75" />
                    </button>
                  )}
                </div>
                <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
                  {pickLang(lang, {
                    ar: 'مرتبة زمنياً حسب أقرب ساعة · اضغط على أي بطاقة لعرض التفاصيل',
                    fr: 'Triés par heure la plus proche · Touchez une carte pour les détails',
                    amz: 'ⵜⵜⵓⵙⵜⴰⵢⵏ ⵙ ⵡⴰⴽⵓⴷ · ⴰⴷⵔ ⵅⴼ ⵜⴽⴰⵕⴹⴰ ⵉ ⵉⴼⵔⵓⵔⵉⵜⵏ',
                    en: 'Sorted chronologically · Tap any card to view details',
                    es: 'Ordenados por hora · Toca cualquier tarjeta para ver detalles',
                    zh: '按时间先后排序 · 点击卡片查看详情',
                    pt: 'Ordenados por horário · Toque no cartão para ver detalhes',
                    de: 'Chronologisch sortiert · Karte für Details antippen',
                    hi: 'समय के अनुसार क्रमबद्ध · विवरण देखने के लिए किसी भी कार्ड पर टैप करें',
                  })}
                </span>
              </div>
            )}

            {/* Bookings List */}
            {visibleBookings.length === 0 ? (
              <div className="text-center py-12 px-4 rounded-2xl bg-white dark:bg-zinc-900/40 border border-zinc-200 dark:border-zinc-800/80 space-y-3">
                <CalendarDays className="w-8 h-8 text-zinc-400 dark:text-zinc-600 mx-auto" />
                <p className="text-zinc-600 dark:text-zinc-400 text-xs font-medium">
                  {activeTab === 'today'
                    ? pickLang(lang, {
                        ar: `لا توجد مواعيد قادمة مبرمجة حالياً ابتداءً من اليوم (${formatDateDMY(todayStr)}).`,
                        fr: `Aucun rendez-vous à venir programmé à partir d’aujourd’hui (${formatDateDMY(todayStr)}).`,
                        amz: `ⵓⵔ ⵍⵍⵉⵏ ⵉⵙⵉⵀⴰⵔⵏ ⴷ ⵉⴷⴷⴰⵏ (${formatDateDMY(todayStr)}).`,
                        en: `No upcoming appointments scheduled from today (${formatDateDMY(todayStr)}).`,
                        es: `No hay próximas citas programadas desde hoy (${formatDateDMY(todayStr)}).`,
                        zh: `自今日 (${formatDateDMY(todayStr)}) 起暂无已安排的即将到来预约。`,
                        pt: `Nenhum agendamento futuro programado a partir de hoje (${formatDateDMY(todayStr)}).`,
                        de: `Ab heute (${formatDateDMY(todayStr)}) sind keine anstehenden Termine geplant.`,
                        hi: `आज (${formatDateDMY(todayStr)}) से कोई आगामी अपॉइंटमेंट निर्धारित नहीं है।`,
                      })
                    : pickLang(lang, {
                        ar: 'لا توجد أي تذاكر مطابقة في الأرشيف أو البحث.',
                        fr: 'Aucun ticket correspondant dans les archives.',
                        amz: 'ⵓⵔ ⵍⵍⵉⵏ ⵉⵏⵜⵜⵉⴽⵉⵜⵏ ⴳ ⵓⵕⵛⵉⴼ.',
                        en: 'No matching tickets found in archive.',
                        es: 'No hay tickets coincidentes en el archivo.',
                        zh: '存档或搜索结果中没有匹配的工单。',
                        pt: 'Nenhum ticket correspondente encontrado no arquivo.',
                        de: 'Keine passenden Tickets im Archiv gefunden.',
                        hi: 'आर्काइव या खोज में कोई मेल खाने वाला टिकट नहीं मिला।',
                      })}
                </p>
                {activeTab === 'today' && (bookings.length > 0 || archiveSearchMatchesCount > 0) && (
                  <div className="pt-1">
                    <button
                      type="button"
                      onClick={() => setActiveTab('archive')}
                      className="px-3 py-1.5 rounded-xl bg-amber-50 hover:bg-amber-100 dark:bg-amber-500/20 dark:hover:bg-amber-500/30 border border-amber-300 dark:border-amber-500/40 text-amber-800 dark:text-amber-300 text-xs font-bold transition-colors cursor-pointer"
                    >
                      {archiveSearchMatchesCount > 0
                        ? pickLang(lang, {
                            ar: `تم العثور على ${archiveSearchMatchesCount} نتيجة مطابقة في الأرشيف الكامل — عرض الآن`,
                            fr: `${archiveSearchMatchesCount} résultat(s) trouvé(s) dans les archives — Afficher`,
                            amz: `ⵜⵜⵓⴼⴰⵏ ${archiveSearchMatchesCount} ⴳ ⵓⵕⵛⵉⴼ — ⵙⴼⵙⵔ`,
                            en: `Found ${archiveSearchMatchesCount} match(es) in full archive — View now`,
                            es: `${archiveSearchMatchesCount} resultado(s) en archivo — Ver ahora`,
                            zh: `在完整存档中找到 ${archiveSearchMatchesCount} 条匹配结果 — 立即查看`,
                            pt: `${archiveSearchMatchesCount} resultado(s) encontrados no arquivo — Ver agora`,
                            de: `${archiveSearchMatchesCount} Treffer im Gesamtarchiv gefunden — Jetzt ansehen`,
                            hi: `पूरे आर्काइव में ${archiveSearchMatchesCount} परिणाम मिले — अभी देखें`,
                          })
                        : pickLang(lang, {
                            ar: `عرض جميع الحجوزات بالأرشيف (${bookings.length} حجز)`,
                            fr: `Voir toutes les archives (${bookings.length} tickets)`,
                            amz: `ⵙⴼⵙⵔ ⴰⵕⵛⵉⴼ ⴰⴽⴽⵯ (${bookings.length})`,
                            en: `View all archived bookings (${bookings.length})`,
                            es: `Ver todo el archivo (${bookings.length})`,
                            zh: `查看存档中的所有预约 (${bookings.length})`,
                            pt: `Ver todos os agendamentos arquivados (${bookings.length})`,
                            de: `Alle archivierten Buchungen ansehen (${bookings.length})`,
                            hi: `आर्काइव में सभी बुकिंग देखें (${bookings.length})`,
                          })}
                    </button>
                  </div>
                )}
              </div>
            ) : (
              (() => {
                const renderBookingCard = (booking: AppointmentBooking) => {
                  const clientNormalized = normalizeMoroccanPhoneDigits(booking.clientPhone);
                  const hasValidClientPhone = clientNormalized.length >= 6;
                  const clientPhoneClean = hasValidClientPhone
                    ? formatMoroccanWhatsAppNumber(booking.clientPhone)
                    : '';
                  const isNoteSaved = savedNoteId === booking.id;
                  const barberTone = getBarberIdentityTokens(booking.barberId, booking.barberName);
                  const isCardExpanded = Boolean(expandedBookingIds[booking.id]);
                  const crmProfile = hasValidClientPhone
                    ? crmClientsMap[getCrmDocId(booking.clientPhone)]
                    : undefined;
                  const clientBookingsForPhone = hasValidClientPhone
                    ? bookings.filter(
                        (item) =>
                          normalizeMoroccanPhoneDigits(item.clientPhone) === clientNormalized
                      )
                    : [];
                  const verifiedVisitsCount = getVerifiedVisitsCount(clientBookingsForPhone, crmProfile);
                  const loyaltyState = computeLoyaltyProgress(verifiedVisitsCount, lang);
                  const bookingCredit: ReturnType<typeof computeOutstandingCreditsForPhone> =
                    hasValidClientPhone
                      ? computeOutstandingCreditsForPhone(
                          booking.clientPhone,
                          caisseEntries,
                          manualCredits,
                          barberRoster
                        )
                      : {
                          hasCredit: false,
                          normalizedPhone: '',
                          totalOwedMAD: 0,
                          caisseCreditMAD: 0,
                          manualCreditMAD: 0,
                          caisseItems: [],
                          manualItems: [],
                          matchedClientNames: [],
                          creditDates: [],
                          creditorBreakdowns: [],
                        };
                  const durationLabel = booking.totalDurationMinutes
                    ? `${booking.totalDurationMinutes}m`
                    : '60m';
                  const {
                    totalMAD: totalPriceMAD,
                    advancePaidMAD,
                    remainingDueMAD,
                  } = getBookingPaymentBreakdown(booking);

                  return (
                    <div
                      key={booking.id}
                      className={`rounded-2xl border shadow-xs overflow-hidden transition-all ${barberTone.cardSurfaceClass} ${barberTone.topAccentClass} ${barberTone.borderLeftClass}`}
                    >
                      {/* Compact Single-Line Booking Header (Expandable on Tap) */}
                      <div className="p-3 sm:px-4 flex flex-wrap items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedBookingIds((prev) => ({
                              ...prev,
                              [booking.id]: !prev[booking.id],
                            }))
                          }
                          className="flex-1 min-w-[200px] flex items-center gap-2.5 text-start cursor-pointer"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="font-black text-sm text-zinc-900 dark:text-white truncate">
                                {booking.clientName}
                              </span>
                              <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold border ${barberTone.badgeClass}`}>
                                {booking.barberName.split(' ')[0]}
                              </span>
                              <span className="text-[11px] font-mono tabular-nums text-zinc-500 dark:text-zinc-400">
                                {booking.timeSlot === 'FLEXIBLE'
                                  ? pickLang(lang, {
                                      ar: 'مرن',
                                      fr: 'Flexible',
                                      amz: 'ⵉⴼⵙⵙⵓⵙ',
                                      en: 'Flexible',
                                      es: 'Flexible',
                                      zh: '弹性',
                                      pt: 'Flexível',
                                      de: 'Flexibel',
                                      hi: 'लचीला',
                                    })
                                  : formatTimeHM(booking.timeSlot)}{' '}
                                · {formatDateDMY(booking.date)} · {durationLabel}
                              </span>
                              <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${
                                booking.status === 'completed'
                                  ? 'bg-teal-50 text-teal-800 dark:bg-teal-500/20 dark:text-teal-300'
                                  : booking.status === 'confirmed'
                                  ? 'bg-emerald-50 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300'
                                  : booking.status === 'flexible_pending'
                                  ? 'bg-purple-50 text-purple-800 dark:bg-purple-500/20 dark:text-purple-300'
                                  : ['rejected', 'cancelled', 'no_show'].includes(booking.status)
                                  ? 'bg-rose-50 text-rose-800 dark:bg-rose-500/20 dark:text-rose-300'
                                  : 'bg-amber-50 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300'
                              }`}>
                                {booking.status === 'completed'
                                  ? pickLang(lang, { ar: 'حضر ✓', fr: 'Présent ✓', amz: 'ⵉⵍⵍⴰ ✓', en: 'Attended ✓', es: 'Asistió ✓', zh: '已到店 ✓', pt: 'Compareceu ✓', de: 'Erschienen ✓', hi: 'उपस्थित ✓' })
                                  : booking.status === 'confirmed'
                                  ? pickLang(lang, { ar: 'مقبول', fr: 'Confirmé', amz: 'ⵉⵜⵜⵓⵙⵏⵜⵎ', en: 'Confirmed', es: 'Confirmado', zh: '已确认', pt: 'Confirmado', de: 'Bestätigt', hi: 'पुष्ट' })
                                  : booking.status === 'flexible_pending'
                                  ? pickLang(lang, { ar: 'وقت مرن', fr: 'Horaire flexible', amz: 'ⴰⴽⵓⴷ ⵉⴼⵙⵙⵓⵙⵏ', en: 'Flexible Time', es: 'Horario flexible', zh: '弹性时间', pt: 'Horário flexível', de: 'Flexibel', hi: 'लचीला समय' })
                                  : booking.status === 'no_show'
                                  ? pickLang(lang, { ar: 'تغيب', fr: 'Absent', amz: 'ⵉⵏⵖⵓⴱⴰ', en: 'No-Show', es: 'Ausente', zh: '爽约', pt: 'Falta', de: 'Nicht erschienen', hi: 'अनुपस्थित' })
                                  : booking.status === 'cancelled'
                                  ? pickLang(lang, { ar: 'ملغى', fr: 'Annulé', amz: 'ⵉⵜⵜⵓⵙⵔ', en: 'Cancelled', es: 'Cancelado', zh: '已取消', pt: 'Cancelado', de: 'Storniert', hi: 'रद्द' })
                                  : booking.status === 'rejected'
                                  ? pickLang(lang, { ar: 'مرفوض', fr: 'Refusé', amz: 'ⵉⵜⵜⵓⴳⵉ', en: 'Rejected', es: 'Rechazado', zh: '已拒绝', pt: 'Recusado', de: 'Abgelehnt', hi: 'अस्वीकृत' })
                                  : pickLang(lang, { ar: 'معلق', fr: 'En attente', amz: 'ⴳ ⵓⵔⴰⵊⵓ', en: 'Pending', es: 'Pendiente', zh: '待处理', pt: 'Pendente', de: 'Ausstehend', hi: 'लंबित' })}
                              </span>
                              {bookingCredit.hasCredit && (
                                <span
                                  className="px-2 py-0.5 rounded-md text-[10px] font-black bg-orange-100 text-orange-800 dark:bg-orange-500/20 dark:text-orange-300 border border-orange-300 dark:border-orange-500/40"
                                  title={pickLang(lang, {
                                    ar: `عليه كريدي سابق: ${bookingCredit.totalOwedMAD} MAD`,
                                    fr: `Crédit existant : ${bookingCredit.totalOwedMAD} MAD`,
                                    amz: `ⴰⴽⵔⵉⴷⵉ ⵉⵣⵔⵉⵏ: ${bookingCredit.totalOwedMAD} MAD`,
                                    en: `Prior credit balance: ${bookingCredit.totalOwedMAD} MAD`,
                                    es: `Crédito pendiente: ${bookingCredit.totalOwedMAD} MAD`,
                                    zh: `此前赊账余额：${bookingCredit.totalOwedMAD} MAD`,
                                    pt: `Fiado anterior: ${bookingCredit.totalOwedMAD} MAD`,
                                    de: `Offener Kredit: ${bookingCredit.totalOwedMAD} MAD`,
                                    hi: `पूर्व उधार शेष: ${bookingCredit.totalOwedMAD} MAD`,
                                  })}
                                >
                                  {pickLang(lang, { ar: 'كريدي', fr: 'Crédit', amz: 'ⴰⴽⵔⵉⴷⵉ', en: 'Credit', es: 'Crédito', zh: '赊账', pt: 'Fiado', de: 'Kredit', hi: 'उधार' })}: {bookingCredit.totalOwedMAD} MAD
                                </span>
                              )}
                              {advancePaidMAD > 0 && (
                                <span
                                  className={`px-2 py-0.5 rounded-md text-[10px] font-black border font-mono tabular-nums ${
                                    booking.caisseLoggedAt
                                      ? 'bg-teal-50 text-teal-800 dark:bg-teal-500/20 dark:text-teal-200 border-teal-300 dark:border-teal-500/40'
                                      : 'bg-amber-50 text-amber-900 dark:bg-amber-500/20 dark:text-amber-200 border-amber-300 dark:border-amber-500/40'
                                  }`}
                                >
                                  {booking.caisseLoggedAt
                                    ? pickLang(lang, {
                                        ar: `تسبيق ${advancePaidMAD} · خالص ✓`,
                                        fr: `Acompte ${advancePaidMAD} · Soldé ✓`,
                                        amz: `ⵜⴰⵣⵡⴰⵔⴰ ${advancePaidMAD} · ⵉⴼⵔⴰ ✓`,
                                        en: `Deposit ${advancePaidMAD} · Settled ✓`,
                                        es: `Anticipo ${advancePaidMAD} · Pagado ✓`,
                                        zh: `定金 ${advancePaidMAD} · 已结清 ✓`,
                                        pt: `Sinal ${advancePaidMAD} · Quitado ✓`,
                                        de: `Anzahlung ${advancePaidMAD} · Beglichen ✓`,
                                        hi: `अग्रिम ${advancePaidMAD} · चुकता ✓`,
                                      })
                                    : totalPriceMAD > 0
                                    ? pickLang(lang, {
                                        ar: `تسبيق: ${advancePaidMAD} · باقي: ${remainingDueMAD} MAD`,
                                        fr: `Acompte : ${advancePaidMAD} · Reste : ${remainingDueMAD} MAD`,
                                        amz: `ⵜⴰⵣⵡⴰⵔⴰ: ${advancePaidMAD} · ⵉⵇⵇⵉⵎ: ${remainingDueMAD} MAD`,
                                        en: `Deposit: ${advancePaidMAD} · Due: ${remainingDueMAD} MAD`,
                                        es: `Anticipo: ${advancePaidMAD} · Resta: ${remainingDueMAD} MAD`,
                                        zh: `定金：${advancePaidMAD} · 余款：${remainingDueMAD} MAD`,
                                        pt: `Sinal: ${advancePaidMAD} · Restante: ${remainingDueMAD} MAD`,
                                        de: `Anzahlung: ${advancePaidMAD} · Rest: ${remainingDueMAD} MAD`,
                                        hi: `अग्रिम: ${advancePaidMAD} · शेष: ${remainingDueMAD} MAD`,
                                      })
                                    : `${pickLang(lang, { ar: 'تسبيق', fr: 'Acompte', amz: 'ⵜⴰⵣⵡⴰⵔⴰ', en: 'Deposit', es: 'Anticipo', zh: '定金', pt: 'Sinal', de: 'Anzahlung', hi: 'अग्रिम' })}: ${advancePaidMAD} MAD`}
                                </span>
                              )}
                            </div>
                          </div>
                          {isCardExpanded ? (
                            <ChevronUp className="w-4 h-4 text-zinc-400 shrink-0" />
                          ) : (
                            <ChevronDown className="w-4 h-4 text-zinc-400 shrink-0" />
                          )}
                        </button>

                        {/* Quick Single-Line Actions: WhatsApp + حضر */}
                        <div className="flex items-center gap-1.5 shrink-0">
                          {hasValidClientPhone && (
                            <a
                              href={`https://wa.me/${clientPhoneClean}?text=${encodeURIComponent(
                                buildClientTicketWhatsAppMessage(booking)
                              )}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="min-h-[34px] px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-[11px] inline-flex items-center gap-1"
                              title="WhatsApp"
                            >
                              <MessageCircle className="w-3.5 h-3.5" />
                              <span className="hidden sm:inline">
                                {pickLang(lang, { ar: 'واتساب', fr: 'WhatsApp', amz: 'WhatsApp', en: 'WhatsApp', es: 'WhatsApp', zh: 'WhatsApp', pt: 'WhatsApp', de: 'WhatsApp', hi: 'व्हाट्सएप' })}
                              </span>
                            </a>
                          )}

                          {['pending', 'pending_quote'].includes(booking.status) && (
                            <button
                              type="button"
                              disabled={quickActionBusyId === booking.id}
                              onClick={() => handleConfirm(booking.id)}
                              className="min-h-[34px] px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-black text-[11px] inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                              title={pickLang(lang, {
                                ar: 'قبول وتأكيد هذا الطلب',
                                fr: 'Accepter & Confirmer',
                                amz: 'ⵙⵏⵜⵎ',
                                en: 'Accept & Confirm',
                                es: 'Aceptar y Confirmar',
                                zh: '接受并确认此预约',
                                pt: 'Aceitar e Confirmar',
                                de: 'Annehmen & Bestätigen',
                                hi: 'स्वीकार करें और पुष्टि करें',
                              })}
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>
                                {pickLang(lang, {
                                  ar: 'قبول',
                                  fr: 'Accepter',
                                  amz: 'ⵙⵏⵜⵎ',
                                  en: 'Accept',
                                  es: 'Aceptar',
                                  zh: '接受',
                                  pt: 'Aceitar',
                                  de: 'Annehmen',
                                  hi: 'स्वीकार करें',
                                })}
                              </span>
                            </button>
                          )}

                          {booking.status !== 'completed' &&
                            booking.status !== 'cancelled' &&
                            booking.status !== 'rejected' && (
                              <button
                                type="button"
                                disabled={quickActionBusyId === booking.id}
                                onClick={() => handleMarkCompleted(booking)}
                                className="min-h-[34px] px-3 py-1 rounded-lg bg-teal-600 hover:bg-teal-500 text-white font-black text-[11px] inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                              >
                                <Check className="w-3.5 h-3.5" />
                                <span>
                                  {pickLang(lang, { ar: 'حضر', fr: 'Présent', amz: 'ⵉⵍⵍⴰ', en: 'Attended', es: 'Asistió', zh: '已到店', pt: 'Veio', de: 'Da', hi: 'उपस्थित' })}
                                </span>
                              </button>
                            )}

                          {!booking.caisseLoggedAt &&
                            !['cancelled', 'rejected'].includes(booking.status) && (
                            <>
                              <button
                                type="button"
                                onClick={() => openAdvancePromptForBooking(booking)}
                                className="min-h-[34px] px-2.5 py-1 rounded-lg bg-amber-600 hover:bg-amber-500 text-white font-bold text-[11px] inline-flex items-center gap-1 cursor-pointer"
                                title={pickLang(lang, {
                                  ar: 'تسجيل تسبيق لهذا الموعد في لاكيس',
                                  fr: 'Enregistrer un acompte en Caisse pour ce RDV',
                                  amz: 'ⵣⵎⵎⴻⵎ ⵜⴰⵣⵡⴰⵔⴰ ⵉ ⵓⵙⵉⵀⴰⵔ ⴰⴷ ⴳ ⵍⴰⴽⵉⵙ',
                                  en: 'Record deposit to Caisse for this appointment',
                                  es: 'Registrar anticipo en Caja para esta cita',
                                  zh: '在收银台记录此预约的定金',
                                  pt: 'Registrar sinal no Caixa para este agendamento',
                                  de: 'Anzahlung für diesen Termin in Kasse eintragen',
                                  hi: 'इस अपॉइंटमेंट के लिए कैश में अग्रिम दर्ज करें',
                                })}
                              >
                                <Coins className="w-3.5 h-3.5" />
                                <span>
                                  {pickLang(lang, { ar: 'تسبيق', fr: 'Acompte', amz: 'ⵜⴰⵣⵡⴰⵔⴰ', en: 'Deposit', es: 'Anticipo', zh: '定金', pt: 'Sinal', de: 'Anzahlung', hi: 'अग्रिम' })}
                                </span>
                              </button>
                              <button
                                type="button"
                                onClick={() => openCaissePromptForBooking(booking)}
                                className="min-h-[34px] px-2.5 py-1 rounded-lg bg-emerald-700 hover:bg-emerald-600 text-white font-bold text-[11px] inline-flex items-center gap-1 cursor-pointer"
                              >
                                <Wallet className="w-3.5 h-3.5" />
                                <span>
                                  {advancePaidMAD > 0
                                    ? `${pickLang(lang, { ar: 'الباقي', fr: 'Reste', amz: 'ⵉⵇⵇⵉⵎ', en: 'Rest', es: 'Resta', zh: '余款', pt: 'Resto', de: 'Rest', hi: 'शेष' })} (${remainingDueMAD})`
                                    : pickLang(lang, { ar: 'للاكيس', fr: 'Caisse', amz: 'ⵍⴰⴽⵉⵙ', en: 'Caisse', es: 'Caja', zh: '收银台', pt: 'Caixa', de: 'Kasse', hi: 'कैश' })}
                                </span>
                              </button>
                            </>
                          )}

                          {activeTab === 'archive' &&
                            (session.role === 'master' || session.role === 'caisse') &&
                            !booking.caisseLoggedAt &&
                            !['cancelled', 'rejected'].includes(booking.status) && (
                            <button
                              type="button"
                              disabled={archiveCreditBusyId === booking.id || Boolean(sentToCreditBookingIds[booking.id])}
                              onClick={async () => {
                                const creditAmt = remainingDueMAD > 0 ? remainingDueMAD : totalPriceMAD > 0 ? totalPriceMAD : 0;
                                if (creditAmt <= 0) {
                                  setArchiveCreditAmountPrompt({
                                    booking,
                                    amount: '30',
                                    note: `أرشيف (${booking.date} · ${booking.ticketNumber})`,
                                  });
                                  return;
                                }
                                setArchiveCreditBusyId(booking.id);
                                try {
                                  const targetBarberId = booking.barberId || 'hassan';
                                  const targetMeta = getCaisseBarberMeta(targetBarberId, barberRoster);
                                  await addManualClientCredit({
                                    clientName: booking.clientName,
                                    clientPhone: booking.clientPhone || '',
                                    barberId: targetBarberId,
                                    barberName: targetMeta.arName || booking.barberName,
                                    amountOwedMAD: creditAmt,
                                    creditDate: booking.date,
                                    note: `من الأرشيف (${booking.ticketNumber})`,
                                    createdBy: session.name,
                                    rosterMembers: barberRoster,
                                  });
                                  setSentToCreditBookingIds((prev) => ({ ...prev, [booking.id]: true }));
                                  showToast(
                                    `تم إرسال ${booking.clientName} (${creditAmt} MAD) للكريدي ✓`,
                                    '',
                                    'success'
                                  );
                                } catch (err) {
                                  console.error('Failed to move archived booking to credit:', err);
                                } finally {
                                  setArchiveCreditBusyId(null);
                                }
                              }}
                              className={`min-h-[34px] px-2.5 py-1 rounded-lg font-black text-[11px] inline-flex items-center gap-1 cursor-pointer transition-colors ${
                                sentToCreditBookingIds[booking.id]
                                  ? 'bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-300 dark:border-emerald-500/40 text-emerald-700 dark:text-emerald-300 cursor-default'
                                  : 'bg-orange-600 hover:bg-orange-500 text-white shadow-xs disabled:opacity-60'
                              }`}
                              title="تحويل مباشر إلى سجل الكريدي بضغطة واحدة"
                            >
                              <CreditCard className="w-3.5 h-3.5 shrink-0" />
                              <span>
                                {sentToCreditBookingIds[booking.id]
                                  ? 'أُرسل للكريدي ✓'
                                  : archiveCreditBusyId === booking.id
                                  ? 'جاري...'
                                  : 'إرسال للكريدي'}
                              </span>
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Expanded Full Details & Secondary Controls */}
                      {isCardExpanded && (
                        <div className="px-4 pb-4 pt-2 border-t border-zinc-100 dark:border-zinc-800 space-y-4">
                      {/* Top Bar: Ticket #, Barber Tag, Date & Time, Status */}
                      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-zinc-100 dark:border-zinc-800/80">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs font-black text-zinc-900 dark:text-white bg-zinc-100 dark:bg-black/60 px-2.5 py-1 rounded-lg border border-zinc-200 dark:border-zinc-800">
                            {booking.ticketNumber}
                          </span>
                          <span className="text-xs text-zinc-500 dark:text-zinc-400 font-mono tabular-nums">
                            {formatDateDMY(booking.date)} • {booking.timeSlot === 'FLEXIBLE' ? 'FLEXIBLE' : formatTimeHM(booking.timeSlot)}
                          </span>
                        </div>

                        {/* Status Badge + Inline CRM / Verified Milestone Badges */}
                        <div className="flex flex-wrap items-center gap-1.5">
                          {crmProfile?.isVip && (
                            <span className="px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-500/20 border border-amber-300 dark:border-amber-400/50 text-amber-800 dark:text-amber-300 text-[10px] font-bold">
                              👑 VIP
                            </span>
                          )}
                          {crmProfile?.isBanned && (
                            <span className="px-2 py-0.5 rounded-full bg-rose-100 dark:bg-red-600/30 border border-rose-300 dark:border-red-500/60 text-rose-800 dark:text-red-200 text-[10px] font-bold">
                              🚫{' '}
                              {pickLang(lang, {
                                ar: 'محظور',
                                fr: 'Bloqué',
                                amz: 'ⵉⵜⵜⵓⴳⴷⵍ',
                                en: 'Banned',
                                es: 'Bloqueado',
                                zh: '已封禁',
                                pt: 'Bloqueado',
                                de: 'Gesperrt',
                                hi: 'प्रतिबंधित',
                              })}
                            </span>
                          )}
                          <span
                            className="px-2.5 py-0.5 rounded-full bg-zinc-100 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-amber-800 dark:text-amber-300 text-[10px] font-mono font-bold tabular-nums flex items-center gap-1"
                            title={pickLang(lang, {
                              ar: 'تُحتسب الزيارات فقط بعد الضغط على تأكيد الحضور',
                              fr: 'Les visites ne sont comptées qu’après confirmation de présence',
                              amz: 'ⵉⵔⵣⴰⴼⵏ ⵜⵜⵓⵃⵙⴰⴱⵏ ⴷⴼⴼⵉⵔ ⵜⵉⵍⵉⵏⵜ',
                              en: 'Visits count only after confirming attendance',
                              es: 'Las visitas solo cuentan al confirmar asistencia',
                              zh: '仅在确认到店后计入访问次数',
                              pt: 'As visitas só contam após confirmar a presença',
                              de: 'Besuche zählen erst nach Anwesenheitsbestätigung',
                              hi: 'उपस्थिति की पुष्टि के बाद ही विज़िट गिनी जाती हैं',
                            })}
                          >
                            <span>
                              {pickLang(lang, {
                                ar: 'زيارات مؤكدة:',
                                fr: 'Visites vérifiées:',
                                amz: 'ⵉⵔⵣⴰⴼⵏ:',
                                en: 'Verified visits:',
                                es: 'Visitas:',
                                zh: '已核实到店：',
                                pt: 'Visitas verificadas:',
                                de: 'Bestätigte Besuche:',
                                hi: 'सत्यापित विज़िट:',
                              })}{' '}
                              {loyaltyState.verifiedVisits}
                            </span>
                            <span className="text-zinc-400 dark:text-zinc-500">·</span>
                            {loyaltyState.justUnlockedMilestone ? (
                              <span className="text-emerald-700 dark:text-emerald-300">
                                {loyaltyState.justUnlockedMilestone}/{loyaltyState.justUnlockedMilestone}{' '}
                                {pickLang(lang, {
                                  ar: 'مكتمل ✓',
                                  fr: 'Atteint ✓',
                                  amz: 'ⵉⵙⵎⴷ ✓',
                                  en: 'Unlocked ✓',
                                  es: 'Completado ✓',
                                  zh: '已解锁 ✓',
                                  pt: 'Desbloqueado ✓',
                                  de: 'Freigeschaltet ✓',
                                  hi: 'अनलॉक ✓',
                                })}{' '}
                                → {loyaltyState.nextMilestone}
                              </span>
                            ) : (
                              <span className="text-zinc-700 dark:text-zinc-300">
                                {loyaltyState.verifiedVisits}/{loyaltyState.nextMilestone}
                              </span>
                            )}
                          </span>
                          {booking.checkedInAt && (
                            <span className="px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-500/20 border border-emerald-300 dark:border-emerald-400/50 text-emerald-800 dark:text-emerald-300 text-[10px] font-bold flex items-center gap-1">
                              <ScanLine className="w-3 h-3" />
                              <span>
                                {pickLang(lang, {
                                  ar: 'وصل عبر QR ✓',
                                  fr: 'Arrivé via QR ✓',
                                  amz: 'ⵉⵓⵙⴰ ⵙ QR ✓',
                                  en: 'QR Checked-In ✓',
                                  es: 'Llegó por QR ✓',
                                  zh: '已扫码签到 ✓',
                                  pt: 'Check-in via QR ✓',
                                  de: 'Per QR eingecheckt ✓',
                                  hi: 'QR चेक-इन ✓',
                                })}
                              </span>
                            </span>
                          )}
                          {booking.caisseLoggedAt && (
                            <span className="px-2 py-0.5 rounded-full bg-teal-100 dark:bg-teal-500/20 border border-teal-300 dark:border-teal-400/50 text-teal-800 dark:text-teal-200 text-[10px] font-bold flex items-center gap-1">
                              <Wallet className="w-3 h-3" />
                              <span>
                                {pickLang(lang, {
                                  ar: 'مسجل في لاكيس ✓',
                                  fr: 'Enregistré en Caisse ✓',
                                  amz: 'ⵉⵍⵍⴰ ⴳ ⵍⴰⴽⵉⵙ ✓',
                                  en: 'In Caisse ✓',
                                  es: 'En Caja ✓',
                                  zh: '已入收银账 ✓',
                                  pt: 'No Caixa ✓',
                                  de: 'In Kasse ✓',
                                  hi: 'कैश में दर्ज ✓',
                                })}
                              </span>
                            </span>
                          )}
                          <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase tracking-wider border ${
                            booking.status === 'completed' ? 'bg-teal-100 text-teal-800 border-teal-300 dark:bg-teal-500/20 dark:text-teal-300 dark:border-teal-400/50' :
                            booking.status === 'confirmed' ? 'bg-emerald-100 text-emerald-800 border-emerald-300 dark:bg-emerald-500/20 dark:text-emerald-400 dark:border-emerald-500/40' :
                            booking.status === 'flexible_pending' ? 'bg-purple-100 text-purple-800 border-purple-300 dark:bg-purple-500/20 dark:text-purple-300 dark:border-purple-400/50' :
                            booking.status === 'pending' ? 'bg-amber-100 text-amber-800 border-amber-300 dark:bg-amber-500/20 dark:text-amber-400 dark:border-amber-500/40' :
                            booking.status === 'rescheduled' ? 'bg-blue-100 text-blue-800 border-blue-300 dark:bg-blue-500/20 dark:text-blue-400 dark:border-blue-500/40' :
                            booking.status === 'no_show' ? 'bg-orange-100 text-orange-800 border-orange-300 dark:bg-orange-500/20 dark:text-orange-300 dark:border-orange-500/40' :
                            booking.status === 'cancelled' ? 'bg-zinc-100 text-zinc-700 border-zinc-300 dark:bg-zinc-700/40 dark:text-zinc-300 dark:border-zinc-600' :
                            'bg-rose-100 text-rose-800 border-rose-300 dark:bg-red-500/20 dark:text-red-400 dark:border-red-500/40'
                          }`}>
                            {booking.status === 'completed'
                              ? pickLang(lang, {
                                  ar: 'مكتمل — حضر ✓',
                                  fr: 'Terminé — Présent ✓',
                                  amz: 'ⵉⵙⵎⴷ — ⵉⵍⵍⴰ ✓',
                                  en: 'Completed ✓',
                                  es: 'Completado ✓',
                                  zh: '已完成 — 已到店 ✓',
                                  pt: 'Concluído ✓',
                                  de: 'Abgeschlossen ✓',
                                  hi: 'पूर्ण — उपस्थित ✓',
                                })
                              : booking.status === 'confirmed'
                                ? pickLang(lang, {
                                    ar: 'مقبول',
                                    fr: 'Confirmé',
                                    amz: 'ⵉⵜⵜⵓⵙⵏⵜⵎ',
                                    en: 'Confirmed',
                                    es: 'Confirmado',
                                    zh: '已确认',
                                    pt: 'Confirmado',
                                    de: 'Bestätigt',
                                    hi: 'पुष्ट',
                                  })
                                : booking.status === 'flexible_pending'
                                  ? pickLang(lang, {
                                      ar: 'وقت مرن — بانتظار التعيين',
                                      fr: 'Horaire flexible — en attente',
                                      amz: 'ⴰⴽⵓⴷ ⵉⴼⵙⵙⵓⵙⵏ — ⴳ ⵓⵔⴰⵊⵓ',
                                      en: 'Flexible — Awaiting Barber',
                                      es: 'Flexible — Pendiente',
                                      zh: '弹性时间 — 等待理发师安排',
                                      pt: 'Flexível — Aguardando Barbeiro',
                                      de: 'Flexibel — Wartet auf Friseur',
                                      hi: 'लचीला समय — नाई की प्रतीक्षा में',
                                    })
                                  : booking.status === 'pending' || booking.status === 'pending_quote'
                                    ? pickLang(lang, {
                                        ar: 'معلق',
                                        fr: 'En attente',
                                        amz: 'ⴳ ⵓⵔⴰⵊⵓ',
                                        en: 'Pending',
                                        es: 'Pendiente',
                                        zh: '待处理',
                                        pt: 'Pendente',
                                        de: 'Ausstehend',
                                        hi: 'लंबित',
                                      })
                                    : booking.status === 'rescheduled'
                                      ? pickLang(lang, {
                                          ar: 'معدل',
                                          fr: 'Reporté',
                                          amz: 'ⵉⵜⵜⵓⵙⵏⴼⵍ',
                                          en: 'Rescheduled',
                                          es: 'Reprogramado',
                                          zh: '已改期',
                                          pt: 'Reagendado',
                                          de: 'Verschoben',
                                          hi: 'पुनर्निर्धारित',
                                        })
                                      : booking.status === 'no_show'
                                        ? pickLang(lang, {
                                            ar: 'تغيب',
                                            fr: 'Absent',
                                            amz: 'ⵉⵏⵖⵓⴱⴰ',
                                            en: 'No-Show',
                                            es: 'Ausente',
                                            zh: '爽约',
                                            pt: 'Não compareceu',
                                            de: 'Nicht erschienen',
                                            hi: 'अनुपस्थित',
                                          })
                                        : booking.status === 'cancelled'
                                          ? pickLang(lang, {
                                              ar: 'ملغى',
                                              fr: 'Annulé',
                                              amz: 'ⵉⵜⵜⵓⵙⵔ',
                                              en: 'Cancelled',
                                              es: 'Cancelado',
                                              zh: '已取消',
                                              pt: 'Cancelado',
                                              de: 'Storniert',
                                              hi: 'रद्द',
                                            })
                                          : pickLang(lang, {
                                              ar: 'مرفوض',
                                              fr: 'Refusé',
                                              amz: 'ⵉⵜⵜⵓⴳⵉ',
                                              en: 'Rejected',
                                              es: 'Rechazado',
                                              zh: '已拒绝',
                                              pt: 'Recusado',
                                              de: 'Abgelehnt',
                                              hi: 'अस्वीकृत',
                                            })}
                          </span>
                        </div>
                      </div>

                      {/* Barber-Assigned Optimal Time Selector for Flexible Bookings */}
                      {(booking.status === 'flexible_pending' ||
                        (booking.status === 'confirmed' && booking.timeSlot === 'FLEXIBLE')) &&
                        (() => {
                        const rankedSlots = getRankedAvailableSlotsForBarber(
                          booking.barberId,
                          booking.date,
                          booking.preferredTimeHint,
                          barberSchedules,
                          bookings,
                          booking.totalDurationMinutes || 30
                        ).slice(0, 6);
                        const isCustomOpen = flexCustomTargetId === booking.id;
                        const isFlexBusy = flexAssignBusyId === booking.id;

                        return (
                          <div className="p-3 rounded-xl bg-purple-50 dark:bg-purple-950/35 border border-purple-200 dark:border-purple-500/40 space-y-2.5 text-xs">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex items-center gap-2 font-black text-purple-900 dark:text-purple-200">
                                <CalendarClock className="w-4 h-4 text-purple-600 dark:text-purple-400 flex-shrink-0" />
                                <span>
                                  {pickLang(lang, {
                                    ar: 'الزبون طلب اختيار أفضل وقت متاح له • اضغط لتعيين الساعة وإشعار الزبون تلقائياً',
                                    fr: 'Le client vous laisse choisir le meilleur créneau • Cliquez pour attribuer et notifier',
                                    amz: 'ⴰⵎⵣⴷⴰⵖ ⵉⵙⵙⵓⵜⵔ ⴰⴽⵓⴷ ⴰⵎⵓⴼⴰⵢ • ⴰⴷⵔ ⵉ ⵓⵙⵏⵜⵎ',
                                    en: 'Client asked you to pick the best time • Tap a slot to assign & notify',
                                    es: 'El cliente pidió que elijas el mejor horario • Toca para asignar y notificar',
                                    zh: '客户请求您安排最佳空闲时段 • 点击即可分配并自动通知客户',
                                    pt: 'O cliente pediu para escolher o melhor horário • Toque para definir e notificar',
                                    de: 'Kunde bittet um beste Zeitwahl • Tippen zum Zuweisen & Benachrichtigen',
                                    hi: 'ग्राहक ने सर्वोत्तम समय चुनने का अनुरोध किया • असाइन और सूचित करने के लिए टैप करें',
                                  })}
                                </span>
                              </div>
                              {booking.preferredTimeHint && (
                                <span className="text-[11px] font-mono text-amber-800 dark:text-amber-300 bg-amber-100 dark:bg-amber-500/15 px-2 py-0.5 rounded-md border border-amber-300 dark:border-amber-500/30">
                                  {pickLang(lang, {
                                    ar: 'كان يفضل:',
                                    fr: 'Souhaité :',
                                    amz: 'ⵉⵔⴰ:',
                                    en: 'Preferred:',
                                    es: 'Preferido:',
                                    zh: '偏好时间：',
                                    pt: 'Preferido:',
                                    de: 'Bevorzugt:',
                                    hi: 'पसंदीदा:',
                                  })}{' '}
                                  {booking.preferredTimeHint}
                                </span>
                              )}
                            </div>

                            {rankedSlots.length > 0 ? (
                              <div className="flex flex-wrap gap-1.5">
                                {rankedSlots.map((slotOpt) => (
                                  <button
                                    key={`${slotOpt.date}-${slotOpt.time}`}
                                    type="button"
                                    disabled={isFlexBusy}
                                    onClick={() => handleAssignFlexibleTime(booking, slotOpt.date, slotOpt.time)}
                                    className="min-h-[38px] px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-bold text-xs flex items-center gap-1.5 shadow-xs cursor-pointer transition-colors"
                                  >
                                    {isFlexBusy ? (
                                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                                    ) : (
                                      <CheckCircle2 className="w-3.5 h-3.5" />
                                    )}
                                    <span>
                                      {slotOpt.date === booking.date
                                        ? pickLang(lang, {
                                            ar: 'نفس اليوم',
                                            fr: 'Même jour',
                                            amz: 'ⴰⵙⵙ ⴰⴷ',
                                            en: 'Same day',
                                            es: 'Mismo día',
                                            zh: '当天',
                                            pt: 'Mesmo dia',
                                            de: 'Gleicher Tag',
                                            hi: 'उसी दिन',
                                          })
                                        : formatDateDMY(slotOpt.date)}{' '}
                                      · {formatTimeHM(slotOpt.time)}
                                    </span>
                                  </button>
                                ))}
                              </div>
                            ) : (
                              <div className="text-[11px] text-amber-700 dark:text-amber-300">
                                {pickLang(lang, {
                                  ar: 'لا توجد ساعات شاغرة تلقائياً في الأيام الثلاثة القادمة، يمكنك تخصيص تاريخ ووقت يدوياً:',
                                  fr: 'Aucun créneau libre sur 3 jours, saisissez une date et heure manuellement :',
                                  amz: 'ⵓⵔ ⵍⵍⵉⵏ ⵉⴽⵓⴷⵏ ⴼⵙⵙⵓⵙⵏⵉⵏ, ⵙⴽⵛⵎ ⴰⵙⴰⴽⵓⴷ ⵙ ⵓⴼⵓⵙ:',
                                  en: 'No automatic slots free over the next 3 days. Set a date and time manually:',
                                  es: 'No hay horarios automáticos en 3 días. Asigna fecha y hora manualmente:',
                                  zh: '未来 3 天暂无自动空闲时段，您可以手动指定日期和时间：',
                                  pt: 'Sem horários automáticos livres nos próximos 3 dias. Defina data e hora manualmente:',
                                  de: 'Keine automatischen Termine in den nächsten 3 Tagen frei. Datum und Uhrzeit manuell festlegen:',
                                  hi: 'अगले 3 दिनों में कोई स्वतः खाली स्लॉट नहीं है, कृपया मैन्युअल रूप से दिनांक और समय तय करें:',
                                })}
                              </div>
                            )}

                            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                              <button
                                type="button"
                                onClick={() => {
                                  if (isCustomOpen) {
                                    setFlexCustomTargetId(null);
                                  } else {
                                    setFlexCustomTargetId(booking.id);
                                    setFlexCustomDate(booking.date);
                                    setFlexCustomTime(booking.preferredTimeHint || rankedSlots[0]?.time || '16:00');
                                  }
                                }}
                                className="text-[11px] font-bold text-purple-700 dark:text-purple-300 hover:underline cursor-pointer"
                              >
                                {isCustomOpen
                                  ? pickLang(lang, {
                                      ar: 'إخفاء التخصيص اليدوي',
                                      fr: 'Masquer la saisie manuelle',
                                      amz: 'ⵙⵙⵏⵜⵍ ⴰⵙⵖⵉⵡⵙ',
                                      en: 'Hide custom picker',
                                      es: 'Ocultar selector manual',
                                      zh: '隐藏手动选择',
                                      pt: 'Ocultar seleção manual',
                                      de: 'Manuelle Auswahl ausblenden',
                                      hi: 'मैन्युअल चयन छिपाएँ',
                                    })
                                  : pickLang(lang, {
                                      ar: 'تخصيص تاريخ وساعة أخرى يدوياً...',
                                      fr: 'Choisir une autre date/heure manuellement...',
                                      amz: 'ⵙⵜⵉ ⴰⵙⴰⴽⵓⴷ ⵢⴰⴹⵏ ⵙ ⵓⴼⵓⵙ...',
                                      en: 'Assign custom date & time...',
                                      es: 'Asignar fecha y hora manualmente...',
                                      zh: '手动指定其他日期与时间...',
                                      pt: 'Definir outra data e hora manualmente...',
                                      de: 'Anderes Datum & Uhrzeit manuell festlegen...',
                                      hi: 'मैन्युअल रूप से अन्य दिनांक और समय तय करें...',
                                    })}
                              </button>
                            </div>

                            {isCustomOpen && (
                              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1">
                                <input
                                  type="date"
                                  value={flexCustomDate}
                                  onChange={(e) => setFlexCustomDate(e.target.value)}
                                  className="bg-white dark:bg-black/60 border border-zinc-300 dark:border-zinc-700 rounded-lg px-2.5 py-2 text-xs text-zinc-900 dark:text-white"
                                />
                                <input
                                  type="time"
                                  value={flexCustomTime}
                                  onChange={(e) => setFlexCustomTime(e.target.value)}
                                  className="bg-white dark:bg-black/60 border border-zinc-300 dark:border-zinc-700 rounded-lg px-2.5 py-2 text-xs text-zinc-900 dark:text-white font-mono"
                                />
                                <button
                                  type="button"
                                  disabled={isFlexBusy}
                                  onClick={() => handleAssignFlexibleTime(booking, flexCustomDate, flexCustomTime)}
                                  className="min-h-[38px] px-3 py-2 rounded-lg bg-purple-600 hover:bg-purple-500 text-white font-black text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                                >
                                  <Check className="w-3.5 h-3.5" />
                                  <span>
                                    {pickLang(lang, {
                                      ar: 'تعيين وإشعار الزبون',
                                      fr: 'Attribuer et notifier',
                                      amz: 'ⵙⵏⵜⵎ & ⵣⵏ ⵜⵓⵣⵉⵏⵜ',
                                      en: 'Assign & Notify',
                                      es: 'Asignar y Notificar',
                                      zh: '分配并通知客户',
                                      pt: 'Atribuir e Notificar',
                                      de: 'Zuweisen & Benachrichtigen',
                                      hi: 'असाइन करें और सूचित करें',
                                    })}
                                  </span>
                                </button>
                              </div>
                            )}
                          </div>
                        );
                      })()}

                      {/* Quick Actions for Pending Appointments (Single-Tap Verify Completion & Cancel) */}
                      {(booking.status === 'pending' || booking.status === 'pending_quote') && (
                        <div className="p-2.5 rounded-xl bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                          <div className="flex items-center gap-2 text-xs font-bold text-amber-800 dark:text-amber-300">
                            <Clock className="w-4 h-4 text-amber-600 dark:text-amber-400 flex-shrink-0" />
                            <span>
                              {pickLang(lang, {
                                ar: 'إجراءات سريعة للطلب المعلق',
                                fr: 'Actions rapides (en attente)',
                                amz: 'ⵜⵉⴳⴰⵡⵉⵏ ⵜⵉⵔⵓⵔⴰⴷⵉⵏ',
                                en: 'Quick Actions for Pending Request',
                                es: 'Acciones rápidas (pendiente)',
                                zh: '待处理预约快捷操作',
                                pt: 'Ações Rápidas para Pedido Pendente',
                                de: 'Schnellaktionen für ausstehende Anfrage',
                                hi: 'लंबित अनुरोध के लिए त्वरित कार्रवाई',
                              })}
                            </span>
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 w-full sm:w-auto">
                            <button
                              type="button"
                              disabled={quickActionBusyId === booking.id}
                              onClick={() => handleMarkCompleted(booking)}
                              className="min-h-[44px] px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-500 text-white text-xs font-black flex items-center justify-center gap-1.5 shadow-sm border border-teal-500 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                              {quickActionBusyId === booking.id ? (
                                <RefreshCw className="w-4 h-4 animate-spin flex-shrink-0" />
                              ) : (
                                <Award className="w-4 h-4 flex-shrink-0" />
                              )}
                              <span>
                                {pickLang(lang, {
                                  ar: 'تأكيد الحضور والاكتمال',
                                  fr: 'Confirmer Présence',
                                  amz: 'ⵙⵏⵜⵎ ⵜⵉⵍⵉⵏⵜ',
                                  en: 'Verify Completion',
                                  es: 'Confirmar Asistencia',
                                  zh: '确认到店并完成',
                                  pt: 'Confirmar Presença',
                                  de: 'Erscheinen bestätigen',
                                  hi: 'उपस्थिति और समाप्ति की पुष्टि करें',
                                })}
                              </span>
                            </button>

                            <button
                              type="button"
                              disabled={quickActionBusyId === booking.id}
                              onClick={() => handleQuickCancel(booking)}
                              className="min-h-[44px] px-4 py-2 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-black flex items-center justify-center gap-1.5 shadow-sm border border-red-500 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                              {quickActionBusyId === booking.id ? (
                                <RefreshCw className="w-4 h-4 animate-spin flex-shrink-0" />
                              ) : (
                                <XCircle className="w-4 h-4 flex-shrink-0" />
                              )}
                              <span>
                                {pickLang(lang, {
                                  ar: 'إلغاء الحجز',
                                  fr: 'Annuler',
                                  amz: 'ⵙⵔ ⴰⵙⵉⵀⴰⵔ',
                                  en: 'Cancel Booking',
                                  es: 'Cancelar',
                                  zh: '取消预约',
                                  pt: 'Cancelar Agendamento',
                                  de: 'Buchung stornieren',
                                  hi: 'बुकिंग रद्द करें',
                                })}
                              </span>
                            </button>
                          </div>
                        </div>
                      )}

                      {booking.loyaltyRewardApplied && (
                        <div className="px-3 py-1.5 rounded-xl bg-amber-50 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-500/30 text-amber-800 dark:text-amber-300 text-[11px] font-bold flex items-center gap-1.5">
                          <Sparkles className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 flex-shrink-0" />
                          <span>{booking.loyaltyRewardApplied}</span>
                        </div>
                      )}

                      {bookingCredit.hasCredit && (
                        <div className="p-3 rounded-xl bg-orange-50 dark:bg-orange-950/35 border border-orange-300 dark:border-orange-500/45 text-xs space-y-2">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2 font-black text-orange-900 dark:text-orange-200">
                              <AlertCircle className="w-4 h-4 text-orange-600 dark:text-orange-400 shrink-0" />
                              <span>
                                {pickLang(lang, {
                                  ar: `تنبيه كريدي على الزبون (${bookingCredit.totalOwedMAD} MAD) — معلومة فقط ولا يمنع الحجز`,
                                  fr: `Alerte crédit client (${bookingCredit.totalOwedMAD} MAD) — info uniquement`,
                                  amz: `ⵜⴰⵎⴰⵜⴰⵔⵜ ⵏ ⵓⴽⵔⵉⴷⵉ (${bookingCredit.totalOwedMAD} MAD) — ⵓⵔ ⵉⵜⵜⴳⴷⴰⵍ ⴰⵙⵉⵀⴰⵔ`,
                                  en: `Client credit notice (${bookingCredit.totalOwedMAD} MAD) — info only, booking allowed`,
                                  es: `Aviso de crédito (${bookingCredit.totalOwedMAD} MAD) — solo informativo`,
                                  zh: `客户赊账提醒 (${bookingCredit.totalOwedMAD} MAD) — 仅作参考，不影响预约`,
                                  pt: `Aviso de fiado (${bookingCredit.totalOwedMAD} MAD) — apenas informativo`,
                                  de: `Kredithinweis (${bookingCredit.totalOwedMAD} MAD) — nur Info, Buchung erlaubt`,
                                  hi: `ग्राहक उधार सूचना (${bookingCredit.totalOwedMAD} MAD) — केवल जानकारी हेतु`,
                                })}
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                if (bookingSettlementOpenId === booking.id) {
                                  setBookingSettlementOpenId(null);
                                } else {
                                  setBookingSettlementOpenId(booking.id);
                                  setBookingSettlementAction('pay');
                                  setBookingSettlementPaymentMethod('cash');
                                  setBookingSettlementTargetBarberId('all');
                                  setBookingSettlementAmount(String(bookingCredit.totalOwedMAD));
                                  setBookingSettlementNote('');
                                }
                              }}
                              className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-black text-[11px] cursor-pointer"
                            >
                              {bookingSettlementOpenId === booking.id
                                ? pickLang(lang, { ar: 'إغلاق', fr: 'Fermer', amz: 'ⵇⵇⵏ', en: 'Close', es: 'Cerrar', zh: '关闭', pt: 'Fechar', de: 'Schließen', hi: 'बंद करें' })
                                : pickLang(lang, {
                                    ar: 'يخلص ولا يفك من الكريدي',
                                    fr: 'Payer ou solder le crédit',
                                    amz: 'ⴰⴼⵔⴰ ⵏⵖ ⴰⵙⵉⴼⴹ ⵏ ⵓⴽⵔⵉⴷⵉ',
                                    en: 'Pay or clear credit',
                                    es: 'Pagar o saldar crédito',
                                    zh: '付款或核销赊账',
                                    pt: 'Pagar ou quitar fiado',
                                    de: 'Kredit zahlen oder bereinigen',
                                    hi: 'उधार चुकाएँ या साफ़ करें',
                                  })}
                            </button>
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5">
                            {bookingCredit.creditorBreakdowns.map((cred) => (
                              <span
                                key={cred.creditorKey}
                                className="px-2 py-0.5 rounded-md bg-white dark:bg-zinc-900 border border-orange-200 dark:border-orange-500/35 text-[11px] font-bold text-orange-900 dark:text-orange-200"
                              >
                                {cred.creditorLabel}: {cred.amountMAD} MAD
                              </span>
                            ))}
                          </div>

                          {bookingSettlementOpenId === booking.id && (
                            <div className="p-2.5 rounded-lg bg-white dark:bg-zinc-950 border border-emerald-200 dark:border-emerald-500/40 space-y-2">
                              <div className="grid grid-cols-2 gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setBookingSettlementAction('pay');
                                    setBookingSettlementPaymentMethod('cash');
                                  }}
                                  className={`py-1.5 px-2 rounded-lg font-black text-[11px] border cursor-pointer ${
                                    bookingSettlementAction === 'pay'
                                      ? 'bg-emerald-600 text-white border-emerald-600'
                                      : 'bg-zinc-50 dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-700'
                                  }`}
                                >
                                  {pickLang(lang, {
                                    ar: 'يخلص الكريدي (أداء)',
                                    fr: 'Payer le crédit (Encaissement)',
                                    amz: 'ⴰⴼⵔⴰ ⵏ ⵓⴽⵔⵉⴷⵉ',
                                    en: 'Pay Credit (Payment)',
                                    es: 'Pagar crédito (Pago)',
                                    zh: '偿还赊账（付款）',
                                    pt: 'Pagar fiado (Pagamento)',
                                    de: 'Kredit bezahlen',
                                    hi: 'उधार चुकाएँ (भुगतान)',
                                  })}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setBookingSettlementAction('clear')}
                                  className={`py-1.5 px-2 rounded-lg font-black text-[11px] border cursor-pointer ${
                                    bookingSettlementAction === 'clear'
                                      ? 'bg-amber-600 text-white border-amber-600'
                                      : 'bg-zinc-50 dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-700'
                                  }`}
                                >
                                  {pickLang(lang, {
                                    ar: 'يفك من الكريدي (تسوية)',
                                    fr: 'Solder le crédit (Régularisation)',
                                    amz: 'ⴰⵙⵉⴼⴹ ⵏ ⵓⴽⵔⵉⴷⵉ',
                                    en: 'Clear Credit (Settlement)',
                                    es: 'Saldar crédito (Ajuste)',
                                    zh: '核销赊账（结算）',
                                    pt: 'Quitar fiado (Acerto)',
                                    de: 'Kredit bereinigen',
                                    hi: 'उधार साफ़ करें (निपटान)',
                                  })}
                                </button>
                              </div>

                              {bookingSettlementAction === 'pay' && (
                                <PaymentMethodToggle
                                  compact
                                  value={bookingSettlementPaymentMethod}
                                  onChange={setBookingSettlementPaymentMethod}
                                />
                              )}

                              <div className="flex flex-wrap items-center gap-2">
                                {bookingCredit.creditorBreakdowns.length > 1 && (
                                  <select
                                    value={bookingSettlementTargetBarberId}
                                    onChange={(e) => setBookingSettlementTargetBarberId(e.target.value)}
                                    className="bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 rounded-lg px-2 py-1.5 text-xs font-bold text-zinc-900 dark:text-white"
                                  >
                                    <option value="all">
                                      {pickLang(lang, { ar: 'الكل', fr: 'Tous', amz: 'ⴰⴽⴽⵯ', en: 'All', es: 'Todos', zh: '全部', pt: 'Todos', de: 'Alle', hi: 'सभी' })} ({bookingCredit.totalOwedMAD} MAD)
                                    </option>
                                    {bookingCredit.creditorBreakdowns.map((b) => (
                                      <option key={b.creditorKey} value={b.barberId || b.creditorKey}>
                                        {b.creditorLabel} ({b.amountMAD} MAD)
                                      </option>
                                    ))}
                                  </select>
                                )}
                                <input
                                  type="number"
                                  min={1}
                                  max={bookingCredit.totalOwedMAD}
                                  value={bookingSettlementAmount}
                                  onChange={(e) => setBookingSettlementAmount(e.target.value)}
                                  className="w-24 bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 rounded-lg px-2 py-1.5 font-mono font-bold text-zinc-900 dark:text-white"
                                />
                                <input
                                  type="text"
                                  value={bookingSettlementNote}
                                  onChange={(e) => setBookingSettlementNote(e.target.value)}
                                  placeholder={pickLang(lang, {
                                    ar: 'ملاحظة للمشرف العام (اختياري)...',
                                    fr: 'Note pour le gérant (optionnel)...',
                                    amz: 'ⵜⴰⵏⵏⴰⵢⵜ ⵉ ⵓⵎⵙⵡⵓⵔⵉ (ⴰⴼⵔⴰⵏ)...',
                                    en: 'Note for Master Admin (optional)...',
                                    es: 'Nota para el administrador (opcional)...',
                                    zh: '给总管理员的备注（可选）...',
                                    pt: 'Observação para o gerente (opcional)...',
                                    de: 'Notiz für Hauptadmin (optional)...',
                                    hi: 'मुख्य व्यवस्थापक के लिए नोट (वैकल्पिक)...',
                                  })}
                                  className="flex-1 min-w-[140px] bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 rounded-lg px-2 py-1.5 text-zinc-900 dark:text-white"
                                />
                                <button
                                  type="button"
                                  disabled={bookingSettlementBusy}
                                  onClick={async () => {
                                    const chosen =
                                      bookingSettlementTargetBarberId !== 'all'
                                        ? bookingCredit.creditorBreakdowns.find(
                                            (b) =>
                                              (b.barberId || b.creditorKey) ===
                                              bookingSettlementTargetBarberId
                                          )
                                        : undefined;
                                    const maxTarget = chosen
                                      ? chosen.amountMAD
                                      : bookingCredit.totalOwedMAD;
                                    const amt = Math.max(
                                      0,
                                      Number(bookingSettlementAmount) || maxTarget
                                    );
                                    if (amt <= 0) return;
                                    setBookingSettlementBusy(true);
                                    try {
                                      await submitCreditSettlementRequest({
                                        sourceType: 'aggregate',
                                        barberId: chosen?.barberId,
                                        barberName: chosen?.creditorLabel,
                                        clientName: booking.clientName,
                                        clientPhone: booking.clientPhone,
                                        actionType: bookingSettlementAction,
                                        paymentMethod: bookingSettlementAction === 'pay' ? bookingSettlementPaymentMethod : undefined,
                                        originalRemainingMAD: maxTarget,
                                        requestedAmountMAD: amt,
                                        note: bookingSettlementNote.trim() || undefined,
                                        submittedBy: session.name,
                                        submittedRole:
                                          session.role === 'caisse'
                                            ? 'caisse'
                                            : session.role === 'master'
                                            ? 'master'
                                            : 'barber',
                                      });
                                      setBookingSettlementOpenId(null);
                                      setBookingSettlementPaymentMethod('cash');
                                      showToast(
                                        pickLang(lang, {
                                          ar: 'تم إرسال طلب خلاص/فك الكريدي للمشرف العام ✓',
                                          fr: 'Demande de règlement de crédit envoyée au gérant ✓',
                                          amz: 'ⵜⵓⵣⵉⵏⵜ ⵏ ⵓⴼⵔⴰ ⵏ ⵓⴽⵔⵉⴷⵉ ⵜⵜⵓⵣⵏ ✓',
                                          en: 'Credit settlement request sent to Master Admin ✓',
                                          es: 'Solicitud de liquidación de crédito enviada ✓',
                                          zh: '赊账结清请求已发送至总管理员 ✓',
                                          pt: 'Solicitação de acerto de fiado enviada ✓',
                                          de: 'Kreditbereinigungsanfrage an Hauptadmin gesendet ✓',
                                          hi: 'उधार निपटान अनुरोध मुख्य व्यवस्थापक को भेजा गया ✓',
                                        }),
                                        '',
                                        'success'
                                      );
                                    } catch (err) {
                                      console.error('Failed to submit booking credit request:', err);
                                    } finally {
                                      setBookingSettlementBusy(false);
                                    }
                                  }}
                                  className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-black cursor-pointer disabled:opacity-50"
                                >
                                  {bookingSettlementBusy
                                    ? '...'
                                    : pickLang(lang, {
                                        ar: 'إرسال الطلب للمشرف ✓',
                                        fr: 'Envoyer au gérant ✓',
                                        amz: 'ⴰⵣⵏ ⵉ ⵓⵎⵙⵡⵓⵔⵉ ✓',
                                        en: 'Send to Admin ✓',
                                        es: 'Enviar al admin ✓',
                                        zh: '发送给管理员 ✓',
                                        pt: 'Enviar ao admin ✓',
                                        de: 'An Admin senden ✓',
                                        hi: 'व्यवस्थापक को भेजें ✓',
                                      })}
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      )}

                      {/* Client Info with DIRECT WHATSAPP BUTTON */}
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div className="p-3 rounded-xl bg-zinc-50 dark:bg-black/40 border border-zinc-200 dark:border-zinc-800/80 space-y-2 text-xs">
                          <div className="flex items-center justify-between">
                            <span className="text-zinc-500 dark:text-zinc-400">
                              {pickLang(lang, {
                                ar: 'الزبون :',
                                fr: 'Client :',
                                amz: 'ⴰⵎⵣⴷⴰⵖ :',
                                en: 'Client:',
                                es: 'Cliente:',
                                zh: '客户：',
                                pt: 'Cliente:',
                                de: 'Kunde:',
                                hi: 'ग्राहक:',
                              })}
                            </span>
                            <span className="font-bold text-zinc-900 dark:text-white text-sm">{booking.clientName}</span>
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-zinc-200 dark:border-zinc-800/80">
                            <span className="text-zinc-500 dark:text-zinc-400">
                              {pickLang(lang, {
                                ar: 'الهاتف :',
                                fr: 'Téléphone :',
                                amz: 'ⵜⵉⵍⵉⴼⵓⵏ :',
                                en: 'Phone:',
                                es: 'Teléfono:',
                                zh: '电话：',
                                pt: 'Telefone:',
                                de: 'Telefon:',
                                hi: 'फ़ोन:',
                              })}
                            </span>
                            <div className="flex flex-wrap items-center gap-1.5">
                              {hasValidClientPhone ? (
                                <>
                                  <span dir="ltr" className="font-mono text-zinc-800 dark:text-zinc-200">{booking.clientPhone}</span>
                                  
                                  {/* Direct WhatsApp Client Button */}
                                  <a
                                    href={`https://wa.me/${clientPhoneClean}?text=${encodeURIComponent(
                                      buildClientTicketWhatsAppMessage(booking)
                                    )}`}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-[11px] transition-colors shadow-xs"
                                    title={pickLang(lang, {
                                      ar: 'مراسلة الزبون عبر واتساب مع تفاصيل التذكرة',
                                      fr: 'Contacter sur WhatsApp avec récapitulatif',
                                      amz: 'ⴰⵣⵏ ⵜⵓⵣⵉⵏⵜ ⴳ WhatsApp',
                                      en: 'Message client on WhatsApp with full summary',
                                      es: 'Contactar por WhatsApp con resumen',
                                      zh: '通过 WhatsApp 发送工单详情联系客户',
                                      pt: 'Contatar no WhatsApp com resumo',
                                      de: 'Kunden per WhatsApp mit Zusammenfassung kontaktieren',
                                      hi: 'पूर्ण विवरण के साथ व्हाट्सएप पर संदेश भेजें',
                                    })}
                                  >
                                    <MessageCircle className="w-3.5 h-3.5" />
                                    <span>
                                      {pickLang(lang, {
                                        ar: 'واتساب الزبون',
                                        fr: 'WhatsApp Client',
                                        amz: 'WhatsApp',
                                        en: 'WhatsApp',
                                        es: 'WhatsApp',
                                        zh: '客户 WhatsApp',
                                        pt: 'WhatsApp Cliente',
                                        de: 'Kunden-WhatsApp',
                                        hi: 'ग्राहक व्हाट्सएप',
                                      })}
                                    </span>
                                  </a>

                                  {/* Client Profile Unique QR Button */}
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setQrTargetClient({
                                        id: getCrmDocId(booking.clientPhone),
                                        clientName: booking.clientName,
                                        phoneDisplay: booking.clientPhone,
                                        normalizedPhone: normalizeMoroccanPhoneDigits(booking.clientPhone),
                                        verifiedVisits: loyaltyState.verifiedVisits,
                                        isVip: crmProfile?.isVip,
                                        isBanned: crmProfile?.isBanned,
                                      })
                                    }
                                    className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-amber-50 hover:bg-amber-100 dark:bg-amber-500/15 dark:hover:bg-amber-500/25 border border-amber-200 dark:border-amber-500/40 text-amber-800 dark:text-amber-300 font-bold text-[11px] transition-colors cursor-pointer"
                                    title={pickLang(lang, {
                                      ar: 'عرض رمز QR الخاص بملف هذا الزبون',
                                      fr: 'Afficher le QR du profil client',
                                      amz: 'ⵙⴽⵏ QR ⵏ ⵓⵎⵣⴷⴰⵖ',
                                      en: 'Show client profile QR code',
                                      es: 'Ver código QR del cliente',
                                      zh: '显示此客户的个人二维码',
                                      pt: 'Mostrar QR Code do perfil do cliente',
                                      de: 'QR-Code des Kundenprofils anzeigen',
                                      hi: 'ग्राहक प्रोफ़ाइल QR कोड दिखाएँ',
                                    })}
                                  >
                                    <QrCode className="w-3 h-3" />
                                    <span>
                                      {pickLang(lang, {
                                        ar: 'QR الزبون',
                                        fr: 'QR Client',
                                        amz: 'QR',
                                        en: 'Client QR',
                                        es: 'QR Cliente',
                                        zh: '客户二维码',
                                        pt: 'QR Cliente',
                                        de: 'Kunden-QR',
                                        hi: 'ग्राहक QR',
                                      })}
                                    </span>
                                  </button>
                                </>
                              ) : (
                                <span className="text-[11px] font-semibold text-zinc-400 dark:text-zinc-500">
                                  {pickLang(lang, {
                                    ar: 'بدون رقم هاتف',
                                    fr: 'Sans numéro',
                                    amz: 'ⴱⵍⴰ ⵓⵟⵟⵓⵏ',
                                    en: 'No phone provided',
                                    es: 'Sin teléfono',
                                    zh: '未提供电话号码',
                                    pt: 'Sem número de telefone',
                                    de: 'Keine Telefonnummer',
                                    hi: 'फ़ोन नंबर नहीं दिया गया',
                                  })}
                                </span>
                              )}
                            </div>
                          </div>

                          {(booking.clientNotes || booking.notes) && (
                            <div className="pt-1 text-[11px] text-zinc-700 dark:text-zinc-300 space-y-0.5">
                              {booking.clientNotes && (
                                <div className="p-2 rounded-lg bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/25 text-amber-900 dark:text-amber-200">
                                  <span className="text-amber-700 dark:text-amber-400 font-bold">
                                    {pickLang(lang, {
                                      ar: 'ملاحظات الزبون (التفضيلات): ',
                                      fr: 'Préférences client : ',
                                      amz: 'ⵜⵉⵏⵏⴰⵢⵉⵏ ⵏ ⵓⵎⵣⴷⴰⵖ: ',
                                      en: 'Client Notes: ',
                                      es: 'Notas del cliente: ',
                                      zh: '客户备注（偏好）：',
                                      pt: 'Preferências do cliente: ',
                                      de: 'Kundenwünsche: ',
                                      hi: 'ग्राहक के नोट्स (प्राथमिकताएँ): ',
                                    })}
                                  </span>
                                  <span className="break-words">{booking.clientNotes}</span>
                                </div>
                              )}
                              {booking.notes && booking.notes !== booking.clientNotes && (
                                <div className="text-zinc-600 dark:text-zinc-400">
                                  <span className="text-zinc-500 font-semibold">
                                    {pickLang(lang, {
                                      ar: 'ملاحظة / إضافات: ',
                                      fr: 'Note / Extras : ',
                                      amz: 'ⵜⴰⵏⵏⴰⵢⵜ: ',
                                      en: 'Note / Extras: ',
                                      es: 'Nota / Extras: ',
                                      zh: '备注 / 附加项：',
                                      pt: 'Nota / Extras: ',
                                      de: 'Notiz / Extras: ',
                                      hi: 'नोट / अतिरिक्त: ',
                                    })}
                                  </span>
                                  <span>{booking.notes}</span>
                                </div>
                              )}
                            </div>
                          )}

                          {booking.cihReceiptName && (
                            <div className="mt-2 p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-500/40 flex items-center justify-between gap-2">
                              <div className="min-w-0">
                                <div className="text-[11px] font-bold text-emerald-800 dark:text-emerald-300 flex items-center gap-1.5">
                                  <Building2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 flex-shrink-0" />
                                  <span>
                                    {pickLang(lang, {
                                      ar: 'إيصال تحويل CIH Bank',
                                      fr: 'Reçu de virement CIH Bank',
                                      amz: 'ⵜⴰⵡⵔⵉⵇⵜ CIH Bank',
                                      en: 'CIH Bank Receipt',
                                      es: 'Recibo CIH Bank',
                                      zh: 'CIH 银行转账凭证',
                                      pt: 'Comprovante CIH Bank',
                                      de: 'CIH Bank Beleg',
                                      hi: 'CIH बैंक रसीद',
                                    })}
                                  </span>
                                </div>
                                <div className="text-[10px] font-mono text-zinc-600 dark:text-zinc-300 truncate">{booking.cihReceiptName}</div>
                              </div>
                              {booking.cihReceiptPreview && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setPreviewReceipt({
                                      ticketNumber: booking.ticketNumber,
                                      clientName: booking.clientName,
                                      fileName: booking.cihReceiptName || 'CIH Receipt',
                                      src: booking.cihReceiptPreview!,
                                    })
                                  }
                                  className="px-2 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-[10px] flex items-center gap-1 flex-shrink-0 cursor-pointer"
                                >
                                  <ImageIcon className="w-3 h-3" />
                                  <span>
                                    {pickLang(lang, {
                                      ar: 'عرض الإيصال',
                                      fr: 'Voir reçu',
                                      amz: 'ⵙⴽⵏ',
                                      en: 'View Receipt',
                                      es: 'Ver recibo',
                                      zh: '查看凭证',
                                      pt: 'Ver comprovante',
                                      de: 'Beleg ansehen',
                                      hi: 'रसीद देखें',
                                    })}
                                  </span>
                                </button>
                              )}
                            </div>
                          )}
                        </div>

                        {/* Services & Total */}
                        <div className="p-3 rounded-xl bg-zinc-50 dark:bg-black/40 border border-zinc-200 dark:border-zinc-800/80 space-y-1.5 text-xs">
                          <div className="text-zinc-500 dark:text-zinc-400 font-semibold text-[11px]">
                            {pickLang(lang, {
                              ar: 'الخدمات المطلوبة :',
                              fr: 'Prestations demandées :',
                              amz: 'ⵜⵉⵡⵓⵔⵉⵡⵉⵏ ⵉⵜⵜⵓⵙⵜⵉⵏ :',
                              en: 'Requested Services:',
                              es: 'Servicios solicitados:',
                              zh: '所选服务项目：',
                              pt: 'Serviços solicitados:',
                              de: 'Gewünschte Leistungen:',
                              hi: 'अनुरोधित सेवाएँ:',
                            })}
                          </div>
                          <div className="space-y-0.5">
                            {(booking.cartItemsSummary || []).map((itm, i) => (
                              <div key={i} className="flex justify-between text-zinc-700 dark:text-zinc-300 text-[11px]">
                                <span>• {itm.name}</span>
                                <span className="font-mono font-bold text-zinc-900 dark:text-white">{itm.finalPrice} MAD</span>
                              </div>
                            ))}
                          </div>
                          <div className="pt-1.5 border-t border-zinc-200 dark:border-zinc-800 space-y-1">
                            <div className="flex justify-between font-bold">
                              <span className="text-zinc-700 dark:text-zinc-300">
                                {pickLang(lang, {
                                  ar: 'المجموع المطلوب للأداء :',
                                  fr: 'Total à payer :',
                                  amz: 'ⴰⵎⵖⵔⵓⴷ :',
                                  en: 'Total Due:',
                                  es: 'Total a pagar:',
                                  zh: '应付总额：',
                                  pt: 'Total a pagar:',
                                  de: 'Gesamtbetrag:',
                                  hi: 'कुल देय राशि:',
                                })}
                              </span>
                              <span className="text-amber-700 dark:text-amber-400 font-mono text-sm">
                                {totalPriceMAD} MAD
                              </span>
                            </div>
                            {advancePaidMAD > 0 && (
                              <>
                                <div className="flex justify-between text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
                                  <span>
                                    {pickLang(lang, {
                                      ar: 'التسبيق المدفوع (مسجل في لاكيس) :',
                                      fr: 'Acompte payé (enregistré en Caisse) :',
                                      amz: 'ⵜⴰⵣⵡⴰⵔⴰ ⵉⵜⵜⵓⴼⵔⴰⵏ (ⵍⴰⴽⵉⵙ) :',
                                      en: 'Deposit Paid (logged in Caisse):',
                                      es: 'Anticipo pagado (en Caja):',
                                      zh: '已付定金（已记入收银台）：',
                                      pt: 'Sinal pago (registrado no Caixa):',
                                      de: 'Geleistete Anzahlung (in Kasse):',
                                      hi: 'भुगतान किया गया अग्रिम (कैश में दर्ज):',
                                    })}
                                  </span>
                                  <span className="font-mono">-{advancePaidMAD} MAD</span>
                                </div>
                                <div className="flex justify-between text-xs font-black pt-1 border-t border-dashed border-zinc-200 dark:border-zinc-800">
                                  <span className="text-zinc-900 dark:text-white">
                                    {pickLang(lang, {
                                      ar: 'شحال باقي كيتسالو :',
                                      fr: 'Reste à encaisser :',
                                      amz: 'ⴰⵢⵏⵏⴰ ⵉⵇⵇⵉⵎⵏ :',
                                      en: 'Remaining Balance:',
                                      es: 'Saldo restante:',
                                      zh: '待结余款：',
                                      pt: 'Saldo restante:',
                                      de: 'Offener Restbetrag:',
                                      hi: 'शेष बकाया राशि:',
                                    })}
                                  </span>
                                  <span
                                    className={`font-mono px-2 py-0.5 rounded-md ${
                                      booking.caisseLoggedAt || remainingDueMAD === 0
                                        ? 'bg-teal-100 dark:bg-teal-500/20 text-teal-800 dark:text-teal-200'
                                        : 'bg-amber-100 dark:bg-amber-500/20 text-amber-900 dark:text-amber-200'
                                    }`}
                                  >
                                    {booking.caisseLoggedAt
                                      ? pickLang(lang, {
                                          ar: '0 MAD (تم الخلاص ✓)',
                                          fr: '0 MAD (Soldé ✓)',
                                          amz: '0 MAD (ⵉⴼⵔⴰ ✓)',
                                          en: '0 MAD (Settled ✓)',
                                          es: '0 MAD (Pagado ✓)',
                                          zh: '0 MAD（已结清 ✓）',
                                          pt: '0 MAD (Quitado ✓)',
                                          de: '0 MAD (Beglichen ✓)',
                                          hi: '0 MAD (चुकता ✓)',
                                        })
                                      : `${remainingDueMAD} MAD`}
                                  </span>
                                </div>
                              </>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* CLIENT STATUS NOTE (Universal Ticket Tools) */}
                      <div className="p-3 rounded-xl bg-zinc-50 dark:bg-[#12141B] border border-zinc-200 dark:border-zinc-800 space-y-2">
                        <div className="flex items-center justify-between text-xs flex-wrap gap-1">
                          <label className="font-bold text-zinc-800 dark:text-zinc-300 flex items-center gap-1.5">
                            <MessageCircle className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                            <span>
                              {pickLang(lang, {
                                ar: 'ملاحظة أو رد مخصص للزبون :',
                                fr: 'Note / Réponse pour le client :',
                                amz: 'ⵜⴰⵏⵏⴰⵢⵜ ⵉ ⵓⵎⵣⴷⴰⵖ :',
                                en: 'Custom Client Note:',
                                es: 'Nota / Respuesta para el cliente:',
                                zh: '给客户的自定义备注或回复：',
                                pt: 'Nota / Resposta personalizada para o cliente:',
                                de: 'Benutzerdefinierte Kundennotiz / Antwort:',
                                hi: 'ग्राहक के लिए कस्टम नोट / उत्तर:',
                              })}
                            </span>
                          </label>
                          <span className="text-[10px] text-zinc-500">
                            {pickLang(lang, {
                              ar: '(تظهر مباشرة في صفحة تتبع الزبون فور حفظها)',
                              fr: '(Visible immédiatement sur la page de suivi)',
                              amz: '(ⵜⵜⵓⵙⴽⵏ ⵓⵙⵔⵉⴷ ⴳ ⵜⵙⵏⴰ ⵏ ⵓⴹⴼⴰⵕ)',
                              en: '(Shown live on client tracking page once saved)',
                              es: '(Visible en vivo en la página de seguimiento)',
                              zh: '（保存后立即显示在客户追踪页面）',
                              pt: '(Visível ao vivo na página de acompanhamento)',
                              de: '(Nach dem Speichern sofort auf der Tracking-Seite sichtbar)',
                              hi: '(सहेजते ही ग्राहक ट्रैकिंग पेज पर लाइव दिखाई देगा)',
                            })}
                          </span>
                        </div>

                        <div className="flex items-center gap-2">
                          <input
                            type="text"
                            value={notesState[booking.id] ?? ''}
                            onChange={(e) => setNotesState({ ...notesState, [booking.id]: e.target.value })}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                handleSaveClientNote(booking.id);
                              }
                            }}
                            placeholder={pickLang(lang, {
                              ar: 'مثال: تم حجز الكرسي، مرحباً بك قبل الموعد بـ 5 دقائق...',
                              fr: 'Ex : Votre fauteuil est réservé, merci d’arriver 5 min avant...',
                              amz: 'ⴰⵎⴷⵢⴰ: ⴰⴷⵖⴰⵔ ⵏⵏⴽ ⵉⵜⵜⵓⵃⴹⴰ...',
                              en: 'e.g. Your chair is reserved, please arrive 5 mins early...',
                              es: 'Ej: Tu silla está reservada, llega 5 min antes...',
                              zh: '例如：您的座位已保留，请提前 5 分钟到店...',
                              pt: 'Ex: Sua cadeira está reservada, chegue 5 min antes...',
                              de: 'z. B. Ihr Stuhl ist reserviert, bitte 5 Min. früher erscheinen...',
                              hi: 'उदाहरण: आपकी कुर्सी आरक्षित है, कृपया 5 मिनट पहले आएं...',
                            })}
                            className="flex-1 bg-white dark:bg-black/60 border border-zinc-200 dark:border-zinc-700/80 rounded-xl px-3 py-2 text-xs text-zinc-900 dark:text-white placeholder-zinc-400 dark:placeholder-zinc-500 focus:outline-none focus:border-amber-500"
                          />
                          <button
                            type="button"
                            onClick={() => handleSaveClientNote(booking.id)}
                            className={`px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer border ${
                              isNoteSaved
                                ? 'bg-emerald-600 text-white border-emerald-600'
                                : 'bg-white dark:bg-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-700 text-zinc-800 dark:text-zinc-200 border-zinc-200 dark:border-zinc-700'
                            }`}
                          >
                            {isNoteSaved ? (
                              <>
                                <Check className="w-3.5 h-3.5" />
                                <span>
                                  {pickLang(lang, {
                                    ar: 'تم الحفظ!',
                                    fr: 'Enregistré !',
                                    amz: 'ⵉⵜⵜⵓⵃⴹⴰ !',
                                    en: 'Saved!',
                                    es: '¡Guardado!',
                                    zh: '已保存！',
                                    pt: 'Salvo!',
                                    de: 'Gespeichert!',
                                    hi: 'सहेजा गया!',
                                  })}
                                </span>
                              </>
                            ) : (
                              <>
                                <Save className="w-3.5 h-3.5" />
                                <span>
                                  {pickLang(lang, {
                                    ar: 'حفظ الرد',
                                    fr: 'Enregistrer',
                                    amz: 'ⵃⴹⵓ',
                                    en: 'Save Reply',
                                    es: 'Guardar',
                                    zh: '保存回复',
                                    pt: 'Salvar Resposta',
                                    de: 'Antwort speichern',
                                    hi: 'उत्तर सहेजें',
                                  })}
                                </span>
                              </>
                            )}
                          </button>
                        </div>
                      </div>

                      {/* Primary Booking Card Actions + Clean Collapsible Secondary Actions ("المزيد") */}
                      <div className="pt-2.5 border-t border-zinc-200 dark:border-zinc-800/80 space-y-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            {booking.status === 'flexible_pending' ? (
                              <button
                                type="button"
                                onClick={() => {
                                  setFlexCustomTargetId(booking.id);
                                  setFlexCustomDate(booking.date);
                                  setFlexCustomTime(booking.preferredTimeHint || '16:00');
                                  setOpenBookingActionsId(null);
                                }}
                                className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-purple-600 hover:bg-purple-500 text-white text-xs font-black flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer"
                              >
                                <Clock3 className="w-3.5 h-3.5" />
                                <span>
                                  {pickLang(lang, {
                                    ar: 'تحديد الساعة وتأكيد',
                                    fr: 'Fixer l’heure & Confirmer',
                                    amz: 'ⴼⵔⵏ ⵜⵉⵣⵉ & ⵙⵏⵜⵎ',
                                    en: 'Assign Time & Confirm',
                                    es: 'Asignar Hora y Confirmar',
                                    zh: '指定时间并确认',
                                    pt: 'Definir Horário e Confirmar',
                                    de: 'Zeit festlegen & Bestätigen',
                                    hi: 'समय तय करें और पुष्टि करें',
                                  })}
                                </span>
                              </button>
                            ) : (
                              booking.status !== 'confirmed' &&
                              booking.status !== 'completed' && (
                                <button
                                  type="button"
                                  onClick={() => handleConfirm(booking.id)}
                                  className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer"
                                >
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                  <span>
                                    {pickLang(lang, {
                                      ar: 'قبول وتأكيد',
                                      fr: 'Accepter & Confirmer',
                                      amz: 'ⵙⵏⵜⵎ',
                                      en: 'Accept & Confirm',
                                      es: 'Aceptar y Confirmar',
                                      zh: '接受并确认',
                                      pt: 'Aceitar e Confirmar',
                                      de: 'Annehmen & Bestätigen',
                                      hi: 'स्वीकार करें और पुष्टि करें',
                                    })}
                                  </span>
                                </button>
                              )
                            )}

                            {booking.status !== 'completed' &&
                              booking.status !== 'cancelled' &&
                              booking.status !== 'rejected' && (
                                <button
                                  type="button"
                                  onClick={() => handleMarkCompleted(booking)}
                                  className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-teal-600 hover:bg-teal-500 text-white text-xs font-black flex items-center gap-1.5 shadow-xs border border-teal-500 transition-colors cursor-pointer"
                                >
                                  <Award className="w-4 h-4" />
                                  <span>
                                    {pickLang(lang, {
                                      ar: 'تأكيد الحضور / مكتمل',
                                      fr: 'Confirmer Présence / Terminé',
                                      amz: 'ⵙⵏⵜⵎ ⵜⵉⵍⵉⵏⵜ / ⵉⵙⵎⴷ',
                                      en: 'Confirm Attendance / Completed',
                                      es: 'Confirmar Asistencia',
                                      zh: '确认到店 / 已完成',
                                      pt: 'Confirmar Presença / Concluído',
                                      de: 'Erscheinen bestätigen / Fertig',
                                      hi: 'उपस्थिति की पुष्टि / पूर्ण',
                                    })}
                                  </span>
                                </button>
                              )}

                            {booking.status === 'completed' && (
                              <span className="min-h-[38px] px-3 py-1.5 rounded-xl bg-teal-50 dark:bg-teal-950/70 border border-teal-200 dark:border-teal-500/40 text-teal-800 dark:text-teal-300 text-xs font-bold flex items-center gap-1.5">
                                <CheckCircle2 className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                                <span>
                                  {pickLang(lang, {
                                    ar: 'حضر ✓ (+1 ولاء)',
                                    fr: 'Présent ✓ (+1 fidélité)',
                                    amz: 'ⵉⵍⵍⴰ ✓ (+1 ⵜⵉⵖⵓⴷⴰ)',
                                    en: 'Attended ✓ (+1 loyalty)',
                                    es: 'Asistió ✓ (+1 fidelidad)',
                                    zh: '已到店 ✓ (+1 积分)',
                                    pt: 'Compareceu ✓ (+1 fidelidade)',
                                    de: 'Erschienen ✓ (+1 Treue)',
                                    hi: 'उपस्थित ✓ (+1 लॉयल्टी)',
                                  })}
                                </span>
                              </span>
                            )}

                            {!booking.caisseLoggedAt &&
                              !['cancelled', 'rejected'].includes(booking.status) && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => openAdvancePromptForBooking(booking)}
                                    className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-xs font-black flex items-center gap-1.5 cursor-pointer shadow-xs transition-colors"
                                  >
                                    <Coins className="w-3.5 h-3.5" />
                                    <span>
                                      {advancePaidMAD > 0
                                        ? pickLang(lang, { ar: 'تسبيق إضافي', fr: 'Acompte supplémentaire', amz: 'ⵜⴰⵣⵡⴰⵔⴰ ⵢⴰⴹⵏ', en: 'Additional Deposit', es: 'Anticipo adicional', zh: '追加定金', pt: 'Sinal adicional', de: 'Weitere Anzahlung', hi: 'अतिरिक्त अग्रिम' })
                                        : pickLang(lang, { ar: 'تسجيل تسبيق', fr: 'Enregistrer acompte', amz: 'ⵣⵎⵎⴻⵎ ⵜⴰⵣⵡⴰⵔⴰ', en: 'Record Deposit', es: 'Registrar anticipo', zh: '记录定金', pt: 'Registrar sinal', de: 'Anzahlung erfassen', hi: 'अग्रिम दर्ज करें' })}
                                    </span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => openCaissePromptForBooking(booking)}
                                    className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-600 text-white text-xs font-black flex items-center gap-1.5 cursor-pointer shadow-xs transition-colors"
                                  >
                                    <Wallet className="w-3.5 h-3.5" />
                                    <span>
                                      {advancePaidMAD > 0
                                        ? `${pickLang(lang, { ar: 'خلاص الباقي', fr: 'Payer le reste', amz: 'ⴰⴼⵔⴰ ⵏ ⵓⵢⵏⵏⴰ ⵉⵇⵇⵉⵎⵏ', en: 'Pay Remaining', es: 'Pagar resto', zh: '结清余款', pt: 'Pagar restante', de: 'Rest zahlen', hi: 'शेष भुगतान करें' })} (${remainingDueMAD} MAD)`
                                        : pickLang(lang, {
                                            ar: 'إضافة للاكيس',
                                            fr: 'Ajouter en Caisse',
                                            amz: 'ⵔⵏⵓ ⵉ ⵍⴰⴽⵉⵙ',
                                            en: 'Add to Caisse',
                                            es: 'Añadir a Caja',
                                            zh: '记入收银台',
                                            pt: 'Adicionar ao Caixa',
                                            de: 'In Kasse eintragen',
                                            hi: 'कैश में जोड़ें',
                                          })}
                                    </span>
                                  </button>
                                </>
                              )}

                            <button
                              type="button"
                              onClick={() => handleOpenReschedule(booking)}
                              className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
                            >
                              <Clock3 className="w-3.5 h-3.5" />
                              <span>
                                {pickLang(lang, {
                                  ar: 'تعديل الموعد',
                                  fr: 'Décaler RDV',
                                  amz: 'ⵙⵏⴼⵍ ⴰⴽⵓⴷ',
                                  en: 'Reschedule',
                                  es: 'Reprogramar',
                                  zh: '改期',
                                  pt: 'Reagendar',
                                  de: 'Verschieben',
                                  hi: 'समय बदलें',
                                })}
                              </span>
                            </button>
                          </div>

                          {/* Compact Overflow Menu Trigger ("المزيد") */}
                          <button
                            type="button"
                            aria-expanded={openBookingActionsId === booking.id}
                            onClick={() =>
                              setOpenBookingActionsId((prev) =>
                                prev === booking.id ? null : booking.id
                              )
                            }
                            className={`min-h-[38px] px-3 py-1.5 rounded-xl border text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer shrink-0 ${
                              openBookingActionsId === booking.id
                                ? 'bg-zinc-900 text-white border-zinc-800 dark:bg-amber-500 dark:text-black dark:border-amber-400'
                                : 'bg-stone-100 hover:bg-stone-200 dark:bg-zinc-800 dark:hover:bg-zinc-700 border-stone-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-200'
                            }`}
                          >
                            <MoreHorizontal className="w-4 h-4" />
                            <span>
                              {pickLang(lang, {
                                ar: 'المزيد',
                                fr: 'Plus',
                                amz: 'ⵓⴳⴳⴰⵔ',
                                en: 'More',
                                es: 'Más',
                                zh: '更多',
                                pt: 'Mais',
                                de: 'Mehr',
                                hi: 'अधिक',
                              })}
                            </span>
                            <ChevronDown
                              className={`w-3.5 h-3.5 transition-transform duration-150 ${
                                openBookingActionsId === booking.id ? 'rotate-180' : ''
                              }`}
                            />
                          </button>
                        </div>

                        {/* Collapsible Secondary Actions Tray (Unclipped on All Viewports) */}
                        {openBookingActionsId === booking.id && (
                          <div className="p-2.5 rounded-xl bg-stone-50 dark:bg-zinc-950/75 border border-stone-200 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-1.5">
                              {booking.status !== 'completed' &&
                                booking.status !== 'cancelled' &&
                                booking.status !== 'rejected' && (
                                  <>
                                    <button
                                      type="button"
                                      disabled={lateActionBusyId === booking.id}
                                      onClick={() => {
                                        setOpenBookingActionsId(null);
                                        handlePostponeLateBookingToNearest(booking);
                                      }}
                                      className="min-h-[34px] px-2.5 py-1 rounded-lg bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/60 dark:hover:bg-amber-900 border border-amber-300 dark:border-amber-500/40 text-amber-800 dark:text-amber-200 text-xs font-bold flex items-center gap-1 transition-colors cursor-pointer disabled:opacity-50"
                                    >
                                      {lateActionBusyId === booking.id ? (
                                        <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                                      ) : (
                                        <Clock className="w-3.5 h-3.5" />
                                      )}
                                      <span>
                                        {pickLang(lang, {
                                          ar: 'تأجيل لأقرب وقت متاح',
                                          fr: 'Décaler au plus tôt',
                                          amz: 'ⵙⵏⴼⵍ ⵉ ⵡⴰⴽⵓⴷ ⴰⵎⵣⵡⴰⵔⵓ',
                                          en: 'Nearest Open Slot',
                                          es: 'Hueco más cercano',
                                          zh: '顺延至最近空位',
                                          pt: 'Próximo horário livre',
                                          de: 'Nächster freier Termin',
                                          hi: 'निकटतम खाली समय पर टालें',
                                        })}
                                      </span>
                                    </button>

                                    <button
                                      type="button"
                                      disabled={lateActionBusyId === booking.id}
                                      onClick={() => {
                                        setOpenBookingActionsId(null);
                                        handleMoveLateBookingToWaitlist(booking);
                                      }}
                                      className="min-h-[34px] px-2.5 py-1 rounded-lg bg-sky-50 hover:bg-sky-100 dark:bg-sky-950/60 dark:hover:bg-sky-900 border border-sky-300 dark:border-sky-500/40 text-sky-800 dark:text-sky-200 text-xs font-bold flex items-center gap-1 transition-colors cursor-pointer disabled:opacity-50"
                                    >
                                      <ListPlus className="w-3.5 h-3.5" />
                                      <span>
                                        {pickLang(lang, {
                                          ar: 'تحويل للطابور',
                                          fr: 'Mettre en attente',
                                          amz: 'ⵙⵙⵉⴷ ⵉ ⵜⴰⵍⴳⴰⵎⵜ',
                                          en: 'Move to Queue',
                                          es: 'Pasar a espera',
                                          zh: '转入候补队列',
                                          pt: 'Mover para a fila',
                                          de: 'In Warteliste verschieben',
                                          hi: 'प्रतीक्षा सूची में भेजें',
                                        })}
                                      </span>
                                    </button>
                                  </>
                                )}

                              {hasValidClientPhone && booking.status !== 'no_show' && booking.status !== 'completed' && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setOpenBookingActionsId(null);
                                    handleRecordNoShow(booking);
                                  }}
                                  className="min-h-[34px] px-2.5 py-1 rounded-lg bg-orange-50 hover:bg-orange-100 dark:bg-orange-950/70 dark:hover:bg-orange-900 border border-orange-200 dark:border-orange-500/40 text-orange-700 dark:text-orange-300 text-xs font-bold flex items-center gap-1 transition-colors cursor-pointer"
                                  title={pickLang(lang, {
                                    ar: 'تسجيل عدم الحضور (تغيبان = حظر تلقائي)',
                                    fr: 'Signaler absence (2 absences = blocage auto)',
                                    amz: 'ⵣⵎⵎⴻⵎ ⵜⴰⵏⵖⵓⴱⴰ',
                                    en: 'Log No-Show (2 strikes = auto-ban)',
                                    es: 'Registrar ausencia (2 = bloqueo auto)',
                                    zh: '记录爽约（累计2次自动封禁）',
                                    pt: 'Registrar falta (2 faltas = bloqueio auto)',
                                    de: 'Nichterscheinen melden (2x = Auto-Sperre)',
                                    hi: 'अनुपस्थिति दर्ज करें (2 बार = ऑटो-प्रतिबंध)',
                                  })}
                                >
                                  <AlertCircle className="w-3.5 h-3.5" />
                                  <span>
                                    {pickLang(lang, {
                                      ar: 'تغيب',
                                      fr: 'Absent',
                                      amz: 'ⵉⵏⵖⵓⴱⴰ',
                                      en: 'No-Show',
                                      es: 'Ausente',
                                      zh: '爽约',
                                      pt: 'Falta',
                                      de: 'Nicht erschienen',
                                      hi: 'अनुपस्थित',
                                    })}
                                  </span>
                                </button>
                              )}

                              {hasValidClientPhone && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setOpenBookingActionsId(null);
                                      toggleClientVip(booking.clientPhone, booking.clientName, crmClientsMap);
                                    }}
                                    className={`min-h-[34px] px-2.5 py-1 rounded-lg text-xs font-bold flex items-center gap-1 border cursor-pointer ${
                                      crmProfile?.isVip
                                        ? 'bg-amber-500 text-black border-amber-400'
                                        : 'bg-white hover:bg-stone-100 dark:bg-zinc-800 dark:hover:bg-zinc-700 text-amber-700 dark:text-amber-300 border-stone-200 dark:border-zinc-700'
                                    }`}
                                  >
                                    <Star className="w-3.5 h-3.5" />
                                    <span>VIP</span>
                                  </button>

                                  <button
                                    type="button"
                                    onClick={() => {
                                      setOpenBookingActionsId(null);
                                      setClientBanStatus(
                                        booking.clientPhone,
                                        booking.clientName,
                                        !crmProfile?.isBanned,
                                        !crmProfile?.isBanned
                                          ? pickLang(lang, {
                                              ar: 'حظر يدوي من التذكرة',
                                              fr: 'Blocage manuel depuis le ticket',
                                              amz: 'ⴰⴳⴷⴰⵍ ⵙ ⵓⴼⵓⵙ',
                                              en: 'Manual ban from ticket',
                                              es: 'Bloqueo manual desde el ticket',
                                              zh: '从工单手动封禁',
                                              pt: 'Bloqueio manual pelo ticket',
                                              de: 'Manuelle Sperre über Ticket',
                                              hi: 'टिकट से मैन्युअल प्रतिबंध',
                                            })
                                          : pickLang(lang, {
                                              ar: 'رفع الحظر يدوياً',
                                              fr: 'Déblocage manuel',
                                              amz: 'ⴽⴽⵙ ⴰⴳⴷⴰⵍ',
                                              en: 'Manual unban',
                                              es: 'Desbloqueo manual',
                                              zh: '手动解除封禁',
                                              pt: 'Desbloqueio manual',
                                              de: 'Manuelle Entsperrung',
                                              hi: 'मैन्युअल रूप से प्रतिबंध हटाएँ',
                                            }),
                                        crmClientsMap
                                      );
                                    }}
                                    className={`min-h-[34px] px-2.5 py-1 rounded-lg text-xs font-bold flex items-center gap-1 border cursor-pointer ${
                                      crmProfile?.isBanned
                                        ? 'bg-emerald-600 hover:bg-emerald-500 text-white border-emerald-500'
                                        : 'bg-white hover:bg-rose-50 dark:bg-zinc-800 dark:hover:bg-red-950 text-zinc-700 dark:text-zinc-300 hover:text-rose-700 dark:hover:text-red-300 border-stone-200 dark:border-zinc-700'
                                    }`}
                                  >
                                    {crmProfile?.isBanned ? (
                                      <>
                                        <UserCheck className="w-3.5 h-3.5" />
                                    <span>
                                      {pickLang(lang, {
                                        ar: 'رفع الحظر',
                                        fr: 'Débloquer',
                                        amz: 'ⴽⴽⵙ ⴰⴳⴷⴰⵍ',
                                        en: 'Unban',
                                        es: 'Desbloquear',
                                        zh: '解除封禁',
                                        pt: 'Desbloquear',
                                        de: 'Entsperren',
                                        hi: 'प्रतिबंध हटाएँ',
                                      })}
                                    </span>
                                  </>
                                ) : (
                                  <>
                                    <Ban className="w-3.5 h-3.5" />
                                    <span>
                                      {pickLang(lang, {
                                        ar: 'حظر',
                                        fr: 'Bloquer',
                                        amz: 'ⴰⴳⴷⴰⵍ',
                                        en: 'Ban',
                                        es: 'Bloquear',
                                        zh: '封禁',
                                        pt: 'Bloquear',
                                        de: 'Sperren',
                                        hi: 'प्रतिबंधित करें',
                                      })}
                                    </span>
                                  </>
                                )}
                                  </button>
                                </>
                              )}

                              {booking.status !== 'rejected' && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setOpenBookingActionsId(null);
                                    handleReject(booking.id);
                                  }}
                                  className="min-h-[34px] px-3 py-1 rounded-lg bg-white hover:bg-rose-50 dark:bg-zinc-800 dark:hover:bg-red-950 text-zinc-600 dark:text-zinc-300 hover:text-rose-700 dark:hover:text-red-400 border border-stone-200 dark:border-zinc-700 text-xs font-semibold transition-colors cursor-pointer"
                                >
                                  {pickLang(lang, {
                                    ar: 'رفض الطلب',
                                    fr: 'Refuser',
                                    amz: 'ⴰⴳⵉ',
                                    en: 'Reject',
                                    es: 'Rechazar',
                                    zh: '拒绝请求',
                                    pt: 'Recusar',
                                    de: 'Ablehnen',
                                    hi: 'अस्वीकार करें',
                                  })}
                                </button>
                              )}

                              {session.role === 'master' && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setOpenBookingActionsId(null);
                                    setDeleteTargetBooking(booking);
                                    setDeleteBookingCreditAck(false);
                                  }}
                                  className="min-h-[34px] px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/40 dark:hover:bg-rose-900/60 border border-rose-200 dark:border-rose-500/40 text-rose-700 dark:text-rose-300 text-xs font-black inline-flex items-center gap-1 cursor-pointer transition-colors"
                                  title={pickLang(lang, {
                                    ar: 'حذف هذا الموعد فقط مع فحص الكريدي',
                                    fr: 'Supprimer uniquement ce RDV (avec vérification crédit)',
                                    amz: 'ⴽⴽⵙ ⴰⵙⵉⵀⴰⵔ ⴰⴷ ⵡⴰⵃⴷⵓⵜ',
                                    en: 'Delete only this booking (with credit check)',
                                    es: 'Eliminar solo esta cita (con verificación de crédito)',
                                    zh: '仅删除此预约（含赊账检查）',
                                    pt: 'Excluir apenas este agendamento (com verificação de fiado)',
                                    de: 'Nur diesen Termin löschen (mit Kreditprüfung)',
                                    hi: 'केवल यह बुकिंग हटाएँ (उधार जाँच के साथ)',
                                  })}
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                  <span>
                                    {pickLang(lang, {
                                      ar: 'حذف',
                                      fr: 'Supprimer',
                                      amz: 'ⴽⴽⵙ',
                                      en: 'Delete',
                                      es: 'Eliminar',
                                      zh: '删除',
                                      pt: 'Excluir',
                                      de: 'Löschen',
                                      hi: 'हटाएँ',
                                    })}
                                  </span>
                                </button>
                              )}
                            </div>

                            <span className="text-[10px] font-mono text-zinc-400">
                              ID: {booking.id.slice(0, 12)}...
                            </span>
                          </div>
                        )}
                      </div>
                      </div>
                      )}

                    </div>
                  );
                };

                if (activeTab === 'archive') {
                  return <div className="space-y-2.5">{sortedArchiveBookings.map(renderBookingCard)}</div>;
                }

                const todayConfirmed = todayActiveQueue.filter((b) => b.status === 'confirmed');
                const todayPending = todayActiveQueue.filter((b) => b.status !== 'confirmed');
                const futureConfirmed = futureUpcomingQueue.filter((b) => b.status === 'confirmed');
                const futurePending = futureUpcomingQueue.filter((b) => b.status !== 'confirmed');

                return (
                  <div className="space-y-4">
                    {/* 1. Today's Remaining Active Appointments (Split: Confirmed vs Pending) */}
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between px-1">
                        <h4 className="text-xs font-black text-zinc-900 dark:text-white flex items-center gap-2">
                          <Clock className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                          <span>
                            {pickLang(lang, {
                              ar: `مواعيد اليوم المتبقية (${formatDateDMY(todayStr)})`,
                              fr: `Rendez-vous restants aujourd'hui (${formatDateDMY(todayStr)})`,
                              amz: `ⵉⵙⵉⵀⴰⵔⵏ ⵏ ⵡⴰⵙⵙⴰ (${formatDateDMY(todayStr)})`,
                              en: `Today's Remaining Appointments (${formatDateDMY(todayStr)})`,
                              es: `Citas restantes de hoy (${formatDateDMY(todayStr)})`,
                              zh: `今日剩余预约 (${formatDateDMY(todayStr)})`,
                              pt: `Agendamentos restantes de hoje (${formatDateDMY(todayStr)})`,
                              de: `Heutige verbleibende Termine (${formatDateDMY(todayStr)})`,
                              hi: `आज के शेष अपॉइंटमेंट (${formatDateDMY(todayStr)})`,
                            })}
                          </span>
                        </h4>
                        <span className="text-[11px] font-mono font-bold text-emerald-700 dark:text-emerald-400">
                          {todayActiveQueue.length}{' '}
                          {pickLang(lang, { ar: 'زبناء', fr: 'clients', amz: 'ⵉⵎⵣⴷⴰⵖⵏ', en: 'clients', es: 'clientes', zh: '位客户', pt: 'clientes', de: 'Kunden', hi: 'ग्राहक' })}
                        </span>
                      </div>
                      {todayActiveQueue.length === 0 ? (
                        <div className="p-4 rounded-xl bg-white dark:bg-zinc-900/60 border border-zinc-200 dark:border-zinc-800 text-center text-xs text-zinc-500 dark:text-zinc-400">
                          {pickLang(lang, {
                            ar: 'لا توجد مواعيد متبقية لبقية اليوم.',
                            fr: "Aucun rendez-vous restant pour le reste de la journée.",
                            amz: 'ⵓⵔ ⵍⵍⵉⵏ ⵉⵙⵉⵀⴰⵔⵏ ⵉⵇⵇⵉⵎⵏ ⵉ ⵡⴰⵙⵙⴰ.',
                            en: 'No remaining appointments for the rest of today.',
                            es: 'No quedan citas para el resto de hoy.',
                            zh: '今日其余时间暂无预约。',
                            pt: 'Nenhum agendamento restante para hoje.',
                            de: 'Keine weiteren Termine für heute.',
                            hi: 'आज के शेष समय के लिए कोई अपॉइंटमेंट नहीं है।',
                          })}
                        </div>
                      ) : (
                        <div className="space-y-3">
                          {todayPending.length > 0 && (
                            <div className="space-y-2">
                              <div className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-amber-50 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-500/35 text-[11px] font-black text-amber-900 dark:text-amber-200">
                                <span>مزال بانتظار التأكيد (معلق)</span>
                                <span className="font-mono">{todayPending.length}</span>
                              </div>
                              <div className="space-y-2">{todayPending.map(renderBookingCard)}</div>
                            </div>
                          )}
                          {todayConfirmed.length > 0 && (
                            <div className="space-y-2">
                              <div className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/35 text-[11px] font-black text-emerald-900 dark:text-emerald-200">
                                <span>مكونفيرمي (مقبول ✓)</span>
                                <span className="font-mono">{todayConfirmed.length}</span>
                              </div>
                              <div className="space-y-2">{todayConfirmed.map(renderBookingCard)}</div>
                            </div>
                          )}
                        </div>
                      )}
                    </div>

                    {/* 2. Upcoming Future Days / Next Week Appointments (Split: Confirmed vs Pending) */}
                    {futureUpcomingQueue.length > 0 && (
                      <div className="space-y-2.5 pt-2 border-t border-zinc-200 dark:border-zinc-800">
                        <div className="flex items-center justify-between px-1">
                          <h4 className="text-xs font-black text-zinc-900 dark:text-white flex items-center gap-2">
                            <CalendarDays className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                            <span>
                              {pickLang(lang, {
                                ar: 'الأيام القادمة والأسبوع المقبل',
                                fr: 'Prochains jours & semaine à venir',
                                amz: 'ⵓⵙⵙⴰⵏ ⴷ ⵉⴷⴷⴰⵏ',
                                en: 'Upcoming Days & Next Week',
                                es: 'Próximos días y próxima semana',
                                zh: '未来几天与下周',
                                pt: 'Próximos dias e próxima semana',
                                de: 'Kommende Tage & nächste Woche',
                                hi: 'आने वाले दिन और अगला सप्ताह',
                              })}
                            </span>
                          </h4>
                          <span className="text-[11px] font-mono font-bold text-amber-700 dark:text-amber-400">
                            {futureUpcomingQueue.length}{' '}
                            {pickLang(lang, { ar: 'موعد', fr: 'RDV', amz: 'ⴰⵙⵉⵀⴰⵔ', en: 'appts', es: 'citas', zh: '个预约', pt: 'agend.', de: 'Termine', hi: 'अपॉइंटमेंट' })}
                          </span>
                        </div>
                        <div className="space-y-3">
                          {futurePending.length > 0 && (
                            <div className="space-y-2">
                              <div className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-amber-50 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-500/35 text-[11px] font-black text-amber-900 dark:text-amber-200">
                                <span>مزال بانتظار التأكيد (معلق)</span>
                                <span className="font-mono">{futurePending.length}</span>
                              </div>
                              <div className="space-y-2">{futurePending.map(renderBookingCard)}</div>
                            </div>
                          )}
                          {futureConfirmed.length > 0 && (
                            <div className="space-y-2">
                              <div className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/35 text-[11px] font-black text-emerald-900 dark:text-emerald-200">
                                <span>مكونفيرمي (مقبول ✓)</span>
                                <span className="font-mono">{futureConfirmed.length}</span>
                              </div>
                              <div className="space-y-2">{futureConfirmed.map(renderBookingCard)}</div>
                            </div>
                          )}
                        </div>
                      </div>
                    )}

                    {/* 3. Collapsed Passed / Completed Today Slots */}
                    {todayPastOrDoneQueue.length > 0 && (
                      <div className="pt-2 border-t border-zinc-200 dark:border-zinc-800">
                        <button
                          type="button"
                          onClick={() => setShowPastTodaySlots((prev) => !prev)}
                          className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-100 hover:bg-zinc-200/80 dark:bg-zinc-900 dark:hover:bg-zinc-800 border border-zinc-200 dark:border-zinc-800 flex items-center justify-between text-xs font-bold text-zinc-700 dark:text-zinc-300 cursor-pointer transition-colors"
                        >
                          <span className="flex items-center gap-2">
                            <Archive className="w-3.5 h-3.5 text-zinc-500" />
                            <span>
                              {pickLang(lang, {
                                ar: `أوقات مرت أو منتهية (${todayPastOrDoneQueue.length})`,
                                fr: `Créneaux passés ou terminés (${todayPastOrDoneQueue.length})`,
                                amz: `ⵉⴽⵓⴷⵏ ⵣⵔⵉⵏⵉⵏ (${todayPastOrDoneQueue.length})`,
                                en: `Passed or Completed Slots (${todayPastOrDoneQueue.length})`,
                                es: `Horarios pasados o finalizados (${todayPastOrDoneQueue.length})`,
                                zh: `已过或已结束时段 (${todayPastOrDoneQueue.length})`,
                                pt: `Horários passados ou concluídos (${todayPastOrDoneQueue.length})`,
                                de: `Vergangene oder erledigte Termine (${todayPastOrDoneQueue.length})`,
                                hi: `बीते या पूर्ण हुए स्लॉट (${todayPastOrDoneQueue.length})`,
                              })}
                            </span>
                          </span>
                          {showPastTodaySlots ? (
                            <ChevronUp className="w-4 h-4 text-zinc-400" />
                          ) : (
                            <ChevronDown className="w-4 h-4 text-zinc-400" />
                          )}
                        </button>
                        {showPastTodaySlots && (
                          <div className="space-y-2 mt-2.5 opacity-85">
                            {todayPastOrDoneQueue.map(renderBookingCard)}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })()
            )}
              </>
            )}

          </main>
        )}

      {/* Right-Side High-Contrast Quick Scroll Controls (All viewports: Acer Win7 / Supermium & Mobile) */}
      {session && (
        <QuickScrollControl
          positionClassName="fixed right-1.5 sm:right-3.5 top-1/2 -translate-y-1/2 z-40"
        />
      )}

      {/* QR Code Scanner Dialog Modal (Forced Rear/Environment by default, with camera switcher & Client Tracking launch) */}
      {isScannerOpen && (
        <ModalPortal>
          <div dir={isRtl ? 'rtl' : 'ltr'} className="fixed inset-0 z-[100] flex items-center justify-center p-4 sb-modal-backdrop">
            <div className="bg-white dark:bg-[#141720] border border-stone-200 dark:border-zinc-800 rounded-2xl p-5 sm:p-6 max-w-md w-full space-y-4 text-center shadow-2xl">
              <div className="flex items-center justify-between border-b border-stone-200 dark:border-zinc-800 pb-3">
                <div className="flex items-center gap-1.5 text-slate-900 dark:text-white font-bold text-sm">
                  <Camera className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                  <span>
                    {pickLang(lang, {
                      ar: 'ماسح QR الزبناء والتذاكر',
                      fr: 'Scanner QR Clients & Tickets',
                      amz: 'ⴰⵙⴽⴰⵏⴰⵔ QR ⵏ ⵉⵎⵣⴷⴰⵖⵏ',
                      en: 'Client & Ticket QR Scanner',
                      es: 'Escáner QR de Clientes y Tickets',
                      zh: '客户与预约码扫描器',
                      pt: 'Leitor QR de Clientes e Tickets',
                      de: 'Kunden- & Ticket-QR-Scanner',
                      hi: 'ग्राहक और टिकट QR स्कैनर',
                    })}
                  </span>
                </div>

                <div className="flex items-center gap-1.5">
                  {/* Switch Camera Button */}
                  <button
                    type="button"
                    onClick={handleToggleCamera}
                    className="px-2.5 py-1 rounded-lg bg-stone-100 hover:bg-stone-200 dark:bg-zinc-800 dark:hover:bg-zinc-700 text-blue-700 dark:text-blue-300 text-xs font-semibold flex items-center gap-1 border border-stone-200 dark:border-zinc-700 transition-colors cursor-pointer"
                    title={pickLang(lang, {
                      ar: 'تبديل الكاميرا (خلفية / أمامية)',
                      fr: 'Changer de caméra (Arrière / Avant)',
                      amz: 'ⵙⵏⴼⵍ ⵜⴰⴽⴰⵎⵉⵕⴰ',
                      en: 'Switch camera (Rear / Front)',
                      es: 'Cambiar cámara (Trasera / Frontal)',
                      zh: '切换摄像头（后置 / 前置）',
                      pt: 'Trocar câmera (Traseira / Frontal)',
                      de: 'Kamera wechseln (Rück / Front)',
                      hi: 'कैमरा बदलें (पीछे / आगे)',
                    })}
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>
                      {cameraFacingMode === 'environment'
                        ? pickLang(lang, {
                            ar: 'خلفية 🔄',
                            fr: 'Arrière 🔄',
                            amz: 'ⵜⴰⴹⴼⴼⵓⵔⵜ 🔄',
                            en: 'Rear 🔄',
                            es: 'Trasera 🔄',
                            zh: '后置 🔄',
                            pt: 'Traseira 🔄',
                            de: 'Rück 🔄',
                            hi: 'पीछे 🔄',
                          })
                        : pickLang(lang, {
                            ar: 'أمامية 🔄',
                            fr: 'Avant 🔄',
                            amz: 'ⵜⴰⵎⵣⵡⴰⵔⵓⵜ 🔄',
                            en: 'Front 🔄',
                            es: 'Frontal 🔄',
                            zh: '前置 🔄',
                            pt: 'Frontal 🔄',
                            de: 'Front 🔄',
                            hi: 'आगे 🔄',
                          })}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setIsScannerOpen(false)}
                    className="p-1.5 rounded-lg text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white hover:bg-stone-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Scanner Action Mode Toggle */}
              <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-stone-100 dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 text-[10px] sm:text-[11px] font-bold">
                <button
                  type="button"
                  onClick={() => setScannerActionMode('checkin')}
                  className={`py-2 px-1.5 rounded-lg transition-colors cursor-pointer ${
                    scannerActionMode === 'checkin'
                      ? 'bg-emerald-600 text-white'
                      : 'text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {pickLang(lang, {
                    ar: 'تسجيل الوصول',
                    fr: 'Check-In',
                    amz: 'ⴰⴽⵛⵓⵎ',
                    en: 'Check-In',
                    es: 'Check-In',
                    zh: '签到',
                    pt: 'Check-In',
                    de: 'Check-In',
                    hi: 'चेक-इन',
                  })}
                </button>
                <button
                  type="button"
                  onClick={() => setScannerActionMode('tracking')}
                  className={`py-2 px-1.5 rounded-lg transition-colors cursor-pointer ${
                    scannerActionMode === 'tracking'
                      ? 'bg-amber-500 text-black'
                      : 'text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {pickLang(lang, {
                    ar: 'تتبع الزبون',
                    fr: 'Suivi Client',
                    amz: 'ⴰⴹⴼⴰⵕ',
                    en: 'Track Client',
                    es: 'Seguir Cliente',
                    zh: '追踪客户',
                    pt: 'Rastrear Cliente',
                    de: 'Kundenverfolgung',
                    hi: 'ग्राहक ट्रैक करें',
                  })}
                </button>
                <button
                  type="button"
                  onClick={() => setScannerActionMode('filter')}
                  className={`py-2 px-1.5 rounded-lg transition-colors cursor-pointer ${
                    scannerActionMode === 'filter'
                      ? 'bg-blue-600 text-white'
                      : 'text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {pickLang(lang, {
                    ar: 'تصفية القائمة',
                    fr: 'Filtrer Liste',
                    amz: 'ⴰⵙⵜⴰⵢ',
                    en: 'Filter List',
                    es: 'Filtrar Lista',
                    zh: '筛选列表',
                    pt: 'Filtrar Lista',
                    de: 'Liste filtern',
                    hi: 'सूची फ़िल्टर करें',
                  })}
                </button>
              </div>

              {/* Error banner if browser denied or camera unavailable */}
              {scannerCameraError && (
                <div className="p-2.5 rounded-xl bg-rose-50 dark:bg-red-950/60 border border-rose-200 dark:border-red-500/40 text-rose-700 dark:text-red-300 text-xs font-semibold">
                  {scannerCameraError}
                </div>
              )}

              <div id="qr-reader-container" className="w-full rounded-xl overflow-hidden bg-black min-h-[250px] border border-stone-200 dark:border-zinc-800" />

              {/* Upload QR Image Alternative */}
              <div className="flex items-center justify-between gap-2 pt-1">
                <label className="flex-1 min-h-[40px] px-3 py-2 rounded-xl bg-amber-50 hover:bg-amber-100 dark:bg-zinc-900 dark:hover:bg-zinc-800 border border-amber-300 dark:border-zinc-700 text-amber-800 dark:text-amber-300 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors">
                  <Upload className="w-3.5 h-3.5" />
                  <span>
                    {pickLang(lang, {
                      ar: 'رفع صورة QR من الجهاز',
                      fr: 'Importer image QR',
                      amz: 'ⵙⴽⵛⵎ ⵜⴰⵡⵍⴰⴼⵜ QR',
                      en: 'Upload QR Image',
                      es: 'Subir imagen QR',
                      zh: '上传二维码图片',
                      pt: 'Enviar imagem QR',
                      de: 'QR-Bild hochladen',
                      hi: 'QR छवि अपलोड करें',
                    })}
                  </span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleAdminQrImageUpload}
                    className="hidden"
                  />
                </label>

                <button
                  type="button"
                  onClick={handleToggleCamera}
                  className="min-h-[40px] px-3 py-2 rounded-xl bg-stone-100 hover:bg-stone-200 dark:bg-zinc-900 dark:hover:bg-zinc-800 border border-stone-200 dark:border-zinc-700 text-blue-700 dark:text-blue-300 text-xs font-bold cursor-pointer"
                >
                  {pickLang(lang, {
                    ar: 'تبديل الكاميرا',
                    fr: 'Changer caméra',
                    amz: 'ⵙⵏⴼⵍ',
                    en: 'Switch Camera',
                    es: 'Cambiar cámara',
                    zh: '切换摄像头',
                    pt: 'Trocar câmera',
                    de: 'Kamera wechseln',
                    hi: 'कैमरा बदलें',
                  })}
                </button>
              </div>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* Hidden container for Admin QR file scanning */}
      <div id="admin-qr-file-temp" className="hidden" aria-hidden="true" />

      {/* Client Profile QR Modal */}
      <ClientQrModal
        client={qrTargetClient}
        onClose={() => setQrTargetClient(null)}
        onOpenClientTracking={onOpenClientTracking}
      />

      {/* Quick Arrival QR Code Generator & Loyalty Point Attribution Modal */}
      <AdminQrCheckInGeneratorModal
        isOpen={isQrGeneratorOpen}
        onClose={() => setIsQrGeneratorOpen(false)}
        bookings={bookings}
        crmClientsMap={crmClientsMap}
        scopedBarberId={session?.barberId || 'all'}
        onMarkBookingCompleted={handleMarkCompleted}
      />

      {/* Reschedule Dialog Modal */}
      {reschedulingBooking && (
        <ModalPortal>
          <div dir={isRtl ? 'rtl' : 'ltr'} className="fixed inset-0 z-[100] flex items-center justify-center p-4 sb-modal-backdrop">
            <div className="bg-white dark:bg-[#141720] border border-stone-200 dark:border-zinc-800 rounded-2xl p-5 sm:p-6 max-w-lg w-full space-y-4 shadow-2xl">
              <div className="flex items-center justify-between border-b border-stone-200 dark:border-zinc-800 pb-3">
                <h3 className="font-bold text-slate-900 dark:text-white text-base">
                  {pickLang(lang, {
                    ar: `تعديل الموعد المقترح لـ ${reschedulingBooking.clientName}`,
                    fr: `Modifier le créneau de ${reschedulingBooking.clientName}`,
                    amz: `ⵙⵏⴼⵍ ⴰⵙⵉⵀⴰⵔ ⵏ ${reschedulingBooking.clientName}`,
                    en: `Reschedule appointment for ${reschedulingBooking.clientName}`,
                    es: `Reprogramar cita para ${reschedulingBooking.clientName}`,
                    zh: `修改 ${reschedulingBooking.clientName} 的预约时间`,
                    pt: `Reagendar horário para ${reschedulingBooking.clientName}`,
                    de: `Termin verschieben für ${reschedulingBooking.clientName}`,
                    hi: `${reschedulingBooking.clientName} के लिए अपॉइंटमेंट पुनर्निर्धारित करें`,
                  })}
                </h3>
                <button
                  type="button"
                  onClick={() => setReschedulingBooking(null)}
                  className="p-1.5 rounded-lg text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white hover:bg-stone-100 dark:hover:bg-zinc-800 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              
              <form onSubmit={handleSaveReschedule} className="space-y-3.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-zinc-300 mb-1">
                    {pickLang(lang, {
                      ar: 'التاريخ الجديد :',
                      fr: 'Nouvelle date :',
                      amz: 'ⴰⵙⴰⴽⵓⴷ ⴰⵎⴰⵢⵏⵓ :',
                      en: 'New Date:',
                      es: 'Nueva fecha:',
                      zh: '新日期：',
                      pt: 'Nova data:',
                      de: 'Neues Datum:',
                      hi: 'नई तारीख:',
                    })}
                  </label>
                  <input
                    type="date"
                    value={newDate}
                    onChange={(e) => setNewDate(e.target.value)}
                    required
                    className="w-full bg-stone-50 dark:bg-zinc-900 border border-stone-300 dark:border-zinc-800 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-zinc-300 mb-1">
                    {pickLang(lang, {
                      ar: 'التوقيت الجديد :',
                      fr: 'Nouvel horaire :',
                      amz: 'ⴰⴽⵓⴷ ⴰⵎⴰⵢⵏⵓ :',
                      en: 'New Time:',
                      es: 'Nueva hora:',
                      zh: '新时间：',
                      pt: 'Novo horário:',
                      de: 'Neue Uhrzeit:',
                      hi: 'नया समय:',
                    })}
                  </label>
                  <input
                    type="time"
                    value={newTime}
                    onChange={(e) => setNewTime(e.target.value)}
                    required
                    className="w-full bg-stone-50 dark:bg-zinc-900 border border-stone-300 dark:border-zinc-800 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-zinc-300 mb-1">
                    {pickLang(lang, {
                      ar: 'رسالة توضيحية للزبون :',
                      fr: 'Message pour le client :',
                      amz: 'ⵜⵓⵣⵉⵏⵜ ⵉ ⵓⵎⵣⴷⴰⵖ :',
                      en: 'Note for Client:',
                      es: 'Mensaje para el cliente:',
                      zh: '给客户的说明：',
                      pt: 'Mensagem para o cliente:',
                      de: 'Hinweis für den Kunden:',
                      hi: 'ग्राहक के लिए संदेश:',
                    })}
                  </label>
                  <input
                    type="text"
                    value={rescheduleNote}
                    onChange={(e) => setRescheduleNote(e.target.value)}
                    placeholder={pickLang(lang, {
                      ar: 'مثال: تم تأخير الموعد بـ 30 دقيقة لتفادي الانتظار بالصالون...',
                      fr: 'Ex : Décalé de 30 min pour vous éviter l’attente...',
                      amz: 'ⴰⵎⴷⵢⴰ: ⵉⵜⵜⵓⵙⵏⴼⵍ ⵡⴰⴽⵓⴷ...',
                      en: 'e.g. Moved by 30 mins to avoid waiting at the salon...',
                      es: 'Ej: Movido 30 min para evitar esperas...',
                      zh: '例如：推迟30分钟以免您在店里久等...',
                      pt: 'Ex: Adiado em 30 min para evitar espera no salão...',
                      de: 'z.B. Um 30 Min. verschoben, um Wartezeit zu vermeiden...',
                      hi: 'उदा. सैलून में प्रतीक्षा से बचने के लिए 30 मिनट आगे बढ़ाया...',
                    })}
                    className="w-full bg-stone-50 dark:bg-zinc-900 border border-stone-300 dark:border-zinc-800 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white"
                  />
                </div>

                <div className="pt-2 flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setReschedulingBooking(null)}
                    className="px-3.5 py-2 rounded-xl bg-stone-100 hover:bg-stone-200 dark:bg-zinc-800 dark:hover:bg-zinc-700 text-slate-700 dark:text-zinc-300 text-xs font-semibold cursor-pointer"
                  >
                    {pickLang(lang, {
                      ar: 'إلغاء',
                      fr: 'Annuler',
                      amz: 'ⵙⵔ',
                      en: 'Cancel',
                      es: 'Cancelar',
                      zh: '取消',
                      pt: 'Cancelar',
                      de: 'Abbrechen',
                      hi: 'रद्द करें',
                    })}
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold cursor-pointer"
                  >
                    {pickLang(lang, {
                      ar: 'تحديث وإشعار الزبون',
                      fr: 'Mettre à jour et notifier',
                      amz: 'ⵙⴷⵖⵉ & ⵣⵏ',
                      en: 'Update & Notify Client',
                      es: 'Actualizar y Notificar',
                      zh: '更新并通知客户',
                      pt: 'Atualizar e Notificar',
                      de: 'Aktualisieren & Benachrichtigen',
                      hi: 'अपडेट करें और ग्राहक को सूचित करें',
                    })}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* CIH Receipt Preview Modal */}
      {previewReceipt && (
        <ModalPortal>
          <div dir={isRtl ? 'rtl' : 'ltr'} className="fixed inset-0 z-[100] flex items-center justify-center p-4 sb-modal-backdrop">
            <div className="bg-white dark:bg-[#141720] border border-emerald-300 dark:border-emerald-500/40 rounded-2xl p-5 sm:p-6 max-w-lg w-full space-y-4 shadow-2xl">
              <div className="flex items-center justify-between border-b border-stone-200 dark:border-zinc-800 pb-3">
                <div className="text-xs">
                  <div className="font-bold text-emerald-700 dark:text-emerald-400">
                    {pickLang(lang, {
                      ar: `إيصال تحويل CIH Bank — ${previewReceipt.ticketNumber}`,
                      fr: `Reçu virement CIH Bank — ${previewReceipt.ticketNumber}`,
                      amz: `ⵜⴰⵡⵔⵉⵇⵜ CIH Bank — ${previewReceipt.ticketNumber}`,
                      en: `CIH Bank Receipt — ${previewReceipt.ticketNumber}`,
                      es: `Recibo CIH Bank — ${previewReceipt.ticketNumber}`,
                      zh: `CIH Bank 转账凭证 — ${previewReceipt.ticketNumber}`,
                      pt: `Comprovante CIH Bank — ${previewReceipt.ticketNumber}`,
                      de: `CIH-Bank-Beleg — ${previewReceipt.ticketNumber}`,
                      hi: `CIH बैंक रसीद — ${previewReceipt.ticketNumber}`,
                    })}
                  </div>
                  <div className="text-slate-500 dark:text-zinc-400 font-mono text-[11px]">{previewReceipt.clientName} • {previewReceipt.fileName}</div>
                </div>
                <button
                  type="button"
                  onClick={() => setPreviewReceipt(null)}
                  className="p-1.5 rounded-lg text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white hover:bg-stone-100 dark:hover:bg-zinc-800 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="bg-stone-100 dark:bg-black rounded-xl overflow-hidden border border-stone-200 dark:border-zinc-800 flex items-center justify-center max-h-[65vh]">
                <img
                  src={previewReceipt.src}
                  alt={previewReceipt.fileName}
                  className="max-w-full max-h-[62vh] object-contain"
                />
              </div>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* QR Arrival Check-In Confirmation Modal */}
      {checkInConfirmModal && (
        <ModalPortal>
          <div dir={isRtl ? 'rtl' : 'ltr'} className="fixed inset-0 z-[100] flex items-center justify-center p-4 sb-modal-backdrop">
            <div className="bg-white dark:bg-[#141720] border-2 border-emerald-400 dark:border-emerald-500/50 rounded-2xl p-5 sm:p-6 max-w-lg w-full space-y-4 shadow-2xl">
              <div className="flex items-center justify-between border-b border-stone-200 dark:border-zinc-800 pb-3">
                <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-300 font-black text-sm">
                  <ScanLine className="w-5 h-5" />
                  <span>
                    {pickLang(lang, {
                      ar: 'تسجيل وصول الزبون عبر QR Check-In ✓',
                      fr: 'Arrivée enregistrée via QR Check-In ✓',
                      amz: 'ⴰⴽⵛⵓⵎ ⵉⵜⵜⵓⵣⵎⵎⴻⵎ ⵙ QR ✓',
                      en: 'Client Checked In via QR ✓',
                      es: 'Llegada registrada por QR ✓',
                      zh: '已通过 QR 扫码登记到店 ✓',
                      pt: 'Check-in realizado via QR ✓',
                      de: 'Kunde per QR eingecheckt ✓',
                      hi: 'QR के माध्यम से ग्राहक चेक-इन ✓',
                    })}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setCheckInConfirmModal(null)}
                  className="p-1.5 rounded-lg text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white hover:bg-stone-100 dark:hover:bg-zinc-800 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-500/35 space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-black text-slate-900 dark:text-white text-base">
                    {checkInConfirmModal.booking.clientName}
                  </span>
                  <span className="font-mono font-bold text-amber-800 dark:text-amber-300 bg-white dark:bg-black/60 px-2.5 py-0.5 rounded border border-amber-300 dark:border-amber-500/30">
                    {checkInConfirmModal.booking.ticketNumber}
                  </span>
                </div>
                <div className="text-slate-700 dark:text-zinc-300">
                  {pickLang(lang, {
                    ar: 'الحلاق:',
                    fr: 'Barbier :',
                    amz: 'ⴰⵎⴽⵕⴰⴹ :',
                    en: 'Barber:',
                    es: 'Barbero:',
                    zh: '理发师：',
                    pt: 'Barbeiro:',
                    de: 'Barbier:',
                    hi: 'नाई:',
                  })}{' '}
                  <span className="font-bold text-slate-900 dark:text-white">{checkInConfirmModal.booking.barberName}</span> ·{' '}
                  <span className="font-mono">{formatDateDMY(checkInConfirmModal.booking.date)} ({checkInConfirmModal.booking.timeSlot === 'FLEXIBLE' ? 'FLEXIBLE' : formatTimeHM(checkInConfirmModal.booking.timeSlot)})</span>
                </div>
                {(checkInConfirmModal.booking.clientPhone || checkInConfirmModal.booking.checkInToken) && (
                  <div className="text-[11px] font-mono text-emerald-700 dark:text-emerald-300 font-bold">
                    {pickLang(lang, {
                      ar: 'معرّف الزبون:',
                      fr: 'ID Client :',
                      amz: 'ⵜⴰⵎⴰⵜⴰⵔⵜ :',
                      en: 'Client ID:',
                      es: 'ID Cliente:',
                      zh: '客户 ID：',
                      pt: 'ID Cliente:',
                      de: 'Kunden-ID:',
                      hi: 'ग्राहक ID:',
                    })}{' '}
                    <span dir="ltr">
                      {(() => {
                        const digits = String(checkInConfirmModal.booking.clientPhone || '').replace(/\D/g, '');
                        if (digits.startsWith('212') && digits.length >= 11) return `0${digits.slice(3)}`;
                        if (digits.length === 9 && /^[567]/.test(digits)) return `0${digits}`;
                        if (digits.length >= 6) return digits;
                        return checkInConfirmModal.booking.checkInToken || '';
                      })()}
                    </span>{' '}
                    {checkInConfirmModal.tokenMatched
                      ? pickLang(lang, {
                          ar: '(مطابق ✓)',
                          fr: '(Conforme ✓)',
                          amz: '(ⵉⵎⵙⴰⵙⴰ ✓)',
                          en: '(Matched ✓)',
                          es: '(Verificado ✓)',
                          zh: '(已匹配 ✓)',
                          pt: '(Confirmado ✓)',
                          de: '(Übereinstimmend ✓)',
                          hi: '(मिलान हुआ ✓)',
                        })
                      : ''}
                  </div>
                )}
                <div className="text-[11px] text-slate-700 dark:text-zinc-300">
                  {pickLang(lang, {
                    ar: 'الخدمات:',
                    fr: 'Prestations :',
                    amz: 'ⵜⵉⵡⵓⵔⵉⵡⵉⵏ :',
                    en: 'Services:',
                    es: 'Servicios:',
                    zh: '服务项目：',
                    pt: 'Serviços:',
                    de: 'Leistungen:',
                    hi: 'सेवाएँ:',
                  })}{' '}
                  {(checkInConfirmModal.booking.services || []).map((s) => s.name?.[lang] || s.name?.ar || s.id).join(' + ')}
                </div>
              </div>

              <div className="flex flex-col sm:flex-row gap-2">
                {checkInConfirmModal.booking.status !== 'completed' && (
                  <button
                    type="button"
                    onClick={() => {
                      const target = checkInConfirmModal.booking;
                      setCheckInConfirmModal(null);
                      void handleMarkCompleted(target);
                    }}
                    className="flex-1 min-h-[42px] px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-500 text-white font-black text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Award className="w-4 h-4" />
                    <span>
                      {pickLang(lang, {
                        ar: 'تأكيد الحضور والولاء + إضافة للاكيس',
                        fr: 'Confirmer Présence + Fidélité + Caisse',
                        amz: 'ⵙⵏⵜⵎ ⵜⵉⵍⵉⵏⵜ + ⵍⴰⴽⵉⵙ',
                        en: 'Confirm Attendance & Add to Caisse',
                        es: 'Confirmar Asistencia + Caja',
                        zh: '确认到店、积分并记入收银',
                        pt: 'Confirmar Presença + Fidelidade + Caixa',
                        de: 'Anwesenheit bestätigen & in Kasse',
                        hi: 'उपस्थिति, लॉयल्टी और कैश में जोड़ें',
                      })}
                    </span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setCheckInConfirmModal(null)}
                  className="min-h-[42px] px-4 py-2 rounded-xl bg-stone-100 hover:bg-stone-200 dark:bg-zinc-800 dark:hover:bg-zinc-700 text-slate-800 dark:text-zinc-200 font-bold text-xs cursor-pointer"
                >
                  {pickLang(lang, {
                    ar: 'إغلاق (تم تسجيل الوصول)',
                    fr: 'Fermer (Arrivée enregistrée)',
                    amz: 'ⵇⵇⵏ (ⵉⵜⵜⵓⵣⵎⵎⴻⵎ)',
                    en: 'Close (Checked In)',
                    es: 'Cerrar (Registrado)',
                    zh: '关闭（已签到）',
                    pt: 'Fechar (Check-in feito)',
                    de: 'Schließen (Eingecheckt)',
                    hi: 'बंद करें (चेक-इन हो गया)',
                  })}
                </button>
              </div>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* Attendance-to-Caisse Prompt Modal (Never triggered on booking creation — only on attendance confirmation) */}
      {caissePromptBooking && (
        <ModalPortal>
          <div dir={isRtl ? 'rtl' : 'ltr'} className="fixed inset-0 z-[100] flex items-center justify-center p-4 sb-modal-backdrop">
            <form
              onSubmit={handleConfirmCaisseFromBooking}
              className="bg-white dark:bg-[#141720] border-2 border-emerald-400 dark:border-emerald-500/50 rounded-2xl p-5 sm:p-6 max-w-lg w-full space-y-4 shadow-2xl"
            >
            <div className="flex items-center justify-between border-b border-zinc-200 dark:border-zinc-800 pb-3">
              <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-300 font-black text-sm">
                <Wallet className="w-5 h-5" />
                <span>
                  {pickLang(lang, {
                    ar: 'إضافة مبلغ الموعد إلى لاكيس؟',
                    fr: 'Ajouter le montant en Caisse ?',
                    amz: 'ⵔⵏⵓ ⴰⵜⵉⴳ ⵖⵔ ⵍⴰⴽⵉⵙ ?',
                    en: 'Add Appointment Amount to Caisse?',
                    es: '¿Añadir el importe a Caja?',
                    zh: '是否将预约金额记入收银？',
                    pt: 'Adicionar valor ao Caixa?',
                    de: 'Betrag zur Kasse hinzufügen?',
                    hi: 'अपॉइंटमेंट राशि कैश में जोड़ें?',
                  })}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setCaissePromptBooking(null)}
                className="p-1.5 rounded-lg text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs space-y-1">
              <div className="flex justify-between">
                <span className="font-black text-zinc-900 dark:text-white">{caissePromptBooking.clientName}</span>
                <span className="font-mono text-amber-700 dark:text-amber-300">{caissePromptBooking.ticketNumber}</span>
              </div>
              <div className="flex justify-between text-zinc-600 dark:text-zinc-400">
                <span>
                  {pickLang(lang, {
                    ar: 'الحلاق:',
                    fr: 'Barbier :',
                    amz: 'ⴰⵎⴽⵕⴰⴹ :',
                    en: 'Barber:',
                    es: 'Barbero:',
                    zh: '理发师：',
                    pt: 'Barbeiro:',
                    de: 'Barbier:',
                    hi: 'नाई:',
                  })}{' '}
                  {caissePromptBooking.barberName}
                </span>
                <span dir="ltr" className="font-mono">{caissePromptBooking.clientPhone}</span>
              </div>
              <div className="text-zinc-700 dark:text-zinc-300">
                {pickLang(lang, {
                  ar: 'الخدمات:',
                  fr: 'Prestations :',
                  amz: 'ⵜⵉⵡⵓⵔⵉⵡⵉⵏ :',
                  en: 'Services:',
                  es: 'Servicios:',
                  zh: '服务项目：',
                  pt: 'Serviços:',
                  de: 'Leistungen:',
                  hi: 'सेवाएँ:',
                })}{' '}
                {(caissePromptBooking.services || []).map((s) => s.name?.[lang] || s.name?.ar || s.id).join(' + ')}
              </div>
              <div className="pt-1 border-t border-zinc-200 dark:border-zinc-800 space-y-1 font-bold text-zinc-800 dark:text-zinc-200">
                <div className="flex justify-between">
                  <span>{pickLang(lang, { ar: 'ثمن الموعد الإجمالي:', fr: 'Montant total :', amz: 'ⴰⵜⵉⴳ ⴰⵎⵖⵔⵓⴷ:', en: 'Total Appointment Price:', es: 'Importe total:', zh: '预约总价：', pt: 'Total do agendamento:', de: 'Gesamtbetrag:', hi: 'कुल राशि:' })}</span>
                  <span className="font-mono text-amber-700 dark:text-amber-300">
                    {Math.max(0, Math.round(Number(caissePromptBooking.finalTotalMAD) || 0))} MAD
                  </span>
                </div>
                {Math.max(0, Math.round(Number(caissePromptBooking.advancePaidMAD) || 0)) > 0 && (() => {
                  const adv = Math.max(0, Math.round(Number(caissePromptBooking.advancePaidMAD) || 0));
                  const tot = Math.max(0, Math.round(Number(caissePromptBooking.finalTotalMAD) || 0));
                  const rem = tot > 0 ? Math.max(0, tot - adv) : 0;
                  return (
                    <>
                      <div className="flex justify-between text-emerald-700 dark:text-emerald-300">
                        <span>{pickLang(lang, { ar: 'التسبيق المدفوع مسبقاً في لاكيس:', fr: 'Acompte déjà encaissé :', amz: 'ⵜⴰⵣⵡⴰⵔⴰ ⵉⵜⵜⵓⴼⵔⴰⵏ:', en: 'Advance Deposit Already Paid:', es: 'Anticipo ya pagado:', zh: '已付定金：', pt: 'Adiantamento já pago:', de: 'Bereits gezahlte Anzahlung:', hi: 'पहले जमा अग्रिम:' })}</span>
                        <span className="font-mono">-{adv} MAD</span>
                      </div>
                      <div className="flex justify-between pt-1 border-t border-dashed border-zinc-300 dark:border-zinc-700 font-black">
                        <span>{pickLang(lang, { ar: 'شحال باقي كيتسالو (للتصفية الآن):', fr: 'Reste à régler maintenant :', amz: 'ⵎⴰⵢⴷ ⵉⵇⵇⵉⵎⵏ ⴷⵖⵉ:', en: 'Remaining Balance Due Now:', es: 'Saldo pendiente ahora:', zh: '当前应付余款：', pt: 'Saldo restante agora:', de: 'Restbetrag jetzt fällig:', hi: 'अभी शेष राशि:' })}</span>
                        <span className="font-mono text-teal-700 dark:text-teal-300">
                          {rem} MAD
                        </span>
                      </div>
                    </>
                  );
                })()}
              </div>
            </div>

            {(() => {
              const promptNormalized = normalizeMoroccanPhoneDigits(caissePromptBooking.clientPhone);
              if (promptNormalized.length < 6) return null;
              const promptCredit = computeOutstandingCreditsForPhone(
                caissePromptBooking.clientPhone,
                caisseEntries,
                manualCredits,
                barberRoster
              );
              if (!promptCredit.hasCredit) return null;
              return (
                <div className="p-3 rounded-xl bg-orange-50 dark:bg-orange-950/35 border border-orange-300 dark:border-orange-500/45 text-xs space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-black text-orange-900 dark:text-orange-200 flex items-center gap-1.5">
                      <AlertCircle className="w-4 h-4 text-orange-600 dark:text-orange-400 shrink-0" />
                      <span>
                        {pickLang(lang, {
                          ar: `عليه كريدي سابق: ${promptCredit.totalOwedMAD} MAD (معلومة فقط — لا يمنع التسجيل)`,
                          fr: `Crédit précédent : ${promptCredit.totalOwedMAD} MAD (info seule)`,
                          amz: `ⴰⴽⵔⵉⴷⵉ ⴰⵣⴰⵢⴽⵓ: ${promptCredit.totalOwedMAD} MAD`,
                          en: `Prior credit: ${promptCredit.totalOwedMAD} MAD (info only — does not block)`,
                          es: `Crédito previo: ${promptCredit.totalOwedMAD} MAD (solo info)`,
                          zh: `历史赊账：${promptCredit.totalOwedMAD} MAD（仅提示）`,
                          pt: `Crédito anterior: ${promptCredit.totalOwedMAD} MAD (apenas info)`,
                          de: `Vorheriger Kredit: ${promptCredit.totalOwedMAD} MAD (nur Info)`,
                          hi: `पिछला उधार: ${promptCredit.totalOwedMAD} MAD (केवल जानकारी)`,
                        })}
                      </span>
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setPromptCreditActionOpen((p) => !p);
                        setPromptCreditPaymentMethod('cash');
                        if (!promptCreditActionAmount) {
                          setPromptCreditActionAmount(String(promptCredit.totalOwedMAD));
                        }
                      }}
                      className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-black text-[11px] cursor-pointer"
                    >
                      {promptCreditActionOpen
                        ? pickLang(lang, { ar: 'إغلاق', fr: 'Fermer', amz: 'ⵇⵇⵏ', en: 'Close', es: 'Cerrar', zh: '关闭', pt: 'Fechar', de: 'Schließen', hi: 'बंद करें' })
                        : pickLang(lang, { ar: 'يخلص ولا يفك من الكريدي', fr: 'Régler ou ajuster le crédit', amz: 'ⴼⵔⵓ / ⵙⵙⵓⴼⵖ ⴰⴽⵔⵉⴷⵉ', en: 'Pay or Clear Credit', es: 'Pagar o liquidar crédito', zh: '还款或清零', pt: 'Pagar ou quitar fiado', de: 'Kredit zahlen / löschen', hi: 'उधार चुकाएं या साफ करें' })}
                    </button>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {promptCredit.creditorBreakdowns.map((b) => (
                      <span
                        key={b.creditorKey}
                        className="px-2 py-0.5 rounded bg-white dark:bg-zinc-900 border border-orange-200 dark:border-orange-500/35 text-[10px] font-bold text-orange-900 dark:text-orange-200"
                      >
                        {b.creditorLabel}: {b.amountMAD} MAD
                      </span>
                    ))}
                  </div>
                  {promptCreditActionOpen && (
                    <div className="p-2.5 rounded-lg bg-white dark:bg-zinc-950 border border-emerald-200 dark:border-emerald-500/40 space-y-2">
                      <div className="grid grid-cols-2 gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setPromptCreditActionType('pay');
                            setPromptCreditPaymentMethod('cash');
                          }}
                          className={`py-1.5 px-2 rounded-lg font-black text-[11px] border cursor-pointer ${
                            promptCreditActionType === 'pay'
                              ? 'bg-emerald-600 text-white border-emerald-600'
                              : 'bg-zinc-50 dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-700'
                          }`}
                        >
                          {pickLang(lang, { ar: 'يخلص الكريدي (أداء)', fr: 'Payer le crédit', amz: 'ⴼⵔⵓ ⴰⴽⵔⵉⴷⵉ', en: 'Pay Credit', es: 'Pagar crédito', zh: '偿还赊账', pt: 'Pagar fiado', de: 'Kredit zahlen', hi: 'उधार चुकाएं' })}
                        </button>
                        <button
                          type="button"
                          onClick={() => setPromptCreditActionType('clear')}
                          className={`py-1.5 px-2 rounded-lg font-black text-[11px] border cursor-pointer ${
                            promptCreditActionType === 'clear'
                              ? 'bg-amber-600 text-white border-amber-600'
                              : 'bg-zinc-50 dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-700'
                          }`}
                        >
                          {pickLang(lang, { ar: 'يفك من الكريدي (تسوية)', fr: 'Solder / Effacer', amz: 'ⵙⵙⵓⴼⵖ ⴰⴽⵔⵉⴷⵉ', en: 'Clear / Waive Credit', es: 'Liquidar / Condonar', zh: '核销赊账', pt: 'Quitar fiado', de: 'Kredit erlassen', hi: 'उधार माफ करें' })}
                        </button>
                      </div>
                      {promptCreditActionType === 'pay' && (
                        <PaymentMethodToggle
                          compact
                          value={promptCreditPaymentMethod}
                          onChange={setPromptCreditPaymentMethod}
                        />
                      )}
                      <div className="flex flex-wrap items-center gap-2">
                        {promptCredit.creditorBreakdowns.length > 1 && (
                          <select
                            value={promptCreditActionTargetBarber}
                            onChange={(e) => setPromptCreditActionTargetBarber(e.target.value)}
                            className="bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 rounded-lg px-2 py-1.5 text-xs font-bold text-zinc-900 dark:text-white"
                          >
                            <option value="all">الكل ({promptCredit.totalOwedMAD} MAD)</option>
                            {promptCredit.creditorBreakdowns.map((b) => (
                              <option key={b.creditorKey} value={b.barberId || b.creditorKey}>
                                {b.creditorLabel} ({b.amountMAD} MAD)
                              </option>
                            ))}
                          </select>
                        )}
                        <input
                          type="number"
                          min={1}
                          max={promptCredit.totalOwedMAD}
                          value={promptCreditActionAmount}
                          onChange={(e) => setPromptCreditActionAmount(e.target.value)}
                          className="w-24 bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 rounded-lg px-2 py-1.5 font-mono font-bold text-zinc-900 dark:text-white"
                        />
                        <input
                          type="text"
                          value={promptCreditActionNote}
                          onChange={(e) => setPromptCreditActionNote(e.target.value)}
                          placeholder={pickLang(lang, { ar: 'ملاحظة للمشرف العام...', fr: 'Note pour Master Admin...', amz: 'ⵜⴰⵏⵏⴰⵢⵜ ⵉ ⵓⵏⵎⵀⴰⵍ...', en: 'Note for Master Admin...', es: 'Nota para el administrador...', zh: '给总管理员的备注...', pt: 'Nota para o administrador...', de: 'Notiz an Master Admin...', hi: 'मास्टर एडमिन के लिए नोट...' })}
                          className="flex-1 min-w-[120px] bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 rounded-lg px-2 py-1.5 text-zinc-900 dark:text-white"
                        />
                        <button
                          type="button"
                          disabled={promptCreditActionBusy}
                          onClick={async () => {
                            const chosen =
                              promptCreditActionTargetBarber !== 'all'
                                ? promptCredit.creditorBreakdowns.find(
                                    (b) =>
                                      (b.barberId || b.creditorKey) ===
                                      promptCreditActionTargetBarber
                                  )
                                : undefined;
                            const maxTarget = chosen
                              ? chosen.amountMAD
                              : promptCredit.totalOwedMAD;
                            const amt = Math.max(
                              0,
                              Number(promptCreditActionAmount) || maxTarget
                            );
                            if (amt <= 0) return;
                            setPromptCreditActionBusy(true);
                            try {
                              await submitCreditSettlementRequest({
                                sourceType: 'aggregate',
                                barberId: chosen?.barberId,
                                barberName: chosen?.creditorLabel,
                                clientName: caissePromptBooking.clientName,
                                clientPhone: caissePromptBooking.clientPhone,
                                actionType: promptCreditActionType,
                                paymentMethod: promptCreditActionType === 'pay' ? promptCreditPaymentMethod : undefined,
                                originalRemainingMAD: maxTarget,
                                requestedAmountMAD: amt,
                                note: promptCreditActionNote.trim() || undefined,
                                submittedBy: session?.name || 'الطاقم',
                                submittedRole:
                                  session?.role === 'caisse'
                                    ? 'caisse'
                                    : session?.role === 'master'
                                    ? 'master'
                                    : 'barber',
                              });
                              setPromptCreditActionOpen(false);
                              setPromptCreditPaymentMethod('cash');
                              showToast(
                                pickLang(lang, {
                                  ar: 'تم إرسال طلب خلاص/فك الكريدي للمشرف العام ✓',
                                  fr: 'Demande de règlement envoyée au Master Admin ✓',
                                  amz: 'ⵜⵓⵜⵜⵔⴰ ⵜⵜⵓⵣⵏ ⵉ ⵓⵏⵎⵀⴰⵍ ✓',
                                  en: 'Credit settlement request sent to Master Admin ✓',
                                  es: 'Solicitud de liquidación enviada al Admin ✓',
                                  zh: '赊账结算请求已发送给总管理员 ✓',
                                  pt: 'Solicitação enviada ao Administrador ✓',
                                  de: 'Anfrage an Master Admin gesendet ✓',
                                  hi: 'उधार निपटान अनुरोध मास्टर एडमिन को भेजा गया ✓',
                                }),
                                '',
                                'success'
                              );
                            } catch (err) {
                              console.error('Failed to submit prompt credit request:', err);
                            } finally {
                              setPromptCreditActionBusy(false);
                            }
                          }}
                          className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-black cursor-pointer disabled:opacity-50"
                        >
                          {promptCreditActionBusy ? '...' : pickLang(lang, { ar: 'إرسال للمشرف ✓', fr: 'Envoyer au Master ✓', amz: 'ⴰⵣⵏ ⵉ ⵓⵏⵎⵀⴰⵍ ✓', en: 'Send to Master ✓', es: 'Enviar al Admin ✓', zh: '发送给管理员 ✓', pt: 'Enviar ao Admin ✓', de: 'An Admin senden ✓', hi: 'एडमिन को भेजें ✓' })}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })()}

            {(() => {
              const {
                totalMAD: bookingTotalVal,
                advancePaidMAD: bookingAdvVal,
                remainingDueMAD: bookingRemVal,
              } = getBookingPaymentBreakdown(caissePromptBooking);
              const baseExpectedFallback = bookingAdvVal > 0 ? bookingRemVal : bookingTotalVal;
              const paidNum = Math.max(0, Number(caissePromptPaid) || 0);
              const expectedNum = Math.max(
                paidNum,
                Number(caissePromptExpected) || baseExpectedFallback
              );
              const computedRemaining = Math.max(0, expectedNum - paidNum);

              return (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <div>
                      <label className="block text-zinc-700 dark:text-zinc-300 font-black mb-1">
                        {bookingAdvVal > 0
                          ? pickLang(lang, {
                              ar: 'شحال عطاني دابا من الباقي (MAD) *',
                              fr: 'Solde encaissé maintenant (MAD) *',
                              amz: 'ⵎⵛⵃⴰⵍ ⵉⴼⴽⴰ ⴷⵖⵉ (MAD) *',
                              en: 'Remaining Amount Paid Now (MAD) *',
                              es: 'Saldo pagado ahora (MAD) *',
                              zh: '本次实付余款 (MAD) *',
                              pt: 'Valor restante pago agora (MAD) *',
                              de: 'Jetzt gezahlter Restbetrag (MAD) *',
                              hi: 'अभी भुगतान की गई शेष राशि (MAD) *',
                            })
                          : pickLang(lang, {
                              ar: 'شحال عطاني (المبلغ المدفوع - MAD) *',
                              fr: 'Montant donné / encaissé (MAD) *',
                              amz: 'ⵎⵛⵃⴰⵍ ⵉⴼⴽⴰ (MAD) *',
                              en: 'Amount Paid ("شحال عطاني" - MAD) *',
                              es: 'Monto pagado (MAD) *',
                              zh: '实收金额 (MAD) *',
                              pt: 'Valor pago (MAD) *',
                              de: 'Gezahlter Betrag (MAD) *',
                              hi: 'भुगतान की गई राशि (MAD) *',
                            })}
                      </label>
                      <input
                        type="number"
                        min={0}
                        autoFocus
                        value={caissePromptPaid}
                        onChange={(e) => {
                          const nextVal = e.target.value;
                          setCaissePromptPaid(nextVal);
                          const nextPaidNum = Math.max(0, Number(nextVal) || 0);
                          const currentExp = Math.max(
                            0,
                            Number(caissePromptExpected) || baseExpectedFallback
                          );
                          if (nextVal !== '' && nextPaidNum < currentExp) {
                            setCaissePromptHasCredit(true);
                          }
                        }}
                        className="w-full bg-zinc-50 dark:bg-black border border-zinc-300 dark:border-zinc-700 focus:border-emerald-500 rounded-xl px-3 py-2 text-sm font-mono font-bold text-zinc-900 dark:text-white outline-none"
                        required
                      />
                    </div>
                    <div>
                      <label className="block text-zinc-700 dark:text-zinc-300 font-bold mb-1">
                        {pickLang(lang, {
                          ar: 'ملاحظة',
                          fr: 'Note',
                          amz: 'ⵜⴰⵏⵏⴰⵢⵜ',
                          en: 'Note',
                          es: 'Nota',
                          zh: '备注',
                          pt: 'Nota',
                          de: 'Notiz',
                          hi: 'नोट',
                        })}
                      </label>
                      <input
                        type="text"
                        value={caissePromptNote}
                        onChange={(e) => setCaissePromptNote(e.target.value)}
                        className="w-full bg-zinc-50 dark:bg-black border border-zinc-300 dark:border-zinc-700 rounded-xl px-3 py-2 text-xs text-zinc-900 dark:text-white"
                      />
                    </div>
                  </div>

                  <PaymentMethodToggle
                    value={caissePromptPaymentMethod}
                    onChange={setCaissePromptPaymentMethod}
                  />

                  {/* Optional Loyalty Points Redemption Recorder (records cleanly without breaking Caisse math) */}
                  {(() => {
                    const matchedCrm = caissePromptBooking.clientPhone
                      ? findCrmProfileByPhone(caissePromptBooking.clientPhone, crmClientsMap)
                      : undefined;
                    const ptsVal = Math.max(0, Math.round(Number(caissePromptLoyaltyPoints) || 0));
                    const discVal = Math.max(0, Number(caissePromptLoyaltyDiscountMAD) || 0);
                    const capMAD = Math.max(0, Number(loyaltyConfig.maxDiscountPerTicketMAD) || 0);
                    const clientPts = matchedCrm?.loyaltyPoints ?? 0;
                    const clientCashVal = formatMADValue(
                      computePointsCashValueMAD(clientPts, loyaltyConfig)
                    );
                    return (
                      <div className="p-2.5 rounded-xl bg-amber-50/70 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-500/35 space-y-2 text-xs">
                        <div className="flex flex-wrap items-center justify-between gap-1.5">
                          <span className="font-black text-amber-900 dark:text-amber-200 flex items-center gap-1.5">
                            <Coins className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                            <span>
                              {pickLang(lang, {
                                ar: 'استبدال نقاط الولاء / خصم التذكرة (اختياري)',
                                fr: 'Points fidélité utilisés / remise (optionnel)',
                                en: 'Loyalty Points Redeemed / Discount (optional)',
                              })}
                            </span>
                          </span>
                          {clientPts > 0 && (
                            <span className="font-mono text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                              {clientPts} pts = {clientCashVal} MAD
                            </span>
                          )}
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label className="block text-[10px] font-bold text-zinc-600 dark:text-zinc-400 mb-0.5">
                              {pickLang(lang, {
                                ar: 'النقط المستبدلة',
                                fr: 'Points utilisés',
                                en: 'Points Redeemed',
                              })}
                            </label>
                            <input
                              type="number"
                              min={0}
                              max={5000}
                              value={caissePromptLoyaltyPoints}
                              onChange={(e) => {
                                const raw = e.target.value;
                                setCaissePromptLoyaltyPoints(raw);
                                const p = Math.max(0, Math.round(Number(raw) || 0));
                                if (p > 0) {
                                  const rawDisc = computePointsCashValueMAD(p, loyaltyConfig);
                                  const capped = capMAD > 0 ? Math.min(rawDisc, capMAD) : rawDisc;
                                  const maxOnTicket = Math.min(capped, baseExpectedFallback);
                                  setCaissePromptLoyaltyDiscountMAD(String(formatMADValue(maxOnTicket)));
                                }
                              }}
                              placeholder="0"
                              className="w-full bg-white dark:bg-black border border-amber-300 dark:border-amber-500/40 rounded-lg px-2 py-1 font-mono text-zinc-900 dark:text-white"
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] font-bold text-zinc-600 dark:text-zinc-400 mb-0.5">
                              {pickLang(lang, {
                                ar: `الخصم (MAD${capMAD > 0 ? ` · سقف ${capMAD}` : ''})`,
                                fr: `Remise (MAD${capMAD > 0 ? ` · max ${capMAD}` : ''})`,
                                en: `Discount (MAD${capMAD > 0 ? ` · max ${capMAD}` : ''})`,
                              })}
                            </label>
                            <input
                              type="number"
                              min={0}
                              max={capMAD > 0 ? capMAD : baseExpectedFallback}
                              value={caissePromptLoyaltyDiscountMAD}
                              onChange={(e) => setCaissePromptLoyaltyDiscountMAD(e.target.value)}
                              placeholder="0"
                              className="w-full bg-white dark:bg-black border border-amber-300 dark:border-amber-500/40 rounded-lg px-2 py-1 font-mono text-emerald-700 dark:text-emerald-300 font-bold"
                            />
                          </div>
                        </div>
                        {(ptsVal > 0 || discVal > 0) && (
                          <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] font-bold text-amber-900 dark:text-amber-200">
                            <span>
                              {pickLang(lang, {
                                ar: `سيُسجّل: -${ptsVal} نقطة / -${discVal} MAD (الصافي المقترح: ${Math.max(0, baseExpectedFallback - discVal)} MAD)`,
                                fr: `Enregistré : -${ptsVal} pts / -${discVal} MAD (Net : ${Math.max(0, baseExpectedFallback - discVal)} MAD)`,
                                en: `Logged: -${ptsVal} pts / -${discVal} MAD (Net due: ${Math.max(0, baseExpectedFallback - discVal)} MAD)`,
                              })}
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                const net = Math.max(0, Math.round(baseExpectedFallback - discVal));
                                setCaissePromptPaid(String(net));
                                setCaissePromptExpected(String(net));
                              }}
                              className="px-2 py-0.5 rounded bg-emerald-600 text-white font-bold cursor-pointer"
                            >
                              {pickLang(lang, {
                                ar: 'تطبيق الصافي',
                                fr: 'Appliquer net',
                                en: 'Apply Net',
                              })}
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })()}

                  <button
                    type="button"
                    onClick={() => setCaissePromptHasCredit((p) => !p)}
                    className={`w-full min-h-[40px] px-3 py-2 rounded-xl text-xs font-black border flex items-center justify-between gap-2 cursor-pointer ${
                      caissePromptHasCredit
                        ? 'bg-orange-50 dark:bg-orange-500/20 border-orange-400 text-orange-800 dark:text-orange-200'
                        : 'bg-zinc-50 dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300'
                    }`}
                  >
                    <span className="flex items-center gap-2">
                      <CreditCard className="w-4 h-4 text-orange-600 dark:text-orange-400" />
                      <span>
                        {pickLang(lang, {
                          ar: 'واش كيتسالو باقي؟ (تسجيل الباقي كـ كريدي)',
                          fr: 'Reste à payer ? (Enregistrer le reste en Crédit)',
                          amz: 'ⵉⵙ ⵉⵍⵍⴰ ⵓⴽⵔⵉⴷⵉ ?',
                          en: 'Balance Owed? (Record Remainder as Credit)',
                          es: '¿Saldo pendiente? (Registrar como Crédito)',
                          zh: '有未付余款吗？（将余款记为赊账）',
                          pt: 'Saldo devedor? (Registrar restante como fiado)',
                          de: 'Restbetrag offen? (Als Kredit erfassen)',
                          hi: 'क्या बकाया है? (शेष उधार के रूप में दर्ज करें)',
                        })}
                      </span>
                    </span>
                    <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-black/5 dark:bg-white/10">
                      {caissePromptHasCredit
                        ? pickLang(lang, { ar: 'نعم ✓', fr: 'Oui ✓', amz: 'ⵢⴰⵀ ✓', en: 'Yes ✓', es: 'Sí ✓', zh: '是 ✓', pt: 'Sim ✓', de: 'Ja ✓', hi: 'हाँ ✓' })
                        : pickLang(lang, { ar: 'لا', fr: 'Non', amz: 'ⵓⵀⵓ', en: 'No', es: 'No', zh: '否', pt: 'Não', de: 'Nein', hi: 'नहीं' })}
                    </span>
                  </button>

                  {caissePromptHasCredit && (
                    <div className="p-3 rounded-xl bg-orange-50 dark:bg-orange-950/30 border border-orange-200 dark:border-orange-500/35 space-y-2.5 text-xs">
                      <div className="grid grid-cols-2 gap-2.5">
                        <div>
                          <label className="block text-orange-800 dark:text-orange-200 font-bold mb-1">
                            {pickLang(lang, {
                              ar: 'مبلغ الكريدي الباقي (MAD)',
                              fr: 'Crédit restant (MAD)',
                              amz: 'ⴰⴽⵔⵉⴷⵉ ⵉⵇⵇⵉⵎⵏ (MAD)',
                              en: 'Credit Remaining (MAD)',
                              es: 'Crédito pendiente (MAD)',
                              zh: '剩余赊账金额 (MAD)',
                              pt: 'Crédito restante (MAD)',
                              de: 'Offener Kreditbetrag (MAD)',
                              hi: 'शेष उधार राशि (MAD)',
                            })}
                          </label>
                          <input
                            type="number"
                            min={0}
                            value={computedRemaining > 0 ? String(computedRemaining) : ''}
                            onChange={(e) => {
                              const rem = Math.max(0, Number(e.target.value) || 0);
                              setCaissePromptExpected(String(paidNum + rem));
                            }}
                            placeholder="0"
                            className="w-full bg-white dark:bg-black border border-orange-300 dark:border-orange-500/50 rounded-lg px-2.5 py-1.5 font-mono font-black text-orange-700 dark:text-orange-300"
                          />
                        </div>
                        <div>
                          <label className="block text-zinc-700 dark:text-zinc-300 font-bold mb-1">
                            {pickLang(lang, {
                              ar: 'أو الإجمالي المتفق عليه (MAD)',
                              fr: 'Ou Total convenu (MAD)',
                              amz: 'ⵏⵖ ⴰⵎⵖⵔⵓⴷ (MAD)',
                              en: 'Or Agreed Total (MAD)',
                              es: 'O Total acordado (MAD)',
                              zh: '或约定总额 (MAD)',
                              pt: 'Ou Total combinado (MAD)',
                              de: 'Oder vereinbarter Gesamtbetrag (MAD)',
                              hi: 'या तय की गई कुल राशि (MAD)',
                            })}
                          </label>
                          <input
                            type="number"
                            min={0}
                            value={caissePromptExpected}
                            onChange={(e) => setCaissePromptExpected(e.target.value)}
                            className="w-full bg-white dark:bg-black border border-zinc-300 dark:border-zinc-700 rounded-lg px-2.5 py-1.5 font-mono text-zinc-900 dark:text-white"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        <div>
                          <label className="block text-zinc-700 dark:text-zinc-300 font-semibold mb-1">
                            {pickLang(lang, { ar: 'اسم الزبون', fr: 'Nom du client', amz: 'ⵉⵙⵎ ⵏ ⵓⵎⵣⴷⴰⵖ', en: 'Client Name', es: 'Nombre del cliente', zh: '客户姓名', pt: 'Nome do cliente', de: 'Kundenname', hi: 'ग्राहक का नाम' })}
                          </label>
                          <input
                            type="text"
                            value={caissePromptClientName}
                            onChange={(e) => setCaissePromptClientName(e.target.value)}
                            className="w-full bg-white dark:bg-black border border-zinc-300 dark:border-zinc-700 rounded-lg px-2.5 py-1.5 text-zinc-900 dark:text-white"
                          />
                        </div>
                        <div>
                          <label className="block text-zinc-700 dark:text-zinc-300 font-semibold mb-1">
                            {pickLang(lang, { ar: 'رقم الهاتف', fr: 'Téléphone', amz: 'ⵜⵉⵍⵉⴼⵓⵏ', en: 'Phone', es: 'Teléfono', zh: '电话号码', pt: 'Telefone', de: 'Telefon', hi: 'फ़ोन नंबर' })}
                          </label>
                          <input
                            type="text"
                            dir="ltr"
                            value={caissePromptClientPhone}
                            onChange={(e) => setCaissePromptClientPhone(e.target.value)}
                            className="w-full bg-white dark:bg-black border border-zinc-300 dark:border-zinc-700 rounded-lg px-2.5 py-1.5 font-mono text-zinc-900 dark:text-white"
                          />
                        </div>
                        <div>
                          <label className="block text-zinc-700 dark:text-zinc-300 font-semibold mb-1">
                            {pickLang(lang, { ar: 'تاريخ الأداء المتوقع', fr: 'Date de paiement prévue', amz: 'ⴰⵙⴰⴽⵓⴷ ⵏ ⵓⴼⵔⴰ', en: 'Expected Repayment Date', es: 'Fecha prevista de pago', zh: '预计还款日期', pt: 'Data prevista de pagamento', de: 'Geplantes Rückzahlungsdatum', hi: 'अपेक्षित भुगतान तिथि' })}
                          </label>
                          <input
                            type="date"
                            value={caissePromptRepayDate}
                            onChange={(e) => setCaissePromptRepayDate(e.target.value)}
                            className="w-full bg-white dark:bg-black border border-zinc-300 dark:border-zinc-700 rounded-lg px-2.5 py-1.5 font-mono text-zinc-900 dark:text-white"
                          />
                        </div>
                      </div>

                      <div className="pt-2 border-t border-orange-200 dark:border-orange-500/30 flex items-center justify-between text-xs font-black text-orange-900 dark:text-orange-200">
                        <span>{pickLang(lang, { ar: `الباقي كـ كريدي (برقم ${caissePromptClientPhone || caissePromptBooking.clientPhone}):`, fr: `Reste en crédit (${caissePromptClientPhone || caissePromptBooking.clientPhone}) :`, amz: `ⴰⴽⵔⵉⴷⵉ (${caissePromptClientPhone || caissePromptBooking.clientPhone}):`, en: `Remaining as Credit (${caissePromptClientPhone || caissePromptBooking.clientPhone}):`, es: `Resto como crédito (${caissePromptClientPhone || caissePromptBooking.clientPhone}):`, zh: `记为赊账（号码 ${caissePromptClientPhone || caissePromptBooking.clientPhone}）：`, pt: `Restante como fiado (${caissePromptClientPhone || caissePromptBooking.clientPhone}):`, de: `Rest als Kredit (${caissePromptClientPhone || caissePromptBooking.clientPhone}):`, hi: `उधार के रूप में शेष (${caissePromptClientPhone || caissePromptBooking.clientPhone}):` })}</span>
                        <span className="font-mono text-sm px-2.5 py-0.5 rounded-lg bg-orange-600 text-white">
                          {computedRemaining} MAD
                        </span>
                      </div>
                    </div>
                  )}
                </>
              );
            })()}

            <div className="flex gap-2 pt-1">
              <button
                type="submit"
                disabled={caissePromptBusy}
                className={`flex-1 min-h-[42px] px-4 py-2 rounded-xl text-white font-black text-xs flex items-center justify-center gap-1.5 cursor-pointer ${
                  caissePromptPaymentMethod === 'online_bank'
                    ? 'bg-sky-600 hover:bg-sky-500'
                    : 'bg-emerald-600 hover:bg-emerald-500'
                }`}
              >
                {caissePromptBusy ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                <span>
                  {caissePromptPaymentMethod === 'online_bank'
                    ? pickLang(lang, {
                        ar: 'تأكيد الدفع أونلاين (كونط حسن)',
                        fr: 'Confirmer Paiement En ligne (Hassan)',
                        amz: 'ⵙⵏⵜⵎ ⴰⴼⵔⴰ ⴰⵏⵜⵉⵔⵏⵉⵜ (ⵃⴰⵙⴰⵏ)',
                        en: 'Confirm Online Payment (Hassan Bank)',
                        es: 'Confirmar Pago En línea (Hassan)',
                        zh: '确认在线付款（Hassan 账户）',
                        pt: 'Confirmar Pagamento Online (Hassan)',
                        de: 'Online-Zahlung bestätigen (Hassan)',
                        hi: 'ऑनलाइन भुगतान की पुष्टि करें (हसन बैंक)',
                      })
                    : pickLang(lang, {
                        ar: 'تأكيد وإضافة للاكيس',
                        fr: 'Confirmer & Ajouter en Caisse',
                        amz: 'ⵙⵏⵜⵎ & ⵔⵏⵓ ⵉ ⵍⴰⴽⵉⵙ',
                        en: 'Confirm & Add to Caisse',
                        es: 'Confirmar y Añadir a Caja',
                        zh: '确认并记入收银',
                        pt: 'Confirmar e Adicionar ao Caixa',
                        de: 'Bestätigen & in Kasse eintragen',
                        hi: 'पुष्टि करें और कैश में जोड़ें',
                      })}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setCaissePromptBooking(null)}
                className="px-4 min-h-[42px] rounded-xl bg-zinc-100 hover:bg-zinc-200 dark:bg-zinc-800 dark:hover:bg-zinc-700 text-zinc-700 dark:text-zinc-300 text-xs font-bold cursor-pointer"
              >
                {pickLang(lang, {
                  ar: 'تخطي الآن',
                  fr: 'Passer',
                  amz: 'ⵣⵔⵉ',
                  en: 'Skip for now',
                  es: 'Omitir',
                  zh: '暂时跳过',
                  pt: 'Pular agora',
                  de: 'Vorerst überspringen',
                  hi: 'अभी छोड़ें',
                })}
              </button>
            </div>
          </form>
        </div>
        </ModalPortal>
      )}

      {/* Appointment Advance Deposit ("تسبيق") Modal */}
      {advancePromptBooking && (
        <ModalPortal>
          <div
            dir={isRtl ? 'rtl' : 'ltr'}
            className="fixed inset-0 z-[100] flex items-center justify-center p-4 sb-modal-backdrop"
          >
            <form
              onSubmit={handleConfirmAdvanceDeposit}
              className="bg-white dark:bg-[#141720] border-2 border-amber-400 dark:border-amber-500/50 rounded-2xl p-5 sm:p-6 max-w-md w-full space-y-4 shadow-2xl"
            >
              <div className="flex items-center justify-between border-b border-zinc-200 dark:border-zinc-800 pb-3">
                <div className="flex items-center gap-2 text-amber-700 dark:text-amber-300 font-black text-sm">
                  <Coins className="w-5 h-5" />
                  <span>
                    {pickLang(lang, {
                      ar: 'تسجيل تسبيق موعد في لاكيس',
                      fr: 'Enregistrer un acompte en Caisse',
                      amz: 'ⵣⵎⵎⴻⵎ ⵜⴰⵣⵡⴰⵔⴰ ⴳ ⵍⴰⴽⵉⵙ',
                      en: 'Record Appointment Deposit to Caisse',
                      es: 'Registrar anticipo en Caja',
                      zh: '记录预约定金至收银台',
                      pt: 'Registrar Sinal do Agendamento no Caixa',
                      de: 'Termin-Anzahlung in Kasse eintragen',
                      hi: 'कैश में अपॉइंटमेंट अग्रिम राशि दर्ज करें',
                    })}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    if (!advancePromptBusy) setAdvancePromptBooking(null);
                  }}
                  className="p-1.5 rounded-lg text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {(() => {
                const { totalMAD, advancePaidMAD, remainingDueMAD } =
                  getBookingPaymentBreakdown(advancePromptBooking);
                return (
                  <div className="p-3 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs space-y-1">
                    <div className="flex justify-between">
                      <span className="font-black text-zinc-900 dark:text-white">
                        {advancePromptBooking.clientName}
                      </span>
                      <span className="font-mono text-amber-700 dark:text-amber-300">
                        {advancePromptBooking.ticketNumber}
                      </span>
                    </div>
                    <div className="flex justify-between text-zinc-600 dark:text-zinc-400">
                      <span>
                        {formatDateDMY(advancePromptBooking.date)} ·{' '}
                        {advancePromptBooking.timeSlot === 'FLEXIBLE'
                          ? pickLang(lang, {
                              ar: 'مرن',
                              fr: 'Flexible',
                              amz: 'ⵉⴼⵙⵙⵓⵙ',
                              en: 'Flexible',
                              es: 'Flexible',
                              zh: '弹性',
                              pt: 'Flexível',
                              de: 'Flexibel',
                              hi: 'लचीला',
                            })
                          : formatTimeHM(advancePromptBooking.timeSlot)}
                      </span>
                      <span dir="ltr" className="font-mono">
                        {advancePromptBooking.clientPhone}
                      </span>
                    </div>
                    <div className="pt-1 border-t border-zinc-200 dark:border-zinc-800 flex justify-between font-bold text-zinc-800 dark:text-zinc-200">
                      <span>
                        {pickLang(lang, {
                          ar: 'ثمن الموعد الإجمالي:',
                          fr: 'Total du rendez-vous :',
                          amz: 'ⴰⵎⵖⵔⵓⴷ ⵏ ⵓⵙⵉⵀⴰⵔ:',
                          en: 'Total Appointment Amount:',
                          es: 'Total de la cita:',
                          zh: '预约总金额：',
                          pt: 'Valor total do agendamento:',
                          de: 'Gesamtbetrag des Termins:',
                          hi: 'अपॉइंटमेंट की कुल राशि:',
                        })}
                      </span>
                      <span className="font-mono text-amber-700 dark:text-amber-300">
                        {totalMAD} MAD
                      </span>
                    </div>
                    {advancePaidMAD > 0 && (
                      <div className="flex justify-between font-bold text-emerald-700 dark:text-emerald-300">
                        <span>
                          {pickLang(lang, {
                            ar: 'تسبيق مدفوع سابقاً:',
                            fr: 'Acompte déjà payé :',
                            amz: 'ⵜⴰⵣⵡⴰⵔⴰ ⵉⵜⵜⵓⴼⵔⴰⵏ:',
                            en: 'Previously Paid Deposit:',
                            es: 'Anticipo pagado antes:',
                            zh: '此前已付定金：',
                            pt: 'Sinal pago anteriormente:',
                            de: 'Bisher geleistete Anzahlung:',
                            hi: 'पूर्व भुगतान किया गया अग्रिम:',
                          })}
                        </span>
                        <span className="font-mono">-{advancePaidMAD} MAD</span>
                      </div>
                    )}
                    {totalMAD > 0 && (
                      <div className="flex justify-between font-black text-zinc-900 dark:text-white">
                        <span>
                          {pickLang(lang, {
                            ar: 'الباقي قبل هذا التسبيق:',
                            fr: 'Reste avant cet acompte :',
                            amz: 'ⴰⵢⵏⵏⴰ ⵉⵇⵇⵉⵎⵏ:',
                            en: 'Remaining Before This Deposit:',
                            es: 'Restante antes de este anticipo:',
                            zh: '本次定金前余款：',
                            pt: 'Restante antes deste sinal:',
                            de: 'Restbetrag vor dieser Anzahlung:',
                            hi: 'इस अग्रिम से पहले शेष:',
                          })}
                        </span>
                        <span className="font-mono">{remainingDueMAD} MAD</span>
                      </div>
                    )}
                  </div>
                );
              })()}

              <div className="space-y-3 text-xs">
                <div>
                  <label className="block font-black text-zinc-700 dark:text-zinc-300 mb-1">
                    {pickLang(lang, {
                      ar: 'مبلغ التسبيق (MAD) *',
                      fr: "Montant de l'acompte (MAD) *",
                      amz: 'ⴰⵜⵉⴳ ⵏ ⵜⵣⵡⴰⵔⴰ (MAD) *',
                      en: 'Deposit Amount (MAD) *',
                      es: 'Monto del anticipo (MAD) *',
                      zh: '定金金额 (MAD) *',
                      pt: 'Valor do sinal (MAD) *',
                      de: 'Anzahlungsbetrag (MAD) *',
                      hi: 'अग्रिम राशि (MAD) *',
                    })}
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={50000}
                    autoFocus
                    required
                    value={advancePromptAmount}
                    onChange={(e) => setAdvancePromptAmount(e.target.value)}
                    placeholder={pickLang(lang, {
                      ar: 'مثال: 50',
                      fr: 'Ex : 50',
                      amz: 'ⴰⵎⴷⵢⴰ: 50',
                      en: 'e.g. 50',
                      es: 'Ej: 50',
                      zh: '例如：50',
                      pt: 'Ex: 50',
                      de: 'z. B. 50',
                      hi: 'उदाहरण: 50',
                    })}
                    className="w-full bg-zinc-50 dark:bg-black border border-zinc-300 dark:border-zinc-700 focus:border-amber-500 rounded-xl px-3 py-2 text-sm font-mono font-bold text-zinc-900 dark:text-white outline-none"
                  />
                </div>

                <div>
                  <label className="block font-bold text-zinc-700 dark:text-zinc-300 mb-1">
                    {pickLang(lang, {
                      ar: 'الحساب المستلم في لاكيس',
                      fr: 'Compte bénéficiaire en Caisse',
                      amz: 'ⴰⵎⵉⴹⴰⵏ ⴳ ⵍⴰⴽⵉⵙ',
                      en: 'Receiving Caisse Account',
                      es: 'Cuenta receptora en Caja',
                      zh: '收银台接收账户',
                      pt: 'Conta recebedora no Caixa',
                      de: 'Empfängerkonto in der Kasse',
                      hi: 'कैश में प्राप्तकर्ता खाता',
                    })}
                  </label>
                  <select
                    value={advancePromptBarberId}
                    onChange={(e) => setAdvancePromptBarberId(e.target.value)}
                    disabled={session?.role === 'barber'}
                    className="w-full bg-zinc-50 dark:bg-black border border-zinc-300 dark:border-zinc-700 rounded-xl px-3 py-2 font-bold text-zinc-900 dark:text-white disabled:opacity-70"
                  >
                    {barberRoster.map((b) => (
                      <option key={b.id} value={b.id}>
                        {getCaisseBarberMeta(b.id, barberRoster, lang).arName}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-zinc-700 dark:text-zinc-300 mb-1">
                    {pickLang(lang, {
                      ar: 'بيان التسبيق (يظهر في سجل لاكيس)',
                      fr: "Libellé de l'acompte (journal Caisse)",
                      amz: 'ⴰⵏⵎⴰⵍⴰ ⵏ ⵜⵣⵡⴰⵔⴰ (ⵍⴰⴽⵉⵙ)',
                      en: 'Deposit Note (shown in Caisse log)',
                      es: 'Detalle del anticipo (registro de Caja)',
                      zh: '定金说明（显示于收银台记录）',
                      pt: 'Descrição do sinal (registro do Caixa)',
                      de: 'Anzahlungsnotiz (im Kassenbuch sichtbar)',
                      hi: 'अग्रिम विवरण (कैश लॉग में दिखेगा)',
                    })}
                  </label>
                  <input
                    type="text"
                    value={advancePromptNote}
                    onChange={(e) => setAdvancePromptNote(e.target.value)}
                    className="w-full bg-zinc-50 dark:bg-black border border-zinc-300 dark:border-zinc-700 rounded-xl px-3 py-2 text-zinc-900 dark:text-white"
                  />
                </div>

                <PaymentMethodToggle
                  value={advancePromptPaymentMethod}
                  onChange={setAdvancePromptPaymentMethod}
                />
              </div>

              <div className="flex gap-2 pt-1">
                <button
                  type="submit"
                  disabled={advancePromptBusy}
                  className={`flex-1 min-h-[42px] px-4 py-2 rounded-xl text-white font-black text-xs flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 ${
                    advancePromptPaymentMethod === 'online_bank'
                      ? 'bg-sky-600 hover:bg-sky-500'
                      : 'bg-amber-600 hover:bg-amber-500'
                  }`}
                >
                  {advancePromptBusy ? (
                    <RefreshCw className="w-4 h-4 animate-spin" />
                  ) : (
                    <Save className="w-4 h-4" />
                  )}
                  <span>
                    {advancePromptPaymentMethod === 'online_bank'
                      ? pickLang(lang, {
                          ar: 'تأكيد التسبيق أونلاين (كونط حسن)',
                          fr: 'Confirmer acompte en ligne (Hassan)',
                          amz: 'ⵙⵏⵜⵎ ⵜⴰⵣⵡⴰⵔⴰ ⴰⵏⵜⵉⵔⵏⵉⵜ (ⵃⴰⵙⴰⵏ)',
                          en: 'Confirm Online Deposit (Hassan Bank)',
                          es: 'Confirmar anticipo en línea (Hassan)',
                          zh: '确认在线定金（Hassan 账户）',
                          pt: 'Confirmar sinal online (Hassan)',
                          de: 'Online-Anzahlung bestätigen (Hassan)',
                          hi: 'ऑनलाइन अग्रिम की पुष्टि करें (हसन बैंक)',
                        })
                      : pickLang(lang, {
                          ar: 'تأكيد وتسجيل التسبيق',
                          fr: "Confirmer et enregistrer l'acompte",
                          amz: 'ⵙⵏⵜⵎ & ⵣⵎⵎⴻⵎ ⵜⴰⵣⵡⴰⵔⴰ',
                          en: 'Confirm & Record Deposit',
                          es: 'Confirmar y registrar anticipo',
                          zh: '确认并记录定金',
                          pt: 'Confirmar e registrar sinal',
                          de: 'Anzahlung bestätigen & erfassen',
                          hi: 'अग्रिम की पुष्टि करें और दर्ज करें',
                        })}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (!advancePromptBusy) setAdvancePromptBooking(null);
                  }}
                  className="px-4 min-h-[42px] rounded-xl bg-zinc-100 hover:bg-zinc-200 dark:bg-zinc-800 dark:hover:bg-zinc-700 text-zinc-700 dark:text-zinc-300 text-xs font-bold cursor-pointer"
                >
                  {pickLang(lang, {
                    ar: 'إلغاء',
                    fr: 'Annuler',
                    amz: 'ⵙⵔ',
                    en: 'Cancel',
                    es: 'Cancelar',
                    zh: '取消',
                    pt: 'Cancelar',
                    de: 'Abbrechen',
                    hi: 'रद्द करें',
                  })}
                </button>
              </div>
            </form>
          </div>
        </ModalPortal>
      )}

      {/* Staff (Master Admin, Barber & Caisse) Direct Walk-In Booking Modal (Unrestricted) */}
      {isWalkInModalOpen &&
        (session?.role === 'master' || session?.role === 'barber' || session?.role === 'caisse') && (
        <ModalPortal>
          <div
            dir={isRtl ? 'rtl' : 'ltr'}
            className="fixed inset-0 z-[100] sb-modal-backdrop flex items-center justify-center p-3 sm:p-5"
            onClick={() => setIsWalkInModalOpen(false)}
          >
            <div
              className="w-full max-w-3xl max-h-[92vh] rounded-3xl bg-white dark:bg-[#141720] border border-stone-200 dark:border-zinc-800 shadow-2xl flex flex-col overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
            <div className="px-4 sm:px-5 py-3 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-2 bg-stone-50 dark:bg-zinc-900">
              <div className="flex items-center gap-2 min-w-0">
                <span className="w-8 h-8 rounded-xl bg-emerald-600 text-white flex items-center justify-center flex-shrink-0">
                  <UserPlus className="w-4 h-4" />
                </span>
                <div className="min-w-0">
                  <h3 className="text-sm font-black text-zinc-900 dark:text-white truncate">
                    {pickLang(lang, {
                      ar: 'حجز مباشر بالصالون — صلاحية مفتوحة (بدون قيود)',
                      fr: 'Réservation directe salon — Accès libre (sans limite)',
                      amz: 'ⴰⵙⵉⵀⴰⵔ ⵓⵙⵔⵉⴷ — ⵡⴰⵔ ⵜⵉⵍⵉⵙⵜ',
                      en: 'Staff Direct Walk-In Booking (Unrestricted)',
                      es: 'Reserva directa salón — Sin límite',
                      zh: '门店直接开单预约（无限制）',
                      pt: 'Agendamento Direto no Salão (Sem limites)',
                      de: 'Direkte Walk-In-Buchung (Unbeschränkt)',
                      hi: 'स्टाफ डायरेक्ट वॉक-इन बुकिंग (असीमित)',
                    })}
                  </h3>
                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                    {pickLang(lang, {
                      ar: 'حجز حر في أي تاريخ وساعة وبدون إلزامية الهاتف أو قيود الحجز المسبق.',
                      fr: 'Réservez librement à toute date/heure, téléphone optionnel et sans plafond.',
                      amz: 'ⵣⵎⵎⴻⵎ ⴳ ⴽⵓ ⴰⵙⴰⴽⵓⴷ ⴷ ⴽⵓ ⵜⵉⵣⵉ ⴱⵍⴰ ⵓⵟⵟⵓⵏ ⵏⵉⵖ ⵜⵉⵍⵉⵙⵜ.',
                      en: 'Book freely on any date & time with optional phone and zero anti-spam limits.',
                      es: 'Reserva libremente en cualquier fecha/hora, con teléfono opcional y sin límites.',
                      zh: '可自由预约任意日期和时间，电话选填且无频率限制。',
                      pt: 'Agende livremente em qualquer data e hora, com telefone opcional e sem limites.',
                      de: 'Frei an jedem Datum und jeder Uhrzeit buchen, Telefon optional und ohne Limits.',
                      hi: 'किसी भी तारीख़ और समय पर स्वतंत्र रूप से बुक करें, फ़ोन वैकल्पिक और कोई सीमा नहीं।',
                    })}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsWalkInModalOpen(false)}
                className="min-h-[38px] min-w-[38px] p-2 rounded-xl text-zinc-500 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-200/70 dark:hover:bg-zinc-800 cursor-pointer flex items-center justify-center"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-3 sm:px-5 bg-white dark:bg-zinc-950">
              <BookingSection
                isEmbeddedModal
                allowAdminBypass
                pricingResult={walkInPricingResult}
                selectedBarberId={walkInBarberId}
                onSelectBarberId={setWalkInBarberId}
                selectedServiceIds={walkInServiceIds}
                onToggleServiceId={(id) =>
                  setWalkInServiceIds((prev) =>
                    prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
                  )
                }
                onSetServiceIds={setWalkInServiceIds}
                onRequestClose={() => setIsWalkInModalOpen(false)}
                onBookingConfirmed={(created) => {
                  showToast(
                    pickLang(lang, {
                      ar: `تم إضافة حجز مباشر لـ ${created.clientName} (${formatTimeHM(created.timeSlot)}) ✓`,
                      fr: `Réservation directe ajoutée pour ${created.clientName} ✓`,
                      amz: `ⴰⵙⵉⵀⴰⵔ ⵓⵙⵔⵉⴷ ⵉⵜⵜⵓⵔⵏⴰ ⵉ ${created.clientName} ✓`,
                      en: `Direct walk-in booking created for ${created.clientName} ✓`,
                      es: `Reserva directa creada para ${created.clientName} ✓`,
                      zh: `已为 ${created.clientName} 创建直接到店预约 ✓`,
                      pt: `Agendamento direto criado para ${created.clientName} ✓`,
                      de: `Direktbuchung für ${created.clientName} erstellt ✓`,
                      hi: `${created.clientName} के लिए डायरेक्ट वॉक-इन बुकिंग बन गई ✓`,
                    }),
                    'success'
                  );
                }}
              />
            </div>
          </div>
          </div>
        </ModalPortal>
      )}

      {/* Centered Interactive Booking KPI / Queue Details Modal (Mobile & Desktop) */}
      {bookingKpiModal && (() => {
        const modalConfig: Record<
          BookingKpiModalKind,
          { title: string; subtitle: string; items: AppointmentBooking[]; badgeClass: string }
        > = {
          today_all: {
            title: pickLang(lang, {
              ar: 'تذاكر اليوم',
              fr: 'Tickets du jour',
              amz: 'ⵉⵏⵜⵜⵉⴽⵉⵜⵏ ⵏ ⵡⴰⵙⵙⴰ',
              en: "Today's Tickets",
              es: 'Tickets de hoy',
              zh: '今日预约券',
              pt: 'Tickets de hoje',
              de: 'Heutige Tickets',
              hi: 'आज के टिकट',
            }),
            subtitle: `${formatDateDMY(todayStr)}`,
            items: [...todayTickets].sort(
              (a, b) => parseBookingStartMinutes(a.timeSlot) - parseBookingStartMinutes(b.timeSlot)
            ),
            badgeClass: 'bg-zinc-100 text-zinc-800 dark:bg-zinc-800 dark:text-zinc-200',
          },
          pending: {
            title: pickLang(lang, {
              ar: 'حجوزات اليوم قيد المراجعة (معلق)',
              fr: 'En attente aujourd’hui',
              amz: 'ⴳ ⵓⵔⴰⵊⵓ ⴰⵙⵙⴰ',
              en: "Today's Pending Bookings",
              es: 'Pendientes de hoy',
              zh: '今日待处理预约',
              pt: 'Pendentes de hoje',
              de: 'Heutige ausstehende Buchungen',
              hi: 'आज की लंबित बुकिंग',
            }),
            subtitle: `${formatDateDMY(todayStr)}`,
            items: todayTickets
              .filter((b) => ['pending', 'flexible_pending', 'pending_quote'].includes(b.status))
              .sort(
                (a, b) => parseBookingStartMinutes(a.timeSlot) - parseBookingStartMinutes(b.timeSlot)
              ),
            badgeClass: 'bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300',
          },
          confirmed: {
            title: pickLang(lang, {
              ar: 'المواعيد المؤكدة اليوم',
              fr: 'Rendez-vous confirmés aujourd’hui',
              amz: 'ⵉⵙⵉⵀⴰⵔⵏ ⵉⵜⵜⵓⵙⵏⵜⵎⵏ ⴰⵙⵙⴰ',
              en: "Today's Confirmed Appointments",
              es: 'Confirmados de hoy',
              zh: '今日已确认预约',
              pt: 'Confirmados de hoje',
              de: 'Heutige bestätigte Termine',
              hi: 'आज के पुष्ट अपॉइंटमेंट',
            }),
            subtitle: `${formatDateDMY(todayStr)}`,
            items: todayTickets
              .filter((b) => b.status === 'confirmed')
              .sort(
                (a, b) => parseBookingStartMinutes(a.timeSlot) - parseBookingStartMinutes(b.timeSlot)
              ),
            badgeClass: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300',
          },
          rejected: {
            title: pickLang(lang, {
              ar: 'المرفوضة اليوم',
              fr: 'Refusés aujourd’hui',
              amz: 'ⵉⵜⵜⵓⵙⵔⵏ ⴰⵙⵙⴰ',
              en: "Today's Rejected",
              es: 'Rechazados de hoy',
              zh: '今日已拒绝预约',
              pt: 'Recusados de hoje',
              de: 'Heute abgelehnte',
              hi: 'आज की अस्वीकृत',
            }),
            subtitle: `${formatDateDMY(todayStr)}`,
            items: todayTickets
              .filter((b) => b.status === 'rejected')
              .sort(
                (a, b) => parseBookingStartMinutes(a.timeSlot) - parseBookingStartMinutes(b.timeSlot)
              ),
            badgeClass: 'bg-rose-100 text-rose-800 dark:bg-red-500/20 dark:text-red-300',
          },
          queue_active: {
            title: pickLang(lang, { ar: 'باقي اليوم (الزبناء القادمون)', fr: 'Reste du jour (à venir)', amz: 'ⵎⴰⵢⴷ ⵉⵇⵇⵉⵎⵏ ⴰⵙⵙⴰ', en: 'Remaining Today (Upcoming)', es: 'Resto de hoy (próximos)', zh: '今日剩余预约', pt: 'Restante hoje (próximos)', de: 'Heute verbleibend', hi: 'आज शेष (आगामी)' }),
            subtitle: pickLang(lang, { ar: `مواعيد نشطة لليوم (${formatDateDMY(todayStr)})`, fr: `Rendez-vous actifs du jour (${formatDateDMY(todayStr)})`, amz: `ⵉⵙⵉⵀⴰⵔⵏ ⵏ ⵡⴰⵙⵙⴰ (${formatDateDMY(todayStr)})`, en: `Active appointments today (${formatDateDMY(todayStr)})`, es: `Citas activas de hoy (${formatDateDMY(todayStr)})`, zh: `今日有效预约 (${formatDateDMY(todayStr)})`, pt: `Agendamentos ativos hoje (${formatDateDMY(todayStr)})`, de: `Aktive Termine heute (${formatDateDMY(todayStr)})`, hi: `आज के सक्रिय अपॉइंटमेंट (${formatDateDMY(todayStr)})` }),
            items: todayActiveQueue,
            badgeClass: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300',
          },
          queue_future: {
            title: pickLang(lang, { ar: 'الأيام القادمة / الأسبوع المقبل', fr: 'Jours à venir / Semaine prochaine', amz: 'ⵓⵙⵙⴰⵏ ⴷ ⵉⴷⴷⴰⵏ', en: 'Upcoming Days / Next Week', es: 'Próximos días / Semana', zh: '未来几天 / 下周', pt: 'Próximos dias / Próxima semana', de: 'Kommende Tage / Nächste Woche', hi: 'आगामी दिन / अगला सप्ताह' }),
            subtitle: pickLang(lang, { ar: `المواعيد المبرمجة بعد ${formatDateDMY(todayStr)}`, fr: `Rendez-vous programmés après ${formatDateDMY(todayStr)}`, amz: `ⵉⵙⵉⵀⴰⵔⵏ ⴷⴼⴼⵉⵔ ${formatDateDMY(todayStr)}`, en: `Scheduled after ${formatDateDMY(todayStr)}`, es: `Programadas después de ${formatDateDMY(todayStr)}`, zh: `${formatDateDMY(todayStr)} 之后的预约`, pt: `Agendados após ${formatDateDMY(todayStr)}`, de: `Geplant nach ${formatDateDMY(todayStr)}`, hi: `${formatDateDMY(todayStr)} के बाद निर्धारित` }),
            items: futureUpcomingQueue,
            badgeClass: 'bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300',
          },
          queue_done: {
            title: pickLang(lang, { ar: 'مواعيد مرت أو منتهية', fr: 'Passés ou terminés', amz: 'ⵉⵣⵔⵉⵏ ⵏⵖ ⵉⵙⵎⴷⵏ', en: 'Past or Completed', es: 'Pasados o finalizados', zh: '已过或已完成', pt: 'Passados ou concluídos', de: 'Vergangen oder erledigt', hi: 'बीते या पूर्ण' }),
            subtitle: pickLang(lang, { ar: 'الحجوزات المكتملة، الملغاة، أو التي انتهى وقتها', fr: 'Rendez-vous terminés, annulés ou passés', amz: 'ⵉⵙⵉⵀⴰⵔⵏ ⵉⵙⵎⴷⵏ ⵏⵖ ⵉⵜⵜⵓⵙⵔⵏ', en: 'Completed, cancelled, or elapsed bookings', es: 'Citas completadas, canceladas o pasadas', zh: '已完成、已取消或已过时的预约', pt: 'Agendamentos concluídos, cancelados ou expirados', de: 'Abgeschlossene, stornierte oder abgelaufene Termine', hi: 'पूर्ण, रद्द या बीत चुके अपॉइंटमेंट' }),
            items: todayPastOrDoneQueue,
            badgeClass: 'bg-zinc-200 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300',
          },
        };

        const activeCfg = modalConfig[bookingKpiModal];

        return (
          <ModalPortal>
            <div
              dir={isRtl ? 'rtl' : 'ltr'}
              className="fixed inset-0 z-[100] flex items-center justify-center p-3 sm:p-5 sb-modal-backdrop"
              onClick={() => setBookingKpiModal(null)}
            >
              <div
                className="w-full max-w-3xl rounded-2xl bg-white dark:bg-[#141720] border border-stone-200 dark:border-zinc-800 shadow-2xl overflow-hidden flex flex-col max-h-[85vh]"
                onClick={(e) => e.stopPropagation()}
              >
              <div className="p-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-3 bg-zinc-50 dark:bg-zinc-900/90">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="text-sm sm:text-base font-black text-zinc-900 dark:text-white truncate">
                      {activeCfg.title}
                    </h3>
                    <span className={`px-2 py-0.5 rounded-lg text-[11px] font-black font-mono ${activeCfg.badgeClass}`}>
                      {activeCfg.items.length}
                    </span>
                  </div>
                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5 truncate">
                    {activeCfg.subtitle}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setBookingKpiModal(null)}
                  className="min-h-[36px] min-w-[36px] p-1.5 rounded-xl text-zinc-500 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-200/70 dark:hover:bg-zinc-800 cursor-pointer flex items-center justify-center shrink-0"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="px-3 sm:px-4 pt-3 pb-1 border-b border-zinc-100 dark:border-zinc-800/80">
                <ClearableSearchInput
                  value={bookingKpiSearch}
                  onChange={setBookingKpiSearch}
                  placeholder={pickLang(lang, {
                    ar: 'بحث سريع بالاسم أو الهاتف أو رقم التذكرة...',
                    fr: 'Recherche rapide par nom, tél ou ticket...',
                    amz: 'ⴰⵔⵣⵣⵓ ⴰⵔⵓⵔⴰⴷ ⵙ ⵢⵉⵙⵎ ⵏⵖ ⵓⵟⵟⵓⵏ...',
                    en: 'Quick search by name, phone or ticket...',
                    es: 'Búsqueda rápida por nombre, teléfono o ticket...',
                    zh: '按姓名、电话或预约码快速搜索...',
                    pt: 'Busca rápida por nome, telefone ou ticket...',
                    de: 'Schnellsuche nach Name, Telefon oder Ticket...',
                    hi: 'नाम, फ़ोन या टिकट से त्वरित खोज...',
                  })}
                  className="w-full"
                />
              </div>

              <div className="p-3 sm:p-4 overflow-y-auto space-y-2.5 flex-1">
                {(() => {
                  const filteredKpiItems = !bookingKpiSearch.trim()
                    ? activeCfg.items
                    : activeCfg.items.filter((b) =>
                        matchesUniversalBookingQuery(b, bookingKpiSearch)
                      );
                  return filteredKpiItems.length === 0 ? (
                  <div className="py-10 text-center space-y-2">
                    <CalendarDays className="w-8 h-8 text-zinc-300 dark:text-zinc-700 mx-auto" />
                    <p className="text-xs font-semibold text-zinc-500 dark:text-zinc-400">
                      {bookingKpiSearch.trim()
                        ? pickLang(lang, {
                            ar: `لا توجد مواعيد مطابقة للبحث "${bookingKpiSearch.trim()}".`,
                            fr: `Aucun rendez-vous correspondant à "${bookingKpiSearch.trim()}".`,
                            amz: `ⵓⵔ ⵍⵍⵉⵏ ⵉⵙⵉⵀⴰⵔⵏ ⵉⵎⵙⴰⵙⴰⵏ.`,
                            en: `No appointments matching "${bookingKpiSearch.trim()}".`,
                            es: `No hay citas que coincidan con "${bookingKpiSearch.trim()}".`,
                            zh: `没有匹配“${bookingKpiSearch.trim()}”的预约。`,
                            pt: `Nenhum agendamento correspondente a "${bookingKpiSearch.trim()}".`,
                            de: `Keine Termine passend zu "${bookingKpiSearch.trim()}".`,
                            hi: `"${bookingKpiSearch.trim()}" से मेल खाने वाला कोई अपॉइंटमेंट नहीं।`,
                          })
                        : pickLang(lang, { ar: 'لا توجد مواعيد في هذه القائمة حالياً.', fr: 'Aucun rendez-vous dans cette liste.', amz: 'ⵓⵔ ⵍⵍⵉⵏ ⵉⵙⵉⵀⴰⵔⵏ ⴳ ⵜⵍⴳⴰⵎⵜ ⴰⴷ.', en: 'No appointments in this list currently.', es: 'No hay citas en esta lista actualmente.', zh: '此列表当前没有预约。', pt: 'Nenhum agendamento nesta lista no momento.', de: 'Derzeit keine Termine in dieser Liste.', hi: 'वर्तमान में इस सूची में कोई अपॉइंटमेंट नहीं है।' })}
                    </p>
                    {bookingKpiSearch.trim() && (
                      <button
                        type="button"
                        onClick={() => setBookingKpiSearch('')}
                        className="px-3 py-1 rounded-lg bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-200 font-bold text-[11px] cursor-pointer"
                      >
                        {pickLang(lang, { ar: 'عرض الكل', fr: 'Tout afficher', amz: 'ⵙⴽⵏ ⴰⴽⴽⵯ', en: 'Show All', es: 'Ver todo', zh: '显示全部', pt: 'Mostrar tudo', de: 'Alle anzeigen', hi: 'सभी दिखाएं' })}
                      </button>
                    )}
                  </div>
                ) : (
                  filteredKpiItems.map((booking) => {
                    const tone = getBarberIdentityTokens(booking.barberId, booking.barberName);
                    const hasPhone = normalizeMoroccanPhoneDigits(booking.clientPhone).length >= 6;
                    const phoneWa = hasPhone ? formatMoroccanWhatsAppNumber(booking.clientPhone) : '';
                    const servicesText =
                      (booking.cartItemsSummary || []).map((i) => i.name).filter(Boolean).join(' + ') ||
                      (booking.services || [])
                        .map((s) => s.name?.[lang] || s.name?.ar || s.name?.fr)
                        .filter(Boolean)
                        .join(' + ') ||
                      'حلاقة';

                    return (
                      <div
                        key={booking.id}
                        className={`p-3 rounded-xl bg-zinc-50 dark:bg-zinc-900/70 border border-zinc-200 dark:border-zinc-800 space-y-2 ${tone.borderLeftClass}`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="min-w-0 space-y-0.5">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="font-black text-xs sm:text-sm text-zinc-900 dark:text-white">
                                {booking.clientName}
                              </span>
                              <span className="text-[11px] font-mono text-zinc-500 dark:text-zinc-400">
                                {booking.ticketNumber}
                              </span>
                              <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold border ${tone.badgeClass}`}>
                                {booking.barberName.split(' ')[0]}
                              </span>
                            </div>
                            <p className="text-[11px] text-zinc-600 dark:text-zinc-300">
                              <span className="font-mono font-bold">
                                {formatDateDMY(booking.date)} · {booking.timeSlot === 'FLEXIBLE' ? pickLang(lang, { ar: 'مرن', fr: 'Flexible', amz: 'ⵉⴼⵙⵙⵓⵙ', en: 'Flexible', es: 'Flexible', zh: '灵活时间', pt: 'Flexível', de: 'Flexibel', hi: 'लचीला' }) : formatTimeHM(booking.timeSlot)}
                              </span>
                              {' · '}
                              <span>{servicesText}</span>
                              {(booking.finalTotalMAD ?? 0) > 0 && (
                                <span className="font-mono font-bold text-amber-700 dark:text-amber-400">
                                  {' · '}
                                  {booking.finalTotalMAD} MAD
                                </span>
                              )}
                            </p>
                          </div>

                          <span
                            className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${
                              booking.status === 'completed'
                                ? 'bg-teal-50 text-teal-800 dark:bg-teal-500/20 dark:text-teal-300'
                                : booking.status === 'confirmed'
                                ? 'bg-emerald-50 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300'
                                : booking.status === 'flexible_pending'
                                ? 'bg-purple-50 text-purple-800 dark:bg-purple-500/20 dark:text-purple-300'
                                : ['rejected', 'cancelled', 'no_show'].includes(booking.status)
                                ? 'bg-rose-50 text-rose-800 dark:bg-rose-500/20 dark:text-rose-300'
                                : 'bg-amber-50 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300'
                            }`}
                          >
                            {booking.status === 'completed'
                              ? pickLang(lang, { ar: 'حضر ✓', fr: 'Présent ✓', amz: 'ⵉⵍⵍⴰ ✓', en: 'Attended ✓', es: 'Asistió ✓', zh: '已到店 ✓', pt: 'Presente ✓', de: 'Erschienen ✓', hi: 'उपस्थित ✓' })
                              : booking.status === 'confirmed'
                              ? pickLang(lang, { ar: 'مقبول', fr: 'Confirmé', amz: 'ⵉⵜⵜⵓⵙⵏⵜⵎ', en: 'Confirmed', es: 'Confirmado', zh: '已确认', pt: 'Confirmado', de: 'Bestätigt', hi: 'पुष्ट' })
                              : booking.status === 'flexible_pending'
                              ? pickLang(lang, { ar: 'وقت مرن', fr: 'Flexible', amz: 'ⴰⴽⵓⴷ ⵉⴼⵙⵙⵓⵙⵏ', en: 'Flexible', es: 'Flexible', zh: '灵活时间', pt: 'Flexível', de: 'Flexibel', hi: 'लचीला' })
                              : booking.status === 'no_show'
                              ? pickLang(lang, { ar: 'تغيب', fr: 'Absent', amz: 'ⵉⵏⵖⵓⴱⴰ', en: 'No-Show', es: 'Ausente', zh: '爽约', pt: 'Faltou', de: 'Nicht erschienen', hi: 'अनुपस्थित' })
                              : booking.status === 'cancelled'
                              ? pickLang(lang, { ar: 'ملغى', fr: 'Annulé', amz: 'ⵉⵜⵜⵓⵙⵔ', en: 'Cancelled', es: 'Cancelado', zh: '已取消', pt: 'Cancelado', de: 'Storniert', hi: 'रद्द' })
                              : booking.status === 'rejected'
                              ? pickLang(lang, { ar: 'مرفوض', fr: 'Refusé', amz: 'ⵉⵜⵜⵓⴳⵉ', en: 'Rejected', es: 'Rechazado', zh: '已拒绝', pt: 'Recusado', de: 'Abgelehnt', hi: 'अस्वीकृत' })
                              : pickLang(lang, { ar: 'معلق', fr: 'En attente', amz: 'ⴳ ⵓⵔⴰⵊⵓ', en: 'Pending', es: 'Pendiente', zh: '待处理', pt: 'Pendente', de: 'Ausstehend', hi: 'लंबित' })}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-zinc-200/70 dark:border-zinc-800">
                          <span className="text-[11px] font-mono text-zinc-500 dark:text-zinc-400" dir="ltr">
                            {hasPhone
                              ? booking.clientPhone
                              : pickLang(lang, {
                                  ar: 'بدون رقم هاتف',
                                  fr: 'Sans numéro',
                                  amz: 'ⴱⵍⴰ ⵓⵟⵟⵓⵏ',
                                  en: 'No phone',
                                  es: 'Sin teléfono',
                                  zh: '无电话号码',
                                  pt: 'Sem telefone',
                                  de: 'Keine Nummer',
                                  hi: 'फ़ोन नहीं है',
                                })}
                          </span>
                          <div className="flex flex-wrap items-center gap-1.5">
                            {hasPhone && (
                              <a
                                href={`https://wa.me/${phoneWa}?text=${encodeURIComponent(
                                  buildClientTicketWhatsAppMessage(booking)
                                )}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-[11px] inline-flex items-center gap-1"
                              >
                                <MessageCircle className="w-3 h-3" />
                                <span>{pickLang(lang, { ar: 'واتساب', fr: 'WhatsApp', amz: 'WhatsApp', en: 'WhatsApp', es: 'WhatsApp', zh: 'WhatsApp', pt: 'WhatsApp', de: 'WhatsApp', hi: 'WhatsApp' })}</span>
                              </a>
                            )}

                            {['pending', 'pending_quote'].includes(booking.status) &&
                              session?.role !== 'caisse' && (
                                <button
                                  type="button"
                                  onClick={() => handleConfirm(booking.id)}
                                  className="px-2.5 py-1 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-bold text-[11px] inline-flex items-center gap-1 cursor-pointer"
                                >
                                  <CheckCircle2 className="w-3 h-3" />
                                  <span>{pickLang(lang, { ar: 'تأكيد', fr: 'Confirmer', amz: 'ⵙⵏⵜⵎ', en: 'Confirm', es: 'Confirmar', zh: '确认', pt: 'Confirmar', de: 'Bestätigen', hi: 'पुष्टि' })}</span>
                                </button>
                              )}

                            {booking.status !== 'completed' &&
                              booking.status !== 'cancelled' &&
                              booking.status !== 'rejected' && (
                                <button
                                  type="button"
                                  disabled={quickActionBusyId === booking.id}
                                  onClick={() => handleMarkCompleted(booking)}
                                  className="px-2.5 py-1 rounded-lg bg-teal-600 hover:bg-teal-500 text-white font-black text-[11px] inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                                >
                                  <Check className="w-3 h-3" />
                                  <span>{pickLang(lang, { ar: 'حضر', fr: 'Présent', amz: 'ⵉⵍⵍⴰ', en: 'Attended', es: 'Asistió', zh: '已到', pt: 'Veio', de: 'Da', hi: 'उपस्थित' })}</span>
                                </button>
                              )}

                            {!booking.caisseLoggedAt &&
                              !['cancelled', 'rejected'].includes(booking.status) && (() => {
                              const { advancePaidMAD: kpiAdv, remainingDueMAD: kpiRem } =
                                getBookingPaymentBreakdown(booking);
                              return (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setBookingKpiModal(null);
                                      openAdvancePromptForBooking(booking);
                                    }}
                                    className="px-2.5 py-1 rounded-lg bg-amber-600 hover:bg-amber-500 text-white font-bold text-[11px] inline-flex items-center gap-1 cursor-pointer"
                                  >
                                    <Coins className="w-3 h-3" />
                                    <span>{pickLang(lang, { ar: 'تسبيق', fr: 'Acompte', amz: 'ⵜⴰⵣⵡⴰⵔⴰ', en: 'Deposit', es: 'Anticipo', zh: '定金', pt: 'Sinal', de: 'Anzahlung', hi: 'अग्रिम' })}</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setBookingKpiModal(null);
                                      openCaissePromptForBooking(booking);
                                    }}
                                    className="px-2.5 py-1 rounded-lg bg-emerald-700 hover:bg-emerald-600 text-white font-bold text-[11px] inline-flex items-center gap-1 cursor-pointer"
                                  >
                                    <Wallet className="w-3 h-3" />
                                    <span>
                                      {kpiAdv > 0
                                        ? pickLang(lang, { ar: `الباقي (${kpiRem})`, fr: `Reste (${kpiRem})`, amz: `ⴰⵎⴰⴳⵓⵔ (${kpiRem})`, en: `Rem (${kpiRem})`, es: `Resto (${kpiRem})`, zh: `余款 (${kpiRem})`, pt: `Resto (${kpiRem})`, de: `Rest (${kpiRem})`, hi: `शेष (${kpiRem})` })
                                        : pickLang(lang, { ar: 'للاكيس', fr: 'En Caisse', amz: 'ⵉ ⵍⴰⴽⵉⵙ', en: 'To Caisse', es: 'A Caja', zh: '入收银', pt: 'Ao Caixa', de: 'Zur Kasse', hi: 'कैश में' })}
                                    </span>
                                  </button>
                                </>
                              );
                            })()}

                            <button
                              type="button"
                              onClick={() => {
                                setSearchQuery(booking.ticketNumber || booking.clientPhone);
                                setStatusFilter('all');
                                setMasterBarberFilter('all');
                                setExpandedBookingIds((prev) => ({
                                  ...prev,
                                  [booking.id]: true,
                                }));
                                setBookingKpiModal(null);
                              }}
                              className="px-2.5 py-1 rounded-lg bg-zinc-200 hover:bg-zinc-300 dark:bg-zinc-800 dark:hover:bg-zinc-700 text-zinc-800 dark:text-zinc-200 font-bold text-[11px] cursor-pointer"
                            >
                              {pickLang(lang, { ar: 'عرض في القائمة', fr: 'Voir dans la liste', amz: 'ⵙⴽⵏ ⴳ ⵜⵍⴳⴰⵎⵜ', en: 'Show in List', es: 'Ver en la lista', zh: '在列表中查看', pt: 'Ver na lista', de: 'In Liste zeigen', hi: 'सूची में देखें' })}
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })
                );
                })()}
              </div>
            </div>
          </div>
          </ModalPortal>
        );
      })()}

      {/* Booking Rejection Reason Modal */}
      {rejectTargetBookingId && (
        <ModalPortal>
          <div
            className="fixed inset-0 z-[105] flex items-center justify-center p-4 sb-modal-backdrop"
            onClick={() => !rejectBookingBusy && setRejectTargetBookingId(null)}
          >
            <div
              className="w-full max-w-md rounded-2xl bg-white dark:bg-[#141720] border border-rose-300 dark:border-rose-500/40 shadow-2xl p-5 space-y-3 text-xs"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-black text-slate-900 dark:text-white">
                  {pickLang(lang, {
                    ar: 'سبب رفض الموعد أو ملاحظة للزبون',
                    fr: 'Motif du refus ou note au client',
                    amz: 'ⵜⴰⵎⵏⵜⵉⵍⵜ ⵏ ⵡⴰⴳⵉ',
                    en: 'Booking Rejection Reason',
                    es: 'Motivo del rechazo',
                    zh: '拒绝预约原因或给客户的备注',
                    pt: 'Motivo da recusa ou nota ao cliente',
                    de: 'Ablehnungsgrund oder Hinweis an den Kunden',
                    hi: 'बुकिंग अस्वीकृति का कारण या ग्राहक के लिए नोट',
                  })}
                </h3>
                <button
                  type="button"
                  disabled={rejectBookingBusy}
                  onClick={() => setRejectTargetBookingId(null)}
                  className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <textarea
                rows={3}
                value={rejectReasonInput}
                onChange={(e) => setRejectReasonInput(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-zinc-900 border border-stone-300 dark:border-zinc-700 text-slate-900 dark:text-white text-xs focus:outline-none focus:border-rose-500"
              />
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  disabled={rejectBookingBusy}
                  onClick={() => setRejectTargetBookingId(null)}
                  className="px-3.5 py-2 rounded-xl bg-stone-100 hover:bg-stone-200 dark:bg-zinc-800 dark:hover:bg-zinc-700 text-slate-700 dark:text-zinc-200 font-bold cursor-pointer"
                >
                  {pickLang(lang, { ar: 'إلغاء', fr: 'Annuler', amz: 'ⵙⵔⵓⵙ', en: 'Cancel', es: 'Cancelar', zh: '取消', pt: 'Cancelar', de: 'Abbrechen', hi: 'रद्द करें' })}
                </button>
                <button
                  type="button"
                  disabled={rejectBookingBusy}
                  onClick={() => void handleConfirmRejectModal()}
                  className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-black cursor-pointer disabled:opacity-50"
                >
                  {pickLang(lang, { ar: 'تأكيد الرفض', fr: 'Confirmer le refus', amz: 'ⵙⵙⴷⵓ ⴰⴳⵉ', en: 'Confirm Rejection', es: 'Confirmar rechazo', zh: '确认拒绝', pt: 'Confirmar recusa', de: 'Ablehnung bestätigen', hi: 'अस्वीकृति की पुष्टि करें' })}
                </button>
              </div>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* Single Booking Selective Delete Modal with Credit Protection (Master Admin only) */}
      {deleteTargetBooking && session?.role === 'master' && (() => {
        const creditSummary = computeOutstandingCreditsForPhone(
          deleteTargetBooking.clientPhone,
          caisseEntries,
          manualCredits,
          barberRoster
        );
        const canConfirmDelete = !creditSummary.hasCredit || deleteBookingCreditAck;

        return (
          <ModalPortal>
            <div
              className="fixed inset-0 z-[130] sb-modal-backdrop flex items-center justify-center p-3 sm:p-4"
              onClick={() => {
                if (!deleteBookingBusy) setDeleteTargetBooking(null);
              }}
            >
              <div
                className={`w-full max-w-lg rounded-2xl bg-white dark:bg-[#141720] border border-stone-200 dark:border-zinc-800 shadow-2xl overflow-hidden ${isRtl ? 'text-right' : 'text-left'}`}
                dir={isRtl ? 'rtl' : 'ltr'}
                onClick={(e) => e.stopPropagation()}
              >
              <div className="px-4 py-3.5 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between bg-rose-50/70 dark:bg-rose-950/30">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-rose-100 dark:bg-rose-500/20 border border-rose-200 dark:border-rose-500/40 flex items-center justify-center text-rose-700 dark:text-rose-300">
                    <Trash2 className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-black text-zinc-900 dark:text-white">
                      {pickLang(lang, { ar: 'تأكيد حذف الموعد الانتقائي', fr: 'Confirmer la suppression ciblée du RDV', amz: 'ⵙⵙⴷⵓ ⴰⴽⴽⵙ ⵏ ⵓⵙⵉⵀⴰⵔ', en: 'Confirm Selective Booking Deletion', es: 'Confirmar eliminación selectiva de cita', zh: '确认选择性删除预约', pt: 'Confirmar exclusão seletiva do agendamento', de: 'Gezieltes Löschen des Termins bestätigen', hi: 'चयनित बुकिंग हटाने की पुष्टि करें' })}
                    </h3>
                    <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                      {pickLang(lang, { ar: 'حذف هذا الحجز فقط دون المساس بباقي سجلات الزبون أو حسابات المجر', fr: 'Supprime uniquement ce RDV sans toucher aux crédits ni à la Caisse', amz: 'ⴰⴽⴽⵙ ⵏ ⵓⵙⵉⵀⴰⵔ ⴰⴷ ⴽⴰ ⴱⵍⴰ ⵍⴰⴽⵉⵙ ⴷ ⵓⴽⵔⵉⴷⵉ', en: 'Deletes only this booking without touching client credits or Caisse records', es: 'Elimina solo esta cita sin afectar créditos ni registros de Caja', zh: '仅删除此预约，不影响客户赊账或收银记录', pt: 'Exclui apenas este agendamento sem afetar créditos ou Caixa', de: 'Löscht nur diesen Termin ohne Kassen- oder Kreditdaten zu berühren', hi: 'ग्राहक के उधार या कैश रिकॉर्ड को छुए बिना केवल यह बुकिंग हटाता है' })}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={deleteBookingBusy}
                  onClick={() => setDeleteTargetBooking(null)}
                  className="p-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 text-zinc-500 hover:text-zinc-900 dark:hover:text-white cursor-pointer disabled:opacity-50"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-4 space-y-3.5">
                <div className="p-3 rounded-xl bg-zinc-50 dark:bg-zinc-900/70 border border-zinc-200 dark:border-zinc-800 space-y-1 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-black text-zinc-900 dark:text-white">
                      {deleteTargetBooking.clientName}
                    </span>
                    <span className="font-mono text-[11px] font-bold text-zinc-600 dark:text-zinc-300" dir="ltr">
                      {deleteTargetBooking.clientPhone}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2 text-[11px] text-zinc-500 dark:text-zinc-400">
                    <span>
                      {formatDateDMY(deleteTargetBooking.date)} • {deleteTargetBooking.timeSlot === 'FLEXIBLE' ? 'FLEXIBLE' : formatTimeHM(deleteTargetBooking.timeSlot)} • {deleteTargetBooking.barberName}
                    </span>
                    <span className="font-mono font-bold text-amber-700 dark:text-amber-400">
                      {deleteTargetBooking.finalTotalMAD ??
                        deleteTargetBooking.originalTotalMAD ??
                        deleteTargetBooking.services.reduce((sum, s) => sum + (s.basePrice || 0), 0)}{' '}
                      MAD
                    </span>
                  </div>
                  <div className="text-[11px] text-zinc-600 dark:text-zinc-300">
                    {pickLang(lang, { ar: 'الخدمة:', fr: 'Prestation :', amz: 'ⵜⴰⵡⵓⵔⵉ :', en: 'Service:', es: 'Servicio:', zh: '服务：', pt: 'Serviço:', de: 'Leistung:', hi: 'सेवा:' })}{' '}
                    {deleteTargetBooking.services
                      .map((s) => s.name?.[lang] || s.name?.ar || s.name?.fr || s.id)
                      .join(' + ')}
                  </div>
                </div>

                {creditSummary.hasCredit ? (
                  <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border-2 border-rose-400 dark:border-rose-500/60 space-y-2.5">
                    <div className="flex items-start gap-2.5">
                      <AlertTriangle className="w-5 h-5 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                      <div className="space-y-1 text-xs">
                        <p className="font-black text-rose-900 dark:text-rose-200">
                          {pickLang(lang, { ar: '⚠️ تنبيه حماية الكريدي: هاد الزبون عندو كريدي باقي ما تخلصش!', fr: '⚠️ Protection Crédit : Ce client a un crédit impayé !', amz: '⚠️ ⴰⵙⵖⵔⵜ ⵏ ⵓⴽⵔⵉⴷⵉ: ⴰⵎⵣⴷⴰⵖ ⴰⴷ ⵉⵍⴰ ⴰⴽⵔⵉⴷⵉ !', en: '⚠️ Credit Protection: This client has an unpaid credit balance!', es: '⚠️ Protección de Crédito: ¡Este cliente tiene saldo pendiente!', zh: '⚠️ 赊账保护提醒：该客户仍有未结清赊账！', pt: '⚠️ Proteção de Fiado: Este cliente possui saldo em aberto!', de: '⚠️ Kreditschutz: Dieser Kunde hat noch offene Schulden!', hi: '⚠️ उधार सुरक्षा चेतावनी: इस ग्राहक पर बकाया उधार है!' })}
                        </p>
                        <p className="text-[11px] text-rose-800 dark:text-rose-300">
                          {pickLang(lang, { ar: 'مجموع الكريدي المفتوح على الرقم', fr: 'Total crédit ouvert pour le numéro', amz: 'ⴰⵎⵖⵔⵓⴷ ⵏ ⵓⴽⵔⵉⴷⵉ ⵉ ⵡⵓⵟⵟⵓⵏ', en: 'Total open credit on phone', es: 'Total de crédito abierto en el número', zh: '该号码未结清赊账总额', pt: 'Total de fiado aberto no número', de: 'Gesamter offener Kredit für Nummer', hi: 'इस फ़ोन नंबर पर कुल खुला उधार' })}{' '}
                          <span className="font-mono font-black" dir="ltr">
                            {deleteTargetBooking.clientPhone}
                          </span>
                          : <strong className="font-mono">{creditSummary.totalOwedMAD} MAD</strong>
                        </p>
                        {creditSummary.creditorBreakdowns.length > 0 && (
                          <div className="flex flex-wrap gap-1.5 pt-1">
                            {creditSummary.creditorBreakdowns.map((item) => (
                              <span
                                key={item.creditorKey}
                                className="px-2 py-0.5 rounded-lg bg-white dark:bg-zinc-900 border border-rose-200 dark:border-rose-500/40 text-[10px] font-bold text-rose-800 dark:text-rose-200"
                              >
                                {item.creditorLabel}: {item.amountMAD} MAD
                              </span>
                            ))}
                          </div>
                        )}
                        <p className="text-[11px] font-semibold text-amber-800 dark:text-amber-300 pt-1">
                          {pickLang(lang, { ar: 'ملاحظة: حذف الحجز لا يحذف الكريدي أبداً؛ سجل الكريدي ومداخيل المجر سيبقون محفوظين.', fr: 'Note : La suppression du RDV ne supprime jamais le crédit ; le journal crédit et la Caisse restent préservés.', amz: 'ⵜⴰⵏⵏⴰⵢⵜ: ⴰⴽⴽⵙ ⵏ ⵓⵙⵉⵀⴰⵔ ⵓⵔ ⵉⴽⴽⵙ ⴰⴽⵔⵉⴷⵉ.', en: 'Note: Deleting a booking never deletes credits; credit and Caisse records remain intact.', es: 'Nota: Eliminar la cita nunca borra los créditos; el historial y la Caja permanecen intactos.', zh: '提示：删除预约不会删除赊账，赊账与收银记录将永久保留。', pt: 'Nota: Excluir o agendamento nunca apaga o fiado; registros de fiado e Caixa permanecem salvos.', de: 'Hinweis: Das Löschen eines Termins löscht niemals Kredite; Kredit- und Kassenbuch bleiben erhalten.', hi: 'नोट: बुकिंग हटाने से उधार कभी नहीं हटता; उधार और कैश रिकॉर्ड सुरक्षित रहेंगे।' })}
                        </p>
                      </div>
                    </div>

                    <label className="flex items-start gap-2 p-2.5 rounded-lg bg-white/90 dark:bg-zinc-900/80 border border-rose-300 dark:border-rose-500/50 cursor-pointer text-[11px] font-bold text-rose-900 dark:text-rose-100">
                      <input
                        type="checkbox"
                        checked={deleteBookingCreditAck}
                        onChange={(e) => setDeleteBookingCreditAck(e.target.checked)}
                        className="mt-0.5 rounded accent-rose-600"
                      />
                      <span>
                        {pickLang(lang, { ar: `فهمت أن الزبون عليه كريدي (${creditSummary.totalOwedMAD} MAD) وأن سجل الكريدي غيبقى محفوظ، وأريد حذف هذا الحجز فقط.`, fr: `Je comprends que le client doit ${creditSummary.totalOwedMAD} MAD, que son crédit reste préservé, et je souhaite supprimer uniquement ce RDV.`, amz: `ⴼⵀⵎⵖ ⵎⴰⵙ ⵉⵍⴰ ⵓⵎⵣⴷⴰⵖ ⴰⴽⵔⵉⴷⵉ (${creditSummary.totalOwedMAD} MAD) ⴷ ⵔⵉⵖ ⴰⴷ ⴽⴽⵙⵖ ⴰⵙⵉⵀⴰⵔ ⴰⴷ ⴽⴰ.`, en: `I understand this client owes ${creditSummary.totalOwedMAD} MAD, credit records stay preserved, and I want to delete this booking only.`, es: `Entiendo que el cliente debe ${creditSummary.totalOwedMAD} MAD, su crédito sigue guardado y quiero eliminar solo esta cita.`, zh: `我了解该客户尚欠 ${creditSummary.totalOwedMAD} MAD 且赊账记录将保留，仅删除此预约。`, pt: `Entendo que o cliente deve ${creditSummary.totalOwedMAD} MAD, o registro de fiado permanecerá salvo e quero excluir apenas este agendamento.`, de: `Ich verstehe, dass der Kunde ${creditSummary.totalOwedMAD} MAD schuldet, der Kredit erhalten bleibt und ich nur diesen Termin löschen möchte.`, hi: `मैं समझता हूँ कि ग्राहक पर ${creditSummary.totalOwedMAD} MAD बकाया है और उधार रिकॉर्ड सुरक्षित रहेगा; मैं केवल यह बुकिंग हटाना चाहता हूँ।` })}
                      </span>
                    </label>
                  </div>
                ) : (
                  <div className="p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-500/30 text-[11px] font-bold text-emerald-800 dark:text-emerald-300 flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>{pickLang(lang, { ar: '✓ لا يوجد كريدي مفتوح مسجل على رقم هذا الزبون.', fr: '✓ Aucun crédit ouvert pour ce numéro.', amz: '✓ ⵓⵔ ⵉⵍⵍⵉ ⵓⴽⵔⵉⴷⵉ ⵉ ⵡⵓⵟⵟⵓⵏ ⴰⴷ.', en: '✓ No open credit recorded on this client phone.', es: '✓ No hay crédito abierto para este número.', zh: '✓ 该客户号码无未结清赊账。', pt: '✓ Nenhum fiado em aberto para este número.', de: '✓ Kein offener Kredit für diese Nummer.', hi: '✓ इस ग्राहक के नंबर पर कोई खुला उधार नहीं है।' })}</span>
                  </div>
                )}
              </div>

              <div className="px-4 py-3 border-t border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/60 flex items-center justify-end gap-2">
                <button
                  type="button"
                  disabled={deleteBookingBusy}
                  onClick={() => setDeleteTargetBooking(null)}
                  className="px-3.5 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-xs font-bold text-zinc-700 dark:text-zinc-300 cursor-pointer disabled:opacity-50"
                >
                  {pickLang(lang, { ar: 'إلغاء', fr: 'Annuler', amz: 'ⵙⵔ', en: 'Cancel', es: 'Cancelar', zh: '取消', pt: 'Cancelar', de: 'Abbrechen', hi: 'रद्द करें' })}
                </button>
                <button
                  type="button"
                  disabled={!canConfirmDelete || deleteBookingBusy}
                  onClick={handleConfirmDeleteBooking}
                  className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-black flex items-center gap-1.5 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>
                    {deleteBookingBusy
                      ? pickLang(lang, { ar: 'جاري الحذف...', fr: 'Suppression...', amz: 'ⴰⴽⴽⵙ...', en: 'Deleting...', es: 'Eliminando...', zh: '正在删除...', pt: 'Excluindo...', de: 'Wird gelöscht...', hi: 'हटाया जा रहा है...' })
                      : pickLang(lang, { ar: 'حذف الحجز الآن', fr: 'Supprimer maintenant', amz: 'ⴽⴽⵙ ⴰⵙⵉⵀⴰⵔ ⴷⵖⵉ', en: 'Delete Booking Now', es: 'Eliminar cita ahora', zh: '立即删除预约', pt: 'Excluir agora', de: 'Termin jetzt löschen', hi: 'अभी बुकिंग हटाएं' })}
                  </span>
                </button>
              </div>
            </div>
            </div>
          </ModalPortal>
        );
      })()}

      {/* In-App No-Show Confirmation Modal (Iframe-safe replacement for window.confirm) */}
      {noShowTargetBooking && (
        <ModalPortal>
          <div
            dir={isRtl ? 'rtl' : 'ltr'}
            className="fixed inset-0 z-[130] sb-modal-backdrop flex items-center justify-center p-3 sm:p-4"
            onClick={() => {
              if (!noShowBusy) setNoShowTargetBooking(null);
            }}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md rounded-2xl bg-white dark:bg-[#141720] border border-orange-300 dark:border-orange-500/50 shadow-2xl overflow-hidden text-xs"
            >
              <div className="px-4 py-3.5 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-2 bg-orange-50/80 dark:bg-orange-950/35">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="w-9 h-9 rounded-xl bg-orange-100 dark:bg-orange-500/20 border border-orange-200 dark:border-orange-500/40 flex items-center justify-center text-orange-700 dark:text-orange-300 shrink-0">
                    <AlertCircle className="w-5 h-5" />
                  </span>
                  <div className="min-w-0">
                    <h3 className="text-sm font-black text-zinc-900 dark:text-white truncate">
                      {pickLang(lang, {
                        ar: 'تأكيد تسجيل عدم الحضور (تغيب)',
                        fr: 'Confirmer le No-Show (Absence)',
                        amz: 'ⵙⵙⴷⵓ ⴰⵣⵎⵎⴻⵎ ⵏ ⵜⵏⵖⵓⴱⴰ',
                        en: 'Confirm No-Show',
                        es: 'Confirmar ausencia (No-Show)',
                        zh: '确认爽约记录',
                        pt: 'Confirmar Não Comparecimento',
                        de: 'Nichterscheinen bestätigen',
                        hi: 'अनुपस्थिति (No-Show) की पुष्टि करें',
                      })}
                    </h3>
                    <p className="text-[11px] text-orange-700 dark:text-orange-300 truncate">
                      {formatDateDMY(noShowTargetBooking.date)} • {noShowTargetBooking.timeSlot === 'FLEXIBLE' ? 'FLEXIBLE' : formatTimeHM(noShowTargetBooking.timeSlot)} • {noShowTargetBooking.barberName}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={noShowBusy}
                  onClick={() => setNoShowTargetBooking(null)}
                  className="p-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 text-zinc-500 hover:text-zinc-900 dark:hover:text-white cursor-pointer disabled:opacity-50"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-4 space-y-3">
                <div className="p-3 rounded-xl bg-stone-50 dark:bg-zinc-900/70 border border-stone-200 dark:border-zinc-800 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-black text-zinc-900 dark:text-white">
                      {noShowTargetBooking.clientName}
                    </span>
                    <span className="font-mono text-[11px] font-bold text-zinc-600 dark:text-zinc-300" dir="ltr">
                      {noShowTargetBooking.clientPhone}
                    </span>
                  </div>
                </div>

                <p className="text-xs text-zinc-700 dark:text-zinc-200 leading-relaxed font-semibold">
                  {pickLang(lang, {
                    ar: `هل تغيب الزبون "${noShowTargetBooking.clientName}" عن هذا الموعد؟ سيتم تسجيل مخالفة تغيب، وسيُحظر الرقم تلقائياً عند بلوغ تغيّبين (2).`,
                    fr: `Le client "${noShowTargetBooking.clientName}" est-il absent ? Une absence sera enregistrée (blocage automatique après 2 absences).`,
                    amz: `ⵉⵙ ⵉⵏⵖⵓⴱⴰ "${noShowTargetBooking.clientName}" ? ⴰⴷ ⵉⵜⵜⵓⵣⵎⵎⴻⵎ No-Show (ⴰⴳⴷⴰⵍ ⵉ 2).`,
                    en: `Did "${noShowTargetBooking.clientName}" miss this appointment? A No-Show will be logged (auto-ban after 2 strikes).`,
                    es: `¿No asistió "${noShowTargetBooking.clientName}"? Se registrará una ausencia (bloqueo automático tras 2 faltas).`,
                    zh: `客户“${noShowTargetBooking.clientName}”是否爽约？系统将记录一次爽约（满2次自动拉黑）。`,
                    pt: `O cliente "${noShowTargetBooking.clientName}" faltou? Uma ausência será registrada (bloqueio automático após 2 faltas).`,
                    de: `Hat "${noShowTargetBooking.clientName}" diesen Termin verpasst? Ein Nichterscheinen wird protokolliert (automatische Sperre nach 2 Verstößen).`,
                    hi: `क्या ग्राहक "${noShowTargetBooking.clientName}" इस अपॉइंटमेंट में नहीं आया? अनुपस्थिति दर्ज की जाएगी (2 बार पर स्वतः प्रतिबंध)।`,
                  })}
                </p>
              </div>

              <div className="px-4 py-3 border-t border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/60 flex items-center justify-end gap-2">
                <button
                  type="button"
                  disabled={noShowBusy}
                  onClick={() => setNoShowTargetBooking(null)}
                  className="px-3.5 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-xs font-bold text-zinc-700 dark:text-zinc-300 cursor-pointer disabled:opacity-50"
                >
                  {pickLang(lang, {
                    ar: 'إلغاء',
                    fr: 'Annuler',
                    amz: 'ⵙⵔⵓⵙ',
                    en: 'Cancel',
                    es: 'Cancelar',
                    zh: '取消',
                    pt: 'Cancelar',
                    de: 'Abbrechen',
                    hi: 'रद्द करें',
                  })}
                </button>
                <button
                  type="button"
                  disabled={noShowBusy}
                  onClick={handleConfirmRecordNoShow}
                  className="px-4 py-2 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-xs font-black flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  {noShowBusy ? (
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <AlertCircle className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {noShowBusy
                      ? pickLang(lang, {
                          ar: 'جاري التسجيل...',
                          fr: 'Enregistrement...',
                          amz: 'ⴰⵣⵎⵎⴻⵎ...',
                          en: 'Saving...',
                          es: 'Guardando...',
                          zh: '保存中...',
                          pt: 'Salvando...',
                          de: 'Wird gespeichert...',
                          hi: 'सहेजा जा रहा है...',
                        })
                      : pickLang(lang, {
                          ar: 'تأكيد تسجيل التغيب',
                          fr: 'Confirmer No-Show',
                          amz: 'ⵙⵙⴷⵓ ⵜⴰⵏⵖⵓⴱⴰ',
                          en: 'Confirm No-Show',
                          es: 'Confirmar No-Show',
                          zh: '确认登记爽约',
                          pt: 'Confirmar Ausência',
                          de: 'No-Show bestätigen',
                          hi: 'अनुपस्थिति की पुष्टि करें',
                        })}
                  </span>
                </button>
              </div>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* Lock & Biometric Security Settings Modal (Switch Fingerprint <-> Face ID on demand for Master & Barbers) */}
      {isBarberSecurityModalOpen && (session?.role === 'barber' || session?.role === 'master') && (() => {
        const ownMemberId =
          session.memberId || (session.role === 'master' ? 'hassan' : session.barberId);
        return (
          <ModalPortal>
            <div
              dir={isRtl ? 'rtl' : 'ltr'}
              className="fixed inset-0 z-[115] sb-modal-backdrop flex items-center justify-center p-4"
              onClick={() => setIsBarberSecurityModalOpen(false)}
            >
              <div
                onClick={(e) => e.stopPropagation()}
                className="w-full max-w-lg rounded-2xl bg-white dark:bg-[#141720] border border-stone-200 dark:border-zinc-800 shadow-2xl overflow-hidden text-xs"
              >
                <div className={`px-4 py-3.5 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-2 ${activeSessionTone.headerBandClass}`}>
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="w-8 h-8 rounded-xl bg-amber-100 dark:bg-amber-500/20 border border-amber-200 dark:border-amber-500/40 flex items-center justify-center text-amber-700 dark:text-amber-300 shrink-0">
                      <ShieldCheck className="w-4 h-4" />
                    </span>
                    <div className="min-w-0">
                      <h3 className="text-sm font-black text-zinc-900 dark:text-white truncate">
                        {pickLang(lang, {
                          ar: 'إعدادات القفل والأمان (البصمة / الوجه)',
                          fr: 'Paramètres de verrouillage (Empreinte / Visage)',
                          amz: 'ⵉⵙⵖⴰⵍⵏ ⵏ ⵓⵇⴼⵍ (ⵜⴰⴱⴰⵚⵎⵜ / ⵓⴷⵎ)',
                          en: 'Lock & Biometric Security Settings',
                          es: 'Ajustes de bloqueo (Huella / Facial)',
                          zh: '锁屏与生物识别安全设置',
                          pt: 'Bloqueio e Segurança Biométrica',
                          de: 'Sperr- & Biometrie-Einstellungen',
                          hi: 'लॉक और बायोमेट्रिक सुरक्षा सेटिंग्स',
                        })}
                      </h3>
                      <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                        {session.name}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsBarberSecurityModalOpen(false)}
                    className="p-1.5 rounded-lg text-zinc-500 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="p-4 sm:p-5 space-y-4">
                  <BarberBiometricSettingsCard
                    barberId={ownMemberId}
                    barberName={session.name}
                  />

                  <div className="pt-3 border-t border-zinc-200 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setIsBarberSecurityModalOpen(false);
                        setWorkspaceSection('profile');
                      }}
                      className="px-3 py-1.5 rounded-xl bg-stone-100 hover:bg-stone-200 dark:bg-zinc-800 dark:hover:bg-zinc-700 border border-stone-200 dark:border-zinc-700 text-zinc-800 dark:text-zinc-200 font-bold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <KeyRound className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                      <span>
                        {pickLang(lang, {
                          ar: 'تغيير رمز PIN الخاص بي',
                          fr: 'Modifier mon code PIN',
                          amz: 'ⵙⵏⴼⵍ PIN ⵉⵏⵓ',
                          en: 'Change My PIN',
                          es: 'Cambiar mi PIN',
                          zh: '更改我的 PIN 码',
                          pt: 'Alterar meu PIN',
                          de: 'Meine PIN ändern',
                          hi: 'मेरा PIN बदलें',
                        })}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setIsBarberSecurityModalOpen(false)}
                      className="px-4 py-1.5 rounded-xl bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-950 font-black cursor-pointer"
                    >
                      {pickLang(lang, {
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
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </ModalPortal>
        );
      })()}

      {/* First-Time Biometric Setup / Configuration Modal (Shown ONLY ONCE per staff member/device) */}
      {firstTimeBiometricSetupBarberId && (session?.role === 'barber' || session?.role === 'master') && (() => {
        const setupId = firstTimeBiometricSetupBarberId;
        const selectedMethod: BiometricMethod =
          barberBiometricsMap[setupId]?.preferredMethod || 'fingerprint';
        const supportsHardwareBiometrics = Boolean(webAuthnSupport?.platformAvailable);

        return (
          <ModalPortal>
            <div
              dir={isRtl ? 'rtl' : 'ltr'}
              className="fixed inset-0 z-[120] sb-modal-backdrop flex items-center justify-center p-4"
              onClick={() => {
                if (!firstTimeBiometricSetupBusy) closeFirstTimeBiometricSetup();
              }}
            >
              <div
                onClick={(e) => e.stopPropagation()}
                className="w-full max-w-md rounded-2xl bg-white dark:bg-[#141720] border-2 border-amber-400 dark:border-amber-500/50 shadow-2xl overflow-hidden text-xs"
              >
                <div className={`px-4 py-3.5 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-2 ${activeSessionTone.headerBandClass}`}>
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="w-9 h-9 rounded-xl bg-amber-100 dark:bg-amber-500/20 border border-amber-200 dark:border-amber-500/40 flex items-center justify-center text-amber-700 dark:text-amber-300 shrink-0">
                      {selectedMethod === 'face' ? (
                        <ScanFace className="w-5 h-5" />
                      ) : (
                        <Fingerprint className="w-5 h-5" />
                      )}
                    </span>
                    <div className="min-w-0">
                      <h3 className="text-sm font-black text-zinc-900 dark:text-white truncate">
                        {pickLang(lang, {
                          ar: 'إعداد القفل السريع (مرة واحدة فقط)',
                          fr: 'Configuration rapide (1ère fois uniquement)',
                          amz: 'ⴰⵙⵎⵓⵜⵜⴳ ⴰⵔⵓⵔⴰⴷ (ⵢⴰⵜ ⵜⵉⴽⵍⵜ)',
                          en: 'Quick Biometric Setup (First Time Only)',
                          es: 'Configuración rápida (solo primera vez)',
                          zh: '生物识别快速设置（仅首次提示）',
                          pt: 'Configuração Biométrica Rápida (Apenas 1ª vez)',
                          de: 'Schnelle Biometrie-Einrichtung (nur beim ersten Mal)',
                          hi: 'त्वरित बायोमेट्रिक सेटअप (केवल पहली बार)',
                        })}
                      </h3>
                      <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                        {session.name}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={firstTimeBiometricSetupBusy}
                    onClick={closeFirstTimeBiometricSetup}
                    className="p-1.5 rounded-lg text-zinc-500 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer disabled:opacity-50"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="p-4 sm:p-5 space-y-3.5">
                  <p className="text-zinc-600 dark:text-zinc-300 leading-relaxed">
                    {pickLang(lang, {
                      ar: 'اختر واش تبغي تستعمل مستقبلاً: البصمة أو التعرف على الوجه (تقدر تبدل بيناتهم فأي وقت من إعدادات الأمان). هاد النافذة كاتبان غير هاد المرة الأولى.',
                      fr: 'Choisissez votre méthode préférée entre Empreinte et Reconnaissance faciale (modifiable à tout moment). Cette fenêtre ne s’affiche qu’une seule fois.',
                      amz: 'ⵙⵜⵉ ⵜⴰⴱⴰⵚⵎⵜ ⵏⵖ ⴰⴽⴰⵣ ⵏ ⵡⵓⴷⵎ. ⵜⴰⵡⵍⴰⴼⵜ ⴰⴷ ⵜⵜⵓⵙⴽⴰⵏ ⵢⴰⵜ ⵜⵉⴽⵍⵜ ⴽⴰ.',
                      en: 'Choose between Fingerprint or Face ID (you can switch anytime in Lock & Security settings). This setup prompt appears only once.',
                      es: 'Elige entre Huella o Reconocimiento facial (cambiables en cualquier momento). Este aviso aparece solo una vez.',
                      zh: '请选择指纹或面容 ID（可随时在安全设置中切换）。此设置向导仅显示一次。',
                      pt: 'Escolha entre Impressão Digital ou Face ID (alterável a qualquer momento em Segurança). Este aviso aparece apenas uma vez.',
                      de: 'Wähle Fingerabdruck oder Face ID (jederzeit in den Sicherheitseinstellungen änderbar). Dieser Hinweis erscheint nur einmal.',
                      hi: 'फ़िंगरप्रिंट या फेस आईडी चुनें (आप सुरक्षा सेटिंग्स में कभी भी बदल सकते हैं)। यह सेटअप केवल एक बार दिखता है।',
                    })}
                  </p>

                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => {
                        setFirstTimeBiometricSetupError('');
                        setBarberBiometricMethod(setupId, 'fingerprint');
                      }}
                      className={`p-3 rounded-xl border-2 text-start flex items-center gap-2 cursor-pointer transition-all ${
                        selectedMethod === 'fingerprint'
                          ? 'bg-amber-50 dark:bg-amber-500/15 border-amber-500 text-amber-950 dark:text-amber-200'
                          : 'bg-zinc-50 dark:bg-zinc-950 border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300'
                      }`}
                    >
                      <Fingerprint className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0" />
                      <span className="font-black">
                        {pickLang(lang, {
                          ar: 'البصمة',
                          fr: 'Empreinte',
                          amz: 'ⵜⴰⴱⴰⵚⵎⵜ',
                          en: 'Fingerprint',
                          es: 'Huella',
                          zh: '指纹',
                          pt: 'Impressão Digital',
                          de: 'Fingerabdruck',
                          hi: 'फ़िंगरप्रिंट',
                        })}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setFirstTimeBiometricSetupError('');
                        setBarberBiometricMethod(setupId, 'face');
                      }}
                      className={`p-3 rounded-xl border-2 text-start flex items-center gap-2 cursor-pointer transition-all ${
                        selectedMethod === 'face'
                          ? 'bg-amber-50 dark:bg-amber-500/15 border-amber-500 text-amber-950 dark:text-amber-200'
                          : 'bg-zinc-50 dark:bg-zinc-950 border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300'
                      }`}
                    >
                      <ScanFace className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0" />
                      <span className="font-black">
                        {pickLang(lang, {
                          ar: 'التعرف على الوجه',
                          fr: 'Face ID',
                          amz: 'ⵓⴷⵎ',
                          en: 'Face ID',
                          es: 'Facial',
                          zh: '面容 ID',
                          pt: 'Face ID',
                          de: 'Face ID',
                          hi: 'फेस आईडी',
                        })}
                      </span>
                    </button>
                  </div>

                  {!supportsHardwareBiometrics && webAuthnSupport && (
                    <div className="p-2.5 rounded-xl bg-stone-50 dark:bg-zinc-950 border border-stone-200 dark:border-zinc-800 text-[11px] text-zinc-600 dark:text-zinc-300">
                      {pickLang(lang, {
                        ar: 'متصفح هذا الجهاز لا يدعم قارئ البصمة/الوجه حالياً — تفضيلك سيبقى محفوظاً والدخول الفوري برمز PIN يشتغل تلقائياً.',
                        fr: "Ce navigateur ne supporte pas la biométrie — votre préférence est conservée et l'accès instantané par PIN est actif.",
                        amz: 'ⵉⵎⵙⵙⵉⴳⴳⵣ ⴰⴷ ⵓⵔ ⵉⵜⵜⴰⵡⵙ ⵜⴰⴱⴰⵚⵎⵜ — PIN ⵉⵙⵡⵓⵔⵉ.',
                        en: 'This browser does not expose biometric hardware — your preference is saved and instant PIN sign-in is active.',
                        es: 'Este navegador no soporta biometría — tu preferencia queda guardada y el PIN instantáneo está activo.',
                        zh: '当前浏览器不支持生物识别硬件 — 您的偏好已保存，即时 PIN 登录保持启用。',
                        pt: 'Este navegador não suporta hardware biométrico — sua preferência foi salva e o acesso instantâneo por PIN está ativo.',
                        de: 'Dieser Browser bietet keine Biometrie-Hardware — deine Auswahl ist gespeichert und PIN-Anmeldung bleibt aktiv.',
                        hi: 'यह ब्राउज़र बायोमेट्रिक हार्डवेयर का समर्थन नहीं करता — आपकी पसंद सहेज ली गई है और त्वरित PIN लॉगिन सक्रिय है।',
                      })}
                    </div>
                  )}

                  {firstTimeBiometricSetupError && (
                    <div className="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/35 border border-rose-200 dark:border-rose-500/40 text-rose-700 dark:text-rose-300 text-[11px] font-semibold">
                      {firstTimeBiometricSetupError}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    {supportsHardwareBiometrics ? (
                      <button
                        type="button"
                        disabled={firstTimeBiometricSetupBusy}
                        onClick={async () => {
                          setFirstTimeBiometricSetupError('');
                          setFirstTimeBiometricSetupBusy(true);
                          try {
                            const res = await registerBarberBiometricCredential({
                              barberId: setupId,
                              barberName: session.name,
                              method: selectedMethod,
                            });
                            if (!res.ok) {
                              setFirstTimeBiometricSetupError(
                                res.errorCode === 'cancelled'
                                  ? pickLang(lang, {
                                      ar: 'تم إلغاء الربط. يمكنك تخطي الآن وتفعيله لاحقاً من إعدادات الأمان.',
                                      fr: 'Annulé. Vous pouvez passer maintenant et activer plus tard dans Sécurité.',
                                      amz: 'ⵉⵜⵜⵓⵙⵔⵓⵙ.',
                                      en: 'Cancelled. You can skip now and enable later in Security settings.',
                                      es: 'Cancelado. Puedes omitir y activarlo luego.',
                                      zh: '已取消。您可先跳过，稍后在安全设置中启用。',
                                      pt: 'Cancelado. Você pode pular agora e ativar depois em Segurança.',
                                      de: 'Abgebrochen. Du kannst überspringen und es später aktivieren.',
                                      hi: 'रद्द किया गया। आप अभी छोड़ सकते हैं और बाद में सुरक्षा सेटिंग्स में सक्षम कर सकते हैं।',
                                    })
                                  : pickLang(lang, {
                                      ar: 'تعذر التفعيل في هذا المتصفح. يمكنك المتابعة برمز PIN.',
                                      fr: 'Impossible sur ce navigateur. Continuez avec votre PIN.',
                                      amz: 'ⵓⵔ ⵉⵎⵓⵔⵙ. ⵙⵎⵔⵙ PIN.',
                                      en: 'Unavailable in this browser. Continue with your PIN.',
                                      es: 'No disponible en este navegador. Continúa con tu PIN.',
                                      zh: '当前浏览器不可用。请继续使用 PIN 码。',
                                      pt: 'Indisponível neste navegador. Continue com seu PIN.',
                                      de: 'In diesem Browser nicht verfügbar. Fahre mit deiner PIN fort.',
                                      hi: 'इस ब्राउज़र में उपलब्ध नहीं। अपने PIN से जारी रखें।',
                                    })
                              );
                              return;
                            }
                            showToast(
                              pickLang(lang, {
                                ar: 'تم حفظ الإعداد وتفعيل الدخول السريع ✓',
                                fr: 'Configuration enregistrée et activée ✓',
                                amz: 'ⵉⵜⵜⵓⵃⴹⴰ ⵓⵙⵎⵓⵜⵜⴳ ✓',
                                en: 'Biometric setup saved and enabled ✓',
                                es: 'Configuración guardada y activada ✓',
                                zh: '生物识别设置已保存并启用 ✓',
                                pt: 'Configuração salva e ativada ✓',
                                de: 'Biometrie gespeichert und aktiviert ✓',
                                hi: 'बायोमेट्रिक सेटअप सहेजा और सक्षम किया गया ✓',
                              }),
                              '',
                              'success'
                            );
                            closeFirstTimeBiometricSetup();
                          } finally {
                            setFirstTimeBiometricSetupBusy(false);
                          }
                        }}
                        className="flex-1 min-h-[40px] px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 text-white font-black flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
                      >
                        {firstTimeBiometricSetupBusy ? (
                          <RefreshCw className="w-4 h-4 animate-spin" />
                        ) : (
                          <CheckCircle2 className="w-4 h-4" />
                        )}
                        <span>
                          {pickLang(lang, {
                            ar: selectedMethod === 'face' ? 'تفعيل التعرف على الوجه ✓' : 'تفعيل البصمة ✓',
                            fr: selectedMethod === 'face' ? 'Activer Face ID ✓' : 'Activer l’empreinte ✓',
                            amz: 'ⵙⵎⵔ ✓',
                            en: selectedMethod === 'face' ? 'Enable Face ID ✓' : 'Enable Fingerprint ✓',
                            es: selectedMethod === 'face' ? 'Activar Facial ✓' : 'Activar Huella ✓',
                            zh: selectedMethod === 'face' ? '启用面容 ID ✓' : '启用指纹 ✓',
                            pt: selectedMethod === 'face' ? 'Ativar Face ID ✓' : 'Ativar Impressão Digital ✓',
                            de: selectedMethod === 'face' ? 'Face ID aktivieren ✓' : 'Fingerabdruck aktivieren ✓',
                            hi: selectedMethod === 'face' ? 'फेस आईडी सक्षम करें ✓' : 'फ़िंगरप्रिंट सक्षम करें ✓',
                          })}
                        </span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setBarberBiometricMethod(setupId, selectedMethod);
                          closeFirstTimeBiometricSetup();
                        }}
                        className="flex-1 min-h-[40px] px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 text-white font-black flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        <span>
                          {pickLang(lang, {
                            ar: 'حفظ والمتابعة ✓',
                            fr: 'Enregistrer & Continuer ✓',
                            amz: 'ⵃⴹⵓ & ⴽⵎⵎⵍ ✓',
                            en: 'Save & Continue ✓',
                            es: 'Guardar y Continuar ✓',
                            zh: '保存并继续 ✓',
                            pt: 'Salvar e Continuar ✓',
                            de: 'Speichern & Weiter ✓',
                            hi: 'सहेजें और जारी रखें ✓',
                          })}
                        </span>
                      </button>
                    )}

                    <button
                      type="button"
                      disabled={firstTimeBiometricSetupBusy}
                      onClick={closeFirstTimeBiometricSetup}
                      className="min-h-[40px] px-3.5 py-2 rounded-xl bg-zinc-100 hover:bg-zinc-200 dark:bg-zinc-800 dark:hover:bg-zinc-700 text-zinc-700 dark:text-zinc-300 font-bold cursor-pointer"
                    >
                      {pickLang(lang, {
                        ar: 'تخطي الآن',
                        fr: 'Plus tard',
                        amz: 'ⵣⵔⵉ',
                        en: 'Skip for now',
                        es: 'Omitir',
                        zh: '暂时跳过',
                        pt: 'Mais tarde',
                        de: 'Später',
                        hi: 'अभी छोड़ें',
                      })}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </ModalPortal>
        );
      })()}

      {/* One-Time New Update ("ميزاجور") Notice Modal (Shown ONLY on first entry after an update) */}
      {barberUpdateNoticeOpen && (session?.role === 'barber' || session?.role === 'master') && (
        <ModalPortal>
          <div
            dir={isRtl ? 'rtl' : 'ltr'}
            className="fixed inset-0 z-[120] sb-modal-backdrop flex items-center justify-center p-4"
            onClick={() => setBarberUpdateNoticeOpen(false)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md rounded-2xl bg-white dark:bg-[#141720] border-2 border-emerald-400 dark:border-emerald-500/50 shadow-2xl overflow-hidden text-xs"
            >
              <div className="px-4 py-3.5 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-2 bg-emerald-50/70 dark:bg-emerald-950/30">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="w-9 h-9 rounded-xl bg-emerald-100 dark:bg-emerald-500/20 border border-emerald-200 dark:border-emerald-500/40 flex items-center justify-center text-emerald-700 dark:text-emerald-300 shrink-0">
                    <Sparkles className="w-4 h-4" />
                  </span>
                  <div className="min-w-0">
                    <h3 className="text-sm font-black text-zinc-900 dark:text-white truncate">
                      {pickLang(lang, {
                        ar: BARBER_LATEST_UPDATE_NOTICE.titleAr,
                        fr: BARBER_LATEST_UPDATE_NOTICE.titleFr,
                        amz: BARBER_LATEST_UPDATE_NOTICE.titleAmz,
                        en: BARBER_LATEST_UPDATE_NOTICE.titleEn,
                        es: BARBER_LATEST_UPDATE_NOTICE.titleEs,
                        zh: BARBER_LATEST_UPDATE_NOTICE.titleZh,
                        pt: BARBER_LATEST_UPDATE_NOTICE.titlePt,
                        de: BARBER_LATEST_UPDATE_NOTICE.titleDe,
                        hi: BARBER_LATEST_UPDATE_NOTICE.titleHi,
                      })}
                    </h3>
                    <p className="text-[10px] font-mono text-emerald-700 dark:text-emerald-300">
                      {formatDateDMY(BARBER_LATEST_UPDATE_NOTICE.dateLabel)}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setBarberUpdateNoticeOpen(false)}
                  className="p-1.5 rounded-lg text-zinc-500 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-4 sm:p-5 space-y-3">
                <ul className="space-y-2 text-zinc-700 dark:text-zinc-200 leading-relaxed">
                  {({
                    ar: BARBER_LATEST_UPDATE_NOTICE.highlightsAr,
                    fr: BARBER_LATEST_UPDATE_NOTICE.highlightsFr,
                    amz: BARBER_LATEST_UPDATE_NOTICE.highlightsAmz,
                    en: BARBER_LATEST_UPDATE_NOTICE.highlightsEn,
                    es: BARBER_LATEST_UPDATE_NOTICE.highlightsEs,
                    zh: BARBER_LATEST_UPDATE_NOTICE.highlightsZh,
                    pt: BARBER_LATEST_UPDATE_NOTICE.highlightsPt,
                    de: BARBER_LATEST_UPDATE_NOTICE.highlightsDe,
                    hi: BARBER_LATEST_UPDATE_NOTICE.highlightsHi,
                  }[lang] || BARBER_LATEST_UPDATE_NOTICE.highlightsAr).map((item, idx) => (
                    <li
                      key={idx}
                      className="flex items-start gap-2 p-2.5 rounded-xl bg-stone-50 dark:bg-zinc-900/80 border border-stone-200 dark:border-zinc-800"
                    >
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                      <span className="font-semibold">{item}</span>
                    </li>
                  ))}
                </ul>

                <button
                  type="button"
                  onClick={() => setBarberUpdateNoticeOpen(false)}
                  className="w-full min-h-[40px] px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black cursor-pointer"
                >
                  {pickLang(lang, {
                    ar: 'فهمت ✓ (لن يظهر مجدداً)',
                    fr: 'Compris ✓ (ne s’affichera plus)',
                    amz: 'ⴼⵀⵎⵖ ✓',
                    en: 'Got it ✓ (shown once)',
                    es: 'Entendido ✓ (se muestra una vez)',
                    zh: '知道了 ✓（仅显示一次）',
                    pt: 'Entendi ✓ (exibido uma vez)',
                    de: 'Verstanden ✓ (einmalig)',
                    hi: 'समझ गया ✓ (एक बार दिखेगा)',
                  })}
                </button>
              </div>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* CIH Bank Transfer & QR Modal */}
      {isCihBankModalOpen && (
        <ModalPortal>
          <div
            dir={isRtl ? 'rtl' : 'ltr'}
            className="fixed inset-0 z-[105] flex items-center justify-center p-3 sm:p-5 sb-modal-backdrop"
            onClick={() => setIsCihBankModalOpen(false)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="bg-white dark:bg-[#141720] border border-sky-200 dark:border-sky-500/40 rounded-2xl p-4 sm:p-5 w-[92vw] max-w-[780px] max-h-[90vh] overflow-y-auto space-y-3.5 shadow-2xl text-xs"
            >
              <div className="flex items-center justify-between gap-2 border-b border-zinc-200 dark:border-zinc-800 pb-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <CihBankLogo className="w-8 h-8 shrink-0" />
                  <div className="min-w-0">
                    <h3 className="font-black text-sm text-zinc-900 dark:text-white truncate">
                      دفع بنكي / رمز QR
                    </h3>
                    <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                      اختر البنك لنسخ رقم الحساب (RIB) أو عرض رمز QR للتحويل
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setIsCihBankModalOpen(false)}
                  aria-label="إغلاق"
                  className="p-1.5 rounded-lg text-zinc-500 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <CihBankTransferDetails lang={lang} showInstructions showQrInline />
            </div>
          </div>
        </ModalPortal>
      )}

      {/* Master Admin Hassan: Pending Barber Edit/Delete/Transfer Requests Modal (No PIN prompt) */}
      <CaissePendingRequestsModal
        isOpen={session?.role === 'master' && isMasterEntryRequestsOpen}
        onClose={() => setIsMasterEntryRequestsOpen(false)}
        pendingRequests={pendingEntryRequests}
        entries={caisseEntries}
        roster={barberRoster}
        busyRequestId={masterEntryRequestBusyId}
        requiresHassanPin={false}
        onApprove={(req) => void handleMasterApproveEntryRequest(req)}
        onReject={(req) => void handleMasterRejectEntryRequest(req)}
      />

      {/* Fallback Amount Prompt for Archived Bookings Without Stored Price */}
      {archiveCreditAmountPrompt && (
        <ModalPortal>
          <div
            dir={isRtl ? 'rtl' : 'ltr'}
            className="fixed inset-0 z-[106] flex items-center justify-center p-4 sb-modal-backdrop"
            onClick={() => {
              if (!archiveCreditBusyId) setArchiveCreditAmountPrompt(null);
            }}
          >
            <form
              onClick={(e) => e.stopPropagation()}
              onSubmit={async (e) => {
                e.preventDefault();
                if (!session) return;
                const amt = Math.max(0, Number(archiveCreditAmountPrompt.amount) || 0);
                if (amt <= 0) {
                  showToast('أدخل مبلغاً أكبر من 0 درهم.', '', 'warning');
                  return;
                }
                const b = archiveCreditAmountPrompt.booking;
                setArchiveCreditBusyId(b.id);
                try {
                  const targetBarberId = b.barberId || 'hassan';
                  const targetMeta = getCaisseBarberMeta(targetBarberId, barberRoster);
                  await addManualClientCredit({
                    clientName: b.clientName,
                    clientPhone: b.clientPhone || '',
                    barberId: targetBarberId,
                    barberName: targetMeta.arName || b.barberName,
                    amountOwedMAD: amt,
                    creditDate: b.date,
                    note: archiveCreditAmountPrompt.note.trim() || `من الأرشيف (${b.ticketNumber})`,
                    createdBy: session.name,
                    rosterMembers: barberRoster,
                  });
                  setSentToCreditBookingIds((prev) => ({ ...prev, [b.id]: true }));
                  setArchiveCreditAmountPrompt(null);
                  showToast(`تم إرسال ${b.clientName} (${amt} MAD) للكريدي ✓`, '', 'success');
                } catch (err) {
                  console.error('Failed to add manual credit from archive prompt:', err);
                } finally {
                  setArchiveCreditBusyId(null);
                }
              }}
              className="bg-white dark:bg-[#141720] border border-orange-300 dark:border-orange-500/40 rounded-2xl p-5 max-w-sm w-full space-y-3.5 shadow-2xl text-xs"
            >
              <div className="flex items-center justify-between border-b border-zinc-200 dark:border-zinc-800 pb-2.5">
                <span className="font-black text-sm text-orange-700 dark:text-orange-300 flex items-center gap-2">
                  <CreditCard className="w-4 h-4" />
                  <span>إرسال الموعد للكريدي</span>
                </span>
                <button
                  type="button"
                  onClick={() => setArchiveCreditAmountPrompt(null)}
                  className="p-1 rounded-lg text-zinc-400 hover:text-zinc-900 dark:hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="text-zinc-700 dark:text-zinc-300 font-bold">
                {archiveCreditAmountPrompt.booking.clientName} · {formatDateDMY(archiveCreditAmountPrompt.booking.date)}
              </div>
              <div>
                <label className="block font-bold text-zinc-700 dark:text-zinc-300 mb-1">
                  مبلغ الكريدي (MAD) *
                </label>
                <input
                  type="number"
                  min={1}
                  required
                  autoFocus
                  value={archiveCreditAmountPrompt.amount}
                  onChange={(e) =>
                    setArchiveCreditAmountPrompt((prev) =>
                      prev ? { ...prev, amount: e.target.value } : null
                    )
                  }
                  className="w-full bg-zinc-50 dark:bg-zinc-950 border border-orange-300 dark:border-orange-500/40 rounded-xl px-3 py-2 font-mono font-black text-zinc-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block font-bold text-zinc-700 dark:text-zinc-300 mb-1">
                  ملاحظة (اختياري)
                </label>
                <input
                  type="text"
                  value={archiveCreditAmountPrompt.note}
                  onChange={(e) =>
                    setArchiveCreditAmountPrompt((prev) =>
                      prev ? { ...prev, note: e.target.value } : null
                    )
                  }
                  className="w-full bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-700 rounded-xl px-3 py-2 text-zinc-900 dark:text-white"
                />
              </div>
              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setArchiveCreditAmountPrompt(null)}
                  className="px-3.5 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 font-bold cursor-pointer"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={archiveCreditBusyId === archiveCreditAmountPrompt.booking.id}
                  className="px-4 py-2 rounded-xl bg-orange-600 hover:bg-orange-500 text-white font-black cursor-pointer disabled:opacity-60"
                >
                  إرسال للكريدي ✓
                </button>
              </div>
            </form>
          </div>
        </ModalPortal>
      )}

    </div>
  );
};
