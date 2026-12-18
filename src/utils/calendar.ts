import { AppointmentBooking, Language } from '../types';
import { SALON_INFO } from '../data/barbershopData';
import { buildWhatsAppInquiryMessage } from './whatsappAutomation';
import { formatDurationMinutes, pickLang } from './i18n';

export function getDrinkLabel(
  pref?: 'coffee' | 'tea' | 'none',
  lang?: Language
): string {
  if (!lang) {
    switch (pref) {
      case 'coffee':
        return 'Café / قهوة';
      case 'tea':
        return 'Thé / أتاي فقط';
      case 'none':
      default:
        return 'Rien / والو';
    }
  }

  switch (pref) {
    case 'coffee':
      return pickLang(lang, {
        ar: 'قهوة',
        fr: 'Café',
        amz: 'ⵜⴰⴽⴰⴼⵉⵜ',
        en: 'Coffee',
        es: 'Café',
        zh: '咖啡',
        pt: 'Café',
        de: 'Kaffee',
        hi: 'कॉफ़ी',
      });
    case 'tea':
      return pickLang(lang, {
        ar: 'أتاي',
        fr: 'Thé marocain',
        amz: 'ⴰⵜⴰⵢ',
        en: 'Moroccan Tea',
        es: 'Té marroquí',
        zh: '摩洛哥薄荷茶',
        pt: 'Chá marroquino',
        de: 'Minztee',
        hi: 'मोरक्कन चाय',
      });
    case 'none':
    default:
      return pickLang(lang, {
        ar: 'بدون مشروب',
        fr: 'Aucun',
        amz: 'ⵡⴰⵍⵓ',
        en: 'None',
        es: 'Ninguna',
        zh: '不需要',
        pt: 'Nenhuma',
        de: 'Keins',
        hi: 'कोई नहीं',
      });
  }
}

export function createFormattedWhatsAppQuoteMessage(
  appointment: AppointmentBooking,
  langOverride?: Language
): string {
  const targetLang: Language = langOverride || appointment.clientLanguage || 'ar';
  const servicesList =
    (appointment.cartItemsSummary || []).map((s) => s.name).join(' + ') ||
    (appointment.services || [])
      .map((s) => s.name[targetLang] || s.name.fr)
      .join(' + ');

  const fallbackEstimatedPrice =
    typeof appointment.finalTotalMAD === 'number' && appointment.finalTotalMAD > 0
      ? appointment.finalTotalMAD
      : (appointment.services || []).reduce((sum, s) => sum + (s.basePrice || 0), 0);

  return buildWhatsAppInquiryMessage({
    lang: targetLang,
    requestType: 'quote',
    servicesText: servicesList || undefined,
    estimatedPriceMAD: fallbackEstimatedPrice > 0 ? fallbackEstimatedPrice : undefined,
    barberName: appointment.barberName,
    clientName: appointment.clientName || undefined,
    clientPhone: appointment.clientPhone || undefined,
    ticketNumber: appointment.ticketNumber || undefined,
    date: appointment.date || undefined,
    timeSlot: appointment.timeSlot || undefined,
    notes: appointment.notes || undefined,
  });
}

export function createOwnerWhatsAppAlertMessage(appointment: AppointmentBooking): string {
  const serviceList =
    (appointment.cartItemsSummary || []).map((s) => s.name).join(' + ') ||
    (appointment.services || []).map((s) => `${s.name.fr} (${s.name.ar})`).join(' + ');

  const totalPrice =
    typeof appointment.finalTotalMAD === 'number' && appointment.finalTotalMAD > 0
      ? `${appointment.finalTotalMAD} MAD`
      : null;

  return [
    'السلام عليكم،',
    [
      'Salon Boumlik — Taroudant',
      `Ticket : #${appointment.ticketNumber.replace(/^#+/, '')}`,
    ].join('\n'),
    [
      `Service / Pack : ${serviceList}`,
      totalPrice ? `Prix estimé : ${totalPrice}` : null,
      `Barbier : ${appointment.barberName}`,
      `Date & heure : ${appointment.date} — ${appointment.timeSlot}`,
      `Boisson : ${getDrinkLabel(appointment.drinkPreference)}`,
    ]
      .filter(Boolean)
      .join('\n'),
    [
      `Client : ${appointment.clientName || 'Client'}`,
      appointment.clientPhone ? `Téléphone : ${appointment.clientPhone}` : null,
      appointment.notes ? `Remarque : ${appointment.notes}` : null,
    ]
      .filter(Boolean)
      .join('\n'),
  ].join('\n\n');
}

export function createOwnerEmailNotificationUrl(appointment: AppointmentBooking): string {
  const serviceNames =
    (appointment.cartItemsSummary || []).map((s) => s.name).join(', ') ||
    (appointment.services || []).map((s) => s.name.fr).join(', ');
  const estimatedTotalLine =
    typeof appointment.finalTotalMAD === 'number' && appointment.finalTotalMAD > 0
      ? `• Total estimé : ${appointment.finalTotalMAD} MAD\n`
      : '';
  const subject = `[RDV SALON BOUMLIK] Ticket #${appointment.ticketNumber} - ${appointment.clientName || 'Client'}`;
  const body = `Bonjour Hassan,

Un nouveau rendez-vous a été enregistré sur le site web Salon Boumlik :

• Ticket : #${appointment.ticketNumber}
• Client : ${appointment.clientName || 'Client (Réservation rapide)'}
• Téléphone : ${appointment.clientPhone || 'Non spécifié'}
• Email : ${appointment.clientEmail || 'Non spécifié'}
• Barbier choisi : ${appointment.barberName}
• Date & Heure : ${appointment.date} à ${appointment.timeSlot}
• Boisson : ${getDrinkLabel(appointment.drinkPreference)}
• Prestations : ${serviceNames}
${estimatedTotalLine}${appointment.notes ? `• Remarques : ${appointment.notes}\n` : ''}
Consulter et répondre au client sur WhatsApp au 0635392503.`;

  return `mailto:MrBoumlik@gmail.com?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}


export function createGoogleCalendarUrl(
  appointment: AppointmentBooking,
  langOverride?: Language
): string {
  const targetLang: Language = langOverride || appointment.clientLanguage || 'fr';
  const serviceNames =
    (appointment.cartItemsSummary || []).map((s) => s.name).join(', ') ||
    (appointment.services || []).map((s) => s.name[targetLang] || s.name.fr).join(', ');
  const localizedAddress = SALON_INFO.address[targetLang] || SALON_INFO.address.fr;
  const localizedDur = formatDurationMinutes(
    targetLang,
    appointment.totalDurationMinutes || 45,
    { compact: true }
  );
  const salonDisplayName = SALON_INFO.name[targetLang] || SALON_INFO.name.fr;

  const title = encodeURIComponent(`${salonDisplayName} - ${serviceNames}`);
  const details = encodeURIComponent(
    [
      `${salonDisplayName} — ${SALON_INFO.city[targetLang] || SALON_INFO.city.fr}`,
      `${pickLang(targetLang, { ar: 'الحلاق:', fr: 'Barbier:', amz: 'ⴰⵎⴽⵔⴰⴹ:', en: 'Barber:', es: 'Barbero:', zh: '理发师：', pt: 'Barbeiro:', de: 'Barber:', hi: 'नाई:' })} ${appointment.barberName}`,
      `${pickLang(targetLang, { ar: 'الخدمات:', fr: 'Prestations:', amz: 'ⵜⵉⵏⴰⴼⵓⵜⵉⵏ:', en: 'Services:', es: 'Servicios:', zh: '服务：', pt: 'Serviços:', de: 'Leistungen:', hi: 'सेवाएं:' })} ${serviceNames}`,
      `${pickLang(targetLang, { ar: 'المشروب:', fr: 'Boisson:', amz: 'ⵜⵉⵙⵙⵉ:', en: 'Drink:', es: 'Bebida:', zh: '饮品：', pt: 'Bebida:', de: 'Getränk:', hi: 'पेय:' })} ${getDrinkLabel(appointment.drinkPreference, targetLang)}`,
      `${pickLang(targetLang, { ar: 'المدة المقدرة:', fr: 'Durée estimée:', amz: 'ⵜⴰⵏⵣⴰⴳⵜ:', en: 'Est. duration:', es: 'Duración est.:', zh: '预计时长：', pt: 'Duração est.:', de: 'Geschätzte Dauer:', hi: 'अनुमानित समय:' })} ${localizedDur}`,
      `${pickLang(targetLang, { ar: 'العنوان:', fr: 'Lieu:', amz: 'ⴰⴷⵖⴰⵔ:', en: 'Location:', es: 'Ubicación:', zh: '地址：', pt: 'Local:', de: 'Ort:', hi: 'पता:' })} ${localizedAddress}`,
      `${pickLang(targetLang, { ar: 'رقم التذكرة:', fr: 'Réf:', amz: 'ⵜⵉⴽⵉ:', en: 'Ticket:', es: 'Ref.:', zh: '单号：', pt: 'Ref.:', de: 'Ticket:', hi: 'टिकट:' })} ${appointment.ticketNumber}`,
      `WhatsApp: ${SALON_INFO.phone}`,
    ].join('\n')
  );
  const location = encodeURIComponent(`${salonDisplayName}, ${localizedAddress}`);

  const [hours, minutes] = appointment.timeSlot.split(':').map(Number);
  const dateObj = new Date(appointment.date);
  dateObj.setHours(hours, minutes, 0);

  const duration = appointment.totalDurationMinutes || 45;
  const endDateObj = new Date(dateObj.getTime() + duration * 60000);

  const formatIsoForGCal = (d: Date) => {
    return d.toISOString().replace(/-|:|\.\d\d\d/g, '');
  };

  const dates = `${formatIsoForGCal(dateObj)}/${formatIsoForGCal(endDateObj)}`;

  return `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${title}&dates=${dates}&details=${details}&location=${location}`;
}

export function downloadIcsFile(appointment: AppointmentBooking, langOverride?: Language) {
  const targetLang: Language = langOverride || appointment.clientLanguage || 'fr';
  const serviceNames =
    (appointment.cartItemsSummary || []).map((s) => s.name).join(', ') ||
    (appointment.services || []).map((s) => s.name[targetLang] || s.name.fr).join(', ');
  const localizedAddress = (SALON_INFO.address[targetLang] || SALON_INFO.address.fr).replace(/,/g, '\\,');
  const salonDisplayName = SALON_INFO.name[targetLang] || SALON_INFO.name.fr;

  const [hours, minutes] = appointment.timeSlot.split(':').map(Number);
  const start = new Date(appointment.date);
  start.setHours(hours, minutes, 0);
  const duration = appointment.totalDurationMinutes || 45;
  const end = new Date(start.getTime() + duration * 60000);

  const pad = (n: number) => (n < 10 ? '0' + n : n.toString());
  const formatICSDate = (d: Date) => {
    return (
      d.getUTCFullYear() +
      pad(d.getUTCMonth() + 1) +
      pad(d.getUTCDate()) +
      'T' +
      pad(d.getUTCHours()) +
      pad(d.getUTCMinutes()) +
      pad(d.getUTCSeconds()) +
      'Z'
    );
  };

  const icsContent = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Salon Boumlik//Taroudant Barbershop//FR',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:salon-boumlik-${appointment.id}@boumlik.ma`,
    `DTSTAMP:${formatICSDate(new Date())}`,
    `DTSTART:${formatICSDate(start)}`,
    `DTEND:${formatICSDate(end)}`,
    `SUMMARY:${salonDisplayName} - ${appointment.barberName}`,
    `DESCRIPTION:${serviceNames}\\n${appointment.barberName}\\n${getDrinkLabel(appointment.drinkPreference, targetLang)}\\n${appointment.ticketNumber}\\nTel: ${SALON_INFO.phone}`,
    `LOCATION:${localizedAddress}`,
    'STATUS:CONFIRMED',
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');

  const blob = new Blob([icsContent], { type: 'text/calendar;charset=utf-8' });
  const url = window.URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `Salon_Boumlik_${appointment.ticketNumber}.ics`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.URL.revokeObjectURL(url);
}

export function createGmailComposeUrl(toEmail: string, subject: string, body: string): string {
  const encodedTo = encodeURIComponent(toEmail);
  const encodedSubject = encodeURIComponent(subject);
  const encodedBody = encodeURIComponent(body);
  return `https://mail.google.com/mail/?view=cm&fs=1&to=${encodedTo}&su=${encodedSubject}&body=${encodedBody}`;
}

export function createWhatsAppUrl(phoneClean: string, message: string): string {
  const digits = String(phoneClean || '')
    .trim()
    .replace(/^https?:\/\/(?:wa\.me|api\.whatsapp\.com)\//i, '')
    .split(/[?#]/)[0]
    .replace(/\D/g, '');
  const normalizedPhone =
    digits.length < 8
      ? '212635392503'
      : digits.startsWith('00212') && digits.length >= 13
      ? digits.slice(2)
      : digits.startsWith('212')
      ? digits
      : digits.startsWith('0')
      ? `212${digits.slice(1)}`
      : digits.length === 9
      ? `212${digits}`
      : digits;
  return `https://wa.me/${normalizedPhone}?text=${encodeURIComponent(message)}`;
}
