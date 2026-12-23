import { useEffect, useState } from 'react';
import { doc, onSnapshot, setDoc } from 'firebase/firestore';
import { BASE_SERVICES } from './pricingEngine';
import { Language } from '../types';
import { db } from './firebase';
import { recordFirestoreRead, recordFirestoreWrite } from './firestoreQuotaStore';
import { safeStorageGet, safeStorageRemove, safeStorageSet } from './safeBrowser';

export const LOYALTY_CONFIG_STORAGE_KEY = 'salon_boumlik_loyalty_config_v1';
const LOYALTY_CONFIG_DOC_ID = 'loyaltyConfig';

export interface LoyaltyCashTier {
  id: string;
  pointsCost: number;
  discountMAD: number;
  enabled: boolean;
  labelAr?: string;
  labelFr?: string;
  labelEn?: string;
}

export interface LoyaltyServiceReward {
  id: string;
  rewardKind: 'free_wash' | 'free_mask';
  serviceId?: string;
  pointsCost: number;
  enabled: boolean;
  labelAr: string;
  labelFr: string;
  labelEn: string;
  descriptionAr?: string;
  descriptionFr?: string;
  descriptionEn?: string;
}

export interface LoyaltyConfig {
  id: 'loyaltyConfig';
  /** Default earning rule: how many MAD spent yields 1 loyalty point (e.g. 10 = 1 pt per 10 MAD). */
  madPerPoint: number;
  /** Cash conversion rate: how many loyalty points equal 1 MAD discount (e.g. 10 = 10 pts per 1 MAD, 50 pts = 5 MAD). */
  pointsPerMad: number;
  /** Minimum points granted on a confirmed visit when price > 0 (or fallback). */
  minPointsPerVisit: number;
  /** Maximum points granted on a single confirmed visit. */
  maxPointsPerVisit: number;
  /** Hard cap on loyalty discount usable on a single ticket (in MAD). */
  maxDiscountPerTicketMAD: number;
  /** Confirmed visits needed per milestone reward (default: 5). */
  visitMilestoneStep: number;
  /** Whether a visit milestone reward and a points cash discount can stack on the same booking. */
  allowStackingMilestoneAndPoints: boolean;
  /** Optional explicit per-service points overrides (serviceId -> points). */
  servicePointsOverrides: Record<string, number>;
  /** Editable cash discount conversion tiers. */
  cashTiers: LoyaltyCashTier[];
  /** Optional non-cash service rewards redeemable with points. */
  serviceRewards: LoyaltyServiceReward[];
  updatedBy: string;
  updatedAt: string;
}

export interface LoyaltyConfigSaveResult {
  savedToCloud: boolean;
  savedLocally: boolean;
  errorCode?: string;
  errorMessage?: string;
  config: LoyaltyConfig;
}

export const DEFAULT_LOYALTY_CONFIG: LoyaltyConfig = {
  id: 'loyaltyConfig',
  madPerPoint: 10,
  pointsPerMad: 10,
  minPointsPerVisit: 1,
  maxPointsPerVisit: 50,
  maxDiscountPerTicketMAD: 15,
  visitMilestoneStep: 5,
  allowStackingMilestoneAndPoints: false,
  servicePointsOverrides: {},
  cashTiers: [
    {
      id: 'tier-5mad',
      pointsCost: 50,
      discountMAD: 5,
      enabled: true,
      labelAr: 'تخفيض 5 دراهم',
      labelFr: 'Remise 5 MAD',
      labelEn: '5 MAD Discount',
    },
    {
      id: 'tier-10mad',
      pointsCost: 100,
      discountMAD: 10,
      enabled: true,
      labelAr: 'تخفيض 10 دراهم VIP',
      labelFr: 'Remise VIP 10 MAD',
      labelEn: '10 MAD VIP Discount',
    },
  ],
  serviceRewards: [
    {
      id: 'tier-free-wash',
      rewardKind: 'free_wash',
      serviceId: 'wash',
      pointsCost: 100, // strictly wash price (10 MAD) × 10 pts/MAD — auto-synced to live shop_pricing
      enabled: true,
      labelAr: 'غسل شعر مجاني',
      labelFr: 'Shampoing Gratuit',
      labelEn: 'Free Hair Wash',
      descriptionAr: 'مكافأة خدمة مجانية في زيارتك القادمة',
      descriptionFr: 'Soin shampoing offert lors de votre visite',
      descriptionEn: 'Complimentary hair wash on your next visit',
    },
    {
      id: 'tier-free-mask',
      rewardKind: 'free_mask',
      serviceId: 'face-mask',
      pointsCost: 150, // strictly face-mask price (15 MAD) × 10 pts/MAD — auto-synced to live shop_pricing
      enabled: true,
      labelAr: 'ماسك للوجه مجاني',
      labelFr: 'Masque Visage Gratuit',
      labelEn: 'Free Facial Mask',
      descriptionAr: 'قناع عناية منعش مجاناً في زيارتك القادمة',
      descriptionFr: 'Soin masque offert lors de votre visite',
      descriptionEn: 'Complimentary refreshing facial mask',
    },
  ],
  updatedBy: 'default',
  updatedAt: '2026-01-01T00:00:00.000Z',
};

export function getServiceRewardLinkedServiceId(
  reward: Pick<LoyaltyServiceReward, 'rewardKind' | 'serviceId'>
): string {
  if (reward.serviceId && reward.serviceId.trim()) return reward.serviceId.trim();
  return reward.rewardKind === 'free_mask' ? 'face-mask' : 'wash';
}

export function getRealServicePriceMAD(
  serviceId: string,
  priceMap?: Record<string, number>
): number | null {
  const id = String(serviceId || '').trim();
  if (!id) return null;
  const fromMap = priceMap?.[id];
  if (typeof fromMap === 'number' && Number.isFinite(fromMap) && fromMap > 0) {
    return fromMap;
  }
  const fromCatalog = BASE_SERVICES.find((s) => s.id === id)?.basePrice;
  if (typeof fromCatalog === 'number' && Number.isFinite(fromCatalog) && fromCatalog > 0) {
    return fromCatalog;
  }
  return null;
}

/**
 * Single conversion formula: redeeming a free service strictly costs
 * `servicePriceMAD * pointsPerMad` (default: 10 pts per 1 MAD).
 * Returns `null` if the service is truly unpriced.
 */
export function getServiceRewardPointsCost(
  reward: Pick<LoyaltyServiceReward, 'rewardKind' | 'serviceId'>,
  priceMap?: Record<string, number>,
  config: Pick<LoyaltyConfig, 'pointsPerMad'> = cachedLoyaltyConfig
): number | null {
  const serviceId = getServiceRewardLinkedServiceId(reward);
  const realPrice = getRealServicePriceMAD(serviceId, priceMap);
  if (realPrice === null || realPrice <= 0) return null;
  const rate = Math.max(1, Number(config.pointsPerMad) || 10);
  return Math.round(realPrice * rate);
}

function clampNum(val: unknown, fallback: number, min: number, max: number): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

function clampInt(val: unknown, fallback: number, min: number, max: number): number {
  return Math.round(clampNum(val, fallback, min, max));
}

function safeId(raw: unknown, fallback: string): string {
  const cleaned = String(raw || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '-')
    .slice(0, 48);
  return cleaned.length >= 2 ? cleaned : fallback;
}

export function sanitizeLoyaltyConfig(raw: Partial<LoyaltyConfig> | null | undefined): LoyaltyConfig {
  const src = raw && typeof raw === 'object' ? raw : {};
  const madPerPoint = clampNum(src.madPerPoint, DEFAULT_LOYALTY_CONFIG.madPerPoint, 1, 200);
  const pointsPerMad = clampNum(src.pointsPerMad, DEFAULT_LOYALTY_CONFIG.pointsPerMad, 1, 200);
  const minPointsPerVisit = clampInt(src.minPointsPerVisit, DEFAULT_LOYALTY_CONFIG.minPointsPerVisit, 0, 50);
  const maxPointsPerVisit = clampInt(
    src.maxPointsPerVisit,
    DEFAULT_LOYALTY_CONFIG.maxPointsPerVisit,
    Math.max(1, minPointsPerVisit),
    500
  );
  const maxDiscountPerTicketMAD = clampNum(
    src.maxDiscountPerTicketMAD,
    DEFAULT_LOYALTY_CONFIG.maxDiscountPerTicketMAD,
    0,
    500
  );
  const visitMilestoneStep = clampInt(
    src.visitMilestoneStep,
    DEFAULT_LOYALTY_CONFIG.visitMilestoneStep,
    2,
    50
  );
  const allowStackingMilestoneAndPoints =
    typeof src.allowStackingMilestoneAndPoints === 'boolean'
      ? src.allowStackingMilestoneAndPoints
      : DEFAULT_LOYALTY_CONFIG.allowStackingMilestoneAndPoints;

  const servicePointsOverrides: Record<string, number> = {};
  if (src.servicePointsOverrides && typeof src.servicePointsOverrides === 'object') {
    for (const [k, v] of Object.entries(src.servicePointsOverrides)) {
      const key = String(k || '').trim().slice(0, 64);
      const n = Number(v);
      if (key && Number.isFinite(n) && n >= 0 && n <= 500) {
        servicePointsOverrides[key] = Math.round(n);
      }
    }
  }

  const rawCashTiers = Array.isArray(src.cashTiers) ? src.cashTiers : DEFAULT_LOYALTY_CONFIG.cashTiers;
  const cashTiers: LoyaltyCashTier[] = rawCashTiers
    .slice(0, 12)
    .map((tier, idx) => {
      const discountMAD = clampNum(tier?.discountMAD, (idx + 1) * 5, 1, 500);
      // Strictly enforce single conversion formula: pointsCost = discountMAD * pointsPerMad
      const enforcedPointsCost = Math.max(1, Math.round(discountMAD * pointsPerMad));
      return {
        id: safeId(tier?.id, `cash-tier-${idx + 1}`),
        pointsCost: enforcedPointsCost,
        discountMAD,
        enabled: typeof tier?.enabled === 'boolean' ? tier.enabled : true,
        labelAr: typeof tier?.labelAr === 'string' ? tier.labelAr.trim().slice(0, 80) : undefined,
        labelFr: typeof tier?.labelFr === 'string' ? tier.labelFr.trim().slice(0, 80) : undefined,
        labelEn: typeof tier?.labelEn === 'string' ? tier.labelEn.trim().slice(0, 80) : undefined,
      };
    })
    .sort((a, b) => a.discountMAD - b.discountMAD);

  const rawServiceRewards = Array.isArray(src.serviceRewards)
    ? src.serviceRewards
    : DEFAULT_LOYALTY_CONFIG.serviceRewards;
  const serviceRewards: LoyaltyServiceReward[] = rawServiceRewards
    .slice(0, 6)
    .map((reward, idx) => {
      const kind: 'free_wash' | 'free_mask' =
        reward?.rewardKind === 'free_mask' ? 'free_mask' : 'free_wash';
      const fallback =
        DEFAULT_LOYALTY_CONFIG.serviceRewards.find((d) => d.rewardKind === kind) ||
        DEFAULT_LOYALTY_CONFIG.serviceRewards[0];
      const serviceId = getServiceRewardLinkedServiceId({
        rewardKind: kind,
        serviceId: typeof reward?.serviceId === 'string' ? reward.serviceId : fallback.serviceId,
      });
      const derivedCost = getServiceRewardPointsCost(
        { rewardKind: kind, serviceId },
        undefined,
        { pointsPerMad }
      );
      return {
        id: safeId(reward?.id, `srv-reward-${idx + 1}`),
        rewardKind: kind,
        serviceId,
        pointsCost: derivedCost ?? fallback.pointsCost,
        enabled: typeof reward?.enabled === 'boolean' ? reward.enabled : true,
        labelAr: (typeof reward?.labelAr === 'string' && reward.labelAr.trim()
          ? reward.labelAr.trim()
          : fallback.labelAr
        ).slice(0, 80),
        labelFr: (typeof reward?.labelFr === 'string' && reward.labelFr.trim()
          ? reward.labelFr.trim()
          : fallback.labelFr
        ).slice(0, 80),
        labelEn: (typeof reward?.labelEn === 'string' && reward.labelEn.trim()
          ? reward.labelEn.trim()
          : fallback.labelEn
        ).slice(0, 80),
        descriptionAr:
          typeof reward?.descriptionAr === 'string'
            ? reward.descriptionAr.trim().slice(0, 140)
            : fallback.descriptionAr,
        descriptionFr:
          typeof reward?.descriptionFr === 'string'
            ? reward.descriptionFr.trim().slice(0, 140)
            : fallback.descriptionFr,
        descriptionEn:
          typeof reward?.descriptionEn === 'string'
            ? reward.descriptionEn.trim().slice(0, 140)
            : fallback.descriptionEn,
      };
    });

  return {
    id: 'loyaltyConfig',
    madPerPoint,
    pointsPerMad,
    minPointsPerVisit,
    maxPointsPerVisit,
    maxDiscountPerTicketMAD,
    visitMilestoneStep,
    allowStackingMilestoneAndPoints,
    servicePointsOverrides,
    cashTiers: cashTiers.length > 0 ? cashTiers : DEFAULT_LOYALTY_CONFIG.cashTiers,
    serviceRewards,
    updatedBy: String(src.updatedBy || 'default').trim().slice(0, 80) || 'default',
    updatedAt:
      typeof src.updatedAt === 'string' && src.updatedAt.trim()
        ? src.updatedAt.trim().slice(0, 64)
        : new Date().toISOString(),
  };
}

function readLocalLoyaltyConfig(): LoyaltyConfig | null {
  try {
    const raw = safeStorageGet(LOYALTY_CONFIG_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<LoyaltyConfig>;
    return sanitizeLoyaltyConfig(parsed);
  } catch {
    return null;
  }
}

function writeLocalLoyaltyConfig(config: LoyaltyConfig): boolean {
  try {
    safeStorageSet(LOYALTY_CONFIG_STORAGE_KEY, JSON.stringify(config));
    return true;
  } catch {
    return false;
  }
}

let cachedLoyaltyConfig: LoyaltyConfig = readLocalLoyaltyConfig() || DEFAULT_LOYALTY_CONFIG;
let activeUnsub: (() => void) | null = null;
const configListeners = new Set<(cfg: LoyaltyConfig) => void>();

function notifyListeners(cfg: LoyaltyConfig): void {
  cachedLoyaltyConfig = cfg;
  configListeners.forEach((cb) => {
    try {
      cb(cfg);
    } catch {
      // ignore listener errors
    }
  });
}

function ensureLoyaltyConfigListener(): void {
  if (activeUnsub) return;
  try {
    const ref = doc(db, 'settings', LOYALTY_CONFIG_DOC_ID);
    activeUnsub = onSnapshot(
      ref,
      (snap) => {
        recordFirestoreRead(1, 'loyalty_config_stream', true);
        if (snap.exists()) {
          const remote = sanitizeLoyaltyConfig(snap.data() as Partial<LoyaltyConfig>);
          writeLocalLoyaltyConfig(remote);
          notifyListeners(remote);
        }
      },
      (err) => {
        // Silently retain local/default config if Firestore rules block or offline
        const code = (err as { code?: string })?.code;
        if (code !== 'permission-denied') {
          console.warn('[LoyaltyConfig] snapshot warning:', err);
        }
      }
    );
  } catch (err) {
    console.warn('[LoyaltyConfig] listener init warning:', err);
  }
}

export function getCachedLoyaltyConfig(): LoyaltyConfig {
  return cachedLoyaltyConfig;
}

export function subscribeToLoyaltyConfig(listener: (cfg: LoyaltyConfig) => void): () => void {
  configListeners.add(listener);
  ensureLoyaltyConfigListener();
  listener(cachedLoyaltyConfig);
  return () => {
    configListeners.delete(listener);
    if (configListeners.size === 0 && activeUnsub) {
      try {
        activeUnsub();
      } catch {
        // ignore
      }
      activeUnsub = null;
    }
  };
}

export function useLoyaltyConfig(): LoyaltyConfig {
  const [cfg, setCfg] = useState<LoyaltyConfig>(() => cachedLoyaltyConfig);

  useEffect(() => {
    return subscribeToLoyaltyConfig((next) => {
      setCfg(next);
    });
  }, []);

  return cfg;
}

export async function saveLoyaltyConfig(
  draft: Partial<LoyaltyConfig>,
  updatedBy = 'master'
): Promise<LoyaltyConfigSaveResult> {
  const sanitized = sanitizeLoyaltyConfig({
    ...cachedLoyaltyConfig,
    ...draft,
    id: 'loyaltyConfig',
    updatedBy: String(updatedBy || 'master').trim().slice(0, 80) || 'master',
    updatedAt: new Date().toISOString(),
  });

  const savedLocally = writeLocalLoyaltyConfig(sanitized);
  notifyListeners(sanitized);

  try {
    await setDoc(doc(db, 'settings', LOYALTY_CONFIG_DOC_ID), sanitized);
    recordFirestoreWrite(1, 'loyalty_config_save');
    return { savedToCloud: true, savedLocally, config: sanitized };
  } catch (err) {
    const code = (err as { code?: string })?.code || 'unknown';
    const message = err instanceof Error ? err.message : String(err);
    return {
      savedToCloud: false,
      savedLocally,
      errorCode: code,
      errorMessage: message,
      config: sanitized,
    };
  }
}

export async function resetLoyaltyConfigToDefaults(
  updatedBy = 'master'
): Promise<LoyaltyConfigSaveResult> {
  try {
    safeStorageRemove(LOYALTY_CONFIG_STORAGE_KEY);
  } catch {
    // ignore
  }
  return saveLoyaltyConfig({ ...DEFAULT_LOYALTY_CONFIG, servicePointsOverrides: {} }, updatedBy);
}

/**
 * Computes loyalty points earned for a single service using explicit admin override
 * when set, otherwise the default earning rule (`priceMAD / madPerPoint`).
 */
export function getServiceLoyaltyPoints(
  serviceId: string,
  priceMAD: number,
  config: LoyaltyConfig = cachedLoyaltyConfig
): number {
  const id = String(serviceId || '').trim();
  const overrides = config.servicePointsOverrides || {};
  if (Object.prototype.hasOwnProperty.call(overrides, id)) {
    const ov = Number(overrides[id]);
    if (Number.isFinite(ov) && ov >= 0) return Math.round(ov);
  }
  const safePrice = Number.isFinite(priceMAD) && priceMAD > 0 ? priceMAD : 0;
  if (safePrice <= 0) return 0;
  const divisor = Math.max(1, Number(config.madPerPoint) || 10);
  return Math.max(1, Math.round(safePrice / divisor));
}

/**
 * Computes exact cash value in MAD for a given loyalty points balance.
 * Example: 50 pts with pointsPerMad=10 -> 5 MAD; 25 pts -> 2.5 MAD.
 */
export function computePointsCashValueMAD(
  points: number,
  config: LoyaltyConfig = cachedLoyaltyConfig
): number {
  const safePts = Math.max(0, Number(points) || 0);
  const rate = Math.max(1, Number(config.pointsPerMad) || 10);
  return Math.round((safePts / rate) * 100) / 100;
}

export function formatMADValue(amount: number): string {
  const rounded = Math.round((Number(amount) || 0) * 100) / 100;
  if (Number.isInteger(rounded)) return String(rounded);
  return rounded.toFixed(2).replace(/0$/, '');
}

export function formatPointsCashEquivalent(
  points: number,
  config: LoyaltyConfig = cachedLoyaltyConfig,
  lang: Language = 'ar'
): string {
  const pts = Math.max(0, Math.round(Number(points) || 0));
  const mad = computePointsCashValueMAD(pts, config);
  const madText = formatMADValue(mad);
  if (lang === 'ar') return `${pts} pts = ${madText} MAD`;
  if (lang === 'fr') return `${pts} pts = ${madText} MAD`;
  return `${pts} pts = ${madText} MAD`;
}

export function computeMaxRedeemableDiscountMAD(
  pointsBalance: number,
  ticketTotalMAD: number,
  config: LoyaltyConfig = cachedLoyaltyConfig
): { maxDiscountMAD: number; maxPointsNeeded: number } {
  const cashVal = computePointsCashValueMAD(pointsBalance, config);
  const ticketCap = Math.max(0, Number(ticketTotalMAD) || 0);
  const configCap = Math.max(0, Number(config.maxDiscountPerTicketMAD) || 0);
  const rawMax = Math.min(cashVal, ticketCap > 0 ? ticketCap : cashVal, configCap > 0 ? configCap : cashVal);
  const maxDiscountMAD = Math.max(0, Math.floor(rawMax));
  const maxPointsNeeded = Math.ceil(maxDiscountMAD * Math.max(1, Number(config.pointsPerMad) || 10));
  return { maxDiscountMAD, maxPointsNeeded };
}

export function getAllServicesWithDefaultLoyaltyPoints(
  priceMap?: Record<string, number>,
  config: LoyaltyConfig = cachedLoyaltyConfig
): Array<{
  serviceId: string;
  priceMAD: number | null;
  formulaPoints: number | null;
  effectivePoints: number | null;
  redeemPoints: number | null;
  isOverridden: boolean;
}> {
  const divisor = Math.max(1, Number(config.madPerPoint) || 10);
  const rate = Math.max(1, Number(config.pointsPerMad) || 10);
  return BASE_SERVICES.map((srv) => {
    const priceMAD = getRealServicePriceMAD(srv.id, priceMap);
    const formulaPoints = priceMAD !== null ? Math.max(1, Math.round(priceMAD / divisor)) : null;
    const redeemPoints = priceMAD !== null ? Math.round(priceMAD * rate) : null;
    const hasOverride = Object.prototype.hasOwnProperty.call(
      config.servicePointsOverrides || {},
      srv.id
    );
    const effectivePoints = hasOverride
      ? Math.max(0, Math.round(Number(config.servicePointsOverrides[srv.id]) || 0))
      : formulaPoints;
    return {
      serviceId: srv.id,
      priceMAD,
      formulaPoints,
      effectivePoints,
      redeemPoints,
      isOverridden: hasOverride,
    };
  });
}

// ---------- Firestore-safe Caisse Note Tag Helpers ----------
// Caisse entries in firestore.rules have a strict hasOnly([...]) key allowlist.
// Storing the compact tag inside `note` records redeemed points & discount MAD
// reliably across devices without modifying firestore.rules or breaking math.

export interface CaisseLoyaltyNoteMeta {
  pointsRedeemed: number;
  discountMAD: number;
  rewardLabel?: string;
}

const LOYALTY_NOTE_REGEX = /\[LOYALTY:-?(\d+)pts\/-?(\d+(?:\.\d+)?)MAD(?:\|([^\]]+))?\]/i;

export function formatLoyaltyNoteTag(meta: CaisseLoyaltyNoteMeta): string {
  const pts = Math.max(0, Math.round(Number(meta.pointsRedeemed) || 0));
  const disc = Math.max(0, Math.round((Number(meta.discountMAD) || 0) * 100) / 100);
  if (pts <= 0 && disc <= 0) return '';
  const cleanLabel = meta.rewardLabel
    ? String(meta.rewardLabel).replace(/[[\]|]/g, ' ').trim().slice(0, 48)
    : '';
  return cleanLabel
    ? `[LOYALTY:-${pts}pts/-${disc}MAD|${cleanLabel}]`
    : `[LOYALTY:-${pts}pts/-${disc}MAD]`;
}

export function appendLoyaltyTagToNote(
  baseNote: string | undefined,
  meta: CaisseLoyaltyNoteMeta
): string {
  const tag = formatLoyaltyNoteTag(meta);
  const cleaned = String(baseNote || '').replace(LOYALTY_NOTE_REGEX, '').trim();
  if (!tag) return cleaned.slice(0, 400);
  const combined = cleaned ? `${cleaned} ${tag}` : tag;
  return combined.slice(0, 400);
}

export function parseLoyaltyNoteMeta(note?: string): CaisseLoyaltyNoteMeta | null {
  if (!note) return null;
  const match = String(note).match(LOYALTY_NOTE_REGEX);
  if (!match) return null;
  const pointsRedeemed = Math.max(0, parseInt(match[1], 10) || 0);
  const discountMAD = Math.max(0, parseFloat(match[2]) || 0);
  const rewardLabel = match[3] ? match[3].trim() : undefined;
  if (pointsRedeemed <= 0 && discountMAD <= 0) return null;
  return { pointsRedeemed, discountMAD, rewardLabel };
}

export function stripLoyaltyNoteTag(note?: string): string {
  return String(note || '').replace(LOYALTY_NOTE_REGEX, '').trim();
}
