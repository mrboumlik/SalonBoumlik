import { Language } from '../types';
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
  if (lang === 'fr') {
    return 'Désolé, je suis uniquement dédié à l’aide publique aux clients (horaires, adresse, prestations, créneaux libres et conseils de coiffure). Je n’ai pas accès aux données internes du salon, à la caisse, aux codes d’accès, aux numéros personnels ni aux informations des autres clients.';
  }
  if (lang === 'en') {
    return 'Sorry, I can only assist clients with public salon information (opening hours, directions, services, open booking windows, and haircut advice). I cannot access internal finances, access codes, private phone numbers, or any other clients’ details.';
  }
  if (lang === 'es') {
    return 'Lo siento, solo puedo ayudar con información pública del salón (horarios, ubicación, servicios, turnos disponibles y consejos de estilo). No tengo acceso a finanzas internas, códigos, números privados ni datos personales de otros clientes.';
  }
  if (lang === 'amz') {
    return 'ⵙⵓⵔⴼ ⵉⵢⵉ, ⵥⴹⴰⵕⵖ ⴰⴷ ⴽ ⴰⵡⵙⵖ ⵖⴰⵙ ⵙ ⵉⵏⵖⵎⵉⵙⵏ ⵏ ⵉⵎⵣⴷⴰⵖ (ⵉⵎⵉⵔⵏ, ⴰⴷⵖⴰⵔ, ⵜⵉⵏⴰⴼⵓⵜⵉⵏ, ⵉⵣⵎⴰⵣ ⵢⴰⵔⴰⵏ ⴷ ⵓⵙⵜⴰⵢ ⵏ ⵜⴽⵔⴹⴰ). ⵓⵔ ⵖⵓⵔⵉ ⵉⵍⵍⵉ ⵓⵙⴽⵛⵎ ⵖⵔ ⵉⴷⵔⵉⵎⵏ ⵏ ⵙⴰⵍⵓⵏ ⵏⵖ ⵉⵏⵖⵎⵉⵙⵏ ⵏ ⵉⵎⵣⴷⴰⵖ ⵢⴰⴹⵏⵉⵏ.';
  }
  return 'عذراً، أنا مساعد مخصص لخدمة الزبناء فقط (أوقات العمل، العنوان والاتجاهات، الخدمات والأثمنة، الأوقات المتاحة للحجز، واقتراحات القصات). لا أتوفر على أي صلاحية للوصول إلى الحسابات الداخلية للصالون أو الأرقام الخاصة أو أسماء وبيانات الزبناء الآخرين.';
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
    return lang === 'fr'
      ? '📌 Statut actuel : Le salon est fermé aujourd’hui selon le planning.'
      : lang === 'en'
      ? '📌 Current status: Salon Boumlik is closed today per the active schedule.'
      : lang === 'es'
      ? '📌 Estado actual: Cerrado hoy según el horario activo.'
      : '📌 الحالة الآن: الصالون مسدود اليوم حسب جدول العمل.';
  }

  if (totalMinutes < 0) return '';

  const isFriday = weekday === 5;
  if (isFriday) {
    if (totalMinutes >= 15 * 60 && totalMinutes < 22 * 60) {
      return lang === 'fr'
        ? `📌 Statut actuel (${currentTimeMorocco}) : Le salon est OUVERT en ce moment jusqu’à 22:00.`
        : lang === 'en'
        ? `📌 Current status (${currentTimeMorocco}): The salon is OPEN right now until 22:00.`
        : `📌 الحالة الآن (${currentTimeMorocco}): الصالون محلول دابا ومستمر حتى لـ 22:00.`;
    }
    if (totalMinutes < 15 * 60) {
      return lang === 'fr'
        ? `📌 Statut actuel (${currentTimeMorocco}) : Aujourd’hui vendredi, ouverture à 15:00 après la prière.`
        : lang === 'en'
        ? `📌 Current status (${currentTimeMorocco}): Today is Friday—the salon opens at 15:00.`
        : `📌 الحالة الآن (${currentTimeMorocco}): اليوم الجمعة، الصالون كيفتح مع 15:00 (بعد صلاة الجمعة) حتى لـ 22:00.`;
    }
    return lang === 'fr'
      ? `📌 Statut actuel (${currentTimeMorocco}) : Fermé pour ce soir (fermeture à 22:00).`
      : lang === 'en'
      ? `📌 Current status (${currentTimeMorocco}): Closed for tonight (closed at 22:00).`
      : `📌 الحالة الآن (${currentTimeMorocco}): الصالون سالا الخدمة لهاد الليلة (كيسد مع 22:00).`;
  }

  const inMorning = totalMinutes >= 11 * 60 && totalMinutes < 13 * 60;
  const inAfternoonBreak = totalMinutes >= 13 * 60 && totalMinutes < 16 * 60;
  const inEvening = totalMinutes >= 16 * 60 && totalMinutes < 22 * 60;

  if (inMorning || inEvening) {
    const until = inMorning ? '13:00' : '22:00';
    return lang === 'fr'
      ? `📌 Statut actuel (${currentTimeMorocco}) : Le salon est OUVERT en ce moment jusqu’à ${until}.`
      : lang === 'en'
      ? `📌 Current status (${currentTimeMorocco}): The salon is OPEN right now until ${until}.`
      : `📌 الحالة الآن (${currentTimeMorocco}): الصالون محلول دابا ومستمر حتى لـ ${until}.`;
  }
  if (inAfternoonBreak) {
    return lang === 'fr'
      ? `📌 Statut actuel (${currentTimeMorocco}) : Pause de midi (13:00–16:00). Réouverture à 16:00.`
      : lang === 'en'
      ? `📌 Current status (${currentTimeMorocco}): Midday break (13:00–16:00). Reopening at 16:00.`
      : `📌 الحالة الآن (${currentTimeMorocco}): الصالون دابا ففترة استراحة منتصف النهار، وكيفتح من جديد مع 16:00 حتى لـ 22:00.`;
  }
  if (totalMinutes < 11 * 60) {
    return lang === 'fr'
      ? `📌 Statut actuel (${currentTimeMorocco}) : Ouverture prévue aujourd’hui à 11:00.`
      : lang === 'en'
      ? `📌 Current status (${currentTimeMorocco}): Opening today at 11:00.`
      : `📌 الحالة الآن (${currentTimeMorocco}): مازال شوية، الصالون كيفتح اليوم مع 11:00.`;
  }
  return lang === 'fr'
    ? `📌 Statut actuel (${currentTimeMorocco}) : Fermé pour ce soir (fermeture à 22:00).`
    : lang === 'en'
    ? `📌 Current status (${currentTimeMorocco}): Closed for tonight (closed at 22:00).`
    : `📌 الحالة الآن (${currentTimeMorocco}): الصالون سالا الخدمة لهاد الليلة (كيسد مع 22:00).`;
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
      hourBadge =
        lang === 'fr'
          ? ` [✅ ${specificHour} est LIBRE]`
          : lang === 'en'
          ? ` [✅ ${specificHour} is FREE]`
          : ` [✅ ${specificHour} متاح وخاوي]`;
    } else if ((row.bookedSlots || []).includes(specificHour)) {
      hourBadge =
        lang === 'fr'
          ? ` [⏳ ${specificHour} est DÉJÀ RÉSERVÉ]`
          : lang === 'en'
          ? ` [⏳ ${specificHour} is BOOKED]`
          : ` [⏳ ${specificHour} محجوز حالياً]`;
    }
  }

  const plusSuffix = moreOpenCount > 0 ? ` (+${moreOpenCount})` : '';
  const nextOpen = (row.openSlots || [])[0] || null;

  if (lang === 'fr') {
    const nextStr = nextOpen ? `\n  ⚡ Prochain créneau libre : ${nextOpen}` : '';
    const freeStr = openList.length > 0 ? `✅ Libres : ${openList.join(' • ')}${plusSuffix}` : '❌ Complet';
    const bookedStr = bookedList.length > 0 ? `\n  ⏳ Réservés : ${bookedList.join(' • ')}` : '';
    return `• ${dayLabel} (${dateStr})${hourBadge}${nextStr}\n  ${freeStr}${bookedStr}`;
  }
  if (lang === 'en') {
    const nextStr = nextOpen ? `\n  ⚡ Next open slot: ${nextOpen}` : '';
    const freeStr = openList.length > 0 ? `✅ Open: ${openList.join(' • ')}${plusSuffix}` : '❌ Full';
    const bookedStr = bookedList.length > 0 ? `\n  ⏳ Booked: ${bookedList.join(' • ')}` : '';
    return `• ${dayLabel} (${dateStr})${hourBadge}${nextStr}\n  ${freeStr}${bookedStr}`;
  }
  if (lang === 'es') {
    const nextStr = nextOpen ? `\n  ⚡ Próximo turno libre: ${nextOpen}` : '';
    const freeStr = openList.length > 0 ? `✅ Libres: ${openList.join(' • ')}${plusSuffix}` : '❌ Completo';
    const bookedStr = bookedList.length > 0 ? `\n  ⏳ Ocupados: ${bookedList.join(' • ')}` : '';
    return `• ${dayLabel} (${dateStr})${hourBadge}${nextStr}\n  ${freeStr}${bookedStr}`;
  }
  const nextStr = nextOpen ? `\n  ⚡ أقرب وقت متاح: ${nextOpen}` : '';
  const freeStr =
    openList.length > 0 ? `✅ خاوي: ${openList.join(' • ')}${plusSuffix}` : '❌ ممتلئ';
  const bookedStr =
    bookedList.length > 0 ? `\n  ⏳ محجوز: ${bookedList.join(' • ')}` : '';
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
      lang === 'fr'
        ? `📅 Lundi est fermé sur le planning actuel. Prochain créneau de ${barber.name} :`
        : lang === 'en'
        ? `📅 Monday is closed on the current schedule. ${barber.name}'s next open schedule:`
        : lang === 'es'
        ? `📅 El lunes está cerrado en el horario actual. Próximo turno de ${barber.name}:`
        : `📅 يوم الإثنين مسدود فالتوقيت الحالي. أقرب وقت عند ${barber.name}:`
    );
  } else {
    const headerVariants =
      lang === 'fr'
        ? [
            `💈 Créneaux libres pour ${barber.name} :`,
            `💈 Disponibilités chez ${barber.name} :`,
          ]
        : lang === 'en'
        ? [
            `💈 Open vs. booked slots for ${barber.name}:`,
            `💈 Schedule for ${barber.name}:`,
          ]
        : lang === 'es'
        ? [`💈 Turnos disponibles para ${barber.name}:`]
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
          lang === 'fr'
            ? `• ${group.dayLabel} (${group.date}) : Salon fermé sur ce jour.`
            : lang === 'en'
            ? `• ${group.dayLabel} (${group.date}): Salon closed on this day.`
            : lang === 'es'
            ? `• ${group.dayLabel} (${group.date}): Cerrado este día.`
            : `• ${group.dayLabel} (${group.date}): الصالون مسدود فهاد النهار حسب التوقيت.`
        );
      }
      return;
    }

    if (row.status === 'barber_off') {
      if (idx <= 1) {
        lines.push(
          lang === 'fr'
            ? `• ${group.dayLabel} (${group.date}) : ${barber.name} est en repos.`
            : lang === 'en'
            ? `• ${group.dayLabel} (${group.date}): ${barber.name} is off.`
            : lang === 'es'
            ? `• ${group.dayLabel} (${group.date}): ${barber.name} descansa.`
            : `• ${group.dayLabel} (${group.date}): ${barber.name} ففترة راحة.`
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
      lang === 'fr'
        ? '\nAucun créneau libre affiché ici — ouvrez « Réserver maintenant » pour vérifier un autre jour ou un autre barbier.'
        : lang === 'en'
        ? '\nNo open slots in this day—tap "Book Now" to check another day or barber.'
        : lang === 'es'
        ? '\nSin turnos libres aquí—pulsa "Reservar ahora" para ver otro día u otro barbero.'
        : '\nهاد اليوم عامر عنده — ضغط على «احجز موعد الآن» تشوف نهار آخر أو حلاق آخر.'
    );
  } else {
    const ctaVariants =
      lang === 'fr'
        ? [
            `\n👉 Appuyez sur « Réserver avec ${barber.name.split(' ')[0]} » ci-dessous pour bloquer votre tour.`,
          ]
        : lang === 'en'
        ? [
            `\n👉 Tap "Book with ${barber.name.split(' ')[0]}" below to lock in your time.`,
          ]
        : lang === 'es'
        ? [`\n👉 Pulsa abajo para reservar tu turno libre con ${barber.name}.`]
        : [
            `\n👉 ضغط على «احجز عند ${barber.name.split(' ')[0]}» التحت باش تشد نوبتك.`,
            `\n👉 تقدر تثبّت الساعة لي عجباتك عند ${barber.name.split(' ')[0]} من الزر التحت.`,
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

  if (lang === 'fr') {
    return [
      '⏰ Meilleurs moments pour passer plus sereinement :',
      '• Matin (11:00 – 13:00, hors vendredi) et début d’après-midi (16:00 – 17:30) sont généralement plus calmes que la soirée (19:00 – 21:30).',
      morningSlots.length > 0 ? `• Créneaux calmes du matin : ${morningSlots.join(' • ')}` : '',
      earlyEveningSlots.length > 0 ? `• Créneaux début d’après-midi : ${earlyEveningSlots.join(' • ')}` : '',
    ]
      .filter(Boolean)
      .join('\n');
  }

  if (lang === 'en') {
    return [
      '⏰ Quietest times to visit Salon Boumlik:',
      '• Late morning (11:00–13:00, Tue–Thu & weekend) and early afternoon (16:00–17:30) are typically calmer than peak evening hours (19:00–21:30).',
      morningSlots.length > 0 ? `• Calm morning openings: ${morningSlots.join(' • ')}` : '',
      earlyEveningSlots.length > 0 ? `• Early afternoon openings: ${earlyEveningSlots.join(' • ')}` : '',
    ]
      .filter(Boolean)
      .join('\n');
  }

  return [
    '⏰ أحسن الأوقات باش تحسن على خاطرك وبلا زحام في صالون بومليك:',
    '• الفترة الصباحية (11:00 – 13:00 ما عدا الجمعة) وبداية العشية (16:00 – 17:30) كتكون أهدأ بزاف من وقت الذروة بالليل (19:00 – 21:30).',
    morningSlots.length > 0 ? `• ساعات صباحية خاوية دابا: ${morningSlots.join(' • ')}` : '',
    earlyEveningSlots.length > 0 ? `• ساعات بداية العشية الخاوية: ${earlyEveningSlots.join(' • ')}` : '',
  ]
    .filter(Boolean)
    .join('\n');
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
    if (lang === 'fr') {
      return 'Consultez le calendrier de réservation pour voir les prochains créneaux disponibles.';
    }
    if (lang === 'en') {
      return 'Please open the booking form to view the next open time slots.';
    }
    if (lang === 'es') {
      return 'Abre el formulario de reserva para consultar los próximos turnos disponibles.';
    }
    return 'يمكنك الضغط على «احجز موعد الآن» للاطلاع على الأوقات المفتوحة مباشرة.';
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
      lang === 'fr'
        ? '📅 Lundi est fermé sur le planning actuel. Prochain jour ouvert :'
        : lang === 'en'
        ? '📅 Monday is closed on the current schedule. Next open day:'
        : lang === 'es'
        ? '📅 Los lunes están cerrados en el horario actual. Próximo día disponible:'
        : '📅 يوم الإثنين مسدود فالتوقيت الحالي. أقرب نهار مفتوح:'
    );
  }

  let openDaysCount = 0;
  for (const group of targetGroups) {
    if (openDaysCount >= maxOpenDays) break;

    const allClosed = group.items.every((i) => i.status === 'closed_day');
    if (allClosed) {
      if (!isMondayActuallyClosed && lines.length === 0) {
        lines.push(
          lang === 'fr'
            ? `• ${group.dayLabel} (${group.date}) : Salon fermé sur ce jour.`
            : lang === 'en'
            ? `• ${group.dayLabel} (${group.date}): Salon closed on this day.`
            : lang === 'es'
            ? `• ${group.dayLabel} (${group.date}): Cerrado este día.`
            : `• ${group.dayLabel} (${group.date}): الصالون مسدود فهاد النهار.`
        );
      }
      continue;
    }

    openDaysCount += 1;
    lines.push(`📅 ${group.dayLabel} (${group.date}):`);
    group.items.forEach((b) => {
      if (b.status === 'barber_off') {
        lines.push(
          lang === 'fr'
            ? `  - ${b.barberName}: En repos`
            : lang === 'en'
            ? `  - ${b.barberName}: Off`
            : `  - ${b.barberName}: ففترة راحة`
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
          lang === 'fr'
            ? `  - ${b.barberName}${hourTag}: Complet${bText}`
            : lang === 'en'
            ? `  - ${b.barberName}${hourTag}: Fully booked${bText}`
            : `  - ${b.barberName}${hourTag}: عامر حالياً${bText}`
        );
        return;
      }

      const nextTag = openList[0] ? ` (⚡ ${openList[0]})` : '';
      const freePreview = openList.slice(0, 5).join(' • ');
      const bookedPreview =
        bookedList.length > 0
          ? lang === 'fr'
            ? ` | ⏳ Réservé : ${bookedList.slice(0, 4).join(', ')}`
            : lang === 'en'
            ? ` | ⏳ Booked: ${bookedList.slice(0, 4).join(', ')}`
            : ` | ⏳ محجوز: ${bookedList.slice(0, 4).join(', ')}`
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
      lang === 'fr'
        ? '📅 Lundi est fermé sur le planning actuel. Voici la disponibilité pour le prochain jour ouvert :'
        : lang === 'en'
        ? '📅 Monday is closed on the current schedule. Checking the next open day instead:'
        : lang === 'es'
        ? '📅 Los lunes están cerrados en el horario actual. Consultando el próximo día abierto:'
        : '📅 يوم الإثنين مسدود فالتوقيت الحالي. شوف أقرب نهار مفتوح:'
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

  if (lang === 'fr') {
    lines.push(`🕒 Disponibilité le ${targetGroup.dayLabel} (${targetGroup.date}) à ${specificHour} :`);
    if (freeAtSlot.length > 0) {
      lines.push(`✅ Barbiers libres à ${specificHour} : ${freeAtSlot.map((r) => r.barberName).join(' • ')}`);
    } else {
      lines.push(`❌ Aucun barbier n’est libre exactement à ${specificHour}.`);
    }
    if (busyAtSlot.length > 0) {
      const busyDesc = busyAtSlot
        .map(({ row, reason }) => {
          const tag =
            reason === 'off' ? 'en repos' : reason === 'booked' ? 'déjà réservé' : reason === 'full' ? 'complet' : 'hors horaire';
          return `${row.barberName} (${tag})`;
        })
        .join(' • ');
      lines.push(`⏳ Indisponibles à ${specificHour} : ${busyDesc}`);
    }
  } else if (lang === 'en') {
    lines.push(`🕒 Availability on ${targetGroup.dayLabel} (${targetGroup.date}) at ${specificHour}:`);
    if (freeAtSlot.length > 0) {
      lines.push(`✅ Barbers FREE at ${specificHour}: ${freeAtSlot.map((r) => r.barberName).join(' • ')}`);
    } else {
      lines.push(`❌ No barber is open right at ${specificHour}.`);
    }
    if (busyAtSlot.length > 0) {
      const busyDesc = busyAtSlot
        .map(({ row, reason }) => {
          const tag =
            reason === 'off' ? 'off duty' : reason === 'booked' ? 'booked' : reason === 'full' ? 'full' : 'unavailable';
          return `${row.barberName} (${tag})`;
        })
        .join(' • ');
      lines.push(`⏳ Busy / Off at ${specificHour}: ${busyDesc}`);
    }
  } else if (lang === 'es') {
    lines.push(`🕒 Disponibilidad el ${targetGroup.dayLabel} (${targetGroup.date}) a las ${specificHour}:`);
    if (freeAtSlot.length > 0) {
      lines.push(`✅ Barberos libres a las ${specificHour}: ${freeAtSlot.map((r) => r.barberName).join(' • ')}`);
    } else {
      lines.push(`❌ Ningún barbero disponible exactamente a las ${specificHour}.`);
    }
    if (busyAtSlot.length > 0) {
      lines.push(`⏳ Ocupados / descanso: ${busyAtSlot.map((b) => b.row.barberName).join(' • ')}`);
    }
  } else {
    lines.push(`🕒 وضعية الحلاقين ${targetGroup.dayLabel} (${targetGroup.date}) مع ${specificHour}:`);
    if (freeAtSlot.length > 0) {
      lines.push(`✅ متاحين وخاويين مع ${specificHour}: ${freeAtSlot.map((r) => r.barberName).join(' • ')}`);
    } else {
      lines.push(`❌ ما كاين حتى حلاق خاوي فـ ${specificHour} بالضبط.`);
    }
    if (busyAtSlot.length > 0) {
      const busyDesc = busyAtSlot
        .map(({ row, reason }) => {
          const tag =
            reason === 'off' ? 'في راحة' : reason === 'booked' ? 'محجوز' : reason === 'full' ? 'ممتلئ' : 'غير متاح';
          return `${row.barberName} (${tag})`;
        })
        .join(' • ');
      lines.push(`⏳ مشغولين/عامرين فهاد الساعة: ${busyDesc}`);
    }
  }

  const nearbyAlts = findNearestOpenSlotsAround(targetGroup.items, specificHour, 4);
  if (nearbyAlts.length > 0) {
    const altsFormatted = nearbyAlts
      .map((alt) => `${alt.slot} (${alt.barberNames.slice(0, 3).join('، ')})`)
      .join(' • ');
    lines.push(
      lang === 'fr'
        ? `⚡ Créneaux proches disponibles : ${altsFormatted}`
        : lang === 'en'
        ? `⚡ Nearby open alternatives: ${altsFormatted}`
        : lang === 'es'
        ? `⚡ Alternativas cercanas libres: ${altsFormatted}`
        : `⚡ أوقات قريبة خاوية بديلة: ${altsFormatted}`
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
      ['بروتين', 'كيراتين', 'سوان بروتين', 'proteine', 'protein', 'protin', 'brutine', 'soin proteine', 'keratine', 'keratin', 'ⴰⴱⵔⵓⵜⵉⵏ'],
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
    m.includes('would you like anouar') ||
    m.includes('prefieres atenderte con') ||
    m.includes('que barbero') ||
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
  const q = extractOwnTicketOrPhoneQuery(rawMessage);
  return Boolean(q.ticketCode || q.fullPhoneCanonical || (q.hasTrackingKeyword && !includesAny(normalizeAssistantText(rawMessage), ['كيفاش نحجز', 'comment reserver', 'how to book'], normalizeArabiziText(rawMessage))) || q.hasPartialPhone);
}

function formatBookingStatusLabel(status: AppointmentBooking['status'], lang: Language): string {
  const map: Record<AppointmentBooking['status'], { ar: string; fr: string; en: string; es: string }> = {
    pending: { ar: 'قيد المراجعة ⏳', fr: 'En attente ⏳', en: 'Pending ⏳', es: 'Pendiente ⏳' },
    pending_quote: {
      ar: 'بانتظار تحديد السعر ⏳',
      fr: 'Devis en attente ⏳',
      en: 'Quote pending ⏳',
      es: 'Presupuesto pendiente ⏳',
    },
    flexible_pending: {
      ar: 'وقت مرن (بانتظار تحديد الساعة) 🕒',
      fr: 'Horaire flexible en attente 🕒',
      en: 'Flexible time pending 🕒',
      es: 'Horario flexible pendiente 🕒',
    },
    confirmed: { ar: 'مؤكد ✅', fr: 'Confirmé ✅', en: 'Confirmed ✅', es: 'Confirmado ✅' },
    rescheduled: {
      ar: 'اقتراح توقيت جديد 🔄',
      fr: 'Nouvel horaire proposé 🔄',
      en: 'Reschedule proposed 🔄',
      es: 'Reprogramación propuesta 🔄',
    },
    completed: { ar: 'مكتمل 🎉', fr: 'Terminé 🎉', en: 'Completed 🎉', es: 'Completado 🎉' },
    cancelled: { ar: 'ملغى ❌', fr: 'Annulé ❌', en: 'Cancelled ❌', es: 'Cancelado ❌' },
    rejected: { ar: 'مرفوض ❌', fr: 'Refusé ❌', en: 'Declined ❌', es: 'Rechazado ❌' },
    no_show: { ar: 'عدم الحضور ⚠️', fr: 'Absence ⚠️', en: 'No-show ⚠️', es: 'No presentado ⚠️' },
  };
  const entry = map[status] || map.pending;
  if (lang === 'fr') return entry.fr;
  if (lang === 'en') return entry.en;
  if (lang === 'es') return entry.es;
  return entry.ar;
}

export function buildOwnTicketTrackingReply(
  rawMessage: string,
  lang: Language,
  bookings: AppointmentBooking[]
): { handled: boolean; reply: string; matchedCount: number; guardrailBlocked?: boolean } {
  if (isSensitiveClientQuery(rawMessage)) {
    return { handled: true, reply: getClientPrivacyRefusal(lang), matchedCount: 0, guardrailBlocked: true };
  }

  const parsed = extractOwnTicketOrPhoneQuery(rawMessage);
  if (!parsed.ticketCode && !parsed.fullPhoneCanonical && !parsed.hasPartialPhone && !parsed.hasTrackingKeyword) {
    return { handled: false, reply: '', matchedCount: 0 };
  }

  // Block partial phone enumeration (< 9 canonical digits)
  if (!parsed.ticketCode && !parsed.fullPhoneCanonical && parsed.hasPartialPhone) {
    return {
      handled: true,
      matchedCount: 0,
      reply:
        lang === 'fr'
          ? '🔒 Pour protéger votre confidentialité, merci de saisir votre numéro de ticket complet (ex : #SB-7328) ou votre numéro de téléphone marocain complet à 10 chiffres (ex : 06XXXXXXXX).'
          : lang === 'en'
          ? '🔒 For privacy protection, please enter your full ticket number (e.g. #SB-7328) or complete 10-digit Moroccan phone number (e.g. 06XXXXXXXX).'
          : lang === 'es'
          ? '🔒 Por privacidad, introduce tu número de ticket completo (ej: #SB-7328) o tu teléfono marroquí completo de 10 dígitos.'
          : '🔒 حمايةً للخصوصية، المرجو إدخال رقم التذكرة كامل (مثلاً: #SB-7328) أو رقم هاتفك المغربي كامل من 10 أرقام (مثلاً: 06XXXXXXXX) باش نقدر نطلع ليك غير الموعد ديالك.',
    };
  }

  // User asked how/to track without giving a code or phone yet
  if (!parsed.ticketCode && !parsed.fullPhoneCanonical) {
    return {
      handled: true,
      matchedCount: 0,
      reply:
        lang === 'fr'
          ? '🔎 Pour suivre votre réservation ici, envoyez simplement votre numéro de ticket (ex : #SB-7328) ou votre numéro de téléphone complet (06XXXXXXXX).\n\nVous pouvez aussi utiliser le bouton « Suivre mon RDV » sur la page.'
          : lang === 'en'
          ? '🔎 To check your booking status right here, reply with your ticket number (e.g. #SB-7328) or your full phone number (06XXXXXXXX).\n\nYou can also use the "Track My Booking" button on the main page.'
          : lang === 'es'
          ? '🔎 Para consultar tu cita aquí, envía tu número de ticket (ej: #SB-7328) o tu teléfono completo (06XXXXXXXX).'
          : '🔎 باش تتبع الموعد ديالك هنا نيشان، اكتب ليا رقم التذكرة ديالك (مثلاً #SB-7328) ولا رقم الهاتف ديالك كامل (06XXXXXXXX).\n\nوتقدر كذلك تضغط على زر «تتبع موعدي» في الصفحة الرئيسية.',
    };
  }

  let matched: AppointmentBooking[] = [];
  if (parsed.ticketCode) {
    const cleanInput = cleanTicketCodeLocal(parsed.ticketCode);
    const hit = bookings.find((b) => cleanTicketCodeLocal(b.ticketNumber) === cleanInput);
    if (hit) matched = [hit];
  } else if (parsed.fullPhoneCanonical) {
    matched = bookings
      .filter((b) => normalizeMoroccanPhoneLocal(b.clientPhone) === parsed.fullPhoneCanonical)
      .slice(0, 3);
  }

  if (matched.length === 0) {
    return {
      handled: true,
      matchedCount: 0,
      reply:
        lang === 'fr'
          ? '🔎 Aucune réservation trouvée avec ce numéro de ticket ou ce téléphone. Vérifiez la saisie (ex : #SB-7328 ou 06XXXXXXXX), ou utilisez « Réserver maintenant ».'
          : lang === 'en'
          ? '🔎 No booking was found matching that ticket number or phone number. Double-check your code (e.g. #SB-7328 or 06XXXXXXXX), or tap "Book Now".'
          : lang === 'es'
          ? '🔎 No encontramos ninguna reserva con ese ticket o teléfono. Verifica los datos o pulsa "Reservar ahora".'
          : '🔎 ما لقيت حتى حجز مطابق لهاد رقم التذكرة أو رقم الهاتف. تأكد من الرقم (مثلاً #SB-7328 أو 06XXXXXXXX) ولا اضغط على «احجز موعد الآن» لحجز موعد جديد.',
    };
  }

  // Strictly client-safe summary (zero raw clientPhone, zero other clients' names, zero internal notes)
  const blocks = matched.map((b) => {
    const statusLabel = formatBookingStatusLabel(b.status, lang);
    const servicesTxt =
      b.cartItemsSummary ||
      (Array.isArray(b.services) && b.services.length > 0
        ? b.services
            .map((s) => (lang === 'es' ? s.name?.es || s.name?.fr : s.name?.[lang]) || s.name?.ar || s.name?.fr || s.id)
            .filter(Boolean)
            .join(' + ')
        : '—');
    const timeDisplay =
      b.status === 'rescheduled' && b.rescheduledTo
        ? `${b.rescheduledTo.date} • ${b.rescheduledTo.time}`
        : b.status === 'flexible_pending' || b.isFlexibleTime
        ? lang === 'fr'
          ? `${b.date} (Horaire flexible${b.preferredTimeHint ? ` ~ ${b.preferredTimeHint}` : ''})`
          : lang === 'en'
          ? `${b.date} (Flexible time${b.preferredTimeHint ? ` ~ ${b.preferredTimeHint}` : ''})`
          : `${b.date} (توقيت مرن${b.preferredTimeHint ? ` ~ ${b.preferredTimeHint}` : ''})`
        : `${b.date} • ${b.timeSlot}`;

    if (lang === 'fr') {
      return [
        `🎫 Ticket ${b.ticketNumber} — ${statusLabel}`,
        `• Barbier : ${b.barberName}`,
        `• Date & Heure : ${timeDisplay}`,
        `• Prestations : ${servicesTxt} (${b.finalTotalMAD} MAD • ~${b.totalDurationMinutes} min)`,
      ].join('\n');
    }
    if (lang === 'en') {
      return [
        `🎫 Ticket ${b.ticketNumber} — ${statusLabel}`,
        `• Barber: ${b.barberName}`,
        `• Date & Time: ${timeDisplay}`,
        `• Services: ${servicesTxt} (${b.finalTotalMAD} MAD • ~${b.totalDurationMinutes} min)`,
      ].join('\n');
    }
    if (lang === 'es') {
      return [
        `🎫 Ticket ${b.ticketNumber} — ${statusLabel}`,
        `• Barbero: ${b.barberName}`,
        `• Fecha y hora: ${timeDisplay}`,
        `• Servicios: ${servicesTxt} (${b.finalTotalMAD} MAD • ~${b.totalDurationMinutes} min)`,
      ].join('\n');
    }
    return [
      `🎫 التذكرة ${b.ticketNumber} — ${statusLabel}`,
      `• الحلاق: ${b.barberName}`,
      `• اليوم والساعة: ${timeDisplay}`,
      `• الخدمات: ${servicesTxt} (${b.finalTotalMAD} درهم • ~${b.totalDurationMinutes} دقيقة)`,
    ].join('\n');
  });

  const footer =
    lang === 'fr'
      ? '⏰ Merci d’arriver 5 à 10 minutes avant votre tour. Pour télécharger la carte ou modifier le RDV, ouvrez « Suivre mon RDV » sur la page.'
      : lang === 'en'
      ? '⏰ Please arrive 5–10 minutes early so your turn stays right on schedule. Use "Track My Booking" on the page if you need to download or update your ticket.'
      : lang === 'es'
      ? '⏰ Llega 5–10 minutos antes de tu cita. Puedes usar "Seguir mi cita" en la página para más opciones.'
      : '⏰ المرجو الحضور قبل الموعد بـ 5–10 دقائق لاحترام الدور. وتقدر تستعمل زر «تتبع موعدي» في الصفحة لتحميل التذكرة أو تأكيد/تعديل الموعد.';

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
  const hasLetters = /[\u0600-\u06FFa-zA-Z\u2D30-\u2D7F]/.test(norm);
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
    m.includes('ⵓⵔ ⴼⵀⵉⵎⵖ')
  );
}

function buildGuidedStep1Reply(
  lang: Language,
  rawMessage: string,
  recentAssistantTexts: string[]
): string {
  if (lang === 'fr') {
    return pickVariedTemplate(
      [
        'Bienvenue chez Salon Boumlik ! Vous êtes au bon endroit pour votre confort.\n\nSouhaitez-vous réserver avec Anouar, Mounir, Lahcen ou Hassan ?',
        'Avec plaisir ! Vous êtes au bon endroit.\n\nQuel barbier préférez-vous : Anouar, Mounir, Lahcen ou Hassan ?',
      ],
      rawMessage,
      recentAssistantTexts
    );
  }
  if (lang === 'en') {
    return pickVariedTemplate(
      [
        "Welcome to Salon Boumlik! You're in the right place for a comfortable cut.\n\nWould you like Anouar, Mounir, Lahcen, or Hassan?",
        "Glad to help! You've come to the right spot.\n\nWhich barber do you prefer: Anouar, Mounir, Lahcen, or Hassan?",
      ],
      rawMessage,
      recentAssistantTexts
    );
  }
  if (lang === 'es') {
    return '¡Bienvenido a Salon Boumlik! Estás en el lugar indicado.\n\n¿Prefieres atenderte con Anouar, Mounir, Lahcen o Hassan?';
  }
  if (lang === 'amz') {
    return 'ⵎⵔⵃⴱⴰ ⴳ ⵙⴰⵍⵓⵏ ⴱⵓⵎⵍⵉⴽ! ⵜⵓⵙⵉⴷ ⵙ ⵓⴷⵖⴰⵔ ⵉⵖⵓⴷⴰⵏ 😊\n\nⵎⴰⵏ ⴰⵎⴽⵔⴰⴹ ⵜⵔⵉⴷ: ⴰⵏⵡⴰⵔ, ⵎⵓⵏⵉⵔ, ⵍⴰⵃⵙⵏ ⵏⵖ ⵃⴰⵙⴰⵏ?';
  }
  return pickVariedTemplate(
    [
      'مرحباً بك، راك جيتي للبلاصة المناسبة فين تلقى راحتك! 😊\n\nواش بغيتي تحسن عند أنور ولا منير ولا لحسن ولا حسن؟',
      'أهلاً بك خويا، راك جيتي للبلاصة المناسبة فين تلقى راحتك! 💈\n\nواش بغيتي تحسن عند أنور ولا منير ولا لحسن ولا حسن؟',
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
  if (lang === 'es') {
    return `Excelente elección con ${barber.name} 👌\n\n¿Qué servicio prefieres: Corte, Barba, Corte + Barba o Proteína?`;
  }
  if (lang === 'amz') {
    return `ⴰⵙⵜⴰⵢ ⵉⵖⵓⴷⴰⵏ ⴰⴽⴷ ${barber.name} 👌\n\nⵎⴰⵜⵜⴰ ⵜⴰⵏⴰⴼⵓⵜ ⵜⵔⵉⴷ: ⵜⴰⴽⵔⴹⴰ, ⵜⴰⵎⴰⵔⵜ, ⵜⴰⴽⵔⴹⴰ + ⵜⴰⵎⴰⵔⵜ ⵏⵖ ⴰⴱⵔⵓⵜⵉⵏ?`;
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

  const hairSrv = findSrv(['حسانه', 'حلاقه', 'coupe', 'haircut', 'corte', 'ⵜⴰⴽⵔⴹⴰ']);
  const beardSrv = findSrv(['لحيه', 'طراساج', 'barbe', 'beard', 'barba', 'ⵜⴰⵎⴰⵔⵜ']);
  const proteinSrv = findSrv(['بروتين', 'كيراتين', 'proteine', 'protein', 'keratin', 'ⴰⴱⵔⵓⵜⵉⵏ']);

  let label = '';
  let priceText = '';
  let durationText = '';

  if (serviceKey === 'combo') {
    const comboBundle = ctx.bundles.find((b) => {
      const bNorm = normalizeAssistantText(b.label);
      return (
        (bNorm.includes('حسان') || bNorm.includes('coupe') || bNorm.includes('hair') || bNorm.includes('ⵜⴰⴽⵔⴹⴰ')) &&
        (bNorm.includes('لحي') || bNorm.includes('طراس') || bNorm.includes('barb') || bNorm.includes('beard') || bNorm.includes('ⵜⴰⵎⴰⵔⵜ'))
      );
    });
    label =
      lang === 'fr'
        ? 'Coupe + Barbe'
        : lang === 'en'
        ? 'Haircut + Beard'
        : lang === 'es'
        ? 'Corte + Barba'
        : lang === 'amz'
        ? 'ⵜⴰⴽⵔⴹⴰ + ⵜⴰⵎⴰⵔⵜ'
        : 'حسانة + طراساج اللحية';
    if (comboBundle) {
      priceText = `${comboBundle.priceMAD} MAD`;
    } else if (hairSrv && beardSrv) {
      priceText = `${hairSrv.priceMAD + beardSrv.priceMAD} MAD`;
      durationText = `~${hairSrv.durationMinutes + beardSrv.durationMinutes} min`;
    }
  } else if (serviceKey === 'protein') {
    label = proteinSrv
      ? proteinSrv.name
      : lang === 'fr'
      ? 'Soin Protéine'
      : lang === 'en'
      ? 'Protein Hair Care'
      : lang === 'es'
      ? 'Proteína'
      : lang === 'amz'
      ? 'ⴰⴱⵔⵓⵜⵉⵏ'
      : 'بروتين للشعر';
    if (proteinSrv) {
      priceText = `${proteinSrv.priceMAD} MAD`;
      durationText = `~${proteinSrv.durationMinutes} min`;
    }
  } else if (serviceKey === 'beard') {
    label = beardSrv
      ? beardSrv.name
      : lang === 'fr'
      ? 'Traçage Barbe'
      : lang === 'en'
      ? 'Beard Trim & Line-up'
      : lang === 'es'
      ? 'Barba'
      : lang === 'amz'
      ? 'ⵜⴰⵎⴰⵔⵜ'
      : 'طراساج اللحية';
    if (beardSrv) {
      priceText = `${beardSrv.priceMAD} MAD`;
      durationText = `~${beardSrv.durationMinutes} min`;
    }
  } else {
    label = hairSrv
      ? hairSrv.name
      : lang === 'fr'
      ? 'Coupe Homme'
      : lang === 'en'
      ? 'Haircut'
      : lang === 'es'
      ? 'Corte'
      : lang === 'amz'
      ? 'ⵜⴰⴽⵔⴹⴰ'
      : 'حسانة';
    if (hairSrv) {
      priceText = `${hairSrv.priceMAD} MAD`;
      durationText = `~${hairSrv.durationMinutes} min`;
    }
  }

  const meta = [priceText, durationText].filter(Boolean).join(' • ');
  return meta ? `${label} (${meta})` : label;
}

function buildArrivalReminder(lang: Language): string {
  if (lang === 'fr') return 'Merci d’arriver 5 à 10 min avant le rendez-vous pour respecter l’ordre de passage.';
  if (lang === 'en') return 'Please arrive 5–10 minutes early to keep appointments running smoothly.';
  if (lang === 'es') return 'Por favor llega 5–10 minutos antes para respetar tu turno.';
  if (lang === 'amz') return 'ⵜⵜⵅⵉⵍⴽ ⴰⵛⴽ-ⴷ 5–10 ⵏ ⵜⵓⵙⴷⵉⴷⵉⵏ ⴷⴰⵜ ⵓⵣⵎⵣ ⵏⵏⴽ.';
  return 'يُرجى الحضور 5–10 دقائق قبل الموعد للحفاظ على انضباط الدور.';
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
  if (lang === 'es') {
    const reply = [
      `📋 Resumen previo a la reserva:`,
      `• Barbero: ${barber.name}`,
      `• Servicio: ${srvSummary}`,
      firstOpenSlot ? `• Próximo turno libre: ⚡ ${firstOpenDayLabel} a las ${firstOpenSlot}` : '',
      `• ⏰ ${arrivalReminder}`,
      '',
      '🕒 Próximos turnos:',
      ...(slotLines.length > 0 ? slotLines : ['• Pulsa "Reservar ahora" para ver el calendario completo.']),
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

  // Check Guided Interactive Haircut Flow first (Step 1 Barber -> Step 2 Service -> Step 3 Result)
  const guided = resolveGuidedStage(rawMessage, history, ctx.barbers);
  if (guided.stage === 'step1_barber') {
    return { reply: buildGuidedStep1Reply(lang, rawMessage, recentAssistantTexts) };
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
  const contextBarber =
    directBarber || (isShortFollowUp ? findBarberFromHistory(history, ctx.barbers) : null);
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
        : lang === 'es'
        ? [
            '🔒 Por privacidad, no compartimos números personales. Usa "WhatsApp" o "Reservar ahora" abajo para contactar o reservar.',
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
        : lang === 'es'
        ? [
            `📍 Dirección: ${ctx.shop.address}\n🗺️ Usa el botón de Maps abajo para abrir la ruta.`,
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
          lang === 'fr'
            ? `📅 Le lundi est fermé sur le planning actuel. ${ctx.shop.hoursSummary}`
            : lang === 'en'
            ? `📅 Monday is currently closed on the schedule. ${ctx.shop.hoursSummary}`
            : `📅 يوم الإثنين مسدود فالتوقيت الحالي. ${ctx.shop.hoursSummary}`
        );
      } else if (isMondayOpenBySchedule) {
        sections.push(buildAvailabilitySummary(dayScope, ctx, lang, specificHour, false));
      } else {
        const timetable =
          lang === 'fr'
            ? `🕒 Horaires : ${ctx.shop.hoursSummary}`
            : lang === 'en'
            ? `🕒 Hours: ${ctx.shop.hoursSummary}`
            : lang === 'es'
            ? `🕒 Horarios: ${ctx.shop.hoursSummary}`
            : `🕒 التوقيت: ${ctx.shop.hoursSummary}`;
        sections.push(timetable);
      }
    } else {
      const timetable =
        lang === 'fr'
          ? `🕒 Horaires : ${ctx.shop.hoursSummary}`
          : lang === 'en'
          ? `🕒 Hours: ${ctx.shop.hoursSummary}`
          : lang === 'es'
          ? `🕒 Horarios: ${ctx.shop.hoursSummary}`
          : `🕒 التوقيت: ${ctx.shop.hoursSummary}`;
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
        ? lang === 'fr'
          ? '💈 État actuel au salon (barbiers libres vs occupés) :'
          : lang === 'en'
          ? '💈 Current shop status (free vs. busy barbers):'
          : lang === 'es'
          ? '💈 Estado actual en la barbería (libres vs ocupados):'
          : '💈 وضعية الحلاقين فالمحل (شكون خاوي مقابل شكون عامر/مشغول):'
        : lang === 'fr'
        ? '🕒 Disponibilités (Libres vs Réservés) :'
        : lang === 'en'
        ? '🕒 Live Slots (Open vs. Booked):'
        : lang === 'es'
        ? '🕒 Turnos (Libres vs Ocupados):'
        : '🕒 الأوقات الخاوية مقابل المحجوزة:';
      sections.push([liveShopStatus, `${heading}\n${availBlock}`].filter(Boolean).join('\n\n'));
    }
  }

  if (asksTeam && !contextBarber && ctx.barbers.length > 0) {
    const teamLines = ctx.barbers.map((b) => `• ${b.name} — ${b.specialty}`).join('\n');
    sections.push(
      lang === 'fr'
        ? `💈 L’équipe Salon Boumlik :\n${teamLines}`
        : lang === 'en'
        ? `💈 Salon Boumlik Barber Team:\n${teamLines}`
        : `💈 فريق الحلاقين في صالون بومليك:\n${teamLines}`
    );
  }

  if (asksPrices && ctx.services.length > 0) {
    if (specificServiceCheck.matched) {
      const specificSrv = specificServiceCheck.matched;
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
        lang === 'fr'
          ? `💈 ${specificSrv.name} : ${specificSrv.priceMAD} MAD (~${specificSrv.durationMinutes} min)\n${specificSrv.description}${bundleNote ? `\n\n🎁 Pack avantageux :\n${bundleNote}` : ''}`
          : lang === 'en'
          ? `💈 ${specificSrv.name}: ${specificSrv.priceMAD} MAD (~${specificSrv.durationMinutes} min)\n${specificSrv.description}${bundleNote ? `\n\n🎁 Bundle option:\n${bundleNote}` : ''}`
          : lang === 'es'
          ? `💈 ${specificSrv.name}: ${specificSrv.priceMAD} MAD (~${specificSrv.durationMinutes} min)\n${specificSrv.description}${bundleNote ? `\n\n🎁 Pack recomendado:\n${bundleNote}` : ''}`
          : lang === 'amz'
          ? `💈 ${specificSrv.name}: ${specificSrv.priceMAD} MAD (~${specificSrv.durationMinutes} min)\n${specificSrv.description}${bundleNote ? `\n\n🎁 ⴰⵙⵏⴼⵍ ⵉⵖⵓⴷⴰⵏ:\n${bundleNote}` : ''}`
          : `💈 ${specificSrv.name}: ${specificSrv.priceMAD} درهم (~${specificSrv.durationMinutes} دقيقة)\n${specificSrv.description}${bundleNote ? `\n\n🎁 باقة اقتصادية مناسبة:\n${bundleNote}` : ''}`
      );
    } else if (specificServiceCheck.askedUnlistedColoring) {
      const srvList = ctx.services
        .slice(0, 6)
        .map((s) => `• ${s.name}: ${s.priceMAD} MAD`)
        .join('\n');
      sections.push(
        lang === 'fr'
          ? `ℹ️ La coloration n’est pas listée actuellement dans le menu en ligne. Voici nos prestations disponibles (ou confirmez par WhatsApp) :\n${srvList}`
          : lang === 'en'
          ? `ℹ️ Hair coloring is not currently listed in the online menu. Available services are:\n${srvList}`
          : lang === 'es'
          ? `ℹ️ La coloración no aparece actualmente en el menú en línea. Servicios disponibles:\n${srvList}`
          : `ℹ️ خدمة الصباغة ما كايناش حالياً ضمن القائمة المعلنة في الموقع (تقدر تأكد مباشرة عبر زر «WhatsApp» التحت). ها هي الخدمات والأثمنة المتوفرة دابا:\n${srvList}`
      );
    } else {
      const srvList = ctx.services
        .map((s) => `• ${s.name}: ${s.priceMAD} MAD (~${s.durationMinutes} min)`)
        .join('\n');
      const bundleList =
        ctx.bundles.length > 0
          ? ctx.bundles.map((b) => `• ${b.label}: ${b.priceMAD} MAD`).join('\n')
          : '';

      sections.push(
        lang === 'fr'
          ? `💈 Prestations & Tarifs :\n${srvList}${bundleList ? `\n\n🎁 Packs :\n${bundleList}` : ''}`
          : lang === 'en'
          ? `💈 Services & Pricing:\n${srvList}${bundleList ? `\n\n🎁 Bundles:\n${bundleList}` : ''}`
          : lang === 'es'
          ? `💈 Servicios y Precios:\n${srvList}${bundleList ? `\n\n🎁 Packs:\n${bundleList}` : ''}`
          : lang === 'amz'
          ? `💈 ⵜⵉⵏⴰⴼⵓⵜⵉⵏ ⴷ ⵉⵜⵉⴳⵏ:\n${srvList}${bundleList ? `\n\n🎁 ⵉⵙⵏⴼⵍⵏ:\n${bundleList}` : ''}`
          : `💈 قائمة الخدمات والأثمنة في صالون بومليك:\n${srvList}${bundleList ? `\n\n🎁 الباقات المتوفرة:\n${bundleList}` : ''}`
      );
    }
  }

  if (asksHaircut && !asksNumberOrContact && !specificServiceCheck.matched && !specificServiceCheck.askedUnlistedColoring) {
    sections.push(buildHaircutAdvice(rawMessage, norm, aNorm, ctx, lang, recentAssistantTexts));
  }

  if (asksBookingFlow && !shouldShowBarberAvailability) {
    sections.push(
      lang === 'fr'
        ? '✅ Pour réserver en ligne : appuyez sur « Réserver maintenant », choisissez votre barbier, vos prestations, la date et l’heure libre. Vous recevrez un numéro de ticket pour suivre votre tour en direct.'
        : lang === 'en'
        ? '✅ To book online: tap "Book Now", select your barber, desired services, date, and an open time slot. You will get a ticket number to track your booking live.'
        : lang === 'es'
        ? '✅ Para reservar en línea: pulsa "Reservar ahora", elige tu barbero, servicios, fecha y hora disponible. Recibirás un número de ticket para seguir tu turno.'
        : '✅ طريقة الحجز عبر الموقع: اضغط على «احجز موعد الآن»، اختر الحلاق، الخدمات، اليوم والساعة الخاوية لي تناسبك، ثم أكد الحجز. غيوصلك رقم تذكرة لتتبع نوبتك مباشرة من زر «تتبع موعدي».'
    );
  }

  if (asksWifiOrLoyalty) {
    sections.push(
      lang === 'fr'
        ? `✨ Infos pratiques :\n• Wi-Fi clients au salon : @SalonBoumlik (mot de passe : @SalonBoumlik)\n• Instagram : ${ctx.shop.instagram}\n• Fidélité : après 5 réservations terminées avec votre numéro, un avantage fidélité (-50% ou service offert) est appliqué.`
        : lang === 'en'
        ? `✨ Helpful shop info:\n• Client Wi-Fi inside the salon: @SalonBoumlik (password: @SalonBoumlik)\n• Instagram: ${ctx.shop.instagram}\n• Loyalty: every 5 completed bookings with your phone earns a loyalty reward.`
        : `✨ معلومات مفيدة للزبناء:\n• شبكة الواي فاي داخل الصالون: @SalonBoumlik (كلمة السر: @SalonBoumlik)\n• إنستغرام: ${ctx.shop.instagram}\n• برنامج الولاء: كل 5 حجوزات مكتملة برقم الهاتف كتمنحك هدية أو خصم 50% وفق إعدادات الصالون.`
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
    ['انور', 'anouar', 'anwar', 'ⴰⵏⵡⴰⵔ'],
    ['منير', 'mounir', 'munir', 'ⵎⵓⵏⵉⵔ'],
    ['لحسن', 'lahcen', 'lahsen', 'ⵍⴰⵃⵙⵏ'],
    ['حسن', 'hassan', 'hasan', 'ⵃⴰⵙⴰⵏ'],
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
  // Guided Step 1: Assistant just asked which barber -> render clickable barber choices!
  if (isStep1BarberPromptText(lastReplyText)) {
    const barberChips = getOrderedBarberChoiceChips(ctx.barbers, lang);
    if (barberChips.length > 0) {
      return barberChips;
    }
  }

  // Guided Step 2: Assistant just asked which service -> render clickable service choices!
  if (isStep2ServicePromptText(lastReplyText)) {
    return getGuidedServiceChoiceChips(lang);
  }

  // Unclear / Didn't understand reply -> render clear "Did you mean?" clickable topics!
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

  const bookLabel =
    lang === 'fr'
      ? 'Réserver maintenant'
      : lang === 'en'
      ? 'Book Now'
      : lang === 'es'
      ? 'Reservar ahora'
      : 'احجز موعد الآن';
  const mapsLabel =
    lang === 'fr'
      ? 'Itinéraire Maps'
      : lang === 'en'
      ? 'Google Maps Directions'
      : lang === 'es'
      ? 'Cómo llegar (Maps)'
      : 'الاتجاهات على الخريطة';
  const haircutChip: FollowUpChipAction = {
    type: 'ask',
    label:
      lang === 'fr'
        ? 'Je veux une coupe ✂️'
        : lang === 'en'
        ? 'Get a haircut ✂️'
        : lang === 'es'
        ? 'Quiero un corte ✂️'
        : 'بغيت نحسن ✂️',
    prompt:
      lang === 'fr'
        ? 'Je veux une coupe'
        : lang === 'en'
        ? 'I want a haircut'
        : lang === 'es'
        ? 'Quiero un corte'
        : 'بغيت نحسن',
  };
  const quietTimeChip: FollowUpChipAction = {
    type: 'ask',
    label:
      lang === 'fr'
        ? 'Meilleur moment calme ?'
        : lang === 'en'
        ? 'Quietest hours?'
        : lang === 'es'
        ? '¿Hora más tranquila?'
        : 'أحسن وقت بلا زحام؟',
    prompt:
      lang === 'fr'
        ? 'Quel est le meilleur moment calme pour passer ?'
        : lang === 'en'
        ? 'What are the quietest hours to visit?'
        : lang === 'es'
        ? '¿Cuál es la mejor hora tranquila para ir?'
        : 'شنو أحسن وقت نجي فيه بلا زحام؟',
  };
  const pricesChip: FollowUpChipAction = {
    type: 'ask',
    label:
      lang === 'fr'
        ? 'Services & tarifs ?'
        : lang === 'en'
        ? 'Prices & services?'
        : lang === 'es'
        ? 'Servicios y precios'
        : 'الخدمات والأثمنة؟',
    prompt:
      lang === 'fr'
        ? 'Quels sont vos services et tarifs ?'
        : lang === 'en'
        ? 'What are your services and prices?'
        : lang === 'es'
        ? '¿Cuáles son los servicios y precios?'
        : 'شنو الخدمات والأثمنة المتوفرة؟',
  };
  const hoursChip: FollowUpChipAction = {
    type: 'ask',
    label:
      lang === 'fr'
        ? 'Horaires aujourd’hui ?'
        : lang === 'en'
        ? 'Hours today?'
        : lang === 'es'
        ? '¿Horarios hoy?'
        : 'أوقات العمل اليوم؟',
    prompt:
      lang === 'fr'
        ? 'Quels sont vos horaires d’ouverture ?'
        : lang === 'en'
        ? 'What are your opening hours?'
        : lang === 'es'
        ? '¿Cuál es el horario de apertura?'
        : 'شنو أوقات العمل؟',
  };
  const openSlotsTodayChip: FollowUpChipAction = {
    type: 'ask',
    label:
      lang === 'fr'
        ? 'Créneaux libres aujourd’hui ?'
        : lang === 'en'
        ? 'Open slots today?'
        : lang === 'es'
        ? '¿Turnos libres hoy?'
        : 'الأوقات الخاوية اليوم؟',
    prompt:
      lang === 'fr'
        ? 'Quels sont les créneaux disponibles aujourd’hui ?'
        : lang === 'en'
        ? 'What open slots are available today?'
        : lang === 'es'
        ? '¿Qué turnos hay libres hoy?'
        : 'شنو الأوقات المتاحة اليوم؟',
  };
  const styleTabChip: FollowUpChipAction = {
    type: 'open_style',
    label:
      lang === 'fr'
        ? 'Conseiller Coupe'
        : lang === 'en'
        ? 'Haircut Advisor'
        : lang === 'es'
        ? 'Asesor de Corte'
        : 'مستشار القصة والستايل',
  };

  const universalFallbackPool: FollowUpChipAction[] = [
    { type: 'open_booking', label: bookLabel, ...(options?.preBookingSummary ? { preBookingSummary: options.preBookingSummary } : {}) },
    { type: 'open_maps', label: mapsLabel },
    styleTabChip,
    quietTimeChip,
  ];

  // Context-aware follow-up chips for short everyday reactions ("اه", "ييه", "لا", "أوهو", "la", "oho", "wakha", "safi", "mzyan")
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
            label:
              lang === 'fr'
                ? `Réserver avec ${shortHist}`
                : lang === 'en'
                ? `Book with ${shortHist}`
                : lang === 'es'
                ? `Reservar con ${shortHist}`
                : `احجز عند ${shortHist}`,
            ...(options?.preBookingSummary ? { preBookingSummary: options.preBookingSummary } : {}),
          },
        ];
        if (altBarber) {
          const shortAlt = altBarber.name.split(' ')[0];
          chips.push({
            type: 'ask',
            label:
              lang === 'fr'
                ? `Créneaux de ${shortAlt}`
                : lang === 'en'
                ? `Check ${shortAlt}'s slots`
                : lang === 'es'
                ? `Turnos de ${shortAlt}`
                : lang === 'amz'
                ? `ⵉⵣⵎⴰⵣ ⵏ ${shortAlt}`
                : `أوقات ${shortAlt}؟`,
            prompt:
              lang === 'fr'
                ? `Quels sont les créneaux disponibles de ${altBarber.name} ?`
                : lang === 'en'
                ? `What open slots does ${altBarber.name} have?`
                : lang === 'es'
                ? `¿Qué turnos disponibles tiene ${altBarber.name}?`
                : `شنو الأوقات المتاحة عند ${altBarber.name}؟`,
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

    // shortReaction === 'negation' -> surface helpful alternative choices (services, different time, or other barber)
    const slotsTomorrowChip: FollowUpChipAction = {
      type: 'ask',
      label:
        lang === 'fr'
          ? 'Créneaux demain ?'
          : lang === 'en'
          ? 'Slots tomorrow?'
          : lang === 'es'
          ? '¿Turnos mañana?'
          : 'أوقات غداً؟',
      prompt:
        lang === 'fr'
          ? 'Quels sont les créneaux libres demain ?'
          : lang === 'en'
          ? 'What open slots are available tomorrow?'
          : lang === 'es'
          ? '¿Qué turnos libres hay mañana?'
          : 'شنو الأوقات الخاوية غداً؟',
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
          label:
            lang === 'fr'
              ? `Voir ${shortAlt}`
              : lang === 'en'
              ? `Try ${shortAlt}`
              : lang === 'es'
              ? `Ver ${shortAlt}`
              : lang === 'amz'
              ? `ⵉⵣⵎⴰⵣ ⵏ ${shortAlt}`
              : `شوف أوقات ${shortAlt}`,
          prompt:
            lang === 'fr'
              ? `Quels sont les créneaux disponibles de ${altBarber.name} ?`
              : lang === 'en'
              ? `What open slots does ${altBarber.name} have?`
              : lang === 'es'
              ? `¿Qué turnos disponibles tiene ${altBarber.name}?`
              : `شنو الأوقات المتاحة عند ${altBarber.name}؟`,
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

  // 0) Own-ticket tracking reply -> Book new appointment + Directions + Hours (never repeat tracking!)
  if (isTicketTrackingTopic) {
    return filterNonRepeatingChips(
      [
        { type: 'open_booking', label: bookLabel },
        { type: 'open_maps', label: mapsLabel },
        hoursChip,
      ],
      lastUserMessage,
      history,
      universalFallbackPool
    );
  }

  // 1) Privacy / Phone query -> Book Now + Haircut flow + Location & Hours
  if (isPrivacyPhoneNotice) {
    return filterNonRepeatingChips(
      [
        { type: 'open_booking', label: bookLabel },
        haircutChip,
        {
          type: 'ask',
          label:
            lang === 'fr'
              ? 'Adresse & horaires ?'
              : lang === 'en'
              ? 'Location & hours?'
              : lang === 'es'
              ? '¿Ubicación y horarios?'
              : 'العنوان وأوقات العمل؟',
          prompt:
            lang === 'fr'
              ? 'Où se trouve le salon et quels sont vos horaires ?'
              : lang === 'en'
              ? 'Where is the salon and what are the opening hours?'
              : lang === 'es'
              ? '¿Dónde está el salón y cuál es el horario?'
              : 'فين جا الصالون وشنو أوقات العمل؟',
        },
      ],
      lastUserMessage,
      history,
      universalFallbackPool
    );
  }

  // 2) Location / Directions query -> Maps + Hours + Haircut flow (no location repeat)
  if (isLocationTopic && !mentionedBarber) {
    return filterNonRepeatingChips(
      [{ type: 'open_maps', label: mapsLabel }, hoursChip, haircutChip],
      lastUserMessage,
      history,
      universalFallbackPool
    );
  }

  // 3) Opening Hours query -> Live open slots today + Address/Maps + Book Now (no hours repeat)
  if (isHoursTopic && !mentionedBarber) {
    return filterNonRepeatingChips(
      [openSlotsTodayChip, { type: 'open_maps', label: mapsLabel }, { type: 'open_booking', label: bookLabel }],
      lastUserMessage,
      history,
      universalFallbackPool
    );
  }

  // 4) Specific Barber Availability / Step 3 -> Book with Barber (+ PreBookingSummary) + Other Barber + Style Advisor
  if (mentionedBarber) {
    const chips: FollowUpChipAction[] = [
      {
        type: 'open_booking',
        label:
          lang === 'fr'
            ? `Réserver avec ${mentionedBarber.name.split(' ')[0]}`
            : lang === 'en'
            ? `Book with ${mentionedBarber.name.split(' ')[0]}`
            : lang === 'es'
            ? `Reservar con ${mentionedBarber.name.split(' ')[0]}`
            : `احجز عند ${mentionedBarber.name.split(' ')[0]}`,
        ...(options?.preBookingSummary ? { preBookingSummary: options.preBookingSummary } : {}),
      },
    ];
    if (otherBarber) {
      const shortOther = otherBarber.name.split(' ')[0];
      chips.push({
        type: 'ask',
        label:
          lang === 'fr'
            ? `Créneaux de ${shortOther}`
            : lang === 'en'
            ? `Check ${shortOther}'s slots`
            : lang === 'es'
            ? `Turnos de ${shortOther}`
            : lang === 'amz'
            ? `ⵉⵣⵎⴰⵣ ⵏ ${shortOther}`
            : `أوقات ${shortOther}؟`,
        prompt:
          lang === 'fr'
            ? `Quels sont les créneaux disponibles de ${otherBarber.name} ?`
            : lang === 'en'
            ? `What open slots does ${otherBarber.name} have?`
            : lang === 'es'
            ? `¿Qué turnos disponibles tiene ${otherBarber.name}?`
            : `شنو الأوقات المتاحة عند ${otherBarber.name}؟`,
      });
    }
    chips.push(styleTabChip);
    return filterNonRepeatingChips(chips, lastUserMessage, history, universalFallbackPool);
  }

  // 4b) Specific Hour Cross-Barber Slot Check (e.g. "غداً مع 17:00") -> Book Now + Quiet hours + Haircut flow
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

  // 5) Prices / Services query -> Haircut flow + Open slots today + Book Now (no prices repeat)
  if (isPriceTopic) {
    return filterNonRepeatingChips(
      [haircutChip, openSlotsTodayChip, { type: 'open_booking', label: bookLabel }],
      lastUserMessage,
      history,
      universalFallbackPool
    );
  }

  // 6) Haircut style / advice query -> Book Now + Open slots + Guided haircut + Re-open Style Advisor
  if (isStyleTopic) {
    const chips: FollowUpChipAction[] = [
      { type: 'open_booking', label: bookLabel },
      openSlotsTodayChip,
      haircutChip,
    ];
    if (isStyleAdvisorResult) {
      chips.push({
        type: 'open_style',
        label:
          lang === 'fr'
            ? 'Modifier mes critères'
            : lang === 'en'
            ? 'Try other options'
            : lang === 'es'
            ? 'Cambiar criterios'
            : 'تعديل اختيارات القصة',
      });
    }
    return filterNonRepeatingChips(chips, lastUserMessage, history, universalFallbackPool, 4);
  }

  // 7) Pure Greeting -> Haircut flow + Today's open slots + Prices
  if (isGreetingOnly) {
    return filterNonRepeatingChips(
      [haircutChip, openSlotsTodayChip, pricesChip],
      lastUserMessage,
      history,
      universalFallbackPool
    );
  }

  // 8) Polite Thanks -> Book Now + Directions
  if (isThanksTopic) {
    return filterNonRepeatingChips(
      [{ type: 'open_booking', label: bookLabel }, { type: 'open_maps', label: mapsLabel }],
      lastUserMessage,
      history,
      universalFallbackPool,
      2
    );
  }

  // 9) General Availability / Quiet Time -> Haircut flow + Quietest time + Book Now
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
