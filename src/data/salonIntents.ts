import { Language } from '../types';
import { pickLang } from '../utils/i18n';
import {
  ARABIZI_DIGIT_PHONETIC_MAP,
  DARIJA_AFFIRMATION_REACTION_TERMS,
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
  DARIJA_SLOTS_AVAILABILITY_TERMS,
  DARIJA_TEAM_TERMS,
  DARIJA_THANKS_POLITE_TERMS,
  DARIJA_TICKET_TRACKING_TERMS,
  DARIJA_WIFI_LOYALTY_TERMS,
  getConversationalQuestionReadyReplies,
  getConversationalUnderstandingReplies,
  getFallbackClarificationReplies,
  getPureGreetingReplies,
  getShortAffirmationReplies,
  getShortNegationAlternativeReplies,
  getThanksReplies,
  pickVariedTemplate,
  SalonIntentDictionaryEntry,
  SalonIntentId,
} from './darijaDictionary';
import {
  AssistantHistoryEntry,
  AssistantPublicContext,
  buildFollowUpSuggestions,
  buildLocalAssistantReply,
  detectShortReaction,
  FollowUpChipAction,
  getClientPrivacyRefusal,
  isClarificationReplyText,
  isGuidedHaircutFlowTurn,
  isSensitiveClientQuery,
  normalizeArabiziText,
  normalizeAssistantText,
  PreBookingSummary,
  StyleSelectionInput,
} from '../utils/assistantLocalGuide';

export { ARABIZI_DIGIT_PHONETIC_MAP };
export type { SalonIntentDictionaryEntry, SalonIntentId };

export type SalonIntentTag =
  | 'AVAILABILITY_QUERY'
  | 'GREETING'
  | 'AFFIRMATION'
  | 'NEGATION_REACTION'
  | 'NEGATIVE_REACTION'
  | 'HUMAN_SUPPORT_REQUEST'
  | 'BOOKING_REQUEST'
  | 'HOURS_QUERY'
  | 'LOCATION_QUERY'
  | 'PRICING_QUERY'
  | 'TEAM_QUERY'
  | 'TICKET_TRACKING'
  | 'CONVERSATIONAL_CHECK'
  | 'THANKS'
  | 'SENSITIVE_BLOCKED';

/**
 * Direct phrase-to-intent dictionary mapping common Moroccan Darija and Arabizi
 * conversational expressions to canonical uppercase intent tags.
 */
export const intentDictionary: Record<string, SalonIntentTag> = {
  // Availability queries (Darija & Arabizi)
  'wach kayna blasa': 'AVAILABILITY_QUERY',
  'wach kayna blassa': 'AVAILABILITY_QUERY',
  'wach kayn blasa': 'AVAILABILITY_QUERY',
  '3ndkom chi blasa': 'AVAILABILITY_QUERY',
  '3andkom chi blasa': 'AVAILABILITY_QUERY',
  '3ndkom chi blassa': 'AVAILABILITY_QUERY',
  'kayna chi blasa': 'AVAILABILITY_QUERY',
  'kayn chi blasa': 'AVAILABILITY_QUERY',
  'b9at chi blasa': 'AVAILABILITY_QUERY',
  'ba9a chi blasa': 'AVAILABILITY_QUERY',
  'wach khawi': 'AVAILABILITY_QUERY',
  'wach khawyin': 'AVAILABILITY_QUERY',
  'chkoun msali': 'AVAILABILITY_QUERY',
  'chkoun khawi': 'AVAILABILITY_QUERY',
  'chkon li 3am f lma7al': 'AVAILABILITY_QUERY',
  'wach 3amr lma7al': 'AVAILABILITY_QUERY',
  'شكون لي عام فالمحل': 'AVAILABILITY_QUERY',
  'واش كاينة بلاصة': 'AVAILABILITY_QUERY',
  'عندكم شي بلاصة': 'AVAILABILITY_QUERY',
  'باقي شي وقت': 'AVAILABILITY_QUERY',
  'شكون مسالي دابا': 'AVAILABILITY_QUERY',

  // Greetings (Darija & Arabizi)
  'salam': 'GREETING',
  'slm': 'GREETING',
  'salam 3likom': 'GREETING',
  'slm 3likom': 'GREETING',
  'ahlan': 'GREETING',
  'marhaba': 'GREETING',
  'kidayr': 'GREETING',
  'ki dayr': 'GREETING',
  'labas': 'GREETING',
  'labas 3lik': 'GREETING',
  'fin bikhir': 'GREETING',
  'fink bikhir': 'GREETING',
  'fin a khoya': 'GREETING',
  'sbah lkhir': 'GREETING',
  'sba7 lkhir': 'GREETING',
  'msa lkhir': 'GREETING',
  'السلام عليكم': 'GREETING',
  'سلام': 'GREETING',
  'فين بيخير': 'GREETING',
  'كيداير': 'GREETING',
  'لاباس عليك': 'GREETING',

  // Human support & polite attention/question openers (Darija & Arabizi)
  'smh lia': 'HUMAN_SUPPORT_REQUEST',
  'smh liya': 'HUMAN_SUPPORT_REQUEST',
  'sm7 lia': 'HUMAN_SUPPORT_REQUEST',
  'sm7 liya': 'HUMAN_SUPPORT_REQUEST',
  'smh liya nsowlk': 'HUMAN_SUPPORT_REQUEST',
  'sm7 liya nsowlk': 'HUMAN_SUPPORT_REQUEST',
  'la bghit ghir nsowlk': 'HUMAN_SUPPORT_REQUEST',
  'bghit ghir nsowlk': 'HUMAN_SUPPORT_REQUEST',
  'ghir nsowlk': 'HUMAN_SUPPORT_REQUEST',
  'bghit nhder m3a chi wahd': 'HUMAN_SUPPORT_REQUEST',
  'bghit nhder m3a chi had': 'HUMAN_SUPPORT_REQUEST',
  'bghit ntwasl m3akom': 'HUMAN_SUPPORT_REQUEST',
  'momkin t3awni': 'HUMAN_SUPPORT_REQUEST',
  'wach t9dr t3awni': 'HUMAN_SUPPORT_REQUEST',
  '3ndi so2al': 'HUMAN_SUPPORT_REQUEST',
  '3ndi istifsar': 'HUMAN_SUPPORT_REQUEST',
  'سمح ليا': 'HUMAN_SUPPORT_REQUEST',
  'سمح لي': 'HUMAN_SUPPORT_REQUEST',
  'لا بغيت غير نسولك': 'HUMAN_SUPPORT_REQUEST',
  'بغيت نهضر مع شي واحد': 'HUMAN_SUPPORT_REQUEST',
  'ممكن تعاوني': 'HUMAN_SUPPORT_REQUEST',
  'بغيت نتواصل معاكم': 'HUMAN_SUPPORT_REQUEST',

  // Conversational understanding checks
  'wach fhmti': 'CONVERSATIONAL_CHECK',
  'wach fhmtini': 'CONVERSATIONAL_CHECK',
  'fhamti': 'CONVERSATIONAL_CHECK',
  'wade7': 'CONVERSATIONAL_CHECK',
  'safi wakha': 'CONVERSATIONAL_CHECK',
  'واش فهمتي': 'CONVERSATIONAL_CHECK',
  'فهمتيني': 'CONVERSATIONAL_CHECK',
  'واضح': 'CONVERSATIONAL_CHECK',

  // Everyday short affirmations & reactions (Darija & Arabizi)
  'اه': 'AFFIRMATION',
  'آه': 'AFFIRMATION',
  'أه': 'AFFIRMATION',
  'ايه': 'AFFIRMATION',
  'إيه': 'AFFIRMATION',
  'اييه': 'AFFIRMATION',
  'إييه': 'AFFIRMATION',
  'ييه': 'AFFIRMATION',
  'أيه': 'AFFIRMATION',
  'واخا': 'AFFIRMATION',
  'صافي': 'AFFIRMATION',
  'مزيان': 'AFFIRMATION',
  'ناضي': 'AFFIRMATION',
  'تمام': 'AFFIRMATION',
  'بصح': 'AFFIRMATION',
  'ah': 'AFFIRMATION',
  'iyeh': 'AFFIRMATION',
  'yeh': 'AFFIRMATION',
  'yih': 'AFFIRMATION',
  'ih': 'AFFIRMATION',
  'wakha': 'AFFIRMATION',
  'safi': 'AFFIRMATION',
  'mzyan': 'AFFIRMATION',
  'nadi': 'AFFIRMATION',
  'ok': 'AFFIRMATION',
  'okay': 'AFFIRMATION',

  // Everyday short negations & declines (Darija & Arabizi)
  'لا': 'NEGATION_REACTION',
  'لالا': 'NEGATION_REACTION',
  'أوهو': 'NEGATION_REACTION',
  'اوهو': 'NEGATION_REACTION',
  'بلاش': 'NEGATION_REACTION',
  'لا والو': 'NEGATION_REACTION',
  'ماشي دابا': 'NEGATION_REACTION',
  'لا شكرا': 'NEGATION_REACTION',
  'la': 'NEGATION_REACTION',
  'lala': 'NEGATION_REACTION',
  'oho': 'NEGATION_REACTION',
  'blach': 'NEGATION_REACTION',
  'machi daba': 'NEGATION_REACTION',
  'la chokran': 'NEGATION_REACTION',
  'walo': 'NEGATION_REACTION',

  // Booking, hours, location, pricing, team, tracking, thanks
  'bghit n7ssn': 'BOOKING_REQUEST',
  'bghit ntfarkess': 'BOOKING_REQUEST',
  'bghit n7jez': 'BOOKING_REQUEST',
  'bghit ndir rdv': 'BOOKING_REQUEST',
  'nched noba': 'BOOKING_REQUEST',
  'بغيت نحسن': 'BOOKING_REQUEST',
  'بغيت نتفركس': 'BOOKING_REQUEST',
  'بغيت نحجز': 'BOOKING_REQUEST',
  'wach nji daba': 'AVAILABILITY_QUERY',
  'n9dr nji daba': 'AVAILABILITY_QUERY',
  'fo9ach kat7lo': 'HOURS_QUERY',
  'm3ach kat7lo': 'HOURS_QUERY',
  'imta katsedo': 'HOURS_QUERY',
  'wach 7alin daba': 'HOURS_QUERY',
  'wach khdamin ltnin': 'HOURS_QUERY',
  'fin ja salon': 'LOCATION_QUERY',
  'fayen jito': 'LOCATION_QUERY',
  '3tini l3onwan': 'LOCATION_QUERY',
  'localisation': 'LOCATION_QUERY',
  'ch7al t7sina': 'PRICING_QUERY',
  'chhal kadiro': 'PRICING_QUERY',
  'bch7al 7sana': 'PRICING_QUERY',
  'ch7al l7ya': 'PRICING_QUERY',
  'chkoun khdam': 'TEAM_QUERY',
  'fin wsal rdv': 'TICKET_TRACKING',
  'ntaba3 nobti': 'TICKET_TRACKING',
  'chokran bzaf': 'THANKS',
  'lah yhfdk': 'THANKS',
  'barak allah': 'THANKS',
};

/**
 * Extended Moroccan Darija & Arabizi ('3', '7', '9', '5', '2') conversational phrases
 * evaluated BEFORE defaulting to the "didn't understand" clarification fallback.
 */
export const EXTENDED_CONVERSATIONAL_QUESTION_TERMS: string[] = [
  'لا بغيت غير نسولك',
  'لا غير بغيت نسولك',
  'بغيت غير نسولك',
  'سمح ليا نسولك',
  'سمح ليا',
  'سمح لي',
  'غير بغيت نعرف',
  'بغيت نستفسر',
  'عندي استفسار',
  'بغيت نهضر مع شي واحد',
  'بغيت نتواصل معاكم',
  'واش تقدر تعاونني',
  'تقدر تعاوني',
  'ممكن تعاوني',
  'واش كاين شي حد هنا',
  'كنسول غير',
  'smh lia',
  'smh liya',
  'sm7 lia',
  'sm7 liya',
  'sm7 liya nsowlk',
  'smh liya nsowlk',
  'bghit nhder m3a chi wahd',
  'bghit nhder m3a chi had',
  'bghit ntwasl m3akom',
  'ghir bghit n3rf',
  'ghir bghit n3ref',
  'bghit nstafsr',
  '3ndi istifsar',
  '3andi istifsar',
  'wach t9dr t3awni',
  'wach tqder t3awni',
  't9der t3awni',
  'momkin t3awni',
  'possible de poser une question',
  'can i ask you something',
  'puedo hacerte una pregunta',
];

export const EXTENDED_CONVERSATIONAL_UNDERSTANDING_TERMS: string[] = [
  'واش فهمتي',
  'واش فهمتيني',
  'فهمتيني دابا',
  'وصلاتك الفكره',
  'سمعتي',
  'واش تقصد',
  'فهمتك',
  'صافي مزيان',
  'مزيان خويا',
  'بصح',
  'والله الا',
  'هاكاك مزيان',
  'wach fhmtini daba',
  'fhmtk',
  'fhemtk',
  'fhamtek',
  'wslatk lfikra',
  'safi mzyan',
  'mzyan khoya',
  'hakak mzyan',
  'bayna lfikra',
  'c est clair',
  'bien compris',
  'makes sense',
  'all good',
];

export const EXTENDED_GREETING_DIALECT_TERMS: string[] = [
  'فين بيخير',
  'فينك بيخير',
  'فينك لاباس',
  'فين اخويا بيخير',
  'واش بيخير',
  'مزيان هاني',
  'كلشي ناضي',
  'ناضي',
  'fin bikhir',
  'fink bikhir',
  'finak bikhir',
  'finak labas',
  'kolchi nadi',
  'nadi',
  'salam 3likom khoya',
  'slm khouti',
  'salam khouti',
];

export const EXTENDED_CROWD_AVAILABILITY_TERMS: string[] = [
  'شكون لي عام فالمحل',
  'شكون عام فالمحل',
  'شكون لي عامر فالمحل',
  'شكون خاوي فالمحل',
  'واش عامر المحل دابا',
  'واش كاين شي زحام دابا',
  'شكون لي مسالي فالمحل',
  'شكون اللي خاوي فالمحل',
  'واش كاينة بلاصة',
  'واش كاينه بلاصه',
  'عندكم شي بلاصة',
  'عندكم شي بلاصه',
  'wach kayna blasa',
  'wach kayna blassa',
  'wach kayn blasa',
  '3ndkom chi blasa',
  '3andkom chi blasa',
  '3ndkom chi blassa',
  'kayna chi blasa',
  'kayn chi blasa',
  'b9at chi blasa',
  'ba9a chi blasa',
  'chkon li 3am f lma7al',
  'chkoun lli 3am f lma7al',
  'chkoun li 3amr f lma7al',
  'chkoun li khawi f lma7al',
  'wach 3amr lma7al daba',
  'wach kayn z7am daba',
  'chkoun li msali f salon',
];

/**
 * Unified, enriched Intent Dictionary for Salon Boumlik Smart Assistant.
 * Consumed directly by SalonSmartAssistant.tsx for intent classification,
 * Arabizi ('3', '7', '9', '5', '2') normalization, and security boundary checks.
 */
export const SALON_INTENT_DICTIONARY: Record<SalonIntentId, SalonIntentDictionaryEntry> = {
  sensitive_internal: {
    id: 'sensitive_internal',
    terms: DARIJA_SENSITIVE_INTERNAL_TERMS,
    isSensitive: true,
  },
  sensitive_pii: {
    id: 'sensitive_pii',
    terms: [
      ...DARIJA_SENSITIVE_PII_TERMS,
      'nmra dyal chi client',
      'nmra dyal shi client',
      'nmra dyal chi klyan',
      'nmra dyal shi klyan',
      'numero dyal client',
      'telfon dyal client',
      'smit chi client',
      'chkoun 7ajz lyoum',
      'chkoun hajz lyoum',
    ],
    isSensitive: true,
  },
  greeting: {
    id: 'greeting',
    terms: [...DARIJA_GREETING_TERMS, ...EXTENDED_GREETING_DIALECT_TERMS],
  },
  affirmation_reaction: {
    id: 'affirmation_reaction',
    terms: DARIJA_AFFIRMATION_REACTION_TERMS,
  },
  negation_reaction: {
    id: 'negation_reaction',
    terms: DARIJA_NEGATION_REACTION_TERMS,
  },
  conversational_check: {
    id: 'conversational_check',
    terms: [
      ...DARIJA_CONVERSATIONAL_CHECK_TERMS,
      ...EXTENDED_CONVERSATIONAL_QUESTION_TERMS,
      ...EXTENDED_CONVERSATIONAL_UNDERSTANDING_TERMS,
    ],
  },
  thanks: {
    id: 'thanks',
    terms: DARIJA_THANKS_POLITE_TERMS,
  },
  contact_phone: {
    id: 'contact_phone',
    terms: DARIJA_NUMBER_CONTACT_TERMS,
  },
  quiet_hours: {
    id: 'quiet_hours',
    terms: DARIJA_QUIET_TIME_TERMS,
  },
  opening_hours: {
    id: 'opening_hours',
    terms: DARIJA_HOURS_TERMS,
  },
  location: {
    id: 'location',
    terms: DARIJA_LOCATION_TERMS,
  },
  availability_crowd: {
    id: 'availability_crowd',
    terms: [...DARIJA_SLOTS_AVAILABILITY_TERMS, ...EXTENDED_CROWD_AVAILABILITY_TERMS],
  },
  barber_team: {
    id: 'barber_team',
    terms: DARIJA_TEAM_TERMS,
  },
  prices_services: {
    id: 'prices_services',
    terms: DARIJA_PRICE_TERMS,
  },
  booking_flow: {
    id: 'booking_flow',
    terms: DARIJA_BOOKING_FLOW_TERMS,
  },
  ticket_tracking: {
    id: 'ticket_tracking',
    terms: DARIJA_TICKET_TRACKING_TERMS,
  },
  wifi_loyalty: {
    id: 'wifi_loyalty',
    terms: DARIJA_WIFI_LOYALTY_TERMS,
  },
  haircut_grooming: {
    id: 'haircut_grooming',
    terms: DARIJA_HAIRCUT_GROOMING_TERMS,
  },
  coloring_unlisted: {
    id: 'coloring_unlisted',
    terms: DARIJA_COLORING_TERMS,
  },
};

export type ConversationalPatternKind =
  | 'sensitive_blocked'
  | 'guided_haircut'
  | 'short_affirmation'
  | 'short_negation'
  | 'human_support'
  | 'conversational_question'
  | 'conversational_understanding'
  | 'greeting'
  | 'thanks'
  | 'crowd_availability'
  | 'public_salon_info'
  | 'unclear_clarification';

export interface ConversationalPatternRule {
  kind: Exclude<ConversationalPatternKind, 'guided_haircut' | 'public_salon_info' | 'unclear_clarification'>;
  intentId: SalonIntentId;
  terms: string[];
  isSensitive?: boolean;
}

export const CONVERSATIONAL_FALLBACK_PATTERNS: ConversationalPatternRule[] = [
  {
    kind: 'sensitive_blocked',
    intentId: 'sensitive_internal',
    terms: SALON_INTENT_DICTIONARY.sensitive_internal.terms,
    isSensitive: true,
  },
  {
    kind: 'sensitive_blocked',
    intentId: 'sensitive_pii',
    terms: SALON_INTENT_DICTIONARY.sensitive_pii.terms,
    isSensitive: true,
  },
  {
    kind: 'crowd_availability',
    intentId: 'availability_crowd',
    terms: EXTENDED_CROWD_AVAILABILITY_TERMS,
  },
  {
    kind: 'conversational_question',
    intentId: 'conversational_check',
    terms: EXTENDED_CONVERSATIONAL_QUESTION_TERMS,
  },
  {
    kind: 'conversational_understanding',
    intentId: 'conversational_check',
    terms: EXTENDED_CONVERSATIONAL_UNDERSTANDING_TERMS,
  },
  {
    kind: 'greeting',
    intentId: 'greeting',
    terms: SALON_INTENT_DICTIONARY.greeting.terms,
  },
  {
    kind: 'thanks',
    intentId: 'thanks',
    terms: SALON_INTENT_DICTIONARY.thanks.terms,
  },
];

function escapeIntentRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

const GUARDED_SHORT_ARABIC_TOKENS = new Set([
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
  'مزيان',
  'واعر',
  'زوين',
  'داكور',
  'واضح',
  'فهمت',
  'واخا',
  'وخا',
  'صافي',
  'بصح',
  'ناضي',
]);

const FIN_GREETING_GUARD = new Set(
  [
    'فين بيخير',
    'فين بخير',
    'فينك بيخير',
    'فينك لاباس',
    'فين اخويا بيخير',
    'فين لاباس',
    'فين لباس',
    'فين هاني',
    'فين خويا',
    'فين اخويا',
    'فين صاحبي',
    'fin bikhir',
    'fin bkhir',
    'fink bikhir',
    'finak bikhir',
    'fin labas',
    'fin khoya',
    'fin a khoya',
    'fin sa7bi',
  ].map((s) => normalizeAssistantText(s))
);

const EXPLICIT_LOCATION_HINTS = [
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
  'تارودانت',
  'فين جا',
  'فين كاين',
  'فين جات',
  'فين جيتو',
  'adresse',
  'localisation',
  'address',
  'location',
  'directions',
  'maps',
  'gps',
  'fin ja',
  'fin kayn',
  'fin jat',
  'fin jito',
  'l3onwan',
  'maw9i3',
];

const GUARDED_LATIN_PHRASES = new Set([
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

const SLOT_BLASA_GUARD_TERMS = [
  'كاين شي بلاصه',
  'كاينه بلاصه',
  'واش كاينه بلاصه',
  'عندكم شي بلاصه',
  'باقي شي بلاصه',
  'بقات شي بلاصه',
  'بلاصه خاويه',
  'نشد بلاصه',
  'نحجز بلاصه',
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
];

const NON_BLASA_LOCATION_HINTS = EXPLICIT_LOCATION_HINTS.filter(
  (t) => t !== 'بلاصه' && t !== 'البلاصه'
);

function matchesIntentTermList(norm: string, aNorm: string, terms: string[]): boolean {
  return terms.some((term) => {
    const kBase = normalizeAssistantText(term);
    if (!kBase) return false;

    if (/^[a-z0-9]{1,3}$/.test(kBase) || GUARDED_LATIN_PHRASES.has(kBase)) {
      const re = new RegExp(`(?:^|[^a-z0-9])${escapeIntentRegExp(kBase)}(?:$|[^a-z0-9])`, 'i');
      if (re.test(norm) || re.test(aNorm)) return true;
    } else if (GUARDED_SHORT_ARABIC_TOKENS.has(kBase)) {
      const re = new RegExp(
        `(?:^|[\\s.,!?؟،؛:"'()-])(?:و)?${escapeIntentRegExp(kBase)}(?:$|[\\s.,!?؟،؛:"'()-])`
      );
      if (re.test(norm)) return true;
    } else if (norm.includes(kBase)) {
      return true;
    }

    const kArabizi = normalizeArabiziText(term);
    if (!kArabizi || kArabizi === kBase) return false;
    if (/^[a-z0-9]{1,3}$/.test(kArabizi) || GUARDED_LATIN_PHRASES.has(kArabizi)) {
      const re = new RegExp(`(?:^|[^a-z0-9])${escapeIntentRegExp(kArabizi)}(?:$|[^a-z0-9])`, 'i');
      return re.test(aNorm);
    }
    return kArabizi.length >= 2 && aNorm.includes(kArabizi);
  });
}

/**
 * Checks strict security boundaries using both sensitive dictionaries and context guards
 * (blocks Caisse, drawer, change, credit, settlements, revenue, PINs, and client PII).
 */
export function isSensitiveSalonQuery(rawMessage: string): boolean {
  if (isSensitiveClientQuery(rawMessage)) return true;
  const norm = normalizeAssistantText(rawMessage);
  const aNorm = normalizeArabiziText(rawMessage);
  if (!norm) return false;

  if (
    /(?:nmra|nemra|num|numero|tel|telfon|tilifon|phone|smit|smiyt|اسم|سميه|رقم|نمره|تليفون|هاتف).*(?:client|klyan|klian|zaboun|zbon|زبون|زبناء|كليان)/i.test(
      `${norm} ${aNorm}`
    )
  ) {
    return true;
  }

  return (
    matchesIntentTermList(norm, aNorm, SALON_INTENT_DICTIONARY.sensitive_internal.terms) ||
    matchesIntentTermList(norm, aNorm, SALON_INTENT_DICTIONARY.sensitive_pii.terms)
  );
}

const INTENT_TAG_TO_INTENT_ID: Record<SalonIntentTag, SalonIntentId> = {
  AVAILABILITY_QUERY: 'availability_crowd',
  GREETING: 'greeting',
  AFFIRMATION: 'affirmation_reaction',
  NEGATION_REACTION: 'negation_reaction',
  NEGATIVE_REACTION: 'negation_reaction',
  HUMAN_SUPPORT_REQUEST: 'conversational_check',
  BOOKING_REQUEST: 'booking_flow',
  HOURS_QUERY: 'opening_hours',
  LOCATION_QUERY: 'location',
  PRICING_QUERY: 'prices_services',
  TEAM_QUERY: 'barber_team',
  TICKET_TRACKING: 'ticket_tracking',
  CONVERSATIONAL_CHECK: 'conversational_check',
  THANKS: 'thanks',
  SENSITIVE_BLOCKED: 'sensitive_internal',
};

/**
 * Matches a user message directly against the `intentDictionary` phrase map
 * using normalized text and Arabizi phonetic normalization.
 */
export function matchIntentDictionaryTags(rawMessage: string): SalonIntentTag[] {
  if (isSensitiveSalonQuery(rawMessage)) {
    return ['SENSITIVE_BLOCKED'];
  }
  const norm = normalizeAssistantText(rawMessage);
  const aNorm = normalizeArabiziText(rawMessage);
  if (!norm) return [];

  const shortReaction = detectShortReaction(rawMessage);
  const matchedTags = new Set<SalonIntentTag>();
  const hasGreetingFin = Array.from(FIN_GREETING_GUARD).some(
    (g) => norm.includes(g) || aNorm.includes(normalizeArabiziText(g))
  );

  for (const [phrase, tag] of Object.entries(intentDictionary)) {
    if (tag === 'AFFIRMATION' || tag === 'NEGATION_REACTION' || tag === 'NEGATIVE_REACTION') {
      continue;
    }
    if (tag === 'LOCATION_QUERY' && hasGreetingFin && !matchesIntentTermList(norm, aNorm, EXPLICIT_LOCATION_HINTS)) {
      continue;
    }
    if (matchesIntentTermList(norm, aNorm, [phrase])) {
      matchedTags.add(tag);
    }
  }

  if (shortReaction === 'affirmation') {
    matchedTags.add('AFFIRMATION');
  } else if (shortReaction === 'negation') {
    matchedTags.add('NEGATION_REACTION');
    matchedTags.add('NEGATIVE_REACTION');
  }

  return Array.from(matchedTags);
}

/**
 * Classifies a user message against both `intentDictionary` and the full
 * `SALON_INTENT_DICTIONARY` (Darija, Arabic, Arabizi '3', '7', '9', '5', '2', FR, EN, ES).
 */
export function classifySalonIntents(rawMessage: string): SalonIntentId[] {
  const norm = normalizeAssistantText(rawMessage);
  const aNorm = normalizeArabiziText(rawMessage);
  if (!norm) return [];

  const matched = new Set<SalonIntentId>();
  const isSensitive = isSensitiveSalonQuery(rawMessage);
  const shortReaction = detectShortReaction(rawMessage);

  (Object.keys(SALON_INTENT_DICTIONARY) as SalonIntentId[]).forEach((intentId) => {
    const entry = SALON_INTENT_DICTIONARY[intentId];
    if (entry.isSensitive) {
      if (isSensitive && matchesIntentTermList(norm, aNorm, entry.terms)) {
        matched.add(intentId);
      } else if (isSensitive && intentId === 'sensitive_internal' && !matched.has('sensitive_pii')) {
        matched.add(intentId);
      }
      return;
    }

    if (intentId === 'affirmation_reaction') {
      if (shortReaction === 'affirmation') matched.add(intentId);
      return;
    }
    if (intentId === 'negation_reaction') {
      if (shortReaction === 'negation') matched.add(intentId);
      return;
    }

    if (intentId === 'location') {
      if (!matchesIntentTermList(norm, aNorm, entry.terms)) return;
      const hasGreetingFin = Array.from(FIN_GREETING_GUARD).some(
        (g) => norm.includes(g) || aNorm.includes(normalizeArabiziText(g))
      );
      if (hasGreetingFin && !matchesIntentTermList(norm, aNorm, EXPLICIT_LOCATION_HINTS)) {
        return;
      }
      if (
        matchesIntentTermList(norm, aNorm, SLOT_BLASA_GUARD_TERMS) &&
        !matchesIntentTermList(norm, aNorm, NON_BLASA_LOCATION_HINTS)
      ) {
        return;
      }
      matched.add(intentId);
      return;
    }

    if (matchesIntentTermList(norm, aNorm, entry.terms)) {
      matched.add(intentId);
    }
  });

  for (const tag of matchIntentDictionaryTags(rawMessage)) {
    if (tag !== 'SENSITIVE_BLOCKED') {
      matched.add(INTENT_TAG_TO_INTENT_ID[tag]);
    }
  }

  return Array.from(matched);
}

/**
 * Checks whether the message matches any conversational Darija/Arabizi pattern
 * or `intentDictionary` tag before allowing an "I didn't understand" fallback.
 */
export function matchConversationalPatternKind(
  rawMessage: string
): Exclude<ConversationalPatternKind, 'guided_haircut' | 'public_salon_info' | 'unclear_clarification'> | null {
  if (isSensitiveSalonQuery(rawMessage)) {
    return 'sensitive_blocked';
  }
  const norm = normalizeAssistantText(rawMessage);
  const aNorm = normalizeArabiziText(rawMessage);
  if (!norm) return null;

  const dictTags = matchIntentDictionaryTags(rawMessage);
  if (dictTags.includes('AVAILABILITY_QUERY')) return 'crowd_availability';
  if (dictTags.includes('HUMAN_SUPPORT_REQUEST')) return 'human_support';

  const shortReaction = detectShortReaction(rawMessage);
  if (shortReaction === 'negation') return 'short_negation';
  if (shortReaction === 'affirmation') return 'short_affirmation';

  for (const rule of CONVERSATIONAL_FALLBACK_PATTERNS) {
    if (rule.isSensitive) continue;
    if (matchesIntentTermList(norm, aNorm, rule.terms)) {
      return rule.kind;
    }
  }

  if (dictTags.includes('CONVERSATIONAL_CHECK')) return 'conversational_understanding';
  if (dictTags.includes('GREETING')) return 'greeting';
  if (dictTags.includes('THANKS')) return 'thanks';

  return null;
}

export interface ConversationalFallbackResult {
  matched: boolean;
  isUnclearFallback: boolean;
  intentIds: SalonIntentId[];
  matchedIntentTags: SalonIntentTag[];
  matchedPatternKind: ConversationalPatternKind;
  reply: string;
  guardrailBlocked: boolean;
  preBookingSummary?: PreBookingSummary;
  suggestions: FollowUpChipAction[];
}

function buildCrowdPublicSummaryReply(
  lang: Language,
  publicContext: AssistantPublicContext
): string {
  const rows = publicContext.availability || [];
  const todayStr = publicContext.todayDate;
  const todayRows = rows.filter((r) => r.date === todayStr);
  const targetRows = todayRows.length > 0 ? todayRows : rows.slice(0, publicContext.barbers.length || 4);

  if (targetRows.length === 0) {
    return pickLang(lang, {
      fr: `💈 État public du salon : consultez le calendrier « Réserver maintenant » pour voir en direct les créneaux libres et occupés.\n🕒 Horaires : ${publicContext.shop.hoursSummary}`,
      en: `💈 Public salon status: open "Book Now" to check live free vs. busy barber slots.\n🕒 Hours: ${publicContext.shop.hoursSummary}`,
      es: `💈 Estado del salón: abre «Reservar ahora» para ver turnos libres y ocupados en vivo.\n🕒 Horario: ${publicContext.shop.hoursSummary}`,
      amz: `💈 ⴰⴷⴷⴰⴷ ⵏ ⵙⴰⵍⵓⵏ: ⵏⵏⵓⵔⵣⵎ «ⵃⵊⵣ ⴷⵖⵉ» ⴰⴷ ⵜⵥⵕⴹ ⵉⵣⵎⴰⵣ ⵢⴰⵔⴰⵏ.\n🕒 ⵉⵎⵉⵔⵏ: ${publicContext.shop.hoursSummary}`,
      zh: `💈 门店实时状态：点击“立即预约”查看各理发师的实时空闲与已约时段。\n🕒 营业时间：${publicContext.shop.hoursSummary}`,
      pt: `💈 Estado público do salão: abra «Reservar agora» para ver os horários livres e ocupados.\n🕒 Horário: ${publicContext.shop.hoursSummary}`,
      de: `💈 Salon-Status: Öffnen Sie „Jetzt buchen“, um freie und belegte Zeiten live zu sehen.\n🕒 Zeiten: ${publicContext.shop.hoursSummary}`,
      hi: `💈 सैलून स्थिति: लाइव खाली और बुक किए गए स्लॉट देखने के लिए "अभी बुक करें" खोलें।\n🕒 समय: ${publicContext.shop.hoursSummary}`,
      ar: `💈 وضعية الحلاقين فالمحل كتبان مباشرة من الأوقات الخاوية مقابل المحجوزة. اضغط على «احجز موعد الآن» باش تشوف الساعات المتوفرة دابا.`,
    });
  }

  const allClosed = targetRows.every((r) => r.status === 'closed_day');
  if (allClosed) {
    return pickLang(lang, {
      fr: `📅 Le salon est fermé sur ce jour selon le planning.\n🕒 Horaires : ${publicContext.shop.hoursSummary}`,
      en: `📅 Salon Boumlik is closed on this day per the active schedule.\n🕒 Hours: ${publicContext.shop.hoursSummary}`,
      es: `📅 El salón está cerrado este día según el horario activo.\n🕒 Horario: ${publicContext.shop.hoursSummary}`,
      amz: `📅 ⵙⴰⵍⵓⵏ ⵉⵇⵇⵏ ⴰⵙⵙ-ⴰ ⵙ ⵓⵎⵙⴰⵙⴰ ⵏ ⵉⵎⵉⵔⵏ.\n🕒 ⵉⵎⵉⵔⵏ: ${publicContext.shop.hoursSummary}`,
      zh: `📅 根据当前排班，门店当天休息。\n🕒 营业时间：${publicContext.shop.hoursSummary}`,
      pt: `📅 O Salon Boumlik está fechado neste dia conforme o horário atual.\n🕒 Horário: ${publicContext.shop.hoursSummary}`,
      de: `📅 Der Salon Boumlik ist an diesem Tag laut aktuellem Plan geschlossen.\n🕒 Zeiten: ${publicContext.shop.hoursSummary}`,
      hi: `💈 सक्रिय शेड्यूल के अनुसार आज Salon Boumlik बंद है।\n🕒 समय: ${publicContext.shop.hoursSummary}`,
      ar: `📅 الصالون مسدود فهاد النهار حسب جدول العمل.\n🕒 التوقيت: ${publicContext.shop.hoursSummary}`,
    });
  }

  const lines = targetRows.map((row) => {
    if (row.status === 'barber_off') {
      return pickLang(lang, {
        fr: `• ${row.barberName} : en repos`,
        en: `• ${row.barberName}: off today`,
        es: `• ${row.barberName}: libre hoy`,
        amz: `• ${row.barberName}: ⴷⵉ ⵜⵙⴳⵓⵏⴼⵓⵜ`,
        zh: `• ${row.barberName}：今日休息`,
        pt: `• ${row.barberName}: de folga hoje`,
        de: `• ${row.barberName}: heute frei`,
        hi: `• ${row.barberName}: आज अवकाश पर`,
        ar: `• ${row.barberName}: ففترة راحة اليوم`,
      });
    }
    const freeSample = row.openSlots.slice(0, 4).join(' • ');
    if (row.openSlots.length > 0) {
      return pickLang(lang, {
        fr: `• ${row.barberName} : ${row.openSlots.length} créneaux libres (${freeSample}) | ${row.bookedSlots.length} réservés`,
        en: `• ${row.barberName}: ${row.openSlots.length} open slots (${freeSample}) | ${row.bookedSlots.length} booked`,
        es: `• ${row.barberName}: ${row.openSlots.length} turnos libres (${freeSample}) | ${row.bookedSlots.length} ocupados`,
        amz: `• ${row.barberName}: ${row.openSlots.length} ⵢⴰⵔⴰⵏ (${freeSample}) | ${row.bookedSlots.length} ⵜⵜⵡⴰⵃⵊⵣⵏ`,
        zh: `• ${row.barberName}：${row.openSlots.length} 个空位 (${freeSample}) | ${row.bookedSlots.length} 个已约`,
        pt: `• ${row.barberName}: ${row.openSlots.length} horários livres (${freeSample}) | ${row.bookedSlots.length} ocupados`,
        de: `• ${row.barberName}: ${row.openSlots.length} freie Termine (${freeSample}) | ${row.bookedSlots.length} gebucht`,
        hi: `• ${row.barberName}: ${row.openSlots.length} खाली स्लॉट (${freeSample}) | ${row.bookedSlots.length} बुक`,
        ar: `• ${row.barberName}: عندو ${row.openSlots.length} أوقات خاوية (${freeSample}) | ${row.bookedSlots.length} محجوزة`,
      });
    }
    return pickLang(lang, {
      fr: `• ${row.barberName} : complet sur ce créneau`,
      en: `• ${row.barberName}: currently full`,
      es: `• ${row.barberName}: completo por ahora`,
      amz: `• ${row.barberName}: ⵉⵛⵛⵓⵕ ⴷⵖⵉ`,
      zh: `• ${row.barberName}：当前已满`,
      pt: `• ${row.barberName}: lotado no momento`,
      de: `• ${row.barberName}: aktuell ausgebucht`,
      hi: `• ${row.barberName}: अभी फुल है`,
      ar: `• ${row.barberName}: عامر حالياً`,
    });
  });

  const header = pickLang(lang, {
    fr: '💈 Disponibilité publique des barbiers au salon :',
    en: '💈 Public barber availability at the salon:',
    es: '💈 Disponibilidad pública de barberos en el salón:',
    amz: '💈 ⵉⵣⵎⴰⵣ ⵏ ⵉⵎⴽⵔⴰⴹⵏ ⴷⵉ ⵙⴰⵍⵓⵏ :',
    zh: '💈 门店理发师公开可约时段：',
    pt: '💈 Disponibilidade pública dos barbeiros no salão:',
    de: '💈 Öffentliche Barber-Verfügbarkeit im Salon:',
    hi: '💈 सैलून में नाई की सार्वजनिक उपलब्धता:',
    ar: '💈 وضعية الحلاقين فالمحل دابا (الأوقات الخاوية مقابل المحجوزة):',
  });

  return `${header}\n${lines.join('\n')}`;
}

function buildHumanSupportPublicReply(lang: Language): string {
  return pickLang(lang, {
    fr: 'Bien sûr, je vous écoute avec plaisir ! 😊\nPosez votre question ici (horaires, tarifs, créneaux libres, adresse), ou cliquez sur le bouton « WhatsApp » ci-dessous pour contacter directement l’accueil du salon.',
    en: 'Of course, happy to help! 😊\nAsk me anything here (opening hours, prices, open slots, directions), or tap the "WhatsApp" button below to reach Salon Boumlik reception directly.',
    es: '¡Claro, con mucho gusto te ayudo! 😊\nPuedes preguntarme aquí sobre horarios, precios, turnos libres o ubicación, o usar el botón «WhatsApp» abajo para hablar con recepción.',
    amz: 'ⴰⵡⴰⵀ, ⵙ ⵜⵓⵎⵔⵜ! 😊\nⵙⵙⵓⵍ ⴷⴰ ⵖⴼ ⵉⵎⵉⵔⵏ, ⵉⵜⵉⴳⵏ, ⵏⵖ ⵉⵣⵎⴰⵣ ⵢⴰⵔⴰⵏ, ⵏⵖ ⴰⴷⵔ ⵖⴼ «WhatsApp» ⴷⴷⴰⵡ-ⴰⵙ ⵉ ⵓⵎⵢⴰⵡⴰⴹ ⵙⵔⵉⴷ ⴷ ⵙⴰⵍⵓⵏ.',
    zh: '当然可以，很乐意为您服务！😊\n您可以直接在这里询问营业时间、价格、空余时段或地址，或点击下方的“WhatsApp”按钮直接联系门店前台。',
    pt: 'Claro, com todo o gosto! 😊\nPergunte aqui sobre horários, preços, vagas ou localização, ou toque no botão «WhatsApp» abaixo para falar diretamente com a receção.',
    de: 'Natürlich, sehr gerne! 😊\nStellen Sie hier Ihre Frage (Öffnungszeiten, Preise, freie Termine, Adresse) oder tippen Sie unten auf „WhatsApp“, um den Salon direkt zu kontaktieren.',
    hi: 'बिल्कुल, मदद करके खुशी होगी! 😊\nआप यहाँ समय, कीमतें, खाली स्लॉट या पते के बारे में कुछ भी पूछ सकते हैं, या रिसेप्शन से सीधे बात करने के लिए नीचे "WhatsApp" बटन दबाएं।',
    ar: 'مرحباً بك خويا، سمح لينا على التأخير وتفضل سولني على راحتك! 😊\nتقدر تسولني هنا على الأوقات الخاوية، الأثمنة، العنوان، أو الحجز، وإلا بغيتي تهضر مباشرة مع استقبال الصالون ضغط على زر «WhatsApp» التحت.',
  });
}

/**
 * Fallback resolver consumed by SalonSmartAssistant.tsx.
 * 1) Enforces security constraints (blocks financial/internal & PII queries first).
 * 2) Identifies guided haircut flow, crowd/availability, human support requests, public salon intents,
 *    and conversational Darija/Arabizi patterns BEFORE defaulting to "I didn't understand".
 * 3) Only surfaces strictly public business information from `publicContext`.
 */
export function resolveConversationalFallback(params: {
  rawMessage: string;
  lang: Language;
  publicContext: AssistantPublicContext;
  history: AssistantHistoryEntry[];
  styleSelection?: StyleSelectionInput;
}): ConversationalFallbackResult {
  const { rawMessage, lang, publicContext, history, styleSelection } = params;
  const intentIds = classifySalonIntents(rawMessage);
  const matchedIntentTags = matchIntentDictionaryTags(rawMessage);
  const hasSensitiveDictionaryIntent = intentIds.some(
    (id) => Boolean(SALON_INTENT_DICTIONARY[id]?.isSensitive)
  );

  // 1. Strict Security Boundary: never leak finances, caisse, drawer, PINs, or client PII
  if (
    hasSensitiveDictionaryIntent ||
    matchedIntentTags.includes('SENSITIVE_BLOCKED') ||
    isSensitiveSalonQuery(rawMessage) ||
    (styleSelection?.extraNote && isSensitiveSalonQuery(styleSelection.extraNote))
  ) {
    return {
      matched: true,
      isUnclearFallback: false,
      intentIds,
      matchedIntentTags: ['SENSITIVE_BLOCKED'],
      matchedPatternKind: 'sensitive_blocked',
      reply: getClientPrivacyRefusal(lang),
      guardrailBlocked: true,
      suggestions: [],
    };
  }

  // 2. Try primary local public-business guide (guided haircut flow + public shop data + base conversational checks)
  const local = buildLocalAssistantReply(
    rawMessage,
    lang,
    publicContext,
    history,
    styleSelection
  );
  if (local.guardrailBlocked) {
    return {
      matched: true,
      isUnclearFallback: false,
      intentIds,
      matchedIntentTags: ['SENSITIVE_BLOCKED'],
      matchedPatternKind: 'sensitive_blocked',
      reply: local.reply,
      guardrailBlocked: true,
      suggestions: [],
    };
  }

  const isClarification = isClarificationReplyText(local.reply);
  if (!isClarification) {
    const isGuided = isGuidedHaircutFlowTurn(rawMessage, history, publicContext.barbers);
    const patternKind = matchConversationalPatternKind(rawMessage);
    const matchedPatternKind: ConversationalPatternKind = isGuided
      ? 'guided_haircut'
      : patternKind || 'public_salon_info';

    const suggestions = buildFollowUpSuggestions(
      rawMessage,
      local.reply,
      lang,
      publicContext,
      history,
      { preBookingSummary: local.preBookingSummary }
    );

    return {
      matched: true,
      isUnclearFallback: false,
      intentIds,
      matchedIntentTags,
      matchedPatternKind,
      reply: local.reply,
      guardrailBlocked: false,
      preBookingSummary: local.preBookingSummary,
      suggestions,
    };
  }

  // 3. Before defaulting to "I didn't understand", check `intentDictionary` & conversational patterns from salonIntents.ts
  const recentAssistantTexts = history.filter((h) => h.role === 'model').map((h) => h.text);
  const matchedPattern = matchConversationalPatternKind(rawMessage);

  if (
    matchedPattern === 'crowd_availability' ||
    matchedIntentTags.includes('AVAILABILITY_QUERY') ||
    intentIds.includes('availability_crowd')
  ) {
    const reply = buildCrowdPublicSummaryReply(lang, publicContext);
    return {
      matched: true,
      isUnclearFallback: false,
      intentIds,
      matchedIntentTags,
      matchedPatternKind: 'crowd_availability',
      reply,
      guardrailBlocked: false,
      suggestions: buildFollowUpSuggestions(rawMessage, reply, lang, publicContext, history),
    };
  }

  if (
    matchedPattern === 'human_support' ||
    matchedIntentTags.includes('HUMAN_SUPPORT_REQUEST')
  ) {
    const reply = buildHumanSupportPublicReply(lang);
    return {
      matched: true,
      isUnclearFallback: false,
      intentIds,
      matchedIntentTags,
      matchedPatternKind: 'human_support',
      reply,
      guardrailBlocked: false,
      suggestions: buildFollowUpSuggestions(rawMessage, reply, lang, publicContext, history),
    };
  }

  if (matchedPattern === 'conversational_question') {
    const reply = pickVariedTemplate(
      getConversationalQuestionReadyReplies(lang),
      rawMessage,
      recentAssistantTexts
    );
    return {
      matched: true,
      isUnclearFallback: false,
      intentIds,
      matchedIntentTags,
      matchedPatternKind: 'conversational_question',
      reply,
      guardrailBlocked: false,
      suggestions: buildFollowUpSuggestions(rawMessage, reply, lang, publicContext, history),
    };
  }

  if (
    matchedPattern === 'conversational_understanding' ||
    matchedIntentTags.includes('CONVERSATIONAL_CHECK') ||
    intentIds.includes('conversational_check')
  ) {
    const reply = pickVariedTemplate(
      getConversationalUnderstandingReplies(lang, null),
      rawMessage,
      recentAssistantTexts
    );
    return {
      matched: true,
      isUnclearFallback: false,
      intentIds,
      matchedIntentTags,
      matchedPatternKind: 'conversational_understanding',
      reply,
      guardrailBlocked: false,
      suggestions: buildFollowUpSuggestions(rawMessage, reply, lang, publicContext, history),
    };
  }

  if (
    matchedPattern === 'greeting' ||
    matchedIntentTags.includes('GREETING') ||
    intentIds.includes('greeting')
  ) {
    const barbersLine =
      publicContext.barbers.length > 0
        ? publicContext.barbers.map((b) => b.name).join(' • ')
        : 'Salon Boumlik';
    const reply = pickVariedTemplate(
      getPureGreetingReplies(lang, barbersLine),
      rawMessage,
      recentAssistantTexts
    );
    return {
      matched: true,
      isUnclearFallback: false,
      intentIds,
      matchedIntentTags,
      matchedPatternKind: 'greeting',
      reply,
      guardrailBlocked: false,
      suggestions: buildFollowUpSuggestions(rawMessage, reply, lang, publicContext, history),
    };
  }

  if (
    matchedPattern === 'thanks' ||
    matchedIntentTags.includes('THANKS') ||
    intentIds.includes('thanks')
  ) {
    const reply = pickVariedTemplate(
      getThanksReplies(lang),
      rawMessage,
      recentAssistantTexts
    );
    return {
      matched: true,
      isUnclearFallback: false,
      intentIds,
      matchedIntentTags,
      matchedPatternKind: 'thanks',
      reply,
      guardrailBlocked: false,
      suggestions: buildFollowUpSuggestions(rawMessage, reply, lang, publicContext, history),
    };
  }

  if (matchedPattern === 'short_affirmation') {
    const reply = pickVariedTemplate(
      getShortAffirmationReplies(lang, { mode: 'general' }),
      rawMessage,
      recentAssistantTexts
    );
    return {
      matched: true,
      isUnclearFallback: false,
      intentIds,
      matchedIntentTags,
      matchedPatternKind: 'short_affirmation',
      reply,
      guardrailBlocked: false,
      suggestions: buildFollowUpSuggestions(rawMessage, reply, lang, publicContext, history),
    };
  }

  if (matchedPattern === 'short_negation') {
    const reply = pickVariedTemplate(
      getShortNegationAlternativeReplies(lang, { mode: 'general' }),
      rawMessage,
      recentAssistantTexts
    );
    return {
      matched: true,
      isUnclearFallback: false,
      intentIds,
      matchedIntentTags,
      matchedPatternKind: 'short_negation',
      reply,
      guardrailBlocked: false,
      suggestions: buildFollowUpSuggestions(rawMessage, reply, lang, publicContext, history),
    };
  }

  // 4. Default polite "Didn't understand" clarification only when no conversational/public intent matched
  const clarificationReply =
    local.reply ||
    pickVariedTemplate(
      getFallbackClarificationReplies(lang),
      rawMessage,
      recentAssistantTexts
    );
  return {
    matched: false,
    isUnclearFallback: true,
    intentIds,
    matchedIntentTags,
    matchedPatternKind: 'unclear_clarification',
    reply: clarificationReply,
    guardrailBlocked: false,
    suggestions: buildFollowUpSuggestions(
      rawMessage,
      clarificationReply,
      lang,
      publicContext,
      history
    ),
  };
}
