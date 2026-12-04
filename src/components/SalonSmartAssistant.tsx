import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CalendarCheck2,
  Clock,
  ExternalLink,
  MapPin,
  MessageCircle,
  Scissors,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { SALON_INFO } from '../data/barbershopData';
import { AppointmentBooking, CaisseBarberId, Language } from '../types';
import { getMergedBarbers, useBarberProfiles } from '../utils/barberProfileStore';
import { useBarberRoster } from '../utils/barberRosterStore';
import {
  addDaysYmd,
  evaluateBarberDayAvailability,
  getLocalTodayString,
  resolveEffectiveBookingHorizonDays,
  useBarberSchedules,
} from '../utils/barberScheduleStore';
import { getTrustedNowDate } from '../utils/trustedTime';
import { fetchAllBookingsOnce, subscribeToBookings } from '../utils/bookingStore';
import { pickLang } from '../utils/i18n';
import {
  formatSalonDisplayPhone,
  normalizeSalonWhatsappDigits,
  useSalonProfileSettings,
} from '../utils/salonSettingsStore';
import {
  getEffectiveBundlesForBarber,
  getVisibleBaseServices,
  resolveEffectiveServicePrices,
  useShopPricingConfig,
} from '../utils/shopPricingStore';
import {
  type AssistantHistoryEntry,
  type AssistantPublicContext,
  buildFollowUpSuggestions,
  buildOwnTicketTrackingReply,
  detectShortReaction,
  FollowUpChipAction,
  getClientPrivacyRefusal,
  isClarificationReplyText,
  isClearlyUnclearQuery,
  isGuidedHaircutFlowTurn,
  isOwnTicketTrackingQuery,
  normalizeArabiziText,
  normalizeAssistantText,
  PreBookingSummary,
  StyleBeardPrefId,
  StyleFaceShapeId,
  StyleHairTypeId,
  StyleLookGoalId,
  StyleSelectionInput,
} from '../utils/assistantLocalGuide';
import {
  ARABIZI_DIGIT_PHONETIC_MAP,
  classifySalonIntents,
  intentDictionary,
  isSensitiveSalonQuery,
  matchConversationalPatternKind,
  matchIntentDictionaryTags,
  resolveConversationalFallback,
  SALON_INTENT_DICTIONARY,
  type SalonIntentId,
  type SalonIntentTag,
} from '../data/salonIntents';
import { ModalPortal } from './ModalPortal';

export { ARABIZI_DIGIT_PHONETIC_MAP, intentDictionary, SALON_INTENT_DICTIONARY };

/**
 * Directly evaluates a client message against the `intentDictionary` phrase map
 * and Darija/Arabizi rules while enforcing strict public-only info boundaries first.
 */
function classifyMessageViaIntentDictionary(rawMessage: string): SalonIntentTag[] {
  if (isSensitiveSalonQuery(rawMessage)) {
    return ['SENSITIVE_BLOCKED'];
  }
  const tags = new Set<SalonIntentTag>(matchIntentDictionaryTags(rawMessage));
  const norm = normalizeAssistantText(rawMessage);
  const aNorm = normalizeArabiziText(rawMessage);
  const directTag = intentDictionary[norm] || intentDictionary[aNorm];
  if (directTag) {
    tags.add(directTag);
  }
  if (tags.has('NEGATION_REACTION')) {
    tags.add('NEGATIVE_REACTION');
  }
  return Array.from(tags);
}

export interface AssistantIntentResolution {
  handled: boolean;
  reply: string;
  guardrailBlocked: boolean;
  suggestions: FollowUpChipAction[];
  intentTag?: SalonIntentTag;
}

/**
 * Builds a proactive, public-data-grounded alternative offer when a user reacts
 * negatively (e.g. "لا", "أوهو", "la", "oho", "بلاش") without triggering a fallback error.
 */
function buildNegativeReactionPublicAlternative(
  rawMessage: string,
  lang: Language,
  publicContext: AssistantPublicContext,
  history: AssistantHistoryEntry[]
): { reply: string; suggestions: FollowUpChipAction[] } {
  const topServices = publicContext.services
    .slice(0, 3)
    .map((s) => `${s.name} (${s.priceMAD} MAD)`)
    .join(' • ');

  const recentModelText =
    history
      .slice()
      .reverse()
      .find((h) => h.role === 'model')?.text || '';
  const normRecentModel = normalizeAssistantText(recentModelText);
  const mentionedBarber = publicContext.barbers.find((b) => {
    const first = normalizeAssistantText(b.name.split(' ')[0]);
    return Boolean(first) && normRecentModel.includes(first);
  });
  const altBarber = mentionedBarber
    ? publicContext.barbers.find(
        (b) => normalizeAssistantText(b.name) !== normalizeAssistantText(mentionedBarber.name)
      )
    : undefined;

  const openRow =
    (altBarber &&
      publicContext.availability.find(
        (r) =>
          normalizeAssistantText(r.barberName) === normalizeAssistantText(altBarber.name) &&
          r.status === 'open' &&
          r.openSlots.length > 0
      )) ||
    publicContext.availability.find((r) => r.status === 'open' && r.openSlots.length > 0);

  const slotHint = openRow
    ? `${openRow.barberName.split(' ')[0]} • ${openRow.dayLabel}: ${openRow.openSlots.slice(0, 2).join(' / ')}`
    : publicContext.shop.hoursSummary;

  let reply = '';
  if (lang === 'fr') {
    const srvLine = topServices ? `\n• Prestations phares : ${topServices}` : '';
    const slotLine = slotHint ? `\n• Autre créneau public libre : ${slotHint}` : '';
    reply =
      `Pas de souci ! 👌 Souhaitez-vous voir nos services et tarifs à la place, ou vérifier un autre créneau disponible ?${srvLine}${slotLine}`;
  } else if (lang === 'en') {
    const srvLine = topServices ? `\n• Popular services: ${topServices}` : '';
    const slotLine = slotHint ? `\n• Next public opening: ${slotHint}` : '';
    reply =
      `No problem at all! 👌 Would you like to see our services instead, or shall we check another available time?${srvLine}${slotLine}`;
  } else if (lang === 'es') {
    const srvLine = topServices ? `\n• Servicios destacados: ${topServices}` : '';
    const slotLine = slotHint ? `\n• Otro turno disponible: ${slotHint}` : '';
    reply =
      `¡Sin problema! 👌 ¿Te gustaría ver nuestros servicios y tarifas en su lugar o prefieres revisar otro horario disponible?${srvLine}${slotLine}`;
  } else if (lang === 'amz') {
    const srvLine = topServices ? `\n• ⵜⵉⵏⴰⴼⵓⵜⵉⵏ: ${topServices}` : '';
    const slotLine = slotHint ? `\n• ⴰⵣⵎⵣ ⵢⴰⴹⵏ ⵢⴰⵔⴰⵏ: ${slotHint}` : '';
    reply =
      `ⵓⵔ ⵉⵍⵍⵉ ⵓⵎⵓⴽⵔⵉⵙ! 👌 ⵜⵔⵉⴷ ⴰⴷ ⵜⵥⵕⴷ ⵜⵉⵏⴰⴼⵓⵜⵉⵏ ⴷ ⵉⵜⵉⴳⵏ, ⵏⵖ ⴰⴷ ⵏⵙⵉⴳⴳⵍ ⴰⴽⵓⴷ ⵢⴰⴹⵏ ⵢⴰⵔⴰⵏ?${srvLine}${slotLine}`;
  } else {
    const srvLine = topServices ? `\n• خدمات متوفرة: ${topServices}` : '';
    const slotLine = slotHint ? `\n• وقت متاح آخر: ${slotHint}` : '';
    reply =
      `ما كاين حتى مشكل خويا! 👌 واش بغيتي تشوف قائمة الخدمات والأثمنة، ولا نشوفو ليك وقت آخر خاوي${altBarber ? ` أو عند ${altBarber.name.split(' ')[0]}` : ''}؟${srvLine}${slotLine}`;
  }

  const suggestions = buildFollowUpSuggestions(rawMessage, reply, lang, publicContext, history);
  return { reply, suggestions };
}

/**
 * Handles high-priority conversational intents directly inside SalonSmartAssistant
 * (privacy guardrails, NEGATIVE_REACTION proactive public alternatives, and AFFIRMATION)
 * before falling back to general handlers or remote AI.
 */
export function handleIntent(params: {
  rawMessage: string;
  dictionaryTags: SalonIntentTag[];
  matchedIntentIds: SalonIntentId[];
  lang: Language;
  publicContext: AssistantPublicContext;
  history: AssistantHistoryEntry[];
  styleSelection?: StyleSelectionInput;
}): AssistantIntentResolution {
  const {
    rawMessage,
    dictionaryTags,
    matchedIntentIds,
    lang,
    publicContext,
    history,
    styleSelection,
  } = params;

  const hasSensitiveIntent =
    dictionaryTags.includes('SENSITIVE_BLOCKED') ||
    matchedIntentIds.some((intentId) => Boolean(SALON_INTENT_DICTIONARY[intentId]?.isSensitive));

  if (
    hasSensitiveIntent ||
    isSensitiveSalonQuery(rawMessage) ||
    (styleSelection?.extraNote && isSensitiveSalonQuery(styleSelection.extraNote))
  ) {
    return {
      handled: true,
      reply: getClientPrivacyRefusal(lang),
      guardrailBlocked: true,
      suggestions: [],
      intentTag: 'SENSITIVE_BLOCKED',
    };
  }

  const shortReaction = detectShortReaction(rawMessage);
  const nonReactionOverrideTags = new Set<SalonIntentTag>([
    'AVAILABILITY_QUERY',
    'BOOKING_REQUEST',
    'HOURS_QUERY',
    'LOCATION_QUERY',
    'PRICING_QUERY',
    'TEAM_QUERY',
    'TICKET_TRACKING',
  ]);
  const nonReactionOverrideIds = new Set<SalonIntentId>([
    'availability_crowd',
    'booking_flow',
    'opening_hours',
    'location',
    'prices_services',
    'barber_team',
    'ticket_tracking',
    'haircut_grooming',
    'contact_phone',
    'quiet_hours',
    'wifi_loyalty',
    'coloring_unlisted',
  ]);
  const hasDomainIntentOverride =
    dictionaryTags.some((tag) => nonReactionOverrideTags.has(tag)) ||
    matchedIntentIds.some((id) => nonReactionOverrideIds.has(id));

  if (
    !hasDomainIntentOverride &&
    (dictionaryTags.includes('NEGATIVE_REACTION') ||
      dictionaryTags.includes('NEGATION_REACTION') ||
      shortReaction === 'negation')
  ) {
    const alternative = buildNegativeReactionPublicAlternative(
      rawMessage,
      lang,
      publicContext,
      history
    );
    return {
      handled: true,
      reply: alternative.reply,
      guardrailBlocked: false,
      suggestions: alternative.suggestions,
      intentTag: 'NEGATIVE_REACTION',
    };
  }

  if (
    !hasDomainIntentOverride &&
    (dictionaryTags.includes('AFFIRMATION') || shortReaction === 'affirmation')
  ) {
    const resolved = resolveConversationalFallback({
      rawMessage,
      lang,
      publicContext,
      history,
      styleSelection,
    });
    return {
      handled: true,
      reply: resolved.reply,
      guardrailBlocked: resolved.guardrailBlocked,
      suggestions: resolved.guardrailBlocked ? [] : resolved.suggestions,
      intentTag: 'AFFIRMATION',
    };
  }

  return {
    handled: false,
    reply: '',
    guardrailBlocked: false,
    suggestions: [],
  };
}

interface SalonSmartAssistantProps {
  hidden?: boolean;
  onOpenBooking: () => void;
  selectedBarberId?: string;
}

type AssistantTab = 'chat' | 'style';

interface ChatMessageItem {
  id: string;
  role: 'user' | 'model';
  text: string;
  guardrailBlocked?: boolean;
  source?: 'ai' | 'local';
  suggestions?: FollowUpChipAction[];
}

function getLocalTodayStr(date = new Date()): string {
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function formatDayLabel(date: Date, offset: number, lang: Language): string {
  if (offset === 0) {
    return pickLang(lang, {
      ar: 'اليوم',
      fr: "Aujourd'hui",
      en: 'Today',
      amz: 'ⴰⵙⵙ-ⴰ',
      es: 'Hoy',
    });
  }
  if (offset === 1) {
    return pickLang(lang, {
      ar: 'غداً',
      fr: 'Demain',
      en: 'Tomorrow',
      amz: 'ⴰⵙⴽⴽⴰ',
      es: 'Mañana',
    });
  }
  const dayNames: Record<number, Record<Language, string>> = {
    0: { ar: 'الأحد', fr: 'Dimanche', en: 'Sunday', amz: 'ⴰⵙⴰⵎⴰⵙ', es: 'Domingo' },
    1: { ar: 'الإثنين', fr: 'Lundi', en: 'Monday', amz: 'ⴰⵢⵏⴰⵙ', es: 'Lunes' },
    2: { ar: 'الثلاثاء', fr: 'Mardi', en: 'Tuesday', amz: 'ⴰⵙⵉⵏⴰⵙ', es: 'Martes' },
    3: { ar: 'الأربعاء', fr: 'Mercredi', en: 'Wednesday', amz: 'ⴰⴽⵕⴰⵙ', es: 'Miércoles' },
    4: { ar: 'الخميس', fr: 'Jeudi', en: 'Thursday', amz: 'ⴰⴽⵡⴰⵙ', es: 'Jueves' },
    5: { ar: 'الجمعة', fr: 'Vendredi', en: 'Friday', amz: 'ⵙⵉⵎⵡⴰⵙ', es: 'Viernes' },
    6: { ar: 'السبت', fr: 'Samedi', en: 'Saturday', amz: 'ⴰⵙⵉⴹⵢⴰⵙ', es: 'Sábado' },
  };
  const d = dayNames[date.getDay()] || dayNames[0];
  return pickLang(lang, d);
}

const FACE_SHAPES = [
  {
    id: 'oval',
    label: { ar: 'بيضاوي (متناسق)', fr: 'Ovale', en: 'Oval', amz: 'ⵓⴳⵍⴰⵢ', es: 'Ovalado' },
  },
  {
    id: 'round',
    label: { ar: 'دائري', fr: 'Rond', en: 'Round', amz: 'ⴰⵎⵣⵡⴰⵔ', es: 'Redondo' },
  },
  {
    id: 'square',
    label: { ar: 'مربع / فك عريض', fr: 'Carré', en: 'Square', amz: 'ⴰⵎⴽⴽⵓⵥ', es: 'Cuadrado' },
  },
  {
    id: 'oblong',
    label: { ar: 'طويل / مستطيل', fr: 'Allongé', en: 'Oblong / Long', amz: 'ⴰⵖⵣⴼⴰⵏ', es: 'Alargado' },
  },
  {
    id: 'heart',
    label: { ar: 'مثلث / جبهة عريضة', fr: 'Triangulaire / Cœur', en: 'Heart / Diamond', amz: 'ⴰⴽⵔⴹⴰⵏ', es: 'Corazón / Diamante' },
  },
  {
    id: 'unsure',
    label: { ar: 'لست متأكداً', fr: 'Je ne sais pas', en: 'Not sure', amz: 'ⵓⵔ ⵙⵙⵉⵏⵖ', es: 'No estoy seguro' },
  },
];

const HAIR_TYPES = [
  {
    id: 'straight',
    label: { ar: 'أملس (رطب)', fr: 'Lisse', en: 'Straight', amz: 'ⵉⵍⵎⵎⴰⵢⵏ', es: 'Liso' },
  },
  {
    id: 'wavy',
    label: { ar: 'متموج (Bouclé خفيف)', fr: 'Ondulé', en: 'Wavy', amz: 'ⵉⵜⵜⵓⵎⵓⵜⵜⵉⵏ', es: 'Ondulado' },
  },
  {
    id: 'curly',
    label: { ar: 'مجعد (Curly)', fr: 'Bouclé / Frisé', en: 'Curly', amz: 'ⵉⴽⵎⵎⴰⵛⵏ', es: 'Rizado' },
  },
  {
    id: 'coarse',
    label: { ar: 'خشن / كثيف', fr: 'Épais / Crépu', en: 'Thick / Coarse', amz: 'ⵉⵇⵇⵓⵔⵏ', es: 'Grueso' },
  },
  {
    id: 'fine',
    label: { ar: 'خفيف / رقيق', fr: 'Fin / Clairsemé', en: 'Fine / Thin', amz: 'ⵉⴼⵙⵙⵓⵙⵏ', es: 'Fino' },
  },
  {
    id: 'short_sides',
    label: { ar: 'قصير حالياً', fr: 'Court actuellement', en: 'Currently Short', amz: 'ⵉⴳⵣⵣⵓⵍⵏ', es: 'Corto ahora' },
  },
];

const BEARD_OPTIONS = [
  {
    id: 'none',
    label: { ar: 'حلق كامل (بدون لحية)', fr: 'Rasé de près', en: 'Clean Shaven', amz: 'ⵡⴰⵔ ⵜⴰⵎⴰⵔⵜ', es: 'Afeitado total' },
  },
  {
    id: 'light_stubble',
    label: { ar: 'لحية خفيفة (طراساج)', fr: 'Barbe courte / 3 jours', en: 'Light Stubble & Line-up', amz: 'ⵜⴰⵎⴰⵔⵜ ⵜⴰⴼⵙⵙⴰⵙⵜ', es: 'Barba corta' },
  },
  {
    id: 'boxed_trimmed',
    label: { ar: 'لحية متوسطة محددة', fr: 'Barbe structurée', en: 'Structured Medium Beard', amz: 'ⵜⴰⵎⴰⵔⵜ ⵜⴰⵏⴰⵎⵎⴰⵙⵜ', es: 'Barba definida' },
  },
  {
    id: 'full_groomed',
    label: { ar: 'لحية كثيفة ومنسقة', fr: 'Barbe longue soignée', en: 'Full Groomed Beard', amz: 'ⵜⴰⵎⴰⵔⵜ ⵉⵖⵣⵣⵉⴼⵏ', es: 'Barba completa' },
  },
];

const LOOK_GOALS = [
  {
    id: 'modern_fade',
    label: { ar: 'تدريج عصري (Taper / Fade)', fr: 'Dégradé moderne (Taper/Fade)', en: 'Modern Taper / Fade', amz: 'ⵜⴰⴽⵔⴹⴰ ⵜⴰⵎⴰⵢⵏⵓⵜ', es: 'Degradado moderno' },
  },
  {
    id: 'classic_clean',
    label: { ar: 'كلاسيكي أنيق للعمل/الدراسة', fr: 'Classique élégant', en: 'Classic & Executive', amz: 'ⴰⴽⵍⴰⵙⵉⴽ ⵉⴼⵓⵍⴽⵉⵏ', es: 'Clásico elegante' },
  },
  {
    id: 'low_maintenance',
    label: { ar: 'عملي وسهل التصفيف يومياً', fr: 'Facile à coiffer', en: 'Low Maintenance', amz: 'ⵉⵙⵔⵅⵓⵏ ⵉ ⵓⵙⵎⵙⴰⵙ', es: 'Fácil de peinar' },
  },
  {
    id: 'vip_occasion',
    label: { ar: 'مناسبة خاصة / عرس + عناية', fr: 'Événement / Mariage + Soin', en: 'Special Occasion & Care', amz: 'ⵜⴰⴼⵓⴳⵍⴰ + ⴰⵙⵓⵊⵊⵉ', es: 'Evento especial + cuidado' },
  },
];

export const SalonSmartAssistant: React.FC<SalonSmartAssistantProps> = ({
  hidden = false,
  onOpenBooking,
  selectedBarberId = 'hassan',
}) => {
  const { lang, isRtl } = useLanguage();
  const salonSettings = useSalonProfileSettings();
  const shopPricingConfig = useShopPricingConfig();
  const roster = useBarberRoster();
  const profilesMap = useBarberProfiles();
  const schedulesMap = useBarberSchedules();

  const [isOpen, setIsOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<AssistantTab>('chat');
  const [bookings, setBookings] = useState<AppointmentBooking[]>([]);
  const [messages, setMessages] = useState<ChatMessageItem[]>([]);
  const [inputValue, setInputValue] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [pendingPreBooking, setPendingPreBooking] = useState<PreBookingSummary | null>(null);

  // Haircut & Grooming Advisor controls
  const [faceShape, setFaceShape] = useState<StyleFaceShapeId>('oval');
  const [hairType, setHairType] = useState<StyleHairTypeId>('wavy');
  const [beardPref, setBeardPref] = useState<StyleBeardPrefId>('light_stubble');
  const [lookGoal, setLookGoal] = useState<StyleLookGoalId>('modern_fade');
  const [styleExtraNote, setStyleExtraNote] = useState<string>('');

  const threadEndRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const mountedRef = useRef(true);
  const activeDelayTimerRef = useRef<number | null>(null);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (activeDelayTimerRef.current !== null) {
        window.clearTimeout(activeDelayTimerRef.current);
        activeDelayTimerRef.current = null;
      }
    };
  }, []);

  // Subscribe to bookings ONLY while the assistant modal is open (for open-slot evaluation, zero PII stored/sent)
  useEffect(() => {
    if (!isOpen) return;
    const unsub = subscribeToBookings((data) => {
      setBookings(data);
    });
    return () => {
      unsub();
    };
  }, [isOpen]);

  // Escape-key modal close & scroll lock parity
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen || activeTab !== 'chat') return;
    const timer = window.setTimeout(() => {
      if (threadEndRef.current && typeof threadEndRef.current.scrollIntoView === 'function') {
        threadEndRef.current.scrollIntoView({ behavior: 'smooth' });
      }
    }, 60);
    return () => window.clearTimeout(timer);
  }, [isOpen, activeTab, messages.length, isLoading]);

  const activeBarbers = useMemo(
    () => getMergedBarbers(profilesMap, roster),
    [profilesMap, roster]
  );

  // Strictly public, PII-free salon context payload for Gemini
  const publicContext = useMemo(() => {
    const trustedNow = getTrustedNowDate();
    const todayDate = getLocalTodayString(trustedNow);
    const currentTimeMorocco = trustedNow.toLocaleTimeString('en-GB', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
      timeZone: 'Africa/Casablanca',
    });

    const refBarberId = (selectedBarberId || 'hassan') as CaisseBarberId;
    const barberProfile = profilesMap[refBarberId] || null;
    const resolvedPrices = resolveEffectiveServicePrices({
      dateStr: todayDate,
      shopConfig: shopPricingConfig,
      barberProfile,
    });

    const visibleServices = getVisibleBaseServices(shopPricingConfig, barberProfile).map((srv) => ({
      name: pickLang(lang, srv.name),
      priceMAD: resolvedPrices.priceMap[srv.id] ?? srv.basePrice,
      durationMinutes: resolvedPrices.durationMap[srv.id] ?? srv.durationMinutes,
      description: pickLang(lang, srv.description),
    }));

    const bundles = getEffectiveBundlesForBarber(shopPricingConfig, barberProfile)
      .filter((b) => b.active !== false)
      .map((b) => ({
        label: pickLang(lang, { ar: b.labelAr, fr: b.labelFr, en: b.labelEn }),
        priceMAD: b.bundlePriceMAD,
      }));

    const barbersSummary = activeBarbers.map((b) => ({
      name: pickLang(lang, b.name),
      specialty: b.specialty ? pickLang(lang, b.specialty) : pickLang(lang, {
        ar: 'حلاقة عصرية وتنسيق اللحية',
        fr: 'Dégradés & Barbe',
        en: 'Fades & Beard Styling',
        amz: 'ⵜⴰⴽⵔⴹⴰ ⴷ ⵜⵎⴰⵔⵜ',
        es: 'Degradados y Barba',
      }),
    }));

    // Build upcoming days up to configured booking horizon using evaluateBarberDayAvailability (zero past slots / zero client PII)
    const effectiveHorizon = resolveEffectiveBookingHorizonDays(salonSettings);
    const availability: Array<{
      date: string;
      dayLabel: string;
      barberName: string;
      status: 'closed_day' | 'barber_off' | 'full' | 'open';
      openSlots: string[];
      bookedSlots: string[];
    }> = [];

    for (let offset = 0; offset <= effectiveHorizon; offset += 1) {
      const dateStr = addDaysYmd(todayDate, offset);
      const [yy, mm, dd] = dateStr.split('-').map(Number);
      const d = new Date(yy, mm - 1, dd, 12, 0, 0);
      const dayLabel = formatDayLabel(d, offset, lang);

      activeBarbers.forEach((barber) => {
        const evalResult = evaluateBarberDayAvailability(
          barber.id,
          dateStr,
          schedulesMap,
          bookings,
          30
        );
        const status: 'closed_day' | 'barber_off' | 'full' | 'open' = evalResult.isSalonClosedDay
          ? 'closed_day'
          : evalResult.isBarberOffDay
          ? 'barber_off'
          : evalResult.availableSlots.length === 0
          ? 'full'
          : 'open';

        const bookedSlots = evalResult.slots
          .filter(
            (s) =>
              !s.available &&
              (s.reason === 'booked' || s.reason === 'break' || s.reason === 'blocked')
          )
          .map((s) => s.time);

        availability.push({
          date: dateStr,
          dayLabel,
          barberName: pickLang(lang, barber.name),
          status,
          openSlots: evalResult.availableSlots,
          bookedSlots,
        });
      });
    }

    const mondayHasAnyOpenBarber = activeBarbers.some((b) => {
      const sched = schedulesMap[b.id];
      if (!sched) return false;
      const customMonday = sched.customWeekdayHours?.['1'];
      if (Array.isArray(customMonday) && customMonday.length > 0 && !sched.offWeekdays.includes(1)) {
        return true;
      }
      return !sched.offWeekdays.includes(1);
    });

    const dynamicHoursSummary = mondayHasAnyOpenBarber
      ? 'جميع الأيام حسب التوقيت المفعّل (بما فيها الإثنين للحلاقين المتاحين) | الأيام العادية: 11:00-13:00 و 16:00-22:00 | الجمعة: 15:00-22:00'
      : 'الإثنين عطلة (إلا إذا تم فتحه في الجدول) | الثلاثاء إلى الخميس والسبت والأحد: 11:00-13:00 و 16:00-22:00 | الجمعة: 15:00-22:00';

    return {
      todayDate,
      currentTimeMorocco,
      shop: {
        name: pickLang(lang, SALON_INFO.name),
        address: pickLang(lang, SALON_INFO.address),
        hoursSummary: dynamicHoursSummary,
        mapsUrl: salonSettings.googleMapsUrl || SALON_INFO.googleMapsDirectionsUrl,
        publicPhone: formatSalonDisplayPhone(salonSettings.salonPhone),
        instagram: SALON_INFO.social.instagramHandle,
        wifiNote: `شبكة الواي فاي للزبناء داخل الصالون: ${SALON_INFO.media.wifiSsid} (كلمة المرور نفسها ${SALON_INFO.media.wifiPassword})`,
        loyaltySummary:
          'برنامج الولاء: كل 5 حجوزات مكتملة برقم الهاتف تمنح خصم 50% أو هدية حلاقة/خدمة حسب إعدادات الصالون.',
        bookingFlowSummary:
          `الحجز عبر الموقع (متاح حتى ${effectiveHorizon} أيام قادمة): أدخل الاسم ورقم الهاتف أولاً، ثم اختر الحلاق والوقت والخدمات واضغط تأكيد، وبعدها تتوصل برقم التذكرة وتقدر تتبع الحالة من زر "تتبع موعدي".`,
      },
      services: visibleServices,
      bundles,
      barbers: barbersSummary,
      availability,
    };
  }, [
    activeBarbers,
    bookings,
    lang,
    profilesMap,
    salonSettings,
    schedulesMap,
    selectedBarberId,
    shopPricingConfig,
  ]);

  const starterChips = useMemo(() => {
    if (lang === 'fr') {
      return [
        { id: 'hours', label: 'Horaires & adresse ?' },
        { id: 'slots', label: 'Créneaux libres aujourd’hui et demain ?' },
        { id: 'prices', label: 'Services & tarifs ?' },
        { id: 'howto', label: 'Comment réserver et suivre mon tour ?' },
        { id: 'cut', label: 'Conseil de coupe selon mon visage' },
      ];
    }
    if (lang === 'en') {
      return [
        { id: 'hours', label: 'Opening hours & directions?' },
        { id: 'slots', label: 'Open slots today & tomorrow?' },
        { id: 'prices', label: 'Services & pricing?' },
        { id: 'howto', label: 'How to book & track my ticket?' },
        { id: 'cut', label: 'Haircut recommendation for my face' },
      ];
    }
    if (lang === 'es') {
      return [
        { id: 'hours', label: '¿Horarios y dirección?' },
        { id: 'slots', label: '¿Turnos libres hoy y mañana?' },
        { id: 'prices', label: '¿Servicios y precios?' },
        { id: 'howto', label: '¿Cómo reservar y seguir mi cita?' },
        { id: 'cut', label: 'Consejo de corte según mi rostro' },
      ];
    }
    if (lang === 'amz') {
      return [
        { id: 'hours', label: 'ⵉⵎⵉⵔⵏ ⴷ ⵓⴷⵖⴰⵔ?' },
        { id: 'slots', label: 'ⵉⵣⵎⴰⵣ ⵢⴰⵔⴰⵏ ⴰⵙⵙ-ⴰ?' },
        { id: 'prices', label: 'ⵜⵉⵏⴰⴼⵓⵜⵉⵏ ⴷ ⵉⵜⵉⴳⵏ?' },
        { id: 'howto', label: 'ⵎⴰⵎⵏⴽ ⴰⴷ ⵃⵊⵣⵖ ⵜⴰⵎⵓⴷⵉⵜ?' },
        { id: 'cut', label: 'ⵜⴰⴽⵔⴹⴰ ⵉⴼⵓⵍⴽⵉⵏ ⵉ ⵡⵓⴷⵎ ⵉⵏⵓ' },
      ];
    }
    return [
      { id: 'hours', label: 'أوقات العمل والعنوان والاتجاهات؟' },
      { id: 'slots', label: 'شنو الأوقات المتاحة اليوم وغداً؟' },
      { id: 'prices', label: 'شنو الخدمات والأثمنة المتوفرة؟' },
      { id: 'howto', label: 'كيفاش نحجز ونتبع الموعد ديالي؟' },
      { id: 'cut', label: 'بغيت نصيحة لقصة مناسبة ليا' },
    ];
  }, [lang]);

  const waitRemainingDelay = useCallback((startedAt: number, minMs = 400) => {
    const elapsed = Date.now() - startedAt;
    const remaining = minMs - elapsed;
    if (remaining <= 0) return Promise.resolve();
    return new Promise<void>((resolve) => {
      if (activeDelayTimerRef.current !== null) {
        window.clearTimeout(activeDelayTimerRef.current);
      }
      activeDelayTimerRef.current = window.setTimeout(() => {
        activeDelayTimerRef.current = null;
        resolve();
      }, remaining);
    });
  }, []);

  const sendMessage = useCallback(
    async (rawText: string, mode: AssistantTab = 'chat', styleSelection?: StyleSelectionInput) => {
      const cleanText = rawText.trim();
      if (!cleanText || isLoading) return;

      const userItem: ChatMessageItem = {
        id: `u-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        role: 'user',
        text: cleanText,
      };

      const historyPayload = messages.slice(-6).map((m) => ({
        role: m.role,
        text: m.text,
      }));

      const startedAt = Date.now();
      setMessages((prev) => [...prev, userItem]);
      setInputValue('');
      setPendingPreBooking(null);
      setActiveTab('chat');
      setIsLoading(true);

      const appendLocalFallback = () => {
        if (!mountedRef.current) return;
        const resolved = resolveConversationalFallback({
          rawMessage: cleanText,
          lang,
          publicContext,
          history: historyPayload,
          styleSelection,
        });
        const safeSuggestions = resolved.guardrailBlocked ? [] : resolved.suggestions;
        setMessages((prev) => [
          ...prev,
          {
            id: `m-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            role: 'model',
            text: resolved.reply,
            guardrailBlocked: resolved.guardrailBlocked,
            source: 'local',
            suggestions: safeSuggestions,
          },
        ]);
      };

      let controller: AbortController | null = null;
      let timeoutId: number | null = null;
      try {
        // Directly classify natural Moroccan Darija dialects & Arabizi ('3', '7', '9', '5', '2')
        // via `intentDictionary` + `SALON_INTENT_DICTIONARY` in salonIntents.ts
        const dictionaryTags = classifyMessageViaIntentDictionary(cleanText);
        const matchedIntentIds = classifySalonIntents(cleanText);
        const hasSensitiveIntent =
          dictionaryTags.includes('SENSITIVE_BLOCKED') ||
          matchedIntentIds.some((intentId) => Boolean(SALON_INTENT_DICTIONARY[intentId]?.isSensitive));

        // Instant deterministic privacy guardrail (never hits remote quota or exposes sensitive/PII data)
        if (
          hasSensitiveIntent ||
          isSensitiveSalonQuery(cleanText) ||
          (styleSelection?.extraNote && isSensitiveSalonQuery(styleSelection.extraNote))
        ) {
          await waitRemainingDelay(startedAt, 400);
          appendLocalFallback();
          return;
        }

        // Local-only client own-ticket tracking (never sends ticket numbers or client phone numbers to remote AI)
        if (mode === 'chat' && isOwnTicketTrackingQuery(cleanText)) {
          let sourceBookings = bookings;
          if (sourceBookings.length === 0) {
            try {
              sourceBookings = await fetchAllBookingsOnce();
              if (mountedRef.current) {
                setBookings(sourceBookings);
              }
            } catch {
              sourceBookings = bookings;
            }
          }
          const tracking = buildOwnTicketTrackingReply(cleanText, lang, sourceBookings);
          if (tracking.handled) {
            await waitRemainingDelay(startedAt, 400);
            if (!mountedRef.current) return;
            const suggestions = tracking.guardrailBlocked
              ? []
              : buildFollowUpSuggestions(
                  cleanText,
                  tracking.reply,
                  lang,
                  publicContext,
                  historyPayload,
                  { topicOverride: 'ticket_tracking' }
                );
            setMessages((prev) => [
              ...prev,
              {
                id: `m-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                role: 'model',
                text: tracking.reply,
                guardrailBlocked: Boolean(tracking.guardrailBlocked),
                source: 'local',
                suggestions,
              },
            ]);
            return;
          }
        }

        const conversationalPattern = matchConversationalPatternKind(cleanText);
        const intentResolution =
          mode === 'chat'
            ? handleIntent({
                rawMessage: cleanText,
                dictionaryTags,
                matchedIntentIds,
                lang,
                publicContext,
                history: historyPayload,
                styleSelection,
              })
            : { handled: false, reply: '', guardrailBlocked: false, suggestions: [] };

        if (intentResolution.handled) {
          await waitRemainingDelay(startedAt, 400);
          if (!mountedRef.current) return;
          setMessages((prev) => [
            ...prev,
            {
              id: `m-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
              role: 'model',
              text: intentResolution.reply,
              guardrailBlocked: intentResolution.guardrailBlocked,
              source: 'local',
              suggestions: intentResolution.guardrailBlocked ? [] : intentResolution.suggestions,
            },
          ]);
          return;
        }

        // Guided step-by-step interactive flow ("بغيت نحسن" -> Barber Choice -> Service Choice -> Live Slots),
        // or clearly unclear messages (only when no conversational or salon intent matches)
        if (
          mode === 'chat' &&
          (isGuidedHaircutFlowTurn(cleanText, historyPayload, publicContext.barbers) ||
            (dictionaryTags.length === 0 &&
              matchedIntentIds.length === 0 &&
              !conversationalPattern &&
              isClearlyUnclearQuery(cleanText, historyPayload, publicContext)))
        ) {
          await waitRemainingDelay(startedAt, 400);
          appendLocalFallback();
          return;
        }

        // Offline local salon guide reply
        if (typeof navigator !== 'undefined' && navigator.onLine === false) {
          await waitRemainingDelay(startedAt, 400);
          appendLocalFallback();
          return;
        }

        if (typeof AbortController !== 'undefined') {
          controller = new AbortController();
          timeoutId = window.setTimeout(() => {
            if (controller) controller.abort();
          }, 25000);
        }

        const res = await fetch('/api/assistant/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            message: cleanText,
            history: historyPayload,
            lang,
            mode,
            styleSelection,
            publicContext,
          }),
          ...(controller ? { signal: controller.signal } : {}),
        });

        let data: {
          reply?: string;
          error?: string;
          errorCode?: string;
          guardrailBlocked?: boolean;
        } = {};
        try {
          data = (await res.json()) as typeof data;
        } catch {
          data = {};
        }

        await waitRemainingDelay(startedAt, 420);
        if (!mountedRef.current) return;

        const replyText = String(data.reply || '').trim();
        if (res.ok && replyText) {
          // If remote AI returned a clarification despite matching an intentDictionary tag,
          // conversational pattern, or salon intent, resolve cleanly via salonIntents.ts
          // before ever showing an "I didn't understand" message.
          if (
            mode === 'chat' &&
            !data.guardrailBlocked &&
            isClarificationReplyText(replyText) &&
            (dictionaryTags.length > 0 || matchedIntentIds.length > 0 || Boolean(conversationalPattern))
          ) {
            appendLocalFallback();
            return;
          }

          const suggestions = data.guardrailBlocked
            ? []
            : buildFollowUpSuggestions(
                cleanText,
                replyText,
                lang,
                publicContext,
                historyPayload
              );
          setMessages((prev) => [
            ...prev,
            {
              id: `m-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
              role: 'model',
              text: replyText,
              guardrailBlocked: Boolean(data.guardrailBlocked),
              source: 'ai',
              suggestions,
            },
          ]);
          return;
        }

        // Seamless, honest local Salon Boumlik conversational guide fallback when remote AI
        // is unconfigured, quota-limited, rate-limited, or returned an empty/non-JSON response.
        appendLocalFallback();
      } catch {
        await waitRemainingDelay(startedAt, 400);
        appendLocalFallback();
      } finally {
        if (timeoutId !== null) window.clearTimeout(timeoutId);
        if (mountedRef.current) {
          setIsLoading(false);
        }
      }
    },
    [bookings, isLoading, lang, messages, publicContext, waitRemainingDelay]
  );

  const handleChatSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void sendMessage(inputValue, 'chat');
  };

  const handleStyleAdvisorSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const faceLabel = pickLang(
      lang,
      FACE_SHAPES.find((f) => f.id === faceShape)?.label || FACE_SHAPES[0].label
    );
    const hairLabel = pickLang(
      lang,
      HAIR_TYPES.find((h) => h.id === hairType)?.label || HAIR_TYPES[0].label
    );
    const beardLabel = pickLang(
      lang,
      BEARD_OPTIONS.find((b) => b.id === beardPref)?.label || BEARD_OPTIONS[0].label
    );
    const goalLabel = pickLang(
      lang,
      LOOK_GOALS.find((g) => g.id === lookGoal)?.label || LOOK_GOALS[0].label
    );
    const noteClean = styleExtraNote.trim();

    let composedPrompt = '';
    if (lang === 'fr') {
      composedPrompt = `Conseil coupe & barbe : Visage (${faceLabel}), Cheveux (${hairLabel}), Barbe (${beardLabel}), Style souhaité (${goalLabel})${noteClean ? `, Note: ${noteClean}` : ''}. Quelles coupes et prestations du salon me conseillez-vous ?`;
    } else if (lang === 'en') {
      composedPrompt = `Haircut & grooming recommendation: Face shape (${faceLabel}), Hair type (${hairLabel}), Beard (${beardLabel}), Goal (${goalLabel})${noteClean ? `, Note: ${noteClean}` : ''}. Which styles and Salon Boumlik services suit me best?`;
    } else if (lang === 'es') {
      composedPrompt = `Consejo de corte y barba: Rostro (${faceLabel}), Cabello (${hairLabel}), Barba (${beardLabel}), Estilo (${goalLabel})${noteClean ? `, Nota: ${noteClean}` : ''}. ¿Qué cortes y servicios me recomiendas?`;
    } else {
      composedPrompt = `بغيت اقتراح قصة وتنسيق مناسب حسب المواصفات ديالي: شكل الوجه (${faceLabel})، نوع الشعر (${hairLabel})، اللحية (${beardLabel})، اللوك المطلوب (${goalLabel})${noteClean ? `، ملاحظة: ${noteClean}` : ''}. شنو القصات وخدمات صالون بومليك المناسبة ليا وعلاش؟`;
    }

    const styleSelection: StyleSelectionInput = {
      faceShape,
      hairType,
      beardPref,
      lookGoal,
      extraNote: noteClean || undefined,
    };

    void sendMessage(composedPrompt, 'style', styleSelection);
  };

  const whatsappHref = useMemo(() => {
    const phone = normalizeSalonWhatsappDigits(salonSettings.salonWhatsapp);
    return `https://wa.me/${phone}`;
  }, [salonSettings.salonWhatsapp]);

  const mapsHref = salonSettings.googleMapsUrl || SALON_INFO.googleMapsDirectionsUrl;

  if (hidden) return null;

  const uiText = {
    launcherShort: pickLang(lang, {
      ar: 'مساعد بومليك',
      fr: 'Assistant IA',
      en: 'Smart Help',
      amz: 'ⴰⵎⴰⵡⴰⵙ',
      es: 'Asistente IA',
    }),
    launcherAria: pickLang(lang, {
      ar: 'فتح مساعد صالون بومليك الذكي',
      fr: 'Ouvrir l’assistant intelligent Salon Boumlik',
      en: 'Open Salon Boumlik Smart Assistant',
      amz: 'ⵕⵥⵎ ⴰⵎⴰⵡⴰⵙ ⵏ ⵙⴰⵍⵓⵏ ⴱⵓⵎⵍⵉⴽ',
      es: 'Abrir asistente inteligente Salon Boumlik',
    }),
    title: pickLang(lang, {
      ar: 'مساعد صالون بومليك الذكي',
      fr: 'Assistant Salon Boumlik',
      en: 'Salon Boumlik Smart Assistant',
      amz: 'ⴰⵎⴰⵡⴰⵙ ⵏ ⵙⴰⵍⵓⵏ ⴱⵓⵎⵍⵉⴽ',
      es: 'Asistente Salon Boumlik',
    }),
    subtitle: pickLang(lang, {
      ar: 'استفسارات الزبناء، الأوقات المفتوحة، واقتراح القصات المناسبة',
      fr: 'Infos clients, créneaux disponibles & conseils de coupe',
      en: 'Client Q&A, open slots & tailored haircut advice',
      amz: 'ⵉⵏⵖⵎⵉⵙⵏ ⵏ ⵉⵎⵣⴷⴰⵖ, ⵉⵣⵎⴰⵣ ⵢⴰⵔⴰⵏ ⴷ ⵓⵙⵜⴰⵢ ⵏ ⵜⴽⵔⴹⴰ',
      es: 'Consultas de clientes, turnos disponibles y consejos de corte',
    }),
    privacyBadge: pickLang(lang, {
      ar: 'مساعد عمومي للزبناء فقط — بدون أي بيانات شخصية للزبناء أو حسابات داخلية',
      fr: 'Assistant public uniquement — aucune donnée privée ni compte interne',
      en: 'Public client assistant only — zero access to private client data or finances',
      amz: 'ⴰⵎⴰⵡⴰⵙ ⴰⴳⴷⵓⴷⴰⵏ ⵖⴰⵙ — ⵡⴰⵔ ⵉⵏⵖⵎⵉⵙⵏ ⵉⵙⵍⵉⴳⵏ',
      es: 'Asistente público solamente — sin acceso a datos privados ni finanzas',
    }),
    tabChat: pickLang(lang, {
      ar: 'الدردشة والاستفسار',
      fr: 'Discussion & Infos',
      en: 'Chat & Q&A',
      amz: 'ⴰⵎⵙⴰⵡⴰⵍ',
      es: 'Chat y Consultas',
    }),
    tabStyle: pickLang(lang, {
      ar: 'مستشار القصة والستايل',
      fr: 'Conseiller Coupe',
      en: 'Haircut Advisor',
      amz: 'ⴰⵙⵜⴰⵢ ⵏ ⵜⴽⵔⴹⴰ',
      es: 'Asesor de Corte',
    }),
    welcomeTitle: pickLang(lang, {
      ar: 'مرحباً بك في صالون بومليك — تارودانت!',
      fr: 'Bienvenue chez Salon Boumlik — Taroudant !',
      en: 'Welcome to Salon Boumlik — Taroudant!',
      amz: 'ⵎⵔⵃⴱⴰ ⴳ ⵙⴰⵍⵓⵏ ⴱⵓⵎⵍⵉⴽ — ⵜⴰⵔⵓⴷⴰⵏⵜ!',
      es: '¡Bienvenido a Salon Boumlik — Taroudant!',
    }),
    welcomeBody: pickLang(lang, {
      ar: 'سولني على أوقات العمل، العنوان، الأثمنة، الأوقات الفارغة للحجز، طريقة استعمال الموقع، أو طلب اقتراح لقصة شعر مناسبة لوجهك وشعرك.',
      fr: 'Posez vos questions sur les horaires, l’adresse, les tarifs, les créneaux disponibles, ou demandez un conseil de coupe adapté.',
      en: 'Ask about opening hours, directions, service prices, open booking slots, how to use the website, or get haircut suggestions.',
      amz: 'ⵙⵇⵙⴰ ⵖⴼ ⵉⵎⵉⵔⵏ ⵏ ⵜⵡⵓⵔⵉ, ⴰⴷⵖⴰⵔ, ⵉⵜⵉⴳⵏ, ⵉⵣⵎⴰⵣ ⵢⴰⵔⴰⵏ ⵏⵖ ⵜⴰⴽⵔⴹⴰ ⵉⴼⵓⵍⴽⵉⵏ.',
      es: 'Pregunta sobre horarios, ubicación, precios, turnos disponibles o pide consejos para tu corte de pelo.',
    }),
    placeholder: pickLang(lang, {
      ar: 'اكتب سؤالك بالدارجة، العربية أو العربيزي (مثلاً: بغيت المرة ديال حسن)...',
      fr: 'Écrivez votre question ici (FR, Darija, Arabizi)...',
      en: 'Type your question here...',
      amz: 'ⴰⵔⴰ ⴰⵙⵇⵙⵉ ⵏⵏⴽ ⴷⴰ...',
      es: 'Escribe tu pregunta aquí...',
    }),
    thinking: pickLang(lang, {
      ar: 'كايكتب / كيحلل...',
      fr: 'Analyse et écriture...',
      en: 'Analyzing & typing...',
      amz: 'ⴰⵙⵍⴰⴹ ⴷ ⵜⵉⵔⵔⴰ...',
      es: 'Analizando y escribiendo...',
    }),
    clearChat: pickLang(lang, {
      ar: 'مسح المحادثة',
      fr: 'Effacer',
      en: 'Clear',
      amz: 'ⵙⴼⴹ',
      es: 'Limpiar',
    }),
    bookNowCta: pickLang(lang, {
      ar: 'احجز موعد الآن',
      fr: 'Réserver maintenant',
      en: 'Book Now',
      amz: 'ⵃⵊⵣ ⴷⵖⵉ',
      es: 'Reservar ahora',
    }),
    barberFinalNote: pickLang(lang, {
      ar: 'تذكير مهم: الاقتراحات إرشادية فقط، والقرار النهائي وتفاصيل القصة يضبطها الحلاق معك مباشرة بعد المعاينة.',
      fr: 'Note : ces suggestions sont indicatives ; la décision finale reste avec votre barbier sur place.',
      en: 'Reminder: these are tailored suggestions—final styling is always refined by your barber in person.',
      amz: 'ⵜⴰⵎⴰⵜⴰⵔⵜ: ⴰⵎⴳⴳⴰⵔⵓ ⵉⴳⴰ ⵜⴰⵖⵜⴰⵙⵜ ⵏ ⵓⵎⵣⵡⴰⵔⵓ ⴳ ⵙⴰⵍⵓⵏ.',
      es: 'Nota: son sugerencias orientativas; el barbero ajustará el corte final en persona.',
    }),
    submitStyleBtn: pickLang(lang, {
      ar: 'اقترح لي القصة المناسبة',
      fr: 'Suggérer ma coupe idéale',
      en: 'Get Haircut Suggestions',
      amz: 'ⴰⵡⵉ ⵜⴰⴽⵔⴹⴰ ⵉⴼⵓⵍⴽⵉⵏ',
      es: 'Sugerir corte ideal',
    }),
  };

  return (
    <>
      {/* Floating Assistant Launcher Button — zero overlap with QuickScrollControl, WhatsApp or mobile bar */}
      <div
        dir="ltr"
        className={`fixed z-40 bottom-[84px] ${
          isRtl ? 'left-3.5' : 'right-3.5'
        } sm:bottom-5 ${
          isRtl ? 'sm:left-auto sm:right-5' : 'sm:right-auto sm:left-5'
        }`}
      >
        <button
          type="button"
          onClick={() => setIsOpen(true)}
          aria-label={uiText.launcherAria}
          title={uiText.title}
          dir={isRtl ? 'rtl' : 'ltr'}
          className="group flex items-center gap-2 px-3.5 py-2.5 rounded-2xl bg-slate-900 hover:bg-slate-800 dark:bg-amber-600 dark:hover:bg-amber-500 active:scale-95 text-white border border-slate-700 dark:border-amber-500 shadow-lg transition-all duration-200 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
        >
          <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-amber-600 dark:bg-amber-700/70 border border-amber-500/50 flex-shrink-0">
            <Sparkles className="w-4 h-4 text-white group-hover:scale-110 transition-transform" />
          </span>
          <span className="text-xs font-black tracking-tight whitespace-nowrap pe-0.5">
            {uiText.launcherShort}
          </span>
        </button>
      </div>

      {/* Solid, Non-Transparent Smart Assistant Modal */}
      {isOpen && (
        <ModalPortal>
          <div
            className="fixed inset-0 z-[65] flex items-end sm:items-center justify-center p-0 sm:p-4 sb-modal-backdrop"
            role="presentation"
            onClick={(e) => {
              if (e.target === e.currentTarget) {
                setIsOpen(false);
              }
            }}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-label={uiText.title}
              dir={isRtl ? 'rtl' : 'ltr'}
              className="w-full sm:max-w-xl h-[90vh] sm:h-[650px] max-h-[92vh] bg-white dark:bg-[#13151B] text-slate-900 dark:text-zinc-100 rounded-t-3xl sm:rounded-3xl border border-stone-200 dark:border-zinc-800 shadow-2xl flex flex-col overflow-hidden"
            >
              {/* Solid Header */}
              <div className="px-4 sm:px-5 py-3.5 bg-stone-50 dark:bg-[#181B23] border-b border-stone-200 dark:border-zinc-800 flex items-center justify-between gap-3 flex-shrink-0">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-2xl bg-amber-600 text-white flex items-center justify-center flex-shrink-0 shadow-sm">
                    <Sparkles className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <h2 className="text-sm sm:text-base font-black text-slate-900 dark:text-white truncate">
                      {uiText.title}
                    </h2>
                    <p className="text-[11px] font-medium text-slate-600 dark:text-zinc-400 truncate">
                      {uiText.subtitle}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 flex-shrink-0">
                  {messages.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setMessages([]);
                        setPendingPreBooking(null);
                      }}
                      title={uiText.clearChat}
                      aria-label={uiText.clearChat}
                      className="h-9 px-2.5 rounded-xl bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-700 text-slate-600 dark:text-zinc-300 hover:bg-stone-100 dark:hover:bg-zinc-800 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">{uiText.clearChat}</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setIsOpen(false)}
                    aria-label="Close"
                    className="w-9 h-9 rounded-xl bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-700 text-slate-700 dark:text-zinc-200 hover:bg-stone-100 dark:hover:bg-zinc-800 flex items-center justify-center cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Privacy Guardrail Strip & Mode Tabs */}
              <div className="px-4 sm:px-5 pt-2.5 pb-2.5 bg-white dark:bg-[#13151B] border-b border-stone-200 dark:border-zinc-800 space-y-2.5 flex-shrink-0">
                <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/70 text-emerald-900 dark:text-emerald-200 text-[11px] font-semibold">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400 flex-shrink-0" />
                  <span className="leading-snug">{uiText.privacyBadge}</span>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setActiveTab('chat')}
                    className={`py-2 px-3 rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 border transition-colors cursor-pointer ${
                      activeTab === 'chat'
                        ? 'bg-amber-600 text-white border-amber-600 shadow-sm'
                        : 'bg-stone-100 dark:bg-zinc-900 text-slate-700 dark:text-zinc-300 border-stone-200 dark:border-zinc-800 hover:bg-stone-200/70 dark:hover:bg-zinc-800'
                    }`}
                  >
                    <MessageCircle className="w-3.5 h-3.5 flex-shrink-0" />
                    <span className="truncate">{uiText.tabChat}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('style')}
                    className={`py-2 px-3 rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 border transition-colors cursor-pointer ${
                      activeTab === 'style'
                        ? 'bg-amber-600 text-white border-amber-600 shadow-sm'
                        : 'bg-stone-100 dark:bg-zinc-900 text-slate-700 dark:text-zinc-300 border-stone-200 dark:border-zinc-800 hover:bg-stone-200/70 dark:hover:bg-zinc-800'
                    }`}
                  >
                    <Scissors className="w-3.5 h-3.5 flex-shrink-0" />
                    <span className="truncate">{uiText.tabStyle}</span>
                  </button>
                </div>
              </div>

              {/* Main Content Area */}
              {activeTab === 'chat' ? (
                <>
                  <div className="flex-1 overflow-y-auto px-4 sm:px-5 py-4 space-y-3 bg-stone-50/70 dark:bg-[#0F1116]">
                    {/* Welcome Card & Quick Starter Chips */}
                    {messages.length === 0 && (
                      <div className="space-y-3">
                        <div className="p-4 rounded-2xl bg-white dark:bg-[#161922] border border-stone-200 dark:border-zinc-800 shadow-xs space-y-2">
                          <h3 className="text-sm font-black text-slate-900 dark:text-white">
                            {uiText.welcomeTitle}
                          </h3>
                          <p className="text-xs leading-relaxed text-slate-700 dark:text-zinc-300">
                            {uiText.welcomeBody}
                          </p>
                        </div>

                        <div className="flex flex-wrap gap-2">
                          {starterChips.map((chip) => (
                            <button
                              key={chip.id}
                              type="button"
                              disabled={isLoading}
                              onClick={() => {
                                if (chip.id === 'cut') {
                                  setActiveTab('style');
                                  return;
                                }
                                void sendMessage(chip.label, 'chat');
                              }}
                              className="min-h-[36px] max-w-full px-3 py-2 rounded-xl bg-white dark:bg-[#161922] hover:bg-amber-50 dark:hover:bg-zinc-800 border border-stone-200 dark:border-zinc-700 text-slate-800 dark:text-zinc-100 text-xs font-bold leading-snug text-start transition-colors cursor-pointer shadow-2xs"
                            >
                              {chip.label}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Message Thread (Strict Safe React Text Rendering + Per-Reply Follow-Up Suggestions) */}
                    {messages.map((msg) => {
                      const isUser = msg.role === 'user';
                      const msgSuggestions =
                        !isUser && !msg.guardrailBlocked && msg.suggestions ? msg.suggestions : [];
                      return (
                        <div key={msg.id} className="space-y-2">
                          <div className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}>
                            <div
                              className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 text-xs sm:text-[13px] leading-relaxed whitespace-pre-line break-words border ${
                                isUser
                                  ? 'bg-amber-600 text-white border-amber-600 font-semibold'
                                  : msg.guardrailBlocked
                                  ? 'bg-stone-100 dark:bg-zinc-900 text-slate-800 dark:text-zinc-200 border-stone-300 dark:border-zinc-700'
                                  : 'bg-white dark:bg-[#161922] text-slate-900 dark:text-zinc-100 border-stone-200 dark:border-zinc-800 shadow-2xs'
                              }`}
                            >
                              <div>{msg.text}</div>
                            </div>
                          </div>

                          {msgSuggestions.length > 0 && (
                            <div className="flex flex-wrap items-center gap-2 pt-0.5 ps-0.5">
                              {msgSuggestions.map((chip, idx) => {
                                if (chip.type === 'open_maps') {
                                  return (
                                    <a
                                      key={`${msg.id}-fu-${idx}`}
                                      href={mapsHref}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="min-h-[34px] max-w-full px-3 py-1.5 rounded-xl bg-white dark:bg-[#161922] hover:bg-amber-50 dark:hover:bg-zinc-800 border border-stone-200 dark:border-zinc-700 text-slate-800 dark:text-zinc-100 text-[11px] font-bold leading-snug text-start inline-flex items-center gap-1.5 shadow-2xs transition-colors"
                                    >
                                      <MapPin className="w-3 h-3 text-amber-600 flex-shrink-0" />
                                      <span>{chip.label}</span>
                                      <ExternalLink className="w-2.5 h-2.5 opacity-60 flex-shrink-0" />
                                    </a>
                                  );
                                }
                                if (chip.type === 'open_booking') {
                                  return (
                                    <button
                                      key={`${msg.id}-fu-${idx}`}
                                      type="button"
                                      onClick={() => {
                                        if (chip.preBookingSummary) {
                                          setPendingPreBooking(chip.preBookingSummary);
                                          return;
                                        }
                                        setIsOpen(false);
                                        onOpenBooking();
                                      }}
                                      className="min-h-[34px] max-w-full px-3 py-1.5 rounded-xl bg-amber-50 dark:bg-amber-950/50 hover:bg-amber-100 dark:hover:bg-amber-900/60 border border-amber-300 dark:border-amber-800 text-amber-900 dark:text-amber-200 text-[11px] font-extrabold leading-snug text-start inline-flex items-center gap-1.5 cursor-pointer shadow-2xs transition-colors"
                                    >
                                      <CalendarCheck2 className="w-3 h-3 text-amber-600 flex-shrink-0" />
                                      <span>{chip.label}</span>
                                    </button>
                                  );
                                }
                                if (chip.type === 'open_style') {
                                  return (
                                    <button
                                      key={`${msg.id}-fu-${idx}`}
                                      type="button"
                                      onClick={() => setActiveTab('style')}
                                      className="min-h-[34px] max-w-full px-3 py-1.5 rounded-xl bg-white dark:bg-[#161922] hover:bg-amber-50 dark:hover:bg-zinc-800 border border-stone-200 dark:border-zinc-700 text-slate-800 dark:text-zinc-100 text-[11px] font-bold leading-snug text-start inline-flex items-center gap-1.5 cursor-pointer shadow-2xs transition-colors"
                                    >
                                      <Scissors className="w-3 h-3 text-amber-600 flex-shrink-0" />
                                      <span>{chip.label}</span>
                                    </button>
                                  );
                                }
                                return (
                                  <button
                                    key={`${msg.id}-fu-${idx}`}
                                    type="button"
                                    disabled={isLoading}
                                    onClick={() => void sendMessage(chip.prompt, 'chat')}
                                    className="min-h-[34px] max-w-full px-3 py-1.5 rounded-xl bg-white dark:bg-[#161922] hover:bg-amber-50 dark:hover:bg-zinc-800 disabled:opacity-50 border border-stone-200 dark:border-zinc-700 text-slate-800 dark:text-zinc-100 text-[11px] font-bold leading-snug text-start inline-flex items-center gap-1.5 cursor-pointer shadow-2xs transition-colors"
                                  >
                                    <Sparkles className="w-3 h-3 text-amber-600 flex-shrink-0" />
                                    <span>{chip.label}</span>
                                  </button>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      );
                    })}

                    {/* Realistic Typing / Analyzing Indicator */}
                    {isLoading && (
                      <div className="flex justify-start" role="status" aria-live="polite">
                        <div className="px-3.5 py-2.5 rounded-2xl bg-white dark:bg-[#161922] border border-stone-200 dark:border-zinc-800 shadow-2xs flex items-center gap-2.5 text-xs font-bold text-slate-700 dark:text-zinc-200">
                          <span className="w-6 h-6 rounded-xl bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800/70 flex items-center justify-center flex-shrink-0">
                            <Sparkles className="w-3.5 h-3.5 text-amber-600 animate-pulse" />
                          </span>
                          <span>{uiText.thinking}</span>
                          <span className="flex items-center gap-1 pt-0.5" aria-hidden="true">
                            <span className="w-1.5 h-1.5 rounded-full bg-amber-600 animate-bounce [animation-delay:0ms]" />
                            <span className="w-1.5 h-1.5 rounded-full bg-amber-600 animate-bounce [animation-delay:150ms]" />
                            <span className="w-1.5 h-1.5 rounded-full bg-amber-600 animate-bounce [animation-delay:300ms]" />
                          </span>
                        </div>
                      </div>
                    )}

                    <div ref={threadEndRef} />
                  </div>

                  {/* Solid Pre-Booking Summary Confirmation Card */}
                  {pendingPreBooking && (
                    <div className="px-3 sm:px-4 pt-3 pb-2 bg-amber-50 dark:bg-[#181B23] border-t border-amber-200 dark:border-amber-800/70 space-y-2 flex-shrink-0 max-h-[38vh] overflow-y-auto">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-black text-slate-900 dark:text-white flex items-center gap-1.5">
                          <CalendarCheck2 className="w-4 h-4 text-amber-600 flex-shrink-0" />
                          <span>
                            {pickLang(lang, {
                              ar: 'ملخص ما قبل الحجز',
                              fr: 'Récapitulatif avant réservation',
                              en: 'Pre-Booking Summary',
                              amz: 'ⴰⵙⴽⴽⵉⵍ ⵏ ⵓⵃⵊⴰⵣ',
                              es: 'Resumen antes de reservar',
                            })}
                          </span>
                        </span>
                        <button
                          type="button"
                          onClick={() => setPendingPreBooking(null)}
                          aria-label="Close summary"
                          className="w-8 h-8 rounded-lg bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-700 text-slate-500 hover:bg-stone-100 dark:hover:bg-zinc-800 flex items-center justify-center cursor-pointer flex-shrink-0"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                      <div className="p-2.5 rounded-xl bg-white dark:bg-[#13151B] border border-stone-200 dark:border-zinc-800 text-[11px] text-slate-800 dark:text-zinc-200 space-y-1">
                        <div>
                          <span className="font-extrabold">
                            {pickLang(lang, { ar: 'الحلاق:', fr: 'Barbier :', en: 'Barber:', amz: 'ⴰⵎⵣⵡⴰⵔⵓ:', es: 'Barbero:' })}{' '}
                          </span>
                          <span>{pendingPreBooking.barberName}</span>
                        </div>
                        {pendingPreBooking.serviceLabel && (
                          <div>
                            <span className="font-extrabold">
                              {pickLang(lang, { ar: 'الخدمة:', fr: 'Prestation :', en: 'Service:', amz: 'ⵜⴰⵏⴰⴼⵓⵜ:', es: 'Servicio:' })}{' '}
                            </span>
                            <span>{pendingPreBooking.serviceLabel}</span>
                          </div>
                        )}
                        {(pendingPreBooking.preferredDayLabel || pendingPreBooking.nextOpenSlot) && (
                          <div>
                            <span className="font-extrabold">
                              {pickLang(lang, { ar: 'أقرب وقت متاح:', fr: 'Prochain créneau :', en: 'Next open slot:', amz: 'ⴰⵣⵎⵣ ⵢⴰⵔⴰⵏ:', es: 'Próximo turno:' })}{' '}
                            </span>
                            <span>
                              {[pendingPreBooking.preferredDayLabel, pendingPreBooking.nextOpenSlot]
                                .filter(Boolean)
                                .join(' • ')}
                            </span>
                          </div>
                        )}
                        <div className="flex items-start gap-1.5 text-amber-800 dark:text-amber-300 font-semibold pt-0.5">
                          <Clock className="w-3.5 h-3.5 flex-shrink-0 mt-0.5" />
                          <span>{pendingPreBooking.arrivalReminder}</span>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setPendingPreBooking(null);
                            setIsOpen(false);
                            onOpenBooking();
                          }}
                          className="flex-1 py-2 px-3 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-xs font-black flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                        >
                          <CalendarCheck2 className="w-3.5 h-3.5" />
                          <span>
                            {pickLang(lang, {
                              ar: 'متابعة للحجز الآن',
                              fr: 'Continuer vers la réservation',
                              en: 'Proceed to Booking',
                              amz: 'ⴽⵎⵎⵍ ⴰⵃⵊⴰⵣ',
                              es: 'Continuar a la reserva',
                            })}
                          </span>
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Quick Bottom Bar + Input Form */}
                  <div className="p-3 sm:p-4 bg-white dark:bg-[#13151B] border-t border-stone-200 dark:border-zinc-800 space-y-2.5 flex-shrink-0">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                      <button
                        type="button"
                        onClick={() => setActiveTab('style')}
                        className="min-h-[32px] px-1 font-bold text-amber-700 dark:text-amber-400 hover:underline flex items-center gap-1 cursor-pointer"
                      >
                        <Scissors className="w-3.5 h-3.5 flex-shrink-0" />
                        <span>{uiText.tabStyle}</span>
                      </button>

                      <div className="flex flex-wrap items-center justify-end gap-1.5">
                        <a
                          href={whatsappHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="min-h-[32px] px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200 font-bold flex items-center gap-1"
                        >
                          <MessageCircle className="w-3 h-3 flex-shrink-0" />
                          <span>WhatsApp</span>
                        </a>
                        <a
                          href={mapsHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="min-h-[32px] px-2.5 py-1 rounded-lg bg-stone-100 dark:bg-zinc-900 border border-stone-200 dark:border-zinc-700 text-slate-700 dark:text-zinc-200 font-bold flex items-center gap-1"
                        >
                          <MapPin className="w-3 h-3 text-amber-600 flex-shrink-0" />
                          <span>Maps</span>
                          <ExternalLink className="w-2.5 h-2.5 opacity-70 flex-shrink-0" />
                        </a>
                        <button
                          type="button"
                          onClick={() => {
                            setIsOpen(false);
                            onOpenBooking();
                          }}
                          className="min-h-[32px] px-2.5 py-1 rounded-lg bg-amber-600 hover:bg-amber-500 text-white font-extrabold flex items-center gap-1 cursor-pointer"
                        >
                          <CalendarCheck2 className="w-3.5 h-3.5 flex-shrink-0" />
                          <span>{uiText.bookNowCta}</span>
                        </button>
                      </div>
                    </div>

                    <form onSubmit={handleChatSubmit} className="flex items-center gap-2">
                      <input
                        ref={inputRef}
                        type="text"
                        maxLength={600}
                        value={inputValue}
                        onChange={(e) => setInputValue(e.target.value)}
                        placeholder={uiText.placeholder}
                        disabled={isLoading}
                        className="flex-1 min-w-0 h-11 px-3.5 rounded-xl bg-stone-50 dark:bg-zinc-900 border border-stone-300 dark:border-zinc-700 text-xs sm:text-sm text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-amber-500"
                      />
                      <button
                        type="submit"
                        disabled={isLoading || !inputValue.trim()}
                        aria-label="Send"
                        className="h-11 px-4 rounded-xl bg-amber-600 hover:bg-amber-500 disabled:opacity-50 disabled:cursor-not-allowed text-white font-black text-xs flex items-center justify-center gap-1.5 cursor-pointer flex-shrink-0 transition-colors"
                      >
                        <Send className="w-4 h-4" />
                      </button>
                    </form>
                  </div>
                </>
              ) : (
                /* Tab 2: Haircut & Grooming Advisor */
                <form
                  onSubmit={handleStyleAdvisorSubmit}
                  className="flex-1 overflow-y-auto px-4 sm:px-5 py-4 space-y-4 bg-stone-50/70 dark:bg-[#0F1116]"
                >
                  <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/70 text-amber-950 dark:text-amber-100 text-[11px] font-semibold flex items-start gap-2">
                    <UserCheck className="w-4 h-4 text-amber-700 dark:text-amber-400 flex-shrink-0 mt-0.5" />
                    <span className="leading-relaxed">{uiText.barberFinalNote}</span>
                  </div>

                  {/* 1. Face Shape */}
                  <div className="space-y-1.5">
                    <label className="block text-xs font-black text-slate-900 dark:text-zinc-100">
                      {pickLang(lang, {
                        ar: '1. شكل الوجه',
                        fr: '1. Forme du visage',
                        en: '1. Face Shape',
                        amz: '1. ⵜⴰⵍⵖⴰ ⵏ ⵡⵓⴷⵎ',
                        es: '1. Forma del rostro',
                      })}
                    </label>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                      {FACE_SHAPES.map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setFaceShape(opt.id as StyleFaceShapeId)}
                          className={`min-h-[36px] px-2.5 py-2 rounded-xl text-[11px] font-bold leading-snug border text-start cursor-pointer transition-colors ${
                            faceShape === opt.id
                              ? 'bg-amber-600 text-white border-amber-600'
                              : 'bg-white dark:bg-[#161922] text-slate-800 dark:text-zinc-200 border-stone-200 dark:border-zinc-800 hover:bg-stone-100 dark:hover:bg-zinc-800'
                          }`}
                        >
                          {pickLang(lang, opt.label)}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* 2. Hair Type */}
                  <div className="space-y-1.5">
                    <label className="block text-xs font-black text-slate-900 dark:text-zinc-100">
                      {pickLang(lang, {
                        ar: '2. طبيعة وطول الشعر',
                        fr: '2. Nature des cheveux',
                        en: '2. Hair Type & Length',
                        amz: '2. ⴰⵏⴰⵡ ⵏ ⵓⵣⵣⴰⵔ',
                        es: '2. Tipo de cabello',
                      })}
                    </label>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                      {HAIR_TYPES.map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setHairType(opt.id as StyleHairTypeId)}
                          className={`min-h-[36px] px-2.5 py-2 rounded-xl text-[11px] font-bold leading-snug border text-start cursor-pointer transition-colors ${
                            hairType === opt.id
                              ? 'bg-amber-600 text-white border-amber-600'
                              : 'bg-white dark:bg-[#161922] text-slate-800 dark:text-zinc-200 border-stone-200 dark:border-zinc-800 hover:bg-stone-100 dark:hover:bg-zinc-800'
                          }`}
                        >
                          {pickLang(lang, opt.label)}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* 3. Beard Preference */}
                  <div className="space-y-1.5">
                    <label className="block text-xs font-black text-slate-900 dark:text-zinc-100">
                      {pickLang(lang, {
                        ar: '3. تفضيل اللحية',
                        fr: '3. Style de barbe souhaité',
                        en: '3. Beard Preference',
                        amz: '3. ⵜⴰⵎⴰⵔⵜ',
                        es: '3. Preferencia de barba',
                      })}
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      {BEARD_OPTIONS.map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setBeardPref(opt.id as StyleBeardPrefId)}
                          className={`min-h-[36px] px-2.5 py-2 rounded-xl text-[11px] font-bold leading-snug border text-start cursor-pointer transition-colors ${
                            beardPref === opt.id
                              ? 'bg-amber-600 text-white border-amber-600'
                              : 'bg-white dark:bg-[#161922] text-slate-800 dark:text-zinc-200 border-stone-200 dark:border-zinc-800 hover:bg-stone-100 dark:hover:bg-zinc-800'
                          }`}
                        >
                          {pickLang(lang, opt.label)}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* 4. Look Goal */}
                  <div className="space-y-1.5">
                    <label className="block text-xs font-black text-slate-900 dark:text-zinc-100">
                      {pickLang(lang, {
                        ar: '4. اللوك والنتيجة المرغوبة',
                        fr: '4. Style recherché',
                        en: '4. Desired Look',
                        amz: '4. ⴰⵎⵓⴽⵏ ⵉⴼⵓⵍⴽⵉⵏ',
                        es: '4. Estilo buscado',
                      })}
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      {LOOK_GOALS.map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setLookGoal(opt.id as StyleLookGoalId)}
                          className={`min-h-[36px] px-2.5 py-2 rounded-xl text-[11px] font-bold leading-snug border text-start cursor-pointer transition-colors ${
                            lookGoal === opt.id
                              ? 'bg-amber-600 text-white border-amber-600'
                              : 'bg-white dark:bg-[#161922] text-slate-800 dark:text-zinc-200 border-stone-200 dark:border-zinc-800 hover:bg-stone-100 dark:hover:bg-zinc-800'
                          }`}
                        >
                          {pickLang(lang, opt.label)}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Optional Note */}
                  <div className="space-y-1.5">
                    <label className="block text-xs font-black text-slate-900 dark:text-zinc-100">
                      {pickLang(lang, {
                        ar: 'ملاحظة إضافية (اختياري)',
                        fr: 'Précision supplémentaire (optionnel)',
                        en: 'Additional note (optional)',
                        amz: 'ⵜⴰⵎⴰⵜⴰⵔⵜ (ⵎⴽ ⵜⵔⵉⴷ)',
                        es: 'Nota adicional (opcional)',
                      })}
                    </label>
                    <input
                      type="text"
                      maxLength={200}
                      value={styleExtraNote}
                      onChange={(e) => setStyleExtraNote(e.target.value)}
                      placeholder={pickLang(lang, {
                        ar: 'مثلاً: الجبهة عريضة، بغيت نخلي الطول الفوق، أو عندي تساقط خفيف...',
                        fr: 'Ex : garder de la longueur au-dessus, dégradé bas...',
                        en: 'E.g. keep length on top, low fade, sensitive skin...',
                        amz: 'ⴰⵎⴷⵢⴰ: ⴰⴷ ⵢⵉⵍⵉ ⵓⵣⵣⴰⵔ ⵉⵖⵣⵣⵉⴼⵏ ⴰⴼⵍⵍⴰ...',
                        es: 'Ej: mantener largo arriba, degradado bajo...',
                      })}
                      className="w-full h-10 px-3 rounded-xl bg-white dark:bg-[#161922] border border-stone-300 dark:border-zinc-700 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-amber-500"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={isLoading}
                    className="w-full py-3 px-4 rounded-2xl bg-amber-600 hover:bg-amber-500 disabled:opacity-50 text-white font-black text-xs sm:text-sm flex items-center justify-center gap-2 shadow-sm cursor-pointer transition-colors"
                  >
                    <Sparkles className="w-4 h-4" />
                    <span>{uiText.submitStyleBtn}</span>
                  </button>
                </form>
              )}
            </div>
          </div>
        </ModalPortal>
      )}
    </>
  );
};
