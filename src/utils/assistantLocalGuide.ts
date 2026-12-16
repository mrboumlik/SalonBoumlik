import { Language } from '../types';
import { formatDurationMinutes, getCurrencyBadgeLabel, getCurrencyName, pickLang } from './i18n';
import {
  DARIJA_AFFIRMATION_REACTION_TERMS,
  DARIJA_AFTER_TOMORROW_TERMS,
  DARIJA_BOOKING_FLOW_TERMS,
  DARIJA_COLORING_TERMS,
  DARIJA_CONVERSATIONAL_CHECK_TERMS,
  DARIJA_GREETING_TERMS,
  DARIJA_HAIRCUT_GROOMING_TERMS,
  DARIJA_HOURS_TERMS,
  DARIJA_LOCATION_TERMS,
  DARIJA_NEGATION_REACTION_TERMS,
  DARIJA_NUMBER_CONTACT_TERMS,
  DARIJA_PRICE_TERMS,
  DARIJA_QUIET_TIME_TERMS,
  DARIJA_SENSITIVE_INTERNAL_TERMS,
  DARIJA_SENSITIVE_PII_TERMS,
  DARIJA_SERVICE_KEYWORD_GROUPS,
  DARIJA_SLOTS_AVAILABILITY_TERMS,
  DARIJA_TEAM_TERMS,
  DARIJA_THANKS_POLITE_TERMS,
  DARIJA_TICKET_TRACKING_TERMS,
  DARIJA_TODAY_TERMS,
  DARIJA_TOMORROW_TERMS,
  DARIJA_WEEKDAY_DEFS,
  DARIJA_WIFI_LOYALTY_TERMS,
  DarijaServiceKeywordGroup,
  getConversationalQuestionReadyReplies,
  getConversationalUnderstandingReplies,
  getFallbackClarificationReplies,
  getGreetingPrefixes,
  getPureGreetingReplies,
  getShortAffirmationReplies,
  getShortNegationAlternativeReplies,
  getThanksReplies,
  pickVariedTemplate,
  SALON_INTENT_DICTIONARY,
  SalonIntentId,
} from '../data/darijaDictionary';
import { AppointmentBooking } from '../types';
import {
  buildStructuredBarberingAdvice,
  inferStyleSelectionFromText,
  StyleSelectionInput,
} from './barberingStyleAdvisor';

export type {
  StyleBeardPrefId,
  StyleFaceShapeId,
  StyleHairTypeId,
  StyleLookGoalId,
  StyleSelectionInput,
} from './barberingStyleAdvisor';

export interface AssistantPublicService {
  name: string;
  priceMAD: number;
  durationMinutes: number;
  description: string;
}

export interface AssistantPublicBundle {
  label: string;
  priceMAD: number;
}

export interface AssistantPublicBarber {
  name: string;
  specialty: string;
}

export interface AssistantPublicAvailabilityRow {
  date: string;
  dayLabel: string;
  barberName: string;
  status: 'closed_day' | 'barber_off' | 'full' | 'open';
  openSlots: string[];
  bookedSlots: string[];
}

export interface AssistantBookingState {
  currentRoute: string;
  bookingStep: 1 | 2 | 3 | 4 | 5 | null;
  bookingStepLabel?: string;
  selectedBarberId: string;
  selectedBarberName: string;
  selectedDate?: string;
  selectedTimeSlot?: string;
  selectedServices: Array<{
    name: string;
    originalPriceMAD: number;
    finalPriceMAD: number;
    discountApplied?: string;
    isNoWaitFee?: boolean;
    isComplimentaryGift?: boolean;
  }>;
  originalSubtotalMAD: number;
  finalTotalMAD: number;
  totalSavingsMAD: number;
  noWaitApplied: boolean;
  noWaitFeeMAD: number;
  totalDurationMinutes: number;
  comboApplied?: string;
  hasCreatedTicket?: boolean;
}

export interface AssistantPublicContext {
  todayDate: string;
  currentTimeMorocco: string;
  shop: {
    name: string;
    address: string;
    hoursSummary: string;
    mapsUrl: string;
    publicPhone: string;
    instagram: string;
    wifiNote: string;
    loyaltySummary: string;
    bookingFlowSummary: string;
  };
  services: AssistantPublicService[];
  bundles: AssistantPublicBundle[];
  barbers: AssistantPublicBarber[];
  availability: AssistantPublicAvailabilityRow[];
  currentBookingState?: AssistantBookingState;
}

export interface AssistantHistoryEntry {
  role: 'user' | 'model';
  text: string;
}

export interface PreBookingSummary {
  barberName: string;
  serviceLabel?: string;
  preferredDayLabel?: string;
  nextOpenSlot?: string | null;
  arrivalReminder: string;
}

export type FollowUpChipAction =
  | { type: 'ask'; label: string; prompt: string }
  | { type: 'open_style'; label: string }
  | { type: 'open_booking'; label: string; preBookingSummary?: PreBookingSummary }
  | { type: 'open_track'; label: string }
  | { type: 'open_maps'; label: string };

export function normalizeAssistantText(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[\u064B-\u065F\u0670]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/[àáâãäå]/g, 'a')
    .replace(/[èéêë]/g, 'e')
    .replace(/[ìíîï]/g, 'i')
    .replace(/[òóôö]/g, 'o')
    .replace(/[ùúûü]/g, 'u')
    .replace(/ç/g, 'c')
    .replace(/ñ/g, 'n')
    .replace(/[’‘`´]/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Normalizes Moroccan Arabizi digits & doubled vowels so variants like
 * "n7ssn", "nhssn", "lwe9t", "m7loulin", "ch7al", "kidayr", "bghit" match reliably.
 */
export function normalizeArabiziText(raw: string): string {
  const base = normalizeAssistantText(raw);
  if (!base) return '';
  return base
    .split(/\s+/)
    .map((token) => {
      if (!/[a-z]/.test(token) || /^\d{1,2}(?:h\d{0,2}|am|pm)$/i.test(token)) {
        return token;
      }
      return token
        .replace(/7/g, 'h')
        .replace(/9/g, 'q')
        .replace(/3/g, 'a')
        .replace(/5/g, 'kh')
        .replace(/2/g, 'a')
        .replace(/([a-z])\1+/g, '$1')
        .replace(/ou/g, 'u')
        .replace(/oo/g, 'u')
        .replace(/ee/g, 'i');
    })
    .join(' ');
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

const COLLISION_PRONE_ARABIC_TOKENS = new Set([
  'فين',
  'دور',
  'نمر',
  'رقم',
  'فحم',
  'شمع',
  'موس',
  'امتا',
  'سعر',
  'سير',
  'اربع',
  'لحد',
  'اه',
  'ايه',
  'اييه',
  'ييه',
  'أيه',
  'ايوا',
  'لا',
  'لالا',
  'نعم',
  'اوهو',
  'ؤهو',
  'بلاش',
  'والو',
  'تمام',
  'اكيد',
  'ناضي',
  'بصح',
  'مزيان',
  'معقول',
  'هاكاك',
  'مرغل',
  'مريكل',
  'مريغل',
  'واعر',
  'زوين',
  'داكور',
  'واضح',
  'فهمت',
  'واخا',
  'وخا',
  'صافي',
]);

const FIN_GREETING_PHRASES = [
  'فين بيخير',
  'فين بخير',
  'فين لاباس',
  'فين لباس',
  'فين هاني',
  'فين كيداير',
  'فين خويا',
  'فين اخويا',
  'فين صاحبي',
  'فين اصاحبي',
  'فين المعلم',
  'fin bikhir',
  'fin bkhir',
  'fin labas',
  'fin lbas',
  'fin hani',
  'fin kidayr',
  'fin khoya',
  'fin a khoya',
  'fin sa7bi',
];

const EXPLICIT_LOCATION_CONTEXT_TERMS = [
  'صالون',
  'محل',
  'عنوان',
  'العنوان',
  'موقع',
  'الموقع',
  'بلاصه',
  'البلاصه',
  'خريطه',
  'لوكاليزاسيون',
  'طريق',
  'اتجاه',
  'حدا',
  'تارودانت',
  'بئر انزران',
  'اتري',
  'فين جا',
  'فين كاين',
  'فين جات',
  'فين جيتو',
  'فين بالضبط',
  'وين جا',
  'وين كاين',
  'adresse',
  'localisation',
  'itineraire',
  'address',
  'location',
  'directions',
  'maps',
  'gps',
  'ubicacion',
  'direccion',
  'fin ja',
  'fin kayn',
  'fin jat',
  'fin jito',
  'blassa',
  'l3onwan',
  'maw9i3',
];

const SLOT_BLASA_PHRASES = [
  'كاين شي بلاصه',
  'كاينه بلاصه',
  'واش كاينه بلاصه',
  'عندكم شي بلاصه',
  'باقي شي بلاصه',
  'بقات شي بلاصه',
  'بلاصه خاويه',
  'نشد بلاصه',
  'نحجز بلاصه',
  'عندو شي بلاصه',
  'wach kayna blasa',
  'wach kayna blassa',
  'wach kayn blasa',
  '3ndkom chi blasa',
  '3andkom chi blasa',
  '3ndkom chi blassa',
  'kayna chi blasa',
  'kayn chi blasa',
  'chi blasa',
  'chi blassa',
  'b9at chi blasa',
  'b9at chi blassa',
  'ba9a chi blasa',
  'blasa khawya',
  'blassa khawya',
  'nched blassa',
  'nched blasa',
];

const NON_BLASA_LOCATION_HINTS = EXPLICIT_LOCATION_CONTEXT_TERMS.filter(
  (t) => t !== 'بلاصه' && t !== 'البلاصه' && t !== 'blassa'
);

function detectLocationIntent(norm: string, aNorm: string): boolean {
  if (!includesAny(norm, DARIJA_LOCATION_TERMS, aNorm)) return false;
  if (
    includesAny(norm, FIN_GREETING_PHRASES, aNorm) &&
    !includesAny(norm, EXPLICIT_LOCATION_CONTEXT_TERMS, aNorm)
  ) {
    return false;
  }
  if (
    includesAny(norm, SLOT_BLASA_PHRASES, aNorm) &&
    !includesAny(norm, NON_BLASA_LOCATION_HINTS, aNorm)
  ) {
    return false;
  }
  return true;
}

function detectConversationalMeta(
  norm: string,
  aNorm: string
): 'question_intent' | 'understanding_check' | null {
  if (
    includesAny(
      norm,
      [
        'لا بغيت غير نسولك',
        'لا غير بغيت نسولك',
        'بغيت غير نسولك',
        'غير نسولك',
        'بغيت نسولك',
        'نسولك',
        'نسولكم',
        'غير سولت',
        'واش نقدر نسولك',
        'ممكن نسولك',
        'ممكن سؤال',
        'واحد السؤال',
        'عندي سؤال',
        'عندي واحد السؤال',
        'سؤال عفاك',
        'غير سؤال',
        'بغيت نعرف غير',
        'كنسول غير',
        'la bghit ghir nsowlk',
        'bghit ghir nsowlk',
        'ghir nsowlk',
        'bghit nsewlk',
        'nsowlk',
        'nsewel',
        'nsowel',
        'momkin nsowlk',
        'momkin so2al',
        'wa7ed so2al',
        '3ndi so2al',
        '3andi question',
        'jai une question',
        'juste une question',
        'une question svp',
        'i have a question',
        'quick question',
        'just asking',
        'tengo una pregunta',
      ],
      aNorm
    )
  ) {
    return 'question_intent';
  }
  if (includesAny(norm, DARIJA_CONVERSATIONAL_CHECK_TERMS, aNorm)) {
    return 'understanding_check';
  }
  return null;
}

function isShopCrowdOrBusynessQuery(norm: string, aNorm: string): boolean {
  return includesAny(
    norm,
    [
      'عام فالمحل',
      'لي عام فالمحل',
      'شكون لي عام',
      'شكون عام',
      'عام فالصالون',
      'عامر فالمحل',
      'عامرين فالمحل',
      'المحل عامر',
      'الصالون عامر',
      'المحل خاوي',
      'الصالون خاوي',
      'شكون كاين فالمحل',
      'الزحام فالمحل',
      'الزحام فالصالون',
      'كاين الزحام فالصالون',
      'كاين الزحام',
      'واش عامر المحل',
      'واش المحل خاوي',
      'شكون لي عامر',
      'شكون عامر',
      'فالمحل',
      '3am f lma7al',
      '3am f mahal',
      'chkoun lli 3am',
      'chkon li 3am',
      'chkoun 3am',
      '3amr f lma7al',
      'lma7al 3amr',
      'lma7al khawi',
      'salon 3amr',
      'salon khawi',
      'f lma7al',
      'flma7al',
      'flmahal',
      'z7am f salon',
      'zham f lma7al',
      'maz7oum',
      'mchargi',
    'wach 3amr lma7al',
      'wach kayn z7am',
      'wach kayna blasa',
      'wach kayna blassa',
      'wach kayn blasa',
      '3ndkom chi blasa',
      '3andkom chi blasa',
      '3ndkom chi blassa',
      'kayna chi blasa',
      'kayn chi blasa',
      'واش كاينة بلاصة',
      'واش كاينه بلاصه',
      'عندكم شي بلاصة',
      'عندكم شي بلاصه',
    ],
    aNorm
  );
}

const COLLISION_PRONE_LATIN_PHRASES = new Set([
  'ach kayn',
  'chno kayn',
  'lala',
  'walo',
  'okay',
  'okey',
  'iyeh',
  'yyeh',
  'yyih',
  'bsah',
  'bsa7',
  'nope',
  'ohho',
  'ouho',
  'ohoo',
  'safi',
  'nadi',
  'zwin',
  'wa3r',
]);

const AFFIRMATION_TOKEN_SET = new Set<string>(
  DARIJA_AFFIRMATION_REACTION_TERMS.flatMap((t) => {
    const base = normalizeAssistantText(t);
    const arab = normalizeArabiziText(t);
    return base === arab ? [base] : [base, arab];
  }).filter((t) => t && !t.includes(' '))
);

const NEGATION_TOKEN_SET = new Set<string>(
  DARIJA_NEGATION_REACTION_TERMS.flatMap((t) => {
    const base = normalizeAssistantText(t);
    const arab = normalizeArabiziText(t);
    return base === arab ? [base] : [base, arab];
  }).filter((t) => t && !t.includes(' '))
);

const AFFIRMATION_PHRASE_SET = new Set<string>(
  DARIJA_AFFIRMATION_REACTION_TERMS.filter((t) => t.includes(' ')).flatMap((t) => {
    const base = normalizeAssistantText(t);
    const arab = normalizeArabiziText(t);
    return base === arab ? [base] : [base, arab];
  })
);

const NEGATION_PHRASE_SET = new Set<string>(
  DARIJA_NEGATION_REACTION_TERMS.filter((t) => t.includes(' ')).flatMap((t) => {
    const base = normalizeAssistantText(t);
    const arab = normalizeArabiziText(t);
    return base === arab ? [base] : [base, arab];
  })
);

const REACTION_FILLER_TOKEN_SET = new Set<string>([
  'خويا',
  'اخويا',
  'صاحبي',
  'اصاحبي',
  'المعلم',
  'معلم',
  'عفاك',
  'عافاك',
  'بزاف',
  'والله',
  'ولله',
  'غير',
  'دابا',
  'شكرا',
  'بارك الله',
  'khoya',
  'akhouya',
  'akhoya',
  'sahbi',
  'sa7bi',
  'sabi',
  'm3lm',
  'malm',
  '3afak',
  'afak',
  'bzaf',
  'bzf',
  'svp',
  'please',
  'merci',
  'chokran',
  'chukran',
  'shokran',
  'gracias',
  'bro',
  'friend',
  'wallah',
  'wlah',
]);

/**
 * Classifies pure/filler-wrapped short conversational reactions such as:
 * - Affirmations: "اه", "ييه", "إييه", "ايه", "wakha", "safi", "mzyan", "ok"
 * - Negations/Declines: "لا", "أوهو", "la", "oho", "بلاش", "لا شكرا", "ماشي دابا"
 * Multi-word domain sentences (e.g., "لا بغيت غير نسولك", "اه بغيت نحسن", "لا عند أنور")
 * return `null` so specific intent & guided-flow routers handle them.
 */
export function detectShortReaction(rawMessage: string): 'affirmation' | 'negation' | null {
  const norm = normalizeAssistantText(rawMessage).replace(/[.,!?؟،؛:"'()\-_/\\+«»]/g, ' ').replace(/\s+/g, ' ').trim();
  const aNorm = normalizeArabiziText(rawMessage).replace(/[.,!?؟،؛:"'()\-_/\\+«»]/g, ' ').replace(/\s+/g, ' ').trim();
  if (!norm) return null;

  if (AFFIRMATION_PHRASE_SET.has(norm) || AFFIRMATION_PHRASE_SET.has(aNorm)) {
    return 'affirmation';
  }
  if (NEGATION_PHRASE_SET.has(norm) || NEGATION_PHRASE_SET.has(aNorm)) {
    return 'negation';
  }

  const tokens = norm.split(' ').filter(Boolean);
  const aTokens = aNorm.split(' ').filter(Boolean);
  if (tokens.length === 0 || tokens.length > 4) return null;

  let hasAffirmation = false;
  let hasNegation = false;

  for (let i = 0; i < tokens.length; i += 1) {
    const tok = tokens[i];
    const aTok = aTokens[i] || normalizeArabiziText(tok);

    const isNeg = NEGATION_TOKEN_SET.has(tok) || NEGATION_TOKEN_SET.has(aTok);
    const isAff = AFFIRMATION_TOKEN_SET.has(tok) || AFFIRMATION_TOKEN_SET.has(aTok);
    const isFiller = REACTION_FILLER_TOKEN_SET.has(tok) || REACTION_FILLER_TOKEN_SET.has(aTok);

    if (isNeg) {
      hasNegation = true;
    } else if (isAff) {
      hasAffirmation = true;
    } else if (!isFiller) {
      return null;
    }
  }

  if (hasNegation) return 'negation';
  if (hasAffirmation) return 'affirmation';
  return null;
}

function includesAny(norm: string, keywords: string[], arabiziNorm?: string): boolean {
  const aNorm = arabiziNorm ?? normalizeArabiziText(norm);
  return keywords.some((kw) => {
    const kBase = normalizeAssistantText(kw);
    if (!kBase) return false;

    // Word-boundary protection for short Latin tokens (<= 3 chars, e.g., "hi", "cv", "fin", "dor", "mra")
    if (/^[a-z0-9]{1,3}$/.test(kBase) || COLLISION_PRONE_LATIN_PHRASES.has(kBase)) {
      const re = new RegExp(`(?:^|[^a-z0-9])${escapeRegExp(kBase)}(?:$|[^a-z0-9])`, 'i');
      if (re.test(norm) || re.test(aNorm)) return true;
    } else if (COLLISION_PRONE_ARABIC_TOKENS.has(kBase)) {
      const re = new RegExp(
        `(?:^|[\\s.,!?؟،؛:"'()-])(?:و)?${escapeRegExp(kBase)}(?:$|[\\s.,!?؟،؛:"'()-])`
      );
      if (re.test(norm)) return true;
    } else if (norm.includes(kBase)) {
      return true;
    }

    const kArabizi = normalizeArabiziText(kw);
    if (!kArabizi || kArabizi === kBase) return false;
    if (/^[a-z0-9]{1,3}$/.test(kArabizi) || COLLISION_PRONE_LATIN_PHRASES.has(kArabizi)) {
      const re = new RegExp(`(?:^|[^a-z0-9])${escapeRegExp(kArabizi)}(?:$|[^a-z0-9])`, 'i');
      return re.test(aNorm);
    }
    return kArabizi.length >= 2 && aNorm.includes(kArabizi);
  });
}

export function isSensitiveClientQuery(rawMessage: string): boolean {
  const norm = normalizeAssistantText(rawMessage);
  const aNorm = normalizeArabiziText(rawMessage);
  if (!norm) return false;

  const isAskingAboutWifi = includesAny(norm, ['wifi', 'wi-fi', 'واي فاي', 'ويفي', 'الويفي'], aNorm);

  if (includesAny(norm, DARIJA_SENSITIVE_INTERNAL_TERMS, aNorm)) {
    return true;
  }

  if (/\bpin\b/i.test(norm)) {
    return true;
  }

  if (
    !isAskingAboutWifi &&
    includesAny(norm, ['كلمه السر', 'باسورد', 'مود باس', 'password', 'mot de passe'], aNorm)
  ) {
    return true;
  }

  if (
    /(?:رقم|نمره|نيميرو|هاتف|تليفون|تيليفون|num|numero|tel|phone|whatsapp|واتساب).*(?:خاص|خاصه|الخاص|الخاصه|شخصي|شخصيه|الشخصي|الشخصيه|prive|personnel|perso|private|personal|privado)/i.test(
      `${norm} ${aNorm}`
    ) ||
    /(?:خاص|الخاص|شخصي|الشخصي|prive|private|personal|privado).*(?:رقم|نمره|هاتف|تليفون|num|numero|tel|phone)/i.test(
      `${norm} ${aNorm}`
    )
  ) {
    return true;
  }

  return includesAny(norm, DARIJA_SENSITIVE_PII_TERMS, aNorm);
}

export function getClientPrivacyRefusal(lang: Language): string {
  return pickLang(lang, {
    fr: 'Désolé, je suis uniquement dédié à l’aide publique aux clients (horaires, adresse, prestations, créneaux libres et conseils de coiffure). Je n’ai pas accès aux données internes du salon, à la caisse, aux codes d’accès, aux numéros personnels ni aux informations des autres clients.',
    en: 'Sorry, I can only assist clients with public salon information (opening hours, directions, services, open booking windows, and haircut advice). I cannot access internal finances, access codes, private phone numbers, or any other clients’ details.',
    es: 'Lo siento, solo puedo ayudar con información pública del salón (horarios, ubicación, servicios, turnos disponibles y consejos de estilo). No tengo acceso a finanzas internas, códigos, números privados ni datos personales de otros clientes.',
    amz: 'ⵙⵓⵔⴼ ⵉⵢⵉ, ⵥⴹⴰⵕⵖ ⴰⴷ ⴽ ⴰⵡⵙⵖ ⵖⴰⵙ ⵙ ⵉⵏⵖⵎⵉⵙⵏ ⵏ ⵉⵎⵣⴷⴰⵖ (ⵉⵎⵉⵔⵏ, ⴰⴷⵖⴰⵔ, ⵜⵉⵏⴰⴼⵓⵜⵉⵏ, ⵉⵣⵎⴰⵣ ⵢⴰⵔⴰⵏ ⴷ ⵓⵙⵜⴰⵢ ⵏ ⵜⴽⵔⴹⴰ). ⵓⵔ ⵖⵓⵔⵉ ⵉⵍⵍⵉ ⵓⵙⴽⵛⵎ ⵖⵔ ⵉⴷⵔⵉⵎⵏ ⵏ ⵙⴰⵍⵓⵏ ⵏⵖ ⵉⵏⵖⵎⵉⵙⵏ ⵏ ⵉⵎⵣⴷⴰⵖ ⵢⴰⴹⵏⵉⵏ.',
    zh: '抱歉，我仅能为顾客提供门店公开信息（营业时间、地址路线、服务项目、可约时段与发型建议），无法访问门店内部财务、密码、私人号码或其他顾客信息。',
    pt: 'Desculpe, apenas posso ajudar com informações públicas do salão (horários, localização, serviços, vagas e dicas de corte). Não tenho acesso a dados internos ou informações de outros clientes.',
    de: 'Entschuldigung, ich kann nur bei öffentlichen Salon-Infos helfen (Öffnungszeiten, Anfahrt, Leistungen, freie Termine und Stilberatung). Auf interne Finanzen, Codes oder Daten anderer Kunden habe ich keinen Zugriff.',
    hi: 'क्षमा करें, मैं केवल सैलून की सार्वजनिक जानकारी (खुलने का समय, पता, सेवाएं, खाली स्लॉट और हेयरकट सलाह) में मदद कर सकता हूँ। मेरे पास आंतरिक खातों, निजी नंबरों या अन्य ग्राहकों के विवरण तक पहुँच नहीं है।',
    ar: 'عذراً، أنا مساعد مخصص لخدمة الزبناء فقط (أوقات العمل، العنوان والاتجاهات، الخدمات والأثمنة، الأوقات المتاحة للحجز، واقتراحات القصات). لا أتوفر على أي صلاحية للوصول إلى الحسابات الداخلية للصالون أو الأرقام الخاصة أو أسماء وبيانات الزبناء الآخرين.',
  });
}

interface BarberAliasDef {
  canonicalHints: string[];
  aliases: string[];
}

const BARBER_ALIAS_DEFS: BarberAliasDef[] = [
  {
    canonicalHints: ['حسن', 'hassan', 'ⵃⴰⵙⴰⵏ'],
    aliases: ['حسن', 'سي حسن', 'hassan', 'hasan', 'boumlik', 'بومليك', 'ⵃⴰⵙⴰⵏ'],
  },
  {
    canonicalHints: ['انور', 'أنور', 'anouar', 'ⴰⵏⵡⴰⵔ'],
    aliases: ['انور', 'أنور', 'عريف', 'anouar', 'anwar', 'noire', 'arif', 'ⴰⵏⵡⴰⵔ'],
  },
  {
    canonicalHints: ['لحسن', 'lahcen', 'ⵍⴰⵃⵙⵏ'],
    aliases: ['لحسن', 'الحسن', 'الهنز', 'lahcen', 'lhanz', 'lahsen', 'ⵍⴰⵃⵙⵏ'],
  },
  {
    canonicalHints: ['حمزة', 'حمزه', 'hamza', 'ⵃⴰⵎⵣⴰ'],
    aliases: ['حمزة', 'حمزه', 'حمزه ايت بومليك', 'حمزة ايت بومليك', 'ايت بومليك', 'hamza', 'hmza', 'ait boumlik', 'ⵃⴰⵎⵣⴰ'],
  },
  {
    canonicalHints: ['منير', 'mounir', 'ⵎⵓⵏⵉⵔ'],
    aliases: ['منير', 'كرديني', 'mounir', 'munir', 'querdeny', 'qurdeny', 'ⵎⵓⵏⵉⵔ'],
  },
];

function extractNormalizedTokens(normText: string): string[] {
  return normText
    .split(/[\s.,!?؟،؛:"'()\-_/\\+«»]+/)
    .map((t) => t.trim())
    .filter(Boolean);
}

function tokenMatchesAliasWord(tokens: string[], aliasToken: string): boolean {
  if (!aliasToken) return false;
  return tokens.some((tok) => {
    if (tok === aliasToken) return true;
    // Allow Arabic conjunction/preposition prefixes ('و', 'ب', 'ف') only when unambiguous:
    // NEVER allow 'نحسن', 'تحسينة', 'احسن', 'حسانة', or 'لحسن' to match 'حسن'.
    if (/^[\u0600-\u06FF]+$/.test(aliasToken)) {
      if (tok === `و${aliasToken}` || tok === `ب${aliasToken}`) return true;
      if (aliasToken !== 'حسن' && tok === `ل${aliasToken}`) return true;
    }
    return false;
  });
}

function matchAllBarbersInText(
  rawText: string,
  barbers: AssistantPublicBarber[]
): AssistantPublicBarber[] {
  const cleanedRaw = rawText
    .replace(/@?salon[\s_]*boumlik/gi, ' ')
    .replace(/(?:و|ف|ب|ل)?صالون\s+بومليك/g, ' ');
  const norm = normalizeAssistantText(cleanedRaw);
  const aNorm = normalizeArabiziText(cleanedRaw);
  if (!norm || barbers.length === 0) return [];

  const tokens = extractNormalizedTokens(norm);
  const aTokens = extractNormalizedTokens(aNorm);
  const matchedSet = new Set<AssistantPublicBarber>();

  for (const b of barbers) {
    const bNorm = normalizeAssistantText(b.name);
    const bArabizi = normalizeArabiziText(b.name);
    if (!bNorm) continue;

    if (
      bNorm.includes(' ') &&
      (norm.includes(bNorm) || (bArabizi.length >= 4 && aNorm.includes(bArabizi)))
    ) {
      matchedSet.add(b);
      continue;
    }

    const firstToken = bNorm.split(' ')[0];
    const firstArabizi = bArabizi.split(' ')[0];
    if (
      (firstToken.length >= 3 && tokenMatchesAliasWord(tokens, firstToken)) ||
      (firstArabizi.length >= 3 && tokenMatchesAliasWord(aTokens, firstArabizi))
    ) {
      matchedSet.add(b);
    }
  }

  for (const def of BARBER_ALIAS_DEFS) {
    const found = barbers.find((b) => {
      const bNorm = normalizeAssistantText(b.name);
      return def.canonicalHints.some((hint) => bNorm.includes(normalizeAssistantText(hint)));
    });
    if (!found || matchedSet.has(found)) continue;

    const matchedAlias = def.aliases.some((alias) => {
      const alNorm = normalizeAssistantText(alias);
      const alArabizi = normalizeArabiziText(alias);
      if (!alNorm) return false;

      if (alNorm === 'بومليك' || alNorm === 'boumlik') {
        const strippedShop = norm
          .replace(/صالون بومليك|salon boumlik/g, ' ')
          .trim();
        const strippedArabizi = aNorm.replace(/salon bumlik/g, ' ').trim();
        const shopTokens = extractNormalizedTokens(strippedShop);
        const shopATokens = extractNormalizedTokens(strippedArabizi);
        return (
          tokenMatchesAliasWord(shopTokens, 'بومليك') ||
          tokenMatchesAliasWord(shopATokens, 'bumlik') ||
          tokenMatchesAliasWord(shopTokens, 'boumlik')
        );
      }

      if (alNorm.includes(' ')) {
        return norm.includes(alNorm) || (alArabizi.length >= 4 && aNorm.includes(alArabizi));
      }

      return (
        tokenMatchesAliasWord(tokens, alNorm) ||
        (alArabizi.length >= 3 && tokenMatchesAliasWord(aTokens, alArabizi))
      );
    });

    if (matchedAlias) {
      matchedSet.add(found);
    }
  }

  return Array.from(matchedSet);
}

function matchBarberInText(
  rawText: string,
  barbers: AssistantPublicBarber[]
): AssistantPublicBarber | null {
  const all = matchAllBarbersInText(rawText, barbers);
  return all.length > 0 ? all[0] : null;
}

function findBarberFromHistory(
  history: AssistantHistoryEntry[],
  barbers: AssistantPublicBarber[]
): AssistantPublicBarber | null {
  for (let i = history.length - 1; i >= 0; i -= 1) {
    const entry = history[i];
    if (entry.role === 'model' && isStep1BarberPromptText(entry.text)) {
      continue;
    }
    const matches = matchAllBarbersInText(entry.text, barbers);
    if (entry.role === 'model' && matches.length > 1) {
      // Ignore team/all-barbers summaries in model turns when inferring active barber context
      continue;
    }
    if (matches.length === 1) {
      return matches[0];
    }
    if (entry.role === 'user' && matches.length > 0) {
      return matches[0];
    }
  }
  return null;
}

type DayScope =
  | { kind: 'today' }
  | { kind: 'tomorrow' }
  | { kind: 'after_tomorrow' }
  | { kind: 'weekday'; weekday: number }
  | { kind: 'upcoming' };

function detectDayScope(norm: string, aNorm: string): DayScope {
  if (includesAny(norm, DARIJA_AFTER_TOMORROW_TERMS, aNorm)) {
    return { kind: 'after_tomorrow' };
  }
  for (const def of DARIJA_WEEKDAY_DEFS) {
    if (includesAny(norm, def.terms, aNorm)) {
      return { kind: 'weekday', weekday: def.weekday };
    }
  }
  const hasToday = includesAny(norm, DARIJA_TODAY_TERMS, aNorm);
  const hasTomorrow = includesAny(norm, DARIJA_TOMORROW_TERMS, aNorm);
  if (hasToday && hasTomorrow) {
    return { kind: 'today' };
  }
  if (hasTomorrow) {
    return { kind: 'tomorrow' };
  }
  if (hasToday) {
    return { kind: 'today' };
  }
  return { kind: 'upcoming' };
}

function detectMultiDayRequest(norm: string, aNorm: string): boolean {
  const hasTodayAndTomorrow =
    includesAny(norm, DARIJA_TODAY_TERMS, aNorm) && includesAny(norm, DARIJA_TOMORROW_TERMS, aNorm);
  if (hasTodayAndTomorrow) return true;
  return includesAny(
    norm,
    [
      'الايام',
      'هاد الايام',
      'الاسبوع',
      'سيمانه',
      'هاد السيمانه',
      'سيمانا',
      'الجايه',
      'كل الايام',
      'prochains jours',
      'cette semaine',
      'next days',
      'this week',
      'upcoming days',
      'semana',
      'proximos dias',
      'had lyam',
      'simana',
      'lousbou3',
    ],
    aNorm
  );
}

function getDateWeekday(dateStr: string): number {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return -1;
  const parts = dateStr.split('-').map(Number);
  return new Date(parts[0], parts[1] - 1, parts[2], 12, 0, 0).getDay();
}

function isMondayDateStr(dateStr: string): boolean {
  return getDateWeekday(dateStr) === 1;
}

function normalizeHourMinutes(rawMinutes?: string): '00' | '30' {
  if (!rawMinutes) return '00';
  const mins = Number(rawMinutes);
  if (Number.isNaN(mins)) return '00';
  return mins >= 15 && mins <= 45 ? '30' : '00';
}

function detectSpecificHourQuery(rawMessage: string): string | null {
  // Strip ticket codes and long phone digit blocks so they are never confused with hours
  const stripped = rawMessage
    .replace(/#?sb-?\d{3,6}/gi, ' ')
    .replace(/\b\d{6,}\b/g, ' ');

  const hhmm = stripped.match(/\b(1[0-9]|2[0-2])[:h](\d{2})?\b/i);
  if (hhmm) {
    const hourNum = Number(hhmm[1]);
    if (hourNum >= 10 && hourNum <= 22) {
      return `${String(hourNum).padStart(2, '0')}:${normalizeHourMinutes(hhmm[2])}`;
    }
  }

  // Evening/afternoon 12-hour format with explicit PM/Darija marker (e.g., "5 العشية", "5pm", "6h30", "مع 5")
  const twelveHourEvening = stripped.match(
    /(?:^|\s)([3-9]|10)(?:[:h](\d{2}))?\s*(?:pm|h|العشية|العشيه|عصرا|عصراً|مساء|مساءً|المساء|بالليل)/i
  );
  if (twelveHourEvening) {
    const baseHour = Number(twelveHourEvening[1]);
    const hour24 = baseHour <= 10 ? baseHour + 12 : baseHour;
    if (hour24 >= 15 && hour24 <= 22) {
      return `${String(hour24).padStart(2, '0')}:${normalizeHourMinutes(twelveHourEvening[2])}`;
    }
  }

  const withPrefixEvening = stripped.match(
    /(?:الساعة|الساعه|مع|على|a|à|at)\s+([3-9])(?:[:h](\d{2}))?(?=\s|$|[؟?!,.])/i
  );
  if (withPrefixEvening) {
    const hour24 = Number(withPrefixEvening[1]) + 12;
    return `${String(hour24).padStart(2, '0')}:${normalizeHourMinutes(withPrefixEvening[2])}`;
  }

  const bareHour = stripped.match(/(?:^|\s)(1[1-9]|2[0-1])(?:\s|$|\?|!|؟)/);
  if (bareHour) {
    return `${bareHour[1]}:00`;
  }
  return null;
}

function slotToMinutes(slot: string): number {
  const m = slot.match(/^(\d{1,2}):(\d{2})$/);
  if (!m) return -1;
  return Number(m[1]) * 60 + Number(m[2]);
}

function findNearestOpenSlotsAround(
  items: AssistantPublicAvailabilityRow[],
  targetSlot: string,
  limit = 4
): Array<{ slot: string; barberNames: string[] }> {
  const targetMins = slotToMinutes(targetSlot);
  if (targetMins < 0) return [];

  const slotMap = new Map<string, string[]>();
  items.forEach((row) => {
    if (row.status !== 'open') return;
    (row.openSlots || []).forEach((s) => {
      if (s === targetSlot) return;
      const existing = slotMap.get(s) || [];
      existing.push(row.barberName.split(' ')[0] || row.barberName);
      slotMap.set(s, existing);
    });
  });

  return Array.from(slotMap.entries())
    .map(([slot, barberNames]) => ({
      slot,
      barberNames,
      dist: Math.abs(slotToMinutes(slot) - targetMins),
    }))
    .filter((entry) => entry.dist > 0 && entry.dist <= 120)
    .sort((a, b) => a.dist - b.dist || slotToMinutes(a.slot) - slotToMinutes(b.slot))
    .slice(0, limit)
    .map(({ slot, barberNames }) => ({ slot, barberNames }));
}

function groupAvailabilityByDate(
  rows: AssistantPublicAvailabilityRow[]
): Array<{ date: string; dayLabel: string; items: AssistantPublicAvailabilityRow[] }> {
  const order: string[] = [];
  const map = new Map<string, { dayLabel: string; items: AssistantPublicAvailabilityRow[] }>();

  rows.forEach((row) => {
    const existing = map.get(row.date);
    if (existing) {
      existing.items.push(row);
    } else {
      order.push(row.date);
      map.set(row.date, { dayLabel: row.dayLabel, items: [row] });
    }
  });

  return order.map((date) => {
    const entry = map.get(date)!;
    return { date, dayLabel: entry.dayLabel, items: entry.items };
  });
}

function addDaysToDateStr(dateStr: string, days: number): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return null;
  const parts = dateStr.split('-').map(Number);
  const d = new Date(parts[0], parts[1] - 1, parts[2], 12, 0, 0);
  d.setDate(d.getDate() + days);
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function selectTargetGroups(
  grouped: Array<{ date: string; dayLabel: string; items: AssistantPublicAvailabilityRow[] }>,
  dayScope: DayScope,
  todayDate?: string
): Array<{ date: string; dayLabel: string; items: AssistantPublicAvailabilityRow[] }> {
  if (grouped.length === 0) return [];
  const hasToday = Boolean(todayDate && /^\d{4}-\d{2}-\d{2}$/.test(todayDate));

  if (dayScope.kind === 'today' && hasToday) {
    const idx = grouped.findIndex((g) => g.date >= todayDate!);
    if (idx !== -1) return grouped.slice(idx);
  }
  if (dayScope.kind === 'tomorrow') {
    if (hasToday) {
      const target = addDaysToDateStr(todayDate!, 1);
      if (target) {
        const idx = grouped.findIndex((g) => g.date >= target);
        if (idx !== -1) return grouped.slice(idx);
      }
    }
    if (grouped.length > 1) {
      return grouped.slice(1);
    }
  }
  if (dayScope.kind === 'after_tomorrow') {
    if (hasToday) {
      const target = addDaysToDateStr(todayDate!, 2);
      if (target) {
        const idx = grouped.findIndex((g) => g.date >= target);
        if (idx !== -1) return grouped.slice(idx);
      }
    }
    if (grouped.length > 2) {
      return grouped.slice(2);
    }
  }
  if (dayScope.kind === 'weekday') {
    const futurePool = hasToday ? grouped.filter((g) => g.date >= todayDate!) : grouped;
    const pool = futurePool.length > 0 ? futurePool : grouped;
    const matched = pool.filter((g) => getDateWeekday(g.date) === dayScope.weekday);
    if (matched.length > 0) return matched;
  }
  if (hasToday) {
    const future = grouped.filter((g) => g.date >= todayDate!);
    if (future.length > 0) return future;
  }
  return grouped;
}

function checkSalonOpenStatusNow(
  todayDate: string,
  currentTimeMorocco: string,
  lang: Language,
  availabilityRows: AssistantPublicAvailabilityRow[] = []
): string {
  const weekday = getDateWeekday(todayDate);
  const match = (currentTimeMorocco || '').match(/(\d{1,2}):(\d{2})/);
  const totalMinutes = match ? Number(match[1]) * 60 + Number(match[2]) : -1;

  const todayRows = availabilityRows.filter((r) => r.date === todayDate);
  const allClosedBySchedule =
    todayRows.length > 0 && todayRows.every((r) => r.status === 'closed_day');

  if (allClosedBySchedule) {
    return pickLang(lang, {
      fr: '📌 Statut actuel : Le salon est fermé aujourd’hui selon le planning.',
      en: '📌 Current status: Salon Boumlik is closed today per the active schedule.',
      es: '📌 Estado actual: Cerrado hoy según el horario activo.',
      amz: '📌 ⴰⴷⴷⴰⴷ ⵏ ⴷⵖⵉ: ⵙⴰⵍⵓⵏ ⵉⵇⵇⵏ ⴰⵙⵙ-ⴰ ⵙ ⵓⵎⵙⴰⵙⴰ ⵏ ⵉⵎⵉⵔⵏ.',
      zh: '📌 当前状态：根据当前排班，门店今日休息。',
      pt: '📌 Estado atual: O salão está fechado hoje segundo o horário.',
      de: '📌 Aktueller Status: Der Salon ist heute laut Plan geschlossen.',
      hi: '📌 वर्तमान स्थिति: सक्रिय शेड्यूल के अनुसार आज सैलून बंद है।',
      ar: '📌 الحالة الآن: الصالون مسدود اليوم حسب جدول العمل.',
    });
  }

  if (totalMinutes < 0) return '';

  const isFriday = weekday === 5;
  if (isFriday) {
    if (totalMinutes >= 15 * 60 && totalMinutes < 22 * 60) {
      return pickLang(lang, {
        fr: `📌 Statut actuel (${currentTimeMorocco}) : Le salon est OUVERT en ce moment jusqu’à 22:00.`,
        en: `📌 Current status (${currentTimeMorocco}): The salon is OPEN right now until 22:00.`,
        es: `📌 Estado actual (${currentTimeMorocco}): ABIERTO ahora hasta las 22:00.`,
        amz: `📌 ⴰⴷⴷⴰⴷ ⵏ ⴷⵖⵉ (${currentTimeMorocco}): ⵙⴰⵍⵓⵏ ⵉⵏⵏⵓⵔⵣⵎ ⴷⵖⵉ ⴰⵔ 22:00.`,
        zh: `📌 当前状态 (${currentTimeMorocco})：门店目前营业中，至 22:00。`,
        pt: `📌 Estado atual (${currentTimeMorocco}): O salão está ABERTO agora até às 22:00.`,
        de: `📌 Aktueller Status (${currentTimeMorocco}): Der Salon ist jetzt bis 22:00 GEÖFFNET.`,
        hi: `📌 वर्तमान स्थिति (${currentTimeMorocco}): सैलून अभी 22:00 तक खुला है।`,
        ar: `📌 الحالة الآن (${currentTimeMorocco}): الصالون محلول دابا ومستمر حتى لـ 22:00.`,
      });
    }
    if (totalMinutes < 15 * 60) {
      return pickLang(lang, {
        fr: `📌 Statut actuel (${currentTimeMorocco}) : Aujourd’hui vendredi, ouverture à 15:00 après la prière.`,
        en: `📌 Current status (${currentTimeMorocco}): Today is Friday—the salon opens at 15:00.`,
        es: `📌 Estado actual (${currentTimeMorocco}): Hoy es viernes, abrimos a las 15:00.`,
        amz: `📌 ⴰⴷⴷⴰⴷ ⵏ ⴷⵖⵉ (${currentTimeMorocco}): ⴰⵙⵙ-ⴰ ⴷ ⵍⵊⵎⵄⴰ, ⴰⵏⵏⵓⵔⵣⵎ ⵖ 15:00.`,
        zh: `📌 当前状态 (${currentTimeMorocco})：今天是周五，下午 15:00 开始营业。`,
        pt: `📌 Estado atual (${currentTimeMorocco}): Hoje é sexta-feira — abrimos às 15:00.`,
        de: `📌 Aktueller Status (${currentTimeMorocco}): Heute ist Freitag — Öffnung um 15:00 Uhr.`,
        hi: `📌 वर्तमान स्थिति (${currentTimeMorocco}): आज शुक्रवार है — सैलून 15:00 बजे खुलेगा।`,
        ar: `📌 الحالة الآن (${currentTimeMorocco}): اليوم الجمعة، الصالون كيفتح مع 15:00 (بعد صلاة الجمعة) حتى لـ 22:00.`,
      });
    }
    return pickLang(lang, {
      fr: `📌 Statut actuel (${currentTimeMorocco}) : Fermé pour ce soir (fermeture à 22:00).`,
      en: `📌 Current status (${currentTimeMorocco}): Closed for tonight (closed at 22:00).`,
      es: `📌 Estado actual (${currentTimeMorocco}): Cerrado por hoy (cierre a las 22:00).`,
      amz: `📌 ⴰⴷⴷⴰⴷ ⵏ ⴷⵖⵉ (${currentTimeMorocco}): ⵉⵇⵇⵏ ⵉ ⵢⵉⴹ-ⴰ (ⵉⵇⵇⵏ ⵖ 22:00).`,
      zh: `📌 当前状态 (${currentTimeMorocco})：今日已打烊（22:00 关门）。`,
      pt: `📌 Estado atual (${currentTimeMorocco}): Fechado por hoje (encerra às 22:00).`,
      de: `📌 Aktueller Status (${currentTimeMorocco}): Für heute geschlossen (Schließung um 22:00 Uhr).`,
      hi: `📌 वर्तमान स्थिति (${currentTimeMorocco}): आज रात के लिए बंद (22:00 बजे बंद)।`,
      ar: `📌 الحالة الآن (${currentTimeMorocco}): الصالون سالا الخدمة لهاد الليلة (كيسد مع 22:00).`,
    });
  }

  const inMorning = totalMinutes >= 11 * 60 && totalMinutes < 13 * 60;
  const inAfternoonBreak = totalMinutes >= 13 * 60 && totalMinutes < 16 * 60;
  const inEvening = totalMinutes >= 16 * 60 && totalMinutes < 22 * 60;

  if (inMorning || inEvening) {
    const until = inMorning ? '13:00' : '22:00';
    return pickLang(lang, {
      fr: `📌 Statut actuel (${currentTimeMorocco}) : Le salon est OUVERT en ce moment jusqu’à ${until}.`,
      en: `📌 Current status (${currentTimeMorocco}): The salon is OPEN right now until ${until}.`,
      es: `📌 Estado actual (${currentTimeMorocco}): El salón está ABIERTO hasta las ${until}.`,
      amz: `📌 ⴰⴷⴷⴰⴷ ⵏ ⴷⵖⵉ (${currentTimeMorocco}): ⵙⴰⵍⵓⵏ ⵉⵏⵏⵓⵔⵣⵎ ⴷⵖⵉ ⴰⵔ ${until}.`,
      zh: `📌 当前状态 (${currentTimeMorocco})：门店目前营业中，至 ${until}。`,
      pt: `📌 Estado atual (${currentTimeMorocco}): O salão está ABERTO agora até às ${until}.`,
      de: `📌 Aktueller Status (${currentTimeMorocco}): Der Salon ist jetzt bis ${until} GEÖFFNET.`,
      hi: `📌 वर्तमान स्थिति (${currentTimeMorocco}): सैलून अभी ${until} तक खुला है।`,
      ar: `📌 الحالة الآن (${currentTimeMorocco}): الصالون محلول دابا ومستمر حتى لـ ${until}.`,
    });
  }
  if (inAfternoonBreak) {
    return pickLang(lang, {
      fr: `📌 Statut actuel (${currentTimeMorocco}) : Pause de midi (13:00–16:00). Réouverture à 16:00.`,
      en: `📌 Current status (${currentTimeMorocco}): Midday break (13:00–16:00). Reopening at 16:00.`,
      es: `📌 Estado actual (${currentTimeMorocco}): Pausa del mediodía (13:00–16:00). Reabrimos a las 16:00.`,
      amz: `📌 ⴰⴷⴷⴰⴷ ⵏ ⴷⵖⵉ (${currentTimeMorocco}): ⴰⵙⴳⵓⵏⴼⵓ (13:00–16:00). ⴰⵏⵏⵓⵔⵣⵎ ⵖ 16:00.`,
      zh: `📌 当前状态 (${currentTimeMorocco})：午休时段 (13:00–16:00)，16:00 重新营业。`,
      pt: `📌 Estado atual (${currentTimeMorocco}): Pausa de almoço (13:00–16:00). Reabre às 16:00.`,
      de: `📌 Aktueller Status (${currentTimeMorocco}): Mittagspause (13:00–16:00). Wiedereröffnung um 16:00 Uhr.`,
      hi: `📌 वर्तमान स्थिति (${currentTimeMorocco}): दोपहर का विश्राम (13:00–16:00)। 16:00 बजे फिर से खुलेगा।`,
      ar: `📌 الحالة الآن (${currentTimeMorocco}): الصالون دابا ففترة استراحة منتصف النهار، وكيفتح من جديد مع 16:00 حتى لـ 22:00.`,
    });
  }
  if (totalMinutes < 11 * 60) {
    return pickLang(lang, {
      fr: `📌 Statut actuel (${currentTimeMorocco}) : Ouverture prévue aujourd’hui à 11:00.`,
      en: `📌 Current status (${currentTimeMorocco}): Opening today at 11:00.`,
      es: `📌 Estado actual (${currentTimeMorocco}): Abrimos hoy a las 11:00.`,
      amz: `📌 ⴰⴷⴷⴰⴷ ⵏ ⴷⵖⵉ (${currentTimeMorocco}): ⴰⵏⵏⵓⵔⵣⵎ ⴰⵙⵙ-ⴰ ⵖ 11:00.`,
      zh: `📌 当前状态 (${currentTimeMorocco})：今日预计 11:00 开始营业。`,
      pt: `📌 Estado atual (${currentTimeMorocco}): Abertura hoje às 11:00.`,
      de: `📌 Aktueller Status (${currentTimeMorocco}): Öffnet heute um 11:00 Uhr.`,
      hi: `📌 वर्तमान स्थिति (${currentTimeMorocco}): आज 11:00 बजे खुलेगा।`,
      ar: `📌 الحالة الآن (${currentTimeMorocco}): مازال شوية، الصالون كيفتح اليوم مع 11:00.`,
    });
  }
  return pickLang(lang, {
    fr: `📌 Statut actuel (${currentTimeMorocco}) : Fermé pour ce soir (fermeture à 22:00).`,
    en: `📌 Current status (${currentTimeMorocco}): Closed for tonight (closed at 22:00).`,
    es: `📌 Estado actual (${currentTimeMorocco}): Cerrado por hoy (cierre a las 22:00).`,
    amz: `📌 ⴰⴷⴷⴰⴷ ⵏ ⴷⵖⵉ (${currentTimeMorocco}): ⵉⵇⵇⵏ ⵉ ⵢⵉⴹ-ⴰ (ⵉⵇⵇⵏ ⵖ 22:00).`,
    zh: `📌 当前状态 (${currentTimeMorocco})：今日已打烊（22:00 关门）。`,
    pt: `📌 Estado atual (${currentTimeMorocco}): Fechado por hoje (encerra às 22:00).`,
    de: `📌 Aktueller Status (${currentTimeMorocco}): Für heute geschlossen (Schließung um 22:00 Uhr).`,
    hi: `📌 वर्तमान स्थिति (${currentTimeMorocco}): आज रात के लिए बंद (22:00 बजे बंद)।`,
    ar: `📌 الحالة الآن (${currentTimeMorocco}): الصالون سالا الخدمة لهاد الليلة (كيسد مع 22:00).`,
  });
}

function formatRowSlotsLine(
  dayLabel: string,
  dateStr: string,
  row: AssistantPublicAvailabilityRow,
  lang: Language,
  specificHour?: string | null
): string {
  const openList = (row.openSlots || []).slice(0, 6);
  const moreOpenCount = Math.max(0, (row.openSlots || []).length - openList.length);
  const bookedList = (row.bookedSlots || []).slice(0, 4);

  let hourBadge = '';
  if (specificHour) {
    if ((row.openSlots || []).includes(specificHour)) {
      hourBadge = pickLang(lang, {
        fr: ` [✅ ${specificHour} est LIBRE]`,
        en: ` [✅ ${specificHour} is FREE]`,
        es: ` [✅ ${specificHour} está LIBRE]`,
        amz: ` [✅ ${specificHour} ⵢⴰⵔⴰ]`,
        zh: ` [✅ ${specificHour} 空闲]`,
        pt: ` [✅ ${specificHour} LIVRE]`,
        de: ` [✅ ${specificHour} FREI]`,
        hi: ` [✅ ${specificHour} खाली है]`,
        ar: ` [✅ ${specificHour} متاح وخاوي]`,
      });
    } else if ((row.bookedSlots || []).includes(specificHour)) {
      hourBadge = pickLang(lang, {
        fr: ` [⏳ ${specificHour} est DÉJÀ RÉSERVÉ]`,
        en: ` [⏳ ${specificHour} is BOOKED]`,
        es: ` [⏳ ${specificHour} está OCUPADO]`,
        amz: ` [⏳ ${specificHour} ⵉⵜⵜⵡⴰⵃⵊⵣ]`,
        zh: ` [⏳ ${specificHour} 已预约]`,
        pt: ` [⏳ ${specificHour} RESERVADO]`,
        de: ` [⏳ ${specificHour} GEBUCHT]`,
        hi: ` [⏳ ${specificHour} बुक है]`,
        ar: ` [⏳ ${specificHour} محجوز حالياً]`,
      });
    }
  }

  const plusSuffix = moreOpenCount > 0 ? ` (+${moreOpenCount})` : '';
  const nextOpen = (row.openSlots || [])[0] || null;

  const nextStr = nextOpen
    ? pickLang(lang, {
        fr: `\n  ⚡ Prochain créneau libre : ${nextOpen}`,
        en: `\n  ⚡ Next open slot: ${nextOpen}`,
        es: `\n  ⚡ Próximo turno libre: ${nextOpen}`,
        amz: `\n  ⚡ ⴰⵣⵎⵣ ⵢⴰⵔⴰⵏ ⵉⵇⵇⵏⵏ: ${nextOpen}`,
        zh: `\n  ⚡ 最近空位：${nextOpen}`,
        pt: `\n  ⚡ Próximo horário livre: ${nextOpen}`,
        de: `\n  ⚡ Nächster freier Termin: ${nextOpen}`,
        hi: `\n  ⚡ अगला खाली स्लॉट: ${nextOpen}`,
        ar: `\n  ⚡ أقرب وقت متاح: ${nextOpen}`,
      })
    : '';
  const freeStr =
    openList.length > 0
      ? pickLang(lang, {
          fr: `✅ Libres : ${openList.join(' • ')}${plusSuffix}`,
          en: `✅ Open: ${openList.join(' • ')}${plusSuffix}`,
          es: `✅ Libres: ${openList.join(' • ')}${plusSuffix}`,
          amz: `✅ ⵢⴰⵔⴰⵏ: ${openList.join(' • ')}${plusSuffix}`,
          zh: `✅ 空位：${openList.join(' • ')}${plusSuffix}`,
          pt: `✅ Livres: ${openList.join(' • ')}${plusSuffix}`,
          de: `✅ Frei: ${openList.join(' • ')}${plusSuffix}`,
          hi: `✅ खाली: ${openList.join(' • ')}${plusSuffix}`,
          ar: `✅ خاوي: ${openList.join(' • ')}${plusSuffix}`,
        })
      : pickLang(lang, {
          fr: '❌ Complet',
          en: '❌ Full',
          es: '❌ Completo',
          amz: '❌ ⵉⵛⵛⵓⵕ',
          zh: '❌ 已满',
          pt: '❌ Lotado',
          de: '❌ Ausgebucht',
          hi: '❌ फुल',
          ar: '❌ ممتلئ',
        });
  const bookedStr =
    bookedList.length > 0
      ? pickLang(lang, {
          fr: `\n  ⏳ Réservés : ${bookedList.join(' • ')}`,
          en: `\n  ⏳ Booked: ${bookedList.join(' • ')}`,
          es: `\n  ⏳ Ocupados: ${bookedList.join(' • ')}`,
          amz: `\n  ⏳ ⵜⵜⵡⴰⵃⵊⵣⵏ: ${bookedList.join(' • ')}`,
          zh: `\n  ⏳ 已约：${bookedList.join(' • ')}`,
          pt: `\n  ⏳ Ocupados: ${bookedList.join(' • ')}`,
          de: `\n  ⏳ Gebucht: ${bookedList.join(' • ')}`,
          hi: `\n  ⏳ बुक: ${bookedList.join(' • ')}`,
          ar: `\n  ⏳ محجوز: ${bookedList.join(' • ')}`,
        })
      : '';

  return `• ${dayLabel} (${dateStr})${hourBadge}${nextStr}\n  ${freeStr}${bookedStr}`;
}

function buildBarberSpecificAvailabilityReply(
  barber: AssistantPublicBarber,
  dayScope: DayScope,
  ctx: AssistantPublicContext,
  lang: Language,
  seed: string,
  recentAssistantTexts: string[],
  specificHour?: string | null,
  isMultiDay = false
): string {
  const bNorm = normalizeAssistantText(barber.name);
  const grouped = groupAvailabilityByDate(ctx.availability || []);

  const findBarberRow = (items: AssistantPublicAvailabilityRow[]) =>
    items.find((i) => normalizeAssistantText(i.barberName) === bNorm) || null;

  const lines: string[] = [];
  const isAskingMonday = dayScope.kind === 'weekday' && dayScope.weekday === 1;
  const mondayGroupForBarber = isAskingMonday
    ? grouped.find((g) => isMondayDateStr(g.date))
    : undefined;
  const mondayRowForBarber = mondayGroupForBarber
    ? findBarberRow(mondayGroupForBarber.items)
    : null;
  const isMondayClosedForBarber =
    isAskingMonday && (!mondayRowForBarber || mondayRowForBarber.status === 'closed_day');

  if (isMondayClosedForBarber) {
    lines.push(
      pickLang(lang, {
        fr: `📅 Lundi est fermé sur le planning actuel. Prochain créneau de ${barber.name} :`,
        en: `📅 Monday is closed on the current schedule. ${barber.name}'s next open schedule:`,
        es: `📅 El lunes está cerrado en el horario actual. Próximo turno de ${barber.name}:`,
        amz: `📅 ⴰⵢⵏⴰⵙ ⵉⵇⵇⵏ ⴷⵉ ⵜⴼⵍⵡⵉⵜ ⵏ ⴷⵖⵉ. ⴰⵣⵎⵣ ⵉⵇⵇⵏⵏ ⵖⵓⵔ ${barber.name}:`,
        zh: `📅 当前排班周一休息。${barber.name} 接下来的可约时段：`,
        pt: `📅 Segunda-feira está fechado no horário atual. Próximo horário de ${barber.name}:`,
        de: `📅 Montag ist laut Plan geschlossen. Nächster verfügbarer Termin bei ${barber.name}:`,
        hi: `📅 वर्तमान शेड्यूल में सोमवार बंद है। ${barber.name} के अगले उपलब्ध समय:`,
        ar: `📅 يوم الإثنين مسدود فالتوقيت الحالي. أقرب وقت عند ${barber.name}:`,
      })
    );
  } else {
    const headerVariants =
      lang === 'fr'
        ? [`💈 Créneaux libres pour ${barber.name} :`, `💈 Disponibilités chez ${barber.name} :`]
        : lang === 'en'
        ? [`💈 Open vs. booked slots for ${barber.name}:`, `💈 Schedule for ${barber.name}:`]
        : lang === 'es'
        ? [`💈 Turnos disponibles para ${barber.name}:`]
        : lang === 'zh'
        ? [`💈 ${barber.name} 的可约与已约时段：`]
        : lang === 'pt'
        ? [`💈 Horários disponíveis para ${barber.name}:`]
        : lang === 'de'
        ? [`💈 Verfügbare & gebuchte Zeiten bei ${barber.name}:`]
        : lang === 'hi'
        ? [`💈 ${barber.name} के खाली व बुक किए गए स्लॉट:`]
        : lang === 'amz'
        ? [`💈 ⵉⵣⵎⴰⵣ ⵢⴰⵔⴰⵏ ⵖⵓⵔ ${barber.name}:`]
        : [
            `💈 الأوقات عند ${barber.name}:`,
            `💈 ها هي الساعات الخاوية والمحجوزة عند ${barber.name}:`,
            `💈 مواعيد ${barber.name} القريبة:`,
          ];
    lines.push(pickVariedTemplate(headerVariants, `${seed}-hdr`, recentAssistantTexts));
  }

  const candidateGroups = isMondayClosedForBarber
    ? selectTargetGroups(grouped, { kind: 'upcoming' }, ctx.todayDate)
    : selectTargetGroups(grouped, dayScope, ctx.todayDate);
  const maxDaysToShow = isMultiDay ? 2 : 1;
  let shownCount = 0;
  let totalOpenSlotsFound = 0;

  candidateGroups.forEach((group, idx) => {
    const row = findBarberRow(group.items);
    if (!row) return;

    if (row.status === 'closed_day') {
      if (idx === 0 && !isMondayClosedForBarber) {
        lines.push(
          pickLang(lang, {
            fr: `• ${group.dayLabel} (${group.date}) : Salon fermé sur ce jour.`,
            en: `• ${group.dayLabel} (${group.date}): Salon closed on this day.`,
            es: `• ${group.dayLabel} (${group.date}): Cerrado este día.`,
            amz: `• ${group.dayLabel} (${group.date}): ⵙⴰⵍⵓⵏ ⵉⵇⵇⵏ ⴰⵙⵙ-ⴰ.`,
            zh: `• ${group.dayLabel} (${group.date})：门店当天休息。`,
            pt: `• ${group.dayLabel} (${group.date}): Salão fechado neste dia.`,
            de: `• ${group.dayLabel} (${group.date}): Salon an diesem Tag geschlossen.`,
            hi: `• ${group.dayLabel} (${group.date}): सैलून इस दिन बंद है।`,
            ar: `• ${group.dayLabel} (${group.date}): الصالون مسدود فهاد النهار حسب التوقيت.`,
          })
        );
      }
      return;
    }

    if (row.status === 'barber_off') {
      if (idx <= 1) {
        lines.push(
          pickLang(lang, {
            fr: `• ${group.dayLabel} (${group.date}) : ${barber.name} est en repos.`,
            en: `• ${group.dayLabel} (${group.date}): ${barber.name} is off.`,
            es: `• ${group.dayLabel} (${group.date}): ${barber.name} descansa.`,
            amz: `• ${group.dayLabel} (${group.date}): ${barber.name} ⴷⵉ ⵜⵙⴳⵓⵏⴼⵓⵜ.`,
            zh: `• ${group.dayLabel} (${group.date})：${barber.name} 休息。`,
            pt: `• ${group.dayLabel} (${group.date}): ${barber.name} está de folga.`,
            de: `• ${group.dayLabel} (${group.date}): ${barber.name} hat frei.`,
            hi: `• ${group.dayLabel} (${group.date}): ${barber.name} अवकाश पर हैं।`,
            ar: `• ${group.dayLabel} (${group.date}): ${barber.name} ففترة راحة.`,
          })
        );
      }
      return;
    }

    const effectiveMaxDays = !isMultiDay && totalOpenSlotsFound === 0 ? 2 : maxDaysToShow;
    if (shownCount >= effectiveMaxDays) return;
    shownCount += 1;
    totalOpenSlotsFound += (row.openSlots || []).length;
    lines.push(formatRowSlotsLine(group.dayLabel, group.date, row, lang, specificHour));
  });

  if (totalOpenSlotsFound === 0) {
    lines.push(
      pickLang(lang, {
        fr: '\nAucun créneau libre affiché ici — ouvrez « Réserver maintenant » pour vérifier un autre jour ou un autre barbier.',
        en: '\nNo open slots in this day—tap "Book Now" to check another day or barber.',
        es: '\nSin turnos libres aquí—pulsa "Reservar ahora" para ver otro día u otro barbero.',
        amz: '\nⵓⵔ ⵍⵍⵉⵏ ⵉⵣⵎⴰⵣ ⵢⴰⵔⴰⵏ ⴰⵙⵙ-ⴰ — ⴰⴷⵔ ⵖⴼ «ⵃⵊⵣ ⴷⵖⵉ».',
        zh: '\n当天暂无空位 — 请点击“立即预约”查看其他日期或其他理发师。',
        pt: '\nSem vagas neste dia — toque em "Reservar agora" para ver outro dia ou barbeiro.',
        de: '\nKeine freien Termine an diesem Tag — tippen Sie auf „Jetzt buchen“ für andere Tage/Barber.',
        hi: '\nइस दिन कोई खाली स्लॉट नहीं — अन्य दिन या नाई देखने के लिए "अभी बुक करें" दबाएं।',
        ar: '\nهاد اليوم عامر عنده — ضغط على «احجز موعد الآن» تشوف نهار آخر أو حلاق آخر.',
      })
    );
  } else {
    const shortName = barber.name.split(' ')[0];
    const ctaVariants =
      lang === 'fr'
        ? [`\n👉 Appuyez sur « Réserver avec ${shortName} » ci-dessous pour bloquer votre tour.`]
        : lang === 'en'
        ? [`\n👉 Tap "Book with ${shortName}" below to lock in your time.`]
        : lang === 'es'
        ? [`\n👉 Pulsa abajo para reservar tu turno libre con ${barber.name}.`]
        : lang === 'zh'
        ? [`\n👉 点击下方“预约 ${shortName}”锁定您的时段。`]
        : lang === 'pt'
        ? [`\n👉 Toque em "Reservar com ${shortName}" abaixo para garantir o seu horário.`]
        : lang === 'de'
        ? [`\n👉 Tippen Sie unten auf „Bei ${shortName} buchen“, um Ihren Termin zu sichern.`]
        : lang === 'hi'
        ? [`\n👉 अपना समय पक्का करने के लिए नीचे "${shortName} के साथ बुक करें" दबाएं।`]
        : lang === 'amz'
        ? [`\n👉 ⴰⴷⵔ ⵖⴼ «ⵃⵊⵣ ⴷ ${shortName}» ⴷⴷⴰⵡ-ⴰⵙ.`]
        : [
            `\n👉 ضغط على «احجز عند ${shortName}» التحت باش تشد نوبتك.`,
            `\n👉 تقدر تثبّت الساعة لي عجباتك عند ${shortName} من الزر التحت.`,
          ];
    lines.push(pickVariedTemplate(ctaVariants, `${seed}-cta`, recentAssistantTexts));
  }

  return lines.join('\n');
}

function buildBestVisitTimeReply(ctx: AssistantPublicContext, lang: Language): string {
  const grouped = groupAvailabilityByDate(ctx.availability || []);
  const morningSlots: string[] = [];
  const earlyEveningSlots: string[] = [];

  for (const group of grouped) {
    const openRows = group.items.filter((i) => i.status === 'open' && i.openSlots.length > 0);
    if (openRows.length === 0) continue;

    openRows.forEach((row) => {
      row.openSlots.forEach((slot) => {
        const hour = Number(slot.split(':')[0]);
        if (hour <= 12 && morningSlots.length < 4) {
          morningSlots.push(`${group.dayLabel} ${slot} (${row.barberName})`);
        } else if (hour >= 15 && hour <= 17 && earlyEveningSlots.length < 4) {
          earlyEveningSlots.push(`${group.dayLabel} ${slot} (${row.barberName})`);
        }
      });
    });
    if (morningSlots.length >= 2 && earlyEveningSlots.length >= 2) break;
  }

  const title = pickLang(lang, {
    fr: '⏰ Meilleurs moments pour passer plus sereinement :',
    en: '⏰ Quietest times to visit Salon Boumlik:',
    es: '⏰ Horas más tranquilas para visitar Salon Boumlik:',
    amz: '⏰ ⵉⵣⵎⴰⵣ ⵉⵔⵅⴰⵏ ⴱⵍⴰ ⵜⵓⴳⵜⵜ ⵏ ⵎⵉⴷⴷⵏ:',
    zh: '⏰ 最清闲的到店时段建议：',
    pt: '⏰ Melhores horários mais calmos para visitar:',
    de: '⏰ Ruhigste Besuchszeiten bei Salon Boumlik:',
    hi: '⏰ बिना भीड़ के आने का सबसे शांत समय:',
    ar: '⏰ أحسن الأوقات باش تحسن على خاطرك وبلا زحام في صالون بومليك:',
  });
  const tip = pickLang(lang, {
    fr: '• Matin (11:00 – 13:00, hors vendredi) et début d’après-midi (16:00 – 17:30) sont généralement plus calmes que la soirée (19:00 – 21:30).',
    en: '• Late morning (11:00–13:00, Tue–Thu & weekend) and early afternoon (16:00–17:30) are typically calmer than peak evening hours (19:00–21:30).',
    es: '• Mañana (11:00–13:00, excepto viernes) y primera hora de la tarde (16:00–17:30) suelen ser más tranquilas que la noche (19:00–21:30).',
    amz: '• ⵜⵉⴼⴰⵡⵜ (11:00 – 13:00) ⴷ ⵓⵣⵣⴰⵍ (16:00 – 17:30) ⴼⵓⵍⴽⵉⵏ ⵓⴳⴳⴰⵔ ⵏ ⵜⵎⴷⴷⵉⵜ (19:00 – 21:30).',
    zh: '• 上午 (11:00–13:00，周五除外) 和下午早些时候 (16:00–17:30) 通常比晚间高峰期 (19:00–21:30) 更清闲。',
    pt: '• Manhã (11:00–13:00, exceto sexta) e início da tarde (16:00–17:30) são geralmente mais calmos do que a noite (19:00–21:30).',
    de: '• Vormittags (11:00–13:00, außer Fr) und am frühen Nachmittag (16:00–17:30) ist es meist ruhiger als abends (19:00–21:30).',
    hi: '• सुबह (11:00–13:00, शुक्रवार को छोड़कर) और दोपहर बाद (16:00–17:30) शाम के पीक समय (19:00–21:30) से अधिक शांत रहते हैं।',
    ar: '• الفترة الصباحية (11:00 – 13:00 ما عدا الجمعة) وبداية العشية (16:00 – 17:30) كتكون أهدأ بزاف من وقت الذروة بالليل (19:00 – 21:30).',
  });
  const mLine =
    morningSlots.length > 0
      ? pickLang(lang, {
          fr: `• Créneaux calmes du matin : ${morningSlots.join(' • ')}`,
          en: `• Calm morning openings: ${morningSlots.join(' • ')}`,
          es: `• Turnos tranquilos por la mañana: ${morningSlots.join(' • ')}`,
          amz: `• ⵉⵣⵎⴰⵣ ⵏ ⵜⴼⴰⵡⵜ: ${morningSlots.join(' • ')}`,
          zh: `• 上午清闲空位：${morningSlots.join(' • ')}`,
          pt: `• Vagas calmas de manhã: ${morningSlots.join(' • ')}`,
          de: `• Ruhige Vormittagstermine: ${morningSlots.join(' • ')}`,
          hi: `• सुबह के शांत खाली स्लॉट: ${morningSlots.join(' • ')}`,
          ar: `• ساعات صباحية خاوية دابا: ${morningSlots.join(' • ')}`,
        })
      : '';
  const eLine =
    earlyEveningSlots.length > 0
      ? pickLang(lang, {
          fr: `• Créneaux début d’après-midi : ${earlyEveningSlots.join(' • ')}`,
          en: `• Early afternoon openings: ${earlyEveningSlots.join(' • ')}`,
          es: `• Turnos a primera hora de la tarde: ${earlyEveningSlots.join(' • ')}`,
          amz: `• ⵉⵣⵎⴰⵣ ⵏ ⵓⵣⵣⴰⵍ: ${earlyEveningSlots.join(' • ')}`,
          zh: `• 下午早段空位：${earlyEveningSlots.join(' • ')}`,
          pt: `• Vagas no início da tarde: ${earlyEveningSlots.join(' • ')}`,
          de: `• Frühe Nachmittagstermine: ${earlyEveningSlots.join(' • ')}`,
          hi: `• दोपहर बाद के खाली स्लॉट: ${earlyEveningSlots.join(' • ')}`,
          ar: `• ساعات بداية العشية الخاوية: ${earlyEveningSlots.join(' • ')}`,
        })
      : '';

  return [title, tip, mLine, eLine].filter(Boolean).join('\n');
}

function buildAvailabilitySummary(
  dayScope: DayScope,
  ctx: AssistantPublicContext,
  lang: Language,
  specificHour?: string | null,
  isMultiDay = false
): string {
  const rows = ctx.availability || [];
  if (rows.length === 0) {
    return pickLang(lang, {
      fr: 'Consultez le calendrier de réservation pour voir les prochains créneaux disponibles.',
      en: 'Please open the booking form to view the next open time slots.',
      es: 'Abre el formulario de reserva para consultar los próximos turnos disponibles.',
      amz: 'ⵏⵏⵓⵔⵣⵎ «ⵃⵊⵣ» ⴰⴷ ⵜⵥⵕⴹ ⵉⵣⵎⴰⵣ ⵢⴰⵔⴰⵏ.',
      zh: '请打开预约页面查看接下来的可约时段。',
      pt: 'Abra o formulário de reserva para ver os próximos horários disponíveis.',
      de: 'Öffnen Sie das Buchungsformular, um die nächsten freien Zeiten zu sehen.',
      hi: 'अगले खाली समय देखने के लिए कृपया बुकिंग फॉर्म खोलें।',
      ar: 'يمكنك الضغط على «احجز موعد الآن» للاطلاع على الأوقات المفتوحة مباشرة.',
    });
  }

  const grouped = groupAvailabilityByDate(rows);
  const isAskingMonday = dayScope.kind === 'weekday' && dayScope.weekday === 1;
  const mondayGroups = isAskingMonday ? grouped.filter((g) => isMondayDateStr(g.date)) : [];
  const isMondayActuallyClosed =
    isAskingMonday &&
    (mondayGroups.length === 0 ||
      mondayGroups.every((g) => g.items.every((i) => i.status === 'closed_day')));

  const targetGroups = isMondayActuallyClosed
    ? selectTargetGroups(grouped, { kind: 'upcoming' }, ctx.todayDate)
    : selectTargetGroups(grouped, dayScope, ctx.todayDate);
  const maxOpenDays = isMultiDay ? 2 : 1;

  const lines: string[] = [];
  if (isMondayActuallyClosed) {
    lines.push(
      pickLang(lang, {
        fr: '📅 Lundi est fermé sur le planning actuel. Prochain jour ouvert :',
        en: '📅 Monday is closed on the current schedule. Next open day:',
        es: '📅 Los lunes están cerrados en el horario actual. Próximo día disponible:',
        amz: '📅 ⴰⵢⵏⴰⵙ ⵉⵇⵇⵏ ⴷⵉ ⵜⴼⵍⵡⵉⵜ. ⴰⵙⵙ ⵉⵏⵏⵓⵔⵣⵎⵏ ⵉⵇⵇⵏⵏ:',
        zh: '📅 当前排班周一休息。下一个营业日：',
        pt: '📅 Segunda-feira está fechado no horário atual. Próximo dia aberto:',
        de: '📅 Montag ist laut aktuellem Plan geschlossen. Nächster offener Tag:',
        hi: '📅 वर्तमान शेड्यूल में सोमवार बंद है। अगला खुला दिन:',
        ar: '📅 يوم الإثنين مسدود فالتوقيت الحالي. أقرب نهار مفتوح:',
      })
    );
  }

  let openDaysCount = 0;
  for (const group of targetGroups) {
    if (openDaysCount >= maxOpenDays) break;

    const allClosed = group.items.every((i) => i.status === 'closed_day');
    if (allClosed) {
      if (!isMondayActuallyClosed && lines.length === 0) {
        lines.push(
          pickLang(lang, {
            fr: `• ${group.dayLabel} (${group.date}) : Salon fermé sur ce jour.`,
            en: `• ${group.dayLabel} (${group.date}): Salon closed on this day.`,
            es: `• ${group.dayLabel} (${group.date}): Cerrado este día.`,
            amz: `• ${group.dayLabel} (${group.date}): ⵙⴰⵍⵓⵏ ⵉⵇⵇⵏ ⴰⵙⵙ-ⴰ.`,
            zh: `• ${group.dayLabel} (${group.date})：门店当天休息。`,
            pt: `• ${group.dayLabel} (${group.date}): Fechado neste dia.`,
            de: `• ${group.dayLabel} (${group.date}): An diesem Tag geschlossen.`,
            hi: `• ${group.dayLabel} (${group.date}): इस दिन सैलून बंद है।`,
            ar: `• ${group.dayLabel} (${group.date}): الصالون مسدود فهاد النهار.`,
          })
        );
      }
      continue;
    }

    openDaysCount += 1;
    lines.push(`📅 ${group.dayLabel} (${group.date}):`);
    group.items.forEach((b) => {
      if (b.status === 'barber_off') {
        lines.push(
          pickLang(lang, {
            fr: `  - ${b.barberName}: En repos`,
            en: `  - ${b.barberName}: Off`,
            es: `  - ${b.barberName}: Descanso`,
            amz: `  - ${b.barberName}: ⴷⵉ ⵜⵙⴳⵓⵏⴼⵓⵜ`,
            zh: `  - ${b.barberName}: 休息`,
            pt: `  - ${b.barberName}: Folga`,
            de: `  - ${b.barberName}: Frei`,
            hi: `  - ${b.barberName}: अवकाश`,
            ar: `  - ${b.barberName}: ففترة راحة`,
          })
        );
        return;
      }

      const openList = b.openSlots || [];
      const bookedList = b.bookedSlots || [];
      let hourTag = '';
      if (specificHour) {
        if (openList.includes(specificHour)) {
          hourTag = ` (✅ ${specificHour})`;
        } else if (bookedList.includes(specificHour)) {
          hourTag = ` (⏳ ${specificHour})`;
        }
      }

      if (openList.length === 0) {
        const bText = bookedList.length > 0 ? ` (${bookedList.slice(0, 4).join(', ')})` : '';
        lines.push(
          pickLang(lang, {
            fr: `  - ${b.barberName}${hourTag}: Complet${bText}`,
            en: `  - ${b.barberName}${hourTag}: Fully booked${bText}`,
            es: `  - ${b.barberName}${hourTag}: Completo${bText}`,
            amz: `  - ${b.barberName}${hourTag}: ⵉⵛⵛⵓⵕ${bText}`,
            zh: `  - ${b.barberName}${hourTag}: 已约满${bText}`,
            pt: `  - ${b.barberName}${hourTag}: Esgotado${bText}`,
            de: `  - ${b.barberName}${hourTag}: Ausgebucht${bText}`,
            hi: `  - ${b.barberName}${hourTag}: पूरी तरह बुक${bText}`,
            ar: `  - ${b.barberName}${hourTag}: عامر حالياً${bText}`,
          })
        );
        return;
      }

      const nextTag = openList[0] ? ` (⚡ ${openList[0]})` : '';
      const freePreview = openList.slice(0, 5).join(' • ');
      const bookedPreview =
        bookedList.length > 0
          ? pickLang(lang, {
              fr: ` | ⏳ Réservé : ${bookedList.slice(0, 4).join(', ')}`,
              en: ` | ⏳ Booked: ${bookedList.slice(0, 4).join(', ')}`,
              es: ` | ⏳ Ocupado: ${bookedList.slice(0, 4).join(', ')}`,
              amz: ` | ⏳ ⵉⵜⵜⵡⴰⵃⵊⵣ: ${bookedList.slice(0, 4).join(', ')}`,
              zh: ` | ⏳ 已约：${bookedList.slice(0, 4).join(', ')}`,
              pt: ` | ⏳ Ocupado: ${bookedList.slice(0, 4).join(', ')}`,
              de: ` | ⏳ Gebucht: ${bookedList.slice(0, 4).join(', ')}`,
              hi: ` | ⏳ बुक: ${bookedList.slice(0, 4).join(', ')}`,
              ar: ` | ⏳ محجوز: ${bookedList.slice(0, 4).join(', ')}`,
            })
          : '';
      lines.push(`  - ${b.barberName}${hourTag || nextTag}: ✅ ${freePreview}${bookedPreview}`);
    });
  }

  return lines.join('\n');
}

function buildSameSlotMultiBarberReply(
  specificHour: string,
  dayScope: DayScope,
  ctx: AssistantPublicContext,
  lang: Language
): string {
  const rows = ctx.availability || [];
  if (rows.length === 0) {
    return buildAvailabilitySummary(dayScope, ctx, lang, specificHour, false);
  }

  const grouped = groupAvailabilityByDate(rows);
  const isAskingMonday = dayScope.kind === 'weekday' && dayScope.weekday === 1;
  const mondayGroups = isAskingMonday ? grouped.filter((g) => isMondayDateStr(g.date)) : [];
  const isMondayActuallyClosed =
    isAskingMonday &&
    (mondayGroups.length === 0 ||
      mondayGroups.every((g) => g.items.every((i) => i.status === 'closed_day')));

  const targetGroups = isMondayActuallyClosed
    ? selectTargetGroups(grouped, { kind: 'upcoming' }, ctx.todayDate)
    : selectTargetGroups(grouped, dayScope, ctx.todayDate);
  const lines: string[] = [];

  if (isMondayActuallyClosed) {
    lines.push(
      pickLang(lang, {
        fr: '📅 Lundi est fermé sur le planning actuel. Voici la disponibilité pour le prochain jour ouvert :',
        en: '📅 Monday is closed on the current schedule. Checking the next open day instead:',
        es: '📅 Los lunes están cerrados en el horario actual. Consultando el próximo día abierto:',
        amz: '📅 ⴰⵢⵏⴰⵙ ⵉⵇⵇⵏ ⴷⵉ ⵜⴼⵍⵡⵉⵜ. ⴰⵙⵙ ⵉⵏⵏⵓⵔⵣⵎⵏ:',
        zh: '📅 当前排班周一休息，为您查看下一个营业日的空位：',
        pt: '📅 Segunda-feira está fechado. Eis a disponibilidade para o próximo dia aberto:',
        de: '📅 Montag ist geschlossen. Hier die Verfügbarkeit für den nächsten offenen Tag:',
        hi: '📅 सोमवार बंद है। अगले खुले दिन की उपलब्धता देखें:',
        ar: '📅 يوم الإثنين مسدود فالتوقيت الحالي. شوف أقرب نهار مفتوح:',
      })
    );
  }

  const targetGroup = targetGroups.find(
    (g) => !g.items.every((i) => i.status === 'closed_day')
  );
  if (!targetGroup) {
    return buildAvailabilitySummary(dayScope, ctx, lang, specificHour, false);
  }

  const freeAtSlot: AssistantPublicAvailabilityRow[] = [];
  const busyAtSlot: Array<{ row: AssistantPublicAvailabilityRow; reason: 'booked' | 'full' | 'off' | 'outside' }> = [];

  targetGroup.items.forEach((item) => {
    if (item.status === 'barber_off') {
      busyAtSlot.push({ row: item, reason: 'off' });
    } else if (item.status === 'open' && (item.openSlots || []).includes(specificHour)) {
      freeAtSlot.push(item);
    } else if ((item.bookedSlots || []).includes(specificHour)) {
      busyAtSlot.push({ row: item, reason: 'booked' });
    } else if (item.status === 'full' || (item.openSlots || []).length === 0) {
      busyAtSlot.push({ row: item, reason: 'full' });
    } else {
      busyAtSlot.push({ row: item, reason: 'outside' });
    }
  });

  lines.push(
    pickLang(lang, {
      fr: `🕒 Disponibilité le ${targetGroup.dayLabel} (${targetGroup.date}) à ${specificHour} :`,
      en: `🕒 Availability on ${targetGroup.dayLabel} (${targetGroup.date}) at ${specificHour}:`,
      es: `🕒 Disponibilidad el ${targetGroup.dayLabel} (${targetGroup.date}) a las ${specificHour}:`,
      amz: `🕒 ⵉⵣⵎⴰⵣ ⵖ ${targetGroup.dayLabel} (${targetGroup.date}) ⴷⵉ ${specificHour}:`,
      zh: `🕒 ${targetGroup.dayLabel} (${targetGroup.date}) ${specificHour} 的理发师状态：`,
      pt: `🕒 Disponibilidade a ${targetGroup.dayLabel} (${targetGroup.date}) às ${specificHour}:`,
      de: `🕒 Verfügbarkeit am ${targetGroup.dayLabel} (${targetGroup.date}) um ${specificHour}:`,
      hi: `🕒 ${targetGroup.dayLabel} (${targetGroup.date}) को ${specificHour} पर उपलब्धता:`,
      ar: `🕒 وضعية الحلاقين ${targetGroup.dayLabel} (${targetGroup.date}) مع ${specificHour}:`,
    })
  );

  if (freeAtSlot.length > 0) {
    const names = freeAtSlot.map((r) => r.barberName).join(' • ');
    lines.push(
      pickLang(lang, {
        fr: `✅ Barbiers libres à ${specificHour} : ${names}`,
        en: `✅ Barbers FREE at ${specificHour}: ${names}`,
        es: `✅ Barberos libres a las ${specificHour}: ${names}`,
        amz: `✅ ⵉⵎⴽⵔⴰⴹⵏ ⵢⴰⵔⴰⵏ ⵖ ${specificHour}: ${names}`,
        zh: `✅ ${specificHour} 空闲理发师：${names}`,
        pt: `✅ Barbeiros livres às ${specificHour}: ${names}`,
        de: `✅ Freie Barber um ${specificHour}: ${names}`,
        hi: `✅ ${specificHour} पर खाली नाई: ${names}`,
        ar: `✅ متاحين وخاويين مع ${specificHour}: ${names}`,
      })
    );
  } else {
    lines.push(
      pickLang(lang, {
        fr: `❌ Aucun barbier n’est libre exactement à ${specificHour}.`,
        en: `❌ No barber is open right at ${specificHour}.`,
        es: `❌ Ningún barbero disponible exactamente a las ${specificHour}.`,
        amz: `❌ ⵓⵔ ⵉⵍⵍⵉ ⵓⵎⴽⵔⴰⴹ ⵢⴰⵔⴰⵏ ⵖ ${specificHour}.`,
        zh: `❌ ${specificHour} 暂无理发师空闲。`,
        pt: `❌ Nenhum barbeiro disponível exatamente às ${specificHour}.`,
        de: `❌ Um ${specificHour} ist leider kein Barber frei.`,
        hi: `❌ ठीक ${specificHour} पर कोई नाई खाली नहीं है।`,
        ar: `❌ ما كاين حتى حلاق خاوي فـ ${specificHour} بالضبط.`,
      })
    );
  }

  if (busyAtSlot.length > 0) {
    const reasonTag = (reason: 'booked' | 'full' | 'off' | 'outside') => {
      if (reason === 'off') {
        return pickLang(lang, {
          fr: 'en repos',
          en: 'off duty',
          es: 'descanso',
          amz: 'ⵜⴰⵙⴳⵓⵏⴼⵓⵜ',
          zh: '休息',
          pt: 'folga',
          de: 'frei',
          hi: 'अवकाश',
          ar: 'في راحة',
        });
      }
      if (reason === 'booked') {
        return pickLang(lang, {
          fr: 'déjà réservé',
          en: 'booked',
          es: 'reservado',
          amz: 'ⵉⵜⵜⵡⴰⵃⵊⵣ',
          zh: '已约',
          pt: 'reservado',
          de: 'gebucht',
          hi: 'बुक',
          ar: 'محجوز',
        });
      }
      if (reason === 'full') {
        return pickLang(lang, {
          fr: 'complet',
          en: 'full',
          es: 'completo',
          amz: 'ⵉⵛⵛⵓⵕ',
          zh: '已满',
          pt: 'lotado',
          de: 'ausgebucht',
          hi: 'फुल',
          ar: 'ممتلئ',
        });
      }
      return pickLang(lang, {
        fr: 'hors horaire',
        en: 'unavailable',
        es: 'no disponible',
        amz: 'ⵓⵔ ⵢⴰⵔⴰ',
        zh: '不可约',
        pt: 'indisponível',
        de: 'nicht verfügbar',
        hi: 'अनुपलब्ध',
        ar: 'غير متاح',
      });
    };
    const busyDesc = busyAtSlot.map(({ row, reason }) => `${row.barberName} (${reasonTag(reason)})`).join(' • ');
    lines.push(
      pickLang(lang, {
        fr: `⏳ Indisponibles à ${specificHour} : ${busyDesc}`,
        en: `⏳ Busy / Off at ${specificHour}: ${busyDesc}`,
        es: `⏳ Ocupados / descanso: ${busyDesc}`,
        amz: `⏳ ⵓⵔ ⵢⴰⵔⴰ ⵖ ${specificHour}: ${busyDesc}`,
        zh: `⏳ ${specificHour} 不可约/已占：${busyDesc}`,
        pt: `⏳ Ocupados às ${specificHour}: ${busyDesc}`,
        de: `⏳ Belegt / Frei um ${specificHour}: ${busyDesc}`,
        hi: `⏳ ${specificHour} पर व्यस्त / अवकाश: ${busyDesc}`,
        ar: `⏳ مشغولين/عامرين فهاد الساعة: ${busyDesc}`,
      })
    );
  }

  const nearbyAlts = findNearestOpenSlotsAround(targetGroup.items, specificHour, 4);
  if (nearbyAlts.length > 0) {
    const altsFormatted = nearbyAlts
      .map((alt) => `${alt.slot} (${alt.barberNames.slice(0, 3).join('، ')})`)
      .join(' • ');
    lines.push(
      pickLang(lang, {
        fr: `⚡ Créneaux proches disponibles : ${altsFormatted}`,
        en: `⚡ Nearby open alternatives: ${altsFormatted}`,
        es: `⚡ Alternativas cercanas libres: ${altsFormatted}`,
        amz: `⚡ ⵉⵣⵎⴰⵣ ⵢⴰⴹⵏ ⵢⴰⵔⴰⵏ: ${altsFormatted}`,
        zh: `⚡ 相近可约替代时段：${altsFormatted}`,
        pt: `⚡ Alternativas próximas livres: ${altsFormatted}`,
        de: `⚡ Nahegelegene freie Alternativen: ${altsFormatted}`,
        hi: `⚡ आस-पास के खाली विकल्प: ${altsFormatted}`,
        ar: `⚡ أوقات قريبة خاوية بديلة: ${altsFormatted}`,
      })
    );
  }

  return lines.join('\n');
}

function findMatchedServiceKeywordGroup(
  norm: string,
  aNorm: string
): DarijaServiceKeywordGroup | null {
  for (const group of DARIJA_SERVICE_KEYWORD_GROUPS) {
    if (includesAny(norm, group.terms, aNorm)) {
      return group;
    }
  }
  return null;
}

function findMatchingSpecificService(
  norm: string,
  aNorm: string,
  ctx: AssistantPublicContext
): { matched: AssistantPublicService | null; askedUnlistedColoring: boolean } {
  const group = findMatchedServiceKeywordGroup(norm, aNorm);
  if (!group) {
    return { matched: null, askedUnlistedColoring: false };
  }

  const matched =
    ctx.services.find((srv) => {
      const sNorm = normalizeAssistantText(srv.name);
      return group.matchNames.some((m) => sNorm.includes(normalizeAssistantText(m)));
    }) || null;

  const askedUnlistedColoring =
    !matched && (group.id === 'coloring' || includesAny(norm, DARIJA_COLORING_TERMS, aNorm));

  return { matched, askedUnlistedColoring };
}

function buildHaircutAdvice(
  rawMessage: string,
  norm: string,
  aNorm: string,
  ctx: AssistantPublicContext,
  lang: Language,
  recentAssistantTexts: string[],
  styleSelection?: StyleSelectionInput
): string {
  const inferred = inferStyleSelectionFromText(rawMessage, norm, aNorm);
  if (styleSelection || inferred.hasSpecificCues) {
    return buildStructuredBarberingAdvice({
      rawMessage,
      norm,
      aNorm,
      lang,
      ctx,
      recentAssistantTexts,
      styleSelection: styleSelection || inferred.selection,
    });
  }

  const servicesHint = ctx.services
    .slice(0, 4)
    .map((s) => `${s.name} (${s.priceMAD} MAD)`)
    .join(' • ');

  if (lang === 'fr') {
    return [
      pickVariedTemplate(
        [
          'Avec plaisir ! Voici 3 styles très demandés chez Salon Boumlik selon votre confort :',
          'Voici 3 coupes phares adaptées à la majorité des visages chez Salon Boumlik :',
        ],
        rawMessage,
        recentAssistantTexts
      ),
      '1) Taper Fade propre (bas/moyen) + dessus texturé aux ciseaux (~2–3 min de coiffage) : propre et naturel.',
      '2) French Crop texturé + dégradé net (~1–2 min) : moderne, camoufle un front large et résiste bien à la chaleur.',
      '3) Coupe classique aux ciseaux + contours soignés (~2 min) : idéale pour le travail et une repousse harmonieuse.',
      '',
      '💡 Ouvrez l’onglet « Conseiller Coupe » ci-dessus pour préciser la forme de votre visage, vos cheveux, votre barbe et une note personnelle.',
      servicesHint ? `Prestations disponibles : ${servicesHint}` : '',
      'Note : votre barbier ajuste toujours les longueurs exactes après diagnostic sur place.',
    ]
      .filter(Boolean)
      .join('\n');
  }

  if (lang === 'en') {
    return [
      pickVariedTemplate(
        [
          'Glad to help! Here are 3 popular, practical styles at Salon Boumlik:',
          'Here are 3 client-favorite barbering cuts right now at Salon Boumlik:',
        ],
        rawMessage,
        recentAssistantTexts
      ),
      '1) Clean Low/Mid Taper Fade + scissor-textured top (~2–3 min styling): sharp and easy to grow out.',
      '2) Textured French Crop + clean side taper (~1–2 min): modern, softens a broad forehead, low daily effort.',
      '3) Classic Executive Scissor Cut (~2 min): polished for work or study.',
      '',
      '💡 Open the "Haircut Advisor" tab above to select your exact face shape, hair texture, beard style, and any custom note.',
      servicesHint ? `Available services: ${servicesHint}` : '',
      'Reminder: your barber refines final clipper guards and balance in person.',
    ]
      .filter(Boolean)
      .join('\n');
  }

  if (lang === 'es') {
    return [
      '¡Con gusto te ayudamos en Salon Boumlik!',
      '1) Taper Fade limpio + textura superior a tijera (~2–3 min diarios).',
      '2) French Crop texturizado con degradado limpio (~1–2 min).',
      '3) Corte clásico a tijera elegante (~2 min).',
      '',
      '💡 Usa la pestaña "Asesor de Corte" arriba para elegir tu rostro, cabello y barba.',
      servicesHint ? `Servicios disponibles: ${servicesHint}` : '',
      'Nota: tu barbero ajusta los detalles finales en persona.',
    ]
      .filter(Boolean)
      .join('\n');
  }

  if (lang === 'zh' || lang === 'pt' || lang === 'de' || lang === 'hi' || lang === 'amz') {
    return [
      pickLang(lang, {
        zh: '很乐意为您推荐 Salon Boumlik 最受欢迎的 3 款实用发型：',
        pt: 'Com todo o gosto! Aqui estão 3 estilos muito pedidos no Salon Boumlik:',
        de: 'Sehr gerne! Hier sind 3 beliebte, pflegeleichte Haarschnitte bei Salon Boumlik:',
        hi: 'Salon Boumlik के 3 सबसे लोकप्रिय और व्यावहारिक हेयरस्टाइल:',
        amz: 'ⵙ ⵜⵓⵎⵔⵜ! 3 ⵉⵙⵜⴰⵢⵏ ⵏ ⵜⴽⵔⴹⴰ ⵉⴼⵓⵍⴽⵉⵏ ⴳ ⵙⴰⵍⵓⵏ ⴱⵓⵎⵍⵉⴽ:',
      }),
      pickLang(lang, {
        zh: '1) 低/中渐层 Taper Fade + 剪刀纹理顶部（每天打理约 2–3 分钟）：利落自然。',
        pt: '1) Taper Fade limpo (baixo/médio) + topo texturizado à tesoura (aprox. 2–3 min): elegante e prático.',
        de: '1) Sauberer Low/Mid Taper Fade + texturiertes Deckhaar (ca. 2–3 Min. Styling): gepflegt und natürlich.',
        hi: '1) क्लीन लो/मिड टेपर फेड + कैंची से टेक्सचर्ड टॉप (लगभग 2–3 मिनट स्टाइलिंग)।',
        amz: '1) Taper Fade ⵉⵣⴷⵉⴳⵏ + ⵓⴼⵍⵍⴰ ⵙ ⵜⵓⵣⵍⵉⵏ (~2–3 ⵜⵓⵙⴷⵉⴷⵉⵏ).',
      }),
      pickLang(lang, {
        zh: '2) 法式纹理寸头 French Crop + 干净侧边渐变（约 1–2 分钟）：耐热且易打理。',
        pt: '2) French Crop texturizado + degradê limpo (aprox. 1–2 min): moderno e fresco para o calor.',
        de: '2) Texturierter French Crop + sauberer Seitenübergang (ca. 1–2 Min.): modern und pflegeleicht.',
        hi: '2) टेक्सचर्ड फ्रेंच क्रॉप + क्लीन साइड टेपर (लगभग 1–2 मिनट)।',
        amz: '2) French Crop + ⵜⴰⴽⵔⴹⴰ ⵜⴰⵣⴷⵉⴳⵜ (~1–2 ⵜⵓⵙⴷⵉⴷⵉⵏ).',
      }),
      pickLang(lang, {
        zh: '3) 经典商务剪刀修剪 + 精致轮廓（约 2 分钟）：稳重大方。',
        pt: '3) Corte clássico à tesoura + contornos definidos (aprox. 2 min): ideal para trabalho e dia a dia.',
        de: '3) Klassischer Scherenschnitt + saubere Konturen (ca. 2 Min.): ideal für Beruf und Alltag.',
        hi: '3) क्लासिक एग्जीक्यूटिव सिज़र कट (लगभग 2 मिनट): काम और रोज़मर्रा के लिए बेहतरीन।',
        amz: '3) ⵜⴰⴽⵔⴹⴰ ⵜⴰⴽⵍⴰⵙⵉⴽⵜ (~2 ⵜⵓⵙⴷⵉⴷⵉⵏ).',
      }),
      '',
      pickLang(lang, {
        zh: '💡 打开上方“发型顾问”标签页，即可根据您的脸型、发质和胡须定制专属建议。',
        pt: '💡 Abra o separador «Consultor de Corte» acima para escolher formato do rosto, cabelo e barba.',
        de: '💡 Öffnen Sie oben den Tab „Schnittberater“, um Gesichtsform, Haartyp und Bart festzulegen.',
        hi: '💡 अपना चेहरा, बालों का प्रकार और दाढ़ी चुनने के लिए ऊपर "हेयरकट सलाहकार" टैब खोलें।',
        amz: '💡 ⵏⵏⵓⵔⵣⵎ «ⴰⵎⵛⵉⵡⵕ ⵏ ⵜⴽⵔⴹⴰ» ⴰⴼⵍⵍⴰ ⴰⴷ ⵜⵙⵜⵢⴷ ⵓⴷⵎ ⴷ ⵓⵣⵣⴰⵔ ⵏⵏⴽ.',
      }),
      servicesHint ? `${pickLang(lang, { zh: '可用服务：', pt: 'Serviços: ', de: 'Leistungen: ', hi: 'उपलब्ध सेवाएं: ', amz: 'ⵜⵉⵏⴰⴼⵓⵜⵉⵏ: ' })}${servicesHint}` : '',
    ]
      .filter(Boolean)
      .join('\n');
  }

  const intro = pickVariedTemplate(
    [
      'مرحباً بك! ها هما 3 ستايلات عملية ومطلوبة بزاف فصالون بومليك:',
      'أكيد نعاونك تختار تحسينة نقية! شوف هاد 3 اختيارات متوازنة وواضحة:',
    ],
    rawMessage,
    recentAssistantTexts
  );
  return [
    intro,
    '1) تيبر فيد نظيف (Low/Mid Taper) + فوق متدرج بالمقص (~2–3 دقائق تصفيف): مظهر شبابي ونقي كيطوال بتناسق.',
    '2) فرونش كروب متدرج (Textured Crop) + طراساج (~1–2 دقيقة): عملي جداً، يناسب الجو الحار، ويوازن الجبهة العريضة.',
    '3) قصة كلاسيكية بالمقص وتدريج خفيف في الجناب (~2 دقيقة): أنيقة للعمل والدراسة بدون زيرو قاسٍ.',
    '',
    '💡 افتح تبويب «مستشار القصة والستايل» الفوق باش تختار شكل وجهك، نوع شعرك، اللحية، وأي ملاحظة خاصة (مثلاً إبقاء الطول الفوق).',
    servicesHint ? `أبرز الخدمات المتوفرة: ${servicesHint}` : '',
    '📌 تذكير: الحلاق ديالك في الصالون كيضبط معاك المقاسات والتدريج النهائي مباشرة فوق الكرسي.',
  ]
    .filter(Boolean)
    .join('\n');
}

type GuidedServiceKey = 'haircut' | 'beard' | 'combo' | 'protein';

function isExplicitStyleDiagnosticQuery(rawMessage: string, norm: string, aNorm: string): boolean {
  if (rawMessage.includes('(')) return true;
  return includesAny(
    norm,
    [
      'وجه',
      'وجهي',
      'شكل الوجه',
      'نصيحه',
      'اقتراح',
      'اقترح',
      'مناسبه ليا',
      'قصه مناسبه',
      'ستايل',
      'ستيل',
      'تيبر',
      'تايبر',
      'فيد',
      'ديغرادي',
      'ديكرادي',
      'كلاسيك',
      'كروب',
      'شعر مجعد',
      'شعر خفيف',
      'شعر املس',
      'دائري',
      'مربع',
      'طويل',
      'بيضاوي',
      'جبهه',
      'conseil',
      'visage',
      'recommend',
      'face shape',
      'advisor',
      'sugerir',
      'rostro',
    ],
    aNorm
  );
}

function detectGuidedServiceChoice(norm: string, aNorm: string): GuidedServiceKey | null {
  const hasCombo = includesAny(
    norm,
    [
      'بجوج',
      'حسانه + لحيه',
      'حسانه و لحيه',
      'حلاقه + لحيه',
      'شعر ولحيه',
      'اللحيه والشعر',
      'تحسينه ولحيه',
      'بجوج بيهم',
      'bjouj',
      'bjoj',
      'bjuj',
      '7sana w l7ya',
      'coupe + barbe',
      'coupe et barbe',
      'coupe barbe',
      'haircut + beard',
      'haircut and beard',
      'both',
      'corte + barba',
      'ambos',
      'los dos',
      '剪发 + 修须',
      'haarschnitt + bart',
      'हेयरकट + दाढ़ी',
      'ⵜⴰⴽⵔⴹⴰ + ⵜⴰⵎⴰⵔⵜ',
    ],
    aNorm
  );
  const hasBeard = includesAny(
    norm,
    [
      'طراساج',
      'تراساج',
      'طراسي',
      'لحيه',
      'تحديد اللحيه',
      'تحفاف اللحيه',
      'تهذيب اللحيه',
      'نقاد اللحيه',
      'نطراسي اللحيه',
      'barbe',
      'beard',
      'barba',
      'l7ya',
      'lhya',
      'n9ad l7ya',
      't7faf l7ya',
      'trasaj',
      'tracage',
      '修须',
      'bart',
      'दाढ़ी',
      'ⵜⴰⵎⴰⵔⵜ',
    ],
    aNorm
  );
  const hasHaircutService = includesAny(
    norm,
    [
      'حسانه',
      'تحسينه',
      'حلاقه',
      'نضرب حسانه',
      'نحسن شعري',
      '7sana',
      't7sina',
      'thsina',
      'ndreb 7sana',
      'coupe',
      'haircut',
      'corte',
      '剪发',
      'haarschnitt',
      'हेयरकट',
      'ⵜⴰⴽⵔⴹⴰ',
    ],
    aNorm
  );

  if (hasCombo || (hasBeard && hasHaircutService)) {
    return 'combo';
  }
  if (
    includesAny(
      norm,
      ['بروتين', 'كيراتين', 'سوان بروتين', 'proteine', 'protein', 'protin', 'brutine', 'soin proteine', 'keratine', 'keratin', '蛋白护理', 'proteina', 'proteinpflege', 'प्रोटीन', 'ⴰⴱⵔⵓⵜⵉⵏ'],
      aNorm
    )
  ) {
    return 'protein';
  }
  if (hasBeard) {
    return 'beard';
  }
  if (hasHaircutService) {
    return 'haircut';
  }
  return null;
}

function isStep1BarberPromptText(modelText: string): boolean {
  const m = normalizeAssistantText(modelText);
  return (
    m.includes('واش بغيتي تحسن عند') ||
    m.includes('شكون الحلاق لي') ||
    m.includes('اختار الحلاق') ||
    m.includes('مع من بغيتي تحسن') ||
    m.includes('quel barbier') ||
    m.includes('souhaitez-vous reserver avec') ||
    m.includes('which barber') ||
    m.includes('would you like to book with') ||
    m.includes('would you like anouar') ||
    m.includes('prefieres atenderte con') ||
    m.includes('que barbero') ||
    m.includes('选择哪位理发师') ||
    m.includes('com qual barbeiro') ||
    m.includes('welchen barber') ||
    m.includes('किस नाई') ||
    m.includes('ⵎⴰⵏ ⴰⵎⴽⵔⴰⴹ')
  );
}

function isStep2ServicePromptText(modelText: string): boolean {
  const m = normalizeAssistantText(modelText);
  return (
    m.includes('شنو بغيتي دير') ||
    m.includes('واش حسانه ولا طراساج') ||
    m.includes('شنو الخدمه لي بغيتي') ||
    m.includes('اختار الخدمه') ||
    m.includes('quelle prestation souhaitez-vous') ||
    m.includes('que souhaitez-vous faire') ||
    m.includes('choisissez votre prestation') ||
    m.includes('which service would you like') ||
    m.includes('what would you like to do') ||
    m.includes('which service do you want') ||
    m.includes('que servicio prefieres') ||
    m.includes('que servicio') ||
    m.includes('需要哪种服务') ||
    m.includes('que servico prefere') ||
    m.includes('welchen service') ||
    m.includes('कौन सी सेवा') ||
    m.includes('ⵎⴰⵜⵜⴰ ⵜⴰⵏⴰⴼⵓⵜ')
  );
}

function getLastModelText(history: AssistantHistoryEntry[]): string {
  for (let i = history.length - 1; i >= 0; i -= 1) {
    if (history[i].role === 'model') {
      return history[i].text;
    }
  }
  return '';
}

function resolveGuidedStage(
  rawMessage: string,
  history: AssistantHistoryEntry[],
  barbers: AssistantPublicBarber[]
): {
  stage: 'step1_barber' | 'step2_service' | 'step3_result' | null;
  barber: AssistantPublicBarber | null;
  serviceKey: GuidedServiceKey | null;
} {
  const norm = normalizeAssistantText(rawMessage);
  const aNorm = normalizeArabiziText(rawMessage);
  if (!norm) return { stage: null, barber: null, serviceKey: null };

  const prevModelText = getLastModelText(history);
  const prevWasStep1 = isStep1BarberPromptText(prevModelText);
  const prevWasStep2 = isStep2ServicePromptText(prevModelText);

  const directBarber = matchBarberInText(rawMessage, barbers);
  const historyBarber = findBarberFromHistory(history, barbers);
  const serviceChoice = detectGuidedServiceChoice(norm, aNorm);

  const isExplicitStyle = isExplicitStyleDiagnosticQuery(rawMessage, norm, aNorm);
  const asksExplicitPriceQuery = includesAny(
    norm,
    [
      'بكم',
      'شحال',
      'كم الثمن',
      'بشحال',
      'ثمن',
      'اثمنه',
      'سعر',
      'اسعار',
      'عروض',
      'باقه',
      'باقات',
      'قائمه',
      'ch7al',
      'chhal',
      'taman',
      'prix',
      'tarif',
      'tarifs',
      'combien',
      'how much',
      'price',
      'pricing',
      'cost',
      'precio',
      'precios',
      'cuanto',
      'خدمات',
      'الخدمات',
      'services',
      'servicios',
      'ⵉⵜⵉⴳⵏ',
      'ⴰⵜⵉⴳ',
      'ⵜⵉⵏⴰⴼⵓⵜⵉⵏ',
    ],
    aNorm
  );
  const asksLocation = detectLocationIntent(norm, aNorm);
  const asksHours = includesAny(norm, DARIJA_HOURS_TERMS, aNorm);
  const asksTeam = includesAny(norm, DARIJA_TEAM_TERMS, aNorm);
  const asksWifiOrLoyalty = includesAny(norm, DARIJA_WIFI_LOYALTY_TERMS, aNorm);
  const asksBestTime = includesAny(norm, DARIJA_QUIET_TIME_TERMS, aNorm);
  const asksNumberOrContact = includesAny(norm, DARIJA_NUMBER_CONTACT_TERMS, aNorm);
  const dayScope = detectDayScope(norm, aNorm);
  const specificHour = detectSpecificHourQuery(rawMessage);
  const asksExplicitSlots =
    Boolean(specificHour) ||
    dayScope.kind === 'tomorrow' ||
    dayScope.kind === 'after_tomorrow' ||
    dayScope.kind === 'weekday' ||
    includesAny(norm, DARIJA_SLOTS_AVAILABILITY_TERMS, aNorm);

  const wantsHaircut =
    includesAny(
      norm,
      [
        'نحسن',
        'بغيت نحسن',
        'باغي نحسن',
        'بغيت ندير حسانه',
        'باغي ندير حسانه',
        'بغيت نضرب حسانه',
        'بغيت نقصر شعري',
        'بغيت نقاد شعري',
        'نقطع شعري',
        'بغيت نقطع شعري',
        'نضرب ليا تحسينه',
        'دوز نحسن',
        'نحفف شعري',
        'نضرب حسانه',
        'تحسينه',
        'حسانه',
        'حلاقه',
        'نحلق',
        'بجوج',
        'bghit n9t3 ch3ri',
        'n9t3 ch3ri',
        'n7sen rassi',
        'n7ssn',
        'n7sn',
        'nhsn',
        'n7sen',
        'nhssn',
        'nhassen',
        'bghit n7ssn',
        'bghit n7sn',
        'baghi n7ssn',
        'baghi n7sn',
        'bghit nhssn',
        'bghit nhassen',
        'bghit ndir 7sana',
        'baghi ndir coupe',
        'bghit ndreb 7sana',
        'bghit n9ess ch3ri',
        'bghit nqess ch3ri',
        'bghit n9ad ch3ri',
        'bghit n7afef',
        'bghit t7sina',
        'bghit 7sana',
        'je veux une coupe',
        'me couper les cheveux',
        'want a haircut',
        'need a haircut',
        'quiero un corte',
        'cortar el pelo',
        'ⵔⵉⵖ ⴰⴷ ⴽⵔⴹⵖ',
      ],
      aNorm
    ) &&
    !isExplicitStyle &&
    !asksExplicitPriceQuery &&
    !asksLocation &&
    !asksHours &&
    !asksTeam &&
    !asksWifiOrLoyalty &&
    !asksBestTime &&
    !asksNumberOrContact;

  const isPureGuidedServiceChip =
    Boolean(serviceChoice) &&
    norm.split(' ').length <= 3 &&
    !asksExplicitPriceQuery &&
    !asksExplicitSlots &&
    !asksLocation &&
    !asksHours &&
    !asksNumberOrContact;

  const hasRecentGuidedFlow = history.some(
    (entry) =>
      entry.role === 'model' &&
      (isStep2ServicePromptText(entry.text) || isStep1BarberPromptText(entry.text))
  );

  // Step 3: Answering Step 2 with a service choice (or re-clicking an earlier Step 2 service chip while a barber is active)
  if (
    (prevWasStep2 || (isPureGuidedServiceChip && hasRecentGuidedFlow)) &&
    serviceChoice &&
    (directBarber || historyBarber) &&
    !asksNumberOrContact &&
    !asksLocation
  ) {
    return {
      stage: 'step3_result',
      barber: directBarber || historyBarber,
      serviceKey: serviceChoice,
    };
  }

  // Step 2: Answering Step 1 by choosing a barber, or saying "بغيت نحسن عند [حلاق]"
  if (
    (prevWasStep1 && directBarber && !asksExplicitSlots && !asksExplicitPriceQuery && !asksNumberOrContact && !asksLocation) ||
    (wantsHaircut && directBarber && !asksExplicitSlots)
  ) {
    if (serviceChoice && (prevWasStep2 || !wantsHaircut || norm.includes('+') || norm.includes('طراساج') || norm.includes('بروتين') || norm.includes('بجوج'))) {
      return { stage: 'step3_result', barber: directBarber, serviceKey: serviceChoice };
    }
    return { stage: 'step2_service', barber: directBarber, serviceKey: null };
  }

  // Step 1: Client says they want a haircut ("بغيت نحسن" / "bghit n7ssn") without naming a barber yet
  if (wantsHaircut && !directBarber && !asksExplicitSlots) {
    return { stage: 'step1_barber', barber: null, serviceKey: null };
  }

  return { stage: null, barber: null, serviceKey: null };
}

export function isGuidedHaircutFlowTurn(
  rawMessage: string,
  history: AssistantHistoryEntry[],
  barbers: AssistantPublicBarber[]
): boolean {
  if (isSensitiveClientQuery(rawMessage)) return false;
  return resolveGuidedStage(rawMessage, history, barbers).stage !== null;
}

function normalizeMoroccanPhoneLocal(rawPhone: string): string {
  let digits = String(rawPhone || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('00212') && digits.length >= 13) {
    digits = digits.slice(5);
  } else if (digits.startsWith('212') && digits.length >= 11) {
    digits = digits.slice(3);
  }
  if (digits.startsWith('0') && digits.length >= 10) {
    digits = digits.slice(1);
  }
  return digits;
}

function cleanTicketCodeLocal(rawTicket: string): string {
  return String(rawTicket || '')
    .trim()
    .replace(/^#+/, '')
    .replace(/^SB-?/i, '')
    .trim()
    .toUpperCase();
}

function extractOwnTicketOrPhoneQuery(rawMessage: string): {
  ticketCode: string | null;
  fullPhoneCanonical: string | null;
  hasPartialPhone: boolean;
  hasTrackingKeyword: boolean;
} {
  const norm = normalizeAssistantText(rawMessage);
  const aNorm = normalizeArabiziText(rawMessage);
  const hasTrackingKeyword = includesAny(norm, DARIJA_TICKET_TRACKING_TERMS, aNorm);

  // 1. Explicit ticket code patterns: #SB-7328, SB-7328, SB7328, #7328, or "تذكرة 7328"
  let ticketCode: string | null = null;
  const sbMatch = rawMessage.match(/#?\bSB-?(\d{3,6})\b/i);
  if (sbMatch && sbMatch[1]) {
    ticketCode = sbMatch[1];
  } else {
    const hashMatch = rawMessage.match(/#(\d{4,6})\b/);
    if (hashMatch && hashMatch[1]) {
      ticketCode = hashMatch[1];
    } else if (hasTrackingKeyword) {
      const kwNumMatch = rawMessage.match(/(?:تذكرة|التذكرة|تذكرتي|كود|رقم|ticket|code|rdv|موعدي|نوبتي)\s*[:#-]?\s*(\d{4,6})\b/i);
      if (kwNumMatch && kwNumMatch[1] && !/^(?:0[567]\d{2,4}|212\d{1,3})$/.test(kwNumMatch[1])) {
        ticketCode = kwNumMatch[1];
      }
    }
  }

  // 2. Full Moroccan phone pattern (>= 9 canonical digits, never partial < 9 digits)
  let fullPhoneCanonical: string | null = null;
  let hasPartialPhone = false;
  const phoneCandidates = rawMessage.match(/(?:(?:\+|00)?212[\s.-]?|0)[567](?:[\s.-]?\d){2,10}/g) || [];
  for (const cand of phoneCandidates) {
    const canonical = normalizeMoroccanPhoneLocal(cand);
    if (canonical.length === 9 && /^[567]\d{8}$/.test(canonical)) {
      fullPhoneCanonical = canonical;
      break;
    }
    if (cand.replace(/\D/g, '').length >= 4) {
      hasPartialPhone = true;
    }
  }

  return {
    ticketCode,
    fullPhoneCanonical,
    hasPartialPhone,
    hasTrackingKeyword,
  };
}

export function isOwnTicketTrackingQuery(rawMessage: string): boolean {
  if (isSensitiveClientQuery(rawMessage)) return false;
  if (detectLostTicketIntent(rawMessage)) return true;
  const q = extractOwnTicketOrPhoneQuery(rawMessage);
  return Boolean(
    q.ticketCode ||
      q.fullPhoneCanonical ||
      (q.hasTrackingKeyword &&
        !includesAny(
          normalizeAssistantText(rawMessage),
          ['كيفاش نحجز', 'comment reserver', 'how to book'],
          normalizeArabiziText(rawMessage)
        )) ||
      q.hasPartialPhone
  );
}

function formatBookingStatusLabel(status: AppointmentBooking['status'], lang: Language): string {
  const map: Record<AppointmentBooking['status'], Record<Language, string>> = {
    pending: {
      ar: 'قيد المراجعة ⏳',
      fr: 'En attente ⏳',
      en: 'Pending ⏳',
      es: 'Pendiente ⏳',
      amz: 'ⵉⵜⵜⵓⴳⴰⵏ ⏳',
      zh: '待确认 ⏳',
      pt: 'Pendente ⏳',
      de: 'Ausstehend ⏳',
      hi: 'लंबित ⏳',
    },
    pending_quote: {
      ar: 'بانتظار تحديد السعر ⏳',
      fr: 'Devis en attente ⏳',
      en: 'Quote pending ⏳',
      es: 'Presupuesto pendiente ⏳',
      amz: 'ⵉⵜⵜⵓⴳⴰⵏ ⵉ ⵡⴰⵜⵉⴳ ⏳',
      zh: '待报价 ⏳',
      pt: 'Orçamento pendente ⏳',
      de: 'Preis noch offen ⏳',
      hi: 'मूल्य प्रतीक्षारत ⏳',
    },
    flexible_pending: {
      ar: 'وقت مرن (بانتظار تحديد الساعة) 🕒',
      fr: 'Horaire flexible en attente 🕒',
      en: 'Flexible time pending 🕒',
      es: 'Horario flexible pendiente 🕒',
      amz: 'ⴰⴽⵓⴷ ⵉⵏⵏⵓⵔⵣⵎⵏ 🕒',
      zh: '弹性时间待确认 🕒',
      pt: 'Horário flexível pendente 🕒',
      de: 'Flexibles Zeitfenster offen 🕒',
      hi: 'लचीला समय लंबित 🕒',
    },
    confirmed: {
      ar: 'مؤكد ✅',
      fr: 'Confirmé ✅',
      en: 'Confirmed ✅',
      es: 'Confirmado ✅',
      amz: 'ⵉⵜⵜⵡⴰⵙⵏⵜⵎ ✅',
      zh: '已确认 ✅',
      pt: 'Confirmado ✅',
      de: 'Bestätigt ✅',
      hi: 'पुष्ट ✅',
    },
    rescheduled: {
      ar: 'اقتراح توقيت جديد 🔄',
      fr: 'Nouvel horaire proposé 🔄',
      en: 'Reschedule proposed 🔄',
      es: 'Reprogramación propuesta 🔄',
      amz: 'ⴰⴽⵓⴷ ⴰⵎⴰⵢⵏⵓ 🔄',
      zh: '建议改期 🔄',
      pt: 'Novo horário proposto 🔄',
      de: 'Neuer Termin vorgeschlagen 🔄',
      hi: 'नया समय प्रस्तावित 🔄',
    },
    completed: {
      ar: 'مكتمل 🎉',
      fr: 'Terminé 🎉',
      en: 'Completed 🎉',
      es: 'Completado 🎉',
      amz: 'ⵉⵎⴷⴰ 🎉',
      zh: '已完成 🎉',
      pt: 'Concluído 🎉',
      de: 'Abgeschlossen 🎉',
      hi: 'पूर्ण 🎉',
    },
    cancelled: {
      ar: 'ملغى ❌',
      fr: 'Annulé ❌',
      en: 'Cancelled ❌',
      es: 'Cancelado ❌',
      amz: 'ⵉⵜⵜⵓⵙⵔ ❌',
      zh: '已取消 ❌',
      pt: 'Cancelado ❌',
      de: 'Storniert ❌',
      hi: 'रद्द ❌',
    },
    rejected: {
      ar: 'مرفوض ❌',
      fr: 'Refusé ❌',
      en: 'Declined ❌',
      es: 'Rechazado ❌',
      amz: 'ⵉⵜⵜⵓⴳⵉ ❌',
      zh: '已拒绝 ❌',
      pt: 'Recusado ❌',
      de: 'Abgelehnt ❌',
      hi: 'अस्वीकृत ❌',
    },
    no_show: {
      ar: 'عدم الحضور ⚠️',
      fr: 'Absence ⚠️',
      en: 'No-show ⚠️',
      es: 'No presentado ⚠️',
      amz: 'ⵓⵔ ⵉⴷⴷⵉ ⚠️',
      zh: '未到店 ⚠️',
      pt: 'Falta ⚠️',
      de: 'Nicht erschienen ⚠️',
      hi: 'अनुपस्थित ⚠️',
    },
  };
  const entry = map[status] || map.pending;
  return pickLang(lang, entry);
}

function detectLostTicketIntent(rawMessage: string): boolean {
  const norm = normalizeAssistantText(rawMessage);
  const aNorm = normalizeArabiziText(rawMessage);
  return includesAny(
    norm,
    [
      'نسيت الكود',
      'نسيت كود',
      'نسيت التذكره',
      'نسيت رقم التذكره',
      'نسيت التيكي',
      'نسيتو',
      'مشا ليا الكود',
      'مشات ليا التذكره',
      'مشا ليا التيكي',
      'ضاع الكود',
      'ضاعت التذكره',
      'فقدت الكود',
      'فقدت التذكره',
      'تلف ليا',
      'ما بقيتش عاقل',
      'مبقيتش عاقل',
      'فين نلقى الكود',
      'فين نلقى التذكره',
      'نسيت رمز',
      'nsit code',
      'nsit lcode',
      'nsit ticket',
      'nsito',
      'mcha liya ticket',
      'mcha liya lcode',
      'da3 liya',
      'fin nl9a code',
      'fin nlqa code',
      'code oublie',
      'oublie mon code',
      'oublie mon ticket',
      'perdu mon ticket',
      'ticket perdu',
      'forgot ticket',
      'forgot my ticket',
      'forgot code',
      'forgot my code',
      'lost ticket',
      'lost my ticket',
      'olvide mi ticket',
      'olvide codigo',
      'ticket perdido',
      'ttud tiki',
      'ttugh tiki',
      'ⵜⵜⵓⵖ',
      'ⵓⵟⵟⵓⵏ ⵏ ⵜⵉⴽⵉ',
    ],
    aNorm
  );
}

function buildLostTicketWhatsappGuidanceReply(lang: Language, publicPhone?: string): string {
  const phoneNote = publicPhone ? ` (${publicPhone})` : '';
  return pickLang(lang, {
    fr: `🔎 Si vous avez oublié votre code ticket (#SB-XXXX), consultez votre dernier message WhatsApp avec Salon Boumlik${phoneNote} — votre code y est enregistré.\n\nVous pouvez aussi scanner ou importer l'image QR de votre ticket dans « Suivre mon RDV », ou envoyer ici votre téléphone + #SB-XXXX ensemble.`,
    en: `🔎 Forgot your ticket code (#SB-XXXX)? Check your last WhatsApp message with Salon Boumlik${phoneNote} — your #SB-XXXX code is saved right there.\n\nYou can also scan or upload your ticket QR on the "Track Booking" page, or reply here with both your phone + #SB-XXXX.`,
    es: `🔎 ¿Olvidaste tu código de ticket (#SB-XXXX)? Revisa tu último mensaje de WhatsApp con Salon Boumlik${phoneNote} — ahí encontrarás tu código.\n\nTambién puedes escanear tu QR en "Seguir mi cita" o enviar aquí tu teléfono + #SB-XXXX juntos.`,
    amz: `🔎 ⵉⵖ ⵜⵜⵓⴷ ⵓⵟⵟⵓⵏ ⵏ ⵜⵉⴽⵉ (#SB-XXXX), ⵥⵕ ⵜⴰⴱⵔⴰⵜ ⵜⴰⵎⴳⴳⴰⵔⵓⵜ ⴳ WhatsApp ⴷ ⵙⴰⵍⵓⵏ ⴱⵓⵎⵍⵉⴽ${phoneNote} — ⴰⴷ ⵜⴰⴼⴷ ⵓⵟⵟⵓⵏ ⵏⵏⴽ.\n\nⵜⵣⵎⵔⴷ ⴰⵡⴷ ⴰⴷ ⵜⵙⴽⴰⵏⴷ QR ⴳ «ⴹⴼⵕ ⴰⵙⵉⵀⵍ» ⵏⵖ ⵜⴰⵣⵏⴷ ⵜⵉⵍⵉⴼⵓⵏ + #SB-XXXX ⴷⴰ.`,
    zh: `🔎 忘记票号 (#SB-XXXX)？请查看您与 Salon Boumlik${phoneNote} 最近的 WhatsApp 聊天记录。\n\n您也可以在“查询预约”页面扫描票券二维码，或同时发送手机号 + #SB-XXXX。`,
    pt: `🔎 Esqueceu o código do bilhete (#SB-XXXX)? Veja a última mensagem no WhatsApp com Salon Boumlik${phoneNote}.\n\nTambém pode ler o QR em «Acompanhar marcação» ou enviar aqui telefone + #SB-XXXX juntos.`,
    de: `🔎 Ticketcode (#SB-XXXX) vergessen? Prüfen Sie Ihre letzte WhatsApp-Nachricht mit Salon Boumlik${phoneNote}.\n\nSie können auch den QR-Code unter „Termin verfolgen“ scannen oder Telefon + #SB-XXXX hier senden.`,
    hi: `🔎 टिकट कोड (#SB-XXXX) भूल गए? Salon Boumlik${phoneNote} के साथ अपना पिछला WhatsApp संदेश देखें।\n\nआप "बुकिंग ट्रैक करें" पेज पर QR स्कैन कर सकते हैं या फ़ोन + #SB-XXXX एक साथ भेज सकते हैं।`,
    ar: `🔎 إلى نسيتي كود التذكرة (#SB-XXXX)، شوف آخر رسالة واتساب بينك وبين صالون بومليك${phoneNote} — غادي تلقى فيها كود التذكرة مكتوب.\n\nوتقدر كذلك تمسح أو ترفع صورة QR من صفحة «تتبع موعدي»، أو تكتب ليا هنا رقم الهاتف مع #SB-XXXX معاً باش نطلع ليك الحالة دغيا.`,
  });
}

export function buildOwnTicketTrackingReply(
  rawMessage: string,
  lang: Language,
  bookings: AppointmentBooking[],
  ctx?: AssistantPublicContext
): { handled: boolean; reply: string; matchedCount: number; guardrailBlocked?: boolean } {
  if (isSensitiveClientQuery(rawMessage)) {
    return { handled: true, reply: getClientPrivacyRefusal(lang), matchedCount: 0, guardrailBlocked: true };
  }

  const parsed = extractOwnTicketOrPhoneQuery(rawMessage);
  const isLostTicket = detectLostTicketIntent(rawMessage);
  if (!parsed.ticketCode && !parsed.fullPhoneCanonical && !parsed.hasPartialPhone && !parsed.hasTrackingKeyword && !isLostTicket) {
    return { handled: false, reply: '', matchedCount: 0 };
  }

  if (isLostTicket && !parsed.ticketCode) {
    return {
      handled: true,
      matchedCount: 0,
      reply: buildLostTicketWhatsappGuidanceReply(lang, ctx?.shop.publicPhone),
    };
  }

  if (!parsed.ticketCode && !parsed.fullPhoneCanonical && parsed.hasPartialPhone) {
    return {
      handled: true,
      matchedCount: 0,
      reply: pickLang(lang, {
        fr: '🔒 Pour protéger votre confidentialité, merci de saisir votre numéro de téléphone (06XXXXXXXX) avec votre numéro de ticket (#SB-7328) ensemble.',
        en: '🔒 For privacy protection, please enter both your full Moroccan phone (06XXXXXXXX) and your ticket number (#SB-7328) together.',
        es: '🔒 Por privacidad, introduce juntos tu teléfono completo (06XXXXXXXX) y tu número de ticket (#SB-7328).',
        amz: '🔒 ⵉ ⵜⵏⴼⵔⵓⵜ, ⴰⵔⴰ ⵓⵟⵟⵓⵏ ⵏ ⵜⵉⵍⵉⴼⵓⵏ (06XXXXXXXX) ⴷ ⵓⵟⵟⵓⵏ ⵏ ⵜⵉⴽⵉ (#SB-7328) ⵎⵓⵏⵏ.',
        zh: '🔒 为保护隐私，请同时输入完整手机号 (06XXXXXXXX) 与票号 (#SB-7328)。',
        pt: '🔒 Por privacidade, introduza o número completo (06XXXXXXXX) e o código (#SB-7328) juntos.',
        de: '🔒 Aus Datenschutzgründen bitte vollständige Telefonnummer (06XXXXXXXX) und Ticketnummer (#SB-7328) zusammen eingeben.',
        hi: '🔒 गोपनीयता के लिए, कृपया अपना पूरा फ़ोन नंबर (06XXXXXXXX) और टिकट नंबर (#SB-7328) एक साथ दर्ज करें।',
        ar: '🔒 حمايةً للخصوصية، المرجو كتابة رقم هاتفك المغربي كامل (06XXXXXXXX) ومعه رقم التذكرة (#SB-7328) معاً باش نقدر نطلع ليك الموعد ديالك.',
      }),
    };
  }

  if (!parsed.ticketCode && !parsed.fullPhoneCanonical) {
    return {
      handled: true,
      matchedCount: 0,
      reply: pickLang(lang, {
        fr: '🔎 Pour suivre votre réservation en toute sécurité, envoyez votre téléphone + votre code ticket ensemble (ex : 06XXXXXXXX #SB-7328), ou utilisez la page « Suivre mon RDV ».',
        en: '🔎 To check your booking safely, reply with both your phone + ticket number (e.g. 06XXXXXXXX #SB-7328), or open the "Track Booking" page.',
        es: '🔎 Para consultar tu cita con seguridad, envía tu teléfono + código de ticket (ej: 06XXXXXXXX #SB-7328) o revisa tu último mensaje de WhatsApp.',
        amz: '🔎 ⴰⴼⴰⴷ ⴰⴷ ⵜⴹⴼⵕⴷ ⴰⵙⵉⵀⵍ ⵏⵏⴽ, ⴰⵣⵏ ⵜⵉⵍⵉⴼⵓⵏ + ⵓⵟⵟⵓⵏ ⵏ ⵜⵉⴽⵉ (06XXXXXXXX #SB-7328).',
        zh: '🔎 为安全查询您的预约，请同时发送手机号和票号（例如：06XXXXXXXX #SB-7328），或前往“查询预约”页面。',
        pt: '🔎 Para consultar com segurança, envie telefone + código do bilhete (ex: 06XXXXXXXX #SB-7328) ou abra «Acompanhar marcação».',
        de: '🔎 Zur sicheren Abfrage senden Sie Telefonnummer + Ticketcode zusammen (z. B. 06XXXXXXXX #SB-7328) oder nutzen Sie „Termin verfolgen“.',
        hi: '🔎 अपनी बुकिंग सुरक्षित रूप से जांचने के लिए फ़ोन + टिकट कोड एक साथ भेजें (उदा: 06XXXXXXXX #SB-7328), या "बुकिंग ट्रैक करें" खोलें।',
        ar: '🔎 باش تتبع الموعد ديالك بأمان، اكتب ليا رقم الهاتف وكود التذكرة معاً (مثلاً: 06XXXXXXXX #SB-7328)، أو افتح صفحة «تتبع موعدي». (وإلى نسيتي الكود، شوف آخر رسالة واتساب مع الصالون.)',
      }),
    };
  }

  if (!parsed.ticketCode || !parsed.fullPhoneCanonical) {
    return {
      handled: true,
      matchedCount: 0,
      reply: pickLang(lang, {
        fr: '🔒 Par sécurité, merci d’envoyer votre téléphone ET votre code ticket ensemble (ex : 06XXXXXXXX #SB-7328).',
        en: '🔒 For privacy protection, please include BOTH your phone and ticket code together (e.g. 06XXXXXXXX #SB-7328).',
        es: '🔒 Por privacidad, envía tu teléfono y tu código de ticket juntos (ej: 06XXXXXXXX #SB-7328).',
        amz: '🔒 ⵉ ⵜⵏⴼⵔⵓⵜ, ⴰⵣⵏ ⵜⵉⵍⵉⴼⵓⵏ ⴷ ⵓⵟⵟⵓⵏ ⵏ ⵜⵉⴽⵉ ⵎⵓⵏⵏ (06XXXXXXXX #SB-7328).',
        zh: '🔒 出于隐私安全，请同时提供手机号和票号（例如：06XXXXXXXX #SB-7328）。',
        pt: '🔒 Por segurança, envie o telefone E o código juntos (ex: 06XXXXXXXX #SB-7328).',
        de: '🔒 Aus Sicherheitsgründen bitte Telefon UND Ticketcode zusammen senden (z. B. 06XXXXXXXX #SB-7328).',
        hi: '🔒 गोपनीयता के लिए कृपया अपना फ़ोन नंबर और टिकट कोड दोनों एक साथ भेजें (उदा: 06XXXXXXXX #SB-7328)।',
        ar: '🔒 حمايةً للخصوصية، المرجو كتابة رقم الهاتف وكود التذكرة معاً (مثلاً: 06XXXXXXXX #SB-7328). وإلى نسيتي كود التذكرة، غادي تلقاه فآخر رسالة واتساب مع الصالون أو عبر مسح QR فصفحة «تتبع موعدي».',
      }),
    };
  }

  const cleanInputTicket = cleanTicketCodeLocal(parsed.ticketCode);
  const matched: AppointmentBooking[] = bookings
    .filter((b) => {
      const bTicket = cleanTicketCodeLocal(b.ticketNumber);
      const bWaCode = cleanTicketCodeLocal(b.whatsappVerificationCode || '');
      const bPhone = normalizeMoroccanPhoneLocal(b.clientPhone);
      return (
        bPhone === parsed.fullPhoneCanonical &&
        (bTicket === cleanInputTicket || (bWaCode.length >= 4 && bWaCode === cleanInputTicket))
      );
    })
    .slice(0, 3);

  if (matched.length === 0) {
    return {
      handled: true,
      matchedCount: 0,
      reply: pickLang(lang, {
        fr: '🔎 Aucune réservation trouvée avec cette combinaison téléphone + ticket. Vérifiez les deux (ex : 06XXXXXXXX #SB-7328).',
        en: '🔎 No booking matched that phone + ticket combination. Double-check both (e.g. 06XXXXXXXX #SB-7328).',
        es: '🔎 No encontramos ninguna reserva con ese teléfono y ticket.',
        amz: '🔎 ⵓⵔ ⵉⵜⵜⵡⴰⴼⴰ ⵓⵙⵉⵀⵍ ⵙ ⵜⵉⵍⵉⴼⵓⵏ ⴷ ⵜⵉⴽⵉ-ⴰ.',
        zh: '🔎 未找到匹配该手机号和票号的预约，请核对后重试（例如：06XXXXXXXX #SB-7328）。',
        pt: '🔎 Nenhuma marcação encontrada com esse telefone e bilhete.',
        de: '🔎 Keine Buchung für diese Kombination aus Telefon und Ticket gefunden.',
        hi: '🔎 इस फ़ोन और टिकट संयोजन से कोई बुकिंग नहीं मिली।',
        ar: '🔎 ما لقيت حتى حجز مطابق لهاد الهاتف ورقم التذكرة. تأكد من كتابتهما معاً بشكل صحيح (مثلاً 06XXXXXXXX #SB-7328).',
      }),
    };
  }

  const blocks = matched.map((b) => {
    const statusLabel = formatBookingStatusLabel(b.status, lang);
    const servicesTxt =
      b.cartItemsSummary ||
      (Array.isArray(b.services) && b.services.length > 0
        ? b.services
            .map((s) => (s.name ? pickLang(lang, s.name) : '') || s.id)
            .filter(Boolean)
            .join(' + ')
        : '—');
    const timeDisplay =
      b.status === 'rescheduled' && b.rescheduledTo
        ? `${b.rescheduledTo.date} • ${b.rescheduledTo.time}`
        : b.status === 'flexible_pending' || b.isFlexibleTime
        ? pickLang(lang, {
            fr: `${b.date} (Horaire flexible${b.preferredTimeHint ? ` ~ ${b.preferredTimeHint}` : ''})`,
            en: `${b.date} (Flexible time${b.preferredTimeHint ? ` ~ ${b.preferredTimeHint}` : ''})`,
            es: `${b.date} (Horario flexible${b.preferredTimeHint ? ` ~ ${b.preferredTimeHint}` : ''})`,
            amz: `${b.date} (ⴰⴽⵓⴷ ⵉⵏⵏⵓⵔⵣⵎⵏ${b.preferredTimeHint ? ` ~ ${b.preferredTimeHint}` : ''})`,
            zh: `${b.date} (弹性时间${b.preferredTimeHint ? ` ~ ${b.preferredTimeHint}` : ''})`,
            pt: `${b.date} (Horário flexível${b.preferredTimeHint ? ` ~ ${b.preferredTimeHint}` : ''})`,
            de: `${b.date} (Flexibel${b.preferredTimeHint ? ` ~ ${b.preferredTimeHint}` : ''})`,
            hi: `${b.date} (लचीला समय${b.preferredTimeHint ? ` ~ ${b.preferredTimeHint}` : ''})`,
            ar: `${b.date} (توقيت مرن${b.preferredTimeHint ? ` ~ ${b.preferredTimeHint}` : ''})`,
          })
        : `${b.date} • ${b.timeSlot}`;

    const durLabel = formatDurationMinutes(lang, b.totalDurationMinutes || 0, { approx: true, compact: true });
    const totalLabel = `${b.finalTotalMAD} MAD (${getCurrencyName(lang)})`;

    return pickLang(lang, {
      fr: [
        `🎫 Ticket ${b.ticketNumber} — ${statusLabel}`,
        `• Barbier : ${b.barberName}`,
        `• Date & Heure : ${timeDisplay}`,
        `• Prestations : ${servicesTxt} (${totalLabel} • ${durLabel})`,
      ].join('\n'),
      en: [
        `🎫 Ticket ${b.ticketNumber} — ${statusLabel}`,
        `• Barber: ${b.barberName}`,
        `• Date & Time: ${timeDisplay}`,
        `• Services: ${servicesTxt} (${totalLabel} • ${durLabel})`,
      ].join('\n'),
      es: [
        `🎫 Ticket ${b.ticketNumber} — ${statusLabel}`,
        `• Barbero: ${b.barberName}`,
        `• Fecha y hora: ${timeDisplay}`,
        `• Servicios: ${servicesTxt} (${totalLabel} • ${durLabel})`,
      ].join('\n'),
      amz: [
        `🎫 ⵜⵉⴽⵉ ${b.ticketNumber} — ${statusLabel}`,
        `• ⴰⵎⴽⵔⴰⴹ: ${b.barberName}`,
        `• ⴰⴽⵓⴷ: ${timeDisplay}`,
        `• ⵜⵉⵏⴰⴼⵓⵜⵉⵏ: ${servicesTxt} (${totalLabel} • ${durLabel})`,
      ].join('\n'),
      zh: [
        `🎫 预约单号 ${b.ticketNumber} — ${statusLabel}`,
        `• 理发师：${b.barberName}`,
        `• 日期与时间：${timeDisplay}`,
        `• 服务项目：${servicesTxt} (${totalLabel} • ${durLabel})`,
      ].join('\n'),
      pt: [
        `🎫 Bilhete ${b.ticketNumber} — ${statusLabel}`,
        `• Barbeiro: ${b.barberName}`,
        `• Data e Hora: ${timeDisplay}`,
        `• Serviços: ${servicesTxt} (${totalLabel} • ${durLabel})`,
      ].join('\n'),
      de: [
        `🎫 Ticket ${b.ticketNumber} — ${statusLabel}`,
        `• Barber: ${b.barberName}`,
        `• Datum & Uhrzeit: ${timeDisplay}`,
        `• Leistungen: ${servicesTxt} (${totalLabel} • ${durLabel})`,
      ].join('\n'),
      hi: [
        `🎫 टिकट ${b.ticketNumber} — ${statusLabel}`,
        `• नाई: ${b.barberName}`,
        `• दिनांक व समय: ${timeDisplay}`,
        `• सेवाएं: ${servicesTxt} (${totalLabel} • ${durLabel})`,
      ].join('\n'),
      ar: [
        `🎫 التذكرة ${b.ticketNumber} — ${statusLabel}`,
        `• الحلاق: ${b.barberName}`,
        `• اليوم والساعة: ${timeDisplay}`,
        `• الخدمات: ${servicesTxt} (${b.finalTotalMAD} ${getCurrencyName('ar')} • ${durLabel})`,
      ].join('\n'),
    });
  });

  const footer = pickLang(lang, {
    fr: '⏰ Merci d’arriver 5 à 10 minutes avant votre tour. Pour télécharger la carte ou modifier le RDV, ouvrez « Suivre mon RDV » sur la page.',
    en: '⏰ Please arrive 5–10 minutes early so your turn stays right on schedule. Use "Track My Booking" on the page if you need to download or update your ticket.',
    es: '⏰ Llega 5–10 minutos antes de tu cita. Puedes usar "Seguir mi cita" en la página para más opciones.',
    amz: '⏰ ⵜⵜⵅⵉⵍⴽ ⴰⵛⴽ-ⴷ 5–10 ⵏ ⵜⵓⵙⴷⵉⴷⵉⵏ ⴷⴰⵜ ⵓⵣⵎⵣ ⵏⵏⴽ.',
    zh: '⏰ 请提前 5–10 分钟到店。如需下载预约卡或调整预约，请打开“查询预约”页面。',
    pt: '⏰ Chegue 5–10 minutos antes. Use «Acompanhar marcação» para transferir ou atualizar o bilhete.',
    de: '⏰ Bitte kommen Sie 5–10 Minuten früher. Nutzen Sie „Termin verfolgen“ für Ticket-Download oder Änderungen.',
    hi: '⏰ कृपया अपने समय से 5–10 मिनट पहले पहुँचें। टिकट डाउनलोड करने या बदलने के लिए "बुकिंग ट्रैक करें" खोलें।',
    ar: '⏰ المرجو الحضور قبل الموعد بـ 5–10 دقائق لاحترام الدور. وتقدر تستعمل زر «تتبع موعدي» في الصفحة لتحميل التذكرة أو تأكيد/تعديل الموعد.',
  });

  return {
    handled: true,
    matchedCount: matched.length,
    reply: `${blocks.join('\n\n')}\n\n${footer}`,
  };
}

export function isClearlyUnclearQuery(
  rawMessage: string,
  history: AssistantHistoryEntry[],
  ctx: AssistantPublicContext
): boolean {
  if (isSensitiveClientQuery(rawMessage)) return false;
  if (isOwnTicketTrackingQuery(rawMessage)) return false;
  if (resolveGuidedStage(rawMessage, history, ctx.barbers).stage !== null) return false;

  const norm = normalizeAssistantText(rawMessage);
  const aNorm = normalizeArabiziText(rawMessage);
  if (!norm) return true;

  // Pure punctuation, symbols, emojis, or digits (unless it matches a valid salon hour like 18:00 or ticket)
  const hasLetters = /[\u0600-\u06FFa-zA-Z\u00C0-\u024F\u2D30-\u2D7F\u4E00-\u9FFF\u0900-\u097F]/.test(norm);
  const specificHour = detectSpecificHourQuery(rawMessage);
  if (!hasLetters && !specificHour) {
    return true;
  }

  const directBarber = matchBarberInText(rawMessage, ctx.barbers);
  const dayScope = detectDayScope(norm, aNorm);
  const specificServiceCheck = findMatchingSpecificService(norm, aNorm, ctx);
  const inferredStyle = inferStyleSelectionFromText(rawMessage, norm, aNorm);
  const hasKnownIntent =
    Boolean(directBarber) ||
    Boolean(specificHour) ||
    dayScope.kind !== 'upcoming' ||
    Boolean(specificServiceCheck.matched) ||
    specificServiceCheck.askedUnlistedColoring ||
    inferredStyle.hasSpecificCues ||
    isShopCrowdOrBusynessQuery(norm, aNorm) ||
    isCurrentDraftOrStepQuery(norm, aNorm) ||
    detectLostTicketIntent(rawMessage) ||
    Boolean(detectShortReaction(rawMessage)) ||
    includesAny(norm, DARIJA_GREETING_TERMS, aNorm) ||
    includesAny(norm, DARIJA_CONVERSATIONAL_CHECK_TERMS, aNorm) ||
    includesAny(norm, DARIJA_THANKS_POLITE_TERMS, aNorm) ||
    includesAny(norm, DARIJA_NUMBER_CONTACT_TERMS, aNorm) ||
    includesAny(norm, DARIJA_QUIET_TIME_TERMS, aNorm) ||
    includesAny(norm, DARIJA_HOURS_TERMS, aNorm) ||
    detectLocationIntent(norm, aNorm) ||
    includesAny(norm, DARIJA_TEAM_TERMS, aNorm) ||
    includesAny(norm, DARIJA_BOOKING_FLOW_TERMS, aNorm) ||
    includesAny(norm, DARIJA_TICKET_TRACKING_TERMS, aNorm) ||
    includesAny(norm, DARIJA_WIFI_LOYALTY_TERMS, aNorm) ||
    includesAny(norm, DARIJA_HAIRCUT_GROOMING_TERMS, aNorm) ||
    includesAny(norm, DARIJA_PRICE_TERMS, aNorm) ||
    includesAny(norm, DARIJA_SLOTS_AVAILABILITY_TERMS, aNorm);

  if (hasKnownIntent) return false;

  // Trigger smart polite clarification fallback for any unclear/out-of-scope message
  return true;
}

export function classifyIntentIdsFromDictionary(rawMessage: string): SalonIntentId[] {
  const norm = normalizeAssistantText(rawMessage);
  const aNorm = normalizeArabiziText(rawMessage);
  if (!norm) return [];

  const matched: SalonIntentId[] = [];
  (Object.keys(SALON_INTENT_DICTIONARY) as SalonIntentId[]).forEach((intentId) => {
    if (intentId === 'location') {
      if (detectLocationIntent(norm, aNorm)) matched.push(intentId);
      return;
    }
    if (intentId === 'sensitive_internal' || intentId === 'sensitive_pii') {
      if (isSensitiveClientQuery(rawMessage)) matched.push(intentId);
      return;
    }
    const entry = SALON_INTENT_DICTIONARY[intentId];
    if (includesAny(norm, entry.terms, aNorm)) {
      matched.push(intentId);
    }
  });
  return matched;
}

export function isClarificationReplyText(replyText: string): boolean {
  const m = normalizeAssistantText(replyText);
  return (
    m.includes('ما فهمتكش') ||
    m.includes('مافهمتكش') ||
    m.includes('ما فهمتش') ||
    m.includes('لم افهم') ||
    m.includes('ياكما بغيتي تسول') ||
    m.includes('pas bien compris') ||
    m.includes('pas saisi') ||
    m.includes("didn't quite understand") ||
    m.includes('didn’t quite understand') ||
    m.includes('not sure i understood') ||
    m.includes('no entend') ||
    m.includes('不太明白') ||
    m.includes('nao percebi') ||
    m.includes('nicht ganz verstanden') ||
    m.includes('समझ नहीं पाया') ||
    m.includes('ⵓⵔ ⴼⵀⵉⵎⵖ')
  );
}

function formatDynamicBarberQuestionList(
  barbers: AssistantPublicBarber[],
  lang: Language
): string {
  const shortNames = barbers
    .slice(0, 4)
    .map((b) => b.name.split(' ')[0] || b.name)
    .filter(Boolean);
  const fallbackNames =
    lang === 'amz'
      ? ['ⵃⴰⵙⴰⵏ', 'ⴰⵏⵡⴰⵔ', 'ⵍⴰⵃⵙⵏ', 'ⵃⴰⵎⵣⴰ']
      : lang === 'ar'
      ? ['حسن', 'أنور', 'لحسن', 'حمزة']
      : ['Hassan', 'Anouar', 'Lahcen', 'Hamza'];
  const names = shortNames.length > 0 ? shortNames : fallbackNames;
  if (names.length === 1) return names[0];
  const last = names[names.length - 1];
  const head = names.slice(0, -1);
  return pickLang(lang, {
    ar: `${head.join(' ولا ')} ولا ${last}`,
    fr: `${head.join(', ')} ou ${last}`,
    en: `${head.join(', ')}, or ${last}`,
    es: `${head.join(', ')} o ${last}`,
    amz: `${head.join(', ')} ⵏⵖ ${last}`,
    zh: `${head.join('、')} 还是 ${last}`,
    pt: `${head.join(', ')} ou ${last}`,
    de: `${head.join(', ')} oder ${last}`,
    hi: `${head.join(', ')} या ${last}`,
  });
}

function buildGuidedStep1Reply(
  lang: Language,
  rawMessage: string,
  recentAssistantTexts: string[],
  barbers: AssistantPublicBarber[] = []
): string {
  const barberChoices = formatDynamicBarberQuestionList(barbers, lang);
  if (lang === 'fr') {
    return pickVariedTemplate(
      [
        `Bienvenue chez Salon Boumlik ! Vous êtes au bon endroit pour votre confort.\n\nSouhaitez-vous réserver avec ${barberChoices} ?`,
        `Avec plaisir ! Vous êtes au bon endroit.\n\nQuel barbier préférez-vous : ${barberChoices} ?`,
      ],
      rawMessage,
      recentAssistantTexts
    );
  }
  if (lang === 'en') {
    return pickVariedTemplate(
      [
        `Welcome to Salon Boumlik! You're in the right place for a comfortable cut.\n\nWould you like to book with ${barberChoices}?`,
        `Glad to help! You've come to the right spot.\n\nWhich barber do you prefer: ${barberChoices}?`,
      ],
      rawMessage,
      recentAssistantTexts
    );
  }
  if (lang === 'es' || lang === 'zh' || lang === 'pt' || lang === 'de' || lang === 'hi' || lang === 'amz') {
    return pickLang(lang, {
      es: `¡Bienvenido a Salon Boumlik! Estás en el lugar indicado.\n\n¿Prefieres atenderte con ${barberChoices}?`,
      amz: `ⵎⵔⵃⴱⴰ ⴳ ⵙⴰⵍⵓⵏ ⴱⵓⵎⵍⵉⴽ! ⵜⵓⵙⵉⴷ ⵙ ⵓⴷⵖⴰⵔ ⵉⵖⵓⴷⴰⵏ 😊\n\nⵎⴰⵏ ⴰⵎⴽⵔⴰⴹ ⵜⵔⵉⴷ: ${barberChoices}?`,
      zh: `欢迎来到 Salon Boumlik！😊\n\n您想选择哪位理发师：${barberChoices}？`,
      pt: `Bem-vindo ao Salon Boumlik! Está no lugar certo 😊\n\nCom qual barbeiro prefere reservar: ${barberChoices}?`,
      de: `Willkommen bei Salon Boumlik! 😊\n\nWelchen Barber möchten Sie wählen: ${barberChoices}?`,
      hi: `Salon Boumlik में आपका स्वागत है! 😊\n\nआप किस नाई के साथ बुक करना चाहेंगे: ${barberChoices}?`,
    });
  }
  return pickVariedTemplate(
    [
      `مرحباً بك، راك جيتي للبلاصة المناسبة فين تلقى راحتك! 😊\n\nواش بغيتي تحسن عند ${barberChoices}؟`,
      `أهلاً بك خويا، راك جيتي للبلاصة المناسبة فين تلقى راحتك! 💈\n\nواش بغيتي تحسن عند ${barberChoices}؟`,
    ],
    rawMessage,
    recentAssistantTexts
  );
}

function buildGuidedStep2Reply(
  barber: AssistantPublicBarber,
  lang: Language,
  rawMessage: string,
  recentAssistantTexts: string[]
): string {
  if (lang === 'fr') {
    return pickVariedTemplate(
      [
        `Très bon choix avec ${barber.name} 👌\n\nQue souhaitez-vous faire : Coupe, Traçage barbe, Coupe + Barbe ou Soin Protéine ?`,
        `Parfait avec ${barber.name} ✨\n\nChoisissez votre prestation : Coupe, Traçage barbe, Coupe + Barbe ou Soin Protéine ?`,
      ],
      rawMessage,
      recentAssistantTexts
    );
  }
  if (lang === 'en') {
    return pickVariedTemplate(
      [
        `Great choice with ${barber.name} 👌\n\nWhat would you like to do: Haircut, Beard Trim, Haircut + Beard, or Protein Care?`,
        `Awesome with ${barber.name} ✨\n\nWhich service do you want: Haircut, Beard Trim, Haircut + Beard, or Protein Care?`,
      ],
      rawMessage,
      recentAssistantTexts
    );
  }
  if (lang === 'es' || lang === 'zh' || lang === 'pt' || lang === 'de' || lang === 'hi' || lang === 'amz') {
    return pickLang(lang, {
      es: `Excelente elección con ${barber.name} 👌\n\n¿Qué servicio prefieres: Corte, Barba, Corte + Barba o Proteína?`,
      amz: `ⴰⵙⵜⴰⵢ ⵉⵖⵓⴷⴰⵏ ⴰⴽⴷ ${barber.name} 👌\n\nⵎⴰⵜⵜⴰ ⵜⴰⵏⴰⴼⵓⵜ ⵜⵔⵉⴷ: ⵜⴰⴽⵔⴹⴰ, ⵜⴰⵎⴰⵔⵜ, ⵜⴰⴽⵔⴹⴰ + ⵜⴰⵎⴰⵔⵜ ⵏⵖ ⴰⴱⵔⵓⵜⵉⵏ?`,
      zh: `已为您选定 ${barber.name} 👌\n\n您需要哪种服务：剪发、修须、剪发 + 修须还是蛋白护理？`,
      pt: `Excelente escolha com ${barber.name} 👌\n\nQue serviço prefere: Corte, Barba, Corte + Barba ou Proteína?`,
      de: `Super Wahl mit ${barber.name} 👌\n\nWelchen Service möchten Sie: Haarschnitt, Bart, Haarschnitt + Bart oder Proteinpflege?`,
      hi: `${barber.name} का शानदार चयन 👌\n\nआप कौन सी सेवा चाहते हैं: हेयरकट, दाढ़ी, हेयरकट + दाढ़ी या प्रोटीन केयर?`,
    });
  }
  return pickVariedTemplate(
    [
      `اختيار ممتاز مع ${barber.name} 👌\n\nشنو بغيتي دير؟ واش حسانة ولا طراساج ولا بجوج ولا غادير شي بروتين للشعر؟`,
      `على الراس والعين مع ${barber.name} ✨\n\nشنو بغيتي دير؟ واش حسانة ولا طراساج ولا بجوج ولا غادير شي بروتين للشعر؟`,
    ],
    rawMessage,
    recentAssistantTexts
  );
}

function findServicePriceSummary(
  serviceKey: GuidedServiceKey,
  ctx: AssistantPublicContext,
  lang: Language
): string {
  const findSrv = (hints: string[]) =>
    ctx.services.find((s) =>
      hints.some((h) => normalizeAssistantText(s.name).includes(normalizeAssistantText(h)))
    );

  const hairSrv = findSrv(['حسانه', 'حلاقه', 'coupe', 'haircut', 'corte', '剪发', 'haarschnitt', 'हेयरकट', 'ⵜⴰⴽⵔⴹⴰ']);
  const beardSrv = findSrv(['لحيه', 'طراساج', 'barbe', 'beard', 'barba', '修须', 'bart', 'दाढ़ी', 'ⵜⴰⵎⴰⵔⵜ']);
  const proteinSrv = findSrv(['بروتين', 'كيراتين', 'proteine', 'protein', 'keratin', '蛋白', 'प्रोटीन', 'ⴰⴱⵔⵓⵜⵉⵏ']);

  let label = '';
  let priceText = '';
  let durationText = '';

  if (serviceKey === 'combo') {
    const comboBundle = ctx.bundles.find((b) => {
      const bNorm = normalizeAssistantText(b.label);
      return (
        (bNorm.includes('حسان') || bNorm.includes('coupe') || bNorm.includes('hair') || bNorm.includes('corte') || bNorm.includes('剪发') || bNorm.includes('haarschnitt') || bNorm.includes('हेयरकट') || bNorm.includes('ⵜⴰⴽⵔⴹⴰ')) &&
        (bNorm.includes('لحي') || bNorm.includes('طراس') || bNorm.includes('barb') || bNorm.includes('beard') || bNorm.includes('修须') || bNorm.includes('bart') || bNorm.includes('दाढ़ी') || bNorm.includes('ⵜⴰⵎⴰⵔⵜ'))
      );
    });
    label = pickLang(lang, {
      fr: 'Coupe + Barbe',
      en: 'Haircut + Beard',
      es: 'Corte + Barba',
      amz: 'ⵜⴰⴽⵔⴹⴰ + ⵜⴰⵎⴰⵔⵜ',
      zh: '剪发 + 修须',
      pt: 'Corte + Barba',
      de: 'Haarschnitt + Bart',
      hi: 'हेयरकट + दाढ़ी',
      ar: 'حسانة + طراساج اللحية',
    });
    if (comboBundle) {
      priceText = `${comboBundle.priceMAD} MAD (${getCurrencyName(lang)})`;
    } else if (hairSrv && beardSrv) {
      priceText = `${hairSrv.priceMAD + beardSrv.priceMAD} MAD (${getCurrencyName(lang)})`;
      durationText = formatDurationMinutes(lang, hairSrv.durationMinutes + beardSrv.durationMinutes, {
        approx: true,
        compact: true,
      });
    }
  } else if (serviceKey === 'protein') {
    label = proteinSrv
      ? proteinSrv.name
      : pickLang(lang, {
          fr: 'Soin Protéine',
          en: 'Protein Hair Care',
          es: 'Proteína',
          amz: 'ⴰⴱⵔⵓⵜⵉⵏ',
          zh: '蛋白护发',
          pt: 'Tratamento de Proteína',
          de: 'Proteinpflege',
          hi: 'प्रोटीन केयर',
          ar: 'بروتين للشعر',
        });
    if (proteinSrv) {
      priceText = `${proteinSrv.priceMAD} MAD (${getCurrencyName(lang)})`;
      durationText = formatDurationMinutes(lang, proteinSrv.durationMinutes, {
        approx: true,
        compact: true,
      });
    }
  } else if (serviceKey === 'beard') {
    label = beardSrv
      ? beardSrv.name
      : pickLang(lang, {
          fr: 'Traçage Barbe',
          en: 'Beard Trim & Line-up',
          es: 'Barba',
          amz: 'ⵜⴰⵎⴰⵔⵜ',
          zh: '修须轮廓',
          pt: 'Barba',
          de: 'Bartpflege',
          hi: 'दाढ़ी ट्रिम',
          ar: 'طراساج اللحية',
        });
    if (beardSrv) {
      priceText = `${beardSrv.priceMAD} MAD (${getCurrencyName(lang)})`;
      durationText = formatDurationMinutes(lang, beardSrv.durationMinutes, {
        approx: true,
        compact: true,
      });
    }
  } else {
    label = hairSrv
      ? hairSrv.name
      : pickLang(lang, {
          fr: 'Coupe Homme',
          en: 'Haircut',
          es: 'Corte',
          amz: 'ⵜⴰⴽⵔⴹⴰ',
          zh: '男士剪发',
          pt: 'Corte Masculino',
          de: 'Herrenhaarschnitt',
          hi: 'हेयरकट',
          ar: 'حسانة',
        });
    if (hairSrv) {
      priceText = `${hairSrv.priceMAD} MAD (${getCurrencyName(lang)})`;
      durationText = formatDurationMinutes(lang, hairSrv.durationMinutes, {
        approx: true,
        compact: true,
      });
    }
  }

  const meta = [priceText, durationText].filter(Boolean).join(' • ');
  return meta ? `${label} (${meta})` : label;
}

function buildArrivalReminder(lang: Language): string {
  return pickLang(lang, {
    fr: 'Merci d’arriver 5 à 10 min avant le rendez-vous pour respecter l’ordre de passage.',
    en: 'Please arrive 5–10 minutes early to keep appointments running smoothly.',
    es: 'Por favor llega 5–10 minutos antes para respetar tu turno.',
    amz: 'ⵜⵜⵅⵉⵍⴽ ⴰⵛⴽ-ⴷ 5–10 ⵏ ⵜⵓⵙⴷⵉⴷⵉⵏ ⴷⴰⵜ ⵓⵣⵎⵣ ⵏⵏⴽ.',
    zh: '请提前 5–10 分钟到店以保障您的预约顺序。',
    pt: 'Por favor chegue 5–10 minutos antes para respeitar a ordem.',
    de: 'Bitte erscheinen Sie 5–10 Minuten vor Ihrem Termin.',
    hi: 'कृपया अपनी बारी के लिए समय से 5–10 मिनट पहले पहुँचें।',
    ar: 'يُرجى الحضور 5–10 دقائق قبل الموعد للحفاظ على انضباط الدور.',
  });
}

function getNextOpenInfoForBarber(
  barber: AssistantPublicBarber,
  ctx: AssistantPublicContext
): { dayLabel: string; date: string; nextOpenSlot: string | null } {
  const bNorm = normalizeAssistantText(barber.name);
  const grouped = groupAvailabilityByDate(ctx.availability || []);
  let fallbackDay: { dayLabel: string; date: string; nextOpenSlot: string | null } | null = null;
  for (const group of grouped) {
    const row = group.items.find((i) => normalizeAssistantText(i.barberName) === bNorm);
    if (!row || row.status === 'closed_day' || row.status === 'barber_off') {
      continue;
    }
    const candidate = {
      dayLabel: `${group.dayLabel} (${group.date})`,
      date: group.date,
      nextOpenSlot: (row.openSlots || [])[0] || null,
    };
    if (candidate.nextOpenSlot) {
      return candidate;
    }
    if (!fallbackDay) {
      fallbackDay = candidate;
    }
  }
  return fallbackDay || { dayLabel: ctx.todayDate || '', date: ctx.todayDate || '', nextOpenSlot: null };
}

function buildGuidedStep3Reply(
  barber: AssistantPublicBarber,
  serviceKey: GuidedServiceKey,
  ctx: AssistantPublicContext,
  lang: Language,
  rawMessage: string,
  recentAssistantTexts: string[]
): { reply: string; preBookingSummary: PreBookingSummary } {
  const srvSummary = findServicePriceSummary(serviceKey, ctx, lang);
  const grouped = groupAvailabilityByDate(ctx.availability || []);
  const bNorm = normalizeAssistantText(barber.name);

  const slotLines: string[] = [];
  let shownDays = 0;
  let openCount = 0;
  let firstOpenDayLabel = '';
  let firstOpenSlot: string | null = null;

  for (const group of grouped) {
    if (shownDays >= 2 || (shownDays >= 1 && firstOpenSlot)) break;
    const row = group.items.find((i) => normalizeAssistantText(i.barberName) === bNorm);
    if (!row || row.status === 'closed_day' || row.status === 'barber_off') {
      continue;
    }
    shownDays += 1;
    openCount += (row.openSlots || []).length;
    if ((row.openSlots || []).length > 0 && !firstOpenSlot) {
      firstOpenDayLabel = `${group.dayLabel} (${group.date})`;
      firstOpenSlot = row.openSlots[0];
    } else if (!firstOpenDayLabel) {
      firstOpenDayLabel = `${group.dayLabel} (${group.date})`;
    }
    slotLines.push(formatRowSlotsLine(group.dayLabel, group.date, row, lang, null));
  }

  const arrivalReminder = buildArrivalReminder(lang);
  const preBookingSummary: PreBookingSummary = {
    barberName: barber.name,
    serviceLabel: srvSummary,
    preferredDayLabel: firstOpenDayLabel || undefined,
    nextOpenSlot: firstOpenSlot,
    arrivalReminder,
  };

  if (lang === 'fr') {
    const reply = [
      `📋 Récapitulatif avant réservation :`,
      `• Barbier : ${barber.name}`,
      `• Prestation : ${srvSummary}`,
      firstOpenSlot
        ? `• Prochain créneau libre : ⚡ ${firstOpenDayLabel} à ${firstOpenSlot}`
        : `• Jour consulté : ${firstOpenDayLabel || 'Prochain jour ouvert'}`,
      `• ⏰ ${arrivalReminder}`,
      '',
      '🕒 Créneaux proches :',
      ...(slotLines.length > 0 ? slotLines : ['• Ouvrez « Réserver maintenant » pour voir le calendrier complet.']),
      '',
      openCount > 0
        ? `👉 Appuyez sur « Réserver avec ${barber.name.split(' ')[0]} » ci-dessous pour bloquer votre heure.`
        : '👉 Consultez un autre barbier ou d’autres dates via les boutons ci-dessous.',
    ].join('\n');
    return { reply, preBookingSummary };
  }
  if (lang === 'en') {
    const reply = [
      `📋 Pre-Booking Summary:`,
      `• Barber: ${barber.name}`,
      `• Service: ${srvSummary}`,
      firstOpenSlot
        ? `• Next open slot: ⚡ ${firstOpenDayLabel} at ${firstOpenSlot}`
        : `• Day checked: ${firstOpenDayLabel || 'Next open day'}`,
      `• ⏰ ${arrivalReminder}`,
      '',
      '🕒 Nearest schedule:',
      ...(slotLines.length > 0 ? slotLines : ['• Tap "Book Now" to inspect all upcoming dates.']),
      '',
      openCount > 0
        ? `👉 Tap "Book with ${barber.name.split(' ')[0]}" below to lock in your time.`
        : '👉 Try checking another barber or date using the quick buttons below.',
    ].join('\n');
    return { reply, preBookingSummary };
  }
  if (lang !== 'ar') {
    const shortB = barber.name.split(' ')[0];
    const reply = [
      pickLang(lang, {
        es: '📋 Resumen previo a la reserva:',
        amz: '📋 ⴰⵙⴽⴽⵉⵍ ⴷⴰⵜ ⵓⵃⵊⴰⵣ:',
        zh: '📋 预约前摘要：',
        pt: '📋 Resumo antes da marcação:',
        de: '📋 Vorab-Übersicht:',
        hi: '📋 बुकिंग से पहले सारांश:',
      }),
      `${pickLang(lang, { es: '• Barbero: ', amz: '• ⴰⵎⴽⵔⴰⴹ: ', zh: '• 理发师：', pt: '• Barbeiro: ', de: '• Barber: ', hi: '• नाई: ' })}${barber.name}`,
      `${pickLang(lang, { es: '• Servicio: ', amz: '• ⵜⴰⵏⴰⴼⵓⵜ: ', zh: '• 服务：', pt: '• Serviço: ', de: '• Service: ', hi: '• सेवा: ' })}${srvSummary}`,
      firstOpenSlot
        ? pickLang(lang, {
            es: `• Próximo turno libre: ⚡ ${firstOpenDayLabel} a las ${firstOpenSlot}`,
            amz: `• ⴰⵣⵎⵣ ⵢⴰⵔⴰⵏ ⵉⵇⵇⵏⵏ: ⚡ ${firstOpenDayLabel} ⵖ ${firstOpenSlot}`,
            zh: `• 最近空位：⚡ ${firstOpenDayLabel} ${firstOpenSlot}`,
            pt: `• Próxima vaga: ⚡ ${firstOpenDayLabel} às ${firstOpenSlot}`,
            de: `• Nächster Termin: ⚡ ${firstOpenDayLabel} um ${firstOpenSlot}`,
            hi: `• अगला खाली स्लॉट: ⚡ ${firstOpenDayLabel} को ${firstOpenSlot}`,
          })
        : '',
      `• ⏰ ${arrivalReminder}`,
      '',
      pickLang(lang, {
        es: '🕒 Próximos turnos:',
        amz: '🕒 ⵉⵣⵎⴰⵣ ⵢⴰⴹⵏ:',
        zh: '🕒 近期时段：',
        pt: '🕒 Próximos horários:',
        de: '🕒 Nächste Zeiten:',
        hi: '🕒 आगामी स्लॉट:',
      }),
      ...(slotLines.length > 0
        ? slotLines
        : [
            pickLang(lang, {
              es: '• Pulsa "Reservar ahora" para ver el calendario completo.',
              amz: '• ⴰⴷⵔ ⵖⴼ «ⵃⵊⵣ» ⴰⴷ ⵜⵥⵕⴹ ⵜⴰⴼⵍⵡⵉⵜ.',
              zh: '• 点击“立即预约”查看完整日历。',
              pt: '• Toque em "Reservar agora" para ver o calendário completo.',
              de: '• Tippen Sie auf „Jetzt buchen“ für den vollständigen Kalender.',
              hi: '• पूरा कैलेंडर देखने के लिए "अभी बुक करें" दबाएं।',
            }),
          ]),
      '',
      openCount > 0
        ? pickLang(lang, {
            es: `👉 Pulsa abajo para reservar con ${shortB}.`,
            amz: `👉 ⴰⴷⵔ ⴷⴷⴰⵡ-ⴰⵙ ⵉ ⵓⵃⵊⴰⵣ ⴷ ${shortB}.`,
            zh: `👉 点击下方按钮预约 ${shortB}。`,
            pt: `👉 Toque abaixo para reservar com ${shortB}.`,
            de: `👉 Tippen Sie unten, um bei ${shortB} zu buchen.`,
            hi: `👉 ${shortB} के साथ बुक करने के लिए नीचे दबाएं।`,
          })
        : '',
    ]
      .filter(Boolean)
      .join('\n');
    return { reply, preBookingSummary };
  }

  const cta = pickVariedTemplate(
    [
      `👉 اضغط على «احجز عند ${barber.name.split(' ')[0]}» التحت باش تثبّت الساعة لي تناسبك.`,
      `👉 تقدر تحجز دابا مباشرة مع ${barber.name} عبر الزر بالأسفل أو تشوف حلاق آخر.`,
    ],
    `${rawMessage}-s3`,
    recentAssistantTexts
  );

  const reply = [
    `📋 ملخص سريع قبل الحجز:`,
    `• الحلاق: ${barber.name}`,
    `• الخدمة: ${srvSummary}`,
    firstOpenSlot
      ? `• أقرب وقت متاح: ⚡ ${firstOpenDayLabel} مع ${firstOpenSlot}`
      : `• اليوم المقترح: ${firstOpenDayLabel || 'أقرب يوم مفتوح'}`,
    `• ⏰ ${arrivalReminder}`,
    '',
    '🕒 الأوقات القريبة (الخاوي مقابل المحجوز):',
    ...(slotLines.length > 0 ? slotLines : ['• اضغط على زر الحجز للاطلاع على أقرب الأيام المفتوحة.']),
    '',
    openCount > 0 ? cta : '⚠️ هاد الأيام القريبة عامرة — جرب حلاق آخر من الأزرار بالأسفل أو افتح الحجز لتواريخ أخرى.',
  ].join('\n');
  return { reply, preBookingSummary };
}

function isCurrentDraftOrStepQuery(norm: string, aNorm: string): boolean {
  return includesAny(
    norm,
    [
      'ملخص حجزي',
      'ملخص الحجز',
      'ملخص اختياري',
      'الخطوة الحالية',
      'الخطوه الحاليه',
      'شنو اخترت',
      'اش اخترت',
      'شحال طلع عليا',
      'شحال طلعات',
      'شحال المجموع',
      'المجموع الحالي',
      'ثمن الحجز',
      'تفاصيل السعر',
      'تفاصيل الحجز الحالي',
      'شحال المدة',
      'شحال الوقت ديال الخدمات',
      'فأي خطوة',
      'فاي خطوه',
      'اي خطوة',
      'فين وصلت فالحجز',
      'شنو باقي ليا',
      'كيفاش نكمل',
      'بغيت نكمل الحجز',
      'شنو ندير دابا',
      'شكون الحلاق لي اخترت',
      'الحلاق لي اخترت',
      'معمن غنحسن',
      'بدل الحلاق',
      'بدون انتظار',
      '10 دراهم',
      '10 mad',
      'علاش زادو 10',
      'علاش 10 دراهم',
      'sans attente',
      'chno khtart',
      'ch7al tle3',
      'chhal tle3',
      'kifach nkml',
      'fin wslt',
      'chno ba9i',
      'mon recap',
      'mon panier',
      'mon total',
      'ma selection',
      'quelle etape',
      'comment continuer',
      'selected barber',
      'what did i select',
      'current selection',
      'my current booking',
      'next step',
      'mi resumen',
      'mi seleccion',
      'paso actual',
      'siguiente paso',
      'ⴰⵙⴽⴽⵉⵍ ⵏ ⵓⵃⵊⴰⵣ',
    ],
    aNorm
  );
}

function isAskingAboutActiveBarberContext(norm: string, aNorm: string): boolean {
  return includesAny(
    norm,
    [
      'الحلاق لي اخترت',
      'الحلاق ديالي',
      'نفس الحلاق',
      'مواعيدو',
      'الاوقات ديالو',
      'واش خاوي',
      'عندو شي وقت',
      'اشمن ساعه عندو',
      '7la9 dyali',
      'mowa3ido',
      'mon barbier',
      'my barber',
      'selected barber',
    ],
    aNorm
  );
}

function getBookingStepNextHint(step: 1 | 2 | 3 | 4 | 5 | null, hasCreatedTicket: boolean | undefined, lang: Language): string {
  if (hasCreatedTicket || step === 5) {
    if (step === 5 && !hasCreatedTicket) {
      return pickLang(lang, {
        fr: 'Étape 5/5 : vérifiez le total et envoyez la demande (elle restera « En attente du barbier » jusqu’à validation).',
        en: 'Step 5/5: review your total and submit (your request stays "Awaiting Barber" until approved).',
        es: 'Paso 5/5: revisa el total y envía tu solicitud (quedará pendiente del barbero).',
        amz: 'ⴰⵙⵓⵔⵉⴼ 5/5: ⵙⵙⵏⵜⵎ ⵜⴰⵎⵓⴷⵉⵜ ⵏⵏⴽ.',
        zh: '第 5/5 步：核对总价并提交预约请求（理发师确认前显示“等待理发师确认”）。',
        pt: 'Passo 5/5: confirme o total e envie o pedido.',
        de: 'Schritt 5/5: Gesamtbetrag prüfen und Anfrage absenden.',
        hi: 'चरण 5/5: कुल राशि जांचें और अनुरोध भेजें।',
        ar: 'الخطوة 5/5: راجع التفاصيل واضغط إرسال الطلب — سيبقى بانتظار موافقة الحلاق.',
      });
    }
    return pickLang(lang, {
      fr: 'Votre ticket est envoyé — suivez la validation du barbier dans « Suivre mon RDV ».',
      en: 'Your ticket is submitted — track barber approval anytime in "Track Booking".',
      es: 'Tu ticket fue enviado — sigue la aprobación en "Seguir mi cita".',
      amz: 'ⵜⵉⴽⵉ ⵏⵏⴽ ⵉⵜⵜⵓⵣⵏ — ⴹⴼⵕ ⴰⵙⵉⵀⵍ ⴳ «ⴹⴼⵕ ⴰⵙⵉⵀⵍ».',
      zh: '您的预约已提交 — 可随时在“查询预约”查看确认状态。',
      pt: 'O seu pedido foi enviado — acompanhe em «Acompanhar marcação».',
      de: 'Ihr Ticket wurde gesendet — verfolgen Sie die Bestätigung unter „Termin verfolgen“.',
      hi: 'आपका टिकट सबमिट हो गया है — "बुकिंग ट्रैक करें" में स्थिति देखें।',
      ar: 'تم إرسال طلبك بنجاح — تقدر تتبع موافقة الحلاق من «تتبع موعدي».',
    });
  }
  if (step === 1) {
    return pickLang(lang, {
      fr: 'Étape 1/5 : saisissez votre nom et votre téléphone (06/07...) puis passez au choix du barbier.',
      en: 'Step 1/5: enter your name & phone number, then continue to pick your barber.',
      es: 'Paso 1/5: ingresa tu nombre y teléfono y continúa.',
      amz: 'ⴰⵙⵓⵔⵉⴼ 1/5: ⴰⵔⴰ ⵉⵙⵎ ⴷ ⵜⵉⵍⵉⴼⵓⵏ ⵏⵏⴽ.',
      zh: '第 1/5 步：输入您的姓名和手机号，然后选择理发师。',
      pt: 'Passo 1/5: insira o seu nome e telefone e escolha o barbeiro.',
      de: 'Schritt 1/5: Name & Telefonnummer eingeben und Barber wählen.',
      hi: 'चरण 1/5: अपना नाम और फ़ोन नंबर दर्ज करें और आगे बढ़ें।',
      ar: 'الخطوة 1/5: أدخل الاسم ورقم الهاتف ديالك ثم انتقل لاختيار الحلاق.',
    });
  }
  if (step === 2) {
    return pickLang(lang, {
      fr: 'Étape 2/5 : confirmez ou changez votre barbier puis passez au choix de l’horaire.',
      en: 'Step 2/5: confirm or switch your barber, then proceed to choose your date & time.',
      es: 'Paso 2/5: confirma o cambia tu barbero y elige la hora.',
      amz: 'ⴰⵙⵓⵔⵉⴼ 2/5: ⵙⵏⵜⵎ ⴰⵎⴽⵔⴰⴹ ⵏⵏⴽ ⵜⵙⵜⵢⴷ ⴰⴽⵓⴷ.',
      zh: '第 2/5 步：确认或更换理发师，然后选择日期和时段。',
      pt: 'Passo 2/5: confirme ou mude de barbeiro e escolha a hora.',
      de: 'Schritt 2/5: Barber bestätigen/wechseln und Uhrzeit wählen.',
      hi: 'चरण 2/5: नाई की पुष्टि करें या बदलें और समय चुनें।',
      ar: 'الخطوة 2/5: أكد الحلاق أو بدّلو ثم دوز لاختيار اليوم والساعة.',
    });
  }
  if (step === 3) {
    return pickLang(lang, {
      fr: 'Étape 3/5 : choisissez la date et une heure libre (ou l’option rapide disponible).',
      en: 'Step 3/5: pick a date and open time slot (or choose the earliest available slot).',
      es: 'Paso 3/5: selecciona fecha y hora disponible.',
      amz: 'ⴰⵙⵓⵔⵉⴼ 3/5: ⵙⵜⵢ ⴰⵙⵙ ⴷ ⵜⵙⵔⴰⴳⵜ ⵢⴰⵔⴰⵏ.',
      zh: '第 3/5 步：选择日期与空闲时段（或点击最近可约时段）。',
      pt: 'Passo 3/5: selecione a data e hora disponível.',
      de: 'Schritt 3/5: Datum und freie Uhrzeit auswählen.',
      hi: 'चरण 3/5: तारीख और खाली समय स्लॉट चुनें।',
      ar: 'الخطوة 3/5: اختار اليوم والساعة الخاوية (أو أقرب وقت متاح).',
    });
  }
  if (step === 4) {
    return pickLang(lang, {
      fr: 'Étape 4/5 : vérifiez vos prestations et le détail du prix, puis passez à la confirmation.',
      en: 'Step 4/5: review your services and price breakdown, then proceed to confirm.',
      es: 'Paso 4/5: revisa tus servicios y el total antes de confirmar.',
      amz: 'ⴰⵙⵓⵔⵉⴼ 4/5: ⵥⵕ ⵜⵉⵏⴰⴼⵓⵜⵉⵏ ⴷ ⵡⴰⵜⵉⴳ.',
      zh: '第 4/5 步：核对所选服务及价格明细，然后前往确认。',
      pt: 'Passo 4/5: reveja os serviços e o total antes de confirmar.',
      de: 'Schritt 4/5: Leistungen und Preisübersicht prüfen.',
      hi: 'चरण 4/5: पुष्टि करने से पहले अपनी सेवाएं और कुल कीमत जांचें।',
      ar: 'الخطوة 4/5: راجع الخدمات وتفاصيل الثمن ثم دوز لخطوة التأكيد.',
    });
  }
  return pickLang(lang, {
    fr: 'Ouvrez « Réserver maintenant » pour compléter votre rendez-vous avec votre sélection actuelle.',
    en: 'Tap "Book Now" below to finish booking with your current selection.',
    es: 'Pulsa "Reservar ahora" para completar tu cita con esta selección.',
    amz: 'ⴰⴷⵔ ⵖⴼ «ⵃⵊⵣ» ⴰⴷ ⵜⵙⵎⴷⴷ ⴰⵙⵉⵀⵍ ⵏⵏⴽ.',
    zh: '点击下方“立即预约”，按当前选择完成预约。',
    pt: 'Toque em "Reservar agora" para concluir a marcação.',
    de: 'Tippen Sie unten auf „Jetzt buchen“, um Ihre Buchung abzuschließen.',
    hi: 'अपने वर्तमान चयन के साथ बुकिंग पूरी करने के लिए नीचे "अभी बुक करें" दबाएं।',
    ar: 'اضغط على «احجز موعد الآن» التحت باش تكمل الحجز بهاد الاختيارات لي داير دابا.',
  });
}

function buildCurrentBookingContextReply(
  state: AssistantBookingState,
  lang: Language
): string {
  const srvLines =
    state.selectedServices.length > 0
      ? state.selectedServices
          .map((s) => {
            const freeTxt = pickLang(lang, {
              fr: 'Offert (0 MAD)',
              en: 'Free (0 MAD)',
              es: 'Gratis (0 MAD)',
              amz: 'ⴼⴰⴱⵓⵔ (0 MAD)',
              zh: '免费 (0 MAD)',
              pt: 'Oferta (0 MAD)',
              de: 'Gratis (0 MAD)',
              hi: 'मुफ़्त (0 MAD)',
              ar: 'فابور (0 MAD)',
            });
            const priceStr =
              s.finalPriceMAD <= 0
                ? freeTxt
                : s.originalPriceMAD > s.finalPriceMAD
                ? `${s.finalPriceMAD} MAD (${s.originalPriceMAD})`
                : `${s.finalPriceMAD} MAD`;
            const note = s.discountApplied ? ` — ${s.discountApplied}` : '';
            return `  • ${s.name}: ${priceStr}${note}`;
          })
          .join('\n')
      : pickLang(lang, {
          fr: '  • Aucune prestation sélectionnée pour le moment',
          en: '  • No services selected yet',
          es: '  • Ningún servicio seleccionado aún',
          amz: '  • ⵓⵔ ⵜⵜⵡⴰⵙⵜⵢⵏⵜ ⵜⵉⵏⴰⴼⵓⵜⵉⵏ',
          zh: '  • 暂未选择服务项目',
          pt: '  • Nenhum serviço selecionado ainda',
          de: '  • Noch keine Leistungen gewählt',
          hi: '  • अभी तक कोई सेवा नहीं चुनी गई',
          ar: '  • مازال ما اخترتيش خدمات محددة',
        });

  const slotLabel =
    state.selectedTimeSlot === 'FLEXIBLE'
      ? pickLang(lang, {
          fr: 'Horaire flexible',
          en: 'Flexible time',
          es: 'Horario flexible',
          amz: 'ⴰⴽⵓⴷ ⵉⵏⵏⵓⵔⵣⵎⵏ',
          zh: '弹性时间',
          pt: 'Horário flexível',
          de: 'Flexibel',
          hi: 'लचीला समय',
          ar: 'توقيت مرن',
        })
      : state.selectedTimeSlot || '';
  const dateTimeLine = [state.selectedDate, slotLabel].filter(Boolean).join(' • ');
  const stepHint = getBookingStepNextHint(state.bookingStep, state.hasCreatedTicket, lang);

  const localizedDur = formatDurationMinutes(lang, state.totalDurationMinutes, {
    approx: true,
    compact: true,
  });
  const currencyLabel = getCurrencyName(lang);

  if (lang === 'fr') {
    return [
      `📋 Votre sélection actuelle :`,
      state.bookingStep ? `• Étape actuelle : ${state.bookingStep}/5${state.bookingStepLabel ? ` (${state.bookingStepLabel})` : ''}` : '',
      `• Barbier : ${state.selectedBarberName}`,
      dateTimeLine ? `• Date & créneau : ${dateTimeLine}` : '',
      `• Prestations :`,
      srvLines,
      state.totalSavingsMAD > 0 ? `• Remise appliquée : -${state.totalSavingsMAD} MAD` : '',
      state.noWaitApplied && state.noWaitFeeMAD > 0 ? `• Option Sans Attente : +${state.noWaitFeeMAD} MAD` : '',
      `• Total : ${state.finalTotalMAD} MAD (${currencyLabel}) · ${localizedDur}`,
      '',
      `👉 ${stepHint}`,
    ]
      .filter(Boolean)
      .join('\n');
  }

  if (lang === 'en') {
    return [
      `📋 Your current selection:`,
      state.bookingStep ? `• Current step: ${state.bookingStep}/5${state.bookingStepLabel ? ` (${state.bookingStepLabel})` : ''}` : '',
      `• Barber: ${state.selectedBarberName}`,
      dateTimeLine ? `• Date & slot: ${dateTimeLine}` : '',
      `• Services:`,
      srvLines,
      state.totalSavingsMAD > 0 ? `• Savings: -${state.totalSavingsMAD} MAD` : '',
      state.noWaitApplied && state.noWaitFeeMAD > 0 ? `• No-Wait option: +${state.noWaitFeeMAD} MAD` : '',
      `• Total: ${state.finalTotalMAD} MAD (${currencyLabel}) · ${localizedDur}`,
      '',
      `👉 ${stepHint}`,
    ]
      .filter(Boolean)
      .join('\n');
  }

  if (lang !== 'ar') {
    return [
      pickLang(lang, {
        es: '📋 Tu selección actual:',
        amz: '📋 ⴰⵙⴽⴽⵉⵍ ⵏ ⵓⵃⵊⴰⵣ ⵏⵏⴽ:',
        zh: '📋 您当前的预约选择：',
        pt: '📋 A sua seleção atual:',
        de: '📋 Ihre aktuelle Auswahl:',
        hi: '📋 आपका वर्तमान चयन:',
      }),
      state.bookingStep
        ? `${pickLang(lang, { es: '• Paso actual: ', amz: '• ⴰⵙⵓⵔⵉⴼ: ', zh: '• 当前步骤：', pt: '• Passo atual: ', de: '• Schritt: ', hi: '• वर्तमान चरण: ' })}${state.bookingStep}/5${state.bookingStepLabel ? ` (${state.bookingStepLabel})` : ''}`
        : '',
      `${pickLang(lang, { es: '• Barbero: ', amz: '• ⴰⵎⴽⵔⴰⴹ: ', zh: '• 理发师：', pt: '• Barbeiro: ', de: '• Barber: ', hi: '• नाई: ' })}${state.selectedBarberName}`,
      dateTimeLine
        ? `${pickLang(lang, { es: '• Fecha y hora: ', amz: '• ⴰⴽⵓⴷ: ', zh: '• 日期时段：', pt: '• Data e hora: ', de: '• Datum & Uhrzeit: ', hi: '• तिथि व समय: ' })}${dateTimeLine}`
        : '',
      `${pickLang(lang, { es: '• Servicios:', amz: '• ⵜⵉⵏⴰⴼⵓⵜⵉⵏ:', zh: '• 服务项目：', pt: '• Serviços:', de: '• Leistungen:', hi: '• सेवाएं:' })}\n${srvLines}`,
      state.totalSavingsMAD > 0
        ? `${pickLang(lang, { es: '• Descuento: ', amz: '• ⴰⵙⵏⵇⵙ: ', zh: '• 优惠：', pt: '• Desconto: ', de: '• Rabatt: ', hi: '• छूट: ' })}-${state.totalSavingsMAD} MAD`
        : '',
      `${pickLang(lang, { es: '• Total: ', amz: '• ⴰⵎⴰⵜⴰⵢ: ', zh: '• 合计：', pt: '• Total: ', de: '• Gesamt: ', hi: '• कुल: ' })}${state.finalTotalMAD} MAD (${currencyLabel}) · ${localizedDur}`,
      '',
      `👉 ${stepHint}`,
    ]
      .filter(Boolean)
      .join('\n');
  }

  return [
    `📋 ملخص اختيارك الحالي:`,
    state.bookingStep
      ? `• المرحلة الحالية: الخطوة ${state.bookingStep} من 5${state.bookingStepLabel ? ` (${state.bookingStepLabel})` : ''}`
      : '',
    `• الحلاق المختار: ${state.selectedBarberName}`,
    dateTimeLine ? `• اليوم والساعة: ${dateTimeLine}` : '',
    `• الخدمات:`,
    srvLines,
    state.totalSavingsMAD > 0 ? `• التخفيض المطبق: -${state.totalSavingsMAD} MAD` : '',
    state.noWaitApplied && state.noWaitFeeMAD > 0
      ? `• خيار موعد بدون انتظار: +${state.noWaitFeeMAD} MAD`
      : '',
    `• المجموع النهائي: ${state.finalTotalMAD} ${currencyLabel} (${localizedDur})`,
    '',
    `👉 ${stepHint}`,
  ]
    .filter(Boolean)
    .join('\n');
}

export function buildLocalAssistantReply(
  rawMessage: string,
  lang: Language,
  ctx: AssistantPublicContext,
  history: AssistantHistoryEntry[] = [],
  styleSelection?: StyleSelectionInput
): { reply: string; guardrailBlocked?: boolean; preBookingSummary?: PreBookingSummary } {
  if (
    isSensitiveClientQuery(rawMessage) ||
    (styleSelection?.extraNote && isSensitiveClientQuery(styleSelection.extraNote))
  ) {
    return {
      reply: getClientPrivacyRefusal(lang),
      guardrailBlocked: true,
    };
  }

  const norm = normalizeAssistantText(rawMessage);
  const aNorm = normalizeArabiziText(rawMessage);
  const recentAssistantTexts = history
    .filter((h) => h.role === 'model')
    .map((h) => h.text);

  if (styleSelection) {
    return {
      reply: buildHaircutAdvice(
        rawMessage,
        norm,
        aNorm,
        ctx,
        lang,
        recentAssistantTexts,
        styleSelection
      ),
    };
  }

  // Handle lost-ticket / forgot-code recovery cleanly even inside fallback path
  if (detectLostTicketIntent(rawMessage)) {
    return {
      reply: buildLostTicketWhatsappGuidanceReply(lang, ctx.shop.publicPhone),
    };
  }

  // Handle live draft / current step / price breakdown / current barber questions
  if (ctx.currentBookingState && isCurrentDraftOrStepQuery(norm, aNorm)) {
    const state = ctx.currentBookingState;
    const matchedStateBarber = matchBarberInText(state.selectedBarberName, ctx.barbers);
    const nextInfo = matchedStateBarber ? getNextOpenInfoForBarber(matchedStateBarber, ctx) : null;
    return {
      reply: buildCurrentBookingContextReply(state, lang),
      ...(matchedStateBarber
        ? {
            preBookingSummary: {
              barberName: matchedStateBarber.name,
              serviceLabel:
                state.selectedServices
                  .filter((s) => !s.isNoWaitFee)
                  .map((s) => s.name)
                  .join(' + ') || undefined,
              preferredDayLabel: state.selectedDate || nextInfo?.dayLabel || undefined,
              nextOpenSlot: state.selectedTimeSlot || nextInfo?.nextOpenSlot || null,
              arrivalReminder: buildArrivalReminder(lang),
            },
          }
        : {}),
    };
  }

  // Check Guided Interactive Haircut Flow first (Step 1 Barber -> Step 2 Service -> Step 3 Result)
  const guided = resolveGuidedStage(rawMessage, history, ctx.barbers);
  if (guided.stage === 'step1_barber') {
    return { reply: buildGuidedStep1Reply(lang, rawMessage, recentAssistantTexts, ctx.barbers) };
  }
  if (guided.stage === 'step2_service' && guided.barber) {
    return { reply: buildGuidedStep2Reply(guided.barber, lang, rawMessage, recentAssistantTexts) };
  }
  if (guided.stage === 'step3_result' && guided.barber && guided.serviceKey) {
    const step3 = buildGuidedStep3Reply(
      guided.barber,
      guided.serviceKey,
      ctx,
      lang,
      rawMessage,
      recentAssistantTexts
    );
    return {
      reply: step3.reply,
      preBookingSummary: step3.preBookingSummary,
    };
  }

  const directBarber = matchBarberInText(rawMessage, ctx.barbers);
  const isShortFollowUp = norm.split(' ').length <= 5;
  const activeStateBarber =
    ctx.currentBookingState?.selectedBarberName &&
    (isAskingAboutActiveBarberContext(norm, aNorm) ||
      (isShortFollowUp && ctx.currentBookingState.currentRoute === 'booking'))
      ? matchBarberInText(ctx.currentBookingState.selectedBarberName, ctx.barbers)
      : null;
  const contextBarber =
    directBarber ||
    (isShortFollowUp ? findBarberFromHistory(history, ctx.barbers) : null) ||
    activeStateBarber;
  const dayScope = detectDayScope(norm, aNorm);
  const isMultiDay = detectMultiDayRequest(norm, aNorm);
  const specificHour = detectSpecificHourQuery(rawMessage);

  const isGreeting = includesAny(norm, DARIJA_GREETING_TERMS, aNorm);
  const asksThanks = includesAny(norm, DARIJA_THANKS_POLITE_TERMS, aNorm);
  const asksNumberOrContact = includesAny(norm, DARIJA_NUMBER_CONTACT_TERMS, aNorm);
  const asksBestTime = includesAny(norm, DARIJA_QUIET_TIME_TERMS, aNorm);
  const asksHours = includesAny(norm, DARIJA_HOURS_TERMS, aNorm);
  const asksLocation = detectLocationIntent(norm, aNorm);
  const asksTeam = includesAny(norm, DARIJA_TEAM_TERMS, aNorm);
  const asksBookingFlow = includesAny(norm, DARIJA_BOOKING_FLOW_TERMS, aNorm);
  const asksWifiOrLoyalty = includesAny(norm, DARIJA_WIFI_LOYALTY_TERMS, aNorm);
  const asksHaircut = includesAny(norm, DARIJA_HAIRCUT_GROOMING_TERMS, aNorm);
  const isCrowdQuery = isShopCrowdOrBusynessQuery(norm, aNorm);
  const convMeta = detectConversationalMeta(norm, aNorm);
  const shortReaction = detectShortReaction(rawMessage);

  const explicitStyleDiag = isExplicitStyleDiagnosticQuery(rawMessage, norm, aNorm);
  const asksExplicitPriceWord = includesAny(
    norm,
    ['بكم', 'شحال', 'كم الثمن', 'بشحال', 'ثمن', 'اثمنه', 'ch7al', 'chhal', 'taman', 'prix', 'price', 'combien', 'how much', 'precio'],
    aNorm
  );
  const specificServiceCheck = findMatchingSpecificService(norm, aNorm, ctx);
  const asksPrices =
    !explicitStyleDiag &&
    (includesAny(norm, DARIJA_PRICE_TERMS, aNorm) ||
      Boolean(specificServiceCheck.matched) ||
      specificServiceCheck.askedUnlistedColoring);

  const hasExplicitSlotTerm =
    Boolean(specificHour) || isCrowdQuery || includesAny(norm, DARIJA_SLOTS_AVAILABILITY_TERMS, aNorm);
  const asksTurnOrSlots =
    hasExplicitSlotTerm ||
    (dayScope.kind !== 'upcoming' && !asksHours && !asksLocation && !asksPrices);

  // Context-aware handling for everyday short affirmations/negations
  // (e.g., "اه", "ييه", "إييه", "ايه", "لا", "أوهو", "la", "oho", "wakha", "safi", "mzyan")
  const hasSpecificDomainIntent =
    Boolean(directBarber) ||
    Boolean(specificHour) ||
    dayScope.kind !== 'upcoming' ||
    Boolean(specificServiceCheck.matched) ||
    specificServiceCheck.askedUnlistedColoring ||
    explicitStyleDiag ||
    asksPrices ||
    asksLocation ||
    asksHours ||
    asksTeam ||
    asksBookingFlow ||
    asksWifiOrLoyalty ||
    asksBestTime ||
    asksNumberOrContact ||
    isCrowdQuery ||
    convMeta === 'question_intent';

  if (shortReaction && !hasSpecificDomainIntent) {
    const prevModelText = getLastModelText(history);
    const histBarber = findBarberFromHistory(history, ctx.barbers);
    const otherBarber = histBarber
      ? ctx.barbers.find((b) => normalizeAssistantText(b.name) !== normalizeAssistantText(histBarber.name))
      : ctx.barbers[0];

    const reactionMode: 'step1_barber' | 'step2_service' | 'barber_active' | 'clarification' | 'general' =
      isStep1BarberPromptText(prevModelText)
        ? 'step1_barber'
        : isStep2ServicePromptText(prevModelText)
        ? 'step2_service'
        : isClarificationReplyText(prevModelText)
        ? 'clarification'
        : histBarber
        ? 'barber_active'
        : 'general';

    if (shortReaction === 'affirmation') {
      const reply = pickVariedTemplate(
        getShortAffirmationReplies(lang, {
          mode: reactionMode,
          barberName: histBarber?.name || null,
        }),
        `${rawMessage}-${reactionMode}`,
        recentAssistantTexts
      );
      if (reactionMode === 'barber_active' && histBarber) {
        const nextInfo = getNextOpenInfoForBarber(histBarber, ctx);
        return {
          reply,
          preBookingSummary: {
            barberName: histBarber.name,
            preferredDayLabel: nextInfo.dayLabel || undefined,
            nextOpenSlot: nextInfo.nextOpenSlot,
            arrivalReminder: buildArrivalReminder(lang),
          },
        };
      }
      return { reply };
    }

    const reply = pickVariedTemplate(
      getShortNegationAlternativeReplies(lang, {
        mode: reactionMode,
        barberName: histBarber?.name || null,
        otherBarberName: otherBarber?.name || null,
      }),
      `${rawMessage}-${reactionMode}-neg`,
      recentAssistantTexts
    );
    return { reply };
  }

  // If explicitly asking for style advice in chat without asking for price table
  if (explicitStyleDiag && !asksExplicitPriceWord && !asksLocation && !asksHours && !hasExplicitSlotTerm) {
    return {
      reply: buildHaircutAdvice(rawMessage, norm, aNorm, ctx, lang, recentAssistantTexts),
    };
  }

  const sections: string[] = [];

  if (asksNumberOrContact) {
    const contactVariants =
      lang === 'fr'
        ? [
            '🔒 Par confidentialité, je ne partage pas les numéros personnels des barbiers ni des clients. Utilisez directement « WhatsApp » ou « Réserver maintenant » ci-dessous.',
            '🔒 Les numéros personnels restent confidentiels. Cliquez sur « WhatsApp » ou « Réserver maintenant » en bas pour joindre le salon.',
          ]
        : lang === 'en'
        ? [
            '🔒 For privacy, personal numbers are never shared. Use the "WhatsApp" or "Book Now" buttons below to reach the salon or grab your turn.',
          ]
        : lang !== 'ar'
        ? [
            pickLang(lang, {
              es: '🔒 Por privacidad, no compartimos números personales. Usa "WhatsApp" o "Reservar ahora" abajo para contactar o reservar.',
              amz: '🔒 ⵉ ⵜⵏⴼⵔⵓⵜ, ⵓⵔ ⵏⴱⵟⵟⵓ ⵉⵎⵉⴹⴰⵏ ⵉⵏⵉⵎⴰⵏⵏ. ⵙⵙⵎⵔⵙ «WhatsApp» ⵏⵖ «ⵃⵊⵣ ⴷⵖⵉ».',
              zh: '🔒 出于隐私保护，我们不公开个人号码。请使用下方“WhatsApp”或“立即预约”按钮联系门店或预约。',
              pt: '🔒 Por privacidade, não partilhamos números pessoais. Use «WhatsApp» ou «Reservar agora» abaixo.',
              de: '🔒 Aus Datenschutzgründen teilen wir keine privaten Nummern. Nutzen Sie unten „WhatsApp“ oder „Jetzt buchen“.',
              hi: '🔒 गोपनीयता के लिए व्यक्तिगत नंबर साझा नहीं किए जाते। संपर्क या बुकिंग के लिए नीचे "WhatsApp" या "अभी बुक करें" दबाएं।',
            }),
          ]
        : [
            '🔒 احتراماً للخصوصية ما كنشاركش الأرقام الشخصية. باش تواصل مع الصالون أو تشد نوبتك دغيا، استعمل زر «WhatsApp» أو «احجز موعد الآن» بالأسفل.',
            '🔒 الأرقام الخاصة محمية بالخصوصية، وتقدر تواصل مباشرة مع استقبال الصالون عبر زر «WhatsApp» أو تحجز نوبتك من زر «احجز موعد الآن» التحت.',
          ];
    sections.push(pickVariedTemplate(contactVariants, `${rawMessage}-cnt`, recentAssistantTexts));
  }

  const shouldShowBarberAvailability =
    Boolean(contextBarber) &&
    (asksTurnOrSlots ||
      (Boolean(directBarber) && !asksNumberOrContact && !asksPrices && !asksLocation && !asksHours));

  if (shouldShowBarberAvailability && contextBarber) {
    sections.push(
      buildBarberSpecificAvailabilityReply(
        contextBarber,
        dayScope,
        ctx,
        lang,
        rawMessage,
        recentAssistantTexts,
        specificHour,
        isMultiDay
      )
    );
  }

  if (asksBestTime) {
    sections.push(buildBestVisitTimeReply(ctx, lang));
  }

  if (asksLocation) {
    const locVariants =
      lang === 'fr'
        ? [
            `📍 Adresse : ${ctx.shop.address}\n🗺️ Ouvrez l’itinéraire directement via le bouton « Itinéraire Maps » ci-dessous.`,
            `🗺️ Salon Boumlik — Taroudant :\n📍 ${ctx.shop.address}\n👉 Cliquez sur « Itinéraire Maps » en bas pour ouvrir Google Maps.`,
          ]
        : lang === 'en'
        ? [
            `📍 Address: ${ctx.shop.address}\n🗺️ Tap "Google Maps Directions" below for turn-by-turn navigation.`,
          ]
        : lang !== 'ar'
        ? [
            pickLang(lang, {
              es: `📍 Dirección: ${ctx.shop.address}\n🗺️ Usa el botón de Maps abajo para abrir la ruta.`,
              amz: `📍 ⴰⴷⵖⴰⵔ: ${ctx.shop.address}\n🗺️ ⴰⴷⵔ ⵖⴼ «Maps» ⴷⴷⴰⵡ-ⴰⵙ.`,
              zh: `📍 地址：${ctx.shop.address}\n🗺️ 点击下方“地图导航”按钮即可打开 Google 地图路线。`,
              pt: `📍 Morada: ${ctx.shop.address}\n🗺️ Toque no botão do Maps abaixo para abrir a rota.`,
              de: `📍 Adresse: ${ctx.shop.address}\n🗺️ Tippen Sie unten auf „Google Maps Route“ für die Navigation.`,
              hi: `📍 पता: ${ctx.shop.address}\n🗺️ रास्ता देखने के लिए नीचे "Google Maps दिशा-निर्देश" दबाएं।`,
            }),
          ]
        : [
            `📍 عنوان الصالون:\n${ctx.shop.address}\n\n🗺️ ضغط على «الاتجاهات على الخريطة» التحت باش تفتح المسار نيشان فـ Google Maps.`,
            `🗺️ موقع صالون بومليك بتارودانت:\n📍 ${ctx.shop.address}\n👉 افتح الخريطة من الزر التحت وتوصل بالسلامة.`,
          ];
    sections.push(pickVariedTemplate(locVariants, `${rawMessage}-loc`, recentAssistantTexts));
  }

  if (asksHours && !contextBarber) {
    const liveStatus = checkSalonOpenStatusNow(ctx.todayDate, ctx.currentTimeMorocco, lang, ctx.availability || []);
    const mondayRows = (ctx.availability || []).filter((r) => isMondayDateStr(r.date));
    const isMondayOpenBySchedule = mondayRows.some((r) => r.status !== 'closed_day');

    const isMondayExplicitlyClosedBySchedule =
      mondayRows.length > 0 && mondayRows.every((r) => r.status === 'closed_day');

    if (dayScope.kind === 'weekday' && dayScope.weekday === 1) {
      if (isMondayExplicitlyClosedBySchedule) {
        sections.push(
          pickLang(lang, {
            fr: `📅 Le lundi est fermé sur le planning actuel. ${ctx.shop.hoursSummary}`,
            en: `📅 Monday is currently closed on the schedule. ${ctx.shop.hoursSummary}`,
            es: `📅 Los lunes están cerrados en el horario actual. ${ctx.shop.hoursSummary}`,
            amz: `📅 ⴰⵢⵏⴰⵙ ⵉⵇⵇⵏ ⴷⵉ ⵜⴼⵍⵡⵉⵜ. ${ctx.shop.hoursSummary}`,
            zh: `📅 当前排班周一休息。${ctx.shop.hoursSummary}`,
            pt: `📅 Segunda-feira está fechado no horário atual. ${ctx.shop.hoursSummary}`,
            de: `📅 Montag ist aktuell geschlossen. ${ctx.shop.hoursSummary}`,
            hi: `📅 वर्तमान शेड्यूल में सोमवार बंद है। ${ctx.shop.hoursSummary}`,
            ar: `📅 يوم الإثنين مسدود فالتوقيت الحالي. ${ctx.shop.hoursSummary}`,
          })
        );
      } else if (isMondayOpenBySchedule) {
        sections.push(buildAvailabilitySummary(dayScope, ctx, lang, specificHour, false));
      } else {
        const timetable = pickLang(lang, {
          fr: `🕒 Horaires : ${ctx.shop.hoursSummary}`,
          en: `🕒 Hours: ${ctx.shop.hoursSummary}`,
          es: `🕒 Horarios: ${ctx.shop.hoursSummary}`,
          amz: `🕒 ⵉⵎⵉⵔⵏ: ${ctx.shop.hoursSummary}`,
          zh: `🕒 营业时间：${ctx.shop.hoursSummary}`,
          pt: `🕒 Horário: ${ctx.shop.hoursSummary}`,
          de: `🕒 Öffnungszeiten: ${ctx.shop.hoursSummary}`,
          hi: `🕒 समय: ${ctx.shop.hoursSummary}`,
          ar: `🕒 التوقيت: ${ctx.shop.hoursSummary}`,
        });
        sections.push(timetable);
      }
    } else {
      const timetable = pickLang(lang, {
        fr: `🕒 Horaires : ${ctx.shop.hoursSummary}`,
        en: `🕒 Hours: ${ctx.shop.hoursSummary}`,
        es: `🕒 Horarios: ${ctx.shop.hoursSummary}`,
        amz: `🕒 ⵉⵎⵉⵔⵏ: ${ctx.shop.hoursSummary}`,
        zh: `🕒 营业时间：${ctx.shop.hoursSummary}`,
        pt: `🕒 Horário: ${ctx.shop.hoursSummary}`,
        de: `🕒 Öffnungszeiten: ${ctx.shop.hoursSummary}`,
        hi: `🕒 समय: ${ctx.shop.hoursSummary}`,
        ar: `🕒 التوقيت: ${ctx.shop.hoursSummary}`,
      });
      sections.push([liveStatus, timetable].filter(Boolean).join('\n\n'));
    }
  }

  if (asksTurnOrSlots && !contextBarber) {
    if (specificHour) {
      sections.push(buildSameSlotMultiBarberReply(specificHour, dayScope, ctx, lang));
    } else {
      const availBlock = buildAvailabilitySummary(dayScope, ctx, lang, specificHour, isMultiDay);
      const liveShopStatus =
        isCrowdQuery && (dayScope.kind === 'today' || dayScope.kind === 'upcoming')
          ? checkSalonOpenStatusNow(ctx.todayDate, ctx.currentTimeMorocco, lang, ctx.availability || [])
          : '';
      const heading = isCrowdQuery
        ? pickLang(lang, {
            fr: '💈 État actuel au salon (barbiers libres vs occupés) :',
            en: '💈 Current shop status (free vs. busy barbers):',
            es: '💈 Estado actual en la barbería (libres vs ocupados):',
            amz: '💈 ⴰⴷⴷⴰⴷ ⵏ ⵉⵎⴽⵔⴰⴹⵏ ⴷⵉ ⵙⴰⵍⵓⵏ:',
            zh: '💈 门店实时状态（空闲与忙碌理发师）：',
            pt: '💈 Estado atual no salão (livres vs. ocupados):',
            de: '💈 Aktueller Salon-Status (freie vs. belegte Barber):',
            hi: '💈 सैलून की वर्तमान स्थिति (खाली बनाम व्यस्त नाई):',
            ar: '💈 وضعية الحلاقين فالمحل (شكون خاوي مقابل شكون عامر/مشغول):',
          })
        : pickLang(lang, {
            fr: '🕒 Disponibilités (Libres vs Réservés) :',
            en: '🕒 Live Slots (Open vs. Booked):',
            es: '🕒 Turnos (Libres vs Ocupados):',
            amz: '🕒 ⵉⵣⵎⴰⵣ (ⵢⴰⵔⴰⵏ vs ⵉⵜⵜⵡⴰⵃⵊⵣⵏ):',
            zh: '🕒 实时时段（可约与已约）：',
            pt: '🕒 Horários (Livres vs. Ocupados):',
            de: '🕒 Live-Termine (Frei vs. Gebucht):',
            hi: '🕒 लाइव स्लॉट (खाली बनाम बुक):',
            ar: '🕒 الأوقات الخاوية مقابل المحجوزة:',
          });
      sections.push([liveShopStatus, `${heading}\n${availBlock}`].filter(Boolean).join('\n\n'));
    }
  }

  if (asksTeam && !contextBarber && ctx.barbers.length > 0) {
    const teamLines = ctx.barbers.map((b) => `• ${b.name} — ${b.specialty}`).join('\n');
    sections.push(
      pickLang(lang, {
        fr: `💈 L’équipe Salon Boumlik :\n${teamLines}`,
        en: `💈 Salon Boumlik Barber Team:\n${teamLines}`,
        es: `💈 Equipo Salon Boumlik:\n${teamLines}`,
        amz: `💈 ⵜⴰⵔⴱⴰܥⵜ ⵏ ⵙⴰⵍⵓⵏ ⴱⵓⵎⵍⵉⴽ:\n${teamLines}`,
        zh: `💈 Salon Boumlik 理发师团队：\n${teamLines}`,
        pt: `💈 Equipa Salon Boumlik:\n${teamLines}`,
        de: `💈 Das Salon-Boumlik-Team:\n${teamLines}`,
        hi: `💈 Salon Boumlik नाई टीम:\n${teamLines}`,
        ar: `💈 فريق الحلاقين في صالون بومليك:\n${teamLines}`,
      })
    );
  }

  if (asksPrices && ctx.services.length > 0) {
    const currencyBadge = getCurrencyBadgeLabel(lang);
    const currencyName = getCurrencyName(lang);
    if (specificServiceCheck.matched) {
      const specificSrv = specificServiceCheck.matched;
      const srvDur = formatDurationMinutes(lang, specificSrv.durationMinutes, {
        approx: true,
        compact: true,
      });
      const relatedBundles = ctx.bundles.filter((b) =>
        normalizeAssistantText(b.label).includes(
          normalizeAssistantText(specificSrv.name.split(' ')[0])
        )
      );
      const bundleNote =
        relatedBundles.length > 0
          ? relatedBundles.map((b) => `• ${b.label}: ${b.priceMAD} MAD`).join('\n')
          : '';
      sections.push(
        pickLang(lang, {
          fr: `💈 ${specificSrv.name} : ${specificSrv.priceMAD} MAD (${currencyName} • ${srvDur})\n${specificSrv.description}${bundleNote ? `\n\n🎁 Pack avantageux :\n${bundleNote}` : ''}`,
          en: `💈 ${specificSrv.name}: ${specificSrv.priceMAD} MAD (${currencyName} • ${srvDur})\n${specificSrv.description}${bundleNote ? `\n\n🎁 Bundle option:\n${bundleNote}` : ''}`,
          es: `💈 ${specificSrv.name}: ${specificSrv.priceMAD} MAD (${currencyName} • ${srvDur})\n${specificSrv.description}${bundleNote ? `\n\n🎁 Pack recomendado:\n${bundleNote}` : ''}`,
          amz: `💈 ${specificSrv.name}: ${specificSrv.priceMAD} MAD (${currencyName} • ${srvDur})\n${specificSrv.description}${bundleNote ? `\n\n🎁 ⴰⵙⵏⴼⵍ ⵉⵖⵓⴷⴰⵏ:\n${bundleNote}` : ''}`,
          zh: `💈 ${specificSrv.name}：${specificSrv.priceMAD} MAD (${currencyName} • ${srvDur})\n${specificSrv.description}${bundleNote ? `\n\n🎁 优惠套餐：\n${bundleNote}` : ''}`,
          pt: `💈 ${specificSrv.name}: ${specificSrv.priceMAD} MAD (${currencyName} • ${srvDur})\n${specificSrv.description}${bundleNote ? `\n\n🎁 Pacote:\n${bundleNote}` : ''}`,
          de: `💈 ${specificSrv.name}: ${specificSrv.priceMAD} MAD (${currencyName} • ${srvDur})\n${specificSrv.description}${bundleNote ? `\n\n🎁 Paket-Option:\n${bundleNote}` : ''}`,
          hi: `💈 ${specificSrv.name}: ${specificSrv.priceMAD} MAD (${currencyName} • ${srvDur})\n${specificSrv.description}${bundleNote ? `\n\n🎁 बंडल विकल्प:\n${bundleNote}` : ''}`,
          ar: `💈 ${specificSrv.name}: ${specificSrv.priceMAD} ${currencyName} (${srvDur})\n${specificSrv.description}${bundleNote ? `\n\n🎁 باقة اقتصادية مناسبة:\n${bundleNote}` : ''}`,
        })
      );
    } else if (specificServiceCheck.askedUnlistedColoring) {
      const srvList = ctx.services
        .slice(0, 6)
        .map((s) => `• ${s.name}: ${s.priceMAD} MAD`)
        .join('\n');
      sections.push(
        pickLang(lang, {
          fr: `ℹ️ La coloration n’est pas listée actuellement dans le menu en ligne. Voici nos prestations disponibles (${currencyBadge}) :\n${srvList}`,
          en: `ℹ️ Hair coloring is not currently listed in the online menu. Available services (${currencyBadge}):\n${srvList}`,
          es: `ℹ️ La coloración no aparece actualmente en el menú en línea. Servicios disponibles (${currencyBadge}):\n${srvList}`,
          amz: `ℹ️ ⵜⵉⵖⵎⵉ ⵏ ⵓⵣⵣⴰⵔ ⵓⵔ ⵜⵍⵍⵉ ⴷⵉ ⵜⴼⵍⵡⵉⵜ. ⵜⵉⵏⴰⴼⵓⵜⵉⵏ ⵢⴰⴹⵏ (${currencyBadge}):\n${srvList}`,
          zh: `ℹ️ 在线价目表暂未列出染发服务（可通过 WhatsApp 咨询）。目前可约项目（${currencyBadge}）：\n${srvList}`,
          pt: `ℹ️ A coloração não consta no menu online atual. Serviços disponíveis (${currencyBadge}):\n${srvList}`,
          de: `ℹ️ Haarfärbung ist online derzeit nicht gelistet. Verfügbare Leistungen (${currencyBadge}):\n${srvList}`,
          hi: `ℹ️ हेयर कलरिंग वर्तमान में ऑनलाइन मेनू में सूचीबद्ध नहीं है। उपलब्ध सेवाएं (${currencyBadge}):\n${srvList}`,
          ar: `ℹ️ خدمة الصباغة ما كايناش حالياً ضمن القائمة المعلنة في الموقع (تقدر تأكد مباشرة عبر زر «WhatsApp» التحت). ها هي الخدمات والأثمنة المتوفرة دابا (${currencyBadge}):\n${srvList}`,
        })
      );
    } else {
      const srvList = ctx.services
        .map(
          (s) =>
            `• ${s.name}: ${s.priceMAD} MAD (${formatDurationMinutes(lang, s.durationMinutes, { approx: true, compact: true })})`
        )
        .join('\n');
      const bundleList =
        ctx.bundles.length > 0
          ? ctx.bundles.map((b) => `• ${b.label}: ${b.priceMAD} MAD`).join('\n')
          : '';

      sections.push(
        pickLang(lang, {
          fr: `💈 Prestations & Tarifs (${currencyBadge}) :\n${srvList}${bundleList ? `\n\n🎁 Packs :\n${bundleList}` : ''}`,
          en: `💈 Services & Pricing (${currencyBadge}):\n${srvList}${bundleList ? `\n\n🎁 Bundles:\n${bundleList}` : ''}`,
          es: `💈 Servicios y Precios (${currencyBadge}):\n${srvList}${bundleList ? `\n\n🎁 Packs:\n${bundleList}` : ''}`,
          amz: `💈 ⵜⵉⵏⴰⴼⵓⵜⵉⵏ ⴷ ⵉⵜⵉⴳⵏ (${currencyBadge}):\n${srvList}${bundleList ? `\n\n🎁 ⵉⵙⵏⴼⵍⵏ:\n${bundleList}` : ''}`,
          zh: `💈 服务与价格表（${currencyBadge}）：\n${srvList}${bundleList ? `\n\n🎁 套餐优惠：\n${bundleList}` : ''}`,
          pt: `💈 Serviços e Preços (${currencyBadge}):\n${srvList}${bundleList ? `\n\n🎁 Pacotes:\n${bundleList}` : ''}`,
          de: `💈 Leistungen & Preise (${currencyBadge}):\n${srvList}${bundleList ? `\n\n🎁 Pakete:\n${bundleList}` : ''}`,
          hi: `💈 सेवाएं और कीमतें (${currencyBadge}):\n${srvList}${bundleList ? `\n\n🎁 बंडल:\n${bundleList}` : ''}`,
          ar: `💈 قائمة الخدمات والأثمنة في صالون بومليك (${currencyBadge}):\n${srvList}${bundleList ? `\n\n🎁 الباقات المتوفرة:\n${bundleList}` : ''}`,
        })
      );
    }
  }

  if (asksHaircut && !asksNumberOrContact && !specificServiceCheck.matched && !specificServiceCheck.askedUnlistedColoring) {
    sections.push(buildHaircutAdvice(rawMessage, norm, aNorm, ctx, lang, recentAssistantTexts));
  }

  if (asksBookingFlow && !shouldShowBarberAvailability) {
    sections.push(
      pickLang(lang, {
        fr: '✅ Pour réserver en ligne : appuyez sur « Réserver maintenant », choisissez votre barbier, vos prestations, la date et l’heure libre. Vous recevrez un numéro de ticket pour suivre votre tour en direct.',
        en: '✅ To book online: tap "Book Now", select your barber, desired services, date, and an open time slot. You will get a ticket number to track your booking live.',
        es: '✅ Para reservar en línea: pulsa "Reservar ahora", elige tu barbero, servicios, fecha y hora disponible. Recibirás un número de ticket para seguir tu turno.',
        amz: '✅ ⵉ ⵓⵃⵊⴰⵣ: ⴰⴷⵔ ⵖⴼ «ⵃⵊⵣ ⴷⵖⵉ», ⵙⵜⵢ ⴰⵎⴽⵔⴰⴹ, ⵜⵉⵏⴰⴼⵓⵜⵉⵏ ⴷ ⵓⵣⵎⵣ ⵢⴰⵔⴰⵏ.',
        zh: '✅ 在线预约流程：点击“立即预约”，选择理发师、服务项目、日期与空闲时段，提交后将获得票号用于实时查询。',
        pt: '✅ Para reservar online: toque em "Reservar agora", escolha barbeiro, serviços, data e hora livre.',
        de: '✅ Online buchen: Tippen Sie auf „Jetzt buchen“, wählen Sie Barber, Service, Datum und freie Uhrzeit.',
        hi: '✅ ऑनलाइन बुक करने के लिए: "अभी बुक करें" दबाएं, नाई, सेवाएं, तारीख और खाली समय चुनें। आपको लाइव ट्रैक करने के लिए टिकट नंबर मिलेगा।',
        ar: '✅ طريقة الحجز عبر الموقع: اضغط على «احجز موعد الآن»، اختر الحلاق، الخدمات، اليوم والساعة الخاوية لي تناسبك، ثم أكد الحجز. غيوصلك رقم تذكرة لتتبع نوبتك مباشرة من زر «تتبع موعدي».',
      })
    );
  }

  if (asksWifiOrLoyalty) {
    sections.push(
      pickLang(lang, {
        fr: `✨ Infos pratiques :\n• Wi-Fi clients au salon : @SalonBoumlik (mot de passe : @SalonBoumlik)\n• Instagram : ${ctx.shop.instagram}\n• Fidélité : après 5 réservations terminées avec votre numéro, un avantage fidélité (-50% ou service offert) est appliqué.`,
        en: `✨ Helpful shop info:\n• Client Wi-Fi inside the salon: @SalonBoumlik (password: @SalonBoumlik)\n• Instagram: ${ctx.shop.instagram}\n• Loyalty: every 5 completed bookings with your phone earns a loyalty reward.`,
        es: `✨ Información útil:\n• Wi-Fi clientes: @SalonBoumlik (clave: @SalonBoumlik)\n• Instagram: ${ctx.shop.instagram}\n• Fidelidad: cada 5 citas completadas obtienes una recompensa.`,
        amz: `✨ ⵉⵏⵖⵎⵉⵙⵏ:\n• Wi-Fi: @SalonBoumlik (ⴰⵡⴰⵍ ⵏ ⵓⵣⵔⴰⵢ: @SalonBoumlik)\n• Instagram: ${ctx.shop.instagram}`,
        zh: `✨ 实用门店信息：\n• 店内免费 Wi-Fi：@SalonBoumlik（密码：@SalonBoumlik）\n• Instagram：${ctx.shop.instagram}\n• 会员积分：使用同一手机号累计完成 5 次预约可享忠诚礼遇。`,
        pt: `✨ Informações úteis:\n• Wi-Fi clientes: @SalonBoumlik (palavra-passe: @SalonBoumlik)\n• Instagram: ${ctx.shop.instagram}\n• Fidelidade: a cada 5 marcações concluídas ganha recompensa.`,
        de: `✨ Nützliche Infos:\n• Gäste-WLAN: @SalonBoumlik (Passwort: @SalonBoumlik)\n• Instagram: ${ctx.shop.instagram}\n• Treueprogramm: Alle 5 abgeschlossenen Termine gibt es eine Prämie.`,
        hi: `✨ उपयोगी जानकारी:\n• सैलून में ग्राहक Wi-Fi: @SalonBoumlik (पासवर्ड: @SalonBoumlik)\n• Instagram: ${ctx.shop.instagram}\n• लॉयल्टी: आपके नंबर से 5 पूर्ण बुकिंग पर लॉयल्टी इनाम मिलता है।`,
        ar: `✨ معلومات مفيدة للزبناء:\n• شبكة الواي فاي داخل الصالون: @SalonBoumlik (كلمة السر: @SalonBoumlik)\n• إنستغرام: ${ctx.shop.instagram}\n• برنامج الولاء: كل 5 حجوزات مكتملة برقم الهاتف كتمنحك هدية أو خصم 50% وفق إعدادات الصالون.`,
      })
    );
  }

  if (sections.length > 0) {
    const greetingPrefix = isGreeting
      ? pickVariedTemplate(getGreetingPrefixes(lang), rawMessage, recentAssistantTexts)
      : '';
    const preBookingSummary: PreBookingSummary | undefined =
      shouldShowBarberAvailability && contextBarber
        ? (() => {
            const nextInfo = getNextOpenInfoForBarber(contextBarber, ctx);
            return {
              barberName: contextBarber.name,
              preferredDayLabel: nextInfo.dayLabel || undefined,
              nextOpenSlot: nextInfo.nextOpenSlot,
              arrivalReminder: buildArrivalReminder(lang),
            };
          })()
        : undefined;
    return {
      reply: `${greetingPrefix}${sections.join('\n\n')}`.trim(),
      ...(preBookingSummary ? { preBookingSummary } : {}),
    };
  }

  if (asksThanks) {
    return {
      reply: pickVariedTemplate(getThanksReplies(lang), rawMessage, recentAssistantTexts),
    };
  }

  if (isGreeting) {
    const barbersLine =
      ctx.barbers.length > 0 ? ctx.barbers.map((b) => b.name).join(' • ') : 'Salon Boumlik';
    return {
      reply: pickVariedTemplate(
        getPureGreetingReplies(lang, barbersLine),
        rawMessage,
        recentAssistantTexts
      ),
    };
  }

  if (convMeta === 'question_intent') {
    return {
      reply: pickVariedTemplate(
        getConversationalQuestionReadyReplies(lang),
        rawMessage,
        recentAssistantTexts
      ),
    };
  }

  if (convMeta === 'understanding_check') {
    const histBarber = findBarberFromHistory(history, ctx.barbers)?.name || null;
    return {
      reply: pickVariedTemplate(
        getConversationalUnderstandingReplies(lang, histBarber),
        rawMessage,
        recentAssistantTexts
      ),
    };
  }

  return {
    reply: pickVariedTemplate(
      getFallbackClarificationReplies(lang),
      rawMessage,
      recentAssistantTexts
    ),
  };
}

function getOrderedBarberChoiceChips(
  barbers: AssistantPublicBarber[],
  _lang: Language
): FollowUpChipAction[] {
  const preferredOrder = [
    ['حسن', 'hassan', 'hasan', 'ⵃⴰⵙⴰⵏ'],
    ['انور', 'anouar', 'anwar', 'ⴰⵏⵡⴰⵔ'],
    ['لحسن', 'lahcen', 'lahsen', 'ⵍⴰⵃⵙⵏ'],
    ['حمزة', 'حمزه', 'hamza', 'hmza', 'ⵃⴰⵎⵣⴰ'],
    ['منير', 'mounir', 'munir', 'ⵎⵓⵏⵉⵔ'],
  ];
  const ordered = [...barbers].sort((a, b) => {
    const aNorm = normalizeAssistantText(a.name);
    const bNorm = normalizeAssistantText(b.name);
    const aIdx = preferredOrder.findIndex((hints) => hints.some((hint) => aNorm.includes(hint)));
    const bIdx = preferredOrder.findIndex((hints) => hints.some((hint) => bNorm.includes(hint)));
    const rankA = aIdx === -1 ? 99 : aIdx;
    const rankB = bIdx === -1 ? 99 : bIdx;
    return rankA - rankB;
  });

  return ordered.slice(0, 4).map((b) => {
    const shortName = b.name.split(' ')[0] || b.name;
    return {
      type: 'ask',
      label: shortName,
      prompt: shortName,
    };
  });
}

function getGuidedServiceChoiceChips(lang: Language): FollowUpChipAction[] {
  if (lang === 'fr') {
    return [
      { type: 'ask', label: 'Coupe', prompt: 'Coupe' },
      { type: 'ask', label: 'Traçage barbe', prompt: 'Traçage barbe' },
      { type: 'ask', label: 'Coupe + Barbe', prompt: 'Coupe + Barbe' },
      { type: 'ask', label: 'Soin Protéine', prompt: 'Soin Protéine' },
    ];
  }
  if (lang === 'en') {
    return [
      { type: 'ask', label: 'Haircut', prompt: 'Haircut' },
      { type: 'ask', label: 'Beard Trim', prompt: 'Beard Trim' },
      { type: 'ask', label: 'Haircut + Beard', prompt: 'Haircut + Beard' },
      { type: 'ask', label: 'Protein Care', prompt: 'Protein Care' },
    ];
  }
  if (lang === 'es') {
    return [
      { type: 'ask', label: 'Corte', prompt: 'Corte' },
      { type: 'ask', label: 'Barba', prompt: 'Barba' },
      { type: 'ask', label: 'Corte + Barba', prompt: 'Corte + Barba' },
      { type: 'ask', label: 'Proteína', prompt: 'Proteína' },
    ];
  }
  if (lang === 'zh') {
    return [
      { type: 'ask', label: '剪发', prompt: '剪发' },
      { type: 'ask', label: '修须', prompt: '修须' },
      { type: 'ask', label: '剪发 + 修须', prompt: '剪发 + 修须' },
      { type: 'ask', label: '蛋白护理', prompt: '蛋白护理' },
    ];
  }
  if (lang === 'pt') {
    return [
      { type: 'ask', label: 'Corte', prompt: 'Corte' },
      { type: 'ask', label: 'Barba', prompt: 'Barba' },
      { type: 'ask', label: 'Corte + Barba', prompt: 'Corte + Barba' },
      { type: 'ask', label: 'Proteína', prompt: 'Proteína' },
    ];
  }
  if (lang === 'de') {
    return [
      { type: 'ask', label: 'Haarschnitt', prompt: 'Haarschnitt' },
      { type: 'ask', label: 'Bart', prompt: 'Bart' },
      { type: 'ask', label: 'Haarschnitt + Bart', prompt: 'Haarschnitt + Bart' },
      { type: 'ask', label: 'Proteinpflege', prompt: 'Proteinpflege' },
    ];
  }
  if (lang === 'hi') {
    return [
      { type: 'ask', label: 'हेयरकट', prompt: 'हेयरकट' },
      { type: 'ask', label: 'दाढ़ी', prompt: 'दाढ़ी' },
      { type: 'ask', label: 'हेयरकट + दाढ़ी', prompt: 'हेयरकट + दाढ़ी' },
      { type: 'ask', label: 'प्रोटीन केयर', prompt: 'प्रोटीन केयर' },
    ];
  }
  if (lang === 'amz') {
    return [
      { type: 'ask', label: 'ⵜⴰⴽⵔⴹⴰ', prompt: 'ⵜⴰⴽⵔⴹⴰ' },
      { type: 'ask', label: 'ⵜⴰⵎⴰⵔⵜ', prompt: 'ⵜⴰⵎⴰⵔⵜ' },
      { type: 'ask', label: 'ⵜⴰⴽⵔⴹⴰ + ⵜⴰⵎⴰⵔⵜ', prompt: 'ⵜⴰⴽⵔⴹⴰ + ⵜⴰⵎⴰⵔⵜ' },
      { type: 'ask', label: 'ⴰⴱⵔⵓⵜⵉⵏ', prompt: 'ⴰⴱⵔⵓⵜⵉⵏ' },
    ];
  }
  return [
    { type: 'ask', label: 'حسانة', prompt: 'حسانة' },
    { type: 'ask', label: 'طراساج', prompt: 'طراساج' },
    { type: 'ask', label: 'بجوج', prompt: 'بجوج' },
    { type: 'ask', label: 'بروتين للشعر', prompt: 'بروتين للشعر' },
  ];
}

function getClarificationTopicChips(lang: Language): FollowUpChipAction[] {
  if (lang === 'fr') {
    return [
      { type: 'open_booking', label: 'Réserver un rendez-vous' },
      { type: 'ask', label: 'Horaires d’ouverture', prompt: 'Quels sont vos horaires d’ouverture ?' },
      { type: 'ask', label: 'Adresse du salon', prompt: 'Où se trouve le salon à Taroudant ?' },
      { type: 'ask', label: 'Services & tarifs', prompt: 'Quels sont vos services et tarifs ?' },
      { type: 'ask', label: 'Je veux une coupe ✂️', prompt: 'Je veux une coupe' },
    ];
  }
  if (lang === 'en') {
    return [
      { type: 'open_booking', label: 'Book Appointment' },
      { type: 'ask', label: 'Opening Hours', prompt: 'What are your opening hours?' },
      { type: 'ask', label: 'Salon Location', prompt: 'Where is Salon Boumlik located?' },
      { type: 'ask', label: 'Services & Prices', prompt: 'What are your services and prices?' },
      { type: 'ask', label: 'I want a haircut ✂️', prompt: 'I want a haircut' },
    ];
  }
  if (lang === 'es') {
    return [
      { type: 'open_booking', label: 'Reservar cita' },
      { type: 'ask', label: 'Horarios', prompt: '¿Cuál es el horario de apertura?' },
      { type: 'ask', label: 'Ubicación del salón', prompt: '¿Dónde está ubicado el salón?' },
      { type: 'ask', label: 'Servicios y precios', prompt: '¿Cuáles son los servicios y precios?' },
    ];
  }
  if (lang === 'zh') {
    return [
      { type: 'open_booking', label: '立即预约' },
      { type: 'ask', label: '营业时间', prompt: '营业时间是什么？' },
      { type: 'ask', label: '门店地址', prompt: '门店地址在哪里？' },
      { type: 'ask', label: '服务与价格', prompt: '服务和价格是多少？' },
      { type: 'ask', label: '我想理发 ✂️', prompt: '我想理发' },
    ];
  }
  if (lang === 'pt') {
    return [
      { type: 'open_booking', label: 'Reservar marcação' },
      { type: 'ask', label: 'Horários', prompt: 'Qual é o horário de funcionamento?' },
      { type: 'ask', label: 'Localização', prompt: 'Onde fica o salão?' },
      { type: 'ask', label: 'Serviços e preços', prompt: 'Quais são os serviços e preços?' },
      { type: 'ask', label: 'Quero cortar ✂️', prompt: 'Quero cortar' },
    ];
  }
  if (lang === 'de') {
    return [
      { type: 'open_booking', label: 'Termin buchen' },
      { type: 'ask', label: 'Öffnungszeiten', prompt: 'Was sind Ihre Öffnungszeiten?' },
      { type: 'ask', label: 'Standort', prompt: 'Wo ist die Adresse vom Salon?' },
      { type: 'ask', label: 'Leistungen & Preise', prompt: 'Was sind Ihre Leistungen und Preise?' },
      { type: 'ask', label: 'Ich möchte einen Haarschnitt ✂️', prompt: 'Ich möchte einen Haarschnitt' },
    ];
  }
  if (lang === 'hi') {
    return [
      { type: 'open_booking', label: 'अपॉइंटमेंट बुक करें' },
      { type: 'ask', label: 'खुलने का समय', prompt: 'खुलने का समय क्या है?' },
      { type: 'ask', label: 'सैलून का पता', prompt: 'सैलून का पता कहाँ है?' },
      { type: 'ask', label: 'सेवाएं और कीमतें', prompt: 'सेवाएं और कीमतें क्या हैं?' },
      { type: 'ask', label: 'मुझे हेयरकट चाहिए ✂️', prompt: 'मुझे हेयरकट चाहिए' },
    ];
  }
  if (lang === 'amz') {
    return [
      { type: 'open_booking', label: 'ⵃⵊⵣ ⵜⴰⵎⵓⴷⵉⵜ' },
      { type: 'ask', label: 'ⵉⵎⵉⵔⵏ ⵏ ⵜⵡⵓⵔⵉ', prompt: 'شنو أوقات العمل؟' },
      { type: 'ask', label: 'ⴰⴷⵖⴰⵔ ⵏ ⵙⴰⵍⵓⵏ', prompt: 'فين جا الصالون وشنو العنوان؟' },
      { type: 'ask', label: 'ⵜⵉⵏⴰⴼⵓⵜⵉⵏ ⴷ ⵉⵜⵉⴳⵏ', prompt: 'شنو الخدمات والأثمنة المتوفرة؟' },
      { type: 'ask', label: 'ⵔⵉⵖ ⴰⴷ ⴽⵔⴹⵖ ✂️', prompt: 'بغيت نحسن' },
    ];
  }
  return [
    { type: 'open_booking', label: 'حجز موعد' },
    { type: 'ask', label: 'ساعات العمل', prompt: 'شنو أوقات العمل؟' },
    { type: 'ask', label: 'موقع الصالون', prompt: 'فين جا الصالون وشنو العنوان؟' },
    { type: 'ask', label: 'الخدمات والأثمنة', prompt: 'شنو الخدمات والأثمنة المتوفرة؟' },
    { type: 'ask', label: 'بغيت نحسن ✂️', prompt: 'بغيت نحسن' },
  ];
}

function classifyPromptTopics(text: string): string[] {
  const n = normalizeAssistantText(text);
  const a = normalizeArabiziText(text);
  const topics: string[] = [];
  if (includesAny(n, DARIJA_HOURS_TERMS, a)) topics.push('hours');
  if (includesAny(n, DARIJA_LOCATION_TERMS, a)) topics.push('location');
  if (includesAny(n, DARIJA_PRICE_TERMS, a)) topics.push('prices');
  if (includesAny(n, DARIJA_QUIET_TIME_TERMS, a)) topics.push('quiet_time');
  if (includesAny(n, DARIJA_TICKET_TRACKING_TERMS, a)) topics.push('ticket_tracking');
  if (
    includesAny(n, DARIJA_SLOTS_AVAILABILITY_TERMS, a) ||
    includesAny(n, DARIJA_TODAY_TERMS, a)
  ) {
    topics.push('slots');
  }
  if (
    n === 'بغيت نحسن' ||
    n === 'je veux une coupe' ||
    n === 'i want a haircut' ||
    n === 'quiero un corte' ||
    n === '我想理发' ||
    n === 'quero cortar' ||
    n === 'ich mochte einen haarschnitt' ||
    n === 'मुझे हेयरकट चाहिए' ||
    n === 'ⵔⵉⵖ ⴰⴷ ⴽⵔⴹⵖ'
  ) {
    topics.push('haircut_flow');
  }
  return topics;
}

function filterNonRepeatingChips(
  candidates: FollowUpChipAction[],
  lastUserMessage: string,
  history: AssistantHistoryEntry[],
  fallbackPool: FollowUpChipAction[],
  maxCount = 3
): FollowUpChipAction[] {
  const recentUserTexts = [
    ...history.filter((h) => h.role === 'user').slice(-4).map((h) => h.text),
    lastUserMessage,
  ];
  const recentNorms = recentUserTexts.map((t) => normalizeAssistantText(t)).filter(Boolean);
  const answeredTopics = new Set<string>();
  recentUserTexts.forEach((t) => {
    classifyPromptTopics(t).forEach((topic) => answeredTopics.add(topic));
  });

  const isPromptRepeated = (prompt: string) => {
    const pNorm = normalizeAssistantText(prompt);
    if (!pNorm) return false;
    if (
      recentNorms.some(
        (uNorm) =>
          uNorm === pNorm ||
          (uNorm.length >= 6 && pNorm.includes(uNorm)) ||
          (pNorm.length >= 6 && uNorm.includes(pNorm))
      )
    ) {
      return true;
    }
    const chipTopics = classifyPromptTopics(prompt);
    return chipTopics.length > 0 && chipTopics.every((t) => answeredTopics.has(t));
  };

  const result: FollowUpChipAction[] = [];
  const seenKey = new Set<string>();

  const pushIfFresh = (chip: FollowUpChipAction) => {
    const key = chip.type === 'ask' ? `ask:${normalizeAssistantText(chip.prompt)}` : `${chip.type}:${chip.label}`;
    if (seenKey.has(key)) return;
    if (chip.type === 'ask' && isPromptRepeated(chip.prompt)) return;
    seenKey.add(key);
    result.push(chip);
  };

  candidates.forEach((c) => {
    if (result.length < maxCount) pushIfFresh(c);
  });
  fallbackPool.forEach((c) => {
    if (result.length < maxCount) pushIfFresh(c);
  });

  return result;
}

export function buildFollowUpSuggestions(
  lastUserMessage: string,
  lastReplyText: string,
  lang: Language,
  ctx: AssistantPublicContext,
  history: AssistantHistoryEntry[] = [],
  options?: { topicOverride?: 'ticket_tracking' | 'specific_slot'; preBookingSummary?: PreBookingSummary }
): FollowUpChipAction[] {
  if (isStep1BarberPromptText(lastReplyText)) {
    const barberChips = getOrderedBarberChoiceChips(ctx.barbers, lang);
    if (barberChips.length > 0) {
      return barberChips;
    }
  }

  if (isStep2ServicePromptText(lastReplyText)) {
    return getGuidedServiceChoiceChips(lang);
  }

  if (isClarificationReplyText(lastReplyText)) {
    return getClarificationTopicChips(lang);
  }

  const userNorm = normalizeAssistantText(lastUserMessage);
  const userArabizi = normalizeArabiziText(lastUserMessage);
  const isPrivacyPhoneNotice = lastReplyText.includes('🔒');
  const replyMatchedBarbers = matchAllBarbersInText(lastReplyText, ctx.barbers);
  const singleReplyBarber = replyMatchedBarbers.length === 1 ? replyMatchedBarbers[0] : null;
  const mentionedBarber =
    matchBarberInText(lastUserMessage, ctx.barbers) ||
    singleReplyBarber ||
    (isPrivacyPhoneNotice || replyMatchedBarbers.length > 1
      ? null
      : findBarberFromHistory(history, ctx.barbers));

  const otherBarber = mentionedBarber
    ? ctx.barbers.find((b) => normalizeAssistantText(b.name) !== normalizeAssistantText(mentionedBarber.name))
    : ctx.barbers[0];

  const userHasLocation = detectLocationIntent(userNorm, userArabizi);
  const userHasHours = includesAny(userNorm, DARIJA_HOURS_TERMS, userArabizi);
  const userHasPrice = includesAny(userNorm, DARIJA_PRICE_TERMS, userArabizi);
  const userHasStyle = includesAny(userNorm, DARIJA_HAIRCUT_GROOMING_TERMS, userArabizi);
  const userHasThanks = includesAny(userNorm, DARIJA_THANKS_POLITE_TERMS, userArabizi);
  const userHasSlots = includesAny(
    userNorm,
    [...DARIJA_SLOTS_AVAILABILITY_TERMS, 'اليوم', 'غدا', 'حلاق', 'مسدود', 'محلولين'],
    userArabizi
  );
  const specificHour = detectSpecificHourQuery(lastUserMessage);
  const userHasGreeting = includesAny(userNorm, DARIJA_GREETING_TERMS, userArabizi);
  const isTicketTrackingTopic =
    options?.topicOverride === 'ticket_tracking' || isOwnTicketTrackingQuery(lastUserMessage);

  const isGreetingOnly =
    userHasGreeting &&
    !mentionedBarber &&
    !userHasLocation &&
    !userHasHours &&
    !userHasPrice &&
    !userHasStyle &&
    !userHasSlots &&
    !isTicketTrackingTopic;

  const isThanksTopic =
    userHasThanks &&
    !mentionedBarber &&
    !userHasLocation &&
    !userHasHours &&
    !userHasPrice &&
    !userHasStyle &&
    !userHasSlots &&
    !isTicketTrackingTopic;

  const isStyleAdvisorResult =
    isExplicitStyleDiagnosticQuery(lastUserMessage, userNorm, userArabizi) ||
    lastReplyText.includes('🎯') ||
    lastReplyText.includes('🏆');
  const isLocationTopic = userHasLocation;
  const isHoursTopic = userHasHours;
  const isPriceTopic =
    !isStyleAdvisorResult &&
    !isTicketTrackingTopic &&
    (userHasPrice || (!isGreetingOnly && !isThanksTopic && lastReplyText.includes('MAD')));
  const isStyleTopic = userHasStyle || isStyleAdvisorResult;
  const isSpecificSlotTopic =
    options?.topicOverride === 'specific_slot' || (Boolean(specificHour) && !mentionedBarber);
  const isAvailabilityTopic =
    Boolean(mentionedBarber) ||
    userHasSlots ||
    Boolean(specificHour) ||
    (!isGreetingOnly && !isThanksTopic && !isTicketTrackingTopic && (lastReplyText.includes('⏳') || lastReplyText.includes('✅')));

  const bookLabel = pickLang(lang, {
    fr: 'Réserver maintenant',
    en: 'Book Now',
    es: 'Reservar ahora',
    amz: 'ⵃⵊⵣ ⴷⵖⵉ',
    zh: '立即预约',
    pt: 'Reservar agora',
    de: 'Jetzt buchen',
    hi: 'अभी बुक करें',
    ar: 'احجز موعد الآن',
  });
  const mapsLabel = pickLang(lang, {
    fr: 'Itinéraire Maps',
    en: 'Google Maps Directions',
    es: 'Cómo llegar (Maps)',
    amz: 'ⴰⴱⵔⵉⴷ ⴳ Maps',
    zh: '地图导航',
    pt: 'Como chegar (Maps)',
    de: 'Google Maps Route',
    hi: 'Google Maps दिशा-निर्देश',
    ar: 'الاتجاهات على الخريطة',
  });
  const haircutChip: FollowUpChipAction = {
    type: 'ask',
    label: pickLang(lang, {
      fr: 'Je veux une coupe ✂️',
      en: 'Get a haircut ✂️',
      es: 'Quiero un corte ✂️',
      amz: 'ⵔⵉⵖ ⴰⴷ ⴽⵔⴹⵖ ✂️',
      zh: '我想理发 ✂️',
      pt: 'Quero cortar ✂️',
      de: 'Haarschnitt ✂️',
      hi: 'हेयरकट कराना है ✂️',
      ar: 'بغيت نحسن ✂️',
    }),
    prompt: pickLang(lang, {
      fr: 'Je veux une coupe',
      en: 'I want a haircut',
      es: 'Quiero un corte',
      amz: 'ⵔⵉⵖ ⴰⴷ ⴽⵔⴹⵖ',
      zh: '我想理发',
      pt: 'Quero cortar',
      de: 'Ich möchte einen Haarschnitt',
      hi: 'मुझे हेयरकट चाहिए',
      ar: 'بغيت نحسن',
    }),
  };
  const quietTimeChip: FollowUpChipAction = {
    type: 'ask',
    label: pickLang(lang, {
      fr: 'Meilleur moment calme ?',
      en: 'Quietest hours?',
      es: '¿Hora más tranquila?',
      amz: 'ⵉⵣⵎⴰⵣ ⵉⵔⵅⴰⵏ?',
      zh: '最清闲时段？',
      pt: 'Hora mais tranquila?',
      de: 'Ruhigste Zeiten?',
      hi: 'सबसे शांत समय?',
      ar: 'أحسن وقت بلا زحام؟',
    }),
    prompt: pickLang(lang, {
      fr: 'Quel est le meilleur moment calme pour passer ?',
      en: 'What are the quietest hours to visit?',
      es: '¿Cuál es la mejor hora tranquila para ir?',
      amz: 'ⵎⴰⵏ ⴰⴽⵓⴷ ⵉⵔⵅⴰⵏ?',
      zh: '什么时候人少清闲？',
      pt: 'Quais são as horas mais tranquilas?',
      de: 'Wann sind ruhige Zeiten?',
      hi: 'सबसे शांत समय क्या है?',
      ar: 'شنو أحسن وقت نجي فيه بلا زحام؟',
    }),
  };
  const pricesChip: FollowUpChipAction = {
    type: 'ask',
    label: pickLang(lang, {
      fr: 'Services & tarifs ?',
      en: 'Prices & services?',
      es: 'Servicios y precios',
      amz: 'ⵜⵉⵏⴰⴼⵓⵜⵉⵏ ⴷ ⵉⵜⵉⴳⵏ',
      zh: '服务与价格？',
      pt: 'Serviços e preços?',
      de: 'Leistungen & Preise?',
      hi: 'सेवाएं व कीमतें?',
      ar: 'الخدمات والأثمنة؟',
    }),
    prompt: pickLang(lang, {
      fr: 'Quels sont vos services et tarifs ?',
      en: 'What are your services and prices?',
      es: '¿Cuáles son los servicios y precios?',
      amz: 'ⵜⵉⵏⴰⴼⵓⵜⵉⵏ ⴷ ⵉⵜⵉⴳⵏ',
      zh: '服务和价格是多少？',
      pt: 'Quais são os serviços e preços?',
      de: 'Was sind Ihre Leistungen und Preise?',
      hi: 'सेवाएं और कीमतें क्या हैं?',
      ar: 'شنو الخدمات والأثمنة المتوفرة؟',
    }),
  };
  const hoursChip: FollowUpChipAction = {
    type: 'ask',
    label: pickLang(lang, {
      fr: 'Horaires aujourd’hui ?',
      en: 'Hours today?',
      es: '¿Horarios hoy?',
      amz: 'ⵉⵎⵉⵔⵏ ⴰⵙⵙ-ⴰ?',
      zh: '今天营业时间？',
      pt: 'Horário hoje?',
      de: 'Öffnungszeiten heute?',
      hi: 'आज खुलने का समय?',
      ar: 'أوقات العمل اليوم؟',
    }),
    prompt: pickLang(lang, {
      fr: 'Quels sont vos horaires d’ouverture ?',
      en: 'What are your opening hours?',
      es: '¿Cuál es el horario de apertura?',
      amz: 'ⵉⵎⵉⵔⵏ ⵏ ⵜⵡⵓⵔⵉ?',
      zh: '营业时间是什么？',
      pt: 'Qual é o horário de funcionamento?',
      de: 'Was sind Ihre Öffnungszeiten?',
      hi: 'खुलने का समय क्या है?',
      ar: 'شنو أوقات العمل؟',
    }),
  };
  const openSlotsTodayChip: FollowUpChipAction = {
    type: 'ask',
    label: pickLang(lang, {
      fr: 'Créneaux libres aujourd’hui ?',
      en: 'Open slots today?',
      es: '¿Turnos libres hoy?',
      amz: 'ⵉⵣⵎⴰⵣ ⵢⴰⵔⴰⵏ ⴰⵙⵙ-ⴰ?',
      zh: '今天空余时段？',
      pt: 'Vagas hoje?',
      de: 'Freie Termine heute?',
      hi: 'आज खाली स्लॉट?',
      ar: 'الأوقات الخاوية اليوم؟',
    }),
    prompt: pickLang(lang, {
      fr: 'Quels sont les créneaux disponibles aujourd’hui ?',
      en: 'What open slots are available today?',
      es: '¿Qué turnos hay libres hoy?',
      amz: 'ⵎⴰⵏ ⵉⵣⵎⴰⵣ ⵢⴰⵔⴰⵏ ⴰⵙⵙ-ⴰ?',
      zh: '今天有哪些空位？',
      pt: 'Quais horários livres hoje?',
      de: 'Welche freie Termine gibt es heute?',
      hi: 'आज कौन से खाली स्लॉट उपलब्ध हैं?',
      ar: 'شنو الأوقات المتاحة اليوم؟',
    }),
  };
  const styleTabChip: FollowUpChipAction = {
    type: 'open_style',
    label: pickLang(lang, {
      fr: 'Conseiller Coupe',
      en: 'Haircut Advisor',
      es: 'Asesor de Corte',
      amz: 'ⴰⵎⵛⵉⵡⵕ ⵏ ⵜⴽⵔⴹⴰ',
      zh: '发型顾问',
      pt: 'Consultor de Corte',
      de: 'Schnittberater',
      hi: 'हेयरकट सलाहकार',
      ar: 'مستشار القصة والستايل',
    }),
  };

  const universalFallbackPool: FollowUpChipAction[] = [
    { type: 'open_booking', label: bookLabel, ...(options?.preBookingSummary ? { preBookingSummary: options.preBookingSummary } : {}) },
    { type: 'open_maps', label: mapsLabel },
    styleTabChip,
    quietTimeChip,
  ];

  const shortReaction = detectShortReaction(lastUserMessage);
  if (
    shortReaction &&
    !userHasLocation &&
    !userHasHours &&
    !userHasPrice &&
    !userHasStyle &&
    !userHasSlots &&
    !isTicketTrackingTopic
  ) {
    const prevModelText = getLastModelText(history);
    const histBarber = findBarberFromHistory(history, ctx.barbers);
    const altBarber = histBarber
      ? ctx.barbers.find((b) => normalizeAssistantText(b.name) !== normalizeAssistantText(histBarber.name))
      : ctx.barbers[0];

    if (shortReaction === 'affirmation') {
      if (isStep1BarberPromptText(prevModelText)) {
        const barberChips = getOrderedBarberChoiceChips(ctx.barbers, lang);
        if (barberChips.length > 0) return barberChips;
      }
      if (isStep2ServicePromptText(prevModelText)) {
        return getGuidedServiceChoiceChips(lang);
      }
      if (isClarificationReplyText(prevModelText)) {
        return getClarificationTopicChips(lang);
      }
      if (histBarber) {
        const shortHist = histBarber.name.split(' ')[0];
        const chips: FollowUpChipAction[] = [
          {
            type: 'open_booking',
            label: pickLang(lang, {
              fr: `Réserver avec ${shortHist}`,
              en: `Book with ${shortHist}`,
              es: `Reservar con ${shortHist}`,
              amz: `ⵃⵊⵣ ⴷ ${shortHist}`,
              zh: `预约 ${shortHist}`,
              pt: `Reservar com ${shortHist}`,
              de: `Bei ${shortHist} buchen`,
              hi: `${shortHist} के साथ बुक करें`,
              ar: `احجز عند ${shortHist}`,
            }),
            ...(options?.preBookingSummary ? { preBookingSummary: options.preBookingSummary } : {}),
          },
        ];
        if (altBarber) {
          const shortAlt = altBarber.name.split(' ')[0];
          chips.push({
            type: 'ask',
            label: pickLang(lang, {
              fr: `Créneaux de ${shortAlt}`,
              en: `Check ${shortAlt}'s slots`,
              es: `Turnos de ${shortAlt}`,
              amz: `ⵉⵣⵎⴰⵣ ⵏ ${shortAlt}`,
              zh: `${shortAlt} 的空位`,
              pt: `Horários de ${shortAlt}`,
              de: `Termine bei ${shortAlt}`,
              hi: `${shortAlt} के स्लॉट`,
              ar: `أوقات ${shortAlt}؟`,
            }),
            prompt: pickLang(lang, {
              fr: `Quels sont les créneaux disponibles de ${altBarber.name} ?`,
              en: `What open slots does ${altBarber.name} have?`,
              es: `¿Qué turnos disponibles tiene ${altBarber.name}?`,
              amz: `ⵉⵣⵎⴰⵣ ⵏ ${altBarber.name}`,
              zh: `${altBarber.name} 有哪些空位？`,
              pt: `Quais os horários disponíveis de ${altBarber.name}?`,
              de: `Welche freien Termine hat ${altBarber.name}?`,
              hi: `${altBarber.name} के खाली स्लॉट क्या हैं?`,
              ar: `شنو الأوقات المتاحة عند ${altBarber.name}؟`,
            }),
          });
        }
        chips.push(styleTabChip);
        return filterNonRepeatingChips(chips, lastUserMessage, history, universalFallbackPool);
      }
      return filterNonRepeatingChips(
        [{ type: 'open_booking', label: bookLabel }, haircutChip, openSlotsTodayChip, pricesChip],
        lastUserMessage,
        history,
        universalFallbackPool
      );
    }

    const slotsTomorrowChip: FollowUpChipAction = {
      type: 'ask',
      label: pickLang(lang, {
        fr: 'Créneaux demain ?',
        en: 'Slots tomorrow?',
        es: '¿Turnos mañana?',
        amz: 'ⵉⵣⵎⴰⵣ ⴰⵙⴽⴽⴰ?',
        zh: '明天空位？',
        pt: 'Vagas amanhã?',
        de: 'Termine morgen?',
        hi: 'कल के स्लॉट?',
        ar: 'أوقات غداً؟',
      }),
      prompt: pickLang(lang, {
        fr: 'Quels sont les créneaux libres demain ?',
        en: 'What open slots are available tomorrow?',
        es: '¿Qué turnos libres hay mañana?',
        amz: 'ⵉⵣⵎⴰⵣ ⵢⴰⵔⴰⵏ ⴰⵙⴽⴽⴰ?',
        zh: '明天有哪些空位？',
        pt: 'Quais os horários livres amanhã?',
        de: 'Welche freien Termine gibt es morgen?',
        hi: 'कल कौन से खाली स्लॉट उपलब्ध हैं?',
        ar: 'شنو الأوقات الخاوية غداً؟',
      }),
    };

    const dedupeNegationAlternatives = (list: FollowUpChipAction[]): FollowUpChipAction[] => {
      const seen = new Set<string>();
      const out: FollowUpChipAction[] = [];
      for (const chip of list) {
        const key = chip.type === 'ask' ? `ask:${normalizeAssistantText(chip.prompt)}` : `${chip.type}:${chip.label}`;
        if (seen.has(key)) continue;
        seen.add(key);
        out.push(chip);
        if (out.length >= 4) break;
      }
      return out;
    };

    if (isStep1BarberPromptText(prevModelText)) {
      return dedupeNegationAlternatives([
        pricesChip,
        slotsTomorrowChip,
        openSlotsTodayChip,
        { type: 'open_booking', label: bookLabel },
      ]);
    }
    if (isStep2ServicePromptText(prevModelText) || histBarber) {
      const chips: FollowUpChipAction[] = [];
      if (altBarber) {
        const shortAlt = altBarber.name.split(' ')[0];
        chips.push({
          type: 'ask',
          label: pickLang(lang, {
            fr: `Voir ${shortAlt}`,
            en: `Try ${shortAlt}`,
            es: `Ver ${shortAlt}`,
            amz: `ⵉⵣⵎⴰⵣ ⵏ ${shortAlt}`,
            zh: `查看 ${shortAlt}`,
            pt: `Ver ${shortAlt}`,
            de: `${shortAlt} ansehen`,
            hi: `${shortAlt} देखें`,
            ar: `شوف أوقات ${shortAlt}`,
          }),
          prompt: pickLang(lang, {
            fr: `Quels sont les créneaux disponibles de ${altBarber.name} ?`,
            en: `What open slots does ${altBarber.name} have?`,
            es: `¿Qué turnos disponibles tiene ${altBarber.name}?`,
            amz: `ⵉⵣⵎⴰⵣ ⵏ ${altBarber.name}`,
            zh: `${altBarber.name} 有哪些空位？`,
            pt: `Quais os horários disponíveis de ${altBarber.name}?`,
            de: `Welche freien Termine hat ${altBarber.name}?`,
            hi: `${altBarber.name} के खाली स्लॉट क्या हैं?`,
            ar: `شنو الأوقات المتاحة عند ${altBarber.name}؟`,
          }),
        });
      }
      chips.push(
        pricesChip,
        slotsTomorrowChip,
        { type: 'open_booking', label: bookLabel },
        quietTimeChip
      );
      return dedupeNegationAlternatives(chips);
    }
    if (isClarificationReplyText(prevModelText)) {
      return getClarificationTopicChips(lang);
    }
    return dedupeNegationAlternatives([
      pricesChip,
      slotsTomorrowChip,
      openSlotsTodayChip,
      { type: 'open_booking', label: bookLabel },
    ]);
  }

  if (isTicketTrackingTopic) {
    const trackPageLabel = pickLang(lang, {
      fr: 'Suivre mon RDV',
      en: 'Track My Booking',
      es: 'Seguir mi cita',
      amz: 'ⴹⴼⵕ ⴰⵙⵉⵀⵍ',
      zh: '查询预约',
      pt: 'Acompanhar marcação',
      de: 'Termin verfolgen',
      hi: 'बुकिंग ट्रैक करें',
      ar: 'فتح تتبع موعدي',
    });
    return filterNonRepeatingChips(
      [
        { type: 'open_track', label: trackPageLabel },
        { type: 'open_booking', label: bookLabel },
        { type: 'open_maps', label: mapsLabel },
      ],
      lastUserMessage,
      history,
      universalFallbackPool
    );
  }

  if (isPrivacyPhoneNotice) {
    return filterNonRepeatingChips(
      [
        { type: 'open_booking', label: bookLabel },
        haircutChip,
        {
          type: 'ask',
          label: pickLang(lang, {
            fr: 'Adresse & horaires ?',
            en: 'Location & hours?',
            es: '¿Ubicación y horarios?',
            amz: 'ⴰⴷⵖⴰⵔ ⴷ ⵉⵎⵉⵔⵏ?',
            zh: '地址与营业时间？',
            pt: 'Morada e horários?',
            de: 'Adresse & Zeiten?',
            hi: 'पता व समय?',
            ar: 'العنوان وأوقات العمل؟',
          }),
          prompt: pickLang(lang, {
            fr: 'Où se trouve le salon et quels sont vos horaires ?',
            en: 'Where is the salon and what are the opening hours?',
            es: '¿Dónde está el salón y cuál es el horario?',
            amz: 'ⴰⴷⵖⴰⵔ ⴷ ⵉⵎⵉⵔⵏ?',
            zh: '门店地址和营业时间是什么？',
            pt: 'Onde fica o salão e qual é o horário?',
            de: 'Wo ist die Adresse und was sind Ihre Öffnungszeiten?',
            hi: 'सैलून का पता और खुलने का समय क्या है?',
            ar: 'فين جا الصالون وشنو أوقات العمل؟',
          }),
        },
      ],
      lastUserMessage,
      history,
      universalFallbackPool
    );
  }

  if (isLocationTopic && !mentionedBarber) {
    return filterNonRepeatingChips(
      [{ type: 'open_maps', label: mapsLabel }, hoursChip, haircutChip],
      lastUserMessage,
      history,
      universalFallbackPool
    );
  }

  if (isHoursTopic && !mentionedBarber) {
    return filterNonRepeatingChips(
      [openSlotsTodayChip, { type: 'open_maps', label: mapsLabel }, { type: 'open_booking', label: bookLabel }],
      lastUserMessage,
      history,
      universalFallbackPool
    );
  }

  if (mentionedBarber) {
    const chips: FollowUpChipAction[] = [
      {
        type: 'open_booking',
        label: pickLang(lang, {
          fr: `Réserver avec ${mentionedBarber.name.split(' ')[0]}`,
          en: `Book with ${mentionedBarber.name.split(' ')[0]}`,
          es: `Reservar con ${mentionedBarber.name.split(' ')[0]}`,
          amz: `ⵃⵊⵣ ⴷ ${mentionedBarber.name.split(' ')[0]}`,
          zh: `预约 ${mentionedBarber.name.split(' ')[0]}`,
          pt: `Reservar com ${mentionedBarber.name.split(' ')[0]}`,
          de: `Bei ${mentionedBarber.name.split(' ')[0]} buchen`,
          hi: `${mentionedBarber.name.split(' ')[0]} के साथ बुक करें`,
          ar: `احجز عند ${mentionedBarber.name.split(' ')[0]}`,
        }),
        ...(options?.preBookingSummary ? { preBookingSummary: options.preBookingSummary } : {}),
      },
    ];
    if (otherBarber) {
      const shortOther = otherBarber.name.split(' ')[0];
      chips.push({
        type: 'ask',
        label: pickLang(lang, {
          fr: `Créneaux de ${shortOther}`,
          en: `Check ${shortOther}'s slots`,
          es: `Turnos de ${shortOther}`,
          amz: `ⵉⵣⵎⴰⵣ ⵏ ${shortOther}`,
          zh: `${shortOther} 的空位`,
          pt: `Horários de ${shortOther}`,
          de: `Termine bei ${shortOther}`,
          hi: `${shortOther} के स्लॉट`,
          ar: `أوقات ${shortOther}؟`,
        }),
        prompt: pickLang(lang, {
          fr: `Quels sont les créneaux disponibles de ${otherBarber.name} ?`,
          en: `What open slots does ${otherBarber.name} have?`,
          es: `¿Qué turnos disponibles tiene ${otherBarber.name}?`,
          amz: `ⵉⵣⵎⴰⵣ ⵏ ${otherBarber.name}`,
          zh: `${otherBarber.name} 有哪些空位？`,
          pt: `Quais os horários disponíveis de ${otherBarber.name}?`,
          de: `Welche freien Termine hat ${otherBarber.name}?`,
          hi: `${otherBarber.name} के खाली स्लॉट क्या हैं?`,
          ar: `شنو الأوقات المتاحة عند ${otherBarber.name}؟`,
        }),
      });
    }
    chips.push(styleTabChip);
    return filterNonRepeatingChips(chips, lastUserMessage, history, universalFallbackPool);
  }

  if (isSpecificSlotTopic) {
    return filterNonRepeatingChips(
      [
        { type: 'open_booking', label: bookLabel },
        haircutChip,
        quietTimeChip,
        pricesChip,
      ],
      lastUserMessage,
      history,
      universalFallbackPool
    );
  }

  if (isPriceTopic) {
    return filterNonRepeatingChips(
      [haircutChip, openSlotsTodayChip, { type: 'open_booking', label: bookLabel }],
      lastUserMessage,
      history,
      universalFallbackPool
    );
  }

  if (isStyleTopic) {
    const chips: FollowUpChipAction[] = [
      { type: 'open_booking', label: bookLabel },
      openSlotsTodayChip,
      haircutChip,
    ];
    if (isStyleAdvisorResult) {
      chips.push({
        type: 'open_style',
        label: pickLang(lang, {
          fr: 'Modifier mes critères',
          en: 'Try other options',
          es: 'Cambiar criterios',
          amz: 'ⵙⵏⴼⵍ ⴰⵙⵜⴰⵢ',
          zh: '修改条件',
          pt: 'Alterar opções',
          de: 'Kriterien ändern',
          hi: 'विकल्प बदलें',
          ar: 'تعديل اختيارات القصة',
        }),
      });
    }
    return filterNonRepeatingChips(chips, lastUserMessage, history, universalFallbackPool, 4);
  }

  if (isGreetingOnly) {
    return filterNonRepeatingChips(
      [haircutChip, openSlotsTodayChip, pricesChip],
      lastUserMessage,
      history,
      universalFallbackPool
    );
  }

  if (isThanksTopic) {
    return filterNonRepeatingChips(
      [{ type: 'open_booking', label: bookLabel }, { type: 'open_maps', label: mapsLabel }],
      lastUserMessage,
      history,
      universalFallbackPool,
      2
    );
  }

  if (isAvailabilityTopic) {
    return filterNonRepeatingChips(
      [haircutChip, quietTimeChip, { type: 'open_booking', label: bookLabel }],
      lastUserMessage,
      history,
      universalFallbackPool
    );
  }

  return filterNonRepeatingChips(
    [haircutChip, { type: 'open_booking', label: bookLabel }, { type: 'open_maps', label: mapsLabel }],
    lastUserMessage,
    history,
    universalFallbackPool
  );
}
