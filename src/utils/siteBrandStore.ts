import { useEffect, useState } from 'react';
import { doc, getDoc, onSnapshot, setDoc } from 'firebase/firestore';
import { OFFICIAL_SALON_BOUMLIK_BRAND_ASSETS, SALON_INFO } from '../data/barbershopData';
import { CIH_BANK_DETAILS, CIH_QR_IMAGE_SRC } from './cihReceipt';
import {
  db,
  extractFirestoreFailure,
  FIRESTORE_DATABASE_ID,
  isTransientFirestoreUnavailable,
} from './firebase';
import {
  acquireWriteCooldown,
  isQuotaSoftCapReached,
  readTtlCache,
  recordFirestoreRead,
  recordFirestoreWrite,
  writeTtlCache,
} from './firestoreQuotaStore';
import {
  emitRealtimeSyncHint,
  registerRealtimeRefreshHandler,
  resetResilientRetry,
  scheduleResilientRetry,
} from './realtimeSync';
import { safeStorageGet, safeStorageRemove, safeStorageSet } from './safeBrowser';
import {
  SECONDARY_SECTION_LANGUAGES,
  SECTION_FIELD_MAX_LENGTH,
  SectionFieldKey,
  SectionTranslationsMap,
  SecondarySectionLang,
  isSecondarySectionLang,
} from './sectionTranslator';
import {
  SOCIAL_PLATFORM_PRESETS,
  SocialPlatformPreset,
  getSocialPlatformPreset,
} from './socialIcons';

export type {
  SectionFieldKey,
  SectionTranslationsMap,
  SecondarySectionLang,
} from './sectionTranslator';

export type SiteBrandDefaultTheme = 'dark_gold' | 'light_luxury';
export type WifiSecurityMode = 'WPA' | 'WEP' | 'nopass';

export type HomeSectionKey =
  | 'services_showcase'
  | 'packs'
  | 'loyalty_banner'
  | 'social_strip'
  | 'booking_ctas'
  | 'footer_notes'
  | 'floating_bottom_bar';

export interface HomeSectionConfigItem {
  key: HomeSectionKey;
  visible: boolean;
  order: number;
  titleAr?: string;
  titleFr?: string;
  subtitleAr?: string;
  subtitleFr?: string;
  badgeAr?: string;
  badgeFr?: string;
  ctaLabelAr?: string;
  ctaLabelFr?: string;
  ctaUrl?: string;
  translations?: SectionTranslationsMap;
  autoTranslatedAt?: string;
  translationSourceHash?: string;
  manualLocales?: SecondarySectionLang[];
}

export interface SectionCopyHints {
  titleAr: string;
  titleFr: string;
  subtitleAr: string;
  subtitleFr: string;
  badgeAr: string;
  badgeFr: string;
  ctaLabelAr: string;
  ctaLabelFr: string;
  ctaUrlPlaceholder: string;
  showTitle?: boolean;
  showSubtitle?: boolean;
  showBadge?: boolean;
  showCtaLabel?: boolean;
  showCtaUrl?: boolean;
}

export interface SiteBrandConfig {
  id: 'siteBrandStudio';
  // 1. Brand Logos, Identity & Slogan
  siteLogoUrl: string;
  printEmblemUrl: string;
  brandNameAr: string;
  brandNameFr: string;
  locationTagAr: string;
  locationTagFr: string;
  sloganAr: string;
  sloganFr: string;
  heroSubcopyAr: string;
  heroSubcopyFr: string;
  footerNoteAr: string;
  footerNoteFr: string;
  defaultTheme: SiteBrandDefaultTheme;
  // 2. Section Visibility & Ordering Controls
  sections: HomeSectionConfigItem[];
  // 3. Contact, Socials, Wi-Fi & CIH Bank Config
  phoneDisplay: string;
  whatsappDigits: string;
  instagramHandle: string;
  instagramUrl: string;
  tiktokHandle: string;
  tiktokUrl: string;
  facebookHandle: string;
  facebookUrl: string;
  mapsUrl: string;
  googleReviewUrl: string;
  wifiSsid: string;
  wifiPassword: string;
  wifiSecurity: WifiSecurityMode;
  cihAccountHolder: string;
  cihAccountNumber: string;
  cihQrImageUrl: string;
  cihQrPayload: string;
  banks: BankPaymentMethodConfig[];
  printMenuBankId: string;
  socialLinks: SocialLinkConfig[];
  updatedBy: string;
  updatedAt: string;
}

export interface SocialLinkConfig {
  id: string;
  platform: string;
  label: string;
  handle: string;
  url: string;
  iconUrl?: string;
  enabled: boolean;
  includeQr: boolean;
}

export interface BankPaymentMethodConfig {
  id: string;
  name: string;
  shortLabel: string;
  accountHolder: string;
  rib: string;
  qrImageUrl: string;
  note?: string;
  enabled: boolean;
}

export interface SiteBrandWarning {
  id: string;
  field: string;
  messageAr: string;
  messageFr: string;
}

export const SITE_BRAND_SETTINGS_COLLECTION = 'settings';
export const SITE_BRAND_DOC_ID = 'siteBrandStudio';
export const SITE_BRAND_LOCAL_CACHE_KEY = 'sb_site_brand_config_v1';
export const SITE_BRAND_DRAFT_BACKUP_KEY = 'sb_site_brand_draft_backup_v1';
const SITE_BRAND_CACHE_TTL_MS = 6 * 60 * 60 * 1000; // 6 hours
const SITE_BRAND_SAVE_COOLDOWN_MS = 3000; // 3 seconds double-click protection

export const SITE_BRAND_SECURITY_RULE_HINT =
  "match /settings/{settingId} { allow get: if isValidId(settingId) && request.time != null; allow create: if isValidId(settingId) && settingId == 'siteBrandStudio' && isValidSiteBrandConfig(incoming()); allow update: if isValidId(settingId) && settingId == 'siteBrandStudio' && isValidSiteBrandUpdate(incoming()); }";

export type SiteBrandSyncStatus = 'published' | 'failed' | 'dirty' | 'local_only';

export interface SiteBrandSyncMeta {
  status: SiteBrandSyncStatus;
  databaseId: string;
  lastPublishedAt?: string;
  lastPublishedBy?: string;
  lastErrorCode?: string;
  lastErrorMessage?: string;
  lastErrorDocPath?: string;
  lastErrorOperation?: string;
}

export const SITE_BRAND_SYNC_META_KEY = 'sb_site_brand_sync_meta_v1';
const SITE_BRAND_SYNC_EVENT = 'sb-site-brand-sync-meta-change';

export interface SiteBrandDraftBackup {
  config: SiteBrandConfig;
  savedAt: string;
  pendingCloudSync: boolean;
  databaseId?: string;
  lastErrorCode?: string;
  lastErrorMessage?: string;
}

export class SiteBrandSaveError extends Error {
  code: string;
  rawMessage: string;
  docPath: string;
  operation: string;
  databaseId: string;
  payloadKeys?: string[];
  payloadFieldTypes?: Record<string, string>;
  rejectedFields?: string[];

  constructor(
    code: string,
    rawMessage: string,
    docPath = `${SITE_BRAND_SETTINGS_COLLECTION}/${SITE_BRAND_DOC_ID}`,
    operation = 'setDoc',
    databaseId = FIRESTORE_DATABASE_ID,
    diagnostics?: {
      payloadKeys?: string[];
      payloadFieldTypes?: Record<string, string>;
      rejectedFields?: string[];
    }
  ) {
    super(rawMessage || code);
    this.name = 'SiteBrandSaveError';
    this.code = code || 'unknown';
    this.rawMessage = rawMessage || '';
    this.docPath = docPath;
    this.operation = operation;
    this.databaseId = databaseId || FIRESTORE_DATABASE_ID;
    this.payloadKeys = diagnostics?.payloadKeys;
    this.payloadFieldTypes = diagnostics?.payloadFieldTypes;
    this.rejectedFields = diagnostics?.rejectedFields;
  }
}

export function extractFirestoreErrorMeta(error: unknown): {
  code: string;
  message: string;
  docPath?: string;
  operation?: string;
  databaseId: string;
  payloadKeys?: string[];
  payloadFieldTypes?: Record<string, string>;
  rejectedFields?: string[];
} {
  if (error instanceof SiteBrandSaveError) {
    return {
      code: error.code,
      message: error.rawMessage || error.message,
      docPath: error.docPath,
      operation: error.operation,
      databaseId: error.databaseId || FIRESTORE_DATABASE_ID,
      payloadKeys: error.payloadKeys,
      payloadFieldTypes: error.payloadFieldTypes,
      rejectedFields: error.rejectedFields,
    };
  }
  const diag = extractFirestoreFailure(
    error,
    'setDoc',
    `${SITE_BRAND_SETTINGS_COLLECTION}/${SITE_BRAND_DOC_ID}`
  );
  return {
    code: diag.errorCode,
    message: diag.errorMessage,
    docPath: diag.docPath,
    operation: diag.operation,
    databaseId: diag.databaseId,
  };
}

export function getSiteBrandSyncMeta(): SiteBrandSyncMeta {
  try {
    const raw = safeStorageGet(SITE_BRAND_SYNC_META_KEY, 'local');
    if (!raw) return { status: 'local_only', databaseId: FIRESTORE_DATABASE_ID };
    const parsed = JSON.parse(raw) as Partial<SiteBrandSyncMeta>;
    const status: SiteBrandSyncStatus =
      parsed.status === 'published' || parsed.status === 'failed' || parsed.status === 'dirty'
        ? parsed.status
        : 'local_only';
    return {
      status,
      databaseId:
        typeof parsed.databaseId === 'string' && parsed.databaseId
          ? parsed.databaseId
          : FIRESTORE_DATABASE_ID,
      lastPublishedAt: typeof parsed.lastPublishedAt === 'string' ? parsed.lastPublishedAt : undefined,
      lastPublishedBy: typeof parsed.lastPublishedBy === 'string' ? parsed.lastPublishedBy : undefined,
      lastErrorCode: typeof parsed.lastErrorCode === 'string' ? parsed.lastErrorCode : undefined,
      lastErrorMessage:
        typeof parsed.lastErrorMessage === 'string' ? parsed.lastErrorMessage : undefined,
      lastErrorDocPath:
        typeof parsed.lastErrorDocPath === 'string' ? parsed.lastErrorDocPath : undefined,
      lastErrorOperation:
        typeof parsed.lastErrorOperation === 'string' ? parsed.lastErrorOperation : undefined,
    };
  } catch {
    return { status: 'local_only', databaseId: FIRESTORE_DATABASE_ID };
  }
}

function saveSiteBrandSyncMeta(meta: SiteBrandSyncMeta): SiteBrandSyncMeta {
  safeStorageSet(SITE_BRAND_SYNC_META_KEY, JSON.stringify(meta), 'local');
  if (typeof window !== 'undefined') {
    try {
      window.dispatchEvent(new CustomEvent<SiteBrandSyncMeta>(SITE_BRAND_SYNC_EVENT, { detail: meta }));
    } catch {
      // ignore dispatch failure
    }
  }
  return meta;
}

export function useSiteBrandSyncMeta(): SiteBrandSyncMeta {
  const [meta, setMeta] = useState<SiteBrandSyncMeta>(() => getSiteBrandSyncMeta());

  useEffect(() => {
    const onCustom = (e: Event) => {
      const detail = (e as CustomEvent<SiteBrandSyncMeta>).detail;
      setMeta(detail || getSiteBrandSyncMeta());
    };
    const onStorage = (e: StorageEvent) => {
      if (e.key === SITE_BRAND_SYNC_META_KEY) {
        setMeta(getSiteBrandSyncMeta());
      }
    };
    window.addEventListener(SITE_BRAND_SYNC_EVENT, onCustom);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener(SITE_BRAND_SYNC_EVENT, onCustom);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  return meta;
}

export const DEFAULT_HOME_SECTIONS: HomeSectionConfigItem[] = [
  { key: 'services_showcase', visible: true, order: 0 },
  { key: 'packs', visible: true, order: 1 },
  { key: 'loyalty_banner', visible: true, order: 2 },
  { key: 'social_strip', visible: true, order: 3 },
  { key: 'booking_ctas', visible: true, order: 4 },
  { key: 'footer_notes', visible: true, order: 5 },
  { key: 'floating_bottom_bar', visible: true, order: 6 },
];

export const DEFAULT_BANK_PAYMENT_METHODS: BankPaymentMethodConfig[] = [
  {
    id: 'cih_bank',
    name: 'CIH Bank',
    shortLabel: 'CIH',
    accountHolder: CIH_BANK_DETAILS.accountHolder,
    rib: CIH_BANK_DETAILS.accountNumber,
    qrImageUrl: CIH_QR_IMAGE_SRC,
    note: 'تحويل فوري مجاني عبر تطبيق CIH Mobile • امسح رمز QR أو انسخ رقم الحساب',
    enabled: true,
  },
];

export const BANK_QUICK_PRESETS: Array<{
  idPrefix: string;
  name: string;
  shortLabel: string;
  note: string;
}> = [
  {
    idPrefix: 'attijariwafa',
    name: 'Attijariwafa Bank',
    shortLabel: 'AWB',
    note: 'تحويل بنكي عبر Attijari Mobile أو وكالة بنكية',
  },
  {
    idPrefix: 'bmce_boa',
    name: 'Bank of Africa (BMCE)',
    shortLabel: 'BOA',
    note: 'تحويل بنكي عبر BMCE Direct / Bank of Africa',
  },
  {
    idPrefix: 'credit_agricole',
    name: 'Crédit Agricole du Maroc',
    shortLabel: 'CAM',
    note: 'تحويل بنكي عبر CAM Online',
  },
  {
    idPrefix: 'banque_populaire',
    name: 'Banque Populaire',
    shortLabel: 'BP',
    note: 'تحويل بنكي عبر Chaabi Net / Pocket Bank',
  },
  {
    idPrefix: 'al_barid_bank',
    name: 'Al Barid Bank',
    shortLabel: 'ABB',
    note: 'تحويل بنكي عبر Barid Bank Mobile',
  },
];

const DEFAULT_ENABLED_SOCIAL_PLATFORMS = new Set<string>([
  'instagram',
  'facebook',
  'whatsapp',
]);

export interface SocialPresetFillOptions {
  phoneDisplay?: string;
  whatsappDigits?: string;
  instagramHandle?: string;
  instagramUrl?: string;
  facebookHandle?: string;
  facebookUrl?: string;
  tiktokHandle?: string;
  tiktokUrl?: string;
  mapsUrl?: string;
  googleReviewUrl?: string;
}

function resolvePresetDefaultHandle(
  preset: SocialPlatformPreset,
  options?: SocialPresetFillOptions
): string {
  if (preset.platform === 'whatsapp' || preset.platform === 'phone') {
    return (options?.phoneDisplay || '').trim() || '+212 6 35 39 25 03';
  }
  if (preset.platform === 'instagram') {
    return (options?.instagramHandle || '').trim() || preset.defaultHandle;
  }
  if (preset.platform === 'facebook') {
    return (options?.facebookHandle || '').trim() || preset.defaultHandle;
  }
  if (preset.platform === 'tiktok') {
    return (options?.tiktokHandle || '').trim() || preset.defaultHandle;
  }
  return preset.defaultHandle;
}

function resolvePresetDefaultUrl(
  preset: SocialPlatformPreset,
  options?: SocialPresetFillOptions
): string {
  const waDigits = (options?.whatsappDigits || SALON_INFO.whatsappNumber).replace(/\D/g, '');
  if (preset.platform === 'whatsapp') {
    return waDigits.length >= 8 ? `https://wa.me/${waDigits}` : 'https://wa.me/212635392503';
  }
  if (preset.platform === 'phone') {
    return `tel:+${waDigits.length >= 8 ? waDigits : SALON_INFO.whatsappNumber}`;
  }
  if (preset.platform === 'maps') {
    const m = (options?.mapsUrl || '').trim();
    return m.startsWith('https://') ? m : SALON_INFO.googleMapsDirectionsUrl;
  }
  if (preset.platform === 'review') {
    const r = (options?.googleReviewUrl || '').trim();
    return r.startsWith('https://') ? r : SALON_INFO.social.googleReviewUrl;
  }
  if (preset.platform === 'instagram') {
    const u = (options?.instagramUrl || '').trim();
    return u && isSafeSocialHrefInternal(u) ? u : preset.defaultUrl;
  }
  if (preset.platform === 'facebook') {
    const u = (options?.facebookUrl || '').trim();
    return u && isSafeSocialHrefInternal(u) ? u : preset.defaultUrl;
  }
  if (preset.platform === 'tiktok') {
    const u = (options?.tiktokUrl || '').trim();
    return u && isSafeSocialHrefInternal(u) ? u : preset.defaultUrl;
  }
  return preset.defaultUrl;
}

export function buildAllSocialLinksPresets(
  options?: SocialPresetFillOptions
): SocialLinkConfig[] {
  return SOCIAL_PLATFORM_PRESETS.slice(0, 16).map((preset) => {
    const url = resolvePresetDefaultUrl(preset, options);
    const handle = resolvePresetDefaultHandle(preset, options);
    const isDefaultEnabled =
      preset.platform === 'whatsapp'
        ? Boolean(url)
        : preset.platform === 'tiktok'
        ? Boolean((options?.tiktokUrl || '').trim())
        : DEFAULT_ENABLED_SOCIAL_PLATFORMS.has(preset.platform);

    return {
      id: sanitizeSocialId(preset.platform === 'x' ? 'x_twitter' : preset.platform, 'social'),
      platform: preset.platform,
      label: preset.platform === 'custom' ? 'Salon Boumlik' : preset.label,
      handle,
      url,
      enabled: isDefaultEnabled,
      includeQr: true,
    };
  });
}

export function fillAllSocialLinksWithPresets(
  currentLinks: SocialLinkConfig[],
  options?: SocialPresetFillOptions
): SocialLinkConfig[] {
  const seenIds = new Set<string>();
  const existingPlatforms = new Set<string>();
  const filled: SocialLinkConfig[] = [];

  for (const entry of currentLinks.slice(0, 24)) {
    const platformKey = String(entry.platform || 'custom').trim().toLowerCase() || 'custom';
    existingPlatforms.add(platformKey);
    const preset = getSocialPlatformPreset(platformKey);
    const baseId = sanitizeSocialId(entry.id || platformKey, platformKey);
    let nextId = baseId;
    let counter = 2;
    while (seenIds.has(nextId)) {
      nextId = `${baseId.slice(0, 34)}_${counter++}`;
    }
    seenIds.add(nextId);

    const rawLabel = (entry.label || '').trim();
    const nextLabel =
      platformKey === 'custom' &&
      (!rawLabel ||
        rawLabel === 'رابط جديد' ||
        rawLabel === 'Nouveau lien' ||
        rawLabel === 'Custom Link')
        ? 'Salon Boumlik'
        : rawLabel || preset?.label || platformKey;

    const defaultHandle = preset ? resolvePresetDefaultHandle(preset, options) : 'SalonBoumlik';
    const defaultUrl = preset
      ? resolvePresetDefaultUrl(preset, options)
      : 'https://www.salonboumlik.com';

    const clean: SocialLinkConfig = {
      id: nextId,
      platform: platformKey,
      label: nextLabel,
      handle: (entry.handle || '').trim() || defaultHandle,
      url: (entry.url || '').trim() || defaultUrl,
      enabled: typeof entry.enabled === 'boolean' ? entry.enabled : false,
      includeQr: typeof entry.includeQr === 'boolean' ? entry.includeQr : true,
    };
    if (entry.iconUrl) {
      clean.iconUrl = entry.iconUrl;
    }
    filled.push(clean);
  }

  for (const preset of SOCIAL_PLATFORM_PRESETS) {
    if (filled.length >= 16) break;
    if (existingPlatforms.has(preset.platform)) continue;
    let nextId = sanitizeSocialId(
      preset.platform === 'x' ? 'x_twitter' : preset.platform,
      'social'
    );
    let counter = 2;
    while (seenIds.has(nextId)) {
      nextId = `${(preset.platform === 'x' ? 'x_twitter' : preset.platform).slice(0, 34)}_${counter++}`;
    }
    seenIds.add(nextId);
    existingPlatforms.add(preset.platform);

    filled.push({
      id: nextId,
      platform: preset.platform,
      label: preset.platform === 'custom' ? 'Salon Boumlik' : preset.label,
      handle: resolvePresetDefaultHandle(preset, options),
      url: resolvePresetDefaultUrl(preset, options),
      enabled: DEFAULT_ENABLED_SOCIAL_PLATFORMS.has(preset.platform) && currentLinks.length === 0,
      includeQr: true,
    });
  }

  return filled;
}

export const DEFAULT_SOCIAL_LINKS: SocialLinkConfig[] = buildAllSocialLinksPresets();

export const DEFAULT_SITE_BRAND_CONFIG: SiteBrandConfig = {
  id: SITE_BRAND_DOC_ID,
  siteLogoUrl: OFFICIAL_SALON_BOUMLIK_BRAND_ASSETS.officialLogoTransparentPng,
  printEmblemUrl: OFFICIAL_SALON_BOUMLIK_BRAND_ASSETS.officialBarberPolePng,
  brandNameAr: SALON_INFO.name.ar,
  brandNameFr: SALON_INFO.name.fr,
  locationTagAr: 'صالون بومليك • تارودانت',
  locationTagFr: 'TAROUDANT • SALON BOUMLIK',
  sloganAr: SALON_INFO.slogan.ar,
  sloganFr: SALON_INFO.slogan.fr,
  heroSubcopyAr: SALON_INFO.tagline.ar,
  heroSubcopyFr: SALON_INFO.tagline.fr,
  footerNoteAr: 'صالون حلاقة وعناية متكاملة مخصص للرجال في تارودانت.',
  footerNoteFr: 'Salon de coiffure et barbier exclusivement masculin à Taroudant.',
  defaultTheme: 'light_luxury',
  sections: DEFAULT_HOME_SECTIONS.map((s) => ({ ...s })),
  phoneDisplay: '+212 6 35 39 25 03',
  whatsappDigits: SALON_INFO.whatsappNumber,
  instagramHandle: SALON_INFO.social.instagramHandle,
  instagramUrl: SALON_INFO.social.instagram,
  tiktokHandle: '',
  tiktokUrl: '',
  facebookHandle: SALON_INFO.social.facebookHandle,
  facebookUrl: SALON_INFO.social.facebook,
  mapsUrl: SALON_INFO.googleMapsDirectionsUrl,
  googleReviewUrl: SALON_INFO.social.googleReviewUrl,
  wifiSsid: SALON_INFO.media.wifiSsid,
  wifiPassword: SALON_INFO.media.wifiPassword,
  wifiSecurity: 'WPA',
  cihAccountHolder: CIH_BANK_DETAILS.accountHolder,
  cihAccountNumber: CIH_BANK_DETAILS.accountNumber,
  cihQrImageUrl: CIH_QR_IMAGE_SRC,
  cihQrPayload: '',
  banks: DEFAULT_BANK_PAYMENT_METHODS.map((b) => ({ ...b })),
  printMenuBankId: 'cih_bank',
  socialLinks: DEFAULT_SOCIAL_LINKS.map((s) => ({ ...s })),
  updatedBy: 'default',
  updatedAt: '2026-01-01T00:00:00.000Z',
};

const VALID_SECTION_KEYS: HomeSectionKey[] = [
  'services_showcase',
  'packs',
  'loyalty_banner',
  'social_strip',
  'booking_ctas',
  'footer_notes',
  'floating_bottom_bar',
];

const PLACEHOLDER_PATTERNS = [
  /placeholder/i,
  /your[_-]?handle/i,
  /example\.com/i,
  /change[_-]?me/i,
  /todo/i,
  /xxx/i,
  /@username/i,
  /0000000000/,
];

export function isSafeMediaUrl(value: string): boolean {
  const trimmed = (value || '').trim();
  if (!trimmed || trimmed.length > 500 || /[\r\n]/.test(trimmed)) return false;
  if (/^data:/i.test(trimmed)) return false;
  return trimmed.startsWith('/') || trimmed.startsWith('https://');
}

function isSafeExternalUrl(value: string): boolean {
  if (!value) return true; // optional empty URL allowed
  return value.startsWith('https://') || value.startsWith('http://');
}

function clampString(value: unknown, maxLen: number, fallback = ''): string {
  if (typeof value !== 'string') return fallback;
  return value.trim().slice(0, maxLen);
}

function clampNonEmptyString(value: unknown, maxLen: number, fallback: string): string {
  if (typeof value !== 'string') return fallback;
  const cleaned = value.trim().slice(0, maxLen);
  return cleaned.length > 0 ? cleaned : fallback;
}

function hasForbiddenUrlScheme(value: string): boolean {
  return /^(?:data:|javascript:|vbscript:)/i.test(value) || /;base64,/i.test(value);
}

export function validateSiteBrandMediaAssets(
  draft: Pick<
    SiteBrandConfig,
    'siteLogoUrl' | 'printEmblemUrl' | 'cihQrImageUrl' | 'banks' | 'socialLinks'
  >
): { ok: true } | { ok: false; reason: 'base64' | 'oversized_url' | 'invalid_url' | 'missing_bank_qr'; fieldLabel: string } {
  const mediaFields: Array<{ label: string; value: string; required?: boolean }> = [
    { label: 'Site Logo URL', value: draft.siteLogoUrl || '' },
    { label: 'Print Emblem URL', value: draft.printEmblemUrl || '' },
    { label: 'CIH QR URL', value: draft.cihQrImageUrl || '' },
    ...(Array.isArray(draft.banks) && draft.banks.length > 0
      ? draft.banks.map((b, idx) => ({
          label: idx === 0 ? 'banks[0].qrImageUrl' : `Bank QR (${b?.name || b?.id || `bank_${idx}`})`,
          value: b?.qrImageUrl || '',
          required: idx === 0,
        }))
      : [{ label: 'banks[0].qrImageUrl', value: '', required: true }]),
    ...(Array.isArray(draft.socialLinks)
      ? draft.socialLinks.map((s) => ({
          label: `Social Icon (${s?.label || s?.platform || 'social'})`,
          value: s?.iconUrl || '',
        }))
      : []),
  ];

  for (const item of mediaFields) {
    const trimmed = item.value.trim();
    if (!trimmed) {
      if (item.required) {
        return { ok: false, reason: 'missing_bank_qr', fieldLabel: item.label };
      }
      continue;
    }
    if (/^data:/i.test(trimmed) || /;base64,/i.test(trimmed)) {
      return { ok: false, reason: 'base64', fieldLabel: item.label };
    }
    if (trimmed.length > 500) {
      return { ok: false, reason: 'oversized_url', fieldLabel: item.label };
    }
    if (/[\r\n]/.test(trimmed) || hasForbiddenUrlScheme(trimmed)) {
      return { ok: false, reason: 'invalid_url', fieldLabel: item.label };
    }
    if (!trimmed.startsWith('https://') && !trimmed.startsWith('/')) {
      return { ok: false, reason: 'invalid_url', fieldLabel: item.label };
    }
  }

  return { ok: true };
}

export function validateSiteBrandUrls(
  draft: Pick<
    SiteBrandConfig,
    | 'siteLogoUrl'
    | 'printEmblemUrl'
    | 'cihQrImageUrl'
    | 'mapsUrl'
    | 'googleReviewUrl'
    | 'instagramUrl'
    | 'tiktokUrl'
    | 'facebookUrl'
    | 'banks'
    | 'socialLinks'
    | 'sections'
  >,
  opts?: { requirePrimaryBankQr?: boolean }
): string[] {
  const issues: string[] = [];
  const requirePrimaryBankQr = opts?.requirePrimaryBankQr ?? true;

  const checkMedia = (label: string, val: unknown, required = false) => {
    const trimmed = typeof val === 'string' ? val.trim() : '';
    if (!trimmed) {
      if (required) issues.push(`${label} is required (https:// or /...)`);
      return;
    }
    if (trimmed.length > 500) {
      issues.push(`${label} exceeds 500 chars`);
      return;
    }
    if (/[\r\n]/.test(trimmed) || hasForbiddenUrlScheme(trimmed)) {
      issues.push(`${label} uses a forbidden URL scheme`);
      return;
    }
    if (!trimmed.startsWith('https://') && !trimmed.startsWith('/')) {
      issues.push(`${label} must start with https:// or /`);
    }
  };

  const checkExternal = (
    label: string,
    val: unknown,
    maxLen: number,
    allowRelativeOrContact = false,
    httpsOnly = false
  ) => {
    const trimmed = typeof val === 'string' ? val.trim() : '';
    if (!trimmed) return;
    if (trimmed.length > maxLen) {
      issues.push(`${label} exceeds ${maxLen} chars`);
      return;
    }
    if (/[\r\n]/.test(trimmed) || hasForbiddenUrlScheme(trimmed)) {
      issues.push(`${label} uses a forbidden URL scheme`);
      return;
    }
    if (httpsOnly) {
      if (!trimmed.startsWith('https://')) {
        issues.push(`${label} must start with https://`);
      }
      return;
    }
    const valid = allowRelativeOrContact
      ? trimmed.startsWith('https://') ||
        trimmed.startsWith('http://') ||
        trimmed.startsWith('/') ||
        trimmed.startsWith('tel:') ||
        trimmed.startsWith('mailto:')
      : trimmed.startsWith('https://') || trimmed.startsWith('http://');
    if (!valid) {
      issues.push(
        allowRelativeOrContact
          ? `${label} must be https://, http://, /, tel:, or mailto:`
          : `${label} must start with https:// or http://`
      );
    }
  };

  checkMedia('siteLogoUrl', draft.siteLogoUrl);
  checkMedia('printEmblemUrl', draft.printEmblemUrl);
  checkMedia('cihQrImageUrl', draft.cihQrImageUrl);
  checkExternal('mapsUrl', draft.mapsUrl, 500, false, true);
  checkExternal('googleReviewUrl', draft.googleReviewUrl, 500, false, true);
  checkExternal('instagramUrl', draft.instagramUrl, 300);
  checkExternal('tiktokUrl', draft.tiktokUrl, 300);
  checkExternal('facebookUrl', draft.facebookUrl, 300);

  if (!Array.isArray(draft.banks) || draft.banks.length === 0) {
    if (requirePrimaryBankQr) {
      issues.push('banks[0].qrImageUrl is required (at least one bank must be configured)');
    }
  } else {
    draft.banks.forEach((b, idx) => {
      checkMedia(
        idx === 0 ? 'banks[0].qrImageUrl' : `banks[${idx}].qrImageUrl`,
        b?.qrImageUrl,
        idx === 0 && requirePrimaryBankQr
      );
    });
  }

  if (Array.isArray(draft.socialLinks)) {
    draft.socialLinks.forEach((s, idx) => {
      checkExternal(`socialLinks[${idx}].url`, s?.url, 500, true);
      checkMedia(`socialLinks[${idx}].iconUrl`, s?.iconUrl, false);
    });
  }

  if (Array.isArray(draft.sections)) {
    draft.sections.forEach((sec, idx) => {
      checkExternal(`sections[${idx}].ctaUrl`, sec?.ctaUrl, 300, true);
    });
  }

  return issues;
}

function stripUndefinedDeep<T>(value: T): T {
  if (Array.isArray(value)) {
    return value
      .filter((item) => item !== undefined)
      .map((item) => stripUndefinedDeep(item)) as unknown as T;
  }
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v === undefined) continue;
      out[k] = stripUndefinedDeep(v);
    }
    return out as T;
  }
  return value;
}

function stripForbiddenYear(value: string, fallback: string): string {
  if (!value) return fallback;
  const cleaned = value
    .replace(/\s*[•·|-]?\s*(?:EST\.?|SEIT|创立于|स्था\.?)\s*2016/gi, '')
    .trim();
  return cleaned || fallback;
}

export function isSafeSectionLinkUrl(value: string): boolean {
  const trimmed = (value || '').trim();
  if (!trimmed) return true;
  if (trimmed.length > 300) return false;
  if (/^(?:data:|javascript:|vbscript:)/i.test(trimmed)) return false;
  return (
    trimmed.startsWith('/') ||
    trimmed.startsWith('https://') ||
    trimmed.startsWith('http://')
  );
}

export const DEFAULT_SECTION_COPY_HINTS: Record<HomeSectionKey, SectionCopyHints> = {
  services_showcase: {
    titleAr: 'الخدمات والأثمنة',
    titleFr: 'Services & Tarifs',
    subtitleAr: 'قصات رجالية، تدريج دقيق، لحية وعناية بالبشرة بأثمنة واضحة.',
    subtitleFr: 'Coupes, dégradés, taille de barbe et soins avec tarifs transparents.',
    badgeAr: 'ابتداءً من 30 درهم مغربي (MAD)',
    badgeFr: 'À partir de 30 MAD (Dirham)',
    ctaLabelAr: 'تصفح اللائحة',
    ctaLabelFr: 'Voir les tarifs',
    ctaUrlPlaceholder: '/services',
    showTitle: true,
    showSubtitle: true,
    showBadge: true,
    showCtaLabel: true,
    showCtaUrl: true,
  },
  packs: {
    titleAr: 'ساعات العمل الأسبوعية',
    titleFr: "Horaires d'ouverture",
    subtitleAr: 'الثلاثاء – الأحد: 11:00 – 13:00 · 16:00 – 22:00',
    subtitleFr: 'Mar – Dim : 11:00 – 13:00 · 16:00 – 22:00',
    badgeAr: 'باقات وعروض',
    badgeFr: 'Packs & Résumé',
    ctaLabelAr: 'احجز موعدك الآن',
    ctaLabelFr: 'Réserver un créneau',
    ctaUrlPlaceholder: '/booking',
    showTitle: true,
    showSubtitle: true,
    showBadge: true,
    showCtaLabel: true,
    showCtaUrl: true,
  },
  loyalty_banner: {
    titleAr: 'برنامج الولاء',
    titleFr: 'Fidélité & Cadeaux',
    subtitleAr: 'نقاط مضمونة مع كل زيارة مؤكدة ومكافآت تبدأ بعد 5 زيارات.',
    subtitleFr: 'Cumulez des points à chaque visite et profitez de remises dès 5 visites.',
    badgeAr: '+3 إلى +22 نقطة / زيارة',
    badgeFr: '+3 à +22 pts / visite',
    ctaLabelAr: 'رصيد نقاطي',
    ctaLabelFr: 'Mes avantages',
    ctaUrlPlaceholder: '/loyalty',
    showTitle: true,
    showSubtitle: true,
    showBadge: true,
    showCtaLabel: true,
    showCtaUrl: true,
  },
  social_strip: {
    titleAr: 'مواقع التواصل:',
    titleFr: 'Réseaux sociaux :',
    subtitleAr: 'تابع أحدث قصات الصالون يومياً',
    subtitleFr: 'Suivez nos dernières coupes au quotidien',
    badgeAr: '@SalonBoumlik',
    badgeFr: '@SalonBoumlik',
    ctaLabelAr: 'متابعة',
    ctaLabelFr: 'Suivre',
    ctaUrlPlaceholder: 'https://instagram.com/salonboumlik',
    showTitle: true,
    showSubtitle: true,
    showBadge: false,
    showCtaLabel: false,
    showCtaUrl: false,
  },
  booking_ctas: {
    titleAr: 'حجز المواعيد السريع',
    titleFr: 'Réservation rapide',
    subtitleAr: 'اختر الحلاق والوقت المناسب بدون انتظار طويل.',
    subtitleFr: 'Choisissez votre barbier et votre créneau sans attente.',
    badgeAr: 'حجز فوري ومؤكّد',
    badgeFr: 'Confirmation rapide',
    ctaLabelAr: 'احجز موعد',
    ctaLabelFr: 'Réserver un rendez-vous',
    ctaUrlPlaceholder: '/booking',
    showTitle: false,
    showSubtitle: true,
    showBadge: true,
    showCtaLabel: true,
    showCtaUrl: true,
  },
  footer_notes: {
    titleAr: 'صالون بومليك • تارودانت',
    titleFr: 'Salon Boumlik • Taroudant',
    subtitleAr: 'صالون حلاقة وعناية متكاملة مخصص للرجال في تارودانت.',
    subtitleFr: 'Salon de coiffure et barbier exclusivement masculin à Taroudant.',
    badgeAr: '',
    badgeFr: '',
    ctaLabelAr: '',
    ctaLabelFr: '',
    ctaUrlPlaceholder: '/about',
    showTitle: true,
    showSubtitle: true,
    showBadge: false,
    showCtaLabel: false,
    showCtaUrl: false,
  },
  floating_bottom_bar: {
    titleAr: 'الشريط السفلي السريع',
    titleFr: 'Barre rapide mobile',
    subtitleAr: 'يظهر في الصفحة الرئيسية على الهاتف فقط.',
    subtitleFr: 'Visible sur mobile depuis la page d’accueil uniquement.',
    badgeAr: 'تتبع',
    badgeFr: 'Suivi',
    ctaLabelAr: 'احجز الآن',
    ctaLabelFr: 'Réserver',
    ctaUrlPlaceholder: '/booking',
    showTitle: false,
    showSubtitle: false,
    showBadge: true,
    showCtaLabel: true,
    showCtaUrl: false,
  },
};

function sanitizeSectionItem(
  obj: Partial<HomeSectionConfigItem>,
  fallbackOrder: number
): HomeSectionConfigItem {
  const item: HomeSectionConfigItem = {
    key: obj.key as HomeSectionKey,
    visible: typeof obj.visible === 'boolean' ? obj.visible : true,
    order:
      typeof obj.order === 'number' && Number.isFinite(obj.order)
        ? Math.max(0, Math.min(20, Math.round(obj.order)))
        : fallbackOrder,
  };

  const titleAr = clampString(obj.titleAr, 100, '');
  const titleFr = clampString(obj.titleFr, 100, '');
  const subtitleAr = clampString(obj.subtitleAr, 240, '');
  const subtitleFr = clampString(obj.subtitleFr, 240, '');
  const badgeAr = clampString(obj.badgeAr, 60, '');
  const badgeFr = clampString(obj.badgeFr, 60, '');
  const ctaLabelAr = clampString(obj.ctaLabelAr, 60, '');
  const ctaLabelFr = clampString(obj.ctaLabelFr, 60, '');
  const rawCtaUrl = clampString(obj.ctaUrl, 300, '');

  if (titleAr) item.titleAr = titleAr;
  if (titleFr) item.titleFr = titleFr;
  if (subtitleAr) item.subtitleAr = subtitleAr;
  if (subtitleFr) item.subtitleFr = subtitleFr;
  if (badgeAr) item.badgeAr = badgeAr;
  if (badgeFr) item.badgeFr = badgeFr;
  if (ctaLabelAr) item.ctaLabelAr = ctaLabelAr;
  if (ctaLabelFr) item.ctaLabelFr = ctaLabelFr;
  if (rawCtaUrl && isSafeSectionLinkUrl(rawCtaUrl)) item.ctaUrl = rawCtaUrl;

  if (obj.translations && typeof obj.translations === 'object') {
    const cleanTranslations: SectionTranslationsMap = {};
    const fields: SectionFieldKey[] = ['title', 'subtitle', 'badge', 'ctaLabel'];
    const rawTranslations = obj.translations as Record<string, unknown>;
    for (const locale of SECONDARY_SECTION_LANGUAGES) {
      const localeBucket = rawTranslations[locale];
      if (!localeBucket || typeof localeBucket !== 'object') continue;
      const bucketRecord = localeBucket as Record<string, unknown>;
      const cleanBucket: Partial<Record<SectionFieldKey, string>> = {};
      for (const field of fields) {
        const clamped = clampString(bucketRecord[field], SECTION_FIELD_MAX_LENGTH[field], '');
        if (clamped) {
          cleanBucket[field] = clamped;
        }
      }
      if (Object.keys(cleanBucket).length > 0) {
        cleanTranslations[locale] = cleanBucket;
      }
    }
    if (Object.keys(cleanTranslations).length > 0) {
      item.translations = cleanTranslations;
    }
  }

  const autoTranslatedAt = clampString(obj.autoTranslatedAt, 64, '');
  if (autoTranslatedAt) item.autoTranslatedAt = autoTranslatedAt;

  const translationSourceHash = clampString(obj.translationSourceHash, 64, '');
  if (translationSourceHash) item.translationSourceHash = translationSourceHash;

  if (Array.isArray(obj.manualLocales) && obj.manualLocales.length > 0) {
    const deduped = Array.from(
      new Set(
        obj.manualLocales.filter((loc): loc is SecondarySectionLang =>
          isSecondarySectionLang(loc)
        )
      )
    ).slice(0, 7);
    if (deduped.length > 0) {
      item.manualLocales = deduped;
    }
  }

  return item;
}

export function hasSectionCustomCopy(item?: HomeSectionConfigItem): boolean {
  if (!item) return false;
  const hasTranslations =
    Boolean(item.translations) &&
    SECONDARY_SECTION_LANGUAGES.some((locale) => {
      const bucket = item.translations?.[locale];
      if (!bucket) return false;
      return Boolean(
        bucket.title?.trim() ||
          bucket.subtitle?.trim() ||
          bucket.badge?.trim() ||
          bucket.ctaLabel?.trim()
      );
    });
  return Boolean(
    item.titleAr?.trim() ||
      item.titleFr?.trim() ||
      item.subtitleAr?.trim() ||
      item.subtitleFr?.trim() ||
      item.badgeAr?.trim() ||
      item.badgeFr?.trim() ||
      item.ctaLabelAr?.trim() ||
      item.ctaLabelFr?.trim() ||
      item.ctaUrl?.trim() ||
      hasTranslations
  );
}

export function normalizeHomeSections(raw: unknown): HomeSectionConfigItem[] {
  const byKey = new Map<HomeSectionKey, HomeSectionConfigItem>();
  if (Array.isArray(raw)) {
    raw.forEach((item, idx) => {
      if (!item || typeof item !== 'object') return;
      const obj = item as Partial<HomeSectionConfigItem>;
      if (!obj.key || !VALID_SECTION_KEYS.includes(obj.key)) return;
      byKey.set(obj.key, sanitizeSectionItem(obj, idx));
    });
  }

  const merged = DEFAULT_HOME_SECTIONS.map((def, idx) => {
    const existing = byKey.get(def.key);
    return existing ? { ...existing } : { ...def, order: idx };
  });

  merged.sort((a, b) => a.order - b.order);
  return merged.map((item, idx) => ({ ...item, order: idx }));
}

export function sanitizeBankId(raw: string, fallback = 'bank'): string {
  const cleaned = (raw || '')
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 40);
  if (cleaned.length >= 2) return cleaned;
  return `${fallback}_${Date.now().toString(36).slice(-4)}`.slice(0, 40);
}

export function normalizeBankPaymentMethods(
  raw: unknown,
  legacyCih: { holder: string; rib: string; qrImageUrl: string }
): BankPaymentMethodConfig[] {
  const seedCih = (): BankPaymentMethodConfig => ({
    id: 'cih_bank',
    name: 'CIH Bank',
    shortLabel: 'CIH',
    accountHolder: legacyCih.holder || CIH_BANK_DETAILS.accountHolder,
    rib: legacyCih.rib || CIH_BANK_DETAILS.accountNumber,
    qrImageUrl: isSafeMediaUrl(legacyCih.qrImageUrl) ? legacyCih.qrImageUrl : CIH_QR_IMAGE_SRC,
    note: DEFAULT_BANK_PAYMENT_METHODS[0].note,
    enabled: true,
  });

  if (!Array.isArray(raw) || raw.length === 0) {
    return [seedCih()];
  }

  const seenIds = new Set<string>();
  const normalized: BankPaymentMethodConfig[] = [];

  for (let i = 0; i < Math.min(raw.length, 12); i++) {
    const entry = raw[i];
    if (!entry || typeof entry !== 'object') continue;
    const obj = entry as Partial<BankPaymentMethodConfig>;
    let id = sanitizeBankId(typeof obj.id === 'string' ? obj.id : `bank_${i + 1}`, `bank_${i + 1}`);
    while (seenIds.has(id)) {
      id = `${id.slice(0, 35)}_${i + 1}`;
    }
    seenIds.add(id);

    const name = clampString(obj.name, 80, '');
    if (!name) continue;
    const shortLabel = clampString(obj.shortLabel, 32, name.slice(0, 4).toUpperCase());
    const accountHolder = clampString(obj.accountHolder, 100, legacyCih.holder || CIH_BANK_DETAILS.accountHolder);
    const rib = clampString(obj.rib, 48, '');
    const rawQr = clampString(obj.qrImageUrl, 500, '');
    const qrImageUrl =
      rawQr && isSafeMediaUrl(rawQr)
        ? rawQr
        : id === 'cih_bank'
        ? CIH_QR_IMAGE_SRC
        : '';
    const note = clampString(obj.note, 180, '');

    const clean: BankPaymentMethodConfig = {
      id,
      name,
      shortLabel,
      accountHolder,
      rib,
      qrImageUrl,
      enabled: typeof obj.enabled === 'boolean' ? obj.enabled : true,
    };
    if (note) clean.note = note;
    normalized.push(clean);
  }

  return normalized.length > 0 ? normalized : [seedCih()];
}

export function getEnabledBanks(config: SiteBrandConfig): BankPaymentMethodConfig[] {
  const list = Array.isArray(config.banks) && config.banks.length > 0
    ? config.banks
    : DEFAULT_BANK_PAYMENT_METHODS;
  const enabled = list.filter((b) => b.enabled !== false);
  return enabled.length > 0 ? enabled : [list[0]];
}

export function resolvePrintMenuBank(
  config: SiteBrandConfig,
  preferredBankId?: string
): BankPaymentMethodConfig {
  const enabled = getEnabledBanks(config);
  const targetId = (preferredBankId || config.printMenuBankId || '').trim();
  if (targetId) {
    const matched = enabled.find((b) => b.id === targetId);
    if (matched) return matched;
  }
  return enabled[0] || DEFAULT_BANK_PAYMENT_METHODS[0];
}

export function sanitizeSocialId(raw: string, fallback = 'social'): string {
  const cleaned = (raw || '')
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 40);
  if (cleaned.length >= 2) return cleaned;
  return `${fallback}_${Date.now().toString(36).slice(-4)}`.slice(0, 40);
}

function isSafeSocialHrefInternal(value: string): boolean {
  const trimmed = (value || '').trim();
  if (!trimmed) return true;
  if (trimmed.length > 500) return false;
  if (/^(?:data:|javascript:|vbscript:)/i.test(trimmed)) return false;
  return (
    trimmed.startsWith('https://') ||
    trimmed.startsWith('http://') ||
    trimmed.startsWith('tel:') ||
    trimmed.startsWith('mailto:') ||
    trimmed.startsWith('/')
  );
}

export function normalizeSocialLinks(
  raw: unknown,
  legacy: SocialPresetFillOptions
): SocialLinkConfig[] {
  const seedAll = (): SocialLinkConfig[] => buildAllSocialLinksPresets(legacy);

  if (!Array.isArray(raw) || raw.length === 0) {
    return seedAll();
  }

  const seenIds = new Set<string>();
  const normalized: SocialLinkConfig[] = [];

  for (let i = 0; i < Math.min(raw.length, 24); i++) {
    const entry = raw[i];
    if (!entry || typeof entry !== 'object') continue;
    const obj = entry as Partial<SocialLinkConfig>;
    let id = sanitizeSocialId(
      typeof obj.id === 'string' ? obj.id : `social_${i + 1}`,
      `social_${i + 1}`
    );
    while (seenIds.has(id)) {
      id = `${id.slice(0, 35)}_${i + 1}`;
    }
    seenIds.add(id);

    const platform = clampString(obj.platform, 32, 'custom').toLowerCase() || 'custom';
    const label = clampString(obj.label, 48, platform);
    const handle = clampString(obj.handle, 80, '');
    const rawUrl = clampString(obj.url, 500, '');
    const url = isSafeSocialHrefInternal(rawUrl) ? rawUrl : '';
    const rawIconUrl = clampString(obj.iconUrl, 500, '');
    const iconUrl = rawIconUrl && isSafeMediaUrl(rawIconUrl) ? rawIconUrl : '';

    const clean: SocialLinkConfig = {
      id,
      platform,
      label: label || platform,
      handle,
      url,
      enabled: typeof obj.enabled === 'boolean' ? obj.enabled : true,
      includeQr: typeof obj.includeQr === 'boolean' ? obj.includeQr : true,
    };
    if (iconUrl) clean.iconUrl = iconUrl;
    normalized.push(clean);
  }

  if (normalized.length === 0) {
    return seedAll();
  }

  // Upgrade legacy 4-link saved docs (Instagram/Facebook/WhatsApp/TikTok) to all 16 pre-populated platforms
  const legacyPlatforms = new Set(['instagram', 'facebook', 'whatsapp', 'tiktok']);
  if (
    normalized.length <= 4 &&
    normalized.every((entry) => legacyPlatforms.has(entry.platform))
  ) {
    return fillAllSocialLinksWithPresets(normalized, legacy);
  }

  return normalized;
}

export function getEnabledSocialLinks(config: SiteBrandConfig): SocialLinkConfig[] {
  const list =
    Array.isArray(config.socialLinks) && config.socialLinks.length > 0
      ? config.socialLinks
      : DEFAULT_SOCIAL_LINKS;
  return list.filter((s) => s.enabled !== false && (Boolean(s.url?.trim()) || Boolean(s.handle?.trim())));
}

export function getQrSocialLinks(config: SiteBrandConfig): SocialLinkConfig[] {
  return getEnabledSocialLinks(config).filter(
    (s) => s.includeQr !== false && Boolean(s.url?.trim())
  );
}

export function normalizeSiteBrandConfig(raw: unknown): SiteBrandConfig {
  if (!raw || typeof raw !== 'object') {
    return {
      ...DEFAULT_SITE_BRAND_CONFIG,
      sections: DEFAULT_HOME_SECTIONS.map((s) => ({ ...s })),
      banks: DEFAULT_BANK_PAYMENT_METHODS.map((b) => ({ ...b })),
      socialLinks: DEFAULT_SOCIAL_LINKS.map((s) => ({ ...s })),
    };
  }
  const data = raw as Partial<SiteBrandConfig>;
  const rawLogo = clampString(data.siteLogoUrl, 500, DEFAULT_SITE_BRAND_CONFIG.siteLogoUrl);
  const rawEmblem = clampString(
    data.printEmblemUrl,
    500,
    DEFAULT_SITE_BRAND_CONFIG.printEmblemUrl
  );
  const rawCihQr = clampString(data.cihQrImageUrl, 500, DEFAULT_SITE_BRAND_CONFIG.cihQrImageUrl);

  const rawMaps = clampString(data.mapsUrl, 500, DEFAULT_SITE_BRAND_CONFIG.mapsUrl);
  const rawReview = clampString(
    data.googleReviewUrl,
    500,
    DEFAULT_SITE_BRAND_CONFIG.googleReviewUrl
  );
  const rawIgUrl = clampString(data.instagramUrl, 300, DEFAULT_SITE_BRAND_CONFIG.instagramUrl);
  const rawTtUrl = clampString(data.tiktokUrl, 300, '');
  const rawFbUrl = clampString(data.facebookUrl, 300, DEFAULT_SITE_BRAND_CONFIG.facebookUrl);

  const wifiSecurity: WifiSecurityMode =
    data.wifiSecurity === 'WEP' || data.wifiSecurity === 'nopass' ? data.wifiSecurity : 'WPA';
  const defaultTheme: SiteBrandDefaultTheme =
    data.defaultTheme === 'dark_gold' ? 'dark_gold' : 'light_luxury';

  const normalizedCihHolder = clampString(
    data.cihAccountHolder,
    100,
    DEFAULT_SITE_BRAND_CONFIG.cihAccountHolder
  );
  const normalizedCihRib = clampString(
    data.cihAccountNumber,
    48,
    DEFAULT_SITE_BRAND_CONFIG.cihAccountNumber
  );
  const normalizedCihQr = isSafeMediaUrl(rawCihQr)
    ? rawCihQr
    : DEFAULT_SITE_BRAND_CONFIG.cihQrImageUrl;

  const banks = normalizeBankPaymentMethods(data.banks, {
    holder: normalizedCihHolder,
    rib: normalizedCihRib,
    qrImageUrl: normalizedCihQr,
  });

  const cihEntry = banks.find((b) => b.id === 'cih_bank') || banks[0];
  const rawPrintBankId = clampString(data.printMenuBankId, 40, '');
  const validPrintBankId =
    banks.find((b) => b.id === rawPrintBankId && b.enabled)?.id ||
    banks.find((b) => b.enabled)?.id ||
    banks[0]?.id ||
    'cih_bank';

  const normalizedPhone = clampString(data.phoneDisplay, 40, DEFAULT_SITE_BRAND_CONFIG.phoneDisplay);
  const normalizedWaDigits = clampString(
    data.whatsappDigits,
    24,
    DEFAULT_SITE_BRAND_CONFIG.whatsappDigits
  ).replace(/\D/g, '');
  const legacyIgHandle = clampString(
    data.instagramHandle,
    80,
    DEFAULT_SITE_BRAND_CONFIG.instagramHandle
  );
  const legacyIgUrl = isSafeExternalUrl(rawIgUrl) ? rawIgUrl : DEFAULT_SITE_BRAND_CONFIG.instagramUrl;
  const legacyTtHandle = clampString(data.tiktokHandle, 80, '');
  const legacyTtUrl = isSafeExternalUrl(rawTtUrl) ? rawTtUrl : '';
  const legacyFbHandle = clampString(
    data.facebookHandle,
    80,
    DEFAULT_SITE_BRAND_CONFIG.facebookHandle
  );
  const legacyFbUrl = isSafeExternalUrl(rawFbUrl) ? rawFbUrl : DEFAULT_SITE_BRAND_CONFIG.facebookUrl;

  const normalizedMapsUrl = rawMaps.startsWith('https://')
    ? rawMaps
    : DEFAULT_SITE_BRAND_CONFIG.mapsUrl;
  const normalizedReviewUrl = rawReview.startsWith('https://')
    ? rawReview
    : DEFAULT_SITE_BRAND_CONFIG.googleReviewUrl;

  const socialLinks = normalizeSocialLinks(data.socialLinks, {
    phoneDisplay: normalizedPhone,
    whatsappDigits: normalizedWaDigits,
    instagramHandle: legacyIgHandle,
    instagramUrl: legacyIgUrl,
    facebookHandle: legacyFbHandle,
    facebookUrl: legacyFbUrl,
    tiktokHandle: legacyTtHandle,
    tiktokUrl: legacyTtUrl,
    mapsUrl: normalizedMapsUrl,
    googleReviewUrl: normalizedReviewUrl,
  });

  const igEntry = socialLinks.find((s) => s.platform === 'instagram');
  const fbEntry = socialLinks.find((s) => s.platform === 'facebook');
  const ttEntry = socialLinks.find((s) => s.platform === 'tiktok');

  return {
    id: SITE_BRAND_DOC_ID,
    siteLogoUrl: isSafeMediaUrl(rawLogo) ? rawLogo : DEFAULT_SITE_BRAND_CONFIG.siteLogoUrl,
    printEmblemUrl: isSafeMediaUrl(rawEmblem)
      ? rawEmblem
      : DEFAULT_SITE_BRAND_CONFIG.printEmblemUrl,
    brandNameAr: clampNonEmptyString(data.brandNameAr, 80, DEFAULT_SITE_BRAND_CONFIG.brandNameAr),
    brandNameFr: clampNonEmptyString(data.brandNameFr, 80, DEFAULT_SITE_BRAND_CONFIG.brandNameFr),
    locationTagAr: stripForbiddenYear(
      clampString(data.locationTagAr, 80, DEFAULT_SITE_BRAND_CONFIG.locationTagAr),
      DEFAULT_SITE_BRAND_CONFIG.locationTagAr
    ),
    locationTagFr: stripForbiddenYear(
      clampString(data.locationTagFr, 80, DEFAULT_SITE_BRAND_CONFIG.locationTagFr),
      DEFAULT_SITE_BRAND_CONFIG.locationTagFr
    ),
    sloganAr: clampString(data.sloganAr, 160, DEFAULT_SITE_BRAND_CONFIG.sloganAr),
    sloganFr: clampString(data.sloganFr, 160, DEFAULT_SITE_BRAND_CONFIG.sloganFr),
    heroSubcopyAr: clampString(data.heroSubcopyAr, 240, DEFAULT_SITE_BRAND_CONFIG.heroSubcopyAr),
    heroSubcopyFr: clampString(data.heroSubcopyFr, 240, DEFAULT_SITE_BRAND_CONFIG.heroSubcopyFr),
    footerNoteAr: clampString(data.footerNoteAr, 240, DEFAULT_SITE_BRAND_CONFIG.footerNoteAr),
    footerNoteFr: clampString(data.footerNoteFr, 240, DEFAULT_SITE_BRAND_CONFIG.footerNoteFr),
    defaultTheme,
    sections: normalizeHomeSections(data.sections),
    phoneDisplay: normalizedPhone,
    whatsappDigits: normalizedWaDigits,
    instagramHandle: igEntry ? igEntry.handle : legacyIgHandle,
    instagramUrl: (igEntry ? igEntry.url : legacyIgUrl).slice(0, 300),
    tiktokHandle: ttEntry ? (ttEntry.enabled ? ttEntry.handle : '') : legacyTtHandle,
    tiktokUrl: (ttEntry ? (ttEntry.enabled ? ttEntry.url : '') : legacyTtUrl).slice(0, 300),
    facebookHandle: fbEntry ? fbEntry.handle : legacyFbHandle,
    facebookUrl: (fbEntry ? fbEntry.url : legacyFbUrl).slice(0, 300),
    mapsUrl: rawMaps.startsWith('https://') ? rawMaps : DEFAULT_SITE_BRAND_CONFIG.mapsUrl,
    googleReviewUrl: rawReview.startsWith('https://')
      ? rawReview
      : DEFAULT_SITE_BRAND_CONFIG.googleReviewUrl,
    wifiSsid: clampString(data.wifiSsid, 64, ''),
    wifiPassword: clampString(data.wifiPassword, 64, ''),
    wifiSecurity,
    cihAccountHolder: cihEntry?.accountHolder || normalizedCihHolder,
    cihAccountNumber: cihEntry?.rib || normalizedCihRib,
    cihQrImageUrl: cihEntry?.qrImageUrl || normalizedCihQr,
    cihQrPayload: clampString(data.cihQrPayload, 500, ''),
    banks,
    printMenuBankId: validPrintBankId,
    socialLinks,
    updatedBy: clampNonEmptyString(data.updatedBy, 100, 'Hassan'),
    updatedAt: (() => {
      const candidate = clampString(data.updatedAt, 64, '');
      return candidate.length >= 10 ? candidate : new Date().toISOString();
    })(),
  };
}

export function saveSiteBrandDraftBackup(
  draft: SiteBrandConfig,
  meta: { pendingCloudSync: boolean; lastErrorCode?: string; lastErrorMessage?: string }
): void {
  try {
    const cleanConfig = stripUndefinedDeep(normalizeSiteBrandConfig(draft));
    const payload: SiteBrandDraftBackup = {
      config: cleanConfig,
      savedAt: new Date().toISOString(),
      pendingCloudSync: meta.pendingCloudSync,
      databaseId: FIRESTORE_DATABASE_ID,
      ...(meta.lastErrorCode ? { lastErrorCode: meta.lastErrorCode } : {}),
      ...(meta.lastErrorMessage ? { lastErrorMessage: meta.lastErrorMessage.slice(0, 240) } : {}),
    };
    safeStorageSet(SITE_BRAND_DRAFT_BACKUP_KEY, JSON.stringify(payload), 'local');
  } catch {
    // Ignore storage quota / private mode failures
  }
}

export function readSiteBrandDraftBackup(): SiteBrandDraftBackup | null {
  try {
    const raw = safeStorageGet(SITE_BRAND_DRAFT_BACKUP_KEY, 'local');
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SiteBrandDraftBackup>;
    if (!parsed || typeof parsed !== 'object' || !parsed.config) return null;
    return {
      config: normalizeSiteBrandConfig(parsed.config),
      savedAt: typeof parsed.savedAt === 'string' ? parsed.savedAt : new Date().toISOString(),
      pendingCloudSync: Boolean(parsed.pendingCloudSync),
      lastErrorCode: typeof parsed.lastErrorCode === 'string' ? parsed.lastErrorCode : undefined,
      lastErrorMessage:
        typeof parsed.lastErrorMessage === 'string' ? parsed.lastErrorMessage : undefined,
    };
  } catch {
    return null;
  }
}

export function clearSiteBrandDraftBackup(): void {
  safeStorageRemove(SITE_BRAND_DRAFT_BACKUP_KEY, 'local');
}

function readCachedConfigFromStorage(): SiteBrandConfig {
  try {
    const cached = readTtlCache<unknown>(SITE_BRAND_LOCAL_CACHE_KEY, SITE_BRAND_CACHE_TTL_MS);
    if (!cached.hit || !cached.value) return DEFAULT_SITE_BRAND_CONFIG;
    return normalizeSiteBrandConfig(cached.value);
  } catch {
    return DEFAULT_SITE_BRAND_CONFIG;
  }
}

function writeCachedConfigToStorage(config: SiteBrandConfig): void {
  writeTtlCache(SITE_BRAND_LOCAL_CACHE_KEY, config, SITE_BRAND_CACHE_TTL_MS);
}

export function getSiteBrandConfigWarnings(config: SiteBrandConfig): SiteBrandWarning[] {
  const warnings: SiteBrandWarning[] = [];
  const hasPlaceholder = (val: string) => PLACEHOLDER_PATTERNS.some((re) => re.test(val));

  const ttEntry = config.socialLinks.find((s) => s.platform === 'tiktok');
  if (ttEntry?.enabled) {
    if (!ttEntry.handle.trim() || !ttEntry.url.trim()) {
      warnings.push({
        id: 'tiktok_missing',
        field: 'TikTok',
        messageAr: 'حساب TikTok مفعّل لكنه غير مكتمل (أدخل المعرّف والرابط أو قم بإخفائه).',
        messageFr: 'Compte TikTok activé mais incomplet (saisissez le lien ou masquez-le).',
      });
    } else if (hasPlaceholder(ttEntry.handle) || hasPlaceholder(ttEntry.url)) {
      warnings.push({
        id: 'tiktok_placeholder',
        field: 'TikTok',
        messageAr: 'يبدو أن رابط أو معرف TikTok يحتوي على قيمة مؤقتة (placeholder).',
        messageFr: 'Le lien ou pseudo TikTok semble contenir une valeur temporaire.',
      });
    }
  }

  const enabledOtherSocials = config.socialLinks.filter(
    (s) => s.enabled && s.platform !== 'tiktok'
  );
  const hasEmptyEnabledSocial = enabledOtherSocials.some((s) => !s.url.trim());
  if (hasEmptyEnabledSocial) {
    warnings.push({
      id: 'enabled_social_url_missing',
      field: 'Socials',
      messageAr: 'يوجد رابط تواصل مفعّل بدون عنوان URL — أدخل الرابط أو قم بإخفائه.',
      messageFr: 'Un réseau activé n’a pas d’URL — renseignez-le ou masquez-le.',
    });
  }

  const hasEnabledSocialPlaceholder = enabledOtherSocials.some(
    (s) => hasPlaceholder(s.handle) || hasPlaceholder(s.url)
  );
  if (hasEnabledSocialPlaceholder) {
    warnings.push({
      id: 'social_placeholder',
      field: 'Socials',
      messageAr: 'توجد قيم مؤقتة (placeholder) في أحد روابط التواصل المفعّلة.',
      messageFr: 'Des valeurs temporaires subsistent dans un réseau activé.',
    });
  }

  if (!config.wifiSsid.trim()) {
    warnings.push({
      id: 'wifi_ssid_empty',
      field: 'Wi-Fi',
      messageAr: 'اسم شبكة Wi-Fi (SSID) فارغ حالياً.',
      messageFr: 'Le nom du réseau Wi-Fi (SSID) est vide.',
    });
  }

  if (config.wifiSecurity !== 'nopass' && !config.wifiPassword.trim()) {
    warnings.push({
      id: 'wifi_password_empty',
      field: 'Wi-Fi',
      messageAr: 'كلمة مرور Wi-Fi فارغة رغم تفعيل الحماية (WPA/WEP).',
      messageFr: 'Mot de passe Wi-Fi vide alors que la sécurité est activée.',
    });
  } else if (
    config.wifiSecurity !== 'nopass' &&
    (hasPlaceholder(config.wifiPassword) ||
      config.wifiPassword.trim().toLowerCase() === 'password' ||
      config.wifiPassword.trim() === '12345678')
  ) {
    warnings.push({
      id: 'wifi_password_placeholder',
      field: 'Wi-Fi',
      messageAr: 'تحذير: كلمة مرور Wi-Fi تبدو مؤقتة أو ضعيفة.',
      messageFr: 'Attention : le mot de passe Wi-Fi semble temporaire ou faible.',
    });
  }

  if (hasPlaceholder(config.cihQrImageUrl) || hasPlaceholder(config.cihQrPayload)) {
    warnings.push({
      id: 'cih_placeholder',
      field: 'CIH Bank',
      messageAr: 'تحذير: صورة أو بيانات QR الخاص ببنك CIH تحتوي على قيمة مؤقتة.',
      messageFr: 'Attention : le QR ou payload CIH Bank contient une valeur temporaire.',
    });
  }

  if (
    !config.cihAccountNumber.trim() ||
    config.cihAccountNumber.trim().length < 10 ||
    hasPlaceholder(config.cihAccountNumber)
  ) {
    warnings.push({
      id: 'cih_rib_check',
      field: 'CIH Bank',
      messageAr: 'يرجى التحقق من رقم حساب CIH Bank (RIB) لتفادي أخطاء التحويل.',
      messageFr: 'Vérifiez le numéro de compte CIH Bank (RIB).',
    });
  }

  if (
    /2016/.test(config.locationTagAr) ||
    /2016/.test(config.locationTagFr) ||
    /est\.\s*2016/i.test(config.locationTagFr)
  ) {
    warnings.push({
      id: 'no_est_2016',
      field: 'Identity',
      messageAr: 'لا يُنصح بإدراج EST. 2016 في وسم الموقع؛ سيتم تنظيفه تلقائياً عند الحفظ.',
      messageFr: 'Évitez « EST. 2016 » dans le badge de lieu ; il sera retiré automatiquement.',
    });
  }

  return warnings;
}

export function getSectionConfigItem(
  config: SiteBrandConfig,
  key: HomeSectionKey
): HomeSectionConfigItem {
  const found = config.sections.find((s) => s.key === key);
  if (found) return found;
  const fallback = DEFAULT_HOME_SECTIONS.find((s) => s.key === key);
  return fallback ? { ...fallback } : { key, visible: true, order: 99 };
}

export function resolveSectionLocalizedText(
  item: HomeSectionConfigItem | undefined,
  lang: string,
  field: 'title' | 'subtitle' | 'badge' | 'ctaLabel',
  fallback: string
): string {
  if (!item) return fallback;
  const arVal = item[`${field}Ar`]?.trim() || '';
  const frVal = item[`${field}Fr`]?.trim() || '';

  if (lang === 'ar') {
    return arVal || fallback;
  }
  if (lang === 'fr') {
    return frVal || fallback;
  }

  if (isSecondarySectionLang(lang)) {
    const translatedVal = item.translations?.[lang]?.[field]?.trim();
    if (translatedVal) {
      return translatedVal;
    }
    if (arVal || frVal) {
      return (lang === 'amz' ? arVal || frVal : frVal || arVal) || fallback;
    }
  }

  return fallback;
}

export function isHomeSectionVisible(config: SiteBrandConfig, key: HomeSectionKey): boolean {
  const found = config.sections.find((s) => s.key === key);
  return found ? found.visible : true;
}

export function getHomeSectionOrder(config: SiteBrandConfig, key: HomeSectionKey): number {
  const idx = config.sections.findIndex((s) => s.key === key);
  return idx >= 0 ? idx : 99;
}

/**
 * Compresses an uploaded brand logo / print emblem image so it stays crisp and small
 * for Firestore storage (<= ~140KB data URL) and fast on older browsers.
 */
export function compressBrandImageFile(file: File, maxDim = 420): Promise<string> {
  const isImageByType = file.type.startsWith('image/');
  const isImageByExt = /\.(png|jpe?g|webp|gif|svg)$/i.test(file.name || '');
  if (!isImageByType && !isImageByExt) {
    return Promise.reject(new Error('INVALID_IMAGE_TYPE'));
  }

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('READ_FAILED'));
    reader.onload = () => {
      const rawResult = typeof reader.result === 'string' ? reader.result : '';
      if (!rawResult) {
        reject(new Error('EMPTY_IMAGE'));
        return;
      }

      const img = new Image();
      img.onerror = () => reject(new Error('INVALID_IMAGE_DATA'));
      img.onload = () => {
        const srcW = Math.max(1, img.width || maxDim);
        const srcH = Math.max(1, img.height || maxDim);
        const scale = Math.min(1, maxDim / Math.max(srcW, srcH));
        const width = Math.max(1, Math.round(srcW * scale));
        const height = Math.max(1, Math.round(srcH * scale));

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('CANVAS_UNAVAILABLE'));
          return;
        }

        ctx.clearRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);

        const pngDataUrl = canvas.toDataURL('image/png');
        if (pngDataUrl.length <= 140000) {
          resolve(pngDataUrl);
          return;
        }

        let quality = 0.85;
        let jpegDataUrl = canvas.toDataURL('image/jpeg', quality);
        while (jpegDataUrl.length > 140000 && quality > 0.45) {
          quality -= 0.1;
          jpegDataUrl = canvas.toDataURL('image/jpeg', quality);
        }

        if (jpegDataUrl.length > 155000) {
          reject(new Error('IMAGE_TOO_LARGE'));
          return;
        }
        resolve(jpegDataUrl);
      };
      img.src = rawResult;
    };
    reader.readAsDataURL(file);
  });
}

let cachedSiteBrandConfig: SiteBrandConfig = readCachedConfigFromStorage();
const siteBrandListeners = new Set<(cfg: SiteBrandConfig) => void>();
let activeSiteBrandUnsub: (() => void) | null = null;
let siteBrandRefreshUnsub: (() => void) | null = null;

function commitSiteBrandCache(next: SiteBrandConfig, broadcastHint = false): void {
  cachedSiteBrandConfig = next;
  writeCachedConfigToStorage(next);
  siteBrandListeners.forEach((cb) => {
    try {
      cb(cachedSiteBrandConfig);
    } catch (err) {
      console.warn('SiteBrandConfig listener error:', err);
    }
  });
  if (broadcastHint) {
    emitRealtimeSyncHint('settings');
  }
}

function ensureSiteBrandListener(): void {
  const ref = doc(db, SITE_BRAND_SETTINGS_COLLECTION, SITE_BRAND_DOC_ID);

  if (!siteBrandRefreshUnsub) {
    siteBrandRefreshUnsub = registerRealtimeRefreshHandler(
      'site_brand_studio',
      'settings',
      async () => {
        if (siteBrandListeners.size === 0) return;
        if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
        if (isQuotaSoftCapReached()) return;
        ensureSiteBrandListener();
        try {
          const snap = await getDoc(ref);
          recordFirestoreRead(1, 'site_brand_refresh');
          if (snap.exists()) {
            commitSiteBrandCache(normalizeSiteBrandConfig(snap.data()));
          }
        } catch (err) {
          console.warn('SiteBrandConfig wake refresh warning:', err);
        }
      }
    );
  }

  if (activeSiteBrandUnsub) return;

  activeSiteBrandUnsub = onSnapshot(
    ref,
    (snap) => {
      resetResilientRetry('site_brand_studio');
      if (!snap.metadata?.fromCache) {
        recordFirestoreRead(1, 'site_brand_stream', true);
      }
      if (snap.exists()) {
        const normalized = normalizeSiteBrandConfig(snap.data());
        commitSiteBrandCache(normalized);
        saveSiteBrandSyncMeta({
          status: 'published',
          databaseId: FIRESTORE_DATABASE_ID,
          lastPublishedAt: normalized.updatedAt || new Date().toISOString(),
          lastPublishedBy: normalized.updatedBy || 'Firestore',
        });
      } else {
        // Keep defaults in memory without overwriting local state unnecessarily
        commitSiteBrandCache(DEFAULT_SITE_BRAND_CONFIG);
      }
    },
    (error) => {
      const diag = extractFirestoreFailure(
        error,
        'onSnapshot',
        `${SITE_BRAND_SETTINGS_COLLECTION}/${SITE_BRAND_DOC_ID}`
      );
      if (isTransientFirestoreUnavailable(diag)) {
        console.warn('[SiteBrandStudio] Firestore listener temporarily unavailable:', diag);
      } else {
        console.error('[SiteBrandStudio] Firestore listener failed:', diag);
      }
      if (activeSiteBrandUnsub) {
        try {
          activeSiteBrandUnsub();
        } catch {
          // Ignore
        }
        activeSiteBrandUnsub = null;
      }
      scheduleResilientRetry(
        'site_brand_studio',
        () => siteBrandListeners.size > 0,
        () => ensureSiteBrandListener(),
        error
      );
    }
  );
}

export function subscribeToSiteBrandConfig(
  onData: (config: SiteBrandConfig) => void
): () => void {
  siteBrandListeners.add(onData);
  // Immediately emit cached/localStorage config for instant first paint on older hardware
  onData(cachedSiteBrandConfig);
  ensureSiteBrandListener();

  return () => {
    siteBrandListeners.delete(onData);
    if (siteBrandListeners.size === 0) {
      resetResilientRetry('site_brand_studio');
      if (activeSiteBrandUnsub) {
        activeSiteBrandUnsub();
        activeSiteBrandUnsub = null;
      }
      if (siteBrandRefreshUnsub) {
        siteBrandRefreshUnsub();
        siteBrandRefreshUnsub = null;
      }
    }
  };
}

export function getCachedSiteBrandConfig(): SiteBrandConfig {
  return cachedSiteBrandConfig;
}

const SITE_BRAND_ALLOWED_KEYS: ReadonlySet<string> = new Set([
  'id',
  'siteLogoUrl',
  'printEmblemUrl',
  'brandNameAr',
  'brandNameFr',
  'locationTagAr',
  'locationTagFr',
  'sloganAr',
  'sloganFr',
  'heroSubcopyAr',
  'heroSubcopyFr',
  'footerNoteAr',
  'footerNoteFr',
  'defaultTheme',
  'sections',
  'phoneDisplay',
  'whatsappDigits',
  'instagramHandle',
  'instagramUrl',
  'tiktokHandle',
  'tiktokUrl',
  'facebookHandle',
  'facebookUrl',
  'mapsUrl',
  'googleReviewUrl',
  'wifiSsid',
  'wifiPassword',
  'wifiSecurity',
  'cihAccountHolder',
  'cihAccountNumber',
  'cihQrImageUrl',
  'cihQrPayload',
  'banks',
  'printMenuBankId',
  'socialLinks',
  'updatedBy',
  'updatedAt',
]);

const HOME_SECTION_ALLOWED_KEYS: ReadonlySet<string> = new Set([
  'key',
  'visible',
  'order',
  'titleAr',
  'titleFr',
  'subtitleAr',
  'subtitleFr',
  'badgeAr',
  'badgeFr',
  'ctaLabelAr',
  'ctaLabelFr',
  'ctaUrl',
  'translations',
  'autoTranslatedAt',
  'translationSourceHash',
  'manualLocales',
]);

const SECTION_LOCALE_FIELDS_ALLOWED_KEYS: ReadonlySet<string> = new Set([
  'title',
  'subtitle',
  'badge',
  'ctaLabel',
]);

const BANK_METHOD_ALLOWED_KEYS: ReadonlySet<string> = new Set([
  'id',
  'name',
  'shortLabel',
  'accountHolder',
  'rib',
  'qrImageUrl',
  'note',
  'enabled',
]);

const SOCIAL_LINK_ALLOWED_KEYS: ReadonlySet<string> = new Set([
  'id',
  'platform',
  'label',
  'handle',
  'url',
  'iconUrl',
  'enabled',
  'includeQr',
]);

function pickAllowedKeys(
  obj: Record<string, unknown>,
  allowedKeys: ReadonlySet<string>
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (allowedKeys.has(k) && v !== undefined && v !== null) {
      out[k] = v;
    }
  }
  return out;
}

function pickStrictSiteBrandPayload(config: SiteBrandConfig): SiteBrandConfig {
  const clean = pickAllowedKeys(
    config as unknown as Record<string, unknown>,
    SITE_BRAND_ALLOWED_KEYS
  );

  if (Array.isArray(clean.sections)) {
    clean.sections = clean.sections
      .filter((item): item is Record<string, unknown> => Boolean(item) && typeof item === 'object')
      .slice(0, 12)
      .map((sec) => {
        const cleanSec = pickAllowedKeys(sec, HOME_SECTION_ALLOWED_KEYS);
        if (cleanSec.translations && typeof cleanSec.translations === 'object') {
          const cleanTranslations: Record<string, unknown> = {};
          for (const loc of SECONDARY_SECTION_LANGUAGES) {
            const bucket = (cleanSec.translations as Record<string, unknown>)[loc];
            if (!bucket || typeof bucket !== 'object') continue;
            const cleanBucket = pickAllowedKeys(
              bucket as Record<string, unknown>,
              SECTION_LOCALE_FIELDS_ALLOWED_KEYS
            );
            if (Object.keys(cleanBucket).length > 0) {
              cleanTranslations[loc] = cleanBucket;
            }
          }
          if (Object.keys(cleanTranslations).length > 0) {
            cleanSec.translations = cleanTranslations;
          } else {
            delete cleanSec.translations;
          }
        }
        return cleanSec;
      });
  }

  if (Array.isArray(clean.banks)) {
    clean.banks = clean.banks
      .filter((item): item is Record<string, unknown> => Boolean(item) && typeof item === 'object')
      .slice(0, 12)
      .map((bank) => pickAllowedKeys(bank, BANK_METHOD_ALLOWED_KEYS));
  }

  if (Array.isArray(clean.socialLinks)) {
    clean.socialLinks = clean.socialLinks
      .filter((item): item is Record<string, unknown> => Boolean(item) && typeof item === 'object')
      .slice(0, 24)
      .map((social) => pickAllowedKeys(social, SOCIAL_LINK_ALLOWED_KEYS));
  }

  return clean as unknown as SiteBrandConfig;
}

function describePayloadFieldTypes(payload: Record<string, unknown>): Record<string, string> {
  const types: Record<string, string> = {};
  for (const [key, val] of Object.entries(payload)) {
    if (val === null) {
      types[key] = 'null';
    } else if (Array.isArray(val)) {
      types[key] = `list(${val.length})`;
    } else if (typeof val === 'string') {
      types[key] = `string(${val.length})`;
    } else {
      types[key] = typeof val;
    }
  }
  return types;
}

function validateSiteBrandSchemaForRules(payload: SiteBrandConfig): string[] {
  const issues: string[] = [];
  const raw = payload as unknown as Record<string, unknown>;

  const requiredTopKeys = [
    'id',
    'brandNameAr',
    'brandNameFr',
    'defaultTheme',
    'updatedBy',
    'updatedAt',
  ];
  for (const reqKey of requiredTopKeys) {
    if (!(reqKey in raw)) {
      issues.push(`Missing required key "${reqKey}"`);
    }
  }
  for (const key of Object.keys(raw)) {
    if (!SITE_BRAND_ALLOWED_KEYS.has(key)) {
      issues.push(`Disallowed field key "${key}"`);
    }
    if (raw[key] === undefined || raw[key] === null) {
      issues.push(`Field "${key}" cannot be undefined/null`);
    }
  }

  if (typeof payload.id !== 'string' || payload.id !== SITE_BRAND_DOC_ID) {
    issues.push(`Invalid document id "${String(payload.id)}" (${typeof payload.id})`);
  }

  const checkStr = (
    field: string,
    val: unknown,
    minLen: number,
    maxLen: number,
    opts?: { noDataUri?: boolean }
  ) => {
    if (val === undefined) return;
    if (typeof val !== 'string') {
      issues.push(`${field} must be string (got ${typeof val})`);
      return;
    }
    if (val.length < minLen || val.length > maxLen) {
      issues.push(`${field} length ${val.length} outside ${minLen}..${maxLen}`);
    }
    if (opts?.noDataUri && /^data:/i.test(val)) {
      issues.push(`${field} contains forbidden data: URI`);
    }
  };

  checkStr('siteLogoUrl', payload.siteLogoUrl, 0, 500, { noDataUri: true });
  checkStr('printEmblemUrl', payload.printEmblemUrl, 0, 500, { noDataUri: true });
  checkStr('brandNameAr', payload.brandNameAr, 1, 80);
  checkStr('brandNameFr', payload.brandNameFr, 1, 80);
  checkStr('locationTagAr', payload.locationTagAr, 0, 80);
  checkStr('locationTagFr', payload.locationTagFr, 0, 80);
  checkStr('sloganAr', payload.sloganAr, 0, 160);
  checkStr('sloganFr', payload.sloganFr, 0, 160);
  checkStr('heroSubcopyAr', payload.heroSubcopyAr, 0, 240);
  checkStr('heroSubcopyFr', payload.heroSubcopyFr, 0, 240);
  checkStr('footerNoteAr', payload.footerNoteAr, 0, 240);
  checkStr('footerNoteFr', payload.footerNoteFr, 0, 240);
  if (payload.defaultTheme !== 'dark_gold' && payload.defaultTheme !== 'light_luxury') {
    issues.push(`Invalid defaultTheme "${String(payload.defaultTheme)}"`);
  }
  checkStr('phoneDisplay', payload.phoneDisplay, 0, 40);
  checkStr('whatsappDigits', payload.whatsappDigits, 0, 24);
  checkStr('instagramHandle', payload.instagramHandle, 0, 80);
  checkStr('instagramUrl', payload.instagramUrl, 0, 300);
  checkStr('tiktokHandle', payload.tiktokHandle, 0, 80);
  checkStr('tiktokUrl', payload.tiktokUrl, 0, 300);
  checkStr('facebookHandle', payload.facebookHandle, 0, 80);
  checkStr('facebookUrl', payload.facebookUrl, 0, 300);
  checkStr('mapsUrl', payload.mapsUrl, 0, 500);
  checkStr('googleReviewUrl', payload.googleReviewUrl, 0, 500);
  checkStr('wifiSsid', payload.wifiSsid, 0, 64);
  checkStr('wifiPassword', payload.wifiPassword, 0, 64);
  if (
    payload.wifiSecurity !== undefined &&
    payload.wifiSecurity !== 'WPA' &&
    payload.wifiSecurity !== 'WEP' &&
    payload.wifiSecurity !== 'nopass'
  ) {
    issues.push(`Invalid wifiSecurity "${String(payload.wifiSecurity)}"`);
  }
  checkStr('cihAccountHolder', payload.cihAccountHolder, 0, 100);
  checkStr('cihAccountNumber', payload.cihAccountNumber, 0, 48);
  checkStr('cihQrImageUrl', payload.cihQrImageUrl, 0, 500, { noDataUri: true });
  checkStr('cihQrPayload', payload.cihQrPayload, 0, 500);
  checkStr('printMenuBankId', payload.printMenuBankId, 0, 40);
  checkStr('updatedBy', payload.updatedBy, 1, 100);
  checkStr('updatedAt', payload.updatedAt, 10, 64);

  if (!Array.isArray(payload.sections) || payload.sections.length > 12) {
    issues.push('sections must be list of max 12');
  } else {
    payload.sections.forEach((sec, i) => {
      const sObj = sec as unknown as Record<string, unknown>;
      for (const k of Object.keys(sObj)) {
        if (!HOME_SECTION_ALLOWED_KEYS.has(k)) {
          issues.push(`sections[${i}] has disallowed key "${k}"`);
        }
      }
      if (typeof sec.key !== 'string' || sec.key.length > 40) {
        issues.push(`sections[${i}].key invalid`);
      }
      if (typeof sec.visible !== 'boolean') {
        issues.push(`sections[${i}].visible must be bool`);
      }
      if (typeof sec.order !== 'number' || !Number.isFinite(sec.order) || sec.order < 0 || sec.order > 20) {
        issues.push(`sections[${i}].order invalid (${String(sec.order)})`);
      }
      checkStr(`sections[${i}].titleAr`, sec.titleAr, 0, 100);
      checkStr(`sections[${i}].titleFr`, sec.titleFr, 0, 100);
      checkStr(`sections[${i}].subtitleAr`, sec.subtitleAr, 0, 240);
      checkStr(`sections[${i}].subtitleFr`, sec.subtitleFr, 0, 240);
      checkStr(`sections[${i}].badgeAr`, sec.badgeAr, 0, 60);
      checkStr(`sections[${i}].badgeFr`, sec.badgeFr, 0, 60);
      checkStr(`sections[${i}].ctaLabelAr`, sec.ctaLabelAr, 0, 60);
      checkStr(`sections[${i}].ctaLabelFr`, sec.ctaLabelFr, 0, 60);
      if (sec.ctaUrl !== undefined) {
        checkStr(`sections[${i}].ctaUrl`, sec.ctaUrl, 0, 300, { noDataUri: true });
        if (typeof sec.ctaUrl === 'string' && /^javascript:/i.test(sec.ctaUrl)) {
          issues.push(`sections[${i}].ctaUrl contains forbidden javascript: URI`);
        }
      }
      if (sec.translations !== undefined) {
        if (!sec.translations || typeof sec.translations !== 'object') {
          issues.push(`sections[${i}].translations must be map`);
        } else {
          for (const [loc, bucket] of Object.entries(sec.translations)) {
            if (!isSecondarySectionLang(loc)) {
              issues.push(`sections[${i}].translations has disallowed locale "${loc}"`);
              continue;
            }
            if (!bucket || typeof bucket !== 'object') {
              issues.push(`sections[${i}].translations.${loc} must be map`);
              continue;
            }
            for (const [fk, fv] of Object.entries(bucket)) {
              if (!SECTION_LOCALE_FIELDS_ALLOWED_KEYS.has(fk)) {
                issues.push(`sections[${i}].translations.${loc} has disallowed key "${fk}"`);
              } else {
                const maxLen = SECTION_FIELD_MAX_LENGTH[fk as SectionFieldKey] || 240;
                checkStr(`sections[${i}].translations.${loc}.${fk}`, fv, 0, maxLen);
              }
            }
          }
        }
      }
      checkStr(`sections[${i}].autoTranslatedAt`, sec.autoTranslatedAt, 0, 64);
      checkStr(`sections[${i}].translationSourceHash`, sec.translationSourceHash, 0, 64);
      if (sec.manualLocales !== undefined && (!Array.isArray(sec.manualLocales) || sec.manualLocales.length > 7)) {
        issues.push(`sections[${i}].manualLocales invalid`);
      }
    });
  }

  if (!Array.isArray(payload.banks) || payload.banks.length > 12) {
    issues.push('banks must be list of max 12');
  } else {
    payload.banks.forEach((b, i) => {
      const bObj = b as unknown as Record<string, unknown>;
      for (const k of Object.keys(bObj)) {
        if (!BANK_METHOD_ALLOWED_KEYS.has(k)) {
          issues.push(`banks[${i}] has disallowed key "${k}"`);
        }
      }
      if (typeof b.id !== 'string' || !/^[a-zA-Z0-9_-]{2,40}$/.test(b.id)) {
        issues.push(`banks[${i}].id invalid (${String(b.id)})`);
      }
      checkStr(`banks[${i}].name`, b.name, 1, 80);
      checkStr(`banks[${i}].shortLabel`, b.shortLabel, 0, 32);
      checkStr(`banks[${i}].accountHolder`, b.accountHolder, 0, 100);
      checkStr(`banks[${i}].rib`, b.rib, 0, 48);
      checkStr(`banks[${i}].qrImageUrl`, b.qrImageUrl, 0, 500, { noDataUri: true });
      checkStr(`banks[${i}].note`, b.note, 0, 180);
      if (typeof b.enabled !== 'boolean') {
        issues.push(`banks[${i}].enabled must be bool`);
      }
    });
  }

  if (!Array.isArray(payload.socialLinks) || payload.socialLinks.length > 24) {
    issues.push('socialLinks must be list of max 24');
  } else {
    payload.socialLinks.forEach((s, i) => {
      const sObj = s as unknown as Record<string, unknown>;
      for (const k of Object.keys(sObj)) {
        if (!SOCIAL_LINK_ALLOWED_KEYS.has(k)) {
          issues.push(`socialLinks[${i}] has disallowed key "${k}"`);
        }
      }
      if (typeof s.id !== 'string' || !/^[a-zA-Z0-9_-]{2,40}$/.test(s.id)) {
        issues.push(`socialLinks[${i}].id invalid (${String(s.id)})`);
      }
      checkStr(`socialLinks[${i}].platform`, s.platform, 1, 32);
      checkStr(`socialLinks[${i}].label`, s.label, 1, 48);
      checkStr(`socialLinks[${i}].handle`, s.handle, 0, 80);
      checkStr(`socialLinks[${i}].url`, s.url, 0, 500, { noDataUri: true });
      if (typeof s.url === 'string' && /^javascript:/i.test(s.url)) {
        issues.push(`socialLinks[${i}].url contains forbidden javascript: URI`);
      }
      checkStr(`socialLinks[${i}].iconUrl`, s.iconUrl, 0, 500, { noDataUri: true });
      if (typeof s.enabled !== 'boolean') {
        issues.push(`socialLinks[${i}].enabled must be bool`);
      }
      if (typeof s.includeQr !== 'boolean') {
        issues.push(`socialLinks[${i}].includeQr must be bool`);
      }
    });
  }

  return issues;
}

function pickNonEmptyString(incoming: unknown, existing: unknown): string {
  const inc = typeof incoming === 'string' ? incoming.trim() : '';
  if (inc.length > 0) return inc;
  const ex = typeof existing === 'string' ? existing.trim() : '';
  return ex;
}

export interface SiteBrandFetchResult {
  exists: boolean;
  raw: Record<string, unknown> | null;
  config: SiteBrandConfig;
  hasDisallowedKeys: boolean;
}

/**
 * Loads the full current settings/siteBrandStudio document directly from Firestore.
 */
export async function fetchLatestSiteBrandConfig(): Promise<SiteBrandFetchResult> {
  const ref = doc(db, SITE_BRAND_SETTINGS_COLLECTION, SITE_BRAND_DOC_ID);
  const snap = await getDoc(ref);
  recordFirestoreRead(1, 'site_brand_fetch_latest');
  if (!snap.exists()) {
    return {
      exists: false,
      raw: null,
      config: cachedSiteBrandConfig,
      hasDisallowedKeys: false,
    };
  }
  const raw = snap.data() as Record<string, unknown>;
  const hasDisallowedKeys = Object.keys(raw).some((k) => !SITE_BRAND_ALLOWED_KEYS.has(k));
  const normalized = normalizeSiteBrandConfig(raw);
  commitSiteBrandCache(normalized);
  return {
    exists: true,
    raw,
    config: normalized,
    hasDisallowedKeys,
  };
}

/**
 * Merges incoming SiteBrandConfig edits onto the existing Firestore document so
 * non-empty salon data (wifi, banks, socialLinks, mapsUrl, googleReviewUrl, etc.)
 * is NEVER wiped by empty, blank, or missing draft fields.
 */
export function mergeSiteBrandWithExisting(
  existingRaw: Record<string, unknown> | null,
  incoming: SiteBrandConfig
): SiteBrandConfig {
  if (!existingRaw || typeof existingRaw !== 'object') {
    return incoming;
  }

  const ex = existingRaw as Partial<SiteBrandConfig>;
  const merged: SiteBrandConfig = { ...incoming };

  const protectedScalarKeys: Array<keyof SiteBrandConfig> = [
    'siteLogoUrl',
    'printEmblemUrl',
    'brandNameAr',
    'brandNameFr',
    'locationTagAr',
    'locationTagFr',
    'sloganAr',
    'sloganFr',
    'heroSubcopyAr',
    'heroSubcopyFr',
    'footerNoteAr',
    'footerNoteFr',
    'phoneDisplay',
    'whatsappDigits',
    'instagramHandle',
    'instagramUrl',
    'facebookHandle',
    'facebookUrl',
    'mapsUrl',
    'googleReviewUrl',
    'wifiSsid',
    'wifiPassword',
    'cihAccountHolder',
    'cihAccountNumber',
    'cihQrImageUrl',
    'cihQrPayload',
    'printMenuBankId',
  ];

  for (const key of protectedScalarKeys) {
    const kept = pickNonEmptyString(incoming[key], ex[key]);
    if (kept) {
      (merged as unknown as Record<string, unknown>)[key] = kept;
    }
  }

  // Preserve TikTok handle/URL unless incoming explicitly disabled TikTok
  const incomingTiktokEntry = Array.isArray(incoming.socialLinks)
    ? incoming.socialLinks.find((s) => s?.platform === 'tiktok')
    : undefined;
  const tiktokExplicitlyDisabled = Boolean(incomingTiktokEntry && incomingTiktokEntry.enabled === false);
  if (!tiktokExplicitlyDisabled) {
    const keptTtHandle = pickNonEmptyString(incoming.tiktokHandle, ex.tiktokHandle);
    const keptTtUrl = pickNonEmptyString(incoming.tiktokUrl, ex.tiktokUrl);
    if (keptTtHandle) merged.tiktokHandle = keptTtHandle;
    if (keptTtUrl) merged.tiktokUrl = keptTtUrl;
  }

  if (
    merged.wifiSecurity !== 'WPA' &&
    merged.wifiSecurity !== 'WEP' &&
    merged.wifiSecurity !== 'nopass'
  ) {
    merged.wifiSecurity =
      ex.wifiSecurity === 'WEP' || ex.wifiSecurity === 'nopass' ? ex.wifiSecurity : 'WPA';
  }

  // Preserve banks & non-empty fields inside each bank entry (especially banks[0].qrImageUrl)
  const existingBanks = Array.isArray(ex.banks)
    ? (ex.banks.filter((b) => b && typeof b === 'object') as BankPaymentMethodConfig[])
    : [];
  const incomingBanks = Array.isArray(incoming.banks)
    ? incoming.banks.filter((b) => b && typeof b === 'object')
    : [];

  if (incomingBanks.length === 0 && existingBanks.length > 0) {
    merged.banks = existingBanks.map((b) => ({ ...b }));
  } else if (incomingBanks.length > 0 && existingBanks.length > 0) {
    merged.banks = incomingBanks.map((bank, idx) => {
      const matched =
        existingBanks.find((eb) => eb.id === bank.id) || (idx === 0 ? existingBanks[0] : undefined);
      if (!matched) return { ...bank };
      const note = pickNonEmptyString(bank.note, matched.note);
      const nextBank: BankPaymentMethodConfig = {
        ...matched,
        ...bank,
        name: pickNonEmptyString(bank.name, matched.name) || matched.name,
        shortLabel: pickNonEmptyString(bank.shortLabel, matched.shortLabel),
        accountHolder: pickNonEmptyString(bank.accountHolder, matched.accountHolder),
        rib: pickNonEmptyString(bank.rib, matched.rib),
        qrImageUrl: pickNonEmptyString(bank.qrImageUrl, matched.qrImageUrl),
        enabled: typeof bank.enabled === 'boolean' ? bank.enabled : matched.enabled,
      };
      if (note) {
        nextBank.note = note;
      } else {
        delete nextBank.note;
      }
      return nextBank;
    });
  }

  // Preserve socialLinks & non-empty fields inside matching entries
  const existingSocials = Array.isArray(ex.socialLinks)
    ? (ex.socialLinks.filter((s) => s && typeof s === 'object') as SocialLinkConfig[])
    : [];
  const incomingSocials = Array.isArray(incoming.socialLinks)
    ? incoming.socialLinks.filter((s) => s && typeof s === 'object')
    : [];

  if (incomingSocials.length === 0 && existingSocials.length > 0) {
    merged.socialLinks = existingSocials.map((s) => ({ ...s }));
  } else if (incomingSocials.length > 0 && existingSocials.length > 0) {
    merged.socialLinks = incomingSocials.map((social) => {
      const matched =
        existingSocials.find((es) => es.id === social.id) ||
        existingSocials.find((es) => es.platform === social.platform);
      if (!matched) return { ...social };
      const iconUrl = pickNonEmptyString(social.iconUrl, matched.iconUrl);
      const nextSocial: SocialLinkConfig = {
        ...matched,
        ...social,
        label: pickNonEmptyString(social.label, matched.label) || matched.label,
        handle: pickNonEmptyString(social.handle, matched.handle),
        url: pickNonEmptyString(social.url, matched.url),
        enabled: typeof social.enabled === 'boolean' ? social.enabled : matched.enabled,
        includeQr: typeof social.includeQr === 'boolean' ? social.includeQr : matched.includeQr,
      };
      if (iconUrl) {
        nextSocial.iconUrl = iconUrl;
      } else {
        delete nextSocial.iconUrl;
      }
      return nextSocial;
    });
  }

  // Preserve sections & existing translations if incoming sections are empty or missing copy
  const existingSections = Array.isArray(ex.sections)
    ? (ex.sections.filter((s) => s && typeof s === 'object') as HomeSectionConfigItem[])
    : [];
  const incomingSections = Array.isArray(incoming.sections)
    ? incoming.sections.filter((s) => s && typeof s === 'object')
    : [];

  if (incomingSections.length === 0 && existingSections.length > 0) {
    merged.sections = existingSections.map((s) => ({ ...s }));
  } else if (incomingSections.length > 0 && existingSections.length > 0) {
    merged.sections = incomingSections.map((sec) => {
      const matched = existingSections.find((es) => es.key === sec.key);
      if (!matched) return { ...sec };
      return {
        ...matched,
        ...sec,
        visible: typeof sec.visible === 'boolean' ? sec.visible : matched.visible,
        order: typeof sec.order === 'number' ? sec.order : matched.order,
        ...(matched.translations && !sec.translations ? { translations: matched.translations } : {}),
      };
    });
  }

  // Keep CIH legacy mirror synchronized with banks[0] / cih_bank if present
  const primaryCihBank =
    merged.banks.find((b) => b.id === 'cih_bank') || merged.banks[0];
  if (primaryCihBank) {
    if (primaryCihBank.accountHolder) merged.cihAccountHolder = primaryCihBank.accountHolder;
    if (primaryCihBank.rib) merged.cihAccountNumber = primaryCihBank.rib;
    if (primaryCihBank.qrImageUrl) merged.cihQrImageUrl = primaryCihBank.qrImageUrl;
  }

  return merged;
}

export async function saveSiteBrandConfig(
  draft: Omit<SiteBrandConfig, 'id' | 'updatedAt' | 'updatedBy'>,
  updatedBy: string
): Promise<SiteBrandConfig> {
  const docPath = `${SITE_BRAND_SETTINGS_COLLECTION}/${SITE_BRAND_DOC_ID}`;
  const operation = 'setDoc';
  const ref = doc(db, SITE_BRAND_SETTINGS_COLLECTION, SITE_BRAND_DOC_ID);

  // Reject explicitly forbidden/malformed URLs or base64 assets in the draft before touching Firestore
  const preMergeUrlIssues = validateSiteBrandUrls(draft, { requirePrimaryBankQr: false });
  if (preMergeUrlIssues.length > 0) {
    throw new SiteBrandSaveError(
      preMergeUrlIssues.some((m) => m.includes('forbidden URL scheme'))
        ? 'base64-not-allowed'
        : 'invalid-argument',
      preMergeUrlIssues.join('; '),
      docPath,
      'validateUrls',
      FIRESTORE_DATABASE_ID,
      { rejectedFields: preMergeUrlIssues }
    );
  }

  const actor = String(updatedBy || 'Hassan').trim().slice(0, 100) || 'Hassan';
  const nowIso = new Date().toISOString();

  // Always preserve a local draft backup before reading/writing Firestore
  const rawDraftForBackup: SiteBrandConfig = {
    ...draft,
    id: SITE_BRAND_DOC_ID,
    updatedBy: actor,
    updatedAt: nowIso,
  };
  saveSiteBrandDraftBackup(rawDraftForBackup, { pendingCloudSync: true });

  const cooldown = acquireWriteCooldown('site_brand_save', SITE_BRAND_SAVE_COOLDOWN_MS);
  if (!cooldown.allowed) {
    throw new Error(`WRITE_COOLDOWN:${Math.ceil(cooldown.retryAfterMs / 1000)}`);
  }

  // Load the current full Firestore document so non-empty existing salon data is NEVER wiped
  let existingRaw: Record<string, unknown> | null = null;
  let existingHasDisallowedKeys = false;
  try {
    const latestSnap = await getDoc(ref);
    recordFirestoreRead(1, 'site_brand_pre_save_merge');
    if (latestSnap.exists()) {
      existingRaw = latestSnap.data() as Record<string, unknown>;
      existingHasDisallowedKeys = Object.keys(existingRaw).some(
        (k) => !SITE_BRAND_ALLOWED_KEYS.has(k)
      );
    }
  } catch (readErr) {
    const readDiag = extractFirestoreFailure(readErr, 'getDoc(pre-save)', docPath);
    console.error('[SiteBrandStudio] Pre-save read failed (aborting to prevent wiping live data):', readDiag);
    saveSiteBrandDraftBackup(rawDraftForBackup, {
      pendingCloudSync: true,
      lastErrorCode: readDiag.errorCode,
      lastErrorMessage: readDiag.errorMessage,
    });
    throw new SiteBrandSaveError(
      readDiag.errorCode,
      readDiag.errorMessage,
      readDiag.docPath,
      'getDoc(pre-save)',
      readDiag.databaseId
    );
  }

  const mergedDraft = mergeSiteBrandWithExisting(existingRaw, rawDraftForBackup);
  const normalized = pickStrictSiteBrandPayload(
    stripUndefinedDeep(normalizeSiteBrandConfig(mergedDraft))
  );

  // Validate banks[0].qrImageUrl and all URLs on the merged payload right before setDoc
  const finalMediaCheck = validateSiteBrandMediaAssets(normalized);
  const finalUrlIssues = validateSiteBrandUrls(normalized, { requirePrimaryBankQr: true });
  if (!finalMediaCheck.ok || finalUrlIssues.length > 0) {
    const combinedIssues = [
      ...(!finalMediaCheck.ok
        ? [`${finalMediaCheck.fieldLabel}: ${finalMediaCheck.reason}`]
        : []),
      ...finalUrlIssues,
    ];
    const uniqueIssues = Array.from(new Set(combinedIssues));
    const code =
      !finalMediaCheck.ok && finalMediaCheck.reason === 'base64'
        ? 'base64-not-allowed'
        : !finalMediaCheck.ok && finalMediaCheck.reason === 'oversized_url'
        ? 'oversized-url'
        : 'invalid-argument';
    throw new SiteBrandSaveError(
      code,
      uniqueIssues.join('; '),
      docPath,
      'validateUrls',
      FIRESTORE_DATABASE_ID,
      {
        payloadKeys: Object.keys(normalized),
        payloadFieldTypes: describePayloadFieldTypes(normalized as unknown as Record<string, unknown>),
        rejectedFields: uniqueIssues,
      }
    );
  }

  const payloadKeys = Object.keys(normalized);
  const payloadFieldTypes = describePayloadFieldTypes(
    normalized as unknown as Record<string, unknown>
  );
  const schemaIssues = validateSiteBrandSchemaForRules(normalized);

  if (schemaIssues.length > 0) {
    const errMsg = schemaIssues.join('; ');
    console.error('[SiteBrandStudio] Pre-write schema check failed:', {
      databaseId: FIRESTORE_DATABASE_ID,
      docPath,
      operation,
      errorCode: 'invalid-argument',
      errorMessage: errMsg,
      rejectedFields: schemaIssues,
      payloadKeys,
      payloadFieldTypes,
    });
    throw new SiteBrandSaveError(
      'invalid-argument',
      errMsg,
      docPath,
      operation,
      FIRESTORE_DATABASE_ID,
      {
        payloadKeys,
        payloadFieldTypes,
        rejectedFields: schemaIssues,
      }
    );
  }

  try {
    if (existingHasDisallowedKeys) {
      // All valid existing fields are already merged above; omit merge: true only to strip legacy disallowed keys for hasOnly()
      console.warn('[SiteBrandStudio] Stripping legacy disallowed keys while preserving all valid fields');
      await setDoc(ref, normalized);
    } else {
      await setDoc(ref, normalized, { merge: true });
    }
    recordFirestoreWrite(1, 'site_brand_save');
    clearSiteBrandDraftBackup();
    commitSiteBrandCache(normalized, true);
    saveSiteBrandSyncMeta({
      status: 'published',
      databaseId: FIRESTORE_DATABASE_ID,
      lastPublishedAt: nowIso,
      lastPublishedBy: actor,
    });
    return normalized;
  } catch (error) {
    const diag = extractFirestoreFailure(error, operation, docPath);

    console.error('[SiteBrandStudio] Firestore write failed:', {
      databaseId: diag.databaseId,
      docPath: diag.docPath,
      operation: diag.operation,
      errorCode: diag.errorCode,
      errorMessage: diag.errorMessage,
      rejectedFields: schemaIssues,
      payloadKeys,
      payloadFieldTypes,
      error,
    });

    saveSiteBrandDraftBackup(normalized, {
      pendingCloudSync: true,
      lastErrorCode: diag.errorCode,
      lastErrorMessage: diag.errorMessage,
    });

    saveSiteBrandSyncMeta({
      status: 'failed',
      databaseId: diag.databaseId,
      lastPublishedAt: getSiteBrandSyncMeta().lastPublishedAt,
      lastPublishedBy: getSiteBrandSyncMeta().lastPublishedBy,
      lastErrorCode: diag.errorCode,
      lastErrorMessage: diag.errorMessage.slice(0, 240),
      lastErrorDocPath: diag.docPath,
      lastErrorOperation: diag.operation,
    });

    throw new SiteBrandSaveError(
      diag.errorCode,
      diag.errorMessage,
      diag.docPath,
      diag.operation,
      diag.databaseId,
      {
        payloadKeys,
        payloadFieldTypes,
        rejectedFields: schemaIssues,
      }
    );
  }
}

export async function resetSiteBrandConfig(updatedBy: string): Promise<SiteBrandConfig> {
  const docPath = `${SITE_BRAND_SETTINGS_COLLECTION}/${SITE_BRAND_DOC_ID}`;
  const operation = 'setDoc(reset)';
  const cooldown = acquireWriteCooldown('site_brand_save', SITE_BRAND_SAVE_COOLDOWN_MS);
  if (!cooldown.allowed) {
    throw new Error(`WRITE_COOLDOWN:${Math.ceil(cooldown.retryAfterMs / 1000)}`);
  }

  const actor = String(updatedBy || 'Hassan').trim().slice(0, 100) || 'Hassan';
  const nowIso = new Date().toISOString();
  const next: SiteBrandConfig = pickStrictSiteBrandPayload(
    stripUndefinedDeep(
      normalizeSiteBrandConfig({
        ...DEFAULT_SITE_BRAND_CONFIG,
        sections: DEFAULT_HOME_SECTIONS.map((s) => ({ ...s })),
        banks: DEFAULT_BANK_PAYMENT_METHODS.map((b) => ({ ...b })),
        socialLinks: DEFAULT_SOCIAL_LINKS.map((s) => ({ ...s })),
        updatedBy: actor,
        updatedAt: nowIso,
      })
    )
  );
  const payloadKeys = Object.keys(next);
  const payloadFieldTypes = describePayloadFieldTypes(
    next as unknown as Record<string, unknown>
  );
  const schemaIssues = validateSiteBrandSchemaForRules(next);

  try {
    await setDoc(doc(db, SITE_BRAND_SETTINGS_COLLECTION, SITE_BRAND_DOC_ID), next);
    recordFirestoreWrite(1, 'site_brand_reset');
    safeStorageRemove(SITE_BRAND_LOCAL_CACHE_KEY, 'local');
    clearSiteBrandDraftBackup();
    commitSiteBrandCache(next, true);
    saveSiteBrandSyncMeta({
      status: 'published',
      databaseId: FIRESTORE_DATABASE_ID,
      lastPublishedAt: nowIso,
      lastPublishedBy: actor,
    });
    return next;
  } catch (error) {
    const diag = extractFirestoreFailure(error, operation, docPath);
    console.error('[SiteBrandStudio] Firestore reset failed:', {
      databaseId: diag.databaseId,
      docPath: diag.docPath,
      operation: diag.operation,
      errorCode: diag.errorCode,
      errorMessage: diag.errorMessage,
      rejectedFields: schemaIssues,
      payloadKeys,
      payloadFieldTypes,
      error,
    });
    saveSiteBrandSyncMeta({
      status: 'failed',
      databaseId: diag.databaseId,
      lastPublishedAt: getSiteBrandSyncMeta().lastPublishedAt,
      lastPublishedBy: getSiteBrandSyncMeta().lastPublishedBy,
      lastErrorCode: diag.errorCode,
      lastErrorMessage: diag.errorMessage.slice(0, 240),
      lastErrorDocPath: diag.docPath,
      lastErrorOperation: diag.operation,
    });
    throw new SiteBrandSaveError(
      diag.errorCode,
      diag.errorMessage,
      diag.docPath,
      diag.operation,
      diag.databaseId,
      {
        payloadKeys,
        payloadFieldTypes,
        rejectedFields: schemaIssues,
      }
    );
  }
}

export function exportSiteBrandConfigJson(config: SiteBrandConfig): void {
  if (typeof document === 'undefined') return;
  const blob = new Blob([JSON.stringify(config, null, 2)], {
    type: 'application/json;charset=utf-8',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const datePart = new Date().toISOString().slice(0, 10);
  a.href = url;
  a.download = `salon-boumlik-brand-studio-${datePart}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function useSiteBrandConfig(): SiteBrandConfig {
  const [config, setConfig] = useState<SiteBrandConfig>(() => cachedSiteBrandConfig);

  useEffect(() => {
    const unsub = subscribeToSiteBrandConfig(setConfig);
    return () => unsub();
  }, []);

  return config;
}
