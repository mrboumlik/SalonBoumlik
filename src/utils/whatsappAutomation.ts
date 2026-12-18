import { AppointmentBooking, Language } from '../types';
import { safeStorageGet, safeStorageSet } from './safeBrowser';
import { pickLang } from './i18n';

export type WhatsAppProvider = 'green-api' | 'ultramsg';

export interface WhatsAppAutomationConfig {
  enabled: boolean;
  provider: WhatsAppProvider;
  apiUrl: string;
  instanceId: string;
  token: string;
  reminderMinutesBefore: number;
  autoSendOnConfirm: boolean;
  autoSendOnReschedule: boolean;
}

const WHATSAPP_AUTOMATION_STORAGE_KEY = 'salon_boumlik_wa_automation_v1';

const DEFAULT_CONFIG: WhatsAppAutomationConfig = {
  enabled: false,
  provider: 'green-api',
  apiUrl: 'https://api.green-api.com',
  instanceId: '',
  token: '',
  reminderMinutesBefore: 60,
  autoSendOnConfirm: true,
  autoSendOnReschedule: true,
};

export function getWhatsAppAutomationConfig(): WhatsAppAutomationConfig {
  try {
    const raw = safeStorageGet(WHATSAPP_AUTOMATION_STORAGE_KEY, 'local');
    if (raw) {
      const parsed = JSON.parse(raw);
      return { ...DEFAULT_CONFIG, ...parsed };
    }
  } catch (err) {
    console.warn('Could not read WhatsApp automation config:', err);
  }
  return DEFAULT_CONFIG;
}

export function saveWhatsAppAutomationConfig(config: WhatsAppAutomationConfig): void {
  try {
    safeStorageSet(WHATSAPP_AUTOMATION_STORAGE_KEY, JSON.stringify(config), 'local');
  } catch (err) {
    console.warn('Could not save WhatsApp automation config:', err);
  }
}

export function formatMoroccanWhatsAppNumber(phone: string): string {
  const trimmed = String(phone || '')
    .trim()
    .replace(/^https?:\/\/(?:wa\.me|api\.whatsapp\.com)\//i, '')
    .split(/[?#]/)[0];
  const digits = trimmed.replace(/\D/g, '');
  if (digits.length < 8) return '212635392503';
  if (trimmed.startsWith('+') && !digits.startsWith('212')) {
    return digits;
  }
  if (trimmed.startsWith('00') && !digits.startsWith('00212') && digits.length >= 10) {
    return digits.slice(2);
  }
  if (digits.startsWith('00212') && digits.length >= 13) return digits.slice(2);
  if (digits.startsWith('212')) return digits;
  if (digits.startsWith('0')) return `212${digits.slice(1)}`;
  return `212${digits}`;
}

/**
 * Builds a direct WhatsApp reminder link (`https://wa.me/...`) for a client credit record.
 * Strictly preserves client privacy: shows ONLY amount owed and optional credit date
 * (never leaks internal staff client aliases or private notes).
 */
export function buildCreditWhatsAppReminderUrl(params: {
  clientPhone?: string;
  clientName?: string;
  amountOwedMAD: number;
  creditDate?: string;
  creditorName?: string;
  note?: string;
  lang?: Language;
}): string | null {
  const digits = String(params.clientPhone || '').replace(/\D/g, '');
  if (digits.length < 6) return null;

  const waPhone = formatMoroccanWhatsAppNumber(params.clientPhone || '');
  const creditor = (params.creditorName || 'صالون بومليك').trim();
  const amount = Math.max(0, Math.round(Number(params.amountOwedMAD) || 0));
  const cleanDate = params.creditDate?.trim() || '';

  const targetLang: Language = params.lang || 'ar';
  const text = pickLang(targetLang, {
    fr: `Bonjour, petit rappel amical de Salon Boumlik (${creditor}) concernant votre reste à payer de ${amount} MAD.${cleanDate ? `\nDate du crédit : ${cleanDate}` : ''}\nMerci et à bientôt !`,
    en: `Hello, friendly reminder from Salon Boumlik (${creditor}) regarding your remaining balance of ${amount} MAD.${cleanDate ? `\nCredit date: ${cleanDate}` : ''}\nThank you!`,
    es: `Hola, recordatorio cordial de Salon Boumlik (${creditor}) sobre su saldo pendiente de ${amount} MAD.${cleanDate ? `\nFecha del crédito: ${cleanDate}` : ''}\n¡Gracias!`,
    amz: `ⴰⵣⵓⵍ، ⴰⵙⴽⵜⵉ ⵙⴳ ⵙⴰⵍⵓⵏ ⴱⵓⵎⵍⵉⴽ (${creditor}) ⵖⴼ ⵜⵎⵔⵡⴰⵙⵜ ⵏ ${amount} MAD.${cleanDate ? `\nⴰⵙⴰⴽⵓⴷ : ${cleanDate}` : ''}\nⵜⴰⵏⵎⵎⵉⵔⵜ!`,
    zh: `您好，来自 Salon Boumlik (${creditor}) 的友好提醒：您当前尚有待结余款 ${amount} MAD。${cleanDate ? `\n赊账日期：${cleanDate}` : ''}\n感谢您的光临！`,
    pt: `Olá, lembrete amigável do Salon Boumlik (${creditor}) referente ao valor em aberto de ${amount} MAD.${cleanDate ? `\nData do crédito: ${cleanDate}` : ''}\nObrigado!`,
    de: `Hallo, freundliche Erinnerung von Salon Boumlik (${creditor}) zu Ihrem offenen Betrag von ${amount} MAD.${cleanDate ? `\nKreditdatum: ${cleanDate}` : ''}\nVielen Dank!`,
    hi: `नमस्ते, Salon Boumlik (${creditor}) की ओर से आपकी बकाया राशि ${amount} MAD के लिए विनम्र अनुस्मारक।${cleanDate ? `\nक्रेडिट तिथि: ${cleanDate}` : ''}\nधन्यवाद!`,
    ar: `السلام عليكم، تذكير ودي من صالون بومليك (${creditor}) بخصوص المبلغ المستحق (الكريدي): ${amount} درهم.${cleanDate ? `\nتاريخ الكريدي: ${cleanDate}` : ''}\nمرحباً بك في أي وقت!`,
  });

  return `https://wa.me/${waPhone}?text=${encodeURIComponent(text)}`;
}

export type WhatsAppRequestKind = 'booking' | 'inquiry' | 'quote' | 'cih';

export interface WhatsAppInquiryMessageParams {
  lang: Language;
  requestType?: WhatsAppRequestKind;
  servicesText?: string;
  estimatedPriceMAD?: number | null;
  barberName?: string;
  clientName?: string;
  clientPhone?: string;
  ticketNumber?: string;
  date?: string;
  timeSlot?: string;
  notes?: string;
  includeMessagePrompt?: boolean;
}

/**
 * Formats outgoing WhatsApp (`wa.me`) booking & inquiry messages cleanly
 * with clear line breaks and structured, readable fields.
 */
export function buildWhatsAppInquiryMessage(params: WhatsAppInquiryMessageParams): string {
  const {
    lang,
    requestType = 'inquiry',
    servicesText,
    estimatedPriceMAD,
    barberName,
    clientName,
    clientPhone,
    ticketNumber,
    date,
    timeSlot,
    notes,
    includeMessagePrompt = false,
  } = params;

  const greeting = pickLang(lang, {
    ar: 'السلام عليكم،',
    amz: 'ⴰⵣⵓⵍ ⴼⵍⵍⴰⵡⵏ،',
    en: 'Hello,',
    es: 'Hola,',
    fr: 'Bonjour,',
    zh: '您好，',
    pt: 'Olá,',
    de: 'Hallo,',
    hi: 'नमस्ते,',
  });

  const salonHeader = pickLang(lang, {
    ar: 'صالون بومليك — تارودانت',
    amz: 'ⵙⴰⵍⵓⵏ ⴱⵓⵎⵍⵉⴽ — ⵜⴰⵔⵓⴷⴰⵏⵜ',
    fr: 'Salon Boumlik — Taroudant',
    en: 'Salon Boumlik — Taroudant',
    es: 'Salon Boumlik — Taroudant',
    zh: 'Salon Boumlik — 塔鲁丹特',
    pt: 'Salon Boumlik — Taroudant',
    de: 'Salon Boumlik — Taroudant',
    hi: 'Salon Boumlik — तारूदांत',
  });

  const requestTypeLabel = pickLang(lang, {
    ar: 'نوع الطلب',
    amz: 'ⴰⵏⴰⵡ ⵏ ⵜⵓⵜⵜⵔⴰ',
    en: 'Request Type',
    es: 'Tipo de solicitud',
    fr: 'Type de demande',
    zh: '请求类型',
    pt: 'Tipo de pedido',
    de: 'Anfragetyp',
    hi: 'अनुरोध प्रकार',
  });

  const requestTypeValue =
    requestType === 'booking'
      ? pickLang(lang, {
          ar: 'حجز موعد',
          amz: 'ⴰⵙⵔⵓⵙ ⵏ ⵓⵙⵉⵀⵍ',
          en: 'Appointment Booking',
          es: 'Reserva de cita',
          fr: 'Demande de rendez-vous',
          zh: '预约理发',
          pt: 'Agendamento',
          de: 'Terminbuchung',
          hi: 'अपॉइंटमेंट बुकिंग',
        })
      : requestType === 'quote'
      ? pickLang(lang, {
          ar: 'حجز موعد واستفسار عن السعر',
          amz: 'ⴰⵙⵔⵓⵙ ⴷ ⵓⵜⵉⴳ',
          en: 'Booking & Price Inquiry',
          es: 'Reserva y presupuesto',
          fr: 'Rendez-vous & devis',
          zh: '预约及价格咨询',
          pt: 'Marcação e Orçamento',
          de: 'Termin & Preisanfrage',
          hi: 'बुकिंग और कीमत जानकारी',
        })
      : requestType === 'cih'
      ? pickLang(lang, {
          ar: 'إرسال إيصال التحويل البنكي CIH لتأكيد الحجز',
          amz: 'ⵜⴰⵏⴼⵓⵍⵜ ⵏ CIH ⵉ ⵓⵙⵏⵜⵎ',
          en: 'CIH Bank Transfer Receipt Confirmation',
          es: 'Confirmación de transferencia CIH',
          fr: 'Confirmation de virement CIH',
          zh: 'CIH 银行转账凭证确认',
          pt: 'Confirmação de transferência CIH',
          de: 'CIH-Überweisungsbestätigung',
          hi: 'CIH बैंक ट्रांसफर रसीद पुष्टि',
        })
      : pickLang(lang, {
          ar: 'استفسار عام',
          amz: 'ⴰⵙⵇⵙⵉ',
          en: 'General Inquiry',
          es: 'Consulta general',
          fr: 'Demande de renseignements',
          zh: '一般咨询',
          pt: 'Consulta geral',
          de: 'Allgemeine Anfrage',
          hi: 'सामान्य पूछताछ',
        });

  const headerLines = [salonHeader, `${requestTypeLabel}: ${requestTypeValue}`];
  if (ticketNumber) {
    const ticketLabel = pickLang(lang, {
      ar: 'رقم التذكرة',
      amz: 'ⵜⵉⴽⵉ',
      en: 'Ticket',
      es: 'Ticket',
      fr: 'Ticket',
      zh: '预约编号',
      pt: 'Bilhete',
      de: 'Ticket',
      hi: 'टिकट नंबर',
    });
    headerLines.push(`${ticketLabel}: #${ticketNumber.replace(/^#+/, '')}`);
  }

  const detailLines: string[] = [];

  if (servicesText && servicesText.trim()) {
    const label = pickLang(lang, {
      ar: 'الخدمة / الباقة المختارة',
      amz: 'ⵜⴰⵡⵓⵔⵉ ⵉⵜⵜⵓⵙⵜⵢⵏ',
      en: 'Selected Service / Pack',
      es: 'Servicio / Pack seleccionado',
      fr: 'Service / Pack sélectionné',
      zh: '所选项目 / 套餐',
      pt: 'Serviço / Pack selecionado',
      de: 'Ausgewählte Leistung / Paket',
      hi: 'चयनित सेवा / पैक',
    });
    detailLines.push(`${label}: ${servicesText.trim()}`);
  }

  if (typeof estimatedPriceMAD === 'number' && Number.isFinite(estimatedPriceMAD) && estimatedPriceMAD > 0) {
    const label = pickLang(lang, {
      ar: 'السعر التقديري',
      amz: 'ⴰⵜⵉⴳ',
      en: 'Estimated Price',
      es: 'Precio estimado',
      fr: 'Prix estimé',
      zh: '预估金额',
      pt: 'Preço estimado',
      de: 'Geschätzter Preis',
      hi: 'अनुमानित शुल्क',
    });
    detailLines.push(`${label}: ${Math.round(estimatedPriceMAD)} MAD`);
  }

  if (barberName && barberName.trim()) {
    const label = pickLang(lang, {
      ar: 'الحلاق المفضل',
      amz: 'ⴰⵎⴽⵔⴰⴹ',
      en: 'Preferred Barber',
      es: 'Barbero preferido',
      fr: 'Barbier souhaité',
      zh: '指定理发师',
      pt: 'Barbeiro preferido',
      de: 'Gewünschter Barbier',
      hi: 'पसंदीदा नाई',
    });
    detailLines.push(`${label}: ${barberName.trim()}`);
  }

  if (date && date.trim()) {
    const label = pickLang(lang, {
      ar: 'التاريخ',
      amz: 'ⴰⵙⴰⴽⵓⴷ',
      en: 'Date',
      es: 'Fecha',
      fr: 'Date',
      zh: '日期',
      pt: 'Data',
      de: 'Datum',
      hi: 'तारीख',
    });
    detailLines.push(`${label}: ${date.trim()}`);
  }

  if (timeSlot && timeSlot.trim()) {
    const label = pickLang(lang, {
      ar: 'التوقيت',
      amz: 'ⴰⴽⵓⴷ',
      en: 'Time',
      es: 'Hora',
      fr: 'Horaire',
      zh: '时间',
      pt: 'Horário',
      de: 'Uhrzeit',
      hi: 'समय',
    });
    detailLines.push(`${label}: ${timeSlot.trim()}`);
  }

  const clientLines: string[] = [];
  if (clientName && clientName.trim()) {
    const label = pickLang(lang, {
      ar: 'الاسم',
      amz: 'ⵉⵙⵎ',
      en: 'Name',
      es: 'Nombre',
      fr: 'Nom',
      zh: '姓名',
      pt: 'Nome',
      de: 'Name',
      hi: 'नाम',
    });
    clientLines.push(`${label}: ${clientName.trim()}`);
  }

  if (clientPhone && clientPhone.trim()) {
    const label = pickLang(lang, {
      ar: 'الهاتف',
      amz: 'ⵜⵉⵍⵉⴼⵓⵏ',
      en: 'Phone',
      es: 'Teléfono',
      fr: 'Téléphone',
      zh: '电话',
      pt: 'Telefone',
      de: 'Telefon',
      hi: 'फ़ोन',
    });
    clientLines.push(`${label}: ${clientPhone.trim()}`);
  }

  const sections: string[] = [greeting, headerLines.join('\n')];
  if (detailLines.length > 0) sections.push(detailLines.join('\n'));
  if (clientLines.length > 0) sections.push(clientLines.join('\n'));

  if (notes && notes.trim()) {
    const msgLabel = pickLang(lang, {
      ar: 'الرسالة',
      amz: 'ⵜⴰⴱⵔⴰⵜ',
      en: 'Message',
      es: 'Mensaje',
      fr: 'Message',
      zh: '留言',
      pt: 'Mensagem',
      de: 'Nachricht',
      hi: 'संदेश',
    });
    sections.push(`${msgLabel}:\n${notes.trim()}`);
  } else if (includeMessagePrompt) {
    const promptLabel = pickLang(lang, {
      ar: 'استفساري:',
      amz: 'ⴰⵙⵇⵙⵉ ⵉⵏⵓ:',
      en: 'My message:',
      es: 'Mi consulta:',
      fr: 'Mon message :',
      zh: '我的咨询内容：',
      pt: 'A minha mensagem:',
      de: 'Meine Nachricht:',
      hi: 'मेरा संदेश:',
    });
    sections.push(`${promptLabel}\n`);
  }

  return sections.join('\n\n');
}

/**
 * Dynamically formats full booking details for manual WhatsApp clicks
 * on BOTH client tickets and admin dashboard tickets in the target language.
 */
export function buildClientTicketWhatsAppMessage(
  booking: AppointmentBooking,
  langOverride?: Language
): string {
  const targetLang: Language = langOverride || booking.clientLanguage || 'ar';
  const cleanTicket = `#${booking.ticketNumber.replace(/^#+/, '')}`;
  const servicesList =
    (booking.cartItemsSummary || []).map((s) => s.name).join(' + ') ||
    (booking.services || []).map((s) => pickLang(targetLang, s.name)).join(' + ') ||
    'Salon Boumlik';
  const barber = booking.barberName;
  const total = booking.finalTotalMAD ?? 0;

  let statusText = '';
  if (booking.status === 'confirmed') {
    statusText = pickLang(targetLang, {
      ar: 'تم تأكيد وقبول الموعد',
      amz: 'ⵉⵜⵜⵓⵙⵙⴷⴰ ⵓⵙⵔⵓⵙ',
      es: 'Cita confirmada',
      en: 'Appointment Confirmed',
      fr: 'Rendez-vous confirmé',
      zh: '预约已确认',
      pt: 'Agendamento Confirmado',
      de: 'Termin bestätigt',
      hi: 'अपॉइंटमेंट की पुष्टि हुई',
    });
  } else if (booking.status === 'rescheduled' && booking.rescheduledTo) {
    const slotTxt = `${booking.rescheduledTo.date} — ${booking.rescheduledTo.time}`;
    statusText = pickLang(targetLang, {
      ar: `تم اقتراح موعد جديد: ${slotTxt}`,
      amz: `ⴰⴽⵓⴷ ⴰⵎⴰⵢⵏⵓ : ${slotTxt}`,
      es: `Nuevo horario propuesto: ${slotTxt}`,
      en: `New time proposed: ${slotTxt}`,
      fr: `Nouvel horaire proposé : ${slotTxt}`,
      zh: `建议的新时间：${slotTxt}`,
      pt: `Novo horário proposto: ${slotTxt}`,
      de: `Neuer Terminvorschlag: ${slotTxt}`,
      hi: `नया प्रस्तावित समय: ${slotTxt}`,
    });
  } else if (booking.status === 'cancelled') {
    statusText = pickLang(targetLang, {
      ar: 'تم إلغاء الموعد',
      amz: 'ⵉⵜⵜⵓⵙⵔ ⵓⵙⵉⵀⵍ',
      es: 'Cita cancelada',
      en: 'Appointment Cancelled',
      fr: 'Rendez-vous annulé',
      zh: '预约已取消',
      pt: 'Agendamento Cancelado',
      de: 'Termin storniert',
      hi: 'अपॉइंटमेंट रद्द',
    });
  } else if (booking.status === 'flexible_pending') {
    statusText = pickLang(targetLang, {
      ar: 'طلب مرن (في انتظار تحديد التوقيت)',
      amz: 'ⵜⵓⵜⵜⵔⴰ ⵉⵔⵓⵅⴰⵏ',
      es: 'Horario flexible (por asignar)',
      en: 'Flexible queue (time pending)',
      fr: 'Demande flexible (créneau à confirmer)',
      zh: '灵活排队（待定时间）',
      pt: 'Horário flexível (a confirmar)',
      de: 'Flexible Anfrage (Uhrzeit folgt)',
      hi: 'लचीला समय (निर्धारण लंबित)',
    });
  } else if (booking.status === 'rejected') {
    statusText = pickLang(targetLang, {
      ar: 'التوقيت غير متاح',
      amz: 'ⴰⴽⵓⴷ ⵓⵔ ⵉⵍⵍⵉ',
      es: 'Horario no disponible',
      en: 'Time slot unavailable',
      fr: 'Créneau indisponible',
      zh: '该时段不可用',
      pt: 'Horário indisponível',
      de: 'Zeitfenster nicht verfügbar',
      hi: 'समय उपलब्ध नहीं है',
    });
  } else {
    statusText = pickLang(targetLang, {
      ar: 'بانتظار موافقة الحلاق',
      es: 'Pendiente de aprobación del barbero',
      en: 'Pending Barber Approval',
      amz: 'ⵉⵜⵜⵔⴰⵊⵓ ⴰⵙⵏⵜⵎ ⵏ ⵓⵎⴽⵕⴰⴹ',
      fr: 'En attente d’approbation du barbier',
      zh: '等待理发师确认',
      pt: 'A aguardar aprovação do barbeiro',
      de: 'Wartet auf Barbier-Bestätigung',
      hi: 'नाई की स्वीकृति लंबित',
    });
  }

  const displayTime =
    booking.timeSlot === 'FLEXIBLE'
      ? pickLang(targetLang, {
          ar: 'أقرب وقت متاح',
          en: 'Earliest Available',
          es: 'Próxima hora disponible',
          amz: 'ⴰⴽⵓⴷ ⵉⵇⵔⴱⵏ',
          fr: 'Premier créneau disponible',
          zh: '最早可用时段',
          pt: 'Primeiro horário disponível',
          de: 'Nächstmöglicher Termin',
          hi: 'निकटतम उपलब्ध समय',
        })
      : booking.timeSlot;

  const cihLine = booking.cihReceiptName
    ? `${pickLang(targetLang, {
        ar: 'إيصال CIH المرفق',
        fr: 'Reçu CIH joint',
        amz: 'ⵜⴰⵏⴼⵓⵍⵜ CIH',
        en: 'Attached CIH Receipt',
        es: 'Comprobante CIH adjunto',
        zh: '已附 CIH 转账凭证',
        pt: 'Comprovativo CIH anexado',
        de: 'CIH-Beleg beigefügt',
        hi: 'संलग्न CIH रसीद',
      })}: ${booking.cihReceiptName}`
    : '';

  const greetingLine = pickLang(targetLang, {
    ar: 'السلام عليكم،',
    amz: 'ⴰⵣⵓⵍ ⴼⵍⵍⴰⵡⵏ،',
    en: 'Hello,',
    es: 'Hola,',
    fr: 'Bonjour,',
    zh: '您好，',
    pt: 'Olá,',
    de: 'Hallo,',
    hi: 'नमस्ते,',
  });
  const headerLine = pickLang(targetLang, {
    ar: 'صالون بومليك — تارودانت',
    amz: 'ⵙⴰⵍⵓⵏ ⴱⵓⵎⵍⵉⴽ — ⵜⴰⵔⵓⴷⴰⵏⵜ',
    fr: 'Salon Boumlik — Taroudant',
    en: 'Salon Boumlik — Taroudant',
    es: 'Salon Boumlik — Taroudant',
    zh: 'Salon Boumlik — 塔鲁丹特',
    pt: 'Salon Boumlik — Taroudant',
    de: 'Salon Boumlik — Taroudant',
    hi: 'Salon Boumlik — तारूदांत',
  });
  const kindLine = pickLang(targetLang, {
    ar: 'نوع الطلب: متابعة / حجز موعد',
    amz: 'ⴰⵏⴰⵡ ⵏ ⵜⵓⵜⵜⵔⴰ: ⴰⵙⵔⵓⵙ',
    en: 'Request Type: Appointment Booking',
    es: 'Tipo de solicitud: Reserva de cita',
    fr: 'Type de demande : Suivi de rendez-vous',
    zh: '请求类型：预约跟进',
    pt: 'Tipo de pedido: Acompanhamento de marcação',
    de: 'Anfrage: Terminverfolgung',
    hi: 'अनुरोध प्रकार: अपॉइंटमेंट विवरण',
  });
  const ticketLbl = pickLang(targetLang, {
    ar: 'رقم التذكرة',
    amz: 'ⵜⵉⴽⵉ',
    en: 'Ticket',
    es: 'Ticket',
    fr: 'Ticket',
    zh: '预约编号',
    pt: 'Bilhete',
    de: 'Ticket',
    hi: 'टिकट',
  });
  const srvLbl = pickLang(targetLang, {
    ar: 'الخدمة / الباقة',
    amz: 'ⵜⵉⵡⵓⵔⵉⵡⵉⵏ',
    en: 'Selected Service / Pack',
    es: 'Servicio / Pack',
    fr: 'Service / Pack',
    zh: '项目 / 套餐',
    pt: 'Serviço / Pack',
    de: 'Leistung / Paket',
    hi: 'सेवा / पैक',
  });
  const priceLbl = pickLang(targetLang, {
    ar: 'السعر التقديري',
    amz: 'ⴰⵜⵉⴳ',
    en: 'Estimated Price',
    es: 'Precio estimado',
    fr: 'Prix estimé',
    zh: '预估费用',
    pt: 'Preço estimado',
    de: 'Geschätzter Preis',
    hi: 'अनुमानित शुल्क',
  });
  const barberLbl = pickLang(targetLang, {
    ar: 'الحلاق',
    amz: 'ⴰⵎⴽⵔⴰⴹ',
    en: 'Barber',
    es: 'Barbero',
    fr: 'Barbier',
    zh: '理发师',
    pt: 'Barbeiro',
    de: 'Barbier',
    hi: 'नाई',
  });
  const dateTimeLbl = pickLang(targetLang, {
    ar: 'التاريخ والتوقيت',
    amz: 'ⴰⵙⴰⴽⵓⴷ',
    en: 'Date & Time',
    es: 'Fecha y hora',
    fr: 'Date & créneau',
    zh: '日期与时间',
    pt: 'Data e hora',
    de: 'Datum & Uhrzeit',
    hi: 'तारीख व समय',
  });
  const clientLbl = pickLang(targetLang, {
    ar: 'الزبون',
    amz: 'ⴰⵎⵙⴰⵖ',
    en: 'Client',
    es: 'Cliente',
    fr: 'Client',
    zh: '顾客',
    pt: 'Cliente',
    de: 'Kunde',
    hi: 'ग्राहक',
  });
  const statusLbl = pickLang(targetLang, {
    ar: 'الحالة',
    amz: 'ⴰⴷⴷⴰⴷ',
    en: 'Status',
    es: 'Estado',
    fr: 'Statut',
    zh: '状态',
    pt: 'Estado',
    de: 'Status',
    hi: 'स्थिति',
  });

  return [
    greetingLine,
    [headerLine, kindLine, `${ticketLbl}: ${cleanTicket}`].join('\n'),
    [
      `${srvLbl}: ${servicesList}`,
      `${priceLbl}: ${total} MAD`,
      `${barberLbl}: ${barber}`,
      `${dateTimeLbl}: ${booking.date} — ${displayTime}`,
    ].join('\n'),
    [`${clientLbl}: ${booking.clientName}`, `${statusLbl}: ${statusText}`, cihLine]
      .filter(Boolean)
      .join('\n'),
  ].join('\n\n');
}

export type ReminderTriggerType = 'confirmation' | 'reschedule' | 'reminder_1h';

export function buildAutomatedReminderMessage(
  booking: AppointmentBooking,
  trigger: ReminderTriggerType
): string {
  const baseDetails = buildClientTicketWhatsAppMessage(booking, booking.clientLanguage || 'ar');
  if (trigger === 'reminder_1h') {
    const lang = booking.clientLanguage || 'ar';
    const prefix = pickLang(lang, {
      ar: 'تذكير تلقائي باقتراب موعدك في صالون بومليك:',
      en: 'Automatic reminder for your upcoming Salon Boumlik appointment:',
      es: 'Recordatorio automático de tu próxima cita en Salon Boumlik:',
      amz: 'ⴰⵙⴽⵜⵉ ⵏ ⵓⵙⵉⵀⵍ ⵏⵏⴽ ⴳ ⵙⴰⵍⵓⵏ ⴱⵓⵎⵍⵉⴽ:',
      fr: 'Rappel automatique pour votre rendez-vous au Salon Boumlik :',
      zh: 'Salon Boumlik 预约临近自动提醒：',
      pt: 'Lembrete automático do seu próximo horário no Salon Boumlik:',
      de: 'Automatische Erinnerung an Ihren Termin bei Salon Boumlik:',
      hi: 'Salon Boumlik में आपके आगामी अपॉइंटमेंट का स्वचालित अनुस्मारक:',
    });
    return `${prefix}\n\n${baseDetails}`;
  }
  return baseDetails;
}

export interface WhatsAppDispatchResult {
  success: boolean;
  provider: WhatsAppProvider;
  reason?: string;
}

/**
 * Frontend API dispatch hook compatible with Green-API and UltraMsg gateways.
 * Only sends when explicitly configured and enabled by the salon owner in Admin Dashboard.
 */
export async function dispatchAutomatedWhatsAppMessage(
  booking: AppointmentBooking,
  trigger: ReminderTriggerType,
  configOverride?: WhatsAppAutomationConfig
): Promise<WhatsAppDispatchResult> {
  const config = configOverride || getWhatsAppAutomationConfig();

  if (!config.enabled) {
    return { success: false, provider: config.provider, reason: 'disabled' };
  }

  if (!config.instanceId.trim() || !config.token.trim()) {
    return { success: false, provider: config.provider, reason: 'missing_credentials' };
  }

  const phoneIntl = formatMoroccanWhatsAppNumber(booking.clientPhone);
  const message = buildAutomatedReminderMessage(booking, trigger);

  try {
    if (config.provider === 'green-api') {
      const baseUrl = (config.apiUrl || 'https://api.green-api.com').replace(/\/+$/, '');
      const endpoint = `${baseUrl}/waInstance${encodeURIComponent(config.instanceId.trim())}/sendMessage/${encodeURIComponent(config.token.trim())}`;
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chatId: `${phoneIntl}@c.us`,
          message,
        }),
      });
      if (!res.ok) {
        return { success: false, provider: 'green-api', reason: `HTTP ${res.status}` };
      }
      return { success: true, provider: 'green-api' };
    }

    // UltraMsg Gateway
    const baseUrl = (config.apiUrl || 'https://api.ultramsg.com').replace(/\/+$/, '');
    const endpoint = `${baseUrl}/${encodeURIComponent(config.instanceId.trim())}/messages/chat`;
    const body = new URLSearchParams({
      token: config.token.trim(),
      to: `+${phoneIntl}`,
      body: message,
    });
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: body.toString(),
    });
    if (!res.ok) {
      return { success: false, provider: 'ultramsg', reason: `HTTP ${res.status}` };
    }
    return { success: true, provider: 'ultramsg' };
  } catch (err) {
    return {
      success: false,
      provider: config.provider,
      reason: err instanceof Error ? err.message : 'network_error',
    };
  }
}

/**
 * Generates a short human-readable verification code (e.g. SB-4829)
 * for external WhatsApp confirmation and unified ticket lookup.
 */
export function generateBookingVerificationCode(): string {
  const num = Math.floor(1000 + Math.random() * 9000);
  return `SB-${num}`;
}

export interface ExternalBookingWhatsAppConfirmParams {
  lang: Language;
  verificationCode: string;
  clientName: string;
  clientPhone: string;
  barberName: string;
  servicesText: string;
  date: string;
  timeSlot: string;
  totalPriceMAD: number;
}

/**
 * Builds the pre-filled WhatsApp message containing client name, barber,
 * services, date/time, price, and the verification code SB-XXXX.
 */
export function buildBookingWhatsAppConfirmMessage(
  params: ExternalBookingWhatsAppConfirmParams
): string {
  const { lang } = params;
  const cleanCode = params.verificationCode.replace(/^#+/, '');
  const displayTime =
    params.timeSlot === 'FLEXIBLE'
      ? pickLang(lang, {
          ar: 'أقرب وقت متاح',
          en: 'Earliest Available',
          es: 'Próxima hora disponible',
          amz: 'ⴰⴽⵓⴷ ⵉⵇⵔⴱⵏ',
          fr: 'Premier créneau disponible',
          zh: '最早可用时段',
          pt: 'Primeiro horário disponível',
          de: 'Nächstmöglicher Termin',
          hi: 'निकटतम उपलब्ध समय',
        })
      : params.timeSlot;

  const fallbackService = pickLang(lang, {
    ar: 'حلاقة',
    en: 'Haircut',
    es: 'Corte',
    amz: 'ⵜⴰⴽⵔⴹⴰ',
    fr: 'Coupe',
    zh: '理发',
    pt: 'Corte',
    de: 'Haarschnitt',
    hi: 'हेयरकट',
  });

  return [
    pickLang(lang, {
      ar: 'السلام عليكم صالون بومليك،',
      en: 'Hello Salon Boumlik,',
      es: 'Hola Salon Boumlik,',
      amz: 'ⴰⵣⵓⵍ Salon Boumlik,',
      fr: 'Bonjour Salon Boumlik,',
      zh: '您好 Salon Boumlik，',
      pt: 'Olá Salon Boumlik,',
      de: 'Hallo Salon Boumlik,',
      hi: 'नमस्ते Salon Boumlik,',
    }),
    pickLang(lang, {
      ar: `طلب حجز موعد — رمز التذكرة: ${cleanCode} (بانتظار موافقة الحلاق)`,
      en: `Appointment Request — Ticket Code: ${cleanCode} (Pending Barber Approval)`,
      es: `Solicitud de cita — Código: ${cleanCode} (Pendiente de aprobación del barbero)`,
      amz: `ⴰⵙⵓⵜⵔ ⵏ ⵓⵙⵉⵀⴰⵔ — ⴰⵙⵏⵉ: ${cleanCode} (ⵉⵜⵜⵔⴰⵊⵓ ⴰⵙⵏⵜⵎ ⵏ ⵓⵎⴽⵕⴰⴹ)`,
      fr: `Demande de rendez-vous — Code : ${cleanCode} (En attente d’approbation du barbier)`,
      zh: `预约申请 — 编号：${cleanCode}（等待理发师确认）`,
      pt: `Pedido de Marcação — Código: ${cleanCode} (A aguardar aprovação do barbeiro)`,
      de: `Terminanfrage — Code: ${cleanCode} (Wartet auf Bestätigung)`,
      hi: `अपॉइंटमेंट अनुरोध — कोड: ${cleanCode} (नाई की स्वीकृति लंबित)`,
    }),
    `${pickLang(lang, { ar: 'الاسم', en: 'Client', es: 'Cliente', amz: 'ⵉⵙⵎ', fr: 'Client', zh: '姓名', pt: 'Cliente', de: 'Kunde', hi: 'नाम' })}: ${params.clientName.trim()}`,
    `${pickLang(lang, { ar: 'الهاتف', en: 'Phone', es: 'Teléfono', amz: 'ⵜⵉⵍⵉⴼⵓⵏ', fr: 'Téléphone', zh: '电话', pt: 'Telefone', de: 'Telefon', hi: 'फ़ोन' })}: ${params.clientPhone.trim()}`,
    `${pickLang(lang, { ar: 'الحلاق', en: 'Barber', es: 'Barbero', amz: 'ⴰⵎⴽⵕⴰⴹ', fr: 'Barbier', zh: '理发师', pt: 'Barbeiro', de: 'Barbier', hi: 'नाई' })}: ${params.barberName}`,
    `${pickLang(lang, { ar: 'الخدمات', en: 'Services', es: 'Servicios', amz: 'ⵜⵉⵡⵓⵔⵉⵡⵉⵏ', fr: 'Services', zh: '项目', pt: 'Serviços', de: 'Leistungen', hi: 'सेवाएं' })}: ${params.servicesText || fallbackService}`,
    `${pickLang(lang, { ar: 'التاريخ والوقت', en: 'Date & Time', es: 'Fecha y hora', amz: 'ⴰⵙⴰⴽⵓⴷ ⴷ ⵓⴽⵓⴷ', fr: 'Date & Heure', zh: '日期与时间', pt: 'Data e Hora', de: 'Datum & Uhrzeit', hi: 'तारीख व समय' })}: ${params.date} — ${displayTime}`,
    `${pickLang(lang, { ar: 'المجموع', en: 'Total', es: 'Total', amz: 'ⴰⵖⵔⵓⴷ', fr: 'Total', zh: '总计', pt: 'Total', de: 'Gesamt', hi: 'कुल' })}: ${params.totalPriceMAD} MAD`,
  ].join('\n');
}

export function buildBookingWhatsAppConfirmUrl(
  salonWhatsappDigits: string,
  params: ExternalBookingWhatsAppConfirmParams
): string {
  const digits = formatMoroccanWhatsAppNumber(salonWhatsappDigits || '212635392503');
  const message = buildBookingWhatsAppConfirmMessage(params);
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}

