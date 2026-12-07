import React, { useEffect, useState } from 'react';
import {
  TrendingUp,
  Scissors,
  Clock,
  Clock3,
  Calendar,
  Ban,
  CheckCircle2,
  Star,
  Gift,
  Plus,
  Trash2,
  Save,
  Search,
  MessageCircle,
  ListPlus,
  ShieldAlert,
  Award,
  Sparkles,
  UserCheck,
  CalendarOff,
  ChevronLeft,
  ChevronRight,
  Coffee,
  QrCode,
  ExternalLink,
  Users,
  XCircle,
  RefreshCw,
  Download,
  Trophy,
  UserPlus,
  Check,
  AlertTriangle,
  X,
  Camera,
  ScanLine,
  Upload,
} from 'lucide-react';
import { Html5Qrcode } from 'html5-qrcode';
import { safeCompareAsc } from '../utils/safeCoerce';
import {
  AppointmentBooking,
  BarberBreakRange,
  BarberScheduleConfig,
  BarberStaff,
  CrmClientProfile,
  CustomerReview,
  Language,
  StaffRole,
  WaitlistEntry,
} from '../types';
import { INITIAL_REVIEWS } from '../data/barbershopData';
import {
  ALL_SALON_CONFIGURABLE_HOURS,
  addDaysYmd,
  clampBookingHorizonDays,
  DEFAULT_BOOKING_HORIZON_DAYS,
  getDefaultBarberSchedule,
  getLocalTodayString,
  getMoroccoNowMinutes,
  getSalonSlotsForDate,
  isTimeSlotInBreakRanges,
  parseSlotMinutes,
  resolveEffectiveBookingHorizonDays,
  saveBarberSchedule,
} from '../utils/barberScheduleStore';
import { useSalonProfileSettings } from '../utils/salonSettingsStore';
import {
  adjustClientLoyaltyPoints,
  AggregatedCrmClient,
  buildCrmClientSummaries,
  deleteSelectedClientRecords,
  grantClientCustomDiscount,
  redeemClientFreeWash,
  setClientBanStatus,
  toggleClientVip,
} from '../utils/crmStore';
import {
  deleteWaitlistEntry,
  updateWaitlistStatus,
} from '../utils/waitlistStore';
import { formatMoroccanWhatsAppNumber } from '../utils/whatsappAutomation';
import { sendDualAlert } from '../utils/notifications';
import {
  computeBookingLoyaltyPoints,
  computeLoyaltyProgress,
} from '../utils/loyaltyEngine';
import {
  ClientQrTarget,
  downloadClientsVcf,
  normalizePhoneForQrId,
  parseScannedQrResult,
  scanQrImageFile,
} from '../utils/clientQr';
import { ClientQrModal } from './ClientQrModal';
import { ModalPortal } from './ModalPortal';
import { getCrmDocId } from '../utils/crmStore';
import { getBookingByTicket, normalizeMoroccanPhoneDigits } from '../utils/bookingStore';
import { downloadCrmAccountingCsv } from '../utils/csvExport';
import { safeStorageGet } from '../utils/safeBrowser';
import { WeeklyWorkloadBarChart } from './WeeklyWorkloadBarChart';
import { useFirestoreReviews } from '../utils/reviewsStore';
import { getMergedBarbers, useBarberProfiles } from '../utils/barberProfileStore';
import { useBarberRoster } from '../utils/barberRosterStore';
import { useCaisseEntries } from '../utils/caisseStore';
import {
  computeOutstandingCreditsForPhone,
  useManualClientCredits,
} from '../utils/creditRegistryStore';
import { useLanguage } from '../context/LanguageContext';
import { pickLang } from '../utils/i18n';
import { ClearableSearchInput } from './SearchInputBar';
import { matchesClientSearch } from '../utils/searchMatch';

/* ============================================================================
 * 1. FINANCIAL & BARBER PERFORMANCE ANALYTICS PANEL
 * ========================================================================== */
function getEffectiveDateForAnalytics(b: AppointmentBooking): string {
  return b.rescheduledTo?.date || b.date;
}

function getBookingRevenueMAD(b: AppointmentBooking): number {
  if (b.finalTotalMAD !== undefined && b.finalTotalMAD !== null) {
    return Number(b.finalTotalMAD) || 0;
  }
  return (b.cartItemsSummary || []).reduce(
    (sum, item) => sum + (Number(item.finalPrice) || 0),
    0
  );
}

function readStoredClientReviews(): CustomerReview[] {
  try {
    const raw = safeStorageGet('salon_boumlik_reviews_v3', 'local');
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch {
    // ignore storage fallback
  }
  return INITIAL_REVIEWS;
}

function extractReviewText(val: CustomerReview['comment']): string {
  if (!val) return '';
  if (typeof val === 'string') return val;
  return [val.fr, val.ar, val.en, val.amz].filter(Boolean).join(' ');
}

function computeBarberSatisfactionMetrics(
  barber: BarberStaff,
  allBookings: AppointmentBooking[],
  monthPrefix: string,
  reviews: CustomerReview[]
): {
  satisfactionScore: number;
  satisfactionPct: number;
  reviewMentions: number;
  repeatClientsCount: number;
  reliabilityPct: number;
} {
  const firstFr = barber.name.fr.toLowerCase().split(' ')[0];
  const firstAr = barber.name.ar.split(' ')[0];

  const matchingReviews = reviews.filter((rev) => {
    if (
      rev.allBarbers ||
      rev.barberId === 'all' ||
      (Array.isArray(rev.barberIds) && rev.barberIds.length > 0)
    ) {
      return (
        Boolean(rev.allBarbers) ||
        rev.barberId === 'all' ||
        (Array.isArray(rev.barberIds) && rev.barberIds.includes(barber.id))
      );
    }
    if (rev.barberId) {
      return rev.barberId === barber.id;
    }
    const text = extractReviewText(rev.comment).toLowerCase();
    return text.includes(firstFr) || text.includes(firstAr);
  });

  const baseRating = Number(barber.rating) || 5.0;
  const avgReviewRating =
    matchingReviews.length > 0
      ? matchingReviews.reduce((s, r) => s + (Number(r.rating) || 5), 0) /
        matchingReviews.length
      : baseRating;

  const blendedReviewRating =
    matchingReviews.length > 0
      ? baseRating * 0.4 + avgReviewRating * 0.6
      : baseRating;

  const barberMonthBookings = allBookings.filter((b) => {
    const matches =
      b.barberId === barber.id || b.barberName.toLowerCase().includes(firstFr);
    return matches && getEffectiveDateForAnalytics(b).startsWith(monthPrefix);
  });

  const completedCount = barberMonthBookings.filter(
    (b) => b.status === 'completed'
  ).length;
  const noShowCount = barberMonthBookings.filter(
    (b) => b.status === 'no_show'
  ).length;

  const attendanceDenom = completedCount + noShowCount;
  const reliabilityRatio =
    attendanceDenom > 0 ? completedCount / attendanceDenom : 1;
  const reliabilityPct = Math.round(reliabilityRatio * 100);

  // Repeat client count across this barber's completed visits
  const phoneVisitMap = new Map<string, number>();
  allBookings.forEach((b) => {
    if (
      b.status === 'completed' &&
      (b.barberId === barber.id || b.barberName.toLowerCase().includes(firstFr))
    ) {
      const digits = normalizeMoroccanPhoneDigits(b.clientPhone);
      if (digits.length >= 6) {
        phoneVisitMap.set(digits, (phoneVisitMap.get(digits) || 0) + 1);
      }
    }
  });
  const repeatClientsCount = Array.from(phoneVisitMap.values()).filter(
    (v) => v >= 2
  ).length;

  const rawScore = blendedReviewRating * 0.75 + reliabilityRatio * 5.0 * 0.25;
  const satisfactionScore = Math.max(
    1,
    Math.min(5, Math.round(rawScore * 10) / 10)
  );
  const satisfactionPct = Math.round((satisfactionScore / 5) * 100);

  return {
    satisfactionScore,
    satisfactionPct,
    reviewMentions: matchingReviews.length,
    repeatClientsCount,
    reliabilityPct,
  };
}

export const FinancialAnalyticsPanel: React.FC<{
  bookings: AppointmentBooking[];
  role?: StaffRole;
  ownBarberId?: string;
}> = ({ bookings, role = 'master', ownBarberId = 'all' }) => {
  const { lang } = useLanguage();
  const { reviews: firestoreReviews } = useFirestoreReviews();
  const roster = useBarberRoster();
  const profilesMap = useBarberProfiles();
  const mergedBarbers = getMergedBarbers(profilesMap, roster);
  const today = new Date();
  const todayStr = today.toISOString().split('T')[0];
  const currentMonthPrefix = todayStr.slice(0, 7); // YYYY-MM

  const [selectedMonth, setSelectedMonth] = useState<string>(currentMonthPrefix);
  const [performerSort, setPerformerSort] = useState<
    'combined' | 'revenue' | 'satisfaction'
  >('combined');

  const sevenDaysAgo = new Date(today);
  sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 6);
  const weekStartStr = sevenDaysAgo.toISOString().split('T')[0];

  const scopedBookings =
    role === 'barber'
      ? bookings.filter(
          (b) =>
            b.barberId === ownBarberId ||
            b.barberName.toLowerCase().includes(ownBarberId.split('-')[0])
        )
      : bookings;

  // Completed-only bookings (verified attendance & actual earned revenue)
  const completedBookings = scopedBookings.filter((b) => b.status === 'completed');

  // Selected month completed bookings
  const monthlyCompletedBookings = completedBookings.filter((b) =>
    getEffectiveDateForAnalytics(b).startsWith(selectedMonth)
  );

  // Confirmed upcoming/pending-completion in selected month (secondary context)
  const monthlyConfirmedBookings = scopedBookings.filter(
    (b) =>
      b.status === 'confirmed' &&
      getEffectiveDateForAnalytics(b).startsWith(selectedMonth)
  );

  const dailyCompletedIncome = completedBookings
    .filter((b) => getEffectiveDateForAnalytics(b) === todayStr)
    .reduce((sum, b) => sum + getBookingRevenueMAD(b), 0);

  const weeklyCompletedIncome = completedBookings
    .filter((b) => {
      const d = getEffectiveDateForAnalytics(b);
      return d >= weekStartStr && d <= todayStr;
    })
    .reduce((sum, b) => sum + getBookingRevenueMAD(b), 0);

  const monthlyCompletedIncome = monthlyCompletedBookings.reduce(
    (sum, b) => sum + getBookingRevenueMAD(b),
    0
  );

  const totalCompletedRevenue = completedBookings.reduce(
    (sum, b) => sum + getBookingRevenueMAD(b),
    0
  );

  // Individual Barber Performance for the Selected/Current Month
  const visibleBarbers =
    role === 'barber'
      ? mergedBarbers.filter((m) => m.id === ownBarberId)
      : mergedBarbers;

  const monthlyBarberPerformance = visibleBarbers
    .map((barber) => {
      const matchesBarber = (b: AppointmentBooking) =>
        b.barberId === barber.id ||
        b.barberName.toLowerCase().includes(barber.name.fr.toLowerCase().split(' ')[0]);

      const completedItems = monthlyCompletedBookings.filter(matchesBarber);
      const confirmedItems = monthlyConfirmedBookings.filter(matchesBarber);

      const completedVisits = completedItems.length;
      const revenueGenerated = completedItems.reduce(
        (sum, b) => sum + getBookingRevenueMAD(b),
        0
      );
      const confirmedPipelineRevenue = confirmedItems.reduce(
        (sum, b) => sum + getBookingRevenueMAD(b),
        0
      );

      let servicesCount = 0;
      const barberServiceCounts = new Map<string, number>();
      completedItems.forEach((b) => {
        const items = b.cartItemsSummary || [];
        if (items.length > 0) {
          servicesCount += items.length;
          items.forEach((srv) => {
            const name = srv.name || srv.serviceId;
            barberServiceCounts.set(name, (barberServiceCounts.get(name) || 0) + 1);
          });
        } else if ((b.services || []).length > 0) {
          servicesCount += b.services.length;
        }
      });

      const topServiceEntry = Array.from(barberServiceCounts.entries()).sort(
        (a, b) => b[1] - a[1]
      )[0];

      const avgTicketMAD =
        completedVisits > 0 ? Math.round(revenueGenerated / completedVisits) : 0;
      const sharePct =
        monthlyCompletedIncome > 0
          ? Math.round((revenueGenerated / monthlyCompletedIncome) * 100)
          : 0;

      return {
        barber,
        completedVisits,
        revenueGenerated,
        servicesCount,
        avgTicketMAD,
        sharePct,
        topServiceName: topServiceEntry ? topServiceEntry[0] : null,
        confirmedUpcomingCount: confirmedItems.length,
        confirmedPipelineRevenue,
      };
    })
    .sort(
      (a, b) =>
        b.revenueGenerated - a.revenueGenerated ||
        b.completedVisits - a.completedVisits
    );

  const maxBarberMonthlyRevenue = Math.max(
    1,
    ...monthlyBarberPerformance.map((s) => s.revenueGenerated)
  );

  // Top-selling services aggregation for selected month
  const serviceMap = new Map<string, { name: string; count: number; revenue: number }>();
  monthlyCompletedBookings.forEach((b) => {
    (b.cartItemsSummary || []).forEach((item) => {
      const key = item.name || item.serviceId;
      const existing = serviceMap.get(key) || { name: key, count: 0, revenue: 0 };
      existing.count += 1;
      existing.revenue += Number(item.finalPrice) || 0;
      serviceMap.set(key, existing);
    });
  });

  const topServices = Array.from(serviceMap.values())
    .sort((a, b) => b.revenue - a.revenue || b.count - a.count)
    .slice(0, 6);

  // Top Performers Ranking (All Barbers ranked by Revenue + Client Satisfaction for Selected Month)
  const storedReviews =
    firestoreReviews.length > 0 ? firestoreReviews : readStoredClientReviews();
  const allMonthCompleted = bookings.filter(
    (b) =>
      b.status === 'completed' &&
      getEffectiveDateForAnalytics(b).startsWith(selectedMonth)
  );
  const rawPerformers = mergedBarbers.map((barber) => {
    const firstFr = barber.name.fr.toLowerCase().split(' ')[0];
    const completedItems = allMonthCompleted.filter(
      (b) =>
        b.barberId === barber.id ||
        b.barberName.toLowerCase().includes(firstFr)
    );
    const revenue = completedItems.reduce(
      (sum, b) => sum + getBookingRevenueMAD(b),
      0
    );
    const completedVisits = completedItems.length;
    const sat = computeBarberSatisfactionMetrics(
      barber,
      bookings,
      selectedMonth,
      storedReviews
    );

    return {
      barber,
      revenue,
      completedVisits,
      ...sat,
    };
  });

  const maxPerformerRevenue = Math.max(1, ...rawPerformers.map((p) => p.revenue));

  const rankedTopPerformers = rawPerformers
    .map((item) => {
      const revNorm = item.revenue > 0 ? item.revenue / maxPerformerRevenue : 0;
      const satNorm = item.satisfactionScore / 5;
      const compositeScore = Math.round((revNorm * 0.65 + satNorm * 0.35) * 100);
      return {
        ...item,
        compositeScore,
      };
    })
    .sort((a, b) => {
      if (performerSort === 'revenue') {
        return (
          b.revenue - a.revenue ||
          b.satisfactionScore - a.satisfactionScore ||
          b.completedVisits - a.completedVisits
        );
      }
      if (performerSort === 'satisfaction') {
        return (
          b.satisfactionScore - a.satisfactionScore ||
          b.revenue - a.revenue ||
          b.completedVisits - a.completedVisits
        );
      }
      return (
        b.compositeScore - a.compositeScore ||
        b.revenue - a.revenue ||
        b.satisfactionScore - a.satisfactionScore
      );
    });

  const getBarberDisplayName = (b: BarberStaff) =>
    b.name[lang] || b.name.ar || b.name.fr;

  const ui = {
    title: pickLang(lang, {
      ar: 'تحليلات الأداء والأرباح الشهرية • Analytics',
      fr: 'Analytique & Revenus Mensuels',
      amz: 'ⵜⵉⵙⵍⴰⴹ ⵏ ⵜⵡⵓⵔⵉ ⴷ ⵉⴷⵔⵉⵎⵏ ⵏ ⵡⴰⵢⵢⵓⵔ',
      en: 'Monthly Performance & Revenue Analytics',
      es: 'Analítica de Rendimiento e Ingresos Mensuales',
    }),
    subtitleMaster: pickLang(lang, {
      ar: 'متابعة أداء كل حلاق على حدة: إجمالي الزيارات المكتملة والإيرادات المحققة خلال الشهر الحالي.',
      fr: 'Suivi individuel des barbiers : visites confirmées et chiffre d’affaires encaissé ce mois.',
      amz: 'ⴰⴹⴼⴰⵕ ⵏ ⴽⵓ ⴰⵎⴽⵔⴰⴹ: ⵜⵉⵔⵣⵉⵡⵉⵏ ⵉⵜⵜⵓⵙⴷⵓⵏ ⴷ ⵉⴷⵔⵉⵎⵏ ⵏ ⵡⴰⵢⵢⵓⵔ ⴰⴷ.',
      en: 'Individual barber tracking: completed visits and earned revenue for the selected month.',
      es: 'Seguimiento por barbero: visitas completadas e ingresos generados este mes.',
    }),
    subtitleBarber: pickLang(lang, {
      ar: 'ملخص زياراتك المكتملة والأرباح المحققة خلال الشهر الحالي.',
      fr: 'Résumé de vos visites complétées et de vos revenus sur le mois sélectionné.',
      amz: 'ⴰⵙⴳⵣⵍ ⵏ ⵜⵔⵣⵉⵡⵉⵏ ⵏⵏⴽ ⵉⵜⵜⵓⵙⴷⵓⵏ ⴷ ⵉⴷⵔⵉⵎⵏ ⵏ ⵡⴰⵢⵢⵓⵔ.',
      en: 'Summary of your completed visits and earned revenue for the selected month.',
      es: 'Resumen de tus visitas completadas e ingresos del mes seleccionado.',
    }),
    monthLabel: pickLang(lang, { ar: 'الشهر:', fr: 'Mois :', amz: 'ⴰⵢⵢⵓⵔ:', en: 'Month:', es: 'Mes:' }),
    currentMonthBtn: pickLang(lang, {
      ar: 'الشهر الحالي',
      fr: 'Mois en cours',
      amz: 'ⴰⵢⵢⵓⵔ ⴰⴷ',
      en: 'Current Month',
      es: 'Mes actual',
    }),
    dailyIncomeTitle: pickLang(lang, {
      ar: `مداخيل اليوم المكتملة (${todayStr})`,
      fr: `Revenus complétés du jour (${todayStr})`,
      amz: `ⵉⴷⵔⵉⵎⵏ ⵏ ⴰⵙⵙ ⴰ (${todayStr})`,
      en: `Today's Completed Revenue (${todayStr})`,
      es: `Ingresos completados hoy (${todayStr})`,
    }),
    dailyIncomeSub: pickLang(lang, {
      ar: 'زيارات مكتملة اليوم',
      fr: 'Visites complétées aujourd’hui',
      amz: 'ⵜⵉⵔⵣⵉⵡⵉⵏ ⵏ ⴰⵙⵙ ⴰ',
      en: 'Completed visits today',
      es: 'Visitas completadas hoy',
    }),
    weeklyIncomeTitle: pickLang(lang, {
      ar: 'مداخيل آخر 7 أيام (الأسبوع)',
      fr: 'Revenus des 7 derniers jours',
      amz: 'ⵉⴷⵔⵉⵎⵏ ⵏ 7 ⵓⵙⵙⴰⵏ ⵉⵣⵔⵉⵏ',
      en: 'Last 7 Days Revenue',
      es: 'Ingresos últimos 7 días',
    }),
    weeklyIncomeSub: pickLang(lang, {
      ar: `من ${weekStartStr} إلى اليوم`,
      fr: `Du ${weekStartStr} à aujourd’hui`,
      amz: `ⵙⴳ ${weekStartStr} ⴰⵔ ⴰⵙⵙ ⴰ`,
      en: `From ${weekStartStr} to today`,
      es: `Del ${weekStartStr} a hoy`,
    }),
    monthlyIncomeTitle: pickLang(lang, {
      ar: `أرباح الشهر (${selectedMonth})`,
      fr: `Revenus du mois (${selectedMonth})`,
      amz: `ⵉⴷⵔⵉⵎⵏ ⵏ ⵡⴰⵢⵢⵓⵔ (${selectedMonth})`,
      en: `Monthly Revenue (${selectedMonth})`,
      es: `Ingresos del mes (${selectedMonth})`,
    }),
    fromCompletedVisits: (n: number) =>
      pickLang(lang, {
        ar: `من ${n} زيارة مكتملة`,
        fr: `Sur ${n} visites complétées`,
        amz: `ⵙⴳ ${n} ⵜⵔⵣⵉⵡⵉⵏ`,
        en: `From ${n} completed visits`,
        es: `De ${n} visitas completadas`,
      }),
    totalCumTitle: pickLang(lang, {
      ar: 'الإجمالي التراكمي المكتمل',
      fr: 'Total cumulé complété',
      amz: 'ⴰⵎⵓⵜⵜⵉ ⴰⵎⴰⵜⴰⵢ ⵉⵜⵜⵓⵙⴷⵓⵏ',
      en: 'Cumulative Completed Revenue',
      es: 'Total acumulado completado',
    }),
    fromTotalVisits: (n: number) =>
      pickLang(lang, {
        ar: `من ${n} زيارة مكتملة إجمالاً`,
        fr: `Sur ${n} visites complétées au total`,
        amz: `ⵙⴳ ${n} ⵜⵔⵣⵉⵡⵉⵏ ⵙ ⵓⵎⴰⵜⴰ`,
        en: `Across ${n} total completed visits`,
        es: `De ${n} visitas completadas en total`,
      }),
    topPerformersTitle: pickLang(lang, {
      ar: `أفضل الأداءات • Top Performers (${selectedMonth})`,
      fr: `Meilleurs Barbiers • Top Performers (${selectedMonth})`,
      amz: `ⵉⵎⵓⴼⴰⵢⵏ ⵏ ⵜⵡⵓⵔⵉ (${selectedMonth})`,
      en: `Top Performers (${selectedMonth})`,
      es: `Mejores Rendimientos (${selectedMonth})`,
    }),
    topPerformersSub: pickLang(lang, {
      ar: 'ترتيب الحلاقين حسب إجمالي الإيرادات المحققة ومؤشر رضا الزبناء للشهر الحالي.',
      fr: 'Classement des barbiers selon le chiffre d’affaires et l’indice de satisfaction client.',
      amz: 'ⴰⵙⵜⴰⵢ ⵏ ⵉⵎⴽⵔⴰⴹⵏ ⵙ ⵉⴷⵔⵉⵎⵏ ⴷ ⵓⵙⵓⵜⴳ ⵏ ⵉⵎⵙⴰⵖⵏ.',
      en: 'Barbers ranked by earned revenue and client satisfaction score for the selected month.',
      es: 'Clasificación de barberos por ingresos y satisfacción del cliente del mes.',
    }),
    sortCombined: pickLang(lang, { ar: 'التصنيف العام', fr: 'Classement global', amz: 'ⴰⵎⴰⵜⴰⵢ', en: 'Overall', es: 'General' }),
    sortRevenue: pickLang(lang, { ar: 'الأعلى دخلاً', fr: 'Revenus', amz: 'ⵉⴷⵔⵉⵎⵏ', en: 'Top Revenue', es: 'Más ingresos' }),
    sortSatisfaction: pickLang(lang, { ar: 'رضا الزبناء', fr: 'Satisfaction', amz: 'ⴰⵙⵓⵜⴳ', en: 'Satisfaction', es: 'Satisfacción' }),
    youBadge: pickLang(lang, { ar: '(أنت)', fr: '(Vous)', amz: '(ⴽⵢⵢⵉ)', en: '(You)', es: '(Tú)' }),
    visitsAndReliability: (v: number, pct: number) =>
      pickLang(lang, {
        ar: `${v} زيارات مكتملة · التزام ${pct}%`,
        fr: `${v} visites complétées · fiabilité ${pct}%`,
        amz: `${v} ⵜⵔⵣⵉⵡⵉⵏ · ⴰⵙⴷⵓ ${pct}%`,
        en: `${v} completed visits · ${pct}% reliability`,
        es: `${v} visitas · ${pct}% puntualidad`,
      }),
    satisfactionLabel: (pct: number) =>
      pickLang(lang, {
        ar: `${pct}% رضا الزبناء`,
        fr: `${pct}% satisfaction`,
        amz: `${pct}% ⴰⵙⵓⵜⴳ`,
        en: `${pct}% satisfaction`,
        es: `${pct}% satisfacción`,
      }),
    monthRevLabel: pickLang(lang, {
      ar: 'إيرادات الشهر المحققة:',
      fr: 'Chiffre d’affaires réalisé :',
      amz: 'ⵉⴷⵔⵉⵎⵏ ⵏ ⵡⴰⵢⵢⵓⵔ:',
      en: 'Monthly Earned Revenue:',
      es: 'Ingresos del mes:',
    }),
    indivTitle: pickLang(lang, {
      ar: `أداء الحلاقين الفردي لشهر ${selectedMonth} (الزيارات المكتملة والإيرادات)`,
      fr: `Performance individuelle (${selectedMonth}) — Visites & Revenus`,
      amz: `ⵜⴰⵡⵓⵔⵉ ⵏ ⴽⵓ ⴰⵎⴽⵔⴰⴹ (${selectedMonth})`,
      en: `Individual Barber Performance for ${selectedMonth}`,
      es: `Rendimiento individual del mes ${selectedMonth}`,
    }),
    indivSub: pickLang(lang, {
      ar: 'يحتسب هذا التقرير الزيارات التي تم تأكيد حضورها وإتمامها فعلياً خلال الشهر.',
      fr: 'Ce rapport comptabilise uniquement les visites dont la présence a été confirmée.',
      amz: 'ⴰⵏⵇⵇⵉⵙ ⴰⴷ ⵉⵜⵜⵃⵙⴰⴱ ⵖⴰⵙ ⵜⵉⵔⵣⵉⵡⵉⵏ ⵉⵜⵜⵓⵙⴷⵓⵏ.',
      en: 'This report counts only visits confirmed as completed during the selected month.',
      es: 'Este informe cuenta únicamente las visitas confirmadas como completadas.',
    }),
    totalMonthVisits: pickLang(lang, {
      ar: 'إجمالي زيارات الشهر:',
      fr: 'Total visites du mois :',
      amz: 'ⴰⵎⵓⵜⵜⵉ ⵏ ⵜⵔⵣⵉⵡⵉⵏ:',
      en: 'Total monthly visits:',
      es: 'Total de visitas del mes:',
    }),
    leaderBadge: pickLang(lang, {
      ar: '· الأعلى دخلاً',
      fr: '· Top Revenu',
      amz: '· ⴰⵎⵣⵡⴰⵔⵓ',
      en: '· Top Earner',
      es: '· Mayor ingreso',
    }),
    shareOfMonth: (pct: number) =>
      pickLang(lang, {
        ar: `${pct}% من دخل الشهر`,
        fr: `${pct}% du revenu mensuel`,
        amz: `${pct}% ⵙⴳ ⵡⴰⵢⵢⵓⵔ`,
        en: `${pct}% of monthly income`,
        es: `${pct}% del ingreso mensual`,
      }),
    completedVisitsCol: pickLang(lang, { ar: 'الزيارات المكتملة', fr: 'Visites complétées', amz: 'ⵜⵉⵔⵣⵉⵡⵉⵏ', en: 'Completed Visits', es: 'Completadas' }),
    avgTicketCol: pickLang(lang, { ar: 'متوسط الزيارة', fr: 'Panier moyen', amz: 'ⴰⵏⴰⵎⵎⴰⵙ', en: 'Avg. Ticket', es: 'Ticket medio' }),
    confirmedUpcomingCol: pickLang(lang, { ar: 'مؤكد قادم', fr: 'Confirmés à venir', amz: 'ⵉⵜⵜⵓⵙⴷⵓⵏ ⴷ ⵉⴷⴷⴰⵏ', en: 'Confirmed Next', es: 'Confirmadas' }),
    topServiceLabel: pickLang(lang, {
      ar: 'الخدمة الأكثر إنجازاً هذا الشهر:',
      fr: 'Prestation la plus réalisée ce mois :',
      amz: 'ⵜⴰⵏⴰⴼⵓⵜ ⵉⵜⵜⵓⴳⴰⵏ ⴱⴰⵀⵔⴰ:',
      en: 'Most requested service this month:',
      es: 'Servicio más realizado este mes:',
    }),
    topServicesTitle: pickLang(lang, {
      ar: `الخدمات الأكثر إنجازاً في شهر ${selectedMonth}`,
      fr: `Prestations les plus demandées (${selectedMonth})`,
      amz: `ⵜⵉⵏⴰⴼⵓⵜⵉⵏ ⵜⵉⵎⵇⵇⵔⴰⵏⵉⵏ ⴳ ${selectedMonth}`,
      en: `Top Services in ${selectedMonth}`,
      es: `Servicios principales en ${selectedMonth}`,
    }),
    completedServicesTag: pickLang(lang, {
      ar: 'الخدمات المكتملة',
      fr: 'Prestations réalisées',
      amz: 'ⵜⵉⵏⴰⴼⵓⵜⵉⵏ ⵉⵜⵜⵓⵙⴷⵓⵏ',
      en: 'Completed Services',
      es: 'Servicios completados',
    }),
    noMonthServices: pickLang(lang, {
      ar: `لا توجد زيارات مكتملة مسجلة في شهر ${selectedMonth} بعد.`,
      fr: `Aucune visite complétée enregistrée pour ${selectedMonth}.`,
      amz: `ⵓⵔ ⵍⵍⵉⵏⵜ ⵜⵔⵣⵉⵡⵉⵏ ⵉⵜⵜⵓⵙⴷⵓⵏ ⴳ ${selectedMonth}.`,
      en: `No completed visits recorded for ${selectedMonth} yet.`,
      es: `Aún no hay visitas completadas en ${selectedMonth}.`,
    }),
  };

  return (
    <div className="space-y-5">
      {/* Analytics Header + Month Picker */}
      <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#141720] border border-stone-200 dark:border-zinc-800 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="text-sm sm:text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            <span>{ui.title}</span>
          </h3>
          <p className="text-[11px] text-slate-600 dark:text-zinc-400 mt-0.5">
            {role === 'master' ? ui.subtitleMaster : ui.subtitleBarber}
          </p>
        </div>

        <div className="flex items-center gap-2 flex-shrink-0">
          <label className="text-[11px] font-bold text-slate-600 dark:text-zinc-400">{ui.monthLabel}</label>
          <input
            type="month"
            value={selectedMonth}
            onChange={(e) => setSelectedMonth(e.target.value || currentMonthPrefix)}
            className="bg-stone-50 dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700 rounded-xl px-3 py-1.5 text-xs text-slate-900 dark:text-white font-mono focus:outline-none focus:border-emerald-500"
          />
          {selectedMonth !== currentMonthPrefix && (
            <button
              type="button"
              onClick={() => setSelectedMonth(currentMonthPrefix)}
              className="px-2.5 py-1.5 rounded-xl bg-stone-100 dark:bg-zinc-800 hover:bg-stone-200 dark:hover:bg-zinc-700 text-slate-700 dark:text-zinc-200 text-[11px] font-bold cursor-pointer border border-stone-200 dark:border-zinc-700"
            >
              {ui.currentMonthBtn}
            </button>
          )}
        </div>
      </div>

      {/* Top KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="p-4 rounded-2xl bg-white dark:bg-[#141720] border border-emerald-300 dark:border-emerald-500/30 shadow-xs space-y-1">
          <span className="text-[11px] font-bold text-emerald-700 dark:text-emerald-400 block">
            {ui.dailyIncomeTitle}
          </span>
          <div className="text-2xl font-black text-slate-900 dark:text-white font-mono tabular-nums">
            {dailyCompletedIncome.toLocaleString('en-US')}{' '}
            <span className="text-xs text-emerald-600 dark:text-emerald-400">MAD</span>
          </div>
          <span className="text-[10px] text-slate-500 dark:text-zinc-400">{ui.dailyIncomeSub}</span>
        </div>

        <div className="p-4 rounded-2xl bg-white dark:bg-[#141720] border border-blue-300 dark:border-blue-500/30 shadow-xs space-y-1">
          <span className="text-[11px] font-bold text-blue-700 dark:text-blue-400 block">
            {ui.weeklyIncomeTitle}
          </span>
          <div className="text-2xl font-black text-slate-900 dark:text-white font-mono tabular-nums">
            {weeklyCompletedIncome.toLocaleString('en-US')}{' '}
            <span className="text-xs text-blue-600 dark:text-blue-400">MAD</span>
          </div>
          <span className="text-[10px] text-slate-500 dark:text-zinc-400">{ui.weeklyIncomeSub}</span>
        </div>

        <div className="p-4 rounded-2xl bg-white dark:bg-[#141720] border border-amber-300 dark:border-amber-500/35 shadow-xs space-y-1">
          <span className="text-[11px] font-bold text-amber-700 dark:text-amber-400 block">
            {ui.monthlyIncomeTitle}
          </span>
          <div className="text-2xl font-black text-slate-900 dark:text-white font-mono tabular-nums">
            {monthlyCompletedIncome.toLocaleString('en-US')}{' '}
            <span className="text-xs text-amber-600 dark:text-amber-400">MAD</span>
          </div>
          <span className="text-[10px] text-slate-500 dark:text-zinc-400">
            {ui.fromCompletedVisits(monthlyCompletedBookings.length)}
          </span>
        </div>

        <div className="p-4 rounded-2xl bg-white dark:bg-[#141720] border border-purple-300 dark:border-purple-500/30 shadow-xs space-y-1">
          <span className="text-[11px] font-bold text-purple-700 dark:text-purple-400 block">
            {ui.totalCumTitle}
          </span>
          <div className="text-2xl font-black text-slate-900 dark:text-white font-mono tabular-nums">
            {totalCompletedRevenue.toLocaleString('en-US')}{' '}
            <span className="text-xs text-purple-600 dark:text-purple-400">MAD</span>
          </div>
          <span className="text-[10px] text-slate-500 dark:text-zinc-400">
            {ui.fromTotalVisits(completedBookings.length)}
          </span>
        </div>
      </div>

      {/* TOP PERFORMERS CARD */}
      <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#141720] border border-amber-300 dark:border-amber-500/35 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 border-b border-stone-200 dark:border-zinc-800 pb-3">
          <div>
            <h4 className="text-sm sm:text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
              <Trophy className="w-4 h-4 text-amber-600 dark:text-amber-400" />
              <span>{ui.topPerformersTitle}</span>
            </h4>
            <p className="text-[11px] text-slate-600 dark:text-zinc-400 mt-0.5">{ui.topPerformersSub}</p>
          </div>

          <div className="inline-flex rounded-xl bg-stone-100 dark:bg-zinc-950 border border-stone-200 dark:border-zinc-800 p-0.5 text-[11px] font-bold flex-shrink-0">
            {[
              { id: 'combined', label: ui.sortCombined },
              { id: 'revenue', label: ui.sortRevenue },
              { id: 'satisfaction', label: ui.sortSatisfaction },
            ].map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setPerformerSort(opt.id as typeof performerSort)}
                className={`px-2.5 py-1 rounded-lg transition-colors cursor-pointer ${
                  performerSort === opt.id
                    ? 'bg-amber-500 text-black'
                    : 'text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {rankedTopPerformers.map((entry, idx) => {
            const color = entry.barber.themeColor || '#D97706';
            const rank = idx + 1;
            const rankStyle =
              rank === 1
                ? 'bg-amber-500 text-black border-amber-400'
                : rank === 2
                ? 'bg-stone-200 text-slate-900 border-stone-300'
                : rank === 3
                ? 'bg-amber-700 text-white border-amber-600'
                : 'bg-stone-100 dark:bg-zinc-900 text-slate-600 dark:text-zinc-400 border-stone-300 dark:border-zinc-700';
            const revPct = Math.round((entry.revenue / maxPerformerRevenue) * 100);
            const hideOtherCash = role === 'barber' && entry.barber.id !== ownBarberId;
            const displayName = getBarberDisplayName(entry.barber);

            return (
              <div
                key={entry.barber.id}
                className={`p-3.5 rounded-2xl border space-y-2.5 ${
                  rank === 1
                    ? 'bg-amber-50/70 dark:bg-amber-950/20 border-amber-300 dark:border-amber-500/45'
                    : 'bg-stone-50 dark:bg-[#191D28] border-stone-200 dark:border-zinc-800'
                }`}
              >
                <div className="flex items-center justify-between gap-2.5">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className={`w-7 h-7 rounded-xl font-mono font-black text-xs tabular-nums flex items-center justify-center border flex-shrink-0 ${rankStyle}`}
                    >
                      #{rank}
                    </span>
                    <img
                      src={entry.barber.avatar}
                      alt={displayName}
                      className="w-9 h-9 rounded-xl object-cover border-2 flex-shrink-0"
                      style={{ borderColor: color }}
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="font-black text-slate-900 dark:text-white text-xs sm:text-sm truncate">
                          {displayName}
                        </span>
                        {role === 'barber' && entry.barber.id === ownBarberId && (
                          <span className="text-[10px] font-bold text-amber-700 dark:text-amber-300">
                            {ui.youBadge}
                          </span>
                        )}
                      </div>
                      <span className="text-[10px] text-slate-500 dark:text-zinc-400 font-mono tabular-nums">
                        {ui.visitsAndReliability(entry.completedVisits, entry.reliabilityPct)}
                      </span>
                    </div>
                  </div>

                  {/* Client Satisfaction Score */}
                  <div className="text-end flex-shrink-0">
                    <div className="inline-flex items-center gap-1 font-mono font-black text-xs sm:text-sm text-amber-700 dark:text-amber-300 tabular-nums">
                      <Star className="w-3.5 h-3.5 fill-amber-500 text-amber-500 dark:fill-amber-400 dark:text-amber-400" />
                      <span>{entry.satisfactionScore.toFixed(1)}</span>
                      <span className="text-[10px] text-slate-500 dark:text-zinc-400">/ 5.0</span>
                    </div>
                    <div className="text-[10px] text-emerald-700 dark:text-emerald-400 font-mono tabular-nums">
                      {ui.satisfactionLabel(entry.satisfactionPct)}
                    </div>
                  </div>
                </div>

                {/* Revenue Progress Bar */}
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-slate-500 dark:text-zinc-400">{ui.monthRevLabel}</span>
                    <span className="font-mono font-black text-emerald-700 dark:text-emerald-400 tabular-nums">
                      {hideOtherCash
                        ? '— MAD'
                        : `${entry.revenue.toLocaleString('en-US')} MAD`}
                    </span>
                  </div>
                  <div className="h-1.5 rounded-full bg-stone-200 dark:bg-zinc-900 overflow-hidden border border-stone-300 dark:border-zinc-800">
                    <div
                      className="h-full rounded-full transition-all duration-500"
                      style={{
                        width: `${hideOtherCash ? 0 : revPct}%`,
                        backgroundColor: color,
                      }}
                    />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Weekly Completed Appointments Bar Chart */}
      <WeeklyWorkloadBarChart bookings={bookings} todayStr={todayStr} />

      {/* Individual Barber Performance */}
      <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#141720] border border-stone-200 dark:border-zinc-800 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-200 dark:border-zinc-800 pb-3">
          <div>
            <h4 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
              <Award className="w-4 h-4 text-amber-600 dark:text-amber-400" />
              <span>{ui.indivTitle}</span>
            </h4>
            <p className="text-[11px] text-slate-600 dark:text-zinc-400 mt-0.5">{ui.indivSub}</p>
          </div>
          <span className="text-[11px] font-mono text-emerald-700 dark:text-emerald-300 font-bold tabular-nums">
            {ui.totalMonthVisits} {monthlyCompletedBookings.length}
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {monthlyBarberPerformance.map((stat, idx) => {
            const color = stat.barber.themeColor || '#D97706';
            const barWidth = Math.round(
              (stat.revenueGenerated / maxBarberMonthlyRevenue) * 100
            );
            const isLeader =
              role === 'master' && idx === 0 && stat.revenueGenerated > 0;
            const barberDisplay = getBarberDisplayName(stat.barber);

            return (
              <div
                key={stat.barber.id}
                className="p-4 rounded-2xl bg-stone-50 dark:bg-[#191D28] border border-stone-200 dark:border-zinc-800 space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className="w-3 h-3 rounded-full flex-shrink-0"
                      style={{ backgroundColor: color }}
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="font-black text-slate-900 dark:text-white text-sm truncate">
                          {barberDisplay}
                        </span>
                        {isLeader && (
                          <span className="text-[10px] font-bold text-amber-700 dark:text-amber-300">
                            {ui.leaderBadge}
                          </span>
                        )}
                      </div>
                      <span className="text-[11px] text-slate-500 dark:text-zinc-400 font-mono">
                        {lang === 'ar' || !stat.barber.role
                          ? stat.barber.name.fr
                          : stat.barber.role[lang] || stat.barber.role.fr}
                      </span>
                    </div>
                  </div>

                  <div className="text-end flex-shrink-0">
                    <div className="text-lg font-black text-emerald-700 dark:text-emerald-400 font-mono tabular-nums">
                      {stat.revenueGenerated.toLocaleString('en-US')}{' '}
                      <span className="text-[11px]">MAD</span>
                    </div>
                    {role === 'master' && (
                      <div className="text-[10px] text-slate-500 dark:text-zinc-400 font-mono tabular-nums">
                        {ui.shareOfMonth(stat.sharePct)}
                      </div>
                    )}
                  </div>
                </div>

                <div className="h-2 rounded-full bg-stone-200 dark:bg-zinc-900 overflow-hidden border border-stone-300 dark:border-zinc-800">
                  <div
                    className="h-full rounded-full transition-all duration-500"
                    style={{ width: `${barWidth}%`, backgroundColor: color }}
                  />
                </div>

                <div className="grid grid-cols-3 gap-2 pt-1 text-center">
                  <div className="py-1.5 px-2 rounded-xl bg-white dark:bg-zinc-900/70 border border-stone-200 dark:border-zinc-800/80">
                    <span className="text-[10px] text-slate-500 dark:text-zinc-400 block">
                      {ui.completedVisitsCol}
                    </span>
                    <span className="font-mono font-black text-sm text-slate-900 dark:text-white tabular-nums">
                      {stat.completedVisits}
                    </span>
                  </div>

                  <div className="py-1.5 px-2 rounded-xl bg-white dark:bg-zinc-900/70 border border-stone-200 dark:border-zinc-800/80">
                    <span className="text-[10px] text-slate-500 dark:text-zinc-400 block">
                      {ui.avgTicketCol}
                    </span>
                    <span className="font-mono font-black text-sm text-amber-700 dark:text-amber-300 tabular-nums">
                      {stat.avgTicketMAD} <span className="text-[10px]">MAD</span>
                    </span>
                  </div>

                  <div className="py-1.5 px-2 rounded-xl bg-white dark:bg-zinc-900/70 border border-stone-200 dark:border-zinc-800/80">
                    <span className="text-[10px] text-slate-500 dark:text-zinc-400 block">
                      {ui.confirmedUpcomingCol}
                    </span>
                    <span className="font-mono font-bold text-xs text-blue-700 dark:text-blue-300 tabular-nums">
                      {stat.confirmedUpcomingCount} ({stat.confirmedPipelineRevenue} MAD)
                    </span>
                  </div>
                </div>

                {stat.topServiceName && (
                  <div className="text-[11px] text-slate-500 dark:text-zinc-400 flex items-center justify-between pt-1 border-t border-stone-200 dark:border-zinc-800/70">
                    <span>{ui.topServiceLabel}</span>
                    <span className="font-bold text-slate-800 dark:text-zinc-200 truncate max-w-[60%]">
                      {stat.topServiceName}
                    </span>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Top-Selling Services */}
      <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#141720] border border-stone-200 dark:border-zinc-800 shadow-xs space-y-3">
        <div className="flex items-center justify-between border-b border-stone-200 dark:border-zinc-800 pb-2.5">
          <h4 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
            <Scissors className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            <span>{ui.topServicesTitle}</span>
          </h4>
          <span className="text-[10px] text-slate-500 dark:text-zinc-400">{ui.completedServicesTag}</span>
        </div>

        {topServices.length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-zinc-500 py-5 text-center">
            {ui.noMonthServices}
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {topServices.map((srv, idx) => (
              <div
                key={srv.name}
                className="p-2.5 rounded-xl bg-stone-50 dark:bg-[#191D28] border border-stone-200 dark:border-zinc-800/80 flex items-center justify-between text-xs"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span className="w-6 h-6 rounded-lg bg-amber-100 dark:bg-amber-500/15 border border-amber-300 dark:border-amber-500/30 text-amber-800 dark:text-amber-300 font-mono font-black text-[11px] flex items-center justify-center flex-shrink-0">
                    #{idx + 1}
                  </span>
                  <span className="font-bold text-slate-900 dark:text-white truncate">{srv.name}</span>
                </div>
                <div className="flex items-center gap-2.5 flex-shrink-0 font-mono tabular-nums">
                  <span className="text-[11px] text-slate-500 dark:text-zinc-400">{srv.count}×</span>
                  <span className="font-bold text-emerald-700 dark:text-emerald-400">{srv.revenue} MAD</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

/* ============================================================================
 * 2. BARBER SHIFT & BREAK MANAGEMENT PANEL
 * ========================================================================== */
const WEEKDAY_LABELS: Record<number, Record<Language, string>> = {
  0: { ar: 'الأحد', fr: 'Dimanche', amz: 'ⴰⵙⴰⵎⴰⵙ', en: 'Sunday', es: 'Domingo' },
  1: { ar: 'الإثنين', fr: 'Lundi', amz: 'ⴰⵢⵏⴰⵙ', en: 'Monday', es: 'Lunes' },
  2: { ar: 'الثلاثاء', fr: 'Mardi', amz: 'ⴰⵙⵉⵏⴰⵙ', en: 'Tuesday', es: 'Martes' },
  3: { ar: 'الأربعاء', fr: 'Mercredi', amz: 'ⴰⴽⵕⴰⵙ', en: 'Wednesday', es: 'Miércoles' },
  4: { ar: 'الخميس', fr: 'Jeudi', amz: 'ⴰⴽⵡⴰⵙ', en: 'Thursday', es: 'Jueves' },
  5: { ar: 'الجمعة', fr: 'Vendredi', amz: 'ⴰⵙⵉⵎⵡⴰⵙ', en: 'Friday', es: 'Viernes' },
  6: { ar: 'السبت', fr: 'Samedi', amz: 'ⴰⵙⵉⴹⵢⴰⵙ', en: 'Saturday', es: 'Sábado' },
};

const WEEKDAY_SHORT_BY_DOW: Record<number, Record<Language, string>> = {
  0: { ar: 'الأحد', fr: 'Dim', amz: 'ⴰⵙⴰⵎⴰⵙ', en: 'Sun', es: 'Dom' },
  1: { ar: 'الإثنين', fr: 'Lun', amz: 'ⴰⵢⵏⴰⵙ', en: 'Mon', es: 'Lun' },
  2: { ar: 'الثلاثاء', fr: 'Mar', amz: 'ⴰⵙⵉⵏⴰⵙ', en: 'Tue', es: 'Mar' },
  3: { ar: 'الأربعاء', fr: 'Mer', amz: 'ⴰⴽⵕⴰⵙ', en: 'Wed', es: 'Mié' },
  4: { ar: 'الخميس', fr: 'Jeu', amz: 'ⴰⴽⵡⴰⵙ', en: 'Thu', es: 'Jue' },
  5: { ar: 'الجمعة', fr: 'Ven', amz: 'ⴰⵙⵉⵎⵡⴰⵙ', en: 'Fri', es: 'Vie' },
  6: { ar: 'السبت', fr: 'Sam', amz: 'ⴰⵙⵉⴹⵢⴰⵙ', en: 'Sat', es: 'Sáb' },
};

export const BarberSchedulePanel: React.FC<{
  schedules: Record<string, BarberScheduleConfig>;
  bookings?: AppointmentBooking[];
  role: StaffRole;
  ownBarberId: string;
}> = ({ schedules, bookings = [], role, ownBarberId }) => {
  const { lang } = useLanguage();
  const roster = useBarberRoster();
  const profilesMap = useBarberProfiles();
  const salonSettings = useSalonProfileSettings();
  const mergedBarbers = getMergedBarbers(profilesMap, roster);
  const selectableBarbers =
    role === 'master'
      ? mergedBarbers
      : mergedBarbers.filter((b) => b.id === ownBarberId);

  const [selectedBarberId, setSelectedBarberId] = useState<string>(
    selectableBarbers[0]?.id || 'hassan'
  );
  const [weekOffset, setWeekOffset] = useState<number>(0);
  const [slotActionMode, setSlotActionMode] = useState<'toggle' | 'available' | 'blocked' | 'break'>('toggle');
  const [newOffDate, setNewOffDate] = useState('');
  const [breakStartInput, setBreakStartInput] = useState('13:00');
  const [breakEndInput, setBreakEndInput] = useState('15:00');
  const [customHoursScope, setCustomHoursScope] = useState<'weekday' | 'date'>('weekday');
  const [customWeekdayTarget, setCustomWeekdayTarget] = useState<number>(1);
  const [customDateTarget, setCustomDateTarget] = useState<string>(() => getLocalTodayString());
  const [barberHorizonInput, setBarberHorizonInput] = useState<string>('');
  const [showAllHoursInGrid, setShowAllHoursInGrid] = useState<boolean>(false);
  const [saving, setSaving] = useState(false);

  const todayStr = getLocalTodayString();
  const nowMinutes = getMoroccoNowMinutes();
  const activeConfig =
    schedules[selectedBarberId] || getDefaultBarberSchedule(selectedBarberId);

  useEffect(() => {
    setBarberHorizonInput(
      typeof activeConfig.bookingHorizonDays === 'number'
        ? String(activeConfig.bookingHorizonDays)
        : ''
    );
  }, [selectedBarberId, activeConfig.bookingHorizonDays]);

  const effectiveHorizonDays = resolveEffectiveBookingHorizonDays(salonSettings, activeConfig);

  const weekDays = (() => {
    const safeOffset = Math.max(0, weekOffset);
    return Array.from({ length: 7 }, (_, i) => {
      const dateStr = addDaysYmd(todayStr, safeOffset * 7 + i);
      const [yy, mm, dd] = dateStr.split('-').map(Number);
      const d = new Date(yy, mm - 1, dd, 12, 0, 0);
      const weekday = d.getDay();
      const shortDate = `${String(dd).padStart(2, '0')}/${String(mm).padStart(2, '0')}`;
      return {
        dateStr,
        weekday,
        shortDate,
        label: WEEKDAY_SHORT_BY_DOW[weekday] || WEEKDAY_SHORT_BY_DOW[0],
        salonSlots: getSalonSlotsForDate(dateStr, activeConfig),
      };
    });
  })();

  const visibleGridHours = ALL_SALON_CONFIGURABLE_HOURS.filter((slot) => {
    const slotMins = parseSlotMinutes(slot);
    if (showAllHoursInGrid) {
      return weekDays.some((day) => !(day.dateStr === todayStr && slotMins <= nowMinutes));
    }
    return weekDays.some((day) => {
      if (!day.salonSlots.includes(slot)) return false;
      if (day.dateStr === todayStr && slotMins <= nowMinutes) return false;
      return true;
    });
  });

  const ui = {
    updatedTitle: pickLang(lang, {
      ar: 'تم تحديث الجدول الأسبوعي ✅',
      fr: 'Planning hebdomadaire mis à jour ✅',
      amz: 'ⵉⵜⵜⵓⵙⵎⴰⵢⵏⵓ ⵓⵙⵖⵉⵡⵙ ⵏ ⵉⵎⴰⵍⴰⵙⵙ ✅',
      en: 'Weekly schedule updated ✅',
      es: 'Horario semanal actualizado ✅',
    }),
    saveErrTitle: pickLang(lang, {
      ar: 'تعذر حفظ التعديلات',
      fr: 'Impossible d’enregistrer',
      amz: 'ⵓⵔ ⵉⵜⵜⵓⵃⴹⵉ ⵓⵙⵏⴼⵍ',
      en: 'Could not save changes',
      es: 'No se pudieron guardar los cambios',
    }),
    saveErrBody: pickLang(lang, {
      ar: 'يرجى التحقق من الاتصال والمحاولة مرة أخرى.',
      fr: 'Veuillez vérifier la connexion et réessayer.',
      amz: 'ⵙⵙⴼⵇⴷ ⴰⵣⴷⴰⵢ ⵜⴰⵍⵙⴷ.',
      en: 'Please check your connection and try again.',
      es: 'Verifica la conexión e inténtalo de nuevo.',
    }),
    headerTitle: pickLang(lang, {
      ar: 'التقويم الأسبوعي لتوفر الحلاقين والاستراحات وساعات العمل',
      fr: 'Calendrier Hebdomadaire des Disponibilités, Pauses & Horaires',
      amz: 'ⴰⵙⵖⵉⵡⵙ ⵏ ⵉⵎⴰⵍⴰⵙⵙ ⵉ ⵜⵍⴻⵍⵍⵉ ⴷ ⵉⵙⵓⵏⴼⵓⵜⵏ',
      en: 'Weekly Barber Availability, Breaks & Custom Hours',
      es: 'Calendario Semanal de Disponibilidad, Pausas y Horarios',
    }),
    headerSub: pickLang(lang, {
      ar: 'تحكم كامل وحر في جميع الأيام (بما فيها الإثنين) والساعات القادمة: متاح / غير متاح / استراحة / عطلة.',
      fr: 'Contrôle libre de tous les jours (y compris lundi) et créneaux à venir : disponible / bloqué / pause / congé.',
      amz: 'ⴰⵙⵡⵓⴷⴷⵓ ⵓⵙⵔⵉⴷ ⵏ ⵓⵙⵙⴰⵏ ⴰⴽⴽⵯ (ⴷ ⴰⵢⵏⴰⵙ) ⴷ ⵜⵙⵔⴰⴳⵉⵏ.',
      en: 'Unrestricted control over every upcoming day (including Monday) & slot: open / blocked / break / holiday.',
      es: 'Control total de todos los días (incluido lunes) y franjas próximas: libre / bloqueado / pausa / festivo.',
    }),
    prevWeek: pickLang(lang, { ar: 'الأسبوع السابق', fr: 'Semaine préc.', amz: 'ⵉⵎⴰⵍⴰⵙⵙ ⵉⵣⵔⵉⵏ', en: 'Prev Week', es: 'Sem. anterior' }),
    currWeek: pickLang(lang, { ar: 'الأسبوع الحالي', fr: 'Cette semaine', amz: 'ⵉⵎⴰⵍⴰⵙⵙ ⴰⴷ', en: 'This Week', es: 'Esta semana' }),
    nextWeek: pickLang(lang, { ar: 'الأسبوع التالي', fr: 'Semaine suiv.', amz: 'ⵉⵎⴰⵍⴰⵙⵙ ⴷ ⵉⴷⴷⴰⵏ', en: 'Next Week', es: 'Sem. siguiente' }),
    saving: pickLang(lang, { ar: 'جاري الحفظ...', fr: 'Enregistrement...', amz: 'ⴰⵃⵟⵟⵓ...', en: 'Saving...', es: 'Guardando...' }),
    quickLunchLabel: pickLang(lang, {
      ar: 'تعديل سريع لساعة في هذا الأسبوع:',
      fr: 'Action rapide cette semaine :',
      amz: 'ⴰⵙⵏⴼⵍ ⵉⵣⵔⴱⵏ ⴳ ⵉⵎⴰⵍⴰⵙⵙ ⴰ:',
      en: 'Quick weekly slot toggle:',
      es: 'Ajuste rápido semanal:',
    }),
    unblockWeek: (p: string) =>
      pickLang(lang, {
        ar: `✓ ${p} (فتح الأسبوع)`,
        fr: `✓ ${p} (Ouvrir semaine)`,
        amz: `✓ ${p} (ⵔⵥⵎ ⵉⵎⴰⵍⴰⵙⵙ)`,
        en: `✓ ${p} (Open week)`,
        es: `✓ ${p} (Abrir sem.)`,
      }),
    blockWeek: (p: string) =>
      pickLang(lang, {
        ar: `⏸ حجب ${p} طوال الأسبوع`,
        fr: `⏸ Bloquer ${p} la semaine`,
        amz: `⏸ ⵇⵇⵏ ${p} ⵉⵎⴰⵍⴰⵙⵙ`,
        en: `⏸ Block ${p} all week`,
        es: `⏸ Bloquear ${p} toda la sem.`,
      }),
    legendAvail: pickLang(lang, { ar: 'متاح', fr: 'Disponible', amz: 'ⵉⵍⵍⴰ', en: 'Available', es: 'Disponible' }),
    legendBlocked: pickLang(lang, { ar: 'غير متاح / محجوب', fr: 'Bloqué / Indisp.', amz: 'ⵉⵇⵇⵏ', en: 'Blocked', es: 'Bloqueado' }),
    legendBreak: pickLang(lang, { ar: 'استراحة', fr: 'Pause', amz: 'ⴰⵙⵓⵏⴼⵓ', en: 'Break', es: 'Pausa' }),
    legendBooked: pickLang(lang, { ar: 'موعد زبون محجوز', fr: 'Client réservé', amz: 'ⵉⵜⵜⵓⵃⵊⵣ', en: 'Booked Client', es: 'Cita reservada' }),
    legendOff: pickLang(lang, { ar: 'عطلة / خارج الدوام', fr: 'Congé / Hors horaire', amz: 'ⴰⵙⵓⵏⴼⵓ / ⴱⵕⵕⴰ', en: 'Holiday / Off Hours', es: 'Festivo / Fuera horario' }),
    timeCol: pickLang(lang, { ar: 'التوقيت', fr: 'Heure', amz: 'ⵜⴰⵙⵔⴰⴳⵜ', en: 'Time', es: 'Hora' }),
    todayTag: pickLang(lang, { ar: 'اليوم', fr: 'Auj.', amz: 'ⴰⵙⵙ ⴰ', en: 'Today', es: 'Hoy' }),
    barberOffBtn: pickLang(lang, { ar: 'عطلة 🏖️ (اضغط للفتح)', fr: 'Congé 🏖️ (Ouvrir)', amz: 'ⴰⵙⵓⵏⴼⵓ 🏖️', en: 'Holiday 🏖️ (Open)', es: 'Festivo 🏖️' }),
    barberOnBtn: pickLang(lang, { ar: 'يوم عمل ✓ (اضغط للعطلة)', fr: 'Ouvert ✓ (Congé)', amz: 'ⵜⴰⵡⵓⵔⵉ ✓', en: 'Working ✓ (Set Off)', es: 'Activo ✓' }),
    outOfHoursCell: pickLang(lang, { ar: 'خارج الدوام', fr: 'Hors horaire', amz: 'ⴱⵕⵕⴰ ⵏ ⵜⵡⵓⵔⵉ', en: 'Off Hours', es: 'Fuera horario' }),
    dayOffCell: pickLang(lang, { ar: 'عطلة', fr: 'Congé', amz: 'ⴰⵙⵓⵏⴼⵓ', en: 'Holiday', es: 'Festivo' }),
    dailyBreakCell: pickLang(lang, { ar: '☕ استراحة يومية', fr: '☕ Pause quot.', amz: '☕ ⴰⵙⵓⵏⴼⵓ', en: '☕ Daily Break', es: '☕ Pausa diaria' }),
    dateBreakCell: pickLang(lang, { ar: '☕ استراحة', fr: '☕ Pause', amz: '☕ ⴰⵙⵓⵏⴼⵓ', en: '☕ Break', es: '☕ Pausa' }),
    blockedCell: pickLang(lang, { ar: '⛔ محجوب', fr: '⛔ Bloqué', amz: '⛔ ⵉⵇⵇⵏ', en: '⛔ Blocked', es: '⛔ Bloqueado' }),
    availCell: pickLang(lang, { ar: '✓ متاح', fr: '✓ Libre', amz: '✓ ⵉⵍⵍⴰ', en: '✓ Open', es: '✓ Libre' }),
    dailyBreaksTitle: pickLang(lang, {
      ar: 'ساعات الاستراحة الدائمة كل يوم (Daily Break)',
      fr: 'Heures de pause quotidienne récurrente',
      amz: 'ⵜⵉⵙⵔⴰⴳⵉⵏ ⵏ ⵓⵙⵓⵏⴼⵓ ⵏ ⴽⵓ ⴰⵙⵙ',
      en: 'Recurring Daily Break Hours',
      es: 'Horas de pausa diaria recurrente',
    }),
    weeklyOffTitle: pickLang(lang, {
      ar: 'أيام الأسبوع المتكررة (عمل / عطلة بحرية تامة)',
      fr: 'Jours de la semaine (travail / congé libre)',
      amz: 'ⵓⵙⵙⴰⵏ ⵏ ⵉⵎⴰⵍⴰⵙⵙ (ⵜⴰⵡⵓⵔⵉ / ⴰⵙⵓⵏⴼⵓ)',
      en: 'Recurring Weekdays (Work / Holiday)',
      es: 'Días semanales (trabajo / libre)',
    }),
    offBadge: pickLang(lang, { ar: 'عطلة', fr: 'Congé', amz: 'ⴰⵙⵓⵏⴼⵓ', en: 'Holiday', es: 'Libre' }),
    workBadge: pickLang(lang, { ar: 'عمل', fr: 'Travail', amz: 'ⵜⴰⵡⵓⵔⵉ', en: 'Work', es: 'Activo' }),
    customOffTitle: pickLang(lang, {
      ar: 'إضافة تاريخ عطلة مخصص',
      fr: 'Ajouter une date d’absence spécifique',
      amz: 'ⵔⵏⵓ ⴰⵣⵎⵣ ⵏ ⵓⵙⵓⵏⴼⵓ',
      en: 'Add Specific Off Date',
      es: 'Añadir fecha libre',
    }),
    closeDateBtn: pickLang(lang, { ar: 'إغلاق', fr: 'Fermer', amz: 'ⵇⵇⵏ', en: 'Block', es: 'Bloquear' }),
    noOffDates: pickLang(lang, {
      ar: 'لا توجد تواريخ عطلة مضافة.',
      fr: 'Aucune date d’absence enregistrée.',
      amz: 'ⵓⵔ ⵍⵍⵉⵏ ⵉⵣⵎⴰⵣ ⵏ ⵓⵙⵓⵏⴼⵓ.',
      en: 'No custom off dates added.',
      es: 'No hay fechas libres añadidas.',
    }),
  };

  const persistUpdate = async (next: BarberScheduleConfig, successMsg: string) => {
    setSaving(true);
    try {
      const cleaned: BarberScheduleConfig = {
        ...next,
        offDates: (next.offDates || []).filter((d) => d >= todayStr),
        dateSlotBlocks: (next.dateSlotBlocks || []).filter((entry) => entry.split('@')[0] >= todayStr),
        dateSlotBreaks: (next.dateSlotBreaks || []).filter((entry) => entry.split('@')[0] >= todayStr),
      };

      await saveBarberSchedule(cleaned);
      sendDualAlert(ui.updatedTitle, {
        body: successMsg,
        type: 'success',
        skipSound: true,
      });
    } catch (err) {
      console.error('Failed to save barber schedule:', err);
      sendDualAlert(ui.saveErrTitle, {
        body: ui.saveErrBody,
        type: 'warning',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleToggleDateAvailability = (dateStr: string, weekday: number) => {
    const isRecurringOff = activeConfig.offWeekdays.includes(weekday);
    if (isRecurringOff) {
      const nextWeekdays = activeConfig.offWeekdays.filter((d) => d !== weekday);
      const wName = WEEKDAY_LABELS[weekday]?.[lang] || dateStr;
      persistUpdate(
        { ...activeConfig, offWeekdays: nextWeekdays },
        pickLang(lang, {
          ar: `تم تفعيل العمل يوم ${wName}.`,
          fr: `Service activé pour ${wName}.`,
          amz: `ⵜⵜⵓⵔⵥⵎ ⵜⵡⵓⵔⵉ ⴰⵙⵙ ⵏ ${wName}.`,
          en: `Workday enabled for ${wName}.`,
          es: `Día laboral activado para ${wName}.`,
        })
      );
      return;
    }
    const exists = activeConfig.offDates.includes(dateStr);
    const nextDates = exists
      ? activeConfig.offDates.filter((d) => d !== dateStr)
      : [...activeConfig.offDates, dateStr].sort();
    persistUpdate(
      { ...activeConfig, offDates: nextDates },
      exists
        ? pickLang(lang, {
            ar: `تم فتح الحجز بتاريخ ${dateStr} بنجاح.`,
            fr: `Réservations rouvertes le ${dateStr}.`,
            amz: `ⵉⵜⵜⵓⵔⵥⵎ ⵓⵙⵔⵓⵙ ⴳ ${dateStr}.`,
            en: `Reopened bookings for ${dateStr}.`,
            es: `Reservas reabiertas para ${dateStr}.`,
          })
        : pickLang(lang, {
            ar: `تم تعيين يوم ${dateStr} كعطلة للحلاق.`,
            fr: `Journée du ${dateStr} marquée comme congé.`,
            amz: `ⵉⵇⵇⵏ ⴰⵙⵙ ⵏ ${dateStr}.`,
            en: `Marked ${dateStr} as holiday / off.`,
            es: `Día ${dateStr} marcado como festivo.`,
          })
    );
  };

  const handleOpenOutOfHoursCell = (dateStr: string, slot: string) => {
    const key = `${dateStr}@${slot}`;
    const baseSlots = getSalonSlotsForDate(dateStr, activeConfig);
    const nextSlots = Array.from(new Set([...baseSlots, slot])).sort(
      (a, b) => parseSlotMinutes(a) - parseSlotMinutes(b)
    );
    const nextCustomDateHours = {
      ...(activeConfig.customDateHours || {}),
      [dateStr]: nextSlots,
    };
    const nextBlocks = activeConfig.dateSlotBlocks.filter((b) => b !== key);
    const nextDateBreaks = (activeConfig.dateSlotBreaks || []).filter((b) => b !== key);
    const nextBreakSlots = activeConfig.breakSlots.includes(slot)
      ? activeConfig.breakSlots.filter((s) => s !== slot)
      : activeConfig.breakSlots;
    persistUpdate(
      {
        ...activeConfig,
        customDateHours: nextCustomDateHours,
        dateSlotBlocks: nextBlocks,
        dateSlotBreaks: nextDateBreaks,
        breakSlots: nextBreakSlots,
      },
      pickLang(lang, {
        ar: `تم فتح الساعة ${slot} (${dateStr}) من خارج الدوام بنجاح.`,
        fr: `Créneau hors horaire ${slot} (${dateStr}) ouvert.`,
        amz: `ⵉⵜⵜⵓⵔⵥⵎ ${slot} (${dateStr}).`,
        en: `Opened off-hours slot ${slot} on ${dateStr}.`,
        es: `Franja fuera de horario ${slot} (${dateStr}) abierta.`,
      })
    );
  };

  const handleToggleCalendarCell = (dateStr: string, slot: string) => {
    const key = `${dateStr}@${slot}`;
    const existingDateBreaks = activeConfig.dateSlotBreaks || [];
    const isSpecificBlocked = activeConfig.dateSlotBlocks.includes(key);
    const isSpecificBreak = existingDateBreaks.includes(key);
    const isRecurringBreak = activeConfig.breakSlots.includes(slot);

    if (slotActionMode === 'available') {
      const nextBlocks = activeConfig.dateSlotBlocks.filter((b) => b !== key);
      const nextDateBreaks = existingDateBreaks.filter((b) => b !== key);
      const nextBreakSlots = isRecurringBreak
        ? activeConfig.breakSlots.filter((s) => s !== slot)
        : activeConfig.breakSlots;
      persistUpdate(
        {
          ...activeConfig,
          dateSlotBlocks: nextBlocks,
          dateSlotBreaks: nextDateBreaks,
          breakSlots: nextBreakSlots,
        },
        pickLang(lang, {
          ar: `تم فتح الساعة ${slot} (${dateStr}) كـ «متاح».`,
          fr: `Créneau ${slot} (${dateStr}) défini comme disponible.`,
          amz: `ⵉⵜⵜⵓⵔⵥⵎ ${slot} ⴳ ${dateStr}.`,
          en: `Set ${slot} (${dateStr}) as available.`,
          es: `Franja ${slot} (${dateStr}) disponible.`,
        })
      );
      return;
    }

    if (slotActionMode === 'blocked') {
      const nextBlocks = Array.from(new Set([...activeConfig.dateSlotBlocks, key])).sort();
      const nextDateBreaks = existingDateBreaks.filter((b) => b !== key);
      persistUpdate(
        {
          ...activeConfig,
          dateSlotBlocks: nextBlocks,
          dateSlotBreaks: nextDateBreaks,
        },
        pickLang(lang, {
          ar: `تم تعيين الساعة ${slot} (${dateStr}) كـ «غير متاح / محجوب».`,
          fr: `Créneau ${slot} (${dateStr}) bloqué.`,
          amz: `ⵉⵇⵇⵏ ${slot} ⴳ ${dateStr}.`,
          en: `Marked ${slot} (${dateStr}) as blocked.`,
          es: `Franja ${slot} (${dateStr}) bloqueada.`,
        })
      );
      return;
    }

    if (slotActionMode === 'break') {
      const nextDateBreaks = Array.from(new Set([...existingDateBreaks, key])).sort();
      const nextBlocks = activeConfig.dateSlotBlocks.filter((b) => b !== key);
      persistUpdate(
        {
          ...activeConfig,
          dateSlotBlocks: nextBlocks,
          dateSlotBreaks: nextDateBreaks,
        },
        pickLang(lang, {
          ar: `تم تعيين الساعة ${slot} (${dateStr}) كـ «استراحة».`,
          fr: `Créneau ${slot} (${dateStr}) marqué en pause.`,
          amz: `ⵉⵜⵜⵓⵙⵏⴼⵍ ${slot} ⴳ ${dateStr} ⵉ ⵓⵙⵓⵏⴼⵓ.`,
          en: `Marked ${slot} (${dateStr}) as break.`,
          es: `Franja ${slot} (${dateStr}) en pausa.`,
        })
      );
      return;
    }

    // Default quick toggle: cycle or flip state cleanly
    if (isRecurringBreak && !isSpecificBlocked && !isSpecificBreak) {
      const nextBreaks = activeConfig.breakSlots.filter((s) => s !== slot);
      persistUpdate(
        { ...activeConfig, breakSlots: nextBreaks },
        pickLang(lang, {
          ar: `تمت إزالة الاستراحة اليومية الدائمة عند الساعة ${slot}.`,
          fr: `Pause quotidienne de ${slot} supprimée.`,
          amz: `ⵉⵜⵜⵓⴽⴽⵙ ⵓⵙⵓⵏⴼⵓ ⵏ ${slot}.`,
          en: `Removed recurring daily break at ${slot}.`,
          es: `Eliminada la pausa diaria de las ${slot}.`,
        })
      );
      return;
    }

    if (isSpecificBreak || isSpecificBlocked) {
      const nextBlocks = activeConfig.dateSlotBlocks.filter((b) => b !== key);
      const nextDateBreaks = existingDateBreaks.filter((b) => b !== key);
      persistUpdate(
        { ...activeConfig, dateSlotBlocks: nextBlocks, dateSlotBreaks: nextDateBreaks },
        pickLang(lang, {
          ar: `تمت إعادة فتح الساعة ${slot} بتاريخ ${dateStr}.`,
          fr: `Créneau ${slot} rouvert le ${dateStr}.`,
          amz: `ⵉⵜⵜⵓⵔⵥⵎ ${slot} ⴳ ${dateStr}.`,
          en: `Reopened ${slot} on ${dateStr}.`,
          es: `Reabierto ${slot} el ${dateStr}.`,
        })
      );
      return;
    }

    const nextBlocks = [...activeConfig.dateSlotBlocks, key].sort();
    persistUpdate(
      { ...activeConfig, dateSlotBlocks: nextBlocks },
      pickLang(lang, {
        ar: `تم حجب الساعة ${slot} بتاريخ ${dateStr}.`,
        fr: `Créneau ${slot} bloqué le ${dateStr}.`,
        amz: `ⵉⵇⵇⵏ ${slot} ⴳ ${dateStr}.`,
        en: `Blocked ${slot} on ${dateStr}.`,
        es: `Bloqueado ${slot} el ${dateStr}.`,
      })
    );
  };

  const handleToggleWeekLunchPreset = (slot: string) => {
    const slotMins = parseSlotMinutes(slot);
    const openKeys = weekDays
      .filter(
        (day) =>
          day.salonSlots.includes(slot) &&
          !(day.dateStr === todayStr && slotMins <= nowMinutes)
      )
      .map((day) => `${day.dateStr}@${slot}`);

    const allBlocked =
      openKeys.length > 0 &&
      openKeys.every((k) => activeConfig.dateSlotBlocks.includes(k));

    const nextBlocks = allBlocked
      ? activeConfig.dateSlotBlocks.filter((k) => !openKeys.includes(k))
      : Array.from(new Set([...activeConfig.dateSlotBlocks, ...openKeys])).sort();

    persistUpdate(
      { ...activeConfig, dateSlotBlocks: nextBlocks },
      allBlocked
        ? pickLang(lang, {
            ar: `تمت إعادة فتح الساعة ${slot} لجميع أيام هذا الأسبوع.`,
            fr: `Créneau ${slot} rouvert pour toute la semaine.`,
            amz: `ⵉⵜⵜⵓⵔⵥⵎ ${slot} ⵉ ⵉⵎⴰⵍⴰⵙⵙ ⴰⴽⴽⵯ.`,
            en: `Reopened ${slot} for all days this week.`,
            es: `Reabierto ${slot} toda la semana.`,
          })
        : pickLang(lang, {
            ar: `تم حجب الساعة ${slot} طوال الأسبوع المحدد.`,
            fr: `Créneau ${slot} bloqué toute la semaine.`,
            amz: `ⵉⵇⵇⵏ ${slot} ⵉ ⵉⵎⴰⵍⴰⵙⵙ ⴰⴽⴽⵯ.`,
            en: `Blocked ${slot} for the whole selected week.`,
            es: `Bloqueado ${slot} toda la semana.`,
          })
    );
  };

  const handleToggleWeekday = (dayIdx: number) => {
    const exists = activeConfig.offWeekdays.includes(dayIdx);
    const nextDays = exists
      ? activeConfig.offWeekdays.filter((d) => d !== dayIdx)
      : [...activeConfig.offWeekdays, dayIdx];
    persistUpdate(
      { ...activeConfig, offWeekdays: nextDays },
      pickLang(lang, {
        ar: 'تم تحديث أيام العطلة الأسبوعية للحلاق.',
        fr: 'Jours de repos hebdomadaires mis à jour.',
        amz: 'ⵜⵜⵓⵙⵎⴰⵢⵏⵓⵏ ⵓⵙⵙⴰⵏ ⵏ ⵓⵙⵓⵏⴼⵓ.',
        en: 'Updated recurring weekly off-days.',
        es: 'Días libres semanales actualizados.',
      })
    );
  };

  const activeCustomSlots: string[] =
    customHoursScope === 'weekday'
      ? (activeConfig.customWeekdayHours?.[String(customWeekdayTarget)] ??
          getSalonSlotsForDate(
            addDaysYmd(todayStr, ((customWeekdayTarget - new Date().getDay() + 7) % 7)),
            { ...activeConfig, customDateHours: undefined }
          ))
      : (activeConfig.customDateHours?.[customDateTarget] ??
          getSalonSlotsForDate(customDateTarget, activeConfig));

  const handleToggleCustomHour = (slot: string) => {
    const currentSet = new Set(activeCustomSlots);
    if (currentSet.has(slot)) {
      currentSet.delete(slot);
    } else {
      currentSet.add(slot);
    }
    const updatedHours = Array.from(currentSet).sort(
      (a, b) => parseSlotMinutes(a) - parseSlotMinutes(b)
    );

    if (customHoursScope === 'weekday') {
      const nextMap = { ...(activeConfig.customWeekdayHours || {}) };
      nextMap[String(customWeekdayTarget)] = updatedHours;
      const nextOffWeekdays =
        updatedHours.length > 0
          ? activeConfig.offWeekdays.filter((d) => d !== customWeekdayTarget)
          : activeConfig.offWeekdays;
      persistUpdate(
        {
          ...activeConfig,
          customWeekdayHours: nextMap,
          offWeekdays: nextOffWeekdays,
        },
        pickLang(lang, {
          ar: `تم تحديث ساعات العمل ليوم ${WEEKDAY_LABELS[customWeekdayTarget]?.[lang] || ''}.`,
          fr: `Horaires personnalisés mis à jour pour ${WEEKDAY_LABELS[customWeekdayTarget]?.fr || ''}.`,
          amz: 'ⵜⵜⵓⵙⵎⴰⵢⵏⵓⵏ ⵜⵙⵔⴰⴳⵉⵏ ⵏ ⵜⵡⵓⵔⵉ.',
          en: `Updated custom hours for ${WEEKDAY_LABELS[customWeekdayTarget]?.en || ''}.`,
          es: 'Horario personalizado actualizado.',
        })
      );
      return;
    }

    if (!customDateTarget) return;
    const nextDateMap = { ...(activeConfig.customDateHours || {}) };
    nextDateMap[customDateTarget] = updatedHours;
    const nextOffDates =
      updatedHours.length > 0
        ? activeConfig.offDates.filter((d) => d !== customDateTarget)
        : activeConfig.offDates;
    persistUpdate(
      {
        ...activeConfig,
        customDateHours: nextDateMap,
        offDates: nextOffDates,
      },
      pickLang(lang, {
        ar: `تم تحديث ساعات العمل لتاريخ ${customDateTarget}.`,
        fr: `Horaires personnalisés enregistrés pour le ${customDateTarget}.`,
        amz: `ⵜⵜⵓⵙⵎⴰⵢⵏⵓⵏ ⵜⵙⵔⴰⴳⵉⵏ ⵉ ${customDateTarget}.`,
        en: `Saved custom working hours for ${customDateTarget}.`,
        es: `Horario guardado para ${customDateTarget}.`,
      })
    );
  };

  const handleResetCustomHours = () => {
    if (customHoursScope === 'weekday') {
      const nextMap = { ...(activeConfig.customWeekdayHours || {}) };
      delete nextMap[String(customWeekdayTarget)];
      persistUpdate(
        { ...activeConfig, customWeekdayHours: nextMap },
        pickLang(lang, {
          ar: 'تمت استعادة ساعات العمل الافتراضية لهذا اليوم.',
          fr: 'Horaires par défaut restaurés pour ce jour.',
          amz: 'ⵜⵜⵓⵙⵎⴰⵢⵏⵓⵏ ⵜⵙⵔⴰⴳⵉⵏ ⵜⵉⵎⵣⵡⵓⵔⴰ.',
          en: 'Restored default hours for this weekday.',
          es: 'Horario predeterminado restaurado.',
        })
      );
      return;
    }
    if (!customDateTarget) return;
    const nextDateMap = { ...(activeConfig.customDateHours || {}) };
    delete nextDateMap[customDateTarget];
    persistUpdate(
      { ...activeConfig, customDateHours: nextDateMap },
      pickLang(lang, {
        ar: `تمت استعادة الساعات الافتراضية لتاريخ ${customDateTarget}.`,
        fr: `Horaires par défaut restaurés pour le ${customDateTarget}.`,
        amz: `ⵜⵜⵓⵙⵎⴰⵢⵏⵓⵏ ⵜⵙⵔⴰⴳⵉⵏ ⵉ ${customDateTarget}.`,
        en: `Restored default hours for ${customDateTarget}.`,
        es: `Horario predeterminado restaurado para ${customDateTarget}.`,
      })
    );
  };

  const handleSaveBarberHorizon = (overrideVal?: number) => {
    if (overrideVal === undefined) {
      const next = { ...activeConfig };
      delete next.bookingHorizonDays;
      persistUpdate(
        next,
        pickLang(lang, {
          ar: `سيستخدم هذا الحلاق الإعداد العام للصالون (${salonSettings.bookingHorizonDays ?? DEFAULT_BOOKING_HORIZON_DAYS} أيام).`,
          fr: `Ce barbier utilisera la limite globale (${salonSettings.bookingHorizonDays ?? DEFAULT_BOOKING_HORIZON_DAYS} jours).`,
          amz: 'ⴰⴷ ⵉⵙⵙⵎⵔⵙ ⴰⵏⴰⵡ ⴰⵎⴰⵜⴰⵢ.',
          en: `Using global salon booking horizon (${salonSettings.bookingHorizonDays ?? DEFAULT_BOOKING_HORIZON_DAYS} days).`,
          es: 'Usará el límite general del salón.',
        })
      );
      return;
    }
    const clamped = clampBookingHorizonDays(overrideVal, DEFAULT_BOOKING_HORIZON_DAYS);
    persistUpdate(
      { ...activeConfig, bookingHorizonDays: clamped },
      pickLang(lang, {
        ar: `تم تحديد أفق الحجز لهذا الحلاق إلى ${clamped} أيام.`,
        fr: `Limite de réservation pour ce barbier fixée à ${clamped} jours.`,
        amz: `ⴰⵏⴰⵡ ⵏ ⵓⵙⵔⵓⵙ: ${clamped} ⵓⵙⵙⴰⵏ.`,
        en: `Barber booking horizon set to ${clamped} days.`,
        es: `Límite de reserva del barbero fijado en ${clamped} días.`,
      })
    );
  };

  const handleToggleBreakSlot = (slot: string) => {
    const exists = activeConfig.breakSlots.includes(slot);
    const nextBreaks = exists
      ? activeConfig.breakSlots.filter((s) => s !== slot)
      : [...activeConfig.breakSlots, slot];
    persistUpdate(
      { ...activeConfig, breakSlots: nextBreaks },
      pickLang(lang, {
        ar: `تم تحديث الاستراحة اليومية الدائمة (${slot}).`,
        fr: `Pause quotidienne mise à jour (${slot}).`,
        amz: `ⵉⵜⵜⵓⵙⵎⴰⵢⵏⵓ ⵓⵙⵓⵏⴼⵓ (${slot}).`,
        en: `Updated recurring daily break (${slot}).`,
        es: `Pausa diaria actualizada (${slot}).`,
      })
    );
  };

  const handleAddOffDate = () => {
    if (!newOffDate) return;
    if (activeConfig.offDates.includes(newOffDate)) return;
    const nextDates = [...activeConfig.offDates, newOffDate].sort();
    setNewOffDate('');
    persistUpdate(
      { ...activeConfig, offDates: nextDates },
      pickLang(lang, {
        ar: `تمت إضافة يوم عطلة (${newOffDate}) ومنع الحجز فيه.`,
        fr: `Date d’absence ajoutée (${newOffDate}).`,
        amz: `ⵉⵜⵜⵓⵔⵏⴰ ⵡⴰⵙⵙ ⵏ ⵓⵙⵓⵏⴼⵓ (${newOffDate}).`,
        en: `Added off date (${newOffDate}).`,
        es: `Fecha libre añadida (${newOffDate}).`,
      })
    );
  };

  const handleRemoveOffDate = (d: string) => {
    const nextDates = activeConfig.offDates.filter((item) => item !== d);
    persistUpdate(
      { ...activeConfig, offDates: nextDates },
      pickLang(lang, {
        ar: `تمت إزالة يوم العطلة (${d}).`,
        fr: `Date d’absence retirée (${d}).`,
        amz: `ⵉⵜⵜⵓⴽⴽⵙ ⵡⴰⵙⵙ (${d}).`,
        en: `Removed off date (${d}).`,
        es: `Fecha libre eliminada (${d}).`,
      })
    );
  };

  const handleAddBreakRange = () => {
    if (!breakStartInput || !breakEndInput || breakEndInput <= breakStartInput) {
      sendDualAlert(ui.saveErrTitle, {
        body: 'يرجى اختيار وقت نهاية بعد وقت بداية الاستراحة.',
        type: 'warning',
      });
      return;
    }
    const existing = activeConfig.breakRanges || [];
    const nextRange: BarberBreakRange = {
      id: `br_${Date.now().toString(36)}`,
      start: breakStartInput,
      end: breakEndInput,
    };
    persistUpdate(
      { ...activeConfig, breakRanges: [...existing, nextRange] },
      pickLang(lang, {
        ar: `تمت إضافة فترة استراحة يومية (${breakStartInput} → ${breakEndInput}).`,
        fr: `Pause quotidienne ajoutée (${breakStartInput} → ${breakEndInput}).`,
        amz: `ⵉⵜⵜⵓⵔⵏⴰ ⵓⵙⵓⵏⴼⵓ (${breakStartInput} → ${breakEndInput}).`,
        en: `Added daily break range (${breakStartInput} → ${breakEndInput}).`,
        es: `Pausa diaria añadida (${breakStartInput} → ${breakEndInput}).`,
      })
    );
  };

  const handleRemoveBreakRange = (rangeId: string) => {
    const nextRanges = (activeConfig.breakRanges || []).filter((r) => r.id !== rangeId);
    persistUpdate(
      { ...activeConfig, breakRanges: nextRanges },
      pickLang(lang, {
        ar: 'تمت إزالة فترة الاستراحة المحددة.',
        fr: 'Plage de pause supprimée.',
        amz: 'ⵉⵜⵜⵓⴽⴽⵙ ⵓⵙⵓⵏⴼⵓ.',
        en: 'Removed scheduled break range.',
        es: 'Rango de pausa eliminado.',
      })
    );
  };

  const barberBookingsMap = new Map<string, AppointmentBooking>();
  bookings.forEach((b) => {
    if (
      b.barberId === selectedBarberId &&
      !['cancelled', 'rejected', 'no_show'].includes(b.status)
    ) {
      barberBookingsMap.set(`${b.date}@${b.timeSlot.trim()}`, b);
    }
  });

  const activeBarber =
    mergedBarbers.find((b) => b.id === selectedBarberId) || mergedBarbers[0];

  return (
    <div className="space-y-4 text-xs">
      {/* Top Bar */}
      <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#141720] border border-stone-200 dark:border-zinc-800 shadow-xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
              <Calendar className="w-4 h-4 text-amber-600 dark:text-amber-400" />
              <span>{ui.headerTitle}</span>
            </h3>
            <p className="text-[11px] text-slate-600 dark:text-zinc-400 mt-0.5">{ui.headerSub}</p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {selectableBarbers.map((b) => {
              const active = selectedBarberId === b.id;
              const color = b.themeColor || '#D97706';
              return (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => setSelectedBarberId(b.id)}
                  className={`px-3 py-2 rounded-xl font-bold text-xs flex items-center gap-1.5 border transition-all cursor-pointer ${
                    active
                      ? 'text-white shadow-md'
                      : 'bg-stone-50 dark:bg-zinc-950 text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white border-stone-200 dark:border-zinc-800'
                  }`}
                  style={{
                    backgroundColor: active ? color : undefined,
                    borderColor: active ? color : undefined,
                  }}
                >
                  <span
                    className="w-2 h-2 rounded-full flex-shrink-0"
                    style={{ backgroundColor: active ? '#fff' : color }}
                  />
                  <span>{b.name[lang] || b.name.ar || b.name.fr}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Week Navigation */}
        <div className="pt-3 border-t border-stone-200 dark:border-zinc-800/80 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={weekOffset <= 0}
              onClick={() => setWeekOffset((w) => Math.max(0, w - 1))}
              className="px-3 py-1.5 rounded-xl bg-stone-50 dark:bg-zinc-950 hover:bg-stone-100 dark:hover:bg-zinc-800 disabled:opacity-40 disabled:cursor-not-allowed border border-stone-200 dark:border-zinc-800 text-slate-700 dark:text-zinc-200 font-bold flex items-center gap-1 cursor-pointer"
            >
              <ChevronRight className="w-3.5 h-3.5 rtl:rotate-0 ltr:rotate-180" />
              <span>{ui.prevWeek}</span>
            </button>
            <button
              type="button"
              onClick={() => setWeekOffset(0)}
              className={`px-3 py-1.5 rounded-xl font-bold border cursor-pointer ${
                weekOffset === 0
                  ? 'bg-amber-500 text-black border-amber-400'
                  : 'bg-stone-50 dark:bg-zinc-950 hover:bg-stone-100 dark:hover:bg-zinc-800 border-stone-200 dark:border-zinc-800 text-slate-700 dark:text-zinc-200'
              }`}
            >
              {ui.currWeek}
            </button>
            <button
              type="button"
              onClick={() => setWeekOffset((w) => w + 1)}
              className="px-3 py-1.5 rounded-xl bg-stone-50 dark:bg-zinc-950 hover:bg-stone-100 dark:hover:bg-zinc-800 border border-stone-200 dark:border-zinc-800 text-slate-700 dark:text-zinc-200 font-bold flex items-center gap-1 cursor-pointer"
            >
              <span>{ui.nextWeek}</span>
              <ChevronLeft className="w-3.5 h-3.5 rtl:rotate-0 ltr:rotate-180" />
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono tabular-nums">
            <span className="text-slate-500 dark:text-zinc-400" dir="ltr">
              {weekDays[0].dateStr} → {weekDays[6].dateStr}
            </span>
            {saving && <span className="text-amber-600 dark:text-amber-400 font-sans font-bold">{ui.saving}</span>}
          </div>
        </div>
      </div>

      {/* Slot Click Brush Mode + Quick Weekly Break Bar & Legend */}
      <div className="p-3.5 rounded-2xl bg-white dark:bg-[#141720] border border-stone-200 dark:border-zinc-800 shadow-xs space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-stone-200 dark:border-zinc-800/70">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-black text-slate-700 dark:text-zinc-200 me-1">
              {pickLang(lang, {
                ar: 'وضع الضغط على الساعة:',
                fr: 'Action au clic :',
                amz: 'ⴰⵙⵏⴼⵍ ⵙ ⵡⴰⴷⵔ:',
                en: 'Click mode:',
                es: 'Modo al pulsar:',
              })}
            </span>
            {(
              [
                {
                  id: 'toggle',
                  label: pickLang(lang, { ar: 'تبديل تلقائي', fr: 'Basculer', amz: 'ⴰⵙⵏⴼⵍ', en: 'Quick Toggle', es: 'Alternar' }),
                },
                {
                  id: 'available',
                  label: `✓ ${ui.legendAvail}`,
                },
                {
                  id: 'blocked',
                  label: `⛔ ${ui.legendBlocked}`,
                },
                {
                  id: 'break',
                  label: `☕ ${ui.legendBreak}`,
                },
              ] as const
            ).map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setSlotActionMode(m.id)}
                className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold transition-all cursor-pointer ${
                  slotActionMode === m.id
                    ? 'bg-slate-900 text-white border-slate-900 dark:bg-amber-500 dark:text-black dark:border-amber-400'
                    : 'bg-stone-50 dark:bg-zinc-900 border-stone-200 dark:border-zinc-700 text-slate-600 dark:text-zinc-300'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-3 text-[10px]">
            <span className="flex items-center gap-1 text-emerald-700 dark:text-emerald-300 font-semibold">
              <span className="w-2.5 h-2.5 rounded bg-emerald-100 dark:bg-emerald-600/40 border border-emerald-400 dark:border-emerald-500/60 inline-block" />
              {ui.legendAvail}
            </span>
            <span className="flex items-center gap-1 text-red-700 dark:text-red-300 font-semibold">
              <span className="w-2.5 h-2.5 rounded bg-red-100 dark:bg-red-900/60 border border-red-400 dark:border-red-500/60 inline-block" />
              {ui.legendBlocked}
            </span>
            <span className="flex items-center gap-1 text-amber-700 dark:text-amber-300 font-semibold">
              <span className="w-2.5 h-2.5 rounded bg-amber-100 dark:bg-amber-500/30 border border-amber-400 dark:border-amber-500/60 inline-block" />
              {ui.legendBreak}
            </span>
            <span className="flex items-center gap-1 text-blue-700 dark:text-blue-300 font-semibold">
              <span className="w-2.5 h-2.5 rounded bg-blue-100 dark:bg-blue-900/60 border border-blue-400 dark:border-blue-500/60 inline-block" />
              {ui.legendBooked}
            </span>
            <span className="flex items-center gap-1 text-slate-500 dark:text-zinc-400 font-semibold">
              <span className="w-2.5 h-2.5 rounded bg-stone-200 dark:bg-zinc-800 border border-stone-300 dark:border-zinc-700 inline-block" />
              {ui.legendOff}
            </span>
            <button
              type="button"
              onClick={() => setShowAllHoursInGrid((prev) => !prev)}
              className={`px-2.5 py-1 rounded-lg border text-[10px] font-bold transition-colors cursor-pointer ${
                showAllHoursInGrid
                  ? 'bg-amber-500 text-black border-amber-400'
                  : 'bg-stone-50 dark:bg-zinc-900 border-stone-300 dark:border-zinc-700 text-slate-700 dark:text-zinc-200 hover:border-amber-500/60'
              }`}
            >
              {showAllHoursInGrid
                ? pickLang(lang, { ar: 'إخفاء ساعات خارج الدوام', fr: 'Masquer hors horaire', amz: 'ⴼⴼⵔ ⴱⵕⵕⴰ', en: 'Hide Off Hours', es: 'Ocultar fuera horario' })
                : pickLang(lang, { ar: 'عرض كل الساعات (00:00 – 23:00)', fr: 'Tout afficher (00:00 – 23:00)', amz: 'ⵙⴽⵏ ⴰⴽⴽⵯ (00:00 – 23:00)', en: 'Show All Hours (00:00 – 23:00)', es: 'Ver todas las horas (00:00 – 23:00)' })}
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[11px] font-bold text-amber-700 dark:text-amber-300 flex items-center gap-1.5">
            <Coffee className="w-3.5 h-3.5" />
            <span>{ui.quickLunchLabel}</span>
          </span>
          {['12:00', '16:00', '17:00'].map((preset) => {
            const slotMins = parseSlotMinutes(preset);
            const openKeys = weekDays
              .filter(
                (day) =>
                  day.salonSlots.includes(preset) &&
                  !(day.dateStr === todayStr && slotMins <= nowMinutes)
              )
              .map((day) => `${day.dateStr}@${preset}`);
            const allBlocked =
              openKeys.length > 0 &&
              openKeys.every((k) => activeConfig.dateSlotBlocks.includes(k));
            return (
              <button
                key={preset}
                type="button"
                disabled={saving}
                onClick={() => handleToggleWeekLunchPreset(preset)}
                className={`px-2.5 py-1.5 rounded-lg font-mono font-bold text-[11px] border transition-all cursor-pointer ${
                  allBlocked
                    ? 'bg-red-50 dark:bg-red-950/70 border-red-300 dark:border-red-500/60 text-red-700 dark:text-red-200'
                    : 'bg-stone-50 dark:bg-[#191D28] border-stone-300 dark:border-zinc-700 text-slate-700 dark:text-zinc-200 hover:border-amber-500/60'
                }`}
              >
                {allBlocked ? ui.unblockWeek(preset) : ui.blockWeek(preset)}
              </button>
            );
          })}
        </div>
      </div>

      {/* Interactive 7-Day Upcoming Calendar Grid (Zero Past Days / Zero Elapsed Today Slots) */}
      <div className="rounded-2xl bg-white dark:bg-[#141720] border border-stone-200 dark:border-zinc-800 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] border-collapse text-center">
            <thead>
              <tr className="bg-stone-100 dark:bg-zinc-950 border-b border-stone-200 dark:border-zinc-800">
                <th className="p-3 text-start font-black text-slate-600 dark:text-zinc-400 w-24 border-e border-stone-200 dark:border-zinc-800/80">
                  {ui.timeCol}
                </th>
                {weekDays.map((day) => {
                  const isRecurringOff = activeConfig.offWeekdays.includes(day.weekday);
                  const isDateOff = activeConfig.offDates.includes(day.dateStr);
                  const isBarberOff = isRecurringOff || isDateOff || day.salonSlots.length === 0;
                  const isToday = day.dateStr === todayStr;

                  return (
                    <th
                      key={day.dateStr}
                      className={`p-2.5 border-e border-stone-200 dark:border-zinc-800/70 align-top ${
                        isToday ? 'bg-amber-50 dark:bg-amber-500/10' : ''
                      }`}
                    >
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-center gap-1">
                          <span className={`font-black text-xs ${isToday ? 'text-amber-700 dark:text-amber-300' : 'text-slate-900 dark:text-white'}`}>
                            {day.label[lang] || day.label.ar}
                          </span>
                          {isToday && (
                            <span className="px-1.5 py-0.5 rounded bg-amber-500 text-black text-[9px] font-black">
                              {ui.todayTag}
                            </span>
                          )}
                        </div>
                        <div className="font-mono text-[10px] text-slate-500 dark:text-zinc-400 tabular-nums">
                          {day.shortDate}
                        </div>

                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => handleToggleDateAvailability(day.dateStr, day.weekday)}
                          className={`w-full py-1 px-2 rounded-lg text-[10px] font-bold border transition-colors cursor-pointer ${
                            isBarberOff
                              ? 'bg-amber-100 dark:bg-amber-500/20 border-amber-400 dark:border-amber-500 text-amber-800 dark:text-amber-300 hover:bg-amber-200 dark:hover:bg-amber-500/30'
                              : 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-300 dark:border-emerald-500/40 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/50'
                          }`}
                        >
                          {isBarberOff ? ui.barberOffBtn : ui.barberOnBtn}
                        </button>
                      </div>
                    </th>
                  );
                })}
              </tr>
            </thead>

            <tbody>
              {visibleGridHours.map((slot) => {
                const slotMins = parseSlotMinutes(slot);
                return (
                  <tr key={slot} className="border-b border-stone-200 dark:border-zinc-800/60 last:border-b-0 hover:bg-stone-50 dark:hover:bg-zinc-900/40">
                    <td
                      dir="ltr"
                      className="p-2.5 font-mono font-black text-xs text-slate-700 dark:text-zinc-300 bg-stone-50 dark:bg-zinc-950/70 border-e border-stone-200 dark:border-zinc-800/80 tabular-nums"
                    >
                      {slot}
                    </td>

                    {weekDays.map((day) => {
                      const isPastTodaySlot = day.dateStr === todayStr && slotMins <= nowMinutes;
                      if (isPastTodaySlot) {
                        return (
                          <td
                            key={`${day.dateStr}-${slot}`}
                            className="p-1.5 border-e border-stone-200 dark:border-zinc-800/60 bg-stone-100/40 dark:bg-zinc-950/25"
                          >
                            <div className="py-2 rounded-lg text-[10px] text-slate-300 dark:text-zinc-700 select-none">
                              —
                            </div>
                          </td>
                        );
                      }

                      const inSalonHours = day.salonSlots.includes(slot);
                      const isDayOff =
                        activeConfig.offWeekdays.includes(day.weekday) ||
                        activeConfig.offDates.includes(day.dateStr);

                      if (isDayOff) {
                        return (
                          <td
                            key={`${day.dateStr}-${slot}`}
                            className="p-1.5 border-e border-stone-200 dark:border-zinc-800/60 bg-stone-100/70 dark:bg-zinc-950/40"
                          >
                            <div className="py-2 rounded-lg text-[10px] text-slate-400 dark:text-zinc-600 font-medium">
                              {ui.dayOffCell}
                            </div>
                          </td>
                        );
                      }

                      if (!inSalonHours) {
                        const barberDisp = activeBarber.name[lang] || activeBarber.name.ar || activeBarber.name.fr;
                        return (
                          <td
                            key={`${day.dateStr}-${slot}`}
                            className="p-1.5 border-e border-stone-200 dark:border-zinc-800/60 bg-stone-50/70 dark:bg-zinc-950/35"
                          >
                            <button
                              type="button"
                              disabled={saving}
                              onClick={() => handleOpenOutOfHoursCell(day.dateStr, slot)}
                              title={`${barberDisp} — ${day.dateStr} ${slot} (+)`}
                              className="w-full py-2 px-1.5 rounded-lg border border-dashed border-stone-300 dark:border-zinc-700 text-[10px] font-bold text-slate-500 dark:text-zinc-400 hover:bg-emerald-50 hover:border-emerald-400 hover:text-emerald-700 dark:hover:bg-emerald-950/40 dark:hover:border-emerald-500/50 dark:hover:text-emerald-300 transition-colors cursor-pointer"
                            >
                              + {ui.outOfHoursCell}
                            </button>
                          </td>
                        );
                      }

                      const bookedItem = barberBookingsMap.get(`${day.dateStr}@${slot}`);
                      const key = `${day.dateStr}@${slot}`;
                      const isSpecificBlock = activeConfig.dateSlotBlocks.includes(key);
                      const isDateBreak = (activeConfig.dateSlotBreaks || []).includes(key);
                      const isRangeBreak = isTimeSlotInBreakRanges(slot, activeConfig.breakRanges || []);
                      const isRecurringBreak = activeConfig.breakSlots.includes(slot) || isRangeBreak;

                      if (bookedItem) {
                        return (
                          <td
                            key={`${day.dateStr}-${slot}`}
                            className="p-1.5 border-e border-stone-200 dark:border-zinc-800/60"
                          >
                            <div
                              className="py-2 px-1.5 rounded-lg bg-blue-50 dark:bg-blue-950/70 border border-blue-300 dark:border-blue-500/50 text-blue-800 dark:text-blue-200 text-[10px] font-bold truncate"
                              title={`${bookedItem.ticketNumber} — ${bookedItem.clientName} (${bookedItem.clientPhone})`}
                            >
                              📅 {bookedItem.clientName.split(' ')[0]}
                            </div>
                          </td>
                        );
                      }

                      const barberDisp = activeBarber.name[lang] || activeBarber.name.ar || activeBarber.name.fr;
                      const isAnyBreak = isDateBreak || isRecurringBreak;

                      return (
                        <td
                          key={`${day.dateStr}-${slot}`}
                          className="p-1.5 border-e border-stone-200 dark:border-zinc-800/60"
                        >
                          <button
                            type="button"
                            disabled={saving}
                            onClick={() => handleToggleCalendarCell(day.dateStr, slot)}
                            className={`w-full py-2 px-1.5 rounded-lg border text-[10px] font-bold transition-all cursor-pointer ${
                              isSpecificBlock
                                ? 'bg-red-50 hover:bg-red-100 border-red-300 text-red-700 dark:bg-red-950/70 dark:hover:bg-red-900/70 dark:border-red-500/60 dark:text-red-200'
                                : isAnyBreak
                                ? 'bg-amber-50 hover:bg-amber-100 border-amber-300 text-amber-800 dark:bg-amber-950/50 dark:hover:bg-amber-900/60 dark:border-amber-500/60 dark:text-amber-200'
                                : 'bg-emerald-50 hover:bg-amber-50 border-emerald-300 hover:border-amber-400 text-emerald-700 hover:text-amber-800 dark:bg-emerald-950/35 dark:hover:bg-amber-500/20 dark:border-emerald-500/35 dark:hover:border-amber-500/60 dark:text-emerald-300 dark:hover:text-amber-200'
                            }`}
                            title={`${barberDisp} — ${day.dateStr} ${slot}`}
                          >
                            {isSpecificBlock
                              ? ui.blockedCell
                              : isRecurringBreak
                              ? ui.dailyBreakCell
                              : isDateBreak
                              ? ui.dateBreakCell
                              : ui.availCell}
                          </button>
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Bottom Rule Helpers */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="p-4 rounded-2xl bg-white dark:bg-[#141720] border border-stone-200 dark:border-zinc-800 shadow-xs space-y-3">
          <div className="font-bold text-amber-700 dark:text-amber-300">{ui.dailyBreaksTitle}</div>

          {/* Start -> End Daily Break Range Picker */}
          <div className="p-2.5 rounded-xl bg-stone-50 dark:bg-[#191D28] border border-stone-200 dark:border-zinc-800 space-y-2">
            <div className="text-[11px] font-bold text-slate-700 dark:text-zinc-300">
              فترة استراحة يومية (من الساعة ← إلى الساعة):
            </div>
            <div className="flex flex-wrap items-center gap-1.5" dir="ltr">
              <input
                type="time"
                value={breakStartInput}
                onChange={(e) => setBreakStartInput(e.target.value)}
                className="flex-1 min-w-[92px] bg-white dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700 rounded-lg px-2 py-1 text-xs font-mono text-slate-900 dark:text-white"
              />
              <span className="text-slate-500 dark:text-zinc-400 font-bold">→</span>
              <input
                type="time"
                value={breakEndInput}
                onChange={(e) => setBreakEndInput(e.target.value)}
                className="flex-1 min-w-[92px] bg-white dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700 rounded-lg px-2 py-1 text-xs font-mono text-slate-900 dark:text-white"
              />
              <button
                type="button"
                disabled={saving}
                onClick={handleAddBreakRange}
                className="px-2.5 py-1 rounded-lg bg-amber-500 hover:bg-amber-400 text-black font-black text-[11px] flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3 h-3" />
                <span>إضافة</span>
              </button>
            </div>
            {(activeConfig.breakRanges || []).length > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {(activeConfig.breakRanges || []).map((r) => (
                  <span
                    key={r.id}
                    dir="ltr"
                    className="px-2 py-1 rounded-lg bg-red-50 dark:bg-red-950/60 border border-red-300 dark:border-red-500/40 text-red-700 dark:text-red-200 font-mono text-[10px] flex items-center gap-1.5"
                  >
                    <span>⏸ {r.start} → {r.end}</span>
                    <button
                      type="button"
                      onClick={() => handleRemoveBreakRange(r.id)}
                      className="text-red-600 dark:text-red-400 hover:text-red-800 dark:hover:text-white cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>

          <div className="grid grid-cols-3 gap-1.5 max-h-48 overflow-y-auto">
            {ALL_SALON_CONFIGURABLE_HOURS.map((slot) => {
              const isBlocked = activeConfig.breakSlots.includes(slot);
              return (
                <button
                  key={slot}
                  type="button"
                  disabled={saving}
                  onClick={() => handleToggleBreakSlot(slot)}
                  className={`py-1.5 px-2 rounded-lg border font-mono font-bold text-[11px] transition-all cursor-pointer ${
                    isBlocked
                      ? 'bg-red-50 dark:bg-red-950/60 border-red-300 dark:border-red-500/60 text-red-700 dark:text-red-300'
                      : 'bg-stone-50 dark:bg-[#191D28] border-stone-200 dark:border-zinc-800 text-slate-700 dark:text-zinc-300 hover:border-amber-500/50'
                  }`}
                >
                  {isBlocked ? `⏸ ${slot}` : slot}
                </button>
              );
            })}
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-white dark:bg-[#141720] border border-stone-200 dark:border-zinc-800 shadow-xs space-y-2.5">
          <div className="font-bold text-amber-700 dark:text-amber-300">{ui.weeklyOffTitle}</div>
          <div className="grid grid-cols-2 gap-1.5">
            {[0, 1, 2, 3, 4, 5, 6].map((dayIdx) => {
              const isOff = activeConfig.offWeekdays.includes(dayIdx);
              return (
                <button
                  key={dayIdx}
                  type="button"
                  disabled={saving}
                  onClick={() => handleToggleWeekday(dayIdx)}
                  className={`py-1.5 px-2 rounded-lg border text-[11px] font-bold flex items-center justify-between transition-all cursor-pointer ${
                    isOff
                      ? 'bg-amber-100 dark:bg-amber-500/20 border-amber-400 dark:border-amber-500 text-amber-800 dark:text-amber-300'
                      : 'bg-stone-50 dark:bg-[#191D28] border-stone-200 dark:border-zinc-800 text-slate-700 dark:text-zinc-300 hover:border-stone-300 dark:hover:border-zinc-600'
                  }`}
                >
                  <span className="truncate">{WEEKDAY_LABELS[dayIdx]?.[lang] || WEEKDAY_LABELS[dayIdx]?.ar}</span>
                  <span>{isOff ? ui.offBadge : ui.workBadge}</span>
                </button>
              );
            })}
          </div>

          {/* Per-Barber Booking Horizon Override */}
          <div className="pt-3 border-t border-stone-200 dark:border-zinc-800 space-y-2">
            <div className="text-[11px] font-bold text-slate-800 dark:text-zinc-200">
              {pickLang(lang, {
                ar: 'حد أيام الحجز المسبق لهذا الحلاق:',
                fr: 'Limite de réservation (jours) :',
                amz: 'ⴰⵏⴰⵡ ⵏ ⵓⵙⵔⵓⵙ (ⵓⵙⵙⴰⵏ):',
                en: 'Barber Booking Horizon (Days):',
                es: 'Límite de reserva (días):',
              })}
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <input
                type="number"
                min={1}
                max={60}
                dir="ltr"
                value={barberHorizonInput}
                onChange={(e) => setBarberHorizonInput(e.target.value)}
                placeholder={String(salonSettings.bookingHorizonDays ?? DEFAULT_BOOKING_HORIZON_DAYS)}
                className="w-20 bg-stone-50 dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700 rounded-lg px-2 py-1.5 text-xs font-mono text-slate-900 dark:text-white"
              />
              <button
                type="button"
                disabled={saving || !barberHorizonInput}
                onClick={() => handleSaveBarberHorizon(Number(barberHorizonInput))}
                className="px-2.5 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-black font-bold text-[11px] cursor-pointer"
              >
                {pickLang(lang, { ar: 'حفظ', fr: 'Appliquer', amz: 'ⵃⴹⵓ', en: 'Save', es: 'Guardar' })}
              </button>
              {typeof activeConfig.bookingHorizonDays === 'number' && (
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => handleSaveBarberHorizon(undefined)}
                  className="px-2 py-1.5 rounded-lg bg-stone-100 dark:bg-zinc-800 text-slate-700 dark:text-zinc-300 text-[10px] font-bold cursor-pointer"
                >
                  {pickLang(lang, { ar: 'عام الصالون', fr: 'Global', amz: 'ⴰⵎⴰⵜⴰⵢ', en: 'Use Global', es: 'Global' })}
                </button>
              )}
            </div>
            <p className="text-[10px] text-slate-500 dark:text-zinc-400">
              {pickLang(lang, {
                ar: `المفعّل حالياً: ${effectiveHorizonDays} أيام قادمة (الافتراضي العام للصالون: ${salonSettings.bookingHorizonDays ?? DEFAULT_BOOKING_HORIZON_DAYS}).`,
                fr: `Actif : ${effectiveHorizonDays} jours (Global salon : ${salonSettings.bookingHorizonDays ?? DEFAULT_BOOKING_HORIZON_DAYS}).`,
                amz: `ⵉⵜⵜⵓⵙⵎⵔⵙ: ${effectiveHorizonDays} ⵓⵙⵙⴰⵏ.`,
                en: `Active limit: ${effectiveHorizonDays} days ahead (Salon global: ${salonSettings.bookingHorizonDays ?? DEFAULT_BOOKING_HORIZON_DAYS}).`,
                es: `Límite activo: ${effectiveHorizonDays} días (Global: ${salonSettings.bookingHorizonDays ?? DEFAULT_BOOKING_HORIZON_DAYS}).`,
              })}
            </p>
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-white dark:bg-[#141720] border border-stone-200 dark:border-zinc-800 shadow-xs space-y-3">
          <div className="font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <CalendarOff className="w-4 h-4 text-red-600 dark:text-red-400" />
            <span>{ui.customOffTitle}</span>
          </div>
          <div className="flex items-center gap-2">
            <input
              type="date"
              value={newOffDate}
              min={todayStr}
              onChange={(e) => setNewOffDate(e.target.value)}
              className="flex-1 bg-stone-50 dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700 rounded-xl px-2.5 py-2 text-xs text-slate-900 dark:text-white"
            />
            <button
              type="button"
              disabled={!newOffDate || saving}
              onClick={handleAddOffDate}
              className="px-3 py-2 rounded-xl bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white font-bold text-xs flex items-center gap-1 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{ui.closeDateBtn}</span>
            </button>
          </div>
          <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto">
            {activeConfig.offDates.length === 0 ? (
              <span className="text-[11px] text-slate-500 dark:text-zinc-500">{ui.noOffDates}</span>
            ) : (
              activeConfig.offDates.map((d) => (
                <span
                  key={d}
                  className="px-2 py-1 rounded-lg bg-red-50 dark:bg-red-950/60 border border-red-300 dark:border-red-500/40 text-red-700 dark:text-red-200 font-mono text-[10px] flex items-center gap-1"
                >
                  <span>{d}</span>
                  <button
                    type="button"
                    onClick={() => handleRemoveOffDate(d)}
                    className="text-red-600 dark:text-red-400 hover:text-red-800 dark:hover:text-white cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </span>
              ))
            )}
          </div>

          {/* Custom Working Hours Editor per Weekday or Date */}
          <div className="pt-3 border-t border-stone-200 dark:border-zinc-800 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="font-bold text-blue-700 dark:text-blue-300 text-[11px]">
                {pickLang(lang, {
                  ar: 'تخصيص ساعات العمل (أسبوعي أو لتاريخ):',
                  fr: 'Horaires personnalisés (jour/date) :',
                  amz: 'ⵜⵉⵙⵔⴰⴳⵉⵏ ⵏ ⵜⵡⵓⵔⵉ :',
                  en: 'Custom Working Hours:',
                  es: 'Horario personalizado:',
                })}
              </span>
              <button
                type="button"
                disabled={saving}
                onClick={handleResetCustomHours}
                className="text-[10px] font-bold text-slate-500 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-white underline cursor-pointer"
              >
                {pickLang(lang, { ar: 'افتراضي', fr: 'Défaut', amz: 'ⴰⵎⵣⵡⴰⵔⵓ', en: 'Reset', es: 'Defecto' })}
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setCustomHoursScope('weekday')}
                className={`px-2 py-1 rounded-lg text-[10px] font-bold border cursor-pointer ${
                  customHoursScope === 'weekday'
                    ? 'bg-blue-600 text-white border-blue-600'
                    : 'bg-stone-50 dark:bg-zinc-900 border-stone-200 dark:border-zinc-700 text-slate-600 dark:text-zinc-300'
                }`}
              >
                {pickLang(lang, { ar: 'حسب اليوم', fr: 'Par jour', amz: 'ⵙ ⵡⴰⵙⵙ', en: 'By Weekday', es: 'Por día' })}
              </button>
              <button
                type="button"
                onClick={() => setCustomHoursScope('date')}
                className={`px-2 py-1 rounded-lg text-[10px] font-bold border cursor-pointer ${
                  customHoursScope === 'date'
                    ? 'bg-blue-600 text-white border-blue-600'
                    : 'bg-stone-50 dark:bg-zinc-900 border-stone-200 dark:border-zinc-700 text-slate-600 dark:text-zinc-300'
                }`}
              >
                {pickLang(lang, { ar: 'تاريخ محدد', fr: 'Date précise', amz: 'ⴰⵙⴰⴽⵓⴷ', en: 'Specific Date', es: 'Fecha exacta' })}
              </button>

              {customHoursScope === 'weekday' ? (
                <select
                  value={customWeekdayTarget}
                  onChange={(e) => setCustomWeekdayTarget(Number(e.target.value))}
                  className="flex-1 bg-stone-50 dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700 rounded-lg px-2 py-1 text-[11px] font-bold text-slate-900 dark:text-white"
                >
                  {[0, 1, 2, 3, 4, 5, 6].map((d) => (
                    <option key={d} value={d}>
                      {WEEKDAY_LABELS[d]?.[lang] || WEEKDAY_LABELS[d]?.ar}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  type="date"
                  min={todayStr}
                  value={customDateTarget}
                  onChange={(e) => setCustomDateTarget(e.target.value)}
                  className="flex-1 bg-stone-50 dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700 rounded-lg px-2 py-1 text-[11px] font-mono text-slate-900 dark:text-white"
                />
              )}
            </div>

            <div className="grid grid-cols-4 gap-1 max-h-36 overflow-y-auto pt-1">
              {ALL_SALON_CONFIGURABLE_HOURS.map((slot) => {
                const enabled = activeCustomSlots.includes(slot);
                return (
                  <button
                    key={slot}
                    type="button"
                    disabled={saving}
                    onClick={() => handleToggleCustomHour(slot)}
                    className={`py-1 px-1 rounded border font-mono text-[10px] font-bold transition-all cursor-pointer ${
                      enabled
                        ? 'bg-blue-50 dark:bg-blue-950/60 border-blue-400 dark:border-blue-500/60 text-blue-800 dark:text-blue-200'
                        : 'bg-stone-50 dark:bg-zinc-950 border-stone-200 dark:border-zinc-800 text-slate-400 dark:text-zinc-500'
                    }`}
                  >
                    {slot}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

/* ============================================================================
 * 3. CLIENT CRM, LOYALTY, VIP & BLACKLIST PANEL
 * ========================================================================== */
export const CrmLoyaltyBlacklistPanel: React.FC<{
  bookings: AppointmentBooking[];
  crmMap: Record<string, CrmClientProfile>;
  onOpenClientTracking?: (query: string) => void;
}> = ({ bookings, crmMap, onOpenClientTracking }) => {
  const { lang } = useLanguage();
  const caisseEntries = useCaisseEntries();
  const manualCredits = useManualClientCredits();
  const roster = useBarberRoster();

  const [search, setSearch] = useState('');
  const [filterMode, setFilterMode] = useState<'all' | 'vip' | 'loyalty' | 'banned'>('all');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [qrTargetClient, setQrTargetClient] = useState<ClientQrTarget | null>(null);
  const [selectedClientIds, setSelectedClientIds] = useState<string[]>([]);

  // Selective Delete + Credit Protection Modal State
  const [deleteModalClient, setDeleteModalClient] = useState<AggregatedCrmClient | null>(null);
  const [deleteBookingIds, setDeleteBookingIds] = useState<string[]>([]);
  const [deleteCrmProfileFlag, setDeleteCrmProfileFlag] = useState<boolean>(false);
  const [creditOverrideAck, setCreditOverrideAck] = useState<boolean>(false);
  const [deleteBusy, setDeleteBusy] = useState<boolean>(false);
  const [detailsClientId, setDetailsClientId] = useState<string | null>(null);
  const [customPointsDelta, setCustomPointsDelta] = useState<string>('5');
  const [pointsAdjustNote, setPointsAdjustNote] = useState<string>('');
  const [isDiscountEditorOpen, setIsDiscountEditorOpen] = useState<boolean>(false);
  const [customDiscountInput, setCustomDiscountInput] = useState<string>('5');

  // CRM QR Scanner Modal State
  const [isCrmQrOpen, setIsCrmQrOpen] = useState(false);
  const [crmCameraFacing, setCrmCameraFacing] = useState<'environment' | 'user'>('environment');
  const [crmQrError, setCrmQrError] = useState<string | null>(null);
  const [crmQrManualInput, setCrmQrManualInput] = useState('');
  const [scannedTicketMatch, setScannedTicketMatch] = useState<AppointmentBooking | null>(null);

  const openSelectiveDeleteModal = (client: AggregatedCrmClient) => {
    setDeleteModalClient(client);
    setDeleteBookingIds([]);
    setDeleteCrmProfileFlag(false);
    setCreditOverrideAck(false);
  };

  const handleConfirmSelectiveDelete = async () => {
    if (!deleteModalClient) return;
    if (deleteBookingIds.length === 0 && !deleteCrmProfileFlag) return;
    const creditSummary = computeOutstandingCreditsForPhone(
      deleteModalClient.phoneDisplay || deleteModalClient.normalizedPhone,
      caisseEntries,
      manualCredits,
      roster
    );
    if (creditSummary.hasCredit && !creditOverrideAck) return;

    setDeleteBusy(true);
    try {
      const targetDocIds = deleteCrmProfileFlag
        ? deleteModalClient.allDocIds.length > 0
          ? deleteModalClient.allDocIds
          : [deleteModalClient.id]
        : [];
      const result = await deleteSelectedClientRecords({
        bookingIds: deleteBookingIds,
        crmDocIds: targetDocIds,
      });
      sendDualAlert(
        pickLang(lang, {
          ar: 'تم تنفيذ الحذف الانتقائي بنجاح ✓',
          fr: 'Suppression sélective effectuée ✓',
          amz: 'ⵉⵜⵜⵓⴽⴽⵙ ⵓⴼⵔⴰⵏ ✓',
          en: 'Selective deletion completed ✓',
          es: 'Eliminación selectiva completada ✓',
        }),
        {
          body: pickLang(lang, {
            ar: `تم حذف ${result.deletedBookings} حجز${result.deletedProfiles > 0 ? ' + ملف CRM' : ''} (الكريدي المفتوح محفوظ بأمان).`,
            fr: `${result.deletedBookings} RDV supprimé(s)${result.deletedProfiles > 0 ? ' + fiche CRM' : ''} (crédits conservés).`,
            amz: `${result.deletedBookings} ⵉⵙⵉⵀⴰⵔⵏ ⵜⵜⵓⴽⴽⵙⵏ.`,
            en: `Removed ${result.deletedBookings} booking(s)${result.deletedProfiles > 0 ? ' + CRM card' : ''} (open credits preserved).`,
            es: `${result.deletedBookings} cita(s) eliminada(s)${result.deletedProfiles > 0 ? ' + ficha CRM' : ''}.`,
          }),
          type: 'success',
          skipSound: true,
        }
      );
      setDeleteModalClient(null);
    } finally {
      setDeleteBusy(false);
    }
  };

  const allClients = buildCrmClientSummaries(bookings, crmMap);

  const clients = allClients.filter((c) => {
    if (filterMode === 'vip' && !c.isVip) return false;
    if (filterMode === 'loyalty' && c.verifiedVisits < 5 && c.eligibleFreeWashes === 0) return false;
    if (filterMode === 'banned' && !c.isBanned) return false;

    if (!search.trim()) return true;
    return matchesClientSearch(search, {
      names: [c.clientName, ...c.nameAliases],
      phones: [c.phoneDisplay, c.normalizedPhone],
      extraTexts: [c.banReason],
    });
  });

  const handleCrmQrDecoded = (rawText: string) => {
    const trimmed = rawText.trim();
    if (!trimmed) return;
    setCrmQrError(null);

    const parsed = parseScannedQrResult(trimmed);
    const matchedBooking =
      getBookingByTicket(parsed.query, bookings) ||
      getBookingByTicket(trimmed, bookings) ||
      (parsed.checkInToken
        ? bookings.find(
            (b) =>
              b.checkInToken &&
              b.checkInToken.toLowerCase() === parsed.checkInToken?.toLowerCase()
          )
        : undefined);

    const rawCandidates = [
      parsed.query,
      parsed.clientId || '',
      matchedBooking?.clientPhone || '',
      trimmed,
    ].filter(Boolean);

    const digitCandidates = Array.from(
      new Set(
        rawCandidates
          .flatMap((val) => [
            normalizeMoroccanPhoneDigits(val),
            normalizePhoneForQrId(val),
            val.replace(/\D/g, ''),
          ])
          .filter((d) => d.length >= 6)
      )
    );

    const docIdCandidates = new Set(
      rawCandidates.flatMap((val) => [val, getCrmDocId(val)]).filter(Boolean)
    );

    const matchedClient = allClients.find((c) => {
      if (docIdCandidates.has(c.id)) return true;
      if (c.allDocIds.some((docId) => docIdCandidates.has(docId))) return true;
      const clientDigits = [
        c.normalizedPhone,
        normalizeMoroccanPhoneDigits(c.phoneDisplay),
        normalizePhoneForQrId(c.phoneDisplay),
      ].filter((d) => d.length >= 6);
      if (digitCandidates.some((d) => clientDigits.includes(d))) return true;
      if (matchedBooking && c.bookings.some((b) => b.id === matchedBooking.id)) return true;
      return false;
    });

    if (matchedClient) {
      setIsCrmQrOpen(false);
      setCrmQrManualInput('');
      setCrmQrError(null);
      setScannedTicketMatch(matchedBooking || null);
      setDetailsClientId(matchedClient.id);
      sendDualAlert(
        pickLang(lang, {
          ar: `تم فتح ملف الزبون: ${matchedClient.clientName} ✓`,
          fr: `Profil client ouvert : ${matchedClient.clientName} ✓`,
          amz: `ⵉⵕⵥⵎ ⵓⴼⵉⵍⴰⵡ ⵏ ${matchedClient.clientName} ✓`,
          en: `Opened client profile: ${matchedClient.clientName} ✓`,
          es: `Perfil abierto: ${matchedClient.clientName} ✓`,
        }),
        {
          body: matchedBooking
            ? `${matchedBooking.ticketNumber} · ${matchedClient.phoneDisplay}`
            : matchedClient.phoneDisplay,
          type: 'success',
          skipSound: true,
        }
      );
      return;
    }

    const notFoundMsg = pickLang(lang, {
      ar: 'لم يتم العثور على زبون مطابق لهذا الرمز أو الرقم في سجل CRM.',
      fr: 'Aucun client trouvé dans le CRM pour ce QR code ou numéro.',
      amz: 'ⵓⵔ ⵉⵜⵜⵓⴼⴰ ⵓⵎⵙⴰⵖ ⵉⵎⵙⴰⵙⴰⵏ ⴷ QR ⴰⴷ.',
      en: 'No matching client found in CRM for this QR code or lookup.',
      es: 'No se encontró ningún cliente en el CRM para este código QR.',
    });
    setCrmQrError(notFoundMsg);
    sendDualAlert(notFoundMsg, { type: 'warning', skipSound: true });
  };

  const handleCrmQrImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setCrmQrError(null);
    try {
      const decodedText = await scanQrImageFile(file, 'crm-qr-file-temp');
      handleCrmQrDecoded(decodedText);
    } catch {
      setCrmQrError(
        pickLang(lang, {
          ar: 'تعذر قراءة رمز QR من هذه الصورة. جرب صورة أوضح أو أدخل الرقم يدوياً.',
          fr: 'Impossible de lire le QR depuis cette image. Essayez la saisie manuelle.',
          amz: 'ⵓⵔ ⵉⵣⵎⵉⵔ ⴰⴷ ⵉⵖⵔ QR ⵙⴳ ⵜⵡⵍⴰⴼⵜ ⴰⴷ.',
          en: 'Could not read a QR code from this image. Try a clearer image or manual lookup.',
          es: 'No se pudo leer el QR de la imagen. Prueba la búsqueda manual.',
        })
      );
    } finally {
      if (e.target) e.target.value = '';
    }
  };

  const handleCrmManualLookupSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!crmQrManualInput.trim()) return;
    handleCrmQrDecoded(crmQrManualInput);
  };

  useEffect(() => {
    if (!isCrmQrOpen) return;

    let html5Qr: Html5Qrcode | null = null;
    let isStopped = false;
    setCrmQrError(null);

    const timer = setTimeout(async () => {
      try {
        const container = document.getElementById('crm-qr-reader-container');
        if (!container || isStopped) return;

        html5Qr = new Html5Qrcode('crm-qr-reader-container');
        await html5Qr.start(
          { facingMode: crmCameraFacing },
          { fps: 10, qrbox: { width: 230, height: 230 }, aspectRatio: 1.0 },
          (decodedText) => {
            if (isStopped) return;
            isStopped = true;
            if (html5Qr && html5Qr.isScanning) {
              html5Qr.stop().then(() => html5Qr?.clear()).catch(() => {});
            }
            handleCrmQrDecoded(decodedText);
          },
          () => {
            // frame scan noise
          }
        );

        if (isStopped && html5Qr && html5Qr.isScanning) {
          html5Qr.stop().then(() => html5Qr?.clear()).catch(() => {});
        }
      } catch (err: unknown) {
        if (isStopped) return;
        const msg = err instanceof Error ? err.message : '';
        setCrmQrError(
          msg ||
            pickLang(lang, {
              ar: 'تعذر تشغيل الكاميرا — يمكنك رفع صورة QR أو إدخال الرقم/التذكرة يدوياً أدناه.',
              fr: 'Caméra indisponible — importez une image QR ou saisissez le numéro ci-dessous.',
              amz: 'ⵜⴰⴽⴰⵎⵉⵕⴰ ⵓⵔ ⵜⵕⵥⵉⵎ — ⵙⵙⴽⵛⵎ QR ⵙ ⵓⴼⵓⵙ ⵏⵖ ⵜⴰⵡⵍⴰⴼⵜ.',
              en: 'Camera unavailable — upload a QR image or enter phone/ticket manually below.',
              es: 'Cámara no disponible — sube una imagen QR o busca manualmente abajo.',
            })
        );
      }
    }, 220);

    return () => {
      isStopped = true;
      clearTimeout(timer);
      if (html5Qr && html5Qr.isScanning) {
        html5Qr.stop().then(() => html5Qr?.clear()).catch(() => {});
      }
    };
  }, [isCrmQrOpen, crmCameraFacing]);

  const handleToggleVip = async (c: typeof clients[number]) => {
    setBusyId(c.id);
    try {
      await toggleClientVip(c.phoneDisplay, c.clientName, crmMap);
      sendDualAlert(
        c.isVip
          ? pickLang(lang, {
              ar: 'تمت إزالة وسم VIP',
              fr: 'Badge VIP retiré',
              amz: 'ⵉⵜⵜⵓⴽⴽⵙ VIP',
              en: 'VIP Badge Removed',
              es: 'Insignia VIP eliminada',
            })
          : pickLang(lang, {
              ar: 'تمت ترقية الزبون إلى VIP 👑',
              fr: 'Client promu VIP 👑',
              amz: 'ⵉⵜⵜⵓⵙⵎⵓⵇⵇⵍ ⵖⵔ VIP 👑',
              en: 'Client Upgraded to VIP 👑',
              es: 'Cliente ascendido a VIP 👑',
            }),
        {
          body: `${c.clientName} (${c.phoneDisplay})`,
          type: 'success',
          skipSound: true,
        }
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleRedeemFreeWash = async (c: typeof clients[number]) => {
    setBusyId(c.id);
    try {
      await redeemClientFreeWash(c.phoneDisplay, c.clientName, crmMap);
      sendDualAlert(
        pickLang(lang, {
          ar: 'تم تسجيل مكافأة الغسل المجاني 🎁',
          fr: 'Shampoing gratuit enregistré 🎁',
          amz: 'ⵉⵜⵜⵓⵣⵎⵎⴻⵎ ⵓⵙⵉⵔⴷ ⴼⴰⴱⵓⵔ 🎁',
          en: 'Free Wash Reward Recorded 🎁',
          es: 'Lavado gratis registrado 🎁',
        }),
        {
          body: `${c.clientName}`,
          type: 'success',
          skipSound: true,
        }
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleOpenCustomDiscountEditor = (c: typeof clients[number]) => {
    setCustomDiscountInput(String(c.customDiscountMAD > 0 ? c.customDiscountMAD : 5));
    setIsDiscountEditorOpen(true);
    setDetailsClientId(c.id);
  };

  const handleSaveCustomDiscount = async (c: typeof clients[number], amountOverride?: number) => {
    const amount = amountOverride !== undefined ? amountOverride : Number(customDiscountInput);
    if (!Number.isFinite(amount) || amount < 0) return;

    setBusyId(c.id);
    try {
      await grantClientCustomDiscount(
        c.phoneDisplay,
        c.clientName,
        amount,
        amount > 0 ? `🎁 -${Math.round(amount)} MAD` : '',
        crmMap
      );
      setIsDiscountEditorOpen(false);
      sendDualAlert(
        pickLang(lang, {
          ar: 'تم تحديث تخفيض الولاء ✅',
          fr: 'Réduction fidélité mise à jour ✅',
          amz: 'ⵉⵜⵜⵓⵙⵎⴰⵢⵏⵓ ⵓⵙⵉⴷⵔ ✅',
          en: 'Loyalty Discount Updated ✅',
          es: 'Descuento actualizado ✅',
        }),
        {
          body:
            amount > 0
              ? `-${Math.round(amount)} MAD (${c.clientName})`
              : pickLang(lang, {
                  ar: 'تم إلغاء التخفيض الخاص.',
                  fr: 'Réduction annulée.',
                  amz: 'ⵉⵜⵜⵓⴽⴽⵙ ⵓⵙⵉⴷⵔ.',
                  en: 'Custom discount cleared.',
                  es: 'Descuento eliminado.',
                }),
          type: 'success',
          skipSound: true,
        }
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleAdjustLoyaltyPoints = async (
    c: typeof clients[number],
    delta: number,
    note?: string
  ) => {
    if (!Number.isFinite(delta) || delta === 0) return;
    setBusyId(c.id);
    try {
      const updated = await adjustClientLoyaltyPoints({
        phone: c.phoneDisplay || c.normalizedPhone,
        clientName: c.clientName,
        pointsDelta: delta,
        verifiedVisits: c.verifiedVisits,
        note: note?.trim() || undefined,
        crmMap,
      });
      setPointsAdjustNote('');
      sendDualAlert(
        pickLang(lang, {
          ar: `تم تعديل نقاط الولاء (${delta > 0 ? `+${delta}` : delta}) ✓`,
          fr: `Points fidélité mis à jour (${delta > 0 ? `+${delta}` : delta}) ✓`,
          amz: `ⵜⵉⵏⵇⵇⵉⴹⵉⵏ ⵜⵜⵓⵙⵏⴼⵍⵏ (${delta > 0 ? `+${delta}` : delta}) ✓`,
          en: `Loyalty points updated (${delta > 0 ? `+${delta}` : delta}) ✓`,
          es: `Puntos actualizados (${delta > 0 ? `+${delta}` : delta}) ✓`,
        }),
        {
          body: `${c.clientName} · ${updated.loyaltyPoints ?? 0} pts`,
          type: 'success',
          skipSound: true,
        }
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleBanToggle = async (c: typeof clients[number]) => {
    setBusyId(c.id);
    try {
      const nextBanned = !c.isBanned;
      await setClientBanStatus(
        c.phoneDisplay,
        c.clientName,
        nextBanned,
        nextBanned
          ? pickLang(lang, {
              ar: 'حظر يدوي من لوحة التحكم',
              fr: 'Blocage manuel par l’administration',
              amz: 'ⴰⵙⵇⵏ ⵙⴳ ⵜⴼⵍⵡⵉⵜ ⵏ ⵓⵙⵡⵓⴷⴷⵓ',
              en: 'Manual blacklist from Admin Dashboard',
              es: 'Bloqueo manual desde el panel',
            })
          : pickLang(lang, {
              ar: 'تم رفع الحظر يدوياً من طرف الإدارة',
              fr: 'Débloqué manuellement par l’administration',
              amz: 'ⵉⵜⵜⵓⴽⴽⵙ ⵓⵙⵇⵏ ⵙⴳ ⵜⵎⵙⵙⵓⴳⵓⵔⵜ',
              en: 'Manually unbanned by Admin',
              es: 'Desbloqueado manualmente por Admin',
            }),
        crmMap
      );
      sendDualAlert(
        nextBanned
          ? pickLang(lang, {
              ar: 'تم إدراج الرقم في القائمة السوداء 🚫',
              fr: 'Numéro ajouté à la liste noire 🚫',
              amz: 'ⵉⵜⵜⵓⵔⵏⴰ ⵓⵟⵟⵓⵏ ⵖⵔ ⵜⵍⴳⴰⵎⵜ ⵜⴰⴱⵔⴽⴰⵏⵜ 🚫',
              en: 'Number Blacklisted 🚫',
              es: 'Número bloqueado 🚫',
            })
          : pickLang(lang, {
              ar: 'تم رفع الحظر بنجاح ✅',
              fr: 'Client débloqué avec succès ✅',
              amz: 'ⵉⵜⵜⵓⴽⴽⵙ ⵓⵙⵇⵏ ✅',
              en: 'Client Unbanned ✅',
              es: 'Cliente desbloqueado ✅',
            }),
        {
          body: `${c.clientName} (${c.phoneDisplay})`,
          type: nextBanned ? 'warning' : 'success',
          skipSound: true,
        }
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleExportCsv = () => {
    if (clients.length === 0) {
      sendDualAlert(
        pickLang(lang, {
          ar: 'لا توجد بيانات للتصدير',
          fr: 'Aucune donnée à exporter',
          amz: 'ⵓⵔ ⵍⵍⵉⵏ ⵉⵙⴼⴽⴰ',
          en: 'No Data to Export',
          es: 'Sin datos para exportar',
        }),
        {
          body: pickLang(lang, {
            ar: 'يرجى التأكد من وجود سجلات زبناء مطابقة قبل تصدير ملف CSV.',
            fr: 'Vérifiez qu’il existe des fiches clients correspondant au filtre.',
            amz: 'ⵙⵙⴼⵇⴷ ⵉⴼⵉⵍⴰⵡⵏ ⵏ ⵉⵎⵙⴰⵖⵏ.',
            en: 'Ensure matching client records exist before exporting CSV.',
            es: 'Asegúrate de tener clientes antes de exportar.',
          }),
          type: 'warning',
          skipSound: true,
        }
      );
      return;
    }

    const result = downloadCrmAccountingCsv(clients);
    sendDualAlert(
      pickLang(lang, {
        ar: 'تم تصدير سجل CRM والمحاسبة بنجاح ✓',
        fr: 'Export CSV CRM & Comptabilité réussi ✓',
        amz: 'ⵉⵜⵜⵓⵙⵉⴼⴹ CSV ⵏ CRM ✓',
        en: 'CRM & Accounting CSV Exported ✓',
        es: 'CSV de CRM y contabilidad exportado ✓',
      }),
      {
        body: `${result.clientCount} · ${result.rowCount} (${result.completedRevenueMAD} MAD)`,
        type: 'success',
        skipSound: true,
      }
    );
  };

  const selectedFilteredClients = clients.filter((c) => selectedClientIds.includes(c.id));
  const allFilteredSelected =
    clients.length > 0 && selectedFilteredClients.length === clients.length;

  const toggleSelectClient = (clientId: string) => {
    setSelectedClientIds((prev) =>
      prev.includes(clientId) ? prev.filter((id) => id !== clientId) : [...prev, clientId]
    );
  };

  const handleToggleSelectAll = () => {
    if (allFilteredSelected) {
      const visibleSet = new Set(clients.map((c) => c.id));
      setSelectedClientIds((prev) => prev.filter((id) => !visibleSet.has(id)));
    } else {
      const merged = new Set([...selectedClientIds, ...clients.map((c) => c.id)]);
      setSelectedClientIds(Array.from(merged));
    }
  };

  const handleExportVcfList = (
    targetList: typeof clients,
    exportScope: 'single' | 'selected' | 'filtered' = 'filtered'
  ) => {
    const customFilename =
      exportScope === 'filtered'
        ? `Salon_Boumlik_Filtered_${filterMode}_${targetList.length}.vcf`
        : exportScope === 'selected'
        ? `Salon_Boumlik_Selected_${targetList.length}.vcf`
        : undefined;

    const exportedCount = downloadClientsVcf(
      targetList.map((c) => ({
        id: c.id,
        clientName: c.clientName,
        phoneDisplay: c.phoneDisplay,
        normalizedPhone: c.normalizedPhone,
        verifiedVisits: c.verifiedVisits,
        isVip: c.isVip,
        isBanned: c.isBanned,
        lifetimeSpendMAD: c.lifetimeSpendMAD,
      })),
      customFilename
    );

    if (exportedCount === 0) {
      sendDualAlert(
        pickLang(lang, {
          ar: 'لا توجد أرقام هواتف صالحة للتصدير',
          fr: 'Aucun numéro valide à exporter',
          amz: 'ⵓⵔ ⵍⵍⵉⵏ ⵉⵟⵟⵓⵏⵏ',
          en: 'No valid phone numbers to export',
          es: 'Sin teléfonos válidos',
        }),
        { type: 'warning', skipSound: true }
      );
      return;
    }

    sendDualAlert(
      pickLang(lang, {
        ar: `تم تنزيل ملف جهات الاتصال (${exportedCount}) للهاتف ✓`,
        fr: `Fichier contacts .vcf (${exportedCount}) téléchargé ✓`,
        amz: `ⵉⵜⵜⵓⵣⴷⵎ ⵓⴼⴰⵢⵍⵓ .vcf (${exportedCount}) ✓`,
        en: `Contacts file (.vcf) downloaded (${exportedCount}) ✓`,
        es: `Archivo .vcf descargado (${exportedCount}) ✓`,
      }),
      { type: 'success', skipSound: true }
    );
  };

  const ui = {
    title: pickLang(lang, {
      ar: 'سجل الزبناء، برنامج الولاء والقائمة السوداء (CRM)',
      fr: 'Clients CRM, Fidélité, VIP & Liste Noire',
      amz: 'ⵉⵎⵙⴰⵖⵏ CRM, ⵜⴰⵖⵓⵏⵉ ⴷ ⵜⵍⴳⴰⵎⵜ ⵜⴰⴱⵔⴽⴰⵏⵜ',
      en: 'Client CRM, Loyalty, VIP & Blacklist',
      es: 'Clientes CRM, Fidelidad, VIP y Lista Negra',
    }),
    subtitle: pickLang(lang, {
      ar: 'تتبع تلقائي لعدد الزيارات عبر رقم الهاتف، مكافأة الغسل المجاني في الزيارة 5، وحظر تلقائي بعد تغيّبين (2 No-Shows) مع إمكانية رفع الحظر يدوياً.',
      fr: 'Suivi automatique par téléphone, récompense au 5e passage et blocage automatique après 2 absences (No-Shows) avec levée manuelle.',
      amz: 'ⴰⴹⴼⴰⵕ ⵏ ⵜⵔⵣⵉⵡⵉⵏ ⵙ ⵓⵟⵟⵓⵏ ⵏ ⵜⵉⵍⵉⴼⵓⵏ ⴷ ⵓⵙⵉⵔⴷ ⴼⴰⴱⵓⵔ ⴳ ⵜⵉⵙ 5.',
      en: 'Automatic visit tracking by phone, free wash milestone at visit 5, and auto-blacklist after 2 no-shows with manual override.',
      es: 'Seguimiento automático por teléfono, lavado gratis en la visita 5 y bloqueo tras 2 ausencias.',
    }),
    exportCsv: pickLang(lang, {
      ar: 'تصدير CSV',
      fr: 'Exporter CSV',
      amz: 'ⵙⵉⴼⴹ CSV',
      en: 'Export CSV',
      es: 'Exportar CSV',
    }),
    scanQrBtn: pickLang(lang, {
      ar: 'سكانير QR',
      fr: 'Scanner QR',
      amz: 'ⵙⴽⴰⵏⵉⵔ QR',
      en: 'QR Scanner',
      es: 'Escáner QR',
    }),
    selectAll: pickLang(lang, {
      ar: 'تحديد الكل',
      fr: 'Tout sélectionner',
      amz: 'ⴼⵔⵏ ⴰⴽⴽⵯ',
      en: 'Select All',
      es: 'Seleccionar todo',
    }),
    deselectAll: pickLang(lang, {
      ar: 'إلغاء التحديد',
      fr: 'Tout désélectionner',
      amz: 'ⵙⵔⵓⵙ ⴰⴼⵔⴰⵏ',
      en: 'Clear Selection',
      es: 'Deseleccionar',
    }),
    exportVcfSelected: (n: number) =>
      pickLang(lang, {
        ar: `حفظ المحدد (.vcf) (${n})`,
        fr: `Sauver sélection (.vcf) (${n})`,
        amz: `ⵃⴹⵓ (.vcf) (${n})`,
        en: `Save Selected (.vcf) (${n})`,
        es: `Guardar selección (.vcf) (${n})`,
      }),
    exportVcfFiltered: (n: number) =>
      pickLang(lang, {
        ar: `تصدير الزبناء المفلترين (.vcf) (${n})`,
        fr: `Exporter filtrés (.vcf) (${n})`,
        amz: `ⵙⵉⴼⴹ ⵉⵜⵜⵓⴼⵔⵏⵏ (.vcf) (${n})`,
        en: `Export Filtered Contacts (.vcf) (${n})`,
        es: `Exportar filtrados (.vcf) (${n})`,
      }),
    saveSingleVcf: pickLang(lang, {
      ar: 'حفظ الرقم (.vcf)',
      fr: 'Sauver (.vcf)',
      amz: 'ⵃⴹⵓ (.vcf)',
      en: 'Save (.vcf)',
      es: 'Guardar (.vcf)',
    }),
    searchPlaceholder: pickLang(lang, {
      ar: 'بحث باسم الزبون أو رقم الهاتف...',
      fr: 'Rechercher par nom ou téléphone...',
      amz: 'ⵔⵣⵓ ⵙ ⵢⵉⵙⵎ ⵏⵖ ⵓⵟⵟⵓⵏ...',
      en: 'Search by client name or phone...',
      es: 'Buscar por nombre o teléfono...',
    }),
    filterAll: pickLang(lang, { ar: 'الكل', fr: 'Tous', amz: 'ⴰⴽⴽⵯ', en: 'All', es: 'Todos' }),
    filterVip: 'VIP 👑',
    filterLoyalty: pickLang(lang, { ar: 'مكافآت الولاء 🎁', fr: 'Fidélité 🎁', amz: 'ⵜⴰⵖⵓⵏⵉ 🎁', en: 'Loyalty 🎁', es: 'Fidelidad 🎁' }),
    filterBanned: pickLang(lang, { ar: 'القائمة السوداء 🚫', fr: 'Liste noire 🚫', amz: 'ⵜⴰⵍⴳⴰⵎⵜ ⵜⴰⴱⵔⴽⴰⵏⵜ 🚫', en: 'Blacklist 🚫', es: 'Bloqueados 🚫' }),
    empty: pickLang(lang, {
      ar: 'لا توجد ملفات زبناء مطابقة للبحث.',
      fr: 'Aucun profil client correspondant.',
      amz: 'ⵓⵔ ⵍⵍⵉⵏ ⵉⵎⵙⴰⵖⵏ.',
      en: 'No matching client profiles found.',
      es: 'No se encontraron clientes.',
    }),
    bannedBadge: pickLang(lang, { ar: '🚫 محظور', fr: '🚫 Bloqué', amz: '🚫 ⵉⵇⵇⵏ', en: '🚫 Blacklisted', es: '🚫 Bloqueado' }),
    freeWashBadge: pickLang(lang, { ar: '🎁 مستحق لغسل مجاني', fr: '🎁 Shampoing offert dû', amz: '🎁 ⴰⵙⵉⵔⴷ ⴼⴰⴱⵓⵔ', en: '🎁 Free Wash Earned', es: '🎁 Lavado gratis' }),
    qrBtn: pickLang(lang, { ar: 'QR الملف', fr: 'QR Profil', amz: 'QR ⵏ ⵓⵎⵙⴰⵖ', en: 'Profile QR', es: 'QR Perfil' }),
    visitsCol: pickLang(lang, { ar: 'الزيارات المؤكدة', fr: 'Visites validées', amz: 'ⵜⵉⵔⵣⵉⵡⵉⵏ', en: 'Verified Visits', es: 'Visitas' }),
    spendCol: pickLang(lang, { ar: 'إجمالي الإنفاق', fr: 'Total dépensé', amz: 'ⵜⴰⵎⵙⴰⵖⵜ', en: 'Lifetime Spend', es: 'Gasto total' }),
    noShowCol: pickLang(lang, { ar: 'التغيب (No-Show)', fr: 'Absences (No-Show)', amz: 'ⴰⵏⴼⴰⵍ (No-Show)', en: 'No-Shows', es: 'Ausencias' }),
    activeDiscount: (amt: number) =>
      pickLang(lang, {
        ar: `🎁 تخفيض ولاء مفعل تلقائياً بالحجز القادم: -${amt} MAD`,
        fr: `🎁 Réduction auto sur le prochain RDV : -${amt} MAD`,
        amz: `🎁 ⴰⵙⵉⴷⵔ ⵉⵜⵜⵓⵙⵎⵔⴰⵙⵏ ⴳ ⵓⵙⵉⵀⵍ ⴷ ⵉⴷⴷⴰⵏ: -${amt} MAD`,
        en: `🎁 Auto loyalty discount on next booking: -${amt} MAD`,
        es: `🎁 Descuento automático en la próxima cita: -${amt} MAD`,
      }),
    removeVip: pickLang(lang, { ar: 'إزالة VIP', fr: 'Retirer VIP', amz: 'ⴽⴽⵙ VIP', en: 'Remove VIP', es: 'Quitar VIP' }),
    upgradeVip: pickLang(lang, { ar: 'ترقية VIP', fr: 'Passer VIP', amz: 'ⵙⵎⵓⵇⵇⵍ VIP', en: 'Make VIP', es: 'Hacer VIP' }),
    freeWashBtn: (n: number) =>
      pickLang(lang, {
        ar: `غسل مجاني (${n})`,
        fr: `Shampoing (${n})`,
        amz: `ⴰⵙⵉⵔⴷ (${n})`,
        en: `Free Wash (${n})`,
        es: `Lavado (${n})`,
      }),
    discountBtn: pickLang(lang, { ar: 'تخفيض MAD', fr: 'Réduc. MAD', amz: 'ⴰⵙⵉⴷⵔ MAD', en: 'Discount MAD', es: 'Descuento MAD' }),
    unbanBtn: pickLang(lang, { ar: 'رفع الحظر', fr: 'Débloquer', amz: 'ⵔⵥⵎ', en: 'Unban', es: 'Desbloquear' }),
    banBtn: pickLang(lang, { ar: 'حظر الرقم', fr: 'Bloquer', amz: 'ⵇⵇⵏ', en: 'Blacklist', es: 'Bloquear' }),
    trackBtn: pickLang(lang, { ar: 'التتبع', fr: 'Suivi', amz: 'ⴰⴹⴼⴰⵕ', en: 'Track', es: 'Seguir' }),
  };

  return (
    <div className="space-y-4 text-xs">
      {/* Header */}
      <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#141720] border border-stone-200 dark:border-zinc-800 shadow-xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
              <Award className="w-4 h-4 text-amber-600 dark:text-amber-400" />
              <span>{ui.title}</span>
            </h3>
            <p className="text-[11px] text-slate-600 dark:text-zinc-400 mt-0.5">{ui.subtitle}</p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setCrmQrError(null);
                setCrmQrManualInput('');
                setIsCrmQrOpen(true);
              }}
              className="min-h-[38px] px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-black font-black text-xs flex items-center gap-1.5 transition-colors cursor-pointer flex-shrink-0 shadow-xs"
            >
              <ScanLine className="w-4 h-4" />
              <span>{ui.scanQrBtn}</span>
            </button>

            <button
              type="button"
              onClick={() => handleExportVcfList(clients, 'filtered')}
              disabled={clients.length === 0}
              className="min-h-[38px] px-3.5 py-2 rounded-xl bg-amber-50 dark:bg-amber-500/20 hover:bg-amber-100 dark:hover:bg-amber-500/30 disabled:opacity-40 disabled:cursor-not-allowed border border-amber-300 dark:border-amber-500/50 text-amber-800 dark:text-amber-300 font-bold text-xs flex items-center gap-1.5 transition-colors cursor-pointer flex-shrink-0"
            >
              <UserPlus className="w-4 h-4" />
              <span>{ui.exportVcfFiltered(clients.length)}</span>
            </button>

            {selectedFilteredClients.length > 0 && (
              <button
                type="button"
                onClick={() => handleExportVcfList(selectedFilteredClients, 'selected')}
                className="min-h-[38px] px-3 py-2 rounded-xl bg-blue-50 dark:bg-blue-500/20 hover:bg-blue-100 dark:hover:bg-blue-500/30 border border-blue-300 dark:border-blue-400/50 text-blue-800 dark:text-blue-200 font-bold text-xs flex items-center gap-1.5 transition-colors cursor-pointer flex-shrink-0"
              >
                <Check className="w-3.5 h-3.5" />
                <span>{ui.exportVcfSelected(selectedFilteredClients.length)}</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleToggleSelectAll}
              disabled={clients.length === 0}
              className={`min-h-[38px] px-3 py-2 rounded-xl border font-bold text-xs flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-40 ${
                allFilteredSelected
                  ? 'bg-amber-100 dark:bg-amber-500/20 border-amber-400 text-amber-800 dark:text-amber-300'
                  : 'bg-stone-100 dark:bg-zinc-800 hover:bg-stone-200 dark:hover:bg-zinc-700 border-stone-300 dark:border-zinc-700 text-slate-700 dark:text-zinc-200'
              }`}
            >
              <Check className="w-3.5 h-3.5" />
              <span>{allFilteredSelected ? ui.deselectAll : ui.selectAll}</span>
            </button>

            <button
              type="button"
              onClick={handleExportCsv}
              disabled={clients.length === 0}
              className="min-h-[38px] px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 disabled:cursor-not-allowed text-white font-bold text-xs flex items-center gap-1.5 transition-colors cursor-pointer flex-shrink-0 shadow-xs"
            >
              <Download className="w-4 h-4" />
              <span>{ui.exportCsv}</span>
              <span className="font-mono text-[10px] opacity-90 tabular-nums">
                ({clients.length})
              </span>
            </button>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row gap-2.5 items-center justify-between">
          <ClearableSearchInput
            value={search}
            onChange={setSearch}
            placeholder={ui.searchPlaceholder}
            className="w-full sm:w-80"
            inputClassName="w-full bg-stone-50 dark:bg-zinc-950 border border-stone-300 dark:border-zinc-800 rounded-xl ps-9 pe-9 py-2 text-xs text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-zinc-500 focus:outline-none focus:border-amber-500"
          />

          <div className="flex items-center gap-1.5 overflow-x-auto w-full sm:w-auto">
            {[
              { id: 'all', label: ui.filterAll },
              { id: 'vip', label: ui.filterVip },
              { id: 'loyalty', label: ui.filterLoyalty },
              { id: 'banned', label: ui.filterBanned },
            ].map((pill) => (
              <button
                key={pill.id}
                type="button"
                onClick={() => setFilterMode(pill.id as typeof filterMode)}
                className={`px-3 py-1.5 rounded-lg font-bold text-xs whitespace-nowrap cursor-pointer border ${
                  filterMode === pill.id
                    ? 'bg-amber-500 text-black border-amber-400'
                    : 'bg-stone-100 dark:bg-zinc-800 border-stone-200 dark:border-zinc-700 text-slate-700 dark:text-zinc-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {pill.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Compact Client Cards (Click card for Full Details Modal) */}
      {clients.length === 0 ? (
        <div className="p-8 text-center rounded-2xl bg-white dark:bg-[#141720] border border-stone-200 dark:border-zinc-800 text-slate-500 dark:text-zinc-400 space-y-2">
          <p>{ui.empty}</p>
          {search.trim() && (
            <button
              type="button"
              onClick={() => setSearch('')}
              className="px-3 py-1 rounded-lg bg-stone-100 dark:bg-zinc-800 text-slate-700 dark:text-zinc-200 font-bold text-[11px] cursor-pointer"
            >
              {pickLang(lang, { ar: 'عرض الكل', fr: 'Tout afficher', amz: 'ⵙⴼⵙⵔ ⴰⴽⴽⵯ', en: 'Show All', es: 'Ver todo' })}
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2.5">
          {clients.map((c) => {
            const isSelected = selectedClientIds.includes(c.id);
            return (
              <div
                key={c.id}
                role="button"
                tabIndex={0}
                onClick={() => setDetailsClientId(c.id)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setDetailsClientId(c.id);
                  }
                }}
                className={`px-3.5 py-2.5 rounded-xl border flex items-center justify-between gap-2.5 transition-all cursor-pointer shadow-2xs ${
                  isSelected
                    ? 'ring-2 ring-amber-400/70 border-amber-400 dark:border-amber-500/60 bg-amber-50/70 dark:bg-amber-950/20'
                    : c.isBanned
                    ? 'bg-red-50/70 dark:bg-red-950/20 border-red-300 dark:border-red-500/45 hover:border-red-400'
                    : c.isVip
                    ? 'bg-amber-50/50 dark:bg-amber-950/15 border-amber-300 dark:border-amber-500/35 hover:border-amber-400'
                    : 'bg-white dark:bg-[#141720] border-stone-200 dark:border-zinc-800 hover:border-stone-300 dark:hover:border-zinc-600'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                  <input
                    type="checkbox"
                    checked={isSelected}
                    onClick={(e) => e.stopPropagation()}
                    onChange={() => toggleSelectClient(c.id)}
                    aria-label={c.clientName}
                    className="w-4 h-4 accent-amber-500 rounded cursor-pointer flex-shrink-0"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="font-black text-slate-900 dark:text-white text-sm truncate">
                        {c.clientName}
                      </span>
                      <span className="text-[10px] font-mono font-bold text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-500/30 px-1.5 py-0.5 rounded shrink-0 tabular-nums">
                        {c.loyaltyPoints} pts
                      </span>
                    </div>
                    <span dir="ltr" className="text-[11px] font-mono text-slate-500 dark:text-zinc-400 block truncate">
                      {c.phoneDisplay} · {c.verifiedVisits} {pickLang(lang, { ar: 'زيارة', fr: 'v.', amz: 'ⵜ.', en: 'visits', es: 'v.' })}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 flex-shrink-0">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleExportVcfList([c], 'single');
                    }}
                    className="min-h-[34px] px-2 py-1.5 rounded-lg bg-stone-100 dark:bg-zinc-800 hover:bg-stone-200 dark:hover:bg-zinc-700 border border-stone-300 dark:border-zinc-700 text-slate-700 dark:text-zinc-200 text-[11px] font-bold flex items-center gap-1 transition-colors cursor-pointer"
                    title={ui.saveSingleVcf}
                  >
                    <UserPlus className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                    <span>.vcf</span>
                  </button>

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setQrTargetClient({
                        id: c.id,
                        clientName: c.clientName,
                        phoneDisplay: c.phoneDisplay,
                        normalizedPhone: c.normalizedPhone,
                        verifiedVisits: c.verifiedVisits,
                        isVip: c.isVip,
                        isBanned: c.isBanned,
                      });
                    }}
                    className="min-h-[34px] px-2.5 py-1.5 rounded-lg bg-amber-50 dark:bg-amber-500/15 hover:bg-amber-100 dark:hover:bg-amber-500/25 border border-amber-300 dark:border-amber-500/40 text-amber-800 dark:text-amber-300 text-[11px] font-bold flex items-center gap-1 transition-colors cursor-pointer"
                    title={ui.qrBtn}
                  >
                    <QrCode className="w-3.5 h-3.5" />
                    <span>QR</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Client Details Modal (Opens when clicking a compact CRM row/card or scanning QR) */}
      {detailsClientId && (() => {
        const c = allClients.find((item) => item.id === detailsClientId);
        if (!c) return null;
        const clientWa = formatMoroccanWhatsAppNumber(c.phoneDisplay);
        const clientCreditSummary = computeOutstandingCreditsForPhone(
          c.phoneDisplay || c.normalizedPhone,
          caisseEntries,
          manualCredits,
          roster
        );
        const extraAliases = c.nameAliases.filter(
          (a) => a.trim().toLowerCase() !== c.clientName.trim().toLowerCase()
        );
        const loyalty = computeLoyaltyProgress(c.verifiedVisits, lang);

        return (
          <ModalPortal>
            <div
              className="fixed inset-0 z-[100] flex items-center justify-center p-4 sm:p-6 sb-modal-backdrop"
              onClick={() => {
                setDetailsClientId(null);
                setScannedTicketMatch(null);
                setIsDiscountEditorOpen(false);
              }}
            >
              <div
                className="w-full max-w-xl max-h-[88vh] flex flex-col rounded-2xl bg-white dark:bg-[#141720] border border-stone-200 dark:border-zinc-800 shadow-2xl overflow-hidden text-xs"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="p-4 sm:p-5 border-b border-stone-200 dark:border-zinc-800 flex items-start justify-between gap-3">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <h4 className="text-base font-black text-slate-900 dark:text-white truncate">{c.clientName}</h4>
                      {c.isVip && (
                        <span className="px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-500/20 border border-amber-300 dark:border-amber-400/50 text-amber-800 dark:text-amber-300 text-[10px] font-bold">
                          👑 VIP
                        </span>
                      )}
                      {c.isBanned && (
                        <span className="px-2 py-0.5 rounded-full bg-red-100 dark:bg-red-600/30 border border-red-300 dark:border-red-500/60 text-red-800 dark:text-red-200 text-[10px] font-bold">
                          {ui.bannedBadge}
                        </span>
                      )}
                      {c.eligibleFreeWashes > 0 && (
                        <span className="px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-600/25 border border-emerald-300 dark:border-emerald-400/50 text-emerald-800 dark:text-emerald-300 text-[10px] font-bold">
                          {ui.freeWashBadge}
                        </span>
                      )}
                      {clientCreditSummary.hasCredit && clientCreditSummary.totalOwedMAD > 0 && (
                        <span className="px-2 py-0.5 rounded-full bg-orange-100 dark:bg-orange-600/25 border border-orange-300 dark:border-orange-400/50 text-orange-800 dark:text-orange-300 text-[10px] font-bold font-mono tabular-nums">
                          💳 كريدي: {clientCreditSummary.totalOwedMAD} MAD
                        </span>
                      )}
                    </div>
                    <div dir="ltr" className="text-xs font-mono text-slate-600 dark:text-zinc-400">
                      {c.phoneDisplay}
                    </div>
                    {extraAliases.length > 0 && (
                      <div className="text-[11px] text-slate-500 dark:text-zinc-400">
                        أسماء مسجلة لنفس الرقم: {extraAliases.join(' · ')}
                      </div>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setDetailsClientId(null);
                      setScannedTicketMatch(null);
                      setIsDiscountEditorOpen(false);
                    }}
                    className="p-1.5 rounded-lg text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white hover:bg-stone-100 dark:hover:bg-zinc-800 cursor-pointer shrink-0"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="p-4 sm:p-5 overflow-y-auto space-y-4 flex-1">
                  {scannedTicketMatch && (
                    <div className="p-2.5 rounded-xl bg-amber-50 dark:bg-amber-500/15 border border-amber-300 dark:border-amber-400/45 text-amber-900 dark:text-amber-200 flex items-center justify-between gap-2 text-[11px]">
                      <div className="flex items-center gap-2 min-w-0">
                        <ScanLine className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                        <div className="truncate">
                          <span className="font-black">{scannedTicketMatch.ticketNumber}</span> ·{' '}
                          <span>{scannedTicketMatch.barberName}</span> ·{' '}
                          <span dir="ltr" className="font-mono">
                            {scannedTicketMatch.date} ({scannedTicketMatch.timeSlot})
                          </span>
                        </div>
                      </div>
                      <span className="px-2 py-0.5 rounded bg-white dark:bg-black/40 border border-amber-200 dark:border-transparent font-mono text-[10px] uppercase shrink-0">
                        {scannedTicketMatch.status}
                      </span>
                    </div>
                  )}
                  <div className="grid grid-cols-3 gap-2 text-center">
                    <div className="p-2.5 rounded-xl bg-stone-50 dark:bg-[#191D28] border border-stone-200 dark:border-zinc-800">
                      <span className="text-[10px] text-slate-500 dark:text-zinc-400 block">{ui.visitsCol}</span>
                      <span className="font-mono font-black text-amber-700 dark:text-amber-300 text-sm tabular-nums">
                        {c.verifiedVisits}
                      </span>
                    </div>
                    <div className="p-2.5 rounded-xl bg-stone-50 dark:bg-[#191D28] border border-stone-200 dark:border-zinc-800">
                      <span className="text-[10px] text-slate-500 dark:text-zinc-400 block">{ui.spendCol}</span>
                      <span className="font-mono font-black text-emerald-700 dark:text-emerald-300 text-sm tabular-nums">
                        {c.lifetimeSpendMAD} MAD
                      </span>
                    </div>
                    <div className="p-2.5 rounded-xl bg-stone-50 dark:bg-[#191D28] border border-stone-200 dark:border-zinc-800">
                      <span className="text-[10px] text-slate-500 dark:text-zinc-400 block">{ui.noShowCol}</span>
                      <span
                        className={`font-mono font-black text-sm tabular-nums ${
                          c.noShowCount >= 2
                            ? 'text-red-600 dark:text-red-400'
                            : c.noShowCount === 1
                            ? 'text-orange-600 dark:text-orange-400'
                            : 'text-emerald-600 dark:text-emerald-400'
                        }`}
                      >
                        {c.noShowCount} / 2
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
                    {loyalty.tiers.map((tier) => (
                      <span
                        key={tier.targetVisits}
                        title={tier.rewardTitle}
                        className={`px-2 py-0.5 rounded-full font-mono font-bold border tabular-nums ${
                          tier.unlocked
                            ? 'bg-emerald-50 dark:bg-emerald-500/20 border-emerald-300 dark:border-emerald-400/50 text-emerald-700 dark:text-emerald-300'
                            : tier.isCurrentTarget
                            ? 'bg-amber-50 dark:bg-amber-500/15 border-amber-300 dark:border-amber-500/40 text-amber-800 dark:text-amber-300'
                            : 'bg-stone-100 dark:bg-black/40 border-stone-200 dark:border-zinc-800 text-slate-500 dark:text-zinc-500'
                        }`}
                      >
                        {tier.unlocked
                          ? `✓ ${tier.targetVisits} (${tier.rewardTitle})`
                          : `${c.verifiedVisits}/${tier.targetVisits} (${tier.rewardTitle})`}
                      </span>
                    ))}
                  </div>

                  {/* Supervisor Loyalty Points Totals, Manual Adjustment & Recent Visit Points */}
                  <div className="p-3 rounded-xl bg-amber-50/70 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-500/30 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-black text-slate-900 dark:text-white text-[11px] flex items-center gap-1.5">
                        <Award className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                        <span>
                          {pickLang(lang, {
                            ar: 'إدارة رصيد نقاط الولاء',
                            fr: 'Gestion des Points de Fidélité',
                            amz: 'ⴰⵙⵡⵓⴷⴷⵓ ⵏ ⵜⵏⵇⵇⵉⴹⵉⵏ',
                            en: 'Loyalty Points Management',
                            es: 'Gestión de Puntos de Fidelidad',
                          })}
                        </span>
                      </span>
                      <span className="font-mono font-black text-amber-700 dark:text-amber-300 text-xs tabular-nums">
                        {c.loyaltyPoints} pts
                      </span>
                    </div>

                    <div className="grid grid-cols-3 gap-2 text-center text-[10px] font-mono tabular-nums">
                      <div className="p-1.5 rounded-lg bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800">
                        <span className="text-stone-500 dark:text-zinc-400 block font-sans">
                          {pickLang(lang, { ar: 'الرصيد', fr: 'Solde', amz: 'ⴰⵎⵉⴹⴰⵏ', en: 'Balance', es: 'Saldo' })}
                        </span>
                        <span className="font-black text-amber-700 dark:text-amber-300">{c.loyaltyPoints} pts</span>
                      </div>
                      <div className="p-1.5 rounded-lg bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800">
                        <span className="text-stone-500 dark:text-zinc-400 block font-sans">
                          {pickLang(lang, { ar: 'المكتسب', fr: 'Gagnés', amz: 'ⵉⵜⵜⵓⵙⵎⵓⵏⵏ', en: 'Earned', es: 'Ganados' })}
                        </span>
                        <span className="font-black text-emerald-700 dark:text-emerald-300">{c.pointsEarnedTotal} pts</span>
                      </div>
                      <div className="p-1.5 rounded-lg bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800">
                        <span className="text-stone-500 dark:text-zinc-400 block font-sans">
                          {pickLang(lang, { ar: 'المستبدل', fr: 'Utilisés', amz: 'ⵉⵜⵜⵓⵙⵏⴼⵍⵏ', en: 'Redeemed', es: 'Canjeados' })}
                        </span>
                        <span className="font-black text-slate-700 dark:text-zinc-300">{c.pointsRedeemedTotal} pts</span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        disabled={busyId === c.id}
                        onClick={() => handleAdjustLoyaltyPoints(c, 5, pointsAdjustNote)}
                        className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-mono font-bold text-[11px] cursor-pointer disabled:opacity-50"
                      >
                        +5 pts
                      </button>
                      <button
                        type="button"
                        disabled={busyId === c.id || c.loyaltyPoints <= 0}
                        onClick={() => handleAdjustLoyaltyPoints(c, -5, pointsAdjustNote)}
                        className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-mono font-bold text-[11px] cursor-pointer disabled:opacity-50"
                      >
                        -5 pts
                      </button>
                      <input
                        type="number"
                        value={customPointsDelta}
                        onChange={(e) => setCustomPointsDelta(e.target.value)}
                        aria-label="Points adjustment delta"
                        className="w-16 px-2 py-1 rounded-lg bg-white dark:bg-zinc-900 border border-stone-300 dark:border-zinc-700 text-slate-900 dark:text-white font-mono text-[11px]"
                        dir="ltr"
                      />
                      <input
                        type="text"
                        value={pointsAdjustNote}
                        onChange={(e) => setPointsAdjustNote(e.target.value)}
                        placeholder={pickLang(lang, {
                          ar: 'ملاحظة التعديل (اختياري)...',
                          fr: 'Note (optionnel)...',
                          amz: 'ⵜⴰⵎⵍⴰⵢⵜ...',
                          en: 'Note (optional)...',
                          es: 'Nota (opcional)...',
                        })}
                        className="flex-1 min-w-[120px] px-2.5 py-1 rounded-lg bg-white dark:bg-zinc-900 border border-stone-300 dark:border-zinc-700 text-slate-900 dark:text-white text-[11px]"
                      />
                      <button
                        type="button"
                        disabled={busyId === c.id || !Number(customPointsDelta)}
                        onClick={() => handleAdjustLoyaltyPoints(c, Number(customPointsDelta), pointsAdjustNote)}
                        className="px-2.5 py-1 rounded-lg bg-amber-600 hover:bg-amber-500 text-white font-bold text-[11px] cursor-pointer disabled:opacity-50"
                      >
                        {pickLang(lang, { ar: 'تطبيق', fr: 'Appliquer', amz: 'ⵙⵎⵔⵙ', en: 'Apply', es: 'Aplicar' })}
                      </button>
                    </div>

                    {(() => {
                      const completedVisits = c.bookings.filter((b) => b.status === 'completed').slice(0, 4);
                      if (completedVisits.length === 0) return null;
                      return (
                        <div className="pt-1.5 border-t border-amber-200/70 dark:border-zinc-800 space-y-1">
                          <div className="text-[10px] font-bold text-stone-600 dark:text-zinc-400">
                            {pickLang(lang, {
                              ar: 'آخر الزيارات المؤكدة ونقاطها:',
                              fr: 'Dernières visites confirmées & points :',
                              amz: 'ⵜⵉⵔⵣⵉⵡⵉⵏ ⵜⵉⵎⴳⴳⵓⵔⴰ:',
                              en: 'Recent verified visits & service points:',
                              es: 'Últimas visitas verificadas y puntos:',
                            })}
                          </div>
                          {completedVisits.map((b) => (
                            <div
                              key={b.id}
                              className="flex items-center justify-between gap-2 text-[10px] px-2 py-1 rounded-lg bg-white dark:bg-zinc-900/80 border border-stone-200/80 dark:border-zinc-800"
                            >
                              <span className="truncate text-slate-700 dark:text-zinc-300">
                                <span dir="ltr" className="font-mono font-bold">{b.date}</span> · {b.barberName}
                              </span>
                              <span className="font-mono font-black text-emerald-700 dark:text-emerald-400 shrink-0 tabular-nums">
                                +{computeBookingLoyaltyPoints(b).points} pts · {b.finalTotalMAD ?? 0} MAD
                              </span>
                            </div>
                          ))}
                        </div>
                      );
                    })()}
                  </div>

                  {isDiscountEditorOpen && (
                    <div className="p-3 rounded-xl bg-blue-50/70 dark:bg-blue-950/25 border border-blue-200 dark:border-blue-500/40 space-y-2">
                      <div className="text-[11px] font-black text-blue-900 dark:text-blue-200">
                        {pickLang(lang, {
                          ar: 'تحديد تخفيض خاص بالدرهم (MAD)',
                          fr: 'Définir une remise personnalisée (MAD)',
                          amz: 'ⴰⵙⵙⵏⵇⵙ ⵓⵙⵍⵉⴳ (MAD)',
                          en: 'Set Custom Loyalty Discount (MAD)',
                          es: 'Definir descuento personalizado (MAD)',
                        })}
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          type="number"
                          min={0}
                          max={500}
                          value={customDiscountInput}
                          onChange={(e) => setCustomDiscountInput(e.target.value)}
                          className="w-24 px-2.5 py-1.5 rounded-lg bg-white dark:bg-zinc-900 border border-blue-300 dark:border-zinc-700 text-slate-900 dark:text-white font-mono text-xs"
                          dir="ltr"
                        />
                        <button
                          type="button"
                          disabled={busyId === c.id}
                          onClick={() => handleSaveCustomDiscount(c)}
                          className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-bold text-[11px] cursor-pointer"
                        >
                          {pickLang(lang, { ar: 'حفظ التخفيض', fr: 'Enregistrer', amz: 'ⵃⴹⵓ', en: 'Save', es: 'Guardar' })}
                        </button>
                        {c.customDiscountMAD > 0 && (
                          <button
                            type="button"
                            disabled={busyId === c.id}
                            onClick={() => handleSaveCustomDiscount(c, 0)}
                            className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-zinc-900 border border-stone-300 dark:border-zinc-700 text-slate-700 dark:text-zinc-300 font-bold text-[11px] cursor-pointer"
                          >
                            {pickLang(lang, { ar: 'إلغاء التخفيض', fr: 'Effacer', amz: 'ⴽⴽⵙ', en: 'Clear', es: 'Quitar' })}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setIsDiscountEditorOpen(false)}
                          className="px-2 py-1.5 rounded-lg text-stone-500 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-white text-[11px] cursor-pointer"
                        >
                          {pickLang(lang, { ar: 'إغلاق', fr: 'Fermer', amz: 'ⵇⵇⵏ', en: 'Close', es: 'Cerrar' })}
                        </button>
                      </div>
                    </div>
                  )}

                  {(c.customDiscountMAD > 0 || c.banReason || c.rewardNote) && (
                    <div className="p-2.5 rounded-xl bg-stone-50 dark:bg-[#191D28] border border-stone-200 dark:border-zinc-800 text-[11px] space-y-0.5">
                      {c.customDiscountMAD > 0 && (
                        <div className="text-emerald-700 dark:text-emerald-300 font-bold">
                          {ui.activeDiscount(c.customDiscountMAD)}
                        </div>
                      )}
                      {c.rewardNote && <div className="text-amber-700 dark:text-amber-300">{c.rewardNote}</div>}
                      {c.isBanned && c.banReason && (
                        <div className="text-red-700 dark:text-red-300">{c.banReason}</div>
                      )}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-stone-200 dark:border-zinc-800">
                    <button
                      type="button"
                      onClick={() => handleExportVcfList([c], 'single')}
                      className="px-2.5 py-1.5 rounded-lg bg-stone-100 dark:bg-zinc-800 hover:bg-stone-200 dark:hover:bg-zinc-700 border border-stone-300 dark:border-zinc-700 text-slate-700 dark:text-zinc-200 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                    >
                      <UserPlus className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                      <span>{ui.saveSingleVcf}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        setQrTargetClient({
                          id: c.id,
                          clientName: c.clientName,
                          phoneDisplay: c.phoneDisplay,
                          normalizedPhone: c.normalizedPhone,
                          verifiedVisits: c.verifiedVisits,
                          isVip: c.isVip,
                          isBanned: c.isBanned,
                        })
                      }
                      className="px-2.5 py-1.5 rounded-lg bg-amber-50 dark:bg-amber-500/15 hover:bg-amber-100 dark:hover:bg-amber-500/25 border border-amber-300 dark:border-amber-500/40 text-amber-800 dark:text-amber-300 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                    >
                      <QrCode className="w-3.5 h-3.5" />
                      <span>{ui.qrBtn}</span>
                    </button>

                    <a
                      href={`https://wa.me/${clientWa}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold flex items-center gap-1 shadow-xs"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      <span>WhatsApp</span>
                    </a>

                    <button
                      type="button"
                      disabled={busyId === c.id}
                      onClick={() => handleToggleVip(c)}
                      className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold flex items-center gap-1 border cursor-pointer ${
                        c.isVip
                          ? 'bg-amber-500 text-black border-amber-400'
                          : 'bg-stone-100 dark:bg-zinc-800 hover:bg-stone-200 dark:hover:bg-zinc-700 text-amber-700 dark:text-amber-300 border-stone-300 dark:border-zinc-700'
                      }`}
                    >
                      <Star className="w-3 h-3" />
                      <span>{c.isVip ? ui.removeVip : ui.upgradeVip}</span>
                    </button>

                    <button
                      type="button"
                      disabled={busyId === c.id}
                      onClick={() => handleRedeemFreeWash(c)}
                      className="px-2.5 py-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 hover:bg-emerald-100 dark:hover:bg-emerald-900 border border-emerald-300 dark:border-emerald-500/40 text-emerald-700 dark:text-emerald-300 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                    >
                      <Gift className="w-3 h-3" />
                      <span>{ui.freeWashBtn(c.freeWashesRedeemed)}</span>
                    </button>

                    <button
                      type="button"
                      disabled={busyId === c.id}
                      onClick={() => handleOpenCustomDiscountEditor(c)}
                      className="px-2.5 py-1.5 rounded-lg bg-blue-50 dark:bg-blue-950/60 hover:bg-blue-100 dark:hover:bg-blue-900 border border-blue-300 dark:border-blue-500/40 text-blue-700 dark:text-blue-300 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                    >
                      <Sparkles className="w-3 h-3" />
                      <span>{ui.discountBtn}</span>
                    </button>

                    <button
                      type="button"
                      disabled={busyId === c.id}
                      onClick={() => handleBanToggle(c)}
                      className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold flex items-center gap-1 border cursor-pointer ${
                        c.isBanned
                          ? 'bg-emerald-600 hover:bg-emerald-700 text-white border-emerald-500'
                          : 'bg-red-50 dark:bg-red-950/60 hover:bg-red-100 dark:hover:bg-red-900 border-red-300 dark:border-red-500/40 text-red-700 dark:text-red-300'
                      }`}
                    >
                      {c.isBanned ? (
                        <>
                          <UserCheck className="w-3 h-3" />
                          <span>{ui.unbanBtn}</span>
                        </>
                      ) : (
                        <>
                          <Ban className="w-3 h-3" />
                          <span>{ui.banBtn}</span>
                        </>
                      )}
                    </button>

                    {onOpenClientTracking && (
                      <button
                        type="button"
                        onClick={() => {
                          setDetailsClientId(null);
                          onOpenClientTracking(c.phoneDisplay || c.normalizedPhone || c.id);
                        }}
                        className="px-2.5 py-1.5 rounded-lg bg-stone-100 dark:bg-zinc-800 hover:bg-stone-200 dark:hover:bg-zinc-700 border border-stone-300 dark:border-zinc-700 text-slate-700 dark:text-zinc-200 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                      >
                        <ExternalLink className="w-3 h-3 text-amber-600 dark:text-amber-400" />
                        <span>{ui.trackBtn}</span>
                      </button>
                    )}

                    <button
                      type="button"
                      disabled={busyId === c.id}
                      onClick={() => {
                        setDetailsClientId(null);
                        openSelectiveDeleteModal(c);
                      }}
                      className="px-2.5 py-1.5 rounded-lg bg-rose-50 dark:bg-rose-950/70 hover:bg-rose-100 dark:hover:bg-rose-900 border border-rose-300 dark:border-rose-500/40 text-rose-700 dark:text-rose-300 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                      <span>
                        {pickLang(lang, {
                          ar: 'حذف انتقائي',
                          fr: 'Supprimer...',
                          amz: 'ⴽⴽⵙ...',
                          en: 'Delete...',
                          es: 'Eliminar...',
                        })}
                      </span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </ModalPortal>
        );
      })()}

      {/* Selective Client / Booking Deletion Modal with Open Credit Protection */}
      {deleteModalClient && (() => {
        const modalCredit = computeOutstandingCreditsForPhone(
          deleteModalClient.phoneDisplay || deleteModalClient.normalizedPhone,
          caisseEntries,
          manualCredits,
          roster
        );
        const canProceed =
          !deleteBusy &&
          (deleteBookingIds.length > 0 || deleteCrmProfileFlag) &&
          (!modalCredit.hasCredit || creditOverrideAck);

        const toggleDeleteBooking = (bId: string) => {
          setDeleteBookingIds((prev) =>
            prev.includes(bId) ? prev.filter((id) => id !== bId) : [...prev, bId]
          );
        };

        return (
          <ModalPortal>
            <div
              className="fixed inset-0 z-[115] flex items-center justify-center p-4 sm:p-6 sb-modal-backdrop"
              onClick={() => !deleteBusy && setDeleteModalClient(null)}
            >
              <div
                className="w-full max-w-xl max-h-[88vh] flex flex-col rounded-2xl bg-white dark:bg-[#141720] border border-stone-200 dark:border-zinc-800 shadow-2xl overflow-hidden text-xs"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="p-4 sm:p-5 border-b border-stone-200 dark:border-zinc-800 flex items-start justify-between gap-3">
                  <div>
                    <h4 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
                      <Trash2 className="w-4 h-4 text-rose-600 dark:text-rose-400" />
                      <span>حذف انتقائي لسجلات الزبون</span>
                    </h4>
                    <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5">
                      {deleteModalClient.clientName} ·{' '}
                      <span dir="ltr" className="font-mono">
                        {deleteModalClient.phoneDisplay}
                      </span>
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={deleteBusy}
                    onClick={() => setDeleteModalClient(null)}
                    className="p-1.5 rounded-lg text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white hover:bg-stone-100 dark:hover:bg-zinc-800 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="p-4 sm:p-5 overflow-y-auto space-y-4 flex-1">
                  {/* Credit Protection Warning Banner */}
                  {modalCredit.hasCredit && modalCredit.totalOwedMAD > 0 ? (
                    <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-300 dark:border-rose-500/60 space-y-2.5 text-rose-900 dark:text-rose-100">
                      <div className="flex items-start gap-2">
                        <AlertTriangle className="w-4 h-4 text-orange-600 dark:text-orange-400 shrink-0 mt-0.5" />
                        <div className="space-y-1">
                          <div className="font-black text-orange-700 dark:text-orange-300">
                            ⚠️ تحذير حماية الكريدي: هذا الرقم عليه كريدي غير مدفوع (
                            <span dir="ltr" className="font-mono">
                              {modalCredit.totalOwedMAD} MAD
                            </span>
                            )
                          </div>
                          <ul className="space-y-0.5 text-[11px] text-rose-800 dark:text-rose-200 list-disc ps-4">
                            {modalCredit.creditorBreakdowns.map((cred) => (
                              <li key={cred.creditorKey}>
                                {cred.creditorLabel}:{' '}
                                <strong dir="ltr" className="font-mono">
                                  {cred.amountMAD} MAD
                                </strong>
                              </li>
                            ))}
                          </ul>
                          <p className="text-[11px] text-rose-700 dark:text-rose-200/90 leading-relaxed pt-1">
                            مبالغ الكريدي المسجلة في لاكيس وسجل الناس لي كانتسالهم محمية ولن تُحذف،
                            وستبقى مرتبطة برقم الهاتف حتى الأداء.
                          </p>
                        </div>
                      </div>

                      <label className="flex items-start gap-2 p-2.5 rounded-lg bg-white dark:bg-black/40 border border-rose-300 dark:border-rose-500/40 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={creditOverrideAck}
                          onChange={(e) => setCreditOverrideAck(e.target.checked)}
                          className="mt-0.5 w-4 h-4 accent-orange-500 shrink-0 cursor-pointer"
                        />
                        <span className="text-[11px] font-bold text-amber-800 dark:text-amber-200">
                          أؤكد أنني اطلعت على وجود الكريدي المفتوح ({modalCredit.totalOwedMAD} MAD)
                          وأريد تنفيذ الحذف المحدد أسفله فقط.
                        </span>
                      </label>
                    </div>
                  ) : (
                    <div className="p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-[11px] flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                      <span>لا يوجد أي كريدي مفتوح مسجل على رقم هذا الزبون.</span>
                    </div>
                  )}

                  {/* Individual Bookings Checklist */}
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-black text-slate-900 dark:text-white">
                        1. اختر الحجوزات / التذاكر المراد حذفها ({deleteModalClient.bookings.length}):
                      </span>
                      {deleteModalClient.bookings.length > 0 && (
                        <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-bold">
                          <button
                            type="button"
                            onClick={() =>
                              setDeleteBookingIds(deleteModalClient.bookings.map((b) => b.id))
                            }
                            className="px-2 py-1 rounded-lg bg-stone-100 dark:bg-zinc-800 hover:bg-stone-200 dark:hover:bg-zinc-700 text-slate-700 dark:text-zinc-200 cursor-pointer border border-stone-200 dark:border-zinc-700"
                          >
                            تحديد الكل
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setDeleteBookingIds(
                                deleteModalClient.bookings
                                  .filter((b) =>
                                    ['pending', 'pending_quote', 'cancelled', 'rejected', 'no_show'].includes(
                                      b.status
                                    )
                                  )
                                  .map((b) => b.id)
                              )
                            }
                            className="px-2 py-1 rounded-lg bg-amber-50 dark:bg-amber-500/15 hover:bg-amber-100 dark:hover:bg-amber-500/25 border border-amber-300 dark:border-amber-500/35 text-amber-800 dark:text-amber-300 cursor-pointer"
                          >
                            المعلقة / الملغاة فقط
                          </button>
                          {deleteBookingIds.length > 0 && (
                            <button
                              type="button"
                              onClick={() => setDeleteBookingIds([])}
                              className="px-2 py-1 rounded-lg bg-stone-100 dark:bg-zinc-900 hover:bg-stone-200 dark:hover:bg-zinc-800 text-slate-500 dark:text-zinc-400 cursor-pointer"
                            >
                              إلغاء التحديد
                            </button>
                          )}
                        </div>
                      )}
                    </div>

                    {deleteModalClient.bookings.length === 0 ? (
                      <div className="p-3 rounded-xl bg-stone-50 dark:bg-zinc-900/60 border border-stone-200 dark:border-zinc-800 text-slate-500 dark:text-zinc-400 text-[11px]">
                        لا توجد حجوزات مسجلة تحت هذا الرقم.
                      </div>
                    ) : (
                      <div className="max-h-48 overflow-y-auto space-y-1.5 pe-1">
                        {deleteModalClient.bookings.map((b) => {
                          const checked = deleteBookingIds.includes(b.id);
                          return (
                            <label
                              key={b.id}
                              className={`p-2.5 rounded-xl border flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                                checked
                                  ? 'bg-rose-50 dark:bg-rose-950/35 border-rose-300 dark:border-rose-500/50 text-slate-900 dark:text-white'
                                  : 'bg-stone-50 dark:bg-[#191D28] border-stone-200 dark:border-zinc-800 text-slate-700 dark:text-zinc-300 hover:border-stone-300 dark:hover:border-zinc-700'
                              }`}
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() => toggleDeleteBooking(b.id)}
                                  className="w-4 h-4 accent-rose-500 shrink-0 cursor-pointer"
                                />
                                <div className="min-w-0">
                                  <div className="font-bold truncate">
                                    <span className="font-mono text-amber-700 dark:text-amber-300">{b.ticketNumber}</span> ·{' '}
                                    <span>{b.barberName}</span>
                                  </div>
                                  <div className="text-[10px] font-mono text-slate-500 dark:text-zinc-400">
                                    {b.date} · {b.timeSlot} · {b.status}
                                  </div>
                                </div>
                              </div>
                              <span dir="ltr" className="font-mono font-bold text-emerald-700 dark:text-emerald-300 shrink-0">
                                {b.finalTotalMAD} MAD
                              </span>
                            </label>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* CRM Loyalty / Card Deletion Option */}
                  <div className="space-y-1.5 pt-2 border-t border-stone-200 dark:border-zinc-800">
                    <span className="font-black text-slate-900 dark:text-white block">
                      2. ملف الولاء وبطاقة الزبون (CRM):
                    </span>
                    <label className="p-3 rounded-xl bg-stone-50 dark:bg-[#191D28] border border-stone-200 dark:border-zinc-800 hover:border-rose-300 dark:hover:border-rose-500/40 flex items-start gap-2.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={deleteCrmProfileFlag}
                        onChange={(e) => setDeleteCrmProfileFlag(e.target.checked)}
                        className="mt-0.5 w-4 h-4 accent-rose-500 shrink-0 cursor-pointer"
                      />
                      <div className="space-y-0.5">
                        <div className="font-bold text-rose-700 dark:text-rose-200">
                          حذف بطاقة الزبون (نقاط الولاء، VIP، وسم التغيب والحظر) من CRM
                        </div>
                        <p className="text-[10px] text-slate-500 dark:text-zinc-400">
                          {deleteModalClient.bookings.length > deleteBookingIds.length
                            ? 'ملاحظة: الحجوزات غير المحددة أعلاه ستُظهر بطاقة أساسية جديدة ما لم تحذفها أيضاً.'
                            : 'سيتم إزالة البطاقة والبيانات المحددة نهائياً.'}
                        </p>
                      </div>
                    </label>
                  </div>
                </div>

                <div className="p-4 border-t border-stone-200 dark:border-zinc-800 flex items-center justify-end gap-2 bg-stone-50 dark:bg-[#191D28]">
                  <button
                    type="button"
                    disabled={deleteBusy}
                    onClick={() => setDeleteModalClient(null)}
                    className="px-3.5 py-2 rounded-xl bg-white dark:bg-zinc-800 hover:bg-stone-100 dark:hover:bg-zinc-700 border border-stone-300 dark:border-zinc-700 text-slate-700 dark:text-zinc-200 font-bold cursor-pointer"
                  >
                    إلغاء
                  </button>
                  <button
                    type="button"
                    disabled={!canProceed}
                    onClick={handleConfirmSelectiveDelete}
                    className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-40 disabled:cursor-not-allowed text-white font-black flex items-center gap-1.5 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>
                      {deleteBusy
                        ? 'جاري الحذف...'
                        : `تنفيذ الحذف المحدد (${deleteBookingIds.length}${
                            deleteCrmProfileFlag ? ' + ملف CRM' : ''
                          })`}
                    </span>
                  </button>
                </div>
              </div>
            </div>
          </ModalPortal>
        );
      })()}

      <ClientQrModal
        client={qrTargetClient}
        onClose={() => setQrTargetClient(null)}
        onOpenClientTracking={onOpenClientTracking}
      />

      {/* Dedicated CRM QR Scanner Modal (Camera + File Upload + Manual Lookup Fallback) */}
      {isCrmQrOpen && (
        <ModalPortal>
          <div
            className="fixed inset-0 z-[100] flex items-center justify-center p-4 sm:p-6 sb-modal-backdrop"
            onClick={() => setIsCrmQrOpen(false)}
          >
            <div
              className="w-full max-w-lg max-h-[90vh] flex flex-col rounded-2xl bg-white dark:bg-[#141720] border border-stone-200 dark:border-zinc-800 shadow-2xl overflow-hidden text-xs"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="p-4 sm:p-5 border-b border-stone-200 dark:border-zinc-800 flex items-center justify-between gap-3">
                <div>
                  <h4 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
                    <ScanLine className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                    <span>
                      {pickLang(lang, {
                        ar: 'سكانير QR للبحث الفوري في سجل الزبناء',
                        fr: 'Scanner QR — Recherche instantanée CRM',
                        amz: 'ⵙⴽⴰⵏⵉⵔ QR — ⴰⵔⵣⵣⵓ ⴳ CRM',
                        en: 'CRM QR Scanner — Instant Client Lookup',
                        es: 'Escáner QR — Búsqueda en CRM',
                      })}
                    </span>
                  </h4>
                  <p className="text-[11px] text-slate-600 dark:text-zinc-400 mt-0.5">
                    {pickLang(lang, {
                      ar: 'امسح بطاقة الزبون أو تذكرة الحجز لفتح ملفه فوراً.',
                      fr: 'Scannez le QR client ou ticket pour ouvrir sa fiche.',
                      amz: 'ⵙⴽⴰⵏⵉ QR ⵏ ⵓⵎⵙⴰⵖ ⵏⵖ ⵜⵉⴽⵉ ⵉ ⵓⵔⵥⴰⵎ ⵏ ⵓⴼⵉⵍⴰⵡ.',
                      en: 'Scan client QR pass or booking ticket to open profile.',
                      es: 'Escanea el QR del cliente o ticket para abrir su perfil.',
                    })}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setIsCrmQrOpen(false)}
                  className="p-1.5 rounded-lg text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white hover:bg-stone-100 dark:hover:bg-zinc-800 cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-4 sm:p-5 overflow-y-auto space-y-3">
                {/* Camera Viewport */}
                <div className="rounded-xl bg-black border border-stone-300 dark:border-zinc-800 overflow-hidden relative min-h-[220px] flex items-center justify-center">
                  <div id="crm-qr-reader-container" className="w-full" />
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setCrmCameraFacing((prev) =>
                        prev === 'environment' ? 'user' : 'environment'
                      )
                    }
                    className="flex-1 min-h-[38px] px-3 py-2 rounded-xl bg-stone-100 dark:bg-zinc-800 hover:bg-stone-200 dark:hover:bg-zinc-700 border border-stone-300 dark:border-zinc-700 text-slate-700 dark:text-zinc-200 font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Camera className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                    <span>
                      {pickLang(lang, {
                        ar: 'تبديل الكاميرا',
                        fr: 'Changer caméra',
                        amz: 'ⵙⵏⴼⵍ ⵜⴰⴽⴰⵎⵉⵕⴰ',
                        en: 'Switch Camera',
                        es: 'Cambiar cámara',
                      })}
                    </span>
                  </button>

                  <label className="flex-1 min-h-[38px] px-3 py-2 rounded-xl bg-amber-50 dark:bg-amber-500/15 hover:bg-amber-100 dark:hover:bg-amber-500/25 border border-amber-300 dark:border-amber-500/40 text-amber-800 dark:text-amber-300 font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer">
                    <Upload className="w-3.5 h-3.5" />
                    <span>
                      {pickLang(lang, {
                        ar: 'رفع صورة QR',
                        fr: 'Importer image QR',
                        amz: 'ⴰⵙⴽⵛⵎ ⵏ QR',
                        en: 'Upload QR Image',
                        es: 'Subir imagen QR',
                      })}
                    </span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleCrmQrImageUpload}
                      className="hidden"
                    />
                  </label>
                  <div id="crm-qr-file-temp" className="hidden" />
                </div>

                {crmQrError && (
                  <div
                    role="alert"
                    className="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-300 dark:border-rose-500/40 text-rose-700 dark:text-rose-200 text-[11px] font-semibold"
                  >
                    {crmQrError}
                  </div>
                )}

                {/* Safe Fallback: Manual QR text / Phone / Ticket Lookup */}
                <form
                  onSubmit={handleCrmManualLookupSubmit}
                  className="pt-2 border-t border-stone-200 dark:border-zinc-800 space-y-2"
                >
                  <label className="block text-[11px] font-bold text-slate-600 dark:text-zinc-400">
                    {pickLang(lang, {
                      ar: 'بديل آمن: الصق رابط QR أو رقم الهاتف أو التذكرة (#SB-...):',
                      fr: 'Alternative : collez le code QR, téléphone ou ticket (#SB-...) :',
                      amz: 'ⴰⵙⴽⵛⵎ ⵙ ⵓⴼⵓⵙ: ⵓⵟⵟⵓⵏ ⵏⵖ #SB-... :',
                      en: 'Fallback: paste QR link, phone number, or ticket (#SB-...):',
                      es: 'Alternativa: pega el QR, teléfono o ticket (#SB-...):',
                    })}
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={crmQrManualInput}
                      onChange={(e) => setCrmQrManualInput(e.target.value)}
                      placeholder="06... / #SB-..."
                      className="flex-1 min-h-[38px] bg-stone-50 dark:bg-zinc-900 border border-stone-300 dark:border-zinc-700 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-zinc-500 focus:outline-none focus:border-amber-500"
                    />
                    <button
                      type="submit"
                      disabled={!crmQrManualInput.trim()}
                      className="min-h-[38px] px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-40 text-black font-black text-xs cursor-pointer"
                    >
                      {pickLang(lang, {
                        ar: 'فتح',
                        fr: 'Ouvrir',
                        amz: 'ⵕⵥⵎ',
                        en: 'Open',
                        es: 'Abrir',
                      })}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          </div>
        </ModalPortal>
      )}
    </div>
  );
};

/* ============================================================================
 * 4. SMART WAITLIST QUEUE PANEL
 * ========================================================================== */
export const WaitlistManagementPanel: React.FC<{
  entries: WaitlistEntry[];
  role: StaffRole;
  ownBarberId: string;
}> = ({ entries, role, ownBarberId }) => {
  const { lang } = useLanguage();
  const [waitlistSearch, setWaitlistSearch] = useState('');
  const visibleBase = entries.filter((e) =>
    role === 'master' ? true : e.barberId === ownBarberId
  );
  const visible = !waitlistSearch.trim()
    ? visibleBase
    : visibleBase.filter((e) =>
        matchesClientSearch(waitlistSearch, {
          names: [e.clientName, e.barberName],
          phones: [e.clientPhone],
          extraTexts: [e.servicesSummary, e.date, e.preferredTime],
        })
      );

  const ui = {
    title: pickLang(lang, {
      ar: 'قائمة الانتظار الذكية (Smart Waitlist)',
      fr: 'Liste d’Attente Intelligente (Waitlist)',
      amz: 'ⵜⴰⵍⴳⴰⵎⵜ ⵏ ⵓⴳⴰⵏⵉ ⵜⴰⵎⵉⵖⵉⵙⵜ',
      en: 'Smart Waitlist Queue',
      es: 'Lista de Espera Inteligente',
    }),
    subtitle: pickLang(lang, {
      ar: 'الزبناء المسجلون عند امتلاء المواعيد. راسلهم عبر واتساب فور إلغاء أو شغور أي مقعد!',
      fr: 'Clients inscrits lorsque le planning est complet. Contactez-les sur WhatsApp dès qu’un créneau se libère.',
      amz: 'ⵉⵎⵙⴰⵖⵏ ⵉⵣⵎⵎⴻⵎⵏ ⵎⴰ ⵉⵜⵜⵓⵃⵊⵣ ⵓⵙⴰⵍⵓⵏ. ⴰⵣⵏ ⴰⵙⵏ ⴳ ⵡⴰⵜⵙⴰⴱ.',
      en: 'Clients queued when slots are full. Message them via WhatsApp when a seat opens!',
      es: 'Clientes en espera cuando los horarios están llenos. Contáctalos por WhatsApp si queda hueco.',
    }),
    waitingBadge: (n: number) =>
      pickLang(lang, {
        ar: `${n} في الانتظار`,
        fr: `${n} en attente`,
        amz: `${n} ⴳ ⵓⴳⴰⵏⵉ`,
        en: `${n} waiting`,
        es: `${n} en espera`,
      }),
    empty: pickLang(lang, {
      ar: 'لا يوجد أي زبناء في قائمة الانتظار حالياً.',
      fr: 'Aucun client en liste d’attente actuellement.',
      amz: 'ⵓⵔ ⵉⵍⵍⵉ ⵓⵎⵙⴰⵖ ⴳ ⵓⴳⴰⵏⵉ.',
      en: 'No clients currently on the waitlist.',
      es: 'No hay clientes en la lista de espera.',
    }),
    statusWaiting: pickLang(lang, { ar: 'في الانتظار', fr: 'En attente', amz: 'ⴳ ⵓⴳⴰⵏⵉ', en: 'Waiting', es: 'En espera' }),
    statusNotified: pickLang(lang, { ar: 'تم التواصل معه', fr: 'Contacté', amz: 'ⵉⵜⵜⵓⵙⵉⵡⵍ', en: 'Contacted', es: 'Contactado' }),
    statusConverted: pickLang(lang, { ar: 'تم الحجز ✓', fr: 'Converti ✓', amz: 'ⵉⵜⵜⵓⵃⵊⵣ ✓', en: 'Booked ✓', es: 'Reservado ✓' }),
    statusCancelled: pickLang(lang, { ar: 'ملغى', fr: 'Annulé', amz: 'ⵉⵜⵜⵓⵙⵔ', en: 'Cancelled', es: 'Cancelado' }),
    waBtn: pickLang(lang, { ar: 'إخبار عبر واتساب', fr: 'Notifier WhatsApp', amz: 'ⴰⵣⵏ ⴳ ⵡⴰⵜⵙⴰⴱ', en: 'Notify WhatsApp', es: 'Avisar WhatsApp' }),
    convertedBtn: pickLang(lang, { ar: 'تم التحويل لحجز', fr: 'Marquer réservé', amz: 'ⵉⵜⵜⵓⵙⵏⴼⵍ ⵉ ⵓⵙⵉⵀⵍ', en: 'Mark Booked', es: 'Convertido a cita' }),
    deleteTitle: pickLang(lang, { ar: 'حذف', fr: 'Supprimer', amz: 'ⴽⴽⵙ', en: 'Delete', es: 'Eliminar' }),
  };

  return (
    <div className="space-y-4 text-xs">
      <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#141720] border border-stone-200 dark:border-zinc-800 shadow-xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
              <ListPlus className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              <span>{ui.title}</span>
            </h3>
            <p className="text-[11px] text-slate-600 dark:text-zinc-400 mt-0.5">{ui.subtitle}</p>
          </div>
          <span className="px-3 py-1 rounded-full bg-blue-50 dark:bg-blue-500/20 border border-blue-300 dark:border-blue-500/40 text-blue-700 dark:text-blue-300 font-bold">
            {ui.waitingBadge(visibleBase.filter((e) => e.status === 'waiting').length)}
          </span>
        </div>

        <ClearableSearchInput
          value={waitlistSearch}
          onChange={setWaitlistSearch}
          placeholder={pickLang(lang, {
            ar: 'بحث بالاسم أو رقم الهاتف (06 / +212) أو الحلاق...',
            fr: 'Rechercher par nom, téléphone ou barbier...',
            amz: 'ⴰⵔⵣⵣⵓ ⵙ ⵢⵉⵙⵎ ⵏⵖ ⵓⵟⵟⵓⵏ...',
            en: 'Search by name, phone or barber...',
            es: 'Buscar por nombre, teléfono o barbero...',
          })}
          className="w-full sm:w-80"
          inputClassName="w-full bg-stone-50 dark:bg-zinc-950 border border-stone-300 dark:border-zinc-800 rounded-xl ps-9 pe-9 py-2 text-xs text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-zinc-500 focus:outline-none focus:border-amber-500"
        />
      </div>

      {visible.length === 0 ? (
        <div className="p-8 text-center rounded-2xl bg-white dark:bg-[#141720] border border-stone-200 dark:border-zinc-800 text-slate-500 dark:text-zinc-400 space-y-2">
          <p>
            {waitlistSearch.trim()
              ? pickLang(lang, {
                  ar: `لا توجد نتائج مطابقة للبحث "${waitlistSearch.trim()}".`,
                  fr: `Aucun résultat pour "${waitlistSearch.trim()}".`,
                  amz: 'ⵓⵔ ⵍⵍⵉⵏ ⵉⵎⵙⴰⵖⵏ ⵉⵎⵙⴰⵙⴰⵏ.',
                  en: `No waitlist entries matching "${waitlistSearch.trim()}".`,
                  es: `Sin resultados para "${waitlistSearch.trim()}".`,
                })
              : ui.empty}
          </p>
          {waitlistSearch.trim() && (
            <button
              type="button"
              onClick={() => setWaitlistSearch('')}
              className="px-3 py-1 rounded-lg bg-stone-100 dark:bg-zinc-800 text-slate-700 dark:text-zinc-200 font-bold text-[11px] cursor-pointer"
            >
              {pickLang(lang, { ar: 'عرض الكل', fr: 'Tout afficher', amz: 'ⵙⴼⵙⵔ ⴰⴽⴽⵯ', en: 'Show All', es: 'Ver todo' })}
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-2.5">
          {visible.map((entry) => {
            const clientWa = formatMoroccanWhatsAppNumber(entry.clientPhone);
            const waText = pickLang(lang, {
              ar: `مرحباً ${entry.clientName}، معك صالون بومليك! توفر الآن مكان شاغر بتاريخ ${entry.date} مع ${entry.barberName} (توقيتك المفضل: ${entry.preferredTime}). هل ترغب في تأكيد الحجز الآن؟`,
              fr: `Bonjour ${entry.clientName}, ici Salon Boumlik ! Un créneau vient de se libérer le ${entry.date} avec ${entry.barberName} (heure souhaitée : ${entry.preferredTime}). Souhaitez-vous confirmer le rendez-vous ?`,
              amz: `Azul ${entry.clientName}, ⵙⴳ ⵙⴰⵍⵓⵏ ⴱⵓⵎⵍⵉⴽ ! ⵉⵍⵍⴰ ⵓⵎⴽⴰⵏ ⴰⵙⵙ ⵏ ${entry.date} ⴷ ${entry.barberName} (${entry.preferredTime}). ⵉⵙ ⵜⵔⵉⴷ ⴰⴷ ⵜⵙⴷⵓⴷ ⴰⵙⵉⵀⵍ ?`,
              en: `Hello ${entry.clientName}, this is Salon Boumlik! A spot just opened on ${entry.date} with ${entry.barberName} (preferred time: ${entry.preferredTime}). Would you like to confirm now?`,
              es: `Hola ${entry.clientName}, te contactamos de Salon Boumlik. Quedó libre una cita el ${entry.date} con ${entry.barberName} (hora: ${entry.preferredTime}). ¿Quieres confirmarla?`,
            });
            return (
              <div
                key={entry.id}
                className="p-4 rounded-2xl bg-white dark:bg-[#141720] border border-stone-200 dark:border-zinc-800 shadow-xs flex flex-wrap items-center justify-between gap-3"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-black text-slate-900 dark:text-white text-sm">{entry.clientName}</span>
                    <span dir="ltr" className="font-mono text-slate-500 dark:text-zinc-400">
                      {entry.clientPhone}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        entry.status === 'waiting'
                          ? 'bg-amber-50 dark:bg-amber-500/20 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-500/40'
                          : entry.status === 'notified'
                          ? 'bg-blue-50 dark:bg-blue-500/20 text-blue-700 dark:text-blue-300 border border-blue-300 dark:border-blue-500/40'
                          : entry.status === 'converted'
                          ? 'bg-emerald-50 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-500/40'
                          : 'bg-stone-100 dark:bg-zinc-800 text-slate-500 dark:text-zinc-400 border border-stone-200 dark:border-zinc-700'
                      }`}
                    >
                      {entry.status === 'waiting'
                        ? ui.statusWaiting
                        : entry.status === 'notified'
                        ? ui.statusNotified
                        : entry.status === 'converted'
                        ? ui.statusConverted
                        : ui.statusCancelled}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-600 dark:text-zinc-300 flex flex-wrap items-center gap-3">
                    <span>✂️ {entry.barberName}</span>
                    <span className="font-mono text-amber-700 dark:text-amber-300">
                      📅 {entry.date} • ⏰ {entry.preferredTime}
                    </span>
                    {entry.servicesSummary && (
                      <span className="text-slate-500 dark:text-zinc-400">({entry.servicesSummary})</span>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <a
                    href={`https://wa.me/${clientWa}?text=${encodeURIComponent(waText)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => updateWaitlistStatus(entry.id, 'notified')}
                    className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[11px] flex items-center gap-1 shadow-xs"
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    <span>{ui.waBtn}</span>
                  </a>

                  {entry.status !== 'converted' && (
                    <button
                      type="button"
                      onClick={() => updateWaitlistStatus(entry.id, 'converted')}
                      className="px-2.5 py-1.5 rounded-xl bg-blue-50 dark:bg-blue-600/20 hover:bg-blue-100 dark:hover:bg-blue-600/30 border border-blue-300 dark:border-blue-500/40 text-blue-700 dark:text-blue-300 font-bold text-[11px] flex items-center gap-1 cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>{ui.convertedBtn}</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => deleteWaitlistEntry(entry.id)}
                    className="p-1.5 rounded-xl bg-stone-100 dark:bg-zinc-800 hover:bg-red-50 dark:hover:bg-red-950 text-slate-500 dark:text-zinc-400 hover:text-red-600 dark:hover:text-red-400 border border-stone-200 dark:border-zinc-700 cursor-pointer"
                    title={ui.deleteTitle}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

/* ============================================================================
 * 5. LIVE QUEUE PANEL (Today's Active Queue in Real Time)
 * ========================================================================== */
function parseSlotToMinutes(timeStr: string): number {
  const match = (timeStr || '').match(/(\d{1,2}):(\d{2})/);
  if (!match) return 24 * 60;
  return Number(match[1]) * 60 + Number(match[2]);
}

function getEffectiveBookingDate(b: AppointmentBooking): string {
  return b.status === 'rescheduled' && b.rescheduledTo?.date
    ? b.rescheduledTo.date
    : b.date;
}

function getEffectiveBookingTime(b: AppointmentBooking): string {
  return b.status === 'rescheduled' && b.rescheduledTo?.time
    ? b.rescheduledTo.time
    : b.timeSlot;
}

function formatQueueDelta(slotMinutes: number, nowMinutes: number, lang: Language): {
  label: string;
  tone: 'now' | 'upcoming' | 'overdue';
} {
  const diff = slotMinutes - nowMinutes;
  if (diff >= -15 && diff <= 20) {
    return {
      label: pickLang(lang, {
        ar: 'الآن · جاهز',
        fr: 'Maintenant · Prêt',
        amz: 'ⴷⵖⵉ · ⵉⵀⵢⵢⴰ',
        en: 'Now · Ready',
        es: 'Ahora · Listo',
      }),
      tone: 'now',
    };
  }
  if (diff > 20) {
    const hrs = Math.floor(diff / 60);
    const mins = diff % 60;
    const text =
      hrs > 0
        ? pickLang(lang, {
            ar: `بعد ${hrs}س ${mins > 0 ? `${mins}د` : ''}`,
            fr: `Dans ${hrs}h ${mins > 0 ? `${mins}m` : ''}`,
            amz: `ⴷⴼⴼⵉⵔ ${hrs}h ${mins > 0 ? `${mins}m` : ''}`,
            en: `In ${hrs}h ${mins > 0 ? `${mins}m` : ''}`,
            es: `En ${hrs}h ${mins > 0 ? `${mins}m` : ''}`,
          })
        : pickLang(lang, {
            ar: `بعد ${mins} دقيقة`,
            fr: `Dans ${mins} min`,
            amz: `ⴷⴼⴼⵉⵔ ${mins} min`,
            en: `In ${mins} min`,
            es: `En ${mins} min`,
          });
    return { label: text.trim(), tone: 'upcoming' };
  }
  const lateMins = Math.abs(diff);
  const hrs = Math.floor(lateMins / 60);
  const mins = lateMins % 60;
  const text =
    hrs > 0
      ? pickLang(lang, {
          ar: `تجاوز بـ ${hrs}س ${mins > 0 ? `${mins}د` : ''}`,
          fr: `En retard de ${hrs}h ${mins > 0 ? `${mins}m` : ''}`,
          amz: `ⵉⵣⵔⵉ ${hrs}h ${mins > 0 ? `${mins}m` : ''}`,
          en: `${hrs}h ${mins > 0 ? `${mins}m ` : ''}overdue`,
          es: `Retraso ${hrs}h ${mins > 0 ? `${mins}m` : ''}`,
        })
      : pickLang(lang, {
          ar: `منذ ${lateMins} دقيقة`,
          fr: `Il y a ${lateMins} min`,
          amz: `ⵣⵉ ${lateMins} min`,
          en: `${lateMins}m ago`,
          es: `Hace ${lateMins} min`,
        });
  return { label: text.trim(), tone: 'overdue' };
}

export function getLiveQueueBookings(
  bookings: AppointmentBooking[],
  todayStr: string,
  role: StaffRole,
  ownBarberId: string,
  barberFilter: string = 'all',
  nowMinutes?: number
): AppointmentBooking[] {
  const ACTIVE_QUEUE_STATUSES = new Set([
    'pending',
    'flexible_pending',
    'pending_quote',
    'confirmed',
    'rescheduled',
  ]);

  const effectiveNowMin =
    nowMinutes !== undefined
      ? nowMinutes
      : (() => {
          const d = new Date();
          return d.getHours() * 60 + d.getMinutes();
        })();

  return bookings
    .filter((b) => {
      if (!ACTIVE_QUEUE_STATUSES.has(b.status)) return false;
      if (getEffectiveBookingDate(b) !== todayStr) return false;

      const effTime = getEffectiveBookingTime(b).trim();
      if (effTime !== 'FLEXIBLE') {
        const startMin = parseSlotToMinutes(effTime);
        if (startMin < 24 * 60) {
          const dur = Math.max(30, Number(b.totalDurationMinutes) || 60);
          if (startMin + dur < effectiveNowMin) return false;
        }
      }

      if (role === 'barber') {
        const matchesSelf =
          b.barberId === ownBarberId ||
          b.barberName.toLowerCase().includes(ownBarberId.split('-')[0]);
        if (!matchesSelf) return false;
      } else if (barberFilter !== 'all') {
        const matchesFilter =
          b.barberId === barberFilter ||
          b.barberName.toLowerCase().includes(barberFilter.split('-')[0]);
        if (!matchesFilter) return false;
      }

      return true;
    })
    .sort((a, b) => {
      const minA = parseSlotToMinutes(getEffectiveBookingTime(a));
      const minB = parseSlotToMinutes(getEffectiveBookingTime(b));
      if (minA !== minB) return minA - minB;
      // Confirmed takes priority over pending in same time slot, then earliest created
      if (a.status !== b.status) {
        if (a.status === 'confirmed') return -1;
        if (b.status === 'confirmed') return 1;
      }
      return safeCompareAsc(a.createdAt, b.createdAt);
    });
}

export const LiveQueuePanel: React.FC<{
  bookings: AppointmentBooking[];
  crmMap: Record<string, CrmClientProfile>;
  todayStr: string;
  role: StaffRole;
  ownBarberId: string;
  busyId: string | null;
  onConfirm: (bookingId: string) => void;
  onMarkCompleted: (booking: AppointmentBooking) => void;
  onQuickCancel: (booking: AppointmentBooking) => void;
  onOpenClientTracking?: (query: string) => void;
  onShowClientQr: (client: ClientQrTarget) => void;
  lateBusyId?: string | null;
  onPostponeLateToNearest?: (booking: AppointmentBooking) => void;
  onMoveLateToWaitlist?: (booking: AppointmentBooking) => void;
}> = ({
  bookings,
  crmMap,
  todayStr,
  role,
  ownBarberId,
  busyId,
  onConfirm,
  onMarkCompleted,
  onQuickCancel,
  onOpenClientTracking,
  onShowClientQr,
  lateBusyId,
  onPostponeLateToNearest,
  onMoveLateToWaitlist,
}) => {
  const { lang } = useLanguage();
  const roster = useBarberRoster();
  const profilesMap = useBarberProfiles();
  const mergedBarbers = getMergedBarbers(profilesMap, roster);
  const [barberFilter, setBarberFilter] = useState<string>('all');
  const [queueSearch, setQueueSearch] = useState<string>('');
  const [nowDate, setNowDate] = useState<Date>(() => new Date());

  useEffect(() => {
    const timer = setInterval(() => setNowDate(new Date()), 30000);
    return () => clearInterval(timer);
  }, []);

  const nowMinutes = nowDate.getHours() * 60 + nowDate.getMinutes();
  const nowTimeLabel = `${String(nowDate.getHours()).padStart(2, '0')}:${String(
    nowDate.getMinutes()
  ).padStart(2, '0')}`;

  const allQueueItems = getLiveQueueBookings(
    bookings,
    todayStr,
    role,
    ownBarberId,
    barberFilter
  );
  const queueItems = !queueSearch.trim()
    ? allQueueItems
    : allQueueItems.filter((b) =>
        matchesClientSearch(queueSearch, {
          names: [b.clientName, b.barberName],
          phones: [b.clientPhone],
          extraTexts: [b.ticketNumber, b.notes, b.clientNotes],
        })
      );

  const completedTodayCount = bookings.filter((b) => {
    if (b.status !== 'completed') return false;
    if (getEffectiveBookingDate(b) !== todayStr) return false;
    if (role === 'barber') {
      return (
        b.barberId === ownBarberId ||
        b.barberName.toLowerCase().includes(ownBarberId.split('-')[0])
      );
    }
    if (barberFilter !== 'all') {
      return (
        b.barberId === barberFilter ||
        b.barberName.toLowerCase().includes(barberFilter.split('-')[0])
      );
    }
    return true;
  }).length;

  const nextInLine =
    queueItems.find((b) => parseSlotToMinutes(getEffectiveBookingTime(b)) >= nowMinutes - 20) ||
    queueItems[0] ||
    null;

  const getBarberColor = (b: AppointmentBooking) =>
    b.barberColor || mergedBarbers.find((m) => m.id === b.barberId)?.themeColor || '#D97706';

  const ui = {
    title: pickLang(lang, {
      ar: 'الطابور المباشر لليوم (Live Queue)',
      fr: 'File d’Attente en Direct (Live Queue)',
      amz: 'ⵜⴰⵍⴳⴰⵎⵜ ⵜⵓⵙⵔⵉⴷⵜ ⵏ ⴰⵙⵙ ⴰ',
      en: "Today's Live Queue",
      es: 'Cola en Vivo de Hoy',
    }),
    subtitle: pickLang(lang, {
      ar: 'قائمة فورية مرتبة زمنياً لجميع المواعيد النشطة اليوم لمعرفة الزبون التالي في الدور بنظرة واحدة.',
      fr: 'Liste chronologique en temps réel de tous les rendez-vous actifs du jour.',
      amz: 'ⵜⴰⵍⴳⴰⵎⵜ ⵉⵜⵜⵓⵙⵎⴰⵢⵏⵓⵏ ⵉ ⵎⴰⵕⵕⴰ ⵉⵙⵉⵀⴰⵍ ⵏ ⴰⵙⵙ ⴰ.',
      en: 'Chronological real-time list of active appointments today to spot who is next.',
      es: 'Lista en tiempo real de todas las citas activas de hoy por orden horario.',
    }),
    currTime: pickLang(lang, { ar: 'الوقت الحالي:', fr: 'Heure actuelle :', amz: 'ⵜⴰⵙⵔⴰⴳⵜ:', en: 'Current time:', es: 'Hora actual:' }),
    waitingLbl: pickLang(lang, { ar: 'في الانتظار:', fr: 'En attente :', amz: 'ⴳ ⵓⴳⴰⵏⵉ:', en: 'Waiting:', es: 'En espera:' }),
    doneTodayLbl: pickLang(lang, { ar: 'منجز اليوم:', fr: 'Terminés auj. :', amz: 'ⵉⵜⵜⵓⴳⴰⵏ ⴰⵙⵙ ⴰ:', en: 'Done today:', es: 'Hechos hoy:' }),
    allBarbers: pickLang(lang, { ar: 'جميع الحلاقين', fr: 'Tous les barbiers', amz: 'ⵎⴰⵕⵕⴰ ⵉⵎⴽⵔⴰⴹⵏ', en: 'All Barbers', es: 'Todos' }),
    nextInLineBadge: pickLang(lang, { ar: 'التالي في الدور · Next in Line', fr: 'Client suivant · Next in Line', amz: 'ⴰⵎⵙⴰⵖ ⴷ ⵉⴷⴷⴰⵏ', en: 'Next in Line', es: 'Siguiente en turno' }),
    priorityFull: pickLang(lang, { ar: '· أولوية تفادي الانتظار', fr: '· Priorité Coupe-File', amz: '· ⴰⵣⵡⴰⵔ ⵡⴰⵔ ⴰⴳⴰⵏⵉ', en: '· Queue Priority', es: '· Prioridad' }),
    priorityShort: pickLang(lang, { ar: '· أولوية', fr: '· Priorité', amz: '· ⴰⵣⵡⴰⵔ', en: '· Priority', es: '· Prioridad' }),
    defaultService: pickLang(lang, { ar: 'حلاقة وعناية', fr: 'Coiffure & soins', amz: 'ⴰⵙⵙⴼⵔⵓ ⴷ ⵓⵎⴽⵔⴰⴹ', en: 'Haircut & Grooming', es: 'Corte y cuidado' }),
    confirmBtn: pickLang(lang, { ar: 'تأكيد', fr: 'Confirmer', amz: 'ⵙⵙⴷⵓ', en: 'Confirm', es: 'Confirmar' }),
    attendanceBtn: pickLang(lang, { ar: 'تأكيد الحضور', fr: 'Valider présence', amz: 'ⵙⵙⴷⵓ ⴰⵡⵡⴰⴹ', en: 'Confirm Arrival', es: 'Confirmar llegada' }),
    presentBtn: pickLang(lang, { ar: 'حضر', fr: 'Présent', amz: 'ⵉⵡⵡⴹ', en: 'Attended', es: 'Asistió' }),
    cancelBtn: pickLang(lang, { ar: 'إلغاء', fr: 'Annuler', amz: 'ⵙⵔ', en: 'Cancel', es: 'Cancelar' }),
    nearestSlotBtn: pickLang(lang, {
      ar: 'تأجيل لأقرب وقت متاح',
      fr: 'Décaler au plus tôt',
      amz: 'ⵙⵏⴼⵍ ⵉ ⵡⴰⴽⵓⴷ ⴰⵎⵣⵡⴰⵔⵓ',
      en: 'Move to Nearest Slot',
      es: 'Mover al hueco más cercano',
    }),
    moveToWaitlistBtn: pickLang(lang, {
      ar: 'تحويل للطابور',
      fr: 'Mettre en attente',
      amz: 'ⵙⵙⵉⴷ ⵉ ⵜⴰⵍⴳⴰⵎⵜ',
      en: 'Move to Queue',
      es: 'Pasar a espera',
    }),
    trackBtn: pickLang(lang, { ar: 'تتبع', fr: 'Suivre', amz: 'ⴹⴼⵕ', en: 'Track', es: 'Seguir' }),
    emptyTitle: pickLang(lang, {
      ar: `لا توجد مواعيد نشطة في الطابور المباشر لليوم (${todayStr})`,
      fr: `Aucun rendez-vous actif dans la file d’aujourd’hui (${todayStr})`,
      amz: `ⵓⵔ ⵍⵍⵉⵏ ⵉⵙⵉⵀⴰⵍ ⴰⵙⵙ ⴰ (${todayStr})`,
      en: `No active appointments in today's queue (${todayStr})`,
      es: `No hay citas activas en la cola de hoy (${todayStr})`,
    }),
    emptySub: pickLang(lang, {
      ar: 'ستظهر أي حجوزات جديدة أو قادمة لهذا اليوم هنا تلقائياً ومباشرة.',
      fr: 'Toute nouvelle réservation pour aujourd’hui apparaîtra ici en temps réel.',
      amz: 'ⴽⵓ ⴰⵙⵉⵀⵍ ⴰⵎⴰⵢⵏⵓ ⵉ ⴰⵙⵙ ⴰ ⵔⴰⴷ ⵉⴱⴰⵏ ⴷⴰ.',
      en: 'Any new or upcoming appointments for today will appear here automatically.',
      es: 'Las nuevas reservas para hoy aparecerán aquí automáticamente.',
    }),
    statusConfirmed: pickLang(lang, { ar: 'مؤكد', fr: 'Confirmé', amz: 'ⵉⵜⵜⵓⵙⴷⵓ', en: 'Confirmed', es: 'Confirmada' }),
    statusRescheduled: pickLang(lang, { ar: 'معدل', fr: 'Reporté', amz: 'ⵉⵜⵜⵓⵙⵏⴼⵍ', en: 'Rescheduled', es: 'Reprogramada' }),
    statusPending: pickLang(lang, { ar: 'معلق', fr: 'En attente', amz: 'ⵉⵜⵜⵓⴳⴰⵏⵉ', en: 'Pending', es: 'Pendiente' }),
  };

  return (
    <div className="space-y-4 text-xs">
      {/* Compact Header */}
      <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#141720] border border-stone-200 dark:border-zinc-800 shadow-xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
              <Users className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              <span>{ui.title}</span>
            </h3>
            <p className="text-[11px] text-slate-600 dark:text-zinc-400 mt-0.5">{ui.subtitle}</p>
          </div>

          <div className="flex flex-wrap items-center gap-3 font-mono tabular-nums text-[11px]">
            <span className="text-slate-600 dark:text-zinc-400">
              {ui.currTime} <strong className="text-slate-900 dark:text-white">{nowTimeLabel}</strong>
            </span>
            <span className="text-stone-300 dark:text-zinc-600" aria-hidden="true">·</span>
            <span className="text-emerald-700 dark:text-emerald-400 font-bold">
              {ui.waitingLbl} {queueItems.length}
            </span>
            <span className="text-stone-300 dark:text-zinc-600" aria-hidden="true">·</span>
            <span className="text-slate-700 dark:text-zinc-300">
              {ui.doneTodayLbl} {completedTodayCount}
            </span>
          </div>
        </div>

        {role === 'master' && (
          <div className="pt-2.5 border-t border-stone-200 dark:border-zinc-800 flex items-center gap-1.5 overflow-x-auto">
            <button
              type="button"
              onClick={() => setBarberFilter('all')}
              className={`px-3 py-1.5 rounded-lg text-[11px] font-bold whitespace-nowrap transition-colors cursor-pointer ${
                barberFilter === 'all'
                  ? 'bg-slate-900 dark:bg-zinc-200 text-white dark:text-black'
                  : 'bg-stone-100 dark:bg-zinc-950 text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white border border-stone-200 dark:border-zinc-800'
              }`}
            >
              {ui.allBarbers} ({getLiveQueueBookings(bookings, todayStr, 'master', 'all', 'all').length})
            </button>
            {mergedBarbers.map((member) => {
              const count = getLiveQueueBookings(
                bookings,
                todayStr,
                'master',
                'all',
                member.id
              ).length;
              const active = barberFilter === member.id;
              const color = member.themeColor || '#D97706';
              return (
                <button
                  key={member.id}
                  type="button"
                  onClick={() => setBarberFilter(member.id)}
                  className={`px-3 py-1.5 rounded-lg text-[11px] font-bold whitespace-nowrap flex items-center gap-1.5 border transition-colors cursor-pointer ${
                    active
                      ? 'text-white'
                      : 'bg-stone-100 dark:bg-zinc-950 text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white border-stone-200 dark:border-zinc-800'
                  }`}
                  style={{
                    backgroundColor: active ? color : undefined,
                    borderColor: active ? color : undefined,
                  }}
                >
                  <span
                    className="w-2 h-2 rounded-full flex-shrink-0"
                    style={{ backgroundColor: active ? '#FFFFFF' : color }}
                  />
                  <span>{member.name[lang] || member.name.ar || member.name.fr}</span>
                  <span className="font-mono opacity-80">({count})</span>
                </button>
              );
            })}
          </div>
        )}

        <ClearableSearchInput
          value={queueSearch}
          onChange={setQueueSearch}
          placeholder={pickLang(lang, {
            ar: 'بحث في الطابور بالاسم أو رقم الهاتف أو التذكرة #SB...',
            fr: 'Rechercher dans la file par nom, téléphone ou #SB...',
            amz: 'ⴰⵔⵣⵣⵓ ⴳ ⵜⴰⵍⴳⴰⵎⵜ ⵙ ⵢⵉⵙⵎ ⵏⵖ ⵓⵟⵟⵓⵏ...',
            en: 'Search queue by name, phone or #SB...',
            es: 'Buscar en la cola por nombre, teléfono o #SB...',
          })}
          className="w-full sm:w-80"
          inputClassName="w-full bg-stone-50 dark:bg-zinc-950 border border-stone-300 dark:border-zinc-800 rounded-xl ps-9 pe-9 py-2 text-xs text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-zinc-500 focus:outline-none focus:border-amber-500"
        />
      </div>

      {/* Next In Line Spotlight */}
      {nextInLine && (() => {
        const effTime = getEffectiveBookingTime(nextInLine);
        const slotMins = parseSlotToMinutes(effTime);
        const delta = formatQueueDelta(slotMins, nowMinutes, lang);
        const bColor = getBarberColor(nextInLine);
        const crm = crmMap[getCrmDocId(nextInLine.clientPhone)];
        const isPriority = /تفادي الانتظار|Coupe-File|Queue Avoidance/i.test(
          nextInLine.notes || ''
        );

        return (
          <div className="p-4 sm:p-5 rounded-2xl bg-emerald-50/70 dark:bg-[#141720] border border-emerald-300 dark:border-emerald-500/40 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-1 min-w-0">
              <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
                <span>{ui.nextInLineBadge}</span>
                <span className="text-stone-400 dark:text-zinc-600" aria-hidden="true">·</span>
                <span className="font-mono tabular-nums text-slate-900 dark:text-white">{effTime}</span>
                <span className="text-stone-400 dark:text-zinc-600" aria-hidden="true">·</span>
                <span className="font-mono tabular-nums text-amber-700 dark:text-amber-300">{delta.label}</span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <span className="text-base font-black text-slate-900 dark:text-white truncate">
                  {nextInLine.clientName}
                </span>
                {crm?.isVip && (
                  <span className="text-xs font-bold text-amber-700 dark:text-amber-300">· VIP</span>
                )}
                {isPriority && (
                  <span className="text-[11px] font-bold text-cyan-700 dark:text-cyan-300">
                    {ui.priorityFull}
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-600 dark:text-zinc-400">
                <span className="font-mono text-slate-800 dark:text-zinc-200">{nextInLine.ticketNumber}</span>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1 text-slate-800 dark:text-zinc-200 font-semibold">
                  <span
                    className="w-2 h-2 rounded-full flex-shrink-0"
                    style={{ backgroundColor: bColor }}
                  />
                  {nextInLine.barberName}
                </span>
                <span aria-hidden="true">·</span>
                <span className="truncate max-w-xs">
                  {(nextInLine.cartItemsSummary || []).map((i) => i.name).join(' · ') ||
                    ui.defaultService}
                </span>
              </div>
              {nextInLine.clientNotes && (
                <div className="text-[11px] text-amber-700 dark:text-amber-300 font-medium truncate max-w-xl">
                  📝 {nextInLine.clientNotes}
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-1.5 flex-shrink-0">
              {nextInLine.status === 'pending' && (
                <button
                  type="button"
                  onClick={() => onConfirm(nextInLine.id)}
                  className="min-h-[40px] px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs flex items-center gap-1 cursor-pointer"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>{ui.confirmBtn}</span>
                </button>
              )}

              <button
                type="button"
                disabled={busyId === nextInLine.id}
                onClick={() => onMarkCompleted(nextInLine)}
                className="min-h-[40px] px-3.5 py-1.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-black text-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {busyId === nextInLine.id ? (
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Award className="w-3.5 h-3.5" />
                )}
                <span>{ui.attendanceBtn}</span>
              </button>

              {onOpenClientTracking && (
                <button
                  type="button"
                  onClick={() => onOpenClientTracking(nextInLine.clientPhone)}
                  className="min-h-[40px] px-3 py-1.5 rounded-xl bg-white dark:bg-zinc-800 hover:bg-stone-100 dark:hover:bg-zinc-700 border border-stone-300 dark:border-zinc-700 text-slate-800 dark:text-zinc-100 font-bold text-xs flex items-center gap-1 cursor-pointer"
                >
                  <ExternalLink className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                  <span>{ui.trackBtn}</span>
                </button>
              )}
            </div>
          </div>
        );
      })()}

      {/* Compact Queue List */}
      {queueItems.length === 0 ? (
        <div className="p-10 text-center rounded-2xl bg-white dark:bg-[#141720] border border-stone-200 dark:border-zinc-800 space-y-2">
          <Clock className="w-8 h-8 text-slate-400 dark:text-zinc-600 mx-auto" />
          <p className="text-sm font-bold text-slate-700 dark:text-zinc-300">
            {queueSearch.trim()
              ? pickLang(lang, {
                  ar: `لا توجد مواعيد مطابقة للبحث "${queueSearch.trim()}".`,
                  fr: `Aucun rendez-vous correspondant à "${queueSearch.trim()}".`,
                  amz: 'ⵓⵔ ⵍⵍⵉⵏ ⵉⵙⵉⵀⴰⵔⵏ ⵉⵎⵙⴰⵙⴰⵏ.',
                  en: `No queue entries matching "${queueSearch.trim()}".`,
                  es: `Sin citas que coincidan con "${queueSearch.trim()}".`,
                })
              : ui.emptyTitle}
          </p>
          {queueSearch.trim() ? (
            <button
              type="button"
              onClick={() => setQueueSearch('')}
              className="px-3 py-1 rounded-lg bg-stone-100 dark:bg-zinc-800 text-slate-700 dark:text-zinc-200 font-bold text-[11px] cursor-pointer"
            >
              {pickLang(lang, { ar: 'عرض الكل', fr: 'Tout afficher', amz: 'ⵙⴼⵙⵔ ⴰⴽⴽⵯ', en: 'Show All', es: 'Ver todo' })}
            </button>
          ) : (
            <p className="text-[11px] text-slate-500 dark:text-zinc-500">{ui.emptySub}</p>
          )}
        </div>
      ) : (
        <div className="rounded-2xl bg-white dark:bg-[#141720] border border-stone-200 dark:border-zinc-800 shadow-xs overflow-hidden divide-y divide-stone-200 dark:divide-zinc-800/80">
          {queueItems.map((booking, index) => {
            const effTime = getEffectiveBookingTime(booking);
            const slotMins = parseSlotToMinutes(effTime);
            const delta = formatQueueDelta(slotMins, nowMinutes, lang);
            const isNext = nextInLine?.id === booking.id;
            const barberColor = getBarberColor(booking);
            const crm = crmMap[getCrmDocId(booking.clientPhone)];
            const isPriority = /تفادي الانتظار|Coupe-File|Queue Avoidance/i.test(
              booking.notes || ''
            );
            const servicesLabel =
              (booking.cartItemsSummary || []).map((s) => s.name).join(' · ') ||
              ui.defaultService;

            return (
              <div
                key={booking.id}
                className={`p-3 sm:px-4 flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 transition-colors ${
                  isNext
                    ? 'bg-emerald-50/60 dark:bg-emerald-950/20'
                    : 'hover:bg-stone-50 dark:hover:bg-zinc-800/40'
                }`}
              >
                <div className="flex items-start sm:items-center gap-3 min-w-0 flex-1">
                  <div className="flex items-center gap-2 flex-shrink-0">
                    <span
                      className={`w-7 h-7 rounded-lg font-mono font-black text-xs tabular-nums flex items-center justify-center border ${
                        isNext
                          ? 'bg-emerald-600 text-white border-emerald-500'
                          : 'bg-stone-100 dark:bg-zinc-950 text-slate-700 dark:text-zinc-300 border-stone-300 dark:border-zinc-800'
                      }`}
                    >
                      #{index + 1}
                    </span>
                    <div className="text-start min-w-[60px]">
                      <div className="font-mono font-black text-sm text-slate-900 dark:text-white tabular-nums">
                        {effTime}
                      </div>
                      <div
                        className={`text-[10px] font-mono tabular-nums ${
                          delta.tone === 'now'
                            ? 'text-emerald-700 dark:text-emerald-400 font-bold'
                            : delta.tone === 'overdue'
                            ? 'text-orange-600 dark:text-orange-400'
                            : 'text-slate-500 dark:text-zinc-400'
                        }`}
                      >
                        {delta.label}
                      </div>
                    </div>
                  </div>

                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-1.5 text-xs">
                      <span className="font-black text-slate-900 dark:text-white truncate">
                        {booking.clientName}
                      </span>
                      {crm?.isVip && (
                        <span className="text-[11px] font-bold text-amber-700 dark:text-amber-300">· VIP</span>
                      )}
                      {isPriority && (
                        <span className="text-[10px] font-bold text-cyan-700 dark:text-cyan-300">
                          {ui.priorityShort}
                        </span>
                      )}
                      <span className="text-stone-400 dark:text-zinc-600" aria-hidden="true">·</span>
                      <span className="font-mono text-[11px] text-slate-500 dark:text-zinc-400">
                        {booking.ticketNumber}
                      </span>
                      <span className="text-stone-400 dark:text-zinc-600" aria-hidden="true">·</span>
                      <span
                        className={`text-[11px] font-bold ${
                          booking.status === 'confirmed'
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : booking.status === 'rescheduled'
                            ? 'text-blue-700 dark:text-blue-400'
                            : 'text-amber-700 dark:text-amber-400'
                        }`}
                      >
                        {booking.status === 'confirmed'
                          ? ui.statusConfirmed
                          : booking.status === 'rescheduled'
                          ? ui.statusRescheduled
                          : ui.statusPending}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-600 dark:text-zinc-400">
                      <span className="inline-flex items-center gap-1 text-slate-700 dark:text-zinc-300 font-semibold flex-shrink-0">
                        <span
                          className="w-2 h-2 rounded-full flex-shrink-0"
                          style={{ backgroundColor: barberColor }}
                        />
                        {booking.barberName}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="truncate max-w-md">{servicesLabel}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono font-bold text-amber-700 dark:text-amber-300 tabular-nums">
                        {booking.finalTotalMAD} MAD
                      </span>
                    </div>
                    {booking.clientNotes && (
                      <div className="text-[11px] text-amber-700 dark:text-amber-300/95 truncate max-w-xl">
                        📝 {booking.clientNotes}
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 flex-shrink-0">
                  {booking.status === 'pending' && (
                    <button
                      type="button"
                      disabled={busyId === booking.id}
                      onClick={() => onConfirm(booking.id)}
                      className="min-h-[36px] px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer disabled:opacity-50"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>{ui.confirmBtn}</span>
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={busyId === booking.id}
                    onClick={() => onMarkCompleted(booking)}
                    className="min-h-[36px] px-2.5 py-1 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer disabled:opacity-50"
                  >
                    {busyId === booking.id ? (
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Award className="w-3.5 h-3.5" />
                    )}
                    <span>{ui.presentBtn}</span>
                  </button>

                  <button
                    type="button"
                    disabled={busyId === booking.id}
                    onClick={() => onQuickCancel(booking)}
                    className="min-h-[36px] px-2.5 py-1 rounded-lg bg-red-50 hover:bg-red-600 border border-red-300 dark:bg-red-950/70 dark:hover:bg-red-600 dark:border-red-500/40 text-red-700 dark:text-red-200 hover:text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer disabled:opacity-50"
                  >
                    <XCircle className="w-3.5 h-3.5" />
                    <span>{ui.cancelBtn}</span>
                  </button>

                  {onPostponeLateToNearest && (
                    <button
                      type="button"
                      disabled={lateBusyId === booking.id}
                      onClick={() => onPostponeLateToNearest(booking)}
                      className="min-h-[36px] px-2.5 py-1 rounded-lg bg-amber-50 dark:bg-amber-500/15 hover:bg-amber-100 dark:hover:bg-amber-500/25 border border-amber-300 dark:border-amber-500/40 text-amber-800 dark:text-amber-200 text-[11px] font-bold flex items-center gap-1 cursor-pointer disabled:opacity-50"
                    >
                      <Clock3 className="w-3.5 h-3.5" />
                      <span>{ui.nearestSlotBtn}</span>
                    </button>
                  )}

                  {onMoveLateToWaitlist && (
                    <button
                      type="button"
                      disabled={lateBusyId === booking.id}
                      onClick={() => onMoveLateToWaitlist(booking)}
                      className="min-h-[36px] px-2.5 py-1 rounded-lg bg-sky-50 dark:bg-sky-500/15 hover:bg-sky-100 dark:hover:bg-sky-500/25 border border-sky-300 dark:border-sky-500/40 text-sky-800 dark:text-sky-200 text-[11px] font-bold flex items-center gap-1 cursor-pointer disabled:opacity-50"
                    >
                      <ListPlus className="w-3.5 h-3.5" />
                      <span>{ui.moveToWaitlistBtn}</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() =>
                      onShowClientQr({
                        id: getCrmDocId(booking.clientPhone),
                        clientName: booking.clientName,
                        phoneDisplay: booking.clientPhone,
                        normalizedPhone: normalizeMoroccanPhoneDigits(booking.clientPhone),
                        verifiedVisits: crm?.verifiedVisits ?? 0,
                        isVip: crm?.isVip,
                        isBanned: crm?.isBanned,
                      })
                    }
                    className="min-h-[36px] px-2 py-1 rounded-lg bg-amber-50 dark:bg-amber-500/15 hover:bg-amber-100 dark:hover:bg-amber-500/25 border border-amber-300 dark:border-amber-500/40 text-amber-800 dark:text-amber-300 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                  >
                    <QrCode className="w-3.5 h-3.5" />
                  </button>

                  {onOpenClientTracking && (
                    <button
                      type="button"
                      onClick={() => onOpenClientTracking(booking.clientPhone)}
                      className="min-h-[36px] px-2 py-1 rounded-lg bg-stone-100 dark:bg-zinc-800 hover:bg-stone-200 dark:hover:bg-zinc-700 border border-stone-300 dark:border-zinc-700 text-slate-700 dark:text-zinc-200 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                    >
                      <ExternalLink className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

/* ============================================================================
 * 6. DAILY COMPLETED REVENUE HELPER (Based on Booking Wizard Services)
 * ========================================================================== */
export interface DailyCompletedRevenueSummary {
  servicesRevenueMAD: number;
  netCollectedMAD: number;
  completedCount: number;
  servicesCount: number;
  topServices: { name: string; count: number; revenue: number }[];
}

export function computeDailyCompletedRevenue(
  bookings: AppointmentBooking[],
  todayStr: string,
  role: StaffRole,
  ownBarberId: string
): DailyCompletedRevenueSummary {
  const completedToday = bookings.filter((b) => {
    if (b.status !== 'completed') return false;
    const effectiveDate = b.rescheduledTo?.date || b.date;
    if (effectiveDate !== todayStr) return false;

    if (role === 'barber') {
      return (
        b.barberId === ownBarberId ||
        b.barberName.toLowerCase().includes(ownBarberId.split('-')[0])
      );
    }
    return true;
  });

  let servicesRevenueMAD = 0;
  let netCollectedMAD = 0;
  let servicesCount = 0;
  const serviceMap = new Map<string, { name: string; count: number; revenue: number }>();

  for (const booking of completedToday) {
    const cartItems = booking.cartItemsSummary || [];
    let bookingServicesSum = 0;

    if (cartItems.length > 0) {
      for (const item of cartItems) {
        const itemPrice = Number(item.finalPrice) || 0;
        bookingServicesSum += itemPrice;
        servicesCount += 1;

        const key = item.name || item.serviceId;
        const existing = serviceMap.get(key) || { name: key, count: 0, revenue: 0 };
        existing.count += 1;
        existing.revenue += itemPrice;
        serviceMap.set(key, existing);
      }
    } else if ((booking.services || []).length > 0) {
      for (const srv of booking.services) {
        const srvPrice = Number(srv.basePrice) || 0;
        bookingServicesSum += srvPrice;
        servicesCount += 1;

        const key = srv.name?.ar || srv.name?.fr || srv.id;
        const existing = serviceMap.get(key) || { name: key, count: 0, revenue: 0 };
        existing.count += 1;
        existing.revenue += srvPrice;
        serviceMap.set(key, existing);
      }
    } else {
      bookingServicesSum = Number(booking.finalTotalMAD) || 0;
    }

    servicesRevenueMAD += bookingServicesSum;
    netCollectedMAD +=
      booking.finalTotalMAD !== undefined
        ? Number(booking.finalTotalMAD) || 0
        : bookingServicesSum;
  }

  const topServices = Array.from(serviceMap.values()).sort(
    (a, b) => b.revenue - a.revenue || b.count - a.count
  );

  return {
    servicesRevenueMAD,
    netCollectedMAD,
    completedCount: completedToday.length,
    servicesCount,
    topServices,
  };
}


