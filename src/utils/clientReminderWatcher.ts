import { useEffect, useRef } from 'react';
import { AppointmentBooking, CrmClientProfile, Language } from '../types';
import { normalizeMoroccanPhoneDigits, subscribeToBookings } from './bookingStore';
import { subscribeToCrmClients } from './crmStore';
import { computeClientPointsSummary, computeLoyaltyProgress } from './loyaltyEngine';
import { sendDualAlert } from './notifications';
import { pickLang } from './i18n';
import { safeStorageGet, safeStorageRemove, safeStorageSet } from './safeBrowser';

const TRACKED_TICKETS_KEY = 'salon_boumlik_tracked_tickets_v1';
const TRACKED_PHONES_KEY = 'salon_boumlik_tracked_phones_v1';
const TRACKED_VERIFIED_PAIRS_KEY = 'salon_boumlik_verified_pairs_v1';
const TRACKED_CLIENT_NAME_KEY = 'salon_boumlik_tracked_client_name_v1';
const NOTIFIED_EVENTS_KEY = 'salon_boumlik_notified_events_v1';
export const TRACKED_DEVICE_CHANGED_EVENT = 'sb:tracked-device-changed';

export interface RememberedVerifiedPair {
  ticket: string;
  phone: string;
  savedAt: string;
}

function notifyTrackedDeviceChanged(): void {
  if (typeof window === 'undefined') return;
  try {
    window.dispatchEvent(new CustomEvent(TRACKED_DEVICE_CHANGED_EVENT));
  } catch {
    // Ignore event dispatch failures on older embedded browsers
  }
}

function readStringArray(key: string): string[] {
  try {
    const raw = safeStorageGet(key, 'local');
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((v): v is string => typeof v === 'string') : [];
  } catch {
    return [];
  }
}

function writeStringArray(key: string, items: string[], maxItems = 40): void {
  try {
    const deduped = Array.from(new Set(items)).slice(-maxItems);
    safeStorageSet(key, JSON.stringify(deduped), 'local');
  } catch {
    // ignore storage errors
  }
}

export function getRememberedVerifiedPairs(): RememberedVerifiedPair[] {
  try {
    const raw = safeStorageGet(TRACKED_VERIFIED_PAIRS_KEY, 'local');
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is RememberedVerifiedPair =>
        Boolean(item) &&
        typeof item.ticket === 'string' &&
        typeof item.phone === 'string' &&
        item.ticket.trim().length >= 4 &&
        item.phone.trim().length >= 9
    );
  } catch {
    return [];
  }
}

export function hasVerifiedDevicePairForPhone(rawPhone?: string): boolean {
  const norm = normalizeMoroccanPhoneDigits(rawPhone || '');
  if (norm.length < 9) return false;
  return getRememberedVerifiedPairs().some((p) => p.phone === norm);
}

export function clearDeviceRememberedData(): void {
  safeStorageRemove(TRACKED_TICKETS_KEY, 'local');
  safeStorageRemove(TRACKED_PHONES_KEY, 'local');
  safeStorageRemove(TRACKED_VERIFIED_PAIRS_KEY, 'local');
  safeStorageRemove(TRACKED_CLIENT_NAME_KEY, 'local');
  safeStorageRemove(NOTIFIED_EVENTS_KEY, 'local');
  notifyTrackedDeviceChanged();
}

export function rememberClientName(clientName?: string): void {
  const clean = String(clientName || '').trim();
  if (clean.length >= 2 && clean.toLowerCase() !== 'client') {
    safeStorageSet(TRACKED_CLIENT_NAME_KEY, clean.slice(0, 120), 'local');
    notifyTrackedDeviceChanged();
  }
}

export function getRememberedClientName(): string {
  const stored = safeStorageGet(TRACKED_CLIENT_NAME_KEY, 'local');
  if (!stored) return '';
  const clean = stored.trim();
  return clean.toLowerCase() === 'client' ? '' : clean;
}

export function rememberTrackedTicket(
  ticketNumber: string,
  clientPhone?: string,
  clientName?: string
): void {
  const cleanTicket = ticketNumber.trim().toUpperCase();
  if (cleanTicket.length >= 3) {
    const existing = readStringArray(TRACKED_TICKETS_KEY);
    writeStringArray(TRACKED_TICKETS_KEY, [...existing, cleanTicket], 25);
  }
  const cleanPhone = clientPhone ? normalizeMoroccanPhoneDigits(clientPhone) : '';
  if (clientPhone) {
    rememberTrackedPhone(clientPhone);
  }
  if (cleanTicket.length >= 4 && cleanPhone.length >= 9) {
    try {
      const normalizedTicket = cleanTicket.replace(/^#+/, '');
      const existingPairs = getRememberedVerifiedPairs().filter(
        (p) => !(p.ticket === normalizedTicket && p.phone === cleanPhone)
      );
      const nextPairs: RememberedVerifiedPair[] = [
        ...existingPairs,
        {
          ticket: normalizedTicket,
          phone: cleanPhone,
          savedAt: new Date().toISOString(),
        },
      ].slice(-25);
      safeStorageSet(TRACKED_VERIFIED_PAIRS_KEY, JSON.stringify(nextPairs), 'local');
    } catch {
      // ignore storage errors
    }
  }
  if (clientName) {
    rememberClientName(clientName);
  }
  notifyTrackedDeviceChanged();
}

export function getRememberedPhones(): string[] {
  return readStringArray(TRACKED_PHONES_KEY);
}

export function getRememberedTickets(): string[] {
  return readStringArray(TRACKED_TICKETS_KEY);
}

export function rememberTrackedPhone(rawPhone: string): void {
  const normalized = normalizeMoroccanPhoneDigits(rawPhone);
  if (normalized.length >= 6) {
    const existing = readStringArray(TRACKED_PHONES_KEY);
    writeStringArray(TRACKED_PHONES_KEY, [...existing, normalized], 10);
    notifyTrackedDeviceChanged();
  }
}

function hasNotifiedEvent(eventKey: string): boolean {
  return readStringArray(NOTIFIED_EVENTS_KEY).includes(eventKey);
}

function markEventNotified(eventKey: string): void {
  const existing = readStringArray(NOTIFIED_EVENTS_KEY);
  if (!existing.includes(eventKey)) {
    writeStringArray(NOTIFIED_EVENTS_KEY, [...existing, eventKey], 120);
  }
}

function isBookingTrackedByDevice(booking: AppointmentBooking): boolean {
  const pairs = getRememberedVerifiedPairs();
  const bTicket = booking.ticketNumber.trim().toUpperCase().replace(/^#+/, '');
  const bPhone = normalizeMoroccanPhoneDigits(booking.clientPhone);

  if (pairs.length > 0 && bTicket && bPhone.length >= 9) {
    if (pairs.some((p) => p.ticket === bTicket && p.phone === bPhone)) {
      return true;
    }
  }

  // Fallback only if explicit ticket matches without bare phone-only wildcard
  const tickets = readStringArray(TRACKED_TICKETS_KEY);
  if (bTicket.length >= 4 && tickets.some((t) => t.replace(/^#+/, '') === bTicket)) {
    return true;
  }
  return false;
}

function parseAppointmentDateTime(dateStr: string, timeSlot: string): Date | null {
  try {
    const [year, month, day] = dateStr.split('-').map(Number);
    const [hours, mins] = timeSlot.split(':').map(Number);
    if (!year || !month || !day || Number.isNaN(hours)) return null;
    return new Date(year, month - 1, day, hours, mins || 0, 0);
  } catch {
    return null;
  }
}

function notifyBookingStatusUpdate(booking: AppointmentBooking, lang: Language): void {
  const eventKey = `status:${booking.id}:${booking.status}`;
  if (hasNotifiedEvent(eventKey)) return;
  markEventNotified(eventKey);

  let title = '';
  let body = '';
  let toastType: 'info' | 'success' | 'warning' | 'reschedule' = 'info';

  if (booking.status === 'confirmed') {
    toastType = 'success';
    title = pickLang(lang, {
      ar: `تم تأكيد موعدك (${booking.ticketNumber}) ✓`,
      fr: `Rendez-vous Confirmé (${booking.ticketNumber}) ✓`,
      amz: `ⵉⵜⵜⵓⵙⵙⵏⵜⵎ ⵓⵙⵉⵀⵍ ⵏⵏⴽ (${booking.ticketNumber}) ✓`,
      en: `Appointment Confirmed (${booking.ticketNumber}) ✓`,
      es: `Cita confirmada (${booking.ticketNumber}) ✓`,
      zh: `预约已确认 (${booking.ticketNumber}) ✓`,
      pt: `Agendamento confirmado (${booking.ticketNumber}) ✓`,
      de: `Termin bestätigt (${booking.ticketNumber}) ✓`,
      hi: `अपॉइंटमेंट की पुष्टि हुई (${booking.ticketNumber}) ✓`,
    });
    body = pickLang(lang, {
      ar: `كرسيك محجوز مع ${booking.barberName} بتاريخ ${booking.date} الساعة ${booking.timeSlot}.`,
      fr: `Votre créneau est réservé avec ${booking.barberName} le ${booking.date} à ${booking.timeSlot}.`,
      amz: `ⴰⵙⵉⵀⵍ ⵏⵏⴽ ⵉⵀⵢⵢⴰ ⴷ ${booking.barberName} ⴰⵙⵙ ⵏ ${booking.date} ⴳ ${booking.timeSlot}.`,
      en: `Your chair is reserved with ${booking.barberName} on ${booking.date} at ${booking.timeSlot}.`,
      es: `Tu turno está reservado con ${booking.barberName} el ${booking.date} a las ${booking.timeSlot}.`,
      zh: `已为您预订 ${booking.barberName} 的理发席位：${booking.date} ${booking.timeSlot}。`,
      pt: `Sua cadeira está reservada com ${booking.barberName} em ${booking.date} às ${booking.timeSlot}.`,
      de: `Ihr Platz bei ${booking.barberName} ist am ${booking.date} um ${booking.timeSlot} reserviert.`,
      hi: `${booking.barberName} के साथ ${booking.date} को ${booking.timeSlot} पर आपकी सीट आरक्षित है।`,
    });
  } else if (booking.status === 'rescheduled') {
    toastType = 'reschedule';
    const nextTime = booking.rescheduledTo
      ? `${booking.rescheduledTo.date} • ${booking.rescheduledTo.time}`
      : `${booking.date} • ${booking.timeSlot}`;
    title = pickLang(lang, {
      ar: `تحديث موعدك (${booking.ticketNumber})`,
      fr: `Nouvel Horaire Proposé (${booking.ticketNumber})`,
      amz: `ⴰⵙⴷⵖⵉ ⵏ ⵓⵙⵉⵀⵍ (${booking.ticketNumber})`,
      en: `Schedule Update (${booking.ticketNumber})`,
      es: `Actualización de cita (${booking.ticketNumber})`,
      zh: `预约时间调整 (${booking.ticketNumber})`,
      pt: `Atualização de horário (${booking.ticketNumber})`,
      de: `Terminvorschlag (${booking.ticketNumber})`,
      hi: `समय अपडेट (${booking.ticketNumber})`,
    });
    body = pickLang(lang, {
      ar: `اقترح ${booking.barberName} التوقيت الجديد: ${nextTime}. افتح التذكرة للقبول.`,
      fr: `${booking.barberName} propose un nouvel horaire : ${nextTime}.`,
      amz: `ⵉⵙⵙⵓⵜⵔ ${booking.barberName} ⴰⴽⵓⴷ ⴰⵎⴰⵢⵏⵓ : ${nextTime}.`,
      en: `${booking.barberName} suggested a new time: ${nextTime}. Open ticket to confirm.`,
      es: `${booking.barberName} propuso nuevo horario: ${nextTime}. Abre el ticket.`,
      zh: `${booking.barberName} 建议改期至：${nextTime}。请打开预约单确认。`,
      pt: `${booking.barberName} sugeriu um novo horário: ${nextTime}. Abra o ticket para confirmar.`,
      de: `${booking.barberName} schlägt eine neue Zeit vor: ${nextTime}. Ticket öffnen zum Bestätigen.`,
      hi: `${booking.barberName} ने नया समय सुझाया है: ${nextTime}। पुष्टि के लिए टिकट खोलें।`,
    });
  } else if (booking.status === 'completed') {
    toastType = 'success';
    title = pickLang(lang, {
      ar: `تم تأكيد حضورك +1 نقطة ولاء (${booking.ticketNumber}) 🏆`,
      fr: `Visite Confirmée +1 Point Fidélité (${booking.ticketNumber}) 🏆`,
      amz: `ⵜⵉⵔⵣⵉ ⵜⵜⵓⵙⵙⵏⵜⵎ +1 ⵏ ⵜⵖⵓⵏⵉ (${booking.ticketNumber}) 🏆`,
      en: `Visit Verified +1 Loyalty Point (${booking.ticketNumber}) 🏆`,
      es: `Visita verificada +1 punto fidelidad (${booking.ticketNumber}) 🏆`,
      zh: `已确认到店 +1 积分奖励 (${booking.ticketNumber}) 🏆`,
      pt: `Visita confirmada +1 ponto fidelidade (${booking.ticketNumber}) 🏆`,
      de: `Besuch bestätigt +1 Treuepunkt (${booking.ticketNumber}) 🏆`,
      hi: `विज़िट सत्यापित +1 लॉयल्टी अंक (${booking.ticketNumber}) 🏆`,
    });
    body = pickLang(lang, {
      ar: 'شكراً لزيارتك! تم تحديث رصيد نقاط الولاء وسجل الزيارات الخاص بك.',
      fr: 'Merci pour votre visite ! Votre progression fidélité a été mise à jour.',
      amz: 'ⵜⴰⵏⵎⵎⵉⵔⵜ ⵖⴼ ⵜⵉⵔⵣⵉ ⵏⵏⴽ! ⵉⵙⴷⵖⴰ ⵓⵙⵡⵉⵔ ⵏ ⵜⵖⵓⵏⵉ ⵏⵏⴽ.',
      en: 'Thank you for visiting! Your loyalty points balance and visit history are updated.',
      es: '¡Gracias por tu visita! Tus puntos e historial de fidelidad han sido actualizados.',
      zh: '感谢光临！您的积分余额与到店记录已更新。',
      pt: 'Obrigado pela visita! Seu saldo de pontos e histórico foram atualizados.',
      de: 'Danke für Ihren Besuch! Ihr Punktestand und Verlauf wurden aktualisiert.',
      hi: 'पधारने के लिए धन्यवाद! आपका लॉयल्टी अंक बैलेंस और इतिहास अपडेट हो गया है।',
    });
  } else if (booking.status === 'rejected' || booking.status === 'cancelled') {
    toastType = 'warning';
    title = pickLang(lang, {
      ar: `إشعار بخصوص التذكرة (${booking.ticketNumber})`,
      fr: `Mise à jour du ticket (${booking.ticketNumber})`,
      amz: `ⴰⵏⵖⵎⵉⵙ ⵖⴼ ⵜⴼⵔⴽⵉⵜ (${booking.ticketNumber})`,
      en: `Ticket Update (${booking.ticketNumber})`,
      es: `Aviso sobre el ticket (${booking.ticketNumber})`,
      zh: `预约单状态通知 (${booking.ticketNumber})`,
      pt: `Atualização do ticket (${booking.ticketNumber})`,
      de: `Ticket-Hinweis (${booking.ticketNumber})`,
      hi: `टिकट अपडेट (${booking.ticketNumber})`,
    });
    body =
      booking.adminNotes ||
      pickLang(lang, {
        ar: 'تغيرت حالة التذكرة. اضغط لمراجعة التفاصيل.',
        fr: 'Le statut de votre réservation a changé.',
        amz: 'ⵉⵏⴼⵍ ⵡⴰⴷⴷⴰⴷ ⵏ ⵓⵙⵉⵀⵍ ⵏⵏⴽ.',
        en: 'Your booking status changed. Tap to view details.',
        es: 'El estado de tu reserva ha cambiado.',
        zh: '您的预约状态已更新，点击查看详情。',
        pt: 'O status da sua reserva mudou. Toque para ver detalhes.',
        de: 'Der Status Ihrer Buchung hat sich geändert. Tippen für Details.',
        hi: 'आपकी बुकिंग की स्थिति बदल गई है। विवरण देखने के लिए टैप करें।',
      });
  } else {
    return;
  }

  sendDualAlert(title, {
    body,
    type: toastType,
    data: {
      ticketNumber: booking.ticketNumber,
      url: `/#track=${encodeURIComponent(booking.ticketNumber)}`,
    },
  });
}

export function deliverBookingStatusAlertOnce(booking: AppointmentBooking, lang: Language): void {
  notifyBookingStatusUpdate(booking, lang);
}

function checkUpcomingAppointmentReminders(bookings: AppointmentBooking[], lang: Language): void {
  const nowMs = Date.now();
  bookings.forEach((b) => {
    if (b.status !== 'confirmed' && b.status !== 'pending') return;
    if (!isBookingTrackedByDevice(b)) return;

    const dt = parseAppointmentDateTime(b.date, b.timeSlot);
    if (!dt) return;

    const diffMinutes = Math.round((dt.getTime() - nowMs) / 60000);
    if (diffMinutes > 0 && diffMinutes <= 60) {
      const reminderKey = `reminder-60m:${b.id}:${b.date}:${b.timeSlot}`;
      if (hasNotifiedEvent(reminderKey)) return;
      markEventNotified(reminderKey);

      const title = pickLang(lang, {
        ar: `تذكير بموعدك في صالون بومليك (${b.ticketNumber}) ⏰`,
        fr: `Rappel Salon Boumlik (${b.ticketNumber}) ⏰`,
        amz: `ⴰⵙⴽⵜⵉ ⵏ ⵓⵙⵉⵀⵍ ⵙⴰⵍⵓⵏ ⴱⵓⵎⵍⵉⴽ (${b.ticketNumber}) ⏰`,
        en: `Salon Boumlik Reminder (${b.ticketNumber}) ⏰`,
        es: `Recordatorio Salon Boumlik (${b.ticketNumber}) ⏰`,
        zh: `Salon Boumlik 预约提醒 (${b.ticketNumber}) ⏰`,
        pt: `Lembrete Salon Boumlik (${b.ticketNumber}) ⏰`,
        de: `Salon Boumlik Erinnerung (${b.ticketNumber}) ⏰`,
        hi: `Salon Boumlik अनुस्मारक (${b.ticketNumber}) ⏰`,
      });
      const body = pickLang(lang, {
        ar: `موعدك مع ${b.barberName} اليوم بعد ${diffMinutes} دقيقة (${b.timeSlot}). مرحباً بك!`,
        fr: `Votre rendez-vous avec ${b.barberName} est dans ${diffMinutes} min (${b.timeSlot}).`,
        amz: `ⴰⵙⵉⵀⵍ ⵏⵏⴽ ⴷ ${b.barberName} ⵉⵍⵍⴰ ⴳ ${diffMinutes} ⵜⵓⵙⴷⵉⴷⵜ (${b.timeSlot}).`,
        en: `Your appointment with ${b.barberName} is in ${diffMinutes} min (${b.timeSlot}).`,
        es: `Tu cita con ${b.barberName} es en ${diffMinutes} min (${b.timeSlot}).`,
        zh: `您与 ${b.barberName} 的预约将在 ${diffMinutes} 分钟后（${b.timeSlot}）开始，欢迎光临！`,
        pt: `Seu horário com ${b.barberName} é em ${diffMinutes} min (${b.timeSlot}). Seja bem-vindo!`,
        de: `Ihr Termin bei ${b.barberName} ist in ${diffMinutes} Min. (${b.timeSlot}). Willkommen!`,
        hi: `${b.barberName} के साथ आपका अपॉइंटमेंट ${diffMinutes} मिनट में (${b.timeSlot}) है। स्वागत है!`,
      });

      sendDualAlert(title, {
        body,
        type: 'info',
        data: {
          ticketNumber: b.ticketNumber,
          url: `/#track=${encodeURIComponent(b.ticketNumber)}`,
        },
      });
    }
  });
}

/**
 * Keeps live PWA Service Worker reminders & status-change push alerts running
 * for any appointment ticket booked or tracked on this device.
 */
export function useClientAppointmentReminders(lang: Language): void {
  const prevStatusMapRef = useRef<Record<string, string>>({});
  const hydratedRef = useRef(false);
  const latestBookingsRef = useRef<AppointmentBooking[]>([]);
  const prevPointsMapRef = useRef<Record<string, number>>({});
  const hydratedCrmRef = useRef(false);

  useEffect(() => {
    let unsubBookings: (() => void) | null = null;
    let unsubCrm: (() => void) | null = null;
    let intervalId: number | null = null;

    const teardown = () => {
      if (unsubBookings) {
        unsubBookings();
        unsubBookings = null;
      }
      if (unsubCrm) {
        unsubCrm();
        unsubCrm = null;
      }
      if (intervalId !== null) {
        window.clearInterval(intervalId);
        intervalId = null;
      }
    };

    const syncSubscriptions = () => {
      const hasHints =
        readStringArray(TRACKED_TICKETS_KEY).length > 0 ||
        readStringArray(TRACKED_PHONES_KEY).length > 0;

      if (!hasHints) {
        teardown();
        hydratedRef.current = false;
        hydratedCrmRef.current = false;
        latestBookingsRef.current = [];
        return;
      }

      if (unsubBookings) return;

      unsubBookings = subscribeToBookings((bookings) => {
        latestBookingsRef.current = bookings;

        if (!hydratedRef.current) {
          const seed: Record<string, string> = {};
          bookings.forEach((b) => {
            seed[b.id] = b.status;
          });
          prevStatusMapRef.current = seed;
          hydratedRef.current = true;
          checkUpcomingAppointmentReminders(bookings, lang);
          return;
        }

        bookings.forEach((b) => {
          const previousStatus = prevStatusMapRef.current[b.id];
          if (previousStatus && previousStatus !== b.status && isBookingTrackedByDevice(b)) {
            notifyBookingStatusUpdate(b, lang);
          }
          prevStatusMapRef.current[b.id] = b.status;
        });
      });

      unsubCrm = subscribeToCrmClients((crmMap: Record<string, CrmClientProfile>) => {
        const trackedPhones = readStringArray(TRACKED_PHONES_KEY);
        if (!hydratedCrmRef.current) {
          const seedPts: Record<string, number> = {};
          Object.values(crmMap).forEach((profile) => {
            const pts = computeClientPointsSummary(profile.verifiedVisits ?? 0, profile).pointsBalance;
            seedPts[profile.id] = pts;
          });
          prevPointsMapRef.current = seedPts;
          hydratedCrmRef.current = true;
          return;
        }

        Object.values(crmMap).forEach((profile) => {
          const ptsSummary = computeClientPointsSummary(profile.verifiedVisits ?? 0, profile);
          const loyaltyProg = computeLoyaltyProgress(profile.verifiedVisits ?? 0, lang);
          const currentPts = ptsSummary.pointsBalance;
          const previousPts = prevPointsMapRef.current[profile.id];
          if (
            previousPts !== undefined &&
            previousPts !== currentPts &&
            trackedPhones.includes(profile.normalizedPhone)
          ) {
            const delta = currentPts - previousPts;
            const eventKey = `pts:${profile.id}:${currentPts}:${profile.updatedAt}`;
            if (!hasNotifiedEvent(eventKey)) {
              markEventNotified(eventKey);
              const thresholdUnlocked =
                loyaltyProg.justUnlockedMilestone !== null || ptsSummary.canRedeemAny;
              const remVisits = loyaltyProg.justUnlockedMilestone ? 0 : loyaltyProg.visitsRemaining;
              const remPts = ptsSummary.pointsRemainingForNextTier;
              const stepTextAr = thresholdUnlocked
                ? '🎁 بلغت عتبة الهدية! اختر: الاستفادة من الهدية أو الاحتفاظ بالنقط.'
                : `متبقي ${remVisits} زيارة للمكافأة القادمة (أو ${remPts} نقطة).`;
              const stepTextFr = thresholdUnlocked
                ? '🎁 Seuil atteint ! Choisissez : profiter du cadeau ou garder vos points.'
                : `Plus que ${remVisits} visite(s) avant le prochain cadeau (ou ${remPts} pts).`;
              const stepTextEn = thresholdUnlocked
                ? '🎁 Reward threshold reached! Choose: Claim Gift or Keep Points.'
                : `${remVisits} visit(s) left to next reward (or ${remPts} pts).`;

              sendDualAlert(
                pickLang(lang, {
                  ar: thresholdUnlocked ? '🎁 بلغت عتبة مكافأة الولاء!' : '🪙 تحديث رصيد نقاط الولاء!',
                  fr: thresholdUnlocked ? '🎁 Seuil de Récompense Atteint !' : '🪙 Points de Fidélité Mis à Jour !',
                  amz: '🪙 ⵉⵙⴷⵖⴰ ⵓⵎⵉⴹⴰⵏ ⵏ ⵜⵖⵓⵏⵉ!',
                  en: thresholdUnlocked ? '🎁 Loyalty Reward Threshold Reached!' : '🪙 Loyalty Points Updated!',
                  es: '🪙 ¡Puntos de fidelidad actualizados!',
                  zh: '🪙 会员积分已更新！',
                  pt: '🪙 Pontos de Fidelidade Atualizados!',
                  de: '🪙 Treuepunkte aktualisiert!',
                  hi: '🪙 लॉयल्टी अंक अपडेट हुए!',
                }),
                {
                  body: pickLang(lang, {
                    ar: `${delta > 0 ? `+${delta}` : delta} نقطة — رصيدك: ${currentPts} نقطة. ${stepTextAr}`,
                    fr: `${delta > 0 ? `+${delta}` : delta} pts — Solde : ${currentPts} pts. ${stepTextFr}`,
                    amz: `${delta > 0 ? `+${delta}` : delta} pts — ⴰⵎⵉⴹⴰⵏ : ${currentPts} pts.`,
                    en: `${delta > 0 ? `+${delta}` : delta} pts — Balance: ${currentPts} pts. ${stepTextEn}`,
                    es: `${delta > 0 ? `+${delta}` : delta} pts — Nuevo saldo: ${currentPts} pts.`,
                    zh: `${delta > 0 ? `+${delta}` : delta} 积分 — 当前余额：${currentPts} 积分。`,
                    pt: `${delta > 0 ? `+${delta}` : delta} pts — Novo saldo: ${currentPts} pts.`,
                    de: `${delta > 0 ? `+${delta}` : delta} Pkt. — Neuer Stand: ${currentPts} Pkt.`,
                    hi: `${delta > 0 ? `+${delta}` : delta} अंक — नया बैलेंस: ${currentPts} अंक।`,
                  }),
                  type: 'success',
                  tag: `sb-points-${profile.id}-${currentPts}`,
                  data: { url: `/#track=${encodeURIComponent(profile.normalizedPhone)}` },
                }
              );
            }
          }
          prevPointsMapRef.current[profile.id] = currentPts;
        });
      });

      intervalId = window.setInterval(() => {
        if (latestBookingsRef.current.length > 0) {
          checkUpcomingAppointmentReminders(latestBookingsRef.current, lang);
        }
      }, 60 * 1000);
    };

    syncSubscriptions();
    window.addEventListener(TRACKED_DEVICE_CHANGED_EVENT, syncSubscriptions);
    window.addEventListener('storage', syncSubscriptions);

    return () => {
      window.removeEventListener(TRACKED_DEVICE_CHANGED_EVENT, syncSubscriptions);
      window.removeEventListener('storage', syncSubscriptions);
      teardown();
    };
  }, [lang]);
}
