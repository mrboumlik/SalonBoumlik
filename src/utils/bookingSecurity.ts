import {
  ConfirmationResult,
  RecaptchaVerifier,
  signInWithPhoneNumber,
} from 'firebase/auth';
import { AppointmentBooking, BookingAccessProof, Language } from '../types';
import { auth } from './firebase';
import { safeStorageGet, safeStorageSet } from './safeBrowser';
import { pickLang } from './i18n';

const OTP_VERIFIED_PHONES_SESSION_KEY = 'sb_otp_verified_phones_v1';

const inMemoryOtpVerifiedPhones = new Set<string>();
let activeRecaptchaVerifier: RecaptchaVerifier | null = null;
let activeRecaptchaContainerId: string | null = null;

/**
 * Normalizes Moroccan numbers across "+212...", "00212...", "06..." into 9 local digits,
 * and normalizes explicit international numbers across "+CC..." / "00CC..." into canonical country+subscriber digits.
 */
export function normalizeMoroccanDigitsCanonical(rawPhone?: string): string {
  let digits = String(rawPhone || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('00212') && digits.length >= 13) {
    digits = digits.slice(5);
  } else if (digits.startsWith('212') && digits.length >= 11) {
    digits = digits.slice(3);
  } else if (digits.startsWith('00') && digits.length >= 10) {
    digits = digits.slice(2);
  }
  if (digits.startsWith('0') && digits.length >= 10) {
    digits = digits.slice(1);
  }
  return digits;
}

/**
 * Checks whether a raw phone string looks like an explicit non-Moroccan international input (+CC or 00CC).
 */
export function isExplicitInternationalPhoneInput(rawPhone?: string): boolean {
  const trimmed = String(rawPhone || '').trim();
  const digits = trimmed.replace(/\D/g, '');
  if (!digits) return false;
  if (trimmed.startsWith('+')) {
    return !digits.startsWith('212');
  }
  if (trimmed.startsWith('00')) {
    return !digits.startsWith('00212');
  }
  return false;
}

/**
 * Validates Moroccan mobile/fixed prefix and rejects obvious fake/sequential numbers.
 */
export function isValidMoroccanPhoneFormat(rawPhone?: string): boolean {
  if (isExplicitInternationalPhoneInput(rawPhone)) return false;
  const localNine = normalizeMoroccanDigitsCanonical(rawPhone);
  if (!/^[567]\d{8}$/.test(localNine)) return false;
  const subscriber = localNine.slice(1);
  if (/^(\d)\1{7}$/.test(subscriber)) return false;
  if (new Set(subscriber.split('')).size <= 2) return false;
  if (
    localNine === '612345678' ||
    localNine === '698765432' ||
    localNine === '600000000' ||
    localNine === '611111111' ||
    localNine === '622222222' ||
    localNine === '666666666'
  ) {
    return false;
  }
  return true;
}

/**
 * Validates explicit international numbers (+CC... or 00CC...) in standard E.164 range (8-15 digits),
 * while rejecting obvious fake/repeated/sequential spam sequences.
 */
export function isValidInternationalPhoneFormat(rawPhone?: string): boolean {
  if (!isExplicitInternationalPhoneInput(rawPhone)) return false;
  const canonical = normalizeMoroccanDigitsCanonical(rawPhone);
  if (!/^[1-9]\d{7,14}$/.test(canonical)) return false;
  if (/^(\d)\1+$/.test(canonical)) return false;
  const subscriberTail = canonical.slice(Math.min(2, canonical.length - 5));
  if (new Set(subscriberTail.split('')).size <= 2) return false;
  if (
    canonical.includes('12345678') ||
    canonical.includes('87654321') ||
    canonical.includes('0000000') ||
    canonical.includes('1111111')
  ) {
    return false;
  }
  return true;
}

/**
 * Validates both Moroccan numbers (05/06/07/+212) and clean international numbers (+CC / 00CC).
 */
export function isValidClientBookingPhoneFormat(rawPhone?: string): boolean {
  return isValidMoroccanPhoneFormat(rawPhone) || isValidInternationalPhoneFormat(rawPhone);
}

/**
 * Converts a valid Moroccan phone number into E.164 format (+2126XXXXXXXX) for Firebase Phone Auth.
 */
export function toE164MoroccanPhone(rawPhone?: string): string | null {
  if (!isValidMoroccanPhoneFormat(rawPhone)) return null;
  const localNine = normalizeMoroccanDigitsCanonical(rawPhone);
  return `+212${localNine}`;
}

/**
 * Converts a valid Moroccan OR international phone number into E.164 format (+CC...) for Firebase Phone Auth.
 */
export function toE164ClientBookingPhone(rawPhone?: string): string | null {
  const moroccan = toE164MoroccanPhone(rawPhone);
  if (moroccan) return moroccan;
  if (isValidInternationalPhoneFormat(rawPhone)) {
    return `+${normalizeMoroccanDigitsCanonical(rawPhone)}`;
  }
  return null;
}

/**
 * Masks a phone number for safe public confirmation UI (e.g. "06••••2503" or "+33••••5678").
 */
export function maskPhoneForDisplay(rawPhone?: string): string {
  const canonical = normalizeMoroccanDigitsCanonical(rawPhone);
  if (canonical.length < 6) return '••••••';
  if (isExplicitInternationalPhoneInput(rawPhone)) {
    return `+${canonical.slice(0, 2)}••••${canonical.slice(-4)}`;
  }
  return `0${canonical.slice(0, 1)}••••${canonical.slice(-4)}`;
}

/**
 * Extracts normalized ticket identifier (e.g. "#SB-7328" -> "SB-7328", "7328" -> "7328").
 */
export function cleanBookingTicketInput(raw?: string): string {
  return String(raw || '')
    .trim()
    .toUpperCase()
    .replace(/^#+/, '')
    .replace(/\s+/g, '');
}

/**
 * Matches user-supplied ticket/verification code strictly against the booking's ticketNumber
 * or whatsappVerificationCode. Requires at least 4 characters (or full SB-XXXX code).
 */
export function doesTicketCodeMatchBooking(
  providedCode: string | undefined,
  booking: Pick<AppointmentBooking, 'ticketNumber' | 'whatsappVerificationCode' | 'id'>
): boolean {
  const cleanedInput = cleanBookingTicketInput(providedCode);
  if (!cleanedInput || cleanedInput.length < 4) return false;

  const candidates = [booking.ticketNumber, booking.whatsappVerificationCode]
    .map((c) => cleanBookingTicketInput(c))
    .filter((c) => c.length >= 4);

  return candidates.some((target) => {
    if (cleanedInput === target) return true;
    // Allow matching exact 4+ char numeric suffix when user enters "7328" for "SB-7328"
    const targetCore = target.replace(/^SB-?/i, '');
    const inputCore = cleanedInput.replace(/^SB-?/i, '');
    return (
      targetCore.length >= 4 &&
      inputCore.length >= 4 &&
      inputCore === targetCore &&
      (cleanedInput === targetCore || cleanedInput.startsWith('SB'))
    );
  });
}

function readStoredOtpPhones(): string[] {
  const merged = new Set<string>(inMemoryOtpVerifiedPhones);
  try {
    const raw = safeStorageGet(OTP_VERIFIED_PHONES_SESSION_KEY, 'session');
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        parsed.forEach((item) => {
          const digits = normalizeMoroccanDigitsCanonical(String(item || ''));
          if (digits.length >= 8) merged.add(digits);
        });
      }
    }
  } catch {
    // ignore storage errors
  }

  try {
    const authPhone = auth?.currentUser?.phoneNumber;
    if (authPhone) {
      const digits = normalizeMoroccanDigitsCanonical(authPhone);
      if (digits.length >= 8) merged.add(digits);
    }
  } catch {
    // ignore auth inspection errors
  }

  return Array.from(merged);
}

export function markSessionOtpVerifiedPhone(rawPhone?: string): string {
  const canonical = normalizeMoroccanDigitsCanonical(rawPhone);
  if (canonical.length < 8) return '';
  inMemoryOtpVerifiedPhones.add(canonical);
  const next = Array.from(new Set([...readStoredOtpPhones(), canonical])).slice(-10);
  safeStorageSet(OTP_VERIFIED_PHONES_SESSION_KEY, JSON.stringify(next), 'session');
  return canonical;
}

export function getSessionOtpVerifiedPhones(): string[] {
  return readStoredOtpPhones();
}

export function isPhoneOtpVerifiedInSession(
  rawPhone?: string,
  explicitOtpPhone?: string
): boolean {
  const target = normalizeMoroccanDigitsCanonical(rawPhone);
  if (target.length < 8) return false;

  if (explicitOtpPhone) {
    const exp = normalizeMoroccanDigitsCanonical(explicitOtpPhone);
    if (exp === target && readStoredOtpPhones().includes(target)) {
      return true;
    }
  }

  return readStoredOtpPhones().includes(target);
}

/**
 * Core Stage 1 Authorization Guard:
 * External users MUST prove ownership via either:
 *   1. Staff bypass (`bypassForStaff === true`), OR
 *   2. Active OTP verification matching `booking.clientPhone`, OR
 *   3. BOTH matching phone number (or walk-in check-in token) AND matching `#SB-XXXX` ticket/verification code.
 */
export function verifyBookingAccessProof(
  booking: AppointmentBooking,
  proof?: BookingAccessProof
): boolean {
  if (!booking) return false;
  if (proof?.bypassForStaff) return true;

  const bookingPhoneDigits = normalizeMoroccanDigitsCanonical(booking.clientPhone);

  // 1. Verified OTP session check for this phone number
  if (
    bookingPhoneDigits.length >= 8 &&
    isPhoneOtpVerifiedInSession(booking.clientPhone, proof?.otpVerifiedPhone)
  ) {
    return true;
  }

  // 2. Paired Phone + Ticket Code (or Check-In QR token + Ticket Code)
  const ticketMatches = doesTicketCodeMatchBooking(proof?.ticketCode, booking);
  if (!ticketMatches) {
    return false;
  }

  const proofPhoneDigits = normalizeMoroccanDigitsCanonical(
    proof?.phone || proof?.checkInToken || ''
  );

  if (bookingPhoneDigits.length >= 8 && proofPhoneDigits.length >= 8) {
    return bookingPhoneDigits === proofPhoneDigits;
  }

  // Walk-in booking fallback when a booking has a short/empty phone but an explicit check-in token
  if (
    bookingPhoneDigits.length < 8 &&
    booking.checkInToken &&
    proof?.checkInToken &&
    booking.checkInToken.trim().toUpperCase() === proof.checkInToken.trim().toUpperCase()
  ) {
    return true;
  }

  return false;
}

export interface SendPhoneOtpResult {
  ok: boolean;
  confirmationResult?: ConfirmationResult;
  e164Phone?: string;
  errorCode?: string;
  fallbackRecommended?: boolean;
  message?: string;
}

export function clearActiveRecaptchaVerifier(): void {
  if (activeRecaptchaVerifier) {
    try {
      activeRecaptchaVerifier.clear();
    } catch {
      // ignore cleanup failures
    }
    activeRecaptchaVerifier = null;
    activeRecaptchaContainerId = null;
  }
}

/**
 * Initiates Firebase Phone Auth SMS OTP with graceful fallback handling
 * (works within Firebase free quota and safely guides to Phone + #SB-XXXX if SMS/reCAPTCHA is unavailable).
 */
export async function sendPhoneOtpVerificationCode(params: {
  phone: string;
  recaptchaContainerId: string;
  lang: Language;
}): Promise<SendPhoneOtpResult> {
  const { phone, recaptchaContainerId, lang } = params;

  if (!isValidClientBookingPhoneFormat(phone)) {
    return {
      ok: false,
      errorCode: 'invalid-phone',
      message: pickLang(lang, {
        ar: 'يرجى إدخال رقم هاتف مغربي صالح (06 / 07 / 05) أو رقم دولي (+...) أولاً.',
        fr: 'Veuillez saisir un numéro marocain (06 / 07 / 05) ou international (+...) valide.',
        amz: 'ⵙⵙⴽⵛⵎ ⵓⵟⵟⵓⵏ ⵏ ⵜⵉⵍⵉⴼⵓⵏ ⵉⵖⵓⴷⴰⵏ (06/07/05/+...).',
        en: 'Please enter a valid Moroccan (06 / 07 / 05) or international (+...) phone number first.',
        es: 'Ingresa primero un número marroquí (06 / 07 / 05) o internacional (+...) válido.',
        zh: '请先输入有效的摩洛哥号码（06/07/05）或国际号码（+...）。',
        pt: 'Digite primeiro um número marroquino (06 / 07 / 05) ou internacional (+...) válido.',
        de: 'Bitte zuerst eine gültige marokkanische (06/07/05) oder internationale (+...) Nummer eingeben.',
        hi: 'कृपया पहले एक मान्य मोरक्कन (06/07/05) या अंतर्राष्ट्रीय (+...) फ़ोन नंबर दर्ज करें।',
      }),
    };
  }

  const e164Phone = toE164ClientBookingPhone(phone);
  if (!e164Phone) {
    return {
      ok: false,
      errorCode: 'invalid-e164',
      message: pickLang(lang, {
        ar: 'صيغة رقم الهاتف غير صالحة.',
        fr: 'Format de numéro invalide.',
        amz: 'ⵓⵟⵟⵓⵏ ⵓⵔ ⵉⵖⵓⴷⴰ.',
        en: 'Invalid phone number format.',
        es: 'Formato de teléfono inválido.',
        zh: '手机号格式无效。',
        pt: 'Formato de telefone inválido.',
        de: 'Ungültiges Telefonnummernformat.',
        hi: 'फ़ोन नंबर का प्रारूप अमान्य है।',
      }),
    };
  }

  if (typeof document === 'undefined' || !document.getElementById(recaptchaContainerId)) {
    return {
      ok: false,
      errorCode: 'missing-container',
      fallbackRecommended: true,
      message: pickLang(lang, {
        ar: 'التحقق عبر SMS غير جاهز في هذه اللحظة — يمكنك التحقق مباشرة برقم الهاتف + رمز التذكرة (#SB-XXXX).',
        fr: 'Vérification SMS indisponible — utilisez Téléphone + Code Ticket (#SB-XXXX).',
        amz: 'SMS ⵓⵔ ⵉⵍⵍⵉ ⵖⵉⵍⴰ — ⵙⵙⵎⵔⵙ ⵜⵉⵍⵉⴼⵓⵏ + #SB-XXXX.',
        en: 'SMS verification is unavailable right now — verify with Phone + Ticket Code (#SB-XXXX).',
        es: 'Verificación SMS no disponible — usa Teléfono + Código (#SB-XXXX).',
        zh: '短信验证暂不可用 — 请使用手机号 + 票号（#SB-XXXX）直接验证。',
        pt: 'Verificação por SMS indisponível — use Telefone + Código (#SB-XXXX).',
        de: 'SMS-Prüfung nicht verfügbar — nutzen Sie Telefon + Ticketcode (#SB-XXXX).',
        hi: 'SMS सत्यापन अभी उपलब्ध नहीं है — फ़ोन + टिकट कोड (#SB-XXXX) से सत्यापित करें।',
      }),
    };
  }

  try {
    if (activeRecaptchaVerifier && activeRecaptchaContainerId !== recaptchaContainerId) {
      clearActiveRecaptchaVerifier();
    }

    if (!activeRecaptchaVerifier) {
      activeRecaptchaVerifier = new RecaptchaVerifier(auth, recaptchaContainerId, {
        size: 'invisible',
        callback: () => {
          // reCAPTCHA solved automatically
        },
        'expired-callback': () => {
          clearActiveRecaptchaVerifier();
        },
      });
      activeRecaptchaContainerId = recaptchaContainerId;
    }

    const confirmationResult = await signInWithPhoneNumber(
      auth,
      e164Phone,
      activeRecaptchaVerifier
    );

    return {
      ok: true,
      confirmationResult,
      e164Phone,
    };
  } catch (err: any) {
    clearActiveRecaptchaVerifier();
    const code = String(err?.code || err?.message || 'sms-unavailable');
    const isQuotaOrConfig =
      /billing-not-enabled|operation-not-allowed|quota-exceeded|captcha-check-failed|unauthorized-domain|app-not-authorized|internal-error|network-request-failed/i.test(
        code
      );

    if (/too-many-requests/i.test(code)) {
      return {
        ok: false,
        errorCode: code,
        fallbackRecommended: true,
        message: pickLang(lang, {
          ar: 'تم إرسال عدة رموز مؤخراً لهذا الرقم. انتظر قليلاً أو استعمل الهاتف + رمز التذكرة (#SB-XXXX).',
          fr: 'Trop de tentatives SMS. Patientez un moment ou utilisez Téléphone + Ticket (#SB-XXXX).',
          amz: 'ⴰⵟⵟⴰⵚ ⵏ ⵉⵙⵓⵜⵓⵔⵏ SMS. ⵙⵙⵎⵔⵙ ⵜⵉⵍⵉⴼⵓⵏ + #SB-XXXX.',
          en: 'Too many SMS attempts. Please wait briefly or use Phone + Ticket Code (#SB-XXXX).',
          es: 'Demasiados intentos SMS. Espera o usa Teléfono + Ticket (#SB-XXXX).',
          zh: '短信请求过于频繁，请稍候再试或使用手机号 + 票号（#SB-XXXX）。',
          pt: 'Muitas tentativas de SMS. Aguarde ou use Telefone + Ticket (#SB-XXXX).',
          de: 'Zu viele SMS-Versuche. Bitte kurz warten oder Telefon + Ticket (#SB-XXXX) nutzen.',
          hi: 'बहुत अधिक SMS प्रयास। कृपया थोड़ी देर प्रतीक्षा करें या फ़ोन + टिकट (#SB-XXXX) उपयोग करें।',
        }),
      };
    }

    return {
      ok: false,
      errorCode: code,
      fallbackRecommended: true,
      message: isQuotaOrConfig
        ? pickLang(lang, {
            ar: 'خدمة SMS غير مفعّلة أو تجاوزت الحد المجاني — يمكنك التحقق فوراً برقم الهاتف + رمز التذكرة (#SB-XXXX).',
            fr: 'SMS désactivé ou quota atteint — vérifiez directement avec Téléphone + Code Ticket (#SB-XXXX).',
            amz: 'SMS ⵓⵔ ⵉⵕⵥⵎ — ⵙⵙⵎⵔⵙ ⵜⵉⵍⵉⴼⵓⵏ + #SB-XXXX.',
            en: 'SMS OTP is not active on this connection — verify seamlessly using Phone + Ticket Code (#SB-XXXX).',
            es: 'SMS OTP no disponible — verifica usando Teléfono + Código (#SB-XXXX).',
            zh: '当前连接未启用短信验证码 — 请直接使用手机号 + 票号（#SB-XXXX）验证。',
            pt: 'SMS OTP indisponível — verifique usando Telefone + Código (#SB-XXXX).',
            de: 'SMS-OTP nicht aktiv — direkt mit Telefon + Ticketcode (#SB-XXXX) prüfen.',
            hi: 'इस कनेक्शन पर SMS OTP सक्रिय नहीं है — फ़ोन + टिकट कोड (#SB-XXXX) से सत्यापित करें।',
          })
        : pickLang(lang, {
            ar: 'تعذر إرسال رمز SMS حالياً — يمكنك دائماً استعمال الهاتف + رمز التذكرة (#SB-XXXX).',
            fr: 'Envoi SMS impossible pour le moment — utilisez Téléphone + Code Ticket (#SB-XXXX).',
            amz: 'ⵓⵔ ⵉⵣⵎⵉⵔ ⴰⴷ ⵢⴰⵣⵏ SMS — ⵙⵙⵎⵔⵙ ⵜⵉⵍⵉⴼⵓⵏ + #SB-XXXX.',
            en: 'Could not send SMS code right now — you can verify using Phone + Ticket Code (#SB-XXXX).',
            es: 'No se pudo enviar el SMS — verifica con Teléfono + Código (#SB-XXXX).',
            zh: '暂时无法发送短信验证码 — 您随时可使用手机号 + 票号（#SB-XXXX）验证。',
            pt: 'Não foi possível enviar SMS agora — verifique com Telefone + Código (#SB-XXXX).',
            de: 'SMS-Code konnte nicht gesendet werden — nutzen Sie Telefon + Ticketcode (#SB-XXXX).',
            hi: 'अभी SMS कोड नहीं भेजा जा सका — फ़ोन + टिकट कोड (#SB-XXXX) से सत्यापित करें।',
          }),
    };
  }
}

export interface ConfirmPhoneOtpResult {
  ok: boolean;
  verifiedPhoneDigits?: string;
  verifiedAt?: string;
  message?: string;
}

export async function confirmPhoneOtpVerificationCode(params: {
  confirmationResult: ConfirmationResult;
  code: string;
  rawPhone: string;
  lang: Language;
}): Promise<ConfirmPhoneOtpResult> {
  const { confirmationResult, code, rawPhone, lang } = params;
  const cleanCode = String(code || '').replace(/\D/g, '').trim();

  if (cleanCode.length < 4) {
    return {
      ok: false,
      message: pickLang(lang, {
        ar: 'يرجى إدخال رمز التحقق المكوّن من 6 أرقام.',
        fr: 'Veuillez saisir le code SMS à 6 chiffres.',
        amz: 'ⵙⵙⴽⵛⵎ ⴰⴽⵓⴷ ⵏ 6 ⵉⵎⴹⴰⵏⵏ.',
        en: 'Please enter the 6-digit SMS code.',
        es: 'Ingresa el código SMS de 6 dígitos.',
        zh: '请输入 6 位短信验证码。',
        pt: 'Digite o código SMS de 6 dígitos.',
        de: 'Bitte den 6-stelligen SMS-Code eingeben.',
        hi: 'कृपया 6 अंकों का SMS कोड दर्ज करें।',
      }),
    };
  }

  try {
    await confirmationResult.confirm(cleanCode);
    const verifiedPhoneDigits = markSessionOtpVerifiedPhone(rawPhone);
    clearActiveRecaptchaVerifier();
    return {
      ok: true,
      verifiedPhoneDigits,
      verifiedAt: new Date().toISOString(),
    };
  } catch (err: any) {
    const errCode = String(err?.code || '');
    const expired = /code-expired|session-expired/i.test(errCode);
    return {
      ok: false,
      message: expired
        ? pickLang(lang, {
            ar: 'انتهت صلاحية الرمز. أعد إرسال رمز جديد أو استعمل رقم التذكرة (#SB-XXXX).',
            fr: 'Code expiré. Demandez un nouveau code ou utilisez votre ticket (#SB-XXXX).',
            amz: 'ⴰⴽⵓⴷ ⵉⵎⵎⵓⵜ. ⵙⵙⵓⵜⵔ ⴰⵎⴰⵢⵏⵓ ⵏⵖ #SB-XXXX.',
            en: 'Code expired. Request a new SMS code or use your Ticket Code (#SB-XXXX).',
            es: 'Código expirado. Solicita uno nuevo o usa tu ticket (#SB-XXXX).',
            zh: '验证码已过期。请重新发送或使用票号（#SB-XXXX）。',
            pt: 'Código expirado. Peça um novo ou use seu Ticket (#SB-XXXX).',
            de: 'Code abgelaufen. Neuen anfordern oder Ticketcode (#SB-XXXX) nutzen.',
            hi: 'कोड की समय सीमा समाप्त हो गई। नया कोड मांगें या टिकट कोड (#SB-XXXX) उपयोग करें।',
          })
        : pickLang(lang, {
            ar: 'رمز التحقق غير صحيح. تأكد من الأرقام وأعد المحاولة.',
            fr: 'Code SMS incorrect. Vérifiez les chiffres et réessayez.',
            amz: 'ⴰⴽⵓⴷ ⵓⵔ ⵉⵖⵓⴷⴰ. ⴰⵔⵎ ⵜⵉⴽⴽⵍⵜ ⵢⴰⴹⵏ.',
            en: 'Incorrect SMS code. Please check and try again.',
            es: 'Código incorrecto. Verifica e inténtalo de nuevo.',
            zh: '短信验证码错误，请核对数字后重试。',
            pt: 'Código SMS incorreto. Verifique e tente novamente.',
            de: 'Falscher SMS-Code. Bitte prüfen und erneut versuchen.',
            hi: 'गलत SMS कोड। कृपया जाँचें और पुनः प्रयास करें।',
          }),
    };
  }
}
