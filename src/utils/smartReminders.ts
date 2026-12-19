import { AppointmentBooking, CrmClientProfile, Language } from '../types';
import { normalizeMoroccanPhoneDigits } from './bookingStore';
import { formatMoroccanWhatsAppNumber } from './whatsappAutomation';
import { parseClientRewardDecision, ClientRewardDecisionInfo } from './crmStore';
import { computeClientPointsSummary } from './loyaltyEngine';
import { pickLang } from './i18n';

export interface CanonicalBarberRef {
  id: string;
  nameAr: string;
  nameFr: string;
  shortSlug: string;
}

export const CANONICAL_SALON_BARBERS: CanonicalBarberRef[] = [
  { id: 'hassan', nameAr: 'حسن ايت بومليك', nameFr: 'Hassan Ait Boumlik', shortSlug: 'hassan' },
  { id: 'hamza', nameAr: 'حمزة ايت بومليك', nameFr: 'Hamza Ait Boumlik', shortSlug: 'hamza' },
  { id: 'anouar-arif', nameAr: 'انور عريف', nameFr: 'Anouar Arif', shortSlug: 'anouar' },
  { id: 'lahcen-lhanz', nameAr: 'لحسن الهنز', nameFr: 'Lahcen El Hanz', shortSlug: 'lahcen' },
];

export function resolveCanonicalBarberName(
  barberId?: string,
  barberName?: string
): CanonicalBarberRef {
  const idClean = String(barberId || '').toLowerCase().trim();
  const nameClean = String(barberName || '').toLowerCase().trim();

  if (idClean.includes('hamza') || nameClean.includes('حمزة') || nameClean.includes('حمزه') || nameClean.includes('hamza')) {
    return CANONICAL_SALON_BARBERS[1];
  }
  if (idClean.includes('anouar') || nameClean.includes('انور') || nameClean.includes('أنور') || nameClean.includes('anouar')) {
    return CANONICAL_SALON_BARBERS[2];
  }
  if (idClean.includes('lahcen') || nameClean.includes('لحسن') || nameClean.includes('lahcen')) {
    return CANONICAL_SALON_BARBERS[3];
  }
  return CANONICAL_SALON_BARBERS[0];
}

function parseBookingDateTime(dateStr: string, timeSlot: string): Date | null {
  try {
    const parts = String(dateStr || '').split('-').map(Number);
    if (parts.length !== 3 || !parts[0] || !parts[1] || !parts[2]) return null;
    const tParts = String(timeSlot || '09:00').split(':').map(Number);
    const hours = Number.isFinite(tParts[0]) ? tParts[0] : 9;
    const mins = Number.isFinite(tParts[1]) ? tParts[1] : 0;
    return new Date(parts[0], parts[1] - 1, parts[2], hours, mins, 0);
  } catch {
    return null;
  }
}

export interface UpcomingReminderItem {
  booking: AppointmentBooking;
  minutesUntil: number;
  hoursUntil: number;
  urgency: 'soon' | 'today' | 'tomorrow' | 'upcoming';
  preferredBarber: CanonicalBarberRef;
  whatsappUrl: string | null;
}

export interface InactiveClientReminderItem {
  key: string;
  clientName: string;
  phoneDisplay: string;
  normalizedPhone: string;
  lastVisitDate: string;
  daysInactive: number;
  visitsCount: number;
  loyaltyPoints: number;
  rewardDecision: ClientRewardDecisionInfo;
  preferredBarber: CanonicalBarberRef;
  bookingUrl: string;
  whatsappUrl: string | null;
}

export function buildPreAppointmentWhatsAppUrl(params: {
  clientPhone: string;
  clientName: string;
  barberName: string;
  date: string;
  timeSlot: string;
  ticketNumber: string;
  lang?: Language;
}): string | null {
  const digits = String(params.clientPhone || '').replace(/\D/g, '');
  if (digits.length < 8) return null;
  const waPhone = formatMoroccanWhatsAppNumber(params.clientPhone);
  const targetLang: Language = params.lang || 'ar';

  const msg = pickLang(targetLang, {
    ar: `السلام عليكم ${params.clientName} 👋\nتذكير لطيف بموعدك القادم في صالون بومليك (تارودانت):\n• الحلاق: ${params.barberName}\n• التاريخ: ${params.date}\n• التوقيت: ${params.timeSlot}\n• رقم التذكرة: ${params.ticketNumber}\nمرحباً بك! للتأكيد أو أي تغيير يمكنك مراسلتنا هنا.`,
    fr: `Bonjour ${params.clientName} 👋\nPetit rappel pour votre rendez-vous chez Salon Boumlik (Taroudant) :\n• Barbier : ${params.barberName}\n• Date : ${params.date}\n• Heure : ${params.timeSlot}\n• Ticket : ${params.ticketNumber}\nÀ très bientôt !`,
    en: `Hello ${params.clientName} 👋\nFriendly reminder for your upcoming appointment at Salon Boumlik (Taroudant):\n• Barber: ${params.barberName}\n• Date: ${params.date}\n• Time: ${params.timeSlot}\n• Ticket: ${params.ticketNumber}\nSee you soon!`,
    es: `Hola ${params.clientName} 👋\nRecordatorio de tu cita en Salon Boumlik (Taroudant):\n• Barbero: ${params.barberName}\n• Fecha: ${params.date}\n• Hora: ${params.timeSlot}\n• Ticket: ${params.ticketNumber}\n¡Te esperamos!`,
    amz: `ⴰⵣⵓⵍ ${params.clientName} 👋\nⴰⵙⴽⵜⵉ ⵏ ⵓⵙⵉⵀⵍ ⵏⵏⴽ ⴳ ⵙⴰⵍⵓⵏ ⴱⵓⵎⵍⵉⴽ:\n• ⴰⵃⴼⴼⴰⴼ: ${params.barberName}\n• ⴰⵙⴰⴽⵓⴷ: ${params.date}\n• ⴰⴽⵓⴷ: ${params.timeSlot}\n• ⵜⴰⴼⵔⴽⵉⵜ: ${params.ticketNumber}`,
    zh: `您好 ${params.clientName} 👋\nSalon Boumlik (塔鲁丹特) 预约提醒：\n• 理发师：${params.barberName}\n• 日期：${params.date}\n• 时间：${params.timeSlot}\n• 单号：${params.ticketNumber}\n期待您的光临！`,
    pt: `Olá ${params.clientName} 👋\nLembrete do seu agendamento no Salon Boumlik (Taroudant):\n• Barbeiro: ${params.barberName}\n• Data: ${params.date}\n• Hora: ${params.timeSlot}\n• Ticket: ${params.ticketNumber}\nAté já!`,
    de: `Hallo ${params.clientName} 👋\nFreundliche Erinnerung an Ihren Termin bei Salon Boumlik (Taroudant):\n• Friseur: ${params.barberName}\n• Datum: ${params.date}\n• Uhrzeit: ${params.timeSlot}\n• Ticket: ${params.ticketNumber}\nBis bald!`,
    hi: `नमस्ते ${params.clientName} 👋\nSalon Boumlik (तारौदांत) में आपके अपॉइंटमेंट का अनुस्मारक:\n• नाई: ${params.barberName}\n• तिथि: ${params.date}\n• समय: ${params.timeSlot}\n• टिकट: ${params.ticketNumber}\nजल्द मिलते हैं!`,
  });

  return `https://wa.me/${waPhone}?text=${encodeURIComponent(msg)}`;
}

export function buildInactiveClientWhatsAppUrl(params: {
  clientPhone: string;
  clientName: string;
  preferredBarber: CanonicalBarberRef;
  daysInactive: number;
  loyaltyPoints: number;
  lang?: Language;
}): string | null {
  const digits = String(params.clientPhone || '').replace(/\D/g, '');
  if (digits.length < 8) return null;
  const waPhone = formatMoroccanWhatsAppNumber(params.clientPhone);
  const directLink = `https://www.salonboumlik.com/b/${params.preferredBarber.shortSlug}`;
  const targetLang: Language = params.lang || 'ar';
  const ptsNoteAr =
    params.loyaltyPoints > 0 ? `\nلديك حالياً ${params.loyaltyPoints} نقطة ولاء محفوظة في حسابك.` : '';
  const ptsNoteFr =
    params.loyaltyPoints > 0 ? `\nVous avez ${params.loyaltyPoints} pts fidélité enregistrés.` : '';

  const msg = pickLang(targetLang, {
    ar: `السلام عليكم ${params.clientName} 👋\nتوحشناك في صالون بومليك (تارودانت)! مرت ${params.daysInactive} يوماً على آخر زيارة لك.${ptsNoteAr}\nيمكنك حجز موعدك القادم مباشرة مع ${params.preferredBarber.nameAr} عبر الرابط:\n${directLink}\nمرحباً بك في أي وقت!`,
    fr: `Bonjour ${params.clientName} 👋\nVous nous manquez chez Salon Boumlik (Taroudant) ! Cela fait ${params.daysInactive} jours depuis votre dernière visite.${ptsNoteFr}\nRéservez facilement votre prochain créneau avec ${params.preferredBarber.nameFr} :\n${directLink}`,
    en: `Hello ${params.clientName} 👋\nIt has been ${params.daysInactive} days since your last visit to Salon Boumlik (Taroudant)!${ptsNoteFr}\nBook your next chair directly with ${params.preferredBarber.nameFr}:\n${directLink}`,
    es: `Hola ${params.clientName} 👋\n¡Hace ${params.daysInactive} días desde tu última visita a Salon Boumlik!\nReserva tu próxima cita con ${params.preferredBarber.nameFr}:\n${directLink}`,
    amz: `ⴰⵣⵓⵍ ${params.clientName} 👋\nⵣⵔⵉⵏ ${params.daysInactive} ⵓⵙⵙⴰⵏ ⵖⴼ ⵜⵉⵔⵣⵉ ⵏⵏⴽ ⵜⴰⵎⴳⴳⴰⵔⵓⵜ ⴳ ⵙⴰⵍⵓⵏ ⴱⵓⵎⵍⵉⴽ.\nⵙⵉⵀⵍ ⴷ ${params.preferredBarber.nameAr}:\n${directLink}`,
    zh: `您好 ${params.clientName} 👋\n距您上次光临 Salon Boumlik 已过去 ${params.daysInactive} 天。欢迎再次预约 ${params.preferredBarber.nameFr}：\n${directLink}`,
    pt: `Olá ${params.clientName} 👋\nJá passaram ${params.daysInactive} dias desde a sua última visita ao Salon Boumlik!\nReserve com ${params.preferredBarber.nameFr}:\n${directLink}`,
    de: `Hallo ${params.clientName} 👋\nIhr letzter Besuch bei Salon Boumlik ist ${params.daysInactive} Tage her.\nBuchen Sie direkt bei ${params.preferredBarber.nameFr}:\n${directLink}`,
    hi: `नमस्ते ${params.clientName} 👋\nSalon Boumlik में आपकी पिछली विज़िट को ${params.daysInactive} दिन हो चुके हैं।\n${params.preferredBarber.nameFr} के साथ बुक करें:\n${directLink}`,
  });

  return `https://wa.me/${waPhone}?text=${encodeURIComponent(msg)}`;
}

/**
 * Returns upcoming confirmed/pending appointments within the next `hoursAhead` hours
 * sorted chronologically (soonest first) with pre-built WhatsApp reminder links.
 */
export function getUpcomingAppointmentReminders(
  bookings: AppointmentBooking[],
  hoursAhead = 48,
  lang: Language = 'ar'
): UpcomingReminderItem[] {
  const now = new Date();
  const nowMs = now.getTime();
  const maxMs = nowMs + hoursAhead * 3600 * 1000;
  const todayIso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const tomorrow = new Date(nowMs + 24 * 3600 * 1000);
  const tomorrowIso = `${tomorrow.getFullYear()}-${String(tomorrow.getMonth() + 1).padStart(2, '0')}-${String(tomorrow.getDate()).padStart(2, '0')}`;

  const items: UpcomingReminderItem[] = [];

  for (let i = 0; i < bookings.length; i += 1) {
    const b = bookings[i];
    if (b.status !== 'confirmed' && b.status !== 'pending' && b.status !== 'rescheduled') continue;
    const dt = parseBookingDateTime(b.date, b.timeSlot);
    if (!dt) continue;
    const ms = dt.getTime();
    if (ms < nowMs - 15 * 60 * 1000 || ms > maxMs) continue;

    const minutesUntil = Math.max(0, Math.round((ms - nowMs) / 60000));
    const hoursUntil = Math.round(minutesUntil / 60);
    const preferredBarber = resolveCanonicalBarberName(b.barberId, b.barberName);
    const urgency: UpcomingReminderItem['urgency'] =
      minutesUntil <= 120
        ? 'soon'
        : b.date === todayIso
        ? 'today'
        : b.date === tomorrowIso
        ? 'tomorrow'
        : 'upcoming';

    items.push({
      booking: b,
      minutesUntil,
      hoursUntil,
      urgency,
      preferredBarber,
      whatsappUrl: buildPreAppointmentWhatsAppUrl({
        clientPhone: b.clientPhone,
        clientName: b.clientName,
        barberName: preferredBarber.nameAr,
        date: b.date,
        timeSlot: b.timeSlot,
        ticketNumber: b.ticketNumber,
        lang: b.clientLanguage || lang,
      }),
    });
  }

  return items.sort((a, b) => a.minutesUntil - b.minutesUntil).slice(0, 60);
}

/**
 * Returns inactive clients (no completed/confirmed visit in `inactiveDaysThreshold`+ days
 * and no upcoming booking) with preferred barber resolution and one-click WhatsApp links.
 */
export function getInactiveClientReminders(
  bookings: AppointmentBooking[],
  crmMap: Record<string, CrmClientProfile>,
  inactiveDaysThreshold = 21,
  lang: Language = 'ar'
): InactiveClientReminderItem[] {
  const nowMs = Date.now();
  const msPerDay = 86400 * 1000;

  interface Bucket {
    clientName: string;
    phoneDisplay: string;
    normalizedPhone: string;
    lastVisitMs: number;
    lastVisitDate: string;
    hasUpcoming: boolean;
    visitsCount: number;
    barberCounts: Record<string, { ref: CanonicalBarberRef; count: number }>;
  }

  const buckets: Record<string, Bucket> = {};

  for (let i = 0; i < bookings.length; i += 1) {
    const b = bookings[i];
    if (b.status === 'cancelled' || b.status === 'rejected' || b.status === 'no_show') continue;
    const norm = normalizeMoroccanPhoneDigits(b.clientPhone);
    if (norm.length < 9) continue;

    if (!buckets[norm]) {
      buckets[norm] = {
        clientName: b.clientName,
        phoneDisplay: b.clientPhone,
        normalizedPhone: norm,
        lastVisitMs: 0,
        lastVisitDate: '',
        hasUpcoming: false,
        visitsCount: 0,
        barberCounts: {},
      };
    }

    const bucket = buckets[norm];
    if (b.clientName && b.clientName.trim().length >= 2) {
      bucket.clientName = b.clientName;
    }

    const dt = parseBookingDateTime(b.date, b.timeSlot);
    const ms = dt ? dt.getTime() : 0;

    if (ms >= nowMs - 3600 * 1000 && ['pending', 'pending_quote', 'flexible_pending', 'confirmed', 'rescheduled'].includes(b.status)) {
      bucket.hasUpcoming = true;
    }

    if (b.status === 'completed' || (b.status === 'confirmed' && ms < nowMs)) {
      bucket.visitsCount += 1;
      if (ms > bucket.lastVisitMs) {
        bucket.lastVisitMs = ms;
        bucket.lastVisitDate = b.date;
      }
      const ref = resolveCanonicalBarberName(b.barberId, b.barberName);
      if (!bucket.barberCounts[ref.id]) {
        bucket.barberCounts[ref.id] = { ref, count: 0 };
      }
      bucket.barberCounts[ref.id].count += 1;
    }
  }

  const crmByPhone: Record<string, CrmClientProfile> = {};
  Object.values(crmMap).forEach((profile) => {
    if (profile.normalizedPhone) {
      crmByPhone[profile.normalizedPhone] = profile;
    }
  });

  const results: InactiveClientReminderItem[] = [];

  Object.values(buckets).forEach((bucket) => {
    if (bucket.hasUpcoming || bucket.lastVisitMs === 0) return;
    const daysInactive = Math.floor((nowMs - bucket.lastVisitMs) / msPerDay);
    if (daysInactive < inactiveDaysThreshold) return;

    const crm = crmByPhone[bucket.normalizedPhone];
    if (crm?.isBanned) return;

    let preferredBarber = CANONICAL_SALON_BARBERS[0];
    let maxCount = 0;
    Object.values(bucket.barberCounts).forEach((entry) => {
      if (entry.count > maxCount) {
        maxCount = entry.count;
        preferredBarber = entry.ref;
      }
    });

    const verifiedVisits = Math.max(crm?.verifiedVisits ?? 0, bucket.visitsCount);
    const summary = computeClientPointsSummary(verifiedVisits, crm);
    const rewardDecision = parseClientRewardDecision(crm?.rewardNote, {
      customDiscountMAD: crm?.customDiscountMAD,
      thresholdReached: summary.canRedeemAny || (verifiedVisits >= 5 && verifiedVisits % 5 === 0),
    });

    results.push({
      key: bucket.normalizedPhone,
      clientName: crm?.clientName || bucket.clientName,
      phoneDisplay: crm?.phoneDisplay || bucket.phoneDisplay,
      normalizedPhone: bucket.normalizedPhone,
      lastVisitDate: bucket.lastVisitDate,
      daysInactive,
      visitsCount: verifiedVisits,
      loyaltyPoints: summary.pointsBalance,
      rewardDecision,
      preferredBarber,
      bookingUrl: `https://www.salonboumlik.com/b/${preferredBarber.shortSlug}`,
      whatsappUrl: buildInactiveClientWhatsAppUrl({
        clientPhone: bucket.phoneDisplay,
        clientName: crm?.clientName || bucket.clientName,
        preferredBarber,
        daysInactive,
        loyaltyPoints: summary.pointsBalance,
        lang,
      }),
    });
  });

  return results.sort((a, b) => b.daysInactive - a.daysInactive).slice(0, 80);
}
