import { Language } from '../types';

export type MultiLangText = Partial<Record<Language, string>> & {
  ar?: string;
  fr?: string;
};

/**
 * Resolves a localized string cleanly across all 9 supported languages
 * (ar, amz, en, fr, es, zh, pt, de, hi), guaranteeing no missing-language fallback glitches.
 */
export function pickLang(lang: Language, map: MultiLangText): string {
  return (
    map[lang] ??
    map.fr ??
    map.en ??
    map.ar ??
    map.amz ??
    map.es ??
    map.zh ??
    map.pt ??
    map.de ??
    map.hi ??
    ''
  );
}

export interface SalonHourLike {
  dayFr: string;
  dayAr: string;
  dayEn: string;
  dayAmz: string;
  dayEs?: string;
  dayZh?: string;
  dayPt?: string;
  dayDe?: string;
  dayHi?: string;
  noteFr?: string;
  noteAr?: string;
  noteEn?: string;
  noteAmz?: string;
  noteEs?: string;
  noteZh?: string;
  notePt?: string;
  noteDe?: string;
  noteHi?: string;
}

const WEEKDAY_TRANSLATIONS_BY_EN: Record<string, Partial<Record<Language, string>>> = {
  Monday: { es: 'Lunes', zh: '星期一', pt: 'Segunda-feira', de: 'Montag', hi: 'सोमवार' },
  Tuesday: { es: 'Martes', zh: '星期二', pt: 'Terça-feira', de: 'Dienstag', hi: 'मंगलवार' },
  Wednesday: { es: 'Miércoles', zh: '星期三', pt: 'Quarta-feira', de: 'Mittwoch', hi: 'बुधवार' },
  Thursday: { es: 'Jueves', zh: '星期四', pt: 'Quinta-feira', de: 'Donnerstag', hi: 'गुरुवार' },
  Friday: { es: 'Viernes', zh: '星期五', pt: 'Sexta-feira', de: 'Freitag', hi: 'शुक्रवार' },
  Saturday: { es: 'Sábado', zh: '星期六', pt: 'Sábado', de: 'Samstag', hi: 'शनिवार' },
  Sunday: { es: 'Domingo', zh: '星期日', pt: 'Domingo', de: 'Sonntag', hi: 'रविवार' },
};

const HOUR_NOTE_TRANSLATIONS_BY_EN: Record<string, Partial<Record<Language, string>>> = {
  Closed: { es: 'Cerrado', zh: '休息', pt: 'Fechado', de: 'Geschlossen', hi: 'बंद' },
  'After Prayer': {
    es: 'Después de la oración',
    zh: '礼拜后营业',
    pt: 'Após a oração',
    de: 'Nach dem Gebet',
    hi: 'नमाज़ के बाद',
  },
};

export function pickSalonHourDay(lang: Language, item: SalonHourLike): string {
  const extra = WEEKDAY_TRANSLATIONS_BY_EN[item.dayEn] || {};
  return pickLang(lang, {
    ar: item.dayAr,
    fr: item.dayFr,
    en: item.dayEn,
    amz: item.dayAmz,
    es: item.dayEs || extra.es || item.dayEn,
    zh: item.dayZh || extra.zh || item.dayEn,
    pt: item.dayPt || extra.pt || item.dayEn,
    de: item.dayDe || extra.de || item.dayEn,
    hi: item.dayHi || extra.hi || item.dayEn,
  });
}

export function pickSalonHourNote(lang: Language, item: SalonHourLike): string {
  if (!item.noteEn && !item.noteFr && !item.noteAr && !item.noteAmz) return '';
  const extra = (item.noteEn && HOUR_NOTE_TRANSLATIONS_BY_EN[item.noteEn]) || {};
  return pickLang(lang, {
    ar: item.noteAr || '',
    fr: item.noteFr || '',
    en: item.noteEn || item.noteFr || '',
    amz: item.noteAmz || item.noteAr || '',
    es: item.noteEs || extra.es || item.noteEn || item.noteFr || '',
    zh: item.noteZh || extra.zh || item.noteEn || '',
    pt: item.notePt || extra.pt || item.noteEn || item.noteFr || '',
    de: item.noteDe || extra.de || item.noteEn || '',
    hi: item.noteHi || extra.hi || item.noteEn || '',
  });
}

export interface DurationFormatOptions {
  approx?: boolean;
  compact?: boolean;
}

/**
 * Formats a duration in minutes using natural, unambiguous wording in all 9 languages.
 */
export function formatDurationMinutes(
  lang: Language,
  minutes: number,
  options: DurationFormatOptions = {}
): string {
  const clean = Math.max(0, Math.round(Number(minutes) || 0));
  const approx = Boolean(options.approx);
  const compact = Boolean(options.compact);

  switch (lang) {
    case 'ar': {
      const unit = clean >= 3 && clean <= 10 ? 'دقائق' : 'دقيقة';
      if (approx) return compact ? `~${clean} ${unit}` : `حوالي ${clean} ${unit}`;
      return `${clean} ${unit}`;
    }
    case 'amz':
      return `${approx ? '~' : ''}${clean} ⵜⵓⵙⴷⵉⴷⵜ`;
    case 'fr':
      return approx ? `${compact ? '~' : 'env. '}${clean} min` : `${clean} min`;
    case 'es':
      return approx ? `${compact ? '~' : 'aprox. '}${clean} min` : `${clean} min`;
    case 'zh':
      return approx ? `约 ${clean} 分钟` : `${clean} 分钟`;
    case 'pt':
      return approx ? `${compact ? '~' : 'aprox. '}${clean} min` : `${clean} min`;
    case 'de':
      return approx ? `${compact ? '~' : 'ca. '}${clean} Min.` : `${clean} Min.`;
    case 'hi':
      return approx ? `${compact ? '~' : 'लगभग '}${clean} मिनट` : `${clean} मिनट`;
    case 'en':
    default:
      return `${approx ? '~' : ''}${clean} min`;
  }
}

/**
 * Full localized name of Moroccan Dirham so non-Latin and international readers
 * immediately recognize what MAD stands for.
 */
export function getCurrencyName(lang: Language): string {
  return pickLang(lang, {
    ar: 'درهم مغربي',
    fr: 'Dirham marocain',
    amz: 'ⴷⵉⵔⵀⴰⵎ ⴰⵎⵖⵔⵉⴱⵉ',
    en: 'Moroccan Dirham',
    es: 'Dírham marroquí',
    zh: '摩洛哥迪拉姆',
    pt: 'Dirham marroquino',
    de: 'Marokkanischer Dirham',
    hi: 'मोरक्को दिरहम',
  });
}

/**
 * Compact currency explainer pill/label pairing ISO code MAD with the localized currency name.
 */
export function getCurrencyBadgeLabel(lang: Language): string {
  return `MAD · ${getCurrencyName(lang)}`;
}

/**
 * Localized street name for Rue Bir Anzarane across all 9 languages.
 */
export function getLocalizedStreet(lang: Language): string {
  return pickLang(lang, {
    ar: 'شارع بئر أنزران',
    fr: 'Rue Bir Anzarane',
    amz: 'ⴰⵖⴰⵔⴰⵙ ⵏ ⴱⵉⵔ ⴰⵏⵣⴰⵔⴰⵏ',
    en: 'Rue Bir Anzarane (Bir Anzarane St.)',
    es: 'Calle Bir Anzarane',
    zh: '比尔·安扎兰路 (Rue Bir Anzarane)',
    pt: 'Rua Bir Anzarane',
    de: 'Bir-Anzarane-Straße (Rue Bir Anzarane)',
    hi: 'बिर अनज़ारान रोड (Rue Bir Anzarane)',
  });
}


