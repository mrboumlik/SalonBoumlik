import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CalendarCheck2,
  ChevronDown,
  ChevronUp,
  Clock,
  ExternalLink,
  MapPin,
  MessageCircle,
  Scissors,
  Send,
  ShieldCheck,
  Sparkles,
  Ticket,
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
import { formatDurationMinutes, getCurrencyName, pickLang } from '../utils/i18n';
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
  type AssistantBookingState,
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

  const srvLine = topServices
    ? `\n• ${pickLang(lang, {
        ar: 'خدمات متوفرة:',
        fr: 'Prestations phares :',
        amz: 'ⵜⵉⵏⴰⴼⵓⵜⵉⵏ:',
        en: 'Popular services:',
        es: 'Servicios destacados:',
        zh: '热门服务：',
        pt: 'Serviços populares:',
        de: 'Beliebte Services:',
        hi: 'लोकप्रिय सेवाएं:',
      })} ${topServices}`
    : '';
  const slotLine = slotHint
    ? `\n• ${pickLang(lang, {
        ar: 'وقت متاح آخر:',
        fr: 'Autre créneau public libre :',
        amz: 'ⴰⵣⵎⵣ ⵢⴰⴹⵏ ⵢⴰⵔⴰⵏ:',
        en: 'Next public opening:',
        es: 'Otro turno disponible:',
        zh: '其他空闲时段：',
        pt: 'Outro horário disponível:',
        de: 'Nächster freier Termin:',
        hi: 'अगला उपलब्ध समय:',
      })} ${slotHint}`
    : '';
  const altBarberAr = altBarber ? ` أو عند ${altBarber.name.split(' ')[0]}` : '';
  const reply = `${pickLang(lang, {
    ar: `ما كاين حتى مشكل خويا! 👌 واش بغيتي تشوف قائمة الخدمات والأثمنة، ولا نشوفو ليك وقت آخر خاوي${altBarberAr}؟`,
    fr: 'Pas de souci ! 👌 Souhaitez-vous voir nos services et tarifs à la place, ou vérifier un autre créneau disponible ?',
    amz: 'ⵓⵔ ⵉⵍⵍⵉ ⵓⵎⵓⴽⵔⵉⵙ! 👌 ⵜⵔⵉⴷ ⴰⴷ ⵜⵥⵕⴷ ⵜⵉⵏⴰⴼⵓⵜⵉⵏ ⴷ ⵉⵜⵉⴳⵏ, ⵏⵖ ⴰⴷ ⵏⵙⵉⴳⴳⵍ ⴰⴽⵓⴷ ⵢⴰⴹⵏ ⵢⴰⵔⴰⵏ?',
    en: 'No problem at all! 👌 Would you like to see our services instead, or shall we check another available time?',
    es: '¡Sin problema! 👌 ¿Te gustaría ver nuestros servicios y tarifas en su lugar o prefieres revisar otro horario disponible?',
    zh: '没问题！👌 您想先查看我们的服务与价格，还是看看其他空余时段？',
    pt: 'Sem problema! 👌 Gostaria de ver os nossos serviços e preços ou verificar outro horário disponível?',
    de: 'Kein Problem! 👌 Möchten Sie stattdessen unsere Services & Preise sehen oder einen anderen freien Termin prüfen?',
    hi: 'कोई बात नहीं! 👌 क्या आप हमारी सेवाएं व कीमतें देखना चाहेंगे, या कोई अन्य उपलब्ध समय देखें?',
  })}${srvLine}${slotLine}`;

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
  hasMobileBottomBar?: boolean;
  onOpenBooking: (barberId?: string) => void;
  onOpenTrackBooking?: () => void;
  selectedBarberId?: string;
  bookingState?: AssistantBookingState;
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
      zh: '今天',
      pt: 'Hoje',
      de: 'Heute',
      hi: 'आज',
    });
  }
  if (offset === 1) {
    return pickLang(lang, {
      ar: 'غداً',
      fr: 'Demain',
      en: 'Tomorrow',
      amz: 'ⴰⵙⴽⴽⴰ',
      es: 'Mañana',
      zh: '明天',
      pt: 'Amanhã',
      de: 'Morgen',
      hi: 'कल',
    });
  }
  const dayNames: Record<number, Record<Language, string>> = {
    0: { ar: 'الأحد', fr: 'Dimanche', en: 'Sunday', amz: 'ⴰⵙⴰⵎⴰⵙ', es: 'Domingo', zh: '周日', pt: 'Domingo', de: 'Sonntag', hi: 'रविवार' },
    1: { ar: 'الإثنين', fr: 'Lundi', en: 'Monday', amz: 'ⴰⵢⵏⴰⵙ', es: 'Lunes', zh: '周一', pt: 'Segunda', de: 'Montag', hi: 'सोमवार' },
    2: { ar: 'الثلاثاء', fr: 'Mardi', en: 'Tuesday', amz: 'ⴰⵙⵉⵏⴰⵙ', es: 'Martes', zh: '周二', pt: 'Terça', de: 'Dienstag', hi: 'मंगलवार' },
    3: { ar: 'الأربعاء', fr: 'Mercredi', en: 'Wednesday', amz: 'ⴰⴽⵕⴰⵙ', es: 'Miércoles', zh: '周三', pt: 'Quarta', de: 'Mittwoch', hi: 'बुधवार' },
    4: { ar: 'الخميس', fr: 'Jeudi', en: 'Thursday', amz: 'ⴰⴽⵡⴰⵙ', es: 'Jueves', zh: '周四', pt: 'Quinta', de: 'Donnerstag', hi: 'गुरुवार' },
    5: { ar: 'الجمعة', fr: 'Vendredi', en: 'Friday', amz: 'ⵙⵉⵎⵡⴰⵙ', es: 'Viernes', zh: '周五', pt: 'Sexta', de: 'Freitag', hi: 'शुक्रवार' },
    6: { ar: 'السبت', fr: 'Samedi', en: 'Saturday', amz: 'ⴰⵙⵉⴹⵢⴰⵙ', es: 'Sábado', zh: '周六', pt: 'Sábado', de: 'Samstag', hi: 'शनिवार' },
  };
  const d = dayNames[date.getDay()] || dayNames[0];
  return pickLang(lang, d);
}

const FACE_SHAPES = [
  {
    id: 'oval',
    label: { ar: 'بيضاوي (متناسق)', fr: 'Ovale', en: 'Oval', amz: 'ⵓⴳⵍⴰⵢ', es: 'Ovalado', zh: '鹅蛋脸（均衡）', pt: 'Oval', de: 'Oval', hi: 'अंडाकार (संतुलित)' },
  },
  {
    id: 'round',
    label: { ar: 'دائري', fr: 'Rond', en: 'Round', amz: 'ⴰⵎⵣⵡⴰⵔ', es: 'Redondo', zh: '圆脸', pt: 'Redondo', de: 'Rund', hi: 'गोल' },
  },
  {
    id: 'square',
    label: { ar: 'مربع / فك عريض', fr: 'Carré', en: 'Square', amz: 'ⴰⵎⴽⴽⵓⵥ', es: 'Cuadrado', zh: '方脸 / 宽下颌', pt: 'Quadrado', de: 'Eckig', hi: 'चौकोर / चौड़ा जबड़ा' },
  },
  {
    id: 'oblong',
    label: { ar: 'طويل / مستطيل', fr: 'Allongé', en: 'Oblong / Long', amz: 'ⴰⵖⵣⴼⴰⵏ', es: 'Alargado', zh: '长脸', pt: 'Alongado', de: 'Länglich', hi: 'लंबा' },
  },
  {
    id: 'heart',
    label: { ar: 'مثلث / جبهة عريضة', fr: 'Triangulaire / Cœur', en: 'Heart / Diamond', amz: 'ⴰⴽⵔⴹⴰⵏ', es: 'Corazón / Diamante', zh: '心形 / 菱形脸', pt: 'Coração / Diamante', de: 'Herz- / Rautenform', hi: 'हार्ट / डायमंड' },
  },
  {
    id: 'unsure',
    label: { ar: 'لست متأكداً', fr: 'Je ne sais pas', en: 'Not sure', amz: 'ⵓⵔ ⵙⵙⵉⵏⵖ', es: 'No estoy seguro', zh: '不确定', pt: 'Não tenho a certeza', de: 'Nicht sicher', hi: 'निश्चित नहीं' },
  },
];

const HAIR_TYPES = [
  {
    id: 'straight',
    label: { ar: 'أملس (رطب)', fr: 'Lisse', en: 'Straight', amz: 'ⵉⵍⵎⵎⴰⵢⵏ', es: 'Liso', zh: '直发', pt: 'Liso', de: 'Glatt', hi: 'सीधे बाल' },
  },
  {
    id: 'wavy',
    label: { ar: 'متموج (Bouclé خفيف)', fr: 'Ondulé', en: 'Wavy', amz: 'ⵉⵜⵜⵓⵎⵓⵜⵜⵉⵏ', es: 'Ondulado', zh: '微卷 / 波浪发', pt: 'Ondulado', de: 'Wellig', hi: 'लहरदार बाल' },
  },
  {
    id: 'curly',
    label: { ar: 'مجعد (Curly)', fr: 'Bouclé / Frisé', en: 'Curly', amz: 'ⵉⴽⵎⵎⴰⵛⵏ', es: 'Rizado', zh: '卷发', pt: 'Encaracolado', de: 'Lockig', hi: 'घुंघराले बाल' },
  },
  {
    id: 'coarse',
    label: { ar: 'خشن / كثيف', fr: 'Épais / Crépu', en: 'Thick / Coarse', amz: 'ⵉⵇⵇⵓⵔⵏ', es: 'Grueso', zh: '粗硬 / 浓密发质', pt: 'Grosso / Espesso', de: 'Dick / Kräftig', hi: 'मोटे / घने बाल' },
  },
  {
    id: 'fine',
    label: { ar: 'خفيف / رقيق', fr: 'Fin / Clairsemé', en: 'Fine / Thin', amz: 'ⵉⴼⵙⵙⵓⵙⵏ', es: 'Fino', zh: '细软发质', pt: 'Fino', de: 'Fein / Dünn', hi: 'पतले / हल्के बाल' },
  },
  {
    id: 'short_sides',
    label: { ar: 'قصير حالياً', fr: 'Court actuellement', en: 'Currently Short', amz: 'ⵉⴳⵣⵣⵓⵍⵏ', es: 'Corto ahora', zh: '目前偏短', pt: 'Curto atualmente', de: 'Aktuell kurz', hi: 'अभी छोटे बाल' },
  },
];

const BEARD_OPTIONS = [
  {
    id: 'none',
    label: { ar: 'حلق كامل (بدون لحية)', fr: 'Rasé de près', en: 'Clean Shaven', amz: 'ⵡⴰⵔ ⵜⴰⵎⴰⵔⵜ', es: 'Afeitado total', zh: '全剃净（无须）', pt: 'Barba feita', de: 'Glatt rasiert', hi: 'क्लीन शेव' },
  },
  {
    id: 'light_stubble',
    label: { ar: 'لحية خفيفة (طراساج)', fr: 'Barbe courte / 3 jours', en: 'Light Stubble & Line-up', amz: 'ⵜⴰⵎⴰⵔⵜ ⵜⴰⴼⵙⵙⴰⵙⵜ', es: 'Barba corta', zh: '浅胡茬与修边', pt: 'Barba curta / 3 dias', de: 'Dreitagebart & Kontur', hi: 'हल्की दाढ़ी और लाइन-अप' },
  },
  {
    id: 'boxed_trimmed',
    label: { ar: 'لحية متوسطة محددة', fr: 'Barbe structurée', en: 'Structured Medium Beard', amz: 'ⵜⴰⵎⴰⵔⵜ ⵜⴰⵏⴰⵎⵎⴰⵙⵜ', es: 'Barba definida', zh: '中等修型胡须', pt: 'Barba média estruturada', de: 'Konturierter Vollbart (mittel)', hi: 'मध्यम सजी हुई दाढ़ी' },
  },
  {
    id: 'full_groomed',
    label: { ar: 'لحية كثيفة ومنسقة', fr: 'Barbe longue soignée', en: 'Full Groomed Beard', amz: 'ⵜⴰⵎⴰⵔⵜ ⵉⵖⵣⵣⵉⴼⵏ', es: 'Barba completa', zh: '浓密精修大胡须', pt: 'Barba longa cuidada', de: 'Gepflegter Vollbart', hi: 'घनी और सजी हुई पूरी दाढ़ी' },
  },
];

const LOOK_GOALS = [
  {
    id: 'modern_fade',
    label: { ar: 'تدريج عصري (Taper / Fade)', fr: 'Dégradé moderne (Taper/Fade)', en: 'Modern Taper / Fade', amz: 'ⵜⴰⴽⵔⴹⴰ ⵜⴰⵎⴰⵢⵏⵓⵜ', es: 'Degradado moderno', zh: '现代渐变 (Taper / Fade)', pt: 'Degradê moderno (Taper/Fade)', de: 'Moderner Taper / Fade', hi: 'मॉडर्न टेपर / फ़ेड' },
  },
  {
    id: 'classic_clean',
    label: { ar: 'كلاسيكي أنيق للعمل/الدراسة', fr: 'Classique élégant', en: 'Classic & Executive', amz: 'ⴰⴽⵍⴰⵙⵉⴽ ⵉⴼⵓⵍⴽⵉⵏ', es: 'Clásico elegante', zh: '经典商务 / 校园利落风', pt: 'Clássico elegante', de: 'Klassisch & gepflegt', hi: 'क्लासिक और प्रोफेशनल' },
  },
  {
    id: 'low_maintenance',
    label: { ar: 'عملي وسهل التصفيف يومياً', fr: 'Facile à coiffer', en: 'Low Maintenance', amz: 'ⵉⵙⵔⵅⵓⵏ ⵉ ⵓⵙⵎⵙⴰⵙ', es: 'Fácil de peinar', zh: '日常好打理', pt: 'Fácil de pentear', de: 'Pflegeleicht', hi: 'रोज़ाना आसान स्टाइलिंग' },
  },
  {
    id: 'vip_occasion',
    label: { ar: 'مناسبة خاصة / عرس + عناية', fr: 'Événement / Mariage + Soin', en: 'Special Occasion & Care', amz: 'ⵜⴰⴼⵓⴳⵍⴰ + ⴰⵙⵓⵊⵊⵉ', es: 'Evento especial + cuidado', zh: '重要场合 / 婚礼护理套装', pt: 'Ocasião especial + cuidado', de: 'Besonderer Anlass + Pflege', hi: 'खास अवसर / शादी + केयर' },
  },
];

export const SalonSmartAssistant: React.FC<SalonSmartAssistantProps> = ({
  hidden = false,
  hasMobileBottomBar = false,
  onOpenBooking,
  onOpenTrackBooking,
  selectedBarberId = 'hassan',
  bookingState,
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
  const [showDraftDetails, setShowDraftDetails] = useState(false);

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

  const resolveBarberIdFromContext = useCallback(
    (preferredText?: string): string | undefined => {
      const matchInText = (raw?: string): string | undefined => {
        if (!raw) return undefined;
        const norm = normalizeAssistantText(raw);
        if (!norm) return undefined;
        const matches: string[] = [];
        for (const barber of activeBarbers) {
          const candidates = [
            barber.id,
            barber.name.ar,
            barber.name.fr,
            barber.name.en,
            barber.name[lang],
            barber.name.ar?.split(' ')[0],
            barber.name.fr?.split(' ')[0],
          ]
            .filter(Boolean)
            .map((v) => normalizeAssistantText(String(v)));
          if (candidates.some((token) => token.length >= 3 && norm.includes(token))) {
            matches.push(barber.id);
          }
        }
        return matches.length === 1 ? matches[0] : undefined;
      };

      const direct = matchInText(preferredText);
      if (direct) return direct;

      if (pendingPreBooking?.barberName) {
        const preMatch = matchInText(pendingPreBooking.barberName);
        if (preMatch) return preMatch;
      }

      for (let i = messages.length - 1; i >= Math.max(0, messages.length - 4); i--) {
        const m = messages[i];
        const found = matchInText(m.text);
        if (found) return found;
      }

      if (
        bookingState &&
        bookingState.bookingStep !== null &&
        bookingState.selectedBarberId &&
        activeBarbers.some((b) => b.id === bookingState.selectedBarberId)
      ) {
        return bookingState.selectedBarberId;
      }
      return undefined;
    },
    [activeBarbers, lang, pendingPreBooking, messages, bookingState]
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
        label: pickLang(lang, {
          ar: b.labelAr,
          fr: b.labelFr,
          amz: b.labelAmz,
          en: b.labelEn,
          es: b.labelEs,
          zh: b.labelZh,
          pt: b.labelPt,
          de: b.labelDe,
          hi: b.labelHi,
        }),
        priceMAD: b.bundlePriceMAD,
      }));

    const barbersSummary = activeBarbers.map((b) => ({
      name: pickLang(lang, b.name),
      specialty: b.specialty
        ? pickLang(lang, b.specialty)
        : pickLang(lang, {
            ar: 'حلاقة عصرية وتنسيق اللحية',
            fr: 'Dégradés & Barbe',
            en: 'Fades & Beard Styling',
            amz: 'ⵜⴰⴽⵔⴹⴰ ⴷ ⵜⵎⴰⵔⵜ',
            es: 'Degradados y Barba',
            zh: '现代渐变与胡须造型',
            pt: 'Degradês e Barba',
            de: 'Fades & Bartstyling',
            hi: 'फ़ेड्स और बियर्ड स्टाइलिंग',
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
      ...(bookingState ? { currentBookingState: bookingState } : {}),
    };
  }, [
    activeBarbers,
    bookingState,
    bookings,
    lang,
    profilesMap,
    salonSettings,
    schedulesMap,
    selectedBarberId,
    shopPricingConfig,
  ]);

  const hasActiveDraftContext = Boolean(
    bookingState &&
      (bookingState.bookingStep !== null || bookingState.selectedServices.length > 0)
  );

  const starterChips = useMemo(() => {
    const firstChip = hasActiveDraftContext
      ? {
          id: 'draft_summary',
          label: pickLang(lang, {
            ar: 'ملخص اختياري والخطوة الحالية؟',
            fr: 'Résumé de ma sélection & étape ?',
            amz: 'ⴰⵙⴽⴽⵉⵍ ⵏ ⵓⵃⵊⴰⵣ ⵉⵏⵓ?',
            en: 'My current selection & next step?',
            es: '¿Resumen de mi selección y paso actual?',
            zh: '我当前的选择和下一步？',
            pt: 'Resumo da minha seleção e passo atual?',
            de: 'Meine aktuelle Auswahl & nächster Schritt?',
            hi: 'मेरा वर्तमान चयन और अगला कदम?',
          }),
        }
      : {
          id: 'hours',
          label: pickLang(lang, {
            ar: 'أوقات العمل والعنوان والاتجاهات؟',
            fr: 'Horaires & adresse ?',
            amz: 'ⵉⵎⵉⵔⵏ ⴷ ⵓⴷⵖⴰⵔ?',
            en: 'Opening hours & directions?',
            es: '¿Horarios y dirección?',
            zh: '营业时间与门店地址？',
            pt: 'Horários e localização?',
            de: 'Öffnungszeiten & Adresse?',
            hi: 'खुलने का समय और पता?',
          }),
        };
    return [
      firstChip,
      {
        id: 'slots',
        label: pickLang(lang, {
          ar: 'شنو الأوقات المتاحة اليوم وغداً؟',
          fr: 'Créneaux libres aujourd’hui et demain ?',
          amz: 'ⵉⵣⵎⴰⵣ ⵢⴰⵔⴰⵏ ⴰⵙⵙ-ⴰ?',
          en: 'Open slots today & tomorrow?',
          es: '¿Turnos libres hoy y mañana?',
          zh: '今天和明天有哪些空余时段？',
          pt: 'Vagas hoje e amanhã?',
          de: 'Freie Termine heute & morgen?',
          hi: 'आज और कल उपलब्ध समय?',
        }),
      },
      {
        id: 'prices',
        label: pickLang(lang, {
          ar: 'شنو الخدمات والأثمنة المتوفرة؟',
          fr: 'Services & tarifs ?',
          amz: 'ⵜⵉⵏⴰⴼⵓⵜⵉⵏ ⴷ ⵉⵜⵉⴳⵏ?',
          en: 'Services & pricing?',
          es: '¿Servicios y precios?',
          zh: '有哪些服务项目和价格？',
          pt: 'Serviços e preços?',
          de: 'Services & Preise?',
          hi: 'सेवाएं और कीमतें क्या हैं?',
        }),
      },
      {
        id: 'lost_ticket',
        label: pickLang(lang, {
          ar: 'نسيت كود التذكرة (#SB-)؟',
          fr: 'Code ticket (#SB-) oublié ?',
          amz: 'ⵜⵜⵓⵖ ⵓⵟⵟⵓⵏ ⵏ ⵜⵉⴽⵉ (#SB-)?',
          en: 'Forgot my ticket code (#SB-)?',
          es: '¿Olvidaste tu código de ticket (#SB-)?',
          zh: '忘记预约单号 (#SB-) 怎么办？',
          pt: 'Esqueceu o código do bilhete (#SB-)?',
          de: 'Ticketcode (#SB-) vergessen?',
          hi: 'टिकट कोड (#SB-) भूल गए?',
        }),
      },
      {
        id: 'cut',
        label: pickLang(lang, {
          ar: 'بغيت نصيحة لقصة مناسبة ليا',
          fr: 'Conseil de coupe selon mon visage',
          amz: 'ⵜⴰⴽⵔⴹⴰ ⵉⴼⵓⵍⴽⵉⵏ ⵉ ⵡⵓⴷⵎ ⵉⵏⵓ',
          en: 'Haircut recommendation for my face',
          es: 'Consejo de corte según mi rostro',
          zh: '根据脸型推荐适合我的发型',
          pt: 'Conselho de corte para o meu rosto',
          de: 'Frisuren-Empfehlung für mein Gesicht',
          hi: 'मेरे चेहरे के अनुसार हेयरकट सलाह',
        }),
      },
    ];
  }, [hasActiveDraftContext, lang]);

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
          const tracking = buildOwnTicketTrackingReply(cleanText, lang, sourceBookings, publicContext);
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

    const composedPrompt = pickLang(lang, {
      ar: `بغيت اقتراح قصة وتنسيق مناسب حسب المواصفات ديالي: شكل الوجه (${faceLabel})، نوع الشعر (${hairLabel})، اللحية (${beardLabel})، اللوك المطلوب (${goalLabel})${noteClean ? `، ملاحظة: ${noteClean}` : ''}. شنو القصات وخدمات صالون بومليك المناسبة ليا وعلاش؟`,
      fr: `Conseil coupe & barbe : Visage (${faceLabel}), Cheveux (${hairLabel}), Barbe (${beardLabel}), Style souhaité (${goalLabel})${noteClean ? `, Note: ${noteClean}` : ''}. Quelles coupes et prestations du salon me conseillez-vous ?`,
      amz: `ⴰⵙⵜⴰⵢ ⵏ ⵜⴽⵔⴹⴰ ⴷ ⵜⵎⴰⵔⵜ: ⵓⴷⵎ (${faceLabel}), ⴰⵣⵣⴰⵔ (${hairLabel}), ⵜⴰⵎⴰⵔⵜ (${beardLabel}), ⴰⵎⵓⴽⵏ (${goalLabel})${noteClean ? `, ⵜⴰⵎⴰⵜⴰⵔⵜ: ${noteClean}` : ''}. ⵎⴰⵏ ⵜⴰⴽⵔⴹⴰ ⴷ ⵜⵉⵏⴰⴼⵓⵜⵉⵏ ⵉⴼⵓⵍⴽⵉⵏ?`,
      en: `Haircut & grooming recommendation: Face shape (${faceLabel}), Hair type (${hairLabel}), Beard (${beardLabel}), Goal (${goalLabel})${noteClean ? `, Note: ${noteClean}` : ''}. Which styles and Salon Boumlik services suit me best?`,
      es: `Consejo de corte y barba: Rostro (${faceLabel}), Cabello (${hairLabel}), Barba (${beardLabel}), Estilo (${goalLabel})${noteClean ? `, Nota: ${noteClean}` : ''}. ¿Qué cortes y servicios me recomiendas?`,
      zh: `发型与修须建议需求：脸型（${faceLabel}）、发质（${hairLabel}）、胡须偏好（${beardLabel}）、期望风格（${goalLabel}）${noteClean ? `、补充说明：${noteClean}` : ''}。请问推荐哪些发型与 Salon Boumlik 服务？`,
      pt: `Conselho de corte e barba: Rosto (${faceLabel}), Cabelo (${hairLabel}), Barba (${beardLabel}), Objetivo (${goalLabel})${noteClean ? `, Nota: ${noteClean}` : ''}. Que estilos e serviços do Salon Boumlik me aconselham?`,
      de: `Frisur- & Bartberatung: Gesichtsform (${faceLabel}), Haartyp (${hairLabel}), Bart (${beardLabel}), Ziel (${goalLabel})${noteClean ? `, Hinweis: ${noteClean}` : ''}. Welche Schnitte und Services bei Salon Boumlik passen zu mir?`,
      hi: `हेयरकट और ग्रूमिंग सलाह: चेहरे का आकार (${faceLabel}), बाल (${hairLabel}), दाढ़ी (${beardLabel}), लक्ष्य (${goalLabel})${noteClean ? `, नोट: ${noteClean}` : ''}। कौन से स्टाइल और सैलून बौमलिक सेवाएं मेरे लिए सबसे उपयुक्त हैं?`,
    });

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
      zh: '智能助手',
      pt: 'Assistente',
      de: 'Hilfe',
      hi: 'स्मार्ट सहायता',
    }),
    launcherAria: pickLang(lang, {
      ar: 'فتح مساعد صالون بومليك الذكي',
      fr: 'Ouvrir l’assistant intelligent Salon Boumlik',
      en: 'Open Salon Boumlik Smart Assistant',
      amz: 'ⵕⵥⵎ ⴰⵎⴰⵡⴰⵙ ⵏ ⵙⴰⵍⵓⵏ ⴱⵓⵎⵍⵉⴽ',
      es: 'Abrir asistente inteligente Salon Boumlik',
      zh: '打开 Salon Boumlik 智能助手',
      pt: 'Abrir assistente inteligente Salon Boumlik',
      de: 'Salon Boumlik Smart-Assistent öffnen',
      hi: 'सैलून बूमलिक स्मार्ट असिस्टेंट खोलें',
    }),
    title: pickLang(lang, {
      ar: 'مساعد صالون بومليك الذكي',
      fr: 'Assistant Salon Boumlik',
      en: 'Salon Boumlik Smart Assistant',
      amz: 'ⴰⵎⴰⵡⴰⵙ ⵏ ⵙⴰⵍⵓⵏ ⴱⵓⵎⵍⵉⴽ',
      es: 'Asistente Salon Boumlik',
      zh: 'Salon Boumlik 智能助手',
      pt: 'Assistente Salon Boumlik',
      de: 'Salon Boumlik Assistent',
      hi: 'सैलून बूमलिक स्मार्ट असिस्टेंट',
    }),
    subtitle: pickLang(lang, {
      ar: 'استفسارات الزبناء، الأوقات المفتوحة، واقتراح القصات المناسبة',
      fr: 'Infos clients, créneaux disponibles & conseils de coupe',
      en: 'Client Q&A, open slots & tailored haircut advice',
      amz: 'ⵉⵏⵖⵎⵉⵙⵏ ⵏ ⵉⵎⵣⴷⴰⵖ, ⵉⵣⵎⴰⵣ ⵢⴰⵔⴰⵏ ⴷ ⵓⵙⵜⴰⵢ ⵏ ⵜⴽⵔⴹⴰ',
      es: 'Consultas de clientes, turnos disponibles y consejos de corte',
      zh: '顾客咨询、空余时段查询与定制发型建议',
      pt: 'Informações, vagas disponíveis e conselhos de corte',
      de: 'Kundenfragen, freie Termine & individuelle Schnittberatung',
      hi: 'ग्राहक प्रश्न, उपलब्ध स्लॉट और हेयरकट सलाह',
    }),
    privacyBadge: pickLang(lang, {
      ar: 'مساعد عمومي للزبناء فقط — بدون أي بيانات شخصية للزبناء أو حسابات داخلية',
      fr: 'Assistant public uniquement — aucune donnée privée ni compte interne',
      en: 'Public client assistant only — zero access to private client data or finances',
      amz: 'ⴰⵎⴰⵡⴰⵙ ⴰⴳⴷⵓⴷⴰⵏ ⵖⴰⵙ — ⵡⴰⵔ ⵉⵏⵖⵎⵉⵙⵏ ⵉⵙⵍⵉⴳⵏ',
      es: 'Asistente público solamente — sin acceso a datos privados ni finanzas',
      zh: '仅面向顾客的公共助手 — 绝不访问隐私数据或内部账务',
      pt: 'Assistente público apenas — sem acesso a dados privados ou finanças',
      de: 'Öffentlicher Kundenassistent — kein Zugriff auf private Daten oder Finanzen',
      hi: 'केवल सार्वजनिक ग्राहक सहायक — निजी डेटा या खातों तक कोई पहुंच नहीं',
    }),
    tabChat: pickLang(lang, {
      ar: 'الدردشة والاستفسار',
      fr: 'Discussion & Infos',
      en: 'Chat & Q&A',
      amz: 'ⴰⵎⵙⴰⵡⴰⵍ',
      es: 'Chat y Consultas',
      zh: '问答咨询',
      pt: 'Conversa e Infos',
      de: 'Chat & Fragen',
      hi: 'चैट और प्रश्न',
    }),
    tabStyle: pickLang(lang, {
      ar: 'مستشار القصة والستايل',
      fr: 'Conseiller Coupe',
      en: 'Haircut Advisor',
      amz: 'ⴰⵙⵜⴰⵢ ⵏ ⵜⴽⵔⴹⴰ',
      es: 'Asesor de Corte',
      zh: '发型造型顾问',
      pt: 'Consultor de Corte',
      de: 'Frisuren-Berater',
      hi: 'हेयरकट सलाहकार',
    }),
    welcomeTitle: pickLang(lang, {
      ar: 'مرحباً بك في صالون بومليك — تارودانت!',
      fr: 'Bienvenue chez Salon Boumlik — Taroudant !',
      en: 'Welcome to Salon Boumlik — Taroudant!',
      amz: 'ⵎⵔⵃⴱⴰ ⴳ ⵙⴰⵍⵓⵏ ⴱⵓⵎⵍⵉⴽ — ⵜⴰⵔⵓⴷⴰⵏⵜ!',
      es: '¡Bienvenido a Salon Boumlik — Taroudant!',
      zh: '欢迎来到塔鲁丹特 Salon Boumlik！',
      pt: 'Bem-vindo ao Salon Boumlik — Taroudant!',
      de: 'Willkommen bei Salon Boumlik — Taroudant!',
      hi: 'सैलून बूमलिक — तारूदांत में आपका स्वागत है!',
    }),
    welcomeBody: pickLang(lang, {
      ar: 'سولني على أوقات العمل، العنوان، الأثمنة، الأوقات الفارغة للحجز، طريقة استعمال الموقع، أو طلب اقتراح لقصة شعر مناسبة لوجهك وشعرك.',
      fr: 'Posez vos questions sur les horaires, l’adresse, les tarifs, les créneaux disponibles, ou demandez un conseil de coupe adapté.',
      en: 'Ask about opening hours, directions, service prices, open booking slots, how to use the website, or get haircut suggestions.',
      amz: 'ⵙⵇⵙⴰ ⵖⴼ ⵉⵎⵉⵔⵏ ⵏ ⵜⵡⵓⵔⵉ, ⴰⴷⵖⴰⵔ, ⵉⵜⵉⴳⵏ, ⵉⵣⵎⴰⵣ ⵢⴰⵔⴰⵏ ⵏⵖ ⵜⴰⴽⵔⴹⴰ ⵉⴼⵓⵍⴽⵉⵏ.',
      es: 'Pregunta sobre horarios, ubicación, precios, turnos disponibles o pide consejos para tu corte de pelo.',
      zh: '您可以询问营业时间、地址导航、服务价格、可预约时段、网站使用方法，或获取专属发型推荐。',
      pt: 'Pergunte sobre horários, localização, preços, vagas disponíveis ou peça conselhos de corte.',
      de: 'Fragen Sie nach Öffnungszeiten, Anfahrt, Preisen, freien Terminen oder erhalten Sie eine Frisuren-Empfehlung.',
      hi: 'खुलने का समय, पता, सेवा कीमतें, उपलब्ध स्लॉट, वेबसाइट उपयोग या हेयरकट सुझाव के बारे में पूछें।',
    }),
    placeholder: pickLang(lang, {
      ar: 'اكتب سؤالك بالدارجة، العربية أو العربيزي (مثلاً: بغيت المرة ديال حسن)...',
      fr: 'Écrivez votre question ici (FR, Darija, Arabizi)...',
      en: 'Type your question here...',
      amz: 'ⴰⵔⴰ ⴰⵙⵇⵙⵉ ⵏⵏⴽ ⴷⴰ...',
      es: 'Escribe tu pregunta aquí...',
      zh: '在此输入您的问题…',
      pt: 'Escreva a sua pergunta aqui...',
      de: 'Stellen Sie hier Ihre Frage...',
      hi: 'अपना प्रश्न यहाँ लिखें...',
    }),
    thinking: pickLang(lang, {
      ar: 'كايكتب / كيحلل...',
      fr: 'Analyse et écriture...',
      en: 'Analyzing & typing...',
      amz: 'ⴰⵙⵍⴰⴹ ⴷ ⵜⵉⵔⵔⴰ...',
      es: 'Analizando y escribiendo...',
      zh: '正在分析与回复…',
      pt: 'A analisar e escrever...',
      de: 'Analysiert & schreibt...',
      hi: 'विश्लेषण और उत्तर तैयार...',
    }),
    clearChat: pickLang(lang, {
      ar: 'مسح المحادثة',
      fr: 'Effacer',
      en: 'Clear',
      amz: 'ⵙⴼⴹ',
      es: 'Limpiar',
      zh: '清空对话',
      pt: 'Limpar',
      de: 'Löschen',
      hi: 'साफ़ करें',
    }),
    bookNowCta: pickLang(lang, {
      ar: 'احجز موعد الآن',
      fr: 'Réserver maintenant',
      en: 'Book Now',
      amz: 'ⵃⵊⵣ ⴷⵖⵉ',
      es: 'Reservar ahora',
      zh: '立即预约',
      pt: 'Reservar agora',
      de: 'Jetzt buchen',
      hi: 'अभी बुक करें',
    }),
    barberFinalNote: pickLang(lang, {
      ar: 'تذكير مهم: الاقتراحات إرشادية فقط، والقرار النهائي وتفاصيل القصة يضبطها الحلاق معك مباشرة بعد المعاينة.',
      fr: 'Note : ces suggestions sont indicatives ; la décision finale reste avec votre barbier sur place.',
      en: 'Reminder: these are tailored suggestions—final styling is always refined by your barber in person.',
      amz: 'ⵜⴰⵎⴰⵜⴰⵔⵜ: ⴰⵎⴳⴳⴰⵔⵓ ⵉⴳⴰ ⵜⴰⵖⵜⴰⵙⵜ ⵏ ⵓⵎⵣⵡⴰⵔⵓ ⴳ ⵙⴰⵍⵓⵏ.',
      es: 'Nota: son sugerencias orientativas; el barbero ajustará el corte final en persona.',
      zh: '温馨提示：以上推荐仅供参考，最终造型将由理发师到店面诊后为您精细调整。',
      pt: 'Nota: estas sugestões são indicativas; o estilo final é sempre ajustado pelo seu barbeiro presencialmente.',
      de: 'Hinweis: Diese Empfehlungen sind Richtwerte — der Feinschliff erfolgt vor Ort mit Ihrem Barbier.',
      hi: 'नोट: ये सुझाव मार्गदर्शन के लिए हैं — अंतिम स्टाइलिंग आपका नाई सामने देखकर तय करेगा।',
    }),
    submitStyleBtn: pickLang(lang, {
      ar: 'اقترح لي القصة المناسبة',
      fr: 'Suggérer ma coupe idéale',
      en: 'Get Haircut Suggestions',
      amz: 'ⴰⵡⵉ ⵜⴰⴽⵔⴹⴰ ⵉⴼⵓⵍⴽⵉⵏ',
      es: 'Sugerir corte ideal',
      zh: '获取适合我的发型推荐',
      pt: 'Obter sugestões de corte',
      de: 'Frisuren-Vorschläge erhalten',
      hi: 'हेयरकट सुझाव प्राप्त करें',
    }),
  };

  return (
    <>
      {/* Compact, Lightly Translucent Assistant Launcher — zero overlap with booking welcome/loyalty text */}
      <div
        dir="ltr"
        className={`fixed z-40 ${
          hasMobileBottomBar ? 'bottom-[82px]' : 'bottom-3'
        } ${
          isRtl ? 'left-3' : 'right-3'
        } sm:bottom-4 ${
          isRtl ? 'sm:left-auto sm:right-4' : 'sm:right-auto sm:left-4'
        }`}
      >
        <button
          type="button"
          onClick={() => setIsOpen(true)}
          aria-label={uiText.launcherAria}
          title={uiText.title}
          dir={isRtl ? 'rtl' : 'ltr'}
          className="sb-assistant-fab group flex items-center gap-2 px-3 py-1.5 rounded-2xl active:scale-95 text-slate-900 dark:text-zinc-100 border border-amber-500/35 dark:border-amber-500/40 shadow-[0_8px_24px_-6px_rgba(15,23,42,0.16)] dark:shadow-[0_10px_28px_-6px_rgba(0,0,0,0.45)] transition-all duration-200 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
        >
          <span className="flex h-7 w-7 items-center justify-center rounded-xl bg-amber-500/15 dark:bg-amber-500/20 border border-amber-500/35 flex-shrink-0">
            <Sparkles className="w-3.5 h-3.5 text-amber-700 dark:text-amber-300 group-hover:scale-110 transition-transform" />
          </span>
          <span className="text-[11px] font-extrabold whitespace-nowrap pe-0.5">
            {uiText.launcherShort}
          </span>
        </button>
      </div>

      {/* Lightly Translucent Floating Smart Assistant Window */}
      {isOpen && (
        <ModalPortal>
          <div
            dir="ltr"
            className={`fixed inset-0 z-[65] flex items-end justify-center p-2.5 sm:p-5 bg-slate-950/20 sm:bg-transparent ${
              isRtl ? 'sm:justify-end' : 'sm:justify-start'
            }`}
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
              className="sb-assistant-window w-full sm:w-[400px] sm:max-w-[calc(100vw-2.5rem)] h-[82vh] sm:h-[540px] max-h-[calc(100vh-4.5rem)] text-slate-900 dark:text-zinc-100 rounded-3xl border border-amber-500/30 dark:border-amber-500/35 shadow-[0_20px_50px_-12px_rgba(15,23,42,0.28)] dark:shadow-[0_24px_56px_-12px_rgba(0,0,0,0.65)] flex flex-col overflow-hidden"
            >
              {/* Frosted Translucent Header */}
              <div className="px-4 sm:px-5 py-3 bg-white/65 dark:bg-[#181B23]/75 border-b border-stone-200/80 dark:border-zinc-800/80 flex items-center justify-between gap-3 flex-shrink-0">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-9 h-9 rounded-2xl bg-amber-600/95 text-white flex items-center justify-center flex-shrink-0 shadow-xs">
                    <Sparkles className="w-4 h-4" />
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
                      <Trash2 className="w-3.5 h-3.5 flex-shrink-0" />
                      <span className="hidden sm:inline">{uiText.clearChat}</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setIsOpen(false)}
                    aria-label="Close"
                    className="w-9 h-9 rounded-xl bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-700 text-slate-700 dark:text-zinc-200 hover:bg-stone-100 dark:hover:bg-zinc-800 flex items-center justify-center cursor-pointer"
                  >
                    <X className="w-4 h-4 flex-shrink-0" />
                  </button>
                </div>
              </div>

              {/* Privacy Guardrail Strip & Mode Tabs */}
              <div className="px-4 sm:px-5 pt-2.5 pb-2.5 bg-white/55 dark:bg-[#13151B]/65 border-b border-stone-200/80 dark:border-zinc-800/80 space-y-2.5 flex-shrink-0">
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
                  {/* Compact Collapsed-Until-Tapped Booking Context Strip (PII-free) */}
                  {bookingState && hasActiveDraftContext && (
                    <div className="px-4 sm:px-5 py-2 bg-stone-50 dark:bg-[#171A23] border-b border-stone-200 dark:border-zinc-800 flex-shrink-0">
                      <div className="flex items-center justify-between gap-2 text-[11px]">
                        <div className="min-w-0 flex items-center gap-1.5 font-bold text-slate-800 dark:text-zinc-200 truncate">
                          <CalendarCheck2 className="w-3.5 h-3.5 text-amber-600 flex-shrink-0" />
                          {bookingState.bookingStep !== null && (
                            <span className="font-black text-amber-700 dark:text-amber-400 flex-shrink-0 tabular-nums">
                              <bdi dir="ltr">{bookingState.bookingStep}/5</bdi>
                              {bookingState.bookingStepLabel ? ` ${bookingState.bookingStepLabel}` : ''}
                            </span>
                          )}
                          {bookingState.bookingStep !== null && (
                            <span aria-hidden="true" className="text-stone-400">·</span>
                          )}
                          <span className="truncate">{bookingState.selectedBarberName}</span>
                          {bookingState.finalTotalMAD > 0 && (
                            <>
                              <span aria-hidden="true" className="text-stone-400">·</span>
                              <bdi dir="ltr" className="font-black text-slate-900 dark:text-white flex-shrink-0 tabular-nums">
                                {bookingState.finalTotalMAD} MAD
                              </bdi>
                            </>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => setShowDraftDetails((prev) => !prev)}
                          aria-expanded={showDraftDetails}
                          className="min-h-[28px] px-2 rounded-lg bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-700 text-slate-700 dark:text-zinc-200 font-bold inline-flex items-center gap-1 cursor-pointer flex-shrink-0 hover:bg-stone-100 dark:hover:bg-zinc-800 transition-colors"
                        >
                          <span>
                            {pickLang(lang, {
                              ar: 'التفاصيل',
                              fr: 'Détails',
                              en: 'Details',
                              amz: 'ⵉⴼⵔⵓⵔⵉⵜⵏ',
                              es: 'Detalles',
                              zh: '详情',
                              pt: 'Detalhes',
                              de: 'Details',
                              hi: 'विवरण',
                            })}
                          </span>
                          {showDraftDetails ? (
                            <ChevronUp className="w-3 h-3 flex-shrink-0" />
                          ) : (
                            <ChevronDown className="w-3 h-3 flex-shrink-0" />
                          )}
                        </button>
                      </div>

                      {showDraftDetails && (
                        <div className="mt-2 pt-2 border-t border-stone-200/80 dark:border-zinc-800 text-[11px] text-slate-700 dark:text-zinc-300 space-y-1">
                          {(bookingState.selectedDate || bookingState.selectedTimeSlot) && (
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-semibold text-stone-500 dark:text-zinc-400">
                                {pickLang(lang, { ar: 'الموعد:', fr: 'Créneau :', en: 'Slot:', amz: 'ⴰⴽⵓⴷ:', es: 'Turno:', zh: '时段：', pt: 'Horário:', de: 'Termin:', hi: 'समय:' })}
                              </span>
                              <span className="font-bold tabular-nums flex flex-wrap items-center gap-1 justify-end">
                                {bookingState.selectedDate && (
                                  <bdi dir="ltr">{bookingState.selectedDate}</bdi>
                                )}
                                {bookingState.selectedDate && bookingState.selectedTimeSlot && (
                                  <span aria-hidden="true">•</span>
                                )}
                                {bookingState.selectedTimeSlot && (
                                  bookingState.selectedTimeSlot === 'FLEXIBLE' ? (
                                    <span>
                                      {pickLang(lang, { ar: 'مرن', fr: 'Flexible', en: 'Flexible', amz: 'ⵎⵔⵏ', es: 'Flexible', zh: '灵活时间', pt: 'Flexível', de: 'Flexibel', hi: 'लचीला समय' })}
                                    </span>
                                  ) : (
                                    <bdi dir="ltr">{bookingState.selectedTimeSlot}</bdi>
                                  )
                                )}
                              </span>
                            </div>
                          )}
                          {bookingState.selectedServices.map((srv, idx) => (
                            <div key={`${srv.name}-${idx}`} className="flex items-center justify-between gap-2">
                              <span className="truncate">{srv.name}</span>
                              <span className="font-bold flex-shrink-0 tabular-nums">
                                {srv.finalPriceMAD <= 0 ? (
                                  pickLang(lang, { ar: 'فابور (0 MAD)', fr: 'Offert (0 MAD)', en: 'Free (0 MAD)', amz: 'ⴼⴰⴱⵓⵔ (0 MAD)', es: 'Gratis (0 MAD)', zh: '免费 (0 MAD)', pt: 'Grátis (0 MAD)', de: 'Gratis (0 MAD)', hi: 'मुफ़्त (0 MAD)' })
                                ) : (
                                  <bdi dir="ltr">{srv.finalPriceMAD} MAD</bdi>
                                )}
                              </span>
                            </div>
                          ))}
                          {bookingState.totalSavingsMAD > 0 && (
                            <div className="flex items-center justify-between gap-2 text-emerald-700 dark:text-emerald-400 font-bold">
                              <span>
                                {pickLang(lang, { ar: 'التخفيض:', fr: 'Remise :', en: 'Savings:', amz: 'ⴰⵙⵏⵇⵙ:', es: 'Descuento:', zh: '已省：', pt: 'Poupança:', de: 'Ersparnis:', hi: 'बचत:' })}
                              </span>
                              <bdi dir="ltr" className="tabular-nums">-{bookingState.totalSavingsMAD} MAD</bdi>
                            </div>
                          )}
                          <div className="flex items-center justify-between gap-2 pt-1 border-t border-stone-200/60 dark:border-zinc-800/80 font-black text-slate-900 dark:text-white">
                            <span>
                              {pickLang(lang, { ar: 'المجموع والمدة:', fr: 'Total & durée :', en: 'Total & duration:', amz: 'ⴰⵎⴰⵜⴰⵢ:', es: 'Total y duración:', zh: '总价与时长：', pt: 'Total e duração:', de: 'Gesamt & Dauer:', hi: 'कुल राशि व समय:' })}
                            </span>
                            <span className="tabular-nums">
                              <bdi dir="ltr">{bookingState.finalTotalMAD} MAD</bdi> ({getCurrencyName(lang)}) ·{' '}
                              {formatDurationMinutes(lang, bookingState.totalDurationMinutes, {
                                approx: true,
                                compact: true,
                              })}
                            </span>
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  <div className="flex-1 overflow-y-auto px-4 sm:px-5 py-4 space-y-3 bg-stone-50/45 dark:bg-[#0F1116]/55">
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
                                        const targetBarberId =
                                          resolveBarberIdFromContext(chip.label) ||
                                          resolveBarberIdFromContext(msg.text);
                                        setIsOpen(false);
                                        onOpenBooking(targetBarberId);
                                      }}
                                      className="min-h-[34px] max-w-full px-3 py-1.5 rounded-xl bg-amber-50 dark:bg-amber-950/50 hover:bg-amber-100 dark:hover:bg-amber-900/60 border border-amber-300 dark:border-amber-800 text-amber-900 dark:text-amber-200 text-[11px] font-extrabold leading-snug text-start inline-flex items-center gap-1.5 cursor-pointer shadow-2xs transition-colors"
                                    >
                                      <CalendarCheck2 className="w-3 h-3 text-amber-600 flex-shrink-0" />
                                      <span>{chip.label}</span>
                                    </button>
                                  );
                                }
                                  if (chip.type === 'open_track') {
                                    return (
                                      <button
                                        key={`${msg.id}-fu-${idx}`}
                                        type="button"
                                        onClick={() => {
                                          setIsOpen(false);
                                          if (onOpenTrackBooking) {
                                            onOpenTrackBooking();
                                          } else {
                                            onOpenBooking();
                                          }
                                        }}
                                        className="min-h-[34px] max-w-full px-3 py-1.5 rounded-xl bg-white dark:bg-[#161922] hover:bg-amber-50 dark:hover:bg-zinc-800 border border-stone-200 dark:border-zinc-700 text-slate-800 dark:text-zinc-100 text-[11px] font-bold leading-snug text-start inline-flex items-center gap-1.5 cursor-pointer shadow-2xs transition-colors"
                                      >
                                        <Ticket className="w-3 h-3 text-amber-600 flex-shrink-0" />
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
                              zh: '预约前摘要',
                              pt: 'Resumo pré-reserva',
                              de: 'Buchungsübersicht',
                              hi: 'बुकिंग-पूर्व सारांश',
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
                            {pickLang(lang, { ar: 'الحلاق:', fr: 'Barbier :', en: 'Barber:', amz: 'ⴰⵎⵣⵡⴰⵔⵓ:', es: 'Barbero:', zh: '理发师：', pt: 'Barbeiro:', de: 'Barbier:', hi: 'नाई:' })}{' '}
                          </span>
                          <span>{pendingPreBooking.barberName}</span>
                        </div>
                        {pendingPreBooking.serviceLabel && (
                          <div>
                            <span className="font-extrabold">
                              {pickLang(lang, { ar: 'الخدمة:', fr: 'Prestation :', en: 'Service:', amz: 'ⵜⴰⵏⴰⴼⵓⵜ:', es: 'Servicio:', zh: '服务：', pt: 'Serviço:', de: 'Service:', hi: 'सेवा:' })}{' '}
                            </span>
                            <span>{pendingPreBooking.serviceLabel}</span>
                          </div>
                        )}
                        {(pendingPreBooking.preferredDayLabel || pendingPreBooking.nextOpenSlot) && (
                          <div>
                            <span className="font-extrabold">
                              {pickLang(lang, { ar: 'أقرب وقت متاح:', fr: 'Prochain créneau :', en: 'Next open slot:', amz: 'ⴰⵣⵎⵣ ⵢⴰⵔⴰⵏ:', es: 'Próximo turno:', zh: '最近空余时段：', pt: 'Próxima vaga:', de: 'Nächster freier Termin:', hi: 'अगला उपलब्ध समय:' })}{' '}
                            </span>
                            <span>
                              {pendingPreBooking.preferredDayLabel}
                              {pendingPreBooking.preferredDayLabel && pendingPreBooking.nextOpenSlot ? ' • ' : ''}
                              {pendingPreBooking.nextOpenSlot && (
                                <bdi dir="ltr">{pendingPreBooking.nextOpenSlot}</bdi>
                              )}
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
                            const targetBarberId = resolveBarberIdFromContext(
                              pendingPreBooking.barberName
                            );
                            setPendingPreBooking(null);
                            setIsOpen(false);
                            onOpenBooking(targetBarberId);
                          }}
                          className="flex-1 py-2 px-3 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-xs font-black flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                        >
                          <CalendarCheck2 className="w-3.5 h-3.5 flex-shrink-0" />
                          <span>
                            {pickLang(lang, {
                              ar: 'متابعة للحجز الآن',
                              fr: 'Continuer vers la réservation',
                              en: 'Proceed to Booking',
                              amz: 'ⴽⵎⵎⵍ ⴰⵃⵊⴰⵣ',
                              es: 'Continuar a la reserva',
                              zh: '立即继续预约',
                              pt: 'Avançar para a reserva',
                              de: 'Weiter zur Buchung',
                              hi: 'बुकिंग पर आगे बढ़ें',
                            })}
                          </span>
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Quick Bottom Bar + Input Form */}
                  <div className="p-3 sm:p-4 bg-white/65 dark:bg-[#13151B]/75 border-t border-stone-200/80 dark:border-zinc-800/80 space-y-2.5 flex-shrink-0">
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
                            const targetBarberId = resolveBarberIdFromContext();
                            setIsOpen(false);
                            onOpenBooking(targetBarberId);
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
                        <Send className="w-4 h-4 flex-shrink-0 rtl:-scale-x-100" />
                      </button>
                    </form>
                  </div>
                </>
              ) : (
                /* Tab 2: Haircut & Grooming Advisor */
                <form
                  onSubmit={handleStyleAdvisorSubmit}
                  className="flex-1 overflow-y-auto px-4 sm:px-5 py-4 space-y-4 bg-stone-50/45 dark:bg-[#0F1116]/55"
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
                        zh: '1. 脸型',
                        pt: '1. Formato do rosto',
                        de: '1. Gesichtsform',
                        hi: '1. चेहरे का आकार',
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
                        zh: '2. 发质与长度',
                        pt: '2. Tipo e comprimento do cabelo',
                        de: '2. Haartyp & Länge',
                        hi: '2. बालों का प्रकार और लंबाई',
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
                        zh: '3. 胡须偏好',
                        pt: '3. Preferência de barba',
                        de: '3. Bart-Präferenz',
                        hi: '3. दाढ़ी की पसंद',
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
                        zh: '4. 期望造型效果',
                        pt: '4. Estilo pretendido',
                        de: '4. Gewünschter Look',
                        hi: '4. मनचाहा लुक',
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
                        zh: '补充说明（可选）',
                        pt: 'Nota adicional (opcional)',
                        de: 'Zusätzlicher Hinweis (optional)',
                        hi: 'अतिरिक्त नोट (वैकल्पिक)',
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
                        zh: '例如：想保留头顶长度、低渐变、头皮敏感等…',
                        pt: 'Ex.: manter comprimento em cima, degradê baixo...',
                        de: 'Z. B. oben länger lassen, Low Fade, empfindliche Haut...',
                        hi: 'जैसे: ऊपर लंबाई रखनी है, लो फ़ेड, संवेदनशील त्वचा...',
                      })}
                      className="w-full h-10 px-3 rounded-xl bg-white dark:bg-[#161922] border border-stone-300 dark:border-zinc-700 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-amber-500"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={isLoading}
                    className="w-full py-3 px-4 rounded-2xl bg-amber-600 hover:bg-amber-500 disabled:opacity-50 text-white font-black text-xs sm:text-sm flex items-center justify-center gap-2 shadow-sm cursor-pointer transition-colors"
                  >
                    <Sparkles className="w-4 h-4 flex-shrink-0" />
                    <span className="leading-tight text-center">{uiText.submitStyleBtn}</span>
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
