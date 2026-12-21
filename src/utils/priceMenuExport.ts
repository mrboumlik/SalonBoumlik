import { HairColorConfig, ServiceBundleRule, ShopPricingConfig } from '../types';
import { OFFICIAL_SALON_BOUMLIK_BRAND_ASSETS, SALON_INFO } from '../data/barbershopData';
import {
  COLOR_LABELS,
  ServiceDefinition,
} from './pricingEngine';
import {
  getEffectiveBundlesForBarber,
  getVisibleBaseServices,
  resolveEffectiveServicePrices,
} from './shopPricingStore';
import { CANONICAL_ORIGIN } from './routes';
import { SALON_WIFI_CONFIG, buildSalonWifiUri } from './wifiConnect';
import { CIH_BANK_DETAILS, CIH_QR_IMAGE_SRC } from './cihReceipt';
import { QrPurposeKind, drawBrandedQrOnCanvas } from './liveQrGenerator';
import { getSocialMonogram, resolveSocialIconKind, type SocialPlatformKey } from './socialIcons';

export type PriceMenuTheme = 'dark' | 'light';
export type PriceMenuLanguage = 'ar' | 'fr' | 'bilingual';
export type PriceMenuPageFormat = 'a4' | 'a5';

export interface PriceMenuItem {
  id: string;
  nameAr: string;
  nameFr: string;
  priceMAD: number;
  durationMinutes: number;
  popular?: boolean;
  /** Optional dynamic sub-tier breakdown (used for live Hair Color prices) */
  subTiers?: Array<{
    tone: HairColorConfig['tone'];
    labelAr: string;
    labelFr: string;
    priceMAD: number;
  }>;
}

export interface PriceMenuCategoryGroup {
  key: ServiceDefinition['category'];
  titleAr: string;
  titleFr: string;
  items: PriceMenuItem[];
}

export interface PriceMenuBundleItem {
  id: string;
  labelAr: string;
  labelFr: string;
  bundlePriceMAD: number;
  regularPriceMAD: number;
}

export interface PriceMenuSocialItem {
  id: string;
  platform: string;
  label: string;
  handle: string;
  url: string;
  iconUrl?: string;
}

export interface PriceMenuSocialInfo {
  instagramHandle: string;
  facebookHandle: string;
  whatsappDisplay: string;
  /** Optional configurable TikTok handle — empty unless explicitly set via env/modal (never invented) */
  tiktokHandle: string;
  items?: PriceMenuSocialItem[];
}

export interface PriceMenuWifiInfo {
  ssid: string;
  password: string;
  security: string;
  qrUri: string;
}

export interface PriceMenuCihInfo {
  bankId?: string;
  bankName?: string;
  bankShortLabel?: string;
  qrImageSrc: string;
  accountHolder: string;
  accountNumber: string;
}

export interface PriceMenuBuildOptions {
  tiktokHandle?: string;
  instagramHandle?: string;
  facebookHandle?: string;
  socialLinks?: PriceMenuSocialItem[];
  wifiSsid?: string;
  wifiPassword?: string;
  wifiSecurity?: 'WPA' | 'WEP' | 'nopass';
  phoneDisplay?: string;
  bankId?: string;
  bankName?: string;
  bankShortLabel?: string;
  cihQrImageSrc?: string;
  cihAccountHolder?: string;
  cihAccountNumber?: string;
}

export interface ResolvedPriceMenuData {
  categories: PriceMenuCategoryGroup[];
  bundles: PriceMenuBundleItem[];
  bookingUrl: string;
  displayUrl: string;
  phoneDisplay: string;
  addressAr: string;
  addressFr: string;
  hoursAr: string;
  hoursFr: string;
  social: PriceMenuSocialInfo;
  wifi: PriceMenuWifiInfo | null;
  cih: PriceMenuCihInfo;
  generatedDateIso: string;
}

const CATEGORY_ORDER: Array<{
  key: ServiceDefinition['category'];
  titleAr: string;
  titleFr: string;
}> = [
  { key: 'haircut', titleAr: 'قص وتصفيف الشعر', titleFr: 'Coupe & Coiffage' },
  { key: 'beard', titleAr: 'اللحية والتحديد', titleFr: 'Barbe & Traçage' },
  { key: 'wash', titleAr: 'الغسيل والعناية بالفروة', titleFr: 'Lavage & Soin Capillaire' },
  { key: 'facial', titleAr: 'العناية بالوجه والشمع', titleFr: 'Soins Visage & Cire' },
  { key: 'relaxing', titleAr: 'الترطيبة وتنعيم الشعر', titleFr: 'Défrisage & Soins' },
  { key: 'protein', titleAr: 'البروتين والكيراتين', titleFr: 'Protéine & Kératine' },
  { key: 'color', titleAr: 'الصباغة والألوان', titleFr: 'Coloration & Teintures' },
];

export const PRICE_MENU_PHONE_LTR = '+212 6 35 39 25 03';

/**
 * Optional TikTok handle sourced from env (VITE_SALON_TIKTOK_HANDLE).
 * Intentionally defaults to empty string so no unverified handle is ever invented.
 */
export const PRICE_MENU_DEFAULT_TIKTOK_HANDLE: string =
  (typeof import.meta !== 'undefined' &&
    (import.meta as unknown as { env?: Record<string, string | undefined> }).env
      ?.VITE_SALON_TIKTOK_HANDLE?.trim()) ||
  '';

export function resolveGeneralSalonBookingUrl(): string {
  return CANONICAL_ORIGIN;
}

function getTodayIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Resolves live working hours summary directly from SALON_INFO.hours.
 */
export function getFormattedSalonHoursSummary(): { ar: string; fr: string } {
  const regular = SALON_INFO.hours.find((h) => h.dayFr === 'Mardi')?.hours || '11:00 - 13:00 | 16:00 - 22:00';
  const friday = SALON_INFO.hours.find((h) => h.dayFr === 'Vendredi')?.hours || '15:00 - 22:00';
  return {
    ar: `الثلاثاء–الأحد: ${regular}  •  الجمعة: ${friday}  •  الإثنين: عطلة`,
    fr: `Mar–Dim : ${regular}  •  Ven : ${friday}  •  Lun : Fermé`,
  };
}

/**
 * Pulls all active/visible services, durations, dynamic color tiers, and active packs
 * directly from live Firestore-backed ShopPricingConfig without hardcoding price overrides.
 */
export function buildPriceMenuData(
  shopConfig: ShopPricingConfig,
  options?: PriceMenuBuildOptions
): ResolvedPriceMenuData {
  const todayIso = getTodayIsoDate();
  const visibleServices = getVisibleBaseServices(shopConfig);
  const resolved = resolveEffectiveServicePrices({
    dateStr: todayIso,
    shopConfig,
  });

  const grouped = new Map<ServiceDefinition['category'], PriceMenuItem[]>();

  for (const srv of visibleServices) {
    const priceMAD = resolved.officialShopPriceMap[srv.id] ?? resolved.priceMap[srv.id] ?? srv.basePrice;
    const durationMinutes = resolved.durationMap[srv.id] ?? srv.durationMinutes;

    const item: PriceMenuItem = {
      id: srv.id,
      nameAr: srv.name.ar,
      nameFr: srv.name.fr,
      priceMAD,
      durationMinutes,
      popular: srv.popular,
    };

    if (srv.id === 'hair-color') {
      item.subTiers = (['grey_white', 'blue_red', 'brown_blonde'] as const).map((tone) => ({
        tone,
        labelAr: COLOR_LABELS[tone].ar,
        labelFr: COLOR_LABELS[tone].fr,
        priceMAD: resolved.colorTierPrices[tone],
      }));
    }

    const bucket = grouped.get(srv.category) || [];
    bucket.push(item);
    grouped.set(srv.category, bucket);
  }

  const categories: PriceMenuCategoryGroup[] = CATEGORY_ORDER
    .map((meta) => ({
      ...meta,
      items: grouped.get(meta.key) || [],
    }))
    .filter((g) => g.items.length > 0);

  const rawBundles: ServiceBundleRule[] = getEffectiveBundlesForBarber(shopConfig).filter(
    (b) => b.active !== false
  );
  const priceById = resolved.officialShopPriceMap;
  const visibleIdSet = new Set(visibleServices.map((s) => s.id));

  const bundles: PriceMenuBundleItem[] = rawBundles
    .filter((b) => Array.isArray(b.serviceIds) && b.serviceIds.every((id) => visibleIdSet.has(id)))
    .map((b) => {
      const regularPriceMAD = b.serviceIds.reduce(
        (sum, id) => sum + (priceById[id] ?? 0),
        0
      );
      return {
        id: b.id,
        labelAr: b.labelAr,
        labelFr: b.labelFr || b.labelEn || b.labelAr,
        bundlePriceMAD: Math.round(b.bundlePriceMAD),
        regularPriceMAD: Math.round(regularPriceMAD),
      };
    });

  const hours = getFormattedSalonHoursSummary();
  const tiktokClean = (options?.tiktokHandle ?? PRICE_MENU_DEFAULT_TIKTOK_HANDLE).trim();
  const instagramClean = (
    options?.instagramHandle ?? (SALON_INFO.social.instagramHandle || '')
  ).trim();
  const facebookClean = (
    options?.facebookHandle ?? (SALON_INFO.social.facebookHandle || '')
  ).trim();
  const wifiSsid = (options?.wifiSsid ?? (SALON_WIFI_CONFIG.ssid || '')).trim();
  const wifiSecurity: 'WPA' | 'WEP' | 'nopass' =
    options?.wifiSecurity === 'WEP' || options?.wifiSecurity === 'nopass'
      ? options.wifiSecurity
      : 'WPA';
  const wifiPassword =
    wifiSecurity === 'nopass'
      ? ''
      : (options?.wifiPassword ?? (SALON_WIFI_CONFIG.password || '')).trim();
  const wifiSecurityLabel =
    wifiSecurity === 'nopass' ? 'Open' : wifiSecurity === 'WEP' ? 'WEP' : 'WPA/WPA2';
  const wifi: PriceMenuWifiInfo | null = wifiSsid
    ? {
        ssid: wifiSsid,
        password: wifiPassword,
        security: wifiSecurityLabel,
        qrUri: buildSalonWifiUri(wifiSsid, wifiPassword, wifiSecurity),
      }
    : null;
  const resolvedPhone = (options?.phoneDisplay || '').trim() || PRICE_MENU_PHONE_LTR;

  return {
    categories,
    bundles,
    bookingUrl: resolveGeneralSalonBookingUrl(),
    displayUrl: 'www.salonboumlik.com',
    phoneDisplay: resolvedPhone,
    addressAr: SALON_INFO.shortAddress.ar,
    addressFr: SALON_INFO.shortAddress.fr,
    hoursAr: hours.ar,
    hoursFr: hours.fr,
    social: {
      instagramHandle: instagramClean,
      facebookHandle: facebookClean,
      whatsappDisplay: resolvedPhone,
      tiktokHandle: tiktokClean,
      items: Array.isArray(options?.socialLinks) && options.socialLinks.length > 0
        ? options.socialLinks.filter((s) => Boolean((s.handle || s.url || s.label || '').trim()))
        : undefined,
    },
    wifi,
    cih: (() => {
      const resolvedBankId = (options?.bankId || 'cih_bank').trim() || 'cih_bank';
      const isDefaultCih = resolvedBankId === 'cih_bank';
      const resolvedBankName = (options?.bankName || '').trim() || (isDefaultCih ? 'CIH Bank' : resolvedBankId);
      const resolvedBankShort = (options?.bankShortLabel || '').trim() || (isDefaultCih ? 'CIH' : resolvedBankName.slice(0, 6));
      const rawQr = (options?.cihQrImageSrc || '').trim();
      return {
        bankId: resolvedBankId,
        bankName: resolvedBankName,
        bankShortLabel: resolvedBankShort,
        qrImageSrc: rawQr || (isDefaultCih ? CIH_QR_IMAGE_SRC : ''),
        accountHolder: (options?.cihAccountHolder || '').trim() || CIH_BANK_DETAILS.accountHolder,
        accountNumber: (options?.cihAccountNumber || '').trim() || (isDefaultCih ? CIH_BANK_DETAILS.accountNumber : ''),
      };
    })(),
    generatedDateIso: todayIso,
  };
}

/**
 * Returns admin-facing warnings when configurable Wi-Fi or social handle values
 * are empty or look like unreplaced placeholders.
 */
export function getPriceMenuConfigWarnings(data: ResolvedPriceMenuData): string[] {
  const warnings: string[] = [];
  const isPlaceholder = (val: string) =>
    /your_|example|placeholder|changeme|xxxx/i.test(val);

  const hasSocialItemsList = Array.isArray(data.social.items);
  const tiktokItem = data.social.items?.find((s) => s.platform === 'tiktok');
  if (hasSocialItemsList) {
    if (tiktokItem && !tiktokItem.handle.trim() && !data.social.tiktokHandle) {
      warnings.push('حساب TikTok مفعّل لكنه غير مكتمل — يرجى إدخال المعرّف.');
    } else if (
      (tiktokItem && isPlaceholder(tiktokItem.handle)) ||
      (data.social.tiktokHandle && isPlaceholder(data.social.tiktokHandle))
    ) {
      warnings.push('حساب TikTok يحتوي على قيمة مؤقتة — يرجى تحديثه.');
    }
  } else if (data.social.tiktokHandle && isPlaceholder(data.social.tiktokHandle)) {
    warnings.push('حساب TikTok يحتوي على قيمة مؤقتة — يرجى تحديثه.');
  }

  if (!data.social.instagramHandle || isPlaceholder(data.social.instagramHandle)) {
    warnings.push('حساب Instagram فارغ أو غير مؤكد.');
  }
  if (!data.social.facebookHandle || isPlaceholder(data.social.facebookHandle)) {
    warnings.push('حساب Facebook فارغ أو غير مؤكد.');
  }

  if (!data.wifi || !data.wifi.ssid) {
    warnings.push('اسم شبكة Wi-Fi (SSID) فارغ — سيتم إخفاء رمز Wi-Fi QR.');
  } else {
    if (isPlaceholder(data.wifi.ssid)) {
      warnings.push('اسم شبكة Wi-Fi (SSID) يحتوي على قيمة مؤقتة.');
    }
    if (!data.wifi.password) {
      warnings.push('كلمة مرور Wi-Fi فارغة (الرمز سيظهر كشبكة بدون كلمة مرور).');
    } else if (isPlaceholder(data.wifi.password)) {
      warnings.push('كلمة مرور Wi-Fi تحتوي على قيمة مؤقتة — يرجى تحديثها.');
    }
  }

  return warnings;
}

/**
 * Shared 2-column category balancer used by both the 300 DPI canvas export and live preview.
 */
export function splitPriceMenuColumns(
  categories: PriceMenuCategoryGroup[],
  menuLang: PriceMenuLanguage
): { leftCats: PriceMenuCategoryGroup[]; rightCats: PriceMenuCategoryGroup[] } {
  const isRtl = menuLang === 'ar' || menuLang === 'bilingual';
  const estimateCategoryHeight = (cat: PriceMenuCategoryGroup): number => {
    let h = 42;
    for (const item of cat.items) {
      h += menuLang === 'bilingual' ? 52 : 41;
      if (item.subTiers && item.subTiers.length > 0) {
        h += item.subTiers.length * 24 + 8;
      }
    }
    if (cat.key === 'protein') {
      h += 88; // Payment & Comfort card placed directly underneath Protein & Keratin
    }
    return h + 18;
  };

  const leftCats: PriceMenuCategoryGroup[] = [];
  const rightCats: PriceMenuCategoryGroup[] = [];
  let leftEst = 0;
  let rightEst = 0;

  for (const cat of categories) {
    const ch = estimateCategoryHeight(cat);
    if (isRtl) {
      if (rightEst <= leftEst) {
        rightCats.push(cat);
        rightEst += ch;
      } else {
        leftCats.push(cat);
        leftEst += ch;
      }
    } else {
      if (leftEst <= rightEst) {
        leftCats.push(cat);
        leftEst += ch;
      } else {
        rightCats.push(cat);
        rightEst += ch;
      }
    }
  }

  return { leftCats, rightCats };
}

function loadCanvasImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    if (!src) {
      resolve(null);
      return;
    }
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function drawRoundedBox(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function drawDiamond(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number
) {
  ctx.beginPath();
  ctx.moveTo(cx, cy - size);
  ctx.lineTo(cx + size, cy);
  ctx.lineTo(cx, cy + size);
  ctx.lineTo(cx - size, cy);
  ctx.closePath();
}

function truncateTextToWidth(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let clipped = text;
  while (clipped.length > 1 && ctx.measureText(`${clipped}…`).width > maxWidth) {
    clipped = clipped.slice(0, -1);
  }
  return `${clipped}…`;
}

/**
 * Pure TypeScript zero-dependency single-page PDF 1.4 generator.
 * Mathematically guarantees strictly /Count 1 at exact A4 (210x297mm) or A5 (148x210mm) dimensions.
 */
function buildSinglePageMenuPdfBlob(
  jpegDataUrl: string,
  pixelWidth: number,
  pixelHeight: number,
  format: PriceMenuPageFormat
): Blob {
  const base64 = jpegDataUrl.split(',')[1] || '';
  const binaryStr = atob(base64);
  const jpegBytes = new Uint8Array(binaryStr.length);
  for (let i = 0; i < binaryStr.length; i += 1) {
    jpegBytes[i] = binaryStr.charCodeAt(i);
  }

  // Exact PDF points (1 in = 25.4 mm = 72 pt)
  const pageW = format === 'a5' ? 419.53 : 595.28;
  const pageH = format === 'a5' ? 595.28 : 841.89;
  const contentStream = `q\n${pageW.toFixed(2)} 0 0 ${pageH.toFixed(2)} 0 0 cm\n/Im0 Do\nQ\n`;

  const encoder = new TextEncoder();
  const chunks: Uint8Array[] = [];
  const offsets: number[] = [0];
  let currentOffset = 0;

  const pushStr = (s: string) => {
    const b = encoder.encode(s);
    chunks.push(b);
    currentOffset += b.length;
  };
  const pushBytes = (b: Uint8Array) => {
    chunks.push(b);
    currentOffset += b.length;
  };

  pushStr('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');

  offsets.push(currentOffset);
  pushStr('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');

  offsets.push(currentOffset);
  pushStr('2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n');

  offsets.push(currentOffset);
  pushStr(
    `3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageW.toFixed(2)} ${pageH.toFixed(2)}] ` +
      `/Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>\nendobj\n`
  );

  offsets.push(currentOffset);
  pushStr(
    `4 0 obj\n<< /Type /XObject /Subtype /Image /Width ${pixelWidth} /Height ${pixelHeight} ` +
      `/ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpegBytes.length} >>\nstream\n`
  );
  pushBytes(jpegBytes);
  pushStr('\nendstream\nendobj\n');

  offsets.push(currentOffset);
  const contentBytes = encoder.encode(contentStream);
  pushStr(`5 0 obj\n<< /Length ${contentBytes.length} >>\nstream\n`);
  pushBytes(contentBytes);
  pushStr('endstream\nendobj\n');

  const xrefOffset = currentOffset;
  pushStr(`xref\n0 ${offsets.length}\n`);
  pushStr('0000000000 65535 f \n');
  for (let i = 1; i < offsets.length; i += 1) {
    pushStr(`${String(offsets[i]).padStart(10, '0')} 00000 n \n`);
  }

  pushStr(
    `trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`
  );

  return new Blob(chunks as BlobPart[], { type: 'application/pdf' });
}

export function getPriceMenuFilenameBase(
  menuLang: PriceMenuLanguage,
  theme: PriceMenuTheme,
  format: PriceMenuPageFormat
): string {
  const themeTag = theme === 'light' ? 'Light' : 'Dark';
  const langTag = menuLang === 'ar' ? 'AR' : menuLang === 'fr' ? 'FR' : 'Bilingual';
  return `Salon_Boumlik_Price_Menu_${langTag}_${format.toUpperCase()}_${themeTag}`;
}

/**
 * Renders the complete printable Price & Service Menu onto an offscreen HTMLCanvasElement
 * at true ~300 DPI:
 * - A4: 2480 x 3508 px (210mm x 297mm)
 * - A5: 1748 x 2480 px (148mm x 210mm)
 * Vector-sharp QR modules are drawn directly from QRCode.create().
 */
export async function renderPriceMenuCanvas(params: {
  data: ResolvedPriceMenuData;
  theme: PriceMenuTheme;
  menuLang: PriceMenuLanguage;
  format: PriceMenuPageFormat;
}): Promise<HTMLCanvasElement> {
  const { data, theme, menuLang, format } = params;
  const isLight = theme === 'light';
  const isRtl = menuLang === 'ar' || menuLang === 'bilingual';

  // Logical design space 1240 x 1754 (exact ISO 216 A-series 1:√2 ratio)
  const W = 1240;
  const H = 1754;
  const scale = format === 'a4' ? 2.0 : 1.41; // A4=2480x3508 (~300 DPI), A5=1748x2480 (~300 DPI)

  const canvas = document.createElement('canvas');
  canvas.width = Math.round(W * scale);
  canvas.height = Math.round(H * scale);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D unavailable');

  ctx.scale(scale, scale);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  const setDir = (dir: 'ltr' | 'rtl') => {
    try {
      (ctx as unknown as { direction?: string }).direction = dir;
    } catch {
      // safe fallback for older engines
    }
  };

  // Theme Palette (matches Barber QR Cards 1:1)
  const palette = isLight
    ? {
        bgOuter: '#FAF8F4',
        bgGlowCenter: '#FFFFFF',
        bgGlowEdge: '#EFE9DD',
        framePrimary: '#C59B27',
        frameInner: 'rgba(180, 83, 9, 0.35)',
        textPrimary: '#0F172A',
        textSecondary: '#475569',
        textMuted: '#64748B',
        goldText: '#92400E',
        goldAccent: '#D4AF37',
        cardBg: 'rgba(255, 255, 255, 0.85)',
        cardBorder: 'rgba(180, 83, 9, 0.25)',
        catBg: 'rgba(212, 175, 55, 0.14)',
        divider: 'rgba(180, 83, 9, 0.28)',
        pricePillBg: '#FAF3DF',
        pricePillBorder: 'rgba(180, 83, 9, 0.35)',
        pricePillText: '#78350F',
        footerBg: '#FFFFFF',
        footerBorder: 'rgba(180, 83, 9, 0.35)',
      }
    : {
        bgOuter: '#090A0E',
        bgGlowCenter: '#18140C',
        bgGlowEdge: '#090A0E',
        framePrimary: '#D4AF37',
        frameInner: 'rgba(212, 175, 55, 0.38)',
        textPrimary: '#FFFFFF',
        textSecondary: '#CBD5E1',
        textMuted: '#94A3B8',
        goldText: '#F5D77F',
        goldAccent: '#D4AF37',
        cardBg: 'rgba(20, 22, 31, 0.78)',
        cardBorder: 'rgba(212, 175, 55, 0.25)',
        catBg: 'rgba(212, 175, 55, 0.12)',
        divider: 'rgba(212, 175, 55, 0.28)',
        pricePillBg: 'rgba(212, 175, 55, 0.14)',
        pricePillBorder: 'rgba(212, 175, 55, 0.48)',
        pricePillText: '#F5D77F',
        footerBg: '#10121A',
        footerBorder: 'rgba(212, 175, 55, 0.45)',
      };

  // 1. Background
  ctx.fillStyle = palette.bgOuter;
  ctx.fillRect(0, 0, W, H);
  const bgGrad = ctx.createRadialGradient(W / 2, 340, 60, W / 2, 650, 980);
  bgGrad.addColorStop(0, palette.bgGlowCenter);
  bgGrad.addColorStop(1, palette.bgGlowEdge);
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, W, H);

  // 2. Luxury Double Border & Corner Diamonds
  const padOuter = 30;
  const padInner = 42;
  drawRoundedBox(ctx, padOuter, padOuter, W - padOuter * 2, H - padOuter * 2, 22);
  ctx.lineWidth = 3;
  ctx.strokeStyle = palette.framePrimary;
  ctx.stroke();

  drawRoundedBox(ctx, padInner, padInner, W - padInner * 2, H - padInner * 2, 16);
  ctx.lineWidth = 1.25;
  ctx.strokeStyle = palette.frameInner;
  ctx.stroke();

  const corners: Array<[number, number]> = [
    [padInner + 14, padInner + 14],
    [W - padInner - 14, padInner + 14],
    [padInner + 14, H - padInner - 14],
    [W - padInner - 14, H - padInner - 14],
  ];
  ctx.fillStyle = palette.goldAccent;
  for (const [cx, cy] of corners) {
    drawDiamond(ctx, cx, cy, 5.5);
    ctx.fill();
  }

  // 3. Header: Logo Emblem on Contrast Badge + Brand Label + Title (parallel load logo + selected bank QR image)
  const [logoImg, cihQrImg] = await Promise.all([
    loadCanvasImage(
      OFFICIAL_SALON_BOUMLIK_BRAND_ASSETS.officialLogoTransparentPng || SALON_INFO.media.logoClean
    ),
    data.cih.qrImageSrc ? loadCanvasImage(data.cih.qrImageSrc) : Promise.resolve(null),
  ]);

  const badgeW = 266;
  const badgeH = 82;
  const badgeX = (W - badgeW) / 2;
  const badgeY = 56;

  drawRoundedBox(ctx, badgeX, badgeY, badgeW, badgeH, 15);
  ctx.fillStyle = isLight ? '#FFFFFF' : '#FAF9F6';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = palette.goldAccent;
  ctx.stroke();

  if (logoImg && logoImg.naturalWidth > 0) {
    const ratio = logoImg.naturalWidth / logoImg.naturalHeight;
    let dw = badgeW - 32;
    let dh = dw / ratio;
    if (dh > badgeH - 14) {
      dh = badgeH - 14;
      dw = dh * ratio;
    }
    ctx.drawImage(logoImg, (W - dw) / 2, badgeY + (badgeH - dh) / 2, dw, dh);
  } else {
    setDir('ltr');
    ctx.textAlign = 'center';
    ctx.fillStyle = '#0F172A';
    ctx.font = 'bold 25px "Cinzel", "Segoe UI", sans-serif';
    ctx.fillText('SALON BOUMLIK', W / 2, badgeY + 49);
  }

  // Location tagline (NO EST. 2016)
  setDir('ltr');
  ctx.textAlign = 'center';
  ctx.fillStyle = palette.goldText;
  ctx.font = 'bold 16.5px "Cinzel", "Segoe UI", sans-serif';
  ctx.fillText('TAROUDANT • SALON BOUMLIK', W / 2, 165);

  // Decorative divider
  ctx.strokeStyle = palette.divider;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(310, 179);
  ctx.lineTo(W / 2 - 22, 179);
  ctx.moveTo(W / 2 + 22, 179);
  ctx.lineTo(W - 310, 179);
  ctx.stroke();
  drawDiamond(ctx, W / 2, 179, 4.5);
  ctx.fillStyle = palette.goldAccent;
  ctx.fill();

  // Main Menu Title
  setDir(isRtl ? 'rtl' : 'ltr');
  ctx.textAlign = 'center';
  ctx.fillStyle = palette.textPrimary;
  const headingText =
    menuLang === 'ar'
      ? 'لائحة الأسعار والخدمات'
      : menuLang === 'fr'
      ? 'TARIFS & PRESTATIONS'
      : 'لائحة الأسعار والخدمات  •  TARIFS & SERVICES';
  ctx.font =
    menuLang === 'bilingual'
      ? 'bold 33px "Cairo", "Segoe UI", Tahoma, sans-serif'
      : 'bold 38px "Cairo", "Segoe UI", Tahoma, sans-serif';
  ctx.fillText(headingText, W / 2, 222);

  // Subtitle
  ctx.fillStyle = palette.textSecondary;
  ctx.font = '600 15.5px "Cairo", "Segoe UI", sans-serif';
  const subTitle =
    menuLang === 'ar'
      ? 'خدمات حلاقة وعناية رجالية احترافية • تارودانت'
      : menuLang === 'fr'
      ? 'Soins & Coiffure exclusivement masculins • Taroudant'
      : 'خدمات حلاقة وعناية رجالية • Coiffure & Soins Masculins';
  ctx.fillText(subTitle, W / 2, 248);

  // 4. Two-Column Balanced Menu Grid (Guaranteed zero overflow onto single page)
  const contentLeft = 74;
  const contentRight = W - 74;
  const colGap = 26;
  const colWidth = (contentRight - contentLeft - colGap) / 2;

  const { leftCats, rightCats } = splitPriceMenuColumns(data.categories, menuLang);

  const estimateColRawHeight = (cats: PriceMenuCategoryGroup[]): number =>
    cats.reduce((acc, cat) => {
      let h = 42;
      for (const item of cat.items) {
        h += menuLang === 'bilingual' ? 52 : 41;
        if (item.subTiers && item.subTiers.length > 0) {
          h += item.subTiers.length * 24 + 8;
        }
      }
      if (cat.key === 'protein') {
        h += 88; // Payment & Comfort card beneath Protein & Keratin
      }
      return acc + h + 18;
    }, 0);

  const leftEst = estimateColRawHeight(leftCats);
  const rightEst = estimateColRawHeight(rightCats);

  // Reserve room for Loyalty strip + Optional Bundles + Social strip + 3-QR Footer
  const menuTopY = 266;
  const hasBundles = data.bundles.length > 0;
  const footerH = 392;
  const footerY = H - padInner - 16 - footerH;
  const socialBarH = 54;
  const socialBarY = footerY - 12 - socialBarH;
  const bundlesBlockH = hasBundles ? 148 : 0;
  const bundlesY = socialBarY - (hasBundles ? 12 + bundlesBlockH : 0);
  const loyaltyBarH = 66;
  const loyaltyBarY = (hasBundles ? bundlesY : socialBarY) - 12 - loyaltyBarH;
  const menuMaxBottomY = loyaltyBarY - 12;
  const availableMenuH = menuMaxBottomY - menuTopY;

  const maxColEst = Math.max(leftEst, rightEst, 1);
  // Generous vertical scaling so cards fill the page harmoniously without leaving a dead bottom band
  const rowScale = Math.min(1.22, Math.max(0.75, (availableMenuH - 20) / maxColEst));

  const computeCategoryBoxHeight = (cat: PriceMenuCategoryGroup): number => {
    const catHeaderH = Math.round(38 * Math.min(1.1, rowScale + 0.04));
    const itemsBodyH = cat.items.reduce((sum, item) => {
      const baseH = (menuLang === 'bilingual' ? 50 : 39) * rowScale;
      const tiersH = item.subTiers ? (item.subTiers.length * 24 + 8) * rowScale : 0;
      return sum + baseH + tiersH;
    }, 0);
    return catHeaderH + itemsBodyH + 14;
  };

  const paymentComfortCardH = Math.round(82 * Math.min(1.08, Math.max(0.9, rowScale)));

  const drawPaymentComfortCard = (colX: number, y: number, h: number) => {
    drawRoundedBox(ctx, colX, y, colWidth, h, 14);
    ctx.fillStyle = isLight ? 'rgba(250, 243, 223, 0.72)' : 'rgba(212, 175, 55, 0.09)';
    ctx.fill();
    ctx.lineWidth = 1.35;
    ctx.strokeStyle = palette.goldAccent;
    ctx.stroke();

    const midX = colX + colWidth / 2;
    setDir(isRtl ? 'rtl' : 'ltr');
    ctx.textAlign = 'center';
    ctx.fillStyle = palette.goldText;
    ctx.font = 'bold 14.5px "Cairo", "Segoe UI", Tahoma, sans-serif';
    const title =
      menuLang === 'ar'
        ? 'الدفع والراحة داخل الصالون'
        : menuLang === 'fr'
        ? 'PAIEMENT & CONFORT AU SALON'
        : 'طرق الدفع والراحة  •  PAIEMENT & CONFORT';
    ctx.fillText(truncateTextToWidth(ctx, title, colWidth - 28), midX, y + 23);

    // Accepted payments row
    const activeBankLabel = (data.cih.bankName || 'CIH Bank').trim();
    setDir(isRtl ? 'rtl' : 'ltr');
    ctx.fillStyle = palette.textPrimary;
    ctx.font = 'bold 13.5px "Cairo", "Segoe UI", Tahoma, sans-serif';
    const paymentLine =
      menuLang === 'ar'
        ? `الدفع نقداً (Cash)  •  تحويل بنكي (${activeBankLabel})`
        : menuLang === 'fr'
        ? `Espèces (Cash)  •  Virement ${activeBankLabel}`
        : `نقداً (Cash)  •  تحويل بنكي ${activeBankLabel}  •  Espèces`;
    ctx.fillText(truncateTextToWidth(ctx, paymentLine, colWidth - 24), midX, y + 46);

    // Comfort note
    ctx.fillStyle = palette.textSecondary;
    ctx.font = '600 12.5px "Cairo", "Segoe UI", sans-serif';
    const comfortLine =
      menuLang === 'ar'
        ? 'تكييف  •  نظافة  •  احترام المواعيد'
        : menuLang === 'fr'
        ? 'Climatisation  •  Hygiène  •  Ponctualité'
        : 'تكييف • نظافة • احترام المواعيد  •  Clim & Hygiène';
    ctx.fillText(truncateTextToWidth(ctx, comfortLine, colWidth - 24), midX, y + Math.min(h - 11, 68));
  };

  const drawCategoryColumn = (cats: PriceMenuCategoryGroup[], colX: number) => {
    if (cats.length === 0) return;
    const hasProteinCard = cats.some((c) => c.key === 'protein');
    const heights = cats.map(computeCategoryBoxHeight);
    const totalBlocks = cats.length + (hasProteinCard ? 1 : 0);
    const totalCardsH =
      heights.reduce((a, b) => a + b, 0) + (hasProteinCard ? paymentComfortCardH : 0);
    // Distribute remaining vertical room evenly so both columns finish flush at menuMaxBottomY
    const extraSpace = Math.max(0, availableMenuH - totalCardsH);
    const gapBetweenCards =
      totalBlocks > 1
        ? Math.min(24, Math.max(10, extraSpace / (totalBlocks - 1)))
        : 0;
    const stretchPerCat =
      cats.length > 0
        ? Math.max(0, (extraSpace - gapBetweenCards * Math.max(0, totalBlocks - 1)) / cats.length)
        : 0;

    let cursorY = menuTopY;

    cats.forEach((cat, catIdx) => {
      const catHeaderH = Math.round(38 * Math.min(1.1, rowScale + 0.04));
      const baseBoxH = heights[catIdx];
      const boxH = baseBoxH + stretchPerCat;
      const extraPadTop = Math.round(stretchPerCat * 0.32);

      // Category Card Background
      drawRoundedBox(ctx, colX, cursorY, colWidth, boxH, 14);
      ctx.fillStyle = palette.cardBg;
      ctx.fill();
      ctx.lineWidth = 1.25;
      ctx.strokeStyle = palette.cardBorder;
      ctx.stroke();

      // Category Header Pill Strip
      drawRoundedBox(ctx, colX + 8, cursorY + 6, colWidth - 16, catHeaderH - 4, 9);
      ctx.fillStyle = palette.catBg;
      ctx.fill();

      const catTitle =
        menuLang === 'ar'
          ? cat.titleAr
          : menuLang === 'fr'
          ? cat.titleFr
          : `${cat.titleAr}  •  ${cat.titleFr}`;
      setDir(isRtl ? 'rtl' : 'ltr');
      ctx.textAlign = isRtl ? 'right' : 'left';
      ctx.fillStyle = palette.goldText;
      ctx.font = 'bold 17px "Cairo", "Segoe UI", Tahoma, sans-serif';
      const headerTextX = isRtl ? colX + colWidth - 18 : colX + 18;
      ctx.fillText(
        truncateTextToWidth(ctx, catTitle, colWidth - 36),
        headerTextX,
        cursorY + catHeaderH - 8
      );

      let itemY = cursorY + catHeaderH + 9 + extraPadTop;

      cat.items.forEach((item, idx) => {
        const hasTiers = Boolean(item.subTiers && item.subTiers.length > 0);
        const rowH = (menuLang === 'bilingual' ? 50 : 39) * rowScale;

        const priceStr =
          hasTiers
            ? menuLang === 'ar'
              ? `ابتداءً من ${Math.min(...(item.subTiers?.map((t) => t.priceMAD) || [item.priceMAD]))} د.م`
              : `dès ${Math.min(...(item.subTiers?.map((t) => t.priceMAD) || [item.priceMAD]))} MAD`
            : menuLang === 'ar'
            ? `${item.priceMAD} درهم`
            : menuLang === 'fr'
            ? `${item.priceMAD} MAD`
            : `${item.priceMAD} MAD / د.م`;

        // Price Badge
        const isArPriceLabel = menuLang === 'ar';
        setDir(isArPriceLabel ? 'rtl' : 'ltr');
        ctx.font = hasTiers
          ? 'bold 13.5px "Cairo", "Segoe UI", sans-serif'
          : isArPriceLabel
          ? 'bold 15.5px "Cairo", "Segoe UI", Tahoma, sans-serif'
          : 'bold 16px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
        const priceMeasure = ctx.measureText(priceStr).width;
        const pillW = Math.max(94, priceMeasure + 20);
        const pillH = Math.max(25, Math.round(27 * Math.min(1, rowScale)));
        const pillX = isRtl ? colX + 15 : colX + colWidth - 15 - pillW;
        const pillY = itemY + 3;

        drawRoundedBox(ctx, pillX, pillY, pillW, pillH, 8);
        ctx.fillStyle = palette.pricePillBg;
        ctx.fill();
        ctx.lineWidth = 1;
        ctx.strokeStyle = palette.pricePillBorder;
        ctx.stroke();

        ctx.textAlign = 'center';
        ctx.fillStyle = palette.pricePillText;
        ctx.fillText(priceStr, pillX + pillW / 2, pillY + pillH / 2 + 5);

        // Service Name & Duration
        const textMaxW = colWidth - pillW - 46;
        const textX = isRtl ? colX + colWidth - 17 : colX + 17;
        const durLabel =
          menuLang === 'ar'
            ? `${item.durationMinutes} د`
            : `${item.durationMinutes} min`;

        if (menuLang === 'bilingual') {
          setDir('rtl');
          ctx.textAlign = 'right';
          ctx.fillStyle = palette.textPrimary;
          ctx.font = 'bold 16.5px "Cairo", "Segoe UI", Tahoma, sans-serif';
          const primaryLine = item.popular ? `★ ${item.nameAr}` : item.nameAr;
          ctx.fillText(truncateTextToWidth(ctx, primaryLine, textMaxW), textX, itemY + 18);

          setDir('ltr');
          ctx.textAlign = 'right';
          ctx.fillStyle = palette.textMuted;
          ctx.font = '600 12px "Plus Jakarta Sans", "Segoe UI", sans-serif';
          ctx.fillText(
            truncateTextToWidth(ctx, `${item.nameFr}  •  ${durLabel}`, textMaxW),
            textX,
            itemY + 36
          );
        } else {
          setDir(isRtl ? 'rtl' : 'ltr');
          ctx.textAlign = isRtl ? 'right' : 'left';
          ctx.fillStyle = palette.textPrimary;
          ctx.font = 'bold 16px "Cairo", "Segoe UI", Tahoma, sans-serif';
          const mainName = menuLang === 'ar' ? item.nameAr : item.nameFr;
          const displayLine = item.popular ? `★ ${mainName}` : mainName;
          ctx.fillText(truncateTextToWidth(ctx, displayLine, textMaxW - 50), textX, itemY + 21);

          ctx.fillStyle = palette.textMuted;
          ctx.font = '600 12px "Segoe UI", sans-serif';
          ctx.textAlign = isRtl ? 'left' : 'right';
          const durX = isRtl ? pillX + pillW + 10 : pillX - 10;
          ctx.fillText(durLabel, durX, itemY + 21);
        }

        itemY += rowH;

        // Hair Color Sub-Tiers (dedicated fixed-width tabular column)
        if (item.subTiers && item.subTiers.length > 0) {
          const tierPriceColW = 122;
          for (const tier of item.subTiers) {
            const tierName =
              menuLang === 'ar'
                ? tier.labelAr
                : menuLang === 'fr'
                ? tier.labelFr
                : `${tier.labelAr} • ${tier.labelFr}`;
            const tierPrice =
              menuLang === 'ar' ? `${tier.priceMAD} درهم` : `${tier.priceMAD} MAD`;

            setDir(isRtl ? 'rtl' : 'ltr');
            ctx.textAlign = isRtl ? 'right' : 'left';
            ctx.fillStyle = palette.textSecondary;
            ctx.font = '600 12.5px "Cairo", "Segoe UI", sans-serif';
            ctx.fillText(
              truncateTextToWidth(ctx, `• ${tierName}`, colWidth - tierPriceColW - 44),
              isRtl ? colX + colWidth - 20 : colX + 20,
              itemY + 13
            );

            const tierBoxX = isRtl ? colX + 16 : colX + colWidth - 16 - tierPriceColW;
            setDir(menuLang === 'ar' ? 'rtl' : 'ltr');
            ctx.textAlign = isRtl ? 'left' : 'right';
            ctx.fillStyle = palette.goldText;
            ctx.font =
              menuLang === 'ar'
                ? 'bold 13px "Cairo", "Segoe UI", sans-serif'
                : 'bold 13px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
            ctx.fillText(
              tierPrice,
              isRtl ? tierBoxX + 4 : tierBoxX + tierPriceColW - 4,
              itemY + 13
            );

            itemY += 24 * rowScale;
          }
          itemY += 8 * rowScale;
        }

        if (idx < cat.items.length - 1) {
          ctx.strokeStyle = isLight ? 'rgba(148, 163, 184, 0.25)' : 'rgba(255, 255, 255, 0.08)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(colX + 16, itemY - 4);
          ctx.lineTo(colX + colWidth - 16, itemY - 4);
          ctx.stroke();
        }
      });

      cursorY += boxH + gapBetweenCards;

      // Render compact Payment & Comfort balance card directly under Protein & Keratin
      if (cat.key === 'protein') {
        drawPaymentComfortCard(colX, cursorY, paymentComfortCardH);
        cursorY += paymentComfortCardH + gapBetweenCards;
      }
    });
  };

  drawCategoryColumn(leftCats, contentLeft);
  drawCategoryColumn(rightCats, contentLeft + colWidth + colGap);

  // 4B. Compact Refined Loyalty & Appointments Strip (No price changes)
  const fullW = contentRight - contentLeft;
  drawRoundedBox(ctx, contentLeft, loyaltyBarY, fullW, loyaltyBarH, 13);
  ctx.fillStyle = palette.catBg;
  ctx.fill();
  ctx.lineWidth = 1.4;
  ctx.strokeStyle = palette.goldAccent;
  ctx.stroke();

  setDir(isRtl ? 'rtl' : 'ltr');
  ctx.textAlign = 'center';
  ctx.fillStyle = palette.goldText;
  ctx.font = 'bold 17px "Cairo", "Segoe UI", Tahoma, sans-serif';
  const loyaltyTitle =
    menuLang === 'ar'
      ? '★ برنامج الوفاء والمواعيد'
      : menuLang === 'fr'
      ? '★ PROGRAMME FIDÉLITÉ & RENDEZ-VOUS'
      : '★ برنامج الوفاء والمواعيد  •  FIDÉLITÉ & RENDEZ-VOUS';
  ctx.fillText(loyaltyTitle, W / 2, loyaltyBarY + 26);

  ctx.fillStyle = palette.textSecondary;
  ctx.font = '600 13.5px "Cairo", "Segoe UI", sans-serif';
  const loyaltyDesc =
    menuLang === 'ar'
      ? 'اجمع زياراتك واختر عند بلوغ المكافأة: الاستفادة من الهدية أو الاحتفاظ بالنقط  •  حجز مسبق سريع بدون انتظار'
      : menuLang === 'fr'
      ? 'Cumulez vos visites : réclamez votre cadeau ou gardez vos points  •  Réservation rapide sans attente'
      : 'اجمع زياراتك: هدية أو الاحتفاظ بالنقط  •  Réclamez votre cadeau ou gardez vos points  •  Sans attente';
  ctx.fillText(truncateTextToWidth(ctx, loyaltyDesc, fullW - 40), W / 2, loyaltyBarY + 51);

  // 5. Optional Packs / Bundles Strip (Pulled directly from active shopConfig.serviceBundles)
  if (hasBundles) {
    drawRoundedBox(ctx, contentLeft, bundlesY, fullW, bundlesBlockH, 15);
    ctx.fillStyle = palette.cardBg;
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = palette.goldAccent;
    ctx.stroke();

    const bHeader =
      menuLang === 'ar'
        ? '★ الباقات الخاصة والعروض المجمعة'
        : menuLang === 'fr'
        ? '★ PACKS & OFFRES SPÉCIALES'
        : '★ الباقات الخاصة والعروض  •  PACKS & OFFRES';
    setDir(isRtl ? 'rtl' : 'ltr');
    ctx.textAlign = 'center';
    ctx.fillStyle = palette.goldText;
    ctx.font = 'bold 17px "Cairo", "Segoe UI", Tahoma, sans-serif';
    ctx.fillText(bHeader, W / 2, bundlesY + 27);

    const visibleBundles = data.bundles.slice(0, 6);
    const bCols = 2;
    const bRows = Math.ceil(visibleBundles.length / bCols);
    const bGapX = 14;
    const bGapY = 8;
    const bCellW = (fullW - 34 - bGapX) / bCols;
    const bCellH = Math.min(36, (bundlesBlockH - 48 - (bRows - 1) * bGapY) / Math.max(1, bRows));

    visibleBundles.forEach((bundle, i) => {
      const col = i % bCols;
      const row = Math.floor(i / bCols);
      const bx = contentLeft + 17 + (isRtl ? (1 - col) : col) * (bCellW + bGapX);
      const by = bundlesY + 38 + row * (bCellH + bGapY);

      drawRoundedBox(ctx, bx, by, bCellW, bCellH, 8);
      ctx.fillStyle = palette.catBg;
      ctx.fill();
      ctx.lineWidth = 1;
      ctx.strokeStyle = palette.cardBorder;
      ctx.stroke();

      const labelText = menuLang === 'fr' ? bundle.labelFr : bundle.labelAr;
      const priceTxt =
        menuLang === 'ar' ? `${bundle.bundlePriceMAD} درهم` : `${bundle.bundlePriceMAD} MAD`;

      setDir('ltr');
      ctx.textAlign = isRtl ? 'left' : 'right';
      ctx.fillStyle = palette.goldText;
      ctx.font = 'bold 14.5px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
      ctx.fillText(priceTxt, isRtl ? bx + 13 : bx + bCellW - 13, by + bCellH / 2 + 5);

      setDir(isRtl ? 'rtl' : 'ltr');
      ctx.textAlign = isRtl ? 'right' : 'left';
      ctx.fillStyle = palette.textPrimary;
      ctx.font = 'bold 13.5px "Cairo", "Segoe UI", Tahoma, sans-serif';
      ctx.fillText(
        truncateTextToWidth(ctx, labelText, bCellW - 116),
        isRtl ? bx + bCellW - 13 : bx + 13,
        by + bCellH / 2 + 4.5
      );
    });
  }

  // Helper: Lightweight crisp vector social icons drawn directly on canvas (matches resolveSocialIconKind)
  const drawSocialIcon = (
    kind: SocialPlatformKey,
    label: string,
    url: string,
    cx: number,
    cy: number,
    size: number,
    color: string
  ) => {
    ctx.save();
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = 1.75;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const r = size / 2;

    if (kind === 'instagram') {
      drawRoundedBox(ctx, cx - r, cy - r, size, size, size * 0.28);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx, cy, size * 0.22, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx + size * 0.25, cy - size * 0.25, 1.35, 0, Math.PI * 2);
      ctx.fill();
    } else if (kind === 'facebook') {
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();
      setDir('ltr');
      ctx.textAlign = 'center';
      ctx.font = `bold ${Math.round(size * 0.85)}px "Segoe UI", Arial, sans-serif`;
      ctx.fillText('f', cx + 0.5, cy + size * 0.3);
    } else if (kind === 'tiktok') {
      ctx.beginPath();
      ctx.arc(cx - size * 0.14, cy + size * 0.22, size * 0.18, 0, Math.PI * 2);
      ctx.fill();
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.moveTo(cx + size * 0.02, cy + size * 0.22);
      ctx.lineTo(cx + size * 0.02, cy - size * 0.34);
      ctx.quadraticCurveTo(cx + size * 0.16, cy - size * 0.12, cx + size * 0.34, cy - size * 0.1);
      ctx.stroke();
    } else if (kind === 'whatsapp') {
      ctx.beginPath();
      ctx.arc(cx, cy - 0.5, r * 0.94, 0.35 * Math.PI, 2.2 * Math.PI);
      ctx.lineTo(cx - r * 0.85, cy + r * 0.88);
      ctx.closePath();
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx - 2, cy - 2, 1.35, 0, Math.PI * 2);
      ctx.arc(cx + 2.5, cy + 2, 1.35, 0, Math.PI * 2);
      ctx.fill();
    } else if (kind === 'youtube') {
      drawRoundedBox(ctx, cx - r, cy - r * 0.68, size, size * 0.68 * 2, 4);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(cx - size * 0.12, cy - size * 0.16);
      ctx.lineTo(cx + size * 0.20, cy);
      ctx.lineTo(cx - size * 0.12, cy + size * 0.16);
      ctx.closePath();
      ctx.fill();
    } else if (kind === 'snapchat') {
      ctx.beginPath();
      ctx.arc(cx, cy - r * 0.14, r * 0.58, Math.PI, 0);
      ctx.lineTo(cx + r * 0.66, cy + r * 0.52);
      ctx.lineTo(cx + r * 0.28, cy + r * 0.72);
      ctx.lineTo(cx, cy + r * 0.56);
      ctx.lineTo(cx - r * 0.28, cy + r * 0.72);
      ctx.lineTo(cx - r * 0.66, cy + r * 0.52);
      ctx.closePath();
      ctx.stroke();
    } else if (kind === 'x') {
      ctx.beginPath();
      ctx.moveTo(cx - r * 0.68, cy - r * 0.70);
      ctx.lineTo(cx + r * 0.68, cy + r * 0.70);
      ctx.moveTo(cx + r * 0.68, cy - r * 0.70);
      ctx.lineTo(cx - r * 0.68, cy + r * 0.70);
      ctx.stroke();
    } else if (kind === 'telegram') {
      ctx.beginPath();
      ctx.moveTo(cx - r * 0.78, cy);
      ctx.lineTo(cx + r * 0.78, cy - r * 0.62);
      ctx.lineTo(cx + r * 0.36, cy + r * 0.70);
      ctx.lineTo(cx - r * 0.08, cy + r * 0.28);
      ctx.closePath();
      ctx.stroke();
    } else if (kind === 'linkedin') {
      drawRoundedBox(ctx, cx - r * 0.9, cy - r * 0.9, size * 0.9, size * 0.9, 3.5);
      ctx.stroke();
      setDir('ltr');
      ctx.textAlign = 'center';
      ctx.font = `bold ${Math.round(size * 0.56)}px "Segoe UI", Arial, sans-serif`;
      ctx.fillText('in', cx, cy + size * 0.20);
    } else if (kind === 'threads') {
      ctx.beginPath();
      ctx.arc(cx, cy, r * 0.85, 0, Math.PI * 2);
      ctx.stroke();
      setDir('ltr');
      ctx.textAlign = 'center';
      ctx.font = `bold ${Math.round(size * 0.62)}px "Segoe UI", Arial, sans-serif`;
      ctx.fillText('@', cx, cy + size * 0.22);
    } else if (kind === 'maps') {
      drawMapPinIcon(cx, cy, size * 0.92, color);
    } else if (kind === 'review') {
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const rad = i % 2 === 0 ? r * 0.92 : r * 0.42;
        const ang = (i * Math.PI) / 5 - Math.PI / 2;
        const px = cx + Math.cos(ang) * rad;
        const py = cy + Math.sin(ang) * rad;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.stroke();
    } else if (kind === 'website') {
      ctx.beginPath();
      ctx.arc(cx, cy, r * 0.86, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(cx, cy, r * 0.38, r * 0.86, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(cx - r * 0.85, cy);
      ctx.lineTo(cx + r * 0.85, cy);
      ctx.stroke();
    } else if (kind === 'phone') {
      ctx.beginPath();
      ctx.arc(cx + r * 0.08, cy, r * 0.66, Math.PI * 0.45, Math.PI * 1.25);
      ctx.stroke();
    } else if (kind === 'email') {
      drawRoundedBox(ctx, cx - r * 0.92, cy - r * 0.62, size * 0.92, size * 0.62, 3);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(cx - r * 0.84, cy - r * 0.50);
      ctx.lineTo(cx, cy + r * 0.06);
      ctx.lineTo(cx + r * 0.84, cy - r * 0.50);
      ctx.stroke();
    } else {
      const mono = getSocialMonogram(label, kind, url);
      drawRoundedBox(ctx, cx - r * 0.92, cy - r * 0.92, size * 0.92, size * 0.92, 4);
      ctx.stroke();
      setDir('ltr');
      ctx.textAlign = 'center';
      ctx.font = `bold ${Math.round(size * 0.46)}px "Segoe UI", Arial, sans-serif`;
      ctx.fillText(mono, cx, cy + size * 0.16);
    }
    ctx.restore();
  };

  // Helper: Subtle vector Map Pin icon for Google Maps cue
  const drawMapPinIcon = (cx: number, cy: number, size: number, color: string) => {
    ctx.save();
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = 1.65;
    ctx.beginPath();
    ctx.arc(cx, cy - size * 0.18, size * 0.34, Math.PI, 0, false);
    ctx.bezierCurveTo(cx + size * 0.34, cy + size * 0.16, cx, cy + size * 0.48, cx, cy + size * 0.48);
    ctx.bezierCurveTo(cx, cy + size * 0.48, cx - size * 0.34, cy + size * 0.16, cx - size * 0.34, cy - size * 0.18);
    ctx.closePath();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, cy - size * 0.18, size * 0.12, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };

  // 6. Social Media Bar with crisp inline icons & overflow protection (caps to 6 cleanly spaced cells)
  drawRoundedBox(ctx, contentLeft, socialBarY, fullW, socialBarH, 12);
  ctx.fillStyle = palette.cardBg;
  ctx.fill();
  ctx.lineWidth = 1.25;
  ctx.strokeStyle = palette.cardBorder;
  ctx.stroke();

  const rawSocialItems: Array<{
    kind: SocialPlatformKey;
    label: string;
    value: string;
    url: string;
  }> = [];

  if (Array.isArray(data.social.items) && data.social.items.length > 0) {
    data.social.items.slice(0, 6).forEach((entry) => {
      const kind = resolveSocialIconKind(entry.platform, entry.url);
      const displayVal =
        (entry.handle || '').trim() ||
        (kind === 'whatsapp' ? data.social.whatsappDisplay : '') ||
        entry.url.replace(/^https?:\/\/(?:www\.)?/i, '').replace(/\/$/, '') ||
        entry.label;
      if (displayVal) {
        rawSocialItems.push({
          kind,
          label: entry.label || kind,
          value: displayVal,
          url: entry.url || '',
        });
      }
    });
  } else {
    if (data.social.instagramHandle) {
      rawSocialItems.push({ kind: 'instagram', label: 'Instagram', value: data.social.instagramHandle, url: '' });
    }
    if (data.social.facebookHandle) {
      rawSocialItems.push({ kind: 'facebook', label: 'Facebook', value: data.social.facebookHandle, url: '' });
    }
    if (data.social.tiktokHandle) {
      rawSocialItems.push({ kind: 'tiktok', label: 'TikTok', value: data.social.tiktokHandle, url: '' });
    }
    rawSocialItems.push({ kind: 'whatsapp', label: 'WhatsApp', value: data.social.whatsappDisplay, url: '' });
  }

  const socialItems =
    rawSocialItems.length > 0
      ? rawSocialItems
      : [{ kind: 'whatsapp' as SocialPlatformKey, label: 'WhatsApp', value: data.social.whatsappDisplay, url: '' }];

  const isCompactSocial = socialItems.length >= 5;
  const socialCellW = fullW / socialItems.length;
  socialItems.forEach((sItem, i) => {
    const cellX = contentLeft + socialCellW * i;
    const cx = cellX + socialCellW / 2;
    if (i > 0) {
      ctx.strokeStyle = palette.cardBorder;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(cellX, socialBarY + 10);
      ctx.lineTo(cellX, socialBarY + socialBarH - 10);
      ctx.stroke();
    }

    const iconSize = isCompactSocial ? 15 : 18;
    const iconGap = isCompactSocial ? 6 : 8;
    const valFontSize = isCompactSocial ? 11.5 : 14;
    const labelFontSize = isCompactSocial ? 9.5 : 10.5;
    const maxTextW = Math.max(40, socialCellW - iconSize - iconGap - 18);

    setDir('ltr');
    ctx.font = `bold ${valFontSize}px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace`;
    const clippedVal = truncateTextToWidth(ctx, sItem.value, maxTextW);
    const valW = ctx.measureText(clippedVal).width;
    ctx.font = `bold ${labelFontSize}px "Plus Jakarta Sans", "Segoe UI", sans-serif`;
    const clippedLabel = truncateTextToWidth(ctx, sItem.label.toUpperCase(), maxTextW);
    const labelW = ctx.measureText(clippedLabel).width;
    const totalGroupW = iconSize + iconGap + Math.max(valW, labelW);
    const startX = Math.max(cellX + 8, cx - totalGroupW / 2);

    drawSocialIcon(
      sItem.kind,
      sItem.label,
      sItem.url,
      startX + iconSize / 2,
      socialBarY + socialBarH / 2,
      iconSize,
      palette.goldAccent
    );

    ctx.textAlign = 'left';
    ctx.fillStyle = palette.goldText;
    ctx.font = `bold ${labelFontSize}px "Plus Jakarta Sans", "Segoe UI", sans-serif`;
    ctx.fillText(clippedLabel, startX + iconSize + iconGap, socialBarY + 21);

    ctx.fillStyle = palette.textPrimary;
    ctx.font = `bold ${valFontSize}px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace`;
    ctx.fillText(clippedVal, startX + iconSize + iconGap, socialBarY + 40);
  });

  // Helper to draw vector-sharp QR modules with Level H + purpose-matched center badge (<= 19%)
  const drawMatrixQr = (
    payload: string,
    kind: QrPurposeKind,
    boxX: number,
    boxY: number,
    boxSize: number,
    innerSize: number
  ) => {
    drawRoundedBox(ctx, boxX, boxY, boxSize, boxSize, 13);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
    ctx.lineWidth = 1.75;
    ctx.strokeStyle = palette.goldAccent;
    ctx.stroke();

    const ox = boxX + (boxSize - innerSize) / 2;
    const oy = boxY + (boxSize - innerSize) / 2;
    drawBrandedQrOnCanvas({
      ctx,
      payload,
      kind,
      x: ox,
      y: oy,
      size: innerSize,
      quietModules: 1,
    });
  };

  // 7. Footer: Info Header (Maps cue + +1px Working Hours + LTR Phone) + 3 Equal-Height QR Cards
  drawRoundedBox(ctx, contentLeft, footerY, fullW, footerH, 18);
  ctx.fillStyle = palette.footerBg;
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = palette.footerBorder;
  ctx.stroke();

  // Line 1: Salon Name | Phone (strictly LTR) | Canonical Website
  const topRowY = footerY + 34;
  const phonePillW = 248;
  const phonePillH = 34;
  const urlPillW = 244;
  const urlPillH = 32;

  const phonePillX = W / 2 + 12;
  const phonePillY = topRowY - 22;
  drawRoundedBox(ctx, phonePillX, phonePillY, phonePillW, phonePillH, 9);
  ctx.fillStyle = palette.pricePillBg;
  ctx.fill();
  ctx.lineWidth = 1.4;
  ctx.strokeStyle = palette.goldAccent;
  ctx.stroke();
  setDir('ltr');
  ctx.textAlign = 'center';
  ctx.fillStyle = palette.pricePillText;
  ctx.font = 'bold 18px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
  ctx.fillText(data.phoneDisplay, phonePillX + phonePillW / 2, phonePillY + 23);

  const urlPillX = phonePillX + phonePillW + 14;
  const urlPillY = topRowY - 21;
  drawRoundedBox(ctx, urlPillX, urlPillY, urlPillW, urlPillH, 9);
  ctx.fillStyle = isLight ? '#FAF8F4' : '#161924';
  ctx.fill();
  ctx.lineWidth = 1.25;
  ctx.strokeStyle = palette.cardBorder;
  ctx.stroke();
  setDir('ltr');
  ctx.textAlign = 'center';
  ctx.fillStyle = palette.textPrimary;
  ctx.font = 'bold 14.5px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
  ctx.fillText(data.displayUrl, urlPillX + urlPillW / 2, urlPillY + 21);

  setDir(isRtl ? 'rtl' : 'ltr');
  ctx.textAlign = 'right';
  ctx.fillStyle = palette.textPrimary;
  ctx.font = 'bold 21px "Cairo", "Segoe UI", Tahoma, sans-serif';
  const footerSalonTitle =
    menuLang === 'ar'
      ? 'صالون بومليك — تارودانت'
      : menuLang === 'fr'
      ? 'Salon Boumlik — Taroudant'
      : 'صالون بومليك • SALON BOUMLIK';
  ctx.fillText(
    truncateTextToWidth(ctx, footerSalonTitle, fullW / 2 - 36),
    W / 2 - 12,
    topRowY + 1
  );

  // Line 2: Address with crisp Maps / location cue
  const addrY = footerY + 66;
  const mapsCue = 'Google Maps: Salon Boumlik';
  const addrText =
    menuLang === 'fr'
      ? `${mapsCue}  •  ${data.addressFr}`
      : menuLang === 'ar'
      ? `${data.addressAr}  •  ${mapsCue}`
      : `${data.addressAr}  •  ${data.addressFr}  •  ${mapsCue}`;
  setDir(isRtl ? 'rtl' : 'ltr');
  ctx.font = '600 13.5px "Cairo", "Segoe UI", sans-serif';
  const clippedAddr = truncateTextToWidth(ctx, addrText, fullW - 92);
  const addrW = ctx.measureText(clippedAddr).width;
  const pinX = W / 2 - addrW / 2 - 13;
  drawMapPinIcon(pinX, addrY - 4, 15, palette.goldAccent);
  ctx.textAlign = 'center';
  ctx.fillStyle = palette.textSecondary;
  ctx.fillText(clippedAddr, W / 2 + 6, addrY);

  // Line 3: Working Hours (+1px larger & bolder for lamination legibility)
  setDir(isRtl ? 'rtl' : 'ltr');
  ctx.textAlign = 'center';
  ctx.fillStyle = palette.textPrimary;
  ctx.font = 'bold 14.5px "Cairo", "Segoe UI", sans-serif';
  ctx.fillText(
    truncateTextToWidth(
      ctx,
      menuLang === 'fr' ? data.hoursFr : data.hoursAr,
      fullW - 56
    ),
    W / 2,
    footerY + 95
  );

  // Divider between Salon Info strip and 3 QR Cards
  ctx.strokeStyle = palette.cardBorder;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(contentLeft + 22, footerY + 110);
  ctx.lineTo(contentRight - 22, footerY + 110);
  ctx.stroke();

  // 3 Equal-Height, Equal-Width Framed QR Cards (Booking | CIH Bank | Wi-Fi)
  const hasWifi = Boolean(data.wifi && data.wifi.ssid);
  const qrCardCount = hasWifi ? 3 : 2;
  const qrGap = hasWifi ? 18 : 28;
  const qrCardW = (fullW - 36 - qrGap * (qrCardCount - 1)) / qrCardCount;
  const qrCardH = 258;
  const qrCardY = footerY + 120;
  const qrWhiteBoxSize = 172;
  const qrMatrixSize = 152;

  const drawQrCardFrame = (x: number, title: string, titleDir: 'ltr' | 'rtl') => {
    drawRoundedBox(ctx, x, qrCardY, qrCardW, qrCardH, 14);
    ctx.fillStyle = isLight ? '#FAF8F4' : '#141722';
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = palette.goldAccent;
    ctx.stroke();

    setDir(titleDir);
    ctx.textAlign = 'center';
    ctx.fillStyle = palette.goldText;
    ctx.font = 'bold 14.5px "Cairo", "Segoe UI", Tahoma, sans-serif';
    ctx.fillText(truncateTextToWidth(ctx, title, qrCardW - 20), x + qrCardW / 2, qrCardY + 23);
  };

  // Card 1: Main Booking QR
  const bookingCardX = contentLeft + 18;
  drawQrCardFrame(bookingCardX, 'حجز المواعيد • Scan to Book', 'rtl');
  drawMatrixQr(
    data.bookingUrl,
    'booking',
    bookingCardX + (qrCardW - qrWhiteBoxSize) / 2,
    qrCardY + 32,
    qrWhiteBoxSize,
    qrMatrixSize
  );
  setDir('ltr');
  ctx.textAlign = 'center';
  ctx.fillStyle = palette.textPrimary;
  ctx.font = 'bold 13px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
  ctx.fillText(data.displayUrl, bookingCardX + qrCardW / 2, qrCardY + 225);
  setDir('rtl');
  ctx.fillStyle = palette.textMuted;
  ctx.font = '600 11.5px "Cairo", "Segoe UI", sans-serif';
  ctx.fillText('امسح الرمز لحجز موعدك مباشرة', bookingCardX + qrCardW / 2, qrCardY + 245);

  // Card 2: Selected Bank QR (pure white quiet zone + high-contrast label)
  const bankCardLabel = (data.cih.bankName || 'CIH Bank').trim();
  const bankFallbackShort = (data.cih.bankShortLabel || bankCardLabel).trim().toUpperCase();
  const cihCardX = bookingCardX + qrCardW + qrGap;
  drawQrCardFrame(cihCardX, `${bankCardLabel} • دفع سريع / QR`, 'rtl');
  const cihBoxX = cihCardX + (qrCardW - qrWhiteBoxSize) / 2;
  const cihBoxY = qrCardY + 32;
  drawRoundedBox(ctx, cihBoxX, cihBoxY, qrWhiteBoxSize, qrWhiteBoxSize, 13);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.lineWidth = 1.75;
  ctx.strokeStyle = palette.goldAccent;
  ctx.stroke();

  if (cihQrImg && cihQrImg.naturalWidth > 0) {
    const innerPad = 10;
    const maxDim = qrWhiteBoxSize - innerPad * 2;
    const ratio = cihQrImg.naturalWidth / cihQrImg.naturalHeight;
    let dw = maxDim;
    let dh = dw / ratio;
    if (dh > maxDim) {
      dh = maxDim;
      dw = dh * ratio;
    }
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(
      cihQrImg,
      cihBoxX + (qrWhiteBoxSize - dw) / 2,
      cihBoxY + (qrWhiteBoxSize - dh) / 2,
      dw,
      dh
    );
    ctx.restore();
  } else {
    setDir('ltr');
    ctx.textAlign = 'center';
    ctx.fillStyle = '#0F172A';
    ctx.font = 'bold 16px "Segoe UI", sans-serif';
    ctx.fillText(
      truncateTextToWidth(ctx, bankFallbackShort, qrWhiteBoxSize - 20),
      cihBoxX + qrWhiteBoxSize / 2,
      cihBoxY + qrWhiteBoxSize / 2 - 4
    );
    ctx.font = '600 12px ui-monospace, monospace';
    ctx.fillText('QR / RIB', cihBoxX + qrWhiteBoxSize / 2, cihBoxY + qrWhiteBoxSize / 2 + 16);
  }

  setDir('ltr');
  ctx.textAlign = 'center';
  ctx.fillStyle = palette.textPrimary;
  ctx.font = 'bold 12.5px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
  ctx.fillText(
    truncateTextToWidth(ctx, data.cih.accountNumber || bankCardLabel, qrCardW - 20),
    cihCardX + qrCardW / 2,
    qrCardY + 225
  );
  ctx.fillStyle = palette.textMuted;
  ctx.font = '600 11px "Plus Jakarta Sans", "Segoe UI", sans-serif';
  ctx.fillText(
    truncateTextToWidth(ctx, data.cih.accountHolder, qrCardW - 20),
    cihCardX + qrCardW / 2,
    qrCardY + 245
  );

  // Card 3: Salon Wi-Fi QR (equal width & height)
  if (hasWifi && data.wifi) {
    const wifiCardX = cihCardX + qrCardW + qrGap;
    drawQrCardFrame(wifiCardX, 'Wi-Fi الصالون • Free Wi-Fi', 'rtl');
    drawMatrixQr(
      data.wifi.qrUri,
      'wifi',
      wifiCardX + (qrCardW - qrWhiteBoxSize) / 2,
      qrCardY + 32,
      qrWhiteBoxSize,
      qrMatrixSize
    );
    setDir('ltr');
    ctx.textAlign = 'center';
    ctx.fillStyle = palette.textPrimary;
    ctx.font = 'bold 13px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
    ctx.fillText(
      truncateTextToWidth(ctx, `SSID: ${data.wifi.ssid}`, qrCardW - 20),
      wifiCardX + qrCardW / 2,
      qrCardY + 225
    );
    if (data.wifi.password) {
      ctx.fillStyle = palette.textSecondary;
      ctx.font = '600 11.5px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
      ctx.fillText(
        truncateTextToWidth(ctx, `PASS: ${data.wifi.password}  •  ${data.wifi.security}`, qrCardW - 18),
        wifiCardX + qrCardW / 2,
        qrCardY + 245
      );
    } else {
      ctx.fillStyle = palette.textMuted;
      ctx.font = '600 11.5px "Segoe UI", sans-serif';
      ctx.fillText(data.wifi.security, wifiCardX + qrCardW / 2, qrCardY + 245);
    }
  }

  return canvas;
}

/**
 * Generates and downloads an ultra-high-resolution ~300 DPI PNG ready for print shop & lamination.
 */
export async function downloadPriceMenuPng(params: {
  data: ResolvedPriceMenuData;
  theme: PriceMenuTheme;
  menuLang: PriceMenuLanguage;
  format: PriceMenuPageFormat;
}): Promise<void> {
  const canvas = await renderPriceMenuCanvas(params);
  const filename = `${getPriceMenuFilenameBase(params.menuLang, params.theme, params.format)}.png`;
  const dataUrl = canvas.toDataURL('image/png');
  const link = document.createElement('a');
  link.href = dataUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

/**
 * Generates and downloads a guaranteed single-page A4 or A5 PDF
 * with zero overflow, zero repeated pages, and zero browser print headers/footers.
 */
export async function downloadPriceMenuPdf(params: {
  data: ResolvedPriceMenuData;
  theme: PriceMenuTheme;
  menuLang: PriceMenuLanguage;
  format: PriceMenuPageFormat;
}): Promise<void> {
  const canvas = await renderPriceMenuCanvas(params);
  const jpegDataUrl = canvas.toDataURL('image/jpeg', 0.95);
  const pdfBlob = buildSinglePageMenuPdfBlob(
    jpegDataUrl,
    canvas.width,
    canvas.height,
    params.format
  );
  const objectUrl = URL.createObjectURL(pdfBlob);
  const filename = `${getPriceMenuFilenameBase(params.menuLang, params.theme, params.format)}.pdf`;
  const link = document.createElement('a');
  link.href = objectUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 4000);
}
