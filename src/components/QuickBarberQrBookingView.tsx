import React, { useEffect, useMemo, useRef, useState } from 'react';
import confetti from 'canvas-confetti';
import QRCode from 'qrcode';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Ban,
  Calendar,
  CalendarClock,
  Check,
  CheckCircle2,
  ChevronDown,
  Clock,
  Coffee,
  Copy,
  Download,
  ListPlus,
  Lock,
  MessageCircle,
  Pencil,
  QrCode,
  Scissors,
  Star,
  Ticket,
  Upload,
  User,
  UserCheck,
  Users,
  Zap,
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import {
  AppointmentBooking,
  CaisseBarberId,
  HairColorConfig,
  PricingEngineResult,
  SelectedCartItem,
} from '../types';
import {
  MAX_ACTIVE_BOOKINGS_PER_CLIENT,
  evaluateClientBookingRateLimit,
  evaluateClientWaitlistRateLimit,
  getCachedClientIpHash,
  getClientActiveUpcomingBookings,
  getOrCreateDeviceFingerprint,
  isValidClientBookingPhone,
  prefetchClientIpHash,
  recordClientBookingAttempt,
  recordClientWaitlistAttempt,
} from '../utils/antiSpam';
import type { AssistantBookingState } from '../utils/assistantLocalGuide';
import { getBarberIdentityTokens } from '../utils/barberIdentity';
import {
  getBarberSelectableServices,
  getMergedBarbers,
  useBarberProfiles,
} from '../utils/barberProfileStore';
import {
  DEFAULT_ROSTER_ACCOUNTS,
  findActiveRosterBarberById,
  useBarberRoster,
  useBarberRosterHydrated,
} from '../utils/barberRosterStore';
import {
  evaluateBarberDayAvailability,
  getInitialBookingDate,
  getLocalTodayString,
  isDateWithinBookingHorizon,
  resolveEffectiveBookingHorizonDays,
  useBarberSchedules,
} from '../utils/barberScheduleStore';
import {
  createNewBooking,
  fetchAllBookingsOnce,
  getAllBookings,
  normalizeMoroccanPhoneDigits,
  subscribeToBookings,
} from '../utils/bookingStore';
import { processCihReceiptFile } from '../utils/cihReceipt';
import { buildBookingCheckInQrPayload } from '../utils/clientQr';
import {
  deliverBookingStatusAlertOnce,
  getRememberedClientName,
  getRememberedVerifiedPairs,
  hasVerifiedDevicePairForPhone,
  rememberClientName,
  rememberTrackedTicket,
} from '../utils/clientReminderWatcher';
import {
  computeOutstandingCreditsForPhone,
  useManualClientCredits,
} from '../utils/creditRegistryStore';
import {
  findCrmProfileByPhone,
  upsertEarlyClientDirectoryEntry,
  useCrmClients,
  consumeClientDiscountOnBooking,
} from '../utils/crmStore';
import { useCaisseEntries } from '../utils/caisseStore';
import { formatDurationMinutes, getCurrencyBadgeLabel, pickLang } from '../utils/i18n';
import { showToast } from '../utils/notifications';
import {
  BASE_SERVICES,
  calculateCartPricing,
  getGiftLabel,
} from '../utils/pricingEngine';
import { computeBarberReviewStats, useFirestoreReviews } from '../utils/reviewsStore';
import { safeCopyToClipboard } from '../utils/safeBrowser';
import {
  formatSalonDisplayPhone,
  normalizeSalonTelHref,
  normalizeSalonWhatsappDigits,
  useSalonProfileSettings,
} from '../utils/salonSettingsStore';
import {
  getEffectiveBundlesForBarber,
  getEffectiveHiddenServiceIds,
  getEffectiveStandaloneNoWaitRules,
  getVisibleBaseServices,
  resolveEffectiveServicePrices,
  useShopPricingConfig,
} from '../utils/shopPricingStore';
import { downloadTicketAsPng } from '../utils/ticketCanvas';
import { formatServerTimestampCasablanca } from '../utils/trustedTime';
import { formatDateDMY, formatTimeHM, useTimeFormatMode } from '../utils/dateFormat';
import { addToWaitlist, getAllWaitlistEntries } from '../utils/waitlistStore';
import {
  detectNotificationEnvironment,
  requestResilientClientNotifications,
  ResilientNotificationResult,
} from '../utils/webPushClient';
import {
  buildClientTicketWhatsAppMessage,
  generateBookingVerificationCode,
} from '../utils/whatsappAutomation';
import { BrandMark } from './BrandMark';
import { CihBankLogo } from './CihBankLogo';
import { CihBankTransferDetails } from './CihBankTransferDetails';
import { NotificationConsentModal } from './NotificationConsentModal';
import { NotificationStatusBanner } from './NotificationStatusBanner';
import { RecognizedClientData, ReturningClientLookupModal } from './ReturningClientLookupModal';

interface QuickBarberQrBookingViewProps {
  qrBarberId: string;
  pricingResult: PricingEngineResult;
  colorConfig?: HairColorConfig;
  onChangeColorConfig?: (cfg: HairColorConfig) => void;
  proteinPrice?: number;
  selectedServiceIds: string[];
  onToggleServiceId: (serviceId: string) => void;
  onSetServiceIds?: (serviceIds: string[]) => void;
  proteinGiftServiceId?: string;
  noWaitRequested?: boolean;
  onToggleNoWaitRequested?: () => void;
  onSelectQrBarber: (barberId: string) => void;
  onExitToFullBooking: (preferredBarberId?: string) => void;
  onOpenTrackBooking: (ticket: string) => void;
  onBookingConfirmed?: (booking: AppointmentBooking) => void;
  onClientIdentified?: (phone: string) => void;
  onBookingStateChange?: (state: AssistantBookingState) => void;
}

export const QuickBarberQrBookingView: React.FC<QuickBarberQrBookingViewProps> = ({
  qrBarberId,
  colorConfig = { tone: 'grey_white', coverage: 'full' },
  proteinPrice = 200,
  selectedServiceIds,
  onToggleServiceId,
  onSetServiceIds,
  proteinGiftServiceId = 'haircut',
  noWaitRequested = true,
  onToggleNoWaitRequested,
  onSelectQrBarber,
  onExitToFullBooking,
  onOpenTrackBooking,
  onBookingConfirmed,
  onClientIdentified,
  onBookingStateChange,
}) => {
  const { lang, isRtl } = useLanguage();
  const [timeFormatMode] = useTimeFormatMode();
  const salonSettings = useSalonProfileSettings();
  const liveSalonDisplayPhone = formatSalonDisplayPhone(salonSettings.salonPhone);
  const liveSalonWhatsappDigits = normalizeSalonWhatsappDigits(salonSettings.salonWhatsapp);

  const barberRoster = useBarberRoster();
  const rosterHydrated = useBarberRosterHydrated();
  const [hydrationGraceExpired, setHydrationGraceExpired] = useState(false);

  useEffect(() => {
    if (rosterHydrated) {
      setHydrationGraceExpired(true);
      return;
    }
    const timer = window.setTimeout(() => setHydrationGraceExpired(true), 3200);
    return () => window.clearTimeout(timer);
  }, [rosterHydrated]);

  const barberProfiles = useBarberProfiles();
  const barberSchedules = useBarberSchedules();
  const shopPricingConfig = useShopPricingConfig();
  const caisseEntries = useCaisseEntries();
  const manualCredits = useManualClientCredits();
  const crmClientsMap = useCrmClients();
  const { reviews: firestoreReviews } = useFirestoreReviews();

  const [liveBookings, setLiveBookings] = useState<AppointmentBooking[]>(() => getAllBookings());
  useEffect(() => subscribeToBookings((items) => setLiveBookings(items)), []);

  const mergedTeam = useMemo(
    () => getMergedBarbers(barberProfiles, barberRoster),
    [barberProfiles, barberRoster]
  );

  // Check active status dynamically against Firestore roster
  const activeRosterMatch = useMemo(
    () => findActiveRosterBarberById(qrBarberId, barberRoster),
    [qrBarberId, barberRoster]
  );

  const isKnownDefaultActive = useMemo(
    () =>
      DEFAULT_ROSTER_ACCOUNTS.some(
        (m) =>
          m.status !== 'archived' &&
          m.role !== 'caisse' &&
          m.id.toLowerCase() === qrBarberId.trim().toLowerCase()
      ),
    [qrBarberId]
  );

  const isCheckingDynamicBarber =
    !rosterHydrated && !hydrationGraceExpired && !isKnownDefaultActive;

  const targetBarber = useMemo(() => {
    if (!activeRosterMatch) return null;
    return mergedTeam.find((b) => b.id === activeRosterMatch.id) || null;
  }, [activeRosterMatch, mergedTeam]);

  // Form & UX Disclosure States
  const initialRememberedPhoneRef = useRef<string>(
    (() => {
      const pairs = getRememberedVerifiedPairs();
      return pairs.length > 0 ? pairs[pairs.length - 1].phone : '';
    })()
  );

  const [clientName, setClientName] = useState(() => getRememberedClientName());
  const [clientPhone, setClientPhone] = useState(() => initialRememberedPhoneRef.current);
  const [notes, setNotes] = useState('');
  const [date, setDate] = useState(() => getLocalTodayString());
  const [timeSlot, setTimeSlot] = useState('');
  const [hasPickedSlotManually, setHasPickedSlotManually] = useState(false);
  const [inspectedBusySlot, setInspectedBusySlot] = useState<{
    date: string;
    time: string;
    reason?: string;
  } | null>(null);
  const [switchFeedbackMsg, setSwitchFeedbackMsg] = useState('');
  const preservedSlotOnSwitchRef = useRef<{ date: string; timeSlot: string } | null>(null);

  // Progressive disclosure ("hide until tapped") panels
  const [isSlotsGridOpen, setIsSlotsGridOpen] = useState(true);
  const [isServicesExpanded, setIsServicesExpanded] = useState(false);
  const [isExtrasExpanded, setIsExtrasExpanded] = useState(false);
  const [customSelectedByBarber, setCustomSelectedByBarber] = useState<Record<string, string[]>>({});
  const [wantCihOnlinePayment, setWantCihOnlinePayment] = useState(false);
  const [cihReceiptName, setCihReceiptName] = useState('');
  const [cihReceiptPreview, setCihReceiptPreview] = useState('');
  const [cihReceiptUploadedAt, setCihReceiptUploadedAt] = useState('');

  // Recognition & Security State
  const [deviceFingerprint] = useState<string>(() => getOrCreateDeviceFingerprint());
  const [clientIpHash, setClientIpHash] = useState<string | undefined>(() => getCachedClientIpHash());
  const [isReturningLookupOpen, setIsReturningLookupOpen] = useState(false);
  const [verificationCode] = useState<string>(() =>
    generateBookingVerificationCode()
  );
  const verifiedReturningPhoneRef = useRef(
    normalizeMoroccanPhoneDigits(initialRememberedPhoneRef.current)
  );
  const hasManuallyEditedNameRef = useRef(false);
  const lastAutoRecognizedPhoneRef = useRef('');
  const lastEarlySavedKeyRef = useRef('');
  const submittedWaitlistKeysRef = useRef<Set<string>>(new Set());

  // Submission & Ticket State
  const [fieldErrors, setFieldErrors] = useState<{
    clientName?: string;
    clientPhone?: string;
    timeSlot?: string;
    services?: string;
    submit?: string;
  }>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [createdBooking, setCreatedBooking] = useState<AppointmentBooking | null>(null);
  const [qrCodeDataUrl, setQrCodeDataUrl] = useState('');
  const [isDownloading, setIsDownloading] = useState(false);
  const [copiedTicket, setCopiedTicket] = useState(false);
  const [showNotifConsentModal, setShowNotifConsentModal] = useState(false);
  const [ticketNotifResult, setTicketNotifResult] = useState<ResilientNotificationResult | null>(
    null
  );
  const hasPromptedNotifRef = useRef(false);
  const [waitlistSubmitting, setWaitlistSubmitting] = useState(false);
  const [waitlistSuccess, setWaitlistSuccess] = useState(false);
  const [showTicketExtras, setShowTicketExtras] = useState(false);

  const nameInputRef = useRef<HTMLInputElement>(null);
  const phoneInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let active = true;
    void prefetchClientIpHash().then((hash) => {
      if (active && hash) setClientIpHash(hash);
    });
    return () => {
      active = false;
    };
  }, []);

  // Ensure sensible default service (classic haircut) is selected if client had empty cart
  useEffect(() => {
    if (!targetBarber) return;
    const profile = barberProfiles[targetBarber.id as CaisseBarberId];
    const hidden = getEffectiveHiddenServiceIds(shopPricingConfig, profile);
    const hasVisibleBase = selectedServiceIds.some((id) => !hidden.includes(id));
    const hasExtra = (customSelectedByBarber[targetBarber.id] || []).length > 0;
    if (!hasVisibleBase && !hasExtra) {
      const firstVisible = getVisibleBaseServices(shopPricingConfig, profile)[0];
      if (firstVisible) {
        if (onSetServiceIds) {
          onSetServiceIds([firstVisible.id]);
        } else {
          onToggleServiceId(firstVisible.id);
        }
      }
    }
  }, [
    targetBarber,
    barberProfiles,
    shopPricingConfig,
    selectedServiceIds,
    customSelectedByBarber,
    onSetServiceIds,
    onToggleServiceId,
  ]);

  const effectiveBarberId = (targetBarber?.id || qrBarberId) as CaisseBarberId;
  const selectedBarberProfile = barberProfiles[effectiveBarberId];

  const effectiveHiddenServiceIds = useMemo(
    () => getEffectiveHiddenServiceIds(shopPricingConfig, selectedBarberProfile),
    [shopPricingConfig, selectedBarberProfile]
  );
  const effectiveBundles = useMemo(
    () => getEffectiveBundlesForBarber(shopPricingConfig, selectedBarberProfile),
    [shopPricingConfig, selectedBarberProfile]
  );
  const effectiveStandaloneNoWaitRules = useMemo(
    () => getEffectiveStandaloneNoWaitRules(shopPricingConfig),
    [shopPricingConfig]
  );
  const resolvedEffectivePricing = useMemo(
    () =>
      resolveEffectiveServicePrices({
        dateStr: date,
        shopConfig: shopPricingConfig,
        barberProfile: selectedBarberProfile,
      }),
    [date, shopPricingConfig, selectedBarberProfile]
  );

  const liveBasePricing = useMemo(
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
        noWaitRequested,
        proteinGiftServiceId,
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
      noWaitRequested,
      proteinGiftServiceId,
    ]
  );

  const barberExtraServices = useMemo(
    () =>
      getBarberSelectableServices(
        effectiveBarberId,
        barberProfiles,
        shopPricingConfig,
        date
      ).filter((s) => !BASE_SERVICES.some((b) => b.id === s.id)),
    [effectiveBarberId, barberProfiles, shopPricingConfig, date]
  );

  const activeExtraSelectedIds = useMemo(
    () =>
      (customSelectedByBarber[effectiveBarberId] || []).filter((id) =>
        barberExtraServices.some((s) => s.id === id)
      ),
    [customSelectedByBarber, effectiveBarberId, barberExtraServices]
  );

  const handleToggleExtraService = (srvId: string) => {
    setCustomSelectedByBarber((prev) => {
      const current = prev[effectiveBarberId] || [];
      const next = current.includes(srvId)
        ? current.filter((id) => id !== srvId)
        : [...current, srvId];
      return { ...prev, [effectiveBarberId]: next };
    });
  };

  const extraCartItems: SelectedCartItem[] = useMemo(
    () =>
      activeExtraSelectedIds
        .map((id) => barberExtraServices.find((s) => s.id === id))
        .filter((s): s is NonNullable<typeof s> => Boolean(s))
        .map((s) => {
          const fallbackEn = s.nameEn || s.nameFr || s.nameAr;
          const fallbackFr = s.nameFr || fallbackEn;
          return {
            serviceId: s.id,
            name: pickLang(lang, {
              ar: s.nameAr,
              fr: fallbackFr,
              amz: s.nameAr,
              en: fallbackEn,
              es: fallbackEn,
              zh: fallbackEn,
              pt: fallbackEn,
              de: fallbackEn,
              hi: fallbackEn,
            }),
            category: 'custom',
            originalPrice: s.priceMAD,
            finalPrice: s.priceMAD,
          };
        }),
    [activeExtraSelectedIds, barberExtraServices, lang]
  );

  const effectiveCartItems: SelectedCartItem[] = useMemo(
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

  const totalSelectedMinutes = useMemo(() => {
    const baseMins = liveBasePricing.items.reduce((sum, item) => {
      if (item.serviceId === 'no-wait-fee' || item.isLockedNoWaitFee) return sum;
      const baseSrv = BASE_SERVICES.find((s) => s.id === item.serviceId);
      const resolvedDur =
        resolvedEffectivePricing.durationMap[item.serviceId] ?? baseSrv?.durationMinutes ?? 20;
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

  // Horizon & Day Availability across Today + Upcoming Days
  const todayLocalStr = getLocalTodayString();
  const effectiveHorizonDays = resolveEffectiveBookingHorizonDays(
    salonSettings,
    barberSchedules[effectiveBarberId]
  );

  const upcomingDaysList = useMemo(() => {
    const days: {
      dateStr: string;
      dayShort: string;
      dayNum: string;
      isToday: boolean;
      availability: ReturnType<typeof evaluateBarberDayAvailability>;
    }[] = [];

    const localeMap: Record<string, string> = {
      ar: 'ar-MA',
      en: 'en-US',
      es: 'es-ES',
      pt: 'pt-PT',
      de: 'de-DE',
      zh: 'zh-CN',
      hi: 'hi-IN',
      fr: 'fr-FR',
      amz: 'fr-FR',
    };
    const locale = localeMap[lang] || 'fr-FR';

    const [sy, sm, sd] = todayLocalStr.split('-').map(Number);
    const cursor =
      Number.isFinite(sy) && Number.isFinite(sm) && Number.isFinite(sd)
        ? new Date(sy, sm - 1, sd, 12, 0, 0)
        : new Date();

    const maxPreviewDays = Math.min(effectiveHorizonDays, 7);
    for (let offset = 0; offset <= maxPreviewDays; offset++) {
      const y = cursor.getFullYear();
      const m = String(cursor.getMonth() + 1).padStart(2, '0');
      const d = String(cursor.getDate()).padStart(2, '0');
      const dateStr = `${y}-${m}-${d}`;
      const avail = evaluateBarberDayAvailability(
        effectiveBarberId,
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
          : offset === 1
          ? pickLang(lang, {
              ar: 'غداً',
              fr: 'Demain',
              amz: 'ⴰⵣⴽⴽⴰ',
              en: 'Tomorrow',
              es: 'Mañana',
              zh: '明天',
              pt: 'Amanhã',
              de: 'Morgen',
              hi: 'कल',
            })
          : cursor.toLocaleDateString(locale, { weekday: 'short' });
        days.push({
          dateStr,
          dayShort,
          dayNum: `${d}/${m}`,
          isToday,
          availability: avail,
        });
      }
      cursor.setDate(cursor.getDate() + 1);
    }
    return days;
  }, [
    lang,
    todayLocalStr,
    effectiveHorizonDays,
    effectiveBarberId,
    barberSchedules,
    liveBookings,
    totalSelectedMinutes,
  ]);

  const earliestAvailableSlot = useMemo(() => {
    for (const dayEntry of upcomingDaysList) {
      if (!dayEntry.availability.isBarberOffDay && dayEntry.availability.availableSlots.length > 0) {
        return {
          dateStr: dayEntry.dateStr,
          timeSlot: dayEntry.availability.availableSlots[0],
        };
      }
    }
    const fallbackDate = getInitialBookingDate(
      effectiveHorizonDays,
      barberSchedules,
      liveBookings,
      effectiveBarberId
    );
    const fallbackAvail = evaluateBarberDayAvailability(
      effectiveBarberId,
      fallbackDate,
      barberSchedules,
      liveBookings,
      totalSelectedMinutes
    );
    if (fallbackAvail.availableSlots.length > 0) {
      return {
        dateStr: fallbackDate,
        timeSlot: fallbackAvail.availableSlots[0],
      };
    }
    return null;
  }, [
    upcomingDaysList,
    effectiveHorizonDays,
    barberSchedules,
    liveBookings,
    effectiveBarberId,
    totalSelectedMinutes,
  ]);

  const dayAvailability = useMemo(
    () =>
      evaluateBarberDayAvailability(
        effectiveBarberId,
        date,
        barberSchedules,
        liveBookings,
        totalSelectedMinutes
      ),
    [effectiveBarberId, date, barberSchedules, liveBookings, totalSelectedMinutes]
  );

  // Keep selected date & slot synced to earliest open slot automatically unless client explicitly chose another day/slot
  useEffect(() => {
    if (createdBooking || !targetBarber) return;
    if (!hasPickedSlotManually && earliestAvailableSlot) {
      if (date !== earliestAvailableSlot.dateStr) {
        setDate(earliestAvailableSlot.dateStr);
      }
      if (timeSlot !== earliestAvailableSlot.timeSlot) {
        setTimeSlot(earliestAvailableSlot.timeSlot);
      }
      return;
    }

    if (dayAvailability.availableSlots.length > 0) {
      if (!timeSlot || !dayAvailability.availableSlots.includes(timeSlot)) {
        setTimeSlot(dayAvailability.availableSlots[0]);
      }
    } else if (timeSlot) {
      setTimeSlot('');
    }
  }, [
    createdBooking,
    targetBarber,
    hasPickedSlotManually,
    earliestAvailableSlot,
    date,
    timeSlot,
    dayAvailability.availableSlots,
  ]);

  // Preserve selected date & timeSlot if open when switching barbers in-view; keep all other form inputs intact
  useEffect(() => {
    setCreatedBooking(null);
    setFieldErrors({});
    setInspectedBusySlot(null);

    const pendingSlot = preservedSlotOnSwitchRef.current;
    preservedSlotOnSwitchRef.current = null;
    if (pendingSlot && pendingSlot.date && pendingSlot.timeSlot) {
      const nextAvail = evaluateBarberDayAvailability(
        qrBarberId,
        pendingSlot.date,
        barberSchedules,
        liveBookings,
        totalSelectedMinutes
      );
      if (nextAvail.availableSlots.includes(pendingSlot.timeSlot)) {
        setDate(pendingSlot.date);
        setTimeSlot(pendingSlot.timeSlot);
        setHasPickedSlotManually(true);
        const dispPreservedTime = formatTimeHM(pendingSlot.timeSlot);
        setSwitchFeedbackMsg(
          pickLang(lang, {
            ar: `تم التبديل مع الاحتفاظ ببياناتك والتوقيت المختار (${dispPreservedTime}) ✓`,
            fr: `Barbier modifié — vos infos et l’heure (${dispPreservedTime}) sont conservées ✓`,
            amz: `ⵉⵜⵜⵓⵙⵏⴼⵍ ⵓⵎⴽⵕⴰⴹ — ⵉⵜⵜⵓⵃⴹⴰ ⵡⴰⴽⵓⴷ (${dispPreservedTime}) ✓`,
            en: `Barber switched — your details & chosen time (${dispPreservedTime}) preserved ✓`,
            es: `Barbero cambiado — datos y hora (${dispPreservedTime}) conservados ✓`,
            zh: `已切换理发师——您的资料与已选时段 (${dispPreservedTime}) 已保留 ✓`,
            pt: `Barbeiro alterado — dados e hora (${dispPreservedTime}) mantidos ✓`,
            de: `Friseur gewechselt — Angaben & Zeit (${dispPreservedTime}) beibehalten ✓`,
            hi: `नाई बदल गया — आपका विवरण और समय (${dispPreservedTime}) सुरक्षित है ✓`,
          })
        );
        return;
      }
      if (nextAvail.availableSlots.length > 0) {
        setDate(pendingSlot.date);
        setTimeSlot(nextAvail.availableSlots[0]);
        setHasPickedSlotManually(true);
        const dispFallbackTime = formatTimeHM(nextAvail.availableSlots[0]);
        setSwitchFeedbackMsg(
          pickLang(lang, {
            ar: `تم التبديل مع حفظ بياناتك واختيار أقرب وقت متاح (${dispFallbackTime})`,
            fr: `Barbier modifié — infos conservées et créneau libre (${dispFallbackTime}) sélectionné`,
            amz: `ⵉⵜⵜⵓⵙⵏⴼⵍ ⵓⵎⴽⵕⴰⴹ — ⴰⴽⵓⴷ ⵉⵇⵔⴱⵏ (${dispFallbackTime})`,
            en: `Barber switched — details kept & nearest open time (${dispFallbackTime}) picked`,
            es: `Barbero cambiado — datos conservados y próximo turno (${dispFallbackTime})`,
            zh: `已切换理发师——已保留资料并选择最近空档 (${dispFallbackTime})`,
            pt: `Barbeiro alterado — dados mantidos e próximo livre (${dispFallbackTime})`,
            de: `Friseur gewechselt — Daten behalten & nächste freie Zeit (${dispFallbackTime}) gewählt`,
            hi: `नाई बदल गया — विवरण सुरक्षित, निकटतम समय (${dispFallbackTime}) चुना गया`,
          })
        );
        return;
      }
    }

    setSwitchFeedbackMsg('');
    setHasPickedSlotManually(false);
    // Intentionally triggered on qrBarberId route changes only while keeping clientName/phone/services/notes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [qrBarberId]);

  const handleInViewSwitchBarber = (
    nextBarberId: string,
    preferredDate?: string,
    preferredTimeSlot?: string
  ) => {
    if (!nextBarberId || nextBarberId === effectiveBarberId) return;
    if (preferredDate && preferredTimeSlot) {
      preservedSlotOnSwitchRef.current = {
        date: preferredDate,
        timeSlot: preferredTimeSlot,
      };
    } else if (date && timeSlot) {
      preservedSlotOnSwitchRef.current = { date, timeSlot };
    } else {
      preservedSlotOnSwitchRef.current = null;
    }
    onSelectQrBarber(nextBarberId);
  };

  // Live comparison across active barbers for In-View Switcher & Busy-Slot Alternatives
  const crossBarberDaySummary = useMemo(() => {
    return mergedTeam.map((b) => {
      const avail = evaluateBarberDayAvailability(
        b.id,
        date,
        barberSchedules,
        liveBookings,
        totalSelectedMinutes
      );
      return {
        barber: b,
        tone: getBarberIdentityTokens(b.id, b.name.ar, b.colorName),
        displayName: pickLang(lang, b.name),
        availability: avail,
        openCount: avail.isBarberOffDay ? 0 : avail.availableSlots.length,
        firstOpenSlot: avail.availableSlots[0] || null,
      };
    });
  }, [mergedTeam, date, barberSchedules, liveBookings, totalSelectedMinutes, lang]);

  const availableBarbersAtInspectedSlot = useMemo(() => {
    if (!inspectedBusySlot) return [];
    return mergedTeam
      .filter((b) => b.id !== effectiveBarberId)
      .map((b) => {
        const avail = evaluateBarberDayAvailability(
          b.id,
          inspectedBusySlot.date,
          barberSchedules,
          liveBookings,
          totalSelectedMinutes
        );
        return {
          barber: b,
          tone: getBarberIdentityTokens(b.id, b.name.ar, b.colorName),
          displayName: pickLang(lang, b.name),
          isOpenAtTime:
            !avail.isBarberOffDay && avail.availableSlots.includes(inspectedBusySlot.time),
        };
      })
      .filter((item) => item.isOpenAtTime);
  }, [
    inspectedBusySlot,
    mergedTeam,
    effectiveBarberId,
    barberSchedules,
    liveBookings,
    totalSelectedMinutes,
    lang,
  ]);

  const availableBarbersOnSelectedDate = useMemo(
    () =>
      crossBarberDaySummary.filter(
        (item) => item.barber.id !== effectiveBarberId && item.openCount > 0 && item.firstOpenSlot
      ),
    [crossBarberDaySummary, effectiveBarberId]
  );

  // Client phone recognition, loyalty, credit, and anti-spam cap
  const cleanDigits = normalizeMoroccanPhoneDigits(clientPhone);
  const crmProfile = useMemo(
    () => findCrmProfileByPhone(clientPhone, crmClientsMap),
    [crmClientsMap, clientPhone]
  );
  const isClientBanned = Boolean(crmProfile?.isBanned);
  const isPhoneVerifiedForAutofill = useMemo(() => {
    if (cleanDigits.length < 8) return false;
    return (
      verifiedReturningPhoneRef.current === cleanDigits ||
      hasVerifiedDevicePairForPhone(clientPhone)
    );
  }, [cleanDigits, clientPhone]);

  const outstandingPhoneCredit = useMemo(() => {
    if (cleanDigits.length < 8) return null;
    return computeOutstandingCreditsForPhone(
      clientPhone,
      caisseEntries,
      manualCredits,
      barberRoster
    );
  }, [cleanDigits, clientPhone, caisseEntries, manualCredits, barberRoster]);

  useEffect(() => {
    if (cleanDigits.length < 8 || !isPhoneVerifiedForAutofill) {
      lastAutoRecognizedPhoneRef.current = '';
      return;
    }
    if (lastAutoRecognizedPhoneRef.current === cleanDigits) return;
    lastAutoRecognizedPhoneRef.current = cleanDigits;

    const matchedName = crmProfile?.clientName?.trim() || '';
    if (!hasManuallyEditedNameRef.current && !clientName.trim() && matchedName) {
      setClientName(matchedName);
    }
    if (onClientIdentified && clientPhone.trim()) {
      onClientIdentified(clientPhone.trim());
    }
  }, [
    cleanDigits,
    isPhoneVerifiedForAutofill,
    crmProfile,
    clientName,
    clientPhone,
    onClientIdentified,
  ]);

  // Early CRM capture
  useEffect(() => {
    const trimmedName = clientName.trim();
    if (trimmedName.length < 2 || cleanDigits.length < 8) return;
    const dedupeKey = `${cleanDigits}|${trimmedName.toLowerCase()}`;
    if (lastEarlySavedKeyRef.current === dedupeKey) return;
    const timer = window.setTimeout(() => {
      lastEarlySavedKeyRef.current = dedupeKey;
      void upsertEarlyClientDirectoryEntry({
        phone: clientPhone.trim(),
        clientName: trimmedName,
        crmMap: crmClientsMap,
      }).catch(() => {
        lastEarlySavedKeyRef.current = '';
      });
    }, 550);
    return () => window.clearTimeout(timer);
  }, [clientName, clientPhone, cleanDigits, crmClientsMap]);

  const activeClientUpcomingBookings = useMemo(
    () =>
      getClientActiveUpcomingBookings({
        bookings: liveBookings,
        todayStr: todayLocalStr,
        deviceFingerprint,
        clientIpHash,
        clientPhone,
      }),
    [liveBookings, todayLocalStr, deviceFingerprint, clientIpHash, clientPhone]
  );
  const hasReachedBookingCap =
    activeClientUpcomingBookings.length >= MAX_ACTIVE_BOOKINGS_PER_CLIENT;

  const crmCustomDiscount =
    isPhoneVerifiedForAutofill && crmProfile?.customDiscountMAD
      ? Math.min(effectiveServicesFinalTotal, crmProfile.customDiscountMAD)
      : 0;
  const grandTotal = Math.max(0, effectiveServicesFinalTotal - crmCustomDiscount);

  // Sync live PII-free draft context to SalonSmartAssistant
  useEffect(() => {
    if (!onBookingStateChange || !targetBarber) return;
    const barberLabel = pickLang(lang, targetBarber.name);
    onBookingStateChange({
      currentRoute: 'booking',
      bookingStep: createdBooking ? 5 : 1,
      bookingStepLabel: createdBooking
        ? pickLang(lang, {
            ar: 'تذكرة الحجز السريع',
            fr: 'Ticket réservation rapide QR',
            amz: 'ⴰⵜⵉⴽⵉ QR',
            en: 'QR Quick Ticket',
            es: 'Ticket rápido QR',
            zh: 'QR快速预约凭证',
            pt: 'Bilhete rápido QR',
            de: 'QR-Schnellticket',
            hi: 'QR त्वरित टिकट',
          })
        : pickLang(lang, {
            ar: 'الحجز السريع عبر QR',
            fr: 'Réservation rapide QR',
            amz: 'ⴰⵙⵉⵀⵍ ⵉⵣⵔⴱⵏ QR',
            en: 'Quick QR Booking',
            es: 'Reserva rápida QR',
            zh: 'QR快速预约',
            pt: 'Reserva rápida QR',
            de: 'QR-Schnellbuchung',
            hi: 'QR त्वरित बुकिंग',
          }),
      selectedBarberId: targetBarber.id,
      selectedBarberName: barberLabel,
      selectedDate: date,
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
      totalSavingsMAD: effectiveTotalSavings + crmCustomDiscount,
      noWaitApplied: liveBasePricing.noWaitSummary?.applied ?? false,
      noWaitFeeMAD: liveBasePricing.noWaitSummary?.applied
        ? liveBasePricing.noWaitSummary.feeMAD
        : 0,
      totalDurationMinutes: totalSelectedMinutes,
      ...(liveBasePricing.comboApplied ? { comboApplied: liveBasePricing.comboApplied } : {}),
      hasCreatedTicket: Boolean(createdBooking),
    });
  }, [
    onBookingStateChange,
    targetBarber,
    lang,
    createdBooking,
    date,
    timeSlot,
    effectiveCartItems,
    effectiveServicesOriginalSubtotal,
    grandTotal,
    effectiveTotalSavings,
    crmCustomDiscount,
    liveBasePricing,
    totalSelectedMinutes,
  ]);

  // Generate QR code for created ticket & live sync approval status updates
  useEffect(() => {
    if (!createdBooking) {
      setQrCodeDataUrl('');
      return;
    }
    const payload = buildBookingCheckInQrPayload({
      ticketNumber: createdBooking.ticketNumber,
      checkInToken: createdBooking.checkInToken,
      clientPhone: createdBooking.clientPhone,
    });
    QRCode.toDataURL(payload, {
      width: 220,
      margin: 1,
      color: { dark: '#000000', light: '#ffffff' },
    })
      .then((url) => setQrCodeDataUrl(url))
      .catch(() => {});
  }, [createdBooking]);

  useEffect(() => {
    if (!createdBooking) return;
    const liveMatch = liveBookings.find((b) => b.id === createdBooking.id);
    if (!liveMatch) return;
    if (
      liveMatch.status !== createdBooking.status &&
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
  }, [createdBooking, liveBookings, lang]);

  const validateQuickBooking = (): boolean => {
    const errors: {
      clientName?: string;
      clientPhone?: string;
      timeSlot?: string;
      services?: string;
      submit?: string;
    } = {};

    if (!targetBarber || !findActiveRosterBarberById(qrBarberId, barberRoster)) {
      errors.submit = pickLang(lang, {
        ar: 'رابط QR الخاص بهذا الحلاق لم يعد نشطاً.',
        fr: 'Ce lien QR n’est plus actif.',
        amz: 'ⴰⵙⵖⵏ QR ⴰⴷ ⵓⵔ ⵉⵅⴷⴷⵎ.',
        en: 'This barber QR link is no longer active.',
        es: 'Este enlace QR ya no está activo.',
        zh: '该理发师的二维码链接已失效。',
        pt: 'Este link QR do barbeiro não está mais ativo.',
        de: 'Dieser QR-Link des Friseurs ist nicht mehr aktiv.',
        hi: 'यह नाई QR लिंक अब सक्रिय नहीं है।',
      });
    }

    if (effectiveSelectedCount === 0) {
      errors.services = pickLang(lang, {
        ar: 'يرجى اختيار خدمة واحدة على الأقل.',
        fr: 'Veuillez choisir au moins une prestation.',
        amz: 'ⴼⵔⵏ ⵎⵇⵇⴰⵔ ⵢⴰⵜ ⵜⵡⵓⵔⵉ.',
        en: 'Please select at least one service.',
        es: 'Elige al menos un servicio.',
        zh: '请至少选择一项服务。',
        pt: 'Selecione pelo menos um serviço.',
        de: 'Bitte wähle mindestens eine Leistung aus.',
        hi: 'कृपया कम से कम एक सेवा चुनें।',
      });
    }

    if (
      !isDateWithinBookingHorizon(date, todayLocalStr, effectiveHorizonDays) ||
      dayAvailability.isSalonClosedDay ||
      dayAvailability.isBarberOffDay ||
      !timeSlot ||
      !dayAvailability.availableSlots.includes(timeSlot)
    ) {
      errors.timeSlot = pickLang(lang, {
        ar: 'يرجى اختيار توقيت متاح في هذا اليوم أو التبديل ليوم آخر.',
        fr: 'Veuillez choisir un créneau disponible ou changer de jour.',
        amz: 'ⴼⵔⵏ ⵜⵉⵣⵉ ⵉⵕⵥⵎⵏ ⵏⵖ ⴰⵙⵙ ⵢⴰⴹⵏ.',
        en: 'Please choose an open slot or switch to another day.',
        es: 'Elige un turno disponible o cambia de día.',
        zh: '请选择当天可用时段或切换其他日期。',
        pt: 'Escolha um horário disponível ou mude de dia.',
        de: 'Bitte wähle eine freie Uhrzeit oder einen anderen Tag.',
        hi: 'कृपया उपलब्ध समय चुनें या दूसरा दिन बदलें।',
      });
    }

    if (!clientName.trim() || clientName.trim().length < 2) {
      errors.clientName = pickLang(lang, {
        ar: 'يرجى إدخال اسمك الكامل (حرفان على الأقل).',
        fr: 'Veuillez saisir votre nom complet (min. 2 caractères).',
        amz: 'ⵙⵙⴽⵛⵎ ⵉⵙⵎ ⵏⵏⴽ.',
        en: 'Please enter your full name.',
        es: 'Ingresa tu nombre completo.',
        zh: '请输入您的全名（至少2个字符）。',
        pt: 'Por favor, insira seu nome completo.',
        de: 'Bitte gib deinen vollständigen Namen ein.',
        hi: 'कृपया अपना पूरा नाम दर्ज करें।',
      });
    }

    if (isClientBanned) {
      errors.clientPhone = pickLang(lang, {
        ar: `عذراً، هذا الرقم مقيد حالياً. يرجى الاتصال بالصالون (${liveSalonDisplayPhone}).`,
        fr: `Numéro restreint. Contactez le salon (${liveSalonDisplayPhone}).`,
        amz: `ⵓⵟⵟⵓⵏ ⵉⵜⵜⵓⴳⴷⵍ. ${liveSalonDisplayPhone}`,
        en: `This phone number is restricted. Contact ${liveSalonDisplayPhone}.`,
        es: `Número restringido. Contacta al ${liveSalonDisplayPhone}.`,
        zh: `此号码受限，请联系沙龙 (${liveSalonDisplayPhone})。`,
        pt: `Número restrito. Contacte o salão (${liveSalonDisplayPhone}).`,
        de: `Diese Nummer ist eingeschränkt. Kontaktiere ${liveSalonDisplayPhone}.`,
        hi: `यह नंबर प्रतिबंधित है। सैलून से संपर्क करें (${liveSalonDisplayPhone})।`,
      });
    } else {
      const phoneCheck = isValidClientBookingPhone(clientPhone);
      if (!phoneCheck.valid) {
        errors.clientPhone = pickLang(lang, {
          ar: 'يرجى إدخال رقم هاتف مغربي صحيح (06 / 07 / 05) أو دولي صحيح.',
          fr: 'Numéro marocain (06 / 07 / 05) ou international valide requis.',
          amz: 'ⵙⵙⴽⵛⵎ ⵓⵟⵟⵓⵏ ⵏ ⵜⵉⵍⵉⴼⵓⵏ ⵉⵖⵓⴷⴰⵏ.',
          en: 'Valid Moroccan or international phone number required.',
          es: 'Teléfono válido requerido.',
          zh: '请输入有效的摩洛哥或国际电话号码。',
          pt: 'Insira um número de telefone marroquino ou internacional válido.',
          de: 'Gültige marokkanische oder internationale Telefonnummer erforderlich.',
          hi: 'मान्य मोरोक्कन या अंतर्राष्ट्रीय फ़ोन नंबर आवश्यक है।',
        });
      }
    }

    if (!errors.clientName && !errors.clientPhone && !errors.submit) {
      if (hasReachedBookingCap) {
        errors.submit = pickLang(lang, {
          ar: 'لديك حالياً موعد نشط مسجل على هذا الرقم. يمكنك مراجعته أو إلغاؤه من التتبع.',
          fr: 'Vous avez déjà 1 rendez-vous actif sur ce numéro.',
          amz: 'ⵜⵍⴰⴷ ⵢⴰⴷ 1 ⵓⵙⵉⵀⴰⵔ ⵉⵕⵥⵎⵏ.',
          en: 'You already have 1 active booking on this phone number.',
          es: 'Ya tienes 1 reserva activa en este número.',
          zh: '该号码当前已有1个有效预约，请在追踪页面查看或取消。',
          pt: 'Já tem 1 marcação ativa neste número.',
          de: 'Du hast bereits 1 aktive Buchung unter dieser Nummer.',
          hi: 'इस फ़ोन नंबर पर पहले से 1 सक्रिय बुकिंग मौजूद है।',
        });
      } else {
        const rateCheck = evaluateClientBookingRateLimit({
          bookings: liveBookings,
          deviceFingerprint,
          clientIpHash,
          clientPhone,
        });
        if (!rateCheck.allowed) {
          errors.submit = pickLang(lang, {
            ar: `يرجى الانتظار ${rateCheck.retryAfterSeconds} ثانية قبل إرسال طلب جديد.`,
            fr: `Veuillez patienter ${rateCheck.retryAfterSeconds}s avant une nouvelle demande.`,
            amz: `ⵇⵇⵍ ${rateCheck.retryAfterSeconds}s.`,
            en: `Please wait ${rateCheck.retryAfterSeconds}s before submitting again.`,
            es: `Espera ${rateCheck.retryAfterSeconds}s antes de enviar otra reserva.`,
            zh: `请等待 ${rateCheck.retryAfterSeconds} 秒后再提交新预约。`,
            pt: `Aguarde ${rateCheck.retryAfterSeconds}s antes de enviar novamente.`,
            de: `Bitte warte ${rateCheck.retryAfterSeconds}s vor einer neuen Anfrage.`,
            hi: `कृपया दोबारा भेजने से पहले ${rateCheck.retryAfterSeconds} सेकंड प्रतीक्षा करें।`,
          });
        }
      }
    }

    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) {
      if (errors.services) setIsServicesExpanded(true);
      if (errors.timeSlot) setIsSlotsGridOpen(true);
      if (errors.clientName) nameInputRef.current?.focus();
      else if (errors.clientPhone) phoneInputRef.current?.focus();
      return false;
    }
    return true;
  };

  const handleQuickSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting || !targetBarber) return;
    if (!validateQuickBooking()) return;

    let latestBookings =
      liveBookings.length >= getAllBookings().length ? liveBookings : getAllBookings();
    try {
      const fresh = await fetchAllBookingsOnce();
      if (fresh.length > 0) {
        latestBookings = fresh;
        setLiveBookings(fresh);
      }
    } catch {
      // ignore offline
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
        submit: pickLang(lang, {
          ar: `يرجى الانتظار ${freshRate.retryAfterSeconds} ثانية قبل إرسال طلب جديد.`,
          fr: `Veuillez patienter ${freshRate.retryAfterSeconds}s.`,
          amz: `ⵇⵇⵍ ${freshRate.retryAfterSeconds}s.`,
          en: `Please wait ${freshRate.retryAfterSeconds}s.`,
          es: `Espera ${freshRate.retryAfterSeconds}s.`,
          zh: `请等待 ${freshRate.retryAfterSeconds} 秒。`,
          pt: `Aguarde ${freshRate.retryAfterSeconds}s.`,
          de: `Bitte warte ${freshRate.retryAfterSeconds}s.`,
          hi: `कृपया ${freshRate.retryAfterSeconds} सेकंड प्रतीक्षा करें।`,
        }),
      }));
      return;
    }

    setIsSubmitting(true);
    setFieldErrors({});

    const initialNotifEnv = detectNotificationEnvironment();
    setTicketNotifResult({
      granted: initialNotifEnv.permission === 'granted',
      subscribed: false,
      permission: initialNotifEnv.permission,
      reason: initialNotifEnv.reason,
      env: initialNotifEnv,
    });

    try {
      const barberNameLocalized = pickLang(lang, targetBarber.name);
      const trimmedClientNotes = notes.trim().slice(0, 400);
      const unifiedTicketNumber = `#${verificationCode.replace(/^#+/, '')}`;

      const loyaltyTag =
        crmCustomDiscount > 0
          ? `🎁 -${crmCustomDiscount} MAD`
          : crmProfile?.isVip
          ? '⭐ VIP'
          : undefined;

      const newBooking = await createNewBooking({
        ticketNumber: unifiedTicketNumber,
        services: [],
        cartItemsSummary: effectiveCartItems,
        barberId: targetBarber.id,
        barberName: barberNameLocalized,
        barberColor: targetBarber.themeColor || '#D97706',
        date,
        timeSlot,
        isFlexibleTime: false,
        totalDurationMinutes: totalSelectedMinutes,
        clientName: clientName.trim(),
        clientPhone: clientPhone.trim(),
        clientLanguage: lang,
        clientNotes: trimmedClientNotes || undefined,
        notes: [trimmedClientNotes, loyaltyTag || ''].filter(Boolean).join(' | '),
        originalTotalMAD: effectiveServicesOriginalSubtotal,
        finalTotalMAD: grandTotal,
        totalSavingsMAD: effectiveTotalSavings + crmCustomDiscount,
        noWaitApplied: liveBasePricing.noWaitSummary?.applied ?? false,
        noWaitLocked: liveBasePricing.noWaitSummary?.locked ?? false,
        noWaitFeeMAD: liveBasePricing.noWaitSummary?.feeMAD ?? 0,
        bookingMethod: 'site',
        status: 'pending',
        accessVerificationMethod: 'ticket_phone',
        cihReceiptName: cihReceiptName || undefined,
        cihReceiptPreview: cihReceiptPreview || undefined,
        cihReceiptUploadedAt: cihReceiptUploadedAt || undefined,
        loyaltyRewardApplied: loyaltyTag,
        deviceFingerprint,
        clientIpHash,
      });

      recordClientBookingAttempt(clientPhone);

      try {
        confetti({
          particleCount: 70,
          spread: 80,
          origin: { y: 0.6 },
          colors: ['#eab308', '#dc2626', '#ffffff', '#2563eb'],
        });
      } catch {
        // ignore
      }

      if (crmCustomDiscount > 0 && cleanDigits.length >= 8) {
        consumeClientDiscountOnBooking(
          clientPhone.trim(),
          clientName.trim(),
          crmCustomDiscount,
          crmClientsMap
        ).catch(() => {});
      }

      if (newBooking.clientPhone.trim()) {
        rememberTrackedTicket(
          newBooking.ticketNumber,
          newBooking.clientPhone,
          newBooking.clientName
        );
      }

      setCreatedBooking(newBooking);
      setNotes('');
      setCihReceiptName('');
      setCihReceiptPreview('');
      setCihReceiptUploadedAt('');
      setWantCihOnlinePayment(false);
      onBookingConfirmed?.(newBooking);

      const currentEnv = detectNotificationEnvironment();
      if (currentEnv.permission === 'granted') {
        void requestResilientClientNotifications({
          clientPhone: newBooking.clientPhone,
          clientName: newBooking.clientName,
          lang,
          allowPrompt: false,
        }).then((res) => setTicketNotifResult(res));
      } else if (
        currentEnv.supported &&
        currentEnv.isSecureContext &&
        currentEnv.permission === 'default' &&
        !hasPromptedNotifRef.current
      ) {
        hasPromptedNotifRef.current = true;
        setShowNotifConsentModal(true);
      }
    } catch {
      setFieldErrors((prev) => ({
        ...prev,
        submit: pickLang(lang, {
          ar: 'تعذر تسجيل الحجز حالياً. يرجى المحاولة مرة أخرى.',
          fr: 'Impossible d’enregistrer la réservation. Réessayez.',
          amz: 'ⵓⵔ ⵉⵣⵎⵉⵔ ⴰⴷ ⵉⵣⵎⵎⴻⵎ ⴰⵙⵉⵀⵍ ⵖⵉⵍⴰ.',
          en: 'Unable to save booking right now. Please try again.',
          es: 'No se pudo guardar la reserva ahora.',
          zh: '暂时无法保存预约，请重试。',
          pt: 'Não foi possível guardar a marcação agora. Tente novamente.',
          de: 'Buchung konnte derzeit nicht gespeichert werden. Bitte erneut versuchen.',
          hi: 'अभी बुकिंग सहेजी नहीं जा सकी। कृपया पुनः प्रयास करें।',
        }),
      }));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleJoinWaitlistQuick = async () => {
    if (!targetBarber || waitlistSubmitting) return;
    const errors: { clientName?: string; clientPhone?: string; submit?: string } = {};
    if (!clientName.trim() || clientName.trim().length < 2) {
      errors.clientName = pickLang(lang, {
        ar: 'أدخل اسمك للانضمام لقائمة الانتظار.',
        fr: 'Saisissez votre nom pour la liste d’attente.',
        amz: 'ⵙⵙⴽⵛⵎ ⵉⵙⵎ ⵏⵏⴽ.',
        en: 'Enter your name to join waitlist.',
        es: 'Ingresa tu nombre para la lista de espera.',
        zh: '请输入您的姓名以加入候补名单。',
        pt: 'Insira o seu nome para entrar na lista de espera.',
        de: 'Gib deinen Namen für die Warteliste ein.',
        hi: 'प्रतीक्षा सूची में शामिल होने के लिए अपना नाम दर्ज करें।',
      });
    }
    if (!isValidClientBookingPhone(clientPhone).valid || isClientBanned) {
      errors.clientPhone = pickLang(lang, {
        ar: 'أدخل رقم هاتف صحيحاً للانضمام لقائمة الانتظار.',
        fr: 'Numéro de téléphone valide requis.',
        amz: 'ⵙⵙⴽⵛⵎ ⵓⵟⵟⵓⵏ ⵏ ⵜⵉⵍⵉⴼⵓⵏ ⵉⵖⵓⴷⴰⵏ.',
        en: 'Valid phone number required.',
        es: 'Teléfono válido requerido.',
        zh: '请输入有效的电话号码。',
        pt: 'Número de telefone válido obrigatório.',
        de: 'Gültige Telefonnummer erforderlich.',
        hi: 'मान्य फ़ोन नंबर आवश्यक है।',
      });
    }
    if (errors.clientName || errors.clientPhone) {
      setFieldErrors((prev) => ({ ...prev, ...errors }));
      return;
    }

    const dedupeKey = `${cleanDigits}|${targetBarber.id}|${date}`;
    const alreadyWaiting =
      submittedWaitlistKeysRef.current.has(dedupeKey) ||
      getAllWaitlistEntries().some(
        (w) =>
          w.status === 'waiting' &&
          normalizeMoroccanPhoneDigits(w.clientPhone) === cleanDigits &&
          w.barberId === targetBarber.id &&
          w.date === date
      );

    if (alreadyWaiting) {
      setFieldErrors((prev) => ({
        ...prev,
        submit: pickLang(lang, {
          ar: 'طلبك مسجل بالفعل في قائمة الانتظار لهذا اليوم.',
          fr: 'Vous êtes déjà sur la liste d’attente pour ce jour.',
          amz: 'ⵜⴻⵜⵜⵓⵣⵎⵎⴻⵎⴷ ⵢⴰⴷ ⴳ ⵜⵍⴳⴰⵎⵜ ⵏ ⵓⵇⵇⵍ.',
          en: 'Already on waitlist for this day.',
          es: 'Ya estás en lista de espera para hoy.',
          zh: '您已在当天的候补名单中。',
          pt: 'Já está na lista de espera para hoje.',
          de: 'Du stehst für heute bereits auf der Warteliste.',
          hi: 'आप आज की प्रतीक्षा सूची में पहले से ही हैं।',
        }),
      }));
      return;
    }

    const wlRate = evaluateClientWaitlistRateLimit();
    if (!wlRate.allowed) {
      setFieldErrors((prev) => ({
        ...prev,
        submit: pickLang(lang, {
          ar: `يرجى الانتظار ${wlRate.retryAfterSeconds} ثانية.`,
          fr: `Patientez ${wlRate.retryAfterSeconds}s.`,
          amz: `ⵇⵇⵍ ${wlRate.retryAfterSeconds}s.`,
          en: `Please wait ${wlRate.retryAfterSeconds}s.`,
          es: `Espera ${wlRate.retryAfterSeconds}s.`,
          zh: `请等待 ${wlRate.retryAfterSeconds} 秒。`,
          pt: `Aguarde ${wlRate.retryAfterSeconds}s.`,
          de: `Bitte warte ${wlRate.retryAfterSeconds}s.`,
          hi: `कृपया ${wlRate.retryAfterSeconds} सेकंड प्रतीक्षा करें।`,
        }),
      }));
      return;
    }

    setWaitlistSubmitting(true);
    try {
      await addToWaitlist({
        barberId: targetBarber.id,
        barberName: pickLang(lang, targetBarber.name),
        date,
        preferredTime: pickLang(lang, {
          ar: 'أي توقيت متاح',
          fr: 'Toute heure libre',
          amz: 'ⴽⵓ ⵜⵉⵣⵉ',
          en: 'Any open time',
          es: 'Cualquier hora libre',
          zh: '任意空闲时段',
          pt: 'Qualquer horário livre',
          de: 'Jede freie Zeit',
          hi: 'कोई भी खाली समय',
        }),
        clientName: clientName.trim(),
        clientPhone: clientPhone.trim(),
        servicesSummary:
          effectiveCartItems.map((i) => i.name).join(', ') ||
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
      });
      recordClientWaitlistAttempt();
      submittedWaitlistKeysRef.current.add(dedupeKey);
      setWaitlistSuccess(true);
      showToast(
        pickLang(lang, {
          ar: 'تم تسجيلك في لائحة الانتظار بنجاح ✓',
          fr: 'Inscrit sur la liste d’attente ✓',
          amz: 'ⵜⴻⵜⵜⵓⵣⵎⵎⴻⵎⴷ ⴳ ⵜⵍⴳⴰⵎⵜ ⵏ ⵓⵇⵇⵍ ✓',
          en: 'Added to waitlist ✓',
          es: 'Añadido a la lista de espera ✓',
          zh: '已成功加入候补名单 ✓',
          pt: 'Adicionado à lista de espera ✓',
          de: 'Zur Warteliste hinzugefügt ✓',
          hi: 'प्रतीक्षा सूची में जोड़ा गया ✓',
        }),
        '',
        'success'
      );
    } catch {
      // handled gracefully
    } finally {
      setWaitlistSubmitting(false);
    }
  };

  const handleRecognizedLookup = (data: RecognizedClientData) => {
    setIsReturningLookupOpen(false);
    const norm = normalizeMoroccanPhoneDigits(data.clientPhone);
    if (norm.length >= 8) {
      verifiedReturningPhoneRef.current = norm;
    }
    if (data.clientName) setClientName(data.clientName);
    if (data.clientPhone) setClientPhone(data.clientPhone);
    if (data.clientName) rememberClientName(data.clientName);
    onClientIdentified?.(data.clientPhone);
  };

  const handleDownloadTicketPng = async () => {
    if (!createdBooking || isDownloading) return;
    setIsDownloading(true);
    try {
      await downloadTicketAsPng(createdBooking, qrCodeDataUrl, lang);
    } finally {
      setIsDownloading(false);
    }
  };

  const handleCihReceiptUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const processed = await processCihReceiptFile(file);
    setCihReceiptName(processed.cihReceiptName);
    setCihReceiptPreview(processed.cihReceiptPreview);
    setCihReceiptUploadedAt(processed.cihReceiptUploadedAt);
  };

  const NavArrow = isRtl ? ArrowLeft : ArrowRight;

  // 1) Loading state while Firestore verifies dynamic barber slug
  if (isCheckingDynamicBarber) {
    return (
      <section className="max-w-2xl mx-auto px-4 sm:px-6 py-10">
        <div className="rounded-3xl bg-white dark:bg-[#13151B] border border-stone-200 dark:border-zinc-800 p-8 text-center space-y-3 shadow-sm">
          <div className="w-8 h-8 rounded-full border-2 border-amber-600 border-t-transparent animate-spin mx-auto" />
          <p className="text-xs font-bold text-stone-700 dark:text-zinc-300">
            {pickLang(lang, {
              ar: 'جاري التحقق من رابط الحلاق والأوقات المتاحة...',
              fr: 'Vérification du barbier et des créneaux...',
              amz: 'ⴰⵙⵙⵖⵣⵏ ⵏ ⵓⵎⴽⵕⴰⴹ ⴷ ⵜⵉⵣⵉ...',
              en: 'Checking barber link & live availability...',
              es: 'Verificando barbero y horarios...',
              zh: '正在检查理发师链接及实时空档...',
              pt: 'A verificar ligação do barbeiro e disponibilidade...',
              de: 'Friseur-Link und freie Termine werden geprüft...',
              hi: 'नाई का लिंक और उपलब्ध समय जाँचा जा रहा है...',
            })}
          </p>
        </div>
      </section>
    );
  }

  // 2) Invalidated / Disabled QR Link State (Deleted, Archived, Replaced, or Unknown Barber)
  if (!targetBarber) {
    return (
      <section className="max-w-2xl mx-auto px-4 sm:px-6 py-8 sm:py-12">
        <div className="rounded-3xl bg-white dark:bg-[#13151B] border border-amber-300 dark:border-amber-500/40 p-6 sm:p-8 shadow-sm space-y-5 text-center">
          <div className="mx-auto w-12 h-12 rounded-2xl bg-amber-50 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-500/35 flex items-center justify-center text-amber-700 dark:text-amber-400">
            <QrCode className="w-6 h-6" />
          </div>

          <div className="space-y-1.5">
            <h1 className="text-lg sm:text-xl font-black text-slate-900 dark:text-white">
              {pickLang(lang, {
                ar: 'هذا الرمز أو الرابط لم يعد نشطاً',
                fr: 'Ce code QR ou lien n’est plus actif',
                amz: 'ⴰⴽⵓⴷ QR ⴰⴷ ⵓⵔ ⵉⵅⴷⴷⵎ',
                en: 'This QR Code Link Is No Longer Active',
                es: 'Este código QR ya no está activo',
                zh: '此二维码或链接已失效',
                pt: 'Este código QR ou link já não está ativo',
                de: 'Dieser QR-Code-Link ist nicht mehr aktiv',
                hi: 'यह QR कोड लिंक अब सक्रिय नहीं है',
              })}
            </h1>
            <p className="text-xs sm:text-sm text-stone-600 dark:text-zinc-400 leading-relaxed max-w-md mx-auto">
              {pickLang(lang, {
                ar: 'الحلاق المرتبط بهذا الرمز تم حذفه أو أرشفته من فريق الصالون. اختر أحد الحلاقين النشطين أدناه أو تابع عبر صفحة الحجز العادية.',
                fr: 'Le barbier lié à ce QR a été archivé ou retiré de l’équipe. Choisissez un barbier actif ci-dessous ou passez par la réservation standard.',
                amz: 'ⴰⵎⴽⵕⴰⴹ ⵏ ⵓⴽⵓⴷ ⴰⴷ ⵉⵜⵜⵓⴽⴽⵙ. ⴼⵔⵏ ⴰⵎⴽⵕⴰⴹ ⴰⵎⴰⵢⵏⵓ ⴷⴷⴰⵡ ⴰⴷ.',
                en: 'The barber for this QR link has been archived or removed. Pick an active barber below or open full booking.',
                es: 'El barbero de este QR fue archivado o retirado. Elige un barbero activo abajo.',
                zh: '关联此二维码的理发师已归档或移除，请在下方选择在职理发师或前往完整预约页面。',
                pt: 'O barbeiro associado a este QR foi arquivado ou removido. Escolha um barbeiro ativo abaixo ou abra a marcação completa.',
                de: 'Der mit diesem QR verknüpfte Friseur wurde archiviert oder entfernt. Wähle unten einen aktiven Friseur oder öffne die vollständige Buchung.',
                hi: 'इस QR से जुड़े नाई को हटा दिया गया है। नीचे सक्रिय नाई चुनें या पूर्ण बुकिंग खोलें।',
              })}
            </p>
          </div>

          {mergedTeam.length > 0 && (
            <div className="space-y-2 text-start">
              <div className="text-xs font-black text-slate-800 dark:text-zinc-200">
                {pickLang(lang, {
                  ar: 'الحلاقون النشطون حالياً:',
                  fr: 'Barbiers actifs actuellement :',
                  amz: 'ⵉⵎⴽⵕⴰⴹⵏ ⵉⵜⵜⵓⵔⵎⵏ ⵖⵉⵍⴰ:',
                  en: 'Currently Active Barbers:',
                  es: 'Barberos activos ahora:',
                  zh: '当前在职理发师：',
                  pt: 'Barbeiros ativos atualmente:',
                  de: 'Derzeit aktive Friseure:',
                  hi: 'वर्तमान सक्रिय नाई:',
                })}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {mergedTeam.map((b) => {
                  const bTone = getBarberIdentityTokens(b.id, b.name.ar, b.colorName);
                  return (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => onSelectQrBarber(b.id)}
                      className={`p-3 rounded-xl border text-start flex items-center gap-3 transition-all cursor-pointer hover:shadow-xs ${bTone.cardSurfaceClass} ${bTone.borderLeftClass}`}
                    >
                      <img
                        src={b.avatar}
                        alt={b.name.ar}
                        className="w-10 h-10 rounded-xl object-cover border border-white dark:border-zinc-800 shrink-0"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="font-black text-xs text-slate-900 dark:text-white truncate">
                          {pickLang(lang, b.name)}
                        </div>
                        <div className="text-[11px] text-stone-500 dark:text-zinc-400 truncate">
                          {b.name.fr}
                        </div>
                      </div>
                      <NavArrow className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <button
            type="button"
            onClick={() => onExitToFullBooking()}
            className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-500 text-white font-black text-xs flex items-center justify-center gap-2 cursor-pointer"
          >
            <Scissors className="w-4 h-4" />
            <span>
              {pickLang(lang, {
                ar: 'الانتقال إلى الحجز الكامل',
                fr: 'Ouvrir la réservation complète',
                amz: 'ⵕⵥⵎ ⴰⵙⵉⵀⵍ ⵓⵎⵉⴷ',
                en: 'Open Full Booking Flow',
                es: 'Ir a reserva completa',
                zh: '前往完整预约页面',
                pt: 'Abrir marcação completa',
                de: 'Zur vollständigen Buchung',
                hi: 'पूर्ण बुकिंग पर जाएं',
              })}
            </span>
          </button>
        </div>
      </section>
    );
  }

  const barberTone = getBarberIdentityTokens(
    targetBarber.id,
    targetBarber.name.ar,
    targetBarber.colorName
  );
  const barberDisplayName = pickLang(lang, targetBarber.name);
  const reviewStats = computeBarberReviewStats(targetBarber.id, firestoreReviews);
  const selectedDayMeta =
    upcomingDaysList.find((d) => d.dateStr === date) || upcomingDaysList[0];
  const openCountTodaySelected = dayAvailability.availableSlots.length;
  const busyCountSelected = dayAvailability.slots.filter((s) => !s.available).length;
  const visibleBaseServices = getVisibleBaseServices(shopPricingConfig, selectedBarberProfile);
  const effectiveServiceSummaryText =
    effectiveCartItems.length > 0
      ? `${effectiveCartItems
          .slice(0, 2)
          .map((i) => i.name)
          .join(' + ')}${effectiveCartItems.length > 2 ? ` (+${effectiveCartItems.length - 2})` : ''}`
      : pickLang(lang, {
          ar: 'حلاقة سريعة',
          fr: 'Coupe',
          amz: 'ⵜⴰⴽⵔⴹⴰ',
          en: 'Haircut',
          es: 'Corte',
          zh: '快速理发',
          pt: 'Corte rápido',
          de: 'Haarschnitt',
          hi: 'हेयरकट',
        });

  const chosenBarberWa = normalizeSalonWhatsappDigits(
    targetBarber.whatsappNumber || targetBarber.phone || liveSalonWhatsappDigits
  );

  // 3) Ticket Screen after submission
  if (createdBooking) {
    const serverTsStr = formatServerTimestampCasablanca(
      createdBooking.firestoreServerCreatedAt
    );
    const waConfirmMsg = buildClientTicketWhatsAppMessage(createdBooking, lang);

    return (
      <section className="max-w-2xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-4">
        {createdBooking.status === 'confirmed' ? (
          <div className="p-3.5 rounded-2xl bg-emerald-50 dark:bg-emerald-950/35 border border-emerald-300 dark:border-emerald-500/50 text-center space-y-1">
            <div className="flex items-center justify-center gap-2 text-emerald-800 dark:text-emerald-300 font-black text-sm">
              <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
              <span>
                {pickLang(lang, {
                  ar: 'تم تأكيد الحجز وتسجيله ✓',
                  fr: 'Réservation confirmée ✓',
                  amz: 'ⵉⵜⵜⵓⵙⵏⵜⵎ ⵓⵙⵉⵀⵍ ✓',
                  en: 'Booking Confirmed ✓',
                  es: 'Reserva Confirmada ✓',
                  zh: '预约已确认并保存 ✓',
                  pt: 'Marcação confirmada ✓',
                  de: 'Buchung bestätigt ✓',
                  hi: 'बुकिंग की पुष्टि हो गई ✓',
                })}
              </span>
            </div>
          </div>
        ) : (
          <div className="p-3.5 rounded-2xl bg-amber-50 dark:bg-amber-950/35 border border-amber-300 dark:border-amber-500/50 text-center space-y-1">
            <div className="flex items-center justify-center gap-2 text-amber-900 dark:text-amber-300 font-black text-sm">
              <Clock className="w-5 h-5 text-amber-600 dark:text-amber-400" />
              <span>
                {pickLang(lang, {
                  ar: 'بانتظار موافقة الحلاق',
                  fr: 'En attente de validation du barbier',
                  amz: 'ⵉⵜⵜⵔⴰⵊⵓ ⴰⵙⵏⵜⵎ ⵏ ⵓⵎⴽⵕⴰⴹ',
                  en: 'Pending Barber Approval',
                  es: 'Pendiente de aprobación del barbero',
                  zh: '等待理发师确认',
                  pt: 'A aguardar aprovação do barbeiro',
                  de: 'Wartet auf Bestätigung des Friseurs',
                  hi: 'नाई की स्वीकृति की प्रतीक्षा है',
                })}
              </span>
            </div>
            <p className="text-[11px] text-amber-900/90 dark:text-amber-200/90 font-medium">
              {pickLang(lang, {
                ar: 'تم تسجيل طلبك السريع وهو بانتظار موافقة الحلاق — احتفظ بالتذكرة لمتابعة الموافقة.',
                fr: 'Demande enregistrée en attente d’approbation du barbier.',
                amz: 'ⵉⵜⵜⵓⵣⵎⵎⴻⵎ ⵓⵙⵓⵜⵔ ⵏⵏⴽ — ⵉⵜⵜⵔⴰⵊⵓ ⴰⵙⵏⵜⵎ ⵏ ⵓⵎⴽⵕⴰⴹ.',
                en: 'Quick request saved and pending barber approval — keep your ticket to track live status.',
                es: 'Solicitud guardada y pendiente de aprobación del barbero.',
                zh: '快速预约已保存，正等待理发师确认——请保留凭证以实时追踪状态。',
                pt: 'Pedido guardado e a aguardar aprovação do barbeiro — guarde o bilhete para acompanhar.',
                de: 'Schnellanfrage gespeichert und wartet auf Freigabe — bewahre dein Ticket für den Live-Status auf.',
                hi: 'त्वरित अनुरोध सहेजा गया और नाई की स्वीकृति की प्रतीक्षा है — लाइव स्थिति के लिए टिकट सहेजें।',
              })}
            </p>
          </div>
        )}

        <NotificationStatusBanner
          compact
          lang={lang}
          clientPhone={createdBooking.clientPhone}
          clientName={createdBooking.clientName}
          notifResult={ticketNotifResult}
          onResultChange={(res) => setTicketNotifResult(res)}
        />

        {/* Digital Ticket Pass */}
        <div
          className="p-5 rounded-3xl bg-[#12141B] border-2 shadow-2xl space-y-4 text-start relative overflow-hidden"
          style={{ borderColor: barberTone.accentHex }}
        >
          <div className="h-1.5 -mx-5 -mt-5 mb-3 bg-gradient-to-r from-red-600 via-white to-blue-600" />

          <div className="flex items-center justify-between gap-2 pb-3 border-b border-zinc-800">
            <BrandMark variant="compact" forceLightPlate className="flex-shrink-0" />
            <div className="text-end min-w-0">
              <span className="text-[10px] font-bold uppercase tracking-wider text-amber-400 block truncate">
                {pickLang(lang, {
                  ar: 'تذكرة الحجز السريع • تارودانت',
                  fr: 'Ticket Rapide QR • Taroudant',
                  amz: 'ⴰⵜⵉⴽⵉ QR • ⵜⴰⵔⵓⴷⴰⵏⵜ',
                  en: 'Quick QR Ticket • Taroudant',
                  es: 'Ticket Rápido QR • Taroudant',
                  zh: 'QR快速预约凭证 • 塔鲁丹特',
                  pt: 'Bilhete Rápido QR • Taroudant',
                  de: 'QR-Schnellticket • Taroudant',
                  hi: 'QR त्वरित टिकट • तारूदांत',
                })}
              </span>
              <bdi
                dir="ltr"
                className="mt-1 inline-block px-2.5 py-0.5 rounded-lg text-white font-bold text-[11px] font-mono"
                style={{ backgroundColor: barberTone.accentHex }}
              >
                {createdBooking.ticketNumber}
              </bdi>
            </div>
          </div>

          <div className="flex items-center gap-4 bg-zinc-950/80 p-3.5 rounded-2xl border border-zinc-800">
            {qrCodeDataUrl ? (
              <div className="p-1.5 bg-white rounded-xl flex-shrink-0">
                <img
                  src={qrCodeDataUrl}
                  alt="Ticket QR"
                  className="w-20 h-20 object-contain"
                />
              </div>
            ) : (
              <div className="w-20 h-20 bg-zinc-800 rounded-xl flex items-center justify-center flex-shrink-0">
                <QrCode className="w-8 h-8 text-zinc-500 animate-pulse" />
              </div>
            )}

            <div className="min-w-0 flex-1 space-y-1 text-start">
              <div className="text-xs font-black text-white truncate">
                {createdBooking.barberName}
              </div>
              <div className="text-xs font-bold text-zinc-300 truncate">
                {createdBooking.clientName}
              </div>
              <div className="text-xs text-amber-400 font-semibold flex flex-wrap items-center gap-1">
                <span>📅</span>
                <bdi dir="ltr" className="font-mono tabular-nums">{formatDateDMY(createdBooking.date)}</bdi>
                <span>· ⏰</span>
                {createdBooking.timeSlot === 'FLEXIBLE' ? (
                  <span>
                    {pickLang(lang, {
                      ar: 'مرن',
                      fr: 'Flexible',
                      amz: 'ⵎⵔⵏ',
                      en: 'Flexible',
                      es: 'Flexible',
                      zh: '灵活时间',
                      pt: 'Flexível',
                      de: 'Flexibel',
                      hi: 'लचीला समय',
                    })}
                  </span>
                ) : (
                  <bdi dir="ltr" className="font-mono tabular-nums">{formatTimeHM(createdBooking.timeSlot, timeFormatMode)}</bdi>
                )}
              </div>
              <div className="text-[10px] text-zinc-400 flex flex-wrap items-center gap-1">
                <span>
                  {pickLang(lang, {
                    ar: '🕒 وقت تسجيل الحجز:',
                    fr: '🕒 Enregistré le :',
                    amz: '🕒 ⴰⴽⵓⴷ ⵏ ⵓⵣⵎⵎⴻⵎ:',
                    en: '🕒 Booked at:',
                    es: '🕒 Registrado:',
                    zh: '🕒 预约记录时间：',
                    pt: '🕒 Registado em:',
                    de: '🕒 Gebucht um:',
                    hi: '🕒 बुकिंग समय:',
                  })}
                </span>
                {serverTsStr ? (
                  <bdi dir="ltr" className="font-mono text-zinc-300 font-semibold tabular-nums">
                    {serverTsStr}
                  </bdi>
                ) : (
                  <span className="text-zinc-300 font-semibold">
                    {pickLang(lang, {
                      ar: 'جاري المزامنة...',
                      fr: 'Synchro...',
                      amz: 'ⴰⵙⵎⵙⴰⵙⴰ...',
                      en: 'Syncing...',
                      es: 'Sincronizando...',
                      zh: '同步中...',
                      pt: 'A sincronizar...',
                      de: 'Synchronisiere...',
                      hi: 'सिंक हो रहा है...',
                    })}
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="p-3 bg-zinc-950/60 rounded-xl border border-zinc-800 flex items-center justify-between text-xs">
            <span className="text-zinc-400">
              {pickLang(lang, {
                ar: 'المجموع النهائي:',
                fr: 'Total :',
                amz: 'ⴰⵖⵔⵓⴷ:',
                en: 'Total:',
                es: 'Total:',
                zh: '最终总计：',
                pt: 'Total:',
                de: 'Gesamtbetrag:',
                hi: 'कुल राशि:',
              })}
            </span>
            <bdi dir="ltr" className="text-base font-black text-amber-400 font-mono tabular-nums">
              {createdBooking.finalTotalMAD} MAD
            </bdi>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={handleDownloadTicketPng}
            disabled={isDownloading}
            className="min-h-[46px] py-2.5 px-4 rounded-xl bg-amber-500 hover:bg-amber-400 text-black font-black text-xs flex items-center justify-center gap-2 cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>
              {isDownloading
                ? pickLang(lang, {
                    ar: 'جاري التحميل...',
                    fr: 'Génération...',
                    amz: 'ⴰⵀⵢⵢⵓ...',
                    en: 'Generating...',
                    es: 'Generando...',
                    zh: '生成中...',
                    pt: 'A gerar...',
                    de: 'Wird erstellt...',
                    hi: 'तैयार हो रहा है...',
                  })
                : pickLang(lang, {
                    ar: 'تحميل التذكرة (PNG)',
                    fr: 'Télécharger (PNG)',
                    amz: 'ⴰⴳⵎ (PNG)',
                    en: 'Download Ticket (PNG)',
                    es: 'Descargar (PNG)',
                    zh: '下载凭证 (PNG)',
                    pt: 'Descarregar (PNG)',
                    de: 'Ticket herunterladen (PNG)',
                    hi: 'टिकट डाउनलोड करें (PNG)',
                  })}
            </span>
          </button>

          <a
            href={`https://wa.me/${chosenBarberWa}?text=${encodeURIComponent(waConfirmMsg)}`}
            target="_blank"
            rel="noopener noreferrer"
            className="min-h-[46px] py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex items-center justify-center gap-2"
          >
            <MessageCircle className="w-4 h-4" />
            <span>
              {pickLang(lang, {
                ar: `مراسلة الحلاق (${barberDisplayName})`,
                fr: `WhatsApp (${barberDisplayName})`,
                amz: `WhatsApp (${barberDisplayName})`,
                en: `WhatsApp ${barberDisplayName}`,
                es: `WhatsApp ${barberDisplayName}`,
                zh: `WhatsApp 联系 ${barberDisplayName}`,
                pt: `WhatsApp (${barberDisplayName})`,
                de: `WhatsApp (${barberDisplayName})`,
                hi: `WhatsApp (${barberDisplayName})`,
              })}
            </span>
          </a>
        </div>

        <div className="rounded-2xl border border-stone-200 dark:border-zinc-800 bg-white dark:bg-[#13151B] overflow-hidden">
          <button
            type="button"
            onClick={() => setShowTicketExtras((p) => !p)}
            className="w-full min-h-[44px] px-4 py-2.5 flex items-center justify-between text-xs font-bold text-slate-700 dark:text-zinc-200 cursor-pointer"
          >
            <span>
              {pickLang(lang, {
                ar: 'خيارات التتبع ونسخ الرمز',
                fr: 'Suivi & copie du ticket',
                amz: 'ⴰⴹⴼⴼⵓⵕ ⴷ ⵓⵏⵖⴰⵍ',
                en: 'Tracking & Copy Ticket',
                es: 'Seguimiento y copiar',
                zh: '状态追踪与复制编号',
                pt: 'Acompanhar e copiar bilhete',
                de: 'Tracking & Ticket kopieren',
                hi: 'ट्रैकिंग और टिकट कॉपी',
              })}
            </span>
            <ChevronDown
              className={`w-4 h-4 transition-transform ${showTicketExtras ? 'rotate-180' : ''}`}
            />
          </button>

          {showTicketExtras && (
            <div className="p-3 pt-0 border-t border-stone-100 dark:border-zinc-800 grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
              <button
                type="button"
                onClick={() => onOpenTrackBooking(createdBooking.ticketNumber)}
                className="min-h-[40px] px-3 py-2 rounded-xl bg-stone-100 dark:bg-zinc-900 font-bold text-slate-900 dark:text-white flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Ticket className="w-3.5 h-3.5 text-amber-600" />
                <span>
                  {pickLang(lang, {
                    ar: 'تتبع حالة الحجز الآن',
                    fr: 'Suivre ma réservation',
                    amz: 'ⴹⴼⵕ ⴰⵙⵉⵀⵍ',
                    en: 'Track Live Status',
                    es: 'Seguir reserva',
                    zh: '立即追踪预约状态',
                    pt: 'Acompanhar estado agora',
                    de: 'Live-Status verfolgen',
                    hi: 'लाइव स्थिति ट्रैक करें',
                  })}
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  void safeCopyToClipboard(createdBooking.ticketNumber);
                  setCopiedTicket(true);
                  setTimeout(() => setCopiedTicket(false), 1800);
                }}
                className="min-h-[40px] px-3 py-2 rounded-xl bg-stone-100 dark:bg-zinc-900 font-bold text-slate-900 dark:text-white flex items-center justify-center gap-1.5 cursor-pointer"
              >
                {copiedTicket ? (
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                ) : (
                  <Copy className="w-3.5 h-3.5 text-amber-600" />
                )}
                <span>{copiedTicket ? '✓' : createdBooking.ticketNumber}</span>
              </button>
            </div>
          )}
        </div>

        <NotificationConsentModal
          isOpen={showNotifConsentModal}
          ticketNumber={createdBooking.ticketNumber}
          clientName={createdBooking.clientName}
          clientPhone={createdBooking.clientPhone}
          lang={lang}
          onClose={() => setShowNotifConsentModal(false)}
          onSubscribed={(granted) => {
            setTicketNotifResult((prev) =>
              prev ? { ...prev, granted, permission: granted ? 'granted' : 'denied' } : prev
            );
          }}
        />
      </section>
    );
  }

  // 4) Single-Screen Quick QR Booking + Live Open vs. Booked Slots View
  return (
    <section className="max-w-2xl mx-auto px-4 sm:px-6 py-5 sm:py-8 space-y-4">
      {/* Compact Barber Header Plate */}
      <div
        className={`rounded-2xl border overflow-hidden shadow-xs ${barberTone.cardSurfaceClass} ${barberTone.borderLeftClass}`}
      >
        <div className="p-3.5 sm:p-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src={targetBarber.avatar}
              alt={barberDisplayName}
              className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl object-cover border-2 border-white dark:border-zinc-800 shadow-xs shrink-0"
            />
            <div className="min-w-0 space-y-0.5">
              <div className="flex items-center gap-1.5 text-[11px] font-bold text-stone-600 dark:text-zinc-300">
                <QrCode className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                <span>
                  {pickLang(lang, {
                    ar: 'حجز مباشر وسريع مع الحلاق',
                    fr: 'Réservation directe avec',
                    amz: 'ⴰⵙⵉⵀⵍ ⵓⵙⵔⵉⴷ ⴰⴽⴷ',
                    en: 'Direct QR Booking With',
                    es: 'Reserva directa con',
                    zh: '直接扫码预约理发师',
                    pt: 'Marcação direta QR com',
                    de: 'Direkte QR-Buchung bei',
                    hi: 'सीधी QR बुकिंग:',
                  })}
                </span>
              </div>
              <h1 className="text-base sm:text-lg font-black text-slate-900 dark:text-white truncate">
                {barberDisplayName}
              </h1>
              <div className="flex items-center gap-2 text-[11px] font-semibold text-stone-600 dark:text-zinc-400">
                <span className="inline-flex items-center gap-1">
                  <Star className="w-3 h-3 text-amber-500 fill-amber-500" />
                  <span className="font-mono tabular-nums">
                    {reviewStats.averageRating > 0 ? reviewStats.averageRating.toFixed(1) : '5.0'}
                  </span>
                </span>
                <span aria-hidden="true">·</span>
                <span className="truncate">{targetBarber.name.fr}</span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onExitToFullBooking(targetBarber.id)}
            className="min-h-[38px] px-3 py-1.5 rounded-xl bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-700 text-[11px] font-bold text-slate-700 dark:text-zinc-200 hover:border-amber-400 flex items-center gap-1 cursor-pointer shrink-0"
          >
            <Scissors className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
            <span>
              {pickLang(lang, {
                ar: 'الحجز الكامل',
                fr: 'Complet',
                amz: 'ⵓⵎⵉⴷ',
                en: 'Full View',
                es: 'Completo',
                zh: '完整视图',
                pt: 'Vista completa',
                de: 'Vollansicht',
                hi: 'पूर्ण बुकिंग',
              })}
            </span>
          </button>
        </div>
      </div>

      {/* Calm In-View Barber Switcher (Preserves Client Progress & Services) */}
      {mergedTeam.length > 1 && (
        <div className="rounded-2xl bg-white dark:bg-[#13151B] border border-stone-200 dark:border-zinc-800 p-3 shadow-xs space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
            <span className="font-black text-slate-800 dark:text-zinc-200 flex items-center gap-1.5">
              <Users className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
              <span>
                {pickLang(lang, {
                  ar: 'تبديل الحلاق مباشرة (يُحفظ الاسم والاختيارات):',
                  fr: 'Changer de barbier ici (infos conservées) :',
                  amz: 'ⵙⵏⴼⵍ ⴰⵎⴽⵕⴰⴹ ⴷⴰ (ⵜⵉⵏⴰⴼⵓⵜⵉⵏ ⵜⵜⵓⵃⴹⴰⵏⵜ):',
                  en: 'Switch Barber Here (Keeps Your Inputs):',
                  es: 'Cambiar barbero aquí (mantiene tus datos):',
                  zh: '直接切换理发师（保留已填信息）：',
                  pt: 'Mudar barbeiro aqui (mantém dados):',
                  de: 'Friseur hier wechseln (Daten bleiben):',
                  hi: 'यहीं नाई बदलें (विवरण सुरक्षित रहेगा):',
                })}
              </span>
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {crossBarberDaySummary.map(({ barber, tone, displayName, availability, openCount }) => {
              const isCurrent = barber.id === targetBarber.id;
              const shortLabel = displayName.split(' ')[0] || displayName;
              return (
                <button
                  key={barber.id}
                  type="button"
                  onClick={() => handleInViewSwitchBarber(barber.id)}
                  className={`min-h-[42px] px-2.5 py-2 rounded-xl border text-start flex items-center justify-between gap-1.5 transition-all cursor-pointer ${
                    isCurrent
                      ? `${tone.activeTabClass} shadow-xs`
                      : `${tone.cardSurfaceClass} hover:border-amber-400 text-slate-800 dark:text-zinc-200`
                  }`}
                >
                  <span className="flex items-center gap-1.5 min-w-0">
                    <span
                      className={`w-2 h-2 rounded-full shrink-0 ${
                        isCurrent ? 'bg-current' : tone.dotClass
                      }`}
                    />
                    <span className="text-xs font-black truncate">{shortLabel}</span>
                  </span>
                  <span
                    className={`text-[10px] font-bold shrink-0 tabular-nums ${
                      isCurrent
                        ? 'opacity-90'
                        : availability.isBarberOffDay || openCount === 0
                        ? 'text-rose-600 dark:text-rose-400'
                        : 'text-emerald-700 dark:text-emerald-400'
                    }`}
                  >
                    {availability.isBarberOffDay
                      ? pickLang(lang, {
                          ar: 'عطلة',
                          fr: 'Off',
                          amz: 'ⵙⵓⵏⴼⵓ',
                          en: 'Off',
                          es: 'Libre',
                          zh: '休',
                          pt: 'Folga',
                          de: 'Frei',
                          hi: 'बंद',
                        })
                      : `${openCount}✓`}
                  </span>
                </button>
              );
            })}
          </div>

          {switchFeedbackMsg && (
            <div className="px-2.5 py-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/35 border border-emerald-200 dark:border-emerald-500/35 text-[11px] font-bold text-emerald-800 dark:text-emerald-300 flex items-center justify-between gap-2">
              <span>{switchFeedbackMsg}</span>
              <button
                type="button"
                onClick={() => setSwitchFeedbackMsg('')}
                className="text-emerald-700 dark:text-emerald-300 font-black px-1 cursor-pointer"
              >
                ×
              </button>
            </div>
          )}
        </div>
      )}

      {/* Live Barber Availability View (Today & Upcoming Days — Open vs. Booked Slots) */}
      <div className="rounded-2xl bg-white dark:bg-[#13151B] border border-stone-200 dark:border-zinc-800 shadow-xs overflow-hidden">
        <div className="p-3.5 sm:p-4 flex items-center justify-between gap-2 border-b border-stone-100 dark:border-zinc-800">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-xs font-black text-slate-900 dark:text-white">
              <CalendarClock className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
              <span>
                {pickLang(lang, {
                  ar: 'الأوقات المفتوحة والمحجوزة',
                  fr: 'Créneaux libres & réservés',
                  amz: 'ⵜⵉⵣⵉ ⵉⵕⵥⵎⵏ ⴷ ⵜⵉⵏⵏⴰ ⵉⵜⵜⵓⵃⵣⴰⵏ',
                  en: 'Live Open vs. Booked Slots',
                  es: 'Turnos libres y ocupados',
                  zh: '实时空档与已约时段',
                  pt: 'Horários livres e ocupados',
                  de: 'Freie & belegte Termine',
                  hi: 'उपलब्ध और बुक किए गए समय',
                })}
              </span>
            </div>
            <div className="text-[11px] font-semibold text-stone-600 dark:text-zinc-400 mt-0.5 flex flex-wrap items-center gap-1.5">
              <span>{selectedDayMeta ? `${selectedDayMeta.dayShort} (${formatDateDMY(selectedDayMeta.dateStr)})` : formatDateDMY(date)}</span>
              <span>·</span>
              {timeSlot ? (
                <span className="font-mono font-black text-emerald-700 dark:text-emerald-400">
                  ⏰ {formatTimeHM(timeSlot, timeFormatMode)} (
                  {pickLang(lang, {
                    ar: 'مختار تلقائياً',
                    fr: 'sélectionné',
                    amz: 'ⵉⵜⵜⵓⵙⵜⵉ',
                    en: 'selected',
                    es: 'elegido',
                    zh: '已自动选择',
                    pt: 'selecionado',
                    de: 'ausgewählt',
                    hi: 'चयनित',
                  })}
                  )
                </span>
              ) : (
                <span className="text-amber-700 dark:text-amber-400 font-bold">
                  {pickLang(lang, {
                    ar: 'لا يوجد وقت شاغر هذا اليوم',
                    fr: 'Aucun créneau libre ce jour',
                    amz: 'ⵓⵔ ⵉⵍⵍⵉ ⵡⴰⴽⵓⴷ ⴰⵙⵙ ⴰ',
                    en: 'No open slots on this day',
                    es: 'Sin turnos este día',
                    zh: '当日已无空闲时段',
                    pt: 'Sem horários livres neste dia',
                    de: 'Keine freien Termine an diesem Tag',
                    hi: 'इस दिन कोई खाली समय नहीं है',
                  })}
                </span>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={() => setIsSlotsGridOpen((p) => !p)}
            aria-expanded={isSlotsGridOpen}
            className="min-h-[38px] px-3 py-1.5 rounded-xl bg-stone-100 dark:bg-zinc-900 hover:bg-stone-200/80 dark:hover:bg-zinc-800 border border-stone-200 dark:border-zinc-700 text-[11px] font-bold text-slate-800 dark:text-zinc-200 flex items-center gap-1 cursor-pointer shrink-0"
          >
            <span>
              {isSlotsGridOpen
                ? pickLang(lang, {
                    ar: 'طيّ',
                    fr: 'Réduire',
                    amz: 'ⵙⵙⵏⵇⵙ',
                    en: 'Collapse',
                    es: 'Ocultar',
                    zh: '收起',
                    pt: 'Recolher',
                    de: 'Einklappen',
                    hi: 'समेटें',
                  })
                : pickLang(lang, {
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
            </span>
            <ChevronDown
              className={`w-3.5 h-3.5 transition-transform ${isSlotsGridOpen ? 'rotate-180' : ''}`}
            />
          </button>
        </div>

        {isSlotsGridOpen && (
          <div className="p-3.5 sm:p-4 space-y-3">
            {/* Today + Upcoming Days Horizontal Strip */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
              {upcomingDaysList.map((dayItem) => {
                const isSelected = date === dayItem.dateStr;
                const openCount = dayItem.availability.isBarberOffDay
                  ? 0
                  : dayItem.availability.availableSlots.length;
                return (
                  <button
                    key={dayItem.dateStr}
                    type="button"
                    onClick={() => {
                      setDate(dayItem.dateStr);
                      setHasPickedSlotManually(true);
                      setInspectedBusySlot(null);
                      if (dayItem.availability.availableSlots.length > 0) {
                        setTimeSlot(dayItem.availability.availableSlots[0]);
                      } else {
                        setTimeSlot('');
                      }
                      setFieldErrors((p) => ({ ...p, timeSlot: undefined }));
                    }}
                    className={`min-h-[46px] min-w-[78px] px-2.5 py-1.5 rounded-xl border text-center flex flex-col items-center justify-center transition-all cursor-pointer shrink-0 ${
                      isSelected
                        ? 'bg-amber-600 text-white border-amber-600 shadow-xs'
                        : 'bg-stone-50 dark:bg-zinc-900 border-stone-200 dark:border-zinc-800 text-slate-800 dark:text-zinc-200 hover:border-amber-400'
                    }`}
                  >
                    <span className="text-[11px] font-black leading-tight">{dayItem.dayShort}</span>
                    <span
                      dir="ltr"
                      className={`text-[10px] font-mono tabular-nums ${
                        isSelected ? 'text-amber-100' : 'text-stone-500 dark:text-zinc-400'
                      }`}
                    >
                      {dayItem.dayNum}
                    </span>
                    <span
                      className={`text-[9px] font-bold mt-0.5 ${
                        isSelected
                          ? 'text-white'
                          : openCount > 0
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-rose-600 dark:text-rose-400'
                      }`}
                    >
                      {dayItem.availability.isBarberOffDay
                        ? pickLang(lang, {
                            ar: 'عطلة',
                            fr: 'Repos',
                            amz: 'ⴰⵙⵓⵏⴼⵓ',
                            en: 'Off',
                            es: 'Libre',
                            zh: '休息',
                            pt: 'Folga',
                            de: 'Frei',
                            hi: 'अवकाश',
                          })
                        : `${openCount} ${pickLang(lang, {
                            ar: 'متاح',
                            fr: 'libres',
                            amz: 'ⵉⵕⵥⵎⵏ',
                            en: 'open',
                            es: 'libres',
                            zh: '空档',
                            pt: 'livres',
                            de: 'frei',
                            hi: 'खाली',
                          })}`}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Semantic Legend (Icon + Text, Never Color-Only) */}
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-semibold text-stone-600 dark:text-zinc-400 pt-0.5">
              <div className="flex flex-wrap items-center gap-3">
                <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>
                    {pickLang(lang, {
                      ar: `متاح (${openCountTodaySelected})`,
                      fr: `Libre (${openCountTodaySelected})`,
                      amz: `ⵉⵕⵥⵎ (${openCountTodaySelected})`,
                      en: `Open (${openCountTodaySelected})`,
                      es: `Libre (${openCountTodaySelected})`,
                      zh: `可用 (${openCountTodaySelected})`,
                      pt: `Livre (${openCountTodaySelected})`,
                      de: `Frei (${openCountTodaySelected})`,
                      hi: `उपलब्ध (${openCountTodaySelected})`,
                    })}
                  </span>
                </span>
                <span className="inline-flex items-center gap-1 text-stone-500 dark:text-zinc-400">
                  <Lock className="w-3.5 h-3.5" />
                  <span>
                    {pickLang(lang, {
                      ar: `محجوز / مشغول (${busyCountSelected})`,
                      fr: `Réservé / occupé (${busyCountSelected})`,
                      amz: `ⵉⵜⵜⵓⵃⵣⴰ (${busyCountSelected})`,
                      en: `Booked / Busy (${busyCountSelected})`,
                      es: `Ocupado (${busyCountSelected})`,
                      zh: `已约 / 忙碌 (${busyCountSelected})`,
                      pt: `Reservado (${busyCountSelected})`,
                      de: `Gebucht / Belegt (${busyCountSelected})`,
                      hi: `बुक / व्यस्त (${busyCountSelected})`,
                    })}
                  </span>
                </span>
              </div>
              <span className="text-[10px] font-semibold tabular-nums text-stone-500 dark:text-zinc-500 flex-shrink-0">
                {formatDurationMinutes(lang, totalSelectedMinutes, { approx: true, compact: true })}
              </span>
            </div>

            {/* Day Off or Full State vs. Open/Booked Slots Grid */}
            {dayAvailability.isBarberOffDay ? (
              <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-500/40 text-xs text-amber-900 dark:text-amber-200 space-y-2">
                <div className="font-black flex items-center gap-1.5">
                  <Calendar className="w-4 h-4 text-amber-600" />
                  <span>
                    {pickLang(lang, {
                      ar: 'الحلاق في يوم راحة في هذا التاريخ. اختر يوماً آخر أعلاه.',
                      fr: 'Ce barbier est en repos ce jour. Sélectionnez un autre jour ci-dessus.',
                      amz: 'ⴰⵎⴽⵕⴰⴹ ⵉⵍⵍⴰ ⴳ ⵓⵙⵓⵏⴼⵓ ⴰⵙⵙ ⴰ. ⴼⵔⵏ ⴰⵙⵙ ⵢⴰⴹⵏ.',
                      en: 'Barber is off on this date. Pick another day above.',
                      es: 'Barbero libre este día. Elige otro día arriba.',
                      zh: '该理发师当天休息，请在上方选择其他日期。',
                      pt: 'O barbeiro está de folga nesta data. Escolha outro dia acima.',
                      de: 'Der Friseur hat an diesem Tag frei. Wähle oben einen anderen Tag.',
                      hi: 'नाई इस दिन अवकाश पर हैं। ऊपर कोई दूसरा दिन चुनें।',
                    })}
                  </span>
                </div>
              </div>
            ) : dayAvailability.slots.length === 0 ? (
              <div className="p-3.5 rounded-xl bg-stone-50 dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 text-xs text-stone-700 dark:text-zinc-300 space-y-2.5">
                <div className="font-bold">
                  {pickLang(lang, {
                    ar: 'انتهت جميع أوقات الحجز المتاحة لهذا اليوم.',
                    fr: 'Tous les créneaux d’aujourd’hui sont passés.',
                    amz: 'ⴽⵓⵍⵍⵓ ⵜⵉⵣⵉ ⵏ ⵡⴰⵙⵙ ⴰ ⵣⵔⵉⵏⵜ.',
                    en: 'No remaining slots left today.',
                    es: 'No quedan turnos hoy.',
                    zh: '今日所有预约时段已结束。',
                    pt: 'Não restam horários para hoje.',
                    de: 'Für heute sind keine Termine mehr übrig.',
                    hi: 'आज के लिए कोई खाली समय शेष नहीं है।',
                  })}
                </div>
                {earliestAvailableSlot && earliestAvailableSlot.dateStr !== date && (
                  <button
                    type="button"
                    onClick={() => {
                      setDate(earliestAvailableSlot.dateStr);
                      setTimeSlot(earliestAvailableSlot.timeSlot);
                      setHasPickedSlotManually(true);
                    }}
                    className="min-h-[38px] px-3 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-500 text-white font-black text-[11px] inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Zap className="w-3.5 h-3.5" />
                    <span>
                      {pickLang(lang, {
                        ar: `الانتقال لأقرب وقت (${formatDateDMY(earliestAvailableSlot.dateStr)} · ${formatTimeHM(earliestAvailableSlot.timeSlot, timeFormatMode)})`,
                        fr: `Aller au prochain créneau (${formatDateDMY(earliestAvailableSlot.dateStr)} · ${formatTimeHM(earliestAvailableSlot.timeSlot, timeFormatMode)})`,
                        amz: `ⴰⴽⵓⴷ ⵉⵇⵔⴱⵏ (${formatDateDMY(earliestAvailableSlot.dateStr)} · ${formatTimeHM(earliestAvailableSlot.timeSlot, timeFormatMode)})`,
                        en: `Jump to earliest open (${formatDateDMY(earliestAvailableSlot.dateStr)} · ${formatTimeHM(earliestAvailableSlot.timeSlot, timeFormatMode)})`,
                        es: `Ir al próximo (${formatDateDMY(earliestAvailableSlot.dateStr)} · ${formatTimeHM(earliestAvailableSlot.timeSlot, timeFormatMode)})`,
                        zh: `跳至最近可用时段 (${formatDateDMY(earliestAvailableSlot.dateStr)} · ${formatTimeHM(earliestAvailableSlot.timeSlot, timeFormatMode)})`,
                        pt: `Ir para o próximo livre (${formatDateDMY(earliestAvailableSlot.dateStr)} · ${formatTimeHM(earliestAvailableSlot.timeSlot, timeFormatMode)})`,
                        de: `Zum nächsten freien Termin (${formatDateDMY(earliestAvailableSlot.dateStr)} · ${formatTimeHM(earliestAvailableSlot.timeSlot, timeFormatMode)})`,
                        hi: `निकटतम खाली समय पर जाएं (${formatDateDMY(earliestAvailableSlot.dateStr)} · ${formatTimeHM(earliestAvailableSlot.timeSlot, timeFormatMode)})`,
                      })}
                    </span>
                  </button>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                {dayAvailability.slots.map((slot) => {
                  const isSelected = timeSlot === slot.time && slot.available;
                  const isInspectedBusy =
                    !slot.available &&
                    inspectedBusySlot?.date === date &&
                    inspectedBusySlot?.time === slot.time;
                  const isBreak = slot.reason === 'break';
                  return (
                    <button
                      key={slot.time}
                      type="button"
                      onClick={() => {
                        if (!slot.available) {
                          setInspectedBusySlot({
                            date,
                            time: slot.time,
                            reason: slot.reason,
                          });
                          return;
                        }
                        setInspectedBusySlot(null);
                        setTimeSlot(slot.time);
                        setHasPickedSlotManually(true);
                        setFieldErrors((p) => ({ ...p, timeSlot: undefined }));
                      }}
                      title={
                        slot.available
                          ? undefined
                          : pickLang(lang, {
                              ar: 'اضغط لرؤية الحلاقين المتاحين في نفس الساعة أو وقت آخر',
                              fr: 'Touchez pour voir les barbiers libres à cette heure ou un autre créneau',
                              amz: 'ⴰⴷⵔ ⵉ ⵉⵎⴽⵕⴰⴹⵏ ⵉⵕⵥⵎⵏ ⴳ ⵜⵉⵣⵉ ⴰⴷ',
                              en: 'Tap to see barbers open at this time or another free slot',
                              es: 'Toca para ver barberos libres a esta hora u otro turno',
                              zh: '点击查看同时段空余理发师或其他空闲时间',
                              pt: 'Toque para ver barbeiros livres nesta hora ou outro horário',
                              de: 'Tippen für freie Friseure zu dieser Zeit oder andere Termine',
                              hi: 'इस समय उपलब्ध नाई या अन्य खाली समय देखने के लिए टैप करें',
                            })
                      }
                      className={`min-h-[46px] px-2 py-1.5 rounded-xl border text-center flex flex-col items-center justify-center transition-all cursor-pointer ${
                        isSelected
                          ? 'bg-amber-600 border-amber-600 text-white shadow-sm'
                          : isInspectedBusy
                          ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-500 text-amber-900 dark:text-amber-200 ring-2 ring-amber-400/40'
                          : slot.available
                          ? 'bg-emerald-50/70 dark:bg-emerald-950/25 border-emerald-200 dark:border-emerald-500/35 text-emerald-950 dark:text-emerald-200 hover:border-amber-500'
                          : 'bg-stone-100 dark:bg-zinc-900/70 border-stone-200 dark:border-zinc-800 text-stone-500 dark:text-zinc-400 hover:border-amber-400 opacity-90'
                      }`}
                    >
                      <span
                        dir="ltr"
                        className={`text-xs font-mono font-black tabular-nums ${
                          !slot.available ? 'line-through' : ''
                        }`}
                      >
                        {formatTimeHM(slot.time, timeFormatMode)}
                      </span>
                      <span className="inline-flex items-center gap-0.5 text-[9px] font-bold mt-0.5">
                        {slot.available ? (
                          <>
                            <CheckCircle2 className="w-2.5 h-2.5 shrink-0" />
                            <span>
                              {isSelected
                                ? pickLang(lang, {
                                    ar: 'مختار',
                                    fr: 'Choisi',
                                    amz: 'ⵉⵜⵜⵓⵙⵜⵉ',
                                    en: 'Picked',
                                    es: 'Elegido',
                                    zh: '已选',
                                    pt: 'Escolhido',
                                    de: 'Gewählt',
                                    hi: 'चयनित',
                                  })
                                : pickLang(lang, {
                                    ar: 'متاح',
                                    fr: 'Libre',
                                    amz: 'ⵉⵕⵥⵎ',
                                    en: 'Open',
                                    es: 'Libre',
                                    zh: '可用',
                                    pt: 'Livre',
                                    de: 'Frei',
                                    hi: 'उपलब्ध',
                                  })}
                            </span>
                          </>
                        ) : isBreak ? (
                          <>
                            <Coffee className="w-2.5 h-2.5 shrink-0" />
                            <span>
                              {pickLang(lang, {
                                ar: 'استراحة',
                                fr: 'Pause',
                                amz: 'ⴰⵙⵓⵏⴼⵓ',
                                en: 'Break',
                                es: 'Pausa',
                                zh: '休息',
                                pt: 'Pausa',
                                de: 'Pause',
                                hi: 'ब्रेक',
                              })}
                            </span>
                          </>
                        ) : (
                          <>
                            <Lock className="w-2.5 h-2.5 shrink-0" />
                            <span>
                              {pickLang(lang, {
                                ar: 'محجوز · بدائل',
                                fr: 'Occupé · Choix',
                                amz: 'ⵉⵜⵜⵓⵃⵣⴰ',
                                en: 'Booked · Alt',
                                es: 'Ocupado · Alt',
                                zh: '已约 · 看替代',
                                pt: 'Ocupado · Alt',
                                de: 'Belegt · Alt',
                                hi: 'व्यस्त · विकल्प',
                              })}
                            </span>
                          </>
                        )}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            {/* Busy-Slot Alternatives Box (Exact-Time Available Barbers + Other Free Times) */}
            {inspectedBusySlot && (
              <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/35 border border-amber-300 dark:border-amber-500/45 space-y-2.5 text-xs">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                    <div className="font-black text-slate-900 dark:text-white">
                      {pickLang(lang, {
                        ar: `${barberDisplayName} مشغول في الساعة (${inspectedBusySlot.time}) — اختر حلاقاً متاحاً في نفس الوقت أو توقيتاً آخر:`,
                        fr: `${barberDisplayName} est indisponible à ${inspectedBusySlot.time} — choisissez un barbier libre à cette heure ou un autre créneau :`,
                        amz: `${barberDisplayName} ⵉⵜⵜⵓⵃⵣⴰ ⴳ ${inspectedBusySlot.time} — ⴼⵔⵏ ⴰⵎⴽⵕⴰⴹ ⵢⴰⴹⵏ ⵏⵖ ⵜⵉⵣⵉ ⵢⴰⴹⵏ:`,
                        en: `${barberDisplayName} is busy at ${inspectedBusySlot.time} — switch to an open barber at this hour or pick another time:`,
                        es: `${barberDisplayName} está ocupado a las ${inspectedBusySlot.time} — cambia a un barbero libre o elige otra hora:`,
                        zh: `${barberDisplayName} 在 ${inspectedBusySlot.time} 已被占用 — 可一键切换同时段空闲理发师或改选其他时段：`,
                        pt: `${barberDisplayName} está ocupado às ${inspectedBusySlot.time} — mude para um barbeiro livre ou escolha outra hora:`,
                        de: `${barberDisplayName} ist um ${inspectedBusySlot.time} belegt — zu einem freien Friseur wechseln oder andere Zeit wählen:`,
                        hi: `${barberDisplayName} ${inspectedBusySlot.time} बजे व्यस्त हैं — इस समय खाली नाई चुनें या दूसरा समय देखें:`,
                      })}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setInspectedBusySlot(null)}
                    className="px-2 py-0.5 rounded-md bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-700 text-stone-600 dark:text-zinc-300 font-bold cursor-pointer shrink-0"
                  >
                    ×
                  </button>
                </div>

                {availableBarbersAtInspectedSlot.length > 0 ? (
                  <div className="space-y-1.5">
                    <div className="text-[11px] font-bold text-emerald-800 dark:text-emerald-300">
                      {pickLang(lang, {
                        ar: `حلاقون متاحون في (${inspectedBusySlot.time}) — تبديل بنقرة واحدة مع حفظ معلوماتك:`,
                        fr: `Barbiers libres à ${inspectedBusySlot.time} (clic direct, infos conservées) :`,
                        amz: `ⵉⵎⴽⵕⴰⴹⵏ ⵉⵕⵥⵎⵏ ⴳ ${inspectedBusySlot.time}:`,
                        en: `Barbers open at ${inspectedBusySlot.time} (1-tap switch, keeps progress):`,
                        es: `Barberos libres a las ${inspectedBusySlot.time} (1 toque):`,
                        zh: `${inspectedBusySlot.time} 可约理发师（一键切换并保留已填信息）：`,
                        pt: `Barbeiros livres às ${inspectedBusySlot.time} (1 toque):`,
                        de: `Freie Friseure um ${inspectedBusySlot.time} (1 Klick):`,
                        hi: `${inspectedBusySlot.time} पर उपलब्ध नाई (1-टैप स्विच):`,
                      })}
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {availableBarbersAtInspectedSlot.map((alt) => (
                        <button
                          key={alt.barber.id}
                          type="button"
                          onClick={() =>
                            handleInViewSwitchBarber(
                              alt.barber.id,
                              inspectedBusySlot.date,
                              inspectedBusySlot.time
                            )
                          }
                          className={`min-h-[38px] px-3 py-1.5 rounded-xl border font-black text-xs inline-flex items-center gap-1.5 shadow-xs cursor-pointer transition-all ${alt.tone.activeTabClass}`}
                        >
                          <span className="w-2 h-2 rounded-full bg-current shrink-0" />
                          <span>{alt.displayName}</span>
                          <span dir="ltr" className="font-mono opacity-90">
                            · {inspectedBusySlot.time}
                          </span>
                          <Check className="w-3.5 h-3.5" />
                        </button>
                      ))}
                    </div>
                  </div>
                ) : (
                  <p className="text-[11px] font-semibold text-amber-900 dark:text-amber-200">
                    {pickLang(lang, {
                      ar: `جميع الحلاقين مشغولون في الساعة (${inspectedBusySlot.time}). جرّب توقيتاً مفتوحاً أدناه:`,
                      fr: `Tous les barbiers sont pris à ${inspectedBusySlot.time}. Essayez un autre créneau ci-dessous :`,
                      amz: `ⴰⴽⴽⵯ ⵉⵎⴽⵕⴰⴹⵏ ⵜⵜⵓⵃⵣⴰⵏ ⴳ ${inspectedBusySlot.time}. ⴰⵔⵎ ⵜⵉⵣⵉ ⵢⴰⴹⵏ:`,
                      en: `All barbers are busy at ${inspectedBusySlot.time}. Pick another open slot below:`,
                      es: `Todos ocupados a las ${inspectedBusySlot.time}. Elige otra hora abajo:`,
                      zh: `${inspectedBusySlot.time} 所有理发师均已满。请选择下方其他可用时段：`,
                      pt: `Todos os barbeiros estão ocupados às ${inspectedBusySlot.time}. Escolha outro horário abaixo:`,
                      de: `Alle Friseure sind um ${inspectedBusySlot.time} belegt. Wähle eine andere freie Zeit:`,
                      hi: `${inspectedBusySlot.time} पर सभी नाई व्यस्त हैं। नीचे अन्य खाली समय चुनें:`,
                    })}
                  </p>
                )}

                {dayAvailability.availableSlots.length > 0 ? (
                  <div className="pt-1.5 border-t border-amber-200/80 dark:border-amber-500/30 space-y-1.5">
                    <div className="text-[11px] font-bold text-slate-700 dark:text-zinc-300">
                      {pickLang(lang, {
                        ar: `أو اختر وقتاً شاغراً عند ${barberDisplayName}:`,
                        fr: `Ou choisissez une heure libre avec ${barberDisplayName} :`,
                        amz: `ⵏⵖ ⴼⵔⵏ ⵜⵉⵣⵉ ⵉⵕⵥⵎⵏ ⵖⵓⵔ ${barberDisplayName}:`,
                        en: `Or choose an open time with ${barberDisplayName}:`,
                        es: `O elige una hora libre con ${barberDisplayName}:`,
                        zh: `或选择 ${barberDisplayName} 的其他空余时段：`,
                        pt: `Ou escolha outro horário livre com ${barberDisplayName}:`,
                        de: `Oder wähle eine freie Zeit bei ${barberDisplayName}:`,
                        hi: `या ${barberDisplayName} के साथ दूसरा खाली समय चुनें:`,
                      })}
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {dayAvailability.availableSlots.slice(0, 5).map((openTime) => (
                        <button
                          key={`alt-open-${openTime}`}
                          type="button"
                          onClick={() => {
                            setTimeSlot(openTime);
                            setHasPickedSlotManually(true);
                            setInspectedBusySlot(null);
                            setFieldErrors((p) => ({ ...p, timeSlot: undefined }));
                          }}
                          className="min-h-[34px] px-2.5 py-1 rounded-lg bg-white dark:bg-zinc-900 border border-emerald-300 dark:border-emerald-500/40 text-emerald-800 dark:text-emerald-300 font-mono font-black text-[11px] hover:border-amber-500 cursor-pointer"
                          dir="ltr"
                        >
                          {openTime} ✓
                        </button>
                      ))}
                    </div>
                  </div>
                ) : earliestAvailableSlot ? (
                  <div className="pt-1.5 border-t border-amber-200/80 dark:border-amber-500/30">
                    <button
                      type="button"
                      onClick={() => {
                        setDate(earliestAvailableSlot.dateStr);
                        setTimeSlot(earliestAvailableSlot.timeSlot);
                        setHasPickedSlotManually(true);
                        setInspectedBusySlot(null);
                      }}
                      className="min-h-[36px] px-3 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-500 text-white font-black text-[11px] inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Zap className="w-3.5 h-3.5" />
                      <span>
                        {pickLang(lang, {
                          ar: `الانتقال لأقرب وقت متاح (${formatDateDMY(earliestAvailableSlot.dateStr)} · ${formatTimeHM(earliestAvailableSlot.timeSlot, timeFormatMode)})`,
                          fr: `Aller au prochain créneau (${formatDateDMY(earliestAvailableSlot.dateStr)} · ${formatTimeHM(earliestAvailableSlot.timeSlot, timeFormatMode)})`,
                          amz: `ⴰⴽⵓⴷ ⵉⵇⵔⴱⵏ (${formatDateDMY(earliestAvailableSlot.dateStr)} · ${formatTimeHM(earliestAvailableSlot.timeSlot, timeFormatMode)})`,
                          en: `Jump to next free slot (${formatDateDMY(earliestAvailableSlot.dateStr)} · ${formatTimeHM(earliestAvailableSlot.timeSlot, timeFormatMode)})`,
                          es: `Ir al próximo libre (${formatDateDMY(earliestAvailableSlot.dateStr)} · ${formatTimeHM(earliestAvailableSlot.timeSlot, timeFormatMode)})`,
                          zh: `跳至最近可用时段 (${formatDateDMY(earliestAvailableSlot.dateStr)} · ${formatTimeHM(earliestAvailableSlot.timeSlot, timeFormatMode)})`,
                          pt: `Ir para o próximo livre (${formatDateDMY(earliestAvailableSlot.dateStr)} · ${formatTimeHM(earliestAvailableSlot.timeSlot, timeFormatMode)})`,
                          de: `Zum nächsten freien Termin (${formatDateDMY(earliestAvailableSlot.dateStr)} · ${formatTimeHM(earliestAvailableSlot.timeSlot, timeFormatMode)})`,
                          hi: `अगले खाली समय पर जाएं (${formatDateDMY(earliestAvailableSlot.dateStr)} · ${formatTimeHM(earliestAvailableSlot.timeSlot, timeFormatMode)})`,
                        })}
                      </span>
                    </button>
                  </div>
                ) : null}
              </div>
            )}

            {/* Available Barbers on This Date when Chosen Barber Is Off or Completely Full */}
            {(dayAvailability.isBarberOffDay || dayAvailability.availableSlots.length === 0) &&
              availableBarbersOnSelectedDate.length > 0 && (
                <div className="p-3 rounded-xl bg-emerald-50/75 dark:bg-emerald-950/25 border border-emerald-200 dark:border-emerald-500/35 space-y-2 text-xs">
                  <div className="font-black text-emerald-900 dark:text-emerald-200">
                    {pickLang(lang, {
                      ar: 'حلاقون آخرون متاحون في هذا اليوم (اضغط للتبديل مباشرة):',
                      fr: 'Autres barbiers disponibles ce jour (touchez pour changer) :',
                      amz: 'ⵉⵎⴽⵕⴰⴹⵏ ⵢⴰⴹⵏ ⵉⵕⵥⵎⵏ ⴰⵙⵙ ⴰ:',
                      en: 'Other Barbers Open on This Date (1-Tap Switch):',
                      es: 'Otros barberos libres este día (toca para cambiar):',
                      zh: '当天其他可约理发师（点击直接切换）：',
                      pt: 'Outros barbeiros disponíveis nesta data (1 toque):',
                      de: 'Andere freie Friseure an diesem Tag (1 Klick):',
                      hi: 'इस दिन उपलब्ध अन्य नाई (1-टैप स्विच):',
                    })}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {availableBarbersOnSelectedDate.map((alt) => (
                      <button
                        key={`day-alt-${alt.barber.id}`}
                        type="button"
                        onClick={() =>
                          handleInViewSwitchBarber(
                            alt.barber.id,
                            date,
                            alt.firstOpenSlot || undefined
                          )
                        }
                        className={`min-h-[38px] px-3 py-1.5 rounded-xl border font-black text-xs inline-flex items-center gap-1.5 cursor-pointer shadow-xs ${alt.tone.activeTabClass}`}
                      >
                        <span className="w-2 h-2 rounded-full bg-current shrink-0" />
                        <span>{alt.displayName}</span>
                        {alt.firstOpenSlot && (
                          <span dir="ltr" className="font-mono opacity-90">
                            · {alt.firstOpenSlot}
                          </span>
                        )}
                      </button>
                    ))}
                  </div>
                </div>
              )}

            {/* Quick Waitlist Fallback When Day is Full */}
            {!dayAvailability.isBarberOffDay && dayAvailability.availableSlots.length === 0 && (
              <div className="p-3 rounded-xl bg-amber-50/80 dark:bg-amber-950/25 border border-amber-200 dark:border-amber-500/35 flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-bold text-amber-950 dark:text-amber-200">
                  {waitlistSuccess
                    ? pickLang(lang, {
                        ar: 'تم تسجيلك في لائحة الانتظار لهذا اليوم ✓',
                        fr: 'Inscrit en liste d’attente ✓',
                        amz: 'ⵜⴻⵜⵜⵓⵣⵎⵎⴻⵎⴷ ✓',
                        en: 'Registered on waitlist ✓',
                        es: 'En lista de espera ✓',
                        zh: '已加入当天候补名单 ✓',
                        pt: 'Registado na lista de espera ✓',
                        de: 'Auf der Warteliste eingetragen ✓',
                        hi: 'प्रतीक्षा सूची में पंजीकृत ✓',
                      })
                    : pickLang(lang, {
                        ar: 'هذا اليوم ممتلئ — أدخل الاسم والهاتف واضغط للانضمام للائحة الانتظار:',
                        fr: 'Complet ce jour — entrez nom & tél pour la liste d’attente :',
                        amz: 'ⴰⵙⵙ ⴰ ⵉⵜⵜⵓⵃⵣⴰ — ⴽⵛⵎ ⴳ ⵜⵍⴳⴰⵎⵜ ⵏ ⵓⵇⵇⵍ:',
                        en: 'Full today — enter Name & Phone below then join waitlist:',
                        es: 'Día completo — únete a la lista de espera:',
                        zh: '今日已满——请在下方填写姓名和电话并加入候补名单：',
                        pt: 'Dia cheio — insira nome e telefone abaixo e entre na lista de espera:',
                        de: 'Heute voll — Name & Telefon unten eingeben und Warteliste beitreten:',
                        hi: 'आज पूरा बुक है — नीचे नाम और फ़ोन दर्ज कर प्रतीक्षा सूची में जुड़ें:',
                      })}
                </span>
                {!waitlistSuccess && (
                  <button
                    type="button"
                    disabled={waitlistSubmitting}
                    onClick={handleJoinWaitlistQuick}
                    className="min-h-[38px] px-3 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-500 text-white font-black text-[11px] flex items-center gap-1.5 cursor-pointer"
                  >
                    <ListPlus className="w-3.5 h-3.5" />
                    <span>
                      {waitlistSubmitting
                        ? '...'
                        : pickLang(lang, {
                            ar: 'انضم للائحة الانتظار',
                            fr: 'Liste d’attente',
                            amz: 'ⵜⵉⵍⴳⴰⵎⵜ ⵏ ⵓⵇⵇⵍ',
                            en: 'Join Waitlist',
                            es: 'Lista de espera',
                            zh: '加入候补名单',
                            pt: 'Lista de espera',
                            de: 'Warteliste',
                            hi: 'प्रतीक्षा सूची में जुड़ें',
                          })}
                    </span>
                  </button>
                )}
              </div>
            )}

            {fieldErrors.timeSlot && (
              <p className="text-[11px] font-bold text-red-600 dark:text-red-400">
                {fieldErrors.timeSlot}
              </p>
            )}
          </div>
        )}
      </div>

      {/* Ultra-Fast 2-Field Form (Only Name & Phone Required) */}
      <form
        onSubmit={handleQuickSubmit}
        className="rounded-2xl bg-white dark:bg-[#13151B] border border-stone-200 dark:border-zinc-800 p-4 sm:p-5 space-y-4 shadow-xs"
      >
        <div className="flex items-center justify-between gap-2 pb-2 border-b border-stone-100 dark:border-zinc-800">
          <div className="text-xs font-black text-slate-900 dark:text-white flex items-center gap-1.5">
            <User className="w-4 h-4 text-amber-600 dark:text-amber-400" />
            <span>
              {pickLang(lang, {
                ar: 'بيانات الحجز السريع (الاسم والهاتف فقط)',
                fr: 'Vos coordonnées (Nom & Téléphone)',
                amz: 'ⵉⵙⴼⴽⴰ ⵏ ⵓⵙⵉⵀⵍ (ⵉⵙⵎ ⴷ ⵜⵉⵍⵉⴼⵓⵏ)',
                en: 'Quick Info (Name & Phone Only)',
                es: 'Datos rápidos (Nombre y Teléfono)',
                zh: '快速预约信息（仅需姓名和电话）',
                pt: 'Dados rápidos (Nome e Telefone)',
                de: 'Schnellangaben (nur Name & Telefon)',
                hi: 'त्वरित जानकारी (केवल नाम और फ़ोन)',
              })}
            </span>
          </div>

          <button
            type="button"
            onClick={() => setIsReturningLookupOpen(true)}
            className="text-[11px] font-bold text-amber-700 dark:text-amber-400 hover:underline flex items-center gap-1 cursor-pointer"
          >
            <UserCheck className="w-3.5 h-3.5" />
            <span>
              {pickLang(lang, {
                ar: 'زبون مسجل؟',
                fr: 'Déjà client ?',
                amz: 'ⴰⵎⵙⴰⵖ ⴰⵇⴱⵓⵔ?',
                en: 'Returning?',
                es: '¿Cliente?',
                zh: '老客户？',
                pt: 'Já é cliente?',
                de: 'Stammkunde?',
                hi: 'पुराने ग्राहक?',
              })}
            </span>
          </button>
        </div>

        {/* Name & Phone Inputs */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-zinc-300 mb-1">
              {pickLang(lang, {
                ar: 'الاسم الكامل *',
                fr: 'Nom complet *',
                amz: 'ⵉⵙⵎ ⵓⵎⵉⴷ *',
                en: 'Full Name *',
                es: 'Nombre completo *',
                zh: '全名 *',
                pt: 'Nome completo *',
                de: 'Vollständiger Name *',
                hi: 'पूरा नाम *',
              })}
            </label>
            <div className="relative">
              <input
                ref={nameInputRef}
                type="text"
                required
                value={clientName}
                onChange={(e) => {
                  hasManuallyEditedNameRef.current = true;
                  setClientName(e.target.value);
                  if (e.target.value.trim().length >= 2) rememberClientName(e.target.value);
                  setFieldErrors((p) => ({ ...p, clientName: undefined, submit: undefined }));
                }}
                placeholder={pickLang(lang, {
                  ar: 'مثال: محمد أمين',
                  fr: 'Ex: Mohamed Amine',
                  amz: 'ⵎⵓⵃⵎⵎⴰⴷ',
                  en: 'Full name',
                  es: 'Tu nombre',
                  zh: '例如：张三',
                  pt: 'Nome completo',
                  de: 'Vollständiger Name',
                  hi: 'अपना पूरा नाम',
                })}
                className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-stone-50 dark:bg-zinc-950 border border-stone-200 dark:border-zinc-800 text-xs sm:text-sm font-semibold text-slate-900 dark:text-white outline-none focus:border-amber-500"
              />
            </div>
            {fieldErrors.clientName && (
              <p className="text-[11px] font-bold text-red-600 dark:text-red-400 mt-1">
                {fieldErrors.clientName}
              </p>
            )}
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-zinc-300 mb-1">
              {pickLang(lang, {
                ar: 'رقم الهاتف / واتساب *',
                fr: 'Téléphone / WhatsApp *',
                amz: 'ⵜⵉⵍⵉⴼⵓⵏ / WhatsApp *',
                en: 'Phone / WhatsApp *',
                es: 'Teléfono / WhatsApp *',
                zh: '电话 / WhatsApp *',
                pt: 'Telefone / WhatsApp *',
                de: 'Telefon / WhatsApp *',
                hi: 'फ़ोन / WhatsApp *',
              })}
            </label>
            <div className="relative">
              <input
                ref={phoneInputRef}
                type="tel"
                dir="ltr"
                inputMode="tel"
                required
                value={clientPhone}
                onChange={(e) => {
                  setClientPhone(e.target.value);
                  setFieldErrors((p) => ({ ...p, clientPhone: undefined, submit: undefined }));
                }}
                placeholder="06 00 00 00 00"
                className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-stone-50 dark:bg-zinc-950 border border-stone-200 dark:border-zinc-800 text-xs sm:text-sm font-mono font-bold text-slate-900 dark:text-white outline-none focus:border-amber-500"
              />
            </div>
            {fieldErrors.clientPhone && (
              <p className="text-[11px] font-bold text-red-600 dark:text-red-400 mt-1">
                {fieldErrors.clientPhone}
              </p>
            )}
          </div>
        </div>

        {/* Multi-Barber Credit Notice (if outstanding credit exists on phone) */}
        {outstandingPhoneCredit?.hasCredit && (
          <div className="p-3 rounded-xl bg-orange-50 dark:bg-orange-950/40 border border-orange-300 dark:border-orange-500/45 text-xs text-orange-900 dark:text-orange-200 flex items-start justify-between gap-2">
            <div className="flex items-start gap-2 min-w-0">
              <AlertCircle className="w-4 h-4 text-orange-600 dark:text-orange-400 shrink-0 mt-0.5" />
              <div className="min-w-0">
                <div className="font-black">
                  {pickLang(lang, {
                    ar: `كريدي مسجل على هذا الرقم: ${outstandingPhoneCredit.totalOwedMAD} MAD`,
                    fr: `Crédit détecté sur ce numéro : ${outstandingPhoneCredit.totalOwedMAD} MAD`,
                    amz: `ⴰⴽⵔⵉⴷⵉ ⵖⴼ ⵓⵟⵟⵓⵏ ⴰⴷ : ${outstandingPhoneCredit.totalOwedMAD} MAD`,
                    en: `Outstanding balance on phone: ${outstandingPhoneCredit.totalOwedMAD} MAD`,
                    es: `Saldo pendiente en este número: ${outstandingPhoneCredit.totalOwedMAD} MAD`,
                    zh: `该号码当前有未结赊账：${outstandingPhoneCredit.totalOwedMAD} MAD`,
                    pt: `Saldo em aberto neste número: ${outstandingPhoneCredit.totalOwedMAD} MAD`,
                    de: `Offener Kreditbetrag unter dieser Nummer: ${outstandingPhoneCredit.totalOwedMAD} MAD`,
                    hi: `इस नंबर पर बकाया राशि: ${outstandingPhoneCredit.totalOwedMAD} MAD`,
                  })}
                </div>
                <div className="text-[10px] opacity-85">
                  {outstandingPhoneCredit.creditorBreakdowns
                    .map((c) => `${c.creditorLabel}: ${c.amountMAD} MAD`)
                    .join(' · ')}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Active Booking Cap Banner */}
        {hasReachedBookingCap && (
          <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-300 dark:border-rose-500/45 text-rose-900 dark:text-rose-200 text-xs space-y-2">
            <div className="flex items-center gap-2 font-black">
              <Ban className="w-4 h-4 text-rose-600 shrink-0" />
              <span>
                {pickLang(lang, {
                  ar: 'لديك حالياً موعد نشط مسجل على هذا الرقم.',
                  fr: 'Vous avez déjà 1 rendez-vous actif sur ce numéro.',
                  amz: 'ⵜⵍⴰⴷ ⵢⴰⴷ 1 ⵓⵙⵉⵀⴰⵔ ⵉⵕⵥⵎⵏ.',
                  en: 'You already have 1 active booking on this phone.',
                  es: 'Ya tienes 1 reserva activa.',
                  zh: '该号码当前已有1个有效预约。',
                  pt: 'Já tem 1 marcação ativa neste número.',
                  de: 'Du hast bereits 1 aktive Buchung unter dieser Nummer.',
                  hi: 'इस फ़ोन पर पहले से 1 सक्रिय बुकिंग है।',
                })}
              </span>
            </div>
            <button
              type="button"
              onClick={() => onOpenTrackBooking(clientPhone || '')}
              className="w-full min-h-[38px] px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-black text-[11px] flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Ticket className="w-3.5 h-3.5" />
              <span>
                {pickLang(lang, {
                  ar: 'مراجعة أو إلغاء الموعد الحالي',
                  fr: 'Gérer ou annuler le RDV actif',
                  amz: 'ⵥⵕ ⵏⵖ ⵙⵔ ⴰⵙⵉⵀⵍ',
                  en: 'Review or Cancel Active Booking',
                  es: 'Revisar o cancelar cita',
                  zh: '查看或取消当前预约',
                  pt: 'Rever ou cancelar marcação',
                  de: 'Aktive Buchung prüfen oder stornieren',
                  hi: 'वर्तमान बुकिंग देखें या रद्द करें',
                })}
              </span>
            </button>
          </div>
        )}

        {/* Collapsible Services & Price Breakdown ("Hide Until Tapped") */}
        <div className="rounded-xl border border-stone-200 dark:border-zinc-800 bg-stone-50/70 dark:bg-zinc-950/60 overflow-hidden">
          <button
            type="button"
            onClick={() => setIsServicesExpanded((p) => !p)}
            aria-expanded={isServicesExpanded}
            className="w-full min-h-[44px] px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs cursor-pointer hover:bg-stone-100/70 dark:hover:bg-zinc-900/60 transition-colors"
          >
            <div className="flex items-center gap-2 min-w-0">
              <Scissors className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
              <span className="font-bold text-slate-800 dark:text-zinc-200 truncate">
                {effectiveServiceSummaryText}
              </span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <bdi dir="ltr" className="font-mono font-black text-amber-700 dark:text-amber-400 tabular-nums">
                {grandTotal} MAD
              </bdi>
              <ChevronDown
                className={`w-4 h-4 text-stone-500 transition-transform ${
                  isServicesExpanded ? 'rotate-180' : ''
                }`}
              />
            </div>
          </button>

          {isServicesExpanded && (
            <div className="p-3.5 pt-2 border-t border-stone-200 dark:border-zinc-800 space-y-3 text-xs">
              {/* Base Services Grid */}
              <div className="grid grid-cols-2 gap-2">
                {visibleBaseServices.map((srv) => {
                  const selected = selectedServiceIds.includes(srv.id);
                  const price =
                    resolvedEffectivePricing.priceMap[srv.id] ?? srv.basePrice;
                  return (
                    <button
                      key={srv.id}
                      type="button"
                      onClick={() => onToggleServiceId(srv.id)}
                      className={`min-h-[42px] px-2.5 py-2 rounded-xl border text-start flex items-center justify-between gap-1.5 transition-all cursor-pointer ${
                        selected
                          ? 'bg-amber-600 text-white border-amber-600'
                          : 'bg-white dark:bg-zinc-900 border-stone-200 dark:border-zinc-800 text-slate-800 dark:text-zinc-200 hover:border-amber-400'
                      }`}
                    >
                      <span className="font-bold truncate">{pickLang(lang, srv.name)}</span>
                      <bdi dir="ltr" className="font-mono font-black text-[11px] shrink-0 tabular-nums">
                        {price} MAD
                      </bdi>
                    </button>
                  );
                })}
              </div>

              {/* Barber Extra Personal Services */}
              {barberExtraServices.length > 0 && (
                <div className="space-y-1.5">
                  <div className="text-[11px] font-bold text-stone-500 dark:text-zinc-400">
                    {pickLang(lang, {
                      ar: `خدمات خاصة بـ ${barberDisplayName}:`,
                      fr: `Prestations de ${barberDisplayName} :`,
                      amz: `ⵜⵉⵏⴰⴼⵓⵜⵉⵏ ⵏ ${barberDisplayName}:`,
                      en: `${barberDisplayName}’s extra services:`,
                      es: `Servicios de ${barberDisplayName}:`,
                      zh: `${barberDisplayName} 专属附加服务：`,
                      pt: `Serviços extras de ${barberDisplayName}:`,
                      de: `Zusatzleistungen von ${barberDisplayName}:`,
                      hi: `${barberDisplayName} की अतिरिक्त सेवाएं:`,
                    })}
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {barberExtraServices.map((srv) => {
                      const selected = activeExtraSelectedIds.includes(srv.id);
                      const fallbackEn = srv.nameEn || srv.nameFr || srv.nameAr;
                      const label = pickLang(lang, {
                        ar: srv.nameAr,
                        fr: srv.nameFr || fallbackEn,
                        amz: srv.nameAr,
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
                          onClick={() => handleToggleExtraService(srv.id)}
                          className={`min-h-[40px] px-2.5 py-1.5 rounded-xl border text-start flex items-center justify-between gap-1.5 cursor-pointer ${
                            selected
                              ? 'bg-amber-600 text-white border-amber-600'
                              : 'bg-white dark:bg-zinc-900 border-stone-200 dark:border-zinc-800 text-slate-800 dark:text-zinc-200'
                          }`}
                        >
                          <span className="font-bold truncate">{label || srv.nameAr}</span>
                          <bdi dir="ltr" className="font-mono font-black text-[11px] shrink-0">
                            {srv.priceMAD} MAD
                          </bdi>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Visible +10 MAD No-Wait Priority Toggle */}
              {effectiveStandaloneNoWaitRules.length > 0 && onToggleNoWaitRequested && (
                <button
                  type="button"
                  onClick={onToggleNoWaitRequested}
                  className={`w-full min-h-[40px] px-3 py-2 rounded-xl border flex items-center justify-between gap-2 cursor-pointer ${
                    noWaitRequested
                      ? 'bg-amber-50 dark:bg-amber-950/35 border-amber-400 text-amber-950 dark:text-amber-200'
                      : 'bg-white dark:bg-zinc-900 border-stone-200 dark:border-zinc-800 text-slate-700 dark:text-zinc-300'
                  }`}
                >
                  <span className="flex items-center gap-1.5 font-bold">
                    <Zap className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                    <span>
                      {pickLang(lang, {
                        ar: 'أولوية بدون انتظار (اختياري)',
                        fr: 'Priorité sans attente (option)',
                        amz: 'ⴱⵍⴰ ⴰⵇⵇⵍ',
                        en: 'No-Wait Priority (Optional)',
                        es: 'Sin espera (opcional)',
                        zh: '免排队优先服务（可选）',
                        pt: 'Prioridade sem espera (opcional)',
                        de: 'Ohne Wartezeit-Priorität (optional)',
                        hi: 'बिना प्रतीक्षा प्राथमिकता (वैकल्पिक)',
                      })}
                    </span>
                  </span>
                  <bdi dir="ltr" className="font-mono font-black text-amber-700 dark:text-amber-400">
                    +10 MAD {noWaitRequested ? '✓' : ''}
                  </bdi>
                </button>
              )}

              {/* Itemized Price Breakdown */}
              <div className="p-2.5 rounded-xl bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 space-y-1">
                {effectiveCartItems.map((item) => (
                  <div
                    key={item.serviceId}
                    className="flex items-center justify-between text-[11px] text-slate-700 dark:text-zinc-300"
                  >
                    <span className="truncate">{item.name}</span>
                    <bdi dir="ltr" className="font-mono font-bold tabular-nums">
                      {item.finalPrice === 0 ? `🎁 ${getGiftLabel(lang)}` : `${item.finalPrice} MAD`}
                    </bdi>
                  </div>
                ))}
                {effectiveTotalSavings + crmCustomDiscount > 0 && (
                  <div className="flex items-center justify-between text-[11px] font-bold text-emerald-700 dark:text-emerald-400">
                    <span>
                      {pickLang(lang, {
                        ar: 'إجمالي التوفير والباقة:',
                        fr: 'Économie appliquée :',
                        amz: 'ⴰⵙⵙⵏⵇⵙ :',
                        en: 'Savings applied:',
                        es: 'Ahorro aplicado:',
                        zh: '已享优惠与套餐折扣：',
                        pt: 'Poupança aplicada:',
                        de: 'Ersparnis angewendet:',
                        hi: 'लागू बचत:',
                      })}
                    </span>
                    <bdi dir="ltr" className="font-mono tabular-nums">
                      -{effectiveTotalSavings + crmCustomDiscount} MAD
                    </bdi>
                  </div>
                )}
                <div className="pt-1 border-t border-stone-200/70 dark:border-zinc-800/70 flex items-center justify-end text-[10px] font-semibold text-stone-500 dark:text-zinc-400">
                  <span>{getCurrencyBadgeLabel(lang)}</span>
                </div>
              </div>

              {fieldErrors.services && (
                <p className="text-[11px] font-bold text-red-600 dark:text-red-400">
                  {fieldErrors.services}
                </p>
              )}
            </div>
          )}
        </div>

        {/* Collapsible Optional Note & CIH Transfer Receipt ("Hide Until Tapped") */}
        <div className="rounded-xl border border-stone-200 dark:border-zinc-800 bg-stone-50/70 dark:bg-zinc-950/60 overflow-hidden">
          <button
            type="button"
            onClick={() => setIsExtrasExpanded((p) => !p)}
            aria-expanded={isExtrasExpanded}
            className="w-full min-h-[42px] px-3.5 py-2 flex items-center justify-between gap-2 text-[11px] font-bold text-stone-700 dark:text-zinc-300 cursor-pointer"
          >
            <span className="flex items-center gap-1.5">
              <Pencil className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
              <span>
                {pickLang(lang, {
                  ar: 'ملاحظة للحلاق أو دفع بنكي CIH (اختياري)',
                  fr: 'Note au barbier ou reçu CIH (optionnel)',
                  amz: 'ⵜⴰⵏⵏⴰⵢⵜ ⵏⵖ CIH (ⴰⴼⵔⴰⵏ)',
                  en: 'Note or CIH Bank Receipt (Optional)',
                  es: 'Nota o recibo CIH (opcional)',
                  zh: '给理发师留言或上传 CIH 银行回执（可选）',
                  pt: 'Nota ao barbeiro ou comprovativo CIH (opcional)',
                  de: 'Hinweis an den Friseur oder CIH-Beleg (optional)',
                  hi: 'नाई के लिए नोट या CIH बैंक रसीद (वैकल्पिक)',
                })}
              </span>
            </span>
            <ChevronDown
              className={`w-4 h-4 text-stone-500 transition-transform ${
                isExtrasExpanded ? 'rotate-180' : ''
              }`}
            />
          </button>

          {isExtrasExpanded && (
            <div className="p-3.5 pt-2 border-t border-stone-200 dark:border-zinc-800 space-y-2.5 text-xs">
              <textarea
                rows={2}
                maxLength={250}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder={pickLang(lang, {
                  ar: 'مثال: تدريج خفيف من الجوانب...',
                  fr: 'Ex: Dégradé léger sur les côtés...',
                  amz: 'ⵜⴰⵏⵏⴰⵢⵜ ⵉ ⵓⵎⴽⵕⴰⴹ...',
                  en: 'Any preference for your cut...',
                  es: 'Alguna preferencia para tu corte...',
                  zh: '例如：两侧渐变修剪轻一点…',
                  pt: 'Ex: Degradê suave nas laterais...',
                  de: 'z.B. leichter Übergang an den Seiten...',
                  hi: 'जैसे: किनारों पर हल्का फ़ेड...',
                })}
                className="w-full p-2.5 rounded-xl bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 text-xs text-slate-900 dark:text-white outline-none"
              />

              <label className="flex items-center gap-2 text-[11px] font-bold text-slate-700 dark:text-zinc-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={wantCihOnlinePayment}
                  onChange={(e) => setWantCihOnlinePayment(e.target.checked)}
                  className="accent-amber-600 w-4 h-4"
                />
                <span>
                  {pickLang(lang, {
                    ar: 'أريد إرفاق إيصال تحويل بنكي (CIH Bank)',
                    fr: 'Joindre un reçu de virement CIH Bank',
                    amz: 'ⵔⵏⵓ ⵜⴰⵏⴼⵓⵍⵜ CIH',
                    en: 'Attach CIH Bank transfer receipt',
                    es: 'Adjuntar recibo CIH Bank',
                    zh: '附上 CIH 银行转账回执',
                    pt: 'Anexar comprovativo CIH Bank',
                    de: 'CIH Bank-Überweisungsbeleg anhängen',
                    hi: 'CIH बैंक ट्रांसफ़र रसीद संलग्न करें',
                  })}
                </span>
              </label>

              {wantCihOnlinePayment && (
                <div className="p-2.5 rounded-xl bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 space-y-2.5">
                  <div className="flex items-center gap-2">
                    <CihBankLogo className="w-7 h-7 shrink-0" />
                    <div className="min-w-0">
                      <div className="text-[11px] font-black text-slate-900 dark:text-white">
                        {pickLang(lang, {
                          ar: 'التحويل البنكي السريع — CIH Bank',
                          fr: 'Virement bancaire — CIH Bank',
                          amz: 'ⴰⵙⵙⵏⴼⵍ ⵏ ⵓⴱⴰⵏⴽ — CIH Bank',
                          en: 'Bank Transfer — CIH Bank',
                          es: 'Transferencia — CIH Bank',
                          zh: '快速银行转账 — CIH Bank',
                          pt: 'Transferência bancária — CIH Bank',
                          de: 'Banküberweisung — CIH Bank',
                          hi: 'बैंक ट्रांसफ़र — CIH Bank',
                        })}
                      </div>
                      <div className="text-[10px] text-stone-500 dark:text-zinc-400">
                        {pickLang(lang, {
                          ar: 'انسخ البيانات أو اعرض رمز QR ثم أرفق الإيصال (اختياري)',
                          fr: 'Copiez les infos ou affichez le QR puis joignez le reçu',
                          amz: 'ⵏⵖⵍ ⵏⵖ ⵙⴽⵏ QR ⵉⵍⵎⵎⴰ ⵔⵏⵓ ⵜⴰⵏⴼⵓⵍⵜ',
                          en: 'Copy details or view QR, then attach receipt (optional)',
                          es: 'Copia los datos o abre el QR y adjunta el recibo',
                          zh: '复制账号信息或查看二维码，然后上传回执（可选）',
                          pt: 'Copie os dados ou veja o QR e anexe o comprovativo',
                          de: 'Daten kopieren oder QR anzeigen, dann Beleg anhängen',
                          hi: 'विवरण कॉपी करें या QR देखें, फिर रसीद संलग्न करें',
                        })}
                      </div>
                    </div>
                  </div>

                  <CihBankTransferDetails lang={lang} compact />

                  <label className="min-h-[38px] px-3 py-1.5 rounded-lg bg-stone-100 dark:bg-zinc-800 border border-stone-200 dark:border-zinc-700 font-bold text-[11px] flex items-center justify-center gap-1.5 cursor-pointer">
                    <Upload className="w-3.5 h-3.5 text-amber-600" />
                    <span>
                      {cihReceiptName ||
                        pickLang(lang, {
                          ar: 'اختر صورة الإيصال (اختياري)',
                          fr: 'Choisir le reçu (optionnel)',
                          amz: 'ⴼⵔⵏ ⵜⴰⵏⴼⵓⵍⵜ',
                          en: 'Choose receipt image (optional)',
                          es: 'Elegir imagen del recibo',
                          zh: '选择回执图片（可选）',
                          pt: 'Escolher imagem do comprovativo',
                          de: 'Belegbild auswählen (optional)',
                          hi: 'रसीद की छवि चुनें (वैकल्पिक)',
                        })}
                    </span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleCihReceiptUpload}
                      className="sr-only"
                    />
                  </label>
                </div>
              )}
            </div>
          )}
        </div>

        {fieldErrors.submit && (
          <div
            role="alert"
            className="p-3 rounded-xl bg-red-50 dark:bg-red-950/45 border border-red-200 dark:border-red-500/45 text-red-700 dark:text-red-300 text-xs font-bold flex items-center gap-2"
          >
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{fieldErrors.submit}</span>
          </div>
        )}

        {/* Primary 1-Tap Submit */}
        <button
          type="submit"
          disabled={
            isSubmitting ||
            hasReachedBookingCap ||
            isClientBanned ||
            dayAvailability.isBarberOffDay ||
            !timeSlot
          }
          className="w-full min-h-[48px] px-4 py-3 rounded-xl bg-amber-600 hover:bg-amber-500 disabled:opacity-50 disabled:cursor-not-allowed text-white font-black text-xs sm:text-sm flex items-center justify-center gap-2 shadow-sm transition-all cursor-pointer active:scale-[0.99]"
        >
          <Ticket className="w-4 h-4 shrink-0" />
          <span>
            {isSubmitting
              ? pickLang(lang, {
                  ar: 'جاري تسجيل الطلب...',
                  fr: 'Envoi en cours...',
                  amz: 'ⴰⵣⵎⵎⴻⵎ...',
                  en: 'Submitting...',
                  es: 'Enviando...',
                  zh: '正在提交...',
                  pt: 'A enviar...',
                  de: 'Wird gesendet...',
                  hi: 'सबमिट हो रहा है...',
                })
              : pickLang(lang, {
                  ar: `تأكيد الطلب السريع (${timeSlot ? formatTimeHM(timeSlot, timeFormatMode) : '--:--'} · ${grandTotal} MAD)`,
                  fr: `Confirmer rapidement (${timeSlot ? formatTimeHM(timeSlot, timeFormatMode) : '--:--'} · ${grandTotal} MAD)`,
                  amz: `ⵙⵏⵜⵎ ⴰⵙⵉⵀⵍ (${timeSlot ? formatTimeHM(timeSlot, timeFormatMode) : '--:--'} · ${grandTotal} MAD)`,
                  en: `Book Quick Slot (${timeSlot ? formatTimeHM(timeSlot, timeFormatMode) : '--:--'} · ${grandTotal} MAD)`,
                  es: `Confirmar cita (${timeSlot ? formatTimeHM(timeSlot, timeFormatMode) : '--:--'} · ${grandTotal} MAD)`,
                  zh: `确认快速预约 (${timeSlot ? formatTimeHM(timeSlot, timeFormatMode) : '--:--'} · ${grandTotal} MAD)`,
                  pt: `Confirmar marcação rápida (${timeSlot ? formatTimeHM(timeSlot, timeFormatMode) : '--:--'} · ${grandTotal} MAD)`,
                  de: `Schnelltermin buchen (${timeSlot ? formatTimeHM(timeSlot, timeFormatMode) : '--:--'} · ${grandTotal} MAD)`,
                  hi: `त्वरित बुकिंग पुष्टि करें (${timeSlot ? formatTimeHM(timeSlot, timeFormatMode) : '--:--'} · ${grandTotal} MAD)`,
                })}
          </span>
        </button>

        <div className="flex items-center justify-between gap-2 text-[11px] text-stone-500 dark:text-zinc-400">
          <span>
            {pickLang(lang, {
              ar: 'الحالة الأولية: بانتظار موافقة الحلاق',
              fr: 'Statut initial : En attente du barbier',
              amz: 'ⴰⴷⴷⴰⴷ : ⵉⵜⵜⵔⴰⵊⵓ ⴰⵎⴽⵕⴰⴹ',
              en: 'Initial status: Pending barber approval',
              es: 'Estado inicial: Pendiente del barbero',
              zh: '初始状态：等待理发师确认',
              pt: 'Estado inicial: A aguardar o barbeiro',
              de: 'Anfangsstatus: Wartet auf Friseur',
              hi: 'प्रारंभिक स्थिति: नाई की स्वीकृति शेष',
            })}
          </span>
          <a
            href={normalizeSalonTelHref(salonSettings.salonPhone)}
            dir="ltr"
            className="font-mono font-bold hover:text-amber-700 dark:hover:text-amber-400"
          >
            {liveSalonDisplayPhone}
          </a>
        </div>
      </form>

      <ReturningClientLookupModal
        isOpen={isReturningLookupOpen}
        lang={lang}
        liveBookings={liveBookings}
        crmClientsMap={crmClientsMap}
        onClose={() => setIsReturningLookupOpen(false)}
        onRecognized={handleRecognizedLookup}
        onSwitchToFirstTime={() => setIsReturningLookupOpen(false)}
      />
    </section>
  );
};
