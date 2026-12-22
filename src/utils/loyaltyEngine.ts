import { AppointmentBooking, CrmClientProfile, Language } from '../types';
import { pickLang } from './i18n';
import {
  computePointsCashValueMAD,
  getCachedLoyaltyConfig,
  getServiceLoyaltyPoints,
  getServiceRewardLinkedServiceId,
  getServiceRewardPointsCost,
  LoyaltyConfig,
} from './loyaltyConfigStore';

export interface LoyaltyMilestoneTier {
  targetVisits: number;
  tierNumber: number;
  unlocked: boolean;
  isCurrentTarget: boolean;
  rewardTitle: string;
}

export interface LoyaltyProgressState {
  verifiedVisits: number;
  tierSize: number;
  currentTierNumber: number;
  previousMilestone: number;
  nextMilestone: number;
  stepsInCurrentBracket: number;
  displayBracketCount: number;
  visitsRemaining: number;
  progressPercent: number;
  justUnlockedMilestone: number | null;
  unlockedCount: number;
  nextRewardTitle: string;
  justUnlockedRewardTitle: string | null;
  tiers: LoyaltyMilestoneTier[];
}

export const DEFAULT_FALLBACK_POINTS_PER_VISIT = 5;

/**
 * Service-specific loyalty points table calibrated to Salon Boumlik Taroudant margins.
 * Lighter/fast services earn fewer points; standard haircuts earn moderate points;
 * high-value treatments earn higher points.
 */
export const SERVICE_LOYALTY_POINTS: Record<string, number> = {
  wash: 3,
  'black-mask': 3,
  waxing: 3,
  blowout: 3,
  beard: 4,
  'face-mask': 4,
  'black-dye': 4,
  haircut: 6,
  'face-scrub': 6,
  straightening: 8,
  'hair-color': 10,
  protein: 18,
};

export interface BookingLoyaltyPointsBreakdown {
  points: number;
  breakdown: Array<{
    serviceId: string;
    name: string;
    points: number;
  }>;
}

/**
 * Computes loyalty points earned for a single confirmed visit based strictly on
 * the actual services chosen (and price tier for variable services like color/protein).
 */
export function computeBookingLoyaltyPoints(
  booking?: Partial<AppointmentBooking> | null,
  config?: LoyaltyConfig
): BookingLoyaltyPointsBreakdown {
  const cfg = config ?? getCachedLoyaltyConfig();
  const minPts = Math.max(0, Number(cfg.minPointsPerVisit) || 0);
  const maxPts = Math.max(minPts || 1, Number(cfg.maxPointsPerVisit) || 50);
  const madPerPoint = Math.max(1, Number(cfg.madPerPoint) || 10);

  if (!booking) {
    return { points: Math.max(minPts, 1), breakdown: [] };
  }

  const items = Array.isArray(booking.cartItemsSummary) ? booking.cartItemsSummary : [];
  const totalMAD = Number(booking.finalTotalMAD || 0);
  const hasAnyOverride = items.some((item) =>
    Object.prototype.hasOwnProperty.call(cfg.servicePointsOverrides || {}, String(item.serviceId || '').trim())
  );

  // When a final price after bundle discount is present and no custom service override exists,
  // apply the single consistent formula (1 pt per madPerPoint paid on final price).
  if (totalMAD > 0 && !hasAnyOverride) {
    const computedFromFinal = Math.max(minPts, Math.min(maxPts, Math.round(totalMAD / madPerPoint)));
    const breakdown = items.map((item) => {
      const id = String(item.serviceId || '').trim();
      const price = Number(item.finalPrice ?? item.originalPrice ?? 0);
      return {
        serviceId: id,
        name: item.name || id,
        points: getServiceLoyaltyPoints(id, price, cfg),
      };
    });
    return {
      points: computedFromFinal,
      breakdown,
    };
  }

  if (items.length > 0) {
    const breakdown: BookingLoyaltyPointsBreakdown['breakdown'] = [];
    let sum = 0;

    for (const item of items) {
      const id = String(item.serviceId || '').trim();
      const price = Number(item.finalPrice ?? item.originalPrice ?? 0);
      const pts = getServiceLoyaltyPoints(id, price, cfg);

      sum += pts;
      breakdown.push({
        serviceId: id,
        name: item.name || id,
        points: pts,
      });
    }

    const computed = sum > 0 ? sum : totalMAD > 0 ? Math.round(totalMAD / madPerPoint) : minPts;
    return {
      points: Math.max(minPts, Math.min(maxPts, Math.round(computed))),
      breakdown,
    };
  }

  if (totalMAD > 0) {
    return {
      points: Math.max(minPts, Math.min(maxPts, Math.round(totalMAD / madPerPoint))),
      breakdown: [],
    };
  }

  return { points: Math.max(minPts, DEFAULT_FALLBACK_POINTS_PER_VISIT), breakdown: [] };
}

/**
 * Profit-safe progressive visit milestone rewards starting after 5 confirmed visits.
 * Tier 1 (5 visits): Free Hair Wash
 * Tier 2 (10 visits): Free Facial Mask
 * Tier 3 (15 visits): 5 MAD Discount
 * Tier 4+ (20+ visits): 10 MAD VIP Discount
 */
export function getMilestoneRewardLabel(targetVisits: number, lang: Language = 'ar'): string {
  const tierIndex = Math.max(1, Math.round(targetVisits / 5));

  if (tierIndex === 1) {
    return pickLang(lang, {
      ar: 'غسل شعر مجاني',
      en: 'Free Hair Wash',
      es: 'Lavado de cabello gratis',
      amz: 'ⴰⵙⵉⵔⴷ ⵏ ⵓⵣⵣⴰⵔ ⴼⴰⴱⵓⵔ',
      fr: 'Shampoing Gratuit',
      zh: '免费洗发一次',
      pt: 'Lavagem de Cabelo Grátis',
      de: 'Gratis Haarwäsche',
      hi: 'मुफ़्त हेयर वॉश',
    });
  }

  if (tierIndex === 2) {
    return pickLang(lang, {
      ar: 'ماسك للوجه مجاني',
      en: 'Free Facial Mask',
      es: 'Mascarilla facial gratis',
      amz: 'ⴰⵎⴰⵙⴽ ⵏ ⵓⴷⵎ ⴼⴰⴱⵓⵔ',
      fr: 'Masque Visage Gratuit',
      zh: '免费面部护理面膜',
      pt: 'Máscara Facial Grátis',
      de: 'Gratis Gesichtsmaske',
      hi: 'मुफ़्त फ़ेशियल मास्क',
    });
  }

  if (tierIndex === 3) {
    return pickLang(lang, {
      ar: 'تخفيض 5 دراهم',
      en: '5 MAD Discount',
      es: '5 MAD de descuento',
      amz: 'ⴰⵙⵙⵏⵇⵙ 5 MAD',
      fr: 'Remise 5 MAD',
      zh: '立减 5 MAD 优惠',
      pt: 'Desconto de 5 MAD',
      de: '5 MAD Rabatt',
      hi: '5 MAD छूट',
    });
  }

  return pickLang(lang, {
    ar: `تخفيض 10 دراهم VIP (${targetVisits} زيارة)`,
    en: `10 MAD VIP Discount (${targetVisits} Visits)`,
    es: `10 MAD dto. VIP (${targetVisits} visitas)`,
    amz: `ⴰⵙⵙⵏⵇⵙ VIP 10 MAD (${targetVisits})`,
    fr: `Remise VIP 10 MAD (${targetVisits} visites)`,
    zh: `VIP 专享立减 10 MAD (${targetVisits} 次到店)`,
    pt: `Desconto VIP 10 MAD (${targetVisits} visitas)`,
    de: `10 MAD VIP-Rabatt (${targetVisits} Besuche)`,
    hi: `10 MAD VIP छूट (${targetVisits} विज़िट)`,
  });
}

/**
 * Computes strictly verified attendance visits count.
 * Pending, confirmed (not yet attended), cancelled, rejected, and no_show bookings
 * NEVER contribute to loyalty progress.
 */
export function getVerifiedVisitsCount(
  clientBookings: AppointmentBooking[],
  crmProfile?: CrmClientProfile | null
): number {
  const completedBookingsCount = clientBookings.filter((b) => b.status === 'completed').length;
  const storedVerified = typeof crmProfile?.verifiedVisits === 'number' ? crmProfile.verifiedVisits : 0;
  return Math.max(0, Math.max(storedVerified, completedBookingsCount));
}

/**
 * Multi-tier dynamic loyalty progress calculation (5, 10, 15, 20, ...)
 * Driven exclusively by verified attended visits.
 */
export function computeLoyaltyProgress(
  verifiedVisitsInput: number,
  lang: Language = 'ar',
  config?: LoyaltyConfig
): LoyaltyProgressState {
  const cfg = config ?? getCachedLoyaltyConfig();
  const verifiedVisits = Math.max(0, Math.floor(verifiedVisitsInput || 0));
  const tierSize = Math.max(2, Math.round(Number(cfg.visitMilestoneStep) || 5));
  const currentTierNumber = Math.floor(verifiedVisits / tierSize) + 1;
  const previousMilestone = (currentTierNumber - 1) * tierSize;
  const nextMilestone = currentTierNumber * tierSize;
  const stepsInCurrentBracket = verifiedVisits - previousMilestone;
  const justUnlockedMilestone =
    verifiedVisits > 0 && verifiedVisits % tierSize === 0 ? verifiedVisits : null;
  const visitsRemaining = nextMilestone - verifiedVisits;
  const unlockedCount = Math.floor(verifiedVisits / tierSize);

  const displayBracketCount = justUnlockedMilestone ? tierSize : stepsInCurrentBracket;
  const progressPercent = Math.round((stepsInCurrentBracket / tierSize) * 100);

  // Show 4 dynamic tiers as client advances
  const maxVisibleTierCount = Math.max(4, currentTierNumber + 1);
  const tiers: LoyaltyMilestoneTier[] = Array.from({ length: maxVisibleTierCount }, (_, idx) => {
    const tierNumber = idx + 1;
    const targetVisits = tierNumber * tierSize;
    return {
      targetVisits,
      tierNumber,
      unlocked: verifiedVisits >= targetVisits,
      isCurrentTarget: targetVisits === nextMilestone,
      rewardTitle: getMilestoneRewardLabel(Math.round((targetVisits / tierSize) * 5), lang),
    };
  });

  return {
    verifiedVisits,
    tierSize,
    currentTierNumber,
    previousMilestone,
    nextMilestone,
    stepsInCurrentBracket,
    displayBracketCount,
    visitsRemaining,
    progressPercent,
    justUnlockedMilestone,
    unlockedCount,
    nextRewardTitle: getMilestoneRewardLabel(Math.round((nextMilestone / tierSize) * 5), lang),
    justUnlockedRewardTitle: justUnlockedMilestone
      ? getMilestoneRewardLabel(Math.round((justUnlockedMilestone / tierSize) * 5), lang)
      : null,
    tiers,
  };
}

export type LoyaltyPointRewardKind = 'free_wash' | 'free_mask' | 'discount';

export interface LoyaltyPointRewardTier {
  id: string;
  pointsCost: number;
  discountMAD: number;
  rewardKind: LoyaltyPointRewardKind;
  serviceId?: string;
  label: Partial<Record<Language, string>> & {
    ar: string;
    fr: string;
    en: string;
    es: string;
  };
  description: Partial<Record<Language, string>> & {
    ar: string;
    fr: string;
    en: string;
    es: string;
  };
}

/**
 * Fallback point redemption tiers strictly aligned to the single formula (10 pts = 1 MAD):
 * 50 pts -> 5 MAD Discount
 * 100 pts -> 10 MAD VIP Discount
 * 100 pts -> Free Hair Wash (wash = 10 MAD × 10)
 * 150 pts -> Free Facial Mask (face-mask = 15 MAD × 10)
 */
export const LOYALTY_POINT_TIERS: LoyaltyPointRewardTier[] = [
  {
    id: 'tier-free-wash',
    pointsCost: 100,
    discountMAD: 0,
    rewardKind: 'free_wash',
    serviceId: 'wash',
    label: {
      ar: 'غسل شعر مجاني',
      fr: 'Shampoing Gratuit',
      en: 'Free Hair Wash',
      es: 'Lavado Gratis',
      amz: 'ⴰⵙⵉⵔⴷ ⵏ ⵓⵣⵣⴰⵔ ⴼⴰⴱⵓⵔ',
      zh: '免费洗发',
      pt: 'Lavagem Grátis',
      de: 'Gratis Haarwäsche',
      hi: 'मुफ़्त हेयर वॉश',
    },
    description: {
      ar: 'مكافأة بعد 5+ زيارات مؤكدة تقريباً',
      fr: 'Débloqué après ~5+ visites confirmées',
      en: 'Unlocked after ~5+ verified visits',
      es: 'Tras ~5+ visitas verificadas',
      amz: 'ⴷⴼⴼⵉⵔ 5+ ⵜⵉⵔⵣⵉⵡⵉⵏ',
      zh: '累计约 5+ 次确认到店即可兑换',
      pt: 'Desbloqueado após ~5+ visitas confirmadas',
      de: 'Freigeschaltet nach ca. 5+ bestätigten Besuchen',
      hi: 'लगभग 5+ सत्यापित विज़िट के बाद अनलॉक',
    },
  },
  {
    id: 'tier-free-mask',
    pointsCost: 150,
    discountMAD: 0,
    rewardKind: 'free_mask',
    serviceId: 'face-mask',
    label: {
      ar: 'ماسك للوجه مجاني',
      fr: 'Masque Visage Gratuit',
      en: 'Free Facial Mask',
      es: 'Mascarilla Gratis',
      amz: 'ⴰⵎⴰⵙⴽ ⵏ ⵓⴷⵎ ⴼⴰⴱⵓⵔ',
      zh: '免费面部面膜',
      pt: 'Máscara Facial Grátis',
      de: 'Gratis Gesichtsmaske',
      hi: 'मुफ़्त फ़ेशियल मास्क',
    },
    description: {
      ar: 'قناع عناية منعش مجاناً في زيارتك القادمة',
      fr: 'Soin masque offert lors de votre visite',
      en: 'Complimentary refreshing facial mask',
      es: 'Mascarilla facial gratis en tu visita',
      amz: 'ⴰⵎⴰⵙⴽ ⴼⴰⴱⵓⵔ ⵉ ⵓⴷⵎ',
      zh: '下次到店免费享受清爽面部护理面膜',
      pt: 'Máscara facial refrescante grátis na visita',
      de: 'Erfrischende Gesichtsmaske beim Besuch gratis',
      hi: 'अगली विज़िट पर ताज़ा फ़ेशियल मास्क मुफ़्त',
    },
  },
  {
    id: 'tier-5mad',
    pointsCost: 50,
    discountMAD: 5,
    rewardKind: 'discount',
    label: {
      ar: 'تخفيض 5 دراهم',
      fr: 'Remise 5 MAD',
      en: '5 MAD Discount',
      es: '5 MAD dto.',
      amz: 'ⴰⵙⵙⵏⵇⵙ 5 MAD',
      zh: '立减 5 MAD',
      pt: 'Desconto 5 MAD',
      de: '5 MAD Rabatt',
      hi: '5 MAD छूट',
    },
    description: {
      ar: 'يُخصم تلقائياً من مجموع حجزك القادم',
      fr: 'Déduit automatiquement de votre prochain RDV',
      en: 'Auto-applied on your next booking total',
      es: 'Aplicado automáticamente en tu próxima cita',
      amz: 'ⵉⵜⵜⵓⵙⵎⵔⵙ ⴳ ⵓⵙⵉⵀⵍ ⵉⴷⴷⴰⵏ',
      zh: '下次预约总额中自动抵扣',
      pt: 'Aplicado automaticamente na próxima reserva',
      de: 'Automatisch bei der nächsten Buchung abgezogen',
      hi: 'आपकी अगली बुकिंग के कुल पर अपने आप लागू',
    },
  },
  {
    id: 'tier-10mad',
    pointsCost: 100,
    discountMAD: 10,
    rewardKind: 'discount',
    label: {
      ar: 'تخفيض 10 دراهم VIP',
      fr: 'Remise VIP 10 MAD',
      en: '10 MAD VIP Discount',
      es: '10 MAD dto. VIP',
      amz: 'ⴰⵙⵙⵏⵇⵙ VIP 10 MAD',
      zh: 'VIP 立减 10 MAD',
      pt: 'Desconto VIP 10 MAD',
      de: '10 MAD VIP-Rabatt',
      hi: '10 MAD VIP छूट',
    },
    description: {
      ar: 'مكافأة الولاء المتقدمة للزبناء الدائمين',
      fr: 'Récompense fidélité avancée',
      en: 'Top-tier reward for loyal regular clients',
      es: 'Recompensa VIP para clientes habituales',
      amz: 'ⵜⴰⵙⵎⵖⵓⵔⵜ VIP ⵉ ⵉⵎⵙⴰⵖⵏ ⵉⵇⴱⵓⵔⵏ',
      zh: '回馈老客户的尊享会员礼遇',
      pt: 'Recompensa VIP para clientes fiéis',
      de: 'Top-Prämie für treue Stammkunden',
      hi: 'नियमित ग्राहकों के लिए शीर्ष VIP इनाम',
    },
  },
];

export function getEffectiveLoyaltyTiers(
  config?: LoyaltyConfig,
  priceMap?: Record<string, number>
): LoyaltyPointRewardTier[] {
  const cfg = config ?? getCachedLoyaltyConfig();
  const pointsPerMad = Math.max(1, Number(cfg.pointsPerMad) || 10);
  const tiers: LoyaltyPointRewardTier[] = [];

  for (const sr of cfg.serviceRewards || []) {
    if (!sr.enabled) continue;
    const serviceId = getServiceRewardLinkedServiceId(sr);
    const computedCost = getServiceRewardPointsCost(sr, priceMap, cfg);
    if (computedCost === null || computedCost <= 0) continue;
    tiers.push({
      id: sr.id,
      pointsCost: computedCost,
      discountMAD: 0,
      rewardKind: sr.rewardKind,
      serviceId,
      label: {
        ar: sr.labelAr || (sr.rewardKind === 'free_mask' ? 'ماسك للوجه مجاني' : 'غسل شعر مجاني'),
        fr: sr.labelFr || (sr.rewardKind === 'free_mask' ? 'Masque Visage Gratuit' : 'Shampoing Gratuit'),
        en: sr.labelEn || (sr.rewardKind === 'free_mask' ? 'Free Facial Mask' : 'Free Hair Wash'),
        es: sr.rewardKind === 'free_mask' ? 'Mascarilla Gratis' : 'Lavado Gratis',
      },
      description: {
        ar: sr.descriptionAr || 'مكافأة خدمة مجانية من نقاط الولاء',
        fr: sr.descriptionFr || 'Service offert via vos points',
        en: sr.descriptionEn || 'Complimentary service via loyalty points',
        es: 'Servicio gratis con tus puntos',
      },
    });
  }

  for (const ct of cfg.cashTiers || []) {
    if (!ct.enabled) continue;
    const safeDiscount = Math.max(0, Number(ct.discountMAD) || 0);
    if (safeDiscount <= 0) continue;
    const computedCost = Math.max(1, Math.round(safeDiscount * pointsPerMad));
    const labelAr = ct.labelAr || `تخفيض ${safeDiscount} دراهم`;
    const labelFr = ct.labelFr || `Remise ${safeDiscount} MAD`;
    const labelEn = ct.labelEn || `${safeDiscount} MAD Discount`;
    tiers.push({
      id: ct.id,
      pointsCost: computedCost,
      discountMAD: safeDiscount,
      rewardKind: 'discount',
      label: {
        ar: labelAr,
        fr: labelFr,
        en: labelEn,
        es: `${safeDiscount} MAD dto.`,
      },
      description: {
        ar: `${computedCost} pts = ${safeDiscount} MAD`,
        fr: `${computedCost} pts = ${safeDiscount} MAD`,
        en: `${computedCost} pts = ${safeDiscount} MAD`,
        es: `${computedCost} pts = ${safeDiscount} MAD`,
      },
    });
  }

  return tiers.sort((a, b) => a.pointsCost - b.pointsCost || a.discountMAD - b.discountMAD);
}

export interface ClientLoyaltyPointsSummary {
  pointsBalance: number;
  pointsEarnedTotal: number;
  pointsRedeemedTotal: number;
  pointsCashValueMAD: number;
  pointsPerMad: number;
  madPerPoint: number;
  maxDiscountPerTicketMAD: number;
  allowStackingMilestoneAndPoints: boolean;
  activeDiscountMAD: number;
  nextTier: LoyaltyPointRewardTier | null;
  pointsRemainingForNextTier: number;
  progressToNextTierPct: number;
  canRedeemAny: boolean;
  tiers: LoyaltyPointRewardTier[];
}

export function computeClientPointsSummary(
  verifiedVisits: number,
  crmProfile?: CrmClientProfile | null,
  clientBookings?: AppointmentBooking[],
  config?: LoyaltyConfig,
  priceMap?: Record<string, number>
): ClientLoyaltyPointsSummary {
  const cfg = config ?? getCachedLoyaltyConfig();
  const safeVisits = Math.max(0, Math.floor(verifiedVisits || 0));
  const storedRedeemed =
    typeof crmProfile?.pointsRedeemedTotal === 'number'
      ? Math.max(0, crmProfile.pointsRedeemedTotal)
      : 0;
  const hasStoredPoints =
    typeof crmProfile?.loyaltyPoints === 'number' ||
    typeof crmProfile?.pointsEarnedTotal === 'number';

  let pointsEarnedTotal: number;
  let pointsBalance: number;

  if (hasStoredPoints) {
    const storedBalance =
      typeof crmProfile?.loyaltyPoints === 'number'
        ? Math.max(0, Math.round(crmProfile.loyaltyPoints))
        : 0;
    const storedEarned =
      typeof crmProfile?.pointsEarnedTotal === 'number'
        ? Math.max(0, Math.round(crmProfile.pointsEarnedTotal))
        : storedBalance + storedRedeemed;

    pointsBalance = storedBalance;
    pointsEarnedTotal = Math.max(storedEarned, storedBalance + storedRedeemed);
  } else {
    const completedList = (clientBookings || []).filter((b) => b.status === 'completed');
    const estimatedFromBookings =
      completedList.length > 0
        ? completedList.reduce((sum, b) => sum + computeBookingLoyaltyPoints(b, cfg).points, 0)
        : 0;
    const unrecordedVisits = Math.max(0, safeVisits - completedList.length);
    const baselineEarned =
      estimatedFromBookings + unrecordedVisits * DEFAULT_FALLBACK_POINTS_PER_VISIT;

    pointsEarnedTotal = Math.max(0, baselineEarned);
    pointsBalance = Math.max(0, pointsEarnedTotal - storedRedeemed);
  }

  const effectiveTiers = getEffectiveLoyaltyTiers(cfg, priceMap);
  const tierPool = effectiveTiers.length > 0 ? effectiveTiers : LOYALTY_POINT_TIERS;
  const nextTier =
    tierPool.find((t) => pointsBalance < t.pointsCost) || tierPool[tierPool.length - 1];

  const pointsRemainingForNextTier = Math.max(0, nextTier.pointsCost - pointsBalance);
  const progressToNextTierPct = Math.min(
    100,
    Math.round((pointsBalance / Math.max(1, nextTier.pointsCost)) * 100)
  );
  const canRedeemAny = tierPool.some((t) => pointsBalance >= t.pointsCost);
  const pointsCashValueMAD = computePointsCashValueMAD(pointsBalance, cfg);

  return {
    pointsBalance,
    pointsEarnedTotal,
    pointsRedeemedTotal: storedRedeemed,
    pointsCashValueMAD,
    pointsPerMad: cfg.pointsPerMad,
    madPerPoint: cfg.madPerPoint,
    maxDiscountPerTicketMAD: cfg.maxDiscountPerTicketMAD,
    allowStackingMilestoneAndPoints: cfg.allowStackingMilestoneAndPoints,
    activeDiscountMAD: Math.max(0, crmProfile?.customDiscountMAD ?? 0),
    nextTier,
    pointsRemainingForNextTier,
    progressToNextTierPct,
    canRedeemAny,
    tiers: tierPool,
  };
}
