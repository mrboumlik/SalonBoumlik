import { useEffect, useState } from 'react';
import { doc, getDoc, onSnapshot, setDoc } from 'firebase/firestore';
import { Language } from '../types';
import { CIH_BANK_DETAILS, CIH_QR_IMAGE_SRC } from './cihReceipt';
import {
  db,
  extractFirestoreFailure,
  handleFirestoreError,
  isTransientFirestoreUnavailable,
  OperationType,
} from './firebase';
import { MultiLangText } from './i18n';
import {
  emitRealtimeSyncHint,
  registerRealtimeRefreshHandler,
  resetResilientRetry,
  scheduleResilientRetry,
} from './realtimeSync';

export const CONFIG_LANGUAGES: {
  code: Language;
  label: string;
  nativeName: string;
  shortCode: string;
  dir: 'rtl' | 'ltr';
}[] = [
  { code: 'ar', label: 'العربية', nativeName: 'العربية', shortCode: 'AR', dir: 'rtl' },
  { code: 'amz', label: 'الأمازيغية', nativeName: 'ⵜⴰⵎⴰⵣⵉⵖⵜ', shortCode: 'AMZ', dir: 'ltr' },
  { code: 'fr', label: 'الفرنسية', nativeName: 'Français', shortCode: 'FR', dir: 'ltr' },
  { code: 'en', label: 'الإنجليزية', nativeName: 'English', shortCode: 'EN', dir: 'ltr' },
  { code: 'es', label: 'الإسبانية', nativeName: 'Español', shortCode: 'ES', dir: 'ltr' },
  { code: 'zh', label: 'الصينية', nativeName: '中文', shortCode: 'ZH', dir: 'ltr' },
  { code: 'pt', label: 'البرتغالية', nativeName: 'Português', shortCode: 'PT', dir: 'ltr' },
  { code: 'de', label: 'الألمانية', nativeName: 'Deutsch', shortCode: 'DE', dir: 'ltr' },
  { code: 'hi', label: 'الهندية', nativeName: 'हिन्दी', shortCode: 'HI', dir: 'ltr' },
];

export type ConfigEditLocale = Language | 'default';

/**
 * Resolves a MultiLangText value for `lang`, ignoring empty/whitespace translations
 * so an untranslated language cleanly falls back to Arabic -> French -> English -> any filled value.
 */
export function resolveConfigText(
  value: MultiLangText | string | undefined | null,
  lang: Language,
  fallbackText = ''
): string {
  if (!value) return fallbackText;
  if (typeof value === 'string') {
    return value.trim().length > 0 ? value : fallbackText;
  }

  const orderedKeys: Language[] = [
    lang,
    'ar',
    'fr',
    'en',
    'amz',
    'es',
    'zh',
    'pt',
    'de',
    'hi',
  ];

  for (const key of orderedKeys) {
    const candidate = value[key];
    if (typeof candidate === 'string' && candidate.trim().length > 0) {
      return candidate;
    }
  }

  return fallbackText;
}

export function normalizeMultiLangText(
  input: MultiLangText | string | undefined | null,
  fallback?: MultiLangText
): MultiLangText {
  const base: MultiLangText = fallback ? { ...fallback } : {};
  if (!input) return base;
  if (typeof input === 'string') {
    return { ...base, ar: input };
  }
  const merged: MultiLangText = { ...base };
  for (const { code } of CONFIG_LANGUAGES) {
    const val = input[code];
    if (typeof val === 'string') {
      merged[code] = val;
    }
  }
  return merged;
}

export interface BookingFieldOptionConfig {
  id: string;
  value: string;
  label: MultiLangText;
  visible: boolean;
}

export interface BookingFormFieldConfig {
  id: string;
  key: string;
  label: MultiLangText;
  placeholder: MultiLangText;
  helper?: MultiLangText;
  visible: boolean;
  required: boolean;
  type: 'text' | 'tel' | 'email' | 'textarea' | 'select' | 'checkbox';
  options?: string[];
  choiceOptions?: BookingFieldOptionConfig[];
  isCustom?: boolean;
}

export interface PaymentMethodConfig {
  id: string;
  name: MultiLangText;
  badge?: MultiLangText;
  holderName: string;
  accountNumber: string;
  instructions: MultiLangText;
  isDefault?: boolean;
  visible: boolean;
  qrImageUrl?: string;
  isCustom?: boolean;
}

export interface TrackingVisibleElement {
  id: string;
  label: MultiLangText;
  description: MultiLangText;
  visible: boolean;
}

export interface BookingBannerConfig {
  id: string;
  title: MultiLangText;
  message: MultiLangText;
  visible: boolean;
  type: 'info' | 'warning' | 'success';
  isCustom?: boolean;
}

export interface TrackingNoticeConfig {
  id: string;
  title?: MultiLangText;
  notice: MultiLangText;
  visible: boolean;
  type?: 'info' | 'warning' | 'success';
  isCustom?: boolean;
}

export interface LookupRulesConfig {
  visiblePhoneLookup: boolean;
  visibleCodeLookup: boolean;
  defaultLookupMethod: 'phone' | 'code';
  lookupPlaceholder: MultiLangText;
}

export interface BookingAndTrackingConfig {
  id: string;
  bookingFields: BookingFormFieldConfig[];
  paymentMethods: PaymentMethodConfig[];
  trackingElements: TrackingVisibleElement[];
  bookingBanners: BookingBannerConfig[];
  trackingNotices: TrackingNoticeConfig[];
  lookupRules: LookupRulesConfig;
  updatedBy: string;
  updatedAt: string;
}

export const DEFAULT_BOOKING_FIELDS: BookingFormFieldConfig[] = [
  {
    id: 'clientName',
    key: 'clientName',
    label: {
      ar: 'الاسم الكامل',
      amz: 'ⵉⵙⵎ ⵓⵎⵎⵉⴷ',
      fr: 'Nom complet',
      en: 'Full Name',
      es: 'Nombre completo',
      zh: '姓名',
      pt: 'Nome completo',
      de: 'Vollständiger Name',
      hi: 'पूरा नाम',
    },
    placeholder: {
      ar: 'مثال: حسن ايت بومليك',
      amz: 'ⴰⵎⴷⵢⴰ: ⵃⴰⵙⴰⵏ ⴰⵢⵜ ⴱⵓⵎⵍⵉⴽ',
      fr: 'Ex: Hassan Ait Boumlik',
      en: 'e.g. Hassan Ait Boumlik',
      es: 'Ej: Hassan Ait Boumlik',
      zh: '例如：Hassan Ait Boumlik',
      pt: 'Ex.: Hassan Ait Boumlik',
      de: 'z. B. Hassan Ait Boumlik',
      hi: 'उदा. हसन ऐत बूमलिक',
    },
    helper: { ar: '', fr: '', en: '' },
    visible: true,
    required: true,
    type: 'text',
  },
  {
    id: 'clientPhone',
    key: 'clientPhone',
    label: {
      ar: 'رقم الهاتف (مغربي أو دولي)',
      amz: 'ⵓⵟⵟⵓⵏ ⵏ ⵜⵉⵍⵉⴼⵓⵏ',
      fr: 'Téléphone / WhatsApp',
      en: 'Phone / WhatsApp',
      es: 'Teléfono / WhatsApp',
      zh: '手机号 / WhatsApp',
      pt: 'Telefone / WhatsApp',
      de: 'Telefon / WhatsApp',
      hi: 'फ़ोन / WhatsApp',
    },
    placeholder: {
      ar: '06 35 39 25 03 / +33...',
      amz: '06 35 39 25 03 / +33...',
      fr: '06 35 39 25 03 / +33...',
      en: '06 35 39 25 03 / +33...',
      es: '06 35 39 25 03 / +33...',
      zh: '06 35 39 25 03 / +33...',
      pt: '06 35 39 25 03 / +33...',
      de: '06 35 39 25 03 / +33...',
      hi: '06 35 39 25 03 / +33...',
    },
    helper: { ar: '', fr: '', en: '' },
    visible: true,
    required: true,
    type: 'tel',
  },
  {
    id: 'barberSelection',
    key: 'barberSelection',
    label: {
      ar: '2. اختر الحلاق المفضل:',
      amz: '2. ⴼⵔⵏ ⴰⵎⴽⵔⴰⴹ:',
      fr: '2. Choisissez votre barbier :',
      en: '2. Choose your barber:',
      es: '2. Elige tu barbero:',
      zh: '2. 选择您的理发师：',
      pt: '2. Escolha o seu barbeiro:',
      de: '2. Wählen Sie Ihren Friseur:',
      hi: '2. अपना नाई चुनें:',
    },
    placeholder: {
      ar: 'اختر الحلاق المفضل',
      fr: 'Choisir le barbier',
      en: 'Select preferred barber',
    },
    helper: { ar: '', fr: '', en: '' },
    visible: true,
    required: true,
    type: 'select',
  },
  {
    id: 'dateTimeSelection',
    key: 'dateTimeSelection',
    label: {
      ar: '3. التاريخ والتوقيت:',
      amz: '3. ⴰⵙⴰⴽⵓⴷ ⴷ ⵓⴽⵓⴷ:',
      fr: '3. Date & créneau horaire :',
      en: '3. Date & Time Slot:',
      es: '3. Fecha y horario:',
      zh: '3. 日期与时段：',
      pt: '3. Data e horário:',
      de: '3. Datum & Uhrzeit:',
      hi: '3. तारीख़ और समय:',
    },
    placeholder: {
      ar: 'اختر اليوم والوقت المناسب',
      fr: 'Choisir date & heure',
      en: 'Choose date & time',
    },
    helper: { ar: '', fr: '', en: '' },
    visible: true,
    required: true,
    type: 'select',
  },
  {
    id: 'serviceSelection',
    key: 'serviceSelection',
    label: {
      ar: '4. الخدمات والأسعار',
      amz: '4. ⵜⵉⵡⵓⵔⵉⵡⵉⵏ',
      fr: '4. Prestations & Tarifs',
      en: '4. Services & Prices',
      es: '4. Servicios y Tarifas',
      zh: '4. 服务与价格',
      pt: '4. Serviços e Preços',
      de: '4. Leistungen & Preise',
      hi: '4. सेवाएं और कीमतें',
    },
    placeholder: {
      ar: 'اختر الخدمات',
      fr: 'Sélectionnez les services',
      en: 'Select services',
    },
    helper: { ar: '', fr: '', en: '' },
    visible: true,
    required: true,
    type: 'select',
  },
  {
    id: 'drinkPreference',
    key: 'drinkPreference',
    label: {
      ar: 'المشروب المفضل في الضيافة',
      amz: 'ⵜⵉⵙⵙⵉ ⵏ ⵓⵙⵏⵓⴱⴳ',
      fr: 'Boisson offerte au salon',
      en: 'Complimentary Salon Drink',
      es: 'Bebida de cortesía',
      zh: '免费饮品选择',
      pt: 'Bebida de cortesia',
      de: 'Kostenloses Getränk',
      hi: 'मानार्थ पेय विकल्प',
    },
    placeholder: {
      ar: 'اختر مشروبك المفضل',
      fr: 'Choisissez votre boisson',
      en: 'Choose your drink',
    },
    helper: {
      ar: 'ضيافة مجانية من صالون بومليك عند وصولك',
      fr: 'Offert avec plaisir par Salon Boumlik à votre arrivée',
      en: 'Complimentary welcome hospitality from Salon Boumlik',
    },
    visible: false,
    required: false,
    type: 'select',
    options: ['tea', 'coffee', 'water', 'none'],
    choiceOptions: [
      {
        id: 'opt_tea',
        value: 'tea',
        visible: true,
        label: {
          ar: 'شاي مغربي بالنعناع',
          amz: 'ⴰⵜⴰⵢ ⵙ ⵍⵉⵇⴰⵎⵜ',
          fr: 'Thé marocain à la menthe',
          en: 'Moroccan Mint Tea',
          es: 'Té moruno con menta',
          zh: '摩洛哥薄荷茶',
          pt: 'Chá marroquino de menta',
          de: 'Marokkanischer Minztee',
          hi: 'मोरक्कन पुदीना चाय',
        },
      },
      {
        id: 'opt_coffee',
        value: 'coffee',
        visible: true,
        label: {
          ar: 'قهوة إسبريسو',
          amz: 'ⴰⵇⵀⵡⴰ',
          fr: 'Café Expresso',
          en: 'Espresso Coffee',
          es: 'Café Espresso',
          zh: '意式浓缩咖啡',
          pt: 'Café Expresso',
          de: 'Espresso Kaffee',
          hi: 'एस्प्रेसो कॉफी',
        },
      },
      {
        id: 'opt_water',
        value: 'water',
        visible: true,
        label: {
          ar: 'ماء معدني بارد',
          amz: 'ⴰⵎⴰⵏ',
          fr: 'Eau fraîche',
          en: 'Chilled Water',
          es: 'Agua fría',
          zh: '冰镇矿泉水',
          pt: 'Água fresca',
          de: 'Kaltes Wasser',
          hi: 'ठंडा पानी',
        },
      },
      {
        id: 'opt_none',
        value: 'none',
        visible: true,
        label: {
          ar: 'بدون مشروب',
          amz: 'ⴱⵍⴰ ⵜⵉⵙⵙⵉ',
          fr: 'Pas de boisson',
          en: 'No drink',
          es: 'Sin bebida',
          zh: '暂不需要',
          pt: 'Sem bebida',
          de: 'Kein Getränk',
          hi: 'कोई पेय नहीं',
        },
      },
    ],
  },
  {
    id: 'clientNotes',
    key: 'clientNotes',
    label: {
      ar: 'ملاحظات للحلاق',
      amz: 'ⵜⵉⵏⵏⴰⵢⵉⵏ',
      fr: 'Notes pour le barbier',
      en: 'Notes for Barber',
      es: 'Notas',
      zh: '理发师备注',
      pt: 'Notas para o barbeiro',
      de: 'Notizen für den Barbier',
      hi: 'नाई के लिए नोट्स',
    },
    placeholder: {
      ar: 'مثال: تدرج منخفض، تحديد اللحية بالموس...',
      amz: 'ⴰⵔⴰ ⵜⵉⵏⵏⴰⵢⵉⵏ ⵏⵏⴽ...',
      fr: 'Ex: dégradé bas, contours barbe...',
      en: 'e.g., low fade, sharp beard line...',
      es: 'Ej: degradado bajo, perfilado barba...',
      zh: '例：低渐变、修剪胡须轮廓...',
      pt: 'Ex: degradê baixo, contorno da barba...',
      de: 'z. B. Low Fade, scharfe Bartkonturen...',
      hi: 'उदा: लो फ़ेड, शार्प बियर्ड लाइन...',
    },
    helper: { ar: '', fr: '', en: '' },
    visible: true,
    required: false,
    type: 'textarea',
  },
  {
    id: 'clientEmail',
    key: 'clientEmail',
    label: {
      ar: 'الإيميل',
      amz: 'ⵉⵎⴰⵢⵍ',
      fr: 'Email',
      en: 'Email',
      es: 'Correo',
      zh: '邮箱',
      pt: 'E-mail',
      de: 'E-Mail',
      hi: 'ईमेल',
    },
    placeholder: {
      ar: 'nom@exemple.com',
      amz: 'nom@exemple.com',
      fr: 'nom@exemple.com',
      en: 'name@example.com',
      es: 'nombre@ejemplo.com',
      zh: 'name@example.com',
      pt: 'nome@exemplo.com',
      de: 'name@beispiel.de',
      hi: 'name@example.com',
    },
    helper: { ar: '', fr: '', en: '' },
    visible: true,
    required: false,
    type: 'email',
  },
];

export const DEFAULT_PAYMENT_METHODS: PaymentMethodConfig[] = [
  {
    id: 'cih_bank',
    name: {
      ar: 'الدفع أونلاين عبر CIH Bank',
      amz: 'ⴰⴼⵔⴰ ⵙ CIH Bank',
      fr: 'Payer via CIH Bank',
      en: 'Pay online via CIH Bank',
      es: 'Pagar por CIH Bank',
      zh: '通过 CIH Bank 在线支付',
      pt: 'Pagar online via CIH Bank',
      de: 'Online via CIH Bank zahlen',
      hi: 'CIH बैंक से ऑनलाइन भुगतान',
    },
    badge: {
      ar: 'اختياري',
      amz: 'ⴰⴼⵔⴰⵏ',
      fr: 'Optionnel',
      en: 'Optional',
      es: 'Opcional',
      zh: '可选',
      pt: 'Opcional',
      de: 'Optional',
      hi: 'वैकल्पिक',
    },
    holderName: CIH_BANK_DETAILS.accountHolder,
    accountNumber: CIH_BANK_DETAILS.accountNumber,
    instructions: {
      ar: 'التحويل البنكي CIH (اختياري) - مستحسن لتأكيد الموعد مسبقاً دون الحاجة للتنقل للمحل',
      amz: 'ⴰⵙⵉⵡⴹ ⵏ CIH (ⴰⴼⵔⴰⵏ) - ⵉⵜⵜⵓⵙⵓⵜⵔ ⵉ ⵓⵙⵏⵜⵎ ⵏ ⵓⵙⵉⵀⵍ.',
      fr: 'Virement CIH (optionnel) — recommandé pour confirmer à l’avance sans vous déplacer au salon.',
      en: 'CIH transfer (optional) — recommended to confirm in advance without visiting the salon.',
      es: 'Transferencia CIH (opcional) — recomendada para confirmar por adelantado.',
      zh: 'CIH 银行转账（可选）— 建议提前转账以快速确认预约，无需提前到店。',
      pt: 'Transferência CIH (opcional) — recomendada para confirmar antecipadamente sem ir ao salão.',
      de: 'CIH-Überweisung (optional) — empfohlen zur Vorab-Bestätigung ohne Besuch vor Ort.',
      hi: 'CIH ट्रांसफर (वैकल्पिक) — पहले से अपॉइंटमेंट कन्फर्म करने के लिए अनुशंसित।',
    },
    isDefault: true,
    visible: true,
    qrImageUrl: CIH_QR_IMAGE_SRC,
  },
  {
    id: 'cash_at_salon',
    name: {
      ar: 'الدفع نقداً داخل الصالون',
      amz: 'ⴰⵅⵍⵍⵚ ⴳ ⵓⵙⴰⵍⵓⵏ',
      fr: 'Espèces au Salon',
      en: 'Cash at Salon',
      es: 'Efectivo en el salón',
      zh: '到店现金支付',
      pt: 'Dinheiro no salão',
      de: 'Barzahlung im Salon',
      hi: 'सैलून में नकद भुगतान',
    },
    badge: {
      ar: 'في المحل',
      amz: 'ⴳ ⵓⵙⴰⵍⵓⵏ',
      fr: 'Sur place',
      en: 'At Salon',
      es: 'En el salón',
      zh: '到店',
      pt: 'No local',
      de: 'Vor Ort',
      hi: 'सैलून में',
    },
    holderName: 'صالون بومليك - تارودانت',
    accountNumber: 'الدفع عند الوصول للكرسي',
    instructions: {
      ar: 'ادفع نقداً عند وصولك للصالون (شارع بئر أنزران، تارودانت).',
      amz: 'ⵅⵍⵍⵚ ⵉⴷⵔⵉⵎⵏ ⴳ ⵓⵙⴰⵍⵓⵏ (ⵜⴰⵔⵓⴷⴰⵏⵜ).',
      fr: 'Payez en espèces à votre arrivée au salon à Taroudant.',
      en: 'Pay in cash upon arrival at the salon in Taroudant.',
      es: 'Paga en efectivo al llegar al salón en Taroudant.',
      zh: '抵达塔鲁丹特门店后现场现金付款即可。',
      pt: 'Pague em dinheiro ao chegar ao salão em Taroudant.',
      de: 'Barzahlung bei Ankunft im Salon in Taroudant.',
      hi: 'तारूदांत सैलून पहुंचने पर नकद भुगतान करें।',
    },
    isDefault: false,
    visible: true,
  },
];

export const DEFAULT_TRACKING_ELEMENTS: TrackingVisibleElement[] = [
  {
    id: 'loyalty_card',
    label: {
      ar: 'بطاقة برنامج الولاء والنقاط',
      amz: 'ⵜⴰⴽⴰⵕⴹⴰ ⵏ ⵜⵏⴼⵍⵓⵙⵜ',
      fr: 'Carte de Fidélité & Points',
      en: 'Loyalty Progress & Points Card',
      es: 'Tarjeta de Fidelidad y Puntos',
      zh: '会员积分与奖励卡片',
      pt: 'Cartão de Fidelidade e Pontos',
      de: 'Treuekarte & Punktestand',
      hi: 'लॉयल्टी और पॉइंट्स कार्ड',
    },
    description: {
      ar: 'عرض تقدم الزيارات المؤكدة واستبدال النقاط',
      fr: 'Afficher les visites validées et l’échange de points',
      en: 'Show verified visits progress and points redemption',
    },
    visible: true,
  },
  {
    id: 'booking_details',
    label: {
      ar: 'تفاصيل الموعد والخدمات المختارة',
      amz: 'ⵉⴼⵔⵓⵔⵉⵜⵏ ⵏ ⵓⵙⵉⵀⵍ',
      fr: 'Détails du RDV & Prestations',
      en: 'Appointment & Services Summary',
      es: 'Resumen de Cita y Servicios',
      zh: '预约详情与所选服务',
      pt: 'Resumo da Marcação e Serviços',
      de: 'Termin- & Leistungsübersicht',
      hi: 'अपॉइंटमेंट और सेवाओं का विवरण',
    },
    description: {
      ar: 'عرض الزبون، التاريخ، التوقيت، وتفاصيل الخدمات',
      fr: 'Afficher client, date, créneau et prestations',
      en: 'Show client, date, slot and itemized services',
    },
    visible: true,
  },
  {
    id: 'barber_chair',
    label: {
      ar: 'كرسي الحلاق المسؤول',
      amz: 'ⴰⵙⵖⵉⵎ ⵏ ⵓⵎⴽⵕⴰⴹ',
      fr: 'Chaise du barbier assigné',
      en: 'Assigned Barber Chair',
      es: 'Barbero Asignado',
      zh: '指定理发师与座椅',
      pt: 'Barbeiro Escolhido',
      de: 'Zugewiesener Barbier',
      hi: 'चयनित नाई',
    },
    description: {
      ar: 'اسم الحلاق المختار وتفاصيل الكرسي',
      fr: 'Nom du barbier et fauteuil réservé',
      en: 'Assigned barber name and reserved chair info',
    },
    visible: true,
  },
  {
    id: 'checkin_qr',
    label: {
      ar: 'رمز الوصول السريع (Check-In QR)',
      amz: 'ⴰⵙⵏⵉ ⵏ ⵓⴽⵛⵓⵎ (Check-In QR)',
      fr: 'QR Code Check-In (Arrivée Rapide)',
      en: 'Fast Arrival Check-In QR',
      es: 'QR Check-In de Llegada Rápida',
      zh: '快速签到二维码 (Check-In QR)',
      pt: 'QR Code Check-In (Chegada Rápida)',
      de: 'Schnell-Check-In QR-Code',
      hi: 'त्वरित आगमन चेक-इन QR',
    },
    description: {
      ar: 'أظهر هذا الرمز للحلاق عند وصولك لتسجيل الحضور فوراً.',
      fr: 'Présentez ce QR au barbier à votre arrivée pour un check-in instantané.',
      en: 'Show this QR code to your barber upon arrival for instant check-in.',
    },
    visible: true,
  },
  {
    id: 'payment_status',
    label: {
      ar: 'معلومات الأداء البنكي ورفع إيصال CIH',
      amz: 'ⵉⵏⵖⵎⵉⵙⵏ ⵏ CIH ⴷ ⵜⵏⴼⵓⵍⵜ',
      fr: 'Infos Bancaires CIH & Envoi du Reçu',
      en: 'CIH Bank Info & Receipt Upload',
      es: 'Datos CIH y Envío de Recibo',
      zh: 'CIH 银行账户信息与回执上传',
      pt: 'Dados Bancários CIH e Envio de Comprovante',
      de: 'CIH-Bankdaten & Beleg-Upload',
      hi: 'CIH बैंक जानकारी और रसीद अपलोड',
    },
    description: {
      ar: 'عرض الحسابات البنكية ورفع إيصال التحويل',
      fr: 'Afficher les comptes bancaires et joindre le reçu',
      en: 'Show bank transfer accounts and upload payment receipt',
    },
    visible: true,
  },
  {
    id: 'quick_actions',
    label: {
      ar: 'أزرار التواصل واتساب وإلغاء الموعد',
      amz: 'ⴰⵏⵢⴰⵍⴽⴰⵎ WhatsApp ⴷ ⵓⵙⵔⵓⵙ',
      fr: 'Boutons WhatsApp & Annulation',
      en: 'WhatsApp Contact & Cancel Buttons',
      es: 'Botones de WhatsApp y Cancelación',
      zh: 'WhatsApp 联系与取消预约按钮',
      pt: 'Botões WhatsApp e Cancelamento',
      de: 'WhatsApp-Kontakt & Stornierung',
      hi: 'WhatsApp संपर्क और रद्दीकरण बटन',
    },
    description: {
      ar: 'زر واتساب الصالون وخيار إلغاء أو تعديل الموعد',
      fr: 'Bouton WhatsApp direct et option d’annulation',
      en: 'Direct salon WhatsApp button and appointment cancellation',
    },
    visible: true,
  },
  {
    id: 'booking_history',
    label: {
      ar: 'سجل الحجوزات السابق',
      amz: 'ⴰⵎⵣⵔⵓⵢ ⵏ ⵉⵙⵉⵀⵍⵏ',
      fr: 'Historique Complet CRM',
      en: 'Full Booking History Archive',
      es: 'Historial Completo de Reservas',
      zh: '完整历史预约记录',
      pt: 'Histórico Completo de Reservas',
      de: 'Gesamte Buchungshistorie',
      hi: 'पिछली बुकिंग का इतिहास',
    },
    description: {
      ar: 'عرض أرشيف الحجوزات السابقة للزبون',
      fr: 'Afficher l’archive des rendez-vous passés',
      en: 'Show client past appointments archive',
    },
    visible: true,
  },
];

export const DEFAULT_BOOKING_TRACKING_CONFIG: BookingAndTrackingConfig = {
  id: 'bookingAndTrackingConfig',
  bookingFields: DEFAULT_BOOKING_FIELDS,
  paymentMethods: DEFAULT_PAYMENT_METHODS,
  trackingElements: DEFAULT_TRACKING_ELEMENTS,
  bookingBanners: [],
  trackingNotices: [
    {
      id: 'notice_arrival',
      title: {
        ar: 'تنبيه الحضور',
        amz: 'ⵜⴰⵏⵏⴰⵢⵜ ⵏ ⵓⵍⴽⴰⵎ',
        fr: 'Rappel d’arrivée',
        en: 'Arrival Reminder',
        es: 'Recordatorio de llegada',
        zh: '到店提醒',
        pt: 'Lembrete de chegada',
        de: 'Ankunftshinweis',
        hi: 'आगमन अनुस्मारक',
      },
      notice: {
        ar: 'يرجى الحضور قبل موعدك بـ 5 دقائق لضمان خدمتك في الوقت المحدد.',
        amz: 'ⵜⵜⵅⵉⵍⴽ ⴰⵡⴷ 5 ⵏ ⵜⵓⵙⴷⵉⴷⵉⵏ ⴷⴰⵜ ⵏ ⵓⵙⵉⵀⴰⵔ ⵏⵏⴽ.',
        fr: 'Veuillez arriver 5 minutes avant votre heure pour un service ponctuel.',
        en: 'Please arrive 5 minutes before your scheduled time for prompt service.',
        es: 'Por favor llega 5 minutos antes de tu cita programada.',
        zh: '请提前 5 分钟到店，以便准时为您服务。',
        pt: 'Por favor, chegue 5 minutos antes do horário marcado.',
        de: 'Bitte erscheinen Sie 5 Minuten vor Ihrem Termin.',
        hi: 'समय पर सेवा के लिए कृपया अपने निर्धारित समय से 5 मिनट पहले पहुंचें।',
      },
      visible: false,
      type: 'info',
    },
  ],
  lookupRules: {
    visiblePhoneLookup: true,
    visibleCodeLookup: true,
    defaultLookupMethod: 'phone',
    lookupPlaceholder: {
      ar: 'أدخل رقم هاتفك أو كود التذكرة (مثال: #SB-1024)',
      amz: 'ⵙⵙⴽⵛⵎ ⵜⵉⵍⵉⴼⵓⵏ ⵏⵖ ⵜⵉⴽⵉ (#SB-1024)',
      fr: 'Entrez votre téléphone ou code de ticket (#SB-1024)',
      en: 'Enter your phone number or ticket code (#SB-1024)',
      es: 'Ingresa tu teléfono o código (#SB-1024)',
      zh: '输入您的手机号或票号 (#SB-1024)',
      pt: 'Digite seu telefone ou código (#SB-1024)',
      de: 'Telefonnummer oder Ticketcode eingeben (#SB-1024)',
      hi: 'अपना फ़ोन नंबर या टिकट कोड दर्ज करें (#SB-1024)',
    },
  },
  updatedBy: 'Master Admin',
  updatedAt: new Date().toISOString(),
};

const SETTINGS_COLLECTION = 'settings';
const CONFIG_DOC_ID = 'bookingAndTrackingConfig';

let cachedConfig: BookingAndTrackingConfig = DEFAULT_BOOKING_TRACKING_CONFIG;
let hasHydratedConfig = false;
const configListeners = new Set<(config: BookingAndTrackingConfig) => void>();
let activeConfigUnsub: (() => void) | null = null;
let configRefreshUnsub: (() => void) | null = null;

function mergeChoiceOptions(
  rawField: Partial<BookingFormFieldConfig>,
  defField?: BookingFormFieldConfig
): BookingFieldOptionConfig[] | undefined {
  if (Array.isArray(rawField.choiceOptions) && rawField.choiceOptions.length > 0) {
    return rawField.choiceOptions.map((opt, index) => ({
      id: opt.id || `opt_${index}_${Date.now()}`,
      value: String(opt.value || opt.id || `opt_${index}`),
      label: normalizeMultiLangText(opt.label),
      visible: opt.visible !== false,
    }));
  }

  if (Array.isArray(rawField.options) && rawField.options.length > 0) {
    return rawField.options.map((val, index) => {
      const defMatch = defField?.choiceOptions?.find((c) => c.value === val);
      return {
        id: defMatch?.id || `opt_${val}_${index}`,
        value: val,
        label: defMatch ? { ...defMatch.label } : { ar: val, fr: val, en: val },
        visible: true,
      };
    });
  }

  return defField?.choiceOptions ? defField.choiceOptions.map((o) => ({ ...o, label: { ...o.label } })) : undefined;
}

function normalizeField(
  raw: Partial<BookingFormFieldConfig>,
  def?: BookingFormFieldConfig
): BookingFormFieldConfig {
  const type = raw.type || def?.type || 'text';
  const choiceOptions = type === 'select' ? mergeChoiceOptions(raw, def) : undefined;
  return {
    id: raw.id || def?.id || `field_${Date.now()}`,
    key: raw.key || def?.key || raw.id || `field_${Date.now()}`,
    label: normalizeMultiLangText(raw.label, def?.label),
    placeholder: normalizeMultiLangText(raw.placeholder, def?.placeholder),
    helper: normalizeMultiLangText(raw.helper, def?.helper),
    visible: typeof raw.visible === 'boolean' ? raw.visible : def?.visible ?? true,
    required: typeof raw.required === 'boolean' ? raw.required : def?.required ?? false,
    type,
    options: choiceOptions ? choiceOptions.map((o) => o.value) : raw.options,
    choiceOptions,
    isCustom: Boolean(raw.isCustom ?? def?.isCustom),
  };
}

function normalizePaymentMethod(
  raw: Partial<PaymentMethodConfig>,
  def?: PaymentMethodConfig
): PaymentMethodConfig {
  return {
    id: raw.id || def?.id || `pay_${Date.now()}`,
    name: normalizeMultiLangText(raw.name, def?.name),
    badge: normalizeMultiLangText(raw.badge, def?.badge),
    holderName: raw.holderName ?? def?.holderName ?? '',
    accountNumber: raw.accountNumber ?? def?.accountNumber ?? '',
    instructions: normalizeMultiLangText(raw.instructions, def?.instructions),
    isDefault: Boolean(raw.isDefault ?? def?.isDefault),
    visible: typeof raw.visible === 'boolean' ? raw.visible : def?.visible ?? true,
    qrImageUrl: raw.qrImageUrl !== undefined ? raw.qrImageUrl : def?.qrImageUrl,
    isCustom: raw.isCustom ?? (def ? false : true),
  };
}

function normalizeTrackingElement(
  raw: Partial<TrackingVisibleElement>,
  def?: TrackingVisibleElement
): TrackingVisibleElement {
  return {
    id: raw.id || def?.id || `el_${Date.now()}`,
    label: normalizeMultiLangText(raw.label, def?.label),
    description: normalizeMultiLangText(raw.description, def?.description),
    visible: typeof raw.visible === 'boolean' ? raw.visible : def?.visible ?? true,
  };
}

function parseConfigSnapshot(
  exists: boolean,
  raw?: Partial<BookingAndTrackingConfig>
): BookingAndTrackingConfig {
  if (!exists || !raw) {
    return DEFAULT_BOOKING_TRACKING_CONFIG;
  }

  // Merge booking fields while preserving saved order & adding any newly introduced defaults
  const rawFields = Array.isArray(raw.bookingFields) && raw.bookingFields.length > 0
    ? raw.bookingFields
    : DEFAULT_BOOKING_FIELDS;
  const seenFieldIds = new Set<string>();
  const normalizedFields: BookingFormFieldConfig[] = rawFields.map((rf) => {
    const def = DEFAULT_BOOKING_FIELDS.find((d) => d.id === rf.id || d.key === rf.key);
    seenFieldIds.add(rf.id || rf.key || '');
    return normalizeField(rf, def);
  });
  for (const def of DEFAULT_BOOKING_FIELDS) {
    if (!seenFieldIds.has(def.id) && !seenFieldIds.has(def.key)) {
      normalizedFields.push(normalizeField(def, def));
    }
  }

  // Merge payment methods while preserving saved order
  const rawPayments = Array.isArray(raw.paymentMethods) && raw.paymentMethods.length > 0
    ? raw.paymentMethods
    : DEFAULT_PAYMENT_METHODS;
  const seenPaymentIds = new Set<string>();
  const normalizedPayments: PaymentMethodConfig[] = rawPayments.map((rp) => {
    const def = DEFAULT_PAYMENT_METHODS.find((d) => d.id === rp.id);
    seenPaymentIds.add(rp.id || '');
    return normalizePaymentMethod(rp, def);
  });
  for (const def of DEFAULT_PAYMENT_METHODS) {
    if (!seenPaymentIds.has(def.id)) {
      normalizedPayments.push(normalizePaymentMethod(def, def));
    }
  }

  // Merge tracking elements while preserving saved order & adding any newly introduced defaults
  const rawElements = Array.isArray(raw.trackingElements) && raw.trackingElements.length > 0
    ? raw.trackingElements
    : DEFAULT_TRACKING_ELEMENTS;
  const seenElementIds = new Set<string>();
  const normalizedElements: TrackingVisibleElement[] = rawElements.map((re) => {
    const def = DEFAULT_TRACKING_ELEMENTS.find((d) => d.id === re.id);
    seenElementIds.add(re.id || '');
    return normalizeTrackingElement(re, def);
  });
  for (const def of DEFAULT_TRACKING_ELEMENTS) {
    if (!seenElementIds.has(def.id)) {
      normalizedElements.push(normalizeTrackingElement(def, def));
    }
  }

  const normalizedBanners: BookingBannerConfig[] = Array.isArray(raw.bookingBanners)
    ? raw.bookingBanners.map((b, idx) => ({
        id: b.id || `banner_${idx}`,
        title: normalizeMultiLangText(b.title),
        message: normalizeMultiLangText(b.message),
        visible: typeof b.visible === 'boolean' ? b.visible : true,
        type: b.type || 'info',
        isCustom: b.isCustom ?? true,
      }))
    : DEFAULT_BOOKING_TRACKING_CONFIG.bookingBanners;

  const normalizedNotices: TrackingNoticeConfig[] = Array.isArray(raw.trackingNotices)
    ? raw.trackingNotices.map((n, idx) => {
        const def = DEFAULT_BOOKING_TRACKING_CONFIG.trackingNotices.find((d) => d.id === n.id);
        return {
          id: n.id || `notice_${idx}`,
          title: normalizeMultiLangText(n.title, def?.title),
          notice: normalizeMultiLangText(n.notice, def?.notice),
          visible: typeof n.visible === 'boolean' ? n.visible : true,
          type: n.type || def?.type || 'info',
          isCustom: n.isCustom ?? (def ? false : true),
        };
      })
    : DEFAULT_BOOKING_TRACKING_CONFIG.trackingNotices;

  const rawLookup = raw.lookupRules;
  const lookupRules: LookupRulesConfig = {
    visiblePhoneLookup:
      typeof rawLookup?.visiblePhoneLookup === 'boolean'
        ? rawLookup.visiblePhoneLookup
        : DEFAULT_BOOKING_TRACKING_CONFIG.lookupRules.visiblePhoneLookup,
    visibleCodeLookup:
      typeof rawLookup?.visibleCodeLookup === 'boolean'
        ? rawLookup.visibleCodeLookup
        : DEFAULT_BOOKING_TRACKING_CONFIG.lookupRules.visibleCodeLookup,
    defaultLookupMethod:
      rawLookup?.defaultLookupMethod || DEFAULT_BOOKING_TRACKING_CONFIG.lookupRules.defaultLookupMethod,
    lookupPlaceholder: normalizeMultiLangText(
      rawLookup?.lookupPlaceholder,
      DEFAULT_BOOKING_TRACKING_CONFIG.lookupRules.lookupPlaceholder
    ),
  };

  return {
    id: CONFIG_DOC_ID,
    bookingFields: normalizedFields,
    paymentMethods: normalizedPayments,
    trackingElements: normalizedElements,
    bookingBanners: normalizedBanners,
    trackingNotices: normalizedNotices,
    lookupRules,
    updatedBy: raw.updatedBy || 'Master Admin',
    updatedAt: raw.updatedAt || new Date().toISOString(),
  };
}

function commitConfigCache(next: BookingAndTrackingConfig, broadcastHint = false): void {
  cachedConfig = next;
  hasHydratedConfig = true;
  configListeners.forEach((cb) => {
    try {
      cb(cachedConfig);
    } catch (err) {
      console.warn('Booking & tracking config listener error:', err);
    }
  });
  if (broadcastHint) {
    emitRealtimeSyncHint('settings');
  }
}

function ensureConfigListener() {
  const ref = doc(db, SETTINGS_COLLECTION, CONFIG_DOC_ID);

  if (!configRefreshUnsub) {
    configRefreshUnsub = registerRealtimeRefreshHandler(
      'booking_tracking_config',
      'settings',
      async () => {
        if (configListeners.size === 0) return;
        if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
        ensureConfigListener();
        try {
          const snap = await getDoc(ref);
          commitConfigCache(parseConfigSnapshot(snap.exists(), snap.data() as Partial<BookingAndTrackingConfig>));
        } catch (err) {
          const diag = extractFirestoreFailure(err, 'getDoc', `${SETTINGS_COLLECTION}/${CONFIG_DOC_ID}`);
          if (isTransientFirestoreUnavailable(diag)) {
            console.warn('[BookingTrackingConfig] Wake refresh deferred (offline/unavailable):', diag);
          } else {
            console.error('[BookingTrackingConfig] Wake refresh failed:', diag);
          }
        }
      }
    );
  }

  if (activeConfigUnsub) return;

  activeConfigUnsub = onSnapshot(
    ref,
    (snap) => {
      resetResilientRetry('booking_tracking_config');
      commitConfigCache(parseConfigSnapshot(snap.exists(), snap.data() as Partial<BookingAndTrackingConfig>));
    },
    (error) => {
      const diag = extractFirestoreFailure(error, 'onSnapshot', `${SETTINGS_COLLECTION}/${CONFIG_DOC_ID}`);
      if (isTransientFirestoreUnavailable(diag)) {
        console.warn('[BookingTrackingConfig] Firestore listener temporarily unavailable:', diag);
      } else {
        console.error('[BookingTrackingConfig] Firestore listener failed:', diag);
      }
      if (activeConfigUnsub) {
        try {
          activeConfigUnsub();
        } catch {}
        activeConfigUnsub = null;
      }
      scheduleResilientRetry(
        'booking_tracking_config',
        () => configListeners.size > 0,
        () => ensureConfigListener(),
        error
      );
    }
  );
}

export function subscribeToBookingAndTrackingConfig(
  onData: (config: BookingAndTrackingConfig) => void
): () => void {
  configListeners.add(onData);
  ensureConfigListener();
  if (hasHydratedConfig) {
    onData(cachedConfig);
  }
  return () => {
    configListeners.delete(onData);
    if (configListeners.size === 0) {
      resetResilientRetry('booking_tracking_config');
      if (activeConfigUnsub) {
        activeConfigUnsub();
        activeConfigUnsub = null;
      }
      if (configRefreshUnsub) {
        configRefreshUnsub();
        configRefreshUnsub = null;
      }
      hasHydratedConfig = false;
    }
  };
}

function stripUndefinedDeep<T>(input: T): T {
  if (Array.isArray(input)) {
    return input.map((item) => stripUndefinedDeep(item)) as unknown as T;
  }
  if (input && typeof input === 'object') {
    const clean: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(input as Record<string, unknown>)) {
      if (val !== undefined) {
        clean[key] = stripUndefinedDeep(val);
      }
    }
    return clean as T;
  }
  return input;
}

export async function saveBookingAndTrackingConfig(
  patch: Partial<BookingAndTrackingConfig>,
  updatedBy: string
): Promise<BookingAndTrackingConfig> {
  const merged = stripUndefinedDeep({
    ...cachedConfig,
    ...patch,
    id: CONFIG_DOC_ID,
    updatedBy: String(updatedBy || '').trim().slice(0, 100) || 'Master Admin',
    updatedAt: new Date().toISOString(),
  });
  const next: BookingAndTrackingConfig = {
    id: CONFIG_DOC_ID,
    bookingFields: Array.isArray(merged.bookingFields) && merged.bookingFields.length > 0
      ? merged.bookingFields.slice(0, 40)
      : DEFAULT_BOOKING_FIELDS,
    paymentMethods: Array.isArray(merged.paymentMethods) && merged.paymentMethods.length > 0
      ? merged.paymentMethods.slice(0, 20)
      : DEFAULT_PAYMENT_METHODS,
    trackingElements: Array.isArray(merged.trackingElements)
      ? merged.trackingElements.slice(0, 40)
      : DEFAULT_TRACKING_ELEMENTS,
    bookingBanners: Array.isArray(merged.bookingBanners)
      ? merged.bookingBanners.slice(0, 20)
      : [],
    trackingNotices: Array.isArray(merged.trackingNotices)
      ? merged.trackingNotices.slice(0, 20)
      : [],
    lookupRules: merged.lookupRules || DEFAULT_BOOKING_TRACKING_CONFIG.lookupRules,
    updatedBy: merged.updatedBy,
    updatedAt: merged.updatedAt,
  };

  const path = `${SETTINGS_COLLECTION}/${CONFIG_DOC_ID}`;
  try {
    await setDoc(doc(db, SETTINGS_COLLECTION, CONFIG_DOC_ID), next);
    commitConfigCache(next, true);
    return next;
  } catch (error) {
    const diag = extractFirestoreFailure(error, 'setDoc', path);
    console.error('[BookingTrackingConfig] Firestore write failed:', {
      databaseId: diag.databaseId,
      docPath: diag.docPath,
      operation: diag.operation,
      errorCode: diag.errorCode,
      errorMessage: diag.errorMessage,
      payloadKeys: Object.keys(next),
      error,
    });
    handleFirestoreError(error, OperationType.WRITE, path);
    throw error;
  }
}

export function useBookingAndTrackingConfig(): BookingAndTrackingConfig {
  const [config, setConfig] = useState<BookingAndTrackingConfig>(cachedConfig);

  useEffect(() => {
    const unsub = subscribeToBookingAndTrackingConfig(setConfig);
    return () => unsub();
  }, []);

  return config;
}
