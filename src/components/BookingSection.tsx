import React, { useState, useEffect, useRef } from 'react';
import { AnimatePresence, motion, MotionConfig } from 'motion/react';
import {
  Calendar,
  Clock,
  User,
  Phone,
  Scissors,
  CheckCircle2,
  MessageCircle,
  Ticket,
  AlertCircle,
  Sparkles,
  Copy,
  ChevronDown,
  Check,
  CheckSquare,
  Square,
  Pencil,
  PhoneCall,
  Mail,
  ShieldCheck,
  ArrowRight,
  Download,
  QrCode,
  Upload,
  FileCheck,
  Trash2,
  Star,
  Ban,
  ListPlus,
  ChevronRight,
  ChevronLeft,
  BellRing,
  UserCheck,
  UserPlus,
  Sparkles as SparklesIcon,
  CalendarClock,
  History,
  Coins,
  ScanLine,
  RotateCcw,
  Users,
  Lock,
  Unlock,
  Gift,
  Zap,
  ChevronUp,
  X,
  Plus,
} from 'lucide-react';
import confetti from 'canvas-confetti';
import QRCode from 'qrcode';
import { useLanguage } from '../context/LanguageContext';
import { SALON_INFO } from '../data/barbershopData';
import { BrandMark } from './BrandMark';
import { BidiToken } from './BidiToken';
import { createNewBooking, subscribeToBookings, getAllBookings, fetchAllBookingsOnce, normalizeMoroccanPhoneDigits } from '../utils/bookingStore';
import { BookingSessionTimer } from './BookingSessionTimer';
import { PrivacyNoticeBanner } from './PrivacyNoticeBanner';
import {
  PricingEngineResult,
  AppointmentBooking,
  CaisseBarberId,
  CreditSettlementActionType,
  SelectedCartItem,
  HairColorConfig,
} from '../types';
import {
  BASE_SERVICES,
  COLOR_LABELS,
  COVERAGE_LABELS,
  calculateCartPricing,
  getGiftLabel,
  resolveDisplayServicePrice,
} from '../utils/pricingEngine';
import { downloadTicketAsPng } from '../utils/ticketCanvas';
import { buildBookingCheckInQrPayload } from '../utils/clientQr';
import {
  buildBookingWhatsAppConfirmUrl,
  buildClientTicketWhatsAppMessage,
  buildWhatsAppInquiryMessage,
  generateBookingVerificationCode,
} from '../utils/whatsappAutomation';
import { safeCopyToClipboard } from '../utils/safeBrowser';
import { processCihReceiptFile } from '../utils/cihReceipt';
import { CihBankLogo } from './CihBankLogo';
import { CihBankTransferDetails } from './CihBankTransferDetails';
import {
  BookingFormFieldConfig,
  resolveConfigText,
  useBookingAndTrackingConfig,
} from '../utils/bookingTrackingStore';
import {
  ALL_SALON_CONFIGURABLE_HOURS,
  STANDARD_DAY_SLOTS,
  useBarberSchedules,
  evaluateBarberDayAvailability,
  getInitialBookingDate,
  getLocalTodayString,
  getMaxBookingDateStr,
  isDateWithinBookingHorizon,
  resolveEffectiveBookingHorizonDays,
} from '../utils/barberScheduleStore';
import {
  useBarberProfiles,
  getMergedBarbers,
  getBarberSelectableServices,
} from '../utils/barberProfileStore';
import { useBarberRoster } from '../utils/barberRosterStore';
import {
  getEffectiveBundlesForBarber,
  getEffectiveHiddenServiceIds,
  getEffectiveStandaloneNoWaitRules,
  getEffectiveUpsellConfig,
  getVisibleBaseServices,
  resolveGiftWithHaircutBeardServiceId,
  useShopPricingConfig,
  resolveEffectiveServicePrices,
} from '../utils/shopPricingStore';
import {
  formatSalonDisplayPhone,
  normalizeSalonTelHref,
  normalizeSalonWhatsappDigits,
  useSalonProfileSettings,
} from '../utils/salonSettingsStore';
import { useCaisseEntries } from '../utils/caisseStore';
import {
  computeOutstandingCreditsForPhone,
  submitClientCreditDispute,
  submitCreditSettlementRequest,
  useManualClientCredits,
} from '../utils/creditRegistryStore';
import { getBarberIdentityTokens } from '../utils/barberIdentity';
import {
  useCrmClients,
  getCrmDocId,
  findCrmProfileByPhone,
  redeemLoyaltyPointsForDiscount,
  consumeClientDiscountOnBooking,
  upsertEarlyClientDirectoryEntry,
} from '../utils/crmStore';
import { addToWaitlist, getAllWaitlistEntries } from '../utils/waitlistStore';
import {
  computeClientPointsSummary,
  computeLoyaltyProgress,
  getVerifiedVisitsCount,
  LOYALTY_POINT_TIERS,
} from '../utils/loyaltyEngine';
import { getServiceLoyaltyPoints, useLoyaltyConfig } from '../utils/loyaltyConfigStore';
import {
  deliverBookingStatusAlertOnce,
  getRememberedClientName,
  getRememberedVerifiedPairs,
  hasVerifiedDevicePairForPhone,
  rememberClientName,
  rememberTrackedTicket,
} from '../utils/clientReminderWatcher';
import { formatServerTimestampCasablanca } from '../utils/trustedTime';
import { formatDateDMY, formatTimeHM, useTimeFormatMode } from '../utils/dateFormat';
import { ModalPortal } from './ModalPortal';
import { computeBarberReviewStats, useFirestoreReviews } from '../utils/reviewsStore';
import { sendDualAlert, showToast } from '../utils/notifications';
import {
  detectNotificationEnvironment,
  requestResilientClientNotifications,
  ResilientNotificationResult,
} from '../utils/webPushClient';
import { NotificationConsentModal } from './NotificationConsentModal';
import { NotificationStatusBanner } from './NotificationStatusBanner';
import { ReturningClientLookupModal, RecognizedClientData } from './ReturningClientLookupModal';
import { ReturningLoyaltyStatusCard } from './ReturningLoyaltyStatusCard';
import { WeeklyAvailabilityVisualizer } from './WeeklyAvailabilityVisualizer';
import { formatDurationMinutes, getCurrencyBadgeLabel, getCurrencyName, pickLang } from '../utils/i18n';
import {
  MAX_ACTIVE_BOOKINGS_PER_CLIENT,
  evaluateClientBookingRateLimit,
  evaluateClientWaitlistRateLimit,
  getCachedClientIpHash,
  getClientActiveUpcomingBookings,
  getLocalTodayStr,
  getOrCreateDeviceFingerprint,
  isValidClientBookingPhone,
  prefetchClientIpHash,
  recordClientBookingAttempt,
  recordClientWaitlistAttempt,
} from '../utils/antiSpam';
import { getLiveQueueBookings } from './AdminEnterprisePanels';
import type { AssistantBookingState } from '../utils/assistantLocalGuide';
import { SalonRulesCard } from './SalonRulesCard';

interface BookingSectionProps {
  pricingResult: PricingEngineResult;
  colorConfig?: HairColorConfig;
  onChangeColorConfig?: (cfg: HairColorConfig) => void;
  proteinPrice?: number;
  selectedBarberId: string;
  onSelectBarberId: (barberId: string) => void;
  selectedServiceIds: string[];
  onToggleServiceId: (serviceId: string) => void;
  onSetServiceIds?: (serviceIds: string[]) => void;
  proteinGiftServiceId?: string;
  onSwapProteinGift?: (newServiceId: string) => void;
  onRemoveProteinGift?: () => void;
  onRestoreProteinGift?: () => void;
  noWaitRequested?: boolean;
  onToggleNoWaitRequested?: () => void;
  onBookingConfirmed?: (booking: AppointmentBooking) => void;
  onClientIdentified?: (phone: string) => void;
  onOpenTrackBooking?: (ticket: string) => void;
  isEmbeddedModal?: boolean;
  allowAdminBypass?: boolean;
  onRequestClose?: () => void;
  onBookingStateChange?: (state: AssistantBookingState) => void;
}

export const BookingSection: React.FC<BookingSectionProps> = ({
  pricingResult: _initialPricingResult,
  colorConfig: propColorConfig = { tone: 'grey_white', coverage: 'full' },
  onChangeColorConfig,
  proteinPrice = 200,
  selectedBarberId,
  onSelectBarberId,
  selectedServiceIds,
  onToggleServiceId,
  onSetServiceIds,
  proteinGiftServiceId: propProteinGiftServiceId,
  onSwapProteinGift,
  onRemoveProteinGift,
  onRestoreProteinGift,
  noWaitRequested: propNoWaitRequested,
  onToggleNoWaitRequested,
  onBookingConfirmed,
  onClientIdentified,
  onOpenTrackBooking,
  isEmbeddedModal = false,
  allowAdminBypass = false,
  onRequestClose,
  onBookingStateChange,
}) => {
  const { lang, t, isRtl } = useLanguage();
  const [timeFormatMode] = useTimeFormatMode();
  const [localColorConfig, setLocalColorConfig] = useState<HairColorConfig>(propColorConfig);
  const colorConfig = onChangeColorConfig ? propColorConfig : localColorConfig;
  const handleColorConfigChange = (next: HairColorConfig) => {
    if (onChangeColorConfig) {
      onChangeColorConfig(next);
    } else {
      setLocalColorConfig(next);
    }
  };
  const [localProteinGiftServiceId, setLocalProteinGiftServiceId] = useState<string>('haircut');
  const [localNoWaitRequested, setLocalNoWaitRequested] = useState<boolean>(true);
  const [step4Category, setStep4Category] = useState<string>('all');
  const [isStep4SummaryExpanded, setIsStep4SummaryExpanded] = useState<boolean>(false);
  const effectiveProteinGiftServiceId = propProteinGiftServiceId ?? localProteinGiftServiceId;
  const effectiveNoWaitRequested = propNoWaitRequested ?? localNoWaitRequested;
  const handleToggleNoWait = () => {
    if (onToggleNoWaitRequested) {
      onToggleNoWaitRequested();
    } else {
      setLocalNoWaitRequested((p) => !p);
    }
  };
  const salonSettings = useSalonProfileSettings();
  const liveSalonDisplayPhone = formatSalonDisplayPhone(salonSettings.salonPhone);
  const liveSalonWhatsappDigits = normalizeSalonWhatsappDigits(salonSettings.salonWhatsapp);

  // Auto-hydrate returning verified phone/name on the same device (external clients only)
  const initialRememberedPhoneRef = useRef<string>(
    (() => {
      if (allowAdminBypass) return '';
      const pairs = getRememberedVerifiedPairs();
      return pairs.length > 0 ? pairs[pairs.length - 1].phone : '';
    })()
  );

  // Form fields
  const [clientName, setClientName] = useState(() =>
    allowAdminBypass ? '' : getRememberedClientName()
  );
  const [clientPhone, setClientPhone] = useState(() => initialRememberedPhoneRef.current);
  const [clientEmail, setClientEmail] = useState('');
  const [date, setDate] = useState(() => getInitialBookingDate());
  const [timeSlot, setTimeSlot] = useState('');
  const [notes, setNotes] = useState('');
  const [drinkPreference, setDrinkPreference] = useState('');
  const [customFieldValues, setCustomFieldValues] = useState<Record<string, string | boolean>>({});
  const [expandedPaymentMethodId, setExpandedPaymentMethodId] = useState<string | null>(null);
  const [cihReceiptName, setCihReceiptName] = useState('');
  const [cihReceiptPreview, setCihReceiptPreview] = useState('');
  const [cihReceiptUploadedAt, setCihReceiptUploadedAt] = useState('');

  const bookingTrackingConfig = useBookingAndTrackingConfig();
  const fieldConfigByKey = React.useMemo(() => {
    const map = new Map<string, BookingFormFieldConfig>();
    bookingTrackingConfig.bookingFields.forEach((f) => map.set(f.key, f));
    return map;
  }, [bookingTrackingConfig.bookingFields]);
  const clientNameFieldCfg = fieldConfigByKey.get('clientName');
  const clientPhoneFieldCfg = fieldConfigByKey.get('clientPhone');
  const barberFieldCfg = fieldConfigByKey.get('barberSelection');
  const dateTimeFieldCfg = fieldConfigByKey.get('dateTimeSelection');
  const serviceFieldCfg = fieldConfigByKey.get('serviceSelection');
  const drinkFieldCfg = fieldConfigByKey.get('drinkPreference');
  const notesFieldCfg = fieldConfigByKey.get('clientNotes');
  const emailFieldCfg = fieldConfigByKey.get('clientEmail');
  const visibleCustomFields = React.useMemo(
    () => bookingTrackingConfig.bookingFields.filter((f) => f.isCustom && f.visible),
    [bookingTrackingConfig.bookingFields]
  );
  const visibleBookingBanners = React.useMemo(
    () =>
      bookingTrackingConfig.bookingBanners.filter(
        (b) =>
          b.visible &&
          (resolveConfigText(b.title, lang).trim().length > 0 ||
            resolveConfigText(b.message, lang).trim().length > 0)
      ),
    [bookingTrackingConfig.bookingBanners, lang]
  );
  const visiblePaymentMethods = React.useMemo(
    () => bookingTrackingConfig.paymentMethods.filter((m) => m.visible),
    [bookingTrackingConfig.paymentMethods]
  );

  // Device & hashed IP anti-spam identifiers (never block offline)
  const [deviceFingerprint] = useState<string>(() => getOrCreateDeviceFingerprint());
  const [clientIpHash, setClientIpHash] = useState<string | undefined>(() => getCachedClientIpHash());

  // Live Firestore Sync for Bookings, Barber Schedules, Profiles, Reviews & CRM Loyalty/Ban checks
  const [liveBookings, setLiveBookings] = useState<AppointmentBooking[]>(() => getAllBookings());
  const barberRoster = useBarberRoster();
  const barberSchedules = useBarberSchedules();
  const barberProfiles = useBarberProfiles();
  const mergedTeam = React.useMemo(
    () => getMergedBarbers(barberProfiles, barberRoster),
    [barberProfiles, barberRoster]
  );
  const crmClientsMap = useCrmClients();
  const { reviews: firestoreReviews } = useFirestoreReviews();
  const [redeemingPointsTierId, setRedeemingPointsTierId] = useState<string | null>(null);
  const [customSelectedByBarber, setCustomSelectedByBarber] = useState<Record<string, string[]>>({});

  // Waitlist form state
  const [waitlistPreferredTime, setWaitlistPreferredTime] = useState('ANY');
  const [waitlistSubmitting, setWaitlistSubmitting] = useState(false);
  const [waitlistSuccess, setWaitlistSuccess] = useState(false);

  // 5-Step Client Booking Flow:
  // 1: Name, Phone & Verification, 2: Barber, 3: Date & Time, 4: Services, 5: Confirmation, Payment & Ticket
  const [currentStep, setCurrentStep] = useState<1 | 2 | 3 | 4 | 5>(1);
  const [stepDirection, setStepDirection] = useState<'next' | 'prev'>('next');
  const [verificationCode, setVerificationCode] = useState<string>(() =>
    generateBookingVerificationCode()
  );
  const isWhatsappConfirmActive =
    !allowAdminBypass && salonSettings.whatsappBookingConfirmEnabled !== false;

  // Ticket modal state
  const [createdBooking, setCreatedBooking] = useState<AppointmentBooking | null>(null);
  const [qrCodeDataUrl, setQrCodeDataUrl] = useState<string>('');
  const [copiedTicket, setCopiedTicket] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<{
    services?: string;
    date?: string;
    timeSlot?: string;
    clientName?: string;
    clientPhone?: string;
    submit?: string;
  }>({});
  const [isDownloading, setIsDownloading] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showNotifConsentModal, setShowNotifConsentModal] = useState(false);
  const [notifSubscribedForTicket, setNotifSubscribedForTicket] = useState(false);
  const [ticketNotifResult, setTicketNotifResult] = useState<ResilientNotificationResult | null>(null);
  const [stepNotifBusy, setStepNotifBusy] = useState(false);
  const hasPromptedNotifRef = useRef(false);

  // Returning Client Quick Recognition & Immediate CRM Sync Refs
  const [clientMode, setClientMode] = useState<'first_time' | 'returning'>(() =>
    !allowAdminBypass && initialRememberedPhoneRef.current ? 'returning' : 'first_time'
  );
  const [isReturningLookupOpen, setIsReturningLookupOpen] = useState(false);
  const [isBarberSwitcherOpen, setIsBarberSwitcherOpen] = useState(false);
  const [recognizedClient, setRecognizedClient] = useState<RecognizedClientData | null>(null);
  const [showRecognizedHistory, setShowRecognizedHistory] = useState(false);
  const hasManuallyEditedNameRef = useRef(false);
  const lastAutoRecognizedPhoneRef = useRef('');
  const lastEarlySavedKeyRef = useRef('');
  const verifiedReturningPhoneRef = useRef(
    allowAdminBypass ? '' : normalizeMoroccanPhoneDigits(initialRememberedPhoneRef.current)
  );
  const submittedWaitlistKeysRef = useRef<Set<string>>(new Set());

  // Busy slot switcher & collapsible 3-option Step 3 state (details collapsed until tapped)
  const [inspectedBusySlot, setInspectedBusySlot] = useState<string | null>(null);
  const [timeOptionMode, setTimeOptionMode] = useState<'earliest' | 'specific' | 'waitlist'>('earliest');
  const [expandedTimeOption, setExpandedTimeOption] = useState<'earliest' | 'specific' | 'waitlist' | null>(null);
  const [wantCihOnlinePayment, setWantCihOnlinePayment] = useState(false);
  const [showStep2Extras, setShowStep2Extras] = useState(false);
  const [showStep2PriceBreakdown, setShowStep2PriceBreakdown] = useState(false);
  const [showStep2Privacy, setShowStep2Privacy] = useState(false);
  const [showStep3Extras, setShowStep3Extras] = useState(false);
  const [acceptedSalonRules, setAcceptedSalonRules] = useState<boolean>(false);
  const [rulesModalOpen, setRulesModalOpen] = useState<boolean>(false);

  // Client Credit Dispute / Inquiry & Settlement Choice ("يخلص ولا يفك من الكريدي") form state (non-blocking inside credit alert)
  const [creditDisputeOpen, setCreditDisputeOpen] = useState(false);
  const [creditDisputeText, setCreditDisputeText] = useState('');
  const [creditDisputeBusy, setCreditDisputeBusy] = useState(false);
  const [creditDisputeSentForPhone, setCreditDisputeSentForPhone] = useState<string>('');
  const [settlementOptionOpen, setSettlementOptionOpen] = useState(false);
  const [settlementAction, setSettlementAction] = useState<CreditSettlementActionType>('pay');
  const [settlementTargetBarberId, setSettlementTargetBarberId] = useState<string>('all');
  const [settlementAmountInput, setSettlementAmountInput] = useState('');
  const [settlementNoteInput, setSettlementNoteInput] = useState('');
  const [settlementBusy, setSettlementBusy] = useState(false);
  const [settlementSentForPhone, setSettlementSentForPhone] = useState<string>('');

  const bookingCardRef = useRef<HTMLDivElement>(null);
  const ticketCardRef = useRef<HTMLDivElement>(null);
  const servicesSectionRef = useRef<HTMLDivElement>(null);
  const dateInputRef = useRef<HTMLInputElement>(null);
  const timeSlotSectionRef = useRef<HTMLDivElement>(null);
  const nameInputRef = useRef<HTMLInputElement>(null);
  const phoneInputRef = useRef<HTMLInputElement>(null);
  const waitlistNameRef = useRef<HTMLInputElement>(null);
  const waitlistPhoneRef = useRef<HTMLInputElement>(null);

  const BOOKING_SESSION_DURATION_SECONDS = 300;
  const [sessionSecondsLeft, setSessionSecondsLeft] = useState<number>(BOOKING_SESSION_DURATION_SECONDS);
  const sessionDeadlineRef = useRef<number>(Date.now() + BOOKING_SESSION_DURATION_SECONDS * 1000);
  const isSubmittingRef = useRef<boolean>(false);
  isSubmittingRef.current = isSubmitting;

  const bumpBookingSessionActivity = React.useCallback(() => {
    if (createdBooking) return;
    sessionDeadlineRef.current = Date.now() + BOOKING_SESSION_DURATION_SECONDS * 1000;
    setSessionSecondsLeft((prev) =>
      prev === BOOKING_SESSION_DURATION_SECONDS ? prev : BOOKING_SESSION_DURATION_SECONDS
    );
  }, [createdBooking]);

  const handleManualSessionRefresh = React.useCallback(() => {
    sessionDeadlineRef.current = Date.now() + BOOKING_SESSION_DURATION_SECONDS * 1000;
    setSessionSecondsLeft(BOOKING_SESSION_DURATION_SECONDS);
    void fetchAllBookingsOnce()
      .then((items) => setLiveBookings(items))
      .catch(() => {});
    showToast(
      pickLang(lang, {
        ar: 'تم تحديث الأوقات المتاحة وتجديد مدة الجلسة',
        fr: 'Créneaux actualisés et session prolongée',
        amz: 'ⵉⵜⵜⵓⵙⵎⴰⵢⵏⵓ ⵡⴰⴽⵓⴷ ⵏ ⵜⵖⵉⵎⵉⵜ ⴷ ⵉⵣⵎⴰⵣ',
        en: 'Open slots refreshed and session extended',
        es: 'Turnos actualizados y sesión renovada',
        zh: '已刷新可用时段并延长会话',
        pt: 'Horários atualizados e sessão prolongada',
        de: 'Freie Zeiten aktualisiert und Sitzung verlängert',
        hi: 'उपलब्ध स्लॉट रीफ़्रेश किए गए और सत्र बढ़ाया गया',
      }),
      '',
      'info'
    );
  }, [lang]);

  const handleAutoSessionRefresh = React.useCallback(() => {
    const horizon = resolveEffectiveBookingHorizonDays(
      salonSettings,
      barberSchedules[selectedBarberId]
    );
    setDate(getInitialBookingDate(horizon, barberSchedules, liveBookings, selectedBarberId));
    setTimeSlot('');
    setTimeOptionMode('earliest');
    setExpandedTimeOption(null);
    setInspectedBusySlot(null);
    setFieldErrors({});
    setVerificationCode(generateBookingVerificationCode());
    setCurrentStep(1);
    sessionDeadlineRef.current = Date.now() + BOOKING_SESSION_DURATION_SECONDS * 1000;
    setSessionSecondsLeft(BOOKING_SESSION_DURATION_SECONDS);
    void fetchAllBookingsOnce()
      .then((items) => setLiveBookings(items))
      .catch(() => {});
    showToast(
      pickLang(lang, {
        ar: 'تم تحديث جلسة الحجز تلقائياً لضمان دقة المواعيد المتاحة',
        fr: 'Session actualisée automatiquement pour garantir les créneaux disponibles',
        amz: 'ⵉⵜⵜⵓⵙⵎⴰⵢⵏⵓ ⵓⵙⵔⵓⵙ ⵙ ⵜⵡⵓⵔⵎⴰⵏⵜ ⵉ ⵜⵖⵍⵙⵜ ⵏ ⵉⵣⵎⴰⵣ',
        en: 'Booking session auto-refreshed to keep open slots up to date',
        es: 'Sesión actualizada automáticamente para mantener los turnos al día',
        zh: '预约会话已自动刷新以确保时段准确',
        pt: 'Sessão de reserva atualizada automaticamente para manter os horários exatos',
        de: 'Buchungssitzung automatisch aktualisiert, um freie Zeiten aktuell zu halten',
        hi: 'उपलब्ध समय सटीक रखने के लिए बुकिंग सत्र स्वतः रीफ़्रेश हो गया',
      }),
      '',
      'info'
    );
  }, [salonSettings, barberSchedules, selectedBarberId, liveBookings, lang]);

  const autoSessionRefreshRef = useRef(handleAutoSessionRefresh);
  autoSessionRefreshRef.current = handleAutoSessionRefresh;

  useEffect(() => {
    if (createdBooking) return;
    sessionDeadlineRef.current = Date.now() + BOOKING_SESSION_DURATION_SECONDS * 1000;
    setSessionSecondsLeft(BOOKING_SESSION_DURATION_SECONDS);
    if (currentStep === 5 && !allowAdminBypass) {
      void fetchAllBookingsOnce()
        .then((items) => setLiveBookings(items))
        .catch(() => {});
    }
  }, [currentStep, createdBooking, allowAdminBypass]);

  useEffect(() => {
    if (createdBooking) return;
    const intervalId = window.setInterval(() => {
      const remaining = Math.ceil((sessionDeadlineRef.current - Date.now()) / 1000);
      if (remaining <= 0) {
        if (isSubmittingRef.current) {
          sessionDeadlineRef.current = Date.now() + 60 * 1000;
          setSessionSecondsLeft(60);
          return;
        }
        autoSessionRefreshRef.current();
        return;
      }
      setSessionSecondsLeft(remaining);
    }, 1000);
    return () => window.clearInterval(intervalId);
  }, [createdBooking]);

  useEffect(() => {
    const unsub = subscribeToBookings((items) => setLiveBookings(items));
    return () => unsub();
  }, []);

  useEffect(() => {
    let active = true;
    void prefetchClientIpHash().then((hash) => {
      if (active && hash) setClientIpHash(hash);
    });
    return () => {
      active = false;
    };
  }, []);

  const shopPricingConfig = useShopPricingConfig();
  const loyaltyConfig = useLoyaltyConfig();
  const caisseEntries = useCaisseEntries();
  const manualCredits = useManualClientCredits();
  const selectedBarber = mergedTeam.find((b) => b.id === selectedBarberId) || mergedTeam[0];
  const barberNameLocalized = selectedBarber.name[lang] || selectedBarber.name.fr;

  const selectedBarberProfile = barberProfiles[selectedBarber.id as CaisseBarberId];

  const effectiveHiddenServiceIds = React.useMemo(
    () => getEffectiveHiddenServiceIds(shopPricingConfig, selectedBarberProfile),
    [shopPricingConfig, selectedBarberProfile]
  );
  const effectiveBundles = React.useMemo(
    () => getEffectiveBundlesForBarber(shopPricingConfig, selectedBarberProfile),
    [shopPricingConfig, selectedBarberProfile]
  );
  const effectiveStandaloneNoWaitRules = React.useMemo(
    () => getEffectiveStandaloneNoWaitRules(shopPricingConfig),
    [shopPricingConfig]
  );
  const effectiveUpsellConfig = React.useMemo(
    () => getEffectiveUpsellConfig(shopPricingConfig),
    [shopPricingConfig]
  );
  const resolvedEffectivePricing = React.useMemo(
    () =>
      resolveEffectiveServicePrices({
        dateStr: date,
        shopConfig: shopPricingConfig,
        barberProfile: selectedBarberProfile,
      }),
    [date, shopPricingConfig, selectedBarberProfile]
  );

  const liveBasePricing = React.useMemo(
    () =>
      calculateCartPricing({
        selectedIds: selectedServiceIds,
        colorConfig,
        proteinPrice,
        lang,
        effectiveServicePrices: resolvedEffectivePricing.priceMap,
        colorTierPrices: resolvedEffectivePricing.colorTierPrices,
        hairColorLockedBySpecialRule: resolvedEffectivePricing.hairColorLockedBySpecialRule,
        specialRuleLabel: resolvedEffectivePricing.activeSpecialRuleLabels[0],
        hiddenServiceIds: effectiveHiddenServiceIds,
        serviceBundles: effectiveBundles,
        standaloneNoWaitRules: effectiveStandaloneNoWaitRules,
        noWaitRequested: effectiveNoWaitRequested,
        proteinGiftServiceId: effectiveProteinGiftServiceId,
      }),
    [
      selectedServiceIds,
      colorConfig,
      proteinPrice,
      lang,
      resolvedEffectivePricing,
      effectiveHiddenServiceIds,
      effectiveBundles,
      effectiveStandaloneNoWaitRules,
      effectiveNoWaitRequested,
      effectiveProteinGiftServiceId,
    ]
  );

  const handleStep4SwapProteinGift = (newServiceId: string) => {
    if (onSwapProteinGift) {
      onSwapProteinGift(newServiceId);
      return;
    }
    const oldGiftId = localProteinGiftServiceId !== 'removed' ? localProteinGiftServiceId : null;
    const nextIds = (oldGiftId ? selectedServiceIds.filter((id) => id !== oldGiftId) : [...selectedServiceIds]);
    if (!nextIds.includes(newServiceId)) nextIds.push(newServiceId);
    if (onSetServiceIds) {
      onSetServiceIds(nextIds);
    } else {
      if (oldGiftId && selectedServiceIds.includes(oldGiftId) && oldGiftId !== newServiceId) {
        onToggleServiceId(oldGiftId);
      }
      if (!selectedServiceIds.includes(newServiceId)) {
        onToggleServiceId(newServiceId);
      }
    }
    setLocalProteinGiftServiceId(newServiceId);
  };

  const handleStep4RemoveProteinGift = () => {
    if (onRemoveProteinGift) {
      onRemoveProteinGift();
      return;
    }
    if (localProteinGiftServiceId !== 'removed' && selectedServiceIds.includes(localProteinGiftServiceId)) {
      if (onSetServiceIds) {
        onSetServiceIds(selectedServiceIds.filter((id) => id !== localProteinGiftServiceId));
      } else {
        onToggleServiceId(localProteinGiftServiceId);
      }
    }
    setLocalProteinGiftServiceId('removed');
  };

  const handleStep4RestoreProteinGift = () => {
    if (onRestoreProteinGift) {
      onRestoreProteinGift();
      return;
    }
    if (!selectedServiceIds.includes('haircut')) {
      if (onSetServiceIds) {
        onSetServiceIds([...selectedServiceIds, 'haircut']);
      } else {
        onToggleServiceId('haircut');
      }
    }
    setLocalProteinGiftServiceId('haircut');
  };

  // Auto-include configured gift service ("هدية") when Haircut + Beard combo is selected (skipped if Protein gift is active)
  const hasHaircutBeardCombo =
    selectedServiceIds.includes('haircut') &&
    selectedServiceIds.includes('beard') &&
    !selectedServiceIds.includes('protein') &&
    !effectiveHiddenServiceIds.includes('haircut') &&
    !effectiveHiddenServiceIds.includes('beard');

  const configuredComboGiftId = React.useMemo(
    () =>
      resolveGiftWithHaircutBeardServiceId(
        shopPricingConfig,
        selectedBarberProfile,
        resolvedEffectivePricing.priceMap
      ),
    [shopPricingConfig, selectedBarberProfile, resolvedEffectivePricing.priceMap]
  );

  const prevHaircutBeardComboRef = useRef(false);
  useEffect(() => {
    const wasActive = prevHaircutBeardComboRef.current;
    prevHaircutBeardComboRef.current = hasHaircutBeardCombo;
    if (!wasActive && hasHaircutBeardCombo && configuredComboGiftId) {
      if (!selectedServiceIds.includes(configuredComboGiftId)) {
        if (onSetServiceIds) {
          onSetServiceIds([...selectedServiceIds, configuredComboGiftId]);
        } else {
          onToggleServiceId(configuredComboGiftId);
        }
        if (currentStep === 4) {
          const giftDef = BASE_SERVICES.find((s) => s.id === configuredComboGiftId);
          const giftTitle = giftDef ? giftDef.name[lang] || giftDef.name.ar : configuredComboGiftId;
          showToast(
            pickLang(lang, {
              ar: `🎁 تمت إضافة هدية مجانية تلقائياً: ${giftTitle}`,
              fr: `🎁 Cadeau offert ajouté automatiquement : ${giftTitle}`,
              amz: `🎁 ⵜⴻⵜⵜⵓⵔⵏⴰ ⵜⵉⴽⴽⵉ ⴼⴰⴱⵓⵔ : ${giftTitle}`,
              en: `🎁 Free gift automatically added: ${giftTitle}`,
              es: `🎁 Regalo incluido automáticamente: ${giftTitle}`,
              zh: `🎁 已自动添加免费赠礼：${giftTitle}`,
              pt: `🎁 Brinde gratuito adicionado automaticamente: ${giftTitle}`,
              de: `🎁 Kostenloses Geschenk automatisch hinzugefügt: ${giftTitle}`,
              hi: `🎁 मुफ़्त उपहार स्वतः जोड़ा गया: ${giftTitle}`,
            }),
            '',
            'success'
          );
        }
      }
    }
  }, [
    hasHaircutBeardCombo,
    configuredComboGiftId,
    selectedServiceIds,
    onSetServiceIds,
    onToggleServiceId,
    currentStep,
    lang,
  ]);

  // Extra personal services added by this barber beyond canonical BASE_SERVICES
  const barberExtraServices = React.useMemo(
    () =>
      getBarberSelectableServices(
        selectedBarber.id as CaisseBarberId,
        barberProfiles,
        shopPricingConfig,
        date
      ).filter((s) => !BASE_SERVICES.some((b) => b.id === s.id)),
    [selectedBarber.id, barberProfiles, shopPricingConfig, date]
  );

  const activeExtraSelectedIds = React.useMemo(
    () =>
      (customSelectedByBarber[selectedBarber.id] || []).filter((id) =>
        barberExtraServices.some((s) => s.id === id)
      ),
    [customSelectedByBarber, selectedBarber.id, barberExtraServices]
  );

  const handleToggleExtraService = (srvId: string) => {
    setCustomSelectedByBarber((prev) => {
      const current = prev[selectedBarber.id] || [];
      const next = current.includes(srvId)
        ? current.filter((id) => id !== srvId)
        : [...current, srvId];
      return { ...prev, [selectedBarber.id]: next };
    });
  };

  const extraCartItems: SelectedCartItem[] = React.useMemo(
    () =>
      activeExtraSelectedIds
        .map((id) => barberExtraServices.find((s) => s.id === id))
        .filter((s): s is NonNullable<typeof s> => Boolean(s))
        .map((s) => {
          const fallbackEn = s.nameEn || s.nameFr || s.nameAr;
          return {
            serviceId: s.id,
            name: pickLang(lang, {
              ar: s.nameAr,
              amz: s.nameAr,
              fr: s.nameFr || s.nameAr,
              en: fallbackEn,
              es: fallbackEn,
              zh: fallbackEn,
              pt: fallbackEn,
              de: fallbackEn,
              hi: fallbackEn,
            }),
            category: 'custom' as const,
            originalPrice: s.priceMAD,
            finalPrice: s.priceMAD,
          };
        }),
    [activeExtraSelectedIds, barberExtraServices, lang]
  );

  const effectiveCartItems: SelectedCartItem[] = React.useMemo(
    () => [...liveBasePricing.items, ...extraCartItems],
    [liveBasePricing.items, extraCartItems]
  );

  const extraSubtotal = extraCartItems.reduce((sum, item) => sum + item.finalPrice, 0);
  const effectiveServicesFinalTotal = liveBasePricing.finalTotal + extraSubtotal;
  const effectiveServicesOriginalSubtotal = liveBasePricing.originalSubtotal + extraSubtotal;
  const effectiveTotalSavings = liveBasePricing.totalSavings;
  const effectiveSelectedCount =
    selectedServiceIds.filter((id) => !effectiveHiddenServiceIds.includes(id)).length +
    activeExtraSelectedIds.length;

  const totalSelectedMinutes = React.useMemo(() => {
    const baseMins = liveBasePricing.items.reduce((sum, item) => {
      if (item.serviceId === 'no-wait-fee' || item.isLockedNoWaitFee) return sum;
      const baseSrv = BASE_SERVICES.find((s) => s.id === item.serviceId);
      const resolvedDur =
        resolvedEffectivePricing.durationMap[item.serviceId] ??
        baseSrv?.durationMinutes ??
        20;
      return sum + resolvedDur;
    }, 0);
    const extraMins = activeExtraSelectedIds.reduce((sum, id) => {
      const found = barberExtraServices.find((s) => s.id === id);
      return sum + (found?.durationMinutes || 30);
    }, 0);
    return baseMins + extraMins;
  }, [
    liveBasePricing.items,
    resolvedEffectivePricing.durationMap,
    activeExtraSelectedIds,
    barberExtraServices,
  ]);

  // Effective booking horizon & unrestricted duration-aware availability evaluation
  const effectiveHorizonDays = resolveEffectiveBookingHorizonDays(
    salonSettings,
    barberSchedules[selectedBarber.id]
  );
  const todayLocalStr = getLocalTodayString();
  const maxBookingDateStr = getMaxBookingDateStr(todayLocalStr, effectiveHorizonDays);

  const dayAvailability = evaluateBarberDayAvailability(
    selectedBarber.id,
    date,
    barberSchedules,
    liveBookings,
    totalSelectedMinutes
  );

  // Earliest open working date + first available slot for the chosen barber
  const earliestAvailableSlot = React.useMemo<{
    dateStr: string;
    timeSlot: string;
    openSlotsCount: number;
  } | null>(() => {
    const [sy, sm, sd] = todayLocalStr.split('-').map(Number);
    const cursor =
      Number.isFinite(sy) && Number.isFinite(sm) && Number.isFinite(sd)
        ? new Date(sy, sm - 1, sd, 12, 0, 0)
        : new Date();

    for (let i = 0; i <= effectiveHorizonDays; i++) {
      const y = cursor.getFullYear();
      const m = String(cursor.getMonth() + 1).padStart(2, '0');
      const d = String(cursor.getDate()).padStart(2, '0');
      const candStr = `${y}-${m}-${d}`;
      if (!isDateWithinBookingHorizon(candStr, todayLocalStr, effectiveHorizonDays)) {
        break;
      }
      const candAvail = evaluateBarberDayAvailability(
        selectedBarber.id,
        candStr,
        barberSchedules,
        liveBookings,
        totalSelectedMinutes
      );
      if (
        !candAvail.isPastDay &&
        !candAvail.isSalonClosedDay &&
        !candAvail.isBarberOffDay &&
        candAvail.availableSlots.length > 0
      ) {
        return {
          dateStr: candStr,
          timeSlot: candAvail.availableSlots[0],
          openSlotsCount: candAvail.availableSlots.length,
        };
      }
      cursor.setDate(cursor.getDate() + 1);
    }
    return null;
  }, [
    todayLocalStr,
    effectiveHorizonDays,
    selectedBarber.id,
    barberSchedules,
    liveBookings,
    totalSelectedMinutes,
  ]);

  // Evaluate availability for all barbers on the chosen date (used for Step 2 open counters & Step 3 available-barber switcher)
  const allBarbersAvailability = React.useMemo(() => {
    const map: Record<string, ReturnType<typeof evaluateBarberDayAvailability>> = {};
    mergedTeam.forEach((b) => {
      map[b.id] = evaluateBarberDayAvailability(
        b.id,
        date,
        barberSchedules,
        liveBookings,
        totalSelectedMinutes
      );
    });
    return map;
  }, [date, barberSchedules, liveBookings, totalSelectedMinutes, mergedTeam]);

  // Clear inspected busy slot when date changes or barber changes
  useEffect(() => {
    setInspectedBusySlot(null);
  }, [date, selectedBarber.id]);

  // Synchronize selected date & slot strictly with salon working hours, barber off-days/breaks,
  // configured booking horizon, and remaining future slots (never silently overwrite Step 4/5 review).
  useEffect(() => {
    if (createdBooking || currentStep > 3) {
      return;
    }

    const isWithinHorizon = isDateWithinBookingHorizon(date, todayLocalStr, effectiveHorizonDays);

    if (allowAdminBypass) {
      if (!timeSlot || timeSlot === 'FLEXIBLE') {
        const fallbackSlot =
          earliestAvailableSlot?.timeSlot ||
          dayAvailability.availableSlots[0] ||
          STANDARD_DAY_SLOTS[0] ||
          '16:00';
        setTimeSlot(fallbackSlot);
      }
      return;
    }

    if (timeOptionMode === 'waitlist') {
      return;
    }

    if (timeOptionMode === 'earliest') {
      if (earliestAvailableSlot) {
        if (date !== earliestAvailableSlot.dateStr) {
          setDate(earliestAvailableSlot.dateStr);
        }
        if (timeSlot !== earliestAvailableSlot.timeSlot) {
          setTimeSlot(earliestAvailableSlot.timeSlot);
        }
      } else if (timeSlot) {
        setTimeSlot('');
      }
      return;
    }

    // Specific time selection mode
    if (!isWithinHorizon) {
      if (earliestAvailableSlot) {
        setDate(earliestAvailableSlot.dateStr);
        setTimeSlot(earliestAvailableSlot.timeSlot);
      }
      return;
    }

    if (dayAvailability.availableSlots.length > 0) {
      if (!inspectedBusySlot && (!timeSlot || timeSlot === 'FLEXIBLE' || !dayAvailability.availableSlots.includes(timeSlot))) {
        setTimeSlot(dayAvailability.availableSlots[0]);
      }
    } else if (!inspectedBusySlot && timeSlot === 'FLEXIBLE') {
      setTimeSlot('');
    }
  }, [
    allowAdminBypass,
    createdBooking,
    currentStep,
    date,
    todayLocalStr,
    selectedBarber.id,
    effectiveHorizonDays,
    earliestAvailableSlot,
    dayAvailability.availableSlots.join(','),
    timeSlot,
    timeOptionMode,
    inspectedBusySlot,
  ]);

  // Clear service error automatically when at least one service is picked
  useEffect(() => {
    if (effectiveSelectedCount > 0 && fieldErrors.services) {
      setFieldErrors((prev) => ({ ...prev, services: undefined }));
    }
  }, [effectiveSelectedCount]);

  // Real-time CRM recognition & outstanding credit check across ALL barbers for entered client phone
  const cleanDigits = normalizeMoroccanPhoneDigits(clientPhone);
  const outstandingPhoneCredit = React.useMemo(
    () =>
      cleanDigits.length >= 6
        ? computeOutstandingCreditsForPhone(
            clientPhone,
            caisseEntries,
            manualCredits,
            barberRoster
          )
        : null,
    [cleanDigits, clientPhone, caisseEntries, manualCredits, barberRoster]
  );

  useEffect(() => {
    setCreditDisputeOpen(false);
    setSettlementOptionOpen(false);
  }, [cleanDigits]);

  const handleSubmitCreditDispute = async () => {
    if (!outstandingPhoneCredit?.hasCredit) return;
    const msg = creditDisputeText.trim();
    if (!msg) {
      showToast(
        pickLang(lang, {
          ar: 'اكتب توضيحك أو سؤالك حول الكريدي أولاً',
          fr: 'Veuillez saisir votre remarque ou question d’abord',
          amz: 'ⴰⵔⴰ ⵜⴰⵏⵏⴰⵢⵜ ⵏⵏⴽ ⵜⴰⵣⵡⴰⵔⴰ',
          en: 'Please enter your question or objection first',
          es: 'Escribe tu consulta u objeción primero',
          zh: '请先输入您关于赊账的说明或疑问',
          pt: 'Escreva primeiro a sua dúvida ou observação sobre o crédito',
          de: 'Bitte geben Sie zuerst Ihre Frage oder Anmerkung zum Guthaben ein',
          hi: 'कृपया पहले उधार के बारे में अपना सवाल या विवरण लिखें',
        }),
        '',
        'warning'
      );
      return;
    }
    const creditorSummary =
      outstandingPhoneCredit.creditorBreakdowns
        .map((c) => `${c.creditorLabel} (${c.amountMAD} MAD)`)
        .join(' · ') || 'صالون بومليك';
    const primaryBarberCreditor = outstandingPhoneCredit.creditorBreakdowns.find(
      (c) => c.barberId && c.barberId !== 'hassan'
    )?.barberId;

    setCreditDisputeBusy(true);
    try {
      await submitClientCreditDispute({
        clientName:
          clientName.trim() ||
          recognizedClient?.clientName ||
          outstandingPhoneCredit.matchedClientNames[0] ||
          'زبون',
        clientPhone: clientPhone.trim() || recognizedClient?.clientPhone || cleanDigits,
        totalOwedSnapshotMAD: outstandingPhoneCredit.totalOwedMAD,
        creditorSummary,
        message: msg,
        targetBarberId: primaryBarberCreditor,
      });
      setCreditDisputeSentForPhone(cleanDigits);
      setCreditDisputeText('');
      setCreditDisputeOpen(false);
      showToast(
        pickLang(lang, {
          ar: 'تم إرسال اعتراضك / استفسارك بنجاح ✓',
          fr: 'Votre demande a été envoyée ✓',
          amz: 'ⵜⵜⵓⵣⵏ ⵜⴱⵔⴰⵜ ⵏⵏⴽ ✓',
          en: 'Your credit inquiry was sent ✓',
          es: 'Tu consulta fue enviada ✓',
          zh: '您的赊账咨询/异议已成功发送 ✓',
          pt: 'A sua consulta/observação foi enviada ✓',
          de: 'Ihre Rückfrage wurde erfolgreich gesendet ✓',
          hi: 'आपका उधार संबंधी प्रश्न सफलतापूर्वक भेज दिया गया ✓',
        }),
        pickLang(lang, {
          ar: 'يمكنك إكمال الحجز بشكل عادي الآن.',
          fr: 'Vous pouvez poursuivre votre réservation normalement.',
          amz: 'ⵜⵣⵎⵔⴷ ⴰⴷ ⵜⴽⵎⵎⵍⴷ ⴰⵙⵉⵀⴰⵔ ⵏⵏⴽ.',
          en: 'You may continue completing your booking normally.',
          es: 'Puedes continuar tu reserva con normalidad.',
          zh: '您现在可以正常继续完成预约。',
          pt: 'Pode continuar a concluir a sua reserva normalmente.',
          de: 'Sie können Ihre Buchung nun normal abschließen.',
          hi: 'अब आप सामान्य रूप से अपनी बुकिंग पूरी कर सकते हैं।',
        }),
        'success'
      );
    } catch (err) {
      console.error('Failed to submit credit dispute:', err);
    } finally {
      setCreditDisputeBusy(false);
    }
  };

  const handleSubmitClientSettlementChoice = async () => {
    if (!outstandingPhoneCredit?.hasCredit) return;
    const selectedBreakdown =
      settlementTargetBarberId !== 'all'
        ? outstandingPhoneCredit.creditorBreakdowns.find(
            (b) => (b.barberId || b.creditorKey) === settlementTargetBarberId
          )
        : undefined;
    const maxTargetAmount = selectedBreakdown
      ? selectedBreakdown.amountMAD
      : outstandingPhoneCredit.totalOwedMAD;
    const amountVal = Math.max(
      0,
      Number(settlementAmountInput) || maxTargetAmount
    );
    if (amountVal <= 0) return;

    const resolvedName =
      clientName.trim() ||
      recognizedClient?.clientName ||
      outstandingPhoneCredit.matchedClientNames[0] ||
      'زبون';
    const resolvedPhone =
      clientPhone.trim() || recognizedClient?.clientPhone || cleanDigits;

    setSettlementBusy(true);
    try {
      await submitCreditSettlementRequest({
        sourceType: 'aggregate',
        barberId: selectedBreakdown?.barberId,
        barberName: selectedBreakdown?.creditorLabel,
        clientName: resolvedName,
        clientPhone: resolvedPhone,
        actionType: settlementAction,
        originalRemainingMAD: maxTargetAmount,
        requestedAmountMAD: amountVal,
        note: settlementNoteInput.trim() || undefined,
        submittedBy: resolvedName,
        submittedRole: 'client',
      });
      setSettlementSentForPhone(cleanDigits);
      setSettlementOptionOpen(false);
      setSettlementAmountInput('');
      setSettlementNoteInput('');
      showToast(
        settlementAction === 'pay'
          ? pickLang(lang, {
              ar: 'تم إرسال طلب خلاص الكريدي للمشرف العام ✓',
              fr: 'Demande de règlement envoyée au superviseur ✓',
              amz: 'ⵜⵜⵓⵣⵏ ⵜⵓⵜⵜⵔⴰ ⵏ ⵓⴼⵔⵓ ✓',
              en: 'Credit payment request sent to supervisor ✓',
              es: 'Solicitud de pago enviada al supervisor ✓',
              zh: '赊账还款申请已发送给主管 ✓',
              pt: 'Pedido de pagamento do crédito enviado ao supervisor ✓',
              de: 'Zahlungsanfrage für Guthaben an den Leiter gesendet ✓',
              hi: 'उधार भुगतान अनुरोध पर्यवेक्षक को भेजा गया ✓',
            })
          : pickLang(lang, {
              ar: 'تم إرسال طلب فك الكريدي للمشرف العام ✓',
              fr: 'Demande d’apurement envoyée au superviseur ✓',
              amz: 'ⵜⵜⵓⵣⵏ ⵜⵓⵜⵜⵔⴰ ⵏ ⵓⵙⵎⵙⴰⵙⴰ ✓',
              en: 'Credit clearance request sent to supervisor ✓',
              es: 'Solicitud de ajuste enviada al supervisor ✓',
              zh: '赊账结清申请已发送给主管 ✓',
              pt: 'Pedido de liquidação do crédito enviado ao supervisor ✓',
              de: 'Ausgleichsanfrage an den Leiter gesendet ✓',
              hi: 'उधार निपटान अनुरोध पर्यवेक्षक को भेजा गया ✓',
            }),
        pickLang(lang, {
          ar: 'يمكنك إكمال الحجز بشكل عادي الآن.',
          fr: 'Vous pouvez poursuivre votre réservation normalement.',
          amz: 'ⵜⵣⵎⵔⴷ ⴰⴷ ⵜⴽⵎⵎⵍⴷ ⴰⵙⵉⵀⴰⵔ ⵏⵏⴽ.',
          en: 'You may continue completing your booking normally.',
          es: 'Puedes continuar tu reserva con normalidad.',
          zh: '您现在可以正常继续完成预约。',
          pt: 'Pode continuar a concluir a sua reserva normalmente.',
          de: 'Sie können Ihre Buchung nun normal abschließen.',
          hi: 'अब आप सामान्य रूप से अपनी बुकिंग पूरी कर सकते हैं।',
        }),
        'success'
      );
    } catch (err) {
      console.error('Failed to submit credit settlement choice:', err);
    } finally {
      setSettlementBusy(false);
    }
  };

  const renderClientCreditAlertCard = (compactMode = false) => {
    if (!outstandingPhoneCredit?.hasCredit) return null;
    const isSentForThisPhone = creditDisputeSentForPhone === cleanDigits;
    const isSettlementSent = settlementSentForPhone === cleanDigits;
    return (
      <div className="p-3 rounded-xl bg-orange-50 dark:bg-orange-950/50 border border-orange-300 dark:border-orange-500/50 text-orange-900 dark:text-orange-200 text-xs space-y-2.5">
        <div className="flex items-start justify-between gap-2.5">
          <div className="flex items-start gap-2 min-w-0">
            <AlertCircle className="w-4 h-4 text-orange-600 dark:text-orange-400 flex-shrink-0 mt-0.5" />
            <div className="space-y-1 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-black">
                  {pickLang(lang, {
                    ar: `تنبيه كريدي مسجل على هذا الرقم (${outstandingPhoneCredit.totalOwedMAD} MAD)`,
                    fr: `Crédit / reste impayé détecté sur ce numéro (${outstandingPhoneCredit.totalOwedMAD} MAD)`,
                    amz: `ⵜⴰⵎⴰⵜⴰⵔⵜ ⵏ ⵓⴽⵔⵉⴷⵉ ⴰⵇⴱⵓⵔ (${outstandingPhoneCredit.totalOwedMAD} MAD)`,
                    en: `Outstanding Credit Alert on This Phone (${outstandingPhoneCredit.totalOwedMAD} MAD)`,
                    es: `Alerta de crédito pendiente en este número (${outstandingPhoneCredit.totalOwedMAD} MAD)`,
                    zh: `该号码有未结清赊账 (${outstandingPhoneCredit.totalOwedMAD} MAD)`,
                    pt: `Crédito pendente associado a este número (${outstandingPhoneCredit.totalOwedMAD} MAD)`,
                    de: `Offener Saldo für diese Nummer (${outstandingPhoneCredit.totalOwedMAD} MAD)`,
                    hi: `इस फ़ोन नंबर पर बकाया उधार (${outstandingPhoneCredit.totalOwedMAD} MAD)`,
                  })}
                </span>
                {outstandingPhoneCredit.nearestCreditDate && (
                  <span
                    dir="ltr"
                    className="inline-flex items-center px-2 py-0.5 rounded-md bg-white/85 dark:bg-black/45 border border-orange-200 dark:border-orange-500/40 text-[10px] font-mono font-bold text-orange-800 dark:text-orange-200"
                  >
                    📅 {outstandingPhoneCredit.nearestCreditDate}
                  </span>
                )}
              </div>
              {!compactMode && (
                <p className="text-[11px] font-medium opacity-90">
                  {pickLang(lang, {
                    ar: 'هذا الرصيد مرتبط برقم هاتفك في الصالون ويظهر مع جميع الحلاقين. يمكنك إتمام حجزك بشكل عادي وتسوية الباقي عند حضورك.',
                    fr: 'Ce solde est lié à votre numéro au salon quel que soit le barbier choisi. Vous pouvez confirmer votre RDV normalement et régler sur place.',
                    amz: 'ⴰⴽⵔⵉⴷⵉ ⴰⴷ ⵉⵜⵜⵓⵣⵎⵎⴻⵎ ⵉ ⵓⵟⵟⵓⵏ ⵏⵏⴽ ⴳ ⵓⵙⴰⵍⵓⵏ ⵎⴰⵕⵕⴰ. ⵜⵣⵎⵔⴷ ⴰⴷ ⵜⵙⵏⵜⵎⴷ ⴰⵙⵉⵀⴰⵔ ⵏⵏⴽ.',
                    en: 'This balance is tied to your phone across the salon regardless of which barber you choose. You may still complete your booking normally.',
                    es: 'Este saldo está vinculado a tu teléfono en todo el salón independientemente del barbero elegido. Puedes continuar tu reserva.',
                    zh: '此余额绑定您在门店的手机号，适用于所有理发师。您可照常完成预约并于到店时结清。',
                    pt: 'Este saldo está associado ao seu telefone em todo o salão, independentemente do barbeiro escolhido. Pode concluir a sua reserva normalmente.',
                    de: 'Dieser Saldo ist salonweit unabhängig vom gewählten Friseur mit Ihrer Telefonnummer verknüpft. Sie können ganz normal buchen.',
                    hi: 'यह शेष राशि आपके फ़ोन नंबर से पूरे सैलून में जुड़ी है, चाहे आप कोई भी नाई चुनें। आप सामान्य रूप से बुकिंग पूरी कर सकते हैं।',
                  })}
                </p>
              )}

              {/* Multi-Barber Debt Notice (when phone owes 2 or more barbers) OR single-barber breakdown */}
              {outstandingPhoneCredit.creditorBreakdowns.length >= 2 ? (
                <div className="mt-1.5 p-2.5 rounded-lg bg-amber-100/80 dark:bg-amber-950/60 border border-amber-400/80 dark:border-amber-500/50 space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-1.5 text-[11px] font-black text-amber-950 dark:text-amber-100">
                    <span>
                      {pickLang(lang, {
                        ar: `تنبيه: لديك كريدي موزع على ${outstandingPhoneCredit.creditorBreakdowns.length} حلاقين (تفصيل كل حلاق):`,
                        fr: `Avis : crédit réparti chez ${outstandingPhoneCredit.creditorBreakdowns.length} barbiers (détail par barbier) :`,
                        amz: `ⵜⴰⵎⴰⵜⴰⵔⵜ: ⵉⵍⵍⴰ ⵓⴽⵔⵉⴷⵉ ⵖⵓⵔ ${outstandingPhoneCredit.creditorBreakdowns.length} ⵏ ⵉⵎⵥⵕⴰⵏ:`,
                        en: `Notice: You have credit owed across ${outstandingPhoneCredit.creditorBreakdowns.length} barbers (per-barber total):`,
                        es: `Aviso: Tienes crédito pendiente con ${outstandingPhoneCredit.creditorBreakdowns.length} barberos (detalle por barbero):`,
                        zh: `提示：您在 ${outstandingPhoneCredit.creditorBreakdowns.length} 位理发师处有赊账明细：`,
                        pt: `Aviso: Tem crédito distribuído por ${outstandingPhoneCredit.creditorBreakdowns.length} barbeiros (por barbeiro):`,
                        de: `Hinweis: Offener Saldo bei ${outstandingPhoneCredit.creditorBreakdowns.length} Friseuren (pro Friseur):`,
                        hi: `सूचना: आपका उधार ${outstandingPhoneCredit.creditorBreakdowns.length} नाइयों में बँटा है (प्रत्येक का विवरण):`,
                      })}
                    </span>
                    <span dir="ltr" className="font-mono font-black text-orange-800 dark:text-orange-200">
                      {outstandingPhoneCredit.totalOwedMAD} MAD
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                    {outstandingPhoneCredit.creditorBreakdowns.map((cred) => (
                      <div
                        key={cred.creditorKey}
                        className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-md bg-white/95 dark:bg-zinc-950/75 border border-amber-300/80 dark:border-amber-500/40 text-[11px]"
                      >
                        <span className="font-bold text-zinc-900 dark:text-zinc-100 truncate">
                          {cred.creditorLabel}
                        </span>
                        <span
                          dir="ltr"
                          className="font-mono font-black text-orange-700 dark:text-orange-300 shrink-0 tabular-nums"
                        >
                          {cred.amountMAD} MAD
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                outstandingPhoneCredit.creditorBreakdowns.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                    <span className="text-[10px] font-black text-orange-800 dark:text-orange-300">
                      {pickLang(lang, {
                        ar: 'الجهة المستحقة:',
                        fr: 'Dû à :',
                        amz: 'ⵉⵜⵜⵓⴼⴽⴰ ⵉ:',
                        en: 'Owed to:',
                        es: 'Adeudado a:',
                        zh: '应付对象：',
                        pt: 'Devido a:',
                        de: 'Offen bei:',
                        hi: 'देय:',
                      })}
                    </span>
                    {outstandingPhoneCredit.creditorBreakdowns.map((cred) => (
                      <span
                        key={cred.creditorKey}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white/90 dark:bg-black/50 border border-orange-200 dark:border-orange-500/40 text-[11px] font-bold text-orange-900 dark:text-orange-100"
                      >
                        <span>{cred.creditorLabel}</span>
                        <span dir="ltr" className="font-mono font-black text-orange-700 dark:text-orange-300">
                          ({cred.amountMAD} MAD)
                        </span>
                      </span>
                    ))}
                  </div>
                )
              )}
            </div>
          </div>
          <bdi
            dir="ltr"
            className="inline-block px-2.5 py-1 rounded-lg bg-orange-600 text-white font-mono font-black text-xs shrink-0 tabular-nums"
          >
            {outstandingPhoneCredit.totalOwedMAD} MAD
          </bdi>
        </div>

        {/* Non-blocking Credit Settlement Choice ("يخلص ولا يفك من الكريدي") & Dispute Action */}
        <div className="pt-2 border-t border-orange-200/80 dark:border-orange-500/30 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            {isSettlementSent ? (
              <span className="text-[11px] font-bold text-emerald-700 dark:text-emerald-300 flex items-center gap-1">
                <Check className="w-3.5 h-3.5" />
                <span>تم إرسال طلبك (يخلص/يفك الكريدي) للمشرف العام بنجاح ✓</span>
              </span>
            ) : isSentForThisPhone ? (
              <span className="text-[11px] font-bold text-emerald-700 dark:text-emerald-300 flex items-center gap-1">
                <Check className="w-3.5 h-3.5" />
                <span>
                  {pickLang(lang, {
                    ar: 'تم إرسال استفسارك/اعتراضك للإدارة والحلاق لمراجعته ✓',
                    fr: 'Votre réclamation/question a été transmise à l’équipe ✓',
                    amz: 'ⵜⵜⵓⵣⵏ ⵜⴰⵏⵏⴰⵢⵜ ⵏⵏⴽ ✓',
                    en: 'Inquiry sent to salon management for review ✓',
                    es: 'Tu consulta ha sido enviada al salón ✓',
                    zh: '您的疑问已发送至门店团队审核 ✓',
                    pt: 'A sua dúvida foi enviada à equipa do salão ✓',
                    de: 'Anfrage an das Salon-Team gesendet ✓',
                    hi: 'आपका प्रश्न समीक्षा के लिए सैलून प्रबंधन को भेजा गया ✓',
                  })}
                </span>
              </span>
            ) : (
              <span className="text-[10px] text-orange-800/85 dark:text-orange-200/80 font-medium">
                {pickLang(lang, {
                  ar: 'بإمكانك اختيار خلاص أو فك الكريدي أو إرسال استفسار بدون تعطيل الحجز:',
                  fr: 'Régler/apurer le crédit ou poser une question sans bloquer le RDV :',
                  amz: 'ⵜⵣⵎⵔⴷ ⴰⴷ ⵜⵙⵜⵉⴷ ⴰⴼⵔⵓ ⵏⵖ ⴰⵙⵇⵙⵉ:',
                  en: 'Choose to pay/clear credit or send an inquiry without blocking booking:',
                  es: 'Elige pagar/ajustar o consultar sin bloquear tu cita:',
                  zh: '您可以选择还款/结清或发送咨询，不会影响预约：',
                  pt: 'Pode escolher pagar/liquidar ou enviar uma dúvida sem bloquear a reserva:',
                  de: 'Zahlung/Ausgleich wählen oder Anfrage senden, ohne die Buchung zu blockieren:',
                  hi: 'बुकिंग रोके बिना उधार चुकाना/निपटाना या प्रश्न भेजना चुनें:',
                })}
              </span>
            )}

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setSettlementOptionOpen((prev) => !prev);
                  setCreditDisputeOpen(false);
                  if (!settlementAmountInput) {
                    setSettlementAmountInput(String(outstandingPhoneCredit.totalOwedMAD));
                  }
                }}
                className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-black text-[11px] transition-colors cursor-pointer"
              >
                {settlementOptionOpen
                  ? pickLang(lang, {
                      ar: 'إغلاق',
                      fr: 'Fermer',
                      amz: 'ⵇⵇⵏ',
                      en: 'Close',
                      es: 'Cerrar',
                      zh: '关闭',
                      pt: 'Fechar',
                      de: 'Schließen',
                      hi: 'बंद करें',
                    })
                  : 'يخلص ولا يفك من الكريدي'}
              </button>

              <button
                type="button"
                onClick={() => {
                  setCreditDisputeOpen((prev) => !prev);
                  setSettlementOptionOpen(false);
                }}
                className="px-2.5 py-1 rounded-lg bg-white dark:bg-zinc-900 border border-orange-300 dark:border-orange-500/50 text-orange-800 dark:text-orange-200 font-bold text-[11px] hover:bg-orange-100 dark:hover:bg-orange-950/60 transition-colors cursor-pointer"
              >
                {creditDisputeOpen
                  ? pickLang(lang, {
                      ar: 'إغلاق',
                      fr: 'Fermer',
                      amz: 'ⵇⵇⵏ',
                      en: 'Close',
                      es: 'Cerrar',
                      zh: '关闭',
                      pt: 'Fechar',
                      de: 'Schließen',
                      hi: 'बंद करें',
                    })
                  : pickLang(lang, {
                      ar: 'اعتراض أو استفسار على الكريدي',
                      fr: 'Contester ou poser une question',
                      amz: 'ⴰⵙⵙⵓⵎⵔ ⵏⵖ ⴰⵙⵇⵙⵉ ⵖⴼ ⵓⴽⵔⵉⴷⵉ',
                      en: 'Dispute or Inquire About Credit',
                      es: 'Impugnar o consultar crédito',
                      zh: '对赊账提出异议或咨询',
                      pt: 'Contestar ou perguntar sobre o crédito',
                      de: 'Guthaben prüfen oder rückfragen',
                      hi: 'उधार पर आपत्ति या पूछताछ करें',
                    })}
              </button>
            </div>
          </div>

          {settlementOptionOpen && (
            <div className="p-2.5 rounded-lg bg-white/95 dark:bg-zinc-950/90 border border-emerald-200 dark:border-emerald-500/40 space-y-2">
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => setSettlementAction('pay')}
                  className={`py-1.5 px-2 rounded-lg font-black text-[11px] border cursor-pointer ${
                    settlementAction === 'pay'
                      ? 'bg-emerald-600 text-white border-emerald-600'
                      : 'bg-stone-50 dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 border-stone-200 dark:border-zinc-700'
                  }`}
                >
                  {pickLang(lang, {
                    ar: 'أداء الكريدي (دفع)',
                    fr: 'Régler le crédit (paiement)',
                    amz: 'ⴰⴼⵔⴰ ⵏ ⵓⴽⵔⵉⴷⵉ',
                    en: 'Pay Credit Balance',
                    es: 'Pagar saldo pendiente',
                    zh: '付款结清赊账',
                    pt: 'Pagar saldo em aberto',
                    de: 'Guthaben begleichen',
                    hi: 'उधार भुगतान करें',
                  })}
                </button>
                <button
                  type="button"
                  onClick={() => setSettlementAction('clear')}
                  className={`py-1.5 px-2 rounded-lg font-black text-[11px] border cursor-pointer ${
                    settlementAction === 'clear'
                      ? 'bg-amber-600 text-white border-amber-600'
                      : 'bg-stone-50 dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 border-stone-200 dark:border-zinc-700'
                  }`}
                >
                  {pickLang(lang, {
                    ar: 'تسوية الكريدي (فكّان)',
                    fr: 'Demander clôture / remise',
                    amz: 'ⴰⵙⵙⵎⴷ ⵏ ⵓⴽⵔⵉⴷⵉ',
                    en: 'Request Credit Clearance',
                    es: 'Solicitar ajuste de saldo',
                    zh: '申请核销结清',
                    pt: 'Solicitar quitação',
                    de: 'Ausgleich anfordern',
                    hi: 'उधार निपटान अनुरोध',
                  })}
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {outstandingPhoneCredit.creditorBreakdowns.length > 1 && (
                  <select
                    value={settlementTargetBarberId}
                    onChange={(e) => setSettlementTargetBarberId(e.target.value)}
                    className="bg-stone-50 dark:bg-zinc-900 border border-stone-200 dark:border-zinc-700 rounded-lg px-2.5 py-1.5 text-xs text-zinc-900 dark:text-white font-bold"
                  >
                    <option value="all">
                      {pickLang(lang, {
                        ar: `جميع الحلاقين (${outstandingPhoneCredit.totalOwedMAD} MAD)`,
                        fr: `Tous les barbiers (${outstandingPhoneCredit.totalOwedMAD} MAD)`,
                        amz: `ⵎⴰⵕⵕⴰ ⵉⵎⴽⵔⴰⴹⵏ (${outstandingPhoneCredit.totalOwedMAD} MAD)`,
                        en: `All Barbers (${outstandingPhoneCredit.totalOwedMAD} MAD)`,
                        es: `Todos los barberos (${outstandingPhoneCredit.totalOwedMAD} MAD)`,
                        zh: `全部理发师 (${outstandingPhoneCredit.totalOwedMAD} MAD)`,
                        pt: `Todos os barbeiros (${outstandingPhoneCredit.totalOwedMAD} MAD)`,
                        de: `Alle Barbiere (${outstandingPhoneCredit.totalOwedMAD} MAD)`,
                        hi: `सभी नाई (${outstandingPhoneCredit.totalOwedMAD} MAD)`,
                      })}
                    </option>
                    {outstandingPhoneCredit.creditorBreakdowns.map((b) => (
                      <option key={b.creditorKey} value={b.barberId || b.creditorKey}>
                        {b.creditorLabel} ({b.amountMAD} MAD)
                      </option>
                    ))}
                  </select>
                )}

                <input
                  type="number"
                  min={1}
                  max={outstandingPhoneCredit.totalOwedMAD}
                  value={settlementAmountInput}
                  onChange={(e) => setSettlementAmountInput(e.target.value)}
                  placeholder={`${pickLang(lang, {
                    ar: 'المبلغ',
                    fr: 'Montant',
                    amz: 'ⴰⵜⵉⴳ',
                    en: 'Amount',
                    es: 'Importe',
                    zh: '金额',
                    pt: 'Valor',
                    de: 'Betrag',
                    hi: 'राशि',
                  })} (${getCurrencyBadgeLabel(lang)}): ${outstandingPhoneCredit.totalOwedMAD}`}
                  className="bg-stone-50 dark:bg-zinc-900 border border-stone-200 dark:border-zinc-700 rounded-lg px-2.5 py-1.5 text-xs font-mono font-bold text-zinc-900 dark:text-white"
                />
              </div>

              <input
                type="text"
                value={settlementNoteInput}
                onChange={(e) => setSettlementNoteInput(e.target.value)}
                placeholder={pickLang(lang, {
                  ar: 'ملاحظة اختيارية للإدارة (مثال: سأؤدي المبلغ عند الحضور)...',
                  fr: 'Note facultative (ex: je règlerai en arrivant au salon)...',
                  amz: 'ⵜⴰⵏⵏⴰⵢⵜ ⵜⴰⵎⴰⵢⵏⵓⵜ...',
                  en: 'Optional note (e.g., will pay upon arrival)...',
                  es: 'Nota opcional (ej. pagaré al llegar)...',
                  zh: '可选备注（例如：到店后支付）...',
                  pt: 'Nota opcional (ex.: pagarei na chegada)...',
                  de: 'Optionale Notiz (z. B. zahle bei Ankunft)...',
                  hi: 'वैकल्पिक नोट (जैसे: आने पर भुगतान करूंगा)...',
                })}
                className="w-full bg-stone-50 dark:bg-zinc-900 border border-stone-200 dark:border-zinc-700 rounded-lg px-2.5 py-1.5 text-xs text-zinc-900 dark:text-white"
              />

              <div className="flex items-center justify-end">
                <button
                  type="button"
                  disabled={settlementBusy}
                  onClick={handleSubmitClientSettlementChoice}
                  className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-black text-[11px] cursor-pointer disabled:opacity-60"
                >
                  {settlementBusy
                    ? '...'
                    : pickLang(lang, {
                        ar: 'إرسال الطلب للإدارة (بدون تعطيل الحجز) ✓',
                        fr: 'Envoyer la demande (sans bloquer le RDV) ✓',
                        amz: 'ⴰⵣⵏ ⵜⵓⵜⵜⵔⴰ (ⴱⵍⴰ ⴰⴱⴷⴷ) ✓',
                        en: 'Send Request (Keep Booking) ✓',
                        es: 'Enviar solicitud (mantener cita) ✓',
                        zh: '发送请求（保留当前预约）✓',
                        pt: 'Enviar pedido (manter marcação) ✓',
                        de: 'Anfrage senden (Buchung behalten) ✓',
                        hi: 'अनुरोध भेजें (बुकिंग जारी रखें) ✓',
                      })}
                </button>
              </div>
            </div>
          )}

          {creditDisputeOpen && (
            <div className="p-2.5 rounded-lg bg-white/95 dark:bg-zinc-950/90 border border-orange-200 dark:border-zinc-800 space-y-2">
              <textarea
                rows={2}
                value={creditDisputeText}
                onChange={(e) => setCreditDisputeText(e.target.value)}
                placeholder={pickLang(lang, {
                  ar: 'اشرح بإيجاز (مثال: سبق لي أن خلصت هذا المبلغ للحلاق، أو أريد توضيحاً حول المبلغ)...',
                  fr: 'Expliquez brièvement (ex: déjà réglé au barbier, ou demande de précision)...',
                  amz: 'ⵙⵙⴼⵔⵓ ⵙ ⵓⴳⵣⵣⵓⵍ...',
                  en: 'Briefly explain (e.g., already paid to the barber, or request clarification)...',
                  es: 'Explica brevemente (ej. ya pagado al barbero o solicitud de aclaración)...',
                  zh: '简要说明（例如：已向理发师付清，或需要核对金额）...',
                  pt: 'Explique brevemente (ex.: já pago ao barbeiro ou pedido de esclarecimento)...',
                  de: 'Kurz erklären (z. B. bereits beim Friseur bezahlt oder Rückfrage)...',
                  hi: 'संक्षेप में बताएं (जैसे: नाई को पहले ही भुगतान कर दिया है, या स्पष्टीकरण चाहिए)...',
                })}
                className="w-full bg-stone-50 dark:bg-zinc-900 border border-stone-200 dark:border-zinc-700 rounded-lg px-2.5 py-2 text-xs text-zinc-900 dark:text-white focus:outline-none focus:border-orange-500"
              />
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  disabled={creditDisputeBusy}
                  onClick={handleSubmitCreditDispute}
                  className="px-3 py-1.5 rounded-lg bg-orange-600 hover:bg-orange-500 text-white font-black text-[11px] flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                >
                  <span>
                    {creditDisputeBusy
                      ? '...'
                      : pickLang(lang, {
                          ar: 'إرسال الاستفسار بدون تعطيل الحجز',
                          fr: 'Envoyer sans bloquer le RDV',
                          amz: 'ⴰⵣⵏ ⵜⴰⵏⵏⴰⵢⵜ',
                          en: 'Send Inquiry (Keep Booking)',
                          es: 'Enviar sin bloquear la cita',
                          zh: '发送咨询（保留预约）',
                          pt: 'Enviar dúvida (manter reserva)',
                          de: 'Anfrage senden (Buchung behalten)',
                          hi: 'पूछताछ भेजें (बुकिंग जारी रखें)',
                        })}
                  </span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    );
  };
  const crmProfile =
    cleanDigits.length >= 8 ? findCrmProfileByPhone(clientPhone, crmClientsMap) : undefined;
  const clientBookingsForPhone =
    cleanDigits.length >= 8
      ? liveBookings.filter((b) => normalizeMoroccanPhoneDigits(b.clientPhone) === cleanDigits)
      : [];
  const pastVisitsCount =
    cleanDigits.length >= 8 ? getVerifiedVisitsCount(clientBookingsForPhone, crmProfile) : 0;
  const pointsSummary =
    cleanDigits.length >= 8
      ? computeClientPointsSummary(
          pastVisitsCount,
          crmProfile,
          clientBookingsForPhone,
          loyaltyConfig,
          resolvedEffectivePricing.priceMap
        )
      : null;
  const isClientBanned = Boolean(crmProfile?.isBanned);
  const isPhoneVerifiedForAutofill = React.useMemo(() => {
    if (allowAdminBypass) return true;
    if (cleanDigits.length < 8) return false;
    return (
      verifiedReturningPhoneRef.current === cleanDigits ||
      hasVerifiedDevicePairForPhone(clientPhone)
    );
  }, [allowAdminBypass, cleanDigits, clientPhone]);

  const nextVisitNumber = pastVisitsCount + 1;
  const isFreeWashEligible =
    isPhoneVerifiedForAutofill &&
    cleanDigits.length >= 8 &&
    pastVisitsCount > 0 &&
    Math.floor(pastVisitsCount / 5) > (crmProfile?.freeWashesRedeemed ?? 0);

  // Returning-Client Recognition only activates when phone is verified via ReturningLookup (Phone+Ticket/QR) or local verified device pair
  useEffect(() => {
    if (cleanDigits.length < 8 || !isPhoneVerifiedForAutofill) {
      lastAutoRecognizedPhoneRef.current = '';
      if (recognizedClient) {
        const recognizedDigits = normalizeMoroccanPhoneDigits(recognizedClient.clientPhone);
        if (!cleanDigits || recognizedDigits !== cleanDigits || !isPhoneVerifiedForAutofill) {
          setRecognizedClient(null);
          setClientMode('first_time');
        }
      }
      return;
    }
    if (lastAutoRecognizedPhoneRef.current === cleanDigits) return;

    const sortedPast = [...clientBookingsForPhone].sort((a, b) =>
      String(b.createdAt || '').localeCompare(String(a.createdAt || ''))
    );
    const latestBooking = sortedPast[0];

    if (!crmProfile && !latestBooking) {
      return;
    }

    lastAutoRecognizedPhoneRef.current = cleanDigits;

    const matchedName =
      crmProfile?.clientName?.trim() || latestBooking?.clientName?.trim() || '';
    if (!hasManuallyEditedNameRef.current && !clientName.trim() && matchedName) {
      setClientName(matchedName);
    }
    if (!clientEmail.trim() && latestBooking?.clientEmail) {
      setClientEmail(latestBooking.clientEmail);
    }

    const nonCancelled = sortedPast.filter(
      (b) => b.status !== 'cancelled' && b.status !== 'rejected'
    );
    const preferredBarberId =
      nonCancelled[0]?.barberId || latestBooking?.barberId;

    const autoProfile: RecognizedClientData = {
      clientName: clientName.trim() || matchedName || 'Client',
      clientPhone: clientPhone.trim() || crmProfile?.phoneDisplay || latestBooking?.clientPhone || '',
      clientEmail: clientEmail.trim() || latestBooking?.clientEmail,
      preferredBarberId,
      verifiedVisits: Math.max(pastVisitsCount, crmProfile?.verifiedVisits ?? 0),
      loyaltyPoints: pointsSummary?.pointsBalance ?? crmProfile?.loyaltyPoints ?? 0,
      isVip: Boolean(crmProfile?.isVip),
      isBanned: Boolean(crmProfile?.isBanned),
      customDiscountMAD: crmProfile?.customDiscountMAD ?? 0,
      pastBookings: sortedPast,
    };

    setRecognizedClient(autoProfile);
    setClientMode('returning');
    if (
      preferredBarberId &&
      mergedTeam.some((b) => b.id === preferredBarberId) &&
      !recognizedClient
    ) {
      onSelectBarberId(preferredBarberId);
    }
    if (onClientIdentified && autoProfile.clientPhone) {
      onClientIdentified(autoProfile.clientPhone);
    }
  }, [
    cleanDigits,
    isPhoneVerifiedForAutofill,
    crmProfile,
    clientBookingsForPhone,
    pastVisitsCount,
    pointsSummary,
    clientName,
    clientEmail,
    clientPhone,
    mergedTeam,
    onSelectBarberId,
    onClientIdentified,
    recognizedClient,
  ]);

  const flushEarlyClientSave = React.useCallback(
    (overrideName?: string, overridePhone?: string) => {
      const targetName = String(overrideName ?? clientName).trim();
      const targetPhone = String(overridePhone ?? clientPhone).trim();
      const digits = normalizeMoroccanPhoneDigits(targetPhone);
      if (targetName.length < 2 || digits.length < 8) return;
      const dedupeKey = `${digits}|${targetName.toLowerCase()}`;
      if (lastEarlySavedKeyRef.current === dedupeKey) return;
      lastEarlySavedKeyRef.current = dedupeKey;
      void upsertEarlyClientDirectoryEntry({
        phone: targetPhone,
        clientName: targetName,
        crmMap: crmClientsMap,
      }).catch(() => {
        lastEarlySavedKeyRef.current = '';
      });
    },
    [clientName, clientPhone, crmClientsMap]
  );

  // Immediately persist valid client name & phone into Firestore CRM directory (debounced while typing)
  useEffect(() => {
    const trimmedName = clientName.trim();
    if (trimmedName.length < 2 || cleanDigits.length < 8) return;
    const timer = window.setTimeout(() => {
      flushEarlyClientSave(trimmedName, clientPhone);
    }, 550);
    return () => window.clearTimeout(timer);
  }, [clientName, clientPhone, cleanDigits, flushEarlyClientSave]);

  // Anti-spam active upcoming bookings cap (strictly max 1 active booking per phone unless Master Admin bypass)
  const activeClientUpcomingBookings = React.useMemo(
    () =>
      allowAdminBypass
        ? []
        : getClientActiveUpcomingBookings({
            bookings: liveBookings,
            todayStr: todayLocalStr,
            deviceFingerprint,
            clientIpHash,
            clientPhone,
          }),
    [allowAdminBypass, liveBookings, todayLocalStr, deviceFingerprint, clientIpHash, clientPhone]
  );
  const hasReachedBookingCap =
    !allowAdminBypass && activeClientUpcomingBookings.length >= MAX_ACTIVE_BOOKINGS_PER_CLIENT;

  // Live queue waiting visibility for today
  const selectedBarberTodayWaitingCount = React.useMemo(
    () => getLiveQueueBookings(liveBookings, todayLocalStr, 'master', 'all', selectedBarber.id).length,
    [liveBookings, todayLocalStr, selectedBarber.id]
  );
  const salonTodayWaitingCount = React.useMemo(
    () => getLiveQueueBookings(liveBookings, todayLocalStr, 'master', 'all', 'all').length,
    [liveBookings, todayLocalStr]
  );

  // Most recent non-cancelled booking for 1-tap Quick Rebook (only when identity is verified)
  const lastRebookableBooking = React.useMemo(() => {
    if (!isPhoneVerifiedForAutofill) return null;
    const pool =
      recognizedClient?.pastBookings && recognizedClient.pastBookings.length > 0
        ? recognizedClient.pastBookings
        : clientBookingsForPhone;
    if (!pool || pool.length === 0) return null;
    const sorted = [...pool].sort((a, b) =>
      String(b.createdAt || '').localeCompare(String(a.createdAt || ''))
    );
    return (
      sorted.find((b) => b.status !== 'cancelled' && b.status !== 'rejected') || sorted[0]
    );
  }, [isPhoneVerifiedForAutofill, recognizedClient, clientBookingsForPhone]);

  const handleQuickRebook = (sourceBooking: AppointmentBooking) => {
    const targetBarber =
      mergedTeam.find((b) => b.id === sourceBooking.barberId) || selectedBarber;
    onSelectBarberId(targetBarber.id);

    const targetProfile = barberProfiles[targetBarber.id as CaisseBarberId];
    const targetHiddenIds = getEffectiveHiddenServiceIds(shopPricingConfig, targetProfile);
    const selectableForTarget = getBarberSelectableServices(
      targetBarber.id as CaisseBarberId,
      barberProfiles,
      shopPricingConfig,
      date
    );

    const rawPrevIds = Array.from(
      new Set(
        (sourceBooking.cartItemsSummary || [])
          .map((item) => item.serviceId)
          .filter(Boolean)
      )
    );

    const nextBaseIds = rawPrevIds.filter(
      (id) => BASE_SERVICES.some((s) => s.id === id) && !targetHiddenIds.includes(id)
    );
    const nextExtraIds = rawPrevIds.filter((id) =>
      selectableForTarget.some(
        (s) => !BASE_SERVICES.some((b) => b.id === s.id) && s.id === id
      )
    );

    // Ensure at least one visible service is picked if previous booking only had legacy/hidden IDs
    const fallbackBaseId =
      nextBaseIds.length === 0 && nextExtraIds.length === 0
        ? getVisibleBaseServices(shopPricingConfig, targetProfile)[0]?.id
        : undefined;
    const finalBaseIds = fallbackBaseId ? [fallbackBaseId] : nextBaseIds;

    if (onSetServiceIds) {
      onSetServiceIds(finalBaseIds);
    } else {
      selectedServiceIds.forEach((id) => {
        if (!finalBaseIds.includes(id)) onToggleServiceId(id);
      });
      finalBaseIds.forEach((id) => {
        if (!selectedServiceIds.includes(id)) onToggleServiceId(id);
      });
    }

    setCustomSelectedByBarber((prev) => ({
      ...prev,
      [targetBarber.id]: nextExtraIds,
    }));
    setFieldErrors((prev) => ({ ...prev, services: undefined }));

    if (sourceBooking.clientName && !clientName.trim()) {
      setClientName(sourceBooking.clientName);
    }
    if (sourceBooking.clientPhone && !clientPhone.trim()) {
      setClientPhone(sourceBooking.clientPhone);
    }

    const targetBarberName = targetBarber.name[lang] || targetBarber.name.ar;
    showToast(
      pickLang(lang, {
        ar: 'تم اختيار نفس الحلاقة والحلاق ✓',
        fr: 'Même coupe & barbier sélectionnés ✓',
        amz: 'ⵉⵜⵜⵓⵙⵜⵉ ⵓⵎⴽⵕⴰⴹ ⴷ ⵜⵡⵓⵔⵉ ✓',
        en: 'Same haircut & barber selected ✓',
        es: 'Mismo corte y barbero seleccionados ✓',
        zh: '已选择相同的理发师和服务 ✓',
        pt: 'Mesmo corte e barbeiro selecionados ✓',
        de: 'Gleicher Schnitt & Friseur ausgewählt ✓',
        hi: 'वही हेयरकट और नाई चुने गए ✓',
      }),
      pickLang(lang, {
        ar: `${targetBarberName} — اختر الآن اليوم والساعة المناسبة`,
        fr: `${targetBarberName} — choisissez maintenant le jour et l’heure`,
        amz: `${targetBarberName} — ⴼⵔⵏ ⴰⵙⴰⴽⵓⴷ ⴷ ⵓⴽⵓⴷ`,
        en: `${targetBarberName} — now pick your date & time`,
        es: `${targetBarberName} — ahora elige día y hora`,
        zh: `${targetBarberName} — 现在请选择日期和时间`,
        pt: `${targetBarberName} — agora escolha o dia e a hora`,
        de: `${targetBarberName} — wählen Sie jetzt Datum & Uhrzeit`,
        hi: `${targetBarberName} — अब तारीख़ और समय चुनें`,
      }),
      'success'
    );

    setStepDirection('next');
    setCurrentStep(3);
    scrollToWizardTop();
  };

  const renderBookingCapBanner = () => {
    if (!hasReachedBookingCap) return null;
    const canShowCapTickets = isPhoneVerifiedForAutofill || allowAdminBypass;
    const ticketsList = canShowCapTickets
      ? activeClientUpcomingBookings.map((b) => b.ticketNumber).join(' • ')
      : '';
    return (
      <div
        role="alert"
        className="p-3.5 rounded-2xl bg-rose-50 dark:bg-rose-950/45 border border-rose-300 dark:border-rose-500/45 text-rose-900 dark:text-rose-200 text-xs space-y-2.5"
      >
        <div className="flex items-start gap-2.5">
          <Ban className="w-4 h-4 text-rose-600 dark:text-rose-400 flex-shrink-0 mt-0.5" />
          <div className="space-y-1 min-w-0">
            <div className="font-black">
              {pickLang(lang, {
                ar: 'لديك حالياً موعد نشط مسجل على هذا الرقم (الحد المسموح: موعد واحد نشط في كل مرة)',
                fr: 'Vous avez déjà 1 rendez-vous actif sur ce numéro (maximum 1 à la fois)',
                amz: 'ⵜⵍⴰⴷ ⵢⴰⴷ 1 ⵓⵙⵉⵀⴰⵔ ⵉⵕⵥⵎⵏ ⵖⴼ ⵓⵟⵟⵓⵏ ⴰⴷ (ⴰⵡⵜⵜⵓ: 1 ⴽⵓ ⵜⵉⴽⴽⵍⵜ)',
                en: 'You already have an active appointment on this phone (limit: 1 active booking at a time)',
                es: 'Ya tienes 1 cita activa con este teléfono (máximo 1 a la vez)',
                zh: '该手机号当前已有 1 个有效预约（每次限 1 个有效预约）',
                pt: 'Já tem 1 marcação ativa neste número (limite: 1 por vez)',
                de: 'Für diese Nummer besteht bereits ein aktiver Termin (Limit: 1 gleichzeitig)',
                hi: 'इस नंबर पर पहले से 1 सक्रिय बुकिंग मौजूद है (एक समय में अधिकतम 1)',
              })}
            </div>
            <p className="text-[11px] font-medium opacity-90 leading-relaxed">
              {pickLang(lang, {
                ar: 'لتفادي الحجوزات المكررة وضمان المواعيد للجميع، يمكنك إتمام موعدك الحالي أو إلغاؤه من صفحة التتبع قبل حجز موعد جديد.',
                fr: 'Pour éviter les doublons, veuillez honorer ou annuler votre réservation active depuis le suivi avant d’en créer une nouvelle.',
                amz: 'ⴰⴼⴰⴷ ⴰⴷ ⵓⵔ ⵉⵍⵉⵏ ⵉⵙⵉⵀⴰⵔⵏ ⵉⵜⵜⵓⵄⴰⵡⴷⵏ, ⴽⵎⵎⵍ ⵏⵖ ⵙⵔ ⴰⵙⵉⵀⴰⵔ ⵏⵏⴽ ⵉⵍⵍⴰⵏ.',
                en: 'To prevent duplicate bookings, please complete or cancel your existing active appointment in Ticket Tracking before booking another.',
                es: 'Para evitar reservas duplicadas, completa o cancela tu cita activa antes de crear otra.',
                zh: '为避免重复预约，请先完成或前往订单追踪取消当前有效预约。',
                pt: 'Para evitar reservas duplicadas, conclua ou cancele a sua marcação atual antes de criar outra.',
                de: 'Um Doppelbuchungen zu vermeiden, schließen Sie Ihren aktiven Termin ab oder stornieren Sie ihn zuerst in der Verfolgung.',
                hi: 'डुप्लीकेट बुकिंग से बचने के लिए नई बुकिंग से पहले अपनी वर्तमान बुकिंग पूरी करें या रद्द करें।',
              })}
            </p>
            {ticketsList && (
              <div className="text-[11px] font-mono font-bold text-rose-800 dark:text-rose-300" dir="ltr">
                {ticketsList}
              </div>
            )}
          </div>
        </div>
        {onOpenTrackBooking && (
          <button
            type="button"
            onClick={() =>
              onOpenTrackBooking(
                canShowCapTickets
                  ? activeClientUpcomingBookings[0]?.ticketNumber || ''
                  : clientPhone || ''
              )
            }
            className="w-full min-h-[38px] px-3 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-black text-xs flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
          >
            <Ticket className="w-3.5 h-3.5" />
            <span>
              {pickLang(lang, {
                ar: 'فتح التتبع لمراجعة أو إلغاء موعد حالي',
                fr: 'Ouvrir le suivi pour gérer / annuler un RDV',
                amz: 'ⵕⵥⵎ ⴰⴹⴼⴰⵕ ⵉ ⵓⵙⵡⵓⴷⴷⵓ ⵏ ⵓⵙⵉⵀⴰⵔ',
                en: 'Open Ticket Tracking to Review or Cancel',
                es: 'Abrir Seguimiento para Revisar o Cancelar',
                zh: '打开预约追踪以查看或取消',
                pt: 'Abrir acompanhamento para rever ou cancelar',
                de: 'Buchungsverfolgung öffnen (prüfen / stornieren)',
                hi: 'समीक्षा या रद्द करने के लिए टिकट ट्रैकिंग खोलें',
              })}
            </span>
          </button>
        )}
      </div>
    );
  };

  // Generate Unique Check-In QR Code whenever createdBooking changes
  useEffect(() => {
    if (createdBooking) {
      const qrPayload = buildBookingCheckInQrPayload({
        ticketNumber: createdBooking.ticketNumber,
        checkInToken: createdBooking.checkInToken,
        clientPhone: createdBooking.clientPhone,
      });
      QRCode.toDataURL(qrPayload, {
        width: 220,
        margin: 1,
        color: {
          dark: '#000000',
          light: '#ffffff',
        },
      })
        .then((url) => setQrCodeDataUrl(url))
        .catch((err) => console.error('QR code generation error:', err));
    } else {
      setQrCodeDataUrl('');
    }
  }, [createdBooking]);

  // Keep Step 5B Digital Ticket synced with Firestore serverTimestamp & live barber status updates
  useEffect(() => {
    if (!createdBooking) return;
    const liveMatch = liveBookings.find((b) => b.id === createdBooking.id);
    if (!liveMatch) return;
    if (
      liveMatch.status !== createdBooking.status &&
      !allowAdminBypass &&
      (liveMatch.status === 'confirmed' ||
        liveMatch.status === 'rescheduled' ||
        liveMatch.status === 'rejected' ||
        liveMatch.status === 'cancelled')
    ) {
      deliverBookingStatusAlertOnce(liveMatch, lang);
    }
    if (
      liveMatch.firestoreServerCreatedAt !== createdBooking.firestoreServerCreatedAt ||
      liveMatch.serverTimestampPending !== createdBooking.serverTimestampPending ||
      liveMatch.status !== createdBooking.status ||
      liveMatch.timeSlot !== createdBooking.timeSlot ||
      liveMatch.date !== createdBooking.date
    ) {
      setCreatedBooking(liveMatch);
    }
  }, [createdBooking, liveBookings, allowAdminBypass, lang]);

  const handleQuickSwitchBarber = (targetBarberId: string) => {
    setIsBarberSwitcherOpen(false);
    if (targetBarberId === selectedBarber.id) return;

    const targetBarberObj = mergedTeam.find((b) => b.id === targetBarberId);
    const targetBarberName = targetBarberObj
      ? targetBarberObj.name[lang] || targetBarberObj.name.fr
      : targetBarberId;

    onSelectBarberId(targetBarberId);
    setInspectedBusySlot(null);

    if (currentStep > 3 && !allowAdminBypass) {
      const hasSpecificTime = Boolean(timeSlot && timeSlot !== 'FLEXIBLE');
      const currentDayAvail = evaluateBarberDayAvailability(
        targetBarberId,
        date,
        barberSchedules,
        liveBookings,
        totalSelectedMinutes
      );
      const currentSlotStillValid =
        hasSpecificTime &&
        !currentDayAvail.isPastDay &&
        !currentDayAvail.isSalonClosedDay &&
        !currentDayAvail.isBarberOffDay &&
        currentDayAvail.availableSlots.includes(timeSlot);

      if (!currentSlotStillValid) {
        const targetHorizon = resolveEffectiveBookingHorizonDays(
          salonSettings,
          barberSchedules[targetBarberId]
        );
        const [sy, sm, sd] = todayLocalStr.split('-').map(Number);
        const cursor =
          Number.isFinite(sy) && Number.isFinite(sm) && Number.isFinite(sd)
            ? new Date(sy, sm - 1, sd, 12, 0, 0)
            : new Date();
        let nextDateStr = '';
        let nextTimeStr = '';

        for (let i = 0; i <= targetHorizon; i++) {
          const candStr = `${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(
            2,
            '0'
          )}-${String(cursor.getDate()).padStart(2, '0')}`;
          if (!isDateWithinBookingHorizon(candStr, todayLocalStr, targetHorizon)) break;
          const candAvail = evaluateBarberDayAvailability(
            targetBarberId,
            candStr,
            barberSchedules,
            liveBookings,
            totalSelectedMinutes
          );
          if (
            !candAvail.isPastDay &&
            !candAvail.isSalonClosedDay &&
            !candAvail.isBarberOffDay &&
            candAvail.availableSlots.length > 0
          ) {
            nextDateStr = candStr;
            nextTimeStr = candAvail.availableSlots[0];
            break;
          }
          cursor.setDate(cursor.getDate() + 1);
        }

        if (nextDateStr && nextTimeStr) {
          setDate(nextDateStr);
          setTimeSlot(nextTimeStr);
          const dispNextDate = formatDateDMY(nextDateStr);
          const dispNextTime = formatTimeHM(nextTimeStr);
          showToast(
            pickLang(lang, {
              ar: `تم تغيير الحلاق إلى ${targetBarberName} وتحديث الموعد لأقرب وقت متاح (${dispNextDate} · ${dispNextTime})`,
              fr: `Barbier changé pour ${targetBarberName} — créneau ajusté (${dispNextDate} · ${dispNextTime})`,
              amz: `ⵉⵜⵜⵓⵙⵏⴼⵍ ⵓⵎⴽⵕⴰⴹ ⵖⵔ ${targetBarberName} (${dispNextDate} · ${dispNextTime})`,
              en: `Switched to ${targetBarberName} — slot adjusted to ${dispNextDate} · ${dispNextTime}`,
              es: `Cambiado a ${targetBarberName} — horario ajustado (${dispNextDate} · ${dispNextTime})`,
              zh: `已切换理发师为 ${targetBarberName} — 已调整至最近时段 (${dispNextDate} · ${dispNextTime})`,
              pt: `Barbeiro alterado para ${targetBarberName} — horário ajustado (${dispNextDate} · ${dispNextTime})`,
              de: `Zu ${targetBarberName} gewechselt — Zeit angepasst (${dispNextDate} · ${dispNextTime})`,
              hi: `नाई बदलकर ${targetBarberName} किया गया — समय अपडेट (${dispNextDate} · ${dispNextTime})`,
            }),
            '',
            'info'
          );
          return;
        }
      }
    }

    showToast(
      pickLang(lang, {
        ar: `تم تغيير الحلاق إلى ${targetBarberName} ✓`,
        fr: `Barbier sélectionné : ${targetBarberName} ✓`,
        amz: `ⴰⵎⴽⵕⴰⴹ : ${targetBarberName} ✓`,
        en: `Barber switched to ${targetBarberName} ✓`,
        es: `Barbero cambiado a ${targetBarberName} ✓`,
        zh: `已切换理发师为 ${targetBarberName} ✓`,
        pt: `Barbeiro alterado para ${targetBarberName} ✓`,
        de: `Friseur gewechselt zu ${targetBarberName} ✓`,
        hi: `नाई ${targetBarberName} चुना गया ✓`,
      }),
      '',
      'success'
    );
  };

  // Calculate grand total after applying any active CRM / loyalty discount (strictly when verified)
  const crmCustomDiscount =
    isPhoneVerifiedForAutofill && crmProfile?.customDiscountMAD
      ? Math.min(effectiveServicesFinalTotal, crmProfile.customDiscountMAD)
      : 0;
  const grandTotal = Math.max(0, effectiveServicesFinalTotal - crmCustomDiscount);

  const scrollToWizardTop = () => {
    setTimeout(() => {
      bookingCardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }, 30);
  };

  const handlePickDayBeforeLowerPrice = () => {
    const compareTargetIds =
      selectedServiceIds.filter((id) => !effectiveHiddenServiceIds.includes(id)).length > 0
        ? selectedServiceIds
        : resolvedEffectivePricing.specialRuleAffectedServiceIds.length > 0
        ? resolvedEffectivePricing.specialRuleAffectedServiceIds
        : ['haircut'];

    const currentRefCart = calculateCartPricing({
      selectedIds: compareTargetIds,
      colorConfig,
      proteinPrice,
      lang,
      effectiveServicePrices: resolvedEffectivePricing.priceMap,
      colorTierPrices: resolvedEffectivePricing.colorTierPrices,
      hairColorLockedBySpecialRule: resolvedEffectivePricing.hairColorLockedBySpecialRule,
      specialRuleLabel: resolvedEffectivePricing.activeSpecialRuleLabels[0],
      hiddenServiceIds: effectiveHiddenServiceIds,
      serviceBundles: effectiveBundles,
      standaloneNoWaitRules: effectiveStandaloneNoWaitRules,
      noWaitRequested: effectiveNoWaitRequested,
      proteinGiftServiceId: effectiveProteinGiftServiceId,
    });
    const currentCompareTotal = currentRefCart.finalTotal;

    const parsed = date.split('-').map(Number);
    if (parsed.length !== 3 || parsed.some((n) => !Number.isFinite(n))) return;
    const cursor = new Date(parsed[0], parsed[1] - 1, parsed[2], 12, 0, 0);

    let foundDay: { dateStr: string; totalMAD: number } | null = null;
    for (let i = 1; i <= 45; i++) {
      cursor.setDate(cursor.getDate() - 1);
      const candStr = `${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, '0')}-${String(cursor.getDate()).padStart(2, '0')}`;
      if (candStr < todayLocalStr) break;

      const candAvail = evaluateBarberDayAvailability(
        selectedBarber.id,
        candStr,
        barberSchedules,
        liveBookings,
        totalSelectedMinutes
      );
      if (candAvail.isSalonClosedDay || candAvail.isBarberOffDay || candAvail.availableSlots.length === 0) {
        continue;
      }

      const candPricing = resolveEffectiveServicePrices({
        dateStr: candStr,
        shopConfig: shopPricingConfig,
        barberProfile: selectedBarberProfile,
      });
      const candCart = calculateCartPricing({
        selectedIds: compareTargetIds,
        colorConfig,
        proteinPrice,
        lang,
        effectiveServicePrices: candPricing.priceMap,
        colorTierPrices: candPricing.colorTierPrices,
        hairColorLockedBySpecialRule: candPricing.hairColorLockedBySpecialRule,
        specialRuleLabel: candPricing.activeSpecialRuleLabels[0],
        hiddenServiceIds: effectiveHiddenServiceIds,
        serviceBundles: effectiveBundles,
        standaloneNoWaitRules: effectiveStandaloneNoWaitRules,
        noWaitRequested: effectiveNoWaitRequested,
        proteinGiftServiceId: effectiveProteinGiftServiceId,
      });

      if (candCart.finalTotal < currentCompareTotal) {
        foundDay = { dateStr: candStr, totalMAD: candCart.finalTotal };
        break;
      }
    }

    if (foundDay) {
      setDate(foundDay.dateStr);
      setInspectedBusySlot(null);
      setFieldErrors((prev) => ({ ...prev, date: undefined, timeSlot: undefined }));
      if (currentStep !== 3) {
        setStepDirection(currentStep > 3 ? 'prev' : 'next');
        setCurrentStep(3);
      }
      showToast(
        pickLang(lang, {
          ar: `تم اختيار يوم ${formatDateDMY(foundDay.dateStr)} بثمن أقل (${foundDay.totalMAD} MAD) ✓`,
          fr: `Jour moins cher sélectionné : ${formatDateDMY(foundDay.dateStr)} (${foundDay.totalMAD} MAD) ✓`,
          amz: `ⵉⵜⵜⵓⵙⵜⵉ ⵡⴰⵙⵙ ⵙ ⵡⴰⵜⵉⴳ ⵉⴷⵔⵓⵙⵏ : ${formatDateDMY(foundDay.dateStr)} (${foundDay.totalMAD} MAD) ✓`,
          en: `Switched to earlier lower-price day: ${formatDateDMY(foundDay.dateStr)} (${foundDay.totalMAD} MAD) ✓`,
          es: `Día anterior con menor precio seleccionado: ${formatDateDMY(foundDay.dateStr)} (${foundDay.totalMAD} MAD) ✓`,
          zh: `已选择更优惠日期：${formatDateDMY(foundDay.dateStr)} (${foundDay.totalMAD} MAD) ✓`,
          pt: `Dia anterior mais económico selecionado: ${formatDateDMY(foundDay.dateStr)} (${foundDay.totalMAD} MAD) ✓`,
          de: `Günstigerer früherer Tag gewählt: ${formatDateDMY(foundDay.dateStr)} (${foundDay.totalMAD} MAD) ✓`,
          hi: `कम कीमत वाला पिछला दिन चुना गया: ${formatDateDMY(foundDay.dateStr)} (${foundDay.totalMAD} MAD) ✓`,
        }),
        '',
        'success'
      );
    } else {
      showToast(
        pickLang(lang, {
          ar: 'لا يوجد يوم سابق متاح بثمن أقل قبل هذا التاريخ',
          fr: 'Aucun jour antérieur disponible à tarif réduit avant cette date',
          amz: 'ⵓⵔ ⵉⵍⵍⵉ ⵡⴰⵙⵙ ⴷⴰⵜ ⵙ ⵡⴰⵜⵉⴳ ⵉⴷⵔⵓⵙⵏ',
          en: 'No earlier open day with a lower price found before this date',
          es: 'No hay ningún día anterior abierto con menor precio antes de esta fecha',
          zh: '该日期之前暂无更低价格的开放日期',
          pt: 'Não há nenhum dia anterior disponível com preço mais baixo antes desta data',
          de: 'Vor diesem Datum gibt es keinen früheren freien Tag mit niedrigerem Preis',
          hi: 'इस तारीख से पहले कम कीमत वाला कोई पिछला उपलब्ध दिन नहीं है',
        }),
        pickLang(lang, {
          ar: 'يمكنك اختيار يوم آخر بعد هذه المناسبة من التقويم.',
          fr: 'Vous pouvez choisir un autre jour après cette période.',
          amz: 'ⵜⵣⵎⵔⴷ ⴰⴷ ⵜⴼⵔⵏⴷ ⴰⵙⵙ ⵢⴰⴹⵏ.',
          en: 'You can choose another day after this occasion on the calendar.',
          es: 'Puedes elegir otro día después de esta fecha.',
          zh: '您可以在日历上选择此期间之后的其他日期。',
          pt: 'Pode escolher outro dia após esta ocasião no calendário.',
          de: 'Sie können im Kalender einen anderen Tag nach diesem Zeitraum wählen.',
          hi: 'आप कैलेंडर पर इस अवसर के बाद कोई अन्य दिन चुन सकते हैं।',
        }),
        'warning'
      );
    }
  };

  const handleChooseAnotherDay = () => {
    setTimeOptionMode('specific');
    setExpandedTimeOption('specific');
    if (currentStep !== 3) {
      setStepDirection(currentStep > 3 ? 'prev' : 'next');
      setCurrentStep(3);
    }
    setTimeout(() => {
      dateInputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      dateInputRef.current?.focus();
    }, 120);
  };

  const renderSpecialRulePricingNotice = (showSubtotal = false) => {
    if (resolvedEffectivePricing.activeSpecialRuleLabels.length === 0) return null;
    return (
      <div className="p-3 rounded-2xl bg-amber-50/90 dark:bg-amber-500/10 border border-amber-300/80 dark:border-amber-500/35 space-y-2.5 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-start gap-2 min-w-0">
            <Sparkles className="w-4 h-4 text-amber-600 dark:text-amber-400 flex-shrink-0 mt-0.5" />
            <div className="space-y-0.5 min-w-0">
              <div className="font-black text-amber-900 dark:text-amber-200">
                {pickLang(lang, {
                  ar: `تنبيه تسعيرة خاصة / العيد (${date}): ${resolvedEffectivePricing.activeSpecialRuleLabels.join(' • ')}`,
                  fr: `Tarif spécial / Aïd (${date}) : ${resolvedEffectivePricing.activeSpecialRuleLabels.join(' • ')}`,
                  amz: `ⴰⵜⵉⴳ ⵓⵣⵍⵉⴳ (${date}) : ${resolvedEffectivePricing.activeSpecialRuleLabels.join(' • ')}`,
                  en: `Special / Eid Day Pricing (${date}): ${resolvedEffectivePricing.activeSpecialRuleLabels.join(' • ')}`,
                  es: `Tarifa Especial / Eid (${date}): ${resolvedEffectivePricing.activeSpecialRuleLabels.join(' • ')}`,
                  zh: `特殊 / 节日定价 (${date})：${resolvedEffectivePricing.activeSpecialRuleLabels.join(' • ')}`,
                  pt: `Preços especiais / Eid (${date}): ${resolvedEffectivePricing.activeSpecialRuleLabels.join(' • ')}`,
                  de: `Sonder- / Feiertagspreise (${date}): ${resolvedEffectivePricing.activeSpecialRuleLabels.join(' • ')}`,
                  hi: `विशेष / ईद मूल्य (${date}): ${resolvedEffectivePricing.activeSpecialRuleLabels.join(' • ')}`,
                })}
              </div>
              <p className="text-[11px] text-amber-800/90 dark:text-amber-200/80 font-medium leading-snug">
                {pickLang(lang, {
                  ar: 'الأثمنة المعروضة في هذا اليوم تخضع لتعريفة المناسبة. يمكنك الحجز قبل هذه الفترة بثمن أقل أو اختيار يوم آخر.',
                  fr: 'Les tarifs de cette journée suivent le barème spécial. Vous pouvez choisir un jour avant à tarif réduit ou changer de date.',
                  amz: 'ⴰⵜⵉⴳ ⵏ ⵡⴰⵙⵙ ⴰⴷ ⵉⵥⵍⵉ ⵉ ⵜⵎⵖⵔⴰ. ⵜⵣⵎⵔⴷ ⴰⴷ ⵜⴼⵔⵏⴷ ⴰⵙⵙ ⴷⴰⵜ ⵙ ⵡⴰⵜⵉⴳ ⵉⴷⵔⵓⵙⵏ.',
                  en: 'Prices on this date follow occasion rates. You can pick an earlier lower-price day or choose another date.',
                  es: 'Los precios de este día siguen la tarifa de ocasión. Puedes elegir un día anterior más económico u otra fecha.',
                  zh: '本日价格执行节日费率。您可以选择节前更优惠的日期或其他日期。',
                  pt: 'Os preços nesta data seguem a tabela especial. Pode escolher um dia anterior mais económico ou outra data.',
                  de: 'Die Preise an diesem Tag folgen dem Sondertarif. Sie können einen günstigeren früheren Tag oder ein anderes Datum wählen.',
                  hi: 'इस दिन की कीमतें विशेष अवसर दरों के अनुसार हैं। आप पहले का कम कीमत वाला दिन या कोई अन्य तारीख चुन सकते हैं।',
                })}
              </p>
            </div>
          </div>
          {showSubtotal && (
            <bdi
              dir="ltr"
              className="inline-block font-mono font-black text-amber-700 dark:text-amber-300 tabular-nums shrink-0"
            >
              {effectiveServicesFinalTotal} MAD
            </bdi>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handlePickDayBeforeLowerPrice}
            className="min-h-[34px] px-3 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-500 text-white font-black text-[11px] flex items-center gap-1.5 shadow-xs cursor-pointer transition-colors"
          >
            <Calendar className="w-3.5 h-3.5" />
            <span>
              {pickLang(lang, {
                ar: 'اختر يوم قبل الثمن أقل',
                fr: 'Jour avant (moins cher)',
                amz: 'ⴰⵙⵙ ⴷⴰⵜ ⵙ ⵡⴰⵜⵉⴳ ⵉⴷⵔⵓⵙⵏ',
                en: 'Pick earlier day (lower price)',
                es: 'Día anterior (menor precio)',
                zh: '选择更早低价日期',
                pt: 'Escolher dia anterior (mais barato)',
                de: 'Früherer Tag (günstiger)',
                hi: 'कम कीमत वाला पिछला दिन चुनें',
              })}
            </span>
          </button>

          <button
            type="button"
            onClick={handleChooseAnotherDay}
            className="min-h-[34px] px-3 py-1.5 rounded-xl bg-white dark:bg-zinc-900 hover:bg-stone-100 dark:hover:bg-zinc-800 border border-amber-300 dark:border-amber-500/40 text-amber-900 dark:text-amber-200 font-bold text-[11px] flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <CalendarClock className="w-3.5 h-3.5" />
            <span>
              {pickLang(lang, {
                ar: 'اختر يوماً آخر',
                fr: 'Choisir un autre jour',
                amz: 'ⴼⵔⵏ ⴰⵙⵙ ⵢⴰⴹⵏ',
                en: 'Choose another day',
                es: 'Elegir otro día',
                zh: '选择其他日期',
                pt: 'Escolher outro dia',
                de: 'Anderen Tag wählen',
                hi: 'कोई अन्य दिन चुनें',
              })}
            </span>
          </button>
        </div>
      </div>
    );
  };

  const getMoroccanPhoneError = (rawPhone: string): string | undefined => {
    if (allowAdminBypass) return undefined;
    if (isClientBanned) {
      return pickLang(lang, {
        ar: `عذراً، هذا الرقم محظور حالياً من الحجز عبر الإنترنت. يرجى الاتصال بالإدارة (${liveSalonDisplayPhone}).`,
        fr: `Ce numéro est temporairement restreint. Veuillez contacter le salon au ${liveSalonDisplayPhone}.`,
        amz: `ⵓⵟⵟⵓⵏ ⴰⴷ ⵉⵜⵜⵓⴳⴷⵍ ⵖⵉⵍⴰ. ⵏⵢⴰⵍⴽⴰⵎ ⴷ ⵓⵙⴰⵍⵓⵏ ${liveSalonDisplayPhone}.`,
        en: `This phone number is temporarily restricted. Please contact ${liveSalonDisplayPhone}.`,
        es: `Este teléfono está restringido temporalmente. Contacta al ${liveSalonDisplayPhone}.`,
        zh: `该号码暂时受限，请联系门店管理 (${liveSalonDisplayPhone})。`,
        pt: `Este número está temporariamente restrito. Contacte ${liveSalonDisplayPhone}.`,
        de: `Diese Nummer ist vorübergehend gesperrt. Bitte kontaktieren Sie ${liveSalonDisplayPhone}.`,
        hi: `यह फ़ोन नंबर अस्थायी रूप से प्रतिबंधित है। कृपया ${liveSalonDisplayPhone} पर संपर्क करें।`,
      });
    }
    const check = isValidClientBookingPhone(rawPhone);
    if (check.valid) return undefined;
    if (check.reason === 'repeated') {
      return pickLang(lang, {
        ar: 'يرجى إدخال رقم هاتف حقيقي وصالح (الرقم المدخل يبدو غير صالح).',
        fr: 'Veuillez saisir un vrai numéro valide (numéro invalide détecté).',
        amz: 'ⵙⵙⴽⵛⵎ ⵓⵟⵟⵓⵏ ⵏ ⵜⵉⵍⵉⴼⵓⵏ ⵉⵖⵓⴷⴰⵏ.',
        en: 'Please enter a valid active phone number.',
        es: 'Ingresa un número de teléfono válido.',
        zh: '请输入真实有效的手机号码。',
        pt: 'Introduza um número de telefone válido e ativo.',
        de: 'Bitte geben Sie eine gültige aktive Telefonnummer ein.',
        hi: 'कृपया एक मान्य सक्रिय फ़ोन नंबर दर्ज करें।',
      });
    }
    return pickLang(lang, {
      ar: 'يرجى إدخال رقم هاتف مغربي صحيح (06 / 07 / 05) أو رقم دولي صحيح يبدأ بـ (+).',
      fr: 'Numéro marocain (06 / 07 / 05) ou international (+...) valide requis.',
      amz: 'ⵙⵙⴽⵛⵎ ⵓⵟⵟⵓⵏ ⵏ ⵜⵉⵍⵉⴼⵓⵏ ⵉⵖⵓⴷⴰⵏ (06 / 07 / 05 / +...).',
      en: 'Valid Moroccan (06, 07, 05) or international (+...) phone number required.',
      es: 'Se requiere un teléfono marroquí (06 / 07 / 05) o internacional (+...) válido.',
      zh: '请输入有效的摩洛哥号码 (06/07/05) 或国际号码 (+...)。',
      pt: 'É necessário um número marroquino (06 / 07 / 05) ou internacional (+...) válido.',
      de: 'Gültige marokkanische (06 / 07 / 05) oder internationale (+...) Nummer erforderlich.',
      hi: 'मान्य मोरक्कन (06 / 07 / 05) या अंतर्राष्ट्रीय (+...) फ़ोन नंबर आवश्यक है।',
    });
  };

  const validateClientInfoStep = () => {
    const errors: { clientName?: string; clientPhone?: string; submit?: string } = {};

    const isNameVisible = clientNameFieldCfg ? clientNameFieldCfg.visible : true;
    const isNameRequired = clientNameFieldCfg ? clientNameFieldCfg.required : true;
    const isPhoneVisible = clientPhoneFieldCfg ? clientPhoneFieldCfg.visible : true;
    const isPhoneRequired = clientPhoneFieldCfg ? clientPhoneFieldCfg.required : true;

    const trimmedName = clientName.trim();
    if (isNameVisible && isNameRequired && (!trimmedName || (!allowAdminBypass && trimmedName.length < 2))) {
      errors.clientName = pickLang(lang, {
        ar: 'يرجى إدخال اسمك الكامل (حرفان على الأقل)',
        fr: 'Veuillez saisir votre nom complet (min. 2 caractères).',
        amz: 'ⵙⵙⴽⵛⵎ ⵉⵙⵎ ⵏⵏⴽ ⵉⵖⵓⴷⴰⵏ',
        en: 'Please enter your full name (at least 2 characters).',
        es: 'Por favor ingresa tu nombre completo.',
        zh: '请输入您的全名（至少 2 个字符）。',
        pt: 'Introduza o seu nome completo (mín. 2 caracteres).',
        de: 'Bitte geben Sie Ihren vollständigen Namen ein (mind. 2 Zeichen).',
        hi: 'कृपया अपना पूरा नाम दर्ज करें (कम से कम 2 अक्षर)।',
      });
    }

    if (isPhoneVisible && (isPhoneRequired || clientPhone.trim().length > 0)) {
      const phoneErr = getMoroccanPhoneError(clientPhone);
      if (phoneErr && (isPhoneRequired || clientPhone.trim().length > 0)) {
        errors.clientPhone = phoneErr;
      }
    }

    if (!allowAdminBypass && !errors.clientName && !errors.clientPhone) {
      if (hasReachedBookingCap) {
        const capTicketsSuffix = isPhoneVerifiedForAutofill
          ? ` (${activeClientUpcomingBookings.map((b) => b.ticketNumber).join(' • ')})`
          : '';
        errors.submit = pickLang(lang, {
          ar: `لديك حالياً موعد نشط مسجل على هذا الرقم${capTicketsSuffix}. يرجى إتمامه أو إلغاؤه أولاً عبر صفحة التتبع.`,
          fr: `Vous avez déjà 1 rendez-vous actif sur ce numéro${capTicketsSuffix}. Veuillez le gérer depuis le suivi.`,
          amz: `ⵜⵍⴰⴷ 1 ⵓⵙⵉⵀⴰⵔ ⵉⵕⵥⵎⵏ ⵖⴼ ⵓⵟⵟⵓⵏ ⴰⴷ${capTicketsSuffix}.`,
          en: `You already have 1 active booking on this phone number${capTicketsSuffix}. Please manage it in Ticket Tracking.`,
          es: `Ya tienes 1 reserva activa con este teléfono${capTicketsSuffix}.`,
          zh: `该手机号当前已有 1 个有效预约${capTicketsSuffix}，请先在预约追踪中处理。`,
          pt: `Já tem 1 reserva ativa neste número${capTicketsSuffix}. Faça a gestão no acompanhamento.`,
          de: `Sie haben bereits 1 aktive Buchung unter dieser Nummer${capTicketsSuffix}. Bitte in der Verfolgung verwalten.`,
          hi: `इस नंबर पर पहले से 1 सक्रिय बुकिंग है${capTicketsSuffix}। कृपया टिकट ट्रैकिंग में प्रबंधित करें।`,
        });
      } else {
        const rateCheck = evaluateClientBookingRateLimit({
          bookings: liveBookings,
          deviceFingerprint,
          clientIpHash,
          clientPhone,
        });
        if (!rateCheck.allowed) {
          errors.submit = formatRateLimitError(rateCheck.reason, rateCheck.retryAfterSeconds);
        }
      }
    }

    if (errors.clientName || errors.clientPhone || errors.submit) {
      setFieldErrors((prev) => ({ ...prev, ...errors }));
      if (errors.clientName) {
        nameInputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        nameInputRef.current?.focus();
      } else if (errors.clientPhone) {
        phoneInputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        phoneInputRef.current?.focus();
      }
      return false;
    }

    setFieldErrors((prev) => ({
      ...prev,
      clientName: undefined,
      clientPhone: undefined,
      submit: undefined,
    }));
    flushEarlyClientSave();
    return true;
  };

  const validateServicesStep = () => {
    if (effectiveSelectedCount === 0) {
      const msg = pickLang(lang, {
        ar: 'يرجى اختيار خدمة واحدة على الأقل للمتابعة',
        fr: 'Veuillez sélectionner au moins une prestation pour continuer.',
        amz: 'ⴼⵔⵏ ⵎⵇⵇⴰⵔ ⴷ ⵢⴰⵜ ⵜⵡⵓⵔⵉ',
        en: 'Please select at least one service to continue.',
        es: 'Por favor selecciona al menos un servicio.',
        zh: '请至少选择一项服务以继续。',
        pt: 'Selecione pelo menos um serviço para continuar.',
        de: 'Bitte wählen Sie mindestens eine Leistung aus.',
        hi: 'जारी रखने के लिए कृपया कम से कम एक सेवा चुनें।',
      });
      setFieldErrors((prev) => ({ ...prev, services: msg }));
      servicesSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return false;
    }
    setFieldErrors((prev) => ({ ...prev, services: undefined }));
    return true;
  };

  const validateDateTimeStep = () => {
    const errors: { date?: string; timeSlot?: string } = {};

    if (allowAdminBypass) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
        errors.date = pickLang(lang, {
          ar: 'يرجى تحديد تاريخ صحيح.',
          fr: 'Veuillez sélectionner une date valide.',
          amz: 'ⴼⵔⵏ ⴰⵙⴰⴽⵓⴷ ⵉⵖⵓⴷⴰⵏ.',
          en: 'Please select a valid date.',
          es: 'Por favor selecciona una fecha válida.',
          zh: '请选择有效日期。',
          pt: 'Selecione uma data válida.',
          de: 'Bitte wählen Sie ein gültiges Datum.',
          hi: 'कृपया एक मान्य तारीख चुनें।',
        });
      } else if (timeOptionMode === 'waitlist') {
        errors.timeSlot = pickLang(lang, {
          ar: 'اختر «أقرب وقت متاح» أو «اختر وقتك المتاح» للمتابعة، أو أكمل التسجيل في لائحة الانتظار.',
          fr: 'Choisissez « Premier créneau disponible » ou « Choisir mon heure » pour continuer, ou inscrivez-vous sur la liste d’attente.',
          amz: 'ⴼⵔⵏ ⴰⴽⵓⴷ ⵉⵇⵔⴱⵏ ⵏⵖ ⴼⵔⵏ ⴰⴽⵓⴷ ⵏⵏⴽ ⴰⴼⴰⴷ ⴰⴷ ⵜⴽⵎⵎⵍⴷ.',
          en: 'Choose "Earliest available" or "Pick your time" to continue, or finish joining the waitlist.',
          es: 'Elige «Próxima hora disponible» o «Elige tu hora» para continuar, o únete a la lista de espera.',
          zh: '请选择“最早可用时间”或“自选时间”以继续，或完成候补登记。',
          pt: 'Escolha «Horário mais próximo» ou «Escolher hora» para continuar, ou conclua a lista de espera.',
          de: 'Wählen Sie „Früheste Zeit“ oder „Eigene Zeit wählen“, oder tragen Sie sich in die Warteliste ein.',
          hi: 'जारी रखने के लिए «सबसे नज़दीकी समय» या «अपना समय चुनें» चुनें, या प्रतीक्षा सूची में जुड़ें।',
        });
      } else if (!timeSlot.trim() || timeSlot === 'FLEXIBLE') {
        errors.timeSlot = pickLang(lang, {
          ar: 'يرجى اختيار أو كتابة الساعة المطلوبة.',
          fr: 'Veuillez choisir ou saisir une heure.',
          amz: 'ⴼⵔⵏ ⵜⵉⵣⵉ.',
          en: 'Please select or enter a time slot.',
          es: 'Por favor selecciona o escribe una hora.',
          zh: '请选择或输入所需时间。',
          pt: 'Selecione ou introduza um horário.',
          de: 'Bitte wählen oder geben Sie eine Uhrzeit ein.',
          hi: 'कृपया आवश्यक समय चुनें या लिखें।',
        });
      }
    } else if (!isDateWithinBookingHorizon(date, todayLocalStr, effectiveHorizonDays)) {
      errors.date =
        date < todayLocalStr
          ? pickLang(lang, {
              ar: 'لا يمكن حجز موعد في تاريخ ماضٍ. يرجى اختيار اليوم أو تاريخ قادم.',
              fr: 'Impossible de réserver une date passée. Veuillez choisir aujourd’hui ou un jour à venir.',
              amz: 'ⵓⵔ ⵉⵣⵎⵉⵔ ⴰⵙⵔⵓⵙ ⴳ ⵡⴰⵙⵙ ⵉⵣⵔⵉⵏ. ⴼⵔⵏ ⴰⵙⵙ ⴰⴷ ⵏⵖ ⵉⴷⴷⴰⵏ.',
              en: 'Cannot book a past date. Please select today or an upcoming day.',
              es: 'No se puede reservar en una fecha pasada.',
              zh: '不能预约过去的日期，请选择今天或未来日期。',
              pt: 'Não é possível reservar numa data passada. Selecione hoje ou um dia futuro.',
              de: 'Ein vergangenes Datum kann nicht gebucht werden. Bitte heute oder später wählen.',
              hi: 'बीती तारीख़ बुक नहीं की जा सकती। कृपया आज या आने वाला दिन चुनें।',
            })
          : pickLang(lang, {
              ar: `الحجز متاح فقط خلال ${effectiveHorizonDays} أيام القادمة (حتى ${maxBookingDateStr}).`,
              fr: `Réservation limitée aux ${effectiveHorizonDays} prochains jours (jusqu’au ${maxBookingDateStr}).`,
              amz: `ⴰⵙⵔⵓⵙ ⵉⵕⵥⵎ ⵖⴰⵙ ⴳ ${effectiveHorizonDays} ⵓⵙⵙⴰⵏ ⵉⴷⴷⴰⵏ.`,
              en: `Booking is open only within the next ${effectiveHorizonDays} days (up to ${maxBookingDateStr}).`,
              es: `Reserva permitida solo dentro de los próximos ${effectiveHorizonDays} días.`,
              zh: `仅开放未来 ${effectiveHorizonDays} 天内预约（截至 ${maxBookingDateStr}）。`,
              pt: `Reserva disponível apenas nos próximos ${effectiveHorizonDays} dias (até ${maxBookingDateStr}).`,
              de: `Buchung nur innerhalb der nächsten ${effectiveHorizonDays} Tage möglich (bis ${maxBookingDateStr}).`,
              hi: `बुकिंग केवल अगले ${effectiveHorizonDays} दिनों (${maxBookingDateStr} तक) के लिए खुली है।`,
            });
    } else if (dayAvailability.isSalonClosedDay) {
      errors.date = pickLang(lang, {
        ar: 'هذا اليوم مغلق أو غير متاح حسب إعدادات الجدول. يرجى اختيار يوم آخر.',
        fr: 'Ce jour est fermé selon le planning. Veuillez choisir un autre jour.',
        amz: 'ⴰⵙⵙ ⴰⴷ ⵉⵇⵇⵏ ⴳ ⵓⵙⵖⵉⵡⵙ. ⴼⵔⵏ ⴰⵙⵙ ⵢⴰⴹⵏ.',
        en: 'This day is unavailable in the schedule. Please choose another date.',
        es: 'Este día no está disponible en el horario. Elige otro.',
        zh: '根据营业安排，当天不开放，请选择其他日期。',
        pt: 'Este dia está encerrado no horário. Escolha outra data.',
        de: 'Dieser Tag ist laut Plan nicht verfügbar. Bitte wählen Sie ein anderes Datum.',
        hi: 'शेड्यूल के अनुसार यह दिन बंद है। कृपया कोई अन्य तारीख़ चुनें।',
      });
    } else if (timeOptionMode === 'waitlist') {
      errors.timeSlot = pickLang(lang, {
        ar: 'اختر «أقرب وقت متاح» أو «اختر وقتك المتاح» للمتابعة، أو أكمل التسجيل في لائحة الانتظار.',
        fr: 'Choisissez « Premier créneau disponible » ou « Choisir mon heure » pour continuer, ou inscrivez-vous sur la liste d’attente.',
        amz: 'ⴼⵔⵏ ⴰⴽⵓⴷ ⵉⵇⵔⴱⵏ ⵏⵖ ⴼⵔⵏ ⴰⴽⵓⴷ ⵏⵏⴽ ⴰⴼⴰⴷ ⴰⴷ ⵜⴽⵎⵎⵍⴷ.',
        en: 'Choose "Earliest available" or "Pick your time" to continue, or finish joining the waitlist.',
        es: 'Elige «Próxima hora disponible» o «Elige tu hora» para continuar, o únete a la lista de espera.',
        zh: '请选择“最早可用时间”或“自选时间”以继续，或完成候补登记。',
        pt: 'Escolha «Horário mais próximo» ou «Escolher hora» para continuar, ou conclua a lista de espera.',
        de: 'Wählen Sie „Früheste Zeit“ oder „Eigene Zeit wählen“, oder tragen Sie sich in die Warteliste ein.',
        hi: 'जारी रखने के लिए «सबसे नज़दीकी समय» या «अपना समय चुनें» चुनें, या प्रतीक्षा सूची में जुड़ें।',
      });
    } else if (dayAvailability.isBarberOffDay || dayAvailability.availableSlots.length === 0) {
      errors.timeSlot = pickLang(lang, {
        ar: 'لا توجد أوقات متاحة عند هذا الحلاق في هذا اليوم. اختر حلاقاً متاحاً أو سجّل في لائحة الانتظار.',
        fr: 'Aucun créneau disponible pour ce barbier à cette date. Choisissez un barbier libre ou inscrivez-vous sur la liste d’attente.',
        amz: 'ⵓⵔ ⵍⵍⵉⵏ ⵉⴽⵓⴷⵏ ⵉⵕⵥⵎⵏ ⴰⵙⵙ ⴰⴷ. ⴼⵔⵏ ⴰⵎⵥⵥⴰⵡ ⵢⴰⴹⵏ ⵏⵖ ⵜⵉⵍⴳⴰⵎⵜ ⵏ ⵓⵇⵇⵍ.',
        en: 'No available slots for this barber on this date. Pick an open barber or join the waitlist.',
        es: 'Sin horarios disponibles para este barbero. Elige otro barbero o únete a la lista de espera.',
        zh: '该理发师当日暂无可用时段，请选择其他理发师或加入候补。',
        pt: 'Sem horários disponíveis para este barbeiro nesta data. Escolha outro ou entre na lista de espera.',
        de: 'Keine freien Zeiten bei diesem Friseur an diesem Tag. Anderen Friseur wählen oder Warteliste nutzen.',
        hi: 'इस तारीख़ को इस नाई के पास कोई समय खाली नहीं है। कोई अन्य नाई चुनें या प्रतीक्षा सूची में जुड़ें।',
      });
    } else if (!timeSlot || !dayAvailability.availableSlots.includes(timeSlot)) {
      errors.timeSlot = pickLang(lang, {
        ar: 'الساعة المختارة محجوزة أو غير متاحة. اختر ساعة متاحة أو أحد الحلاقين المتاحين.',
        fr: 'Ce créneau horaire n’est plus disponible. Sélectionnez une heure libre ou un barbier disponible.',
        amz: 'ⵜⵉⵣⵉ ⴰⴷ ⵜⴻⵜⵜⵓⵃⵣⴰ. ⴼⵔⵏ ⵜⵉⵣⵉ ⵢⴰⴹⵏ ⵏⵖ ⴰⵎⵥⵥⴰⵡ ⵉⵕⵥⵎⵏ.',
        en: 'Selected time slot is unavailable. Pick an open slot or an available barber.',
        es: 'La hora seleccionada no está disponible. Elige otra hora o barbero disponible.',
        zh: '所选时间已被预约或不可用，请选择其他时段或空闲理发师。',
        pt: 'O horário escolhido não está disponível. Selecione outra hora ou barbeiro disponível.',
        de: 'Die gewählte Uhrzeit ist nicht mehr frei. Wählen Sie eine andere Zeit oder einen freien Friseur.',
        hi: 'चुना गया समय उपलब्ध नहीं है। कृपया कोई खाली समय या उपलब्ध नाई चुनें।',
      });
    }

    if (errors.date || errors.timeSlot) {
      setExpandedTimeOption('specific');
      setFieldErrors((prev) => ({ ...prev, ...errors }));
      setTimeout(() => {
        if (errors.date) {
          dateInputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
          dateInputRef.current?.focus();
        } else if (errors.timeSlot) {
          timeSlotSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
      }, 90);
      return false;
    }

    setFieldErrors((prev) => ({ ...prev, date: undefined, timeSlot: undefined }));
    return true;
  };

  const handleGoToStep = (targetStep: 1 | 2 | 3 | 4 | 5) => {
    if (targetStep === currentStep) return;
    if (createdBooking) {
      if (targetStep === 5) {
        setStepDirection('next');
        setCurrentStep(5);
        scrollToWizardTop();
      }
      return;
    }
    if (targetStep < currentStep) {
      setStepDirection('prev');
      setCurrentStep(targetStep);
      scrollToWizardTop();
      return;
    }
    if (targetStep >= 2 && !validateClientInfoStep()) {
      setCurrentStep(1);
      return;
    }
    if (targetStep >= 4 && !validateDateTimeStep()) {
      setCurrentStep(3);
      return;
    }
    if (targetStep >= 5 && !validateServicesStep()) {
      setCurrentStep(4);
      return;
    }
    setStepDirection('next');
    setCurrentStep(targetStep);
    scrollToWizardTop();
  };

  const handleNextStep = () => {
    if (currentStep === 1) {
      if (validateClientInfoStep()) {
        setStepDirection('next');
        setCurrentStep(2);
        scrollToWizardTop();
      }
      return;
    }
    if (currentStep === 2) {
      setStepDirection('next');
      setCurrentStep(3);
      scrollToWizardTop();
      return;
    }
    if (currentStep === 3) {
      if (validateDateTimeStep()) {
        setStepDirection('next');
        setCurrentStep(4);
        scrollToWizardTop();
      }
      return;
    }
    if (currentStep === 4) {
      if (validateServicesStep()) {
        setStepDirection('next');
        setCurrentStep(5);
        scrollToWizardTop();
      }
    }
  };

  const handlePrevStep = () => {
    if (currentStep === 2) {
      setStepDirection('prev');
      setCurrentStep(1);
      scrollToWizardTop();
    } else if (currentStep === 3) {
      setStepDirection('prev');
      setCurrentStep(2);
      scrollToWizardTop();
    } else if (currentStep === 4) {
      setStepDirection('prev');
      setCurrentStep(3);
      scrollToWizardTop();
    } else if (currentStep === 5 && !createdBooking) {
      setStepDirection('prev');
      setCurrentStep(4);
      scrollToWizardTop();
    }
  };

  const handleStartNewBooking = () => {
    const activePhone = createdBooking?.clientPhone || clientPhone;
    const activeName = createdBooking?.clientName || clientName;
    if (!allowAdminBypass && activePhone.trim()) {
      const norm = normalizeMoroccanPhoneDigits(activePhone);
      if (norm.length >= 8) {
        verifiedReturningPhoneRef.current = norm;
      }
      if (!clientPhone.trim()) setClientPhone(activePhone);
      if (!clientName.trim() && activeName.trim()) setClientName(activeName);
      if (activeName.trim().length >= 2) rememberClientName(activeName);
      setClientMode('returning');
    }
    setCreatedBooking(null);
    setShowNotifConsentModal(false);
    setShowStep2Extras(false);
    setShowStep2PriceBreakdown(false);
    setShowStep2Privacy(false);
    setShowStep3Extras(false);
    setVerificationCode(generateBookingVerificationCode());
    setFieldErrors({});
    sessionDeadlineRef.current = Date.now() + BOOKING_SESSION_DURATION_SECONDS * 1000;
    setSessionSecondsLeft(BOOKING_SESSION_DURATION_SECONDS);
    setStepDirection('prev');
    setCurrentStep(1);
    scrollToWizardTop();
  };

  // Upcoming open days within configured horizon (unrestricted weekdays, including Monday if active)
  const quickPickDates = React.useMemo(() => {
    const days: { dateStr: string; dayShort: string; dayNum: string }[] = [];
    const locale = pickLang(lang, {
      ar: 'ar-MA',
      amz: 'fr-FR',
      fr: 'fr-FR',
      en: 'en-US',
      es: 'es-ES',
      zh: 'zh-CN',
      pt: 'pt-PT',
      de: 'de-DE',
      hi: 'hi-IN',
    });
    const [sy, sm, sd] = todayLocalStr.split('-').map(Number);
    const cursor =
      Number.isFinite(sy) && Number.isFinite(sm) && Number.isFinite(sd)
        ? new Date(sy, sm - 1, sd, 12, 0, 0)
        : new Date();

    for (let offset = 0; offset <= effectiveHorizonDays && days.length < 6; offset++) {
      const y = cursor.getFullYear();
      const m = String(cursor.getMonth() + 1).padStart(2, '0');
      const d = String(cursor.getDate()).padStart(2, '0');
      const dateStr = `${y}-${m}-${d}`;
      const avail = evaluateBarberDayAvailability(
        selectedBarber.id,
        dateStr,
        barberSchedules,
        liveBookings,
        totalSelectedMinutes
      );
      if (!avail.isPastDay && !avail.isSalonClosedDay) {
        const isToday = offset === 0;
        const dayShort = isToday
          ? pickLang(lang, {
              ar: 'اليوم',
              fr: 'Aujourd’hui',
              amz: 'ⴰⵙⵙ ⴰ',
              en: 'Today',
              es: 'Hoy',
              zh: '今天',
              pt: 'Hoje',
              de: 'Heute',
              hi: 'आज',
            })
          : cursor.toLocaleDateString(locale, { weekday: 'short' });
        days.push({
          dateStr,
          dayShort,
          dayNum: `${d}/${m}`,
        });
      }
      cursor.setDate(cursor.getDate() + 1);
    }
    return days;
  }, [lang, todayLocalStr, effectiveHorizonDays, selectedBarber.id, barberSchedules, liveBookings, totalSelectedMinutes]);

  const formatRateLimitError = (reason: 'cooldown' | 'burst' | undefined, seconds: number) => {
    if (reason === 'burst') {
      const mins = Math.max(1, Math.ceil(seconds / 60));
      return pickLang(lang, {
        ar: `تم تجاوز الحد المسموح به من محاولات الحجز المتكررة للحماية من السبام. يرجى الانتظار ${mins} دقيقة قبل المحاولة مجدداً.`,
        fr: `Trop de réservations en peu de temps (protection anti-spam). Veuillez patienter ${mins} minute(s).`,
        amz: `ⵜⵓⴳⵜ ⵏ ⵉⵙⵉⵀⴰⵔⵏ ⴳ ⵓⴽⵓⴷ ⴰⵎⵥⵢⴰⵏ. ⵇⵇⵍ ${mins} ⵜⵓⵙⴷⵉⴷⵜ.`,
        en: `Too many rapid booking attempts detected. Please wait ${mins} minute(s) before trying again.`,
        es: `Demasiados intentos seguidos. Por favor espera ${mins} minuto(s).`,
        zh: `检测到短时间内预约次数过多（防刷保护），请等待 ${mins} 分钟后再试。`,
        pt: `Demasiadas tentativas seguidas (proteção anti-spam). Aguarde ${mins} minuto(s).`,
        de: `Zu viele Buchungsversuche in kurzer Zeit. Bitte warten Sie ${mins} Minute(n).`,
        hi: `कम समय में बहुत अधिक बुकिंग प्रयास किए गए। कृपया ${mins} मिनट बाद पुनः प्रयास करें।`,
      });
    }
    return pickLang(lang, {
      ar: `يرجى الانتظار ${seconds} ثانية قبل إرسال حجز جديد لتفادي التكرار.`,
      fr: `Veuillez patienter ${seconds} seconde(s) avant d’envoyer une nouvelle réservation.`,
      amz: `ⵇⵇⵍ ${seconds} ⵜⴰⵙⵉⵏⵜ ⴷⴰⵜ ⴰⴷ ⵜⴰⵣⵏⴷ ⴰⵙⵉⵀⴰⵔ ⴰⵎⴰⵢⵏⵓ.`,
      en: `Please wait ${seconds} second(s) before submitting another booking.`,
      es: `Por favor espera ${seconds} segundo(s) antes de enviar otra reserva.`,
      zh: `请等待 ${seconds} 秒后再提交新预约，避免重复。`,
      pt: `Aguarde ${seconds} segundo(s) antes de enviar outra reserva.`,
      de: `Bitte warten Sie ${seconds} Sekunde(n) vor einer neuen Buchung.`,
      hi: `दोहराव से बचने के लिए नई बुकिंग भेजने से पहले कृपया ${seconds} सेकंड प्रतीक्षा करें।`,
    });
  };

  const validateForm = () => {
    const errors: {
      services?: string;
      date?: string;
      timeSlot?: string;
      clientName?: string;
      clientPhone?: string;
      submit?: string;
    } = {};

    if (effectiveSelectedCount === 0) {
      errors.services = pickLang(lang, {
        ar: 'يرجى اختيار خدمة واحدة على الأقل',
        fr: 'Veuillez sélectionner au moins une prestation.',
        amz: 'ⴼⵔⵏ ⵎⵇⵇⴰⵔ ⴷ ⵢⴰⵜ ⵜⵡⵓⵔⵉ',
        en: 'Please select at least one service.',
        es: 'Por favor selecciona al menos un servicio.',
        zh: '请至少选择一项服务。',
        pt: 'Selecione pelo menos um serviço.',
        de: 'Bitte wählen Sie mindestens eine Leistung aus.',
        hi: 'कृपया कम से कम एक सेवा चुनें।',
      });
    }

    if (allowAdminBypass) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
        errors.date = pickLang(lang, {
          ar: 'يرجى تحديد تاريخ صحيح.',
          fr: 'Veuillez sélectionner une date valide.',
          amz: 'ⴼⵔⵏ ⴰⵙⴰⴽⵓⴷ ⵉⵖⵓⴷⴰⵏ.',
          en: 'Please select a valid date.',
          es: 'Por favor selecciona una fecha válida.',
          zh: '请选择有效日期。',
          pt: 'Selecione uma data válida.',
          de: 'Bitte wählen Sie ein gültiges Datum.',
          hi: 'कृपया एक मान्य तारीख चुनें।',
        });
      } else if (!timeSlot.trim() || timeSlot === 'FLEXIBLE') {
        errors.timeSlot = pickLang(lang, {
          ar: 'يرجى اختيار أو كتابة الساعة المطلوبة.',
          fr: 'Veuillez choisir ou saisir une heure.',
          amz: 'ⴼⵔⵏ ⵜⵉⵣⵉ.',
          en: 'Please select or enter a time slot.',
          es: 'Por favor selecciona o escribe una hora.',
          zh: '请选择或输入所需时间。',
          pt: 'Selecione ou introduza um horário.',
          de: 'Bitte wählen oder geben Sie eine Uhrzeit ein.',
          hi: 'कृपया आवश्यक समय चुनें या लिखें।',
        });
      }
    } else if (!isDateWithinBookingHorizon(date, todayLocalStr, effectiveHorizonDays)) {
      errors.date =
        date < todayLocalStr
          ? pickLang(lang, {
              ar: 'لا يمكن حجز موعد في تاريخ ماضٍ. يرجى اختيار اليوم أو تاريخ قادم.',
              fr: 'Impossible de réserver une date passée. Veuillez choisir aujourd’hui ou un jour à venir.',
              amz: 'ⵓⵔ ⵉⵣⵎⵉⵔ ⴰⵙⵔⵓⵙ ⴳ ⵡⴰⵙⵙ ⵉⵣⵔⵉⵏ.',
              en: 'Cannot book a past date. Please pick today or an upcoming date.',
              es: 'No se puede reservar en una fecha pasada.',
              zh: '不能预约过去的日期，请选择今天或未来日期。',
              pt: 'Não é possível reservar numa data passada. Selecione hoje ou um dia futuro.',
              de: 'Ein vergangenes Datum kann nicht gebucht werden. Bitte heute oder später wählen.',
              hi: 'बीती तारीख़ बुक नहीं की जा सकती। कृपया आज या आने वाला दिन चुनें।',
            })
          : pickLang(lang, {
              ar: `الحجز متاح فقط خلال ${effectiveHorizonDays} أيام القادمة (حتى ${maxBookingDateStr}).`,
              fr: `Réservation limitée aux ${effectiveHorizonDays} prochains jours (jusqu’au ${maxBookingDateStr}).`,
              amz: `ⴰⵙⵔⵓⵙ ⵉⵕⵥⵎ ⵖⴰⵙ ⴳ ${effectiveHorizonDays} ⵓⵙⵙⴰⵏ ⵉⴷⴷⴰⵏ.`,
              en: `Booking is allowed only within the next ${effectiveHorizonDays} days (up to ${maxBookingDateStr}).`,
              es: `Reserva limitada a los próximos ${effectiveHorizonDays} días.`,
              zh: `仅开放未来 ${effectiveHorizonDays} 天内预约（截至 ${maxBookingDateStr}）。`,
              pt: `Reserva disponível apenas nos próximos ${effectiveHorizonDays} dias (até ${maxBookingDateStr}).`,
              de: `Buchung nur innerhalb der nächsten ${effectiveHorizonDays} Tage möglich (bis ${maxBookingDateStr}).`,
              hi: `बुकिंग केवल अगले ${effectiveHorizonDays} दिनों (${maxBookingDateStr} तक) के लिए खुली है।`,
            });
    } else if (dayAvailability.isSalonClosedDay) {
      errors.date = pickLang(lang, {
        ar: 'هذا اليوم غير متاح أو مغلق حسب جدول الصالون. يرجى اختيار يوم آخر.',
        fr: 'Ce jour est fermé selon le planning. Veuillez choisir un autre jour.',
        amz: 'ⴰⵙⵙ ⴰⴷ ⵉⵇⵇⵏ ⴳ ⵓⵙⵖⵉⵡⵙ. ⴼⵔⵏ ⴰⵙⵙ ⵢⴰⴹⵏ.',
        en: 'This day is closed in the schedule. Please choose another date.',
        es: 'Este día está cerrado en el horario. Elige otra fecha.',
        zh: '根据营业安排，当天不开放，请选择其他日期。',
        pt: 'Este dia está encerrado no horário. Escolha outra data.',
        de: 'Dieser Tag ist laut Plan geschlossen. Bitte wählen Sie ein anderes Datum.',
        hi: 'सैलून शेड्यूल के अनुसार यह दिन बंद है। कृपया कोई अन्य तारीख़ चुनें।',
      });
    } else if (dayAvailability.isBarberOffDay || dayAvailability.availableSlots.length === 0) {
      errors.timeSlot = pickLang(lang, {
        ar: 'لا توجد أوقات متاحة عند هذا الحلاق لهذا اليوم. اختر حلاقاً متاحاً أو سجّل في لائحة الانتظار.',
        fr: 'Aucun créneau disponible pour ce barbier à cette date. Choisissez un barbier libre ou inscrivez-vous sur la liste d’attente.',
        amz: 'ⵓⵔ ⵍⵍⵉⵏ ⵉⴽⵓⴷⵏ ⵉⵕⵥⵎⵏ ⴰⵙⵙ ⴰⴷ. ⴼⵔⵏ ⴰⵎⵥⵥⴰⵡ ⵢⴰⴹⵏ ⵏⵖ ⵜⵉⵍⴳⴰⵎⵜ ⵏ ⵓⵇⵇⵍ.',
        en: 'No available slots for this barber on this date. Pick an available barber or join the waitlist.',
        es: 'Sin horarios disponibles para este barbero. Elige otro barbero o únete a la lista de espera.',
        zh: '该理发师当日暂无可用时段，请选择其他理发师或加入候补。',
        pt: 'Sem horários disponíveis para este barbeiro nesta data. Escolha outro ou entre na lista de espera.',
        de: 'Keine freien Zeiten bei diesem Friseur an diesem Tag. Anderen Friseur wählen oder Warteliste nutzen.',
        hi: 'इस दिन इस नाई के पास कोई समय खाली नहीं है। कोई अन्य नाई चुनें या प्रतीक्षा सूची में जुड़ें।',
      });
    } else if (!timeSlot || !dayAvailability.availableSlots.includes(timeSlot)) {
      errors.timeSlot = pickLang(lang, {
        ar: 'الساعة المختارة غير متاحة أو محجوزة بالفعل. يرجى اختيار ساعة أخرى أو أحد الحلاقين المتاحين.',
        fr: 'Ce créneau horaire n’est plus disponible. Sélectionnez une heure libre ou un barbier disponible.',
        amz: 'ⵜⵉⵣⵉ ⴰⴷ ⵜⴻⵜⵜⵓⵃⵣⴰ ⵢⴰⴷ. ⴼⵔⵏ ⵜⵉⵣⵉ ⵢⴰⴹⵏ ⵏⵖ ⴰⵎⵥⵥⴰⵡ ⵉⵕⵥⵎⵏ.',
        en: 'Selected time slot is unavailable. Please pick an open slot or an available barber.',
        es: 'Esta hora no está disponible. Elige otra hora o barbero disponible.',
        zh: '所选时间已被预约或不可用，请选择其他时段或空闲理发师。',
        pt: 'O horário escolhido não está disponível. Selecione outra hora ou barbeiro disponível.',
        de: 'Die gewählte Uhrzeit ist nicht mehr verfügbar. Wählen Sie eine andere Zeit oder einen freien Friseur.',
        hi: 'चुना गया समय उपलब्ध नहीं है। कृपया दूसरा समय या उपलब्ध नाई चुनें।',
      });
    }

    const isNameVisible = clientNameFieldCfg ? clientNameFieldCfg.visible : true;
    const isNameRequired = clientNameFieldCfg ? clientNameFieldCfg.required : true;
    const isPhoneVisible = clientPhoneFieldCfg ? clientPhoneFieldCfg.visible : true;
    const isPhoneRequired = clientPhoneFieldCfg ? clientPhoneFieldCfg.required : true;

    const trimmedName = clientName.trim();
    if (isNameVisible && isNameRequired && (!trimmedName || (!allowAdminBypass && trimmedName.length < 2))) {
      errors.clientName = pickLang(lang, {
        ar: 'يرجى إدخال اسمك الكامل (حرفان على الأقل)',
        fr: 'Veuillez saisir votre nom complet (min. 2 caractères).',
        amz: 'ⵙⵙⴽⵛⵎ ⵉⵙⵎ ⵏⵏⴽ ⵉⵖⵓⴷⴰⵏ',
        en: 'Please enter your full name (at least 2 characters).',
        es: 'Por favor ingresa tu nombre completo.',
        zh: '请输入您的全名（至少 2 个字符）。',
        pt: 'Introduza o seu nome completo (mín. 2 caracteres).',
        de: 'Bitte geben Sie Ihren vollständigen Namen ein (mind. 2 Zeichen).',
        hi: 'कृपया अपना पूरा नाम दर्ज करें (कम से कम 2 अक्षर)।',
      });
    }

    if (isPhoneVisible && (isPhoneRequired || clientPhone.trim().length > 0)) {
      const phoneErr = getMoroccanPhoneError(clientPhone);
      if (phoneErr) {
        errors.clientPhone = phoneErr;
      }
    }

    if (!errors.submit) {
      if (notesFieldCfg?.visible && notesFieldCfg.required && !notes.trim()) {
        const lbl = resolveConfigText(notesFieldCfg.label, lang, 'Notes');
        errors.submit = `${pickLang(lang, { ar: 'يرجى ملء الحقل المطلوب:', fr: 'Champ requis manquant :', amz: 'ⵉⵍⵍⴰ ⵓⴳⵔ ⵉⴱⵣⵣⵉⵣ:', en: 'Please fill required field:', es: 'Campo obligatorio:', zh: '请填写必填项：', pt: 'Campo obrigatório:', de: 'Pflichtfeld ausfüllen:', hi: 'कृपया आवश्यक फ़ील्ड भरें:' })} ${lbl}`;
        setShowStep2Extras(true);
      } else if (emailFieldCfg?.visible && emailFieldCfg.required && !clientEmail.trim()) {
        const lbl = resolveConfigText(emailFieldCfg.label, lang, 'Email');
        errors.submit = `${pickLang(lang, { ar: 'يرجى ملء الحقل المطلوب:', fr: 'Champ requis manquant :', amz: 'ⵉⵍⵍⴰ ⵓⴳⵔ ⵉⴱⵣⵣⵉⵣ:', en: 'Please fill required field:', es: 'Campo obligatorio:', zh: '请填写必填项：', pt: 'Campo obrigatório:', de: 'Pflichtfeld ausfüllen:', hi: 'कृपया आवश्यक फ़ील्ड भरें:' })} ${lbl}`;
        setShowStep2Extras(true);
      } else if (drinkFieldCfg?.visible && drinkFieldCfg.required && !drinkPreference.trim()) {
        const lbl = resolveConfigText(drinkFieldCfg.label, lang, 'Drink');
        errors.submit = `${pickLang(lang, { ar: 'يرجى اختيار:', fr: 'Veuillez choisir :', amz: 'ⴼⵔⵏ :', en: 'Please choose:', es: 'Por favor elige:', zh: '请选择：', pt: 'Selecione:', de: 'Bitte wählen:', hi: 'कृपया चुनें:' })} ${lbl}`;
      } else {
        for (const cf of visibleCustomFields) {
          if (!cf.required) continue;
          const val = customFieldValues[cf.key];
          const isMissing = cf.type === 'checkbox' ? val !== true : !String(val || '').trim();
          if (isMissing) {
            const lbl = resolveConfigText(cf.label, lang, cf.key);
            errors.submit = `${pickLang(lang, { ar: 'يرجى إكمال الحقل المطلوب:', fr: 'Champ requis manquant :', amz: 'ⵉⵍⵍⴰ ⵓⴳⵔ ⵉⴱⵣⵣⵉⵣ:', en: 'Please complete required field:', es: 'Completa el campo obligatorio:', zh: '请填写必填项：', pt: 'Preencha o campo obrigatório:', de: 'Pflichtfeld ausfüllen:', hi: 'कृपया आवश्यक फ़ील्ड पूरा करें:' })} ${lbl}`;
            break;
          }
        }
      }
    }

    if (!allowAdminBypass && !errors.clientPhone && !errors.clientName) {
      if (hasReachedBookingCap) {
        const capTicketsSuffix = isPhoneVerifiedForAutofill
          ? ` (${activeClientUpcomingBookings.map((b) => b.ticketNumber).join(' • ')})`
          : '';
        errors.submit = pickLang(lang, {
          ar: `لديك حالياً موعد نشط مسجل على هذا الرقم${capTicketsSuffix}. يرجى إتمامه أو إلغاؤه أولاً عبر صفحة التتبع.`,
          fr: `Vous avez déjà 1 rendez-vous actif sur ce numéro${capTicketsSuffix}. Veuillez le gérer depuis le suivi.`,
          amz: `ⵜⵍⴰⴷ 1 ⵓⵙⵉⵀⴰⵔ ⵉⵕⵥⵎⵏ ⵖⴼ ⵓⵟⵟⵓⵏ ⴰⴷ${capTicketsSuffix}.`,
          en: `You already have 1 active booking on this phone number${capTicketsSuffix}. Please manage it in Ticket Tracking.`,
          es: `Ya tienes 1 reserva activa con este teléfono${capTicketsSuffix}.`,
          zh: `该手机号当前已有 1 个有效预约${capTicketsSuffix}，请先在预约追踪中处理。`,
          pt: `Já tem 1 reserva ativa neste número${capTicketsSuffix}. Faça a gestão no acompanhamento.`,
          de: `Sie haben bereits 1 aktive Buchung unter dieser Nummer${capTicketsSuffix}. Bitte in der Verfolgung verwalten.`,
          hi: `इस नंबर पर पहले से 1 सक्रिय बुकिंग है${capTicketsSuffix}। कृपया टिकट ट्रैकिंग में प्रबंधित करें।`,
        });
      } else {
        const rateCheck = evaluateClientBookingRateLimit({
          bookings: liveBookings,
          deviceFingerprint,
          clientIpHash,
          clientPhone,
        });
        if (!rateCheck.allowed) {
          errors.submit = formatRateLimitError(rateCheck.reason, rateCheck.retryAfterSeconds);
        }
      }
    }

    setFieldErrors(errors);

    const hasErrors = Object.keys(errors).length > 0;
    if (hasErrors) {
      if (errors.clientName || errors.clientPhone) {
        setCurrentStep(1);
        setTimeout(() => {
          if (errors.clientName) {
            nameInputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
            nameInputRef.current?.focus();
          } else {
            phoneInputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
            phoneInputRef.current?.focus();
          }
        }, 50);
      } else if (errors.date || errors.timeSlot) {
        setExpandedTimeOption('specific');
        setCurrentStep(3);
        setTimeout(() => {
          if (errors.date) {
            dateInputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
            dateInputRef.current?.focus();
          } else if (errors.timeSlot) {
            timeSlotSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
          }
        }, 70);
      } else if (errors.services) {
        setCurrentStep(4);
        setTimeout(() => {
          servicesSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }, 70);
      }
      return false;
    }

    flushEarlyClientSave();
    return true;
  };

  // Core Booking Creation & Immediate Auto-Confirmation (No manual admin approval wait required)
  const submitBookingRecord = async (methodUsed: 'site' | 'whatsapp') => {
    if (isSubmitting) return;

    if (!allowAdminBypass) {
      let latestBookings =
        liveBookings.length >= getAllBookings().length ? liveBookings : getAllBookings();
      try {
        const freshServerBookings = await fetchAllBookingsOnce();
        if (freshServerBookings.length > 0) {
          latestBookings = freshServerBookings;
          setLiveBookings(freshServerBookings);
        }
      } catch {
        // Fallback to live snapshot cache if offline
      }

      const freshRate = evaluateClientBookingRateLimit({
        bookings: latestBookings,
        deviceFingerprint,
        clientIpHash,
        clientPhone,
      });
      if (!freshRate.allowed) {
        setFieldErrors((prev) => ({
          ...prev,
          submit: formatRateLimitError(freshRate.reason, freshRate.retryAfterSeconds),
        }));
        return;
      }

      const currentActive = getClientActiveUpcomingBookings({
        bookings: latestBookings,
        todayStr: getLocalTodayString(),
        deviceFingerprint,
        clientIpHash,
        clientPhone,
      });
      if (currentActive.length >= MAX_ACTIVE_BOOKINGS_PER_CLIENT) {
        const capTicketsSuffix = isPhoneVerifiedForAutofill
          ? ` (${currentActive.map((b) => b.ticketNumber).join(' • ')})`
          : '';
        setFieldErrors((prev) => ({
          ...prev,
          submit: pickLang(lang, {
            ar: `عذراً، لا يمكن حجز أكثر من موعد واحد نشط بنفس رقم الهاتف${capTicketsSuffix}. يرجى إلغاء الموعد الحالي أولاً أو انتظار موعدك.`,
            fr: `Un seul rendez-vous actif est autorisé par numéro de téléphone${capTicketsSuffix}. Veuillez gérer votre RDV actuel d’abord.`,
            amz: `ⴰⵡⵜⵜⵓ: 1 ⵓⵙⵉⵀⴰⵔ ⵉⵕⵥⵎⵏ ⵉ ⵓⵟⵟⵓⵏ ⵏ ⵜⵉⵍⵉⴼⵓⵏ${capTicketsSuffix}.`,
            en: `Only 1 active upcoming booking is allowed per phone number${capTicketsSuffix}. Please cancel your active booking first.`,
            es: `Solo se permite 1 reserva activa por número de teléfono${capTicketsSuffix}.`,
            zh: `每个手机号仅限 1 个有效预约${capTicketsSuffix}，请先取消当前预约或等待完成。`,
            pt: `Apenas é permitida 1 marcação ativa por número de telefone${capTicketsSuffix}. Cancele a atual primeiro.`,
            de: `Pro Telefonnummer ist nur 1 aktiver Termin erlaubt${capTicketsSuffix}. Bitte stornieren Sie zuerst den aktuellen Termin.`,
            hi: `प्रति फ़ोन नंबर केवल 1 सक्रिय बुकिंग की अनुमति है${capTicketsSuffix}। कृपया पहले वर्तमान बुकिंग रद्द करें।`,
          }),
        }));
        return;
      }
    }

    setIsSubmitting(true);
    setFieldErrors({});

    if (!allowAdminBypass) {
      const initialNotifEnv = detectNotificationEnvironment();
      setTicketNotifResult({
        granted: initialNotifEnv.permission === 'granted',
        subscribed: false,
        permission: initialNotifEnv.permission,
        reason: initialNotifEnv.reason,
        env: initialNotifEnv,
      });
      setNotifSubscribedForTicket(initialNotifEnv.permission === 'granted');
    }

    try {
      const loyaltyTag = isFreeWashEligible
        ? pickLang(lang, {
            ar: `🎁 غسل شعر مجاني (الزيارة رقم ${nextVisitNumber})`,
            fr: `🎁 Shampoing offert (Visite #${nextVisitNumber})`,
            amz: `🎁 ⴰⵙⵉⵔⵉⴷ ⴼⴰⴱⵓⵔ (ⵜⵉⵔⵣⵉ #${nextVisitNumber})`,
            en: `🎁 Free Hair Wash (Visit #${nextVisitNumber})`,
            es: `🎁 Lavado gratis (Visita #${nextVisitNumber})`,
            zh: `🎁 免费洗发（第 ${nextVisitNumber} 次光临）`,
            pt: `🎁 Lavagem grátis (Visita #${nextVisitNumber})`,
            de: `🎁 Kostenlose Haarwäsche (Besuch #${nextVisitNumber})`,
            hi: `🎁 मुफ़्त हेयर वॉश (विज़िट #${nextVisitNumber})`,
          })
        : crmCustomDiscount > 0
        ? pickLang(lang, {
            ar: `🎁 تخفيض ولاء (\u200E-${crmCustomDiscount} MAD\u200E)`,
            fr: `🎁 Remise fidélité (-${crmCustomDiscount} MAD)`,
            amz: `🎁 ⴰⵙⵙⵏⵇⵙ ⵏ ⵜⵖⵓⵏⵉ (-${crmCustomDiscount} MAD)`,
            en: `🎁 Loyalty Discount (-${crmCustomDiscount} MAD)`,
            es: `🎁 Descuento fidelidad (-${crmCustomDiscount} MAD)`,
            zh: `🎁 会员积分折扣 (-${crmCustomDiscount} MAD)`,
            pt: `🎁 Desconto de fidelidade (-${crmCustomDiscount} MAD)`,
            de: `🎁 Treuerabatt (-${crmCustomDiscount} MAD)`,
            hi: `🎁 लॉयल्टी छूट (-${crmCustomDiscount} MAD)`,
          })
        : crmProfile?.isVip
        ? pickLang(lang, {
            ar: '⭐ عميل VIP',
            fr: '⭐ Client VIP',
            amz: '⭐ ⴰⵎⵙⴰⵖ VIP',
            en: '⭐ VIP Client',
            es: '⭐ Cliente VIP',
            zh: '⭐ VIP 贵宾客户',
            pt: '⭐ Cliente VIP',
            de: '⭐ VIP-Kunde',
            hi: '⭐ VIP ग्राहक',
          })
        : undefined;

      const customExtrasParts: string[] = [];
      if (drinkFieldCfg?.visible && drinkPreference) {
        const drinkLabel = resolveConfigText(drinkFieldCfg.label, lang, 'المشروب');
        const matchedOpt = drinkFieldCfg.choiceOptions?.find((o) => o.value === drinkPreference);
        const optDisplay = matchedOpt
          ? resolveConfigText(matchedOpt.label, lang, drinkPreference)
          : drinkPreference;
        customExtrasParts.push(`${drinkLabel}: ${optDisplay}`);
      }
      for (const cf of visibleCustomFields) {
        const val = customFieldValues[cf.key];
        if (cf.type === 'checkbox') {
          if (val === true) {
            customExtrasParts.push(`${resolveConfigText(cf.label, lang, cf.key)}: ✓`);
          }
        } else if (String(val || '').trim()) {
          const rawStr = String(val).trim();
          const matchedOpt = cf.choiceOptions?.find((o) => o.value === rawStr);
          const displayVal = matchedOpt ? resolveConfigText(matchedOpt.label, lang, rawStr) : rawStr;
          customExtrasParts.push(`${resolveConfigText(cf.label, lang, cf.key)}: ${displayVal}`);
        }
      }
      const combinedNotesText = [notes.trim(), ...customExtrasParts].filter(Boolean).join(' • ');
      const trimmedClientNotes = combinedNotesText.slice(0, 400);
      const effectiveTimeSlot =
        timeSlot && timeSlot !== 'FLEXIBLE'
          ? timeSlot
          : earliestAvailableSlot?.timeSlot || dayAvailability.availableSlots[0] || STANDARD_DAY_SLOTS[0];
      const nowConfirmedIso = new Date().toISOString();
      const unifiedTicketNumber = `#${verificationCode.replace(/^#+/, '')}`;

      const newBooking = await createNewBooking({
        ticketNumber: unifiedTicketNumber,
        services: [],
        cartItemsSummary: effectiveCartItems,
        barberId: selectedBarber.id,
        barberName: barberNameLocalized,
        barberColor: selectedBarber.themeColor || '#D97706',
        date,
        timeSlot: effectiveTimeSlot,
        isFlexibleTime: false,
        totalDurationMinutes: totalSelectedMinutes,
        clientName: clientName.trim() || 'Client',
        clientPhone: clientPhone.trim() || '-',
        clientEmail: clientEmail.trim() || undefined,
        clientLanguage: lang,
        clientNotes: trimmedClientNotes || undefined,
        notes: [trimmedClientNotes, loyaltyTag || ''].filter(Boolean).join(' | ').slice(0, 500),
        originalTotalMAD: effectiveServicesOriginalSubtotal,
        finalTotalMAD: grandTotal,
        totalSavingsMAD: effectiveTotalSavings + crmCustomDiscount,
        noWaitApplied: liveBasePricing.noWaitSummary?.applied ?? false,
        noWaitLocked: liveBasePricing.noWaitSummary?.locked ?? false,
        noWaitFeeMAD: liveBasePricing.noWaitSummary?.feeMAD ?? 0,
        bookingMethod: methodUsed,
        status: allowAdminBypass ? 'confirmed' : 'pending',
        whatsappVerificationCode: methodUsed === 'whatsapp' ? verificationCode : undefined,
        whatsappConfirmedAt:
          allowAdminBypass && methodUsed === 'whatsapp' ? nowConfirmedIso : undefined,
        accessVerificationMethod: allowAdminBypass
          ? 'staff'
          : methodUsed === 'whatsapp'
          ? 'whatsapp_code'
          : 'ticket_phone',
        cihReceiptName: cihReceiptName || undefined,
        cihReceiptPreview: cihReceiptPreview || undefined,
        cihReceiptUploadedAt: cihReceiptUploadedAt || undefined,
        loyaltyRewardApplied: loyaltyTag,
        deviceFingerprint: allowAdminBypass ? undefined : deviceFingerprint,
        clientIpHash: allowAdminBypass ? undefined : clientIpHash,
        isAdminWalkIn: allowAdminBypass ? true : undefined,
      });

      if (!allowAdminBypass) {
        recordClientBookingAttempt(clientPhone);
      }

      try {
        confetti({
          particleCount: 80,
          spread: 90,
          origin: { y: 0.6 },
          colors: ['#eab308', '#dc2626', '#ffffff', '#2563eb'],
        });
      } catch {
        // ignore
      }

      if (crmCustomDiscount > 0 && clientPhone.replace(/\D/g, '').length >= 8) {
        consumeClientDiscountOnBooking(
          clientPhone.trim(),
          clientName.trim(),
          crmCustomDiscount,
          crmClientsMap
        ).catch((consumeErr) => console.warn('Discount consumption sync note:', consumeErr));
      }

      if (!allowAdminBypass && newBooking.clientPhone.trim()) {
        rememberTrackedTicket(
          newBooking.ticketNumber,
          newBooking.clientPhone,
          newBooking.clientName
        );
      }
      setCreatedBooking(newBooking);
      setStepDirection('next');
      setCurrentStep(5);
      scrollToWizardTop();
      setNotes('');
      setCihReceiptName('');
      setCihReceiptPreview('');
      setCihReceiptUploadedAt('');
      setTimeOptionMode('earliest');
      setExpandedTimeOption(null);
      setTimeSlot('');
      setWantCihOnlinePayment(false);
      setInspectedBusySlot(null);
      if (onBookingConfirmed) onBookingConfirmed(newBooking);

      if (!allowAdminBypass) {
        const currentEnv = detectNotificationEnvironment();
        if (currentEnv.permission === 'granted') {
          void requestResilientClientNotifications({
            clientPhone: newBooking.clientPhone,
            clientName: newBooking.clientName,
            lang,
            allowPrompt: false,
          }).then((res) => {
            setTicketNotifResult(res);
            setNotifSubscribedForTicket(res.granted);
          });
        } else if (
          currentEnv.supported &&
          currentEnv.isSecureContext &&
          currentEnv.permission === 'default' &&
          methodUsed === 'site' &&
          !hasPromptedNotifRef.current
        ) {
          hasPromptedNotifRef.current = true;
          setShowNotifConsentModal(true);
        }
      }
    } catch (err) {
      console.error('Failed to save booking to Firestore:', err);
      setFieldErrors((prev) => ({
        ...prev,
        submit: pickLang(lang, {
          ar: 'تعذر تسجيل الحجز في السحابة حالياً. يرجى المحاولة مرة أخرى.',
          fr: 'Impossible d’enregistrer la réservation sur le serveur. Veuillez réessayer.',
          amz: 'ⵓⵔ ⵉⵣⵎⵉⵔ ⴰⴷ ⵉⵣⵎⵎⴻⵎ ⴰⵙⵉⵀⵍ ⵖⵉⵍⴰ. ⴰⵔⵎ ⵜⵉⴽⴽⵍⵜ ⵢⴰⴹⵏ.',
          en: 'Unable to save booking to cloud right now. Please try again.',
          es: 'No se pudo guardar la reserva ahora. Inténtalo de nuevo.',
          zh: '暂时无法将预约保存到云端，请重试。',
          pt: 'Não foi possível guardar a reserva agora. Tente novamente.',
          de: 'Buchung konnte derzeit nicht gespeichert werden. Bitte erneut versuchen.',
          hi: 'अभी क्लाउड में बुकिंग सहेजी नहीं जा सकी। कृपया पुनः प्रयास करें।',
        }),
      }));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleConfirmBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    if (!validateForm()) return;
    await submitBookingRecord('site');
  };

  const handleExternalWhatsAppConfirmClick = (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (isConfirmDisabled) {
      e.preventDefault();
      if (!isSubmitting) {
        validateForm();
      }
      return;
    }
    if (!validateForm()) {
      e.preventDefault();
      return;
    }
    // Allow browser to open wa.me link natively via <a target="_blank"> while immediately confirming & recording booking in Step 3
    void submitBookingRecord('whatsapp');
  };

  // Smart Waitlist Submit Handler (rate-limited & deduplicated for anti-spam)
  const handleJoinWaitlist = async () => {
    const errors: { clientName?: string; clientPhone?: string; submit?: string } = {};
    const digits = clientPhone.replace(/\D/g, '');
    const canonicalPhone = normalizeMoroccanPhoneDigits(clientPhone);

    const phoneCheck = allowAdminBypass
      ? { valid: true }
      : isValidClientBookingPhone(clientPhone);

    if (isClientBanned) {
      errors.clientPhone = pickLang(lang, {
        ar: 'هذا الرقم محظور ولا يمكنه الانضمام لقائمة الانتظار.',
        fr: 'Numéro restreint.',
        amz: 'ⵓⵟⵟⵓⵏ ⴰⴷ ⵉⵜⵜⵓⴳⴷⵍ.',
        en: 'This phone number is restricted.',
        es: 'Número restringido.',
        zh: '此号码受限，无法加入候补名单。',
        pt: 'Este número está restrito.',
        de: 'Diese Telefonnummer ist gesperrt.',
        hi: 'यह फ़ोन नंबर प्रतिबंधित है।',
      });
    } else if (!allowAdminBypass && !phoneCheck.valid) {
      errors.clientPhone = pickLang(lang, {
        ar: 'يرجى إدخال رقم هاتف مغربي أو دولي صحيح للانضمام لقائمة الانتظار.',
        fr: 'Veuillez saisir un numéro valide (marocain ou international).',
        amz: 'ⵙⵙⴽⵛⵎ ⵓⵟⵟⵓⵏ ⵏ ⵜⵉⵍⵉⴼⵓⵏ ⵉⵖⵓⴷⴰⵏ.',
        en: 'Please enter a valid Moroccan or international phone number to join the waitlist.',
        es: 'Por favor ingresa un teléfono válido.',
        zh: '请输入有效的摩洛哥或国际手机号码以加入候补名单。',
        pt: 'Introduza um número marroquino ou internacional válido para a lista de espera.',
        de: 'Bitte geben Sie eine gültige Nummer für die Warteliste ein.',
        hi: 'प्रतीक्षा सूची में जुड़ने के लिए कृपया मान्य फ़ोन नंबर दर्ज करें।',
      });
    } else if (allowAdminBypass && digits.length < 8) {
      errors.clientPhone = pickLang(lang, {
        ar: 'يرجى إدخال رقم هاتف صحيح للانضمام لقائمة الانتظار.',
        fr: 'Veuillez saisir votre numéro de téléphone valide.',
        amz: 'ⵙⵙⴽⵛⵎ ⵓⵟⵟⵓⵏ ⵏ ⵜⵉⵍⵉⴼⵓⵏ ⵉⵖⵓⴷⴰⵏ.',
        en: 'Please enter a valid phone number to join the waitlist.',
        es: 'Por favor ingresa un teléfono válido.',
        zh: '请输入有效的手机号码以加入候补名单。',
        pt: 'Introduza um número de telefone válido.',
        de: 'Bitte geben Sie eine gültige Telefonnummer ein.',
        hi: 'कृपया प्रतीक्षा सूची के लिए मान्य फ़ोन नंबर दर्ज करें।',
      });
    }

    if (!clientName.trim() || (!allowAdminBypass && clientName.trim().length < 2)) {
      errors.clientName = pickLang(lang, {
        ar: 'يرجى إدخال اسمك الكريم للانضمام لقائمة الانتظار.',
        fr: 'Veuillez saisir votre nom complet.',
        amz: 'ⵙⵙⴽⵛⵎ ⵉⵙⵎ ⵏⵏⴽ ⵉⵖⵓⴷⴰⵏ.',
        en: 'Please enter your full name to join the waitlist.',
        es: 'Por favor ingresa tu nombre completo.',
        zh: '请输入您的姓名以加入候补名单。',
        pt: 'Introduza o seu nome completo para entrar na lista de espera.',
        de: 'Bitte geben Sie Ihren vollständigen Namen für die Warteliste ein.',
        hi: 'प्रतीक्षा सूची में जुड़ने के लिए कृपया अपना पूरा नाम दर्ज करें।',
      });
    }

    if (errors.clientName || errors.clientPhone) {
      setFieldErrors((prev) => ({ ...prev, ...errors }));
      if (errors.clientName) {
        (waitlistNameRef.current || nameInputRef.current)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        (waitlistNameRef.current || nameInputRef.current)?.focus();
      } else if (errors.clientPhone) {
        (waitlistPhoneRef.current || phoneInputRef.current)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        (waitlistPhoneRef.current || phoneInputRef.current)?.focus();
      }
      return;
    }

    if (!allowAdminBypass) {
      const dedupeKey = `${canonicalPhone}|${selectedBarber.id}|${date}`;
      const existingWaiting = getAllWaitlistEntries().some(
        (w) =>
          w.status === 'waiting' &&
          normalizeMoroccanPhoneDigits(w.clientPhone) === canonicalPhone &&
          w.barberId === selectedBarber.id &&
          w.date === date
      );
      let sessionDupe = submittedWaitlistKeysRef.current.has(dedupeKey);
      if (!sessionDupe) {
        try {
          const rawSaved = sessionStorage.getItem('sb_waitlist_dedupe_v1');
          const arr = rawSaved ? (JSON.parse(rawSaved) as string[]) : [];
          sessionDupe = Array.isArray(arr) && arr.includes(dedupeKey);
        } catch {
          // ignore
        }
      }
      if (existingWaiting || sessionDupe) {
        setFieldErrors((prev) => ({
          ...prev,
          submit: pickLang(lang, {
            ar: 'طلبك مسجل بالفعل في قائمة الانتظار لهذا اليوم والحلاق.',
            fr: 'Votre demande est déjà enregistrée sur la liste d’attente pour ce jour.',
            amz: 'ⴰⵙⵓⵜⵔ ⵏⵏⴽ ⵉⵜⵜⵓⵣⵎⵎⴻⵎ ⵢⴰⴷ ⴳ ⵜⵍⴳⴰⵎⵜ ⵏ ⵓⵇⵇⵍ.',
            en: 'You are already registered on the waitlist for this barber and date.',
            es: 'Ya estás registrado en la lista de espera para este día.',
            zh: '您已登记该理发师当日的候补名单。',
            pt: 'Já está registado na lista de espera para este barbeiro e data.',
            de: 'Sie stehen bereits auf der Warteliste für diesen Friseur und Tag.',
            hi: 'आप इस नाई और तारीख़ के लिए पहले से प्रतीक्षा सूची में पंजीकृत हैं।',
          }),
        }));
        return;
      }

      const waitlistRate = evaluateClientWaitlistRateLimit();
      if (!waitlistRate.allowed) {
        setFieldErrors((prev) => ({
          ...prev,
          submit: formatRateLimitError(waitlistRate.reason, waitlistRate.retryAfterSeconds),
        }));
        return;
      }
    }

    setFieldErrors((prev) => ({ ...prev, clientName: undefined, clientPhone: undefined, submit: undefined }));
    setWaitlistSubmitting(true);
    try {
      const anyTimeLabel = pickLang(lang, {
        ar: 'أي توقيت متاح في هذا اليوم',
        fr: 'N’importe quelle heure libre',
        amz: 'ⴽⵓ ⵜⵉⵣⵉ ⵉⵕⵥⵎⵏ',
        en: 'Any open time today',
        es: 'Cualquier hora libre ese día',
        zh: '当天任意空闲时段',
        pt: 'Qualquer horário livre hoje',
        de: 'Jede freie Zeit heute',
        hi: 'आज कोई भी उपलब्ध समय',
      });
      const defaultSrvLabel = pickLang(lang, {
        ar: 'حلاقة',
        fr: 'Coupe de cheveux',
        amz: 'ⵜⴰⴽⵔⴹⴰ ⵏ ⵓⵣⵣⴰⵔ',
        en: 'Haircut',
        es: 'Corte',
        zh: '理发',
        pt: 'Corte de cabelo',
        de: 'Haarschnitt',
        hi: 'हेयरकट',
      });
      await addToWaitlist({
        barberId: selectedBarber.id,
        barberName: barberNameLocalized,
        date,
        preferredTime:
          waitlistPreferredTime && waitlistPreferredTime !== 'ANY'
            ? waitlistPreferredTime
            : timeSlot || anyTimeLabel,
        clientName: clientName.trim(),
        clientPhone: clientPhone.trim(),
        servicesSummary: effectiveCartItems.map((i) => i.name).join(', ') || defaultSrvLabel,
      });
      if (!allowAdminBypass) {
        recordClientWaitlistAttempt();
        const dedupeKey = `${canonicalPhone}|${selectedBarber.id}|${date}`;
        submittedWaitlistKeysRef.current.add(dedupeKey);
        try {
          const rawSaved = sessionStorage.getItem('sb_waitlist_dedupe_v1');
          const arr = rawSaved ? (JSON.parse(rawSaved) as string[]) : [];
          const next = Array.from(new Set([...(Array.isArray(arr) ? arr : []), dedupeKey])).slice(-20);
          sessionStorage.setItem('sb_waitlist_dedupe_v1', JSON.stringify(next));
        } catch {
          // ignore
        }
      }
      setWaitlistSuccess(true);
      setTimeout(() => setWaitlistSuccess(false), 6000);
    } catch (err) {
      console.error('Waitlist join error:', err);
      setFieldErrors((prev) => ({
        ...prev,
        submit: pickLang(lang, {
          ar: 'تعذر التسجيل في قائمة الانتظار حالياً.',
          fr: 'Erreur lors de l’inscription en liste d’attente.',
          amz: 'ⵜⵓⵛⵛⴹⴰ ⴳ ⵓⵣⵎⵎⴻⵎ ⵏ ⵓⵇⵇⵍ.',
          en: 'Unable to join the waitlist right now.',
          es: 'No se pudo unir a la lista de espera.',
          zh: '暂时无法加入候补名单。',
          pt: 'Não foi possível entrar na lista de espera agora.',
          de: 'Eintragung in die Warteliste derzeit nicht möglich.',
          hi: 'अभी प्रतीक्षा सूची में शामिल नहीं हो सके।',
        }),
      }));
    } finally {
      setWaitlistSubmitting(false);
    }
  };

  const handleCopyTicket = (ticket: string) => {
    void safeCopyToClipboard(ticket);
    setCopiedTicket(true);
    setTimeout(() => setCopiedTicket(false), 2000);
  };

  // Compress image CIH receipts cleanly so they sync safely inside Firestore
  const handleCihReceiptUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const processed = await processCihReceiptFile(file);
    setCihReceiptName(processed.cihReceiptName);
    setCihReceiptPreview(processed.cihReceiptPreview);
    setCihReceiptUploadedAt(processed.cihReceiptUploadedAt);
  };

  // Foolproof Programmatic PNG Ticket Download via HTML5 <canvas>
  const handleDownloadTicketPng = async () => {
    if (!createdBooking || isDownloading) return;
    setIsDownloading(true);
    try {
      await downloadTicketAsPng(createdBooking, qrCodeDataUrl, lang);
    } catch (err) {
      console.error('Programmatic PNG ticket download failed:', err);
    } finally {
      setIsDownloading(false);
    }
  };

  // Localized UI Texts (Stage 1 5-Step Flow)
  const ui = {
    title: pickLang(lang, {
      ar: 'حجز موعد سريع',
      fr: 'Réservation Rapide & Tarifs',
      en: 'Quick Appointment Booking',
      amz: 'ⴰⵙⵔⵓⵙ ⵓⵙⵔⵉⴷ ⴷ ⵡⴰⵜⵉⴳ',
      es: 'Reserva Rápida y Tarifas',
      zh: '快速预约与价目',
      pt: 'Marcação Rápida e Tarifas',
      de: 'Schnelle Terminbuchung',
      hi: 'त्वरित अपॉइंटमेंट बुकिंग',
    }),
    subtitle: pickLang(lang, {
      ar: 'أدخل اسمك ورقم هاتفك أولاً، ثم اختر الحلاق والوقت والخدمات بكل سلاسة.',
      fr: 'Saisissez votre nom et téléphone, puis choisissez barbier, horaire et prestations.',
      en: 'Enter your name & phone first, then pick barber, time & services effortlessly.',
      amz: 'ⵙⵙⴽⵛⵎ ⵉⵙⵎ ⴷ ⵜⵉⵍⵉⴼⵓⵏ ⵣⵡⴰⵔ, ⴼⵔⵏ ⴰⵎⴽⵔⴰⴹ ⴷ ⵓⴽⵓⴷ ⴷ ⵜⵡⵓⵔⵉⵡⵉⵏ.',
      es: 'Ingresa tu nombre y teléfono primero, luego elige barbero, hora y servicios.',
      zh: '请先输入您的姓名和手机号，再轻松选择理发师、时间与服务。',
      pt: 'Introduza primeiro o seu nome e telefone e depois escolha barbeiro, hora e serviços.',
      de: 'Geben Sie zuerst Name und Telefon ein und wählen Sie dann Friseur, Zeit & Leistungen.',
      hi: 'पहले अपना नाम और फ़ोन दर्ज करें, फिर आसानी से नाई, समय और सेवाएं चुनें।',
    }),
    step1ClientVerify: allowAdminBypass
      ? pickLang(lang, {
          ar: '1. بيانات الزبون والتحقق *',
          fr: '1. Coordonnées client *',
          en: '1. Client Details *',
          amz: '1. ⵉⵏⵖⵎⵉⵙⵏ ⵏ ⵓⵎⵙⴰⵖ *',
          es: '1. Datos del cliente *',
          zh: '1. 客户资料 *',
          pt: '1. Dados do cliente *',
          de: '1. Kundendaten *',
          hi: '1. ग्राहक विवरण *',
        })
      : pickLang(lang, {
          ar: '1. الاسم ورقم الهاتف والتحقق *',
          fr: '1. Nom, Téléphone & Vérification *',
          en: '1. Name, Phone & Verification *',
          amz: '1. ⵉⵙⵎ, ⵜⵉⵍⵉⴼⵓⵏ ⴷ ⵓⵙⵏⵜⵎ *',
          es: '1. Nombre, Teléfono y Verificación *',
          zh: '1. 姓名、手机号与验证 *',
          pt: '1. Nome, Telefone e Verificação *',
          de: '1. Name, Telefon & Bestätigung *',
          hi: '1. नाम, फ़ोन और सत्यापन *',
        }),
    step5Confirm: pickLang(lang, {
      ar: '5. التأكيد والخلاص',
      fr: '5. Confirmation & Règlement',
      en: '5. Confirmation & Payment',
      amz: '5. ⴰⵙⵏⵜⵎ ⴷ ⵓⴼⵔⴰ',
      es: '5. Confirmación y Pago',
      zh: '5. 确认与付款',
      pt: '5. Confirmação e Pagamento',
      de: '5. Bestätigung & Zahlung',
      hi: '5. पुष्टि और भुगतान',
    }),
    btnSubmit: allowAdminBypass
      ? pickLang(lang, {
          ar: 'تأكيد الحجز واستخراج التذكرة',
          fr: 'Confirmer & Obtenir le Ticket',
          en: 'Confirm Booking & Get Ticket',
          amz: 'ⵙⵙⴷⵓ ⴰⵙⵔⵓⵙ ⴷ ⵜⵉⴽⵉ',
          es: 'Confirmar Reserva y Obtener Ticket',
          zh: '确认预约并生成电子票',
          pt: 'Confirmar Reserva e Obter Bilhete',
          de: 'Buchung bestätigen & Ticket erhalten',
          hi: 'बुकिंग की पुष्टि करें और टिकट प्राप्त करें',
        })
      : pickLang(lang, {
          ar: 'إرسال طلب الحجز واستخراج التذكرة',
          fr: 'Envoyer la demande & Obtenir le Ticket',
          en: 'Submit Request & Get Ticket',
          amz: 'ⴰⵣⵏ ⴰⵙⵓⵜⵔ ⴷ ⵜⵉⴽⵉ',
          es: 'Enviar Solicitud y Obtener Ticket',
          zh: '提交预约申请并获取电子票',
          pt: 'Enviar Pedido e Obter Bilhete',
          de: 'Buchungsanfrage senden & Ticket erhalten',
          hi: 'बुकिंग अनुरोध भेजें और टिकट प्राप्त करें',
        }),
    btnWhatsappConfirm: pickLang(lang, {
      ar: 'إرسال طلب الحجز عبر واتساب',
      fr: 'Envoyer la demande via WhatsApp',
      en: 'Send Booking Request via WhatsApp',
      amz: 'ⴰⵣⵏ ⴰⵙⵓⵜⵔ ⴳ WhatsApp',
      es: 'Enviar solicitud por WhatsApp',
      zh: '通过 WhatsApp 发送预约申请',
      pt: 'Enviar pedido por WhatsApp',
      de: 'Buchungsanfrage per WhatsApp senden',
      hi: 'WhatsApp से बुकिंग अनुरोध भेजें',
    }),
    roleOwner: pickLang(lang, {
      ar: 'المالك وخبير الحلاقة',
      fr: 'Propriétaire & Maître Barbier',
      en: 'Owner & Master Barber',
      amz: 'ⴰⵎⵙⴱⴷⴰⴷ',
      es: 'Propietario y Maestro Barbero',
      zh: '创始人兼首席理发师',
      pt: 'Proprietário & Mestre Barbeiro',
      de: 'Inhaber & Meisterfriseur',
      hi: 'मालिक और मास्टर नाई',
    }),
  };

  // Find barber contact for Step 5 ticket buttons
  const createdBarber = createdBooking
    ? (mergedTeam.find((b) => b.id === createdBooking.barberId) || mergedTeam[0])
    : selectedBarber;

  const chosenBarberPhone = createdBarber.phone || salonSettings.salonPhone || '0635392503';
  const chosenBarberWa = createdBarber.whatsappNumber || liveSalonWhatsappDigits;
  const activeBarberColor = createdBarber.themeColor || '#D97706';

  const hasInvalidStep5Slot =
    !allowAdminBypass &&
    (!isDateWithinBookingHorizon(date, todayLocalStr, effectiveHorizonDays) ||
      dayAvailability.isPastDay ||
      dayAvailability.isSalonClosedDay ||
      dayAvailability.availableSlots.length === 0 ||
      !timeSlot ||
      !dayAvailability.availableSlots.includes(timeSlot));

  const isConfirmDisabled =
    isSubmitting ||
    (allowAdminBypass
      ? !timeSlot.trim()
      : hasReachedBookingCap || isClientBanned || hasInvalidStep5Slot || !acceptedSalonRules);

  const wizardEnterHandlerRef = useRef<(e: KeyboardEvent) => void>(() => {});
  wizardEnterHandlerRef.current = (e: KeyboardEvent) => {
    if (
      e.key !== 'Enter' ||
      e.repeat ||
      e.isComposing ||
      e.ctrlKey ||
      e.metaKey ||
      e.altKey ||
      e.shiftKey
    ) {
      return;
    }
    if (createdBooking || isReturningLookupOpen || isBarberSwitcherOpen || showNotifConsentModal) {
      return;
    }

    const rawTarget = e.target instanceof HTMLElement ? e.target : null;
    const isInsideWizard = Boolean(
      (rawTarget && bookingCardRef.current?.contains(rawTarget)) ||
        (isEmbeddedModal && (!rawTarget || rawTarget === document.body))
    );
    if (!isInsideWizard) return;

    if (rawTarget) {
      const tag = rawTarget.tagName;
      if (tag === 'TEXTAREA' || tag === 'SELECT' || rawTarget.isContentEditable) return;
      if (rawTarget.closest('a, [role="dialog"], [data-wizard-native="true"]')) return;
      if (currentStep === 3 && timeOptionMode === 'waitlist' && expandedTimeOption === 'waitlist') {
        return;
      }
      if (creditDisputeOpen || settlementOptionOpen) return;
      if (rawTarget.closest('button') && !rawTarget.closest('[data-wizard-option="true"]')) {
        return;
      }
    }

    if (currentStep < 5) {
      e.preventDefault();
      e.stopPropagation();
      handleNextStep();
      return;
    }

    if (currentStep === 5) {
      if (isConfirmDisabled) {
        e.preventDefault();
        if (!isSubmitting) validateForm();
        return;
      }
      e.preventDefault();
      e.stopPropagation();
      if (!isSubmitting && validateForm()) {
        void submitBookingRecord(isWhatsappConfirmActive ? 'whatsapp' : 'site');
      }
    }
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => wizardEnterHandlerRef.current(e);
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, []);

  const waConfirmUrl = buildBookingWhatsAppConfirmUrl(liveSalonWhatsappDigits, {
    lang,
    verificationCode,
    clientName: clientName.trim() || 'Client',
    clientPhone: clientPhone.trim() || '-',
    barberName: barberNameLocalized,
    servicesText:
      effectiveCartItems.map((i) => i.name).join(' + ') ||
      pickLang(lang, {
        ar: 'حلاقة',
        fr: 'Coupe',
        amz: 'ⵜⴰⴽⵔⴹⴰ',
        en: 'Haircut',
        es: 'Corte',
        zh: '理发',
        pt: 'Corte',
        de: 'Haarschnitt',
        hi: 'हेयरकट',
      }),
    date,
    timeSlot: timeSlot || earliestAvailableSlot?.timeSlot || dayAvailability.availableSlots[0] || '',
    totalPriceMAD: grandTotal,
  });

  const wizardSteps = [
    {
      step: 1 as const,
      label: pickLang(lang, {
        ar: 'البيانات',
        fr: 'Infos',
        amz: 'ⵉⵏⵖⵎⵉⵙⵏ',
        en: 'Info',
        es: 'Datos',
        zh: '信息',
        pt: 'Dados',
        de: 'Daten',
        hi: 'विवरण',
      }),
    },
    {
      step: 2 as const,
      label: pickLang(lang, {
        ar: 'الحلاق',
        fr: 'Barbier',
        amz: 'ⴰⵎⴽⵔⴰⴹ',
        en: 'Barber',
        es: 'Barbero',
        zh: '理发师',
        pt: 'Barbeiro',
        de: 'Friseur',
        hi: 'नाई',
      }),
    },
    {
      step: 3 as const,
      label: pickLang(lang, {
        ar: 'الوقت',
        fr: 'Horaire',
        amz: 'ⴰⴽⵓⴷ',
        en: 'Time',
        es: 'Hora',
        zh: '时间',
        pt: 'Hora',
        de: 'Zeit',
        hi: 'समय',
      }),
    },
    {
      step: 4 as const,
      label: pickLang(lang, {
        ar: 'الخدمات',
        fr: 'Services',
        amz: 'ⵜⵉⵡⵓⵔⵉⵡⵉⵏ',
        en: 'Services',
        es: 'Servicios',
        zh: '服务',
        pt: 'Serviços',
        de: 'Leistungen',
        hi: 'सेवाएं',
      }),
    },
    {
      step: 5 as const,
      label: createdBooking
        ? pickLang(lang, {
            ar: 'التذكرة',
            fr: 'Ticket',
            amz: 'ⵜⵉⴽⵉ',
            en: 'Ticket',
            es: 'Ticket',
            zh: '电子票',
            pt: 'Bilhete',
            de: 'Ticket',
            hi: 'टिकट',
          })
        : pickLang(lang, {
            ar: 'التأكيد',
            fr: 'Confirmer',
            amz: 'ⴰⵙⵏⵜⵎ',
            en: 'Confirm',
            es: 'Confirmar',
            zh: '确认',
            pt: 'Confirmar',
            de: 'Bestätigen',
            hi: 'पुष्टि',
          }),
    },
  ];

  const activeStepMeta = wizardSteps.find((s) => s.step === currentStep) || wizardSteps[0];
  const wizardProgressPercent = Math.round((currentStep / wizardSteps.length) * 100);

  const lastAssistantStateSigRef = useRef<string>('');
  useEffect(() => {
    if (!onBookingStateChange) return;
    const totalSavingsWithCrm = Math.max(0, effectiveTotalSavings + crmCustomDiscount);
    const nextState: AssistantBookingState = {
      currentRoute: 'booking',
      bookingStep: currentStep,
      bookingStepLabel: activeStepMeta.label,
      selectedBarberId: selectedBarber.id,
      selectedBarberName: barberNameLocalized,
      selectedDate: date || undefined,
      selectedTimeSlot: timeSlot || undefined,
      selectedServices: effectiveCartItems.map((item) => ({
        name: item.name,
        originalPriceMAD: item.originalPrice,
        finalPriceMAD: item.finalPrice,
        ...(item.discountApplied ? { discountApplied: item.discountApplied } : {}),
        ...(item.serviceId === 'no-wait-fee' || item.isLockedNoWaitFee
          ? { isNoWaitFee: true }
          : {}),
        ...(item.isComplimentaryGift ? { isComplimentaryGift: true } : {}),
      })),
      originalSubtotalMAD: effectiveServicesOriginalSubtotal,
      finalTotalMAD: grandTotal,
      totalSavingsMAD: totalSavingsWithCrm,
      noWaitApplied: Boolean(liveBasePricing.noWaitSummary?.applied),
      noWaitFeeMAD: liveBasePricing.noWaitSummary?.applied
        ? liveBasePricing.noWaitSummary.feeMAD
        : 0,
      totalDurationMinutes: totalSelectedMinutes,
      ...(liveBasePricing.comboApplied ? { comboApplied: liveBasePricing.comboApplied } : {}),
      hasCreatedTicket: Boolean(createdBooking),
    };
    const sig = JSON.stringify(nextState);
    if (lastAssistantStateSigRef.current === sig) return;
    lastAssistantStateSigRef.current = sig;
    onBookingStateChange(nextState);
  }, [
    onBookingStateChange,
    currentStep,
    activeStepMeta.label,
    selectedBarber.id,
    barberNameLocalized,
    date,
    timeSlot,
    effectiveCartItems,
    effectiveServicesOriginalSubtotal,
    grandTotal,
    effectiveTotalSavings,
    crmCustomDiscount,
    liveBasePricing.noWaitSummary,
    liveBasePricing.comboApplied,
    totalSelectedMinutes,
    createdBooking,
  ]);

  const createdTicketHasQueueSkip = Boolean(
    createdBooking &&
      /تفادي الانتظار|Coupe-File|Queue Avoidance/i.test(createdBooking.notes || '')
  );

  const handleRedeemPointsTier = async (tier: {
    id: string;
    pointsCost: number;
    discountMAD: number;
    rewardKind?: 'free_wash' | 'free_mask' | 'discount';
  }) => {
    const phoneToUse = clientPhone.trim() || recognizedClient?.clientPhone || '';
    const nameToUse = clientName.trim() || recognizedClient?.clientName || crmProfile?.clientName || 'Client';
    if (!phoneToUse) return;
    setRedeemingPointsTierId(tier.id);
    try {
      const saved = await redeemLoyaltyPointsForDiscount({
        phone: phoneToUse,
        clientName: nameToUse,
        pointsCost: tier.pointsCost,
        discountMAD: tier.discountMAD,
        rewardKind: tier.rewardKind,
        verifiedVisits: Math.max(pastVisitsCount, recognizedClient?.verifiedVisits ?? 0),
        crmMap: crmClientsMap,
      });
      if (recognizedClient) {
        setRecognizedClient((prev) =>
          prev
            ? {
                ...prev,
                loyaltyPoints: saved.loyaltyPoints ?? Math.max(0, prev.loyaltyPoints - tier.pointsCost),
                customDiscountMAD: saved.customDiscountMAD ?? prev.customDiscountMAD + tier.discountMAD,
              }
            : null
        );
      }
      sendDualAlert(
        tier.discountMAD > 0
          ? pickLang(lang, {
              ar: `تم تفعيل خصم \u200E-${tier.discountMAD} MAD\u200E بنجاح!`,
              fr: `Remise -${tier.discountMAD} MAD activée !`,
              amz: `ⴰⵙⵙⵏⵇⵙ -${tier.discountMAD} MAD ⵉⵕⵥⵎ!`,
              en: `-${tier.discountMAD} MAD discount activated!`,
              es: `¡Descuento de -${tier.discountMAD} MAD activado!`,
              zh: `已成功激活 -${tier.discountMAD} MAD 折扣！`,
              pt: `Desconto de -${tier.discountMAD} MAD ativado!`,
              de: `-${tier.discountMAD} MAD Rabatt aktiviert!`,
              hi: `-${tier.discountMAD} MAD छूट सक्रिय हो गई!`,
            })
          : pickLang(lang, {
              ar: 'تم تفعيل مكافأتك المجانية بنجاح!',
              fr: 'Votre soin offert a été activé !',
              amz: 'ⵜⴰⵙⵎⵖⵓⵔⵜ ⵏ ⴼⴰⴱⵓⵔ ⵜⵕⵥⵎ!',
              en: 'Free care reward activated!',
              es: '¡Tu premio gratuito ha sido activado!',
              zh: '您的免费护理奖励已成功激活！',
              pt: 'O seu cuidado gratuito foi ativado!',
              de: 'Kostenlose Pflege-Prämie aktiviert!',
              hi: 'आपका मुफ़्त केयर इनाम सक्रिय हो गया!',
            }),
        {
          body:
            tier.discountMAD > 0
              ? pickLang(lang, {
                  ar: 'تم خصم المبلغ تلقائياً من مجموع هذا الطلب.',
                  fr: 'La remise a été déduite automatiquement de votre total.',
                  amz: 'ⵉⵜⵜⵓⵙⵏⵇⵙ ⵓⵎⵉⴹⴰⵏ ⵙⴳ ⵓⵖⵔⵓⴷ.',
                  en: 'Discount automatically deducted from this booking total.',
                  es: 'Descuento aplicado automáticamente a tu total.',
                  zh: '折扣金额已自动从本次预约总额中扣除。',
                  pt: 'O desconto foi deduzido automaticamente do total.',
                  de: 'Der Rabatt wurde automatisch von Ihrer Gesamtsumme abgezogen.',
                  hi: 'छूट स्वतः आपकी बुकिंग राशि से घटा दी गई है।',
                })
              : pickLang(lang, {
                  ar: 'تم تسجيل مكافأة العناية المجانية لحجزك القادم.',
                  fr: 'Votre soin offert est enregistré pour votre visite.',
                  amz: 'ⵉⵜⵜⵓⵣⵎⵎⴻⵎ ⵓⵙⵉⵔⴷ / ⵓⵎⴰⵙⴽ ⴼⴰⴱⵓⵔ.',
                  en: 'Complimentary care reward saved on your profile.',
                  es: 'Premio gratuito registrado en tu perfil.',
                  zh: '免费护理奖励已保存至您的档案。',
                  pt: 'A recompensa gratuita foi guardada no seu perfil.',
                  de: 'Die kostenlose Prämie wurde in Ihrem Profil gespeichert.',
                  hi: 'मुफ़्त केयर इनाम आपकी प्रोफ़ाइल में सहेज लिया गया है।',
                }),
          type: 'success',
          skipSound: true,
        }
      );
    } finally {
      setRedeemingPointsTierId(null);
    }
  };

  const handleClientRecognized = (profile: RecognizedClientData) => {
    const cleanPhoneDigits = normalizeMoroccanPhoneDigits(profile.clientPhone);
    verifiedReturningPhoneRef.current = cleanPhoneDigits;
    hasManuallyEditedNameRef.current = false;
    lastAutoRecognizedPhoneRef.current = cleanPhoneDigits;
    setRecognizedClient(profile);
    setClientMode('returning');
    setClientName(profile.clientName);
    setClientPhone(profile.clientPhone);
    if (profile.clientEmail) {
      setClientEmail(profile.clientEmail);
    }
    if (profile.preferredBarberId && mergedTeam.some((b) => b.id === profile.preferredBarberId)) {
      onSelectBarberId(profile.preferredBarberId);
    }
    if (onClientIdentified && profile.clientPhone) {
      onClientIdentified(profile.clientPhone);
    }
    setFieldErrors((prev) => ({ ...prev, clientName: undefined, clientPhone: undefined }));
    flushEarlyClientSave(profile.clientName, profile.clientPhone);
  };

  const handleSelectFirstTime = () => {
    setClientMode('first_time');
    setRecognizedClient(null);
    setShowRecognizedHistory(false);
    setStepDirection('next');
    setCurrentStep(1);
    scrollToWizardTop();
  };

  const displayTimeSlotLabel =
    timeSlot && timeSlot !== 'FLEXIBLE'
      ? formatTimeHM(timeSlot, timeFormatMode)
      : earliestAvailableSlot?.timeSlot
      ? formatTimeHM(earliestAvailableSlot.timeSlot, timeFormatMode)
      : pickLang(lang, {
          ar: 'أقرب وقت متاح',
          fr: 'Premier créneau',
          amz: 'ⴰⴽⵓⴷ ⵉⵇⵔⴱⵏ',
          en: 'Earliest available',
          es: 'Próxima hora',
          zh: '最早可用时间',
          pt: 'Primeiro horário',
          de: 'Früheste Zeit',
          hi: 'सबसे नज़दीकी समय',
        });

  const stickyNavClass = isEmbeddedModal
    ? 'sticky bottom-0 z-30 p-2 rounded-2xl bg-white dark:bg-[#0D0F14] border border-stone-200 dark:border-zinc-800 shadow-lg grid grid-cols-3 gap-2.5'
    : 'sticky bottom-[60px] sm:bottom-3 z-30 p-2 rounded-2xl bg-white dark:bg-[#0D0F14] border border-zinc-200 dark:border-zinc-800 shadow-lg grid grid-cols-3 gap-2.5';

  const stepOffsetX = stepDirection === 'next' ? (isRtl ? -14 : 14) : isRtl ? 14 : -14;

  return (
    <section
      id="booking"
      className={
        isEmbeddedModal
          ? 'py-3 bg-transparent text-zinc-900 dark:text-white relative'
          : 'pt-6 pb-20 sm:pt-10 sm:pb-16 bg-[#FAF9F6] dark:bg-[#0B0C10] text-zinc-900 dark:text-white relative'
      }
    >
      {/* Ambient background glows (inline mode only) */}
      {!isEmbeddedModal && (
        <>
          <div className="absolute top-1/4 right-1/4 w-[350px] sm:w-[450px] h-[300px] bg-amber-500/[0.04] blur-[140px] rounded-full pointer-events-none" />
          <div className="absolute bottom-1/4 left-1/4 w-[350px] sm:w-[450px] h-[300px] bg-stone-400/[0.05] blur-[140px] rounded-full pointer-events-none" />
        </>
      )}

      {/* Symmetrical Centered Container across mobile, tablet, and desktop */}
      <div
        ref={bookingCardRef}
        onInputCapture={bumpBookingSessionActivity}
        onPointerDownCapture={bumpBookingSessionActivity}
        className={
          isEmbeddedModal
            ? 'w-full relative z-10'
            : 'max-w-3xl mx-auto px-4 sm:px-6 relative z-10'
        }
      >
        {/* Main Wizard Card Shell */}
        <div
          className={
            isEmbeddedModal
              ? 'bg-transparent p-0.5 space-y-3.5'
              : 'rounded-3xl bg-white dark:bg-[#0D0F14] border border-stone-200 dark:border-zinc-800 p-4 sm:p-7 shadow-xl space-y-5'
          }
        >
          {/* Header (Shown only in inline page mode; modal header already displays title) */}
          {!isEmbeddedModal && (
            <div className="text-center space-y-1.5">
              <p className="text-[11px] font-bold tracking-wide text-amber-700 dark:text-amber-400">
                {pickLang(lang, {
                  ar: 'صالون بومليك • حجز فوري ومباشر',
                  fr: 'Salon Boumlik • Réservation Directe',
                  amz: 'Salon Boumlik • ⴰⵙⵔⵓⵙ ⵓⵙⵔⵉⴷ',
                  en: 'Salon Boumlik • Instant Direct Booking',
                  es: 'Salon Boumlik • Reserva Directa',
                  zh: 'Salon Boumlik • 即时直约',
                  pt: 'Salon Boumlik • Marcação Direta',
                  de: 'Salon Boumlik • Direktbuchung',
                  hi: 'Salon Boumlik • त्वरित सीधी बुकिंग',
                })}
              </p>
              <h2 className="text-2xl sm:text-3xl font-black text-zinc-900 dark:text-white tracking-tight font-display">
                {ui.title}
              </h2>
              <p className="text-xs sm:text-sm text-zinc-500 dark:text-zinc-400 leading-relaxed max-w-md mx-auto">
                {ui.subtitle}
              </p>
            </div>
          )}

          {/* Configured Admin Booking Banners */}
          {!createdBooking && visibleBookingBanners.length > 0 && (
            <div className="space-y-2">
              {visibleBookingBanners.map((banner) => {
                const titleText = resolveConfigText(banner.title, lang);
                const msgText = resolveConfigText(banner.message, lang);
                const toneClasses =
                  banner.type === 'warning'
                    ? 'bg-amber-50 dark:bg-amber-950/35 border-amber-300 dark:border-amber-500/40 text-amber-950 dark:text-amber-100'
                    : banner.type === 'success'
                    ? 'bg-emerald-50 dark:bg-emerald-950/35 border-emerald-300 dark:border-emerald-500/40 text-emerald-950 dark:text-emerald-100'
                    : 'bg-sky-50 dark:bg-sky-950/30 border-sky-200 dark:border-sky-500/35 text-sky-950 dark:text-sky-100';
                return (
                  <div key={banner.id} className={`px-3.5 py-2.5 rounded-2xl border text-xs space-y-0.5 ${toneClasses}`}>
                    {titleText && <div className="font-black">{titleText}</div>}
                    {msgText && <p className="text-[11px] opacity-90 leading-relaxed">{msgText}</p>}
                  </div>
                );
              })}
            </div>
          )}

          {/* 5-Step Visual Progress Bar & Interactive Stepper */}
          <div className="space-y-2.5" role="region" aria-label="Booking Progress">
            {/* Numeric Progress Header + Full-Width Bar */}
            <div className="space-y-1 px-0.5">
              <div className="flex items-center justify-between text-[11px] font-bold">
                <span className="text-zinc-700 dark:text-zinc-200">
                  {pickLang(lang, {
                    ar: `الخطوة ${currentStep} من 5 — ${activeStepMeta.label}`,
                    fr: `Étape ${currentStep} sur 5 — ${activeStepMeta.label}`,
                    amz: `ⴰⵙⵓⵔⵉⴼ ${currentStep} ⵙⴳ 5 — ${activeStepMeta.label}`,
                    en: `Step ${currentStep} of 5 — ${activeStepMeta.label}`,
                    es: `Paso ${currentStep} de 5 — ${activeStepMeta.label}`,
                    zh: `第 ${currentStep}/5 步 — ${activeStepMeta.label}`,
                    pt: `Passo ${currentStep} de 5 — ${activeStepMeta.label}`,
                    de: `Schritt ${currentStep} von 5 — ${activeStepMeta.label}`,
                    hi: `चरण ${currentStep} / 5 — ${activeStepMeta.label}`,
                  })}
                </span>
                <div className="flex items-center gap-2">
                  {!createdBooking && (
                    <BookingSessionTimer
                      secondsLeft={sessionSecondsLeft}
                      totalSeconds={BOOKING_SESSION_DURATION_SECONDS}
                      lang={lang}
                      onManualRefresh={handleManualSessionRefresh}
                    />
                  )}
                  <span className="font-mono font-black text-amber-600 dark:text-amber-400 tabular-nums">
                    {wizardProgressPercent}%
                  </span>
                </div>
              </div>
              <div
                className="w-full h-1.5 rounded-full bg-stone-200 dark:bg-zinc-800 overflow-hidden"
                role="progressbar"
                aria-valuenow={wizardProgressPercent}
                aria-valuemin={0}
                aria-valuemax={100}
              >
                <div
                  className="h-full rounded-full bg-amber-500 transition-all duration-300 ease-out"
                  style={{ width: `${wizardProgressPercent}%` }}
                />
              </div>
            </div>

            <div className="relative grid grid-cols-5 gap-0.5 sm:gap-1">
              {/* Stepper Node Connector Track */}
              <div className="absolute top-3 sm:top-3.5 inset-x-5 sm:inset-x-10 h-0.5 bg-stone-200 dark:bg-zinc-800 rounded-full overflow-hidden flex justify-start">
                <div
                  className="h-full bg-amber-500 transition-all duration-300 ease-out"
                  style={{ width: `${((currentStep - 1) / 4) * 100}%` }}
                />
              </div>

              {wizardSteps.map((item) => {
                const isActive = currentStep === item.step;
                const isDone = currentStep > item.step;
                return (
                  <button
                    key={item.step}
                    type="button"
                    onClick={() => handleGoToStep(item.step)}
                    aria-current={isActive ? 'step' : undefined}
                    className="relative z-10 flex flex-col items-center gap-1 group cursor-pointer focus:outline-none min-w-0 min-h-[44px]"
                  >
                    <div
                      className={`w-6 h-6 sm:w-7 sm:h-7 rounded-full flex items-center justify-center text-[10px] sm:text-[11px] font-black font-mono transition-all duration-200 border ${
                        isActive
                          ? 'bg-amber-500 border-amber-400 text-black scale-105 shadow-sm shadow-amber-500/25'
                          : isDone
                          ? 'bg-amber-500/15 border-amber-500 text-amber-700 dark:text-amber-300'
                          : 'bg-stone-100 dark:bg-[#12141B] border-stone-300 dark:border-zinc-700 text-zinc-500 dark:text-zinc-400 group-hover:border-amber-500/50'
                      }`}
                    >
                      {isDone ? <Check className="w-3 h-3 sm:w-3.5 sm:h-3.5 stroke-[3]" /> : item.step}
                    </div>
                    <span
                      className={`text-[10.5px] sm:text-xs font-bold leading-snug transition-colors truncate max-w-full px-0.5 ${
                        isActive
                          ? 'text-amber-600 dark:text-amber-400'
                          : isDone
                          ? 'text-zinc-700 dark:text-zinc-300'
                          : 'text-zinc-500 dark:text-zinc-400'
                      }`}
                    >
                      {item.label}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Compact Live Selection Summary Strip */}
            {currentStep >= 2 && !createdBooking && (
              <div className="px-3 py-2 rounded-xl bg-stone-50 dark:bg-[#12141B] border border-stone-200 dark:border-zinc-800/90 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                  {clientName.trim() && (
                    <span className="text-zinc-800 dark:text-zinc-200 font-bold truncate max-w-[130px]">
                      {clientName.trim()}
                    </span>
                  )}

                  {currentStep >= 3 && (
                    <>
                      {clientName.trim() && <span className="text-zinc-300 dark:text-zinc-700">•</span>}
                      <button
                        type="button"
                        onClick={() => setIsBarberSwitcherOpen(true)}
                        title={pickLang(lang, {
                          ar: 'تغيير الحلاق السريع',
                          fr: 'Changer de barbier',
                          amz: 'ⵙⵏⴼⵍ ⴰⵎⴽⵕⴰⴹ',
                          en: 'Quick switch barber',
                          es: 'Cambiar barbero',
                          zh: '快速切换理发师',
                          pt: 'Trocar barbeiro',
                          de: 'Friseur schnell wechseln',
                          hi: 'नाई तुरंत बदलें',
                        })}
                        className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-lg bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-700 hover:border-amber-500 font-bold text-zinc-900 dark:text-white transition-colors cursor-pointer max-w-[175px]"
                      >
                        <span
                          className="w-2 h-2 rounded-full flex-shrink-0"
                          style={{ backgroundColor: selectedBarber.themeColor || '#D97706' }}
                        />
                        <span className="truncate">{barberNameLocalized}</span>
                        <ChevronDown className="w-3 h-3 text-zinc-400 shrink-0" />
                      </button>
                    </>
                  )}

                  {currentStep >= 4 && (
                    <>
                      <span className="text-zinc-300 dark:text-zinc-700">•</span>
                      <span className="font-mono text-[11px] text-amber-600 dark:text-amber-400 font-bold" dir="ltr">
                        {formatDateDMY(date)} · {displayTimeSlotLabel}
                      </span>
                      <span className="text-zinc-300 dark:text-zinc-700">•</span>
                      <span className="text-zinc-600 dark:text-zinc-400 font-medium">
                        {effectiveSelectedCount}{' '}
                        {pickLang(lang, {
                          ar: 'خدمة',
                          fr: 'srv.',
                          amz: 'ⵜⴰⵡⵓⵔⵉ',
                          en: 'srv.',
                          es: 'serv.',
                          zh: '项服务',
                          pt: 'serv.',
                          de: 'Leist.',
                          hi: 'सेवा',
                        })}{' '}
                        ({formatDurationMinutes(lang, totalSelectedMinutes, { approx: true, compact: true })})
                      </span>
                    </>
                  )}
                </div>

                {currentStep >= 4 && (
                  <bdi
                    dir="ltr"
                    className="inline-block font-mono font-black text-sm text-amber-600 dark:text-amber-400 tabular-nums"
                  >
                    {grandTotal} MAD
                  </bdi>
                )}
              </div>
            )}
          </div>

          <MotionConfig reducedMotion="user">
            <AnimatePresence mode="wait" initial={false}>
              {/* ========================================================= */}
              {/* STEP 1: CLIENT NAME, PHONE & VERIFICATION (FIRST STEP)    */}
              {/* ========================================================= */}
              {currentStep === 1 && (
                <motion.div
                  key="step-1"
                  initial={{ opacity: 0, x: stepOffsetX }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -stepOffsetX }}
                  transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                  className="space-y-3.5 pt-0.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="text-xs sm:text-sm font-bold text-zinc-800 dark:text-zinc-100 flex items-center gap-1.5">
                      <ShieldCheck className="w-4 h-4 text-amber-500" />
                      <span>{ui.step1ClientVerify}</span>
                    </label>
                    <button
                      type="button"
                      onClick={() => setIsReturningLookupOpen(true)}
                      className="min-h-[34px] px-2.5 py-1 rounded-lg bg-amber-500/12 hover:bg-amber-500/20 border border-amber-500/35 text-amber-800 dark:text-amber-300 text-[11px] font-black inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <QrCode className="w-3.5 h-3.5 flex-shrink-0" />
                      <span>
                        {pickLang(lang, {
                          ar: 'استرجاع بـ QR / السجل',
                          fr: 'Récupérer via QR',
                          amz: 'ⵔⴰⵔⴷ ⵙ QR',
                          en: 'Restore via QR',
                          es: 'Recuperar con QR',
                          zh: '通过二维码恢复资料',
                          pt: 'Recuperar via QR',
                          de: 'Per QR wiederherstellen',
                          hi: 'QR से डेटा वापस लाएं',
                        })}
                      </span>
                    </button>
                  </div>

                  {/* Essential Client Coordinates: Full Name & Moroccan / International Phone */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {(clientNameFieldCfg ? clientNameFieldCfg.visible : true) && (
                    <div>
                      <label className="block text-[11px] text-zinc-600 dark:text-zinc-300 font-semibold mb-1.5 flex items-center gap-1">
                        <User className={`w-3.5 h-3.5 ${fieldErrors.clientName ? 'text-red-500' : 'text-amber-500'}`} />
                        <span className={fieldErrors.clientName ? 'text-red-600 dark:text-red-400 font-bold' : ''}>
                          {resolveConfigText(
                            clientNameFieldCfg?.label,
                            lang,
                            pickLang(lang, {
                              ar: 'الاسم الكامل',
                              fr: 'Nom complet',
                              amz: 'ⵉⵙⵎ ⵓⵎⵎⵉⴷ',
                              en: 'Full Name',
                              es: 'Nombre completo',
                              zh: '姓名',
                              pt: 'Nome completo',
                              de: 'Vollständiger Name',
                              hi: 'पूरा नाम',
                            })
                          )}
                          {(clientNameFieldCfg ? clientNameFieldCfg.required : true) ? ' *' : ''}
                        </span>
                      </label>
                      <input
                        ref={nameInputRef}
                        type="text"
                        value={clientName}
                        onChange={(e) => {
                          const val = e.target.value;
                          hasManuallyEditedNameRef.current = val.trim().length > 0;
                          setClientName(val);
                          if (!allowAdminBypass && val.trim().length >= 2) {
                            rememberClientName(val);
                          }
                          if (fieldErrors.clientName && val.trim()) {
                            setFieldErrors((prev) => ({ ...prev, clientName: undefined }));
                          }
                        }}
                        onBlur={() => {
                          if (!allowAdminBypass && clientName.trim().length >= 2) {
                            rememberClientName(clientName);
                          }
                          flushEarlyClientSave();
                        }}
                        placeholder={resolveConfigText(
                          clientNameFieldCfg?.placeholder,
                          lang,
                          pickLang(lang, {
                            ar: 'مثال: حسن ايت بومليك',
                            fr: 'Ex: Hassan Ait Boumlik',
                            amz: 'ⴰⵎⴷⵢⴰ: ⵃⴰⵙⴰⵏ ⴰⵢⵜ ⴱⵓⵎⵍⵉⴽ',
                            en: 'e.g. Hassan Ait Boumlik',
                            es: 'Ej: Hassan Ait Boumlik',
                            zh: '例如：Hassan Ait Boumlik',
                            pt: 'Ex.: Hassan Ait Boumlik',
                            de: 'z. B. Hassan Ait Boumlik',
                            hi: 'उदा. हसन ऐत बूमलिक',
                          })
                        )}
                        aria-invalid={Boolean(fieldErrors.clientName)}
                        required={clientNameFieldCfg ? clientNameFieldCfg.required : true}
                        className={`w-full min-h-[46px] bg-stone-50 dark:bg-[#12141B] border rounded-xl px-3.5 py-2.5 text-sm text-zinc-900 dark:text-white placeholder-zinc-400 focus:outline-none transition-colors ${
                          fieldErrors.clientName
                            ? 'border-red-500 dark:border-red-500 ring-2 ring-red-500/20 focus:border-red-500'
                            : 'border-stone-200 dark:border-zinc-800 focus:border-amber-500'
                        }`}
                      />
                      {resolveConfigText(clientNameFieldCfg?.helper, lang) && (
                        <p className="mt-1 text-[10px] text-zinc-500 dark:text-zinc-400">
                          {resolveConfigText(clientNameFieldCfg?.helper, lang)}
                        </p>
                      )}
                      {fieldErrors.clientName && (
                        <p role="alert" className="mt-1 text-[11px] font-bold text-red-600 dark:text-red-400 flex items-center gap-1">
                          <AlertCircle className="w-3.5 h-3.5 flex-shrink-0" />
                          <span>{fieldErrors.clientName}</span>
                        </p>
                      )}
                    </div>
                    )}

                    {(clientPhoneFieldCfg ? clientPhoneFieldCfg.visible : true) && (
                    <div>
                      <label className="block text-[11px] text-zinc-600 dark:text-zinc-300 font-semibold mb-1.5 flex items-center gap-1">
                        <Phone className={`w-3.5 h-3.5 ${fieldErrors.clientPhone ? 'text-red-500' : 'text-amber-500'}`} />
                        <span className={fieldErrors.clientPhone ? 'text-red-600 dark:text-red-400 font-bold' : ''}>
                          {allowAdminBypass
                            ? pickLang(lang, {
                                ar: 'رقم الهاتف / واتساب (اختياري)',
                                fr: 'Numéro WhatsApp (Optionnel)',
                                amz: 'ⵓⵟⵟⵓⵏ ⵏ ⵜⵉⵍⵉⴼⵓⵏ (ⴰⴼⵔⴰⵏ)',
                                en: 'Phone / WhatsApp (Optional)',
                                es: 'Teléfono WhatsApp (Opcional)',
                                zh: '电话 / WhatsApp（选填）',
                                pt: 'Telefone / WhatsApp (Opcional)',
                                de: 'Telefon / WhatsApp (Optional)',
                                hi: 'फ़ोन / WhatsApp (वैकल्पिक)',
                              })
                            : `${resolveConfigText(
                                clientPhoneFieldCfg?.label,
                                lang,
                                pickLang(lang, {
                                  ar: 'رقم الهاتف (مغربي أو دولي)',
                                  fr: 'Téléphone / WhatsApp',
                                  amz: 'ⵓⵟⵟⵓⵏ ⵏ ⵜⵉⵍⵉⴼⵓⵏ',
                                  en: 'Phone / WhatsApp',
                                  es: 'Teléfono / WhatsApp',
                                  zh: '手机号 / WhatsApp',
                                  pt: 'Telefone / WhatsApp',
                                  de: 'Telefon / WhatsApp',
                                  hi: 'फ़ोन / WhatsApp',
                                })
                              )}${(clientPhoneFieldCfg ? clientPhoneFieldCfg.required : true) ? ' *' : ''}`}
                        </span>
                      </label>
                      <input
                        ref={phoneInputRef}
                        type="tel"
                        dir="ltr"
                        value={clientPhone}
                        onChange={(e) => {
                          const val = e.target.value;
                          setClientPhone(val);
                          if (
                            fieldErrors.clientPhone &&
                            (allowAdminBypass || (isValidClientBookingPhone(val).valid && !isClientBanned))
                          ) {
                            setFieldErrors((prev) => ({ ...prev, clientPhone: undefined, submit: undefined }));
                          } else if (fieldErrors.submit) {
                            setFieldErrors((prev) => ({ ...prev, submit: undefined }));
                          }
                        }}
                        onBlur={() => flushEarlyClientSave()}
                        placeholder={resolveConfigText(clientPhoneFieldCfg?.placeholder, lang, '06 35 39 25 03 / +33...')}
                        aria-invalid={Boolean(fieldErrors.clientPhone)}
                        required={!allowAdminBypass && (clientPhoneFieldCfg ? clientPhoneFieldCfg.required : true)}
                        className={`w-full min-h-[46px] bg-stone-50 dark:bg-[#12141B] border rounded-xl px-3.5 py-2.5 text-sm text-zinc-900 dark:text-white font-mono placeholder-zinc-400 focus:outline-none transition-colors ${
                          fieldErrors.clientPhone
                            ? 'border-red-500 dark:border-red-500 ring-2 ring-red-500/20 focus:border-red-500'
                            : 'border-stone-200 dark:border-zinc-800 focus:border-amber-500'
                        }`}
                      />
                      {resolveConfigText(clientPhoneFieldCfg?.helper, lang) && (
                        <p className="mt-1 text-[10px] text-zinc-500 dark:text-zinc-400">
                          {resolveConfigText(clientPhoneFieldCfg?.helper, lang)}
                        </p>
                      )}
                      {fieldErrors.clientPhone && (
                        <p role="alert" className="mt-1 text-[11px] font-bold text-red-600 dark:text-red-400 flex items-center gap-1">
                          <AlertCircle className="w-3.5 h-3.5 flex-shrink-0" />
                          <span>{fieldErrors.clientPhone}</span>
                        </p>
                      )}
                    </div>
                    )}
                  </div>

                  {clientName.trim().length >= 2 && cleanDigits.length >= 8 && !isClientBanned && (
                    <p className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5 px-1">
                      <CheckCircle2 className="w-3.5 h-3.5 flex-shrink-0" />
                      <span>
                        {pickLang(lang, {
                          ar: 'تم حفظ بياناتك تلقائياً ✓',
                          fr: 'Coordonnées enregistrées automatiquement ✓',
                          amz: 'ⵉⵜⵜⵓⵣⵎⵎⴻⵎ ⵓⵙⵉⵍⵖ ⵏⵏⴽ ✓',
                          en: 'Details saved automatically ✓',
                          es: 'Datos guardados automáticamente ✓',
                          zh: '您的资料已自动保存 ✓',
                          pt: 'Os seus dados foram guardados automaticamente ✓',
                          de: 'Ihre Daten wurden automatisch gespeichert ✓',
                          hi: 'आपका विवरण स्वतः सहेजा गया ✓',
                        })}
                      </span>
                    </p>
                  )}

                  {renderClientCreditAlertCard(false)}

                  {isClientBanned && !allowAdminBypass && (
                    <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-300 dark:border-red-500/50 text-red-700 dark:text-red-300 text-xs flex items-start gap-2 font-semibold">
                      <Ban className="w-4 h-4 text-red-500 flex-shrink-0 mt-0.5" />
                      <span>
                        {pickLang(lang, {
                          ar: `عذراً، تم تقييد هذا الرقم مؤقتاً بسبب تكرار عدم الحضور (No-Show). يرجى الاتصال بالصالون مباشرة على ${liveSalonDisplayPhone}.`,
                          fr: `Ce numéro est restreint suite à plusieurs absences (No-Show). Contactez le salon au ${liveSalonDisplayPhone}.`,
                          amz: `ⵓⵟⵟⵓⵏ ⴰⴷ ⵉⵜⵜⵓⴳⴷⵍ. ⵏⵢⴰⵍⴽⴰⵎ ⴷ ⵓⵙⴰⵍⵓⵏ ${liveSalonDisplayPhone}.`,
                          en: `This phone number is restricted due to repeated no-shows. Please call the salon at ${liveSalonDisplayPhone}.`,
                          es: `Este número está restringido por ausencias repetidas. Llama al salón: ${liveSalonDisplayPhone}.`,
                          zh: `抱歉，因多次爽约该号码已被临时限制，请直接致电门店：${liveSalonDisplayPhone}。`,
                          pt: `Este número está temporariamente restrito por faltas repetidas. Contacte o salão: ${liveSalonDisplayPhone}.`,
                          de: `Diese Nummer wurde wegen wiederholtem Nichterscheinen vorübergehend gesperrt. Kontakt: ${liveSalonDisplayPhone}.`,
                          hi: `बार-बार अनुपस्थिति के कारण यह नंबर अस्थायी रूप से प्रतिबंधित है। कृपया ${liveSalonDisplayPhone} पर कॉल करें।`,
                        })}
                      </span>
                    </div>
                  )}

                  {renderBookingCapBanner()}

                  {fieldErrors.submit && (
                    <div role="alert" className="p-3 rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-500/50 text-red-600 dark:text-red-300 text-xs font-bold flex items-center gap-2">
                      <AlertCircle className="w-4 h-4 flex-shrink-0 text-red-500" />
                      <span>{fieldErrors.submit}</span>
                    </div>
                  )}

                  {!allowAdminBypass &&
                    !isClientBanned &&
                    !isPhoneVerifiedForAutofill &&
                    cleanDigits.length >= 8 &&
                    isValidClientBookingPhone(clientPhone).valid && (
                      <div className="p-2.5 rounded-xl bg-stone-50 dark:bg-zinc-900/90 border border-stone-200 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                        <span className="font-semibold text-zinc-700 dark:text-zinc-300 flex items-center gap-1.5">
                          <ShieldCheck className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                          <span>
                            {pickLang(lang, {
                              ar: 'زبون سابق؟ استرجع بياناتك ونقاطك برقم التذكرة أو QR:',
                              fr: 'Déjà client ? Retrouvez vos points via Ticket / QR :',
                              amz: 'ⴰⵎⵙⴰⵖ ⴰⵇⴱⵓⵔ? ⵔⴰⵔⴷ ⵉⵙⵎ ⵏⵏⴽ ⵙ ⵜⵉⴽⵉ / QR:',
                              en: 'Returning client? Restore your points with Ticket / QR:',
                              es: '¿Ya eres cliente? Recupera tus puntos con Ticket / QR:',
                              zh: '老顾客？通过预约号或二维码恢复资料和积分：',
                              pt: 'Já é cliente? Recupere os seus dados e pontos por Bilhete / QR:',
                              de: 'Stammkunde? Daten & Punkte per Ticket / QR wiederherstellen:',
                              hi: 'पुराने ग्राहक? टिकट / QR से अपना विवरण और पॉइंट वापस पाएं:',
                            })}
                          </span>
                        </span>
                        <button
                          type="button"
                          onClick={() => setIsReturningLookupOpen(true)}
                          className="px-3 py-1.5 rounded-lg bg-white hover:bg-stone-100 dark:bg-zinc-800 dark:hover:bg-zinc-700 border border-stone-300 dark:border-zinc-700 text-zinc-800 dark:text-zinc-200 font-bold text-[11px] cursor-pointer transition-colors"
                        >
                          {pickLang(lang, {
                            ar: 'رقم التذكرة / QR',
                            fr: 'Ticket / QR',
                            amz: 'ⵜⵉⴽⵉ / QR',
                            en: 'Ticket / QR',
                            es: 'Ticket / QR',
                            zh: '票号 / 二维码',
                            pt: 'Bilhete / QR',
                            de: 'Ticket / QR',
                            hi: 'टिकट / QR',
                          })}
                        </button>
                      </div>
                    )}

                  {isPhoneVerifiedForAutofill &&
                    !isClientBanned &&
                    (recognizedClient ||
                      (cleanDigits.length >= 8 &&
                        (pastVisitsCount > 0 ||
                          (pointsSummary && pointsSummary.pointsBalance > 0) ||
                          crmProfile?.isVip ||
                          crmCustomDiscount > 0))) && (
                      <div className="space-y-2">
                        <ReturningLoyaltyStatusCard
                          compact
                          clientName={
                            clientName.trim() ||
                            recognizedClient?.clientName ||
                            crmProfile?.clientName ||
                            'Client'
                          }
                          clientPhone={clientPhone.trim() || recognizedClient?.clientPhone}
                          verifiedVisits={Math.max(
                            pastVisitsCount,
                            recognizedClient?.verifiedVisits ?? 0
                          )}
                          crmProfile={crmProfile}
                          loyaltyProgress={computeLoyaltyProgress(
                            Math.max(pastVisitsCount, recognizedClient?.verifiedVisits ?? 0),
                            lang,
                            loyaltyConfig
                          )}
                          pointsSummary={
                            pointsSummary ||
                            (recognizedClient
                              ? computeClientPointsSummary(
                                  recognizedClient.verifiedVisits,
                                  crmProfile,
                                  recognizedClient.pastBookings,
                                  loyaltyConfig,
                                  resolvedEffectivePricing.priceMap
                                )
                              : undefined)
                          }
                          isVip={Boolean(crmProfile?.isVip ?? recognizedClient?.isVip)}
                          customDiscountMAD={crmCustomDiscount}
                          lang={lang}
                          redeemingTierId={redeemingPointsTierId}
                          onRedeemTier={handleRedeemPointsTier}
                        />
                        {lastRebookableBooking && (
                          <button
                            type="button"
                            onClick={() => handleQuickRebook(lastRebookableBooking)}
                            className="w-full min-h-[42px] px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black flex items-center justify-between gap-2 shadow-sm transition-colors cursor-pointer"
                          >
                            <span className="flex items-center gap-1.5 min-w-0">
                              <RotateCcw className="w-3.5 h-3.5 flex-shrink-0" />
                              <span className="truncate">
                                {pickLang(lang, {
                                  ar: 'عاود نفس الحلاقة / نفس الحلاق',
                                  fr: 'Refaire la même coupe & barbier',
                                  amz: 'ⵄⴰⵡⴷ ⵜⴰⴽⵔⴹⴰ ⴷ ⵓⵎⴽⵕⴰⴹ',
                                  en: 'Repeat Last Haircut & Barber',
                                  es: 'Repetir mismo corte y barbero',
                                  zh: '再来一次相同理发与理发师',
                                  pt: 'Repetir o mesmo corte e barbeiro',
                                  de: 'Letzten Schnitt & Friseur wiederholen',
                                  hi: 'पिछला हेयरकट और नाई दोहराएं',
                                })}
                              </span>
                            </span>
                            <span className="px-2 py-0.5 rounded-lg bg-black/20 text-[10px] font-bold truncate max-w-[140px] flex-shrink-0">
                              {lastRebookableBooking.barberName}
                            </span>
                          </button>
                        )}
                      </div>
                    )}

                  {isWhatsappConfirmActive && !allowAdminBypass && (
                    <div className="px-3 py-2 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/25 border border-emerald-200/80 dark:border-emerald-500/30 flex items-center gap-2 text-[11px] font-medium text-emerald-900 dark:text-emerald-200">
                      <MessageCircle className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                      <span>
                        {pickLang(lang, {
                          ar: 'إرسال سريع لطلب الحجز عبر واتساب مفعّل في الخطوة الأخيرة (بانتظار موافقة الحلاق).',
                          fr: 'Envoi rapide via WhatsApp activé à la dernière étape (en attente d’approbation du barbier).',
                          amz: 'ⴰⵣⵏ ⵙ WhatsApp ⵉⵜⵜⵓⵙⵔⴰⵙ ⴳ ⵜⴳⵉⵔⴰ (ⵉⵜⵜⵔⴰⵊⵓ ⴰⵙⵏⵜⵎ ⵏ ⵓⵎⴽⵕⴰⴹ).',
                          en: 'Quick WhatsApp request is enabled on the final step (pending barber approval).',
                          es: 'Envío rápido por WhatsApp activo en el paso final (pendiente de aprobación del barbero).',
                          zh: '最后一步已启用 WhatsApp 快速预约（需等待理发师确认）。',
                          pt: 'O envio rápido por WhatsApp está ativo no último passo (aguarda aprovação do barbeiro).',
                          de: 'Schnelle WhatsApp-Anfrage im letzten Schritt aktiv (wartet auf Bestätigung).',
                          hi: 'अंतिम चरण में त्वरित WhatsApp अनुरोध सक्रिय है (नाई की मंज़ूरी लंबित)।',
                        })}
                      </span>
                    </div>
                  )}

                  {/* Compact Expandable Privacy Notice (Law 09-08) */}
                  {!allowAdminBypass && (
                    <div className="rounded-xl border border-stone-200/80 dark:border-zinc-800 bg-white dark:bg-zinc-950/40 overflow-hidden">
                      <button
                        type="button"
                        onClick={() => setShowStep2Privacy((p) => !p)}
                        aria-expanded={showStep2Privacy}
                        className="w-full px-3 py-2 flex items-center justify-between gap-2 text-[11px] font-semibold text-zinc-600 dark:text-zinc-300 hover:bg-stone-50 dark:hover:bg-zinc-900/50 transition-colors cursor-pointer"
                      >
                        <span className="flex items-center gap-1.5 min-w-0">
                          <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 flex-shrink-0" />
                          <span className="truncate">
                            {pickLang(lang, {
                              ar: 'حماية المعطيات الشخصية (القانون 09-08)',
                              fr: 'Protection des données (Loi 09-08)',
                              amz: 'ⴰⴼⵔⴰⴳ ⵏ ⵉⵙⴼⴽⴰ (ⴰⵙⵍⴳⵏ 09-08)',
                              en: 'Data Privacy Notice (Law 09-08)',
                              es: 'Protección de datos (Ley 09-08)',
                              zh: '个人数据保护（第 09-08 号法律）',
                              pt: 'Proteção de dados pessoais (Lei 09-08)',
                              de: 'Datenschutzhinweis (Gesetz 09-08)',
                              hi: 'व्यक्तिगत डेटा सुरक्षा (कानून 09-08)',
                            })}
                          </span>
                        </span>
                        <ChevronDown
                          className={`w-3.5 h-3.5 text-zinc-400 shrink-0 transition-transform duration-200 ${
                            showStep2Privacy ? 'rotate-180' : ''
                          }`}
                        />
                      </button>
                      <AnimatePresence initial={false}>
                        {showStep2Privacy && (
                          <motion.div
                            key="step1-privacy-drawer"
                            initial={{ height: 0, opacity: 0 }}
                            animate={{ height: 'auto', opacity: 1 }}
                            exit={{ height: 0, opacity: 0 }}
                            transition={{ duration: 0.18 }}
                            className="overflow-hidden border-t border-stone-200/70 dark:border-zinc-800/70 p-2.5"
                          >
                            <PrivacyNoticeBanner lang={lang} tone="adaptive" compact collapsible={false} />
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>
                  )}

                  {/* Step 1 Sticky Next CTA */}
                  <div
                    className={
                      isEmbeddedModal
                        ? 'sticky bottom-0 z-30 p-2 rounded-2xl bg-white dark:bg-[#0D0F14] border border-stone-200 dark:border-zinc-800 shadow-lg flex items-center'
                        : 'sticky bottom-[60px] sm:bottom-3 z-30 p-2 rounded-2xl bg-white dark:bg-[#0D0F14] border border-zinc-200 dark:border-zinc-800 shadow-lg flex items-center'
                    }
                  >
                    <button
                      type="button"
                      data-wizard-native="true"
                      onClick={handleNextStep}
                      className="w-full min-h-[46px] py-2.5 px-4 rounded-xl bg-amber-500 hover:bg-amber-400 text-black font-black text-xs sm:text-sm flex items-center justify-center gap-2 shadow-md shadow-amber-500/20 active:scale-[0.99] transition-all cursor-pointer"
                    >
                      <span>
                        {pickLang(lang, {
                          ar: 'التالي: اختيار الحلاق',
                          fr: 'Suivant : Choisir le barbier',
                          amz: 'ⵉⴷⴷⴰⵏ: ⴼⵔⵏ ⴰⵎⴽⵔⴰⴹ',
                          en: 'Next: Choose Barber',
                          es: 'Siguiente: Elegir barbero',
                          zh: '下一步：选择理发师',
                          pt: 'Seguinte: Escolher barbeiro',
                          de: 'Weiter: Friseur wählen',
                          hi: 'अगला: नाई चुनें',
                        })}
                      </span>
                      {isRtl ? <ChevronLeft className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                    </button>
                  </div>
                </motion.div>
              )}

              {/* ========================================================= */}
              {/* STEP 2: BARBER SELECTION                                  */}
              {/* ========================================================= */}
              {currentStep === 2 && (
                <motion.div
                  key="step-2"
                  initial={{ opacity: 0, x: stepOffsetX }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -stepOffsetX }}
                  transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                  className="space-y-4 pt-0.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <label className="text-xs sm:text-sm font-bold text-zinc-800 dark:text-zinc-100 flex items-center gap-1.5">
                        <User className="w-4 h-4 text-amber-500" />
                        <span>
                          {resolveConfigText(
                            barberFieldCfg?.label,
                            lang,
                            pickLang(lang, {
                              ar: '2. اختر الحلاق المفضل:',
                              fr: '2. Choisissez votre barbier :',
                              amz: '2. ⴼⵔⵏ ⴰⵎⴽⵔⴰⴹ:',
                              en: '2. Choose your barber:',
                              es: '2. Elige tu barbero:',
                              zh: '2. 选择您的理发师：',
                              pt: '2. Escolha o seu barbeiro:',
                              de: '2. Wählen Sie Ihren Friseur:',
                              hi: '2. अपना नाई चुनें:',
                            })
                          )}
                        </span>
                      </label>
                      {resolveConfigText(barberFieldCfg?.helper, lang) && (
                        <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                          {resolveConfigText(barberFieldCfg?.helper, lang)}
                        </p>
                      )}
                    </div>
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-zinc-500 dark:text-zinc-400 tabular-nums">
                      <Users className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                      <span>
                        {pickLang(lang, {
                          ar: `في الانتظار اليوم بالصالون: ${salonTodayWaitingCount}`,
                          fr: `En attente aujourd’hui : ${salonTodayWaitingCount}`,
                          amz: `ⴳ ⵓⵔⴰⵊⵓ ⴰⵙⵙⴰ: ${salonTodayWaitingCount}`,
                          en: `Waiting today: ${salonTodayWaitingCount}`,
                          es: `En espera hoy: ${salonTodayWaitingCount}`,
                          zh: `今日店内候位：${salonTodayWaitingCount}`,
                          pt: `Em espera hoje no salão: ${salonTodayWaitingCount}`,
                          de: 'Heute wartend: ' + salonTodayWaitingCount,
                          hi: `आज सैलून में प्रतीक्षा: ${salonTodayWaitingCount}`,
                        })}
                      </span>
                    </span>
                  </div>

                  {/* 2x2 Grid of Barbers with Restrained Availability & Identity Tone */}
                  <div className="grid grid-cols-2 gap-2.5">
                    {mergedTeam.map((barber) => {
                      const isSelected = selectedBarberId === barber.id;
                      const bName = barber.name[lang] || barber.name.ar;
                      const bSubtitle = barber.isOwner ? ui.roleOwner : null;
                      const ratingStats = computeBarberReviewStats(
                        barber.id,
                        firestoreReviews,
                        barber.rating
                      );
                      const bAvail = allBarbersAvailability[barber.id];
                      const openCount = bAvail?.availableSlots.length ?? 0;
                      const barberTone = getBarberIdentityTokens(barber.id, barber.name.ar, barber.colorName);

                      return (
                        <button
                          key={barber.id}
                          type="button"
                          data-wizard-option="true"
                          onClick={() => onSelectBarberId(barber.id)}
                          className={`p-3 rounded-2xl border text-start flex flex-col gap-2 transition-all cursor-pointer group relative overflow-hidden min-h-[108px] ${
                            isSelected
                              ? 'bg-amber-50/70 dark:bg-amber-500/10 border-2 border-amber-500 shadow-sm'
                              : 'bg-stone-50/70 dark:bg-[#12141B] border-stone-200 dark:border-zinc-800 hover:border-amber-500/40'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <img
                              src={barber.avatar}
                              alt={bName}
                              className={`w-10 h-10 rounded-full object-cover object-center bg-zinc-200 dark:bg-zinc-800 flex-shrink-0 ${
                                isSelected ? 'ring-2 ring-amber-500 ring-offset-1 dark:ring-offset-[#12141B]' : ''
                              }`}
                            />
                            <div className="flex flex-col items-end gap-1">
                              {isSelected && (
                                <div className="w-5 h-5 rounded-full bg-amber-500 text-black flex items-center justify-center shadow-xs flex-shrink-0">
                                  <Check className="w-3 h-3 stroke-[3]" />
                                </div>
                              )}
                              {!bAvail?.isSalonClosedDay && (
                                <span
                                  className={`text-[10px] font-bold px-1.5 py-0.5 rounded-md tabular-nums ${
                                    bAvail?.isBarberOffDay || openCount === 0
                                      ? 'bg-rose-500/10 text-rose-600 dark:text-rose-400'
                                      : 'bg-stone-200/70 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300'
                                  }`}
                                >
                                  {bAvail?.isBarberOffDay
                                    ? pickLang(lang, {
                                        ar: 'راحة',
                                        amz: 'ⴰⵙⵓⵏⴼⵓ',
                                        fr: 'Repos',
                                        en: 'OFF',
                                        es: 'Libre',
                                        zh: '休息',
                                        pt: 'Folga',
                                        de: 'Frei',
                                        hi: 'छुट्टी',
                                      })
                                    : `${openCount} ${pickLang(lang, {
                                        ar: 'متاح',
                                        amz: 'ⵉⵍⵍⴰ',
                                        fr: 'libres',
                                        en: 'open',
                                        es: 'libres',
                                        zh: '空位',
                                        pt: 'livres',
                                        de: 'frei',
                                        hi: 'खाली',
                                      })}`}
                                </span>
                              )}
                            </div>
                          </div>

                          <div className="min-w-0 space-y-0.5">
                            <span className="font-black text-zinc-900 dark:text-white text-sm flex items-center gap-1.5 truncate">
                              <span className={`w-2 h-2 rounded-full flex-shrink-0 ${barberTone.dotClass}`} />
                              <span className="truncate">{bName}</span>
                            </span>
                            {bSubtitle && (
                              <span className="text-[11px] font-medium text-amber-700 dark:text-amber-400 block truncate">
                                {bSubtitle}
                              </span>
                            )}

                            {/* Live Firestore Average Star-Rating Display */}
                            <div
                              className="pt-0.5 flex items-center gap-1.5 text-[11px]"
                              aria-label={`${ratingStats.averageRating} out of 5 stars from ${ratingStats.reviewCount} reviews`}
                            >
                              <div dir="ltr" className="flex items-center gap-0.5 flex-shrink-0">
                                {[1, 2, 3, 4, 5].map((starIndex) => {
                                  const fillPct = Math.max(
                                    0,
                                    Math.min(100, (ratingStats.averageRating - (starIndex - 1)) * 100)
                                  );
                                  return (
                                    <span
                                      key={starIndex}
                                      className="relative inline-block w-3 h-3 flex-shrink-0"
                                    >
                                      <Star className="w-3 h-3 text-zinc-300 dark:text-zinc-700" />
                                      {fillPct > 0 && (
                                        <span
                                          className="absolute inset-y-0 left-0 overflow-hidden"
                                          style={{ width: `${fillPct}%` }}
                                        >
                                          <Star className="w-3 h-3 text-amber-500 fill-amber-500" />
                                        </span>
                                      )}
                                    </span>
                                  );
                                })}
                              </div>
                              <span className="font-mono font-black text-zinc-900 dark:text-amber-300 tabular-nums">
                                {ratingStats.averageRating.toFixed(1)}
                              </span>
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  {/* Step 2 Sticky Back / Next CTA */}
                  <div className={stickyNavClass}>
                    <button
                      type="button"
                      data-wizard-native="true"
                      onClick={handlePrevStep}
                      className="col-span-1 min-h-[46px] py-2.5 px-3 rounded-xl bg-stone-100 hover:bg-stone-200 dark:bg-zinc-900 dark:hover:bg-zinc-800 border border-stone-200 dark:border-zinc-800 text-zinc-800 dark:text-zinc-200 font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                    >
                      {isRtl ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
                      <span>
                        {pickLang(lang, {
                          ar: 'السابق',
                          fr: 'Retour',
                          amz: 'ⵖⵔ ⴷⴼⴼⵉⵔ',
                          en: 'Back',
                          es: 'Atrás',
                          zh: '上一步',
                          pt: 'Voltar',
                          de: 'Zurück',
                          hi: 'पीछे',
                        })}
                      </span>
                    </button>
                    <button
                      type="button"
                      data-wizard-native="true"
                      onClick={handleNextStep}
                      className="col-span-2 min-h-[46px] py-2.5 px-4 rounded-xl bg-amber-500 hover:bg-amber-400 text-black font-black text-xs sm:text-sm flex items-center justify-center gap-2 shadow-md shadow-amber-500/20 active:scale-[0.99] transition-all cursor-pointer"
                    >
                      <span>
                        {pickLang(lang, {
                          ar: 'التالي: اختيار الوقت',
                          fr: 'Suivant : Choisir l’horaire',
                          amz: 'ⵉⴷⴷⴰⵏ: ⴼⵔⵏ ⴰⴽⵓⴷ',
                          en: 'Next: Choose Time',
                          es: 'Siguiente: Elegir hora',
                          zh: '下一步：选择时间',
                          pt: 'Seguinte: Escolher hora',
                          de: 'Weiter: Zeit wählen',
                          hi: 'अगला: समय चुनें',
                        })}
                      </span>
                      {isRtl ? <ChevronLeft className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                    </button>
                  </div>
                </motion.div>
              )}

              {/* ========================================================= */}
              {/* STEP 3: DATE & SMART QUEUE TIME SLOT SELECTION            */}
              {/* ========================================================= */}
              {currentStep === 3 && (
                <motion.div
                  key="step-3"
                  initial={{ opacity: 0, x: stepOffsetX }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -stepOffsetX }}
                  transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                  className="space-y-4 pt-0.5"
                >
                  {(() => {
                    const activeBarberTone = getBarberIdentityTokens(
                      selectedBarber.id,
                      selectedBarber.name.ar,
                      selectedBarber.colorName
                    );
                    const isEarliestExpanded = expandedTimeOption === 'earliest';
                    const isSpecificExpanded = expandedTimeOption === 'specific';
                    const isWaitlistExpanded = expandedTimeOption === 'waitlist';

                    const canonicalPhone = normalizeMoroccanPhoneDigits(clientPhone);
                    const waitlistDedupeKey = `${canonicalPhone}|${selectedBarber.id}|${date}`;
                    const isAlreadyRegisteredOnWaitlist =
                      !allowAdminBypass &&
                      canonicalPhone.length >= 8 &&
                      (submittedWaitlistKeysRef.current.has(waitlistDedupeKey) ||
                        getAllWaitlistEntries().some(
                          (w) =>
                            w.status === 'waiting' &&
                            normalizeMoroccanPhoneDigits(w.clientPhone) === canonicalPhone &&
                            w.barberId === selectedBarber.id &&
                            w.date === date
                        ));

                    const targetHourForAlternatives =
                      inspectedBusySlot ||
                      (timeSlot && timeSlot !== 'FLEXIBLE' && !dayAvailability.availableSlots.includes(timeSlot)
                        ? timeSlot
                        : '');

                    const exactHourAlternatives =
                      targetHourForAlternatives && !allowAdminBypass
                        ? mergedTeam.filter((b) => {
                            if (b.id === selectedBarber.id) return false;
                            const avail = allBarbersAvailability[b.id];
                            return (
                              avail &&
                              !avail.isPastDay &&
                              !avail.isSalonClosedDay &&
                              !avail.isBarberOffDay &&
                              avail.availableSlots.includes(targetHourForAlternatives)
                            );
                          })
                        : [];

                    const showBusyAlternatives =
                      !allowAdminBypass &&
                      Boolean(
                        inspectedBusySlot ||
                          dayAvailability.isBarberOffDay ||
                          dayAvailability.availableSlots.length === 0 ||
                          (timeSlot && !dayAvailability.availableSlots.includes(timeSlot))
                      );

                    return (
                      <div className="space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <label className="text-xs sm:text-sm font-bold text-zinc-800 dark:text-zinc-100 flex items-center gap-1.5">
                              <Calendar className="w-4 h-4 text-amber-500" />
                              <span>
                                {resolveConfigText(
                                  dateTimeFieldCfg?.label,
                                  lang,
                                  pickLang(lang, {
                                    ar: '3. التاريخ والتوقيت:',
                                    fr: '3. Date & créneau horaire :',
                                    amz: '3. ⴰⵙⴰⴽⵓⴷ ⴷ ⵓⴽⵓⴷ:',
                                    en: '3. Date & Time Slot:',
                                    es: '3. Fecha y horario:',
                                    zh: '3. 日期与时段：',
                                    pt: '3. Data e horário:',
                                    de: '3. Datum & Uhrzeit:',
                                    hi: '3. तारीख़ और समय:',
                                  })
                                )}
                              </span>
                            </label>
                            {resolveConfigText(dateTimeFieldCfg?.helper, lang) && (
                              <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                                {resolveConfigText(dateTimeFieldCfg?.helper, lang)}
                              </p>
                            )}
                          </div>
                          <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-zinc-600 dark:text-zinc-300 tabular-nums">
                            <Users className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                            <span>
                              {pickLang(lang, {
                                ar: `في الانتظار اليوم عند ${barberNameLocalized}: ${selectedBarberTodayWaitingCount}`,
                                fr: `En attente chez ${barberNameLocalized} : ${selectedBarberTodayWaitingCount}`,
                                amz: `ⴰⵔⴰⵊⵓ ⵖⵓⵔ ${barberNameLocalized}: ${selectedBarberTodayWaitingCount}`,
                                en: `Waiting for ${barberNameLocalized} today: ${selectedBarberTodayWaitingCount}`,
                                es: `En espera con ${barberNameLocalized}: ${selectedBarberTodayWaitingCount}`,
                                zh: `今日 ${barberNameLocalized} 候位：${selectedBarberTodayWaitingCount}`,
                                pt: `Em espera com ${barberNameLocalized} hoje: ${selectedBarberTodayWaitingCount}`,
                                de: `Heute wartend bei ${barberNameLocalized}: ${selectedBarberTodayWaitingCount}`,
                                hi: `आज ${barberNameLocalized} के पास प्रतीक्षा: ${selectedBarberTodayWaitingCount}`,
                              })}
                            </span>
                          </span>
                        </div>

                        {renderSpecialRulePricingNotice(false)}

                        {/* 3 Clean Options — Details Hidden Until Tapped */}
                        <div className="space-y-2.5">
                          {/* OPTION 1: Earliest Available Slot (Auto-Selected Default) */}
                          <div
                            className={`rounded-2xl border transition-all ${
                              timeOptionMode === 'earliest'
                                ? `bg-stone-50/90 dark:bg-[#12141B] border-amber-500/80 ${activeBarberTone.borderLeftClass} shadow-xs`
                                : 'bg-white dark:bg-[#101218] border-stone-200 dark:border-zinc-800 hover:border-amber-500/50'
                            }`}
                          >
                            <button
                              type="button"
                              aria-expanded={isEarliestExpanded}
                              onClick={() => {
                                setTimeOptionMode('earliest');
                                setExpandedTimeOption((prev) => (prev === 'earliest' ? null : 'earliest'));
                                setInspectedBusySlot(null);
                                if (earliestAvailableSlot) {
                                  setDate(earliestAvailableSlot.dateStr);
                                  setTimeSlot(earliestAvailableSlot.timeSlot);
                                }
                                setFieldErrors((prev) => ({ ...prev, date: undefined, timeSlot: undefined }));
                              }}
                              className="w-full min-h-[54px] px-3.5 py-3 flex items-center justify-between gap-2.5 text-start cursor-pointer"
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                <div
                                  className={`w-8 h-8 rounded-xl flex items-center justify-center flex-shrink-0 ${
                                    timeOptionMode === 'earliest'
                                      ? 'bg-amber-500 text-black'
                                      : 'bg-stone-100 dark:bg-zinc-900 text-amber-600 dark:text-amber-400'
                                  }`}
                                >
                                  <Zap className="w-4 h-4" />
                                </div>
                                <div className="min-w-0">
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <span className="text-xs sm:text-sm font-black text-zinc-900 dark:text-white">
                                      {pickLang(lang, {
                                        ar: 'أقرب وقت متاح',
                                        fr: 'Premier créneau disponible',
                                        amz: 'ⴰⴽⵓⴷ ⵉⵇⵔⴱⵏ',
                                        en: 'Earliest available time',
                                        es: 'Próxima hora disponible',
                                        zh: '最早可用时间',
                                        pt: 'Horário mais próximo',
                                        de: 'Früheste verfügbare Zeit',
                                        hi: 'सबसे नज़दीकी समय',
                                      })}
                                    </span>
                                    {timeOptionMode === 'earliest' && (
                                      <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-[10px] font-black">
                                        <Check className="w-3 h-3 stroke-[3]" />
                                        <span>
                                          {pickLang(lang, {
                                            ar: 'تلقائي',
                                            fr: 'Auto',
                                            amz: 'ⵜⵉⵍⵉⵍⵍⵉ',
                                            en: 'Auto',
                                            es: 'Auto',
                                            zh: '自动',
                                            pt: 'Auto',
                                            de: 'Auto',
                                            hi: 'स्वतः',
                                          })}
                                        </span>
                                      </span>
                                    )}
                                  </div>
                                  <div className="text-[11px] font-mono font-bold text-amber-700 dark:text-amber-400 truncate mt-0.5 tabular-nums">
                                    {earliestAvailableSlot ? (
                                      <bdi dir="ltr">
                                        {formatDateDMY(earliestAvailableSlot.dateStr)} · {formatTimeHM(earliestAvailableSlot.timeSlot, timeFormatMode)}
                                      </bdi>
                                    ) : (
                                      pickLang(lang, {
                                        ar: 'لا توجد حصة متاحة قريباً — استخدم لائحة الانتظار',
                                        fr: 'Aucun créneau libre — utilisez la liste d’attente',
                                        amz: 'ⵓⵔ ⵉⵍⵍⵉ ⵓⴽⵓⴷ ⵉⵇⵔⴱⵏ',
                                        en: 'No near open slot — try waitlist below',
                                        es: 'Sin huecos cercanos — usa lista de espera',
                                        zh: '近期暂无空位 — 请使用下方候补名单',
                                        pt: 'Sem horários próximos — use a lista de espera',
                                        de: 'Keine nahen freien Zeiten — Warteliste unten nutzen',
                                        hi: 'जल्द कोई समय उपलब्ध नहीं — नीचे प्रतीक्षा सूची आज़माएं',
                                      })
                                    )}
                                  </div>
                                </div>
                              </div>

                              <ChevronDown
                                className={`w-4 h-4 text-zinc-400 flex-shrink-0 transition-transform duration-200 ${
                                  isEarliestExpanded ? 'rotate-180 text-amber-600 dark:text-amber-400' : ''
                                }`}
                              />
                            </button>

                            <AnimatePresence initial={false}>
                              {isEarliestExpanded && (
                                <motion.div
                                  key="option-earliest-details"
                                  initial={{ opacity: 0, height: 0 }}
                                  animate={{ opacity: 1, height: 'auto' }}
                                  exit={{ opacity: 0, height: 0 }}
                                  transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                                  className="overflow-hidden"
                                >
                                  <div className="px-3.5 pb-3.5 pt-2 border-t border-stone-200/80 dark:border-zinc-800/80 space-y-2.5 text-xs">
                                    {earliestAvailableSlot ? (
                                      <>
                                        <div className="grid grid-cols-3 gap-2 text-center bg-white dark:bg-zinc-950/60 p-2 rounded-xl border border-stone-200/70 dark:border-zinc-800/80">
                                          <div>
                                            <span className="block text-[10px] text-zinc-500 dark:text-zinc-400 font-semibold">
                                              {pickLang(lang, {
                                                ar: 'الحلاق',
                                                fr: 'Barbier',
                                                amz: 'ⴰⵎⴽⵔⴰⴹ',
                                                en: 'Barber',
                                                es: 'Barbero',
                                                zh: '理发师',
                                                pt: 'Barbeiro',
                                                de: 'Friseur',
                                                hi: 'नाई',
                                              })}
                                            </span>
                                            <span className="mt-0.5 inline-flex items-center justify-center gap-1 font-black text-zinc-900 dark:text-white truncate max-w-full">
                                              <span className={`w-1.5 h-1.5 rounded-full flex-shrink-0 ${activeBarberTone.dotClass}`} />
                                              <span className="truncate">{barberNameLocalized}</span>
                                            </span>
                                          </div>
                                          <div className="border-s border-stone-200/70 dark:border-zinc-800/70">
                                            <span className="block text-[10px] text-zinc-500 dark:text-zinc-400 font-semibold">
                                              {pickLang(lang, {
                                                ar: 'التاريخ',
                                                fr: 'Date',
                                                amz: 'ⴰⵙⴰⴽⵓⴷ',
                                                en: 'Date',
                                                es: 'Fecha',
                                                zh: '日期',
                                                pt: 'Data',
                                                de: 'Datum',
                                                hi: 'तारीख़',
                                              })}
                                            </span>
                                            <bdi dir="ltr" className="mt-0.5 block font-mono font-black text-zinc-900 dark:text-white tabular-nums">
                                              {formatDateDMY(earliestAvailableSlot.dateStr)}
                                            </bdi>
                                          </div>
                                          <div className="border-s border-stone-200/70 dark:border-zinc-800/70">
                                            <span className="block text-[10px] text-zinc-500 dark:text-zinc-400 font-semibold">
                                              {pickLang(lang, {
                                                ar: 'الساعة',
                                                fr: 'Heure',
                                                amz: 'ⵜⵉⵣⵉ',
                                                en: 'Time',
                                                es: 'Hora',
                                                zh: '时间',
                                                pt: 'Hora',
                                                de: 'Uhrzeit',
                                                hi: 'समय',
                                              })}
                                            </span>
                                            <bdi dir="ltr" className="mt-0.5 block font-mono font-black text-amber-600 dark:text-amber-400 tabular-nums">
                                              {formatTimeHM(earliestAvailableSlot.timeSlot, timeFormatMode)}
                                            </bdi>
                                          </div>
                                        </div>
                                        <p className="text-[11px] text-zinc-600 dark:text-zinc-400 flex items-center gap-1.5">
                                          <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 flex-shrink-0" />
                                          <span>
                                            {pickLang(lang, {
                                              ar: `تم حجز أقرب حصة متاحة تلقائياً (${earliestAvailableSlot.openSlotsCount} أوقات مفتوحة في هذا اليوم).`,
                                              fr: `Premier créneau disponible sélectionné automatiquement (${earliestAvailableSlot.openSlotsCount} ouverts ce jour).`,
                                              amz: `ⵉⵜⵜⵓⵙⵜⵉ ⵓⴽⵓⴷ ⵉⵇⵔⴱⵏ ⵙ ⵜⵡⵓⵔⵉ ⵜⵓⵙⵔⵉⴷⵜ (${earliestAvailableSlot.openSlotsCount} ⵉⵕⵥⵎⵏ).`,
                                              en: `Earliest open slot automatically selected (${earliestAvailableSlot.openSlotsCount} open today).`,
                                              es: `Primera hora libre seleccionada automáticamente (${earliestAvailableSlot.openSlotsCount} disponibles).`,
                                              zh: `已自动选择最早空位（当日还有 ${earliestAvailableSlot.openSlotsCount} 个时段可用）。`,
                                              pt: `Horário livre mais próximo selecionado automaticamente (${earliestAvailableSlot.openSlotsCount} abertos hoje).`,
                                              de: `Früheste freie Zeit automatisch gewählt (${earliestAvailableSlot.openSlotsCount} heute frei).`,
                                              hi: `सबसे नज़दीकी खाली समय स्वतः चुना गया (आज ${earliestAvailableSlot.openSlotsCount} स्लॉट खुले हैं)।`,
                                            })}
                                          </span>
                                        </p>
                                      </>
                                    ) : (
                                      <div className="p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-300/60 dark:border-amber-500/35 text-amber-900 dark:text-amber-200 text-[11px] font-semibold">
                                        {pickLang(lang, {
                                          ar: `جميع أوقات ${barberNameLocalized} محجوزة خلال الأيام القادمة. يمكنك التسجيل في لائحة الانتظار أو اختيار وقت مع حلاق آخر متاح.`,
                                          fr: `Tous les créneaux de ${barberNameLocalized} sont complets. Inscrivez-vous sur la liste d’attente ou choisissez un autre créneau.`,
                                          amz: `${barberNameLocalized} ⵉⵞⵞⵓⵔ. ⵣⵎⵎⴻⵎ ⴳ ⵓⵇⵇⵍ ⵏⵖ ⴼⵔⵏ ⴰⴽⵓⴷ ⵢⴰⴹⵏ.`,
                                          en: `All upcoming slots for ${barberNameLocalized} are currently full. Join the waitlist or check other barbers.`,
                                          es: `Todos los turnos de ${barberNameLocalized} están completos. Únete a la lista de espera o elige otro horario.`,
                                          zh: `${barberNameLocalized} 近几日时段已满，您可加入候补或选择其他空位理发师。`,
                                          pt: `Todos os horários de ${barberNameLocalized} estão preenchidos. Entre na lista de espera ou veja outros barbeiros.`,
                                          de: `Alle kommenden Zeiten bei ${barberNameLocalized} sind voll. Warteliste nutzen oder anderen Friseur wählen.`,
                                          hi: `${barberNameLocalized} के आगामी सभी स्लॉट भर चुके हैं। प्रतीक्षा सूची में जुड़ें या अन्य नाई देखें।`,
                                        })}
                                      </div>
                                    )}
                                  </div>
                                </motion.div>
                              )}
                            </AnimatePresence>
                          </div>

                          {/* OPTION 2: Pick Your Available Date & Time */}
                          <div
                            className={`rounded-2xl border transition-all ${
                              timeOptionMode === 'specific'
                                ? `bg-stone-50/90 dark:bg-[#12141B] border-amber-500/80 ${activeBarberTone.borderLeftClass} shadow-xs`
                                : 'bg-white dark:bg-[#101218] border-stone-200 dark:border-zinc-800 hover:border-amber-500/50'
                            }`}
                          >
                            <button
                              type="button"
                              aria-expanded={isSpecificExpanded}
                              onClick={() => {
                                setTimeOptionMode('specific');
                                setExpandedTimeOption((prev) => (prev === 'specific' ? null : 'specific'));
                                setInspectedBusySlot(null);
                                if (!timeSlot || timeSlot === 'FLEXIBLE') {
                                  if (dayAvailability.availableSlots.length > 0) {
                                    setTimeSlot(dayAvailability.availableSlots[0]);
                                  } else if (allowAdminBypass) {
                                    setTimeSlot(STANDARD_DAY_SLOTS[0] || '16:00');
                                  }
                                }
                                setFieldErrors((prev) => ({ ...prev, timeSlot: undefined }));
                              }}
                              className="w-full min-h-[54px] px-3.5 py-3 flex items-center justify-between gap-2.5 text-start cursor-pointer"
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                <div
                                  className={`w-8 h-8 rounded-xl flex items-center justify-center flex-shrink-0 ${
                                    timeOptionMode === 'specific'
                                      ? 'bg-amber-500 text-black'
                                      : 'bg-stone-100 dark:bg-zinc-900 text-amber-600 dark:text-amber-400'
                                  }`}
                                >
                                  <Clock className="w-4 h-4" />
                                </div>
                                <div className="min-w-0">
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <span className="text-xs sm:text-sm font-black text-zinc-900 dark:text-white">
                                      {pickLang(lang, {
                                        ar: 'اختر وقتك المتاح',
                                        fr: 'Choisir votre heure disponible',
                                        amz: 'ⴼⵔⵏ ⴰⴽⵓⴷ ⵏⵏⴽ ⵉⵕⵥⵎⵏ',
                                        en: 'Pick your available time',
                                        es: 'Elegir tu hora disponible',
                                        zh: '自选可用时间',
                                        pt: 'Escolher horário disponível',
                                        de: 'Eigene verfügbare Zeit wählen',
                                        hi: 'अपना उपलब्ध समय चुनें',
                                      })}
                                    </span>
                                    {timeOptionMode === 'specific' && timeSlot && (
                                      <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-amber-500/15 text-amber-800 dark:text-amber-300 text-[10px] font-mono font-black tabular-nums">
                                        <Check className="w-3 h-3 stroke-[3]" />
                                        <bdi dir="ltr">{formatDateDMY(date)} · {formatTimeHM(timeSlot, timeFormatMode)}</bdi>
                                      </span>
                                    )}
                                  </div>
                                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate mt-0.5">
                                    {pickLang(lang, {
                                      ar: 'حدد التاريخ والساعة التي تناسبك من جدول الحلاق',
                                      fr: 'Choisissez la date et l’heure qui vous conviennent',
                                      amz: 'ⴼⵔⵏ ⴰⵙⴰⴽⵓⴷ ⴷ ⵜⵉⵣⵉ ⵏⵏⴽ',
                                      en: 'Choose your preferred day and open hour',
                                      es: 'Selecciona el día y la hora que prefieras',
                                      zh: '从理发师排班中选择适合您的日期与时间',
                                      pt: 'Escolha a data e hora que preferir na agenda',
                                      de: 'Wählen Sie Ihren Wunschtag und eine freie Stunde',
                                      hi: 'नाई के शेड्यूल से अपनी पसंदीदा तारीख़ और समय चुनें',
                                    })}
                                  </p>
                                </div>
                              </div>

                              <ChevronDown
                                className={`w-4 h-4 text-zinc-400 flex-shrink-0 transition-transform duration-200 ${
                                  isSpecificExpanded ? 'rotate-180 text-amber-600 dark:text-amber-400' : ''
                                }`}
                              />
                            </button>

                            <AnimatePresence initial={false}>
                              {isSpecificExpanded && (
                                <motion.div
                                  key="option-specific-details"
                                  initial={{ opacity: 0, height: 0 }}
                                  animate={{ opacity: 1, height: 'auto' }}
                                  exit={{ opacity: 0, height: 0 }}
                                  transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                                  className="overflow-hidden"
                                >
                                  <div className="px-3.5 pb-3.5 pt-2.5 border-t border-stone-200/80 dark:border-zinc-800/80 space-y-3">
                                    {/* 1-Tap Quick-Pick Upcoming Open Days */}
                                    <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
                                      {quickPickDates.map((d) => {
                                        const isPicked = date === d.dateStr;
                                        const dayCount = evaluateBarberDayAvailability(
                                          selectedBarber.id,
                                          d.dateStr,
                                          barberSchedules,
                                          liveBookings,
                                          totalSelectedMinutes
                                        ).availableSlots.length;
                                        return (
                                          <button
                                            key={d.dateStr}
                                            type="button"
                                            onClick={() => {
                                              setDate(d.dateStr);
                                              setInspectedBusySlot(null);
                                              setFieldErrors((prev) => ({ ...prev, date: undefined, timeSlot: undefined }));
                                            }}
                                            className={`py-2 px-1.5 rounded-xl border text-center transition-all cursor-pointer ${
                                              isPicked
                                                ? 'bg-amber-500 border-amber-400 text-black shadow-sm'
                                                : 'bg-white dark:bg-[#12141B] border-stone-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 hover:border-amber-500/60'
                                            }`}
                                          >
                                            <span className="block text-[10px] font-bold truncate">{d.dayShort}</span>
                                            <span dir="ltr" className="block text-xs font-mono font-black mt-0.5 tabular-nums">
                                              {d.dayNum}
                                            </span>
                                            <span
                                              className={`block text-[9px] font-mono mt-0.5 tabular-nums ${
                                                isPicked
                                                  ? 'text-black/80 font-bold'
                                                  : dayCount === 0
                                                  ? 'text-rose-500'
                                                  : 'text-zinc-500 dark:text-zinc-400'
                                              }`}
                                            >
                                              {dayCount}{' '}
                                              {pickLang(lang, {
                                                ar: 'متاح',
                                                fr: 'libres',
                                                amz: 'ⵉⵕⵥⵎⵏ',
                                                en: 'open',
                                                es: 'libres',
                                                zh: '空位',
                                                pt: 'livres',
                                                de: 'frei',
                                                hi: 'खाली',
                                              })}
                                            </span>
                                          </button>
                                        );
                                      })}
                                    </div>

                                    {/* Exact Date Calendar Input */}
                                    <div className="space-y-1">
                                      <div className="flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-3">
                                        <label className="text-[11px] font-semibold text-zinc-500 dark:text-zinc-400 flex-shrink-0">
                                          {pickLang(lang, {
                                            ar: 'أو اختر تاريخاً محدداً:',
                                            fr: 'Ou date précise :',
                                            amz: 'ⵏⵖ ⴰⵙⴰⴽⵓⴷ:',
                                            en: 'Or specific date:',
                                            es: 'O fecha exacta:',
                                            zh: '或指定日期：',
                                            pt: 'Ou data específica:',
                                            de: 'Oder konkretes Datum:',
                                            hi: 'या विशेष तारीख़:',
                                          })}
                                        </label>
                                        <div className="flex-1">
                                          <input
                                            ref={dateInputRef}
                                            type="date"
                                            value={date}
                                            min={allowAdminBypass ? undefined : todayLocalStr}
                                            max={allowAdminBypass ? undefined : maxBookingDateStr}
                                            onChange={(e) => {
                                              setDate(e.target.value);
                                              setInspectedBusySlot(null);
                                              if (fieldErrors.date || fieldErrors.timeSlot) {
                                                setFieldErrors((prev) => ({ ...prev, date: undefined, timeSlot: undefined }));
                                              }
                                            }}
                                            aria-invalid={Boolean(fieldErrors.date)}
                                            required
                                            className={`w-full min-h-[42px] bg-white dark:bg-[#12141B] border rounded-xl px-3 py-2 text-xs text-zinc-900 dark:text-white focus:outline-none transition-colors ${
                                              fieldErrors.date
                                                ? 'border-red-500 dark:border-red-500 ring-2 ring-red-500/20 focus:border-red-500'
                                                : 'border-stone-200 dark:border-zinc-800 focus:border-amber-500'
                                            }`}
                                          />
                                        </div>
                                      </div>
                                      <p className="text-[10px] text-zinc-500 dark:text-zinc-400 font-medium">
                                        {allowAdminBypass
                                          ? pickLang(lang, {
                                              ar: 'صلاحية مفتوحة: يمكنك اختيار أي تاريخ وأي ساعة بدون قيود الجدول أو المدة.',
                                              fr: 'Accès libre : choisissez n’importe quelle date et heure sans restriction.',
                                              amz: 'ⴰⵙⵜⴰⵢ ⵉⵕⵥⵎⵏ: ⴼⵔⵏ ⴽⵓ ⴰⵙⴰⴽⵓⴷ ⴷ ⴽⵓ ⵜⵉⵣⵉ ⵡⴰⵔ ⵜⵉⵍⵉⵙⵜ.',
                                              en: 'Unrestricted access: pick any date & time without schedule or horizon limits.',
                                              es: 'Acceso libre: elige cualquier fecha y hora sin restricciones.',
                                              zh: '无限制权限：可自由选择任意日期与时间。',
                                              pt: 'Acesso livre: escolha qualquer data e hora sem restrições.',
                                              de: 'Freier Zugriff: beliebiges Datum und Uhrzeit ohne Limits wählen.',
                                              hi: 'असीमित पहुँच: बिना किसी सीमा के कोई भी तारीख़ और समय चुनें।',
                                            })
                                          : pickLang(lang, {
                                              ar: `نطاق الحجز المتاح: خلال ${effectiveHorizonDays} أيام القادمة (من ${todayLocalStr} إلى ${maxBookingDateStr})`,
                                              fr: `Fenêtre ouverte : ${effectiveHorizonDays} prochains jours (${todayLocalStr} → ${maxBookingDateStr})`,
                                              amz: `ⴰⵡⵜⵜⵓ ⵏ ⵓⵙⵔⵓⵙ: ${effectiveHorizonDays} ⵓⵙⵙⴰⵏ (${todayLocalStr} → ${maxBookingDateStr})`,
                                              en: `Open booking window: next ${effectiveHorizonDays} days (${todayLocalStr} → ${maxBookingDateStr})`,
                                              es: `Ventana abierta: próximos ${effectiveHorizonDays} días (${todayLocalStr} → ${maxBookingDateStr})`,
                                              zh: `开放预约窗口：未来 ${effectiveHorizonDays} 天（${todayLocalStr} → ${maxBookingDateStr}）`,
                                              pt: `Janela aberta: próximos ${effectiveHorizonDays} dias (${todayLocalStr} → ${maxBookingDateStr})`,
                                              de: `Buchungsfenster: nächste ${effectiveHorizonDays} Tage (${todayLocalStr} → ${maxBookingDateStr})`,
                                              hi: `बुकिंग अवधि: अगले ${effectiveHorizonDays} दिन (${todayLocalStr} → ${maxBookingDateStr})`,
                                            })}
                                      </p>
                                    </div>
                                    {fieldErrors.date && (
                                      <p role="alert" className="text-[11px] font-bold text-red-600 dark:text-red-400 flex items-center gap-1">
                                        <AlertCircle className="w-3.5 h-3.5 flex-shrink-0" />
                                        <span>{fieldErrors.date}</span>
                                      </p>
                                    )}

                                    {/* Collapsible Weekly Availability Calendar Visualizer */}
                                    <WeeklyAvailabilityVisualizer
                                      barberId={selectedBarber.id}
                                      barberName={barberNameLocalized}
                                      selectedDate={date}
                                      selectedTimeSlot={timeSlot}
                                      isFlexibleMode={false}
                                      schedulesMap={barberSchedules}
                                      bookings={liveBookings}
                                      lang={lang}
                                      candidateDurationMinutes={totalSelectedMinutes}
                                      maxDaysAhead={effectiveHorizonDays}
                                      allowUnrestrictedSelection={allowAdminBypass}
                                      onSelectDateAndSlot={(pickedDate, pickedSlot) => {
                                        setDate(pickedDate);
                                        setTimeOptionMode('specific');
                                        setExpandedTimeOption('specific');
                                        setInspectedBusySlot(null);
                                        setTimeSlot(pickedSlot);
                                        setFieldErrors((prev) => ({
                                          ...prev,
                                          date: undefined,
                                          timeSlot: undefined,
                                        }));
                                      }}
                                    />

                                    {/* Time Slot Grid */}
                                    {!allowAdminBypass && dayAvailability.isSalonClosedDay ? (
                                      <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-500/40 text-rose-700 dark:text-rose-300 text-xs font-semibold flex items-center gap-2">
                                        <AlertCircle className="w-4 h-4 flex-shrink-0 text-rose-500" />
                                        <span>
                                          {pickLang(lang, {
                                            ar: 'هذا اليوم غير متاح أو مغلق حسب جدول العمل الحالي. يرجى اختيار تاريخ آخر.',
                                            fr: 'Ce jour est fermé selon le planning actuel. Veuillez choisir une autre date.',
                                            amz: 'ⴰⵙⵙ ⴰⴷ ⵉⵇⵇⵏ ⴳ ⵓⵙⵖⵉⵡⵙ. ⴼⵔⵏ ⴰⵙⵙ ⵢⴰⴹⵏ.',
                                            en: 'This date is closed according to the current schedule. Please choose another day.',
                                            es: 'Este día está cerrado en el horario actual. Por favor elige otra fecha.',
                                            zh: '根据当前营业安排，当天不开放，请选择其他日期。',
                                            pt: 'Esta data está encerrada no horário atual. Escolha outro dia.',
                                            de: 'Dieser Tag ist laut aktuellem Plan geschlossen. Bitte anderen Tag wählen.',
                                            hi: 'वर्तमान शेड्यूल के अनुसार यह दिन बंद है। कृपया कोई अन्य तारीख़ चुनें।',
                                          })}
                                        </span>
                                      </div>
                                    ) : (
                                      <div ref={timeSlotSectionRef} className="space-y-2.5">
                                        <div className="flex items-center justify-between text-[11px]">
                                          <span className="text-zinc-500 dark:text-zinc-400 font-semibold flex items-center gap-1.5">
                                            <Clock className="w-3.5 h-3.5 text-amber-500" />
                                            <span>
                                              {pickLang(lang, {
                                                ar: 'اختر الساعة (اضغط على المحجوز لعرض الحلاقين المتاحين بنفس الوقت):',
                                                fr: 'Choisissez l’heure (touchez complet pour voir les barbiers libres) :',
                                                amz: 'ⴼⵔⵏ ⵜⵉⵣⵉ:',
                                                en: 'Pick a time (tap booked slots to see available barbers):',
                                                es: 'Elige hora (toca ocupadas para ver barberos libres):',
                                                zh: '选择时间（点击已约时段可查看同时间空闲理发师）：',
                                                pt: 'Escolha a hora (toque em ocupado para ver barbeiros livres):',
                                                de: 'Uhrzeit wählen (auf belegte tippen für freie Friseure):',
                                                hi: 'समय चुनें (उपलब्ध नाई देखने के लिए बुक किए गए स्लॉट पर टैप करें):',
                                              })}
                                            </span>
                                          </span>
                                          {!dayAvailability.isBarberOffDay && (
                                            <span className="text-[10px] font-mono text-amber-700 dark:text-amber-400 font-bold flex-shrink-0 tabular-nums">
                                              {dayAvailability.availableSlots.length}{' '}
                                              {pickLang(lang, {
                                                ar: 'متاح',
                                                fr: 'libre(s)',
                                                amz: 'ⵉⵕⵥⵎⵏ',
                                                en: 'open',
                                                es: 'libre(s)',
                                                zh: '空位',
                                                pt: 'livre(s)',
                                                de: 'frei',
                                                hi: 'खाली',
                                              })}
                                            </span>
                                          )}
                                        </div>

                                        {!allowAdminBypass && dayAvailability.isBarberOffDay ? (
                                          <div className="p-3 rounded-xl bg-amber-50/70 dark:bg-amber-950/25 text-amber-800 dark:text-amber-300 text-xs font-semibold flex items-center gap-2">
                                            <AlertCircle className="w-4 h-4 flex-shrink-0 text-amber-500" />
                                            <span>
                                              {pickLang(lang, {
                                                ar: `${barberNameLocalized} في عطلة أو راحة في هذا التاريخ.`,
                                                fr: `${barberNameLocalized} est indisponible à cette date.`,
                                                amz: `${barberNameLocalized} ⵉⵍⵍⴰ ⴳ ⵓⵙⵓⵏⴼⵓ ⴰⵙⵙ ⴰⴷ.`,
                                                en: `${barberNameLocalized} is off on this date.`,
                                                es: `${barberNameLocalized} está libre este día.`,
                                                zh: `${barberNameLocalized} 当天休息。`,
                                                pt: `${barberNameLocalized} está de folga nesta data.`,
                                                de: `${barberNameLocalized} hat an diesem Tag frei.`,
                                                hi: `${barberNameLocalized} इस तारीख़ को छुट्टी पर हैं।`,
                                              })}
                                            </span>
                                          </div>
                                        ) : (
                                          <div className={`grid grid-cols-3 sm:grid-cols-4 gap-1.5 rounded-2xl transition-all ${fieldErrors.timeSlot ? 'p-1.5 ring-2 ring-red-500/60 bg-red-500/5' : ''}`}>
                                            {(allowAdminBypass
                                              ? ALL_SALON_CONFIGURABLE_HOURS.map((hour) => {
                                                  const matched = dayAvailability.slots.find((s) => s.time === hour);
                                                  return matched || { time: hour, available: true as const };
                                                })
                                              : dayAvailability.slots
                                            ).map((slot) => {
                                              const isChosen =
                                                (allowAdminBypass || slot.available) &&
                                                timeSlot === slot.time &&
                                                inspectedBusySlot !== slot.time;
                                              const isInspectedBusy =
                                                !allowAdminBypass && !slot.available && inspectedBusySlot === slot.time;
                                              return (
                                                <button
                                                  key={slot.time}
                                                  type="button"
                                                  data-wizard-option="true"
                                                  onClick={() => {
                                                    setTimeOptionMode('specific');
                                                    if (allowAdminBypass || slot.available) {
                                                      setInspectedBusySlot(null);
                                                      setTimeSlot(slot.time);
                                                      if (fieldErrors.timeSlot) {
                                                        setFieldErrors((prev) => ({ ...prev, timeSlot: undefined }));
                                                      }
                                                    } else {
                                                      setInspectedBusySlot(slot.time);
                                                      setTimeSlot(slot.time);
                                                    }
                                                  }}
                                                  className={`min-h-[44px] py-1.5 px-2 rounded-xl border text-xs font-mono font-bold transition-all flex flex-col items-center justify-center cursor-pointer tabular-nums ${
                                                    isChosen
                                                      ? 'bg-amber-500 border-amber-400 text-black shadow-sm'
                                                      : isInspectedBusy
                                                      ? 'bg-rose-50 dark:bg-rose-950/40 border-rose-400 text-rose-700 dark:text-rose-300 ring-2 ring-rose-500/20'
                                                      : !slot.available
                                                      ? 'bg-stone-100/80 dark:bg-zinc-900/50 border-stone-200 dark:border-zinc-800/80 text-zinc-500 dark:text-zinc-400 hover:border-amber-500/60'
                                                      : 'bg-white dark:bg-[#12141B] border-stone-200 dark:border-zinc-800 text-zinc-800 dark:text-zinc-200 hover:border-amber-500/60'
                                                  }`}
                                                >
                                                  <span dir="ltr" className={!allowAdminBypass && !slot.available ? 'line-through opacity-80' : ''}>
                                                    {formatTimeHM(slot.time, timeFormatMode)}
                                                  </span>
                                                  {!slot.available && (
                                                    <span
                                                      className={`text-[9px] font-sans font-semibold ${
                                                        isChosen ? 'text-black/80' : 'text-rose-500 dark:text-rose-400'
                                                      }`}
                                                    >
                                                      {slot.reason === 'blocked'
                                                        ? pickLang(lang, {
                                                            ar: 'غير متاح',
                                                            fr: 'Indisponible',
                                                            amz: 'ⵓⵔ ⵉⵍⵍⵉ',
                                                            en: 'Blocked',
                                                            es: 'Bloqueado',
                                                            zh: '不可用',
                                                            pt: 'Indisponível',
                                                            de: 'Gesperrt',
                                                            hi: 'अनुपलब्ध',
                                                          })
                                                        : slot.reason === 'booked'
                                                        ? pickLang(lang, {
                                                            ar: 'محجوز',
                                                            fr: 'Complet',
                                                            amz: 'ⵉⵜⵜⵓⵃⵣⴰ',
                                                            en: 'Booked',
                                                            es: 'Ocupado',
                                                            zh: '已约',
                                                            pt: 'Ocupado',
                                                            de: 'Belegt',
                                                            hi: 'बुक',
                                                          })
                                                        : pickLang(lang, {
                                                            ar: 'استراحة',
                                                            fr: 'Pause',
                                                            amz: 'ⴰⵙⵓⵏⴼⵓ',
                                                            en: 'Break',
                                                            es: 'Descanso',
                                                            zh: '休息',
                                                            pt: 'Pausa',
                                                            de: 'Pause',
                                                            hi: 'विराम',
                                                          })}
                                                    </span>
                                                  )}
                                                </button>
                                              );
                                            })}
                                          </div>
                                        )}

                                        {allowAdminBypass && (
                                          <div className="flex flex-col sm:flex-row sm:items-center gap-2 pt-1">
                                            <label className="text-[11px] font-bold text-zinc-600 dark:text-zinc-300 flex-shrink-0">
                                              {pickLang(lang, {
                                                ar: 'أو حدد ساعة مخصصة:',
                                                fr: 'Ou heure personnalisée :',
                                                amz: 'ⵏⵖ ⴰⴽⵓⴷ ⵉⵥⵍⵉⵏ:',
                                                en: 'Or custom time:',
                                                es: 'O hora personalizada:',
                                                zh: '或自定义时间：',
                                                pt: 'Ou hora personalizada:',
                                                de: 'Oder eigene Uhrzeit:',
                                                hi: 'या कस्टम समय चुनें:',
                                              })}
                                            </label>
                                            <input
                                              type="time"
                                              dir="ltr"
                                              value={timeSlot === 'FLEXIBLE' ? '' : timeSlot}
                                              onChange={(e) => {
                                                const picked = e.target.value;
                                                if (!picked) return;
                                                setInspectedBusySlot(null);
                                                setTimeSlot(picked);
                                                if (fieldErrors.timeSlot) {
                                                  setFieldErrors((prev) => ({ ...prev, timeSlot: undefined }));
                                                }
                                              }}
                                              className="w-full sm:w-44 min-h-[38px] bg-white dark:bg-[#12141B] border border-stone-200 dark:border-zinc-800 rounded-xl px-3 py-1.5 text-xs font-mono text-zinc-900 dark:text-white focus:outline-none focus:border-amber-500"
                                            />
                                          </div>
                                        )}

                                        {/* Instant Switcher: Show ONLY Barbers Available at That Exact Time -> 1-Tap Switch & Jump to Step 4 */}
                                        <AnimatePresence>
                                          {showBusyAlternatives && (
                                            <motion.div
                                              initial={{ opacity: 0, y: 6 }}
                                              animate={{ opacity: 1, y: 0 }}
                                              exit={{ opacity: 0, y: -4 }}
                                              transition={{ duration: 0.18 }}
                                              className="p-3 rounded-xl bg-amber-50/85 dark:bg-amber-950/25 border border-amber-300/70 dark:border-amber-500/35 space-y-2.5 text-xs"
                                            >
                                              <div className="flex items-start gap-2">
                                                <AlertCircle className="w-4 h-4 text-rose-500 flex-shrink-0 mt-0.5" />
                                                <div className="font-black text-zinc-900 dark:text-white">
                                                  {targetHourForAlternatives
                                                    ? pickLang(lang, {
                                                        ar: `${barberNameLocalized} محجوز في الساعة (${targetHourForAlternatives})!`,
                                                        fr: `${barberNameLocalized} est complet à ${targetHourForAlternatives} !`,
                                                        amz: `${barberNameLocalized} ⵉⵜⵜⵓⵃⵣⴰ ⴳ ${targetHourForAlternatives}!`,
                                                        en: `${barberNameLocalized} is booked at ${targetHourForAlternatives}!`,
                                                        es: `¡${barberNameLocalized} está ocupado a las ${targetHourForAlternatives}!`,
                                                        zh: `${barberNameLocalized} 在 ${targetHourForAlternatives} 已被预约！`,
                                                        pt: `${barberNameLocalized} está ocupado às ${targetHourForAlternatives}!`,
                                                        de: `${barberNameLocalized} ist um ${targetHourForAlternatives} belegt!`,
                                                        hi: `${barberNameLocalized} ${targetHourForAlternatives} बजे व्यस्त हैं!`,
                                                      })
                                                    : pickLang(lang, {
                                                        ar: `لا توجد أوقات متاحة عند ${barberNameLocalized} في هذا التاريخ.`,
                                                        fr: `Aucun créneau disponible chez ${barberNameLocalized} à cette date.`,
                                                        amz: `ⵓⵔ ⵍⵍⵉⵏ ⵉⴽⵓⴷⵏ ⵖⵓⵔ ${barberNameLocalized} ⴰⵙⵙ ⴰⴷ.`,
                                                        en: `No available slots for ${barberNameLocalized} on this date.`,
                                                        es: `Sin horarios disponibles con ${barberNameLocalized} en esta fecha.`,
                                                        zh: `${barberNameLocalized} 当天暂无可用时段。`,
                                                        pt: `Sem horários disponíveis com ${barberNameLocalized} nesta data.`,
                                                        de: `Keine freien Zeiten bei ${barberNameLocalized} an diesem Tag.`,
                                                        hi: `इस तारीख़ को ${barberNameLocalized} के पास कोई समय खाली नहीं है।`,
                                                      })}
                                                </div>
                                              </div>

                                              {exactHourAlternatives.length > 0 ? (
                                                <div className="pt-2 border-t border-amber-200/70 dark:border-amber-500/25 space-y-2">
                                                  <div className="font-bold text-zinc-800 dark:text-zinc-200 flex items-center gap-1.5">
                                                    <SparklesIcon className="w-4 h-4 text-amber-600 dark:text-amber-400 flex-shrink-0" />
                                                    <span>
                                                      {pickLang(lang, {
                                                        ar: `الحلاقون المتاحون الآن في نفس التوقيت (${targetHourForAlternatives}) — اختر واحداً للانتقال مباشرة للخدمات:`,
                                                        fr: `Barbiers disponibles à ${targetHourForAlternatives} — touchez pour réserver et passer aux services :`,
                                                        amz: `ⵉⵎⵥⵥⴰⵡⵏ ⵉⵕⵥⵎⵏ ⴳ ${targetHourForAlternatives} — ⴼⵔⵏ ⵢⴰⵏ:`,
                                                        en: `Barbers open at ${targetHourForAlternatives} — tap one to switch and go directly to services:`,
                                                        es: `Barberos libres a las ${targetHourForAlternatives} — toca uno para ir directo a servicios:`,
                                                        zh: `${targetHourForAlternatives} 可预约理发师 — 点击切换并直接选择服务：`,
                                                        pt: `Barbeiros livres às ${targetHourForAlternatives} — toque para mudar e escolher serviços:`,
                                                        de: `Freie Friseure um ${targetHourForAlternatives} — antippen zum Wechseln:`,
                                                        hi: `${targetHourForAlternatives} पर उपलब्ध नाई — चुनकर सीधे सेवाओं पर जाएं:`,
                                                      })}
                                                    </span>
                                                  </div>
                                                  <div className="flex flex-wrap gap-2">
                                                    {exactHourAlternatives.map((alt) => {
                                                      const altName = alt.name[lang] || alt.name.ar;
                                                      const altTone = getBarberIdentityTokens(alt.id, alt.name.ar, alt.colorName);
                                                      return (
                                                        <button
                                                          key={alt.id}
                                                          type="button"
                                                          onClick={() => {
                                                            onSelectBarberId(alt.id);
                                                            setTimeSlot(targetHourForAlternatives);
                                                            setTimeOptionMode('specific');
                                                            setExpandedTimeOption('specific');
                                                            setInspectedBusySlot(null);
                                                            setFieldErrors((prev) => ({ ...prev, date: undefined, timeSlot: undefined }));
                                                            setStepDirection('next');
                                                            setCurrentStep(4);
                                                            scrollToWizardTop();
                                                          }}
                                                          className={`min-h-[42px] px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-black font-black text-xs flex items-center gap-2 shadow-sm cursor-pointer transition-all`}
                                                        >
                                                          <span className={`w-2 h-2 rounded-full flex-shrink-0 ${altTone.dotClass}`} />
                                                          <span>{`${altName} • ${formatTimeHM(targetHourForAlternatives, timeFormatMode)}`}</span>
                                                          <Check className="w-3.5 h-3.5 stroke-[3]" />
                                                        </button>
                                                      );
                                                    })}
                                                  </div>
                                                </div>
                                              ) : (
                                                <div className="pt-2 border-t border-amber-200/70 dark:border-amber-500/25 space-y-2">
                                                  <p className="text-[11px] font-semibold text-zinc-700 dark:text-zinc-300">
                                                    {targetHourForAlternatives
                                                      ? pickLang(lang, {
                                                          ar: `لا يوجد حلاق متاح في الساعة (${formatTimeHM(targetHourForAlternatives, timeFormatMode)}). يمكنك اختيار أقرب وقت متاح أو التسجيل في لائحة الانتظار.`,
                                                          fr: `Aucun barbier n’est libre à ${formatTimeHM(targetHourForAlternatives, timeFormatMode)}. Choisissez le premier créneau disponible ou la liste d’attente.`,
                                                          amz: `ⵓⵔ ⵉⵍⵍⵉ ⴰⵎⵥⵥⴰⵡ ⵉⵕⵥⵎⵏ ⴳ ${formatTimeHM(targetHourForAlternatives, timeFormatMode)}.`,
                                                          en: `No barber is open at ${formatTimeHM(targetHourForAlternatives, timeFormatMode)}. Pick the earliest available slot or join the waitlist.`,
                                                          es: `No hay barberos libres a las ${formatTimeHM(targetHourForAlternatives, timeFormatMode)}. Elige la próxima hora libre o la lista de espera.`,
                                                          zh: `${formatTimeHM(targetHourForAlternatives, timeFormatMode)} 暂无空闲理发师，可选择最早空位或加入候补。`,
                                                          pt: `Nenhum barbeiro livre às ${formatTimeHM(targetHourForAlternatives, timeFormatMode)}. Escolha o próximo horário ou a lista de espera.`,
                                                          de: `Kein Friseur frei um ${formatTimeHM(targetHourForAlternatives, timeFormatMode)}. Früheste Zeit oder Warteliste wählen.`,
                                                          hi: `${formatTimeHM(targetHourForAlternatives, timeFormatMode)} पर कोई नाई उपलब्ध नहीं है। सबसे नज़दीकी समय चुनें या प्रतीक्षा सूची में जुड़ें।`,
                                                        })
                                                      : pickLang(lang, {
                                                          ar: 'يمكنك اختيار أقرب وقت متاح أو التسجيل في لائحة الانتظار.',
                                                          fr: 'Vous pouvez choisir le premier créneau libre ou la liste d’attente.',
                                                          amz: 'ⵜⵣⵎⵔⴷ ⴰⴷ ⵜⴼⵔⵏⴷ ⴰⴽⵓⴷ ⵉⵇⵔⴱⵏ ⵏⵖ ⵜⵉⵍⴳⴰⵎⵜ ⵏ ⵓⵇⵇⵍ.',
                                                          en: 'You can use the earliest available time or join the waitlist.',
                                                          es: 'Puedes elegir la próxima hora disponible o unirte a la lista de espera.',
                                                          zh: '您可以选择最早可用时间或加入候补名单。',
                                                          pt: 'Pode escolher o horário mais próximo ou entrar na lista de espera.',
                                                          de: 'Sie können die früheste Zeit wählen oder der Warteliste beitreten.',
                                                          hi: 'आप सबसे नज़दीकी समय चुन सकते हैं या प्रतीक्षा सूची में जुड़ सकते हैं।',
                                                        })}
                                                  </p>
                                                  <div className="flex flex-wrap gap-2">
                                                    {earliestAvailableSlot && (
                                                      <button
                                                        type="button"
                                                        onClick={() => {
                                                          setTimeOptionMode('earliest');
                                                          setExpandedTimeOption('earliest');
                                                          setInspectedBusySlot(null);
                                                          setDate(earliestAvailableSlot.dateStr);
                                                          setTimeSlot(earliestAvailableSlot.timeSlot);
                                                          setFieldErrors((prev) => ({ ...prev, date: undefined, timeSlot: undefined }));
                                                        }}
                                                        className="min-h-[38px] px-3 py-1.5 rounded-xl bg-white dark:bg-zinc-900 border border-stone-300 dark:border-zinc-700 text-zinc-900 dark:text-white font-bold text-[11px] cursor-pointer hover:border-amber-500"
                                                      >
                                                        {pickLang(lang, {
                                                          ar: `أقرب وقت (${formatTimeHM(earliestAvailableSlot.timeSlot, timeFormatMode)})`,
                                                          fr: `Premier créneau (${formatTimeHM(earliestAvailableSlot.timeSlot, timeFormatMode)})`,
                                                          amz: `ⴰⴽⵓⴷ ⵉⵇⵔⴱⵏ (${formatTimeHM(earliestAvailableSlot.timeSlot, timeFormatMode)})`,
                                                          en: `Earliest (${formatTimeHM(earliestAvailableSlot.timeSlot, timeFormatMode)})`,
                                                          es: `Próxima hora (${formatTimeHM(earliestAvailableSlot.timeSlot, timeFormatMode)})`,
                                                          zh: `最早时段 (${formatTimeHM(earliestAvailableSlot.timeSlot, timeFormatMode)})`,
                                                          pt: `Mais próximo (${formatTimeHM(earliestAvailableSlot.timeSlot, timeFormatMode)})`,
                                                          de: `Früheste (${formatTimeHM(earliestAvailableSlot.timeSlot, timeFormatMode)})`,
                                                          hi: `सबसे नज़दीकी (${formatTimeHM(earliestAvailableSlot.timeSlot, timeFormatMode)})`,
                                                        })}
                                                      </button>
                                                    )}
                                                    <button
                                                      type="button"
                                                      onClick={() => {
                                                        setTimeOptionMode('waitlist');
                                                        setExpandedTimeOption('waitlist');
                                                        setInspectedBusySlot(null);
                                                        setFieldErrors((prev) => ({ ...prev, timeSlot: undefined }));
                                                      }}
                                                      className="min-h-[38px] px-3 py-1.5 rounded-xl bg-zinc-900 dark:bg-amber-500 text-white dark:text-black font-black text-[11px] cursor-pointer"
                                                    >
                                                      {pickLang(lang, {
                                                        ar: 'التسجيل في لائحة الانتظار',
                                                        fr: 'Rejoindre la liste d’attente',
                                                        amz: 'ⵣⵎⵎⴻⵎ ⴳ ⵓⵇⵇⵍ',
                                                        en: 'Join Waitlist',
                                                        es: 'Lista de Espera',
                                                        zh: '加入候补名单',
                                                        pt: 'Entrar na lista de espera',
                                                        de: 'Zur Warteliste',
                                                        hi: 'प्रतीक्षा सूची में जुड़ें',
                                                      })}
                                                    </button>
                                                  </div>
                                                </div>
                                              )}
                                            </motion.div>
                                          )}
                                        </AnimatePresence>
                                      </div>
                                    )}
                                  </div>
                                </motion.div>
                              )}
                            </AnimatePresence>
                          </div>

                          {/* OPTION 3: Join Waitlist (Auto-Carries Name & Phone from Step 1 + Duplicate Prevention) */}
                          <div
                            className={`rounded-2xl border transition-all ${
                              timeOptionMode === 'waitlist'
                                ? `bg-stone-50/90 dark:bg-[#12141B] border-amber-500/80 ${activeBarberTone.borderLeftClass} shadow-xs`
                                : 'bg-white dark:bg-[#101218] border-stone-200 dark:border-zinc-800 hover:border-amber-500/50'
                            }`}
                          >
                            <button
                              type="button"
                              aria-expanded={isWaitlistExpanded}
                              onClick={() => {
                                setTimeOptionMode('waitlist');
                                setExpandedTimeOption((prev) => (prev === 'waitlist' ? null : 'waitlist'));
                                setInspectedBusySlot(null);
                                setFieldErrors((prev) => ({ ...prev, timeSlot: undefined, submit: undefined }));
                              }}
                              className="w-full min-h-[54px] px-3.5 py-3 flex items-center justify-between gap-2.5 text-start cursor-pointer"
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                <div
                                  className={`w-8 h-8 rounded-xl flex items-center justify-center flex-shrink-0 ${
                                    timeOptionMode === 'waitlist'
                                      ? 'bg-amber-500 text-black'
                                      : 'bg-stone-100 dark:bg-zinc-900 text-amber-600 dark:text-amber-400'
                                  }`}
                                >
                                  <ListPlus className="w-4 h-4" />
                                </div>
                                <div className="min-w-0">
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <span className="text-xs sm:text-sm font-black text-zinc-900 dark:text-white">
                                      {pickLang(lang, {
                                        ar: 'التسجيل في لائحة الانتظار',
                                        fr: 'S’inscrire sur la liste d’attente',
                                        amz: 'ⴰⵣⵎⵎⴻⵎ ⴳ ⵜⵍⴳⴰⵎⵜ ⵏ ⵓⵇⵇⵍ',
                                        en: 'Join the waitlist',
                                        es: 'Inscribirse en lista de espera',
                                        zh: '加入候补名单',
                                        pt: 'Entrar na lista de espera',
                                        de: 'Auf die Warteliste setzen',
                                        hi: 'प्रतीक्षा सूची में जुड़ें',
                                      })}
                                    </span>
                                    {(isAlreadyRegisteredOnWaitlist || waitlistSuccess) && (
                                      <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-[10px] font-black">
                                        <Check className="w-3 h-3 stroke-[3]" />
                                        <span>
                                          {pickLang(lang, {
                                            ar: 'مسجل',
                                            fr: 'Inscrit',
                                            amz: 'ⵉⵣⵎⵎⴻⵎ',
                                            en: 'Registered',
                                            es: 'Registrado',
                                            zh: '已登记',
                                            pt: 'Registado',
                                            de: 'Registriert',
                                            hi: 'पंजीकृत',
                                          })}
                                        </span>
                                      </span>
                                    )}
                                  </div>
                                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate mt-0.5">
                                    {pickLang(lang, {
                                      ar: 'سنبلغك فوراً إذا توفر مكان في هذا اليوم',
                                      fr: 'Alerte immédiate dès qu’une place se libère',
                                      amz: 'ⴰⵏⵖⵎⵉⵙ ⵓⵙⵔⵉⴷ ⵎⴽ ⵉⵕⵥⵎ ⵓⵙⴳⵏ',
                                      en: 'We will notify you right away if a chair opens',
                                      es: 'Te avisaremos en cuanto quede un espacio libre',
                                      zh: '当天一旦有空位，我们将立即通知您',
                                      pt: 'Avisaremos imediatamente se abrir uma vaga neste dia',
                                      de: 'Wir benachrichtigen Sie sofort, wenn ein Platz frei wird',
                                      hi: 'इस दिन कोई जगह खाली होते ही हम आपको तुरंत सूचित करेंगे',
                                    })}
                                  </p>
                                </div>
                              </div>

                              <ChevronDown
                                className={`w-4 h-4 text-zinc-400 flex-shrink-0 transition-transform duration-200 ${
                                  isWaitlistExpanded ? 'rotate-180 text-amber-600 dark:text-amber-400' : ''
                                }`}
                              />
                            </button>

                            <AnimatePresence initial={false}>
                              {isWaitlistExpanded && (
                                <motion.div
                                  key="option-waitlist-details"
                                  initial={{ opacity: 0, height: 0 }}
                                  animate={{ opacity: 1, height: 'auto' }}
                                  exit={{ opacity: 0, height: 0 }}
                                  transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                                  className="overflow-hidden"
                                >
                                  <div className="px-3.5 pb-3.5 pt-2.5 border-t border-stone-200/80 dark:border-zinc-800/80 space-y-2.5 text-xs">
                                    {/* Auto-Carried Client Identity from Step 1 (Zero Re-Typing) */}
                                    {clientName.trim() && clientPhone.trim() && !allowAdminBypass ? (
                                      <div className="p-2.5 rounded-xl bg-white dark:bg-zinc-950/70 border border-stone-200 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-2">
                                        <div className="flex flex-wrap items-center gap-3 min-w-0">
                                          <span className="inline-flex items-center gap-1.5 font-bold text-zinc-900 dark:text-white truncate">
                                            <UserCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 flex-shrink-0" />
                                            <span className="truncate">{clientName.trim()}</span>
                                          </span>
                                          <bdi dir="ltr" className="font-mono font-bold text-zinc-600 dark:text-zinc-300">
                                            {clientPhone.trim()}
                                          </bdi>
                                        </div>
                                        <button
                                          type="button"
                                          onClick={() => {
                                            setStepDirection('prev');
                                            setCurrentStep(1);
                                            scrollToWizardTop();
                                          }}
                                          className="text-[11px] font-bold text-amber-700 dark:text-amber-400 hover:underline cursor-pointer"
                                        >
                                          {pickLang(lang, {
                                            ar: 'تعديل البيانات',
                                            fr: 'Modifier',
                                            amz: 'ⵙⵏⴼⵍ',
                                            en: 'Edit',
                                            es: 'Editar',
                                            zh: '修改',
                                            pt: 'Editar',
                                            de: 'Bearbeiten',
                                            hi: 'बदलें',
                                          })}
                                        </button>
                                      </div>
                                    ) : (
                                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                        <div>
                                          <input
                                            ref={waitlistNameRef}
                                            type="text"
                                            value={clientName}
                                            onChange={(e) => {
                                              const val = e.target.value;
                                              setClientName(val);
                                              if (fieldErrors.clientName && val.trim()) {
                                                setFieldErrors((prev) => ({ ...prev, clientName: undefined }));
                                              }
                                            }}
                                            placeholder={pickLang(lang, {
                                              ar: 'الاسم الكامل *',
                                              fr: 'Nom complet *',
                                              amz: 'ⵉⵙⵎ ⵓⵎⵎⵉⴷ *',
                                              en: 'Full Name *',
                                              es: 'Nombre completo *',
                                              zh: '全名 *',
                                              pt: 'Nome completo *',
                                              de: 'Vollständiger Name *',
                                              hi: 'पूरा नाम *',
                                            })}
                                            className={`w-full min-h-[42px] bg-white dark:bg-black/60 border rounded-xl px-3 py-2 text-xs text-zinc-900 dark:text-white ${
                                              fieldErrors.clientName ? 'border-red-500 ring-2 ring-red-500/20' : 'border-stone-200 dark:border-zinc-700'
                                            }`}
                                          />
                                          {fieldErrors.clientName && (
                                            <p role="alert" className="mt-1 text-[11px] font-bold text-red-600 dark:text-red-400">
                                              {fieldErrors.clientName}
                                            </p>
                                          )}
                                        </div>
                                        <div>
                                          <input
                                            ref={waitlistPhoneRef}
                                            type="tel"
                                            dir="ltr"
                                            value={clientPhone}
                                            onChange={(e) => {
                                              const val = e.target.value;
                                              setClientPhone(val);
                                              if (fieldErrors.clientPhone && (allowAdminBypass || isValidClientBookingPhone(val).valid)) {
                                                setFieldErrors((prev) => ({ ...prev, clientPhone: undefined }));
                                              }
                                            }}
                                            placeholder="06 35 39 25 03 / +33..."
                                            className={`w-full min-h-[42px] bg-white dark:bg-black/60 border rounded-xl px-3 py-2 text-xs font-mono text-zinc-900 dark:text-white ${
                                              fieldErrors.clientPhone ? 'border-red-500 ring-2 ring-red-500/20' : 'border-stone-200 dark:border-zinc-700'
                                            }`}
                                          />
                                          {fieldErrors.clientPhone && (
                                            <p role="alert" className="mt-1 text-[11px] font-bold text-red-600 dark:text-red-400">
                                              {fieldErrors.clientPhone}
                                            </p>
                                          )}
                                        </div>
                                      </div>
                                    )}

                                    {renderClientCreditAlertCard(true)}

                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                      <select
                                        value={waitlistPreferredTime}
                                        onChange={(e) => setWaitlistPreferredTime(e.target.value)}
                                        className="min-h-[42px] bg-white dark:bg-black/60 border border-stone-200 dark:border-zinc-700 rounded-xl px-3 py-2 text-xs text-zinc-900 dark:text-white"
                                      >
                                        <option value="ANY">
                                          {pickLang(lang, {
                                            ar: 'أي توقيت متاح في هذا اليوم',
                                            fr: 'N’importe quelle heure libre',
                                            amz: 'ⴽⵓ ⵜⵉⵣⵉ ⵉⵕⵥⵎⵏ',
                                            en: 'Any open time today',
                                            es: 'Cualquier hora libre ese día',
                                            zh: '当天任意空闲时段',
                                            pt: 'Qualquer horário livre neste dia',
                                            de: 'Jede freie Zeit an diesem Tag',
                                            hi: 'इस दिन कोई भी खाली समय',
                                          })}
                                        </option>
                                        {dayAvailability.baseSlots.map((s) => (
                                          <option key={s} value={s}>
                                            {s}
                                          </option>
                                        ))}
                                      </select>

                                      <button
                                        type="button"
                                        disabled={waitlistSubmitting || isAlreadyRegisteredOnWaitlist}
                                        onClick={handleJoinWaitlist}
                                        className="min-h-[42px] py-2 px-4 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-60 disabled:cursor-not-allowed text-black font-black text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                                      >
                                        <ListPlus className="w-3.5 h-3.5" />
                                        <span>
                                          {waitlistSubmitting
                                            ? '...'
                                            : isAlreadyRegisteredOnWaitlist
                                            ? pickLang(lang, {
                                                ar: 'مسجل بالفعل في الانتظار ✓',
                                                fr: 'Déjà sur la liste ✓',
                                                amz: 'ⵉⵣⵎⵎⴻⵎ ⵢⴰⴷ ✓',
                                                en: 'Already on waitlist ✓',
                                                es: 'Ya en lista de espera ✓',
                                                zh: '已在候补名单中 ✓',
                                                pt: 'Já está na lista ✓',
                                                de: 'Bereits auf der Liste ✓',
                                                hi: 'पहले से प्रतीक्षा सूची में ✓',
                                              })
                                            : pickLang(lang, {
                                                ar: 'تأكيد التسجيل في لائحة الانتظار',
                                                fr: 'Confirmer sur la liste d’attente',
                                                amz: 'ⵙⵙⵏⵜⵎ ⴳ ⵜⵍⴳⴰⵎⵜ ⵏ ⵓⵇⵇⵍ',
                                                en: 'Confirm on Waitlist',
                                                es: 'Confirmar en Lista de Espera',
                                                zh: '确认加入候补名单',
                                                pt: 'Confirmar na lista de espera',
                                                de: 'Warteliste bestätigen',
                                                hi: 'प्रतीक्षा सूची की पुष्टि करें',
                                              })}
                                        </span>
                                      </button>
                                    </div>

                                    {fieldErrors.submit && timeOptionMode === 'waitlist' && (
                                      <div role="alert" className="p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/35 border border-amber-300 dark:border-amber-500/40 text-amber-800 dark:text-amber-200 font-bold text-[11px] flex items-center gap-1.5">
                                        <AlertCircle className="w-3.5 h-3.5 flex-shrink-0" />
                                        <span>{fieldErrors.submit}</span>
                                      </div>
                                    )}

                                    {waitlistSuccess && (
                                      <div className="p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-300 dark:border-emerald-500/40 text-emerald-800 dark:text-emerald-200 font-bold text-[11px]">
                                        {pickLang(lang, {
                                          ar: '✅ تم تسجيلك في لائحة الانتظار! سنتصل بك أو نراسلك عبر واتساب فور شغور مكان.',
                                          fr: '✅ Inscrit sur la liste d’attente ! Nous vous contacterons dès qu’une place se libère.',
                                          amz: '✅ ⵜⴻⵜⵜⵓⵣⵎⵎⴻⵎⴷ ⴳ ⵓⵇⵇⵍ! ⴰⴷ ⴰⴽ ⵏⵖⵔ ⵎⴽ ⵉⵕⵥⵎ ⵓⵙⴳⵏ.',
                                          en: '✅ Added to the waitlist! We will call or WhatsApp you immediately if a slot opens.',
                                          es: '✅ ¡Apuntado en la lista! Te avisaremos en cuanto quede un hueco libre.',
                                          zh: '✅ 已加入候补名单！一旦有空位，我们将立即通过电话或 WhatsApp 联系您。',
                                          pt: '✅ Adicionado à lista de espera! Ligaremos ou enviaremos WhatsApp assim que abrir vaga.',
                                          de: '✅ Auf der Warteliste! Wir melden uns sofort per Anruf oder WhatsApp, sobald ein Platz frei wird.',
                                          hi: '✅ प्रतीक्षा सूची में जुड़ गए! जगह खाली होते ही हम कॉल या WhatsApp करेंगे।',
                                        })}
                                      </div>
                                    )}
                                  </div>
                                </motion.div>
                              )}
                            </AnimatePresence>
                          </div>
                        </div>

                        {fieldErrors.timeSlot && (
                          <p role="alert" className="text-[11px] font-bold text-red-600 dark:text-red-400 flex items-center gap-1">
                            <AlertCircle className="w-3.5 h-3.5 flex-shrink-0" />
                            <span>{fieldErrors.timeSlot}</span>
                          </p>
                        )}
                      </div>
                    );
                  })()}

                  {/* Step 3 Sticky Back / Next CTA */}
                  <div className={stickyNavClass}>
                    <button
                      type="button"
                      data-wizard-native="true"
                      onClick={handlePrevStep}
                      className="col-span-1 min-h-[46px] py-2.5 px-3 rounded-xl bg-stone-100 hover:bg-stone-200 dark:bg-zinc-900 dark:hover:bg-zinc-800 border border-stone-200 dark:border-zinc-800 text-zinc-800 dark:text-zinc-200 font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                    >
                      {isRtl ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
                      <span>
                        {pickLang(lang, {
                          ar: 'السابق',
                          fr: 'Retour',
                          amz: 'ⵖⵔ ⴷⴼⴼⵉⵔ',
                          en: 'Back',
                          es: 'Atrás',
                          zh: '上一步',
                          pt: 'Voltar',
                          de: 'Zurück',
                          hi: 'पीछे',
                        })}
                      </span>
                    </button>
                    <button
                      type="button"
                      data-wizard-native="true"
                      onClick={handleNextStep}
                      className="col-span-2 min-h-[46px] py-2.5 px-4 rounded-xl bg-amber-500 hover:bg-amber-400 text-black font-black text-xs sm:text-sm flex items-center justify-center gap-2 shadow-md shadow-amber-500/20 active:scale-[0.99] transition-all cursor-pointer"
                    >
                      <span>
                        {pickLang(lang, {
                          ar: 'التالي: اختيار الخدمات',
                          fr: 'Suivant : Choisir services',
                          amz: 'ⵉⴷⴷⴰⵏ: ⴼⵔⵏ ⵜⵉⵡⵓⵔⵉⵡⵉⵏ',
                          en: 'Next: Choose Services',
                          es: 'Siguiente: Elegir servicios',
                          zh: '下一步：选择服务',
                          pt: 'Seguinte: Escolher serviços',
                          de: 'Weiter: Leistungen wählen',
                          hi: 'अगला: सेवाएं चुनें',
                        })}
                      </span>
                      {isRtl ? <ChevronLeft className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                    </button>
                  </div>
                </motion.div>
              )}

              {/* ========================================================= */}
              {/* STEP 4: SERVICES, PACKS & LIVE DATE-BASED PRICING         */}
              {/* ========================================================= */}
              {currentStep === 4 && (
                <motion.div
                  key="step-4"
                  initial={{ opacity: 0, x: stepOffsetX }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -stepOffsetX }}
                  transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                  className="space-y-4 pt-0.5"
                >
                  {(() => {
                    const visibleServicesList = getVisibleBaseServices(shopPricingConfig, selectedBarberProfile);
                    const visibleActiveIds = selectedServiceIds.filter((id) => !effectiveHiddenServiceIds.includes(id));
                    const serviceCartItems = liveBasePricing.items.filter((i) => i.serviceId !== 'no-wait-fee');
                    const noWaitSummary = liveBasePricing.noWaitSummary;

                    const showStep4BeardUpsell =
                      effectiveUpsellConfig.haircutBeardUpsellEnabled &&
                      resolvedEffectivePricing.activeSpecialRuleLabels.length === 0 &&
                      visibleActiveIds.length === 1 &&
                      visibleActiveIds[0] === 'haircut' &&
                      !effectiveHiddenServiceIds.includes('beard');

                    const step4BeardPreview = showStep4BeardUpsell
                      ? calculateCartPricing({
                          selectedIds: ['haircut', 'beard'],
                          colorConfig,
                          proteinPrice,
                          lang,
                          effectiveServicePrices: resolvedEffectivePricing.priceMap,
                          colorTierPrices: resolvedEffectivePricing.colorTierPrices,
                          hairColorLockedBySpecialRule: resolvedEffectivePricing.hairColorLockedBySpecialRule,
                          hiddenServiceIds: effectiveHiddenServiceIds,
                          serviceBundles: effectiveBundles,
                          standaloneNoWaitRules: effectiveStandaloneNoWaitRules,
                          noWaitRequested: effectiveNoWaitRequested,
                          proteinGiftServiceId: effectiveProteinGiftServiceId,
                        })
                      : null;
                    const step4BeardDelta = step4BeardPreview
                      ? Math.max(0, step4BeardPreview.finalTotal - liveBasePricing.finalTotal)
                      : 5;

                    const showStep4ProteinBanner =
                      visibleActiveIds.includes('protein') &&
                      effectiveUpsellConfig.proteinFreeHaircutEnabled &&
                      resolvedEffectivePricing.activeSpecialRuleLabels.length === 0;
                    const activeProteinGiftDef =
                      effectiveProteinGiftServiceId !== 'removed'
                        ? BASE_SERVICES.find((s) => s.id === effectiveProteinGiftServiceId)
                        : undefined;
                    const proteinSwapOptions = (effectiveUpsellConfig.proteinGiftSwapServiceIds ?? [])
                      .map((id) => visibleServicesList.find((s) => s.id === id))
                      .filter((s): s is NonNullable<typeof s> => Boolean(s) && s?.id !== 'protein');

                    const step4Categories = [
                      {
                        id: 'all',
                        label: pickLang(lang, {
                          ar: 'الكل',
                          fr: 'Tout',
                          amz: 'ⵎⴰⵕⵕⴰ',
                          en: 'All',
                          es: 'Todo',
                          zh: '全部',
                          pt: 'Tudo',
                          de: 'Alle',
                          hi: 'सभी',
                        }),
                      },
                      {
                        id: 'hair_beard',
                        label: pickLang(lang, {
                          ar: 'الشعر واللحية',
                          fr: 'Coupe & Barbe',
                          amz: 'ⵓⵣⵣⴰⵔ',
                          en: 'Hair & Beard',
                          es: 'Cabello y Barba',
                          zh: '剪发与修须',
                          pt: 'Cabelo e Barba',
                          de: 'Haar & Bart',
                          hi: 'बाल और दाढ़ी',
                        }),
                      },
                      {
                        id: 'facial',
                        label: pickLang(lang, {
                          ar: 'الوجه والعناية',
                          fr: 'Soin Visage',
                          amz: 'ⵓⴷⵎ',
                          en: 'Facial Care',
                          es: 'Facial',
                          zh: '面部护理',
                          pt: 'Cuidado Facial',
                          de: 'Gesichtspflege',
                          hi: 'फेशियल केयर',
                        }),
                      },
                      {
                        id: 'treatments',
                        label: pickLang(lang, {
                          ar: 'البروتين والترطيبة',
                          fr: 'Protéine & Soins',
                          amz: 'ⴰⵙⵓⵊⵊⵉ',
                          en: 'Treatments',
                          es: 'Tratamientos',
                          zh: '蛋白护理与柔顺',
                          pt: 'Tratamentos',
                          de: 'Pflegebehandlungen',
                          hi: 'ट्रीटमेंट और प्रोटीन',
                        }),
                      },
                      {
                        id: 'color',
                        label: pickLang(lang, {
                          ar: 'الصباغة',
                          fr: 'Couleur',
                          amz: 'ⴰⴽⵍⵓ',
                          en: 'Color',
                          es: 'Color',
                          zh: '染发',
                          pt: 'Coloração',
                          de: 'Haarfarbe',
                          hi: 'हेयर कलर',
                        }),
                      },
                    ];

                    const filteredStep4Services = visibleServicesList.filter((srv) => {
                      if (step4Category === 'all') return true;
                      if (step4Category === 'hair_beard') return srv.category === 'haircut' || srv.category === 'beard' || srv.category === 'wash';
                      if (step4Category === 'facial') return srv.category === 'facial';
                      if (step4Category === 'treatments') return srv.category === 'protein' || srv.category === 'relaxing';
                      if (step4Category === 'color') return srv.category === 'color';
                      return true;
                    });

                    return (
                    <div
                      ref={servicesSectionRef}
                      className="space-y-3"
                    >
                      <div className="flex items-center justify-between text-xs sm:text-sm font-bold text-zinc-800 dark:text-zinc-100">
                        <div>
                          <span className="flex items-center gap-1.5">
                            <Scissors className={`w-4 h-4 ${fieldErrors.services ? 'text-red-500' : 'text-amber-500'}`} />
                            <span className={fieldErrors.services ? 'text-red-600 dark:text-red-400' : ''}>
                              {resolveConfigText(
                                serviceFieldCfg?.label,
                                lang,
                                pickLang(lang, {
                                  ar: '4. الخدمات والأسعار',
                                  fr: '4. Prestations & Tarifs',
                                  amz: '4. ⵜⵉⵡⵓⵔⵉⵡⵉⵏ',
                                  en: '4. Services & Prices',
                                  es: '4. Servicios y Tarifas',
                                  zh: '4. 服务与价格',
                                  pt: '4. Serviços e Preços',
                                  de: '4. Leistungen & Preise',
                                  hi: '4. सेवाएं और कीमतें',
                                })
                              )}{' '}
                              ({effectiveSelectedCount})
                            </span>
                          </span>
                          {resolveConfigText(serviceFieldCfg?.helper, lang) && (
                            <p className="text-[11px] font-normal text-zinc-500 dark:text-zinc-400 mt-0.5">
                              {resolveConfigText(serviceFieldCfg?.helper, lang)}
                            </p>
                          )}
                        </div>
                    {effectiveTotalSavings > 0 && (
                      <span className="inline-flex items-center gap-1 text-xs text-emerald-700 dark:text-emerald-400 font-bold tabular-nums">
                        <span>
                          {pickLang(lang, {
                            ar: 'تخفيض تلقائي',
                            fr: 'Remise auto',
                            amz: 'ⴰⵙⵙⵏⵇⵙ',
                            en: 'Auto save',
                            es: 'Ahorro',
                            zh: '自动优惠',
                            pt: 'Desconto auto',
                            de: 'Auto-Rabatt',
                            hi: 'स्वतः छूट',
                          })}
                        </span>
                        <bdi dir="ltr" className="inline-block font-mono tabular-nums">
                          -{effectiveTotalSavings} MAD
                        </bdi>
                      </span>
                    )}
                  </div>

                  {/* Compact Collapsible Selected-Services Summary Bar */}
                  <AnimatePresence initial={false}>
                    {(serviceCartItems.length > 0 || extraCartItems.length > 0) && (
                      <motion.div
                        key="step4-summary-bar"
                        initial={{ opacity: 0, y: -4 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -4 }}
                        transition={{ duration: 0.16 }}
                        className="rounded-xl bg-stone-50 dark:bg-[#12141B] border border-stone-200 dark:border-zinc-800 overflow-hidden"
                      >
                        <div className="px-3 py-2 flex flex-wrap items-center justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => setIsStep4SummaryExpanded((p) => !p)}
                            className="flex items-center gap-1.5 text-xs font-black text-zinc-900 dark:text-white cursor-pointer"
                          >
                            <span>
                              {serviceCartItems.length + extraCartItems.length}{' '}
                              {pickLang(lang, {
                                ar: 'خدمات مختارة',
                                fr: 'choisis',
                                amz: 'ⵜⵉⵡⵓⵔⵉⵡⵉⵏ',
                                en: 'selected',
                                es: 'elegidos',
                                zh: '已选服务',
                                pt: 'selecionados',
                                de: 'gewählt',
                                hi: 'चयनित',
                              })}
                            </span>
                            <bdi dir="ltr" className="inline-block text-[11px] font-mono font-normal text-zinc-500">
                              ({formatDurationMinutes(lang, totalSelectedMinutes, { approx: true, compact: true })})
                            </bdi>
                            {isStep4SummaryExpanded ? (
                              <ChevronUp className="w-3.5 h-3.5 text-zinc-400" />
                            ) : (
                              <ChevronDown className="w-3.5 h-3.5 text-zinc-400" />
                            )}
                          </button>

                          <div className="flex items-center gap-2">
                            {noWaitSummary?.applied && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-50 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-500/35 text-[10px] font-bold text-amber-800 dark:text-amber-300">
                                {noWaitSummary.locked ? (
                                  <Lock className="w-2.5 h-2.5" />
                                ) : (
                                  <Unlock className="w-2.5 h-2.5" />
                                )}
                                <bdi dir="ltr" className="inline-block font-mono tabular-nums">
                                  +{noWaitSummary.feeMAD} MAD
                                </bdi>
                                <span>
                                  {pickLang(lang, {
                                    ar: 'دون انتظار',
                                    fr: 'sans attente',
                                    amz: 'ⴱⵍⴰ ⵜⴰⵎⴰⵔⴰ',
                                    en: 'no-wait',
                                    es: 'sin espera',
                                    zh: '免排队',
                                    pt: 'sem espera',
                                    de: 'ohne Warten',
                                    hi: 'बिना प्रतीक्षा',
                                  })}
                                </span>
                              </span>
                            )}
                            {effectiveTotalSavings > 0 && (
                              <bdi dir="ltr" className="inline-block text-[11px] font-mono line-through text-zinc-400 tabular-nums">
                                {effectiveServicesOriginalSubtotal}
                              </bdi>
                            )}
                            <bdi dir="ltr" className="inline-block text-xs sm:text-sm font-mono font-black text-amber-600 dark:text-amber-400 tabular-nums">
                              {effectiveServicesFinalTotal} MAD
                            </bdi>
                          </div>
                        </div>

                        {noWaitSummary?.applied &&
                          noWaitSummary.autoDiscountMAD > 0 &&
                          (() => {
                            const noWaitFeeVal = noWaitSummary.feeMAD;
                            const autoDiscVal = noWaitSummary.autoDiscountMAD;
                            const basePortion = Math.max(
                              0,
                              effectiveServicesOriginalSubtotal - noWaitFeeVal
                            );
                            const eqFinal = Math.max(0, basePortion + noWaitFeeVal - autoDiscVal);
                            return (
                              <div className="px-3 pb-2 flex flex-wrap items-center gap-1 text-[10px] font-bold text-amber-800 dark:text-amber-300">
                                <bdi dir="ltr" className="inline-block font-mono tabular-nums">
                                  {basePortion} + {noWaitFeeVal} (
                                  {pickLang(lang, {
                                    ar: 'دون انتظار',
                                    fr: 'sans attente',
                                    amz: 'ⴱⵍⴰ ⵜⴰⵎⴰⵔⴰ',
                                    en: 'no-wait',
                                    es: 'sin espera',
                                    zh: '免排队',
                                    pt: 'sem espera',
                                    de: 'ohne Warten',
                                    hi: 'बिना प्रतीक्षा',
                                  })}
                                  ) - {autoDiscVal} (
                                  {pickLang(lang, {
                                    ar: 'تخفيض تلقائي',
                                    fr: 'remise auto',
                                    amz: 'ⴰⵙⵙⵏⵇⵙ',
                                    en: 'auto discount',
                                    es: 'dto. auto',
                                    zh: '自动优惠',
                                    pt: 'desconto auto',
                                    de: 'Auto-Rabatt',
                                    hi: 'स्वतः छूट',
                                  })}
                                  ) = {eqFinal} MAD
                                </bdi>
                              </div>
                            );
                          })()}

                        <AnimatePresence initial={false}>
                          {isStep4SummaryExpanded && (
                            <motion.div
                              initial={{ height: 0, opacity: 0 }}
                              animate={{ height: 'auto', opacity: 1 }}
                              exit={{ height: 0, opacity: 0 }}
                              transition={{ duration: 0.15 }}
                              className="overflow-hidden border-t border-stone-200/70 dark:border-zinc-800/80"
                            >
                              <div className="px-3 py-2 flex flex-wrap items-center gap-1.5">
                                {serviceCartItems.map((item) => (
                                  <span
                                    key={item.serviceId}
                                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-700 text-[11px] font-bold text-zinc-800 dark:text-zinc-200"
                                  >
                                    <span>{item.name}</span>
                                    <bdi dir="ltr" className="inline-block font-mono text-amber-700 dark:text-amber-400">
                                      {item.finalPrice === 0 ? getGiftLabel(lang) : `${item.finalPrice} MAD`}
                                    </bdi>
                                    <button
                                      type="button"
                                      onClick={() => onToggleServiceId(item.serviceId)}
                                      className="text-zinc-400 hover:text-rose-500 cursor-pointer"
                                      aria-label={`Remove ${item.name}`}
                                    >
                                      <X className="w-3 h-3" />
                                    </button>
                                  </span>
                                ))}
                                {noWaitSummary?.applied && noWaitSummary.canClientToggle && (
                                  <button
                                    type="button"
                                    onClick={handleToggleNoWait}
                                    className="px-2 py-0.5 rounded-lg bg-amber-50 dark:bg-amber-500/15 border border-amber-300 dark:border-amber-500/40 text-[10px] font-bold text-amber-800 dark:text-amber-300 cursor-pointer"
                                  >
                                    {pickLang(lang, {
                                      ar: 'إلغاء «دون انتظار» ×',
                                      fr: 'Retirer « sans attente » ×',
                                      amz: 'ⴽⴽⵙ « ⴱⵍⴰ ⵜⴰⵎⴰⵔⴰ » ×',
                                      en: 'Remove “No-Wait” ×',
                                      es: 'Quitar «Sin espera» ×',
                                      zh: '取消“免排队” ×',
                                      pt: 'Remover “Sem espera” ×',
                                      de: '„Ohne Warten“ entfernen ×',
                                      hi: '“बिना प्रतीक्षा” हटाएं ×',
                                    })}
                                  </button>
                                )}
                                {noWaitSummary?.canClientToggle && !noWaitSummary.applied && (
                                  <button
                                    type="button"
                                    onClick={handleToggleNoWait}
                                    className="px-2 py-0.5 rounded-lg bg-stone-200/80 dark:bg-zinc-800 border border-stone-300 dark:border-zinc-700 text-[10px] font-bold text-zinc-700 dark:text-zinc-300 cursor-pointer inline-flex items-center gap-1"
                                  >
                                    <span>
                                      {pickLang(lang, {
                                        ar: '+ تفعيل «دون انتظار»',
                                        fr: '+ Activer « sans attente »',
                                        amz: '+ ⵕⵥⵎ « ⴱⵍⴰ ⵜⴰⵎⴰⵔⴰ »',
                                        en: '+ Enable “No-Wait”',
                                        es: '+ Activar «Sin espera»',
                                        zh: '+ 启用“免排队”',
                                        pt: '+ Ativar “Sem espera”',
                                        de: '+ „Ohne Warten“ aktivieren',
                                        hi: '+ “बिना प्रतीक्षा” चालू करें',
                                      })}
                                    </span>
                                    <bdi dir="ltr" className="inline-block font-mono">
                                      (+{noWaitSummary.feeMAD} MAD)
                                    </bdi>
                                  </button>
                                )}
                              </div>
                            </motion.div>
                          )}
                        </AnimatePresence>
                      </motion.div>
                    )}
                  </AnimatePresence>

                  {/* Smart Upsells inside Step 4 (+5 MAD Beard & Free Protein Haircut) */}
                  <AnimatePresence initial={false}>
                    {showStep4BeardUpsell && step4BeardPreview && (
                      <motion.div
                        key="step4-beard-upsell"
                        initial={{ opacity: 0, y: -4 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -4 }}
                        transition={{ duration: 0.16 }}
                        className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/25 border border-amber-300 dark:border-amber-500/40 flex flex-wrap items-center justify-between gap-2 text-xs"
                      >
                        <div className="flex items-start gap-2 min-w-0 flex-1">
                          <Zap className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                          <div className="font-black text-zinc-900 dark:text-white flex flex-wrap items-center gap-1">
                            <span>
                              {pickLang(lang, {
                                ar: 'أضف طراساج اللحية بـ',
                                fr: 'Ajoutez la Barbe pour',
                                amz: 'ⵔⵏⵓ ⵜⴰⵎⴰⵔⵜ ⵙ',
                                en: 'Add Beard Trim for just',
                                es: 'Añade Barba por solo',
                                zh: '加购修须仅需',
                                pt: 'Adicione Barba por apenas',
                                de: 'Bartpflege hinzufügen für nur',
                                hi: 'दाढ़ी ट्रिम जोड़ें केवल',
                              })}
                            </span>
                            <bdi dir="ltr" className="inline-block font-mono text-amber-700 dark:text-amber-300 tabular-nums">
                              +{step4BeardDelta} MAD
                            </bdi>
                            <span className="font-semibold text-zinc-600 dark:text-zinc-300 text-[11px]">
                              (<bdi dir="ltr" className="inline-block font-mono">{step4BeardPreview.finalTotal} MAD</bdi>{' '}
                              {pickLang(lang, {
                                ar: 'بدل',
                                fr: 'au lieu de',
                                amz: 'ⴱⴷⵍ',
                                en: 'instead of',
                                es: 'en vez de',
                                zh: '原价',
                                pt: 'em vez de',
                                de: 'statt',
                                hi: 'बदले',
                              })}{' '}
                              <bdi dir="ltr" className="inline-block font-mono line-through">{step4BeardPreview.originalSubtotal} MAD</bdi>)
                            </span>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => onToggleServiceId('beard')}
                          className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-white font-black text-[11px] flex items-center gap-1 cursor-pointer shrink-0"
                        >
                          <Plus className="w-3 h-3" />
                          <span>
                            {pickLang(lang, {
                              ar: 'أضف اللحية',
                              fr: 'Ajouter',
                              amz: 'ⵔⵏⵓ',
                              en: 'Add Beard',
                              es: 'Añadir',
                              zh: '加购修须',
                              pt: 'Adicionar',
                              de: 'Hinzufügen',
                              hi: 'दाढ़ी जोड़ें',
                            })}
                          </span>
                          <bdi dir="ltr" className="inline-block font-mono tabular-nums">
                            (+{step4BeardDelta} MAD)
                          </bdi>
                        </button>
                      </motion.div>
                    )}

                    {showStep4ProteinBanner && (
                      <motion.div
                        key="step4-protein-gift"
                        initial={{ opacity: 0, y: -4 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -4 }}
                        transition={{ duration: 0.16 }}
                        className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/25 border border-emerald-300 dark:border-emerald-500/40 space-y-2 text-xs"
                      >
                        {effectiveProteinGiftServiceId === 'removed' ? (
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-bold text-emerald-900 dark:text-emerald-200">
                              {pickLang(lang, {
                                ar: 'تمت إزالة هدية الحسانة المجانية المشمولة مع البروتين.',
                                fr: 'Coupe offerte retirée.',
                                amz: 'ⵜⴻⵜⵜⵓⴽⴽⵙ ⵜⵉⴽⴽⵉ.',
                                en: 'Complimentary haircut removed.',
                                es: 'Corte gratis retirado.',
                                zh: '已移除蛋白护理随赠的免费理发。',
                                pt: 'Corte gratuito removido.',
                                de: 'Gratis-Haarschnitt entfernt.',
                                hi: 'मुफ्त हेयरकट हटाया गया।',
                              })}
                            </span>
                            <button
                              type="button"
                              onClick={handleStep4RestoreProteinGift}
                              className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white font-black text-[11px] cursor-pointer"
                            >
                              {pickLang(lang, {
                                ar: '🎁 استرجاع حسانة مجانية (0 MAD)',
                                fr: '🎁 Rétablir Coupe (0 MAD)',
                                amz: '🎁 ⵔⴰⵔ (0 MAD)',
                                en: '🎁 Restore Free Haircut',
                                es: '🎁 Restaurar Corte Gratis',
                                zh: '🎁 恢复免费剪发 (0 MAD)',
                                pt: '🎁 Restaurar Corte Grátis (0 MAD)',
                                de: '🎁 Gratis-Schnitt wiederherstellen',
                                hi: '🎁 मुफ्त हेयरकट वापस जोड़ें',
                              })}
                            </button>
                          </div>
                        ) : (
                          <>
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="font-black text-emerald-950 dark:text-emerald-100 flex items-center gap-1.5">
                                <Gift className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                                <span>
                                  {pickLang(lang, {
                                    ar: `🎁 هدية مع البروتين (0 MAD): ${activeProteinGiftDef?.name.ar || 'حسانة شعر'}`,
                                    fr: `🎁 Cadeau avec Protéine (0 MAD) : ${activeProteinGiftDef?.name.fr || 'Coupe Homme'}`,
                                    amz: `🎁 ⵜⵉⴽⴽⵉ ⵏ ⵓⴱⵔⵓⵜⵉⵏ (0 MAD) : ${activeProteinGiftDef?.name.ar || 'ⵜⴰⴽⵔⴹⴰ'}`,
                                    en: `🎁 Protein Gift (0 MAD): ${activeProteinGiftDef?.name.en || 'Haircut'}`,
                                    es: `🎁 Regalo Proteína (0 MAD): ${activeProteinGiftDef?.name.es || 'Corte'}`,
                                    zh: `🎁 蛋白护理赠礼 (0 MAD)：${activeProteinGiftDef?.name.zh || activeProteinGiftDef?.name.en || '剪发'}`,
                                    pt: `🎁 Oferta com Proteína (0 MAD): ${activeProteinGiftDef?.name.pt || activeProteinGiftDef?.name.en || 'Corte'}`,
                                    de: `🎁 Protein-Geschenk (0 MAD): ${activeProteinGiftDef?.name.de || activeProteinGiftDef?.name.en || 'Haarschnitt'}`,
                                    hi: `🎁 प्रोटीन के साथ उपहार (0 MAD): ${activeProteinGiftDef?.name.hi || activeProteinGiftDef?.name.en || 'हेयरकट'}`,
                                  })}
                                </span>
                              </span>
                              <button
                                type="button"
                                onClick={handleStep4RemoveProteinGift}
                                className="px-2 py-0.5 rounded-md bg-white dark:bg-zinc-900 border border-emerald-300 dark:border-emerald-500/35 text-rose-600 dark:text-rose-400 font-bold text-[10px] cursor-pointer"
                              >
                                {pickLang(lang, {
                                  ar: 'إزالة',
                                  fr: 'Retirer',
                                  amz: 'ⴽⴽⵙ',
                                  en: 'Remove',
                                  es: 'Quitar',
                                  zh: '移除',
                                  pt: 'Remover',
                                  de: 'Entfernen',
                                  hi: 'हटाएं',
                                })}
                              </button>
                            </div>
                            {proteinSwapOptions.length > 0 && (
                              <div className="flex flex-wrap items-center gap-1">
                                <span className="text-[10px] font-bold text-emerald-800 dark:text-emerald-300">
                                  {pickLang(lang, {
                                    ar: 'استبدال مجاني بـ:',
                                    fr: 'Échanger pour :',
                                    amz: 'ⵙⵏⴼⵍ ⵙ :',
                                    en: 'Swap for:',
                                    es: 'Cambiar por:',
                                    zh: '免费更换为：',
                                    pt: 'Trocar gratuitamente por:',
                                    de: 'Kostenlos tauschen gegen:',
                                    hi: 'मुफ्त में बदलें:',
                                  })}
                                </span>
                                {effectiveProteinGiftServiceId !== 'haircut' && !effectiveHiddenServiceIds.includes('haircut') && (
                                  <button
                                    type="button"
                                    onClick={() => handleStep4SwapProteinGift('haircut')}
                                    className="px-2 py-0.5 rounded bg-white dark:bg-zinc-900 border border-emerald-300 dark:border-emerald-500/40 text-emerald-800 dark:text-emerald-200 font-bold text-[10px] cursor-pointer"
                                  >
                                    {BASE_SERVICES.find((s) => s.id === 'haircut')?.name[lang] || 'حسانة شعر'}
                                  </button>
                                )}
                                {proteinSwapOptions.map((opt) => (
                                  <button
                                    key={opt.id}
                                    type="button"
                                    onClick={() => handleStep4SwapProteinGift(opt.id)}
                                    className={`px-2 py-0.5 rounded border text-[10px] font-bold cursor-pointer ${
                                      effectiveProteinGiftServiceId === opt.id
                                        ? 'bg-emerald-600 text-white border-emerald-600'
                                        : 'bg-white dark:bg-zinc-900 border-emerald-300 dark:border-emerald-500/40 text-emerald-800 dark:text-emerald-200'
                                    }`}
                                  >
                                    {opt.name[lang] || opt.name.ar}
                                  </button>
                                ))}
                              </div>
                            )}
                          </>
                        )}
                      </motion.div>
                    )}
                  </AnimatePresence>

                  {renderSpecialRulePricingNotice(true)}

                  {resolvedEffectivePricing.barberCustomServiceIds.length > 0 && (
                    <div className="px-3 py-2 rounded-xl bg-amber-50/80 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                      <span className="font-semibold text-zinc-700 dark:text-zinc-300">
                        {pickLang(lang, {
                          ar: `تعريفة مخصصة مفعلة عند اختيار ${barberNameLocalized}`,
                          fr: `Tarif personnalisé appliqué pour ${barberNameLocalized}`,
                          amz: `ⴰⵜⵉⴳ ⵓⵣⵍⵉⴳ ⵏ ${barberNameLocalized}`,
                          en: `Custom pricing applied for ${barberNameLocalized}`,
                          es: `Tarifa personalizada de ${barberNameLocalized}`,
                          zh: `已启用 ${barberNameLocalized} 的专属价目`,
                          pt: `Tarifa personalizada aplicada para ${barberNameLocalized}`,
                          de: `Eigener Tarif für ${barberNameLocalized} aktiv`,
                          hi: `${barberNameLocalized} के लिए विशेष शुल्क लागू`,
                        })}
                      </span>
                    </div>
                  )}

                  {/* Compact Horizontal Category Filter Tabs */}
                  <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
                    {step4Categories.map((cat) => {
                      const activeCat = step4Category === cat.id;
                      return (
                        <button
                          key={cat.id}
                          type="button"
                          onClick={() => setStep4Category(cat.id)}
                          className={`px-3 py-1.5 rounded-xl text-[11px] font-bold whitespace-nowrap cursor-pointer border transition-colors ${
                            activeCat
                              ? 'bg-slate-900 dark:bg-amber-500 text-white dark:text-zinc-950 border-slate-900 dark:border-amber-500'
                              : 'bg-white dark:bg-[#12141B] text-zinc-600 dark:text-zinc-400 border-stone-200 dark:border-zinc-800 hover:border-amber-400'
                          }`}
                        >
                          {cat.label}
                        </button>
                      );
                    })}
                  </div>

                  <div className={`space-y-1.5 rounded-2xl transition-all ${fieldErrors.services ? 'p-2 ring-2 ring-red-500/70 bg-red-500/5 border border-red-500/60' : ''}`}>
                    {filteredStep4Services.map((srv) => {
                      const isSelected = selectedServiceIds.includes(srv.id);
                      const srvName = srv.name[lang] || srv.name.ar;
                      const displayPrice = resolveDisplayServicePrice(
                        srv.id,
                        resolvedEffectivePricing.priceMap,
                        colorConfig,
                        proteinPrice,
                        resolvedEffectivePricing.colorTierPrices,
                        resolvedEffectivePricing.hairColorLockedBySpecialRule
                      );
                      const displayDuration =
                        resolvedEffectivePricing.durationMap[srv.id] ?? srv.durationMinutes;
                      const isBarberCustom =
                        resolvedEffectivePricing.barberCustomServiceIds.includes(srv.id);
                      const isSpecialRule =
                        resolvedEffectivePricing.specialRuleAffectedServiceIds.includes(srv.id);
                      const officialPrice =
                        resolvedEffectivePricing.officialShopPriceMap[srv.id] ?? srv.basePrice;
                      const isGiftFree = displayPrice === 0;
                      const isProteinGiftRow =
                        isSelected &&
                        visibleActiveIds.includes('protein') &&
                        effectiveUpsellConfig.proteinFreeHaircutEnabled &&
                        effectiveProteinGiftServiceId === srv.id;
                      const isAutoComboGift =
                        isSelected && hasHaircutBeardCombo && configuredComboGiftId === srv.id;
                      const standaloneRule = effectiveStandaloneNoWaitRules.find(
                        (r) => r.serviceId === srv.id && r.enabled
                      );

                      return (
                        <React.Fragment key={srv.id}>
                          <motion.div
                            layout="position"
                            onClick={() => onToggleServiceId(srv.id)}
                            className={`px-3 py-2 min-h-[44px] rounded-xl border flex items-center justify-between gap-3 cursor-pointer transition-colors select-none ${
                              isSelected
                                ? 'bg-amber-50/70 dark:bg-amber-500/10 border-amber-500 shadow-xs'
                                : 'bg-stone-50/70 dark:bg-[#12141B] border-stone-200 dark:border-zinc-800 hover:border-amber-500/40'
                            }`}
                          >
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-2 min-w-0 flex-wrap">
                                <span className="text-xs sm:text-sm font-bold text-zinc-900 dark:text-white truncate">
                                  {srvName}
                                </span>
                                <span className="text-[11px] text-zinc-500 dark:text-zinc-400 font-mono">
                                  {formatDurationMinutes(lang, displayDuration, { approx: true, compact: true })}
                                </span>
                                {!isGiftFree &&
                                  displayPrice > 0 &&
                                  getServiceLoyaltyPoints(srv.id, displayPrice, loyaltyConfig) > 0 && (
                                    <BidiToken className="text-[10px] font-mono font-bold text-amber-700 dark:text-amber-300">
                                      {`+${getServiceLoyaltyPoints(srv.id, displayPrice, loyaltyConfig)} pts`}
                                    </BidiToken>
                                  )}
                                {isBarberCustom && (
                                  <span className="text-[10px] font-bold text-amber-800 dark:text-amber-300">
                                    · {pickLang(lang, {
                                      ar: 'سعر الحلاق',
                                      fr: 'Tarif barbier',
                                      amz: 'ⴰⵜⵉⴳ ⵏ ⵓⵎⴽⵔⴰⴹ',
                                      en: 'Barber rate',
                                      es: 'Tarifa barbero',
                                      zh: '理发师价',
                                      pt: 'Tarifa barbeiro',
                                      de: 'Friseur-Tarif',
                                      hi: 'नाई दर',
                                    })}
                                  </span>
                                )}
                                {isSpecialRule && (
                                  <span className="text-[10px] font-bold text-stone-600 dark:text-zinc-300">
                                    · {pickLang(lang, {
                                      ar: 'تسعيرة اليوم',
                                      fr: 'Tarif jour',
                                      amz: 'ⴰⵜⵉⴳ ⵏ ⵡⴰⵙⵙ',
                                      en: 'Day rate',
                                      es: 'Tarifa hoy',
                                      zh: '当日价',
                                      pt: 'Tarifa do dia',
                                      de: 'Tagestarif',
                                      hi: 'आज का शुल्क',
                                    })}
                                  </span>
                                )}
                                {isProteinGiftRow && (
                                  <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 border border-emerald-500/35 text-[9px] font-bold text-emerald-700 dark:text-emerald-300">
                                    🎁 {pickLang(lang, {
                                      ar: 'فابور مع البروتين',
                                      fr: 'Offert avec Protéine',
                                      amz: 'ⴼⴰⴱⵓⵔ',
                                      en: 'Free w/ Protein',
                                      es: 'Gratis c/ Proteína',
                                      zh: '蛋白护理赠品',
                                      pt: 'Grátis c/ Proteína',
                                      de: 'Gratis mit Protein',
                                      hi: 'प्रोटीन संग मुफ्त',
                                    })}
                                  </span>
                                )}
                                {!isProteinGiftRow && isAutoComboGift && (
                                  <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 border border-emerald-500/35 text-[9px] font-bold text-emerald-700 dark:text-emerald-300">
                                    🎁 {pickLang(lang, {
                                      ar: 'هدية مع حلاقة + طراساج',
                                      fr: 'Cadeau Coupe + Barbe',
                                      amz: 'ⵜⵉⴽⴽⵉ',
                                      en: 'Combo Gift',
                                      es: 'Regalo Combo',
                                      zh: '套餐赠礼',
                                      pt: 'Oferta Combo',
                                      de: 'Kombi-Geschenk',
                                      hi: 'कॉम्बो उपहार',
                                    })}
                                  </span>
                                )}
                              </div>
                              {standaloneRule && resolvedEffectivePricing.activeSpecialRuleLabels.length === 0 && (() => {
                                const standaloneBase =
                                  standaloneRule.standaloneBasePriceMAD ?? displayPrice;
                                const standaloneFee = standaloneRule.noWaitFeeMAD;
                                const standalonePromo =
                                  standaloneRule.promoFinalPriceMAD ??
                                  standaloneBase + standaloneFee;
                                const standaloneAutoDiscount = Math.max(
                                  0,
                                  standaloneBase + standaloneFee - standalonePromo
                                );
                                return (
                                  <div className="text-[10px] text-amber-800/90 dark:text-amber-300/90 font-medium mt-0.5 flex flex-wrap items-center gap-1">
                                    <span>
                                      {pickLang(lang, {
                                        ar: 'فردي:',
                                        fr: 'Seul :',
                                        amz: 'ⵡⴰⵃⴷⵓⵜ:',
                                        en: 'Standalone:',
                                        es: 'Solo:',
                                        zh: '单选：',
                                        pt: 'Avulso:',
                                        de: 'Einzeln:',
                                        hi: 'अकेले:',
                                      })}
                                    </span>
                                    <bdi dir="ltr" className="inline-block font-mono font-bold tabular-nums">
                                      {standaloneBase} + {standaloneFee} (
                                      {pickLang(lang, {
                                        ar: 'دون انتظار',
                                        fr: 'sans attente',
                                        amz: 'ⴱⵍⴰ ⵜⴰⵎⴰⵔⴰ',
                                        en: 'no-wait',
                                        es: 'sin espera',
                                        zh: '免排队',
                                        pt: 'sem espera',
                                        de: 'ohne Warten',
                                        hi: 'बिना प्रतीक्षा',
                                      })}
                                      )
                                      {standaloneAutoDiscount > 0
                                        ? ` - ${standaloneAutoDiscount} (${pickLang(lang, {
                                            ar: 'تخفيض تلقائي',
                                            fr: 'remise auto',
                                            amz: 'ⴰⵙⵙⵏⵇⵙ',
                                            en: 'auto discount',
                                            es: 'dto. auto',
                                            zh: '自动优惠',
                                            pt: 'desconto auto',
                                            de: 'Auto-Rabatt',
                                            hi: 'स्वतः छूट',
                                          })})`
                                        : ''}{' '}
                                      = {standalonePromo} MAD
                                    </bdi>
                                  </div>
                                );
                              })()}
                            </div>

                            <div className="flex items-center gap-2.5 flex-shrink-0">
                              {isBarberCustom && displayPrice !== officialPrice && !isSpecialRule && (
                                <span dir="ltr" className="text-[10px] font-mono line-through text-zinc-400 tabular-nums">
                                  {officialPrice}
                                </span>
                              )}
                              {isGiftFree || isProteinGiftRow ? (
                                <span className="px-2 py-0.5 rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-[11px] font-black text-emerald-700 dark:text-emerald-300">
                                  🎁 {getGiftLabel(lang)}
                                </span>
                              ) : (
                                <span dir="ltr" className="text-xs font-mono font-bold text-amber-600 dark:text-amber-400 tabular-nums">
                                  {displayPrice} MAD
                                </span>
                              )}
                              <div
                                className={`w-5 h-5 rounded flex items-center justify-center transition-colors ${
                                  isSelected
                                    ? 'bg-amber-500 text-black shadow-xs'
                                    : 'border border-stone-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-transparent'
                                }`}
                              >
                                <Check className="w-3.5 h-3.5 stroke-[3]" />
                              </div>
                            </div>
                          </motion.div>

                          {srv.id === 'hair-color' && isSelected && !resolvedEffectivePricing.hairColorLockedBySpecialRule && (
                            <div
                              onClick={(e) => e.stopPropagation()}
                              className="p-2.5 rounded-xl bg-amber-50/50 dark:bg-zinc-900/90 border border-amber-300/70 dark:border-amber-500/35 grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs"
                            >
                              <div>
                                <label className="text-[10px] font-bold text-zinc-700 dark:text-zinc-300 block mb-1">
                                  {pickLang(lang, {
                                    ar: 'لون الصباغة:',
                                    fr: 'Nuance de couleur :',
                                    amz: 'ⴰⴽⵍⵓ ⵏ ⵓⵣⵣⴰⵔ :',
                                    en: 'Color shade:',
                                    es: 'Tono de color:',
                                    zh: '染发色系：',
                                    pt: 'Tom da coloração:',
                                    de: 'Farbton:',
                                    hi: 'रंग का शेड:',
                                  })}
                                </label>
                                <select
                                  value={colorConfig.tone}
                                  onChange={(e) =>
                                    handleColorConfigChange({
                                      ...colorConfig,
                                      tone: e.target.value as HairColorConfig['tone'],
                                    })
                                  }
                                  className="w-full bg-white dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700 rounded-lg px-2 py-1.5 text-xs font-semibold text-zinc-900 dark:text-white focus:border-amber-500 focus:outline-none"
                                >
                                  <option value="grey_white">
                                    {COLOR_LABELS.grey_white[lang] || COLOR_LABELS.grey_white.fr} — {resolvedEffectivePricing.colorTierPrices.grey_white} MAD
                                  </option>
                                  <option value="blue_red">
                                    {COLOR_LABELS.blue_red[lang] || COLOR_LABELS.blue_red.fr} — {resolvedEffectivePricing.colorTierPrices.blue_red} MAD
                                  </option>
                                  <option value="brown_blonde">
                                    {COLOR_LABELS.brown_blonde[lang] || COLOR_LABELS.brown_blonde.fr} — {resolvedEffectivePricing.colorTierPrices.brown_blonde} MAD
                                  </option>
                                </select>
                              </div>

                              <div>
                                <label className="text-[10px] font-bold text-zinc-700 dark:text-zinc-300 block mb-1">
                                  {pickLang(lang, {
                                    ar: 'نوع التغطية:',
                                    fr: 'Application :',
                                    amz: 'ⴰⵏⴰⵡ ⵏ ⵓⴽⵍⵓ :',
                                    en: 'Coverage:',
                                    es: 'Aplicación:',
                                    zh: '涂染范围：',
                                    pt: 'Aplicação:',
                                    de: 'Abdeckung:',
                                    hi: 'कवरेज:',
                                  })}
                                </label>
                                <div className="grid grid-cols-2 gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => handleColorConfigChange({ ...colorConfig, coverage: 'full' })}
                                    className={`px-2 py-1.5 rounded-lg border text-[11px] font-bold cursor-pointer transition-colors ${
                                      colorConfig.coverage === 'full'
                                        ? 'bg-amber-600 text-white border-amber-600'
                                        : 'bg-white dark:bg-zinc-950 text-zinc-700 dark:text-zinc-300 border-stone-200 dark:border-zinc-800'
                                    }`}
                                  >
                                    {COVERAGE_LABELS.full[lang] || COVERAGE_LABELS.full.fr}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleColorConfigChange({ ...colorConfig, coverage: 'highlights' })}
                                    className={`px-2 py-1.5 rounded-lg border text-[11px] font-bold cursor-pointer transition-colors ${
                                      colorConfig.coverage === 'highlights'
                                        ? 'bg-amber-600 text-white border-amber-600'
                                        : 'bg-white dark:bg-zinc-950 text-zinc-700 dark:text-zinc-300 border-stone-200 dark:border-zinc-800'
                                    }`}
                                  >
                                    {COVERAGE_LABELS.highlights[lang] || COVERAGE_LABELS.highlights.fr}
                                  </button>
                                </div>
                              </div>
                            </div>
                          )}
                        </React.Fragment>
                      );
                    })}

                    {step4Category === 'all' && barberExtraServices.map((srv) => {
                      const isSelected = activeExtraSelectedIds.includes(srv.id);
                      const fallbackEn = srv.nameEn || srv.nameFr || srv.nameAr;
                      const srvName = pickLang(lang, {
                        ar: srv.nameAr,
                        fr: srv.nameFr || srv.nameAr,
                        amz: srv.nameAr,
                        en: fallbackEn,
                        es: fallbackEn,
                        zh: fallbackEn,
                        pt: fallbackEn,
                        de: fallbackEn,
                        hi: fallbackEn,
                      });

                      return (
                        <div
                          key={srv.id}
                          onClick={() => handleToggleExtraService(srv.id)}
                          className={`px-3 py-2 min-h-[44px] rounded-xl border flex items-center justify-between gap-3 cursor-pointer transition-all select-none ${
                            isSelected
                              ? 'bg-amber-50/70 dark:bg-amber-500/10 border-amber-500 shadow-xs'
                              : 'bg-stone-50/70 dark:bg-[#12141B] border-stone-200 dark:border-zinc-800 hover:border-amber-500/40'
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0 flex-wrap">
                            <span className="text-xs sm:text-sm font-bold text-zinc-900 dark:text-white truncate">
                              {srvName}
                            </span>
                            <span className="text-[11px] text-zinc-500 dark:text-zinc-400 font-mono">
                              ~{srv.durationMinutes} min
                            </span>
                            <span className="px-1.5 py-0.5 rounded bg-amber-500/15 border border-amber-500/30 text-[9px] font-bold text-amber-800 dark:text-amber-300">
                              {barberNameLocalized}
                            </span>
                          </div>

                          <div className="flex items-center gap-2.5 flex-shrink-0">
                            {srv.priceMAD === 0 ? (
                              <span className="px-2 py-0.5 rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-[11px] font-black text-emerald-700 dark:text-emerald-300">
                                🎁 {getGiftLabel(lang)}
                              </span>
                            ) : (
                              <bdi dir="ltr" className="inline-block text-xs font-mono font-bold text-amber-600 dark:text-amber-400 tabular-nums">
                                {srv.priceMAD} MAD
                              </bdi>
                            )}
                            <div
                              className={`w-5 h-5 rounded flex items-center justify-center transition-colors ${
                                isSelected
                                  ? 'bg-amber-500 text-black shadow-xs'
                                  : 'border border-stone-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-transparent'
                              }`}
                            >
                              <Check className="w-3.5 h-3.5 stroke-[3]" />
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Instant Subtotal Bar */}
                  <div className="px-3.5 py-2 rounded-xl bg-stone-50 dark:bg-[#12141B] border border-stone-200 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="text-zinc-600 dark:text-zinc-400 font-semibold">
                      {pickLang(lang, {
                        ar: 'المجموع الفرعي للخدمات',
                        fr: 'Sous-total prestations',
                        amz: 'ⴰⵖⵔⵓⴷ ⵏ ⵜⵡⵓⵔⵉⵡⵉⵏ',
                        en: 'Services subtotal',
                        es: 'Subtotal servicios',
                        zh: '服务小计',
                        pt: 'Subtotal dos serviços',
                        de: 'Zwischensumme Leistungen',
                        hi: 'सेवाओं का उप-योग',
                      })}{' '}
                      ({formatDurationMinutes(lang, totalSelectedMinutes, { approx: true })}):
                    </span>
                    <div className="flex items-baseline gap-2">
                      {effectiveTotalSavings > 0 && (
                        <span dir="ltr" className="font-mono text-xs line-through text-zinc-400 tabular-nums">
                          {effectiveServicesOriginalSubtotal}
                        </span>
                      )}
                      <span dir="ltr" className="font-mono font-black text-sm text-amber-600 dark:text-amber-400 tabular-nums">
                        {effectiveServicesFinalTotal} MAD
                      </span>
                      <span className="text-[10px] text-zinc-500 dark:text-zinc-400">
                        ({getCurrencyName(lang)})
                      </span>
                    </div>
                  </div>

                  {fieldErrors.services && (
                    <p role="alert" className="text-xs font-bold text-red-600 dark:text-red-400 flex items-center gap-1.5 px-1">
                      <AlertCircle className="w-3.5 h-3.5 flex-shrink-0" />
                      <span>{fieldErrors.services}</span>
                    </p>
                  )}

                  {/* Step 4 Sticky Back / Total / Next CTA */}
                  <div
                    className={
                      isEmbeddedModal
                        ? 'sticky bottom-0 z-30 p-2 rounded-2xl bg-white dark:bg-[#0D0F14] border border-stone-200 dark:border-zinc-800 shadow-lg flex items-center justify-between gap-2'
                        : 'sticky bottom-[76px] sm:bottom-3 z-30 p-2 rounded-2xl bg-white dark:bg-[#0D0F14] border border-zinc-200 dark:border-zinc-800 shadow-lg flex items-center justify-between gap-2'
                    }
                  >
                    <button
                      type="button"
                      data-wizard-native="true"
                      onClick={handlePrevStep}
                      className="min-h-[46px] py-2.5 px-3 rounded-xl bg-stone-100 hover:bg-stone-200 dark:bg-zinc-900 dark:hover:bg-zinc-800 border border-stone-200 dark:border-zinc-800 text-zinc-800 dark:text-zinc-200 font-bold text-xs sm:text-sm flex items-center justify-center gap-1 shrink-0 transition-colors cursor-pointer"
                    >
                      {isRtl ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
                      <span className="hidden sm:inline">
                        {pickLang(lang, {
                          ar: 'السابق',
                          fr: 'Retour',
                          amz: 'ⵖⵔ ⴷⴼⴼⵉⵔ',
                          en: 'Back',
                          es: 'Atrás',
                          zh: '上一步',
                          pt: 'Voltar',
                          de: 'Zurück',
                          hi: 'पीछे',
                        })}
                      </span>
                    </button>
                    <div className="px-1.5 shrink-0 text-center sm:text-start">
                      <span className="block text-[10px] font-bold text-zinc-500 dark:text-zinc-400 leading-tight">
                        {pickLang(lang, {
                          ar: 'المجموع',
                          fr: 'Total',
                          amz: 'ⴰⵖⵔⵓⴷ',
                          en: 'Total',
                          es: 'Total',
                          zh: '总计',
                          pt: 'Total',
                          de: 'Gesamt',
                          hi: 'कुल',
                        })}
                      </span>
                      <span dir="ltr" className="text-sm sm:text-base font-mono font-black text-amber-600 dark:text-amber-400 tabular-nums">
                        {grandTotal} MAD
                      </span>
                    </div>
                    <button
                      type="button"
                      data-wizard-native="true"
                      onClick={handleNextStep}
                      className="flex-1 min-h-[46px] py-2.5 px-3.5 sm:px-4 rounded-xl bg-amber-500 hover:bg-amber-400 text-black font-black text-xs sm:text-sm flex items-center justify-center gap-1.5 shadow-md shadow-amber-500/20 active:scale-[0.99] transition-all cursor-pointer"
                    >
                      <span className="truncate">
                        {pickLang(lang, {
                          ar: 'التالي: التأكيد والتذكرة',
                          fr: 'Suivant : Confirmer',
                          amz: 'ⵉⴷⴷⴰⵏ: ⴰⵙⵏⵜⵎ',
                          en: 'Next: Confirm & Ticket',
                          es: 'Siguiente: Confirmar',
                          zh: '下一步：确认并生成预约单',
                          pt: 'Seguinte: Confirmar e Ticket',
                          de: 'Weiter: Bestätigen & Ticket',
                          hi: 'अगला: पुष्टि करें और टिकट पाएं',
                        })}
                      </span>
                      {isRtl ? <ChevronLeft className="w-4 h-4 shrink-0" /> : <ChevronRight className="w-4 h-4 shrink-0" />}
                    </button>
                  </div>
                    </div>
                    );
                  })()}
                </motion.div>
              )}

              {/* ========================================================= */}
              {/* STEP 5A: FINAL REVIEW, PAYMENT & WHATSAPP/INSTANT CONFIRM */}
              {/* ========================================================= */}
              {currentStep === 5 && !createdBooking && (
                <motion.div
                  key="step-5-confirm"
                  initial={{ opacity: 0, x: stepOffsetX }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -stepOffsetX }}
                  transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                  className="space-y-3.5 pt-0.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="text-xs sm:text-sm font-bold text-zinc-800 dark:text-zinc-100 flex items-center gap-1.5">
                      <CheckCircle2 className="w-4 h-4 text-amber-500" />
                      <span>{ui.step5Confirm}</span>
                    </label>
                    <button
                      type="button"
                      onClick={() => handleGoToStep(4)}
                      className="text-[11px] font-bold text-amber-700 dark:text-amber-300 hover:underline cursor-pointer"
                    >
                      {pickLang(lang, {
                        ar: 'تعديل الخدمات',
                        fr: 'Modifier services',
                        amz: 'ⵙⵏⴼⵍ ⵜⵉⵡⵓⵔⵉⵡⵉⵏ',
                        en: 'Edit services',
                        es: 'Editar servicios',
                        zh: '修改服务',
                        pt: 'Editar serviços',
                        de: 'Leistungen ändern',
                        hi: 'सेवाएं बदलें',
                      })}
                    </button>
                  </div>

                  {/* Verified Client Coordinates Review Bar */}
                  <div className="px-3.5 py-2.5 rounded-xl bg-stone-50 dark:bg-[#12141B] border border-stone-200 dark:border-zinc-800 flex items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2 min-w-0">
                      <User className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                      <span className="font-bold text-zinc-900 dark:text-white truncate">
                        {clientName.trim() || '—'}
                      </span>
                      {clientPhone.trim() && (
                        <>
                          <span className="text-zinc-300 dark:text-zinc-700">•</span>
                          <bdi dir="ltr" className="font-mono text-[11px] text-zinc-600 dark:text-zinc-300 truncate">
                            {clientPhone.trim()}
                          </bdi>
                        </>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => handleGoToStep(1)}
                      className="text-[11px] font-bold text-amber-700 dark:text-amber-400 hover:underline shrink-0 cursor-pointer"
                    >
                      {pickLang(lang, {
                        ar: 'تعديل',
                        fr: 'Modifier',
                        amz: 'ⵙⵏⴼⵍ',
                        en: 'Edit',
                        es: 'Editar',
                        zh: '修改',
                        pt: 'Editar',
                        de: 'Bearbeiten',
                        hi: 'बदलें',
                      })}
                    </button>
                  </div>

                  {/* Clean Compact Appointment & Total Summary Card (Collapsible Breakdown) */}
                  <div className="rounded-2xl bg-stone-50 dark:bg-[#12141B] border border-stone-200 dark:border-zinc-800 overflow-hidden text-xs">
                    <div className="p-3.5 sm:p-4 flex items-center justify-between gap-3">
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5 text-zinc-900 dark:text-white font-black text-xs sm:text-sm">
                          <button
                            type="button"
                            onClick={() => setIsBarberSwitcherOpen(true)}
                            title={pickLang(lang, {
                              ar: 'تغيير الحلاق السريع',
                              fr: 'Changer de barbier',
                              amz: 'ⵙⵏⴼⵍ ⴰⵎⴽⵕⴰⴹ',
                              en: 'Quick switch barber',
                              es: 'Cambiar barbero',
                              zh: '快速切换理发师',
                              pt: 'Trocar barbeiro rapidamente',
                              de: 'Friseur schnell wechseln',
                              hi: 'नाई जल्दी बदलें',
                            })}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-700 hover:border-amber-500 transition-colors cursor-pointer"
                          >
                            <span
                              className="w-2 h-2 rounded-full flex-shrink-0"
                              style={{ backgroundColor: selectedBarber.themeColor || '#D97706' }}
                            />
                            <span>{barberNameLocalized}</span>
                            <ChevronDown className="w-3 h-3 text-zinc-400 shrink-0" />
                          </button>
                          <span className="text-zinc-300 dark:text-zinc-700">•</span>
                          <bdi dir="ltr" className="inline-block font-mono text-xs text-zinc-600 dark:text-zinc-300">
                            {formatDateDMY(date)} ({displayTimeSlotLabel})
                          </bdi>
                        </div>
                        <div className="flex flex-wrap items-center gap-2 text-[11px] text-zinc-500 dark:text-zinc-400">
                          <span>
                            {pickLang(lang, {
                              ar: 'الأداء في الصالون بعد الخدمة',
                              fr: 'Paiement au salon après service',
                              amz: 'ⴰⴼⵔⴰ ⴳ ⵓⵙⴰⵍⵓⵏ ⴷⴼⴼⵉⵔ ⵜⵡⵓⵔⵉ',
                              en: 'Pay at salon after service',
                              es: 'Pago en el salón tras el servicio',
                              zh: '服务完成后到店付款',
                              pt: 'Pagamento no salão após o serviço',
                              de: 'Bezahlung im Salon nach dem Service',
                              hi: 'सेवा के बाद सैलून में भुगतान',
                            })}
                          </span>
                          <button
                            type="button"
                            onClick={() => setShowStep2PriceBreakdown((p) => !p)}
                            aria-expanded={showStep2PriceBreakdown}
                            className="inline-flex items-center gap-1 font-bold text-amber-700 dark:text-amber-400 hover:underline cursor-pointer"
                          >
                            <span>
                              {showStep2PriceBreakdown
                                ? pickLang(lang, {
                                    ar: 'إخفاء التفاصيل',
                                    fr: 'Masquer détails',
                                    amz: 'ⴼⴼⵔ',
                                    en: 'Hide details',
                                    es: 'Ocultar',
                                    zh: '隐藏明细',
                                    pt: 'Ocultar detalhes',
                                    de: 'Details ausblenden',
                                    hi: 'विवरण छिपाएं',
                                  })
                                : pickLang(lang, {
                                    ar: `تفاصيل الخدمات (${effectiveCartItems.length})`,
                                    fr: `Voir détails (${effectiveCartItems.length})`,
                                    amz: `ⵙⴽⵏ (${effectiveCartItems.length})`,
                                    en: `Show details (${effectiveCartItems.length})`,
                                    es: `Ver detalles (${effectiveCartItems.length})`,
                                    zh: `查看明细 (${effectiveCartItems.length})`,
                                    pt: `Ver detalhes (${effectiveCartItems.length})`,
                                    de: `Details anzeigen (${effectiveCartItems.length})`,
                                    hi: `विवरण देखें (${effectiveCartItems.length})`,
                                  })}
                            </span>
                            <ChevronDown
                              className={`w-3.5 h-3.5 transition-transform duration-200 ${
                                showStep2PriceBreakdown ? 'rotate-180' : ''
                              }`}
                            />
                          </button>
                        </div>
                      </div>

                      <div className="text-end shrink-0">
                        {effectiveTotalSavings > 0 && (
                          <bdi dir="ltr" className="text-[11px] font-mono line-through text-zinc-400 block tabular-nums">
                            {effectiveServicesOriginalSubtotal} MAD
                          </bdi>
                        )}
                        <bdi dir="ltr" className="text-xl sm:text-2xl font-black text-amber-600 dark:text-amber-400 font-mono block tabular-nums">
                          {grandTotal} <span className="text-xs text-amber-600/80">MAD</span>
                        </bdi>
                        <span className="text-[10px] font-semibold text-zinc-500 dark:text-zinc-400 block">
                          {getCurrencyName(lang)}
                        </span>
                      </div>
                    </div>

                    <AnimatePresence initial={false}>
                      {showStep2PriceBreakdown && (
                        <motion.div
                          key="step2-breakdown"
                          initial={{ height: 0, opacity: 0 }}
                          animate={{ height: 'auto', opacity: 1 }}
                          exit={{ height: 0, opacity: 0 }}
                          transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                          className="overflow-hidden border-t border-stone-200 dark:border-zinc-800/80"
                        >
                          <div className="p-3.5 pt-2.5 space-y-1.5">
                            {effectiveCartItems.map((item) => {
                              const isLockedFeeRow =
                                (item.serviceId === 'no-wait-fee' || item.isLockedNoWaitFee) &&
                                Boolean(liveBasePricing.noWaitSummary?.locked);
                              return (
                                <div key={item.serviceId} className="flex items-center justify-between text-zinc-700 dark:text-zinc-300 gap-2">
                                  <span className="truncate flex items-center gap-1">
                                    {isLockedFeeRow && <Lock className="w-3 h-3 text-amber-600 dark:text-amber-400 shrink-0" />}
                                    <span>{item.name}</span>
                                    {isLockedFeeRow && (
                                      <span className="text-[10px] font-bold text-amber-700 dark:text-amber-400">
                                        ({pickLang(lang, {
                                          ar: 'إلزامي',
                                          fr: 'Requis',
                                          amz: 'ⵉⴱⵣⵣⵉⵣ',
                                          en: 'Locked',
                                          es: 'Fijo',
                                          zh: '必选',
                                          pt: 'Obrigatório',
                                          de: 'Erforderlich',
                                          hi: 'अनिवार्य',
                                        })})
                                      </span>
                                    )}
                                  </span>
                                  <bdi
                                    dir={item.finalPrice === 0 ? undefined : 'ltr'}
                                    className={`inline-block font-mono font-semibold tabular-nums shrink-0 ${
                                      item.finalPrice === 0
                                        ? 'text-emerald-700 dark:text-emerald-300 font-bold'
                                        : 'text-zinc-900 dark:text-white'
                                    }`}
                                  >
                                    {item.finalPrice === 0 ? `🎁 ${getGiftLabel(lang)}` : `${item.finalPrice} MAD`}
                                  </bdi>
                                </div>
                              );
                            })}

                            {liveBasePricing.discountsBreakdown.length > 0 ? (
                              liveBasePricing.discountsBreakdown.map((disc, idx) => (
                                <div key={`disc-${idx}`} className="flex items-center justify-between text-emerald-700 dark:text-emerald-400 font-bold">
                                  <span>✓ {disc.title}</span>
                                  <bdi dir="ltr" className="inline-block font-mono tabular-nums">-{disc.savedMAD} MAD</bdi>
                                </div>
                              ))
                            ) : effectiveTotalSavings > 0 ? (
                              <div className="flex items-center justify-between text-amber-700 dark:text-amber-300 font-bold">
                                <span>
                                  {pickLang(lang, {
                                    ar: '🎁 تخفيض تلقائي:',
                                    fr: '🎁 Remise automatique :',
                                    amz: '🎁 ⴰⵙⵙⵏⵇⵙ :',
                                    en: '🎁 Automatic discount:',
                                    es: '🎁 Descuento automático:',
                                    zh: '🎁 自动折扣：',
                                    pt: '🎁 Desconto automático:',
                                    de: '🎁 Automatischer Rabatt:',
                                    hi: '🎁 स्वतः छूट:',
                                  })}
                                </span>
                                <bdi dir="ltr" className="inline-block font-mono tabular-nums">-{effectiveTotalSavings} MAD</bdi>
                              </div>
                            ) : null}

                            {crmCustomDiscount > 0 && (
                              <div className="flex items-center justify-between text-amber-700 dark:text-amber-300 font-bold">
                                <span>
                                  {pickLang(lang, {
                                    ar: '⭐ تخفيض الولاء / VIP:',
                                    fr: '⭐ Remise fidélité VIP :',
                                    amz: '⭐ ⴰⵙⵙⵏⵇⵙ ⵏ ⵜⵏⴼⵍⵓⵙⵜ VIP:',
                                    en: '⭐ Loyalty / VIP Discount:',
                                    es: '⭐ Descuento Fidelidad VIP:',
                                    zh: '⭐ 会员 / VIP 折扣：',
                                    pt: '⭐ Desconto Fidelidade / VIP:',
                                    de: '⭐ Treue- / VIP-Rabatt:',
                                    hi: '⭐ लॉयल्टी / VIP छूट:',
                                  })}
                                </span>
                                <bdi dir="ltr" className="inline-block font-mono tabular-nums">-{crmCustomDiscount} MAD</bdi>
                              </div>
                            )}
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>

                  {/* Dynamic Drink Preference & Custom Booking Fields (When Enabled in Admin Config) */}
                  {(Boolean(drinkFieldCfg?.visible) || visibleCustomFields.length > 0) && (
                    <div className="p-3.5 rounded-2xl border border-stone-200 dark:border-zinc-800 bg-stone-50/70 dark:bg-[#12141B] space-y-3">
                      {drinkFieldCfg?.visible && (
                        <div className="space-y-1.5">
                          <label className="text-[11px] font-semibold text-zinc-700 dark:text-zinc-200 flex items-center gap-1.5">
                            <span>
                              {resolveConfigText(drinkFieldCfg.label, lang, 'المشروب المفضل')}
                              {drinkFieldCfg.required ? ' *' : ''}
                            </span>
                          </label>
                          <select
                            value={drinkPreference}
                            onChange={(e) => setDrinkPreference(e.target.value)}
                            className="w-full min-h-[42px] bg-white dark:bg-zinc-950 border border-stone-200 dark:border-zinc-800 rounded-xl px-3 py-2 text-xs text-zinc-900 dark:text-white focus:outline-none focus:border-amber-500"
                          >
                            <option value="">
                              {resolveConfigText(drinkFieldCfg.placeholder, lang, '—')}
                            </option>
                            {(drinkFieldCfg.choiceOptions || [])
                              .filter((o) => o.visible !== false)
                              .map((opt) => (
                                <option key={opt.id} value={opt.value}>
                                  {resolveConfigText(opt.label, lang, opt.value)}
                                </option>
                              ))}
                          </select>
                          {resolveConfigText(drinkFieldCfg.helper, lang) && (
                            <p className="text-[10px] text-zinc-500 dark:text-zinc-400">
                              {resolveConfigText(drinkFieldCfg.helper, lang)}
                            </p>
                          )}
                        </div>
                      )}

                      {visibleCustomFields.map((cf) => {
                        const labelText = resolveConfigText(cf.label, lang, cf.key);
                        const placeholderText = resolveConfigText(cf.placeholder, lang, '');
                        const helperText = resolveConfigText(cf.helper, lang, '');
                        const currentVal = customFieldValues[cf.key];

                        if (cf.type === 'checkbox') {
                          return (
                            <div key={cf.id} className="space-y-1">
                              <label className="flex items-center gap-2.5 text-xs font-semibold text-zinc-800 dark:text-zinc-200 cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={currentVal === true}
                                  onChange={(e) =>
                                    setCustomFieldValues((prev) => ({
                                      ...prev,
                                      [cf.key]: e.target.checked,
                                    }))
                                  }
                                  className="w-4 h-4 accent-amber-500 rounded cursor-pointer"
                                />
                                <span>
                                  {labelText}
                                  {cf.required ? ' *' : ''}
                                </span>
                              </label>
                              {helperText && (
                                <p className="text-[10px] text-zinc-500 dark:text-zinc-400">{helperText}</p>
                              )}
                            </div>
                          );
                        }

                        if (cf.type === 'select') {
                          const opts = (cf.choiceOptions || []).filter((o) => o.visible !== false);
                          return (
                            <div key={cf.id} className="space-y-1.5">
                              <label className="block text-[11px] font-semibold text-zinc-700 dark:text-zinc-200">
                                {labelText}
                                {cf.required ? ' *' : ''}
                              </label>
                              <select
                                value={String(currentVal || '')}
                                onChange={(e) =>
                                  setCustomFieldValues((prev) => ({
                                    ...prev,
                                    [cf.key]: e.target.value,
                                  }))
                                }
                                className="w-full min-h-[42px] bg-white dark:bg-zinc-950 border border-stone-200 dark:border-zinc-800 rounded-xl px-3 py-2 text-xs text-zinc-900 dark:text-white focus:outline-none focus:border-amber-500"
                              >
                                <option value="">{placeholderText || '—'}</option>
                                {opts.map((opt) => (
                                  <option key={opt.id} value={opt.value}>
                                    {resolveConfigText(opt.label, lang, opt.value)}
                                  </option>
                                ))}
                              </select>
                              {helperText && (
                                <p className="text-[10px] text-zinc-500 dark:text-zinc-400">{helperText}</p>
                              )}
                            </div>
                          );
                        }

                        if (cf.type === 'textarea') {
                          return (
                            <div key={cf.id} className="space-y-1.5">
                              <label className="block text-[11px] font-semibold text-zinc-700 dark:text-zinc-200">
                                {labelText}
                                {cf.required ? ' *' : ''}
                              </label>
                              <textarea
                                rows={2}
                                maxLength={250}
                                value={String(currentVal || '')}
                                onChange={(e) =>
                                  setCustomFieldValues((prev) => ({
                                    ...prev,
                                    [cf.key]: e.target.value,
                                  }))
                                }
                                placeholder={placeholderText}
                                className="w-full min-h-[52px] resize-y bg-white dark:bg-zinc-950 border border-stone-200 dark:border-zinc-800 rounded-xl px-3 py-2 text-xs text-zinc-900 dark:text-white placeholder-zinc-400 focus:outline-none focus:border-amber-500"
                              />
                              {helperText && (
                                <p className="text-[10px] text-zinc-500 dark:text-zinc-400">{helperText}</p>
                              )}
                            </div>
                          );
                        }

                        return (
                          <div key={cf.id} className="space-y-1.5">
                            <label className="block text-[11px] font-semibold text-zinc-700 dark:text-zinc-200">
                              {labelText}
                              {cf.required ? ' *' : ''}
                            </label>
                            <input
                              type={cf.type === 'tel' || cf.type === 'email' ? cf.type : 'text'}
                              dir={cf.type === 'tel' || cf.type === 'email' ? 'ltr' : undefined}
                              value={String(currentVal || '')}
                              onChange={(e) =>
                                setCustomFieldValues((prev) => ({
                                  ...prev,
                                  [cf.key]: e.target.value,
                                }))
                              }
                              placeholder={placeholderText}
                              className="w-full min-h-[42px] bg-white dark:bg-zinc-950 border border-stone-200 dark:border-zinc-800 rounded-xl px-3 py-2 text-xs text-zinc-900 dark:text-white placeholder-zinc-400 focus:outline-none focus:border-amber-500"
                            />
                            {helperText && (
                              <p className="text-[10px] text-zinc-500 dark:text-zinc-400">{helperText}</p>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* Clean Collapsible Optional Extras (Notes, Optional Email & Bank / Payment Methods) */}
                  {(notesFieldCfg?.visible !== false || emailFieldCfg?.visible !== false || visiblePaymentMethods.length > 0) && (
                  <div className="rounded-2xl border border-stone-200 dark:border-zinc-800 bg-stone-50/70 dark:bg-[#12141B] overflow-hidden">
                    <button
                      type="button"
                      onClick={() => setShowStep2Extras((prev) => !prev)}
                      aria-expanded={showStep2Extras}
                      className="w-full min-h-[46px] px-3.5 py-2.5 flex items-center justify-between gap-2 text-start hover:bg-stone-100/70 dark:hover:bg-zinc-900/50 transition-colors cursor-pointer"
                    >
                      <span className="flex items-center gap-2 min-w-0 text-xs font-bold text-zinc-700 dark:text-zinc-200">
                        <Pencil className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 flex-shrink-0" />
                        <span className="truncate">
                          {pickLang(lang, {
                            ar: 'خيارات إضافية (ملاحظة للحلاق، إيميل، تحويل CIH)',
                            fr: 'Options (Notes barbier, Email, Virement CIH)',
                            amz: 'ⵉⴼⵔⴰⵏⵏ ⵉⵎⵔⵏⴰⵏ (ⵜⵉⵏⵏⴰⵢⵉⵏ, ⵉⵎⴰⵢⵍ, CIH)',
                            en: 'Optional extras (Barber notes, Email, CIH Bank)',
                            es: 'Opciones extra (Notas, Email, CIH Bank)',
                            zh: '更多选项（理发师备注、邮箱、CIH 转账）',
                            pt: 'Opções extras (Notas, E-mail, Banco CIH)',
                            de: 'Optionale Extras (Notizen, E-Mail, CIH Bank)',
                            hi: 'अतिरिक्त विकल्प (नाई के लिए नोट्स, ईमेल, CIH बैंक)',
                          })}
                        </span>
                      </span>
                      <span className="flex items-center gap-2 shrink-0">
                        {(Boolean(notes.trim()) || Boolean(clientEmail.trim()) || Boolean(cihReceiptName)) && (
                          <span className="px-2 py-0.5 rounded-md bg-amber-500/15 text-amber-700 dark:text-amber-300 text-[10px] font-black">
                            ✓
                          </span>
                        )}
                        <ChevronDown
                          className={`w-4 h-4 text-zinc-500 transition-transform duration-200 ${
                            showStep2Extras ? 'rotate-180 text-amber-600 dark:text-amber-400' : ''
                          }`}
                        />
                      </span>
                    </button>

                    <AnimatePresence initial={false}>
                      {showStep2Extras && (
                        <motion.div
                          key="step2-extras-drawer"
                          initial={{ height: 0, opacity: 0 }}
                          animate={{ height: 'auto', opacity: 1 }}
                          exit={{ height: 0, opacity: 0 }}
                          transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                          className="overflow-hidden border-t border-stone-200 dark:border-zinc-800"
                        >
                          <div className="p-3.5 space-y-3.5">
                            {/* Client Notes */}
                            {(notesFieldCfg ? notesFieldCfg.visible : true) && (
                            <div className="space-y-1.5">
                              <div className="flex items-center justify-between gap-2">
                                <label
                                  htmlFor="booking-client-notes"
                                  className="text-[11px] font-semibold text-zinc-600 dark:text-zinc-300 flex items-center gap-1.5"
                                >
                                  <Pencil className="w-3 h-3 text-amber-500" />
                                  <span>
                                    {resolveConfigText(
                                      notesFieldCfg?.label,
                                      lang,
                                      pickLang(lang, {
                                        ar: 'ملاحظات للحلاق',
                                        fr: 'Notes pour le barbier',
                                        amz: 'ⵜⵉⵏⵏⴰⵢⵉⵏ',
                                        en: 'Notes for Barber',
                                        es: 'Notas',
                                        zh: '理发师备注',
                                        pt: 'Notas para o barbeiro',
                                        de: 'Notizen für den Barbier',
                                        hi: 'नाई के लिए नोट्स',
                                      })
                                    )}
                                    {notesFieldCfg?.required
                                      ? ' *'
                                      : ` (${pickLang(lang, { ar: 'اختياري', fr: 'Optionnel', amz: 'ⴰⴼⵔⴰⵏ', en: 'Optional', es: 'Opcional', zh: '可选', pt: 'Opcional', de: 'Optional', hi: 'वैकल्पिक' })})`}
                                  </span>
                                </label>
                                <span className="text-[10px] font-mono text-zinc-400 tabular-nums">
                                  {notes.length}/400
                                </span>
                              </div>
                              <textarea
                                id="booking-client-notes"
                                rows={2}
                                maxLength={400}
                                value={notes}
                                onChange={(e) => setNotes(e.target.value)}
                                placeholder={resolveConfigText(
                                  notesFieldCfg?.placeholder,
                                  lang,
                                  pickLang(lang, {
                                    ar: 'مثال: تدرج منخفض، تحديد اللحية بالموس...',
                                    fr: 'Ex: dégradé bas, contours barbe...',
                                    amz: 'ⴰⵔⴰ ⵜⵉⵏⵏⴰⵢⵉⵏ ⵏⵏⴽ...',
                                    en: 'e.g., low fade, sharp beard line...',
                                    es: 'Ej: degradado bajo, perfilado barba...',
                                    zh: '例：低渐变、修剪胡须轮廓...',
                                    pt: 'Ex: degradê baixo, contorno da barba...',
                                    de: 'z. B. Low Fade, scharfe Bartkonturen...',
                                    hi: 'उदा: लो फ़ेड, शार्प बियर्ड लाइन...',
                                  })
                                )}
                                className="w-full min-h-[52px] resize-y bg-white dark:bg-zinc-950 border border-stone-200 dark:border-zinc-800 rounded-xl px-3 py-2 text-xs text-zinc-900 dark:text-white placeholder-zinc-400 focus:outline-none focus:border-amber-500 transition-colors"
                              />
                              {resolveConfigText(notesFieldCfg?.helper, lang) && (
                                <p className="text-[10px] text-zinc-500 dark:text-zinc-400">
                                  {resolveConfigText(notesFieldCfg?.helper, lang)}
                                </p>
                              )}
                            </div>
                            )}

                            {/* Email */}
                            {(emailFieldCfg ? emailFieldCfg.visible : true) && (
                            <div>
                              <label className="block text-[11px] text-zinc-600 dark:text-zinc-300 font-semibold mb-1 flex items-center gap-1">
                                <Mail className="w-3 h-3 text-zinc-400" />
                                <span>
                                  {resolveConfigText(
                                    emailFieldCfg?.label,
                                    lang,
                                    pickLang(lang, {
                                      ar: 'الإيميل',
                                      fr: 'Email',
                                      amz: 'ⵉⵎⴰⵢⵍ',
                                      en: 'Email',
                                      es: 'Correo',
                                      zh: '邮箱',
                                      pt: 'E-mail',
                                      de: 'E-Mail',
                                      hi: 'ईमेल',
                                    })
                                  )}
                                  {emailFieldCfg?.required
                                    ? ' *'
                                    : ` (${pickLang(lang, { ar: 'اختياري', fr: 'Optionnel', amz: 'ⴰⴼⵔⴰⵏ', en: 'Optional', es: 'Opcional', zh: '可选', pt: 'Opcional', de: 'Optional', hi: 'वैकल्पिक' })})`}
                                </span>
                              </label>
                              <input
                                type="email"
                                dir="ltr"
                                value={clientEmail}
                                onChange={(e) => setClientEmail(e.target.value)}
                                placeholder={resolveConfigText(emailFieldCfg?.placeholder, lang, 'nom@exemple.com')}
                                className="w-full min-h-[42px] bg-white dark:bg-zinc-950 border border-stone-200 dark:border-zinc-800 rounded-xl px-3 py-2 text-xs text-zinc-900 dark:text-white placeholder-zinc-400 focus:outline-none focus:border-amber-500"
                              />
                              {resolveConfigText(emailFieldCfg?.helper, lang) && (
                                <p className="mt-1 text-[10px] text-zinc-500 dark:text-zinc-400">
                                  {resolveConfigText(emailFieldCfg?.helper, lang)}
                                </p>
                              )}
                            </div>
                            )}

                            {/* CONFIGURED BANK TRANSFER & PAYMENT METHODS */}
                            {visiblePaymentMethods.map((method) => {
                              const methodName = resolveConfigText(method.name, lang, method.id);
                              const methodBadge = resolveConfigText(method.badge, lang);
                              const methodInstructions = resolveConfigText(method.instructions, lang);

                              if (method.id === 'cih_bank') {
                                return (
                                  <div
                                    key={method.id}
                                    className={`rounded-2xl border bg-white dark:bg-zinc-950 overflow-hidden transition-all ${
                                      wantCihOnlinePayment || cihReceiptName
                                        ? 'border-amber-400/70 dark:border-amber-500/40'
                                        : 'border-stone-200 dark:border-zinc-800'
                                    }`}
                                  >
                                    <button
                                      type="button"
                                      onClick={() => setWantCihOnlinePayment((prev) => !prev)}
                                      className="w-full p-3 flex items-center justify-between gap-3 text-start hover:bg-stone-50 dark:hover:bg-zinc-900/50 transition-colors cursor-pointer"
                                    >
                                      <div className="flex items-center gap-2.5 min-w-0">
                                        <CihBankLogo />
                                        <div className="min-w-0">
                                          <h4 className="text-xs font-black text-zinc-900 dark:text-white flex items-center gap-1.5 flex-wrap">
                                            <span>{methodName}</span>
                                            {methodBadge && (
                                              <span className="text-[10px] font-bold text-amber-700 dark:text-amber-300">
                                                ({methodBadge})
                                              </span>
                                            )}
                                          </h4>
                                        </div>
                                      </div>
                                      <span
                                        className={`px-2.5 py-1 rounded-lg text-[11px] font-black border shrink-0 ${
                                          wantCihOnlinePayment || cihReceiptName
                                            ? 'bg-amber-500 text-black border-amber-400'
                                            : 'bg-stone-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-200 border-stone-200 dark:border-zinc-700'
                                        }`}
                                      >
                                        {wantCihOnlinePayment || cihReceiptName
                                          ? pickLang(lang, { ar: 'مفتوح ✓', fr: 'Ouvert ✓', amz: 'ⵉⵕⵥⵎ ✓', en: 'Open ✓', es: 'Abierto ✓', zh: '已展开 ✓', pt: 'Aberto ✓', de: 'Offen ✓', hi: 'खुला ✓' })
                                          : pickLang(lang, { ar: 'عرض الحساب', fr: 'Afficher', amz: 'ⵙⴽⵏ', en: 'Show', es: 'Ver', zh: '查看账户', pt: 'Mostrar', de: 'Anzeigen', hi: 'दिखाएं' })}
                                      </span>
                                    </button>

                                    <AnimatePresence initial={false}>
                                      {(wantCihOnlinePayment || Boolean(cihReceiptName)) && (
                                        <motion.div
                                          key="cih-expandable-content"
                                          initial={{ height: 0, opacity: 0 }}
                                          animate={{ height: 'auto', opacity: 1 }}
                                          exit={{ height: 0, opacity: 0 }}
                                          transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                                          className="overflow-hidden"
                                        >
                                          <div className="p-3 pt-2.5 border-t border-stone-200 dark:border-zinc-800/80 space-y-2.5">
                                            <CihBankTransferDetails lang={lang} method={method} showInstructions />

                                            <div className="space-y-2">
                                              <div className="flex flex-wrap items-center justify-between gap-2">
                                                <label className="flex-1 min-w-[200px] py-2 px-3 rounded-xl bg-stone-50 dark:bg-zinc-900 hover:bg-stone-100 dark:hover:bg-zinc-800 border border-dashed border-amber-500/60 text-xs font-bold text-amber-700 dark:text-amber-300 flex items-center justify-center gap-2 cursor-pointer transition-colors">
                                                  {cihReceiptName ? (
                                                    <>
                                                      <FileCheck className="w-4 h-4 text-amber-500 flex-shrink-0" />
                                                      <span className="truncate">{cihReceiptName}</span>
                                                    </>
                                                  ) : (
                                                    <>
                                                      <Upload className="w-4 h-4 text-amber-500 flex-shrink-0" />
                                                      <span>
                                                        {pickLang(lang, {
                                                          ar: 'إرفاق إيصال CIH (اختياري)',
                                                          fr: 'Joindre reçu CIH (Optionnel)',
                                                          amz: 'ⵙⵙⴽⵛⵎ ⵜⴰⵏⴼⵓⵍⵜ ⵏ CIH',
                                                          en: 'Attach CIH receipt (Optional)',
                                                          es: 'Adjuntar recibo CIH',
                                                          zh: '上传 CIH 转账凭证（可选）',
                                                          pt: 'Anexar comprovativo CIH (Opcional)',
                                                          de: 'CIH-Beleg anhängen (Optional)',
                                                          hi: 'CIH रसीद संलग्न करें (वैकल्पिक)',
                                                        })}
                                                      </span>
                                                    </>
                                                  )}
                                                  <input
                                                    type="file"
                                                    accept="image/*,.pdf"
                                                    onChange={handleCihReceiptUpload}
                                                    className="hidden"
                                                  />
                                                </label>

                                                {cihReceiptName && (
                                                  <button
                                                    type="button"
                                                    onClick={() => {
                                                      setCihReceiptName('');
                                                      setCihReceiptPreview('');
                                                      setCihReceiptUploadedAt('');
                                                    }}
                                                    className="p-2.5 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 text-rose-500 border border-rose-500/30 cursor-pointer"
                                                    title="Delete receipt"
                                                  >
                                                    <Trash2 className="w-4 h-4" />
                                                  </button>
                                                )}
                                              </div>

                                              <a
                                                href={`https://wa.me/${liveSalonWhatsappDigits}?text=${encodeURIComponent(
                                                  buildWhatsAppInquiryMessage({
                                                    lang,
                                                    requestType: 'cih',
                                                    servicesText: effectiveCartItems.map((item) => item.name).join(' + ') || undefined,
                                                    estimatedPriceMAD: effectiveServicesFinalTotal > 0 ? effectiveServicesFinalTotal : undefined,
                                                    barberName: barberNameLocalized,
                                                    clientName: clientName.trim() || undefined,
                                                    date,
                                                    timeSlot: displayTimeSlotLabel,
                                                  })
                                                )}`}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className="w-full py-2 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs flex items-center justify-center gap-2 transition-all shadow-sm"
                                              >
                                                <MessageCircle className="w-4 h-4 flex-shrink-0" />
                                                <span>
                                                  {pickLang(lang, {
                                                    ar: 'إرسال الإيصال عبر واتساب الصالون',
                                                    fr: 'Envoyer reçu sur WhatsApp',
                                                    amz: 'ⴰⵣⵏ ⵜⴰⵏⴼⵓⵍⵜ ⴳ WhatsApp',
                                                    en: 'Send receipt via WhatsApp',
                                                    es: 'Enviar recibo por WhatsApp',
                                                    zh: '通过 WhatsApp 发送凭证',
                                                    pt: 'Enviar comprovativo via WhatsApp',
                                                    de: 'Beleg per WhatsApp senden',
                                                    hi: 'WhatsApp पर रसीद भेजें',
                                                  })}
                                                </span>
                                              </a>
                                            </div>
                                          </div>
                                        </motion.div>
                                      )}
                                    </AnimatePresence>
                                  </div>
                                );
                              }

                              const isExpandedExtra = expandedPaymentMethodId === method.id;
                              const hasAccountDetails =
                                Boolean(method.accountNumber?.trim()) &&
                                method.id !== 'cash_at_salon';
                              return (
                                <div
                                  key={method.id}
                                  className="rounded-2xl border border-stone-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 overflow-hidden"
                                >
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setExpandedPaymentMethodId((prev) => (prev === method.id ? null : method.id))
                                    }
                                    className="w-full p-3 flex items-center justify-between gap-2 text-start hover:bg-stone-50 dark:hover:bg-zinc-900/50 transition-colors cursor-pointer"
                                  >
                                    <div className="min-w-0">
                                      <h4 className="text-xs font-black text-zinc-900 dark:text-white flex items-center gap-1.5 flex-wrap">
                                        <span>{methodName}</span>
                                        {methodBadge && (
                                          <span className="text-[10px] font-bold text-sky-700 dark:text-sky-300">
                                            ({methodBadge})
                                          </span>
                                        )}
                                      </h4>
                                      {!isExpandedExtra && methodInstructions && (
                                        <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate mt-0.5">
                                          {methodInstructions}
                                        </p>
                                      )}
                                    </div>
                                    <ChevronDown
                                      className={`w-4 h-4 text-zinc-400 shrink-0 transition-transform ${
                                        isExpandedExtra ? 'rotate-180 text-sky-600' : ''
                                      }`}
                                    />
                                  </button>
                                  {isExpandedExtra && (
                                    <div className="p-3 pt-2 border-t border-stone-200 dark:border-zinc-800 space-y-2">
                                      {hasAccountDetails ? (
                                        <CihBankTransferDetails lang={lang} method={method} showInstructions compact />
                                      ) : (
                                        <div className="text-xs text-zinc-700 dark:text-zinc-300 space-y-1">
                                          {method.holderName && <div className="font-bold">{method.holderName}</div>}
                                          {method.accountNumber && (
                                            <div className="font-mono text-[11px] text-zinc-500 dark:text-zinc-400">
                                              {method.accountNumber}
                                            </div>
                                          )}
                                          {methodInstructions && <p className="text-[11px] leading-relaxed">{methodInstructions}</p>}
                                        </div>
                                      )}
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                  )}

                  {hasInvalidStep5Slot && (
                    <div role="alert" className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-500/50 text-amber-900 dark:text-amber-200 text-xs font-bold flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <AlertCircle className="w-4 h-4 flex-shrink-0 text-amber-600 dark:text-amber-400" />
                        <span>
                          {pickLang(lang, {
                            ar: 'الوقت الذي اخترته لم يعد متاحاً حالياً. اختر توقيتاً آخر للمتابعة.',
                            fr: 'Le créneau choisi n’est plus disponible. Veuillez en choisir un autre.',
                            amz: 'ⵜⵉⵣⵉ ⴰⴷ ⵓⵔ ⵜⵇⵇⵉⵎ ⵜⵕⵥⵎ. ⴼⵔⵏ ⵜⵉⵣⵉ ⵢⴰⴹⵏ.',
                            en: 'Your selected time slot is no longer available. Please pick another slot.',
                            es: 'El horario elegido ya no está disponible. Elige otro horario.',
                            zh: '您选择的时段已不可用，请选择其他时间继续。',
                            pt: 'O horário escolhido já não está disponível. Escolha outro horário.',
                            de: 'Ihr gewähltes Zeitfenster ist nicht mehr verfügbar. Bitte wählen Sie ein anderes.',
                            hi: 'आपका चुना हुआ समय अब उपलब्ध नहीं है। कृपया दूसरा समय चुनें।',
                          })}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setStepDirection('prev');
                          setExpandedTimeOption('specific');
                          setCurrentStep(3);
                        }}
                        className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-black font-black text-[11px] shrink-0 cursor-pointer"
                      >
                        {pickLang(lang, {
                          ar: 'تغيير الوقت',
                          fr: 'Changer l’heure',
                          amz: 'ⵙⵏⴼⵍ ⵜⵉⵣⵉ',
                          en: 'Change Time',
                          es: 'Cambiar hora',
                          zh: '更改时间',
                          pt: 'Alterar hora',
                          de: 'Zeit ändern',
                          hi: 'समय बदलें',
                        })}
                      </button>
                    </div>
                  )}

                  {renderBookingCapBanner()}

                  {fieldErrors.submit && (
                    <div role="alert" className="p-3 rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-500/50 text-red-600 dark:text-red-300 text-xs font-bold flex items-center gap-2">
                      <AlertCircle className="w-4 h-4 flex-shrink-0 text-red-500" />
                      <span>{fieldErrors.submit}</span>
                    </div>
                  )}

                  {/* Step 5 Concise WhatsApp Request Card */}
                  {isWhatsappConfirmActive && (
                    <div className="p-3.5 rounded-2xl bg-emerald-50/85 dark:bg-emerald-950/30 border border-emerald-300/80 dark:border-emerald-500/40 flex flex-wrap items-center justify-between gap-2.5">
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="text-xs font-black text-emerald-950 dark:text-emerald-200 flex items-center gap-1.5">
                          <MessageCircle className="w-4 h-4 text-emerald-600 dark:text-emerald-400 flex-shrink-0" />
                          <span>
                            {pickLang(lang, {
                              ar: 'إرسال طلب الحجز عبر واتساب',
                              fr: 'Envoi de la demande via WhatsApp',
                              amz: 'ⴰⵣⵏ ⵏ ⵓⵙⵓⵜⵔ ⴳ WhatsApp',
                              en: 'Send Booking Request via WhatsApp',
                              es: 'Enviar solicitud por WhatsApp',
                              zh: '通过 WhatsApp 发送预约请求',
                              pt: 'Enviar pedido via WhatsApp',
                              de: 'Buchungsanfrage per WhatsApp senden',
                              hi: 'WhatsApp के माध्यम से बुकिंग अनुरोध भेजें',
                            })}
                          </span>
                        </div>
                        <p className="text-[11px] text-emerald-900/90 dark:text-emerald-200/85 leading-snug">
                          {pickLang(lang, {
                            ar: 'اضغط للإرسال برمز التذكرة — يُسجَّل طلبك فوراً بانتظار موافقة الحلاق.',
                            fr: 'Appuyez pour envoyer votre code — demande enregistrée en attente d’approbation du barbier.',
                            amz: 'ⴰⴷⵔ ⵉ ⵡⴰⵣⵏ ⵏ ⵓⴽⵓⴷ — ⵉⵜⵜⵓⵣⵎⵎⴻⵎ ⵓⵙⵓⵜⵔ ⵏⵏⴽ ⵉⵜⵜⵔⴰⵊⵓ ⴰⵙⵏⵜⵎ ⵏ ⵓⵎⴽⵕⴰⴹ.',
                            en: 'Tap below to send your ticket code — request saved pending barber approval.',
                            es: 'Toca abajo para enviar tu código — solicitud guardada pendiente de aprobación del barbero.',
                            zh: '点击发送票号 — 预约已记录，等待理发师确认。',
                            pt: 'Toque abaixo para enviar o código — pedido registado a aguardar aprovação do barbeiro.',
                            de: 'Tippen zum Senden Ihres Ticketcodes — Anfrage gespeichert, wartet auf Bestätigung.',
                            hi: 'अपना टिकट कोड भेजने के लिए टैप करें — अनुरोध सहेजा गया, नाई की स्वीकृति प्रतीक्षित है।',
                          })}
                        </p>
                      </div>
                      <bdi
                        dir="ltr"
                        className="inline-block px-2.5 py-1 rounded-lg bg-white dark:bg-black/60 border border-emerald-300 dark:border-emerald-500/50 font-mono font-black text-xs text-emerald-700 dark:text-emerald-300 tracking-wider shrink-0"
                      >
                        #{verificationCode}
                      </bdi>
                    </div>
                  )}

                  {/* Concise In-Flow Notification Opt-In Prompt for Barber Approval */}
                  {!allowAdminBypass && (() => {
                    const liveNotifEnv = ticketNotifResult?.env || detectNotificationEnvironment();
                    const isGranted =
                      Boolean(ticketNotifResult?.granted) || liveNotifEnv.permission === 'granted';
                    const canPromptHere =
                      liveNotifEnv.supported &&
                      liveNotifEnv.isSecureContext &&
                      liveNotifEnv.permission === 'default';

                    if (isGranted) {
                      return (
                        <div className="px-3 py-2 rounded-xl bg-emerald-50/90 dark:bg-emerald-950/25 border border-emerald-200 dark:border-emerald-500/35 flex items-center gap-2 text-[11px] font-bold text-emerald-800 dark:text-emerald-300">
                          <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                          <span>
                            {pickLang(lang, {
                              ar: 'إشعارات موافقة الحلاق مفعّلة ✓',
                              fr: 'Alertes de validation du barbier activées ✓',
                              amz: 'ⵉⵏⵖⵎⵉⵙⵏ ⵏ ⵓⵙⵏⵜⵎ ⵕⵥⵎⵏ ✓',
                              en: 'Barber approval alerts enabled ✓',
                              es: 'Alertas de aprobación activadas ✓',
                              zh: '理发师确认通知已开启 ✓',
                              pt: 'Alertas de aprovação do barbeiro ativados ✓',
                              de: 'Bestätigungsbenachrichtigungen aktiviert ✓',
                              hi: 'नाई की स्वीकृति अलर्ट सक्षम ✓',
                            })}
                          </span>
                        </div>
                      );
                    }

                    if (canPromptHere) {
                      return (
                        <div className="px-3.5 py-2.5 rounded-2xl bg-amber-50/85 dark:bg-amber-950/25 border border-amber-300/80 dark:border-amber-500/40 flex flex-wrap items-center justify-between gap-2.5">
                          <div className="flex items-center gap-2 min-w-0 flex-1">
                            <BellRing className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                            <div className="min-w-0">
                              <div className="text-xs font-black text-amber-950 dark:text-amber-100 truncate">
                                {pickLang(lang, {
                                  ar: 'تنبيه فوري عند موافقة الحلاق',
                                  fr: 'Alerte lors de l’accord du barbier',
                                  amz: 'ⴰⵏⵖⵎⵉⵙ ⵖⴼ ⵓⵙⵏⵜⵎ ⵏ ⵓⵎⴽⵕⴰⴹ',
                                  en: 'Instant barber approval alert',
                                  es: 'Aviso al aprobar el barbero',
                                  zh: '理发师确认即时提醒',
                                  pt: 'Alerta imediato na aprovação do barbeiro',
                                  de: 'Sofortige Benachrichtigung bei Bestätigung',
                                  hi: 'नाई की स्वीकृति पर तुरंत अलर्ट',
                                })}
                              </div>
                              <div className="text-[11px] text-amber-900/85 dark:text-amber-200/80 truncate">
                                {pickLang(lang, {
                                  ar: 'فعّل الإشعارات لتصلك الموافقة فور قبول طلبك.',
                                  fr: 'Activez les alertes pour recevoir la confirmation en direct.',
                                  amz: 'ⵕⵥⵎ ⵉⵏⵖⵎⵉⵙⵏ ⴰⴼⴰⴷ ⴰⴷ ⵜⴰⵎⵥⴷ ⴰⵙⵏⵜⵎ.',
                                  en: 'Enable alerts to know as soon as your booking is approved.',
                                  es: 'Activa alertas para saber cuando se apruebe tu cita.',
                                  zh: '开启通知，预约获批后立即收到提醒。',
                                  pt: 'Ative os alertas para saber assim que a marcação for aprovada.',
                                  de: 'Benachrichtigungen aktivieren, um sofort informiert zu werden.',
                                  hi: 'बुकिंग स्वीकृत होते ही जानने के लिए अलर्ट सक्षम करें।',
                                })}
                              </div>
                            </div>
                          </div>
                          <button
                            type="button"
                            disabled={stepNotifBusy}
                            onClick={async () => {
                              if (stepNotifBusy) return;
                              setStepNotifBusy(true);
                              hasPromptedNotifRef.current = true;
                              try {
                                const res = await requestResilientClientNotifications({
                                  clientPhone: clientPhone.trim(),
                                  clientName: clientName.trim(),
                                  lang,
                                  allowPrompt: true,
                                });
                                setTicketNotifResult(res);
                                setNotifSubscribedForTicket(res.granted);
                                if (res.granted) {
                                  showToast(
                                    pickLang(lang, {
                                      ar: 'تم تفعيل الإشعارات ✓',
                                      fr: 'Notifications activées ✓',
                                      amz: 'ⵉⵏⵖⵎⵉⵙⵏ ⵕⵥⵎⵏ ✓',
                                      en: 'Notifications enabled ✓',
                                      es: 'Notificaciones activadas ✓',
                                      zh: '通知已开启 ✓',
                                      pt: 'Notificações ativadas ✓',
                                      de: 'Benachrichtigungen aktiviert ✓',
                                      hi: 'सूचनाएं सक्षम ✓',
                                    }),
                                    pickLang(lang, {
                                      ar: 'سيصلك إشعار فوري عند موافقة الحلاق.',
                                      fr: 'Vous serez notifié dès la validation du barbier.',
                                      amz: 'ⴰⴷ ⵜⴰⵎⵥⴷ ⴰⵏⵖⵎⵉⵙ ⵖⴼ ⵓⵙⵏⵜⵎ.',
                                      en: 'You will be notified once the barber approves.',
                                      es: 'Recibirás aviso cuando apruebe el barbero.',
                                      zh: '理发师确认后您将立即收到通知。',
                                      pt: 'Será notificado assim que o barbeiro aprovar.',
                                      de: 'Sie werden benachrichtigt, sobald der Barbier bestätigt.',
                                      hi: 'नाई द्वारा स्वीकृत होते ही आपको सूचित किया जाएगा।',
                                    }),
                                    'success'
                                  );
                                }
                              } finally {
                                setStepNotifBusy(false);
                              }
                            }}
                            className="px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-black font-black text-[11px] inline-flex items-center gap-1.5 shadow-xs transition-colors shrink-0 cursor-pointer disabled:opacity-60"
                          >
                            <BellRing className="w-3.5 h-3.5" />
                            <span>
                              {stepNotifBusy
                                ? '...'
                                : pickLang(lang, {
                                    ar: 'تفعيل الإشعارات',
                                    fr: 'Activer',
                                    amz: 'ⵕⵥⵎ',
                                    en: 'Enable',
                                    es: 'Activar',
                                    zh: '开启通知',
                                    pt: 'Ativar',
                                    de: 'Aktivieren',
                                    hi: 'सक्षम करें',
                                  })}
                            </span>
                          </button>
                        </div>
                      );
                    }

                    return (
                      <div className="px-3 py-2 rounded-xl bg-stone-50 dark:bg-zinc-900/70 border border-stone-200 dark:border-zinc-800 flex items-center gap-2 text-[11px] font-medium text-zinc-600 dark:text-zinc-300">
                        <Clock className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                        <span>
                          {pickLang(lang, {
                            ar: 'المتابعة الحية لحالة تذكرتك متاحة مباشرة بعد الإرسال.',
                            fr: 'Le suivi en direct de votre ticket reste actif après l’envoi.',
                            amz: 'ⴰⴹⴼⴼⵓⵕ ⵓⵙⵔⵉⴷ ⵏ ⵜⴼⵔⴽⵉⵜ ⵉⵅⴷⴷⵎ ⴷⴰ.',
                            en: 'Live status updates remain active directly on your ticket.',
                            es: 'El seguimiento en vivo seguirá activo en tu ticket.',
                            zh: '提交后可直接在您的票据上查看实时状态更新。',
                            pt: 'As atualizações em tempo real continuam ativas no seu bilhete.',
                            de: 'Live-Status-Updates bleiben direkt auf Ihrem Ticket aktiv.',
                            hi: 'भेजने के बाद आपके टिकट पर लाइव स्थिति अपडेट सक्रिय रहते हैं।',
                          })}
                        </span>
                      </div>
                    );
                  })()}

                  {!allowAdminBypass && (
                    <div
                      dir="rtl"
                      lang="ar"
                      className={`p-3 rounded-xl border transition-colors text-xs ${
                        acceptedSalonRules
                          ? 'bg-emerald-50/70 dark:bg-emerald-950/25 border-emerald-300 dark:border-emerald-500/40'
                          : 'bg-amber-50/70 dark:bg-zinc-900 border-amber-300/80 dark:border-[#D4AF37]/45'
                      }`}
                    >
                      <label className="flex items-start gap-2.5 cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={acceptedSalonRules}
                          onChange={(e) => setAcceptedSalonRules(e.target.checked)}
                          className="mt-0.5 w-4 h-4 rounded border-stone-300 text-amber-600 focus:ring-amber-500 shrink-0 cursor-pointer"
                        />
                        <span className="leading-relaxed font-bold text-slate-800 dark:text-zinc-200">
                          أوافق على قوانين وشروط صالون بومليك (الالتزام بالموعد، الهدوء، عدم إدخال الدراجات/التروتيت، واحترام أدوات الحلاقة)
                          {' '}
                          <button
                            type="button"
                            onClick={(e) => {
                              e.preventDefault();
                              e.stopPropagation();
                              setRulesModalOpen(true);
                            }}
                            className="inline font-black text-amber-700 dark:text-[#F5D77A] underline hover:opacity-80 cursor-pointer"
                          >
                            عرض قوانين المحل
                          </button>
                        </span>
                      </label>
                      <SalonRulesCard
                        variant="modal"
                        isOpen={rulesModalOpen}
                        onClose={() => setRulesModalOpen(false)}
                      />
                    </div>
                  )}

                  <div className={stickyNavClass}>
                    <button
                      type="button"
                      data-wizard-native="true"
                      onClick={handlePrevStep}
                      className="col-span-1 min-h-[46px] py-2.5 px-3 rounded-xl bg-stone-100 hover:bg-stone-200 dark:bg-zinc-900 dark:hover:bg-zinc-800 border border-stone-200 dark:border-zinc-800 text-zinc-800 dark:text-zinc-200 font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                    >
                      {isRtl ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
                      <span>
                        {pickLang(lang, {
                          ar: 'السابق',
                          fr: 'Retour',
                          amz: 'ⵖⵔ ⴷⴼⴼⵉⵔ',
                          en: 'Back',
                          es: 'Atrás',
                          zh: '上一步',
                          pt: 'Voltar',
                          de: 'Zurück',
                          hi: 'पीछे',
                        })}
                      </span>
                    </button>

                    {isWhatsappConfirmActive ? (
                      <a
                        href={waConfirmUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={handleExternalWhatsAppConfirmClick}
                        aria-disabled={isConfirmDisabled}
                        className={`col-span-2 min-h-[46px] py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs sm:text-sm flex items-center justify-center gap-2 shadow-md shadow-emerald-600/25 active:scale-[0.99] transition-all cursor-pointer ${
                          isConfirmDisabled
                            ? 'opacity-50 pointer-events-none'
                            : ''
                        }`}
                      >
                        <MessageCircle className="w-4 h-4 sm:w-5 sm:h-5 flex-shrink-0" />
                        <span>
                          {isSubmitting
                            ? pickLang(lang, {
                                ar: 'جاري إرسال الطلب...',
                                fr: 'Envoi en cours...',
                                amz: 'ⴰⵣⵏ...',
                                en: 'Sending request...',
                                es: 'Enviando...',
                                zh: '正在发送请求...',
                                pt: 'A enviar pedido...',
                                de: 'Anfrage wird gesendet...',
                                hi: 'अनुरोध भेजा जा रहा है...',
                              })
                            : isClientBanned
                            ? pickLang(lang, {
                                ar: 'الحجز مقيد لهذا الرقم',
                                fr: 'Numéro restreint',
                                amz: 'ⵓⵟⵟⵓⵏ ⵉⵜⵜⵓⴳⴷⵍ',
                                en: 'Number Restricted',
                                es: 'Número restringido',
                                zh: '此号码已被限制预约',
                                pt: 'Número restrito',
                                de: 'Nummer eingeschränkt',
                                hi: 'यह नंबर प्रतिबंधित है',
                              })
                            : ui.btnWhatsappConfirm}
                        </span>
                      </a>
                    ) : (
                      <button
                        type="button"
                        data-wizard-native="true"
                        onClick={handleConfirmBooking}
                        disabled={isConfirmDisabled}
                        className="col-span-2 min-h-[46px] py-2.5 px-4 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-50 disabled:cursor-not-allowed text-black font-black text-xs sm:text-sm flex items-center justify-center gap-2 shadow-md shadow-amber-500/20 active:scale-[0.99] transition-all cursor-pointer"
                      >
                        <Ticket className="w-4 h-4 sm:w-5 sm:h-5 text-black flex-shrink-0" />
                        <span>
                          {isSubmitting
                            ? pickLang(lang, {
                                ar: 'جاري تسجيل الحجز...',
                                fr: 'Enregistrement...',
                                amz: 'ⴰⵣⵎⵎⴻⵎ...',
                                en: 'Saving booking...',
                                es: 'Guardando...',
                                zh: '正在保存预约...',
                                pt: 'A guardar marcação...',
                                de: 'Buchung wird gespeichert...',
                                hi: 'बुकिंग सहेजी जा रही है...',
                              })
                            : isClientBanned && !allowAdminBypass
                            ? pickLang(lang, {
                                ar: 'الحجز مقيد لهذا الرقم',
                                fr: 'Numéro restreint',
                                amz: 'ⵓⵟⵟⵓⵏ ⵉⵜⵜⵓⴳⴷⵍ',
                                en: 'Number Restricted',
                                es: 'Número restringido',
                                zh: '此号码已被限制预约',
                                pt: 'Número restrito',
                                de: 'Nummer eingeschränkt',
                                hi: 'यह नंबर प्रतिबंधित है',
                              })
                            : ui.btnSubmit}
                        </span>
                      </button>
                    )}
                  </div>
                </motion.div>
              )}

              {/* STEP 5B: Crisp Auto-Confirmed Digital Ticket & 2 Primary Actions */}
              {currentStep === 5 && createdBooking && (
                <motion.div
                  key="step-5-ticket"
                  initial={{ opacity: 0, x: isRtl ? -14 : 14 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: isRtl ? 14 : -14 }}
                  transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                  className="space-y-4 max-w-lg mx-auto"
                >
                  {/* Status-Aware Header Banner (Pending Approval for external clients vs Confirmed for Staff Walk-In) */}
                  {createdBooking.status === 'confirmed' ? (
                    <div className="p-3 rounded-2xl bg-emerald-50 dark:bg-emerald-950/35 border border-emerald-300 dark:border-emerald-500/50 text-center space-y-1">
                      <div className="flex items-center justify-center gap-2 text-emerald-800 dark:text-emerald-300 font-black text-sm">
                        <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 flex-shrink-0" />
                        <span>
                          {pickLang(lang, {
                            ar: '✓ تم تأكيد الحجز وتسجيله',
                            fr: '✓ Réservation confirmée et enregistrée',
                            amz: '✓ ⵉⵜⵜⵓⵙⵏⵜⵎ ⵓⵙⵔⵓⵙ',
                            en: '✓ Booking Confirmed & Saved',
                            es: '✓ Reserva Confirmada',
                            zh: '✓ 预约已确认并保存',
                            pt: '✓ Marcação confirmada e guardada',
                            de: '✓ Buchung bestätigt & gespeichert',
                            hi: '✓ बुकिंग की पुष्टि हो गई और सहेजी गई',
                          })}
                        </span>
                      </div>
                      <p className="text-[11px] text-emerald-900/90 dark:text-emerald-200/90 font-medium">
                        {pickLang(lang, {
                          ar: 'موعدك جاهز — قدّم هذه التذكرة عند وصولك للصالون.',
                          fr: 'Votre rendez-vous est prêt — présentez ce ticket à votre arrivée.',
                          amz: 'ⴰⵙⵔⵓⵙ ⵏⵏⴽ ⵉⵡⵊⴷ — ⵙⵙⴽⵏ ⵜⵉⴽⵉ ⴳ ⵓⵙⴰⵍⵓⵏ.',
                          en: 'Your appointment is ready — show this ticket when you arrive.',
                          es: 'Tu cita está lista — muestra este ticket al llegar.',
                          zh: '您的预约已就绪 — 到店时请出示此票据。',
                          pt: 'A sua marcação está pronta — apresente este bilhete ao chegar.',
                          de: 'Ihr Termin ist bereit — zeigen Sie dieses Ticket bei Ihrer Ankunft.',
                          hi: 'आपका अपॉइंटमेंट तैयार है — सैलून पहुंचने पर यह टिकट दिखाएं।',
                        })}
                      </p>
                    </div>
                  ) : (
                    <div className="p-3 rounded-2xl bg-amber-50 dark:bg-amber-950/35 border border-amber-300 dark:border-amber-500/50 text-center space-y-1">
                      <div className="flex items-center justify-center gap-2 text-amber-900 dark:text-amber-300 font-black text-sm">
                        <Clock className="w-5 h-5 text-amber-600 dark:text-amber-400 flex-shrink-0" />
                        <span>
                          {pickLang(lang, {
                            ar: 'بانتظار موافقة الحلاق',
                            fr: 'En attente de validation du barbier',
                            amz: 'ⵉⵜⵜⵔⴰⵊⵓ ⴰⵙⵏⵜⵎ ⵏ ⵓⵎⴽⵕⴰⴹ',
                            en: 'Pending Barber Approval',
                            es: 'Pendiente de aprobación del barbero',
                            zh: '等待理发师确认',
                            pt: 'A aguardar aprovação do barbeiro',
                            de: 'Wartet auf Bestätigung des Barbiers',
                            hi: 'नाई की स्वीकृति प्रतीक्षित',
                          })}
                        </span>
                      </div>
                      <p className="text-[11px] text-amber-900/90 dark:text-amber-200/90 font-medium">
                        {pickLang(lang, {
                          ar: 'تم إرسال طلبك بنجاح وهو الآن بانتظار موافقة الحلاق — احتفظ بالتذكرة لمتابعة الموافقة.',
                          fr: 'Votre demande est enregistrée et attend l’accord du barbier — suivez son statut via votre ticket.',
                          amz: 'ⵉⵜⵜⵓⵣⵎⵎⴻⵎ ⵓⵙⵓⵜⵔ ⵏⵏⴽ — ⵉⵜⵜⵔⴰⵊⵓ ⴰⵙⵏⵜⵎ ⵏ ⵓⵎⴽⵕⴰⴹ.',
                          en: 'Your request is saved and awaiting barber approval — keep your ticket to track status.',
                          es: 'Tu solicitud está guardada y espera aprobación del barbero — guarda el ticket para seguir el estado.',
                          zh: '您的请求已保存，正在等待理发师确认 — 请保留票据查看状态。',
                          pt: 'O seu pedido foi guardado e aguarda aprovação do barbeiro — guarde o bilhete para acompanhar.',
                          de: 'Ihre Anfrage ist gespeichert und wartet auf Bestätigung — behalten Sie Ihr Ticket zur Verfolgung.',
                          hi: 'आपका अनुरोध सहेजा गया है और नाई की स्वीकृति की प्रतीक्षा है — स्थिति देखने के लिए टिकट रखें।',
                        })}
                      </p>
                    </div>
                  )}

                  {!allowAdminBypass && (
                    <NotificationStatusBanner
                      compact
                      lang={lang}
                      clientPhone={createdBooking.clientPhone}
                      clientName={createdBooking.clientName}
                      notifResult={ticketNotifResult}
                      onResultChange={(res) => {
                        setTicketNotifResult(res);
                        setNotifSubscribedForTicket(res.granted);
                      }}
                    />
                  )}

                  {/* The Digital Ticket Card */}
                  <div
                    ref={ticketCardRef}
                    data-ticket-card="true"
                    className="p-5 rounded-3xl bg-[#12141B] border-2 shadow-2xl space-y-4 text-start relative overflow-hidden"
                    style={{
                      borderColor: activeBarberColor,
                    }}
                  >
                    {/* Barber Pole Top Line */}
                    <div className="h-1.5 -mx-5 -mt-5 mb-3 bg-gradient-to-r from-red-600 via-white to-blue-600" />

                    {/* Official Salon Boumlik Ticket Brand Header */}
                    <div className="flex items-center justify-between gap-2 pb-3 border-b border-zinc-800">
                      <BrandMark variant="compact" forceLightPlate className="flex-shrink-0" />
                      <div className="text-end min-w-0">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-amber-400 block truncate">
                          {pickLang(lang, {
                            ar: 'تذكرة حجز رسمية • تارودانت',
                            fr: 'Ticket Officiel • Taroudant',
                            amz: 'ⴰⵜⵉⴽⵉ ⵓⵏⵚⵉⴱ • ⵜⴰⵔⵓⴷⴰⵏⵜ',
                            en: 'Official Ticket • Taroudant',
                            es: 'Ticket Oficial • Taroudant',
                            zh: '官方预约票 • 塔鲁丹特',
                            pt: 'Bilhete Oficial • Taroudant',
                            de: 'Offizielles Ticket • Taroudant',
                            hi: 'आधिकारिक टिकट • तारूदंत',
                          })}
                        </span>
                        <bdi
                          dir="ltr"
                          className="mt-1 inline-block px-2.5 py-0.5 rounded-lg text-white font-bold text-[11px] font-mono shadow-xs"
                          style={{ backgroundColor: activeBarberColor }}
                        >
                          {createdBooking.ticketNumber.startsWith('#')
                            ? createdBooking.ticketNumber
                            : `#${createdBooking.ticketNumber}`}
                        </bdi>
                      </div>
                    </div>

                    {/* Barber Identity Badge */}
                    <div className="flex items-center justify-between pb-3 border-b border-zinc-800">
                      <div className="flex items-center gap-2">
                        <div
                          className="w-3.5 h-3.5 rounded-full shadow-sm"
                          style={{ backgroundColor: activeBarberColor }}
                        />
                        <div>
                          <span className="text-[10px] text-zinc-400 uppercase tracking-wider block">
                            {pickLang(lang, {
                              ar: 'الحلاق المعين',
                              fr: 'Barbier Assigné',
                              amz: 'ⴰⵎⵥⵥⴰⵡ',
                              en: 'Assigned Barber',
                              es: 'Barbero Asignado',
                              zh: '指定理发师',
                              pt: 'Barbeiro Atribuído',
                              de: 'Zugewiesener Barbier',
                              hi: 'निर्दिष्ट नाई',
                            })}
                          </span>
                          <span className="text-xs font-black text-white">
                            {createdBooking.barberName}
                          </span>
                        </div>
                      </div>

                      <bdi dir="ltr" className="inline-block text-[10px] font-mono font-bold text-zinc-400">
                        {liveSalonDisplayPhone}
                      </bdi>
                    </div>

                    {/* QR Code & Main Ticket Info */}
                    <div className="flex items-center gap-4 bg-zinc-950/80 p-3.5 rounded-2xl border border-zinc-800">
                      {qrCodeDataUrl ? (
                        <div className="p-1.5 bg-white rounded-xl flex-shrink-0 shadow-md">
                          <img
                            src={qrCodeDataUrl}
                            alt="Booking QR Code"
                            className="w-20 h-20 object-contain"
                          />
                        </div>
                      ) : (
                        <div className="w-20 h-20 bg-zinc-800 rounded-xl flex items-center justify-center flex-shrink-0">
                          <QrCode className="w-8 h-8 text-zinc-500 animate-pulse" />
                        </div>
                      )}

                      <div className="min-w-0 flex-1 space-y-1">
                        <span className="text-[10px] text-zinc-400 block uppercase">Salon Boumlik</span>
                        <div className="text-sm font-bold text-white truncate">
                          {createdBooking.clientName}
                        </div>
                        <div className="text-xs text-amber-400 font-semibold">
                          📅 <bdi dir="ltr" className="font-mono tabular-nums">{formatDateDMY(createdBooking.date)}</bdi>
                        </div>
                        <div className="text-xs text-blue-400 font-bold">
                          ⏰{' '}
                          {createdBooking.timeSlot === 'FLEXIBLE' ? (
                            <span>
                              {pickLang(lang, {
                                ar: 'أقرب وقت متاح',
                                fr: 'Premier créneau disponible',
                                amz: 'ⴰⴽⵓⴷ ⵉⵇⵔⴱⵏ',
                                en: 'Earliest Available',
                                es: 'Próxima hora disponible',
                                zh: '最早可用时段',
                                pt: 'Primeiro horário disponível',
                                de: 'Nächstmöglicher Termin',
                                hi: 'सबसे पहला उपलब्ध समय',
                              })}
                            </span>
                          ) : (
                            <bdi dir="ltr" className="font-mono tabular-nums">{formatTimeHM(createdBooking.timeSlot, timeFormatMode)}</bdi>
                          )}
                        </div>
                        {(() => {
                          const serverTsStr = formatServerTimestampCasablanca(
                            createdBooking.firestoreServerCreatedAt
                          );
                          return (
                            <div className="text-[10px] text-zinc-400 flex flex-wrap items-center gap-1">
                              <span>
                                {pickLang(lang, {
                                  ar: '🕒 وقت تسجيل الحجز:',
                                  fr: '🕒 Enregistré le :',
                                  amz: '🕒 ⴰⴽⵓⴷ ⵏ ⵓⵣⵎⵎⴻⵎ:',
                                  en: '🕒 Booked at:',
                                  es: '🕒 Registrado el:',
                                  zh: '🕒 登记时间：',
                                  pt: '🕒 Registado em:',
                                  de: '🕒 Gebucht am:',
                                  hi: '🕒 बुकिंग समय:',
                                })}
                              </span>
                              <bdi dir="ltr" className="font-mono text-zinc-300 font-semibold tabular-nums">
                                {serverTsStr
                                  ? `${serverTsStr}${createdBooking.serverTimestampPending ? ' ⏳' : ''}`
                                  : pickLang(lang, {
                                      ar: 'جاري المزامنة...',
                                      fr: 'Synchronisation...',
                                      amz: 'ⴰⵙⵎⵙⴰⵙⴰ...',
                                      en: 'Syncing...',
                                      es: 'Sincronizando...',
                                      zh: '正在同步...',
                                      pt: 'A sincronizar...',
                                      de: 'Synchronisiere...',
                                      hi: 'सिंक हो रहा है...',
                                    })}
                              </bdi>
                            </div>
                          );
                        })()}
                        <div className="pt-1 flex flex-wrap items-center gap-1.5">
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10px] font-bold ${
                              createdBooking.status === 'confirmed'
                                ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-300'
                                : 'bg-amber-500/20 border-amber-400/50 text-amber-300'
                            }`}
                          >
                            <Clock className="w-3 h-3" />
                            <span>
                              {createdBooking.status === 'confirmed'
                                ? pickLang(lang, {
                                    ar: 'مؤكد ومقبول ✓',
                                    fr: 'Confirmé ✓',
                                    amz: 'ⵉⵜⵜⵓⵙⵏⵜⵎ ✓',
                                    en: 'Confirmed ✓',
                                    es: 'Confirmado ✓',
                                    zh: '已确认 ✓',
                                    pt: 'Confirmado ✓',
                                    de: 'Bestätigt ✓',
                                    hi: 'पुष्ट ✓',
                                  })
                                : pickLang(lang, {
                                    ar: 'بانتظار الحلاق',
                                    fr: 'En attente du barbier',
                                    amz: 'ⵉⵜⵜⵔⴰⵊⵓ ⴰⵎⴽⵕⴰⴹ',
                                    en: 'Pending Barber',
                                    es: 'Pendiente del barbero',
                                    zh: '等待理发师',
                                    pt: 'A aguardar barbeiro',
                                    de: 'Wartet auf Barbier',
                                    hi: 'नाई प्रतीक्षित',
                                  })}
                            </span>
                          </span>
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-500/20 border border-emerald-400/50 text-emerald-300 text-[10px] font-bold">
                            <ScanLine className="w-3 h-3" />
                            <span>QR Check-In</span>
                          </span>
                          {(createdBooking.clientPhone || createdBooking.checkInToken) && (
                            <bdi dir="ltr" className="font-mono text-[10px] text-zinc-400">
                              ID:{' '}
                              {(() => {
                                const digits = String(createdBooking.clientPhone || '').replace(/\D/g, '');
                                if (digits.startsWith('212') && digits.length >= 11) return `0${digits.slice(3)}`;
                                if (digits.length === 9 && /^[567]/.test(digits)) return `0${digits}`;
                                if (digits.length >= 6) return digits;
                                return createdBooking.checkInToken || '';
                              })()}
                            </bdi>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Client Grooming Notes Indicator */}
                    {createdBooking.clientNotes && (
                      <div className="px-3 py-2 rounded-xl bg-amber-500/10 border border-amber-500/30 text-[11px] text-amber-200 space-y-0.5 text-start">
                        <div className="flex items-center gap-1.5 font-bold text-amber-300">
                          <Pencil className="w-3 h-3 text-amber-400 flex-shrink-0" />
                          <span>
                            {pickLang(lang, {
                              ar: 'ملاحظات الزبون:',
                              fr: 'Notes Client :',
                              amz: 'ⵜⵉⵏⵏⴰⵢⵉⵏ ⵏ ⵓⵎⵙⴰⵖ:',
                              en: 'Client Notes:',
                              es: 'Notas del Cliente:',
                              zh: '顾客备注：',
                              pt: 'Notas do Cliente:',
                              de: 'Kundennotizen:',
                              hi: 'ग्राहक नोट्स:',
                            })}
                          </span>
                        </div>
                        <p className="text-zinc-200 leading-relaxed break-words">
                          {createdBooking.clientNotes}
                        </p>
                      </div>
                    )}

                    {/* CIH Receipt Attached Indicator */}
                    {createdBooking.cihReceiptName && (
                      <div className="px-3 py-2 rounded-xl bg-emerald-500/10 border border-emerald-500/30 flex items-center gap-2 text-[11px] text-emerald-300 font-semibold">
                        <FileCheck className="w-3.5 h-3.5 text-emerald-400 flex-shrink-0" />
                        <span className="truncate">
                          {pickLang(lang, {
                            ar: `تم إرفاق إيصال CIH: ${createdBooking.cihReceiptName}`,
                            fr: `Reçu CIH joint : ${createdBooking.cihReceiptName}`,
                            amz: `ⵜⴰⵏⴼⵓⵍⵜ CIH : ${createdBooking.cihReceiptName}`,
                            en: `CIH receipt attached: ${createdBooking.cihReceiptName}`,
                            es: `Recibo CIH adjunto: ${createdBooking.cihReceiptName}`,
                            zh: `已附 CIH 凭证：${createdBooking.cihReceiptName}`,
                            pt: `Comprovativo CIH anexado: ${createdBooking.cihReceiptName}`,
                            de: `CIH-Beleg angehängt: ${createdBooking.cihReceiptName}`,
                            hi: `CIH रसीद संलग्न: ${createdBooking.cihReceiptName}`,
                          })}
                        </span>
                      </div>
                    )}

                    {/* Itemized Services + Total Breakdown */}
                    <div className="p-3 bg-zinc-950/60 rounded-xl border border-zinc-800 space-y-1.5 text-xs">
                      {(createdBooking.cartItemsSummary || []).map((item) => (
                        <div key={item.serviceId} className="flex items-center justify-between text-zinc-300 text-[11px]">
                          <span className="truncate">{item.name}</span>
                          <bdi
                            dir={item.finalPrice === 0 ? undefined : 'ltr'}
                            className={`inline-block font-mono font-semibold tabular-nums ${
                              item.finalPrice === 0 ? 'text-emerald-300 font-bold' : 'text-white'
                            }`}
                          >
                            {item.finalPrice === 0 ? `🎁 ${getGiftLabel(lang)}` : `${item.finalPrice} MAD`}
                          </bdi>
                        </div>
                      ))}

                      {createdTicketHasQueueSkip && (
                        <div className="flex items-center justify-between text-amber-300 text-[11px] font-semibold">
                          <span>
                            ⚡{' '}
                            {pickLang(lang, {
                              ar: 'خدمة تفادي الانتظار',
                              fr: 'Service Coupe-File',
                              amz: 'ⵜⴰⵏⴰⴼⵓⵜ ⵏ ⵓⵣⵔⴰⵢ',
                              en: 'Queue Avoidance',
                              es: 'Sin Espera',
                              zh: '免排队优先服务',
                              pt: 'Serviço Sem Espera',
                              de: 'Warteschlangen-Überspringen',
                              hi: 'कतार प्राथमिकता सेवा',
                            })}
                          </span>
                          <bdi dir="ltr" className="inline-block font-mono tabular-nums">+10 MAD</bdi>
                        </div>
                      )}

                      {(() => {
                        const summaryItems = createdBooking.cartItemsSummary || [];
                        const itemsSum = summaryItems.reduce((acc, item) => acc + (item.finalPrice || 0), 0);
                        const queueFee = createdTicketHasQueueSkip ? 10 : 0;
                        const bundleSavings =
                          summaryItems.length > 0
                            ? Math.max(0, (createdBooking.originalTotalMAD ?? itemsSum) - queueFee - itemsSum)
                            : createdBooking.totalSavingsMAD ?? 0;
                        const impliedLoyaltyDiscount =
                          summaryItems.length > 0 && typeof createdBooking.finalTotalMAD === 'number'
                            ? Math.max(0, itemsSum + queueFee - createdBooking.finalTotalMAD)
                            : 0;

                        return (
                          <>
                            {bundleSavings > 0 && (
                              <div className="flex items-center justify-between text-emerald-400 text-[11px] font-bold">
                                <span>
                                  {pickLang(lang, {
                                    ar: 'تخفيض / وفر الباقة',
                                    fr: 'Remise / Économie pack',
                                    amz: 'ⴰⵙⵙⵏⵇⵙ ⵏ ⵓⵙⵎⵓⵏ',
                                    en: 'Bundle Discount / Savings',
                                    es: 'Descuento de paquete',
                                    zh: '套餐优惠 / 节省',
                                    pt: 'Desconto / Poupança do pack',
                                    de: 'Paket-Rabatt / Ersparnis',
                                    hi: 'पैकेज छूट / बचत',
                                  })}
                                </span>
                                <bdi dir="ltr" className="inline-block font-mono tabular-nums">-{bundleSavings} MAD</bdi>
                              </div>
                            )}
                            {impliedLoyaltyDiscount > 0 && (
                              <div className="flex items-center justify-between text-emerald-400 text-[11px] font-bold">
                                <span>
                                  {pickLang(lang, {
                                    ar: 'تخفيض الولاء / VIP',
                                    fr: 'Remise Fidélité / VIP',
                                    amz: 'ⴰⵙⵙⵏⵇⵙ ⵏ ⵜⵏⴼⵍⵓⵙⵜ',
                                    en: 'Loyalty / VIP Discount',
                                    es: 'Descuento Fidelidad / VIP',
                                    zh: '会员 / VIP 折扣',
                                    pt: 'Desconto Fidelidade / VIP',
                                    de: 'Treue- / VIP-Rabatt',
                                    hi: 'लॉयल्टी / VIP छूट',
                                  })}
                                </span>
                                <bdi dir="ltr" className="inline-block font-mono tabular-nums">-{impliedLoyaltyDiscount} MAD</bdi>
                              </div>
                            )}
                          </>
                        );
                      })()}

                      <div className="pt-1.5 border-t border-zinc-800 flex items-center justify-between">
                        <span className="text-zinc-400">
                          {pickLang(lang, {
                            ar: 'المجموع النهائي للطلب:',
                            fr: 'Total de la réservation:',
                            amz: 'ⴰⵖⵔⵓⴷ ⴰⵎⴳⴳⴰⵔⵓ :',
                            en: 'Booking total:',
                            es: 'Total de la reserva:',
                            zh: '预约总计：',
                            pt: 'Total da marcação:',
                            de: 'Buchungssumme:',
                            hi: 'बुकिंग कुल:',
                          })}
                        </span>
                        <bdi dir="ltr" className="inline-block text-base font-black text-amber-400 font-mono tabular-nums">
                          {createdBooking.finalTotalMAD} MAD
                        </bdi>
                      </div>
                    </div>

                    <div
                      dir="rtl"
                      lang="ar"
                      className="px-3 py-2 border-t border-zinc-800 bg-zinc-950/60 text-center text-[10.5px] text-zinc-400"
                    >
                      يُرجى الالتزام بـ{' '}
                      <button
                        type="button"
                        onClick={() => setRulesModalOpen(true)}
                        className="font-bold text-[#F5D77A] underline hover:opacity-85 cursor-pointer"
                      >
                        قوانين المحل
                      </button>
                      {' '}(الالتزام بالموعد، الهدوء، النظافة، وعدم إدخال الدراجات/التروتيت).
                      <SalonRulesCard
                        variant="modal"
                        isOpen={rulesModalOpen}
                        onClose={() => setRulesModalOpen(false)}
                      />
                    </div>
                  </div>

                  {/* 2 Prominent Primary Actions */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={handleDownloadTicketPng}
                      disabled={isDownloading}
                      className="min-h-[48px] py-3 px-4 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-60 text-black font-black text-xs sm:text-sm flex items-center justify-center gap-2 border border-amber-400 shadow-md shadow-amber-500/20 transition-all cursor-pointer active:scale-[0.99]"
                    >
                      <Download className="w-4 h-4 text-black flex-shrink-0" />
                      <span>
                        {isDownloading
                          ? pickLang(lang, {
                              ar: 'جاري تجهيز التذكرة...',
                              fr: 'Génération PNG...',
                              amz: 'ⴰⵀⵢⵢⵓ PNG...',
                              en: 'Generating PNG...',
                              es: 'Generando PNG...',
                              zh: '正在生成 PNG...',
                              pt: 'A gerar PNG...',
                              de: 'PNG wird erstellt...',
                              hi: 'PNG तैयार हो रहा है...',
                            })
                          : pickLang(lang, {
                              ar: 'تحميل التذكرة (PNG)',
                              fr: 'Télécharger (PNG)',
                              amz: 'ⴰⴳⵎ ⵜⵉⴽⵉ (PNG)',
                              en: 'Download Ticket (PNG)',
                              es: 'Descargar Ticket (PNG)',
                              zh: '下载预约票 (PNG)',
                              pt: 'Transferir Bilhete (PNG)',
                              de: 'Ticket herunterladen (PNG)',
                              hi: 'टिकट डाउनलोड करें (PNG)',
                            })}
                      </span>
                    </button>

                    <a
                      href={`https://wa.me/${chosenBarberWa}?text=${encodeURIComponent(
                        buildClientTicketWhatsAppMessage(createdBooking, lang)
                      )}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="min-h-[48px] py-3 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 active:scale-[0.99] text-white font-bold text-xs sm:text-sm flex items-center justify-center gap-2 shadow-md shadow-emerald-600/25 transition-all cursor-pointer"
                    >
                      <MessageCircle className="w-4 h-4 fill-white flex-shrink-0" />
                      <span className="truncate">
                        {pickLang(lang, {
                          ar: `مراسلة الحلاق (${createdBooking.barberName})`,
                          fr: `WhatsApp (${createdBooking.barberName})`,
                          amz: `WhatsApp (${createdBooking.barberName})`,
                          en: `WhatsApp ${createdBooking.barberName}`,
                          es: `WhatsApp ${createdBooking.barberName}`,
                          zh: `WhatsApp ${createdBooking.barberName}`,
                          pt: `WhatsApp ${createdBooking.barberName}`,
                          de: `WhatsApp ${createdBooking.barberName}`,
                          hi: `WhatsApp ${createdBooking.barberName}`,
                        })}
                      </span>
                    </a>
                  </div>

                  {/* Secondary Utilities Tucked Cleanly Under Collapsible "خيارات إضافية" */}
                  <div className="rounded-2xl border border-stone-200 dark:border-zinc-800 bg-stone-50/70 dark:bg-[#12141B] overflow-hidden">
                    <button
                      type="button"
                      onClick={() => setShowStep3Extras((p) => !p)}
                      aria-expanded={showStep3Extras}
                      className="w-full min-h-[44px] px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs font-bold text-zinc-700 dark:text-zinc-200 hover:bg-stone-100/70 dark:hover:bg-zinc-900/50 transition-colors cursor-pointer"
                    >
                      <span>
                        {pickLang(lang, {
                          ar: 'خيارات إضافية (تتبع، نسخ الرقم، اتصال)',
                          fr: 'Options supplémentaires (Suivi, Copier, Appel)',
                          amz: 'ⵉⴼⵔⴰⵏⵏ ⵉⵎⵔⵏⴰⵏ (ⴹⴼⵕ, ⵏⵖⵍ, ⵜⵉⵍⵉⴼⵓⵏ)',
                          en: 'More options (Track, Copy Ticket, Call)',
                          es: 'Más opciones (Seguir, Copiar, Llamar)',
                          zh: '更多选项（追踪、复制票号、拨打电话）',
                          pt: 'Mais opções (Seguir, Copiar, Ligar)',
                          de: 'Weitere Optionen (Verfolgen, Kopieren, Anrufen)',
                          hi: 'अन्य विकल्प (ट्रैक करें, टिकट कॉपी, कॉल)',
                        })}
                      </span>
                      <ChevronDown
                        className={`w-4 h-4 text-zinc-500 transition-transform duration-200 ${
                          showStep3Extras ? 'rotate-180 text-amber-600 dark:text-amber-400' : ''
                        }`}
                      />
                    </button>

                    <AnimatePresence initial={false}>
                      {showStep3Extras && (
                        <motion.div
                          key="step3-extras-drawer"
                          initial={{ height: 0, opacity: 0 }}
                          animate={{ height: 'auto', opacity: 1 }}
                          exit={{ height: 0, opacity: 0 }}
                          transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                          className="overflow-hidden border-t border-stone-200 dark:border-zinc-800"
                        >
                          <div className="p-3 space-y-2">
                            <div className="grid grid-cols-2 gap-2">
                              <button
                                type="button"
                                onClick={() => handleCopyTicket(createdBooking.ticketNumber)}
                                className="min-h-[42px] py-2 px-3 rounded-xl bg-white hover:bg-stone-100 dark:bg-zinc-900 dark:hover:bg-zinc-800 border border-stone-200 dark:border-zinc-700 text-slate-900 dark:text-white font-bold text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                              >
                                <Copy className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                                <span>
                                  {copiedTicket
                                    ? pickLang(lang, {
                                        ar: 'تم النسخ!',
                                        fr: 'Copié !',
                                        amz: 'ⵉⵜⵜⵓⵏⵖⵍ!',
                                        en: 'Copied!',
                                        es: '¡Copiado!',
                                        zh: '已复制！',
                                        pt: 'Copiado!',
                                        de: 'Kopiert!',
                                        hi: 'कॉपी हो गया!',
                                      })
                                    : pickLang(lang, {
                                        ar: 'نسخ رقم التذكرة',
                                        fr: 'Copier le Ticket',
                                        amz: 'ⵏⵖⵍ ⵓⵟⵟⵓⵏ',
                                        en: 'Copy Ticket',
                                        es: 'Copiar Ticket',
                                        zh: '复制票号',
                                        pt: 'Copiar Bilhete',
                                        de: 'Ticket kopieren',
                                        hi: 'टिकट कॉपी करें',
                                      })}
                                </span>
                              </button>

                              {onOpenTrackBooking && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    const tNum = createdBooking.ticketNumber;
                                    setCreatedBooking(null);
                                    setCurrentStep(1);
                                    onOpenTrackBooking(tNum);
                                  }}
                                  className="min-h-[42px] py-2 px-3 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/35 text-amber-800 dark:text-amber-300 font-black text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                                >
                                  <Ticket className="w-3.5 h-3.5" />
                                  <span>
                                    {pickLang(lang, {
                                      ar: 'تتبع تذكرتي',
                                      fr: 'Suivre statut',
                                      amz: 'ⴹⴼⵕ ⵜⵉⴽⵉ',
                                      en: 'Track Ticket',
                                      es: 'Seguir Ticket',
                                      zh: '追踪预约',
                                      pt: 'Seguir Bilhete',
                                      de: 'Ticket verfolgen',
                                      hi: 'टिकट ट्रैक करें',
                                    })}
                                  </span>
                                </button>
                              )}
                            </div>

                            <div className="grid grid-cols-2 gap-2">
                              <a
                                href={`https://wa.me/${liveSalonWhatsappDigits}?text=${encodeURIComponent(
                                  buildClientTicketWhatsAppMessage(createdBooking, lang)
                                )}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="min-h-[42px] py-2 px-3 rounded-xl bg-emerald-50 hover:bg-emerald-100 dark:bg-zinc-900 dark:hover:bg-zinc-800 border border-emerald-300 dark:border-zinc-700 text-emerald-900 dark:text-amber-300 font-bold text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                              >
                                <MessageCircle className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                                <span>
                                  {pickLang(lang, {
                                    ar: 'واتساب حسن',
                                    fr: 'WhatsApp Hassan',
                                    amz: 'WhatsApp ⵃⴰⵙⴰⵏ',
                                    en: 'WhatsApp Hassan',
                                    es: 'WhatsApp Hassan',
                                    zh: 'WhatsApp Hassan',
                                    pt: 'WhatsApp Hassan',
                                    de: 'WhatsApp Hassan',
                                    hi: 'WhatsApp हसन',
                                  })}
                                </span>
                              </a>

                              <a
                                href={normalizeSalonTelHref(salonSettings.salonPhone)}
                                className="min-h-[42px] py-2 px-3 rounded-xl bg-white hover:bg-stone-100 dark:bg-zinc-900 dark:hover:bg-zinc-800 border border-stone-200 dark:border-zinc-700 text-slate-900 dark:text-white font-bold text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                              >
                                <PhoneCall className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                                <bdi dir="ltr">{liveSalonDisplayPhone}</bdi>
                              </a>
                            </div>
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>

                  {/* Quiet Footer Row: Book Another / Close */}
                  <div className={`grid gap-2 ${onRequestClose ? 'grid-cols-2' : 'grid-cols-1'}`}>
                    <button
                      type="button"
                      onClick={handleStartNewBooking}
                      className="w-full min-h-[44px] py-2.5 px-4 rounded-xl bg-stone-100 hover:bg-stone-200 dark:bg-zinc-900 dark:hover:bg-zinc-800 border border-stone-200 dark:border-zinc-700 text-slate-900 dark:text-white font-bold text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>
                        {pickLang(lang, {
                          ar: 'حجز موعد آخر',
                          fr: 'Nouveau rendez-vous',
                          amz: 'ⴰⵙⵔⵓⵙ ⵢⴰⴹⵏ',
                          en: 'Book Another',
                          es: 'Reservar Otra Cita',
                          zh: '再次预约',
                          pt: 'Marcar Outro',
                          de: 'Weiteren Termin buchen',
                          hi: 'एक और बुकिंग करें',
                        })}
                      </span>
                    </button>

                    {onRequestClose && (
                      <button
                        type="button"
                        onClick={() => {
                          setCreatedBooking(null);
                          setShowNotifConsentModal(false);
                          setCurrentStep(1);
                          onRequestClose();
                        }}
                        className="w-full min-h-[44px] py-2.5 px-4 rounded-xl bg-stone-100 hover:bg-stone-200 dark:bg-zinc-900 dark:hover:bg-zinc-800 border border-stone-200 dark:border-zinc-700 text-stone-600 dark:text-zinc-300 font-bold text-xs transition-colors cursor-pointer"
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
                    )}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </MotionConfig>

        </div>

        {/* Clean Unobtrusive Utility Link below Booking Wizard */}
        {onOpenTrackBooking && !(currentStep === 5 && createdBooking) && (
          <div className="mt-3 flex justify-center">
            <button
              type="button"
              onClick={() => onOpenTrackBooking('')}
              className="min-h-[44px] px-4 py-2 rounded-xl text-xs font-bold text-zinc-600 dark:text-zinc-400 hover:text-amber-700 dark:hover:text-amber-300 hover:bg-stone-100/80 dark:hover:bg-zinc-900/60 inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <Ticket className="w-4 h-4 text-amber-600 dark:text-amber-400 flex-shrink-0" />
              <span>
                {pickLang(lang, {
                  ar: 'تتبع الموعد · عرض التذكرة و QR ونقاط الولاء',
                  fr: 'Suivre mon rendez-vous · Ticket, QR & Fidélité',
                  amz: 'ⴹⴼⵕ ⴰⵙⵔⵓⵙ · ⵜⵉⴽⵉ, QR ⴷ ⵜⵏⵇⵇⵉⴹⵉⵏ',
                  en: 'Track Appointment · View Ticket, QR & Loyalty',
                  es: 'Seguir mi Cita · Ticket, QR y Puntos',
                  zh: '追踪预约 · 查看票据、二维码和积分',
                  pt: 'Seguir Marcação · Ver Bilhete, QR e Fidelidade',
                  de: 'Termin verfolgen · Ticket, QR & Treuepunkte',
                  hi: 'बुकिंग ट्रैक करें · टिकट, QR और लॉयल्टी देखें',
                })}
              </span>
              {isRtl ? (
                <ChevronLeft className="w-3.5 h-3.5 opacity-70" />
              ) : (
                <ChevronRight className="w-3.5 h-3.5 opacity-70" />
              )}
            </button>
          </div>
        )}

      </div>

      {createdBooking && !allowAdminBypass && (
        <NotificationConsentModal
          isOpen={showNotifConsentModal}
          ticketNumber={createdBooking.ticketNumber}
          clientName={createdBooking.clientName}
          clientPhone={createdBooking.clientPhone}
          lang={lang}
          onClose={() => setShowNotifConsentModal(false)}
          onSubscribed={(granted) => {
            setNotifSubscribedForTicket(granted);
            const envNow = detectNotificationEnvironment();
            setTicketNotifResult({
              granted,
              subscribed: granted,
              permission: envNow.permission,
              reason: envNow.reason,
              env: envNow,
            });
          }}
        />
      )}

      <ReturningClientLookupModal
        isOpen={isReturningLookupOpen}
        lang={lang}
        liveBookings={liveBookings}
        crmClientsMap={crmClientsMap}
        onClose={() => setIsReturningLookupOpen(false)}
        onRecognized={handleClientRecognized}
        onSwitchToFirstTime={handleSelectFirstTime}
      />

      {isBarberSwitcherOpen && (
        <ModalPortal>
          <div
            dir={isRtl ? 'rtl' : 'ltr'}
            className="fixed inset-0 z-[105] flex items-center justify-center p-4 sb-modal-backdrop"
            onClick={() => setIsBarberSwitcherOpen(false)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="bg-white dark:bg-[#11141D] border border-stone-200 dark:border-zinc-800 rounded-2xl max-w-sm w-full p-4 shadow-2xl space-y-3"
            >
              <div className="flex items-center justify-between border-b border-stone-200 dark:border-zinc-800 pb-2.5">
                <div className="text-sm font-black text-zinc-900 dark:text-white flex items-center gap-2">
                  <Scissors className="w-4 h-4 text-amber-500" />
                  <span>
                    {pickLang(lang, {
                      ar: 'اختر الحلاق السريع',
                      fr: 'Changer de barbier',
                      amz: 'ⵙⵏⴼⵍ ⴰⵎⴽⵕⴰⴹ',
                      en: 'Quick Switch Barber',
                      es: 'Cambiar de barbero',
                      zh: '快速切换理发师',
                      pt: 'Trocar de barbeiro',
                      de: 'Barbier schnell wechseln',
                      hi: 'तुरंत नाई बदलें',
                    })}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setIsBarberSwitcherOpen(false)}
                  aria-label="Close barber switcher"
                  className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-900 dark:hover:text-white hover:bg-stone-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="space-y-2">
                {mergedTeam.map((barber) => {
                  const isCurrent = barber.id === selectedBarber.id;
                  const bName = barber.name[lang] || barber.name.fr;
                  const bAvail = allBarbersAvailability[barber.id];
                  const openSlotsCount = bAvail?.availableSlots?.length ?? 0;
                  const bRole = barber.isOwner
                    ? pickLang(lang, {
                        ar: 'المالك وخبير الحلاقة',
                        fr: 'Fondateur & Maître Barbier',
                        amz: 'ⴰⵎⵙⴱⴷⴰⴷ',
                        en: 'Founder & Master Barber',
                        es: 'Fundador y Maestro',
                        zh: '创始人兼首席理发师',
                        pt: 'Fundador e Mestre Barbeiro',
                        de: 'Gründer & Meisterbarbier',
                        hi: 'संस्थापक और मास्टर नाई',
                      })
                    : pickLang(lang, {
                        ar: 'حلاق محترف',
                        fr: 'Barbier Pro',
                        amz: 'ⴰⵎⴽⵕⴰⴹ',
                        en: 'Pro Barber',
                        es: 'Barbero Pro',
                        zh: '专业理发师',
                        pt: 'Barbeiro Pro',
                        de: 'Profi-Barbier',
                        hi: 'प्रो नाई',
                      });

                  return (
                    <button
                      key={barber.id}
                      type="button"
                      onClick={() => handleQuickSwitchBarber(barber.id)}
                      className={`w-full p-2.5 rounded-xl border flex items-center justify-between gap-2.5 text-start transition-colors cursor-pointer ${
                        isCurrent
                          ? 'bg-amber-50 dark:bg-amber-500/12 border-amber-500 shadow-xs'
                          : 'bg-stone-50 dark:bg-zinc-900/80 border-stone-200 dark:border-zinc-800 hover:border-amber-500/60'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <img
                          src={barber.avatar}
                          alt={bName}
                          className="w-9 h-9 rounded-full object-cover border border-stone-300 dark:border-zinc-700 shrink-0"
                        />
                        <div className="min-w-0">
                          <div className="text-xs sm:text-sm font-black text-zinc-900 dark:text-white truncate flex items-center gap-1.5">
                            <span
                              className="w-2 h-2 rounded-full shrink-0"
                              style={{ backgroundColor: barber.themeColor || '#D97706' }}
                            />
                            <span className="truncate">{bName}</span>
                          </div>
                          <div className="text-[10px] text-zinc-500 dark:text-zinc-400 truncate">
                            {bRole} ·{' '}
                            {openSlotsCount > 0
                              ? pickLang(lang, {
                                  ar: `${openSlotsCount} موعد متاح (${date.slice(5)})`,
                                  fr: `${openSlotsCount} créneaux (${date.slice(5)})`,
                                  amz: `${openSlotsCount} (${date.slice(5)})`,
                                  en: `${openSlotsCount} open (${date.slice(5)})`,
                                  es: `${openSlotsCount} disp. (${date.slice(5)})`,
                                  zh: `${openSlotsCount} 个空位 (${date.slice(5)})`,
                                  pt: `${openSlotsCount} livres (${date.slice(5)})`,
                                  de: `${openSlotsCount} frei (${date.slice(5)})`,
                                  hi: `${openSlotsCount} खाली (${date.slice(5)})`,
                                })
                              : pickLang(lang, {
                                  ar: `أقرب يوم مفتوح`,
                                  fr: `Prochain jour libre`,
                                  amz: `ⴰⵙⵙ ⵉⵇⵔⴱⵏ`,
                                  en: `Next open day`,
                                  es: `Próximo día libre`,
                                  zh: `最近可预约日`,
                                  pt: `Próximo dia livre`,
                                  de: `Nächster freier Tag`,
                                  hi: `अगला उपलब्ध दिन`,
                                })}
                          </div>
                        </div>
                      </div>
                      {isCurrent && (
                        <span className="w-5 h-5 rounded-full bg-amber-500 text-black flex items-center justify-center shrink-0">
                          <Check className="w-3.5 h-3.5 stroke-[3]" />
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </ModalPortal>
      )}

    </section>
  );
};
