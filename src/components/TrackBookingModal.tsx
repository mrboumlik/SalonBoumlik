import React, { useState, useEffect } from 'react';
import { 
  X, 
  Search, 
  Ticket, 
  Phone, 
  Calendar, 
  Clock, 
  User, 
  CheckCircle2, 
  AlertCircle, 
  Clock3, 
  XCircle, 
  Sparkles,
  MessageCircle,
  Copy,
  Scissors,
  RefreshCw,
  Camera,
  Bell,
  Upload,
  Building2,
  Check,
  ChevronDown,
  ChevronUp,
  FileCheck,
  History,
  Award,
  Star,
  Gift,
  Coins,
  QrCode,
  ScanLine,
  ShieldCheck,
  HelpCircle
} from 'lucide-react';
import { Html5Qrcode } from 'html5-qrcode';
import QRCode from 'qrcode';
import { useLanguage } from '../context/LanguageContext';
import { BrandMark } from './BrandMark';
import { SalonRulesCard } from './SalonRulesCard';
import { safeCopyToClipboard } from '../utils/safeBrowser';
import { safeCompareAsc, safeCompareDesc } from '../utils/safeCoerce';
import { buildBookingCheckInQrPayload, parseScannedQrResult } from '../utils/clientQr';
import { 
  subscribeToBookings,
  getAllBookings,
  findPublicClientBookings,
  findVerifiedClientBookings,
  normalizeMoroccanPhoneDigits,
  clientRescheduleResponse,
  cancelClientBooking,
  updateBookingCihReceipt
} from '../utils/bookingStore';
import {
  verifyBookingAccessProof,
} from '../utils/bookingSecurity';
import { fetchCrmProfileByPhone, redeemLoyaltyPointsForDiscount } from '../utils/crmStore';
import {
  computeBookingLoyaltyPoints,
  computeLoyaltyProgress,
  computeClientPointsSummary,
  getEffectiveLoyaltyTiers,
  getVerifiedVisitsCount,
  LOYALTY_POINT_TIERS,
  LoyaltyPointRewardTier,
} from '../utils/loyaltyEngine';
import {
  computePointsCashValueMAD,
  formatMADValue,
  useLoyaltyConfig,
} from '../utils/loyaltyConfigStore';
import {
  getRememberedVerifiedPairs,
  rememberTrackedTicket,
} from '../utils/clientReminderWatcher';
import { 
  sendDualAlert,
  showToast
} from '../utils/notifications';
import {
  detectNotificationEnvironment,
  ResilientNotificationResult,
} from '../utils/webPushClient';
import { NotificationStatusBanner } from './NotificationStatusBanner';
import {
  buildClientTicketWhatsAppMessage,
  buildWhatsAppInquiryMessage,
} from '../utils/whatsappAutomation';
import { processCihReceiptFile } from '../utils/cihReceipt';
import { CihBankLogo } from './CihBankLogo';
import { CihBankTransferDetails } from './CihBankTransferDetails';
import { LoyaltyProgressCard } from './LoyaltyProgressCard';
import { AppointmentBooking, BookingAccessProof, BookingStatus, CrmClientProfile, Language } from '../types';
import { SALON_INFO } from '../data/barbershopData';
import { pickLang } from '../utils/i18n';
import { getGiftLabel } from '../utils/pricingEngine';
import {
  resolveConfigText,
  useBookingAndTrackingConfig,
} from '../utils/bookingTrackingStore';
import {
  formatSalonDisplayPhone,
  normalizeSalonWhatsappDigits,
  useSalonProfileSettings,
} from '../utils/salonSettingsStore';
import { formatServerTimestampCasablanca } from '../utils/trustedTime';
import {
  formatDateDMY,
  formatDateTimeDMY,
  formatTimeHM,
  useTimeFormatMode,
} from '../utils/dateFormat';
import { submitBarberReview, useFirestoreReviews } from '../utils/reviewsStore';
import { resolveEffectiveServicePrices, useShopPricingConfig } from '../utils/shopPricingStore';
import { ModalPortal } from './ModalPortal';
import { BidiToken } from './BidiToken';

interface TrackBookingModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialSearch?: string;
  inlinePage?: boolean;
  onBookNew?: () => void;
  allowStaffAccess?: boolean;
}

const CheckInQrPassBox: React.FC<{
  booking: AppointmentBooking;
  lang: Language;
  customTitle?: string;
  customDescription?: string;
}> = ({
  booking,
  lang,
  customTitle,
  customDescription,
}) => {
  const [qrUrl, setQrUrl] = useState<string>('');

  useEffect(() => {
    let active = true;
    const payload = buildBookingCheckInQrPayload({
      ticketNumber: booking.ticketNumber,
      checkInToken: booking.checkInToken,
      clientPhone: booking.clientPhone,
    });
    QRCode.toDataURL(payload, {
      width: 200,
      margin: 1,
      color: { dark: '#09090B', light: '#FFFFFF' },
    })
      .then((url) => {
        if (active) setQrUrl(url);
      })
      .catch(console.error);
    return () => {
      active = false;
    };
  }, [booking.ticketNumber, booking.checkInToken, booking.clientPhone]);

  if (booking.status === 'cancelled' || booking.status === 'rejected') {
    return null;
  }

  return (
    <div className="p-3 rounded-xl bg-emerald-50 dark:bg-[#151A24] border border-emerald-200 dark:border-emerald-500/35 flex items-center justify-between gap-3">
      <div className="space-y-1 text-xs min-w-0">
        <div className="font-black text-emerald-800 dark:text-emerald-300 flex items-center gap-1.5">
          <ScanLine className="w-4 h-4 shrink-0" />
          <span>
            {customTitle ||
              pickLang(lang, {
                ar: 'رمز الوصول السريع (Check-In QR)',
                fr: 'QR Code Check-In (Arrivée Rapide)',
                amz: 'ⴰⵙⵏⵉ ⵏ ⵓⴽⵛⵓⵎ (Check-In QR)',
                en: 'Fast Arrival Check-In QR',
                es: 'QR Check-In de Llegada Rápida',
                zh: '快速签到二维码 (Check-In QR)',
                pt: 'QR Code Check-In (Chegada Rápida)',
                de: 'Schnell-Check-In QR-Code',
                hi: 'त्वरित आगमन चेक-इन QR',
              })}
          </span>
        </div>
        <p className="text-[11px] text-stone-600 dark:text-zinc-400 leading-relaxed">
          {booking.checkedInAt
            ? pickLang(lang, {
                ar: '✓ تم تسجيل وصولك بالصالون بنجاح!',
                fr: '✓ Arrivée enregistrée au salon !',
                amz: '✓ ⵉⵜⵜⵓⵣⵎⵎⴻⵎ ⵓⴽⵛⵓⵎ ⵏⵏⴽ!',
                en: '✓ Your arrival has been checked in!',
                es: '✓ ¡Llegada registrada con éxito!',
                zh: '✓ 您已成功在店内完成签到！',
                pt: '✓ A sua chegada foi registada no salão!',
                de: '✓ Deine Ankunft im Salon wurde eingecheckt!',
                hi: '✓ सैलून में आपका आगमन सफलतापूर्वक दर्ज हो गया है!',
              })
            : ['pending', 'pending_quote', 'flexible_pending'].includes(booking.status)
            ? pickLang(lang, {
                ar: 'بانتظار موافقة الحلاق — يُستعمل هذا الرمز عند تأكيد الحجز وحضورك للصالون.',
                fr: 'En attente de validation du barbier — ce QR servira à votre arrivée.',
                amz: 'ⵉⵜⵜⵔⴰⵊⵓ ⴰⵙⵏⵜⵎ ⵏ ⵓⵎⴽⵕⴰⴹ — ⵙⵙⴽⵏ QR ⴰⴷ ⵉⵖ ⵜⵍⴽⵎⴷ.',
                en: 'Awaiting barber approval — present this QR code upon arrival once approved.',
                es: 'Pendiente de aprobación del barbero — muestra este QR al llegar una vez aprobado.',
                zh: '等待理发师确认——批准后到店出示此二维码即可签到。',
                pt: 'A aguardar aprovação do barbeiro — apresente este QR à chegada após confirmação.',
                de: 'Wartet auf Freigabe — nach Bestätigung diesen QR-Code bei Ankunft vorzeigen.',
                hi: 'नाई की स्वीकृति की प्रतीक्षा है — स्वीकृति के बाद पहुंचने पर यह QR दिखाएं।',
              })
            : customDescription ||
              pickLang(lang, {
                ar: 'أظهر هذا الرمز للحلاق عند وصولك لتسجيل الحضور فوراً.',
                fr: 'Présentez ce QR au barbier à votre arrivée pour un check-in instantané.',
                amz: 'ⵙⵙⴽⵏ QR ⴰⴷ ⵉ ⵓⵎⴽⵕⴰⴹ ⵉⵖ ⵜⵍⴽⵎⴷ.',
                en: 'Show this QR code to your barber upon arrival for instant check-in.',
                es: 'Muestra este QR a tu barbero al llegar para registrarte al instante.',
                zh: '到店时向理发师出示此二维码即可立即完成签到。',
                pt: 'Mostre este código QR ao barbeiro à chegada para check-in imediato.',
                de: 'Zeige diesen QR-Code bei Ankunft deinem Friseur für den sofortigen Check-in.',
                hi: 'तुरंत चेक-इन के लिए पहुंचने पर अपने नाई को यह QR कोड दिखाएं।',
              })}
        </p>
        <div className="flex flex-wrap items-center gap-2 pt-0.5">
          {(booking.clientPhone || booking.checkInToken) && (
            <span dir="ltr" className="font-mono text-[10px] px-2 py-0.5 rounded bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-700 text-amber-700 dark:text-amber-300 font-bold">
              ID:{' '}
              {(() => {
                const digits = String(booking.clientPhone || '').replace(/\D/g, '');
                if (digits.startsWith('212') && digits.length >= 11) return `0${digits.slice(3)}`;
                if (digits.length === 9 && /^[567]/.test(digits)) return `0${digits}`;
                if (digits.length >= 6) return digits;
                return booking.checkInToken || '';
              })()}
            </span>
          )}
          {booking.checkedInAt && (
            <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-500/20 border border-emerald-300 dark:border-emerald-400/50 text-emerald-800 dark:text-emerald-300 font-bold">
              {pickLang(lang, {
                ar: 'وصلت للصالون ✓',
                fr: 'Arrivé ✓',
                amz: 'ⵉⵍⴽⵎ ✓',
                en: 'Checked In ✓',
                es: 'Registrado ✓',
                zh: '已到店 ✓',
                pt: 'Check-in feito ✓',
                de: 'Eingecheckt ✓',
                hi: 'चेक-इन हो गया ✓',
              })}
            </span>
          )}
        </div>
      </div>

      {qrUrl ? (
        <div className="p-1.5 bg-white border border-stone-200 dark:border-transparent rounded-xl shrink-0 shadow-md">
          <img src={qrUrl} alt={`Check-In QR ${booking.ticketNumber}`} className="w-20 h-20 block" />
        </div>
      ) : (
        <div className="w-20 h-20 rounded-xl bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 flex items-center justify-center shrink-0">
          <QrCode className="w-6 h-6 text-stone-400 dark:text-zinc-500" />
        </div>
      )}
    </div>
  );
};

export const TrackBookingModal: React.FC<TrackBookingModalProps> = ({
  isOpen,
  onClose,
  initialSearch = '',
  inlinePage = false,
  onBookNew,
  allowStaffAccess = false,
}) => {
  const isActive = isOpen || Boolean(inlinePage);
  const { lang, t, isRtl } = useLanguage();
  const [timeFormatMode] = useTimeFormatMode();
  const salonSettings = useSalonProfileSettings();
  const trackingConfig = useBookingAndTrackingConfig();
  const liveSalonDisplayPhone = formatSalonDisplayPhone(salonSettings.salonPhone);
  const liveSalonWhatsappDigits = normalizeSalonWhatsappDigits(salonSettings.salonWhatsapp);
  const [searchTerm, setSearchTerm] = useState(initialSearch);
  const [phoneSearchTerm, setPhoneSearchTerm] = useState('');
  const [ticketSearchTerm, setTicketSearchTerm] = useState('');
  const [initialCheckInToken, setInitialCheckInToken] = useState<string | undefined>(undefined);
  const [verifiedAccessProof, setVerifiedAccessProof] = useState<BookingAccessProof | null>(null);
  const [verificationNotice, setVerificationNotice] = useState<string | null>(null);
  const [showForgotTicketHelp, setShowForgotTicketHelp] = useState(false);
  const [confirmingCancelBookingId, setConfirmingCancelBookingId] = useState<string | null>(null);
  const [foundBookings, setFoundBookings] = useState<AppointmentBooking[]>([]);
  const [hasSearched, setHasSearched] = useState(false);
  const [copiedTicket, setCopiedTicket] = useState<string | null>(null);

  // Live bookings array synced in real time via Firestore onSnapshot
  const [liveBookings, setLiveBookings] = useState<AppointmentBooking[]>(() => getAllBookings());
  const [isSyncingFirestore, setIsSyncingFirestore] = useState<boolean>(true);
  const [activeCrmProfile, setActiveCrmProfile] = useState<CrmClientProfile | undefined>(undefined);

  // Client QR Scanner state
  const [isClientScannerOpen, setIsClientScannerOpen] = useState(false);
  const [clientScannerError, setClientScannerError] = useState<string | null>(null);
  const [notifResult, setNotifResult] = useState<ResilientNotificationResult | null>(null);

  // Post-booking CIH Payment & Receipt Upload state
  const [expandedCihId, setExpandedCihId] = useState<string | null>(null);
  const [uploadingCihId, setUploadingCihId] = useState<string | null>(null);
  const [cihUploadError, setCihUploadError] = useState<string | null>(null);
  const [showLoyaltyHistoryLog, setShowLoyaltyHistoryLog] = useState<boolean>(false);
  const [showFullHistoryArchive, setShowFullHistoryArchive] = useState<boolean>(false);
  const [showLoyaltyDetails, setShowLoyaltyDetails] = useState<boolean>(false);
  const [expandedBookingDetailsMap, setExpandedBookingDetailsMap] = useState<Record<string, boolean>>({});
  const [rulesModalOpen, setRulesModalOpen] = useState<boolean>(false);
  const [redeemingTierId, setRedeemingTierId] = useState<string | null>(null);
  const [redeemFeedback, setRedeemFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  // Post-visit quick rating state
  const { reviews: firestoreReviews } = useFirestoreReviews();
  const [quickRatingsMap, setQuickRatingsMap] = useState<Record<string, number>>({});
  const [quickCommentsMap, setQuickCommentsMap] = useState<Record<string, string>>({});
  const [submittingRatingBookingId, setSubmittingRatingBookingId] = useState<string | null>(null);

  const handleSubmitQuickRating = async (booking: AppointmentBooking) => {
    const ratingVal = quickRatingsMap[booking.id] || 5;
    const rawComment = (quickCommentsMap[booking.id] || '').trim();
    const defaultComment = pickLang(lang, {
      ar: `خدمة ممتازة مع ${booking.barberName} ⭐`,
      fr: `Très bon service avec ${booking.barberName} ⭐`,
      amz: `ⵜⴰⵡⵓⵔⵉ ⵉⵖⵓⴷⴰⵏ ⴷ ${booking.barberName} ⭐`,
      en: `Great experience with ${booking.barberName} ⭐`,
      es: `Excelente atención con ${booking.barberName} ⭐`,
      zh: `${booking.barberName} 的理发服务非常棒 ⭐`,
      pt: `Excelente serviço com ${booking.barberName} ⭐`,
      de: `Toller Service bei ${booking.barberName} ⭐`,
      hi: `${booking.barberName} के साथ शानदार अनुभव ⭐`,
    });
    const serviceLabel =
      (booking.cartItemsSummary || []).map((i) => i.name).join(' + ') || undefined;

    setSubmittingRatingBookingId(booking.id);
    try {
      await submitBarberReview({
        barberId: booking.barberId,
        author: booking.clientName || 'Client',
        serviceName: serviceLabel,
        rating: ratingVal,
        comment: rawComment || defaultComment,
        dateLabel: booking.date,
        bookingId: booking.id,
      });
      showToast(
        pickLang(lang, {
          ar: 'شكراً على تقييمك! ⭐',
          fr: 'Merci pour votre avis ! ⭐',
          amz: 'ⵜⴰⵏⵎⵎⵉⵔⵜ ⵖⴼ ⵓⵜⵉⴳ ⵏⵏⴽ! ⭐',
          en: 'Thank you for your feedback! ⭐',
          es: '¡Gracias por tu valoración! ⭐',
          zh: '感谢您的评价！⭐',
          pt: 'Obrigado pela sua avaliação! ⭐',
          de: 'Vielen Dank für deine Bewertung! ⭐',
          hi: 'आपकी प्रतिक्रिया के लिए धन्यवाद! ⭐',
        }),
        pickLang(lang, {
          ar: 'تم حفظ تقييمك للحلاق بنجاح.',
          fr: 'Votre note a été enregistrée avec succès.',
          amz: 'ⵉⵜⵜⵓⵃⴹⴰ ⵓⵜⵉⴳ ⵏⵏⴽ.',
          en: 'Your rating has been saved.',
          es: 'Tu reseña se ha guardado correctamente.',
          zh: '您对理发师的评价已成功保存。',
          pt: 'A sua avaliação foi guardada com sucesso.',
          de: 'Deine Bewertung wurde erfolgreich gespeichert.',
          hi: 'आपकी रेटिंग सफलतापूर्वक सहेज ली गई है।',
        }),
        'success'
      );
    } catch (err) {
      console.error('Quick post-visit rating failed:', err);
    } finally {
      setSubmittingRatingBookingId(null);
    }
  };

  const filterRememberedDeviceBookings = (source: AppointmentBooking[]): AppointmentBooking[] => {
    const pairs = getRememberedVerifiedPairs();
    if (pairs.length === 0) {
      return [];
    }
    return source.filter((b) => {
      const bTicket = b.ticketNumber.trim().toUpperCase().replace('#', '');
      const bPhone = normalizeMoroccanPhoneDigits(b.clientPhone);
      return (
        bTicket.length > 0 &&
        bPhone.length >= 6 &&
        pairs.some((p) => p.ticket === bTicket && p.phone === bPhone)
      );
    });
  };

  const resolveActionProofForBooking = (booking: AppointmentBooking): BookingAccessProof => {
    if (allowStaffAccess) {
      return { bypassForStaff: true };
    }
    const bPhone = normalizeMoroccanPhoneDigits(booking.clientPhone);
    if (verifiedAccessProof && verifyBookingAccessProof(booking, verifiedAccessProof)) {
      return verifiedAccessProof;
    }
    const trimmedPhone = phoneSearchTerm.trim();
    const trimmedTicket = ticketSearchTerm.trim();
    if (trimmedPhone && trimmedTicket) {
      const candidate: BookingAccessProof = {
        phone: trimmedPhone,
        ticketCode: trimmedTicket,
      };
      if (verifyBookingAccessProof(booking, candidate)) {
        return candidate;
      }
    }
    const pairs = getRememberedVerifiedPairs();
    const bTicket = booking.ticketNumber.trim().toUpperCase().replace('#', '');
    const matchedPair = pairs.find((p) => p.ticket === bTicket && p.phone === bPhone);
    if (matchedPair) {
      return {
        phone: matchedPair.phone,
        ticketCode: matchedPair.ticket,
      };
    }
    return {};
  };

  const buildVerificationPromptNotice = () =>
    pickLang(lang, {
      ar: 'لحماية خصوصية حجوزاتك، أدخل رقم الهاتف مع رقم التذكرة (#SB-XXXX) معاً أو امسح رمز QR.',
      fr: 'Pour protéger vos données, saisissez votre téléphone AVEC le numéro de ticket (#SB-XXXX) ou scannez le QR.',
      amz: 'ⵉ ⵓⵃⵟⵟⵓ ⵏ ⵉⵙⵉⵀⵍⵏ ⵏⵏⴽ, ⵙⵙⴽⵛⵎ ⵓⵟⵟⵓⵏ ⵏ ⵜⵉⵍⵉⴼⵓⵏ ⴷ ⵓⵜⵉⴽⵉ (#SB-XXXX) ⵏⵖ QR.',
      en: 'For your privacy, enter BOTH your phone number and ticket number (#SB-XXXX) or scan your QR.',
      es: 'Para proteger tu privacidad, ingresa tu teléfono JUNTO con el número de ticket (#SB-XXXX) o escanea tu QR.',
      zh: '为保护您的预约隐私，请同时输入手机号与预约编号 (#SB-XXXX) 或扫描二维码。',
      pt: 'Para proteger a sua privacidade, insira o telefone JUNTO com o número do bilhete (#SB-XXXX) ou leia o QR.',
      de: 'Gib aus Datenschutzgründen Telefonnummer UND Ticketnummer (#SB-XXXX) ein oder scanne den QR-Code.',
      hi: 'आपकी गोपनीयता के लिए फ़ोन नंबर और टिकट नंबर (#SB-XXXX) दोनों दर्ज करें या QR स्कैन करें।',
    });

  const performClientPairedSearch = (
    phoneInput: string,
    ticketInput: string,
    source: AppointmentBooking[] = liveBookings,
    checkInTokenOverride?: string
  ) => {
    const cleanPhone = phoneInput.trim();
    const cleanTicket = ticketInput.trim();
    const phoneDigits = normalizeMoroccanPhoneDigits(cleanPhone);
    const activeToken = checkInTokenOverride ?? initialCheckInToken;

    if (!cleanPhone && !cleanTicket && !activeToken) {
      setFoundBookings(filterRememberedDeviceBookings(source));
      setVerifiedAccessProof(null);
      setVerificationNotice(null);
      setHasSearched(false);
      return;
    }

    setHasSearched(true);

    // Case 1: Signed Check-In QR (#checkin=#SB-XXXX&k=06...)
    if (activeToken && cleanTicket) {
      const proof: BookingAccessProof = {
        ticketCode: cleanTicket,
        checkInToken: activeToken,
        phone: cleanPhone || undefined,
      };
      const matches = findVerifiedClientBookings(proof, source);
      setFoundBookings(matches);
      setVerifiedAccessProof(matches.length > 0 ? proof : null);
      setVerificationNotice(null);
      if (matches.length > 0) {
        rememberTrackedTicket(
          matches[0].ticketNumber,
          matches[0].clientPhone,
          matches[0].clientName
        );
      }
      return;
    }

    // Case 2: Both Phone + Ticket Code provided together
    if (phoneDigits.length >= 9 && cleanTicket.length >= 3) {
      const proof: BookingAccessProof = {
        phone: cleanPhone,
        ticketCode: cleanTicket,
      };
      const matches = findVerifiedClientBookings(proof, source);
      setFoundBookings(matches);
      setVerifiedAccessProof(matches.length > 0 ? proof : null);
      setVerificationNotice(null);
      if (matches.length > 0) {
        rememberTrackedTicket(
          matches[0].ticketNumber,
          matches[0].clientPhone,
          matches[0].clientName
        );
      }
      return;
    }

    // Case 2b: Single-field lookup fallback if Admin hid the secondary input
    const showPhoneCfg = trackingConfig.lookupRules.visiblePhoneLookup !== false;
    const showCodeCfg = trackingConfig.lookupRules.visibleCodeLookup !== false;
    if (!showCodeCfg && showPhoneCfg && phoneDigits.length >= 9) {
      const otpOrLocalMatches = findPublicClientBookings(cleanPhone, source);
      if (otpOrLocalMatches.length > 0) {
        setFoundBookings(otpOrLocalMatches);
        setVerifiedAccessProof({ phone: cleanPhone });
        setVerificationNotice(null);
        return;
      }
      const savedPair = getRememberedVerifiedPairs().find((p) => p.phone === phoneDigits);
      if (savedPair) {
        const proof: BookingAccessProof = { phone: cleanPhone, ticketCode: savedPair.ticket };
        const matches = findVerifiedClientBookings(proof, source);
        setFoundBookings(matches);
        setVerifiedAccessProof(matches.length > 0 ? proof : null);
        setVerificationNotice(null);
        return;
      }
    }
    if (!showPhoneCfg && showCodeCfg && cleanTicket.length >= 3) {
      const cleanTicketNorm = cleanTicket.toUpperCase().replace('#', '');
      const savedPair = getRememberedVerifiedPairs().find(
        (p) => p.ticket === cleanTicketNorm || p.ticket.endsWith(cleanTicketNorm)
      );
      if (savedPair) {
        const proof: BookingAccessProof = { phone: savedPair.phone, ticketCode: cleanTicket };
        const matches = findVerifiedClientBookings(proof, source);
        setFoundBookings(matches);
        setVerifiedAccessProof(matches.length > 0 ? proof : null);
        setVerificationNotice(null);
        return;
      }
    }

    // Case 3: Partial query (phone-only or ticket-only without checkInToken) -> block enumeration
    setFoundBookings([]);
    setVerifiedAccessProof(null);
    setVerificationNotice(buildVerificationPromptNotice());
  };

  const performSearch = (query: string, source: AppointmentBooking[] = liveBookings) => {
    if (!allowStaffAccess) {
      const parsed = parseScannedQrResult(query);
      if (parsed.kind === 'checkin' && parsed.checkInToken && parsed.query) {
        setTicketSearchTerm(parsed.query);
        if (normalizeMoroccanPhoneDigits(parsed.checkInToken).length >= 9) {
          setPhoneSearchTerm(parsed.checkInToken);
        }
        setInitialCheckInToken(parsed.checkInToken);
        performClientPairedSearch(
          normalizeMoroccanPhoneDigits(parsed.checkInToken).length >= 9
            ? parsed.checkInToken
            : phoneSearchTerm,
          parsed.query,
          source,
          parsed.checkInToken
        );
        return;
      }

      if (parsed.kind === 'phone' || parsed.kind === 'client') {
        const nextPhone = parsed.query;
        setPhoneSearchTerm(nextPhone);
        performClientPairedSearch(nextPhone, ticketSearchTerm, source);
        return;
      }

      const nextTicket = parsed.query || query.trim();
      setTicketSearchTerm(nextTicket);
      performClientPairedSearch(phoneSearchTerm, nextTicket, source);
      return;
    }

    let q = query.trim();
    if (q.toLowerCase().includes('track=')) {
      const extracted = q.split(/track=/i)[1]?.split('&')[0] || '';
      try {
        q = decodeURIComponent(extracted).trim();
      } catch {
        q = extracted.trim();
      }
    }
    if (!q) {
      setFoundBookings(filterRememberedDeviceBookings(source));
      setHasSearched(false);
      return;
    }

    setHasSearched(true);
    const matches = findPublicClientBookings(q, source, { bypassForStaff: true });
    setFoundBookings(matches);
  };

  useEffect(() => {
    if (!isActive) {
      return;
    }
    setConfirmingCancelBookingId(null);
    setVerificationNotice(null);

    if (allowStaffAccess) {
      if (initialSearch) {
        setSearchTerm(initialSearch);
      } else {
        setHasSearched(false);
      }
      return;
    }

    if (!initialSearch) {
      setPhoneSearchTerm('');
      setTicketSearchTerm('');
      setInitialCheckInToken(undefined);
      setVerifiedAccessProof(null);
      setHasSearched(false);
      return;
    }

    const parsed = parseScannedQrResult(initialSearch);
    const savedPairs = getRememberedVerifiedPairs();
    if (parsed.kind === 'checkin' && parsed.checkInToken && parsed.query) {
      const tokenPhone =
        normalizeMoroccanPhoneDigits(parsed.checkInToken).length >= 9 ? parsed.checkInToken : '';
      setTicketSearchTerm(parsed.query);
      setPhoneSearchTerm(tokenPhone);
      setInitialCheckInToken(parsed.checkInToken);
      return;
    }

    if (/sb-/i.test(parsed.query)) {
      const cleanTkt = parsed.query.trim().toUpperCase().replace('#', '');
      const matchingPair = savedPairs.find((p) => p.ticket === cleanTkt);
      setTicketSearchTerm(parsed.query);
      setPhoneSearchTerm(matchingPair ? matchingPair.phone : '');
      setInitialCheckInToken(undefined);
      return;
    }

    const phoneNorm = normalizeMoroccanPhoneDigits(parsed.query);
    if (phoneNorm.length >= 8) {
      setPhoneSearchTerm(parsed.query);
      const matchingPair = savedPairs.find((p) => p.phone === phoneNorm);
      setTicketSearchTerm(matchingPair ? `#${matchingPair.ticket}` : '');
      setInitialCheckInToken(undefined);
    }
  }, [isActive, initialSearch, allowStaffAccess]);

  // Real-time Firestore synchronization via onSnapshot whenever modal/page is active
  useEffect(() => {
    if (!isActive) return;
    setIsSyncingFirestore(true);

    const unsubscribe = subscribeToBookings(
      (snapshotBookings) => {
        setLiveBookings(snapshotBookings);
        setIsSyncingFirestore(false);
      },
      (error) => {
        console.error('TrackBookingModal Firestore stream error:', error);
        setIsSyncingFirestore(false);
      }
    );

    return () => unsubscribe();
  }, [isActive]);

  // Re-evaluate displayed results whenever live Firestore bookings or search state update
  useEffect(() => {
    if (!isActive) return;
    if (allowStaffAccess) {
      if (searchTerm.trim()) {
        performSearch(searchTerm, liveBookings);
      } else {
        setFoundBookings(filterRememberedDeviceBookings(liveBookings));
        setHasSearched(false);
      }
      return;
    }

    if (
      (phoneSearchTerm.trim() && ticketSearchTerm.trim()) ||
      (initialCheckInToken && ticketSearchTerm.trim())
    ) {
      performClientPairedSearch(phoneSearchTerm, ticketSearchTerm, liveBookings);
    } else if (!hasSearched) {
      setFoundBookings(filterRememberedDeviceBookings(liveBookings));
    }
  }, [
    isActive,
    allowStaffAccess,
    liveBookings,
    searchTerm,
    phoneSearchTerm,
    ticketSearchTerm,
    initialCheckInToken,
  ]);

  // Notification permission check on mount
  useEffect(() => {
    const env = detectNotificationEnvironment();
    setNotifResult({
      granted: env.permission === 'granted',
      subscribed: false,
      permission: env.permission,
      reason: env.reason,
      env,
    });
  }, [isActive]);

  const handleOpenClientScanner = async () => {
    setClientScannerError(null);
    setIsClientScannerOpen(true);
    if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' } },
        });
        stream.getTracks().forEach((track) => track.stop());
      } catch (err: any) {
        console.warn('Camera permission check note:', err);
      }
    }
  };

  // Decode uploaded QR code image using Html5Qrcode.scanFile
  const handleQrImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      // Create off-screen scanner instance for file decoding
      const html5Qr = new Html5Qrcode('qr-temp-scanner-hidden');
      const decodedText = await html5Qr.scanFile(file, true);
      const parsed = parseScannedQrResult(decodedText);
      const ticket = parsed.query || decodedText.trim();

      if (allowStaffAccess) {
        setSearchTerm(ticket);
        performSearch(ticket);
      } else {
        performSearch(decodedText);
      }
      sendDualAlert(
        pickLang(lang, {
          ar: 'تم مسح صورة الـ QR بنجاح!',
          fr: 'QR Code analysé avec succès !',
          amz: 'ⵉⵜⵜⵓⵙⴽⴰⵏⴰ ⵓⵏⴳⴰⵍ QR!',
          en: 'QR Code scanned successfully!',
          es: '¡Código QR escaneado con éxito!',
          zh: '二维码图片识别成功！',
          pt: 'Código QR lido com sucesso!',
          de: 'QR-Code erfolgreich gescannt!',
          hi: 'QR कोड सफलतापूर्वक स्कैन हो गया!',
        }),
        {
          body: `${pickLang(lang, {
            ar: 'تم استخراج التذكرة:',
            fr: 'Ticket :',
            amz: 'ⵜⵉⴽⵉ:',
            en: 'Ticket:',
            es: 'Ticket:',
            zh: '已提取预约号：',
            pt: 'Bilhete:',
            de: 'Ticket:',
            hi: 'टिकट:',
          })} ${ticket}`,
          type: 'success',
        }
      );
    } catch (err: any) {
      console.error('Error scanning uploaded QR image:', err);
      const errMsg = pickLang(lang, {
        ar: 'لم يتم العثور على رمز QR صالح في الصورة المرفوعة. تأكد من وضوح الصورة.',
        fr: 'Impossible de lire le code QR sur cette image. Veuillez réessayer.',
        amz: 'ⵓⵔ ⵉⵜⵜⵢⴰⴼⴰ ⵓⵏⴳⴰⵍ QR ⵉⵖⵓⴷⴰⵏ ⴳ ⵜⵡⵍⴰⴼⵜ ⴰⴷ.',
        en: 'No valid QR code found in the uploaded image. Please check image clarity.',
        es: 'No se encontró un código QR válido en la imagen.',
        zh: '未在上传的图片中检测到有效二维码，请确认图片清晰。',
        pt: 'Nenhum código QR válido encontrado na imagem. Verifique a nitidez.',
        de: 'Kein gültiger QR-Code im hochgeladenen Bild gefunden. Bitte Bildschärfe prüfen.',
        hi: 'अपलोड की गई छवि में कोई मान्य QR कोड नहीं मिला। कृपया स्पष्ट छवि चुनें।',
      });
      showToast(
        pickLang(lang, {
          ar: 'تعذر قراءة رمز QR',
          fr: 'Lecture QR impossible',
          amz: 'ⵓⵔ ⵉⵣⵎⵉⵔ ⴰⴷ ⵉⵖⵔ QR',
          en: 'Unable to read QR code',
          es: 'No se pudo leer el QR',
          zh: '无法识别二维码',
          pt: 'Não foi possível ler o código QR',
          de: 'QR-Code konnte nicht gelesen werden',
          hi: 'QR कोड पढ़ा नहीं जा सका',
        }),
        errMsg,
        'warning'
      );
    } finally {
      // Reset input value so same file can be chosen again if needed
      if (e.target) e.target.value = '';
    }
  };

  // Client QR Scanner lifecycle using html5-qrcode strictly with facingMode: "environment"
  useEffect(() => {
    if (!isClientScannerOpen) return;

    let html5Qr: Html5Qrcode | null = null;
    let isStopped = false;

    const timer = setTimeout(async () => {
      try {
        const container = document.getElementById('client-qr-reader-container');
        if (!container) return;

        html5Qr = new Html5Qrcode('client-qr-reader-container');

        const config = {
          fps: 10,
          qrbox: { width: 240, height: 240 },
          aspectRatio: 1.0,
        };

        await html5Qr.start(
          { facingMode: 'environment' },
          config,
          (decodedText) => {
            if (isStopped) return;
            isStopped = true;
            const parsed = parseScannedQrResult(decodedText);
            const ticket = parsed.query || decodedText.trim();
            if (allowStaffAccess) {
              setSearchTerm(ticket);
              performSearch(ticket);
            } else {
              performSearch(decodedText);
            }
            if (html5Qr && html5Qr.isScanning) {
              html5Qr.stop().then(() => html5Qr?.clear()).catch(console.error);
            }
            setIsClientScannerOpen(false);
          },
          () => {
            // frame scanning noise, ignore
          }
        );
      } catch (err: any) {
        console.error('Html5Qrcode client scanner error:', err);
        setClientScannerError(
          err?.message ||
            pickLang(lang, {
              ar: 'تعذر فتح الكاميرا. يرجى السماح بالإذن في المتصفح.',
              fr: 'Impossible d’accéder à la caméra.',
              amz: 'ⵓⵔ ⵉⵣⵎⵉⵔ ⴰⴷ ⵉⵕⵥⵎ ⵜⴰⴽⴰⵎⵉⵔⴰ.',
              en: 'Unable to open camera. Please allow camera permission.',
              es: 'No se pudo abrir la cámara. Permite el acceso en el navegador.',
              zh: '无法打开摄像头，请在浏览器中授予相机权限。',
              pt: 'Não foi possível abrir a câmara. Permita o acesso no navegador.',
              de: 'Kamera konnte nicht geöffnet werden. Bitte Kameraberechtigung erteilen.',
              hi: 'कैमरा नहीं खुल सका। कृपया ब्राउज़र में कैमरा अनुमति दें।',
            })
        );
      }
    }, 250);

    return () => {
      isStopped = true;
      clearTimeout(timer);
      if (html5Qr && html5Qr.isScanning) {
        html5Qr.stop().then(() => html5Qr?.clear()).catch(console.error);
      }
    };
  }, [isClientScannerOpen, lang]);

  if (!isActive) return null;

  const handleCopy = (ticket: string) => {
    void safeCopyToClipboard(ticket);
    setCopiedTicket(ticket);
    setTimeout(() => setCopiedTicket(null), 2000);
  };

  const handlePostBookingCihUpload = async (
    bookingId: string,
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const targetBooking =
      foundBookings.find((b) => b.id === bookingId) ||
      liveBookings.find((b) => b.id === bookingId);
    if (!targetBooking) return;

    setCihUploadError(null);
    setUploadingCihId(bookingId);

    try {
      const processed = await processCihReceiptFile(file);
      const proof = resolveActionProofForBooking(targetBooking);
      await updateBookingCihReceipt(bookingId, processed, proof);
      sendDualAlert(
        pickLang(lang, {
          ar: 'تم رفع إيصال CIH وحفظه بنجاح ✅',
          fr: 'Reçu CIH envoyé avec succès ✅',
          amz: 'ⵉⵜⵜⵓⵣⵎⵎⴻⵎ ⵓⵙⵉⵍⵖ ⵏ CIH ✅',
          en: 'CIH Receipt Uploaded Successfully ✅',
          es: 'Recibo CIH subido con éxito ✅',
          zh: 'CIH 转账回执已上传并保存 ✅',
          pt: 'Comprovativo CIH enviado com sucesso ✅',
          de: 'CIH-Beleg erfolgreich hochgeladen ✅',
          hi: 'CIH रसीद सफलतापूर्वक अपलोड हो गई ✅',
        }),
        {
          body: pickLang(lang, {
            ar: 'تم ربط الإيصال بتذكرتك وظهوره مباشرة في لوحة الصالون.',
            fr: 'Votre reçu est maintenant visible instantanément par le salon.',
            amz: 'ⵉⵜⵜⵓⵣⵎⵎⴻⵎ ⴳ ⵜⴼⵍⵡⵉⵜ ⵏ ⵓⵙⴰⵍⵓⵏ.',
            en: 'Your receipt is now visible on the salon dashboard.',
            es: 'Tu recibo ya es visible en el panel del salón.',
            zh: '您的回执已关联至预约凭证并实时显示在沙龙后台。',
            pt: 'O seu comprovativo já está visível no painel do salão.',
            de: 'Dein Beleg ist jetzt im Salon-Dashboard sichtbar.',
            hi: 'आपकी रसीद अब सैलून डैशबोर्ड पर दिखाई दे रही है।',
          }),
          type: 'success',
        }
      );
    } catch (err: any) {
      console.error('Post-booking CIH receipt upload failed:', err);
      const isUnauthorized = err?.message === 'UNAUTHORIZED_BOOKING_ACCESS';
      setCihUploadError(
        isUnauthorized
          ? buildVerificationPromptNotice()
          : pickLang(lang, {
              ar: 'تعذر حفظ الإيصال حالياً. يرجى المحاولة مرة أخرى.',
              fr: 'Impossible d’enregistrer le reçu pour le moment.',
              amz: 'ⵓⵔ ⵉⵜⵜⵓⵣⵎⵎⴻⵎ ⵓⵙⵉⵍⵖ ⵖⵉⵍⴰⴷ.',
              en: 'Could not save the receipt right now. Please try again.',
              es: 'No se pudo guardar el recibo ahora. Inténtalo de nuevo.',
              zh: '暂时无法保存回执，请重试。',
              pt: 'Não foi possível guardar o comprovativo agora. Tente novamente.',
              de: 'Der Beleg konnte derzeit nicht gespeichert werden. Bitte erneut versuchen.',
              hi: 'अभी रसीद सहेजी नहीं जा सकी। कृपया पुनः प्रयास करें।',
            })
      );
      sendDualAlert(
        pickLang(lang, {
          ar: 'تعذر رفع الإيصال',
          fr: 'Erreur d’envoi du reçu',
          amz: 'ⴰⵣⴳⴰⵍ ⴳ ⵓⵙⵉⵍⵖ',
          en: 'Receipt upload failed',
          es: 'Error al subir recibo',
          zh: '回执上传失败',
          pt: 'Falha ao enviar comprovativo',
          de: 'Beleg-Upload fehlgeschlagen',
          hi: 'रसीद अपलोड विफल',
        }),
        {
          body: isUnauthorized
            ? buildVerificationPromptNotice()
            : pickLang(lang, {
                ar: 'يرجى التحقق من الاتصال والمحاولة مجدداً.',
                fr: 'Veuillez réessayer.',
                amz: 'ⴰⵔⵎ ⵜⵉⴽⴽⵍⵜ ⵢⴰⴹⵏ.',
                en: 'Please check your connection and try again.',
                es: 'Verifica tu conexión e inténtalo de nuevo.',
                zh: '请检查网络后重试。',
                pt: 'Verifique a ligação e tente novamente.',
                de: 'Bitte Verbindung prüfen und erneut versuchen.',
                hi: 'कृपया अपना कनेक्शन जांचें और पुनः प्रयास करें।',
              }),
          type: 'warning',
        }
      );
    } finally {
      setUploadingCihId(null);
      if (e.target) e.target.value = '';
    }
  };

  const handleClientRescheduleDecision = async (bookingId: string, accepted: boolean) => {
    const targetBooking =
      foundBookings.find((b) => b.id === bookingId) ||
      liveBookings.find((b) => b.id === bookingId);
    if (!targetBooking) return;

    try {
      const proof = resolveActionProofForBooking(targetBooking);
      await clientRescheduleResponse(bookingId, accepted, proof);
      if (accepted) {
        sendDualAlert(
          pickLang(lang, {
            ar: 'تم قبول الموعد الجديد وقفل الكرسي ✅',
            fr: 'Nouvel horaire accepté ✅',
            amz: 'ⴰⴽⵓⴷ ⴰⵎⴰⵢⵏⵓ ⵉⵜⵜⵓⵙⵙⴷⴰ ✅',
            en: 'New Time Accepted ✅',
            es: 'Nuevo horario aceptado ✅',
            zh: '已接受新时间并锁定座位 ✅',
            pt: 'Novo horário aceite ✅',
            de: 'Neue Uhrzeit bestätigt ✅',
            hi: 'नया समय स्वीकार किया गया ✅',
          }),
          {
            body: pickLang(lang, {
              ar: 'تم تأكيد موعدك بالتوقيت الجديد بنجاح في صالون بومليك.',
              fr: 'Votre créneau est confirmé avec succès.',
              amz: 'ⴰⵙⵉⵀⵍ ⵏⵏⴽ ⵉⵜⵜⵓⵙⵙⴷⴰ ⴳ ⵙⴰⵍⵓⵏ ⴱⵓⵎⵍⵉⴽ.',
              en: 'Your booking is confirmed at Salon Boumlik.',
              es: 'Tu cita está confirmada en Salon Boumlik.',
              zh: '您的新预约时间已在 Salon Boumlik 确认。',
              pt: 'A sua marcação foi confirmada no Salon Boumlik.',
              de: 'Dein Termin bei Salon Boumlik ist bestätigt.',
              hi: 'Salon Boumlik में आपकी बुकिंग नए समय पर पक्की हो गई है।',
            }),
            type: 'success',
          }
        );
      } else {
        sendDualAlert(
          pickLang(lang, {
            ar: 'تم رفض الموعد وتحرير الوقت',
            fr: 'Rendez-vous annulé',
            amz: 'ⴰⵙⵉⵀⵍ ⵉⵜⵜⵓⵙⵔ',
            en: 'Booking Declined & Released',
            es: 'Cita rechazada y cancelada',
            zh: '已拒绝改期并释放时段',
            pt: 'Marcação recusada e libertada',
            de: 'Termin abgelehnt & freigegeben',
            hi: 'बुकिंग अस्वीकार कर समय मुक्त किया गया',
          }),
          {
            body: pickLang(lang, {
              ar: 'تم إلغاء الموعد وتحرير الكرسي لزبائن آخرين.',
              fr: 'Le créneau a été libéré.',
              amz: 'ⴰⴽⵓⴷ ⵉⵜⵜⵓⵙⵍⵍⵉ ⵉ ⵉⵎⵙⴰⵖⵏ ⵢⴰⴹⵏ.',
              en: 'The slot has been released for other clients.',
              es: 'El turno ha sido liberado.',
              zh: '该时段已重新向其他客户开放。',
              pt: 'O horário foi libertado para outros clientes.',
              de: 'Der Termin wurde für andere Kunden freigegeben.',
              hi: 'अन्य ग्राहकों के लिए यह स्लॉट खाली कर दिया गया है।',
            }),
            type: 'warning',
          }
        );
      }
    } catch (err: any) {
      console.error('Failed to respond to reschedule:', err);
      const isUnauthorized = err?.message === 'UNAUTHORIZED_BOOKING_ACCESS';
      sendDualAlert(
        pickLang(lang, {
          ar: 'تعذر تحديث الموعد',
          fr: 'Erreur de mise à jour',
          amz: 'ⴰⵣⴳⴰⵍ ⴳ ⵓⵙⴷⵖⵉ',
          en: 'Update failed',
          es: 'Error al actualizar',
          zh: '预约更新失败',
          pt: 'Falha ao atualizar',
          de: 'Aktualisierung fehlgeschlagen',
          hi: 'अपडेट विफल रहा',
        }),
        {
          body: isUnauthorized
            ? buildVerificationPromptNotice()
            : pickLang(lang, {
                ar: 'يرجى المحاولة مرة أخرى.',
                fr: 'Veuillez réessayer.',
                amz: 'ⴰⵔⵎ ⵜⵉⴽⴽⵍⵜ ⵢⴰⴹⵏ.',
                en: 'Please try again.',
                es: 'Inténtalo de nuevo.',
                zh: '请重试。',
                pt: 'Tente novamente.',
                de: 'Bitte erneut versuchen.',
                hi: 'कृपया पुनः प्रयास करें।',
              }),
          type: 'warning',
        }
      );
    }
  };

  const executeClientCancel = async (booking: AppointmentBooking) => {
    try {
      const proof = resolveActionProofForBooking(booking);
      await cancelClientBooking(
        booking.id,
        pickLang(lang, {
          ar: 'قام الزبون بإلغاء الموعد عبر صفحة التتبع.',
          fr: 'Annulé par le client depuis la page de suivi.',
          amz: 'ⵉⵙⵔ ⵓⵎⵙⴰⵖ ⴰⵙⵉⵀⵍ ⵙⴳ ⵜⴼⵍⵡⵉⵜ ⵏ ⵓⴹⴼⴰⵕ.',
          en: 'Cancelled by client from the booking tracker.',
          es: 'Cancelado por el cliente desde el seguimiento.',
          zh: '客户通过追踪页面取消了预约。',
          pt: 'Cancelado pelo cliente através do acompanhamento.',
          de: 'Vom Kunden über die Terminverfolgung storniert.',
          hi: 'ग्राहक द्वारा बुकिंग ट्रैकर से रद्द किया गया।',
        }),
        proof
      );
      setConfirmingCancelBookingId(null);
      showToast(
        pickLang(lang, {
          ar: 'تم إلغاء الموعد وتحرير الوقت ✓',
          fr: 'Rendez-vous annulé ✓',
          amz: 'ⵉⵜⵜⵓⵙⵔ ⵓⵙⵉⵀⵍ ✓',
          en: 'Appointment Cancelled ✓',
          es: 'Cita cancelada ✓',
          zh: '预约已取消并释放时段 ✓',
          pt: 'Marcação cancelada ✓',
          de: 'Termin storniert ✓',
          hi: 'बुकिंग रद्द कर दी गई ✓',
        }),
        booking.ticketNumber,
        'info'
      );
    } catch (err: any) {
      console.error('Failed to cancel booking:', err);
      const isUnauthorized = err?.message === 'UNAUTHORIZED_BOOKING_ACCESS';
      sendDualAlert(
        pickLang(lang, {
          ar: 'تعذر إلغاء الموعد',
          fr: 'Erreur d’annulation',
          amz: 'ⴰⵣⴳⴰⵍ ⴳ ⵓⵙⵔ',
          en: 'Cancellation failed',
          es: 'Error al cancelar',
          zh: '取消预约失败',
          pt: 'Falha ao cancelar',
          de: 'Stornierung fehlgeschlagen',
          hi: 'रद्द करना विफल रहा',
        }),
        {
          body: isUnauthorized
            ? buildVerificationPromptNotice()
            : pickLang(lang, {
                ar: 'يرجى المحاولة مرة أخرى.',
                fr: 'Veuillez réessayer.',
                amz: 'ⴰⵔⵎ ⵜⵉⴽⴽⵍⵜ ⵢⴰⴹⵏ.',
                en: 'Please try again.',
                es: 'Inténtalo de nuevo.',
                zh: '请重试。',
                pt: 'Tente novamente.',
                de: 'Bitte erneut versuchen.',
                hi: 'कृपया पुनः प्रयास करें।',
              }),
          type: 'warning',
        }
      );
    }
  };

  const getStatusBadge = (status: BookingStatus) => {
    switch (status) {
      case 'completed':
        return (
          <div className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-100 dark:bg-emerald-600/20 border border-emerald-300 dark:border-emerald-400/50 text-emerald-800 dark:text-emerald-300 font-bold text-xs">
            <Award className="w-3.5 h-3.5" />
            <span>
              {pickLang(lang, {
                ar: 'تمت الخدمة بنجاح ✓',
                fr: 'Prestation Terminée ✓',
                amz: 'ⵜⴰⵡⵓⵔⵉ ⵜⵎⴷⴰ ✓',
                en: 'Service Completed ✓',
                es: 'Servicio completado ✓',
                zh: '服务已完成 ✓',
                pt: 'Serviço concluído ✓',
                de: 'Service abgeschlossen ✓',
                hi: 'सेवा पूर्ण ✓',
              })}
            </span>
          </div>
        );
      case 'confirmed':
        return (
          <div className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/30 text-emerald-700 dark:text-emerald-400 font-bold text-xs">
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>
              {pickLang(lang, {
                ar: 'تم تأكيد وقبول الموعد',
                fr: 'Rendez-vous Confirmé',
                amz: 'ⴰⵙⵉⵀⵍ ⵉⵜⵜⵓⵙⵙⴷⴰ',
                en: 'Booking Confirmed',
                es: 'Reserva confirmada',
                zh: '预约已确认',
                pt: 'Marcação confirmada',
                de: 'Termin bestätigt',
                hi: 'बुकिंग की पुष्टि हुई',
              })}
            </span>
          </div>
        );
      case 'rescheduled':
        return (
          <div className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-blue-50 dark:bg-blue-500/15 border border-blue-200 dark:border-blue-500/30 text-blue-700 dark:text-blue-400 font-bold text-xs animate-pulse">
            <Clock3 className="w-3.5 h-3.5" />
            <span>
              {pickLang(lang, {
                ar: 'اقتراح توقيت جديد (بانتظار موافقتك)',
                fr: 'Horaire Réaménagé (En attente)',
                amz: 'ⴰⵙⵙⵓⵎⵔ ⵏ ⵓⴽⵓⴷ ⴰⵎⴰⵢⵏⵓ',
                en: 'New Time Proposed (Pending)',
                es: 'Nuevo horario propuesto',
                zh: '新时间建议（待您确认）',
                pt: 'Novo horário proposto (A aguardar)',
                de: 'Neue Zeit vorgeschlagen (Ausstehend)',
                hi: 'नया समय प्रस्तावित (लंबित)',
              })}
            </span>
          </div>
        );
      case 'no_show':
        return (
          <div className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-orange-50 dark:bg-orange-500/15 border border-orange-200 dark:border-orange-500/40 text-orange-700 dark:text-orange-300 font-bold text-xs">
            <AlertCircle className="w-3.5 h-3.5" />
            <span>
              {pickLang(lang, {
                ar: 'تغيب عن الموعد (No-Show)',
                fr: 'Absence (No-Show)',
                amz: 'ⵓⵔ ⵉⴷⴷⵉ (No-Show)',
                en: 'Missed (No-Show)',
                es: 'Ausencia (No-Show)',
                zh: '未到店 (No-Show)',
                pt: 'Falta (No-Show)',
                de: 'Nicht erschienen (No-Show)',
                hi: 'अनुपस्थित (No-Show)',
              })}
            </span>
          </div>
        );
      case 'cancelled':
        return (
          <div className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-stone-100 dark:bg-zinc-800 border border-stone-200 dark:border-zinc-700 text-stone-600 dark:text-zinc-400 font-bold text-xs">
            <XCircle className="w-3.5 h-3.5 text-stone-500 dark:text-zinc-500" />
            <span>
              {pickLang(lang, {
                ar: 'موعد ملغى وتم تحرير الكرسي',
                fr: 'Rendez-vous Annulé',
                amz: 'ⴰⵙⵉⵀⵍ ⵉⵜⵜⵓⵙⵔ',
                en: 'Appointment Cancelled',
                es: 'Cita cancelada',
                zh: '预约已取消',
                pt: 'Marcação cancelada',
                de: 'Termin storniert',
                hi: 'बुकिंग रद्द',
              })}
            </span>
          </div>
        );
      case 'rejected':
        return (
          <div className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-red-50 dark:bg-red-500/15 border border-red-200 dark:border-red-500/30 text-red-700 dark:text-red-400 font-bold text-xs">
            <XCircle className="w-3.5 h-3.5" />
            <span>
              {pickLang(lang, {
                ar: 'الموعد غير متاح',
                fr: 'Demande Non Disponible',
                amz: 'ⴰⴽⵓⴷ ⵓⵔ ⵉⵍⵍⵉ',
                en: 'Slot Unavailable',
                es: 'No disponible',
                zh: '时段不可用',
                pt: 'Horário indisponível',
                de: 'Termin nicht verfügbar',
                hi: 'स्लॉट उपलब्ध नहीं',
              })}
            </span>
          </div>
        );
      case 'flexible_pending':
        return (
          <div className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-purple-50 dark:bg-purple-500/15 border border-purple-200 dark:border-purple-400/40 text-purple-700 dark:text-purple-300 font-bold text-xs">
            <Clock className="w-3.5 h-3.5" />
            <span>
              {pickLang(lang, {
                ar: 'وقت مرن — الحلاق يختار لك أفضل توقيت متاح',
                fr: 'Horaire flexible — Le barbier attribue votre créneau',
                amz: 'ⴰⴽⵓⴷ ⴰⵍⴰⵡⴰⵏ — ⴰⵎⴽⵕⴰⴹ ⴰⴷ ⵉⴼⵔⵏ',
                en: 'Flexible Time — Barber Assigning Optimal Slot',
                es: 'Horario flexible — Asignación del barbero',
                zh: '弹性时间 — 理发师正为您安排最佳时段',
                pt: 'Horário flexível — Barbeiro a atribuir melhor vaga',
                de: 'Flexible Zeit — Friseur weist besten Termin zu',
                hi: 'लचीला समय — नाई सर्वोत्तम समय चुन रहे हैं',
              })}
            </span>
          </div>
        );
      case 'pending':
      default:
        return (
          <div className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-50 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-500/30 text-amber-800 dark:text-amber-400 font-bold text-xs animate-pulse">
            <Clock className="w-3.5 h-3.5" />
            <span>
              {pickLang(lang, {
                ar: 'بانتظار موافقة الحلاق',
                fr: 'En attente de validation du barbier',
                amz: 'ⵉⵜⵜⵔⴰⵊⵓ ⴰⵙⵏⵜⵎ ⵏ ⵓⵎⴽⵕⴰⴹ',
                en: 'Pending Barber Approval',
                es: 'Pendiente de aprobación del barbero',
                zh: '等待理发师确认',
                pt: 'A aguardar aprovação do barbeiro',
                de: 'Wartet auf Friseur-Freigabe',
                hi: 'नाई की स्वीकृति की प्रतीक्षा है',
              })}
            </span>
          </div>
        );
    }
  };

  // CRM Archive calculation for the matched client phone (strictly verified completed visits for Loyalty!)
  const primaryMatchedBooking = foundBookings[0];
  const primaryClientDigits = primaryMatchedBooking
    ? normalizeMoroccanPhoneDigits(primaryMatchedBooking.clientPhone)
    : '';
  const fullClientCrmHistory =
    primaryClientDigits.length >= 4
      ? liveBookings
          .filter((b) => normalizeMoroccanPhoneDigits(b.clientPhone) === primaryClientDigits)
          .sort((a, b) =>
            a.date === b.date
              ? safeCompareDesc(a.timeSlot, b.timeSlot)
              : safeCompareDesc(a.date, b.date)
          )
      : [];

  // Completed visits ordered oldest->newest for accurate visit numbering (#1, #2, ..., #5, #10...)
  const completedVisitsChronological = [...fullClientCrmHistory]
    .filter((b) => b.status === 'completed')
    .sort((a, b) => {
      const timeA = a.attendanceConfirmedAt || `${a.date}T${a.timeSlot}:00`;
      const timeB = b.attendanceConfirmedAt || `${b.date}T${b.timeSlot}:00`;
      return safeCompareAsc(timeA, timeB);
    });
  const loyaltyHistoryEntries = completedVisitsChronological
    .map((booking, idx) => ({
      visitNumber: idx + 1,
      booking,
    }))
    .reverse(); // Newest completed visit first for display

  const cleanSearchTrimmed = searchTerm.trim();
  useEffect(() => {
    let active = true;
    const searchedPhone = allowStaffAccess
      ? !primaryMatchedBooking && hasSearched && cleanSearchTrimmed
        ? /^c_\d{8,}$/i.test(cleanSearchTrimmed)
          ? cleanSearchTrimmed.slice(2)
          : normalizeMoroccanPhoneDigits(cleanSearchTrimmed).length >= 8
          ? cleanSearchTrimmed
          : ''
        : ''
      : '';
    const candidatePhone = primaryMatchedBooking?.clientPhone || searchedPhone;
    if (!candidatePhone) {
      setActiveCrmProfile(undefined);
      return;
    }
    void fetchCrmProfileByPhone(candidatePhone).then((profile) => {
      if (active) setActiveCrmProfile(profile);
    });
    return () => {
      active = false;
    };
  }, [
    primaryMatchedBooking?.clientPhone,
    hasSearched,
    cleanSearchTrimmed,
    allowStaffAccess,
  ]);
  const crmClientProfile = primaryMatchedBooking ? activeCrmProfile : undefined;
  const searchedCrmFallback =
    !primaryMatchedBooking && allowStaffAccess
      ? activeCrmProfile
      : undefined;
  const verifiedVisitsTotal = primaryMatchedBooking
    ? getVerifiedVisitsCount(fullClientCrmHistory, activeCrmProfile)
    : activeCrmProfile?.verifiedVisits ?? 0;
  const loyaltyConfig = useLoyaltyConfig();
  const shopPricingConfig = useShopPricingConfig();
  const liveServicePriceMap = React.useMemo(
    () =>
      resolveEffectiveServicePrices({
        dateStr: new Date().toISOString().slice(0, 10),
        shopConfig: shopPricingConfig,
      }).priceMap,
    [shopPricingConfig]
  );
  const effectiveLoyaltyTiers = getEffectiveLoyaltyTiers(loyaltyConfig, liveServicePriceMap);
  const tierPool = effectiveLoyaltyTiers.length > 0 ? effectiveLoyaltyTiers : LOYALTY_POINT_TIERS;
  const loyaltyProgress = computeLoyaltyProgress(verifiedVisitsTotal, lang, loyaltyConfig);
  const pointsSummary = computeClientPointsSummary(
    verifiedVisitsTotal,
    activeCrmProfile,
    fullClientCrmHistory,
    loyaltyConfig,
    liveServicePriceMap
  );

  const profilePhone =
    primaryMatchedBooking?.clientPhone ||
    activeCrmProfile?.phoneDisplay ||
    activeCrmProfile?.normalizedPhone ||
    '';
  const profileName =
    primaryMatchedBooking?.clientName || activeCrmProfile?.clientName || 'Client';

  const handleRedeemPointsTier = async (tier: LoyaltyPointRewardTier) => {
    if (!profilePhone || pointsSummary.pointsBalance < tier.pointsCost || redeemingTierId) {
      return;
    }
    setRedeemingTierId(tier.id);
    setRedeemFeedback(null);
    try {
      const rewardTitle = pickLang(lang, tier.label);
      await redeemLoyaltyPointsForDiscount({
        phone: profilePhone,
        clientName: profileName,
        pointsCost: tier.pointsCost,
        discountMAD: tier.discountMAD,
        rewardKind: tier.rewardKind,
        label:
          tier.discountMAD > 0
            ? `🎟️ ${rewardTitle} (\u200E-${tier.discountMAD} MAD\u200E) · ${tier.pointsCost} pts`
            : `🎁 ${rewardTitle} · ${tier.pointsCost} pts`,
        verifiedVisits: verifiedVisitsTotal,
        crmMap: activeCrmProfile ? { [activeCrmProfile.id]: activeCrmProfile } : {},
      });
      void fetchCrmProfileByPhone(profilePhone).then(setActiveCrmProfile);
      setRedeemFeedback({
        type: 'success',
        message:
          tier.discountMAD > 0
            ? pickLang(lang, {
                ar: `تم استبدال ${tier.pointsCost} نقطة بنجاح! خصم \u200E-${tier.discountMAD} MAD\u200E جاهز وسيُطبق تلقائياً في حجزك القادم.`,
                fr: `${tier.pointsCost} pts échangés ! Une remise de -${tier.discountMAD} MAD s'appliquera à votre prochaine réservation.`,
                amz: `ⵙⵏⴼⵍⵏ ${tier.pointsCost} ⵏ ⵜⵏⵇⵇⵉⴹⵉⵏ! ⴰⵙⵙⵏⵇⵙ -${tier.discountMAD} MAD ⵉⵀⵢⵢⴰ ⵉ ⵓⵙⵉⵀⵍ ⵉⴷⴷⴰⵏ.`,
                en: `Redeemed ${tier.pointsCost} pts! -${tier.discountMAD} MAD discount is now active for your next booking.`,
                es: `¡Canjeados ${tier.pointsCost} pts! Descuento de -${tier.discountMAD} MAD activo para tu próxima reserva.`,
                zh: `成功兑换 ${tier.pointsCost} 积分！下次预约将自动抵扣 -${tier.discountMAD} MAD。`,
                pt: `${tier.pointsCost} pts resgatados! Desconto de -${tier.discountMAD} MAD ativo na próxima reserva.`,
                de: `${tier.pointsCost} Pkt. eingelöst! -${tier.discountMAD} MAD Rabatt für die nächste Buchung aktiv.`,
                hi: `${tier.pointsCost} अंक भुनाए गए! अगली बुकिंग पर -${tier.discountMAD} MAD छूट लागू होगी।`,
              })
            : pickLang(lang, {
                ar: `تم استبدال ${tier.pointsCost} نقطة بنجاح! مكافأتك (${rewardTitle}) جاهزة في زيارتك القادمة.`,
                fr: `${tier.pointsCost} pts échangés ! Votre soin offert (${rewardTitle}) est prêt pour votre visite.`,
                amz: `ⵙⵏⴼⵍⵏ ${tier.pointsCost} ⵏ ⵜⵏⵇⵇⵉⴹⵉⵏ! ${rewardTitle} ⵉⵀⵢⵢⴰ.`,
                en: `Redeemed ${tier.pointsCost} pts! Your reward (${rewardTitle}) is active for your next visit.`,
                es: `¡Canjeados ${tier.pointsCost} pts! Tu premio (${rewardTitle}) está activo para tu próxima visita.`,
                zh: `成功兑换 ${tier.pointsCost} 积分！您的奖励（${rewardTitle}）将在下次到店生效。`,
                pt: `${tier.pointsCost} pts resgatados! Seu prêmio (${rewardTitle}) está ativo para a próxima visita.`,
                de: `${tier.pointsCost} Pkt. eingelöst! Ihre Prämie (${rewardTitle}) ist beim nächsten Besuch aktiv.`,
                hi: `${tier.pointsCost} अंक भुनाए गए! आपका पुरस्कार (${rewardTitle}) अगली विज़िट के लिए सक्रिय है।`,
              }),
      });
    } catch (err: any) {
      setRedeemFeedback({
        type: 'error',
        message:
          err?.message ||
          pickLang(lang, {
            ar: 'تعذر استبدال النقاط حالياً.',
            fr: 'Échec de l’échange.',
            amz: 'ⵓⵔ ⵉⵣⵎⵉⵔ ⴰⴷ ⵉⵙⵏⴼⵍ ⵜⵉⵏⵇⵇⵉⴹⵉⵏ ⵖⵉⵍⴰ.',
            en: 'Unable to redeem points right now.',
            es: 'No se pudieron canjear los puntos ahora.',
            zh: '暂时无法兑换积分。',
            pt: 'Não foi possível resgatar os pontos agora.',
            de: 'Punkte können derzeit nicht eingelöst werden.',
            hi: 'अभी अंक भुनाए नहीं जा सके।',
          }),
      });
    } finally {
      setRedeemingTierId(null);
    }
  };

  const trackingElMap = trackingConfig.trackingElements.reduce<
    Record<string, (typeof trackingConfig.trackingElements)[number]>
  >((acc, el) => {
    acc[el.id] = el;
    return acc;
  }, {});
  const isElVisible = (id: string) => trackingElMap[id]?.visible !== false;
  const getElLabel = (id: string, fallback: string) =>
    resolveConfigText(trackingElMap[id]?.label, lang, fallback);
  const getElDesc = (id: string, fallback = '') =>
    resolveConfigText(trackingElMap[id]?.description, lang, fallback);

  const visibleTrackingNotices = trackingConfig.trackingNotices.filter(
    (n) =>
      n.visible &&
      (resolveConfigText(n.title, lang).trim().length > 0 ||
        resolveConfigText(n.notice, lang).trim().length > 0)
  );
  const visiblePaymentMethods = trackingConfig.paymentMethods.filter((m) => m.visible);
  const cihMethodConfig = visiblePaymentMethods.find((m) => m.id === 'cih_bank');
  const otherVisiblePaymentMethods = visiblePaymentMethods.filter((m) => m.id !== 'cih_bank');

  const showPhoneLookupCfg = trackingConfig.lookupRules.visiblePhoneLookup !== false;
  const showCodeLookupCfg = trackingConfig.lookupRules.visibleCodeLookup !== false;
  const effectiveShowPhone = showPhoneLookupCfg || (!showPhoneLookupCfg && !showCodeLookupCfg);
  const effectiveShowTicket = showCodeLookupCfg || (!showPhoneLookupCfg && !showCodeLookupCfg);

  const ui = {
    title: pickLang(lang, {
      fr: 'Suivi de Votre Réservation en Temps Réel',
      ar: 'تتبع موعدك وحالة الحجز مباشرة',
      en: 'Real-Time Appointment Tracking',
      amz: 'ⵜⵉⴹⴰⴼ ⵏ ⵓⵙⵔⵓⵙ ⵏⵏⴽ',
      es: 'Seguimiento de tu reserva en tiempo real',
      zh: '实时预约状态查询',
      pt: 'Acompanhamento da Reserva em Tempo Real',
      de: 'Echtzeit-Terminverfolgung',
      hi: 'रियल-टाइम अपॉइंटमेंट ट्रैकिंग',
    }),
    subtitle: allowStaffAccess
      ? pickLang(lang, {
          fr: 'Mode Admin : recherche rapide par #SB-XXXX ou téléphone client',
          ar: 'وضع الإدارة: بحث سريع برقم التذكرة (#SB-XXXX) أو رقم الهاتف',
          en: 'Staff Mode: quick lookup by #SB-XXXX or client phone',
          amz: 'ⴰⵙⵡⵉⵔ ⵏ ⵜⵎⵙⵙⵓⴳⵓⵔⵜ: ⵔⵣⵓ ⵙ #SB-XXXX ⵏⵖ ⵜⵉⵍⵉⴼⵓⵏ',
          es: 'Modo Admin: búsqueda rápida por #SB-XXXX o teléfono',
          zh: '管理模式：按 #SB-XXXX 或客户手机号快速查询',
          pt: 'Modo Equipe: busca rápida por #SB-XXXX ou telefone do cliente',
          de: 'Team-Modus: Schnellsuche per #SB-XXXX oder Telefonnummer',
          hi: 'स्टाफ़ मोड: #SB-XXXX या ग्राहक फ़ोन से त्वरित खोज',
        })
      : pickLang(lang, {
          fr: 'Entrez votre téléphone + numéro de ticket (#SB-1024), ou scannez le QR',
          ar: 'أدخل رقم هاتفك مع رقم التذكرة (#SB-1024)، أو امسح رمز QR',
          en: 'Enter your phone number + ticket (#SB-1024), or scan your QR',
          amz: 'ⵙⵙⴽⵛⵎ ⵓⵟⵟⵓⵏ ⵏ ⵜⵉⵍⵉⴼⵓⵏ + ⵜⵉⴽⵉ (#SB-1024) ⵏⵖ QR',
          es: 'Ingresa tu teléfono + ticket (#SB-1024), o escanea tu QR',
          zh: '输入您的手机号 + 票号（#SB-1024），或扫描二维码',
          pt: 'Digite seu telefone + ticket (#SB-1024) ou escaneie seu QR',
          de: 'Telefonnummer + Ticket (#SB-1024) eingeben oder QR scannen',
          hi: 'अपना फ़ोन नंबर + टिकट (#SB-1024) दर्ज करें, या QR स्कैन करें',
        }),
    placeholder: resolveConfigText(
      trackingConfig.lookupRules.lookupPlaceholder,
      lang,
      pickLang(lang, {
        fr: 'Rechercher par #SB-XXXX ou Téléphone...',
        ar: 'ابحث برقم التذكرة أو رقم الهاتف...',
        en: 'Search by #SB-XXXX or Phone...',
        amz: 'ⵔⵣⵓ ⵙ #SB-XXXX ⵏⵖ ⵜⵉⵍⵉⴼⵓⵏ...',
        es: 'Buscar por #SB-XXXX o teléfono...',
        zh: '按 #SB-XXXX 或手机号搜索...',
        pt: 'Buscar por #SB-XXXX ou Telefone...',
        de: 'Suche nach #SB-XXXX oder Telefon...',
        hi: '#SB-XXXX या फ़ोन से खोजें...',
      })
    ),
    searchBtn: pickLang(lang, {
      fr: 'Vérifier',
      ar: 'تحقق الآن',
      en: 'Check Status',
      amz: 'ⵥⵕ',
      es: 'Comprobar',
      zh: '立即查询',
      pt: 'Verificar',
      de: 'Prüfen',
      hi: 'स्थिति जांचें',
    }),
    noResults: pickLang(lang, {
      fr: 'Aucune réservation trouvée pour cette recherche.',
      ar: 'لم يتم العثور على أي حجز مطابق. تأكد من رقم التذكرة أو رقم الهاتف.',
      en: 'No booking found matching your search.',
      amz: 'ⵓⵔ ⵉⵍⵍⵉ ⵓⵙⵔⵓⵙ ⵙ ⵓⵟⵟⵓⵏ ⴰⴷ.',
      es: 'No se encontró ninguna reserva para esta búsqueda.',
      zh: '未找到匹配的预约记录，请核对票号或手机号。',
      pt: 'Nenhuma reserva encontrada para esta busca.',
      de: 'Keine passende Buchung gefunden.',
      hi: 'आपकी खोज से मेल खाती कोई बुकिंग नहीं मिली।',
    }),
  };

  const cardContent = (
    <div
      className={
        inlinePage
          ? 'relative w-full bg-white dark:bg-[#11141D] border border-stone-200 dark:border-zinc-800 rounded-3xl shadow-xl overflow-hidden flex flex-col text-slate-900 dark:text-white'
          : 'relative w-full max-w-2xl bg-white dark:bg-[#11141D] border border-stone-200 dark:border-zinc-800 rounded-3xl shadow-2xl overflow-hidden flex flex-col my-6 text-slate-900 dark:text-white'
      }
    >
      {/* Header with barber pole top line */}
      <div className="h-1.5 w-full bg-gradient-to-r from-red-600 via-stone-200 dark:via-white to-blue-600" />

      <div className="p-5 sm:p-6 border-b border-stone-200 dark:border-zinc-800 flex items-start justify-between gap-3 bg-stone-50 dark:bg-[#161923]">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 flex items-center justify-center text-blue-600 dark:text-blue-400 flex-shrink-0">
            <Ticket className="w-5 h-5 text-red-500" />
          </div>
          <div className="min-w-0">
            {inlinePage ? (
              <h1 className="text-lg sm:text-xl font-black text-slate-900 dark:text-white">{ui.title}</h1>
            ) : (
              <h2 className="text-lg font-black text-slate-900 dark:text-white">{ui.title}</h2>
            )}
            <p className="text-xs text-stone-600 dark:text-zinc-400 mt-0.5">{ui.subtitle}</p>
          </div>
        </div>

        {!inlinePage && (
          <button
            onClick={onClose}
            className="p-2 rounded-xl text-stone-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white hover:bg-stone-200/70 dark:hover:bg-zinc-800 transition-colors cursor-pointer flex-shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        )}
      </div>

          {/* Search Bar & Client-Side QR Scanner Button */}
          <div className="p-5 sm:p-6 pb-2 space-y-2.5">
            {allowStaffAccess ? (
              <form 
                onSubmit={(e) => {
                  e.preventDefault();
                  performSearch(searchTerm);
                }}
                className="flex flex-col sm:flex-row gap-2"
              >
                <div className="relative flex-1">
                  <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-stone-400 dark:text-zinc-400" />
                  <input
                    type="text"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    placeholder={ui.placeholder}
                    className="w-full bg-stone-50 dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 rounded-xl pl-10 pr-4 py-2.5 text-xs text-slate-900 dark:text-white placeholder-stone-400 dark:placeholder-zinc-500 focus:outline-none focus:border-red-500"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {/* Camera Scanner Button */}
                  <button
                    type="button"
                    onClick={handleOpenClientScanner}
                    className="flex-1 sm:flex-initial px-3.5 py-2.5 bg-stone-100 hover:bg-stone-200 dark:bg-zinc-800 dark:hover:bg-zinc-700 text-blue-700 dark:text-blue-300 hover:text-slate-900 dark:hover:text-white font-bold text-xs rounded-xl border border-stone-200 dark:border-zinc-700 transition-colors shadow-2xs flex items-center justify-center gap-1.5 cursor-pointer"
                    title="Scanner le QR code du ticket avec la caméra"
                  >
                    <Camera className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                    <span>
                      {pickLang(lang, {
                        ar: 'مسح الكاميرا',
                        fr: 'Scanner Caméra',
                        amz: 'ⴰⵙⴽⴰⵏⵉ ⵙ ⵜⴽⴰⵎⵉⵔⴰ',
                        en: 'Camera Scan',
                        es: 'Cámara QR',
                        zh: '相机扫码',
                        pt: 'Escanear Câmera',
                        de: 'Kamera-Scan',
                        hi: 'कैमरा स्कैन',
                      })}
                    </span>
                  </button>

                  {/* Upload QR Image File Button */}
                  <label 
                    className="flex-1 sm:flex-initial px-3.5 py-2.5 bg-stone-100 hover:bg-stone-200 dark:bg-zinc-800 dark:hover:bg-zinc-700 text-amber-800 dark:text-amber-300 hover:text-slate-900 dark:hover:text-white font-bold text-xs rounded-xl border border-stone-200 dark:border-zinc-700 transition-colors shadow-2xs flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Upload className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                    <span>
                      {pickLang(lang, {
                        ar: 'تحميل صورة QR',
                        fr: 'Uploader Image QR',
                        amz: 'ⵙⵙⴽⵛⵎ ⵜⴰⵡⵍⴰⴼⵜ QR',
                        en: 'Upload QR Image',
                        es: 'Subir imagen QR',
                        zh: '上传二维码图片',
                        pt: 'Enviar Imagem QR',
                        de: 'QR-Bild hochladen',
                        hi: 'QR छवि अपलोड करें',
                      })}
                    </span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleQrImageUpload}
                      className="hidden"
                    />
                  </label>

                  {/* Submit Search Button */}
                  <button
                    type="submit"
                    className="flex-1 sm:flex-initial px-4 py-2.5 bg-red-600 hover:bg-red-500 text-white font-bold text-xs rounded-xl transition-colors shadow-md flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <span>{ui.searchBtn}</span>
                  </button>
                </div>
              </form>
            ) : (
              <div className="space-y-2.5">
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    performClientPairedSearch(phoneSearchTerm, ticketSearchTerm);
                  }}
                  className="space-y-2.5"
                >
                  <div
                    className={`grid gap-2 ${
                      effectiveShowPhone && effectiveShowTicket
                        ? 'grid-cols-1 sm:grid-cols-2'
                        : 'grid-cols-1'
                    }`}
                  >
                    {effectiveShowPhone && (
                      <div
                        className={`relative ${
                          effectiveShowTicket &&
                          trackingConfig.lookupRules.defaultLookupMethod === 'code'
                            ? 'sm:order-2'
                            : 'sm:order-1'
                        }`}
                      >
                        <Phone className={`w-4 h-4 text-stone-400 dark:text-zinc-400 absolute top-1/2 -translate-y-1/2 ${isRtl ? 'right-3.5' : 'left-3.5'}`} />
                        <input
                          type="tel"
                          dir="ltr"
                          value={phoneSearchTerm}
                          onChange={(e) => {
                            setPhoneSearchTerm(e.target.value);
                            setInitialCheckInToken(undefined);
                            if (verificationNotice) setVerificationNotice(null);
                          }}
                          placeholder={
                            !effectiveShowTicket
                              ? ui.placeholder
                              : pickLang(lang, {
                                  ar: 'رقم الهاتف (06...)',
                                  fr: 'Téléphone (06...)',
                                  amz: 'ⵜⵉⵍⵉⴼⵓⵏ (06...)',
                                  en: 'Phone number (06...)',
                                  es: 'Teléfono (06...)',
                                  zh: '手机号 (06...)',
                                  pt: 'Telefone (06...)',
                                  de: 'Telefonnummer (06...)',
                                  hi: 'फ़ोन नंबर (06...)',
                                })
                          }
                          className={`w-full bg-stone-50 dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 rounded-xl py-2.5 text-xs text-slate-900 dark:text-white placeholder-stone-400 dark:placeholder-zinc-500 focus:outline-none focus:border-red-500 font-mono ${isRtl ? 'pr-10 pl-3 text-right' : 'pl-10 pr-3'}`}
                        />
                      </div>
                    )}

                    {effectiveShowTicket && (
                      <div
                        className={`relative ${
                          effectiveShowPhone &&
                          trackingConfig.lookupRules.defaultLookupMethod === 'code'
                            ? 'sm:order-1'
                            : 'sm:order-2'
                        }`}
                      >
                        <Ticket className={`w-4 h-4 text-stone-400 dark:text-zinc-400 absolute top-1/2 -translate-y-1/2 ${isRtl ? 'right-3.5' : 'left-3.5'}`} />
                        <input
                          type="text"
                          dir="ltr"
                          value={ticketSearchTerm}
                          onChange={(e) => {
                            setTicketSearchTerm(e.target.value);
                            setInitialCheckInToken(undefined);
                            if (verificationNotice) setVerificationNotice(null);
                          }}
                          placeholder={
                            !effectiveShowPhone
                              ? ui.placeholder
                              : pickLang(lang, {
                                  ar: 'رمز التذكرة (#SB-1234)',
                                  fr: 'N° Ticket (#SB-1234)',
                                  amz: 'ⵜⵉⴽⵉ (#SB-1234)',
                                  en: 'Ticket code (#SB-1234)',
                                  es: 'Código ticket (#SB-1234)',
                                  zh: '票号 (#SB-1234)',
                                  pt: 'Código do ticket (#SB-1234)',
                                  de: 'Ticketcode (#SB-1234)',
                                  hi: 'टिकट कोड (#SB-1234)',
                                })
                          }
                          className={`w-full bg-stone-50 dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 rounded-xl py-2.5 text-xs text-slate-900 dark:text-white placeholder-stone-400 dark:placeholder-zinc-500 focus:outline-none focus:border-red-500 font-mono uppercase ${isRtl ? 'pr-10 pl-3 text-right' : 'pl-10 pr-3'}`}
                        />
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={handleOpenClientScanner}
                      className="flex-1 sm:flex-initial px-3.5 py-2.5 bg-stone-100 hover:bg-stone-200 dark:bg-zinc-800 dark:hover:bg-zinc-700 text-blue-700 dark:text-blue-300 font-bold text-xs rounded-xl border border-stone-200 dark:border-zinc-700 transition-colors shadow-2xs flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Camera className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                      <span>
                        {pickLang(lang, {
                          ar: 'مسح QR',
                          fr: 'Scanner QR',
                          amz: 'ⵙⴽⴰⵏⵉ QR',
                          en: 'Scan QR',
                          es: 'Escanear QR',
                          zh: '扫二维码',
                          pt: 'Ler QR',
                          de: 'QR scannen',
                          hi: 'QR स्कैन करें',
                        })}
                      </span>
                    </button>

                    <label className="flex-1 sm:flex-initial px-3.5 py-2.5 bg-stone-100 hover:bg-stone-200 dark:bg-zinc-800 dark:hover:bg-zinc-700 text-amber-800 dark:text-amber-300 font-bold text-xs rounded-xl border border-stone-200 dark:border-zinc-700 transition-colors shadow-2xs flex items-center justify-center gap-1.5 cursor-pointer">
                      <Upload className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                      <span>
                        {pickLang(lang, {
                          ar: 'صورة QR',
                          fr: 'Image QR',
                          amz: 'ⵜⴰⵡⵍⴰⴼⵜ QR',
                          en: 'Upload QR',
                          es: 'Imagen QR',
                          zh: '上传二维码',
                          pt: 'Imagem QR',
                          de: 'QR-Bild',
                          hi: 'QR छवि',
                        })}
                      </span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handleQrImageUpload}
                        className="hidden"
                      />
                    </label>

                    <button
                      type="submit"
                      className="flex-1 sm:flex-initial px-4 py-2.5 bg-red-600 hover:bg-red-500 text-white font-bold text-xs rounded-xl transition-colors shadow-md flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Search className="w-3.5 h-3.5" />
                      <span>{ui.searchBtn}</span>
                    </button>
                  </div>
                </form>

                {/* Collapsible Forgot Ticket Code Helper (Hide Until Tapped) */}
                <div className="rounded-xl border border-stone-200 dark:border-zinc-800 bg-stone-50/80 dark:bg-zinc-900/60 overflow-hidden">
                  <button
                    type="button"
                    aria-expanded={showForgotTicketHelp}
                    onClick={() => setShowForgotTicketHelp((prev) => !prev)}
                    className="w-full px-3 py-2 flex items-center justify-between gap-2 text-[11px] font-bold text-amber-800 dark:text-amber-300 hover:bg-stone-100/80 dark:hover:bg-zinc-800/60 transition-colors cursor-pointer"
                  >
                    <span className="flex items-center gap-1.5">
                      <HelpCircle className="w-3.5 h-3.5 shrink-0" />
                      <span>
                        {pickLang(lang, {
                          ar: 'نسيت رمز التذكرة (#SB-XXXX)؟',
                          fr: 'Code ticket (#SB-XXXX) oublié ?',
                          amz: 'ⵜⵜⵓⴷ ⵓⵟⵟⵓⵏ ⵏ ⵜⵉⴽⵉ (#SB-XXXX)?',
                          en: 'Forgot your ticket code (#SB-XXXX)?',
                          es: '¿Olvidaste tu código de ticket (#SB-XXXX)?',
                          zh: '忘记票号（#SB-XXXX）？',
                          pt: 'Esqueceu seu código de ticket (#SB-XXXX)?',
                          de: 'Ticketcode (#SB-XXXX) vergessen?',
                          hi: 'अपना टिकट कोड (#SB-XXXX) भूल गए?',
                        })}
                      </span>
                    </span>
                    <ChevronDown
                      className={`w-3.5 h-3.5 shrink-0 transition-transform duration-200 ${
                        showForgotTicketHelp ? 'rotate-180' : ''
                      }`}
                    />
                  </button>

                  {showForgotTicketHelp && (() => {
                    const enteredPhoneNorm = normalizeMoroccanPhoneDigits(phoneSearchTerm);
                    const matchingLocalPairs =
                      enteredPhoneNorm.length >= 8
                        ? getRememberedVerifiedPairs().filter((p) => p.phone === enteredPhoneNorm)
                        : [];
                    const waRecoveryText = pickLang(lang, {
                      ar: `السلام عليكم صالون بومليك، نسيت رمز التذكرة (#SB-XXXX) الخاص بهاتفي: ${phoneSearchTerm.trim() || '...'}`,
                      fr: `Bonjour Salon Boumlik, j'ai oublié mon code ticket (#SB-XXXX) pour le numéro : ${phoneSearchTerm.trim() || '...'}`,
                      amz: `ⴰⵣⵓⵍ Salon Boumlik, ⵜⵜⵓⵖ ⵓⵟⵟⵓⵏ ⵏ ⵜⵉⴽⵉ (#SB-XXXX) ⵉ ⵜⵉⵍⵉⴼⵓⵏ : ${phoneSearchTerm.trim() || '...'}`,
                      en: `Hello Salon Boumlik, I forgot my ticket code (#SB-XXXX) for phone: ${phoneSearchTerm.trim() || '...'}`,
                      es: `Hola Salon Boumlik, olvidé mi código de ticket (#SB-XXXX) para el teléfono: ${phoneSearchTerm.trim() || '...'}`,
                      zh: `您好 Salon Boumlik，我忘记了手机号 ${phoneSearchTerm.trim() || '...'} 的预约票号 (#SB-XXXX)。`,
                      pt: `Olá Salon Boumlik, esqueci meu código de ticket (#SB-XXXX) para o telefone: ${phoneSearchTerm.trim() || '...'}`,
                      de: `Hallo Salon Boumlik, ich habe meinen Ticketcode (#SB-XXXX) für die Nummer ${phoneSearchTerm.trim() || '...'} vergessen.`,
                      hi: `नमस्ते Salon Boumlik, मैं फ़ोन नंबर ${phoneSearchTerm.trim() || '...'} का टिकट कोड (#SB-XXXX) भूल गया हूँ।`,
                    });

                    return (
                      <div className="px-3 pb-3 pt-1.5 border-t border-stone-200/80 dark:border-zinc-800 space-y-2 text-[11px] text-stone-700 dark:text-zinc-300">
                        <p className="leading-relaxed">
                          {pickLang(lang, {
                            ar: `تحقق من آخر رسالة واتساب لك مع صالون بومليك (${liveSalonDisplayPhone}) — ستجد رمز التذكرة (#SB-XXXX) مكتوباً فيها. كما يمكنك مسح أو رفع صورة QR التذكرة أعلاه.`,
                            fr: `Vérifiez votre dernier message WhatsApp avec Salon Boumlik (${liveSalonDisplayPhone}) — votre code (#SB-XXXX) y figure. Vous pouvez aussi scanner/importer le QR ci-dessus.`,
                            amz: `ⵥⵕ ⵜⴰⴱⵔⴰⵜ ⵜⴰⵎⴳⴳⴰⵔⵓⵜ ⴳ WhatsApp ⴷ Salon Boumlik (${liveSalonDisplayPhone}) — ⴰⴷ ⵜⴰⴼⴷ #SB-XXXX. ⵜⵣⵎⵔⴷ ⴰⵡⴷ QR.`,
                            en: `Check your last WhatsApp message with Salon Boumlik (${liveSalonDisplayPhone}) — your #SB-XXXX code is saved there. You can also scan or upload your ticket QR above.`,
                            es: `Revisa tu último mensaje de WhatsApp con Salon Boumlik (${liveSalonDisplayPhone}) — ahí está tu código #SB-XXXX. También puedes escanear o subir tu QR.`,
                            zh: `请查看您与 Salon Boumlik (${liveSalonDisplayPhone}) 的最近一条 WhatsApp 消息——其中包含您的 #SB-XXXX 票号；也可在上方扫码或上传二维码。`,
                            pt: `Confira sua última mensagem do WhatsApp com o Salon Boumlik (${liveSalonDisplayPhone}) — seu código #SB-XXXX está lá. Você também pode escanear ou enviar seu QR acima.`,
                            de: `Prüfen Sie Ihre letzte WhatsApp-Nachricht mit Salon Boumlik (${liveSalonDisplayPhone}) — dort steht Ihr #SB-XXXX-Code. Alternativ können Sie oben den QR-Code scannen oder hochladen.`,
                            hi: `Salon Boumlik (${liveSalonDisplayPhone}) के साथ अपना पिछला WhatsApp संदेश देखें — आपका #SB-XXXX कोड वहीं है। आप ऊपर अपना QR स्कैन या अपलोड भी कर सकते हैं।`,
                          })}
                        </p>

                        {matchingLocalPairs.length > 0 && (
                          <div className="flex flex-wrap items-center gap-1.5">
                            {matchingLocalPairs.slice(-2).reverse().map((pair) => (
                              <button
                                key={`${pair.phone}-${pair.ticket}`}
                                type="button"
                                onClick={() => {
                                  const formattedTicket = `#${pair.ticket}`;
                                  setTicketSearchTerm(formattedTicket);
                                  performClientPairedSearch(phoneSearchTerm || pair.phone, formattedTicket);
                                }}
                                className="px-2.5 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-black font-black text-[11px] inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                              >
                                <Ticket className="w-3 h-3" />
                                <span>
                                  {pickLang(lang, {
                                    ar: `استرجاع من هذا الجهاز: #${pair.ticket}`,
                                    fr: `Restaurer sur cet appareil : #${pair.ticket}`,
                                    amz: `ⵔⴰⵔⴷ : #${pair.ticket}`,
                                    en: `Restore from this device: #${pair.ticket}`,
                                    es: `Restaurar de este dispositivo: #${pair.ticket}`,
                                    zh: `从本设备恢复：#${pair.ticket}`,
                                    pt: `Restaurar deste dispositivo: #${pair.ticket}`,
                                    de: `Von diesem Gerät wiederherstellen: #${pair.ticket}`,
                                    hi: `इस डिवाइस से पुनर्स्थापित करें: #${pair.ticket}`,
                                  })}
                                </span>
                              </button>
                            ))}
                          </div>
                        )}

                        <a
                          href={`https://wa.me/${liveSalonWhatsappDigits}?text=${encodeURIComponent(waRecoveryText)}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-[11px] transition-colors"
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                          <span>
                            {pickLang(lang, {
                              ar: 'طلب رمز التذكرة عبر واتساب الصالون',
                              fr: 'Demander mon code via WhatsApp',
                              amz: 'ⵙⵙⵓⵜⵔ ⵓⵟⵟⵓⵏ ⴳ WhatsApp',
                              en: 'Ask Salon via WhatsApp',
                              es: 'Pedir código por WhatsApp',
                              zh: '通过 WhatsApp 向沙龙索取票号',
                              pt: 'Pedir código via WhatsApp do Salão',
                              de: 'Ticketcode per WhatsApp anfragen',
                              hi: 'सैलून से WhatsApp पर कोड पूछें',
                            })}
                          </span>
                        </a>
                      </div>
                    );
                  })()}
                </div>

              </div>
            )}

            {/* Hidden container for off-screen QR file scanning */}
            <div id="qr-temp-scanner-hidden" className="hidden" aria-hidden="true" />

            {/* Cross-Device Notification Status Badge + Actionable Tip + Retry */}
            <div className="mt-2.5">
              <NotificationStatusBanner
                lang={lang}
                clientPhone={
                  foundBookings[0]?.clientPhone ||
                  (allowStaffAccess
                    ? activeCrmProfile?.phoneDisplay || activeCrmProfile?.normalizedPhone || ''
                    : '')
                }
                clientName={
                  foundBookings[0]?.clientName ||
                  (allowStaffAccess
                    ? activeCrmProfile?.clientName || 'Client'
                    : 'Client')
                }
                notifResult={notifResult}
                onResultChange={setNotifResult}
                compact
              />
            </div>
          </div>

          {/* Client QR Scanner Modal Dialog (Strictly facingMode: environment) */}
          {isClientScannerOpen && (
            <ModalPortal>
              <div className="fixed inset-0 z-[95] flex items-center justify-center p-4 sb-modal-backdrop">
                <div className="bg-white dark:bg-[#11141D] border border-stone-200 dark:border-zinc-800 rounded-2xl p-5 max-w-sm w-full space-y-4 text-center shadow-2xl">
                  <div className="flex items-center justify-between border-b border-stone-200 dark:border-zinc-800 pb-2.5">
                    <div className="flex items-center gap-1.5 text-slate-900 dark:text-white font-bold text-sm">
                      <Camera className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                      <span>
                        {pickLang(lang, {
                          ar: 'مسح رمز التذكرة بالكاميرا',
                          fr: 'Scanner le ticket QR',
                          amz: 'ⴰⵙⴽⴰⵏⵉ ⵏ QR ⵙ ⵜⴽⴰⵎⵉⵔⴰ',
                          en: 'Scan Ticket QR',
                          es: 'Escanear QR del ticket',
                          zh: '使用相机扫描门票二维码',
                          pt: 'Escanear QR do Ticket',
                          de: 'Ticket-QR scannen',
                          hi: 'टिकट QR स्कैन करें',
                        })}
                      </span>
                    </div>

                    <button 
                      onClick={() => setIsClientScannerOpen(false)}
                      className="p-1.5 rounded-lg text-stone-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white hover:bg-stone-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  {clientScannerError && (
                    <div className="p-2.5 rounded-xl bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-500/40 text-red-700 dark:text-red-300 text-xs">
                      {clientScannerError}
                    </div>
                  )}

                  <div 
                    id="client-qr-reader-container" 
                    className="w-full rounded-xl overflow-hidden bg-black min-h-[260px] border border-stone-200 dark:border-zinc-800" 
                  />

                  <div className="text-[11px] text-stone-500 dark:text-zinc-400">
                    <span>
                      {pickLang(lang, {
                        ar: 'قم بتوجيه الكاميرا الخلفية نحو رمز الـ QR للتذكرة',
                        fr: 'Visez le QR code avec votre caméra arrière',
                        amz: 'ⵙⵙⵡⴰⵍⴰ ⵜⴰⴽⴰⵎⵉⵔⴰ ⵜⴰⵎⴰⴳⵓⵣⵜ ⵖⵔ ⵓⵏⴳⴰⵍ QR',
                        en: 'Point your rear camera at the ticket QR code',
                        es: 'Apunta la cámara trasera al código QR del ticket',
                        zh: '请将后置摄像头对准门票二维码',
                        pt: 'Aponte a câmera traseira para o código QR do ticket',
                        de: 'Richten Sie die Rückkamera auf den Ticket-QR-Code',
                        hi: 'अपने पिछले कैमरे को टिकट QR कोड की ओर रखें',
                      })}
                    </span>
                  </div>
                </div>
              </div>
            </ModalPortal>
          )}

        {/* Results List */}
        <div
          className={
            inlinePage
              ? 'p-5 sm:p-6 pt-3 space-y-4'
              : 'p-5 sm:p-6 pt-3 space-y-4 max-h-[60vh] overflow-y-auto'
          }
        >
          {visibleTrackingNotices.length > 0 && (
            <div className="space-y-2">
              {visibleTrackingNotices.map((item) => {
                const noticeTitle = resolveConfigText(item.title, lang);
                const noticeBody = resolveConfigText(item.notice, lang);
                const toneClass =
                  item.type === 'warning'
                    ? 'bg-amber-50 dark:bg-amber-500/10 border-amber-300 dark:border-amber-500/40 text-amber-900 dark:text-amber-200'
                    : item.type === 'success'
                    ? 'bg-emerald-50 dark:bg-emerald-500/10 border-emerald-300 dark:border-emerald-500/40 text-emerald-900 dark:text-emerald-200'
                    : 'bg-blue-50 dark:bg-blue-500/10 border-blue-200 dark:border-blue-500/35 text-blue-900 dark:text-blue-200';
                return (
                  <div
                    key={item.id}
                    className={`p-3 rounded-xl border text-xs space-y-0.5 ${toneClass}`}
                  >
                    {noticeTitle && <div className="font-black">{noticeTitle}</div>}
                    {noticeBody && <p className="text-[11px] leading-relaxed">{noticeBody}</p>}
                  </div>
                );
              })}
            </div>
          )}

          {isSyncingFirestore && foundBookings.length === 0 ? (
            <div className="text-center py-8 text-stone-500 dark:text-zinc-400 text-xs">
              <RefreshCw className="w-7 h-7 text-amber-600 dark:text-amber-400 mx-auto mb-2 animate-spin" />
              <p>
                {pickLang(lang, {
                  ar: 'جاري جلب التذاكر من السحابة...',
                  fr: 'Synchronisation en cours...',
                  amz: 'ⴰⵙⵎⵙⴰⵙⴰ ⵉⵍⵍⴰ ⴳ ⵜⵉⵍⴰⵡⵜ...',
                  en: 'Syncing bookings from cloud...',
                  es: 'Sincronizando reservas...',
                  zh: '正在从云端同步预约记录...',
                  pt: 'Sincronizando reservas na nuvem...',
                  de: 'Buchungen werden aus der Cloud synchronisiert...',
                  hi: 'क्लाउड से बुकिंग सिंक की जा रही हैं...',
                })}
              </p>
            </div>
          ) : foundBookings.length === 0 && hasSearched && searchedCrmFallback ? (
            <div className="space-y-4">
              {isElVisible('loyalty_card') && (
                <LoyaltyProgressCard
                  clientName={searchedCrmFallback.clientName}
                  clientPhone={searchedCrmFallback.phoneDisplay || searchedCrmFallback.normalizedPhone}
                  crmProfile={searchedCrmFallback}
                  loyaltyProgress={loyaltyProgress}
                  pointsSummary={pointsSummary}
                  lang={lang}
                />
              )}

              <div className="p-5 rounded-2xl bg-amber-50/70 dark:bg-gradient-to-br dark:from-amber-500/12 dark:via-zinc-900/95 dark:to-zinc-900 border border-amber-300 dark:border-amber-500/35 space-y-3 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
                      <span>{searchedCrmFallback.clientName}</span>
                      {searchedCrmFallback.isVip && (
                        <span className="text-amber-700 dark:text-amber-300 text-xs font-bold">· 👑 VIP</span>
                      )}
                    </div>
                    <div dir="ltr" className="text-stone-600 dark:text-zinc-400 font-mono mt-0.5">
                      {searchedCrmFallback.phoneDisplay || searchedCrmFallback.normalizedPhone}
                    </div>
                  </div>
                  <div className="font-mono font-black text-amber-700 dark:text-amber-400 text-base tabular-nums">
                    {loyaltyProgress.verifiedVisits} / {loyaltyProgress.nextMilestone}
                  </div>
                </div>
                <p className="text-stone-600 dark:text-zinc-400">
                  {pickLang(lang, {
                    ar: 'تم التعرف على ملف الزبون بنجاح في برنامج الولاء (لا توجد حجوزات نشطة حالياً).',
                    fr: 'Profil client reconnu dans le programme de fidélité (aucune réservation active).',
                    amz: 'ⵉⵜⵜⵓⵙⵙⴰⵏ ⵓⴼⴰⵢⵍⵓ ⵏ ⵓⵎⵙⴰⵖ ⴳ ⵓⵖⴰⵡⴰⵙ ⵏ ⵜⵏⴼⵍⵓⵙⵜ (ⵓⵔ ⵍⵍⵉⵏ ⵉⵙⵉⵀⵍⵏ ⵖⵉⵍⴰ).',
                    en: 'Client profile recognized in Loyalty Program (no active bookings right now).',
                    es: 'Perfil de cliente reconocido en el programa de fidelidad (sin citas activas ahora).',
                    zh: '已在会员积分计划中识别客户档案（当前无有效预约）。',
                    pt: 'Perfil do cliente reconhecido no Programa de Fidelidade (sem reservas ativas no momento).',
                    de: 'Kundenprofil im Treueprogramm erkannt (aktuell keine aktiven Buchungen).',
                    hi: 'लॉयल्टी प्रोग्राम में ग्राहक प्रोफ़ाइल की पुष्टि हो गई (फ़िलहाल कोई सक्रिय बुकिंग नहीं)।',
                  })}
                </p>

              {/* Loyalty Points Balance & Redeem Box inside CRM-only Profile */}
              <div className="pt-3 border-t border-amber-200 dark:border-zinc-800/80 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 font-black text-amber-800 dark:text-amber-300">
                    <Coins className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                    <span>
                      {pickLang(lang, {
                        ar: 'نقاط الولاء والاستبدال بخصم',
                        fr: 'Points de Fidélité & Remises',
                        amz: 'ⵜⵉⵏⵇⵇⵉⴹⵉⵏ ⵏ ⵜⵏⴼⵍⵓⵙⵜ ⴷ ⵓⵙⵙⵏⵇⵙ',
                        en: 'Loyalty Points & Discounts',
                        es: 'Puntos de Fidelidad y Descuentos',
                        zh: '积分余额与折扣兑换',
                        pt: 'Pontos de Fidelidade & Descontos',
                        de: 'Treuepunkte & Rabatte',
                        hi: 'लॉयल्टी पॉइंट्स और छूट',
                      })}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 font-mono font-black text-amber-700 dark:text-amber-400 text-sm">
                    <BidiToken>{`${pointsSummary.pointsBalance} pts`}</BidiToken>
                    <BidiToken className="text-[10px] text-emerald-700 dark:text-emerald-400 font-bold">
                      {`= ${formatMADValue(computePointsCashValueMAD(pointsSummary.pointsBalance, loyaltyConfig))} MAD`}
                    </BidiToken>
                  </div>
                </div>

                {pointsSummary.activeDiscountMAD > 0 && (
                  <div className="px-3 py-2 rounded-xl bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/40 text-emerald-800 dark:text-emerald-300 font-bold flex items-center justify-between">
                    <span>
                      {pickLang(lang, {
                        ar: 'رصيد خصم نشط للحجز القادم:',
                        fr: 'Crédit remise actif pour votre prochain RDV :',
                        amz: 'ⴰⵙⵙⵏⵇⵙ ⵉⵜⵜⵓⵕⵥⵎⵏ ⵉ ⵓⵙⵉⵀⵍ ⵉⴷⴷⴰⵏ:',
                        en: 'Active discount ready for next booking:',
                        es: 'Descuento activo para tu próxima cita:',
                        zh: '下次预约可用折扣余额：',
                        pt: 'Crédito de desconto ativo para a próxima reserva:',
                        de: 'Aktiver Rabatt für Ihre nächste Buchung:',
                        hi: 'अगली बुकिंग के लिए सक्रिय छूट बैलेंस:',
                      })}
                    </span>
                    <span dir="ltr" className="font-mono font-black tabular-nums">-{pointsSummary.activeDiscountMAD} MAD</span>
                  </div>
                )}

                {redeemFeedback && (
                  <div
                    className={`p-2.5 rounded-xl border text-[11px] font-semibold ${
                      redeemFeedback.type === 'success'
                        ? 'bg-emerald-50 dark:bg-emerald-500/15 border-emerald-200 dark:border-emerald-500/40 text-emerald-800 dark:text-emerald-300'
                        : 'bg-red-50 dark:bg-red-500/15 border-red-200 dark:border-red-500/40 text-red-700 dark:text-red-300'
                    }`}
                  >
                    {redeemFeedback.message}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {tierPool.map((tier) => {
                    const canRedeem = pointsSummary.pointsBalance >= tier.pointsCost;
                    const isBusy = redeemingTierId === tier.id;
                    const tierLabelText = pickLang(lang, tier.label);
                    return (
                      <button
                        key={tier.id}
                        type="button"
                        disabled={!canRedeem || Boolean(redeemingTierId)}
                        onClick={() => handleRedeemPointsTier(tier)}
                        className={`p-2.5 rounded-xl border text-left rtl:text-right transition-all flex flex-col justify-between gap-1.5 ${
                          canRedeem
                            ? 'bg-amber-100/80 hover:bg-amber-200/80 dark:bg-amber-500/15 dark:hover:bg-amber-500/25 border-amber-400/60 text-slate-900 dark:text-white cursor-pointer'
                            : 'bg-stone-100 dark:bg-black/40 border-stone-200 dark:border-zinc-800 text-stone-500 dark:text-zinc-500 opacity-75 cursor-not-allowed'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <BidiToken className="font-mono font-black text-amber-800 dark:text-amber-300 text-[11px]">
                            {`${tier.pointsCost} pts`}
                          </BidiToken>
                          {tier.discountMAD > 0 ? (
                            <BidiToken className="font-mono font-black text-emerald-700 dark:text-emerald-400 text-[11px] truncate">
                              {`-${tier.discountMAD} MAD`}
                            </BidiToken>
                          ) : (
                            <span className="font-bold text-emerald-700 dark:text-emerald-400 text-[11px] truncate">
                              {tierLabelText}
                            </span>
                          )}
                        </div>
                        <div className="text-[10px] font-bold">
                          {isBusy
                            ? '...'
                            : canRedeem
                            ? pickLang(lang, {
                                ar: `استبدل الآن ← ${tierLabelText}`,
                                fr: `Échanger ${tierLabelText}`,
                                amz: `ⵙⵏⴼⵍ ${tierLabelText}`,
                                en: `Redeem ${tierLabelText}`,
                                es: `Canjear ${tierLabelText}`,
                                zh: `立即兑换 ${tierLabelText}`,
                                pt: `Resgatar ${tierLabelText}`,
                                de: `Einlösen: ${tierLabelText}`,
                                hi: `${tierLabelText} रिडीम करें`,
                              })
                            : pickLang(lang, {
                                ar: `تحتاج ${tier.pointsCost - pointsSummary.pointsBalance} نقطة`,
                                fr: `${tier.pointsCost - pointsSummary.pointsBalance} pts manquants`,
                                amz: `ⵉⵅⵚⵚⴰ ⴽ ${tier.pointsCost - pointsSummary.pointsBalance} pts`,
                                en: `${tier.pointsCost - pointsSummary.pointsBalance} pts needed`,
                                es: `Faltan ${tier.pointsCost - pointsSummary.pointsBalance} pts`,
                                zh: `还差 ${tier.pointsCost - pointsSummary.pointsBalance} 积分`,
                                pt: `Faltam ${tier.pointsCost - pointsSummary.pointsBalance} pts`,
                                de: `Noch ${tier.pointsCost - pointsSummary.pointsBalance} Pkt. nötig`,
                                hi: `${tier.pointsCost - pointsSummary.pointsBalance} पॉइंट्स और चाहिए`,
                              })}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
            </div>
          ) : foundBookings.length === 0 && hasSearched ? (
            <div className="text-center py-8 text-stone-500 dark:text-zinc-400 text-xs space-y-2.5 px-4">
              <AlertCircle className="w-8 h-8 text-amber-600 dark:text-amber-500/80 mx-auto" />
              <p className="font-semibold text-stone-700 dark:text-zinc-200">
                {verificationNotice || ui.noResults}
              </p>
              {!allowStaffAccess && (
                <button
                  type="button"
                  onClick={() => setShowForgotTicketHelp(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/35 text-amber-800 dark:text-amber-300 font-bold text-[11px] cursor-pointer transition-colors"
                >
                  <HelpCircle className="w-3.5 h-3.5" />
                  <span>
                    {pickLang(lang, {
                      ar: 'نسيت رمز التذكرة؟ راجع آخر رسالة واتساب',
                      fr: 'Code oublié ? Voir le dernier message WhatsApp',
                      amz: 'ⵜⵜⵓⴷ #SB-XXXX? ⵥⵕ WhatsApp',
                      en: 'Forgot code? Check your last WhatsApp message',
                      es: '¿Olvidaste el código? Revisa tu último WhatsApp',
                      zh: '忘记票号？请查看上一条 WhatsApp 消息',
                      pt: 'Esqueceu o código? Veja sua última mensagem no WhatsApp',
                      de: 'Code vergessen? Letzte WhatsApp-Nachricht prüfen',
                      hi: 'कोड भूल गए? अपना पिछला WhatsApp संदेश देखें',
                    })}
                  </span>
                </button>
              )}
            </div>
          ) : (
            <>
              {/* Visual Circular Loyalty Progress Component + Multi-Tier Verified Loyalty Program */}
              {isElVisible('loyalty_card') && primaryMatchedBooking && primaryClientDigits.length >= 4 && (
                <>
                <LoyaltyProgressCard
                  clientName={primaryMatchedBooking.clientName}
                  clientPhone={primaryMatchedBooking.clientPhone}
                  crmProfile={crmClientProfile}
                  loyaltyProgress={loyaltyProgress}
                  pointsSummary={pointsSummary}
                  lang={lang}
                />
                <div className="p-4 rounded-2xl bg-stone-50 dark:bg-gradient-to-br dark:from-amber-500/12 dark:via-zinc-900/95 dark:to-zinc-900 border border-amber-300 dark:border-amber-500/35 space-y-3.5 shadow-sm">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-9 h-9 rounded-xl bg-amber-500/15 border border-amber-500/35 flex items-center justify-center flex-shrink-0 text-amber-400">
                        <Award className="w-5 h-5" />
                      </div>
                      <div className="min-w-0">
                        <h3 className="text-xs sm:text-sm font-black text-slate-900 dark:text-white flex items-center gap-1.5">
                          <span>
                            {getElLabel(
                              'loyalty_card',
                              pickLang(lang, {
                                ar: 'برنامج الولاء والمكافآت',
                                fr: 'Programme de Fidélité',
                                amz: 'ⴰⵖⴰⵡⴰⵙ ⵏ ⵜⵏⴼⵍⵓⵙⵜ',
                                en: 'Loyalty Program',
                                es: 'Programa de Fidelidad',
                                zh: '会员积分与奖励计划',
                                pt: 'Programa de Fidelidade',
                                de: 'Treueprogramm & Prämien',
                                hi: 'लॉयल्टी और रिवॉर्ड प्रोग्राम',
                              })
                            )}
                          </span>
                          {crmClientProfile?.isVip && (
                            <span className="text-[11px] font-bold text-amber-700 dark:text-amber-300">· 👑 VIP</span>
                          )}
                        </h3>
                        <p className="text-[11px] text-stone-600 dark:text-zinc-400 truncate">
                          {pickLang(lang, {
                            ar: `زيارات مؤكدة بالحضور: ${loyaltyProgress.verifiedVisits} · المستوى ${loyaltyProgress.currentTierNumber}`,
                            fr: `Visites confirmées : ${loyaltyProgress.verifiedVisits} · Palier ${loyaltyProgress.currentTierNumber}`,
                            amz: `ⵜⵉⵔⵣⵉⵡⵉⵏ ⵉⵜⵜⵓⵙⵙⵏⵜⵎⵏ: ${loyaltyProgress.verifiedVisits} · ⴰⵙⵡⵉⵔ ${loyaltyProgress.currentTierNumber}`,
                            en: `Verified visits: ${loyaltyProgress.verifiedVisits} · Tier ${loyaltyProgress.currentTierNumber}`,
                            es: `Visitas confirmadas: ${loyaltyProgress.verifiedVisits} · Nivel ${loyaltyProgress.currentTierNumber}`,
                            zh: `已确认到店：${loyaltyProgress.verifiedVisits} 次 · 第 ${loyaltyProgress.currentTierNumber} 级`,
                            pt: `Visitas confirmadas: ${loyaltyProgress.verifiedVisits} · Nível ${loyaltyProgress.currentTierNumber}`,
                            de: `Bestätigte Besuche: ${loyaltyProgress.verifiedVisits} · Stufe ${loyaltyProgress.currentTierNumber}`,
                            hi: `सत्यापित विज़िट: ${loyaltyProgress.verifiedVisits} · स्तर ${loyaltyProgress.currentTierNumber}`,
                          })}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-baseline gap-1 font-mono tabular-nums">
                      <span className="text-lg font-black text-amber-700 dark:text-amber-400">
                        {loyaltyProgress.verifiedVisits}
                      </span>
                      <span className="text-xs text-stone-500 dark:text-zinc-500 font-bold">
                        / {loyaltyProgress.nextMilestone}
                      </span>
                    </div>
                  </div>

                  <button
                    type="button"
                    aria-expanded={showLoyaltyDetails}
                    onClick={() => setShowLoyaltyDetails((prev) => !prev)}
                    className="w-full py-2 px-3 rounded-xl bg-white dark:bg-black/40 border border-stone-200 dark:border-zinc-800 flex items-center justify-between gap-2 text-[11px] font-bold text-slate-700 dark:text-zinc-300 hover:border-amber-500/40 transition-colors cursor-pointer"
                  >
                    <span>
                      {pickLang(lang, {
                        ar: `تفاصيل المراحل والنقاط (${pointsSummary.pointsBalance} نقطة)`,
                        fr: `Détails paliers & points (${pointsSummary.pointsBalance} pts)`,
                        amz: `ⵉⴼⵔⵓⵔⵉⵜⵏ ⵏ ⵜⵙⵎⵖⵓⵔⵉⵏ (${pointsSummary.pointsBalance} pts)`,
                        en: `Milestones & Points Details (${pointsSummary.pointsBalance} pts)`,
                        es: `Detalles de niveles y puntos (${pointsSummary.pointsBalance} pts)`,
                        zh: `等级与积分详情 (${pointsSummary.pointsBalance} 积分)`,
                        pt: `Detalhes de níveis e pontos (${pointsSummary.pointsBalance} pts)`,
                        de: `Stufen- & Punktedetails (${pointsSummary.pointsBalance} Pkt.)`,
                        hi: `स्तर और पॉइंट्स विवरण (${pointsSummary.pointsBalance} pts)`,
                      })}
                    </span>
                    <ChevronDown
                      className={`w-3.5 h-3.5 text-amber-600 dark:text-amber-400 transition-transform duration-200 ${
                        showLoyaltyDetails ? 'rotate-180' : ''
                      }`}
                    />
                  </button>

                  {showLoyaltyDetails && (
                    <div className="space-y-3.5 pt-1">
                  {/* Dynamic Multi-Tier Milestone Stepper (5 -> 10 -> 15 -> ...) */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    {loyaltyProgress.tiers.map((tier) => (
                      <div
                        key={tier.targetVisits}
                        className={`px-2.5 py-1 rounded-xl border text-[10px] font-bold flex items-center gap-1.5 transition-colors ${
                          tier.unlocked
                            ? 'bg-emerald-50 dark:bg-emerald-500/15 border-emerald-300 dark:border-emerald-400/50 text-emerald-800 dark:text-emerald-300'
                            : tier.isCurrentTarget
                            ? 'bg-amber-100 dark:bg-amber-500/15 border-amber-300 dark:border-amber-400/60 text-amber-900 dark:text-amber-300'
                            : 'bg-white dark:bg-black/40 border-stone-200 dark:border-zinc-800 text-stone-500 dark:text-zinc-500'
                        }`}
                      >
                        <span className="font-mono font-black tabular-nums">
                          {tier.unlocked ? `${tier.targetVisits}/${tier.targetVisits}✓` : `${tier.targetVisits}`}
                        </span>
                        <span className="truncate max-w-[140px]">{tier.rewardTitle}</span>
                      </div>
                    ))}
                  </div>

                  {/* Active 5-Step Bracket Track toward Next Milestone */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-[10px] text-stone-500 dark:text-zinc-400 font-mono tabular-nums">
                      <span>
                        {pickLang(lang, {
                          ar: `المرحلة الحالية (${loyaltyProgress.previousMilestone} ← ${loyaltyProgress.nextMilestone})`,
                          fr: `Palier actuel (${loyaltyProgress.previousMilestone} → ${loyaltyProgress.nextMilestone})`,
                          amz: `ⴰⵙⵡⵉⵔ ⴰⵎⵉⵔⴰⵏ (${loyaltyProgress.previousMilestone} → ${loyaltyProgress.nextMilestone})`,
                          en: `Current stage (${loyaltyProgress.previousMilestone} → ${loyaltyProgress.nextMilestone})`,
                          es: `Tramo actual (${loyaltyProgress.previousMilestone} → ${loyaltyProgress.nextMilestone})`,
                          zh: `当前阶段 (${loyaltyProgress.previousMilestone} → ${loyaltyProgress.nextMilestone})`,
                          pt: `Etapa atual (${loyaltyProgress.previousMilestone} → ${loyaltyProgress.nextMilestone})`,
                          de: `Aktuelle Stufe (${loyaltyProgress.previousMilestone} → ${loyaltyProgress.nextMilestone})`,
                          hi: `वर्तमान चरण (${loyaltyProgress.previousMilestone} → ${loyaltyProgress.nextMilestone})`,
                        })}
                      </span>
                      <span className="text-amber-700 dark:text-amber-300 font-bold">
                        {loyaltyProgress.stepsInCurrentBracket} / 5
                      </span>
                    </div>

                    <div className="h-2 w-full rounded-full bg-stone-200 dark:bg-zinc-800 overflow-hidden flex justify-start">
                      <div
                        className="h-full bg-gradient-to-r from-amber-500 to-amber-400 transition-all duration-300"
                        style={{
                          width: `${
                            loyaltyProgress.justUnlockedMilestone
                              ? 100
                              : Math.min(100, loyaltyProgress.progressPercent)
                          }%`,
                        }}
                      />
                    </div>

                    <div className="grid grid-cols-5 gap-1.5">
                      {[1, 2, 3, 4, 5].map((stepOffset) => {
                        const absoluteVisitNum = loyaltyProgress.previousMilestone + stepOffset;
                        const activeFilledCount = loyaltyProgress.justUnlockedMilestone
                          ? 5
                          : loyaltyProgress.stepsInCurrentBracket;
                        const isEarned = stepOffset <= activeFilledCount;
                        const isRewardStep = stepOffset === 5;
                        const stampNumber = loyaltyProgress.justUnlockedMilestone
                          ? loyaltyProgress.justUnlockedMilestone - 5 + stepOffset
                          : absoluteVisitNum;

                        return (
                          <div
                            key={stepOffset}
                            className={`py-1.5 px-1 rounded-xl border text-center flex flex-col items-center justify-center gap-0.5 transition-colors ${
                              isEarned
                                ? isRewardStep
                                  ? 'bg-emerald-50 dark:bg-emerald-500/20 border-emerald-300 dark:border-emerald-400/60 text-emerald-800 dark:text-emerald-300'
                                  : 'bg-amber-50 dark:bg-amber-500/20 border-amber-300 dark:border-amber-400/50 text-amber-800 dark:text-amber-300'
                                : 'bg-white dark:bg-black/40 border-stone-200 dark:border-zinc-800 text-stone-400 dark:text-zinc-500'
                            }`}
                          >
                            {isRewardStep ? (
                              <Gift className={`w-3.5 h-3.5 ${isEarned ? 'text-emerald-600 dark:text-emerald-400' : 'text-stone-400 dark:text-zinc-500'}`} />
                            ) : isEarned ? (
                              <Check className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 stroke-[3]" />
                            ) : (
                              <Star className="w-3 h-3 text-stone-300 dark:text-zinc-600" />
                            )}
                            <span className="text-[10px] font-mono font-bold tabular-nums">
                              #{stampNumber}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Unlocked / Next Milestone Summary & Verification Note */}
                  <div className="space-y-1.5 pt-2 border-t border-stone-200 dark:border-zinc-800/80 text-[11px]">
                    {loyaltyProgress.justUnlockedMilestone && (
                      <div className="flex items-center gap-1.5 text-emerald-700 dark:text-emerald-300 font-bold">
                        <Gift className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 flex-shrink-0" />
                        <span>
                          {pickLang(lang, {
                            ar: `مبروك! أكملت ${loyaltyProgress.justUnlockedMilestone} زيارات (${loyaltyProgress.justUnlockedRewardTitle}) — هدفك القادم: ${loyaltyProgress.nextMilestone}!`,
                            fr: `Félicitations ! ${loyaltyProgress.justUnlockedMilestone} visites atteintes (${loyaltyProgress.justUnlockedRewardTitle}) — Prochain palier : ${loyaltyProgress.nextMilestone} !`,
                            amz: `ⴰⵢⵢⵓⵣ! ⵜⵍⴽⵎⵜ ${loyaltyProgress.justUnlockedMilestone} ⵏ ⵜⵔⵣⴰ (${loyaltyProgress.justUnlockedRewardTitle}) — ⴰⵙⵡⵉⵔ ⵉⴷⴷⴰⵏ: ${loyaltyProgress.nextMilestone}!`,
                            en: `Congrats! ${loyaltyProgress.justUnlockedMilestone} visits reached (${loyaltyProgress.justUnlockedRewardTitle}) — Next target: ${loyaltyProgress.nextMilestone}!`,
                            es: `¡Felicidades! ${loyaltyProgress.justUnlockedMilestone} visitas alcanzadas (${loyaltyProgress.justUnlockedRewardTitle}) — Siguiente objetivo: ${loyaltyProgress.nextMilestone}!`,
                            zh: `恭喜！已累计 ${loyaltyProgress.justUnlockedMilestone} 次到店（${loyaltyProgress.justUnlockedRewardTitle}）— 下一个目标：${loyaltyProgress.nextMilestone} 次！`,
                            pt: `Parabéns! ${loyaltyProgress.justUnlockedMilestone} visitas concluídas (${loyaltyProgress.justUnlockedRewardTitle}) — Próxima meta: ${loyaltyProgress.nextMilestone}!`,
                            de: `Glückwunsch! ${loyaltyProgress.justUnlockedMilestone} Besuche erreicht (${loyaltyProgress.justUnlockedRewardTitle}) — Nächstes Ziel: ${loyaltyProgress.nextMilestone}!`,
                            hi: `बधाई हो! ${loyaltyProgress.justUnlockedMilestone} विज़िट पूरी (${loyaltyProgress.justUnlockedRewardTitle}) — अगला लक्ष्य: ${loyaltyProgress.nextMilestone}!`,
                          })}
                        </span>
                      </div>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-stone-700 dark:text-zinc-300 font-medium">
                        {pickLang(lang, {
                          ar: `متبقي ${loyaltyProgress.visitsRemaining} ${loyaltyProgress.visitsRemaining === 1 ? 'زيارة مؤكدة واحدة' : 'زيارات مؤكدة'} نحو مكافأة ${loyaltyProgress.nextMilestone} (${loyaltyProgress.nextRewardTitle})`,
                          fr: `Plus que ${loyaltyProgress.visitsRemaining} visite(s) confirmée(s) avant le palier ${loyaltyProgress.nextMilestone} (${loyaltyProgress.nextRewardTitle})`,
                          amz: `ⴰⵔ ⵉⵜⵜⴰⴳⴳⵯⴰ ${loyaltyProgress.visitsRemaining} ⵏ ⵜⵔⵣⴰ ⵉ ⵜⵙⵎⵖⵓⵔⵜ ${loyaltyProgress.nextMilestone} (${loyaltyProgress.nextRewardTitle})`,
                          en: `${loyaltyProgress.visitsRemaining} verified visit(s) away from ${loyaltyProgress.nextMilestone} (${loyaltyProgress.nextRewardTitle})`,
                          es: `Faltan ${loyaltyProgress.visitsRemaining} visita(s) confirmada(s) para ${loyaltyProgress.nextMilestone} (${loyaltyProgress.nextRewardTitle})`,
                          zh: `再确认 ${loyaltyProgress.visitsRemaining} 次到店即可解锁第 ${loyaltyProgress.nextMilestone} 次奖励（${loyaltyProgress.nextRewardTitle}）`,
                          pt: `Faltam ${loyaltyProgress.visitsRemaining} visita(s) confirmada(s) para a meta ${loyaltyProgress.nextMilestone} (${loyaltyProgress.nextRewardTitle})`,
                          de: `Noch ${loyaltyProgress.visitsRemaining} bestätigte(r) Besuch(e) bis ${loyaltyProgress.nextMilestone} (${loyaltyProgress.nextRewardTitle})`,
                          hi: `इनाम ${loyaltyProgress.nextMilestone} (${loyaltyProgress.nextRewardTitle}) के लिए ${loyaltyProgress.visitsRemaining} सत्यापित विज़िट शेष`,
                        })}
                      </span>

                      {(crmClientProfile?.customDiscountMAD ?? 0) > 0 && (
                        <span className="font-mono font-bold text-amber-700 dark:text-amber-300 tabular-nums">
                          {pickLang(lang, {
                            ar: `خصم نشط: \u200E-${crmClientProfile?.customDiscountMAD} MAD\u200E`,
                            fr: `Remise active : -${crmClientProfile?.customDiscountMAD} MAD`,
                            amz: `ⴰⵙⵙⵏⵇⵙ ⵉⵕⵥⵎⵏ : -${crmClientProfile?.customDiscountMAD} MAD`,
                            en: `Active discount: -${crmClientProfile?.customDiscountMAD} MAD`,
                            es: `Descuento activo: -${crmClientProfile?.customDiscountMAD} MAD`,
                            zh: `有效折扣：-${crmClientProfile?.customDiscountMAD} MAD`,
                            pt: `Desconto ativo: -${crmClientProfile?.customDiscountMAD} MAD`,
                            de: `Aktiver Rabatt: -${crmClientProfile?.customDiscountMAD} MAD`,
                            hi: `सक्रिय छूट: -${crmClientProfile?.customDiscountMAD} MAD`,
                          })}
                        </span>
                      )}
                    </div>

                    <p className="text-[10px] text-stone-500 dark:text-zinc-500">
                      {pickLang(lang, {
                        ar: 'ملاحظة: تُحتسب نقاط الولاء تلقائياً فقط عند تأكيد حضورك في الصالون.',
                        fr: 'Note : Les points sont validés uniquement après confirmation de votre présence au salon.',
                        amz: 'ⵜⴰⵎⵍⴰⵢⵜ: ⵜⵉⵏⵇⵇⵉⴹⵉⵏ ⵜⵜⵓⵙⵙⵏⵜⵎⵏ ⵖⴰⵙ ⴷⴼⴼⵉⵔ ⵓⵜⵜⴱⵜ ⵏ ⵓⵍⵍⵓⵖ ⵏⵏⴽ ⴳ ⵓⵙⴰⵍⵓⵏ.',
                        en: 'Note: Points are credited strictly after admin attendance confirmation at the salon.',
                        es: 'Nota: Los puntos se acreditan solo tras confirmar tu asistencia en el salón.',
                        zh: '提示：仅在到店由门店确认签到后，积分才会自动计入。',
                        pt: 'Nota: Os pontos são creditados somente após a confirmação de presença no salão.',
                        de: 'Hinweis: Treuepunkte werden erst nach bestätigter Anwesenheit im Salon gutgeschrieben.',
                        hi: 'नोट: सैलून में उपस्थिति की पुष्टि होने के बाद ही लॉयल्टी पॉइंट्स जोड़े जाते हैं।',
                      })}
                    </p>
                  </div>

                  {crmClientProfile?.rewardNote && (
                    <div className="text-[11px] text-emerald-700 dark:text-emerald-300 font-semibold">
                      {crmClientProfile.rewardNote}
                    </div>
                  )}

                  {/* Loyalty Points Balance & Discount Redemption Section */}
                  <div className="pt-3 border-t border-stone-200 dark:border-zinc-800/80 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <div className="w-7 h-7 rounded-lg bg-amber-500/15 border border-amber-500/35 flex items-center justify-center text-amber-600 dark:text-amber-400">
                          <Coins className="w-4 h-4" />
                        </div>
                        <div>
                          <div className="text-xs font-black text-slate-900 dark:text-white flex items-center gap-1.5">
                            <span>
                              {pickLang(lang, {
                                ar: 'نقاط الولاء • خصم الخدمات القادمة',
                                fr: 'Points de Fidélité • Échanger contre Remises',
                                amz: 'ⵜⵉⵏⵇⵇⵉⴹⵉⵏ ⵏ ⵜⵏⴼⵍⵓⵙⵜ • ⴰⵙⵙⵏⵇⵙ ⵏ ⵜⵡⵓⵔⵉⵡⵉⵏ',
                                en: 'Loyalty Points • Redeem for Discounts',
                                es: 'Puntos de Fidelidad • Canjear Descuentos',
                                zh: '会员积分 • 兑换下次服务折扣',
                                pt: 'Pontos de Fidelidade • Trocar por Descontos',
                                de: 'Treuepunkte • Gegen Rabatte einlösen',
                                hi: 'लॉयल्टी पॉइंट्स • छूट के लिए रिडीम करें',
                              })}
                            </span>
                          </div>
                          <div className="text-[10px] text-stone-500 dark:text-zinc-400">
                            {pickLang(lang, {
                              ar: `1 نقطة / ${loyaltyConfig.madPerPoint} MAD · القيمة: ${formatMADValue(computePointsCashValueMAD(pointsSummary.pointsBalance, loyaltyConfig))} MAD · المكتسب: ${pointsSummary.pointsEarnedTotal} | المستبدل: ${pointsSummary.pointsRedeemedTotal}`,
                              fr: `1 pt / ${loyaltyConfig.madPerPoint} MAD · Valeur : ${formatMADValue(computePointsCashValueMAD(pointsSummary.pointsBalance, loyaltyConfig))} MAD · Gagnés : ${pointsSummary.pointsEarnedTotal} | Utilisés : ${pointsSummary.pointsRedeemedTotal}`,
                              amz: `1 pt / ${loyaltyConfig.madPerPoint} MAD · ${formatMADValue(computePointsCashValueMAD(pointsSummary.pointsBalance, loyaltyConfig))} MAD · ⵉⵜⵜⵓⵙⵎⵓⵏⵏ: ${pointsSummary.pointsEarnedTotal} | ⵉⵜⵜⵓⵙⵏⴼⵍⵏ: ${pointsSummary.pointsRedeemedTotal}`,
                              en: `1 pt / ${loyaltyConfig.madPerPoint} MAD · Value: ${formatMADValue(computePointsCashValueMAD(pointsSummary.pointsBalance, loyaltyConfig))} MAD · Earned: ${pointsSummary.pointsEarnedTotal} | Redeemed: ${pointsSummary.pointsRedeemedTotal}`,
                              es: `1 pt / ${loyaltyConfig.madPerPoint} MAD · Valor: ${formatMADValue(computePointsCashValueMAD(pointsSummary.pointsBalance, loyaltyConfig))} MAD · Ganados: ${pointsSummary.pointsEarnedTotal} | Canjeados: ${pointsSummary.pointsRedeemedTotal}`,
                              zh: `每 ${loyaltyConfig.madPerPoint} MAD 获 1 分 · 价值：${formatMADValue(computePointsCashValueMAD(pointsSummary.pointsBalance, loyaltyConfig))} MAD · 获得：${pointsSummary.pointsEarnedTotal} | 兑换：${pointsSummary.pointsRedeemedTotal}`,
                              pt: `1 pt / ${loyaltyConfig.madPerPoint} MAD · Valor: ${formatMADValue(computePointsCashValueMAD(pointsSummary.pointsBalance, loyaltyConfig))} MAD · Ganhos: ${pointsSummary.pointsEarnedTotal} | Resgatados: ${pointsSummary.pointsRedeemedTotal}`,
                              de: `1 Pkt. / ${loyaltyConfig.madPerPoint} MAD · Wert: ${formatMADValue(computePointsCashValueMAD(pointsSummary.pointsBalance, loyaltyConfig))} MAD · Gesammelt: ${pointsSummary.pointsEarnedTotal} | Eingelöst: ${pointsSummary.pointsRedeemedTotal}`,
                              hi: `${loyaltyConfig.madPerPoint} MAD पर 1 अंक · मूल्य: ${formatMADValue(computePointsCashValueMAD(pointsSummary.pointsBalance, loyaltyConfig))} MAD · अर्जित: ${pointsSummary.pointsEarnedTotal} | रिडीम: ${pointsSummary.pointsRedeemedTotal}`,
                            })}
                          </div>
                        </div>
                      </div>

                      <div className="text-end flex-shrink-0">
                        <BidiToken className="font-mono font-black text-base text-amber-700 dark:text-amber-400">
                          {`${pointsSummary.pointsBalance} pts`}
                        </BidiToken>
                      </div>
                    </div>

                    {/* Progress bar toward next redeemable points tier */}
                    {pointsSummary.nextTier && (
                      <div className="space-y-1">
                        <div className="flex items-center justify-between gap-2 text-[10px] text-stone-500 dark:text-zinc-400 tabular-nums">
                          <span>
                            {(() => {
                              const rewardDesc =
                                pointsSummary.nextTier.discountMAD > 0
                                  ? `\u200E-${pointsSummary.nextTier.discountMAD} MAD\u200E`
                                  : pickLang(lang, pointsSummary.nextTier.label);
                              return pickLang(lang, {
                                ar: `الهدف القادم: ${pointsSummary.nextTier.pointsCost} نقطة ← ${rewardDesc}`,
                                fr: `Prochain palier : ${pointsSummary.nextTier.pointsCost} pts → ${rewardDesc}`,
                                amz: `ⴰⵙⵡⵉⵔ ⵉⴷⴷⴰⵏ: ${pointsSummary.nextTier.pointsCost} pts → ${rewardDesc}`,
                                en: `Next reward tier: ${pointsSummary.nextTier.pointsCost} pts → ${rewardDesc}`,
                                es: `Próximo nivel: ${pointsSummary.nextTier.pointsCost} pts → ${rewardDesc}`,
                                zh: `下一奖励档位：${pointsSummary.nextTier.pointsCost} 积分 → ${rewardDesc}`,
                                pt: `Próximo nível: ${pointsSummary.nextTier.pointsCost} pts → ${rewardDesc}`,
                                de: `Nächste Prämienstufe: ${pointsSummary.nextTier.pointsCost} Pkt. → ${rewardDesc}`,
                                hi: `अगला स्तर: ${pointsSummary.nextTier.pointsCost} pts → ${rewardDesc}`,
                              });
                            })()}
                          </span>
                          <bdi dir="ltr" className="font-mono text-amber-700 dark:text-amber-300 font-bold flex-shrink-0">
                            {pointsSummary.pointsBalance} / {pointsSummary.nextTier.pointsCost}
                          </bdi>
                        </div>
                        <div className="h-1.5 w-full rounded-full bg-stone-200 dark:bg-zinc-800 overflow-hidden">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-amber-500 to-emerald-500 transition-all duration-300"
                            style={{ width: `${pointsSummary.progressToNextTierPct}%` }}
                          />
                        </div>
                      </div>
                    )}

                    {/* Active Discount Credit Ready for Next Booking */}
                    {pointsSummary.activeDiscountMAD > 0 && (
                      <div className="px-3 py-2 rounded-xl bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/40 text-emerald-800 dark:text-emerald-300 text-[11px] font-bold flex items-center justify-between gap-2">
                        <span>
                          {pickLang(lang, {
                            ar: '🎟️ لديك رصيد خصم نشط سيُخصم تلقائياً عند الحجز القادم:',
                            fr: '🎟️ Bon de réduction actif pour votre prochain rendez-vous :',
                            amz: '🎟️ ⵜⵍⵍⴰ ⵖⵓⵔⴽ ⵜⵏⴼⵓⵍⵜ ⵏ ⵓⵙⵙⵏⵇⵙ ⵉ ⵓⵙⵉⵀⵍ ⵉⴷⴷⴰⵏ:',
                            en: '🎟️ Active discount voucher ready for your next booking:',
                            es: '🎟️ Cupón de descuento activo para tu próxima cita:',
                            zh: '🎟️ 您有可用折扣券，将在下次预约时自动抵扣：',
                            pt: '🎟️ Vale-desconto ativo pronto para sua próxima reserva:',
                            de: '🎟️ Aktiver Rabattgutschein für Ihre nächste Buchung:',
                            hi: '🎟️ आपकी अगली बुकिंग के लिए सक्रिय छूट वाउचर तैयार है:',
                          })}
                        </span>
                        <span dir="ltr" className="font-mono font-black text-sm tabular-nums">
                          -{pointsSummary.activeDiscountMAD} MAD
                        </span>
                      </div>
                    )}

                    {redeemFeedback && (
                      <div
                        className={`p-2.5 rounded-xl border text-[11px] font-semibold ${
                          redeemFeedback.type === 'success'
                            ? 'bg-emerald-50 dark:bg-emerald-500/15 border-emerald-200 dark:border-emerald-500/40 text-emerald-800 dark:text-emerald-300'
                            : 'bg-red-50 dark:bg-red-500/15 border-red-200 dark:border-red-500/40 text-red-700 dark:text-red-300'
                        }`}
                      >
                        {redeemFeedback.message}
                      </div>
                    )}

                    {/* Redeemable Point Tiers */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {tierPool.map((tier) => {
                        const canRedeem = pointsSummary.pointsBalance >= tier.pointsCost;
                        const isBusy = redeemingTierId === tier.id;
                        const tierLabelText = pickLang(lang, tier.label);
                        return (
                          <button
                            key={tier.id}
                            type="button"
                            disabled={!canRedeem || Boolean(redeemingTierId)}
                            onClick={() => handleRedeemPointsTier(tier)}
                            className={`p-2.5 rounded-xl border text-start transition-all flex flex-col justify-between gap-1 ${
                              canRedeem
                                ? 'bg-amber-100/80 hover:bg-amber-200/80 dark:bg-amber-500/15 dark:hover:bg-amber-500/25 border-amber-400/60 text-slate-900 dark:text-white cursor-pointer shadow-xs'
                                : 'bg-white dark:bg-black/40 border-stone-200 dark:border-zinc-800 text-stone-500 dark:text-zinc-500 opacity-75 cursor-not-allowed'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-1">
                              <BidiToken className="font-mono font-black text-amber-800 dark:text-amber-300 text-[11px]">
                                {`${tier.pointsCost} pts`}
                              </BidiToken>
                              <span dir={tier.discountMAD > 0 ? 'ltr' : undefined} className="font-mono font-black text-emerald-700 dark:text-emerald-400 text-[11px] tabular-nums truncate">
                                {tier.discountMAD > 0
                                  ? `-${tier.discountMAD} MAD`
                                  : pickLang(lang, {
                                      ar: '🎁 مجاناً',
                                      fr: '🎁 Offert',
                                      amz: '🎁 ⴱⴰⵟⵍ',
                                      en: '🎁 Free',
                                      es: '🎁 Gratis',
                                      zh: '🎁 免费',
                                      pt: '🎁 Grátis',
                                      de: '🎁 Gratis',
                                      hi: '🎁 मुफ़्त',
                                    })}
                              </span>
                            </div>
                            <div className="text-[11px] font-bold truncate">{tierLabelText}</div>
                            <div className="text-[10px] font-semibold text-stone-600 dark:text-zinc-300">
                              {isBusy
                                ? '...'
                                : canRedeem
                                ? pickLang(lang, {
                                    ar: 'استبدال النقاط ← خصم فوري',
                                    fr: 'Échanger maintenant',
                                    amz: 'ⵙⵏⴼⵍ ⵖⵉⵍⴰ',
                                    en: 'Redeem Now',
                                    es: 'Canjear ahora',
                                    zh: '立即兑换',
                                    pt: 'Resgatar agora',
                                    de: 'Jetzt einlösen',
                                    hi: 'अभी रिडीम करें',
                                  })
                                : pickLang(lang, {
                                    ar: `ينقصك ${tier.pointsCost - pointsSummary.pointsBalance} نقطة`,
                                    fr: `${tier.pointsCost - pointsSummary.pointsBalance} pts restants`,
                                    amz: `ⵉⵅⵚⵚⴰ ⴽ ${tier.pointsCost - pointsSummary.pointsBalance} pts`,
                                    en: `${tier.pointsCost - pointsSummary.pointsBalance} pts left`,
                                    es: `Faltan ${tier.pointsCost - pointsSummary.pointsBalance} pts`,
                                    zh: `还差 ${tier.pointsCost - pointsSummary.pointsBalance} 积分`,
                                    pt: `Faltam ${tier.pointsCost - pointsSummary.pointsBalance} pts`,
                                    de: `Noch ${tier.pointsCost - pointsSummary.pointsBalance} Pkt.`,
                                    hi: `${tier.pointsCost - pointsSummary.pointsBalance} pts शेष`,
                                  })}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                    </div>
                  )}

                  {/* Dedicated Loyalty History Log (Every Confirmed Attended Visit) */}
                  <div className="pt-2 border-t border-stone-200 dark:border-zinc-800/80 space-y-2">
                    <button
                      type="button"
                      onClick={() => setShowLoyaltyHistoryLog((prev) => !prev)}
                      className="w-full flex items-center justify-between gap-2 text-start cursor-pointer"
                    >
                      <span className="text-[11px] font-black text-slate-900 dark:text-white flex items-center gap-1.5 min-w-0">
                        <History className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 flex-shrink-0" />
                        <span>
                          {pickLang(lang, {
                            ar: `سجل نقاط الولاء والزيارات المؤكدة (${loyaltyHistoryEntries.length})`,
                            fr: `Historique de Fidélité (${loyaltyHistoryEntries.length} validées)`,
                            amz: `ⴰⵎⵣⵔⵓⵢ ⵏ ⵜⵏⴼⵍⵓⵙⵜ (${loyaltyHistoryEntries.length})`,
                            en: `Loyalty History (${loyaltyHistoryEntries.length} verified)`,
                            es: `Historial de Fidelidad (${loyaltyHistoryEntries.length} confirmadas)`,
                            zh: `积分与已确认到店记录 (${loyaltyHistoryEntries.length})`,
                            pt: `Histórico de Fidelidade (${loyaltyHistoryEntries.length} confirmadas)`,
                            de: `Treuehistorie (${loyaltyHistoryEntries.length} bestätigt)`,
                            hi: `लॉयल्टी इतिहास (${loyaltyHistoryEntries.length} सत्यापित)`,
                          })}
                        </span>
                      </span>
                      {showLoyaltyHistoryLog ? (
                        <ChevronUp className="w-3.5 h-3.5 text-stone-400 dark:text-zinc-400 flex-shrink-0" />
                      ) : (
                        <ChevronDown className="w-3.5 h-3.5 text-stone-400 dark:text-zinc-400 flex-shrink-0" />
                      )}
                    </button>

                    {showLoyaltyHistoryLog && (
                      loyaltyHistoryEntries.length === 0 ? (
                        <div className="p-2.5 rounded-xl bg-white dark:bg-black/40 border border-stone-200 dark:border-zinc-800 text-[11px] text-stone-500 dark:text-zinc-400">
                          {pickLang(lang, {
                            ar: 'لا توجد زيارات مكتملة مسجلة بعد. سيظهر كل موعد مؤكد بالحضور هنا مع توقيت التوثيق.',
                            fr: 'Aucune visite confirmée enregistrée pour le moment. Votre historique horodaté apparaîtra après votre passage.',
                            amz: 'ⵓⵔ ⵜⴰ ⵍⵍⵉⵏⵜ ⵜⵔⵣⵉⵡⵉⵏ ⵉⵜⵜⵓⵙⵙⵏⵜⵎⵏ ⵖⵉⵍⴰ.',
                            en: 'No completed visits logged yet. Once your barber confirms attendance, your timestamped history appears here.',
                            es: 'Aún no hay visitas completadas registradas.',
                            zh: '暂无已完成到店记录。理发师确认签到后，带时间戳的记录将显示在此处。',
                            pt: 'Nenhuma visita concluída registrada ainda. Assim que o barbeiro confirmar sua presença, seu histórico aparecerá aqui.',
                            de: 'Noch keine abgeschlossenen Besuche erfasst. Nach Bestätigung durch den Barbier erscheint hier Ihre Historie.',
                            hi: 'अभी कोई पूर्ण विज़िट दर्ज नहीं है। उपस्थिति की पुष्टि होने पर समयबद्ध इतिहास यहाँ दिखेगा।',
                          })}
                        </div>
                      ) : (
                        <div className="space-y-1.5 max-h-44 overflow-y-auto pr-1">
                          {loyaltyHistoryEntries.map(({ visitNumber, booking: visit }) => {
                            const isMilestoneVisit = visitNumber % 5 === 0;
                            const confirmedDateText = visit.attendanceConfirmedAt
                              ? formatDateTimeDMY(visit.attendanceConfirmedAt, timeFormatMode)
                              : `${formatDateDMY(visit.date)} - ${formatTimeHM(visit.timeSlot, timeFormatMode)}`;
                            const serviceLabels =
                              (visit.cartItemsSummary || []).map((i) => i.name).join(' + ') ||
                              pickLang(lang, {
                                ar: 'خدمات الصالون',
                                fr: 'Prestation Salon',
                                amz: 'ⵜⵉⵡⵓⵔⵉⵡⵉⵏ ⵏ ⵓⵙⴰⵍⵓⵏ',
                                en: 'Salon Service',
                                es: 'Servicio del Salón',
                                zh: '沙龙服务',
                                pt: 'Serviço do Salão',
                                de: 'Salon-Service',
                                hi: 'सैलून सेवा',
                              });

                            return (
                              <div
                                key={`loyalty-log-${visit.id}`}
                                className={`p-2.5 rounded-xl border text-[11px] flex flex-wrap items-center justify-between gap-2 ${
                                  isMilestoneVisit
                                    ? 'bg-emerald-50 dark:bg-emerald-950/35 border-emerald-200 dark:border-emerald-500/45'
                                    : 'bg-white dark:bg-black/45 border-stone-200 dark:border-zinc-800/80'
                                }`}
                              >
                                <div className="flex items-start gap-2 min-w-0 flex-1">
                                  <span
                                    className={`px-2 py-0.5 rounded-lg font-mono font-black text-[10px] tabular-nums flex-shrink-0 ${
                                      isMilestoneVisit
                                        ? 'bg-emerald-100 dark:bg-emerald-500/20 text-emerald-800 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-400/50'
                                        : 'bg-amber-50 dark:bg-amber-500/15 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-500/30'
                                    }`}
                                  >
                                    #{visitNumber}{isMilestoneVisit ? ' 🏆' : ''}
                                  </span>
                                    <div className="min-w-0">
                                      <div className="font-bold text-slate-900 dark:text-white truncate">
                                        {serviceLabels}
                                      </div>
                                      <div className="text-[10px] text-stone-500 dark:text-zinc-400 flex flex-wrap items-center gap-2 tabular-nums">
                                        <bdi dir="ltr" className="font-mono">{visit.ticketNumber}</bdi>
                                        <span aria-hidden="true">•</span>
                                        <span>{visit.barberName}</span>
                                        <span aria-hidden="true">•</span>
                                        <bdi dir="ltr" className="font-mono">{confirmedDateText}</bdi>
                                      </div>
                                    </div>
                                  </div>

                                <div className="flex items-center gap-1.5 flex-shrink-0">
                                  <BidiToken className="font-mono font-bold text-emerald-700 dark:text-emerald-400 text-[11px]">
                                    {`+${computeBookingLoyaltyPoints(visit, loyaltyConfig).points} pts`}
                                  </BidiToken>
                                  <span aria-hidden="true" className="text-stone-400">·</span>
                                  <BidiToken className="font-mono font-bold text-slate-700 dark:text-zinc-300 text-[11px]">
                                    {visit.finalTotalMAD && visit.finalTotalMAD > 0 ? `${visit.finalTotalMAD} MAD` : '—'}
                                  </BidiToken>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )
                    )}
                  </div>
                </div>
                </>
              )}

              {foundBookings.map((booking) => (
              <div
                key={booking.id}
                className="p-5 rounded-2xl bg-stone-50 dark:bg-zinc-900/90 border border-stone-200 dark:border-zinc-800 space-y-4 hover:border-stone-300 dark:hover:border-zinc-700 transition-all shadow-sm"
              >
                {/* Official Salon Boumlik Ticket Brand Strip */}
                <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-stone-200/80 dark:border-zinc-800/80">
                  <BrandMark variant="compact" className="flex-shrink-0" />
                  <span className="text-[10px] font-bold uppercase tracking-wider text-amber-800 dark:text-amber-300">
                    {pickLang(lang, {
                      ar: 'صالون بومليك • تارودانت',
                      fr: 'Salon Boumlik • Taroudant',
                      amz: 'ⵙⴰⵍⵓⵏ ⴱⵓⵎⵍⵉⴽ • ⵜⴰⵔⵓⴷⴰⵏⵜ',
                      en: 'Salon Boumlik • Taroudant',
                      es: 'Salon Boumlik • Taroudant',
                      zh: 'Salon Boumlik • 塔鲁丹特',
                      pt: 'Salon Boumlik • Taroudant',
                      de: 'Salon Boumlik • Taroudant',
                      hi: 'सैलून बूमलिक • तारूदांत',
                    })}
                  </span>
                </div>

                {/* Top card bar: Ticket & Status */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-200 dark:border-zinc-800/80 pb-3">
                  <div className="flex items-center gap-2">
                    <span 
                      className="w-3 h-3 rounded-full flex-shrink-0"
                      style={{ backgroundColor: booking.barberColor || '#D97706' }}
                    />
                    <span className="font-mono text-base font-black text-slate-900 dark:text-white tracking-wider">
                      {booking.ticketNumber}
                    </span>
                    <button
                      onClick={() => handleCopy(booking.ticketNumber)}
                      className="p-1.5 rounded-lg bg-white dark:bg-zinc-800 hover:bg-stone-100 dark:hover:bg-zinc-700 border border-stone-200 dark:border-transparent text-stone-600 dark:text-zinc-300 transition-colors text-xs flex items-center gap-1 cursor-pointer"
                      title="Copier le ticket"
                    >
                      {copiedTicket === booking.ticketNumber ? (
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>

                  {getStatusBadge(booking.status)}
                </div>

                {/* Reschedule alert banner with explicit Client Acceptance / Rejection */}
                {booking.status === 'rescheduled' && booking.rescheduledTo && (
                  <div className="p-4 bg-blue-50 dark:bg-blue-950/50 border border-blue-200 dark:border-blue-500/50 rounded-xl text-xs space-y-3">
                    <div className="flex items-start gap-2">
                      <Clock3 className="w-4 h-4 text-blue-600 dark:text-blue-400 mt-0.5 flex-shrink-0" />
                      <div>
                        <span className="font-bold text-blue-800 dark:text-blue-300 block text-xs">
                          {pickLang(lang, {
                            ar: '🔔 اقترح الحلاق توقيتاً جديداً لموعدك:',
                            fr: '🔔 Le barbier propose un nouvel horaire :',
                            amz: '🔔 ⵉⵙⵓⵎⵔ ⵓⵎⵥⵥⴰⵡ ⴰⴽⵓⴷ ⴰⵎⴰⵢⵏⵓ:',
                            en: '🔔 The barber suggested a new time:',
                            es: '🔔 El barbero ha propuesto un nuevo horario:',
                            zh: '🔔 理发师为您建议了新的预约时间：',
                            pt: '🔔 O barbeiro sugeriu um novo horário:',
                            de: '🔔 Der Barbier hat eine neue Uhrzeit vorgeschlagen:',
                            hi: '🔔 नाई ने आपके लिए नया समय सुझाया है:',
                          })}
                        </span>
                        <p className="font-mono text-sm font-black text-amber-700 dark:text-amber-300 mt-1">
                          📅 {formatDateDMY(booking.rescheduledTo.date)} • ⏰ {formatTimeHM(booking.rescheduledTo.time, timeFormatMode)}
                        </p>
                        <p className="text-[11px] text-stone-700 dark:text-zinc-300 mt-1">
                          {pickLang(lang, {
                            ar: 'يرجى قبول التوقيت الجديد لتأكيد الموعد وقفل المقعد، أو الرفض لتحرير الكرسي.',
                            fr: 'Veuillez accepter le nouvel horaire pour confirmer le créneau ou refuser pour libérer la place.',
                            amz: 'ⵇⴱⵍ ⴰⴽⵓⴷ ⴰⵎⴰⵢⵏⵓ ⵉ ⵓⵙⵏⵜⵎ ⵏ ⵓⵙⵉⵀⵍ ⵏⵖ ⴰⴳⵉ ⴰⴼⴰⴷ ⴰⴷ ⵢⵉⵍⵉ ⵓⵙⴳⵏ.',
                            en: 'Please accept the new time to confirm your seat, or decline to release the slot.',
                            es: 'Por favor acepte el nuevo horario para confirmar la cita o rechace para liberar el turno.',
                            zh: '请接受新时间以锁定座位，或拒绝以释放该时段。',
                            pt: 'Aceite o novo horário para confirmar sua vaga ou recuse para liberar o horário.',
                            de: 'Bitte akzeptieren Sie die neue Zeit, um Ihren Platz zu bestätigen, oder lehnen Sie ab.',
                            hi: 'अपनी सीट पक्की करने के लिए नया समय स्वीकार करें, या स्लॉट खाली करने के लिए अस्वीकार करें।',
                          })}
                        </p>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2 pt-1">
                      <button
                        onClick={() => handleClientRescheduleDecision(booking.id, true)}
                        className="w-full py-2 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex items-center justify-center gap-1.5 shadow-sm transition-all cursor-pointer"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>
                          {pickLang(lang, {
                            ar: 'قبول الوقت الجديد',
                            fr: "Accepter l'horaire",
                            amz: 'ⵇⴱⵍ ⴰⴽⵓⴷ ⴰⵎⴰⵢⵏⵓ',
                            en: 'Accept New Time',
                            es: 'Aceptar nuevo horario',
                            zh: '接受新时间',
                            pt: 'Aceitar Novo Horário',
                            de: 'Neue Zeit annehmen',
                            hi: 'नया समय स्वीकार करें',
                          })}
                        </span>
                      </button>

                      <button
                        onClick={() => handleClientRescheduleDecision(booking.id, false)}
                        className="w-full py-2 px-3 rounded-lg bg-red-600 hover:bg-red-500 text-white font-bold text-xs flex items-center justify-center gap-1.5 shadow-sm transition-all cursor-pointer"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        <span>
                          {pickLang(lang, {
                            ar: 'رفض وإلغاء الموعد',
                            fr: 'Refuser & Annuler',
                            amz: 'ⴰⴳⵉ ⴷ ⵓⵙⵔⵓⵙ',
                            en: 'Decline & Cancel',
                            es: 'Rechazar y cancelar',
                            zh: '拒绝并取消',
                            pt: 'Recusar e Cancelar',
                            de: 'Ablehnen & Stornieren',
                            hi: 'अस्वीकार करें और रद्द करें',
                          })}
                        </span>
                      </button>
                    </div>
                  </div>
                )}

                {/* Staff Note from Dashboard (Visible to Client) */}
                {booking.adminNotes && (
                  <div className="p-3 bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30 rounded-xl text-xs text-amber-900 dark:text-amber-200 space-y-1">
                    <div className="font-bold flex items-center gap-1.5 text-amber-800 dark:text-amber-300 text-[11px]">
                      <MessageCircle className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                      <span>
                        {pickLang(lang, {
                          ar: 'ملاحظة خاصة من الحلاق:',
                          fr: 'Message de confirmation du Barbier :',
                          amz: 'ⵜⴰⴱⵔⴰⵜ ⵙⴳ ⵓⵎⵥⵥⴰⵡ:',
                          en: 'Message from Barber:',
                          es: 'Mensaje del barbero:',
                          zh: '理发师留言：',
                          pt: 'Mensagem do Barbeiro:',
                          de: 'Nachricht vom Barbier:',
                          hi: 'नाई का संदेश:',
                        })}
                      </span>
                    </div>
                    <p className="text-xs text-stone-700 dark:text-zinc-200 font-medium leading-relaxed italic">
                      "{booking.adminNotes}"
                    </p>
                  </div>
                )}

                {/* Details Grid + Cart Summary */}
                {isElVisible('booking_details') && (
                  <>
                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div className="p-2.5 rounded-xl bg-white dark:bg-black/40 border border-stone-200 dark:border-zinc-800/80">
                    <span className="text-[10px] text-stone-500 dark:text-zinc-400 uppercase font-semibold block">
                      {pickLang(lang, {
                        ar: 'الزبون',
                        fr: 'Client',
                        amz: 'ⴰⵎⵙⴰⵖ',
                        en: 'Client',
                        es: 'Cliente',
                        zh: '客户',
                        pt: 'Cliente',
                        de: 'Kunde',
                        hi: 'ग्राहक',
                      })}
                    </span>
                    <span className="font-bold text-slate-900 dark:text-white truncate block">{booking.clientName}</span>
                    <span dir="ltr" className="text-[11px] font-mono text-stone-500 dark:text-zinc-400 block">{booking.clientPhone}</span>
                  </div>

                  {isElVisible('barber_chair') && (
                  <div className="p-2.5 rounded-xl bg-white dark:bg-black/40 border border-stone-200 dark:border-zinc-800/80">
                    <span className="text-[10px] text-stone-500 dark:text-zinc-400 uppercase font-semibold block">
                      {getElLabel(
                        'barber_chair',
                        pickLang(lang, {
                          ar: 'الحلاق المختار',
                          fr: 'Barbier Assigné',
                          amz: 'ⴰⵎⵥⵥⴰⵡ',
                          en: 'Assigned Barber',
                          es: 'Barbero Asignado',
                          zh: '指定理发师',
                          pt: 'Barbeiro Escolhido',
                          de: 'Zugewiesener Barbier',
                          hi: 'चयनित नाई',
                        })
                      )}
                    </span>
                    <span className="font-bold text-red-600 dark:text-red-400 truncate block">{booking.barberName}</span>
                    <span className="text-[11px] text-stone-500 dark:text-zinc-400 block">
                      {getElDesc(
                        'barber_chair',
                        pickLang(lang, {
                          ar: 'كرسي خاص',
                          fr: 'Fauteuil réservé',
                          amz: 'ⴰⵙⵖⵉⵎ ⵉⵜⵜⵓⵃⵣⴰⵏ',
                          en: 'Reserved Chair',
                          es: 'Sillón reservado',
                          zh: '专属理发椅',
                          pt: 'Cadeira Reservada',
                          de: 'Reservierter Stuhl',
                          hi: 'आरक्षित कुर्सी',
                        })
                      )}
                    </span>
                  </div>
                  )}

                  <div className="p-2.5 rounded-xl bg-white dark:bg-black/40 border border-stone-200 dark:border-zinc-800/80">
                    <span className="text-[10px] text-stone-500 dark:text-zinc-400 uppercase font-semibold block">
                      {pickLang(lang, {
                        ar: 'التاريخ المجدول',
                        fr: 'Date de passage',
                        amz: 'ⴰⵙⴰⴽⵓⴷ',
                        en: 'Scheduled Date',
                        es: 'Fecha programada',
                        zh: '预约日期',
                        pt: 'Data Agendada',
                        de: 'Termindatum',
                        hi: 'निर्धारित तिथि',
                      })}
                    </span>
                    <span className="font-mono font-bold text-slate-900 dark:text-white block">{formatDateDMY(booking.date)}</span>
                  </div>

                  <div className="p-2.5 rounded-xl bg-white dark:bg-black/40 border border-stone-200 dark:border-zinc-800/80">
                    <span className="text-[10px] text-stone-500 dark:text-zinc-400 uppercase font-semibold block">
                      {pickLang(lang, {
                        ar: 'التوقيت المختار',
                        fr: 'Heure de Passage',
                        amz: 'ⵜⵉⵣⵉ',
                        en: 'Time Slot',
                        es: 'Hora seleccionada',
                        zh: '预约时段',
                        pt: 'Horário',
                        de: 'Uhrzeit',
                        hi: 'समय स्लॉट',
                      })}
                    </span>
                    <span className="font-bold text-blue-600 dark:text-blue-400 block">
                      {booking.timeSlot === 'FLEXIBLE'
                        ? pickLang(lang, {
                            ar: 'مرن (بانتظار تحديد الحلاق)',
                            fr: 'Flexible (Choix barbier)',
                            amz: 'ⴰⴽⵓⴷ ⴰⵍⵡⵡⴰⵖ',
                            en: 'Flexible (Barber assigned)',
                            es: 'Flexible (Elige barbero)',
                            zh: '灵活时段（由理发师安排）',
                            pt: 'Flexível (Escolha do barbeiro)',
                            de: 'Flexibel (Barbier-Auswahl)',
                            hi: 'लचीला (नाई द्वारा तय)',
                          })
                        : <bdi dir="ltr" className="font-mono tabular-nums">{formatTimeHM(booking.timeSlot, timeFormatMode)}</bdi>}
                    </span>
                  </div>
                </div>

                {(() => {
                  const serverTsStr = formatServerTimestampCasablanca(booking.firestoreServerCreatedAt);
                  if (!serverTsStr) return null;
                  return (
                    <div className="px-3 py-1.5 rounded-xl bg-white dark:bg-black/40 border border-stone-200 dark:border-zinc-800/80 flex items-center justify-between gap-2 text-[11px]">
                      <span className="text-stone-500 dark:text-zinc-400 font-semibold">
                        {pickLang(lang, {
                          ar: '🕒 وقت تسجيل الحجز:',
                          fr: '🕒 Enregistré le :',
                          amz: '🕒 ⴰⴽⵓⴷ ⵏ ⵓⵣⵎⵎⴻⵎ:',
                          en: '🕒 Booked at:',
                          es: '🕒 Registrado el:',
                          zh: '🕒 登记时间：',
                          pt: '🕒 Registrado em:',
                          de: '🕒 Gebucht am:',
                          hi: '🕒 बुकिंग समय:',
                        })}
                      </span>
                      <bdi dir="ltr" className="font-mono font-bold text-slate-800 dark:text-zinc-200 tabular-nums">
                        {serverTsStr}
                        {booking.serverTimestampPending ? ' ⏳' : ''}
                      </bdi>
                    </div>
                  );
                })()}

                {/* Cart summary (Total visible; itemized services & notes collapsed until tapped) */}
                <div className="p-3 bg-white dark:bg-black/50 rounded-xl border border-stone-200 dark:border-zinc-800/80 space-y-2 text-xs">
                  <div className="flex justify-between items-center font-bold">
                    <button
                      type="button"
                      aria-expanded={Boolean(expandedBookingDetailsMap[booking.id])}
                      onClick={() =>
                        setExpandedBookingDetailsMap((prev) => ({
                          ...prev,
                          [booking.id]: !prev[booking.id],
                        }))
                      }
                      className="flex items-center gap-1.5 text-stone-700 dark:text-zinc-300 cursor-pointer hover:text-amber-700 dark:hover:text-amber-400 transition-colors text-start"
                    >
                      <span>
                        {pickLang(lang, {
                          ar: `تفاصيل الخدمات (${(booking.cartItemsSummary || []).length})`,
                          fr: `Détails des soins (${(booking.cartItemsSummary || []).length})`,
                          amz: `ⵉⴼⵔⵓⵔⵉⵜⵏ (${(booking.cartItemsSummary || []).length})`,
                          en: `Services & Details (${(booking.cartItemsSummary || []).length})`,
                          es: `Servicios y detalles (${(booking.cartItemsSummary || []).length})`,
                          zh: `服务与详情 (${(booking.cartItemsSummary || []).length})`,
                          pt: `Serviços e Detalhes (${(booking.cartItemsSummary || []).length})`,
                          de: `Leistungen & Details (${(booking.cartItemsSummary || []).length})`,
                          hi: `सेवाएं और विवरण (${(booking.cartItemsSummary || []).length})`,
                        })}
                      </span>
                      <ChevronDown
                        className={`w-3.5 h-3.5 text-stone-400 flex-shrink-0 transition-transform duration-200 ${
                          expandedBookingDetailsMap[booking.id] ? 'rotate-180' : ''
                        }`}
                      />
                    </button>
                    <div className="text-end flex-shrink-0">
                      {(booking.totalSavingsMAD || 0) > 0 && (
                        <span className="text-[10px] text-emerald-700 dark:text-emerald-400 block font-normal">
                          {pickLang(lang, {
                            ar: `وفّرت: ${booking.totalSavingsMAD} MAD`,
                            fr: `Économie : ${booking.totalSavingsMAD} MAD`,
                            amz: `ⵜⵓⵙⵙⵓⴼⵖⵜ: ${booking.totalSavingsMAD} MAD`,
                            en: `Saved: ${booking.totalSavingsMAD} MAD`,
                            es: `Ahorro: ${booking.totalSavingsMAD} MAD`,
                            zh: `已节省：${booking.totalSavingsMAD} MAD`,
                            pt: `Economia: ${booking.totalSavingsMAD} MAD`,
                            de: `Ersparnis: ${booking.totalSavingsMAD} MAD`,
                            hi: `बचत: ${booking.totalSavingsMAD} MAD`,
                          })}
                        </span>
                      )}
                      <bdi dir="ltr" className="text-base text-red-600 dark:text-red-500 font-black font-mono tabular-nums">
                        {booking.finalTotalMAD ?? 0} MAD
                      </bdi>
                    </div>
                  </div>

                  {expandedBookingDetailsMap[booking.id] && (
                    <div className="pt-2 border-t border-stone-200 dark:border-zinc-800 space-y-2">
                      <div className="space-y-1">
                        {(booking.cartItemsSummary || []).map((item, idx) => (
                          <div key={idx} className="flex justify-between items-center text-stone-700 dark:text-zinc-300">
                            <span>• {item.name} {item.discountApplied ? <span className="text-[10px] text-emerald-600 dark:text-emerald-400">({item.discountApplied})</span> : null}</span>
                            <span className={`font-mono font-bold ${item.finalPrice === 0 ? 'text-emerald-700 dark:text-emerald-300' : 'text-slate-900 dark:text-white'}`}>
                              {item.finalPrice === 0 ? `🎁 ${getGiftLabel(lang)}` : `${item.finalPrice} MAD`}
                            </span>
                          </div>
                        ))}
                      </div>
                      {booking.clientNotes && (
                        <div className="pt-2 border-t border-stone-200 dark:border-zinc-800 text-[11px] text-amber-900 dark:text-amber-200/95 space-y-0.5">
                          <span className="text-[10px] text-amber-700 dark:text-amber-400 font-bold uppercase block">
                            {pickLang(lang, {
                              ar: 'ملاحظات الزبون وتفضيلات الحلاقة:',
                              fr: 'Notes Client & Préférences :',
                              amz: 'ⵜⵉⵎⵍⴰⵢⵉⵏ ⵏ ⵓⵎⵙⴰⵖ:',
                              en: 'Client Notes & Grooming Preferences:',
                              es: 'Notas y Preferencias del Cliente:',
                              zh: '客户备注与理发偏好：',
                              pt: 'Notas do Cliente e Preferências:',
                              de: 'Kundennotizen & Styling-Wünsche:',
                              hi: 'ग्राहक नोट्स और ग्रूमिंग प्राथमिकताएं:',
                            })}
                          </span>
                          <p className="text-stone-700 dark:text-zinc-200 leading-relaxed break-words">
                            {booking.clientNotes}
                          </p>
                        </div>
                      )}
                      {booking.cihReceiptName && (
                        <div className="pt-2 border-t border-stone-200 dark:border-zinc-800 flex items-center justify-between gap-2 text-[11px] text-emerald-700 dark:text-emerald-300">
                          <span className="flex items-center gap-1.5 font-semibold">
                            <Building2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                            <span>
                              {pickLang(lang, {
                                ar: 'إيصال تحويل CIH مرفق:',
                                fr: 'Reçu virement CIH joint :',
                                amz: 'ⵜⴰⵏⴼⵓⵍⵜ ⵏ CIH:',
                                en: 'CIH Transfer Receipt Attached:',
                                es: 'Recibo CIH adjunto:',
                                zh: '已附 CIH 转账凭证：',
                                pt: 'Comprovante CIH anexado:',
                                de: 'CIH-Überweisungsbeleg angehängt:',
                                hi: 'CIH ट्रांसफर रसीद संलग्न:',
                              })}
                            </span>
                          </span>
                          <span className="font-mono text-stone-700 dark:text-zinc-200 truncate max-w-[160px]">{booking.cihReceiptName}</span>
                        </div>
                      )}
                    </div>
                  )}
                </div>
                  </>
                )}

                {/* Unique Arrival Check-In QR Pass */}
                {isElVisible('checkin_qr') && (
                  <CheckInQrPassBox
                    booking={booking}
                    lang={lang}
                    customTitle={getElLabel('checkin_qr', '') || undefined}
                    customDescription={getElDesc('checkin_qr', '') || undefined}
                  />
                )}

                {/* Post-Booking CIH & Configured Payment Info + Receipt Upload (Expandable) */}
                {isElVisible('payment_status') && visiblePaymentMethods.length > 0 && (
                <div className="rounded-xl bg-white dark:bg-black/50 border border-stone-200 dark:border-zinc-800 overflow-hidden">
                  <button
                    type="button"
                    onClick={() =>
                      setExpandedCihId((prev) => (prev === booking.id ? null : booking.id))
                    }
                    className="w-full p-3 flex items-center justify-between gap-2 text-start hover:bg-stone-50 dark:hover:bg-zinc-900/70 transition-colors cursor-pointer"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <CihBankLogo className="w-7 h-7" />
                      <div className="min-w-0">
                        <span className="text-xs font-bold text-slate-900 dark:text-white block truncate">
                          {getElLabel(
                            'payment_status',
                            pickLang(lang, {
                              ar: 'معلومات الأداء البنكي ورفع إيصال CIH',
                              fr: 'Infos Bancaires CIH & Envoi du Reçu',
                              amz: 'ⵉⵏⵖⵎⵉⵙⵏ ⵏ CIH ⴷ ⵜⵏⴼⵓⵍⵜ',
                              en: 'CIH Bank Info & Receipt Upload',
                              es: 'Datos CIH y Envío de Recibo',
                              zh: 'CIH 银行账户信息与回执上传',
                              pt: 'Dados Bancários CIH e Envio de Comprovante',
                              de: 'CIH-Bankdaten & Beleg-Upload',
                              hi: 'CIH बैंक जानकारी और रसीद अपलोड',
                            })
                          )}
                        </span>
                        <span className="text-[10px] text-stone-500 dark:text-zinc-400 block truncate">
                          {booking.cihReceiptName
                            ? pickLang(lang, {
                                ar: 'تم إرفاق الإيصال — اضغط للتحديث',
                                fr: 'Reçu joint — Appuyez pour modifier',
                                amz: 'ⵜⴻⵜⵜⵓⵙⴽⵛⵎ ⵜⵏⴼⵓⵍⵜ — ⴰⴷⵔ ⵉ ⵓⵙⵏⴼⵍ',
                                en: 'Receipt attached — Tap to update',
                                es: 'Recibo adjunto — Toca para actualizar',
                                zh: '已附回执 — 点击更新',
                                pt: 'Comprovante anexado — Toque para atualizar',
                                de: 'Beleg angehängt — Zum Ändern tippen',
                                hi: 'रसीद संलग्न — अपडेट करने के लिए टैप करें',
                              })
                            : getElDesc(
                                'payment_status',
                                pickLang(lang, {
                                  ar: 'اضغط لعرض رقم الحساب أو رفع الإيصال بعد الحجز',
                                  fr: 'Voir le compte CIH ou envoyer votre reçu',
                                  amz: 'ⵥⵕ ⵓⵟⵟⵓⵏ ⵏ CIH ⵏⵖ ⴰⵣⵏ ⵜⴰⵏⴼⵓⵍⵜ',
                                  en: 'View CIH account or upload receipt',
                                  es: 'Ver cuenta CIH o subir recibo',
                                  zh: '查看 CIH 账号或预约后上传回执',
                                  pt: 'Ver conta CIH ou enviar comprovante',
                                  de: 'CIH-Konto ansehen oder Beleg hochladen',
                                  hi: 'CIH खाता देखें या रसीद अपलोड करें',
                                })
                              )}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 flex-shrink-0">
                      {booking.cihReceiptName && (
                        <span className="px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-500/20 border border-emerald-300 dark:border-emerald-500/40 text-emerald-800 dark:text-emerald-300 text-[10px] font-bold">
                          ✓
                        </span>
                      )}
                      {expandedCihId === booking.id ? (
                        <ChevronUp className="w-4 h-4 text-stone-400 dark:text-zinc-400" />
                      ) : (
                        <ChevronDown className="w-4 h-4 text-stone-400 dark:text-zinc-400" />
                      )}
                    </div>
                  </button>

                  {expandedCihId === booking.id && (
                    <div className="p-3.5 pt-2 border-t border-stone-200 dark:border-zinc-800/80 space-y-3 bg-stone-50 dark:bg-zinc-950/70 text-xs">
                      {cihMethodConfig && (
                        <>
                          <div className="flex items-center gap-2.5">
                            <CihBankLogo className="w-10 h-10" />
                            <div>
                              <div className="font-black text-slate-900 dark:text-white text-xs">
                                {resolveConfigText(cihMethodConfig.name, lang, 'CIH Bank — Salon Boumlik')}
                              </div>
                              <div className="text-[11px] text-emerald-700 dark:text-emerald-300/90 leading-relaxed">
                                {resolveConfigText(
                                  cihMethodConfig.instructions,
                                  lang,
                                  pickLang(lang, {
                                    ar: 'التحويل البنكي CIH (اختياري) - مستحسن لتأكيد الموعد مسبقاً دون الحاجة للتنقل للمحل',
                                    fr: 'Virement CIH (optionnel) — recommandé pour confirmer à l’avance sans vous déplacer au salon.',
                                    amz: 'ⴰⵙⵉⵡⴹ ⵏ CIH (ⴰⴼⵔⴰⵏ) - ⵉⵜⵜⵓⵙⵓⵜⵔ ⵉ ⵓⵙⵏⵜⵎ ⵏ ⵓⵙⵉⵀⵍ.',
                                    en: 'CIH transfer (optional) — recommended to confirm in advance without visiting the salon.',
                                    es: 'Transferencia CIH (opcional) — recomendada para confirmar por adelantado.',
                                    zh: 'CIH 银行转账（可选）— 建议提前转账以快速确认预约，无需提前到店。',
                                    pt: 'Transferência CIH (opcional) — recomendada para confirmar antecipadamente sem ir ao salão.',
                                    de: 'CIH-Überweisung (optional) — empfohlen zur Vorab-Bestätigung ohne Besuch vor Ort.',
                                    hi: 'CIH ट्रांसफर (वैकल्पिक) — पहले से अपॉइंटमेंट कन्फर्म करने के लिए अनुशंसित।',
                                  })
                                )}
                              </div>
                            </div>
                          </div>

                          {/* Dynamic CIH Account Holder + Account Number + On-Demand QR */}
                          <CihBankTransferDetails lang={lang} method={cihMethodConfig} />

                          {booking.cihReceiptPreview && (
                            <div className="rounded-xl overflow-hidden border border-emerald-300 dark:border-emerald-500/30 bg-white dark:bg-black p-2 text-center space-y-1.5">
                              <img
                                src={booking.cihReceiptPreview}
                                alt={booking.cihReceiptName || 'CIH Receipt'}
                                className="max-h-36 mx-auto rounded-lg object-contain"
                              />
                              <div className="text-[10px] font-mono text-emerald-700 dark:text-emerald-300 truncate">
                                {booking.cihReceiptName}
                              </div>
                            </div>
                          )}

                          {cihUploadError && (
                            <div className="p-2 rounded-lg bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-500/40 text-red-700 dark:text-red-300 text-[11px]">
                              {cihUploadError}
                            </div>
                          )}

                          <label
                            className={`w-full py-2.5 px-3.5 rounded-xl border border-dashed border-emerald-500/60 text-xs font-bold flex items-center justify-center gap-2 transition-colors ${
                              uploadingCihId === booking.id
                                ? 'bg-stone-100 dark:bg-zinc-900 text-stone-500 dark:text-zinc-400 cursor-wait'
                                : 'bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/30 dark:hover:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300 cursor-pointer'
                            }`}
                          >
                            {uploadingCihId === booking.id ? (
                              <>
                                <RefreshCw className="w-4 h-4 animate-spin text-emerald-600 dark:text-emerald-400" />
                                <span>
                                  {pickLang(lang, {
                                    ar: 'جاري رفع ومزامنة الإيصال...',
                                    fr: 'Envoi vers le salon...',
                                    amz: 'ⴰⵙⵙⴽⵛⵎ ⵏ ⵜⵏⴼⵓⵍⵜ...',
                                    en: 'Uploading receipt...',
                                    es: 'Subiendo recibo...',
                                    zh: '正在上传并同步回执...',
                                    pt: 'Enviando comprovante...',
                                    de: 'Beleg wird hochgeladen...',
                                    hi: 'रसीद अपलोड हो रही है...',
                                  })}
                                </span>
                              </>
                            ) : booking.cihReceiptName ? (
                              <>
                                <FileCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                                <span>
                                  {pickLang(lang, {
                                    ar: 'تحديث أو استبدال إيصال CIH (.jpg, .png, .pdf)',
                                    fr: 'Mettre à jour le reçu CIH (.jpg, .png, .pdf)',
                                    amz: 'ⵙⴷⵖⵉ ⵜⴰⵏⴼⵓⵍⵜ CIH (.jpg, .png, .pdf)',
                                    en: 'Update CIH receipt (.jpg, .png, .pdf)',
                                    es: 'Actualizar recibo CIH (.jpg, .png, .pdf)',
                                    zh: '更新或替换 CIH 回执 (.jpg, .png, .pdf)',
                                    pt: 'Atualizar comprovante CIH (.jpg, .png, .pdf)',
                                    de: 'CIH-Beleg aktualisieren (.jpg, .png, .pdf)',
                                    hi: 'CIH रसीद अपडेट करें (.jpg, .png, .pdf)',
                                  })}
                                </span>
                              </>
                            ) : (
                              <>
                                <Upload className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                                <span>
                                  {pickLang(lang, {
                                    ar: 'رفع إيصال التحويل CIH (.jpg, .png, .pdf)',
                                    fr: 'Envoyer le reçu CIH (.jpg, .png, .pdf)',
                                    amz: 'ⵙⵙⴽⵛⵎ ⵜⴰⵏⴼⵓⵍⵜ CIH (.jpg, .png, .pdf)',
                                    en: 'Upload CIH transfer receipt (.jpg, .png, .pdf)',
                                    es: 'Subir recibo CIH (.jpg, .png, .pdf)',
                                    zh: '上传 CIH 转账回执 (.jpg, .png, .pdf)',
                                    pt: 'Enviar comprovante CIH (.jpg, .png, .pdf)',
                                    de: 'CIH-Beleg hochladen (.jpg, .png, .pdf)',
                                    hi: 'CIH ट्रांसफर रसीद अपलोड करें (.jpg, .png, .pdf)',
                                  })}
                                </span>
                              </>
                            )}
                            <input
                              type="file"
                              accept="image/*,.pdf"
                              disabled={uploadingCihId === booking.id}
                              onChange={(e) => handlePostBookingCihUpload(booking.id, e)}
                              className="hidden"
                            />
                          </label>

                          <a
                            href={`https://wa.me/${normalizeSalonWhatsappDigits(salonSettings.salonWhatsapp)}?text=${encodeURIComponent(
                              buildWhatsAppInquiryMessage({
                                lang,
                                requestType: 'cih',
                                ticketNumber: booking.ticketNumber,
                                servicesText: (booking.cartItemsSummary || []).map((s) => s.name).join(' + ') || undefined,
                                estimatedPriceMAD: booking.finalTotalMAD || undefined,
                                barberName: booking.barberName,
                                clientName: booking.clientName,
                                date: booking.date,
                                timeSlot: booking.timeSlot,
                              })
                            )}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="w-full py-2.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs flex items-center justify-center gap-1.5 transition-colors shadow-xs"
                          >
                            <MessageCircle className="w-3.5 h-3.5" />
                            <span>
                              {pickLang(lang, {
                                ar: 'أو إرسال الإيصال عبر واتساب الصالون مباشرة',
                                fr: 'Ou envoyer le reçu sur WhatsApp',
                                amz: 'ⵏⵖ ⴰⵣⵏ ⵜⴰⵏⴼⵓⵍⵜ ⴳ WhatsApp',
                                en: 'Or send receipt via Salon WhatsApp',
                                es: 'O enviar recibo por WhatsApp',
                                zh: '或通过沙龙 WhatsApp 直接发送回执',
                                pt: 'Ou enviar comprovante pelo WhatsApp do Salão',
                                de: 'Oder Beleg direkt per Salon-WhatsApp senden',
                                hi: 'या सैलून WhatsApp पर रसीद भेजें',
                              })}
                            </span>
                          </a>
                        </>
                      )}

                      {otherVisiblePaymentMethods.map((pm) => {
                        const pmTitle = resolveConfigText(pm.name, lang);
                        const pmBadge = resolveConfigText(pm.badge, lang);
                        const pmInstructions = resolveConfigText(pm.instructions, lang);
                        return (
                          <div
                            key={pm.id}
                            className="p-3 rounded-xl bg-white dark:bg-black/40 border border-stone-200 dark:border-zinc-800 space-y-2"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-black text-slate-900 dark:text-white text-xs">
                                {pmTitle}
                              </span>
                              {pmBadge && (
                                <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-500/15 text-amber-800 dark:text-amber-300 font-bold">
                                  {pmBadge}
                                </span>
                              )}
                            </div>
                            {pm.holderName || pm.accountNumber || pm.qrImageUrl ? (
                              <CihBankTransferDetails lang={lang} compact method={pm} showInstructions />
                            ) : (
                              pmInstructions && (
                                <p className="text-[11px] text-stone-600 dark:text-zinc-300 leading-relaxed">
                                  {pmInstructions}
                                </p>
                              )
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
                )}

                {/* Post-Visit Quick Rating / Feedback (Shown once appointment is completed) */}
                {booking.status === 'completed' && (() => {
                  const existingReview = firestoreReviews.find(
                    (rev) => rev.bookingId === booking.id
                  );
                  const chosenStars = quickRatingsMap[booking.id] ?? 5;
                  const commentDraft = quickCommentsMap[booking.id] ?? '';
                  const isBusyRating = submittingRatingBookingId === booking.id;

                  if (existingReview) {
                    return (
                      <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/35 border border-emerald-200 dark:border-emerald-500/40 flex items-center justify-between gap-2 text-xs">
                        <div className="flex items-center gap-2 text-emerald-800 dark:text-emerald-300 font-bold">
                          <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 flex-shrink-0" />
                          <span>
                            {pickLang(lang, {
                              ar: 'شكراً على تقييمك لهذه الزيارة!',
                              fr: 'Merci pour votre avis sur cette visite !',
                              amz: 'ⵜⴰⵏⵎⵎⵉⵔⵜ ⵖⴼ ⵓⵜⵉⴳ ⵏⵏⴽ!',
                              en: 'Thanks for rating this visit!',
                              es: '¡Gracias por valorar esta visita!',
                              zh: '感谢您对本次体验的评价！',
                              pt: 'Obrigado por avaliar esta visita!',
                              de: 'Vielen Dank für Ihre Bewertung!',
                              hi: 'इस विज़िट को रेट करने के लिए धन्यवाद!',
                            })}
                          </span>
                        </div>
                        <div dir="ltr" className="flex items-center gap-0.5 flex-shrink-0">
                          {[1, 2, 3, 4, 5].map((st) => (
                            <Star
                              key={st}
                              className={`w-3.5 h-3.5 ${
                                st <= existingReview.rating
                                  ? 'text-amber-500 dark:text-amber-400 fill-amber-500 dark:fill-amber-400'
                                  : 'text-stone-300 dark:text-zinc-700'
                              }`}
                            />
                          ))}
                        </div>
                      </div>
                    );
                  }

                  return (
                    <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/35 space-y-2.5 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="font-black text-amber-900 dark:text-amber-200 flex items-center gap-1.5">
                          <Star className="w-4 h-4 text-amber-500 dark:text-amber-400 fill-amber-500 dark:fill-amber-400 flex-shrink-0" />
                          <span>
                            {pickLang(lang, {
                              ar: `قيّم تجربتك السريعة مع ${booking.barberName}`,
                              fr: `Notez votre visite avec ${booking.barberName}`,
                              amz: `ⴰⵡⵙ ⴰⵜⵉⴳ ⵉ ${booking.barberName}`,
                              en: `Quick Rating for ${booking.barberName}`,
                              es: `Valora tu visita con ${booking.barberName}`,
                              zh: `快速评价 ${booking.barberName} 的服务`,
                              pt: `Avalie rápido sua visita com ${booking.barberName}`,
                              de: `Schnellbewertung für ${booking.barberName}`,
                              hi: `${booking.barberName} के लिए त्वरित रेटिंग`,
                            })}
                          </span>
                        </div>
                        <div dir="ltr" className="flex items-center gap-1">
                          {[1, 2, 3, 4, 5].map((starNum) => (
                            <button
                              key={starNum}
                              type="button"
                              onClick={() =>
                                setQuickRatingsMap((prev) => ({
                                  ...prev,
                                  [booking.id]: starNum,
                                }))
                              }
                              aria-label={`${starNum} stars`}
                              className="p-1 rounded-lg hover:bg-amber-500/20 transition-colors cursor-pointer"
                            >
                              <Star
                                className={`w-5 h-5 transition-transform ${
                                  starNum <= chosenStars
                                    ? 'text-amber-500 dark:text-amber-400 fill-amber-500 dark:fill-amber-400 scale-105'
                                    : 'text-stone-300 dark:text-zinc-600'
                                }`}
                              />
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="flex flex-col sm:flex-row gap-2">
                        <input
                          type="text"
                          maxLength={240}
                          value={commentDraft}
                          onChange={(e) =>
                            setQuickCommentsMap((prev) => ({
                              ...prev,
                              [booking.id]: e.target.value,
                            }))
                          }
                          placeholder={pickLang(lang, {
                            ar: 'أضف كلمة قصيرة أو ملاحظة (اختياري)...',
                            fr: 'Un petit commentaire (optionnel)...',
                            amz: 'ⵜⴰⵏⵏⴰⵢⵜ ⵜⴰⵎⵥⵥⵢⴰⵏⵜ (ⴰⴼⵔⴰⵏ)...',
                            en: 'Add a quick note (optional)...',
                            es: 'Comentario breve (opcional)...',
                            zh: '添加简短评价（可选）...',
                            pt: 'Adicione um comentário rápido (opcional)...',
                            de: 'Kurzen Kommentar hinzufügen (optional)...',
                            hi: 'त्वरित टिप्पणी जोड़ें (वैकल्पिक)...',
                          })}
                          className="flex-1 bg-white dark:bg-black/55 border border-stone-200 dark:border-zinc-700/80 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white placeholder-stone-400 dark:placeholder-zinc-500 focus:outline-none focus:border-amber-400"
                        />
                        <button
                          type="button"
                          disabled={isBusyRating}
                          onClick={() => handleSubmitQuickRating(booking)}
                          className="min-h-[38px] px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-60 text-black font-black text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer flex-shrink-0"
                        >
                          {isBusyRating ? (
                            <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Star className="w-3.5 h-3.5 fill-black" />
                          )}
                          <span>
                            {pickLang(lang, {
                              ar: 'إرسال التقييم',
                              fr: 'Envoyer',
                              amz: 'ⴰⵣⵏ ⴰⵜⵉⴳ',
                              en: 'Send Rating',
                              es: 'Enviar',
                              zh: '提交评价',
                              pt: 'Enviar Avaliação',
                              de: 'Bewertung senden',
                              hi: 'रेटिंग भेजें',
                            })}
                          </span>
                        </button>
                      </div>
                    </div>
                  );
                })()}

                {/* Direct Help Button & Client-Side Cancellation Action */}
                {isElVisible('quick_actions') && (
                <div className="pt-2 border-t border-stone-200 dark:border-zinc-800/60 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <a
                    href={`https://wa.me/${normalizeSalonWhatsappDigits(salonSettings.salonWhatsapp)}?text=${encodeURIComponent(
                      buildClientTicketWhatsAppMessage(booking, lang)
                    )}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-2xs transition-colors"
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    <span>
                      {pickLang(lang, {
                        ar: 'تواصل معنا واتساب حول التذكرة',
                        fr: 'Contacter le Salon par WhatsApp',
                        amz: 'ⵏⵢⴰⵍⴽⴰⵎ ⴷⵉⴷⵏⵖ ⴳ WhatsApp',
                        en: 'Contact Salon on WhatsApp',
                        es: 'Contactar por WhatsApp',
                        zh: '通过 WhatsApp 联系门店咨询此订单',
                        pt: 'Falar com o Salão no WhatsApp',
                        de: 'Salon per WhatsApp kontaktieren',
                        hi: 'टिकट के बारे में WhatsApp पर संपर्क करें',
                      })}
                    </span>
                  </a>

                  {booking.status !== 'cancelled' && booking.status !== 'rejected' && booking.status !== 'completed' && (
                    confirmingCancelBookingId === booking.id ? (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[11px] font-bold text-red-700 dark:text-red-300">
                          {pickLang(lang, {
                            ar: 'تأكيد إلغاء هذا الموعد؟',
                            fr: 'Confirmer l’annulation ?',
                            amz: 'ⵉⵙ ⵜⵔⵉⴷ ⴰⵙⵔ?',
                            en: 'Confirm cancel?',
                            es: '¿Confirmar cancelación?',
                            zh: '确认取消此预约？',
                            pt: 'Confirmar cancelamento?',
                            de: 'Stornierung bestätigen?',
                            hi: 'क्या अपॉइंटमेंट रद्द करें?',
                          })}
                        </span>
                        <button
                          type="button"
                          onClick={() => executeClientCancel(booking)}
                          className="px-2.5 py-1 rounded-lg bg-red-600 hover:bg-red-500 text-white text-[11px] font-bold cursor-pointer transition-colors"
                        >
                          {pickLang(lang, {
                            ar: 'نعم، إلغاء الموعد',
                            fr: 'Oui, annuler',
                            amz: 'ⵢⴰⵀ, ⵙⵔ',
                            en: 'Yes, cancel',
                            es: 'Sí, cancelar',
                            zh: '是，取消预约',
                            pt: 'Sim, cancelar',
                            de: 'Ja, stornieren',
                            hi: 'हाँ, रद्द करें',
                          })}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmingCancelBookingId(null)}
                          className="px-2.5 py-1 rounded-lg bg-stone-200 hover:bg-stone-300 dark:bg-zinc-700 dark:hover:bg-zinc-600 text-slate-800 dark:text-zinc-200 text-[11px] font-semibold cursor-pointer transition-colors"
                        >
                          {pickLang(lang, {
                            ar: 'تراجع',
                            fr: 'Retour',
                            amz: 'ⵓⵖⵓⵍ',
                            en: 'Back',
                            es: 'Volver',
                            zh: '返回',
                            pt: 'Voltar',
                            de: 'Zurück',
                            hi: 'वापस',
                          })}
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmingCancelBookingId(booking.id)}
                        className="px-2.5 py-1.5 rounded-lg bg-white hover:bg-red-50 dark:bg-zinc-800 dark:hover:bg-red-950/60 border border-stone-200 dark:border-zinc-700 hover:border-red-300 dark:hover:border-red-600/50 text-stone-700 dark:text-zinc-300 hover:text-red-700 dark:hover:text-red-400 text-[11px] font-semibold transition-all flex items-center gap-1 cursor-pointer"
                      >
                        <XCircle className="w-3.5 h-3.5 text-red-500" />
                        <span>
                          {pickLang(lang, {
                            ar: 'إلغاء الموعد وتحرير الوقت',
                            fr: 'Annuler le rendez-vous',
                            amz: 'ⵙⵙⵓⵔ ⴰⵙⵉⵀⵍ',
                            en: 'Cancel Appointment',
                            es: 'Cancelar cita',
                            zh: '取消预约并释放时段',
                            pt: 'Cancelar Agendamento',
                            de: 'Termin stornieren',
                            hi: 'अपॉइंटमेंट रद्द करें',
                          })}
                        </span>
                      </button>
                    )
                  )}
                </div>
                )}

                <div
                  dir="rtl"
                  lang="ar"
                  className="pt-2 border-t border-stone-200/80 dark:border-zinc-800/80 text-center text-[10.5px] text-stone-500 dark:text-zinc-400"
                >
                  تذكير: يُرجى احترام{' '}
                  <button
                    type="button"
                    onClick={() => setRulesModalOpen(true)}
                    className="font-bold text-amber-700 dark:text-[#F5D77A] underline hover:opacity-80 cursor-pointer"
                  >
                    قوانين المحل
                  </button>
                  {' '}(الالتزام بالموعد، الهدوء، عدم إدخال الدراجات/التروتيت، واحترام أدوات الحلاقة).
                </div>
              </div>
            ))}
            <SalonRulesCard
              variant="modal"
              isOpen={rulesModalOpen}
              onClose={() => setRulesModalOpen(false)}
            />
            </>
          )}

          {/* Full Past Booking History (CRM Archive) & Loyalty Progress Card */}
          {isElVisible('booking_history') && foundBookings.length > 0 && fullClientCrmHistory.length > 0 && (
            <div className="p-4 rounded-2xl bg-stone-50 dark:bg-zinc-900/70 border border-amber-300 dark:border-amber-500/30 space-y-3 text-xs">
              <button
                type="button"
                onClick={() => setShowFullHistoryArchive((prev) => !prev)}
                className="w-full flex items-center justify-between gap-2 text-start cursor-pointer"
              >
                <div className="flex items-center gap-2">
                  <History className="w-4 h-4 text-amber-600 dark:text-amber-400 flex-shrink-0" />
                  <div>
                    <span className="font-black text-slate-900 dark:text-white block">
                      {getElLabel(
                        'booking_history',
                        pickLang(lang, {
                          ar: 'سجل الحجوزات السابق والولاء',
                          fr: 'Historique Complet & Fidélité CRM',
                          amz: 'ⴰⵎⵣⵔⵓⵢ ⵏ ⵉⵙⵉⵀⵍⵏ',
                          en: 'Full History & Loyalty',
                          es: 'Historial Completo y Fidelidad',
                          zh: '完整历史与会员记录',
                          pt: 'Histórico Completo e Fidelidade',
                          de: 'Gesamthistorie & Treue',
                          hi: 'पूरा इतिहास और लॉयल्टी',
                        })
                      )}{' '}
                      ({fullClientCrmHistory.length})
                    </span>
                    <span className="text-[10px] text-stone-500 dark:text-zinc-400">
                      {crmClientProfile?.isVip ? '👑 VIP • ' : ''}
                      {pickLang(lang, {
                        ar: `الزيارات المؤكدة: ${loyaltyProgress.verifiedVisits} (${loyaltyProgress.verifiedVisits}/${loyaltyProgress.nextMilestone})`,
                        fr: `Visites confirmées : ${loyaltyProgress.verifiedVisits} (${loyaltyProgress.verifiedVisits}/${loyaltyProgress.nextMilestone})`,
                        amz: `ⵜⵉⵔⵣⵉⵡⵉⵏ: ${loyaltyProgress.verifiedVisits} (${loyaltyProgress.verifiedVisits}/${loyaltyProgress.nextMilestone})`,
                        en: `Verified visits: ${loyaltyProgress.verifiedVisits} (${loyaltyProgress.verifiedVisits}/${loyaltyProgress.nextMilestone})`,
                        es: `Visitas confirmadas: ${loyaltyProgress.verifiedVisits} (${loyaltyProgress.verifiedVisits}/${loyaltyProgress.nextMilestone})`,
                        zh: `已确认到店：${loyaltyProgress.verifiedVisits} (${loyaltyProgress.verifiedVisits}/${loyaltyProgress.nextMilestone})`,
                        pt: `Visitas confirmadas: ${loyaltyProgress.verifiedVisits} (${loyaltyProgress.verifiedVisits}/${loyaltyProgress.nextMilestone})`,
                        de: `Bestätigte Besuche: ${loyaltyProgress.verifiedVisits} (${loyaltyProgress.verifiedVisits}/${loyaltyProgress.nextMilestone})`,
                        hi: `सत्यापित विज़िट: ${loyaltyProgress.verifiedVisits} (${loyaltyProgress.verifiedVisits}/${loyaltyProgress.nextMilestone})`,
                      })}
                    </span>
                  </div>
                </div>
                {showFullHistoryArchive ? (
                  <ChevronUp className="w-4 h-4 text-stone-400 dark:text-zinc-400" />
                ) : (
                  <ChevronDown className="w-4 h-4 text-stone-400 dark:text-zinc-400" />
                )}
              </button>

              {showFullHistoryArchive && (
                <div className="space-y-2 pt-2 border-t border-stone-200 dark:border-zinc-800/80">
                  {/* Chronological past/other bookings list */}
                  <div className="space-y-1.5 max-h-44 overflow-y-auto pr-1">
                    {fullClientCrmHistory.map((hist) => (
                      <div
                        key={`hist-${hist.id}`}
                        className="p-2.5 rounded-xl bg-white dark:bg-black/40 border border-stone-200 dark:border-zinc-800/70 flex flex-wrap items-center justify-between gap-2 text-[11px]"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className="w-2 h-2 rounded-full flex-shrink-0"
                            style={{ backgroundColor: hist.barberColor || '#D97706' }}
                          />
                          <span className="font-mono font-bold text-slate-900 dark:text-white">{hist.ticketNumber}</span>
                          <span className="text-stone-500 dark:text-zinc-400 font-mono">
                            {formatDateDMY(hist.date)} • {formatTimeHM(hist.timeSlot, timeFormatMode)}
                          </span>
                          <span className="text-stone-700 dark:text-zinc-300 truncate">{hist.barberName}</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-bold text-amber-700 dark:text-amber-300">
                            {hist.finalTotalMAD ?? 0} MAD
                          </span>
                          <span className="text-[10px] px-2 py-0.5 rounded-full bg-stone-100 dark:bg-zinc-800 text-stone-700 dark:text-zinc-300 font-semibold">
                            {hist.status}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="p-4 sm:px-6 border-t border-stone-200 dark:border-zinc-800 bg-stone-50 dark:bg-[#161923] flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs text-stone-600 dark:text-zinc-400 flex items-center gap-1.5">
            <RefreshCw className="w-3 h-3 text-emerald-600 dark:text-emerald-400 animate-spin" />
            <span>
              {pickLang(lang, {
                ar: 'التحديث التلقائي الفوري مفعّل',
                fr: 'Synchronisation directe avec le salon',
                amz: 'ⴰⵙⴷⵖⵉ ⵓⵙⵔⵉⴷ ⵉⵕⵥⵎ',
                en: 'Live sync with Salon Boumlik active',
                es: 'Sincronización en vivo activa',
                zh: '已启用与沙龙的实时同步',
                pt: 'Sincronização ao vivo com o salão ativa',
                de: 'Live-Synchronisation mit dem Salon aktiv',
                hi: 'सैलून के साथ लाइव सिंक सक्रिय है',
              })}
            </span>
          </span>

          {inlinePage ? (
            onBookNew && (
              <button
                type="button"
                onClick={onBookNew}
                className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-xs font-black transition-colors shadow-xs flex items-center gap-1.5 cursor-pointer"
              >
                <Scissors className="w-3.5 h-3.5" />
                <span>
                  {pickLang(lang, {
                    ar: 'احجز موعداً جديداً',
                    fr: 'Nouveau rendez-vous',
                    amz: 'ⵃⵊⵣ ⴰⵙⵉⵀⵍ',
                    en: 'Book New Appointment',
                    es: 'Reservar nueva cita',
                    zh: '预约新服务',
                    pt: 'Novo Agendamento',
                    de: 'Neuen Termin buchen',
                    hi: 'नया अपॉइंटमेंट बुक करें',
                  })}
                </span>
              </button>
            )
          ) : (
            <button
              onClick={onClose}
              className="px-4 py-2 rounded-xl bg-white hover:bg-stone-100 dark:bg-zinc-800 dark:hover:bg-zinc-700 border border-stone-200 dark:border-zinc-700 text-slate-900 dark:text-white text-xs font-bold transition-colors cursor-pointer"
            >
              {pickLang(lang, {
                ar: 'إغلاق',
                fr: 'Fermer',
                amz: 'ⵇⵇⵏ',
                en: 'Close',
                es: 'Cerrar',
                zh: '关闭',
                pt: 'Fechar',
                de: 'Schließen',
                hi: 'बंद करें',
              })}
            </button>
          )}
        </div>

      </div>
  );

  if (inlinePage) {
    return (
      <section className="py-6 sm:py-10 bg-[#FAF9F6] dark:bg-[#0B0C10]">
        <div className="max-w-3xl mx-auto px-4 sm:px-6">{cardContent}</div>
      </section>
    );
  }

  return (
    <ModalPortal>
      <div className="fixed inset-0 z-[85] overflow-y-auto flex items-center justify-center p-3 sm:p-6 sb-modal-backdrop">
        {cardContent}
      </div>
    </ModalPortal>
  );
};
