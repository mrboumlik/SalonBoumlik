import { Language } from '../types';
import { readTtlCache, writeTtlCache } from './firestoreQuotaStore';

export type SecondarySectionLang = Exclude<Language, 'ar' | 'fr'>;
export type SectionFieldKey = 'title' | 'subtitle' | 'badge' | 'ctaLabel';

export type SectionTranslationsMap = Partial<
  Record<SecondarySectionLang, Partial<Record<SectionFieldKey, string>>>
>;

export interface TranslatableSectionLike {
  titleAr?: string;
  titleFr?: string;
  subtitleAr?: string;
  subtitleFr?: string;
  badgeAr?: string;
  badgeFr?: string;
  ctaLabelAr?: string;
  ctaLabelFr?: string;
  translations?: SectionTranslationsMap;
  autoTranslatedAt?: string;
  translationSourceHash?: string;
  manualLocales?: SecondarySectionLang[];
}

export const SECONDARY_SECTION_LANGUAGES: readonly SecondarySectionLang[] = [
  'en',
  'amz',
  'es',
  'zh',
  'pt',
  'de',
  'hi',
] as const;

export const SECONDARY_LOCALE_META: Record<
  SecondarySectionLang,
  { code: string; nativeLabel: string; arLabel: string; frLabel: string }
> = {
  en: { code: 'EN', nativeLabel: 'English', arLabel: 'الإنجليزية', frLabel: 'Anglais' },
  amz: { code: 'AMZ', nativeLabel: 'ⵜⴰⵎⴰⵣⵉⵖⵜ', arLabel: 'الأمازيغية', frLabel: 'Amazighe' },
  es: { code: 'ES', nativeLabel: 'Español', arLabel: 'الإسبانية', frLabel: 'Espagnol' },
  zh: { code: 'ZH', nativeLabel: '中文', arLabel: 'الصينية', frLabel: 'Chinois' },
  pt: { code: 'PT', nativeLabel: 'Português', arLabel: 'البرتغالية', frLabel: 'Portugais' },
  de: { code: 'DE', nativeLabel: 'Deutsch', arLabel: 'الألمانية', frLabel: 'Allemand' },
  hi: { code: 'HI', nativeLabel: 'हिन्दी', arLabel: 'الهندية', frLabel: 'Hindi' },
};

export const SECTION_FIELD_MAX_LENGTH: Record<SectionFieldKey, number> = {
  title: 100,
  subtitle: 240,
  badge: 60,
  ctaLabel: 60,
};

const SECTION_TRANSLATION_CACHE_KEY = 'sb_section_tr_cache_v1';
const SECTION_TRANSLATION_CACHE_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days
const TRANSLATION_CACHE_MAX_ENTRIES = 160;

type TranslationCacheStore = Record<
  string,
  Partial<Record<SecondarySectionLang, string>>
>;

function clampTranslatedText(text: string, field: SectionFieldKey): string {
  return text.replace(/\s+/g, ' ').trim().slice(0, SECTION_FIELD_MAX_LENGTH[field]);
}

export function isSecondarySectionLang(value: unknown): value is SecondarySectionLang {
  return (
    typeof value === 'string' &&
    (SECONDARY_SECTION_LANGUAGES as readonly string[]).includes(value)
  );
}

/**
 * Deterministic lightweight hash of the section's AR/FR editable fields.
 * Used to detect when Hassan modified AR/FR copy so stale translations are replaced.
 */
export function computeSectionSourceHash(section: TranslatableSectionLike): string {
  const payload = [
    (section.titleAr || '').trim(),
    (section.titleFr || '').trim(),
    (section.subtitleAr || '').trim(),
    (section.subtitleFr || '').trim(),
    (section.badgeAr || '').trim(),
    (section.badgeFr || '').trim(),
    (section.ctaLabelAr || '').trim(),
    (section.ctaLabelFr || '').trim(),
  ].join('\u001f');

  if (!payload.replace(/\u001f/g, '').length) {
    return '';
  }

  let hash = 0x811c9dc5;
  for (let i = 0; i < payload.length; i += 1) {
    hash ^= payload.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return `v1_${(hash >>> 0).toString(16)}`;
}

// Exact curated translations for Salon Boumlik default sections & common phrases
const EXACT_PHRASE_TRANSLATIONS: Array<{
  keys: string[];
  map: Record<SecondarySectionLang, string>;
}> = [
  {
    keys: ['الخدمات والأثمنة', 'Services & Tarifs', 'Services et Tarifs'],
    map: {
      en: 'Services & Prices',
      amz: 'ⵜⵉⵏⴰⴼⵓⵜⵉⵏ ⴷ ⵡⴰⵜⵉⴳⵏ',
      es: 'Servicios y Tarifas',
      zh: '服务与价格',
      pt: 'Serviços e Preços',
      de: 'Leistungen & Preise',
      hi: 'सेवाएं और मूल्य',
    },
  },
  {
    keys: [
      'قصات رجالية، تدريج دقيق، لحية وعناية بالبشرة بأثمنة واضحة.',
      'Coupes, dégradés, taille de barbe et soins avec tarifs transparents.',
    ],
    map: {
      en: 'Precision fades, haircuts, beard grooming, and skincare with transparent pricing.',
      amz: 'ⵉⵙⴳⵉⴷⵏ, ⵜⴰⵎⴰⵔⵜ ⴷ ⵓⵙⴼⴰⵍⴽⵉ ⵙ ⵡⴰⵜⵉⴳⵏ ⵉⴼⴰⵡⵏ.',
      es: 'Cortes masculinos, degradados, arreglo de barba y cuidado facial con tarifas claras.',
      zh: '精致渐变剪发、胡须修剪与面部护理，价格透明清晰。',
      pt: 'Cortes masculinos, degradês, barba e cuidados faciais com preços claros.',
      de: 'Präzisions-Fades, Haarschnitte, Bartpflege & Gesichtspflege zu klaren Preisen.',
      hi: 'स्पष्ट कीमतों के साथ पुरुषों के हेयरकट, फेड, दाढ़ी और स्किनकेयर।',
    },
  },
  {
    keys: ['ابتداءً من 30 درهم مغربي (MAD)', 'À partir de 30 MAD (Dirham)', 'À partir de 30 MAD'],
    map: {
      en: 'Starting from 30 MAD',
      amz: 'ⵙⴳ 30 ⴷⵉⵔⵀⴰⵎ (MAD)',
      es: 'Desde 30 MAD',
      zh: '30 MAD 起',
      pt: 'A partir de 30 MAD',
      de: 'Ab 30 MAD',
      hi: '30 MAD से शुरू',
    },
  },
  {
    keys: ['تصفح اللائحة', 'Voir les tarifs'],
    map: {
      en: 'Browse Menu',
      amz: 'ⵥⵕ ⴰⵜⵉⴳⵏ',
      es: 'Ver tarifas',
      zh: '浏览价目表',
      pt: 'Ver preços',
      de: 'Preise ansehen',
      hi: 'मेनू देखें',
    },
  },
  {
    keys: ['ساعات العمل الأسبوعية', "Horaires d'ouverture", 'Horaires d’ouverture'],
    map: {
      en: 'Opening Hours',
      amz: 'ⵜⵉⵙⵔⴰⴳⵉⵏ ⵏ ⵜⵡⵓⵔⵉ',
      es: 'Horario de apertura',
      zh: '营业时间',
      pt: 'Horário de funcionamento',
      de: 'Öffnungszeiten',
      hi: 'खुलने का समय',
    },
  },
  {
    keys: [
      'الثلاثاء – الأحد: 11:00 – 13:00 · 16:00 – 22:00',
      'Mar – Dim : 11:00 – 13:00 · 16:00 – 22:00',
    ],
    map: {
      en: 'Tue – Sun: 11:00 – 13:00 · 16:00 – 22:00',
      amz: 'ⴰⵙⵉⵏⴰⵙ – ⴰⵙⴰⵎⴰⵙ: 11:00 – 13:00 · 16:00 – 22:00',
      es: 'Mar – Dom: 11:00 – 13:00 · 16:00 – 22:00',
      zh: '周二至周日：11:00 – 13:00 · 16:00 – 22:00',
      pt: 'Ter – Dom: 11:00 – 13:00 · 16:00 – 22:00',
      de: 'Di – So: 11:00 – 13:00 · 16:00 – 22:00',
      hi: 'मंगल – रवि: 11:00 – 13:00 · 16:00 – 22:00',
    },
  },
  {
    keys: ['باقات وعروض', 'Packs & Résumé', 'Packs & Offres'],
    map: {
      en: 'Packs & Offers',
      amz: 'ⵜⵉⵎⵙⵓⵜⵉⵏ ⴷ ⵉⵙⵎⵓⵏⵏ',
      es: 'Packs y Ofertas',
      zh: '套餐与优惠',
      pt: 'Packs e Ofertas',
      de: 'Pakete & Angebote',
      hi: 'पैकेज और ऑफ़र',
    },
  },
  {
    keys: ['احجز موعدك الآن', 'Réserver un créneau', 'Réserver maintenant'],
    map: {
      en: 'Book Your Slot',
      amz: 'ⵙⵙⵉⴳⴳⵣ ⴰⵙⴰⵔⴰ',
      es: 'Reserva tu cita',
      zh: '立即预约时段',
      pt: 'Reservar horário',
      de: 'Termin buchen',
      hi: 'अपना स्लॉट बुक करें',
    },
  },
  {
    keys: ['برنامج الولاء', 'Fidélité & Cadeaux', 'Programme Fidélité'],
    map: {
      en: 'Loyalty & Rewards',
      amz: 'ⴰⵖⴰⵡⴰⵙ ⵏ ⵜⵏⴰⴼⵓⵜ',
      es: 'Fidelidad y Regalos',
      zh: '会员积分与礼遇',
      pt: 'Fidelidade e Prémios',
      de: 'Treueprogramm & Prämien',
      hi: 'लॉयल्टी और पुरस्कार',
    },
  },
  {
    keys: [
      'نقاط مضمونة مع كل زيارة مؤكدة ومكافآت تبدأ بعد 5 زيارات.',
      'Cumulez des points à chaque visite et profitez de remises dès 5 visites.',
    ],
    map: {
      en: 'Earn guaranteed points on every confirmed visit and unlock rewards after 5 visits.',
      amz: 'ⵔⴱⵃ ⵜⵉⵏⵇⵉⴹⵉⵏ ⴳ ⴽⵓ ⵜⵉⵔⵣⵉ ⵉⵜⵜⵓⵙⵏⵜⵎⵏ ⴷ ⵜⵙⵎⵖⵓⵔⵉⵏ ⴹⴰⵕⵜ 5 ⵜⵉⵔⵣⵉⵡⵉⵏ.',
      es: 'Acumula puntos garantizados en cada visita confirmada y obtén premios desde 5 visitas.',
      zh: '每次确认到店均可获赠积分，满 5 次即可解锁专属奖励。',
      pt: 'Acumule pontos a cada visita confirmada e ganhe descontos a partir de 5 visitas.',
      de: 'Sammeln Sie Punkte bei jedem bestätigten Besuch und sichern Sie sich Prämien ab 5 Besuchen.',
      hi: 'हर पक्की विज़िट पर पॉइंट पाएं और 5 विज़िट के बाद रिवॉर्ड अनलॉक करें।',
    },
  },
  {
    keys: ['+3 إلى +22 نقطة / زيارة', '+3 à +22 pts / visite'],
    map: {
      en: '+3 to +22 pts / visit',
      amz: '+3 ⴰⵔ +22 ⵏⵇⵟ / ⵜⵉⵔⵣⵉ',
      es: '+3 a +22 pts / visita',
      zh: '每次 +3 至 +22 积分',
      pt: '+3 a +22 pts / visita',
      de: '+3 bis +22 Pkt / Besuch',
      hi: '+3 से +22 अंक / विज़िट',
    },
  },
  {
    keys: ['رصيد نقاطي', 'Mes avantages', 'Mes points'],
    map: {
      en: 'My Rewards',
      amz: 'ⵜⵉⵏⵇⵉⴹⵉⵏ ⵉⵏⵓ',
      es: 'Mis puntos',
      zh: '我的积分',
      pt: 'Meus pontos',
      de: 'Meine Punkte',
      hi: 'मेरे अंक',
    },
  },
  {
    keys: ['مواقع التواصل:', 'مواقع التواصل', 'Réseaux sociaux :', 'Réseaux sociaux'],
    map: {
      en: 'Social Media:',
      amz: 'ⵉⵥⴹⵡⴰⵏ ⵉⵏⴰⵎⵓⵏⵏ:',
      es: 'Redes sociales:',
      zh: '社交媒体：',
      pt: 'Redes sociais:',
      de: 'Soziale Medien:',
      hi: 'सोशल मीडिया:',
    },
  },
  {
    keys: ['تابع أحدث قصات الصالون يومياً', 'Suivez nos dernières coupes au quotidien'],
    map: {
      en: 'Follow our latest daily cuts and styles',
      amz: 'ⴹⴼⵕ ⵉⵙⴳⵉⴷⵏ ⵏⵏⵖ ⵉⵎⴰⵢⵏⵓⵜⵏ ⴽⵓ ⴰⵙⵙ',
      es: 'Sigue nuestros últimos cortes cada día',
      zh: '每日关注门店最新发型作品',
      pt: 'Acompanhe os nossos cortes diários',
      de: 'Folgen Sie unseren neuesten Haarschnitten täglich',
      hi: 'हमारे रोज़ाना के नए हेयरकट देखें',
    },
  },
  {
    keys: ['حجز المواعيد السريع', 'Réservation rapide'],
    map: {
      en: 'Quick Booking',
      amz: 'ⴰⵙⵉⴳⴳⵣ ⴰⵔⵓⵔⴰⴷ',
      es: 'Reserva rápida',
      zh: '快速预约',
      pt: 'Reserva rápida',
      de: 'Schnellbuchung',
      hi: 'त्वरित बुकिंग',
    },
  },
  {
    keys: [
      'اختر الحلاق والوقت المناسب بدون انتظار طويل.',
      'Choisissez votre barbier et votre créneau sans attente.',
    ],
    map: {
      en: 'Choose your barber and preferred time slot without waiting.',
      amz: 'ⴼⵔⵏ ⴰⵎⵙⴳⴰⴷ ⵏⵏⴽ ⴷ ⵓⵙⴰⵔⴰ ⵡⴰⵔ ⵜⴰⵎⴰⵔⴰ.',
      es: 'Elige tu barbero y horario ideal sin esperas.',
      zh: '自由选择理发师和合适时段，免去长时间等待。',
      pt: 'Escolha o seu barbeiro e horário sem espera.',
      de: 'Wählen Sie Ihren Barber und Wunschtermin ohne Wartezeit.',
      hi: 'बिना इंतज़ार किए अपना नाई और सही समय चुनें।',
    },
  },
  {
    keys: ['حجز فوري ومؤكّد', 'Confirmation rapide'],
    map: {
      en: 'Fast Confirmed Booking',
      amz: 'ⴰⵙⵏⵜⵎ ⴰⵔⵓⵔⴰⴷ',
      es: 'Confirmación rápida',
      zh: '快速确认预约',
      pt: 'Confirmação rápida',
      de: 'Schnelle Bestätigung',
      hi: 'तुरंत पुष्टि',
    },
  },
  {
    keys: ['احجز موعد', 'Réserver un rendez-vous'],
    map: {
      en: 'Book Appointment',
      amz: 'ⵙⵙⵉⴳⴳⵣ ⴰⵙⵉⵀⴰⵔ',
      es: 'Reservar cita',
      zh: '预约理发',
      pt: 'Marcar horário',
      de: 'Termin buchen',
      hi: 'अपॉइंटमेंट बुक करें',
    },
  },
  {
    keys: ['صالون بومليك • تارودانت', 'Salon Boumlik • Taroudant'],
    map: {
      en: 'Salon Boumlik • Taroudant',
      amz: 'ⴰⵙⴰⵍⵓⵏ ⴱⵓⵎⵍⵉⴽ • ⵜⴰⵔⵓⴷⴰⵏⵜ',
      es: 'Salon Boumlik • Taroudant',
      zh: 'Salon Boumlik · 塔鲁丹特',
      pt: 'Salon Boumlik • Taroudant',
      de: 'Salon Boumlik • Taroudant',
      hi: 'सैलून बौमलिक • तारौदांत',
    },
  },
  {
    keys: [
      'صالون حلاقة وعناية متكاملة مخصص للرجال في تارودانت.',
      'Salon de coiffure et barbier exclusivement masculin à Taroudant.',
    ],
    map: {
      en: 'Men-only barbershop and complete grooming studio in Taroudant.',
      amz: 'ⴰⵙⴰⵍⵓⵏ ⵏ ⵓⵙⴳⴰⴷ ⵉ ⵉⵔⴳⴰⵣⵏ ⴳ ⵜⴰⵔⵓⴷⴰⵏⵜ.',
      es: 'Barbería y cuidado masculino integral en Taroudant.',
      zh: '位于塔鲁丹特的男士专属理发与护理工作室。',
      pt: 'Barbearia e cuidados masculinos completos em Taroudant.',
      de: 'Exklusiver Herren-Barbershop und Pflege-Studio in Taroudant.',
      hi: 'तारौदांत में केवल पुरुषों के लिए नाई और ग्रूमिंग स्टूडियो।',
    },
  },
  {
    keys: ['تتبع', 'Suivi'],
    map: {
      en: 'Track',
      amz: 'ⴹⴼⵕ',
      es: 'Seguir',
      zh: '查询',
      pt: 'Acompanhar',
      de: 'Status',
      hi: 'ट्रैक करें',
    },
  },
  {
    keys: ['احجز الآن', 'Réserver'],
    map: {
      en: 'Book Now',
      amz: 'ⵙⵙⵉⴳⴳⵣ',
      es: 'Reservar',
      zh: '立即预约',
      pt: 'Reservar',
      de: 'Buchen',
      hi: 'बुक करें',
    },
  },
];

const EXACT_LOOKUP = new Map<string, Record<SecondarySectionLang, string>>();
for (const entry of EXACT_PHRASE_TRANSLATIONS) {
  for (const key of entry.keys) {
    EXACT_LOOKUP.set(key.trim().toLowerCase(), entry.map);
  }
}

// Vocabulary/phrase replacements used when hassan enters new custom FR/AR copy offline
const BARBERSHOP_GLOSSARY: Array<{
  frPatterns?: RegExp[];
  arPatterns?: RegExp[];
  translations: Record<SecondarySectionLang, string>;
}> = [
  {
    frPatterns: [/\bréserver\s+un\s+rendez-vous\b/gi, /\bréserver\s+maintenant\b/gi, /\bréserver\b/gi],
    arPatterns: [/احجز\s+موعدك\s+الآن/g, /احجز\s+الآن/g, /احجز\s+موعد/g],
    translations: {
      en: 'Book now',
      amz: 'ⵙⵙⵉⴳⴳⵣ',
      es: 'Reservar ahora',
      zh: '立即预约',
      pt: 'Reservar agora',
      de: 'Jetzt buchen',
      hi: 'अभी बुक करें',
    },
  },
  {
    frPatterns: [/\bprenez\s+rendez-vous\b/gi, /\brendez-vous\b/gi],
    arPatterns: [/المواعيد/g, /موعد/g],
    translations: {
      en: 'Appointment',
      amz: 'ⴰⵙⵉⵀⴰⵔ',
      es: 'Cita',
      zh: '预约',
      pt: 'Marcação',
      de: 'Termin',
      hi: 'अपॉइंटमेंट',
    },
  },
  {
    frPatterns: [/\bsalon\s+de\s+coiffure\b/gi, /\bcoiffure\s+&\s+barbier\b/gi, /\bbarbier\b/gi],
    arPatterns: [/صالون\s+حلاقة/g, /حلاقة\s+وعناية/g, /حلاقة/g],
    translations: {
      en: 'Barbershop & Grooming',
      amz: 'ⴰⵙⴰⵍⵓⵏ ⵏ ⵓⵙⴳⴰⴷ',
      es: 'Barbería y Peluquería',
      zh: '男士理发与护理',
      pt: 'Barbearia e Cuidados',
      de: 'Barbershop & Pflege',
      hi: 'नाई और ग्रूमिंग',
    },
  },
  {
    frPatterns: [/\btarifs?\s+et\s+services?\b/gi, /\bservices?\s*&\s*tarifs?\b/gi],
    arPatterns: [/الخدمات\s+والأثمنة/g, /الخدمات\s+والأسعار/g],
    translations: {
      en: 'Services & Prices',
      amz: 'ⵜⵉⵏⴰⴼⵓⵜⵉⵏ ⴷ ⵡⴰⵜⵉⴳⵏ',
      es: 'Servicios y Tarifas',
      zh: '服务与价格',
      pt: 'Serviços e Preços',
      de: 'Leistungen & Preise',
      hi: 'सेवाएं और मूल्य',
    },
  },
  {
    frPatterns: [/\bprogramme\s+(?:de\s+)?fidélité\b/gi, /\bfidélité\b/gi],
    arPatterns: [/برنامج\s+الولاء/g, /نقاط\s+الولاء/g],
    translations: {
      en: 'Loyalty Program',
      amz: 'ⴰⵖⴰⵡⴰⵙ ⵏ ⵜⵏⴰⴼⵓⵜ',
      es: 'Programa de Fidelidad',
      zh: '会员积分计划',
      pt: 'Programa de Fidelidade',
      de: 'Treueprogramm',
      hi: 'लॉयल्टी प्रोग्राम',
    },
  },
  {
    frPatterns: [/\bhoraires?\s+d['’]ouverture\b/gi, /\bhoraires?\b/gi],
    arPatterns: [/ساعات\s+العمل/g, /أوقات\s+العمل/g],
    translations: {
      en: 'Opening Hours',
      amz: 'ⵜⵉⵙⵔⴰⴳⵉⵏ ⵏ ⵜⵡⵓⵔⵉ',
      es: 'Horarios',
      zh: '营业时间',
      pt: 'Horários',
      de: 'Öffnungszeiten',
      hi: 'खुलने का समय',
    },
  },
  {
    frPatterns: [/\boffres?\s+spéciales?\b/gi, /\bpromotions?\b/gi, /\bpacks?\b/gi],
    arPatterns: [/عروض\s+خاصة/g, /باقات\s+وعروض/g, /باقات/g, /تخفيضات/g],
    translations: {
      en: 'Packs & Special Offers',
      amz: 'ⵜⵉⵎⵙⵓⵜⵉⵏ ⵉⵥⵍⵉⵏ',
      es: 'Packs y Ofertas Especiales',
      zh: '特惠套餐',
      pt: 'Packs e Ofertas Especiais',
      de: 'Pakete & Sonderangebote',
      hi: 'विशेष पैकेज और ऑफ़र',
    },
  },
  {
    frPatterns: [/\bréseaux\s+sociaux\b/gi, /\bsuivez-nous\b/gi],
    arPatterns: [/مواقع\s+التواصل/g, /تابعونا/g],
    translations: {
      en: 'Follow Us on Social Media',
      amz: 'ⴹⴼⵕ ⵉⵥⴹⵡⴰⵏ ⵏⵏⵖ',
      es: 'Síguenos en Redes',
      zh: '关注我们的社交媒体',
      pt: 'Siga-nos nas Redes',
      de: 'Folgen Sie uns',
      hi: 'सोशल मीडिया पर जुड़ें',
    },
  },
  {
    frPatterns: [/\bdégradé\b/gi, /\bcoupe\s+homme\b/gi, /\bcoupes?\b/gi],
    arPatterns: [/قصات\s+رجالية/g, /تدريج/g, /قصة\s+شعر/g],
    translations: {
      en: 'Haircuts & Fades',
      amz: 'ⵉⵙⴳⵉⴷⵏ',
      es: 'Cortes y Degradados',
      zh: '剪发与渐变造型',
      pt: 'Cortes e Degradês',
      de: 'Haarschnitte & Fades',
      hi: 'हेयरकट और फेड',
    },
  },
  {
    frPatterns: [/\btaille\s+de\s+barbe\b/gi, /\bbarbe\b/gi],
    arPatterns: [/تحديد\s+اللحية/g, /اللحية/g, /لحية/g],
    translations: {
      en: 'Beard Grooming',
      amz: 'ⵜⴰⵎⴰⵔⵜ',
      es: 'Arreglo de Barba',
      zh: '胡须精修',
      pt: 'Barba',
      de: 'Bartpflege',
      hi: 'दाढ़ी स्टाइलिंग',
    },
  },
  {
    frPatterns: [/\bsoins?\s+(?:du\s+)?visage\b/gi, /\bkératine\b/gi, /\bprotéine\b/gi],
    arPatterns: [/عناية\s+بالبشرة/g, /تنظيف\s+البشرة/g, /بروتين/g, /كيراتين/g],
    translations: {
      en: 'Facial Care & Protein Treatment',
      amz: 'ⴰⵙⴼⴰⵍⴽⵉ ⵏ ⵡⵓⴷⵎ',
      es: 'Cuidado Facial y Proteína',
      zh: '面部护理与蛋白养护',
      pt: 'Cuidados Faciais e Proteína',
      de: 'Gesichtspflege & Protein',
      hi: 'फेशियल केयर और प्रोटीन',
    },
  },
  {
    frPatterns: [/\bà\s+partir\s+de\b/gi],
    arPatterns: [/ابتداءً\s+من/g],
    translations: {
      en: 'From',
      amz: 'ⵙⴳ',
      es: 'Desde',
      zh: '起价',
      pt: 'A partir de',
      de: 'Ab',
      hi: 'से शुरू',
    },
  },
  {
    frPatterns: [/\bdirhams?\b/gi, /\bDH\b/g],
    arPatterns: [/درهم\s+مغربي/g, /درهم/g],
    translations: {
      en: 'MAD',
      amz: 'ⴷⵉⵔⵀⴰⵎ',
      es: 'MAD',
      zh: '迪拉姆 (MAD)',
      pt: 'MAD',
      de: 'MAD',
      hi: 'दिरहम (MAD)',
    },
  },
  {
    frPatterns: [/\bsans\s+attente\b/gi],
    arPatterns: [/بدون\s+انتظار/g],
    translations: {
      en: 'no waiting',
      amz: 'ⵡⴰⵔ ⵜⴰⵎⴰⵔⴰ',
      es: 'sin esperas',
      zh: '免排队',
      pt: 'sem espera',
      de: 'ohne Wartezeit',
      hi: 'बिना इंतज़ार',
    },
  },
  {
    frPatterns: [/\bTaroudant\b/gi],
    arPatterns: [/تارودانت/g],
    translations: {
      en: 'Taroudant',
      amz: 'ⵜⴰⵔⵓⴷⴰⵏⵜ',
      es: 'Taroudant',
      zh: '塔鲁丹特',
      pt: 'Taroudant',
      de: 'Taroudant',
      hi: 'तारौदांत',
    },
  },
  {
    frPatterns: [/\bSalon\s+Boumlik\b/gi],
    arPatterns: [/صالون\s+بومليك/g],
    translations: {
      en: 'Salon Boumlik',
      amz: 'ⴰⵙⴰⵍⵓⵏ ⴱⵓⵎⵍⵉⴽ',
      es: 'Salon Boumlik',
      zh: 'Salon Boumlik',
      pt: 'Salon Boumlik',
      de: 'Salon Boumlik',
      hi: 'सैलून बौमलिक',
    },
  },
  {
    frPatterns: [/\bVIP\b/g],
    arPatterns: [/VIP/g],
    translations: {
      en: 'VIP',
      amz: 'VIP',
      es: 'VIP',
      zh: 'VIP',
      pt: 'VIP',
      de: 'VIP',
      hi: 'VIP',
    },
  },
];

function loadTranslationCache(): TranslationCacheStore {
  const res = readTtlCache<TranslationCacheStore>(
    SECTION_TRANSLATION_CACHE_KEY,
    SECTION_TRANSLATION_CACHE_TTL_MS
  );
  if (!res.hit || !res.value || typeof res.value !== 'object') return {};
  return res.value;
}

function saveTranslationCache(store: TranslationCacheStore): void {
  const keys = Object.keys(store);
  if (keys.length > TRANSLATION_CACHE_MAX_ENTRIES) {
    const trimmed: TranslationCacheStore = {};
    for (const k of keys.slice(-TRANSLATION_CACHE_MAX_ENTRIES)) {
      trimmed[k] = store[k];
    }
    writeTtlCache(SECTION_TRANSLATION_CACHE_KEY, trimmed, SECTION_TRANSLATION_CACHE_TTL_MS);
    return;
  }
  writeTtlCache(SECTION_TRANSLATION_CACHE_KEY, store, SECTION_TRANSLATION_CACHE_TTL_MS);
}

function buildCacheEntryKey(arText: string, frText: string, field: SectionFieldKey): string {
  return `${field}::${frText.trim()}::${arText.trim()}`;
}

function translateOfflineSingle(
  sourceAr: string,
  sourceFr: string,
  targetLang: SecondarySectionLang,
  field: SectionFieldKey
): string {
  const cleanFr = sourceFr.trim();
  const cleanAr = sourceAr.trim();
  if (!cleanFr && !cleanAr) return '';

  // 1. Exact phrase match on FR first, then AR
  if (cleanFr) {
    const exactFr = EXACT_LOOKUP.get(cleanFr.toLowerCase());
    if (exactFr?.[targetLang]) {
      return clampTranslatedText(exactFr[targetLang], field);
    }
  }
  if (cleanAr) {
    const exactAr = EXACT_LOOKUP.get(cleanAr.toLowerCase());
    if (exactAr?.[targetLang]) {
      return clampTranslatedText(exactAr[targetLang], field);
    }
  }

  // 2. Dictionary phrase replacement starting from FR (or AR if FR is blank)
  const useArBase = !cleanFr;
  let candidate = useArBase ? cleanAr : cleanFr;
  let matchedCount = 0;

  for (const item of BARBERSHOP_GLOSSARY) {
    const patterns = useArBase ? item.arPatterns : item.frPatterns;
    if (!patterns) continue;
    for (const re of patterns) {
      const next = candidate.replace(re, () => {
        matchedCount += 1;
        return item.translations[targetLang];
      });
      candidate = next;
    }
  }

  // Clean minor French connective artifacts if replacements happened in French
  if (matchedCount > 0 && !useArBase) {
    if (targetLang === 'en') {
      candidate = candidate
        .replace(/\bavec\b/gi, 'with')
        .replace(/\bpour\b/gi, 'for')
        .replace(/\bdès\b/gi, 'from')
        .replace(/\bau quotidien\b/gi, 'daily')
        .replace(/\bexclusivement\b/gi, 'exclusively')
        .replace(/\bmasculin\b/gi, 'men-only');
    } else if (targetLang === 'es') {
      candidate = candidate
        .replace(/\bavec\b/gi, 'con')
        .replace(/\bpour\b/gi, 'para')
        .replace(/\bdès\b/gi, 'desde')
        .replace(/\bau quotidien\b/gi, 'cada día');
    } else if (targetLang === 'pt') {
      candidate = candidate
        .replace(/\bavec\b/gi, 'com')
        .replace(/\bpour\b/gi, 'para')
        .replace(/\bdès\b/gi, 'desde');
    } else if (targetLang === 'de') {
      candidate = candidate
        .replace(/\bavec\b/gi, 'mit')
        .replace(/\bpour\b/gi, 'für')
        .replace(/\bdès\b/gi, 'ab');
    }
    return clampTranslatedText(candidate, field);
  }

  // 3. Graceful fallback: FR (international French/Latin fallback) or AR (if only AR provided)
  // Never return an old stale translation!
  if (targetLang === 'amz') {
    return clampTranslatedText(cleanFr || cleanAr, field);
  }
  return clampTranslatedText(cleanFr || cleanAr, field);
}

function getOptionalTranslateEndpoint(): string {
  try {
    const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env;
    const raw = env?.VITE_TRANSLATE_ENDPOINT?.trim() || '';
    if (raw && (raw.startsWith('/') || raw.startsWith('https://'))) {
      return raw;
    }
  } catch {
    // Ignore environment access issues on older runtimes
  }
  return '';
}

async function tryRemoteBatchTranslate(
  sourceText: string,
  sourceLang: 'fr' | 'ar',
  targets: SecondarySectionLang[],
  field: SectionFieldKey
): Promise<Partial<Record<SecondarySectionLang, string>> | null> {
  const endpoint = getOptionalTranslateEndpoint();
  if (!endpoint || !sourceText.trim() || typeof fetch !== 'function') {
    return null;
  }

  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timeoutId =
    controller && typeof window !== 'undefined'
      ? window.setTimeout(() => controller.abort(), 2400)
      : null;

  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        text: sourceText.trim(),
        sourceLang,
        targetLangs: targets,
      }),
      signal: controller?.signal,
    });
    if (!res.ok) return null;
    const json = (await res.json()) as { translations?: Record<string, unknown> };
    if (!json?.translations || typeof json.translations !== 'object') return null;

    const out: Partial<Record<SecondarySectionLang, string>> = {};
    for (const lang of targets) {
      const val = json.translations[lang];
      if (typeof val === 'string' && val.trim()) {
        out[lang] = clampTranslatedText(val, field);
      }
    }
    return Object.keys(out).length > 0 ? out : null;
  } catch {
    // Non-blocking fallback handled silently by caller
    return null;
  } finally {
    if (timeoutId !== null && typeof window !== 'undefined') {
      window.clearTimeout(timeoutId);
    }
  }
}

/**
 * Translates a single edited AR/FR field across secondary languages with localStorage TTL caching
 * and non-blocking offline/dictionary fallback.
 */
async function translateFieldAcrossLocales(
  sourceAr: string,
  sourceFr: string,
  field: SectionFieldKey,
  options: { skipCache?: boolean } = {}
): Promise<Record<SecondarySectionLang, string>> {
  const cache = loadTranslationCache();
  const cacheKey = buildCacheEntryKey(sourceAr, sourceFr, field);
  const cached = !options.skipCache ? cache[cacheKey] : undefined;

  if (
    cached &&
    SECONDARY_SECTION_LANGUAGES.every((lang) => typeof cached[lang] === 'string' && cached[lang]!.trim().length > 0)
  ) {
    const resolvedCached = {} as Record<SecondarySectionLang, string>;
    for (const lang of SECONDARY_SECTION_LANGUAGES) {
      resolvedCached[lang] = clampTranslatedText(cached[lang]!, field);
    }
    return resolvedCached;
  }

  const baseSource = sourceFr.trim() || sourceAr.trim();
  const baseLang: 'fr' | 'ar' = sourceFr.trim() ? 'fr' : 'ar';

  const remoteResult = await tryRemoteBatchTranslate(
    baseSource,
    baseLang,
    [...SECONDARY_SECTION_LANGUAGES],
    field
  );

  const result = {} as Record<SecondarySectionLang, string>;
  for (const targetLang of SECONDARY_SECTION_LANGUAGES) {
    const remoteCandidate = remoteResult?.[targetLang]?.trim();
    result[targetLang] = remoteCandidate
      ? clampTranslatedText(remoteCandidate, field)
      : translateOfflineSingle(sourceAr, sourceFr, targetLang, field);
  }

  cache[cacheKey] = result;
  saveTranslationCache(cache);
  return result;
}

export function hasAnySectionTranslations(section?: TranslatableSectionLike): boolean {
  if (!section?.translations) return false;
  return SECONDARY_SECTION_LANGUAGES.some((lang) => {
    const entry = section.translations?.[lang];
    if (!entry) return false;
    return Boolean(
      entry.title?.trim() ||
        entry.subtitle?.trim() ||
        entry.badge?.trim() ||
        entry.ctaLabel?.trim()
    );
  });
}

export function isSectionTranslationOutdated(section?: TranslatableSectionLike): boolean {
  if (!section) return false;
  const currentHash = computeSectionSourceHash(section);
  if (!currentHash) return false;
  return section.translationSourceHash !== currentHash || !hasAnySectionTranslations(section);
}

/**
 * Populates/updates secondary languages (`en`, `amz`, `es`, `zh`, `pt`, `de`, `hi`)
 * from the section's `AR` and `FR` fields without blocking or throwing,
 * and cleans up any stale overrides when fields change or are cleared.
 */
export async function syncSectionTranslations<T extends TranslatableSectionLike>(
  section: T,
  options: { forceAll?: boolean; skipCache?: boolean } = {}
): Promise<T> {
  const forceAll = Boolean(options.forceAll);
  const fields: SectionFieldKey[] = ['title', 'subtitle', 'badge', 'ctaLabel'];
  const nextSourceHash = computeSectionSourceHash(section);
  const existingManualSet = new Set<SecondarySectionLang>(
    forceAll
      ? []
      : (section.manualLocales || []).filter((l): l is SecondarySectionLang =>
          isSecondarySectionLang(l)
        )
  );

  // Check if nothing is customized in AR/FR and no manual locales are kept
  const hasAnySourceText = Boolean(nextSourceHash);
  if (!hasAnySourceText) {
    if (forceAll || existingManualSet.size === 0) {
      const cleaned = { ...section };
      delete cleaned.translations;
      delete cleaned.autoTranslatedAt;
      delete cleaned.translationSourceHash;
      delete cleaned.manualLocales;
      return cleaned;
    }
  }

  // If hash matches & not forced & all non-manual locales exist, keep current clean state
  if (
    !forceAll &&
    nextSourceHash &&
    section.translationSourceHash === nextSourceHash &&
    hasAnySectionTranslations(section)
  ) {
    return section;
  }

  const nextTranslations: SectionTranslationsMap = {};
  for (const locale of SECONDARY_SECTION_LANGUAGES) {
    if (existingManualSet.has(locale) && section.translations?.[locale]) {
      nextTranslations[locale] = { ...section.translations[locale] };
    }
  }

  for (const field of fields) {
    const arVal = (section[`${field}Ar`] || '').trim();
    const frVal = (section[`${field}Fr`] || '').trim();

    if (!arVal && !frVal) {
      // Remove stale auto-translated override for cleared field (preserve manual locale only if non-empty & not forced)
      for (const locale of SECONDARY_SECTION_LANGUAGES) {
        if (!forceAll && existingManualSet.has(locale)) continue;
        if (nextTranslations[locale]) {
          delete nextTranslations[locale]![field];
        }
      }
      continue;
    }

    const translatedByLocale = await translateFieldAcrossLocales(arVal, frVal, field, {
      skipCache: options.skipCache,
    });

    for (const locale of SECONDARY_SECTION_LANGUAGES) {
      if (!forceAll && existingManualSet.has(locale)) {
        // Keep manual override if non-empty; otherwise populate auto translation
        const existingManualVal = nextTranslations[locale]?.[field]?.trim();
        if (existingManualVal) continue;
      }
      const value = translatedByLocale[locale]?.trim();
      if (value) {
        nextTranslations[locale] = {
          ...(nextTranslations[locale] || {}),
          [field]: value,
        };
      }
    }
  }

  // Prune empty locale buckets
  const prunedTranslations: SectionTranslationsMap = {};
  for (const locale of SECONDARY_SECTION_LANGUAGES) {
    const bucket = nextTranslations[locale];
    if (!bucket) continue;
    const cleanBucket: Partial<Record<SectionFieldKey, string>> = {};
    for (const field of fields) {
      const val = bucket[field]?.trim();
      if (val) cleanBucket[field] = clampTranslatedText(val, field);
    }
    if (Object.keys(cleanBucket).length > 0) {
      prunedTranslations[locale] = cleanBucket;
    }
  }

  const nextSection: T = { ...section };
  if (Object.keys(prunedTranslations).length > 0) {
    nextSection.translations = prunedTranslations;
    nextSection.autoTranslatedAt = new Date().toISOString();
    if (nextSourceHash) {
      nextSection.translationSourceHash = nextSourceHash;
    } else {
      delete nextSection.translationSourceHash;
    }
  } else {
    delete nextSection.translations;
    delete nextSection.autoTranslatedAt;
    delete nextSection.translationSourceHash;
  }

  if (existingManualSet.size > 0 && !forceAll) {
    nextSection.manualLocales = Array.from(existingManualSet);
  } else {
    delete nextSection.manualLocales;
  }

  return nextSection;
}

/**
 * Strips auto-generated secondary values for a specific cleared AR+FR field immediately in draft state
 * so no stale translation ever survives when Hassan erases an AR/FR override.
 */
export function pruneClearedFieldTranslations<T extends TranslatableSectionLike>(
  section: T,
  field: SectionFieldKey
): T {
  const arVal = (section[`${field}Ar`] || '').trim();
  const frVal = (section[`${field}Fr`] || '').trim();
  if (arVal || frVal || !section.translations) {
    return section;
  }

  const manualSet = new Set(section.manualLocales || []);
  const nextTranslations: SectionTranslationsMap = {};
  let hasRemaining = false;

  for (const locale of SECONDARY_SECTION_LANGUAGES) {
    const bucket = section.translations[locale];
    if (!bucket) continue;
    const copy = { ...bucket };
    if (!manualSet.has(locale)) {
      delete copy[field];
    }
    if (Object.values(copy).some((v) => typeof v === 'string' && v.trim().length > 0)) {
      nextTranslations[locale] = copy;
      hasRemaining = true;
    }
  }

  const next: T = { ...section };
  if (hasRemaining) {
    next.translations = nextTranslations;
  } else {
    delete next.translations;
    delete next.autoTranslatedAt;
  }
  return next;
}

/**
 * Runs non-blocking section translation sync across all sections during explicit `حفظ ونشر`.
 */
export async function syncAllSectionsOnSave<T extends TranslatableSectionLike>(
  sections: T[]
): Promise<T[]> {
  try {
    return await Promise.all(
      sections.map(async (section) => {
        try {
          return await syncSectionTranslations(section);
        } catch (err) {
          console.warn('Section auto-translation skipped cleanly:', err);
          return section;
        }
      })
    );
  } catch (err) {
    console.warn('Batch section auto-translation skipped cleanly:', err);
    return sections;
  }
}
