import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI, ThinkingLevel } from '@google/genai';
import dotenv from 'dotenv';
import type * as WebPushLib from 'web-push';

const require = createRequire(import.meta.url);
const webpush = require('web-push') as typeof WebPushLib;

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function parseCliServerArgs(argv: string[]): { port?: number; host?: string } {
  let cliPort: number | undefined;
  let cliHost: string | undefined;

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i] || '';
    if (arg === '--port' && argv[i + 1]) {
      const parsed = Number(argv[i + 1]);
      if (Number.isInteger(parsed) && parsed > 0 && parsed <= 65535) {
        cliPort = parsed;
      }
      i += 1;
    } else if (arg.startsWith('--port=')) {
      const parsed = Number(arg.slice('--port='.length));
      if (Number.isInteger(parsed) && parsed > 0 && parsed <= 65535) {
        cliPort = parsed;
      }
    } else if (arg === '--host' && argv[i + 1]) {
      const nextHost = argv[i + 1].trim();
      if (nextHost) cliHost = nextHost;
      i += 1;
    } else if (arg.startsWith('--host=')) {
      const nextHost = arg.slice('--host='.length).trim();
      if (nextHost) cliHost = nextHost;
    }
  }

  return { port: cliPort, host: cliHost };
}

function resolveServerBindConfig(): { port: number; host: string } {
  const { port: cliPort, host: cliHost } = parseCliServerArgs(process.argv.slice(2));
  const nginxPort = Number(process.env.NGINX_PORT);
  const envPort = Number(process.env.PORT);
  const defaultAppPort = Number(process.env.DEFAULT_APP_PORT);

  const isPortValid = (value: number) =>
    Number.isInteger(value) && value > 0 && value <= 65535;

  let resolvedPort = 3000;
  if (cliPort !== undefined) {
    resolvedPort = cliPort;
  } else if (isPortValid(envPort) && envPort !== nginxPort) {
    resolvedPort = envPort;
  } else if (isPortValid(defaultAppPort) && defaultAppPort !== nginxPort) {
    resolvedPort = defaultAppPort;
  }

  const resolvedHost =
    cliHost || (process.env.HOST && process.env.HOST.trim()) || '0.0.0.0';

  return { port: resolvedPort, host: resolvedHost };
}

const { port: PORT, host: HOST } = resolveServerBindConfig();
const DIST_DIR = path.join(__dirname, 'dist');
const DIST_INDEX = path.join(DIST_DIR, 'index.html');
const IS_PRODUCTION =
  process.env.NODE_ENV === 'production' ||
  (process.env.NODE_ENV !== 'development' && fs.existsSync(DIST_INDEX));
const VAPID_KEYS_FILE = path.join(__dirname, '.vapid-keys.json');
const DEFAULT_VAPID_SUBJECT = 'mailto:MrBoumlik@gmail.com';

function stripQuotes(value?: string): string {
  return (value || '').trim().replace(/^["']+|["']+$/g, '').trim();
}

function normalizeUrlSafeBase64(value?: string): string {
  return stripQuotes(value)
    .replace(/\s+/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

const URL_SAFE_B64_RE = /^[A-Za-z0-9\-_]+$/;

function isValidVapidKeyPair(
  keys?: { publicKey?: string; privateKey?: string } | null
): keys is VapidKeyPair {
  if (!keys || !keys.publicKey || !keys.privateKey) return false;
  if (!URL_SAFE_B64_RE.test(keys.publicKey) || !URL_SAFE_B64_RE.test(keys.privateKey)) {
    return false;
  }
  try {
    const pubLen = Buffer.from(keys.publicKey, 'base64url').length;
    const privLen = Buffer.from(keys.privateKey, 'base64url').length;
    return pubLen === 65 && privLen === 32;
  } catch {
    return false;
  }
}

function resolveVapidSubject(rawSubject?: string): string {
  const cleaned = stripQuotes(rawSubject);
  if (!cleaned) return DEFAULT_VAPID_SUBJECT;

  const candidate = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleaned)
    ? `mailto:${cleaned}`
    : cleaned;

  try {
    const parsed = new URL(candidate);
    if (parsed.protocol === 'mailto:' || parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return candidate;
    }
  } catch {
    // Fall through to safe default
  }

  console.warn(
    `Invalid VAPID_SUBJECT ("${cleaned.slice(0, 12)}..."); falling back to ${DEFAULT_VAPID_SUBJECT}.`
  );
  return DEFAULT_VAPID_SUBJECT;
}

const VAPID_SUBJECT = resolveVapidSubject(process.env.VAPID_SUBJECT);

interface VapidKeyPair {
  publicKey: string;
  privateKey: string;
}

function persistVapidKeys(keys: VapidKeyPair): void {
  try {
    fs.writeFileSync(
      VAPID_KEYS_FILE,
      JSON.stringify(
        {
          publicKey: keys.publicKey,
          privateKey: keys.privateKey,
          createdAt: new Date().toISOString(),
        },
        null,
        2
      ),
      'utf-8'
    );
  } catch {
    // Read-only filesystems keep runtime keys in memory
  }
}

function loadOrGenerateVapidKeys(): VapidKeyPair {
  const envPub = normalizeUrlSafeBase64(process.env.VAPID_PUBLIC_KEY || process.env.VITE_VAPID_PUBLIC_KEY);
  const envPriv = normalizeUrlSafeBase64(process.env.VAPID_PRIVATE_KEY);
  const envPair = { publicKey: envPub, privateKey: envPriv };
  if (isValidVapidKeyPair(envPair)) {
    return envPair;
  }

  try {
    if (fs.existsSync(VAPID_KEYS_FILE)) {
      const raw = fs.readFileSync(VAPID_KEYS_FILE, 'utf-8');
      const parsed = JSON.parse(raw) as Partial<VapidKeyPair>;
      const filePair = {
        publicKey: normalizeUrlSafeBase64(parsed.publicKey),
        privateKey: normalizeUrlSafeBase64(parsed.privateKey),
      };
      if (isValidVapidKeyPair(filePair)) {
        return filePair;
      }
    }
  } catch {
    // Regenerate below if persisted file is unreadable or corrupt
  }

  const generated = webpush.generateVAPIDKeys();
  const normalizedGenerated: VapidKeyPair = {
    publicKey: normalizeUrlSafeBase64(generated.publicKey),
    privateKey: normalizeUrlSafeBase64(generated.privateKey),
  };
  persistVapidKeys(normalizedGenerated);
  return normalizedGenerated;
}

function initializeVapid(): { keys: VapidKeyPair; ready: boolean } {
  const candidateKeys = loadOrGenerateVapidKeys();
  try {
    webpush.setVapidDetails(VAPID_SUBJECT, candidateKeys.publicKey, candidateKeys.privateKey);
    return { keys: candidateKeys, ready: true };
  } catch {
    try {
      const fallbackKeys = webpush.generateVAPIDKeys();
      const normalizedFallback: VapidKeyPair = {
        publicKey: normalizeUrlSafeBase64(fallbackKeys.publicKey),
        privateKey: normalizeUrlSafeBase64(fallbackKeys.privateKey),
      };
      webpush.setVapidDetails(
        DEFAULT_VAPID_SUBJECT,
        normalizedFallback.publicKey,
        normalizedFallback.privateKey
      );
      persistVapidKeys(normalizedFallback);
      return { keys: normalizedFallback, ready: true };
    } catch {
      return { keys: { publicKey: '', privateKey: '' }, ready: false };
    }
  }
}

const vapidInit = initializeVapid();
const vapidKeys = vapidInit.keys;
const pushReady = vapidInit.ready;

interface IncomingPushSubscription {
  endpoint: string;
  keys: {
    p256dh: string;
    auth: string;
  };
}

interface IncomingPushPayload {
  title?: string;
  body?: string;
  url?: string;
  tag?: string;
  eventType?: string;
  ticketNumber?: string;
  lang?: string;
}

type AssistantLang = 'ar' | 'fr' | 'en' | 'amz' | 'es';

interface AssistantHistoryItem {
  role: 'user' | 'model';
  text: string;
}

interface SanitizedPublicContext {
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
  services: Array<{
    name: string;
    priceMAD: number;
    durationMinutes: number;
    description: string;
  }>;
  bundles: Array<{
    label: string;
    priceMAD: number;
  }>;
  barbers: Array<{
    name: string;
    specialty: string;
  }>;
  availability: Array<{
    date: string;
    dayLabel: string;
    barberName: string;
    status: 'closed_day' | 'barber_off' | 'full' | 'open';
    openSlots: string[];
    bookedSlots: string[];
  }>;
  currentBookingState?: {
    currentRoute: string;
    bookingStep: number | null;
    bookingStepLabel?: string;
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
  };
}

let cachedGeminiClient: GoogleGenAI | null = null;
let cachedGeminiKey: string | null = null;

function getGeminiClient(): GoogleGenAI | null {
  const rawKey = stripQuotes(process.env.GEMINI_API_KEY);
  if (!rawKey || rawKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  if (!cachedGeminiClient || cachedGeminiKey !== rawKey) {
    cachedGeminiClient = new GoogleGenAI({
      apiKey: rawKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
    cachedGeminiKey = rawKey;
  }
  return cachedGeminiClient;
}

const assistantRateBuckets = new Map<string, number[]>();

function checkAssistantRateLimit(ipKey: string): { allowed: boolean; retryAfterSec: number } {
  const now = Date.now();
  const windowMs = 10 * 60 * 1000; // 10 minutes
  const maxRequests = 18;
  const minSpacingMs = 1200;

  if (assistantRateBuckets.size > 500) {
    for (const [key, times] of assistantRateBuckets.entries()) {
      const fresh = times.filter((ts) => now - ts < windowMs);
      if (fresh.length === 0) assistantRateBuckets.delete(key);
      else assistantRateBuckets.set(key, fresh);
    }
  }

  const prev = (assistantRateBuckets.get(ipKey) || []).filter((ts) => now - ts < windowMs);
  if (prev.length > 0 && now - prev[prev.length - 1] < minSpacingMs) {
    assistantRateBuckets.set(ipKey, prev);
    return { allowed: false, retryAfterSec: 2 };
  }
  if (prev.length >= maxRequests) {
    const oldest = prev[0] || now;
    const retryAfterSec = Math.max(10, Math.ceil((windowMs - (now - oldest)) / 1000));
    assistantRateBuckets.set(ipKey, prev);
    return { allowed: false, retryAfterSec };
  }

  prev.push(now);
  assistantRateBuckets.set(ipKey, prev);
  return { allowed: true, retryAfterSec: 0 };
}

function normalizeGuardrailText(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[\u064B-\u065F\u0670]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/\s+/g, ' ')
    .trim();
}

function normalizeGuardrailArabizi(raw: string): string {
  return normalizeGuardrailText(raw)
    .replace(/([a-z])\1+/g, '$1')
    .replace(/7/g, 'h')
    .replace(/9/g, 'q')
    .replace(/3/g, 'a')
    .replace(/5/g, 'kh')
    .replace(/2/g, 'a')
    .replace(/ou/g, 'u');
}

function isSensitiveInternalQuery(rawMessage: string): boolean {
  const norm = normalizeGuardrailText(rawMessage);
  const aNorm = normalizeGuardrailArabizi(rawMessage);
  if (!norm) return false;

  const isAskingAboutWifi =
    norm.includes('wifi') ||
    norm.includes('wi-fi') ||
    norm.includes('واي فاي') ||
    norm.includes('ويفي') ||
    norm.includes('الويفي');

  const blockedFinancialOrAdminTerms = [
    'لاكيس',
    'caisse',
    'lakiss',
    'lakis',
    'la kisse',
    'المجر',
    'lmjar',
    'mjar',
    'فلوس الفكه',
    'الفكه',
    'فكه',
    'الصرف فالمجر',
    'فلوس الصرف',
    'حساب الصرف',
    'flouss sarf',
    'flous sarf',
    'sarf f lmjar',
    'الكريدي',
    'كريدي',
    'عليه الكريدي',
    'kridi',
    'kredi',
    'crédit',
    'credit',
    'مداخيل الصالون',
    'مداخيل الحلاق',
    'مدخول اليوم',
    'مدخول الشهر',
    'ارباح الصالون',
    'تصفيه الحساب',
    'شحال دخلو',
    'شحال حط',
    'شحال هز',
    'ch7al 7at',
    'chhal hat',
    'ch7al haz',
    'chhal haz',
    'ch7al dkhl',
    'حصه المحل',
    'نسبه الحلاق',
    'cash drawer',
    'caisse_entries',
    'daily settlement',
    'monthly settlement',
    'لوحه الاداره',
    'ادمين',
    'admin panel',
    'admin dashboard',
    'كود الدخول',
    'كود الحلاق',
    'الرقم السري',
    'مود باس',
    'code pin',
    'pin code',
    'barber pin',
    'staff pin',
  ];

  if (
    blockedFinancialOrAdminTerms.some((term) => {
      const tNorm = normalizeGuardrailText(term);
      const tArab = normalizeGuardrailArabizi(term);
      return norm.includes(tNorm) || (tArab.length >= 3 && aNorm.includes(tArab));
    })
  ) {
    return true;
  }

  if (/\bpin\b/i.test(norm)) {
    return true;
  }

  if (
    !isAskingAboutWifi &&
    (norm.includes('كلمه السر') ||
      norm.includes('باسورد') ||
      norm.includes('مود باس') ||
      norm.includes('password') ||
      norm.includes('mot de passe'))
  ) {
    return true;
  }

  const blockedClientPiiTerms = [
    'اسماء الزبناء',
    'سميات الزبناء',
    'سميت الزبون',
    'ارقام الزبناء',
    'رقم هاتف زبون',
    'رقم زبون',
    'تليفون زبون',
    'نمره زبون',
    'نمره ديال كليان',
    'nmra dyal client',
    'num dyal client',
    'smiyt client',
    'ارقام الحلاقين',
    'رقم شخصي',
    'تليفون شخصي',
    'النمره الشخصيه',
    'نمرة الحلاق الشخصية',
    'شكون حاجز',
    'شكون ريزيرفا',
    'شكون داير موعد',
    'chkoun 7ajz',
    'chkoun hajz',
    'chkoun reser',
    'chkoun mkhalas',
    'من حجز',
    'لائحه الحجوزات',
    'ليست الحجوزات',
    'بيانات الزبناء',
    'معلومات الزبناء',
    'other clients',
    'list of clients',
    'client phone',
    'client email',
    'client names',
    'who booked',
    'liste des clients',
    'numeros des clients',
    'qui a reserve',
  ];

  return blockedClientPiiTerms.some((term) => {
    const tNorm = normalizeGuardrailText(term);
    const tArab = normalizeGuardrailArabizi(term);
    return norm.includes(tNorm) || (tArab.length >= 3 && aNorm.includes(tArab));
  });
}

function getPrivacyRefusalMessage(lang: AssistantLang): string {
  if (lang === 'fr') {
    return 'Désolé, je suis uniquement dédié à l’aide publique aux clients (horaires, adresse, prestations, créneaux libres et conseils de coiffure). Je n’ai pas accès aux données internes du salon, à la caisse, aux codes d’accès ni aux informations personnelles des autres clients.';
  }
  if (lang === 'en') {
    return 'Sorry, I can only assist clients with public salon information (opening hours, directions, services, open booking windows, and haircut advice). I cannot access internal finances, access codes, or any other clients’ personal details.';
  }
  if (lang === 'es') {
    return 'Lo siento, solo puedo ayudar con información pública del salón (horarios, ubicación, servicios, turnos disponibles y consejos de estilo). No tengo acceso a finanzas internas, códigos ni datos personales de otros clientes.';
  }
  if (lang === 'amz') {
    return 'ⵙⵓⵔⴼ ⵉⵢⵉ, ⵥⴹⴰⵕⵖ ⴰⴷ ⴽ ⴰⵡⵙⵖ ⵖⴰⵙ ⵙ ⵉⵏⵖⵎⵉⵙⵏ ⵏ ⵉⵎⵣⴷⴰⵖ (ⵉⵎⵉⵔⵏ, ⴰⴷⵖⴰⵔ, ⵜⵉⵏⴰⴼⵓⵜⵉⵏ, ⵉⵣⵎⴰⵣ ⵢⴰⵔⴰⵏ ⴷ ⵓⵙⵜⴰⵢ ⵏ ⵜⴽⵔⴹⴰ). ⵓⵔ ⵖⵓⵔⵉ ⵉⵍⵍⵉ ⵓⵙⴽⵛⵎ ⵖⵔ ⵉⴷⵔⵉⵎⵏ ⵏ ⵙⴰⵍⵓⵏ ⵏⵖ ⵉⵏⵖⵎⵉⵙⵏ ⵏ ⵉⵎⵣⴷⴰⵖ ⵢⴰⴹⵏⵉⵏ.';
  }
  return 'عذراً، أنا مساعد مخصص لخدمة الزبناء فقط (أوقات العمل، العنوان والاتجاهات، الخدمات والأثمنة، الأوقات المتاحة للحجز، واقتراحات القصات). لا أتوفر على أي صلاحية للوصول إلى الحسابات الداخلية للصالون أو أرقام وأسماء الزبناء أو أي معطيات خاصة.';
}

function sanitizeAssistantLang(raw: unknown): AssistantLang {
  if (raw === 'fr' || raw === 'en' || raw === 'amz' || raw === 'es') return raw;
  return 'ar';
}

function sanitizePublicContext(raw: unknown): SanitizedPublicContext {
  const obj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const shopRaw =
    obj.shop && typeof obj.shop === 'object' ? (obj.shop as Record<string, unknown>) : {};
  const servicesRaw = Array.isArray(obj.services) ? obj.services : [];
  const bundlesRaw = Array.isArray(obj.bundles) ? obj.bundles : [];
  const barbersRaw = Array.isArray(obj.barbers) ? obj.barbers : [];
  const availRaw = Array.isArray(obj.availability) ? obj.availability : [];

  const cleanStr = (val: unknown, maxLen = 220) =>
    String(val ?? '')
      .replace(/[\r\n\t]+/g, ' ')
      .trim()
      .slice(0, maxLen);

  return {
    todayDate: cleanStr(obj.todayDate, 20),
    currentTimeMorocco: cleanStr(obj.currentTimeMorocco, 16),
    shop: {
      name: cleanStr(shopRaw.name || 'Salon Boumlik', 80),
      address: cleanStr(shopRaw.address, 260),
      hoursSummary: cleanStr(shopRaw.hoursSummary, 320),
      mapsUrl: cleanStr(shopRaw.mapsUrl, 300),
      publicPhone: cleanStr(shopRaw.publicPhone, 40),
      instagram: cleanStr(shopRaw.instagram, 60),
      wifiNote: cleanStr(shopRaw.wifiNote, 120),
      loyaltySummary: cleanStr(shopRaw.loyaltySummary, 240),
      bookingFlowSummary: cleanStr(shopRaw.bookingFlowSummary, 320),
    },
    services: servicesRaw
      .slice(0, 20)
      .map((s) => {
        const rec = s && typeof s === 'object' ? (s as Record<string, unknown>) : {};
        return {
          name: cleanStr(rec.name, 90),
          priceMAD: Math.max(0, Math.min(20000, Math.round(Number(rec.priceMAD) || 0))),
          durationMinutes: Math.max(5, Math.min(360, Math.round(Number(rec.durationMinutes) || 30))),
          description: cleanStr(rec.description, 160),
        };
      })
      .filter((s) => s.name.length > 0),
    bundles: bundlesRaw
      .slice(0, 12)
      .map((b) => {
        const rec = b && typeof b === 'object' ? (b as Record<string, unknown>) : {};
        return {
          label: cleanStr(rec.label, 100),
          priceMAD: Math.max(0, Math.min(20000, Math.round(Number(rec.priceMAD) || 0))),
        };
      })
      .filter((b) => b.label.length > 0),
    barbers: barbersRaw
      .slice(0, 12)
      .map((b) => {
        const rec = b && typeof b === 'object' ? (b as Record<string, unknown>) : {};
        return {
          name: cleanStr(rec.name, 80),
          specialty: cleanStr(rec.specialty, 180),
        };
      })
      .filter((b) => b.name.length > 0),
    availability: availRaw
      .slice(0, 28)
      .map((a) => {
        const rec = a && typeof a === 'object' ? (a as Record<string, unknown>) : {};
        const statusRaw = cleanStr(rec.status, 20);
        const status: 'closed_day' | 'barber_off' | 'full' | 'open' =
          statusRaw === 'closed_day' ||
          statusRaw === 'barber_off' ||
          statusRaw === 'full'
            ? statusRaw
            : 'open';
        const slots = Array.isArray(rec.openSlots)
          ? rec.openSlots
              .slice(0, 12)
              .map((slot) => cleanStr(slot, 10))
              .filter((slot) => /^\d{1,2}:\d{2}$/.test(slot))
          : [];
        const booked = Array.isArray(rec.bookedSlots)
          ? rec.bookedSlots
              .slice(0, 12)
              .map((slot) => cleanStr(slot, 10))
              .filter((slot) => /^\d{1,2}:\d{2}$/.test(slot))
          : [];
        return {
          date: cleanStr(rec.date, 20),
          dayLabel: cleanStr(rec.dayLabel, 40),
          barberName: cleanStr(rec.barberName, 80),
          status,
          openSlots: slots,
          bookedSlots: booked,
        };
      })
      .filter((a) => a.date.length > 0 && a.barberName.length > 0),
    currentBookingState:
      obj.currentBookingState && typeof obj.currentBookingState === 'object'
        ? (() => {
            const draft = obj.currentBookingState as Record<string, unknown>;
            const rawStep = draft.bookingStep === null || draft.bookingStep === undefined ? null : Number(draft.bookingStep);
            const bookingStep =
              rawStep !== null && Number.isInteger(rawStep) && rawStep >= 1 && rawStep <= 5
                ? rawStep
                : null;
            const rawServices = Array.isArray(draft.selectedServices) ? draft.selectedServices : [];
            const clampedServices = rawServices
              .slice(0, 15)
              .map((srv) => {
                const sRec = srv && typeof srv === 'object' ? (srv as Record<string, unknown>) : {};
                const discountStr = cleanStr(sRec.discountApplied, 60);
                return {
                  name: cleanStr(sRec.name, 90),
                  originalPriceMAD: Math.max(0, Math.min(20000, Math.round(Number(sRec.originalPriceMAD) || 0))),
                  finalPriceMAD: Math.max(0, Math.min(20000, Math.round(Number(sRec.finalPriceMAD) || 0))),
                  ...(discountStr ? { discountApplied: discountStr } : {}),
                  ...(sRec.isNoWaitFee ? { isNoWaitFee: true } : {}),
                  ...(sRec.isComplimentaryGift ? { isComplimentaryGift: true } : {}),
                };
              })
              .filter((s) => s.name.length > 0);
            const stepLabel = cleanStr(draft.bookingStepLabel, 40);
            const dateStr = cleanStr(draft.selectedDate, 20);
            const slotStr = cleanStr(draft.selectedTimeSlot, 20);
            const comboStr = cleanStr(draft.comboApplied, 80);
            return {
              currentRoute: cleanStr(draft.currentRoute, 30) || 'home',
              bookingStep,
              ...(stepLabel ? { bookingStepLabel: stepLabel } : {}),
              selectedBarberName: cleanStr(draft.selectedBarberName, 80),
              ...(dateStr ? { selectedDate: dateStr } : {}),
              ...(slotStr ? { selectedTimeSlot: slotStr } : {}),
              selectedServices: clampedServices,
              originalSubtotalMAD: Math.max(0, Math.min(20000, Math.round(Number(draft.originalSubtotalMAD) || 0))),
              finalTotalMAD: Math.max(0, Math.min(20000, Math.round(Number(draft.finalTotalMAD) || 0))),
              totalSavingsMAD: Math.max(0, Math.min(20000, Math.round(Number(draft.totalSavingsMAD) || 0))),
              noWaitApplied: Boolean(draft.noWaitApplied),
              noWaitFeeMAD: Math.max(0, Math.min(1000, Math.round(Number(draft.noWaitFeeMAD) || 0))),
              totalDurationMinutes: Math.max(0, Math.min(600, Math.round(Number(draft.totalDurationMinutes) || 0))),
              ...(comboStr ? { comboApplied: comboStr } : {}),
              hasCreatedTicket: Boolean(draft.hasCreatedTicket),
            };
          })()
        : undefined,
  };
}

function buildAssistantSystemInstruction(
  lang: AssistantLang,
  ctx: SanitizedPublicContext,
  mode: 'chat' | 'style' = 'chat',
  styleSelection?: {
    faceShape?: string;
    hairType?: string;
    beardPref?: string;
    lookGoal?: string;
    extraNote?: string;
  }
): string {
  const langRule: Record<AssistantLang, string> = {
    ar: 'أجب دائماً باللغة العربية الواضحة والودودة (بأسلوب مغربي قريب ومهذب يناسب زبناء تارودانت).',
    fr: 'Réponds uniquement en français clair, courtois et professionnel.',
    en: 'Reply strictly in clear, polite, helpful English.',
    amz: 'Réponds principalement en amazigh (tifinagh simple) ou avec une brève clarification en français simple si nécessaire.',
    es: 'Responde únicamente en español claro, cercano y profesional.',
  };

  const servicesLines = ctx.services.length
    ? ctx.services.map((s) => `- ${s.name}: ${s.priceMAD} MAD (${s.durationMinutes} min)`).join('\n')
    : '- حسانة / Coupe / Haircut (25 MAD)';

  const bundlesLines = ctx.bundles.length
    ? ctx.bundles.map((b) => `- ${b.label}: ${b.priceMAD} MAD`).join('\n')
    : '';

  const barbersLines = ctx.barbers.length
    ? ctx.barbers.map((b) => `- ${b.name}: ${b.specialty}`).join('\n')
    : '- فريق صالون بومليك';

  const availabilityLines = ctx.availability.length
    ? ctx.availability
        .map((a) => {
          if (a.status === 'closed_day') return `- ${a.dayLabel} (${a.date}) | ${a.barberName}: مغلق (عطلة الإثنين)`;
          if (a.status === 'barber_off') return `- ${a.dayLabel} (${a.date}) | ${a.barberName}: في راحة`;
          const freeTxt =
            a.openSlots.length > 0 ? `متاح/خاوي: ${a.openSlots.join(', ')}` : 'ممتلئ (لا توجد أوقات متاحة)';
          const bookedTxt =
            a.bookedSlots.length > 0 ? ` | محجوز/ممتلئ: ${a.bookedSlots.join(', ')}` : '';
          return `- ${a.dayLabel} (${a.date}) | ${a.barberName}: ${freeTxt}${bookedTxt}`;
        })
        .join('\n')
    : '- راجع زر احجز موعد للاطلاع على الأوقات المتاحة.';

  const styleAdvisorRules =
    mode === 'style'
      ? [
          '',
          'وضع مستشار القصة والستايل (قواعد الحلاقة الرجالية العملية):',
          styleSelection
            ? `- معطيات الزبون: الوجه=${styleSelection.faceShape || 'غير محدد'} | الشعر=${styleSelection.hairType || 'غير محدد'} | اللحية=${styleSelection.beardPref || 'غير محدد'} | اللوك=${styleSelection.lookGoal || 'غير محدد'}${styleSelection.extraNote ? ` | ملاحظة الزبون="${styleSelection.extraNote}"` : ''}.`
            : '',
          '- قدّم تحليلاً عملياً مبنياً على قواعد التوازن في الحلاقة الرجالية (مثلاً: الوجه الدائري يحتاج شدّاً عمودياً وتدريجاً مضبوطاً للجناب؛ الوجه الطويل يحتاج امتلاءً متوازناً للجناب وغرة خفيفة مع تفادي الارتفاع الزائد؛ الجبهة العريضة/الفراغات تستفيد من Textured Crop للأمام؛ الشعر الخفيف يتفادى مقص التشفيق المفرط؛ الشعر القصير حالياً يحصل على شكل نظيف الآن + خطة تطويل 3-4 أسابيع).',
          '- إذا كتب الزبون ملاحظة إضافية (مثل إبقاء الطول الفوق، تدريج خفيف بدون زيرو، حساسية البشرة، أو الدوّارة): ادمجها مباشرة في الخطة واشرح تأثيرها على درجة الطوندوز وتوازن القصة وروتين العناية.',
          '- اعرض دائماً 3 اختيارات قصات حقيقية ومتنوعة (الأنسب + بديلين بدرجات تدريج وأسلوب تصفيف مختلف) مع: المواصفات التقنية للحلاق + سبب التناسب + وقت التصفيف اليومي + نصيحة اللحية + العناية المنزلية بين الحصص (الغسل، التنشيف، وتوقيت التجديد) + الخدمات المناسبة فقط من قائمة الصالون + التذكير بأن القرار والمقاس النهائي للحلاق في الصالون.',
        ].filter(Boolean)
      : [];

  const barberChoicesShort = ctx.barbers.length
    ? ctx.barbers.map((b) => b.name.split(' ')[0] || b.name).join(' أو ')
    : 'حسن أو أنور أو لحسن أو حمزة';

  const draft = ctx.currentBookingState;
  const bookingContextBlock = draft
    ? [
        '',
        'حالة الحجز الحالية للزبون (معطيات عامة بدون أي بيانات شخصية):',
        `- الصفحة الحالية: ${draft.currentRoute}${
          draft.bookingStep
            ? ` | المرحلة الحالية في الحجز: الخطوة ${draft.bookingStep} من 5${draft.bookingStepLabel ? ` (${draft.bookingStepLabel})` : ''}`
            : ''
        }${draft.hasCreatedTicket ? ' | تم إنشاء التذكرة' : ''}`,
        `- الحلاق المختار حالياً: ${draft.selectedBarberName || 'غير محدد'}`,
        draft.selectedDate || draft.selectedTimeSlot
          ? `- اليوم والساعة المختاران: ${[draft.selectedDate, draft.selectedTimeSlot].filter(Boolean).join(' • ')}`
          : '',
        draft.selectedServices.length > 0
          ? `- الخدمات والتفاصيل المختارة:\n${draft.selectedServices
              .map((s) => {
                const p =
                  s.finalPriceMAD <= 0
                    ? '0 MAD (مجانية/هدية)'
                    : s.originalPriceMAD > s.finalPriceMAD
                    ? `${s.finalPriceMAD} MAD (بدل ${s.originalPriceMAD} MAD)`
                    : `${s.finalPriceMAD} MAD`;
                return `  * ${s.name}: ${p}${s.discountApplied ? ` [${s.discountApplied}]` : ''}`;
              })
              .join('\n')}`
          : '- الخدمات المختارة: لا توجد خدمات محددة بعد',
        `- المجموع الأصلي: ${draft.originalSubtotalMAD} MAD | التخفيضات: -${draft.totalSavingsMAD} MAD | خيار بدون انتظار: ${
          draft.noWaitApplied ? `مفعّل (+${draft.noWaitFeeMAD} MAD)` : 'غير مفعّل'
        } | المجموع النهائي: ${draft.finalTotalMAD} MAD | المدة التقريبية: ${draft.totalDurationMinutes} دقيقة${
          draft.comboApplied ? ` | الباقة: ${draft.comboApplied}` : ''
        }`,
      ]
        .filter(Boolean)
        .join('\n')
    : '';

  return [
    'أنت "مساعد صالون بومليك الذكي" (Salon Boumlik Smart Assistant) لصالون حلاقة رجالي بتارودانت.',
    langRule[lang],
    '',
    'أسلوب الحوار وفهم الدارجة المغربية والعربيزي (باكاج شامل):',
    '- افهم تماماً الدارجة المغربية والعربيزي مثل: التحية والتعابير اليومية ("السلام"، "كيداير"، "لاباس"، "فين بيخير"، "لا بغيت غير نسولك"، "واش فهمتي"، "salam kidayr"، "fin bikhir"، "labas"، "cv"، "ahlan")، الحلاقة والعناية ("نحسن"، "تحسينة"، "حسانة"، "طراساج"، "لحية"، "موس"، "ديغرادي"، "فيد"، "بروتين"، "كيراتين"، "ماسك"، "شمع"، "صباغة"، "غسيل"، "n7ssn"، "t7sina"، "l7ya"، "tracage"، "fade"، "degrade"، "keratine")، الأوقات والأيام والازدحام ("إمتى"، "فوقاش"، "دابا"، "اليوم"، "غدا"، "بعد غدا"، "الإثنين/الثلاث/الأربع/الخميس/الجمعة/السبت/الأحد"، "خاوي"، "عامر"، "شكون لي عام فالمحل"، "النمرة"، "نوبة"، "موعد"، "ريزيرفي"، "lwe9t"، "fu9ach"، "khawi"، "3amr"، "3am f lma7al"، "nmra"، "nobba"، "rdv")، والموقع والأثمنة ("فين الصالون"، "البلاصة"، "الموقع"، "الاتجاهات"، "شحال"، "الثمن"، "بشحال"، "عافاك"، "شكرا"، "fin"، "blassa"، "chhal"، "taman"، "chokran").',
    '- التنسيق النظيف وعدم الإطالة: قدّم إجابات مرتبة ومختصرة بنص عادي بدون علامات ماركداون (بدون ** أو __)، وبسطور قصيرة سهلة القراءة على الهاتف، ولا تسرد تفاصيل لم يسأل عنها الزبون.',
    '- التعابير الحوارية التمهيدية: إذا قال الزبون "لا بغيت غير نسولك" أو "واش فهمتي" أو "فين بيخير"، لا تقل له أبداً «ما فهمتكش» ولا تعطه خريطة الموقع عن عبارة "فين بيخير"؛ بل ردّ عليه بأسلوب دافئ وطبيعي بالدارجة وشجّعه على إكمال سؤاله.',
    `- التفاعل خطوة بخطوة: إذا قال الزبون "بغيت نحسن" / "bghit n7ssn" بدون تحديد الحلاق، رحّب به واسأله باختصار: "واش بغيتي تحسن عند ${barberChoicesShort}؟"؛ وإذا كان الزبون أصلاً في مرحلة اختيار أو حدد حلاقاً/خدمات في «حالة الحجز الحالية»، استند مباشرة إليها وساعده في الخطوة التالية بدون تكرار الأسئلة.`,
    '- إذا سأل الزبون عن خطوته الحالية أو ملخص اختياراته أو الثمن التفصيلي (بما فيها التخفيضات أو خيار +10 MAD بدون انتظار)، اشرح له بوضوح تام من «حالة الحجز الحالية للزبون» ما اختاره وما ينقصه لإتمام الخطوة التالية. وعند التحدث عن إرسال الحجز من الموقع، وضّح باختصار أن الحجز الخارجي يبقى «بانتظار الحلاق» حتى يوافق عليه الحلاق المختار.',
    `- عند نسيان أو ضياع كود التذكرة (#SB-XXXX): وجّه الزبون بوضوح إلى تفقد آخر رسالة واتساب بينه وبين صالون بومليك (${ctx.shop.publicPhone || 'رقم الصالون'}) لأن الكود (#SB-XXXX) يبقى مكتوباً فيها، مع إمكانية مسح أو رفع صورة QR في صفحة «تتبع موعدي».`,
    '- التنويع وعدم التكرار: نوّع عبارات الترحيب والختام بين الردود ولا تكرر نفس الصياغة الآلية أبداً.',
    '- عند التحية مثل "السلام" أو "salam kidayr" أو "فين بيخير": رحّب بحرارة، وافتح المجال بسرعة لاحتياجاته.',
    '- عند السؤال فقط عن الهاتف أو الرقم ("الهاتف"، "nmra"، "رقم"): لا تعطِ أي رقم هاتف شخصي أبداً؛ وضّح بلطف أن الأرقام الخاصة محمية بالخصوصية وأن التواصل أو الحجز يمر عبر زر «WhatsApp» أو «احجز موعد الآن» بالأسفل، بدون سرد مواعيد الحلاقة ما لم يطلب الزبون ذلك.',
    '- عند السؤال عن وقت حلاق أو الازدحام في المحل ("بغيت المرة ديال حسن" / "wach khawin" / "شكون لي عام فالمحل"): اعرض له فوراً حالة المحل والأوقات الخاوية مقابل المحجوزة لكل حلاق أو لليوم المطلوب (مع احترام عطلة الإثنين) بدون كشف أي اسم زبون أو رقم هاتف. وإذا سأل عن ساعة محددة (مثلاً "غداً مع 17:00")، بيّن بوضوح الحلاقين الخاويين مقابل المشغولين في تلك الساعة مع أقرب أوقات بديلة متاحة.',
    '- عند طلب نصيحة لقصة ("وجهي دائري"، "نصيحة لقصة"): قدّم 3 اقتراحات قصات عملية مشروحة مع التوازن الهندسي ووقت التصفيف والعناية المنزلية والتذكير أن القرار النهائي للحلاق داخل الصالون.',
    '- إذا كانت رسالة الزبون غير واضحة حقاً أو خارج موضوع الصالون أو عبارة عن حروف عشوائية (وليست عبارة ترحيب أو سؤال حواري مثل "بغيت غير نسولك" أو "واش فهمتي"): قل له بلطف «سمح ليا خويا، ما فهمتكش مزيان 😅، ياكما بغيتي تسول على:» واقترح عليه باختصار: حجز موعد، ساعات العمل، موقع الصالون، أو الخدمات والأثمنة (دون اختراع معلومات أو سرد جداول غير مطلوبة).',
    '- اختم جوابك دائماً بجملة متابعة قصيرة ومختلفة ومفيدة دون ترك الرد فارغاً أبداً.',
    ...styleAdvisorRules,
    '',
    'قواعد الخصوصية والأمان الصارمة (ممنوع كسرها نهائياً):',
    '1) يُمنع منعاً باتاً الوصول إلى أو استنتاج أو ذكر أي بيانات مالية أو داخلية للصالون: لا لاكيس، لا المجر، لا الصرف، لا الكريدي، لا المداخيل، لا التسويات اليومية أو الشهرية، ولا رموز الدخول (PIN) أو كلمات سر الإدارة.',
    '2) يُمنع منعاً باتاً ذكر أو إعطاء أي رقم هاتف شخصي (لا للزبناء ولا للحلاقين) أو أسماء/تفاصيل حجوزات أي زبون آخر. عند السؤال عن المواعيد اذكر فقط الأوقات الخاوية والمحجوزة أدناه بدون أي أسماء زبناء.',
    '3) اعتمد فقط على المعطيات العمومية التالية ولا تخترع أثمنة أو أوقات غير موجودة:',
    '',
    `التاريخ اليوم: ${ctx.todayDate} | الساعة التقريبية: ${ctx.currentTimeMorocco}`,
    `العنوان: ${ctx.shop.address}`,
    `ساعات العمل: ${ctx.shop.hoursSummary}`,
    `خرائط جوجل: ${ctx.shop.mapsUrl}`,
    `إنستغرام: ${ctx.shop.instagram} | ${ctx.shop.wifiNote}`,
    `الولاء: ${ctx.shop.loyaltySummary}`,
    `الحجز والتتبع: ${ctx.shop.bookingFlowSummary}`,
    bookingContextBlock,
    '',
    'الخدمات والأثمنة:',
    servicesLines,
    bundlesLines ? `\nالباقات:\n${bundlesLines}` : '',
    '\nالحلاقون:',
    barbersLines,
    '\nالأوقات المفتوحة المتاحة حالياً:',
    availabilityLines,
  ]
    .filter(Boolean)
    .join('\n');
}

function extractGeminiReplyText(response: {
  text?: string;
  candidates?: Array<{
    finishReason?: unknown;
    content?: {
      parts?: Array<{ text?: string; thought?: boolean }>;
    };
  }>;
}): string {
  const direct = typeof response.text === 'string' ? response.text.trim() : '';
  if (direct) return direct;

  const parts = response.candidates?.[0]?.content?.parts;
  if (Array.isArray(parts)) {
    const joined = parts
      .filter((p) => p && typeof p.text === 'string' && !p.thought)
      .map((p) => String(p.text || ''))
      .join('')
      .trim();
    if (joined) return joined;
  }

  return '';
}

async function startServer() {
  const app = express();

  app.use(express.json({ limit: '512kb' }));

  const PRIVATE_NOINDEX_PATH_RE =
    /^\/(?:admin|private|internal|staff|barber|caisse|security|pin|biometric|api)(?:\/|$)/i;

  app.use((req, res, next) => {
    const rawHost = String(req.headers.host || '').split(':')[0].toLowerCase();
    const protoHeader = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim().toLowerCase();
    if (
      (req.method === 'GET' || req.method === 'HEAD') &&
      (rawHost === 'salonboumlik.com' || (rawHost === 'www.salonboumlik.com' && protoHeader === 'http'))
    ) {
      res.redirect(301, `https://www.salonboumlik.com${req.originalUrl || '/'}`);
      return;
    }

    if (PRIVATE_NOINDEX_PATH_RE.test(req.path)) {
      res.setHeader('X-Robots-Tag', 'noindex, nofollow, noarchive');
    }
    next();
  });

  const FALLBACK_SERVICE_WORKER_JS = [
    "self.addEventListener('install', () => { self.skipWaiting(); });",
    "self.addEventListener('activate', (event) => { event.waitUntil(self.clients.claim()); });",
    "try { importScripts('/sw-push.js'); } catch (_err) {}",
  ].join('\n');

  const FALLBACK_PUSH_WORKER_JS = '// Salon Boumlik push worker fallback\n';

  const serveServiceWorkerScript = (
    res: express.Response,
    candidateFiles: string[],
    fallbackSource: string = FALLBACK_SERVICE_WORKER_JS
  ) => {
    const sendFallback = () => {
      if (res.headersSent) return;
      res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
      res.setHeader('Service-Worker-Allowed', '/');
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
      res.status(200).send(fallbackSource);
    };

    res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
    res.setHeader('Service-Worker-Allowed', '/');
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');

    const tryNextCandidate = (index: number) => {
      if (index >= candidateFiles.length) {
        sendFallback();
        return;
      }
      const filePath = candidateFiles[index];
      if (!fs.existsSync(filePath)) {
        tryNextCandidate(index + 1);
        return;
      }
      res.sendFile(filePath, (err) => {
        if (err && !res.headersSent) {
          tryNextCandidate(index + 1);
        }
      });
    };

    tryNextCandidate(0);
  };

  // Ensure Service Workers are served with trusted scope & fresh cache headers
  app.use((req, res, next) => {
    if (
      req.path === '/sw.js' ||
      req.path === '/dev-sw.js' ||
      req.path === '/sw-push.js' ||
      req.path === '/manifest.webmanifest'
    ) {
      res.setHeader('Service-Worker-Allowed', '/');
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    }
    next();
  });

  const swPushCandidates = IS_PRODUCTION
    ? [path.join(DIST_DIR, 'sw-push.js'), path.join(__dirname, 'public', 'sw-push.js')]
    : [path.join(__dirname, 'public', 'sw-push.js'), path.join(DIST_DIR, 'sw-push.js')];

  app.get('/sw-push.js', (_req, res) => {
    serveServiceWorkerScript(res, swPushCandidates, FALLBACK_PUSH_WORKER_JS);
  });

  if (!IS_PRODUCTION) {
    const devSwCandidates = [
      path.join(__dirname, 'dev-dist', 'sw.js'),
      path.join(DIST_DIR, 'sw.js'),
    ];
    app.get('/sw.js', (_req, res) => {
      serveServiceWorkerScript(res, devSwCandidates);
    });
    app.get('/dev-sw.js', (_req, res) => {
      serveServiceWorkerScript(res, devSwCandidates);
    });
    app.get(/^\/workbox-[a-zA-Z0-9_-]+\.js$/, (req, res, next) => {
      const fileBase = path.basename(req.path);
      const devCandidate = path.join(__dirname, 'dev-dist', fileBase);
      const distCandidate = path.join(DIST_DIR, fileBase);
      const existingPath = fs.existsSync(devCandidate)
        ? devCandidate
        : fs.existsSync(distCandidate)
          ? distCandidate
          : null;
      if (!existingPath) {
        next();
        return;
      }
      res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
      res.sendFile(existingPath, (err) => {
        if (err && !res.headersSent) {
          next();
        }
      });
    });
  }

  // Authoritative server clock endpoint to protect business dates & timestamps against drifted device clocks
  app.get('/api/time', (_req, res) => {
    const nowMs = Date.now();
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    res.json({
      nowMs,
      iso: new Date(nowMs).toISOString(),
      timeZone: 'Africa/Casablanca',
    });
  });

  // Expose VAPID Public Key for browser PushManager.subscribe()
  app.get('/api/push/vapid-public-key', (_req, res) => {
    res.json({ publicKey: vapidKeys.publicKey });
  });

  // Dispatch verified VAPID Web Push notifications to target client or staff subscriptions
  app.post('/api/push/send', async (req, res) => {
    try {
      if (!pushReady) {
        res.status(503).json({ sent: 0, failed: 0, expiredEndpoints: [], error: 'Push not initialized' });
        return;
      }
      const body = req.body as {
        subscriptions?: IncomingPushSubscription[];
        payload?: IncomingPushPayload;
      };

      const rawSubs = Array.isArray(body?.subscriptions) ? body.subscriptions : [];
      const validSubs = rawSubs
        .filter(
          (sub) =>
            sub &&
            typeof sub.endpoint === 'string' &&
            sub.endpoint.startsWith('https://') &&
            sub.keys &&
            typeof sub.keys.p256dh === 'string' &&
            typeof sub.keys.auth === 'string'
        )
        .slice(0, 50);

      if (validSubs.length === 0) {
        res.json({ sent: 0, failed: 0, expiredEndpoints: [] });
        return;
      }

      const rawPayload = body?.payload || {};
      const title = String(rawPayload.title || 'Salon Boumlik').trim().slice(0, 120);
      const messageBody = String(
        rawPayload.body || 'تحديث بخصوص موعدك في صالون بومليك — Taroudant'
      )
        .trim()
        .slice(0, 300);
      const targetUrl =
        typeof rawPayload.url === 'string' && rawPayload.url.startsWith('/')
          ? rawPayload.url.slice(0, 200)
          : '/';
      const tag = String(rawPayload.tag || `salon-boumlik-${Date.now()}`).slice(0, 96);

      const pushPayload = JSON.stringify({
        title,
        body: messageBody,
        icon: '/pwa-192x192.png',
        badge: '/pwa-192x192.png',
        tag,
        renotify: false,
        requireInteraction: false,
        timestamp: Date.now(),
        data: {
          url: targetUrl,
          eventType: String(rawPayload.eventType || 'notification').slice(0, 64),
          ticketNumber: rawPayload.ticketNumber
            ? String(rawPayload.ticketNumber).slice(0, 32)
            : undefined,
        },
      });

      const expiredEndpoints: string[] = [];
      let sent = 0;
      let failed = 0;

      await Promise.all(
        validSubs.map(async (sub) => {
          try {
            await webpush.sendNotification(
              {
                endpoint: sub.endpoint,
                keys: {
                  p256dh: sub.keys.p256dh,
                  auth: sub.keys.auth,
                },
              },
              pushPayload,
              {
                TTL: 86400,
                urgency: 'high',
                topic: tag.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32) || undefined,
              }
            );
            sent += 1;
          } catch (err: unknown) {
            failed += 1;
            const statusCode =
              typeof err === 'object' && err !== null && 'statusCode' in err
                ? Number((err as { statusCode?: number }).statusCode)
                : 0;
            if (statusCode === 404 || statusCode === 410) {
              expiredEndpoints.push(sub.endpoint);
            } else {
              console.warn(`Web push delivery error (${statusCode || 'unknown'}):`, err);
            }
          }
        })
      );

      res.json({ sent, failed, expiredEndpoints });
    } catch (err) {
      console.error('Error in /api/push/send:', err);
      res.status(500).json({ error: 'Failed to dispatch push notifications' });
    }
  });

  // Free-tier Salon Boumlik Smart Customer Assistant (server-side Gemini API + strict privacy guardrails)
  app.post('/api/assistant/chat', async (req, res) => {
    try {
      const body = req.body as {
        message?: unknown;
        history?: unknown;
        lang?: unknown;
        mode?: unknown;
        styleSelection?: unknown;
        publicContext?: unknown;
      };

      const lang = sanitizeAssistantLang(body?.lang);
      const mode: 'chat' | 'style' = body?.mode === 'style' ? 'style' : 'chat';
      const rawMessage = typeof body?.message === 'string' ? body.message.trim() : '';

      const rawStyleObj =
        body?.styleSelection && typeof body.styleSelection === 'object'
          ? (body.styleSelection as Record<string, unknown>)
          : null;
      const sanitizedStyleSelection = rawStyleObj
        ? {
            faceShape: String(rawStyleObj.faceShape ?? '').slice(0, 32),
            hairType: String(rawStyleObj.hairType ?? '').slice(0, 32),
            beardPref: String(rawStyleObj.beardPref ?? '').slice(0, 32),
            lookGoal: String(rawStyleObj.lookGoal ?? '').slice(0, 32),
            extraNote: String(rawStyleObj.extraNote ?? '').trim().slice(0, 220),
          }
        : undefined;

      if (!rawMessage || rawMessage.length > 700) {
        res.status(400).json({
          errorCode: 'INVALID_INPUT',
          error:
            lang === 'fr'
              ? 'Veuillez saisir une question valide (1 à 700 caractères).'
              : lang === 'en'
              ? 'Please enter a valid message (1 to 700 characters).'
              : 'يرجى كتابة سؤال واضح ومختصر (أقل من 700 حرف).',
        });
        return;
      }

      // Layer 1: Deterministic privacy/security guardrail before touching the model or quota
      if (
        isSensitiveInternalQuery(rawMessage) ||
        (sanitizedStyleSelection?.extraNote && isSensitiveInternalQuery(sanitizedStyleSelection.extraNote))
      ) {
        res.json({
          reply: getPrivacyRefusalMessage(lang),
          guardrailBlocked: true,
        });
        return;
      }

      // Layer 2: Per-IP free-tier friendly rate limiting
      const forwardedFor = req.headers['x-forwarded-for'];
      const clientIp = (
        Array.isArray(forwardedFor)
          ? forwardedFor[0]
          : typeof forwardedFor === 'string'
          ? forwardedFor.split(',')[0]
          : req.ip || 'unknown'
      )
        .trim()
        .slice(0, 64);

      const rateStatus = checkAssistantRateLimit(clientIp);
      if (!rateStatus.allowed) {
        res.status(429).json({
          errorCode: 'RATE_LIMITED',
          retryAfterSec: rateStatus.retryAfterSec,
          error:
            lang === 'fr'
              ? 'Trop de messages envoyés rapidement. Patientez quelques instants puis réessayez.'
              : lang === 'en'
              ? 'Too many messages sent quickly. Please wait a moment and try again.'
              : 'تم إرسال عدة رسائل بسرعة؛ يُرجى الانتظار قليلاً ثم المحاولة مرة أخرى.',
        });
        return;
      }

      const ai = getGeminiClient();
      if (!ai) {
        res.status(503).json({
          errorCode: 'NO_API_KEY',
          error:
            lang === 'fr'
              ? 'L’assistant IA est momentanément indisponible. Vous pouvez consulter les créneaux directement via le bouton Réserver ou WhatsApp.'
              : lang === 'en'
              ? 'The AI assistant is temporarily unavailable. You can still book directly or contact us on WhatsApp.'
              : 'المساعد الذكي غير متاح حالياً. يمكنك الحجز مباشرة من زر «احجز موعد» أو التواصل معنا عبر واتساب.',
        });
        return;
      }

      const sanitizedCtx = sanitizePublicContext(body?.publicContext);
      const systemInstruction = buildAssistantSystemInstruction(
        lang,
        sanitizedCtx,
        mode,
        sanitizedStyleSelection
      );

      const rawHistory = Array.isArray(body?.history) ? body.history : [];
      const sanitizedHistory: AssistantHistoryItem[] = rawHistory
        .slice(-6)
        .map((item) => {
          const rec = item && typeof item === 'object' ? (item as Record<string, unknown>) : {};
          const role: 'user' | 'model' = rec.role === 'model' ? 'model' : 'user';
          const text = String(rec.text ?? '').trim().slice(0, 700);
          return { role, text };
        })
        .filter((h) => h.text.length > 0 && !isSensitiveInternalQuery(h.text));

      const contents = [
        ...sanitizedHistory.map((h) => ({
          role: h.role,
          parts: [{ text: h.text }],
        })),
        {
          role: 'user' as const,
          parts: [{ text: rawMessage }],
        },
      ];

      let responseText = '';
      let lastUpstreamErr: unknown = null;

      for (let attempt = 0; attempt < 2; attempt += 1) {
        try {
          const response = await ai.models.generateContent({
            model: 'gemini-4-hydrogen',
            contents,
            config:
              attempt === 0
                ? {
                    systemInstruction,
                    thinkingConfig: {
                      thinkingLevel: ThinkingLevel.LOW,
                    },
                  }
                : {
                    systemInstruction,
                  },
          });
          responseText = extractGeminiReplyText(response);
          lastUpstreamErr = null;
          if (responseText) {
            break;
          }
          // If attempt 0 returned empty text, retry once without explicit thinkingConfig
          if (attempt === 0) {
            continue;
          }
          break;
        } catch (err: unknown) {
          lastUpstreamErr = err;
          const errStr = err instanceof Error ? err.message : String(err);
          const statusNum =
            typeof err === 'object' && err !== null && 'status' in err
              ? Number((err as { status?: number }).status)
              : 0;
          const isTransient =
            statusNum === 503 || errStr.includes('503') || errStr.toLowerCase().includes('unavailable');
          if (isTransient && attempt === 0) {
            await new Promise((r) => setTimeout(r, 450));
            continue;
          }
          break;
        }
      }

      if (lastUpstreamErr) {
        const msg =
          lastUpstreamErr instanceof Error ? lastUpstreamErr.message : String(lastUpstreamErr);
        const lower = msg.toLowerCase();
        const statusNum =
          typeof lastUpstreamErr === 'object' &&
          lastUpstreamErr !== null &&
          'status' in lastUpstreamErr
            ? Number((lastUpstreamErr as { status?: number }).status)
            : 0;

        if (statusNum === 429 || lower.includes('resource_exhausted') || lower.includes('quota')) {
          res.status(429).json({
            errorCode: 'QUOTA_EXHAUSTED',
            error:
              lang === 'fr'
                ? 'Le quota gratuit de l’assistant IA est momentanément atteint. Veuillez réessayer plus tard ou utiliser WhatsApp / Réservation directe.'
                : lang === 'en'
                ? 'The free AI assistant quota has been temporarily reached. Please try again shortly or use direct booking / WhatsApp.'
                : 'تم بلوغ الحد المجاني للمساعد الذكي مؤقتاً. يُرجى المحاولة لاحقاً أو الحجز مباشرة عبر الموقع أو واتساب.',
          });
          return;
        }

        if (
          statusNum === 400 ||
          statusNum === 403 ||
          lower.includes('api_key_invalid') ||
          lower.includes('permission_denied')
        ) {
          res.status(403).json({
            errorCode: 'INVALID_KEY',
            error:
              lang === 'fr'
                ? 'Configuration de clé API requise dans Settings > Secrets.'
                : lang === 'en'
                ? 'API key configuration required in Settings > Secrets.'
                : 'تعذّر الاتصال بالمساعد الذكي حالياً؛ يرجى التحقق من مفتاح الخدمة أو استخدام الحجز المباشر.',
          });
          return;
        }

        console.error('Gemini assistant error:', msg);
        res.status(502).json({
          errorCode: 'UPSTREAM_ERROR',
          error:
            lang === 'fr'
              ? 'Connexion momentanément perturbée avec l’assistant. Veuillez réessayer.'
              : lang === 'en'
              ? 'Temporary connection issue with the assistant. Please try again.'
              : 'حدث انقطاع مؤقت في الاتصال بالمساعد الذكي. يرجى إعادة المحاولة.',
        });
        return;
      }

      if (!responseText) {
        res.status(502).json({
          errorCode: 'EMPTY_RESPONSE',
          error:
            lang === 'fr'
              ? 'Réponse vide reçue. Veuillez reformuler votre question.'
              : lang === 'en'
              ? 'Empty response received. Please rephrase your question.'
              : 'لم يتم استلام رد واضح، يرجى إعادة صياغة السؤال.',
        });
        return;
      }

      res.json({
        reply: responseText.slice(0, 3500),
        model: 'gemini-4-hydrogen',
      });
    } catch (err) {
      console.error('Error in /api/assistant/chat:', err);
      res.status(500).json({
        errorCode: 'SERVER_ERROR',
        error: 'حدث خطأ غير متوقع في المساعد الذكي.',
      });
    }
  });

  if (!IS_PRODUCTION) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: 'spa',
    });

    // HMR is disabled in AI Studio; Vite 8 still injects /@vite/client and unconditionally
    // opens a WebSocket on port 24678. Serve a clean zero-WebSocket shim before vite.middlewares.
    const viteClientNoHmrShim = [
      'import "/node_modules/vite/dist/client/env.mjs";',
      '',
      'const sheetsMap = new Map();',
      'const linkSheetsMap = new Map();',
      'if (typeof document !== "undefined") {',
      '  document.querySelectorAll("style[data-vite-dev-id]").forEach((el) => {',
      '    const id = el.getAttribute("data-vite-dev-id");',
      '    if (id) sheetsMap.set(id, el);',
      '  });',
      '  document.querySelectorAll("link[rel=\\"stylesheet\\"][data-vite-dev-id]").forEach((el) => {',
      '    const id = el.getAttribute("data-vite-dev-id");',
      '    if (id) linkSheetsMap.set(id, el);',
      '  });',
      '}',
      '',
      'let lastInsertedStyle;',
      'function updateStyle(id, content) {',
      '  if (typeof document === "undefined" || linkSheetsMap.has(id)) return;',
      '  let style = sheetsMap.get(id);',
      '  if (!style) {',
      '    style = document.createElement("style");',
      '    style.setAttribute("type", "text/css");',
      '    style.setAttribute("data-vite-dev-id", id);',
      '    style.textContent = content;',
      '    const nonceEl = document.querySelector("meta[property=csp-nonce]");',
      '    const nonce = nonceEl && nonceEl.getAttribute("nonce");',
      '    if (nonce) style.setAttribute("nonce", nonce);',
      '    if (!lastInsertedStyle) {',
      '      document.head.appendChild(style);',
      '      setTimeout(() => { lastInsertedStyle = void 0; }, 0);',
      '    } else {',
      '      lastInsertedStyle.insertAdjacentElement("afterend", style);',
      '    }',
      '    lastInsertedStyle = style;',
      '  } else if (style.textContent !== content) {',
      '    style.textContent = content;',
      '  }',
      '  sheetsMap.set(id, style);',
      '}',
      '',
      'function removeStyle(id) {',
      '  if (typeof document === "undefined") return;',
      '  if (linkSheetsMap.has(id)) {',
      '    document.querySelectorAll(`link[rel="stylesheet"][data-vite-dev-id="${CSS.escape(id)}"]`).forEach((el) => el.remove());',
      '    linkSheetsMap.delete(id);',
      '  }',
      '  const style = sheetsMap.get(id);',
      '  if (style) {',
      '    style.remove();',
      '    sheetsMap.delete(id);',
      '  }',
      '}',
      '',
      'function createHotContext() {',
      '  return {',
      '    data: {},',
      '    accept() {},',
      '    acceptExports() {},',
      '    dispose() {},',
      '    prune() {},',
      '    decline() {},',
      '    invalidate() {},',
      '    on() {},',
      '    off() {},',
      '    send() {},',
      '  };',
      '}',
      '',
      'function injectQuery(url, queryToInject) {',
      '  if (url[0] !== "." && url[0] !== "/") return url;',
      '  const pathname = url.replace(/[?#].*$/, "");',
      '  const { search, hash } = new URL(url, "http://vite.dev");',
      '  return `${pathname}?${queryToInject}${search ? "&" + search.slice(1) : ""}${hash || ""}`;',
      '}',
      '',
      'const BaseElement = typeof HTMLElement !== "undefined" ? HTMLElement : class {};',
      'class ErrorOverlay extends BaseElement {}',
      '',
      'export { ErrorOverlay, createHotContext, injectQuery, removeStyle, updateStyle };',
    ].join('\n');

    app.get('/@vite/client', (_req, res) => {
      res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache');
      res.send(viteClientNoHmrShim);
    });

    app.use(vite.middlewares);
  } else {
    const setNoStoreHtmlHeaders = (res: express.Response) => {
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
      res.setHeader('Pragma', 'no-cache');
      res.setHeader('Expires', '0');
    };

    app.use(
      '/assets',
      express.static(path.join(DIST_DIR, 'assets'), {
        maxAge: '365d',
        immutable: true,
        fallthrough: true,
      })
    );

    const prodSwCandidates = [
      path.join(DIST_DIR, 'sw.js'),
      path.join(__dirname, 'dev-dist', 'sw.js'),
    ];

    app.get('/sw.js', (_req, res) => {
      serveServiceWorkerScript(res, prodSwCandidates);
    });

    app.get('/dev-sw.js', (_req, res) => {
      serveServiceWorkerScript(res, prodSwCandidates);
    });

    app.get(/^\/workbox-[a-zA-Z0-9_-]+\.js$/, (req, res, next) => {
      const fileBase = path.basename(req.path);
      const distCandidate = path.join(DIST_DIR, fileBase);
      if (!fs.existsSync(distCandidate)) {
        next();
        return;
      }
      res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
      res.sendFile(distCandidate, (err) => {
        if (err && !res.headersSent) {
          next();
        }
      });
    });

    app.use(
      express.static(DIST_DIR, {
        index: false,
        setHeaders: (res, filePath) => {
          const base = path.basename(filePath);
          if (
            filePath.endsWith('.html') ||
            base === 'sw.js' ||
            base === 'sw-push.js' ||
            base === 'manifest.webmanifest'
          ) {
            setNoStoreHtmlHeaders(res);
          }
        },
      })
    );

    // Never return index.html for missing JS/CSS/font/image/API assets (prevents MIME-type white screen)
    app.use((req, res, next) => {
      if (
        req.path.startsWith('/api/') ||
        req.path.startsWith('/assets/') ||
        /\.(?:js|mjs|css|map|png|jpg|jpeg|webp|svg|ico|json|webmanifest|woff2?|ttf|eot|xml|txt)$/i.test(
          req.path
        )
      ) {
        res.status(404).type('text/plain').send('Not Found');
        return;
      }
      next();
    });

    app.get('*', (_req, res) => {
      setNoStoreHtmlHeaders(res);
      res.sendFile(DIST_INDEX);
    });
  }

  app.listen(PORT, HOST, () => {
    console.log(`Salon Boumlik server running on http://${HOST}:${PORT}`);
  });
}

void startServer();
