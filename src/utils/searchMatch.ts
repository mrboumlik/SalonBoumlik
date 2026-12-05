/**
 * Windows 7 / Supermium-compatible search normalization and matching utility
 * for Salon Boumlik client names (Arabic, Latin/French, Arabizi) and Moroccan phone numbers.
 */

const ARABIC_DIACRITICS_REGEX = /[\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g;
const LATIN_DIACRITICS_REGEX = /[\u0300-\u036f]/g;
const MULTI_SPACE_REGEX = /\s+/g;

const LATIN_FALLBACK_MAP: Record<string, string> = {
  à: 'a',
  á: 'a',
  â: 'a',
  ä: 'a',
  ã: 'a',
  å: 'a',
  ç: 'c',
  è: 'e',
  é: 'e',
  ê: 'e',
  ë: 'e',
  ì: 'i',
  í: 'i',
  î: 'i',
  ï: 'i',
  ñ: 'n',
  ò: 'o',
  ó: 'o',
  ô: 'o',
  ö: 'o',
  õ: 'o',
  ù: 'u',
  ú: 'u',
  û: 'u',
  ü: 'u',
  ý: 'y',
  ÿ: 'y',
};

const ARABIC_LETTER_NORM_MAP: Record<string, string> = {
  أ: 'ا',
  إ: 'ا',
  آ: 'ا',
  ٱ: 'ا',
  ى: 'ي',
  ئ: 'ي',
  ؤ: 'و',
  ة: 'ه',
  گ: 'ك',
  ڭ: 'ك',
  ڨ: 'ك',
  چ: 'ج',
  پ: 'ب',
  ڤ: 'ف',
};

const ARABIC_TO_STRICT_CONSONANTS: Record<string, string> = {
  ا: '',
  ء: '',
  ب: 'b',
  ت: 't',
  ث: 't',
  ج: 'j',
  ح: 'h',
  خ: 'X',
  د: 'd',
  ذ: 'd',
  ر: 'r',
  ز: 'z',
  س: 's',
  ش: 'S',
  ص: 's',
  ض: 'd',
  ط: 't',
  ظ: 'd',
  ع: '3',
  غ: 'G',
  ف: 'f',
  ق: 'q',
  ك: 'k',
  ل: 'l',
  م: 'm',
  ن: 'n',
  ه: '',
  و: 'w',
  ي: 'y',
};

function stripLatinAccents(input: string): string {
  let out = input;
  try {
    if (typeof out.normalize === 'function') {
      out = out.normalize('NFD').replace(LATIN_DIACRITICS_REGEX, '');
    }
  } catch {
    // Fallback for restricted engines
  }
  let mapped = '';
  for (let i = 0; i < out.length; i += 1) {
    const ch = out.charAt(i);
    mapped += LATIN_FALLBACK_MAP[ch] || ch;
  }
  return mapped;
}

export function normalizeSearchText(raw: string | undefined | null): string {
  if (!raw) return '';
  let s = String(raw).trim().toLowerCase();
  if (!s) return '';
  s = s.replace(ARABIC_DIACRITICS_REGEX, '');
  s = stripLatinAccents(s);

  let norm = '';
  for (let i = 0; i < s.length; i += 1) {
    const ch = s.charAt(i);
    norm += ARABIC_LETTER_NORM_MAP[ch] || ch;
  }
  return norm.replace(MULTI_SPACE_REGEX, ' ').trim();
}

function collapseConsecutiveChars(input: string): string {
  if (!input) return '';
  let out = '';
  for (let i = 0; i < input.length; i += 1) {
    const ch = input.charAt(i);
    if (i === 0 || ch !== input.charAt(i - 1)) {
      out += ch;
    }
  }
  return out;
}

function buildPhoneticTokenVariants(rawToken: string): {
  strict: string;
  soft: string;
} {
  const norm = normalizeSearchText(rawToken);
  if (!norm) return { strict: '', soft: '' };

  let s = '';
  for (let i = 0; i < norm.length; i += 1) {
    const ch = norm.charAt(i);
    if (Object.prototype.hasOwnProperty.call(ARABIC_TO_STRICT_CONSONANTS, ch)) {
      s += ARABIC_TO_STRICT_CONSONANTS[ch];
    } else {
      s += ch;
    }
  }

  // Convert Latin/French/Arabizi phonetic clusters
  s = s
    .replace(/qu/g, 'q')
    .replace(/kh/g, 'X')
    .replace(/gh/g, 'G')
    .replace(/ch/g, 'S')
    .replace(/sh/g, 'S')
    .replace(/ph/g, 'f')
    .replace(/th/g, 't')
    .replace(/dh/g, 'd')
    .replace(/ou/g, 'w')
    .replace(/oo/g, 'w')
    .replace(/ce/g, 's')
    .replace(/ci/g, 's')
    .replace(/cy/g, 's')
    .replace(/c/g, 'k')
    .replace(/5/g, 'X')
    .replace(/8/g, 'G')
    .replace(/7/g, 'h')
    .replace(/9/g, 'q')
    .replace(/2/g, '')
    .replace(/u/g, 'w')
    .replace(/i/g, 'y')
    .replace(/[aeo]/g, '')
    .replace(/[^a-z0-9XGS]/g, '');

  const strict = collapseConsecutiveChars(s);

  // Soft skeleton treats ayn (3), trailing/medial h, w/y glide variations, and q->k flexibly
  const softRaw = strict
    .replace(/3/g, '')
    .replace(/q/g, 'k')
    .replace(/j/g, 'g')
    .replace(/[wy]/g, '');
  const soft = collapseConsecutiveChars(softRaw);

  return { strict, soft };
}

function buildWholePhoneticVariants(text: string): {
  strict: string[];
  soft: string[];
} {
  const norm = normalizeSearchText(text);
  if (!norm) return { strict: [], soft: [] };
  const parts = norm.split(' ').filter(Boolean);
  const strictParts: string[] = [];
  const softParts: string[] = [];
  for (let i = 0; i < parts.length; i += 1) {
    const v = buildPhoneticTokenVariants(parts[i]);
    if (v.strict) strictParts.push(v.strict);
    if (v.soft) softParts.push(v.soft);
  }
  const joinedStrict = collapseConsecutiveChars(strictParts.join(''));
  const joinedSoft = collapseConsecutiveChars(softParts.join(''));
  if (joinedStrict) strictParts.push(joinedStrict);
  if (joinedSoft) softParts.push(joinedSoft);
  return { strict: strictParts, soft: softParts };
}

function hasTextLetters(val: string): boolean {
  return /[a-zA-Z\u0600-\u06FF]/.test(val);
}

/**
 * Generates Moroccan & international digit variants for phone matching.
 * e.g. "+212 612-345678" -> ["212612345678", "612345678", "0612345678"]
 */
export function buildPhoneSearchVariants(rawPhone: string | undefined | null): string[] {
  if (!rawPhone) return [];
  const rawDigits = String(rawPhone).replace(/\D/g, '');
  if (!rawDigits) return [];

  const variants: string[] = [rawDigits];
  let core = rawDigits;

  if (core.indexOf('00212') === 0 && core.length > 5) {
    core = core.slice(5);
  } else if (core.indexOf('212') === 0 && core.length > 3) {
    core = core.slice(3);
  }
  while (core.length > 1 && core.charAt(0) === '0') {
    core = core.slice(1);
  }

  if (core && variants.indexOf(core) === -1) {
    variants.push(core);
  }
  if (core) {
    const zeroPrefixed = `0${core}`;
    const ccPrefixed = `212${core}`;
    if (variants.indexOf(zeroPrefixed) === -1) variants.push(zeroPrefixed);
    if (variants.indexOf(ccPrefixed) === -1) variants.push(ccPrefixed);
  }

  return variants;
}

export function matchesPhoneSearch(
  rawQuery: string,
  phones: Array<string | undefined | null>
): boolean {
  const qTrim = String(rawQuery || '').trim();
  if (!qTrim) return false;
  const qDigits = qTrim.replace(/\D/g, '');
  if (!qDigits) return false;

  // Reject queries containing letters (e.g. Arabizi "3ziz" has digits mixed with letters)
  if (hasTextLetters(qTrim)) return false;

  const qVariants = buildPhoneSearchVariants(qTrim);
  for (let i = 0; i < phones.length; i += 1) {
    const ph = phones[i];
    if (!ph) continue;
    const pVariants = buildPhoneSearchVariants(ph);
    for (let j = 0; j < pVariants.length; j += 1) {
      const pv = pVariants[j];
      if (!pv) continue;
      for (let k = 0; k < qVariants.length; k += 1) {
        const qv = qVariants[k];
        if (!qv) continue;
        if (pv.indexOf(qv) !== -1) {
          return true;
        }
        if (qv.length >= 9 && qv.indexOf(pv) !== -1 && pv.length >= 6) {
          return true;
        }
      }
    }
  }
  return false;
}

export interface SearchTargetFields {
  names?: Array<string | undefined | null>;
  phones?: Array<string | undefined | null>;
  extraTexts?: Array<string | undefined | null>;
}

/**
 * Matches a multi-token search query against client names (Arabic / Latin / Arabizi),
 * phone numbers (+212 / 0 / raw partial digits), and optional extra fields (notes, barbers, ticket #).
 */
export function matchesClientSearch(
  rawQuery: string,
  fields: SearchTargetFields
): boolean {
  const qNorm = normalizeSearchText(rawQuery);
  if (!qNorm) return true;

  const names = (fields.names || []).filter((v): v is string => Boolean(v && String(v).trim()));
  const phones = (fields.phones || []).filter((v): v is string => Boolean(v && String(v).trim()));
  const extraTexts = (fields.extraTexts || []).filter((v): v is string => Boolean(v && String(v).trim()));
  const allTextFields = [...names, ...extraTexts];

  // Fast path: whole query against phones (e.g. "+212 612 34" or "06 12-34")
  if (!hasTextLetters(rawQuery) && matchesPhoneSearch(rawQuery, phones)) {
    return true;
  }

  const tokens = qNorm.split(' ').filter(Boolean);
  if (tokens.length === 0) return true;

  const normTextList = allTextFields.map((t) => normalizeSearchText(t)).filter(Boolean);
  const normPhonesList = phones.map((p) => normalizeSearchText(p)).filter(Boolean);
  const phoneticTextList = allTextFields.map((t) => buildWholePhoneticVariants(t));

  // Every token must match either normalized text, normalized phone/digit variants, or cross-script phonetic skeleton
  for (let i = 0; i < tokens.length; i += 1) {
    const token = tokens[i];
    let tokenMatched = false;

    // 1. Direct normalized substring in names / extra texts
    for (let t = 0; t < normTextList.length; t += 1) {
      if (normTextList[t].indexOf(token) !== -1) {
        tokenMatched = true;
        break;
      }
    }
    if (tokenMatched) continue;

    // 2. Direct substring or normalized Moroccan phone match
    for (let p = 0; p < normPhonesList.length; p += 1) {
      if (normPhonesList[p].indexOf(token) !== -1) {
        tokenMatched = true;
        break;
      }
    }
    if (!tokenMatched && matchesPhoneSearch(token, phones)) {
      tokenMatched = true;
    }
    if (tokenMatched) continue;

    // 3. Cross-script Arabic / Latin / Arabizi phonetic skeleton matching (for text-like tokens len >= 2)
    if (token.length >= 2 && hasTextLetters(token)) {
      const qPhon = buildPhoneticTokenVariants(token);
      for (let t = 0; t < phoneticTextList.length; t += 1) {
        const targetPhon = phoneticTextList[t];
        if (qPhon.strict.length >= 2) {
          for (let s = 0; s < targetPhon.strict.length; s += 1) {
            if (targetPhon.strict[s].indexOf(qPhon.strict) !== -1) {
              tokenMatched = true;
              break;
            }
          }
        }
        if (tokenMatched) break;

        if (qPhon.soft.length >= 2) {
          for (let s = 0; s < targetPhon.soft.length; s += 1) {
            if (targetPhon.soft[s].indexOf(qPhon.soft) !== -1) {
              tokenMatched = true;
              break;
            }
          }
        }
        if (tokenMatched) break;
      }
    }

    if (!tokenMatched) {
      return false;
    }
  }

  return true;
}
