import React, { useEffect, useMemo, useState } from 'react';
import { pickLang } from '../utils/i18n';
import { safeCompareDesc } from '../utils/safeCoerce';
import {
  Award,
  BellRing,
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  Coins,
  Crown,
  Gift,
  LogOut,
  Phone,
  Scissors,
  Search,
  ShieldCheck,
  Sparkles,
  Ticket,
  UserCheck,
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { AppointmentBooking, CrmClientProfile } from '../types';
import {
  fetchAllBookingsOnce,
  findVerifiedClientBookings,
  getAllBookings,
  normalizeMoroccanPhoneDigits,
  subscribeToBookings,
} from '../utils/bookingStore';
import {
  isValidClientBookingPhoneFormat,
} from '../utils/bookingSecurity';
import {
  fetchCrmProfileByPhone,
  redeemLoyaltyPointsForDiscount,
} from '../utils/crmStore';
import {
  computeBookingLoyaltyPoints,
  computeClientPointsSummary,
  computeLoyaltyProgress,
  getEffectiveLoyaltyTiers,
  getMilestoneRewardLabel,
  getVerifiedVisitsCount,
  LOYALTY_POINT_TIERS,
  LoyaltyPointRewardKind,
} from '../utils/loyaltyEngine';
import {
  computePointsCashValueMAD,
  formatMADValue,
  getRealServicePriceMAD,
  getServiceLoyaltyPoints,
  useLoyaltyConfig,
} from '../utils/loyaltyConfigStore';
import {
  getVisibleBaseServices,
  resolveEffectiveServicePrices,
  useShopPricingConfig,
} from '../utils/shopPricingStore';
import {
  getRememberedVerifiedPairs,
  hasVerifiedDevicePairForPhone,
  rememberTrackedTicket,
} from '../utils/clientReminderWatcher';
import { sendDualAlert, showToast } from '../utils/notifications';
import {
  getBrowserPushStatus,
  registerClientPushSubscription,
} from '../utils/webPushClient';
import { LoyaltyProgressCard } from './LoyaltyProgressCard';
import { BidiToken } from './BidiToken';

interface LoyaltyProgramSectionProps {
  activeClientPhone?: string;
  onClientIdentified?: (phone: string) => void;
  onClearClient?: () => void;
  onOpenBooking: () => void;
  onOpenTrackBooking?: (query?: string) => void;
}

export const LoyaltyProgramSection: React.FC<LoyaltyProgramSectionProps> = ({
  activeClientPhone,
  onClientIdentified,
  onClearClient,
  onOpenBooking,
  onOpenTrackBooking,
}) => {
  const { lang, isRtl } = useLanguage();
  const [liveBookings, setLiveBookings] = useState<AppointmentBooking[]>(() => getAllBookings());
  const [crmProfile, setCrmProfile] = useState<CrmClientProfile | undefined>(undefined);

  const [phoneInput, setPhoneInput] = useState('');
  const [ticketInput, setTicketInput] = useState('');
  const [manualPhone, setManualPhone] = useState<string>('');
  const [isSessionCleared, setIsSessionCleared] = useState(false);
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [isSearching, setIsSearching] = useState(false);
  const [showProgramDetails, setShowProgramDetails] = useState(false);
  const [showMilestoneDetails, setShowMilestoneDetails] = useState(false);
  const [expandedTierIds, setExpandedTierIds] = useState<Record<string, boolean>>({});
  const [redeemingTierId, setRedeemingTierId] = useState<string | null>(null);
  const [isSubscribingPush, setIsSubscribingPush] = useState(false);
  const [pushStatus, setPushStatus] = useState<{
    supported: boolean;
    permission: NotificationPermission;
    subscribed: boolean;
  }>({
    supported: true,
    permission: 'default',
    subscribed: false,
  });

  useEffect(() => {
    if (activeClientPhone) {
      setIsSessionCleared(false);
    }
  }, [activeClientPhone]);

  useEffect(() => {
    let active = true;
    void getBrowserPushStatus().then((status) => {
      if (active) setPushStatus(status);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const unsub = subscribeToBookings((items) => setLiveBookings(items));
    return () => unsub();
  }, []);

  // Resolve client identity strictly from verified states:
  // 1) manualPhone (paired Phone+Ticket verified in this component),
  // 2) activeClientPhone ONLY when backed by a verified device pair,
  // 3) remembered paired Phone+Ticket when not cleared.
  const resolvedClientIdentity = useMemo(() => {
    const manualNorm = normalizeMoroccanPhoneDigits(manualPhone || '');
    if (manualNorm.length >= 9) {
      return { phoneDigits: manualNorm, rawPhone: manualPhone || manualNorm };
    }

    if (
      activeClientPhone &&
      !isSessionCleared &&
      hasVerifiedDevicePairForPhone(activeClientPhone)
    ) {
      const cleanedProp = normalizeMoroccanPhoneDigits(activeClientPhone);
      if (cleanedProp.length >= 9) {
        return { phoneDigits: cleanedProp, rawPhone: activeClientPhone };
      }
    }

    if (isSessionCleared) return null;

    const verifiedPairs = getRememberedVerifiedPairs();
    if (verifiedPairs.length > 0) {
      const latestPair = verifiedPairs[verifiedPairs.length - 1];
      if (latestPair.phone.length >= 9) {
        return { phoneDigits: latestPair.phone, rawPhone: `0${latestPair.phone}` };
      }
    }

    return null;
  }, [activeClientPhone, manualPhone, isSessionCleared]);

  // Filter live Firestore bookings belonging to the resolved client
  const clientBookings = useMemo(() => {
    if (!resolvedClientIdentity) return [];
    return liveBookings
      .filter(
        (b) =>
          normalizeMoroccanPhoneDigits(b.clientPhone) === resolvedClientIdentity.phoneDigits
      )
      .sort((a, b) => safeCompareDesc(a.createdAt, b.createdAt));
  }, [liveBookings, resolvedClientIdentity]);

  useEffect(() => {
    let active = true;
    if (!resolvedClientIdentity?.rawPhone) {
      setCrmProfile(undefined);
      return;
    }
    void fetchCrmProfileByPhone(resolvedClientIdentity.rawPhone).then((profile) => {
      if (active) setCrmProfile(profile);
    });
    return () => {
      active = false;
    };
  }, [resolvedClientIdentity?.rawPhone]);

  const loyaltyConfig = useLoyaltyConfig();
  const shopPricingConfig = useShopPricingConfig();
  const resolvedServicePrices = useMemo(
    () =>
      resolveEffectiveServicePrices({
        dateStr: new Date().toISOString().slice(0, 10),
        shopConfig: shopPricingConfig,
      }),
    [shopPricingConfig]
  );
  const visibleServices = useMemo(
    () => getVisibleBaseServices(shopPricingConfig),
    [shopPricingConfig]
  );
  const effectiveTiers = useMemo(() => {
    const t = getEffectiveLoyaltyTiers(loyaltyConfig, resolvedServicePrices.priceMap);
    return t.length > 0 ? t : LOYALTY_POINT_TIERS;
  }, [loyaltyConfig, resolvedServicePrices.priceMap]);

  const isIdentified = Boolean(
    resolvedClientIdentity && (clientBookings.length > 0 || crmProfile)
  );

  const verifiedVisits = isIdentified
    ? getVerifiedVisitsCount(clientBookings, crmProfile)
    : 0;
  const loyaltyProgress = computeLoyaltyProgress(verifiedVisits, lang, loyaltyConfig);
  const pointsSummary = computeClientPointsSummary(
    verifiedVisits,
    crmProfile,
    clientBookings,
    loyaltyConfig,
    resolvedServicePrices.priceMap
  );

  // Upcoming bookings that have NOT yet completed attendance
  const upcomingActiveBookings = useMemo(() => {
    return clientBookings.filter((b) =>
      ['pending', 'confirmed', 'rescheduled'].includes(b.status)
    );
  }, [clientBookings]);

  const expectedUpcomingPoints = useMemo(
    () =>
      upcomingActiveBookings.reduce(
        (sum, b) => sum + computeBookingLoyaltyPoints(b, loyaltyConfig).points,
        0
      ),
    [upcomingActiveBookings, loyaltyConfig]
  );

  const completedBookingsCount = useMemo(() => {
    return clientBookings.filter((b) => b.status === 'completed').length;
  }, [clientBookings]);

  const milestoneLadderProgressPct = Math.min(
    100,
    Math.round((Math.min(verifiedVisits, 20) / 20) * 100)
  );

  const clientDisplayName =
    crmProfile?.clientName ||
    clientBookings[0]?.clientName ||
    resolvedClientIdentity?.rawPhone ||
    '';

  const handleLookupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const rawPhone = phoneInput.trim();
    const rawTicket = ticketInput.trim();

    if (!isValidClientBookingPhoneFormat(rawPhone) || rawTicket.length < 3) {
      setLookupError(
        pickLang(lang, {
          ar: 'لحماية خصوصيتك، أدخل رقم هاتفك مع رقم إحدى تذاكرك (#SB-1234).',
          fr: 'Pour votre confidentialité, saisissez votre téléphone AVEC un numéro de ticket (#SB-1234).',
          amz: 'ⵙⵙⴽⵛⵎ ⵓⵟⵟⵓⵏ ⵏ ⵜⵉⵍⵉⴼⵓⵏ + #SB-1234.',
          en: 'For privacy, enter BOTH your phone number and a ticket number (#SB-1234).',
          es: 'Por privacidad, ingresa tu teléfono Y un número de ticket (#SB-1234).',
          zh: '为保护隐私，请同时输入手机号与任一预约单号 (#SB-1234)。',
          pt: 'Por privacidade, introduza o telemóvel E um número de ticket (#SB-1234).',
          de: 'Zum Datenschutz bitte Telefonnummer UND Ticketnummer (#SB-1234) eingeben.',
          hi: 'गोपनीयता के लिए अपना फ़ोन नंबर और टिकट नंबर (#SB-1234) दोनों दर्ज करें।',
        })
      );
      return;
    }

    setIsSearching(true);
    setLookupError(null);
    try {
      let sourceBookings = liveBookings;
      if (sourceBookings.length === 0) {
        try {
          sourceBookings = await fetchAllBookingsOnce();
        } catch {
          // keep cached state
        }
      }

      const matches = findVerifiedClientBookings(
        { phone: rawPhone, ticketCode: rawTicket },
        sourceBookings
      );
      const resolvedRawPhone = matches[0]?.clientPhone || '';

      if (!resolvedRawPhone || matches.length === 0) {
        setLookupError(
          pickLang(lang, {
            ar: 'لم يتم العثور على تذكرة مطابقة لرقم الهاتف ورمز التذكرة المدخلين. تحقق من البيانات وأعد المحاولة.',
            fr: 'Aucune correspondance entre ce téléphone et ce numéro de ticket. Vérifiez vos infos.',
            amz: 'ⵓⵔ ⵉⵍⵍⵉ ⵓⵎⵢⴰⵡⴰⴹ ⴳⵔ ⵜⵉⵍⵉⴼⵓⵏ ⴷ ⵓⵜⵉⴽⵉ.',
            en: 'No booking found matching that phone number + ticket code pair.',
            es: 'No coincide ese teléfono con ese código de ticket.',
            zh: '未找到与该手机号和单号匹配的预约记录，请核对后重试。',
            pt: 'Nenhuma reserva encontrada para esse telemóvel e código de ticket.',
            de: 'Keine passende Buchung für diese Telefonnummer und Ticketnummer gefunden.',
            hi: 'इस फ़ोन नंबर और टिकट कोड से मेल खाने वाली कोई बुकिंग नहीं मिली।',
          })
        );
        return;
      }

      rememberTrackedTicket(
        matches[0].ticketNumber,
        matches[0].clientPhone,
        matches[0].clientName
      );
      setIsSessionCleared(false);
      setManualPhone(resolvedRawPhone);
      if (onClientIdentified) {
        onClientIdentified(resolvedRawPhone);
      }
      setPhoneInput('');
      setTicketInput('');
    } finally {
      setIsSearching(false);
    }
  };

  const handleClearActiveClient = () => {
    setManualPhone('');
    setIsSessionCleared(true);
    setLookupError(null);
    if (onClearClient) onClearClient();
  };

  const handleRedeemTier = async (tier: {
    id: string;
    pointsCost: number;
    discountMAD: number;
    rewardKind?: LoyaltyPointRewardKind;
    rewardTitle?: string;
  }) => {
    if (!resolvedClientIdentity || !isIdentified || redeemingTierId) return;
    setRedeemingTierId(tier.id);
    try {
      await redeemLoyaltyPointsForDiscount({
        phone: resolvedClientIdentity.rawPhone,
        clientName: clientDisplayName || 'Client',
        pointsCost: tier.pointsCost,
        discountMAD: tier.discountMAD,
        rewardKind: tier.rewardKind,
        label:
          tier.discountMAD > 0
            ? `🎟️ ${tier.rewardTitle || `\u200E-${tier.discountMAD} MAD\u200E`} · ${tier.pointsCost} pts`
            : `🎁 ${tier.rewardTitle || 'Reward'} · ${tier.pointsCost} pts`,
        verifiedVisits,
        crmMap: crmProfile ? { [crmProfile.id]: crmProfile } : {},
      });
      if (resolvedClientIdentity?.rawPhone) {
        void fetchCrmProfileByPhone(resolvedClientIdentity.rawPhone).then(setCrmProfile);
      }
      sendDualAlert(
        tier.discountMAD > 0
          ? pickLang(lang, {
              ar: `تم استبدال ${tier.pointsCost} نقطة بخصم \u200E-${tier.discountMAD} MAD\u200E!`,
              fr: `${tier.pointsCost} pts échangés contre -${tier.discountMAD} MAD !`,
              amz: `ⵉⵜⵜⵓⵙⵏⴼⵍ ${tier.pointsCost} ⵏ ⵜⵏⵇⵇⵉⴹⵉⵏ ⵙ -${tier.discountMAD} MAD!`,
              en: `Redeemed ${tier.pointsCost} pts for -${tier.discountMAD} MAD!`,
              es: `¡${tier.pointsCost} pts canjeados por -${tier.discountMAD} MAD!`,
              zh: `已使用 ${tier.pointsCost} 积分兑换 -${tier.discountMAD} MAD 折扣！`,
              pt: `${tier.pointsCost} pts resgatados por -${tier.discountMAD} MAD!`,
              de: `${tier.pointsCost} Pkt. für -${tier.discountMAD} MAD eingelöst!`,
              hi: `${tier.pointsCost} अंकों के बदले -${tier.discountMAD} MAD की छूट रिडीम हुई!`,
            })
          : pickLang(lang, {
              ar: `تم استبدال ${tier.pointsCost} نقطة بمكافأة ${tier.rewardTitle || 'عناية مجانية'}!`,
              fr: `${tier.pointsCost} pts échangés contre ${tier.rewardTitle || 'un soin offert'} !`,
              amz: `ⵉⵜⵜⵓⵙⵏⴼⵍ ${tier.pointsCost} pts: ${tier.rewardTitle || 'ⴼⴰⴱⵓⵔ'}!`,
              en: `Redeemed ${tier.pointsCost} pts for ${tier.rewardTitle || 'free service'}!`,
              es: `¡${tier.pointsCost} pts canjeados por ${tier.rewardTitle || 'premio'}!`,
              zh: `已使用 ${tier.pointsCost} 积分兑换 ${tier.rewardTitle || '免费护理'}！`,
              pt: `${tier.pointsCost} pts resgatados por ${tier.rewardTitle || 'serviço grátis'}!`,
              de: `${tier.pointsCost} Pkt. für ${tier.rewardTitle || 'Gratis-Service'} eingelöst!`,
              hi: `${tier.pointsCost} अंकों के बदले ${tier.rewardTitle || 'मुफ़्त सेवा'} रिडीम हुई!`,
            }),
        {
          body:
            tier.discountMAD > 0
              ? pickLang(lang, {
                  ar: 'سيُطبق الخصم تلقائياً عند حجزك القادم.',
                  fr: 'La remise sera appliquée automatiquement lors de votre prochaine réservation.',
                  amz: 'ⴰⵙⵉⴷⵔ ⴰⴷ ⵉⵜⵜⵓⵙⵏⴼⵍ ⵙ ⵜⵓⵎⴰⵏⵜ ⴳ ⵓⵙⵉⵀⵍ ⵉⴷⴷⴰⵏ.',
                  en: 'The discount will be automatically applied to your next booking.',
                  es: 'El descuento se aplicará automáticamente en tu próxima reserva.',
                  zh: '该折扣将在您下次预约时自动生效。',
                  pt: 'O desconto será aplicado automaticamente na sua próxima reserva.',
                  de: 'Der Rabatt wird bei Ihrer nächsten Buchung automatisch abgezogen.',
                  hi: 'यह छूट आपकी अगली बुकिंग में अपने आप लागू हो जाएगी।',
                })
              : pickLang(lang, {
                  ar: 'تم تفعيل مكافأتك المجانية لحجزك القادم بالصالون.',
                  fr: 'Votre soin offert est activé pour votre prochaine visite au salon.',
                  amz: 'ⵜⴰⵙⵎⵖⵓⵔⵜ ⵏⵏⴽ ⵜⵡⵊⴷ ⵉ ⵜⵉⵔⵣⵉ ⵉⴷⴷⴰⵏ.',
                  en: 'Your complimentary care reward is active for your next salon visit.',
                  es: 'Tu premio gratuito está listo para tu próxima visita.',
                  zh: '您的免费护理礼遇已激活，下次到店即可使用。',
                  pt: 'O seu cuidado gratuito está ativo para a próxima visita.',
                  de: 'Ihre Gratis-Pflegeprämie ist für Ihren nächsten Besuch aktiv.',
                  hi: 'आपका मुफ़्त सेवा पुरस्कार आपकी अगली विज़िट के लिए सक्रिय है।',
                }),
          type: 'success',
        }
      );
    } catch (err: any) {
      sendDualAlert(
        pickLang(lang, {
          ar: 'تعذر استبدال النقاط',
          fr: 'Échec de l’échange',
          amz: 'ⵓⵔ ⵉⵜⵜⵓⵙⵏⴼⵍ',
          en: 'Redemption failed',
          es: 'Error al canjear',
          zh: '积分兑换失败',
          pt: 'Falha no resgate',
          de: 'Einlösung fehlgeschlagen',
          hi: 'रिडीम विफल रहा',
        }),
        {
          body:
            err?.message ||
            pickLang(lang, {
              ar: 'يرجى التحقق من رصيد نقاطك.',
              fr: 'Vérifiez votre solde de points.',
              amz: 'ⵙⵙⵓⵜⵍ ⵉ ⵜⵏⵇⵇⵉⴹⵉⵏ ⵏⵏⴽ.',
              en: 'Please check your points balance.',
              es: 'Verifica tu saldo de puntos.',
              zh: '请检查您的积分余额。',
              pt: 'Verifique o seu saldo de pontos.',
              de: 'Bitte prüfen Sie Ihr Punktekonto.',
              hi: 'कृपया अपना पॉइंट्स बैलेंस जांचें।',
            }),
          type: 'warning',
        }
      );
    } finally {
      setRedeemingTierId(null);
    }
  };

  const handleSubscribeNotifications = async () => {
    if (isSubscribingPush) return;
    if (!resolvedClientIdentity?.rawPhone) {
      showToast(
        pickLang(lang, {
          ar: 'يرجى التحقق من رقم هاتفك أولاً',
          fr: 'Vérifiez votre numéro d’abord',
          amz: 'ⵙⵙⵏⵜⵎ ⵓⵟⵟⵓⵏ ⵏⵏⴽ ⵜⴰⵣⵡⴰⵔⴰ',
          en: 'Verify your phone first',
          es: 'Verifica tu teléfono primero',
          zh: '请先验证您的手机号码',
          pt: 'Verifique primeiro o seu telemóvel',
          de: 'Bitte zuerst Telefonnummer bestätigen',
          hi: 'कृपया पहले अपना फ़ोन नंबर सत्यापित करें',
        }),
        pickLang(lang, {
          ar: 'أدخل رقم هاتفك + التذكرة أعلاه لربط إشعارات مواعيدك.',
          fr: 'Identifiez-vous ci-dessus (Téléphone + Ticket) pour activer vos alertes.',
          amz: 'ⵙⵙⴽⵛⵎ ⵜⵉⵍⵉⴼⵓⵏ + ⵜⵉⴽⵉ ⴰⴼⴰⴷ ⴰⴷ ⵜⵕⵥⵎⴷ ⵉⵏⵖⵎⵉⵙⵏ.',
          en: 'Verify with your phone + ticket above to link appointment alerts.',
          es: 'Identifícate arriba con teléfono + ticket para activar tus alertas.',
          zh: '请在上方输入手机号 + 预约单号，以绑定您的预约提醒。',
          pt: 'Identifique-se acima (Telemóvel + Ticket) para ativar os alertas.',
          de: 'Oben mit Telefon + Ticket verifizieren, um Terminbenachrichtigungen zu aktivieren.',
          hi: 'अपॉइंटमेंट अलर्ट लिंक करने के लिए ऊपर फ़ोन + टिकट से सत्यापित करें।',
        }),
        'info'
      );
      return;
    }
    setIsSubscribingPush(true);
    try {
      const result = await registerClientPushSubscription({
        clientPhone: resolvedClientIdentity.rawPhone,
        clientName:
          clientDisplayName ||
          pickLang(lang, {
            ar: 'مشترك بومليك',
            fr: 'Abonné Boumlik',
            amz: 'ⴰⵎⵣⵎⵎⴻⵎ ⵏ ⴱⵓⵎⵍⵉⴽ',
            en: 'Boumlik Subscriber',
            es: 'Suscriptor Boumlik',
            zh: 'Boumlik 会员',
            pt: 'Subscritor Boumlik',
            de: 'Boumlik-Abonnent',
            hi: 'बौमलिक सब्सक्राइबर',
          }),
        lang,
      });
      const updated = await getBrowserPushStatus();
      setPushStatus(updated);

      if (result.granted && (result.subscribed || updated.subscribed)) {
        showToast(
          pickLang(lang, {
            ar: 'تم الاشتراك في إشعارات الصالون ✓',
            fr: 'Abonné aux notifications ✓',
            amz: 'ⵉⵍⵍⴰ ⵓⵣⵎⵎⴻⵎ ⵏ ⵉⵏⵖⵎⵉⵙⵏ ✓',
            en: 'Subscribed to Notifications ✓',
            es: 'Suscrito a notificaciones ✓',
            zh: '已订阅沙龙通知 ✓',
            pt: 'Subscrito às notificações ✓',
            de: 'Benachrichtigungen abonniert ✓',
            hi: 'सूचनाओं की सदस्यता सक्रिय ✓',
          }),
          pickLang(lang, {
            ar: 'ستتوصل فوراً بتحديثات مواعيدك وأخبار وعروض صالون بومليك.',
            fr: 'Vous recevrez les alertes de rendez-vous et nouveautés du Salon Boumlik.',
            amz: 'ⴰⴷ ⵜⴰⵎⵥⴷ ⵉⵏⵖⵎⵉⵙⵏ ⵏ ⵉⵙⵉⵀⴰⵍⵏ ⴷ ⵓⵙⴰⵍⵓⵏ ⴱⵓⵎⵍⵉⴽ.',
            en: 'You will receive real-time appointment alerts and Salon Boumlik news.',
            es: 'Recibirás alertas de citas y novedades de Salon Boumlik al instante.',
            zh: '您将实时收到预约状态更新以及 Salon Boumlik 的最新优惠消息。',
            pt: 'Receberá alertas de marcação e novidades do Salon Boumlik em tempo real.',
            de: 'Sie erhalten Echtzeit-Terminupdates und Neuigkeiten von Salon Boumlik.',
            hi: 'आपको रीयल-टाइम अपॉइंटमेंट अपडेट और सैलून बौमलिक समाचार मिलेंगे।',
          }),
          'success'
        );
      } else if (!result.granted) {
        showToast(
          pickLang(lang, {
            ar: 'الإشعارات غير مسموحة',
            fr: 'Notifications refusées',
            amz: 'ⵉⵏⵖⵎⵉⵙⵏ ⵓⵔ ⵜⵜⵓⵙⵓⵔⴼⵏ',
            en: 'Notifications blocked',
            es: 'Notificaciones bloqueadas',
            zh: '通知权限被阻止',
            pt: 'Notificações bloqueadas',
            de: 'Benachrichtigungen blockiert',
            hi: 'सूचनाएं अवरुद्ध हैं',
          }),
          pickLang(lang, {
            ar: 'يرجى السماح بالإشعارات من إعدادات المتصفح لتفعيل التنبيهات.',
            fr: 'Veuillez autoriser les notifications dans les paramètres de votre navigateur.',
            amz: 'ⵙⵓⵔⴼ ⵉ ⵉⵏⵖⵎⵉⵙⵏ ⴳ ⵉⵙⵖⴰⵍⵏ ⵏ ⵓⵎⵙⵙⵓⵜⵍ.',
            en: 'Please allow notifications in your browser settings to enable alerts.',
            es: 'Permite las notificaciones en la configuración de tu navegador.',
            zh: '请在浏览器设置中允许通知权限以开启提醒。',
            pt: 'Permita as notificações nas definições do navegador para ativar alertas.',
            de: 'Bitte erlauben Sie Benachrichtigungen in den Browsereinstellungen.',
            hi: 'अलर्ट सक्षम करने के लिए कृपया ब्राउज़र सेटिंग्स में सूचनाओं की अनुमति दें।',
          }),
          'warning'
        );
      } else {
        showToast(
          pickLang(lang, {
            ar: 'تعذر إتمام الاشتراك حالياً',
            fr: 'Abonnement incomplet',
            amz: 'ⴰⵣⵎⵎⴻⵎ ⵓⵔ ⵉⵎⴷⵉ',
            en: 'Subscription incomplete',
            es: 'Suscripción incompleta',
            zh: '暂未完成订阅',
            pt: 'Subscrição incompleta',
            de: 'Abonnement unvollständig',
            hi: 'सदस्यता अधूरी रही',
          }),
          pickLang(lang, {
            ar: 'تم منح الإذن لكن خدمة الإشعارات بالمتصفح غير متوفرة حالياً في وضع التصفح الخاص.',
            fr: 'Permission accordée, mais PushManager n’est pas disponible dans ce contexte.',
            amz: 'ⵜⵉⵙⵓⵔⴼⵜ ⵜⵜⵓⴼⴽⴰ, ⵎⴰⵛⴰ PushManager ⵓⵔ ⵉⵍⵍⵉ ⵖⵉⵍⴰⴷ.',
            en: 'Permission granted, though PushManager is unavailable in this browsing context.',
            es: 'Permiso concedido, pero PushManager no está disponible en este contexto.',
            zh: '已授予权限，但当前隐私或浏览模式不支持 PushManager 服务。',
            pt: 'Permissão concedida, mas o PushManager não está disponível neste contexto.',
            de: 'Erlaubnis erteilt, aber PushManager ist in diesem Kontext nicht verfügbar.',
            hi: 'अनुमति मिली, लेकिन इस ब्राउज़िंग मोड में PushManager उपलब्ध नहीं है।',
          }),
          'info'
        );
      }
    } catch {
      showToast(
        pickLang(lang, {
          ar: 'خطأ في الاشتراك',
          fr: 'Erreur d’abonnement',
          amz: 'ⴰⵣⴳⴰⵍ ⴳ ⵓⵣⵎⵎⴻⵎ',
          en: 'Subscription error',
          es: 'Error de suscripción',
          zh: '订阅出错',
          pt: 'Erro de subscrição',
          de: 'Abonnement-Fehler',
          hi: 'सदस्यता त्रुटि',
        }),
        pickLang(lang, {
          ar: 'حاول مرة أخرى في متصفح يدعم الإشعارات.',
          fr: 'Veuillez réessayer dans un navigateur compatible.',
          amz: 'ⴰⵔⵎ ⵜⵉⴽⴽⵍⵜ ⵢⴰⴹⵏ ⴳ ⵓⵎⵙⵙⵓⵜⵍ ⵉⵜⵜⴰⵡⵙⵏ.',
          en: 'Please try again in a supported browser.',
          es: 'Inténtalo de nuevo en un navegador compatible.',
          zh: '请在支持通知的浏览器中重试。',
          pt: 'Tente novamente num navegador compatível.',
          de: 'Bitte in einem unterstützten Browser erneut versuchen.',
          hi: 'कृपया किसी समर्थित ब्राउज़र में पुनः प्रयास करें।',
        }),
        'warning'
      );
    } finally {
      setIsSubscribingPush(false);
    }
  };

  const milestoneCards = [
    {
      visits: 5,
      title: getMilestoneRewardLabel(5, lang),
      subtitle: pickLang(lang, {
        ar: 'ابتداءً من الزيارة 5 المؤكدة',
        fr: 'Dès la 5e visite confirmée',
        amz: 'ⵙⴳ 5 ⵜⵉⵔⵣⵉⵡⵉⵏ',
        en: 'Unlocked at 5 verified visits',
        es: 'A partir de 5 visitas',
        zh: '累计 5 次确认到店即可解锁',
        pt: 'Desbloqueado após 5 visitas',
        de: 'Ab 5 bestätigten Besuchen',
        hi: '5 सत्यापित विज़िट पर अनलॉक',
      }),
      icon: Gift,
    },
    {
      visits: 10,
      title: getMilestoneRewardLabel(10, lang),
      subtitle: pickLang(lang, {
        ar: 'عناية منعشة عند الزيارة 10',
        fr: 'Soin offert à la 10e visite',
        amz: 'ⴰⵙⵓⵊⵊⵉ ⴳ 10 ⵜⵉⵔⵣⵉⵡⵉⵏ',
        en: 'Unlocked at 10 verified visits',
        es: 'A partir de 10 visitas',
        zh: '第 10 次确认到店免费护理',
        pt: 'Desbloqueado após 10 visitas',
        de: 'Ab 10 bestätigten Besuchen',
        hi: '10 सत्यापित विज़िट पर अनलॉक',
      }),
      icon: Sparkles,
    },
    {
      visits: 15,
      title: getMilestoneRewardLabel(15, lang),
      subtitle: pickLang(lang, {
        ar: 'خصم متوازن بعد 15 زيارة مؤكدة',
        fr: 'Remise après 15 visites confirmées',
        amz: 'ⴰⵙⵙⵏⵇⵙ ⴷⴼⴼⵉⵔ 15',
        en: 'Unlocked at 15 verified visits',
        es: 'A partir de 15 visitas',
        zh: '累计 15 次到店享专属立减',
        pt: 'Desbloqueado após 15 visitas',
        de: 'Ab 15 bestätigten Besuchen',
        hi: '15 सत्यापित विज़िट पर अनलॉक',
      }),
      icon: Coins,
    },
    {
      visits: 20,
      title: getMilestoneRewardLabel(20, lang),
      subtitle: pickLang(lang, {
        ar: 'مكافأة VIP عند 20+ زيارة',
        fr: 'Avantage VIP dès 20+ visites',
        amz: 'VIP ⵙⴳ 20+ ⵜⵉⵔⵣⵉⵡⵉⵏ',
        en: 'VIP reward at 20+ visits',
        es: 'Premio VIP a las 20+ visitas',
        zh: '20+ 次到店享 VIP 礼遇',
        pt: 'Prémio VIP após 20+ visitas',
        de: 'VIP-Prämie ab 20+ Besuchen',
        hi: '20+ विज़िट पर VIP पुरस्कार',
      }),
      icon: Crown,
    },
  ];

  return (
    <section
      id="loyalty"
      dir={lang === 'ar' ? 'rtl' : 'ltr'}
      lang={lang}
      className="py-16 md:py-24 bg-slate-50 dark:bg-[#0B0C10] border-t border-slate-200 dark:border-zinc-800/80 relative transition-colors"
    >
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
        {/* Section Header */}
        <div className="max-w-3xl mx-auto text-center space-y-3 mb-10">
          <div className="inline-flex flex-wrap items-center justify-center gap-2 text-xs font-bold text-amber-700 dark:text-amber-400">
            <Crown className="w-4 h-4" />
            <span>
              {pickLang(lang, {
                ar: 'برنامج الولاء والنقاط',
                fr: 'Programme de Fidélité',
                amz: 'ⵜⴰⵖⵓⵏⵉ ⴷ ⵜⵏⵇⵇⵉⴹⵉⵏ',
                en: 'Loyalty Program',
                es: 'Programa de Fidelidad',
                zh: '会员积分计划',
                pt: 'Programa de Fidelidade',
                de: 'Treueprogramm',
                hi: 'लॉयल्टी प्रोग्राम',
              })}
            </span>
            <span aria-hidden="true">•</span>
            <BidiToken>Salon Boumlik</BidiToken>
          </div>

          <h2 className="text-3xl sm:text-4xl md:text-5xl font-black text-slate-900 dark:text-white font-display tracking-tight text-balance">
            {pickLang(lang, {
              ar: 'اجمع نقاطك واحصل على مكافآت وخصومات حصرية',
              amz: 'ⵙⵎⵓⵏ ⵜⵉⵏⵇⵇⵉⴹⵉⵏ ⵉ ⵜⵙⵎⵖⵓⵔⵉⵏ ⵏ ⴼⴰⴱⵓⵔ',
              en: 'Earn Service Points Toward Care Rewards & Discounts',
              es: 'Acumula Puntos Por Servicio Para Premios y Descuentos',
              fr: 'Cumulez Vos Points par Service pour Soins Offerts & Remises',
              zh: '累积服务积分，畅享免费护理与专属折扣',
              pt: 'Acumule Pontos por Serviço para Cuidados Grátis e Descontos',
              de: 'Service-Punkte sammeln für Gratis-Pflege & Rabatte',
              hi: 'सेवा अंक अर्जित करें और मुफ़्त देखभाल व छूट पाएं',
            })}
          </h2>

          <div className="pt-1">
            <button
              type="button"
              aria-expanded={showProgramDetails}
              onClick={() => setShowProgramDetails((prev) => !prev)}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 text-xs font-bold text-slate-700 dark:text-zinc-300 hover:border-amber-500/40 transition-colors cursor-pointer"
            >
              <span>
                {pickLang(lang, {
                  ar: 'كيف يعمل برنامج النقاط؟',
                  fr: 'Comment fonctionne le programme ?',
                  amz: 'ⵎⴰⵎⵏⴽ ⴰ ⵉⵙⵡⵓⵔⵉ ⵓⵖⴰⵡⴰⵙ?',
                  en: 'How does the points program work?',
                  es: '¿Cómo funciona el programa?',
                  zh: '积分计划如何运作？',
                  pt: 'Como funciona o programa de pontos?',
                  de: 'Wie funktioniert das Punkteprogramm?',
                  hi: 'पॉइंट्स प्रोग्राम कैसे काम करता है?',
                })}
              </span>
              <ChevronDown
                className={`w-3.5 h-3.5 text-amber-600 dark:text-amber-400 transition-transform duration-200 ${
                  showProgramDetails ? 'rotate-180' : ''
                }`}
              />
            </button>
            {showProgramDetails && (
              <p className="mt-3 text-xs sm:text-sm text-slate-600 dark:text-zinc-300 font-body max-w-2xl mx-auto leading-relaxed">
                {pickLang(lang, {
                  ar: `كل زيارة يتم تأكيد حضورها تمنحك 1 نقطة لكل ${loyaltyConfig.madPerPoint} MAD (أو قيمة الخدمة المحددة)، وكل ${loyaltyConfig.pointsPerMad} نقط = 1 MAD (50 نقطة = ${formatMADValue(computePointsCashValueMAD(50, loyaltyConfig))} MAD)، كما تُفتح مكافآت الزيارات بعد كل ${loyaltyConfig.visitMilestoneStep} زيارات مؤكدة.`,
                  fr: `Chaque visite confirmée rapporte 1 pt / ${loyaltyConfig.madPerPoint} MAD (ou valeur configurée par service), avec ${loyaltyConfig.pointsPerMad} pts = 1 MAD (50 pts = ${formatMADValue(computePointsCashValueMAD(50, loyaltyConfig))} MAD). Des paliers cadeaux se débloquent aussi toutes les ${loyaltyConfig.visitMilestoneStep} visites confirmées.`,
                  amz: `ⴽⵓ ⵜⵉⵔⵣⵉ ⵜⴰⵎⴰⴷⴷⵓⴷⵜ ⵜⵜⴰⴽⴰ 1 pt / ${loyaltyConfig.madPerPoint} MAD · ${loyaltyConfig.pointsPerMad} pts = 1 MAD (50 pts = ${formatMADValue(computePointsCashValueMAD(50, loyaltyConfig))} MAD) · ⵜⵉⵙⵎⵖⵓⵔⵉⵏ ⴽⵓ ${loyaltyConfig.visitMilestoneStep} ⵜⵉⵔⵣⵉⵡⵉⵏ.`,
                  en: `Every verified visit earns 1 pt per ${loyaltyConfig.madPerPoint} MAD (or configured per-service points), converting at ${loyaltyConfig.pointsPerMad} pts = 1 MAD (50 pts = ${formatMADValue(computePointsCashValueMAD(50, loyaltyConfig))} MAD). Visit milestone gifts unlock every ${loyaltyConfig.visitMilestoneStep} verified visits.`,
                  es: `Cada visita verificada suma 1 pt / ${loyaltyConfig.madPerPoint} MAD (${loyaltyConfig.pointsPerMad} pts = 1 MAD; 50 pts = ${formatMADValue(computePointsCashValueMAD(50, loyaltyConfig))} MAD) y desbloquea premios cada ${loyaltyConfig.visitMilestoneStep} visitas confirmadas.`,
                  zh: `每次确认到店每消费 ${loyaltyConfig.madPerPoint} MAD 可获 1 分（或按服务设定），${loyaltyConfig.pointsPerMad} 分 = 1 MAD（50 分 = ${formatMADValue(computePointsCashValueMAD(50, loyaltyConfig))} MAD），每满 ${loyaltyConfig.visitMilestoneStep} 次确认到店可解锁里程碑礼遇。`,
                  pt: `Cada visita confirmada atribui 1 pt / ${loyaltyConfig.madPerPoint} MAD (${loyaltyConfig.pointsPerMad} pts = 1 MAD; 50 pts = ${formatMADValue(computePointsCashValueMAD(50, loyaltyConfig))} MAD) e desbloqueia prémios a cada ${loyaltyConfig.visitMilestoneStep} visitas.`,
                  de: `Jeder bestätigte Besuch bringt 1 Pkt. / ${loyaltyConfig.madPerPoint} MAD (${loyaltyConfig.pointsPerMad} Pkt. = 1 MAD; 50 Pkt. = ${formatMADValue(computePointsCashValueMAD(50, loyaltyConfig))} MAD) sowie Meilenstein-Prämien alle ${loyaltyConfig.visitMilestoneStep} Besuche.`,
                  hi: `प्रत्येक सत्यापित विज़िट पर ${loyaltyConfig.madPerPoint} MAD पर 1 अंक मिलता है (${loyaltyConfig.pointsPerMad} अंक = 1 MAD; 50 अंक = ${formatMADValue(computePointsCashValueMAD(50, loyaltyConfig))} MAD) और हर ${loyaltyConfig.visitMilestoneStep} विज़िट पर माइलस्टोन इनाम अनलॉक होता है।`,
                })}
              </p>
            )}
          </div>
        </div>

        {/* Client Identification / Quick Phone Lookup Bar */}
        <div className="max-w-3xl mx-auto mb-8 p-4 sm:p-5 rounded-2xl bg-white dark:bg-zinc-900/90 border border-slate-200 dark:border-zinc-800 shadow-sm">
          {isIdentified && resolvedClientIdentity ? (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-600 dark:text-emerald-400 flex items-center justify-center flex-shrink-0">
                  <UserCheck className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-black text-slate-900 dark:text-white truncate flex items-center gap-2">
                    <span>{clientDisplayName}</span>
                    {crmProfile?.isVip && (
                      <span className="text-[10px] font-black text-amber-600 dark:text-amber-400">
                        · VIP
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600 dark:text-zinc-400 font-mono tabular-nums">
                    <span dir="ltr">{resolvedClientIdentity.rawPhone}</span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {verifiedVisits}{' '}
                      {pickLang(lang, {
                        ar: 'زيارة مؤكدة',
                        fr: 'visites vérifiées',
                        amz: 'ⵜⵉⵔⵣⵉⵡⵉⵏ',
                        en: 'verified visits',
                        es: 'visitas verificadas',
                        zh: '次确认到店',
                        pt: 'visitas confirmadas',
                        de: 'bestätigte Besuche',
                        hi: 'सत्यापित विज़िट',
                      })}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400 font-bold">
                      <BidiToken className="font-mono">
                        {pointsSummary.pointsBalance} pts
                      </BidiToken>
                      <BidiToken className="font-mono text-emerald-700 dark:text-emerald-400">
                        = {formatMADValue(computePointsCashValueMAD(pointsSummary.pointsBalance, loyaltyConfig))} MAD
                      </BidiToken>
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {onOpenTrackBooking && (
                  <button
                    type="button"
                    onClick={() => {
                      const matchedPair = getRememberedVerifiedPairs().find(
                        (p) => p.phone === resolvedClientIdentity.phoneDigits
                      );
                      onOpenTrackBooking(
                        clientBookings[0]?.ticketNumber ||
                          (matchedPair ? `#${matchedPair.ticket}` : '')
                      );
                    }}
                    className="min-h-[40px] px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-zinc-800 dark:hover:bg-zinc-700 text-slate-800 dark:text-zinc-200 text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors"
                  >
                    <Ticket className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                    <span>
                      {pickLang(lang, {
                        ar: 'تذاكري',
                        fr: 'Mes Tickets',
                        amz: 'ⵉⵜⵉⴽⵉⵜⵏ ⵉⵏⵓ',
                        en: 'My Tickets',
                        es: 'Mis Tickets',
                        zh: '我的预约券',
                        pt: 'Os Meus Tickets',
                        de: 'Meine Tickets',
                        hi: 'मेरे टिकट',
                      })}
                    </span>
                  </button>
                )}
                {(manualPhone || activeClientPhone || isIdentified) && (
                  <button
                    type="button"
                    onClick={handleClearActiveClient}
                    className="min-h-[40px] px-3 py-2 rounded-xl border border-slate-200 dark:border-zinc-700 text-slate-600 dark:text-zinc-400 hover:text-red-600 dark:hover:text-red-400 text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>
                      {pickLang(lang, {
                        ar: 'تغيير الرقم',
                        fr: 'Changer',
                        amz: 'ⵙⵏⴼⵍ',
                        en: 'Switch',
                        es: 'Cambiar',
                        zh: '切换账号',
                        pt: 'Trocar',
                        de: 'Wechseln',
                        hi: 'बदलें',
                      })}
                    </span>
                  </button>
                )}
              </div>
            </div>
          ) : (
            <form onSubmit={handleLookupSubmit} className="space-y-2.5">
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                <div className="relative sm:col-span-5">
                  <Phone className="w-4 h-4 text-slate-400 absolute top-1/2 -translate-y-1/2 start-3.5 flex-shrink-0 pointer-events-none" />
                  <input
                    type="tel"
                    dir="ltr"
                    value={phoneInput}
                    onChange={(e) => {
                      setPhoneInput(e.target.value);
                      if (lookupError) setLookupError(null);
                    }}
                    placeholder={pickLang(lang, {
                      ar: 'رقم الهاتف (06...)',
                      fr: 'Téléphone (06...)',
                      amz: 'ⵜⵉⵍⵉⴼⵓⵏ (06...)',
                      en: 'Phone (06...)',
                      es: 'Teléfono (06...)',
                      zh: '手机号 (06...)',
                      pt: 'Telemóvel (06...)',
                      de: 'Telefon (06...)',
                      hi: 'फ़ोन नंबर (06...)',
                    })}
                    className={`w-full min-h-[44px] py-2.5 rounded-xl bg-slate-50 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-zinc-500 text-xs sm:text-sm font-mono focus:outline-none focus:ring-2 focus:ring-amber-500 ps-10 pe-3 ${
                      isRtl ? 'text-end' : 'text-start'
                    }`}
                  />
                </div>

                <div className="relative sm:col-span-4">
                  <Ticket className="w-4 h-4 text-slate-400 absolute top-1/2 -translate-y-1/2 start-3.5 flex-shrink-0 pointer-events-none" />
                  <input
                    type="text"
                    dir="ltr"
                    value={ticketInput}
                    onChange={(e) => {
                      setTicketInput(e.target.value);
                      if (lookupError) setLookupError(null);
                    }}
                    placeholder={pickLang(lang, {
                      ar: 'رمز التذكرة (#SB-1234)',
                      fr: 'Ticket (#SB-1234)',
                      amz: 'ⵜⵉⴽⵉ (#SB-1234)',
                      en: 'Ticket (#SB-1234)',
                      es: 'Ticket (#SB-1234)',
                      zh: '预约单号 (#SB-1234)',
                      pt: 'Ticket (#SB-1234)',
                      de: 'Ticket (#SB-1234)',
                      hi: 'टिकट कोड (#SB-1234)',
                    })}
                    className={`w-full min-h-[44px] py-2.5 rounded-xl bg-slate-50 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-zinc-500 text-xs sm:text-sm font-mono uppercase focus:outline-none focus:ring-2 focus:ring-amber-500 ps-10 pe-3 ${
                      isRtl ? 'text-end' : 'text-start'
                    }`}
                  />
                </div>

                <button
                  type="submit"
                  disabled={isSearching}
                  className="sm:col-span-3 min-h-[44px] px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-black font-black text-xs sm:text-sm inline-flex items-center justify-center gap-2 sm:whitespace-nowrap cursor-pointer disabled:opacity-60 transition-colors"
                >
                  <Award className="w-4 h-4 flex-shrink-0" />
                  <span>
                    {isSearching
                      ? '...'
                      : pickLang(lang, {
                          ar: 'عرض نقاطي',
                          fr: 'Voir mon solde',
                          amz: 'ⵥⵕ ⵜⵉⵏⵇⵇⵉⴹⵉⵏ',
                          en: 'Check Points',
                          es: 'Ver mis puntos',
                          zh: '查询积分',
                          pt: 'Ver Pontos',
                          de: 'Punkte prüfen',
                          hi: 'मेरे अंक देखें',
                        })}
                  </span>
                </button>
              </div>

              {lookupError && (
                <p className="text-xs font-semibold text-red-600 dark:text-red-400">
                  {lookupError}
                </p>
              )}
            </form>
          )}
        </div>

        {/* Main 2-Column Interactive Loyalty Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          {/* Left Column (7 cols): Live Circular Progress Ring + Free Haircut Tracker + Booking State Telemetry */}
          <div className="lg:col-span-7 flex flex-col gap-5">
            {/* Circular Progress Card linked to live Firebase state */}
            <LoyaltyProgressCard
              clientName={isIdentified ? clientDisplayName : undefined}
              clientPhone={isIdentified ? resolvedClientIdentity?.rawPhone : undefined}
              crmProfile={crmProfile}
              loyaltyProgress={loyaltyProgress}
              pointsSummary={pointsSummary}
              lang={lang}
            />

            {/* Progressive Milestone Ladder (5, 10, 15, 20 Confirmed Visits) + Live Upcoming Booking Sync */}
            <div className="p-5 rounded-2xl bg-white dark:bg-zinc-900/90 border border-slate-200 dark:border-zinc-800 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-600 dark:text-amber-400 flex items-center justify-center flex-shrink-0">
                    <Gift className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-sm font-black text-slate-900 dark:text-white truncate">
                      {pickLang(lang, {
                        ar: 'مراحل مكافآت الزيارات المؤكدة (بدءاً من 5 زيارات)',
                        fr: 'Paliers de Récompenses (dès 5 visites confirmées)',
                        amz: 'ⵜⵉⵙⵎⵖⵓⵔⵉⵏ ⵏ ⵜⵉⵔⵣⵉⵡⵉⵏ (ⵙⴳ 5 ⵜⵉⵔⵣⵉⵡⵉⵏ)',
                        en: 'Progressive Visit Milestones (Starting at 5 Visits)',
                        es: 'Premios Progresivos (desde 5 visitas verificadas)',
                        zh: '确认到店阶梯礼遇（满 5 次起）',
                        pt: 'Marcos de Visitas Progressivos (a partir de 5 visitas)',
                        de: 'Stufenweise Besuchs-Prämien (ab 5 Besuchen)',
                        hi: 'प्रगतिशील विज़िट माइलस्टोन (5 विज़िट से शुरू)',
                      })}
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-zinc-400">
                      {loyaltyProgress.justUnlockedRewardTitle
                        ? pickLang(lang, {
                            ar: `مبروك! مكافأة مفتوحة الآن: ${loyaltyProgress.justUnlockedRewardTitle}`,
                            fr: `Félicitations ! Récompense débloquée : ${loyaltyProgress.justUnlockedRewardTitle}`,
                            amz: `ⵜⴰⵙⵎⵖⵓⵔⵜ ⵉⵕⵥⵎⵏ : ${loyaltyProgress.justUnlockedRewardTitle}`,
                            en: `Unlocked now: ${loyaltyProgress.justUnlockedRewardTitle}`,
                            es: `Desbloqueado ahora: ${loyaltyProgress.justUnlockedRewardTitle}`,
                            zh: `恭喜！已解锁礼遇：${loyaltyProgress.justUnlockedRewardTitle}`,
                            pt: `Desbloqueado agora: ${loyaltyProgress.justUnlockedRewardTitle}`,
                            de: `Jetzt freigeschaltet: ${loyaltyProgress.justUnlockedRewardTitle}`,
                            hi: `अभी अनलॉक हुआ: ${loyaltyProgress.justUnlockedRewardTitle}`,
                          })
                        : pickLang(lang, {
                            ar: `متبقي ${loyaltyProgress.visitsRemaining} ${loyaltyProgress.visitsRemaining === 1 ? 'زيارة مؤكدة' : 'زيارات مؤكدة'} للوصول إلى ${loyaltyProgress.nextMilestone} (${loyaltyProgress.nextRewardTitle})`,
                            fr: `Plus que ${loyaltyProgress.visitsRemaining} visite${loyaltyProgress.visitsRemaining > 1 ? 's' : ''} avant le palier ${loyaltyProgress.nextMilestone} (${loyaltyProgress.nextRewardTitle})`,
                            amz: `ⵉⵖⴰⵎⴰ ${loyaltyProgress.visitsRemaining} ⵉ ${loyaltyProgress.nextMilestone} (${loyaltyProgress.nextRewardTitle})`,
                            en: `${loyaltyProgress.visitsRemaining} verified visit${loyaltyProgress.visitsRemaining > 1 ? 's' : ''} left until #${loyaltyProgress.nextMilestone} (${loyaltyProgress.nextRewardTitle})`,
                            es: `Faltan ${loyaltyProgress.visitsRemaining} visita${loyaltyProgress.visitsRemaining > 1 ? 's' : ''} para el nivel ${loyaltyProgress.nextMilestone}`,
                            zh: `再有 ${loyaltyProgress.visitsRemaining} 次确认到店即可达到第 ${loyaltyProgress.nextMilestone} 阶（${loyaltyProgress.nextRewardTitle}）`,
                            pt: `Faltam ${loyaltyProgress.visitsRemaining} visita(s) para o nível ${loyaltyProgress.nextMilestone} (${loyaltyProgress.nextRewardTitle})`,
                            de: `Noch ${loyaltyProgress.visitsRemaining} bestätigte(r) Besuch(e) bis #${loyaltyProgress.nextMilestone} (${loyaltyProgress.nextRewardTitle})`,
                            hi: `#${loyaltyProgress.nextMilestone} (${loyaltyProgress.nextRewardTitle}) तक ${loyaltyProgress.visitsRemaining} सत्यापित विज़िट शेष`,
                          })}
                    </p>
                  </div>
                </div>

                <span className="font-mono font-black text-base text-amber-600 dark:text-amber-400 tabular-nums">
                  {verifiedVisits}/20
                </span>
              </div>

              <div className="w-full h-2.5 rounded-full bg-slate-200 dark:bg-zinc-800 overflow-hidden">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-amber-500 to-emerald-500 transition-all duration-500"
                  style={{ width: `${milestoneLadderProgressPct}%` }}
                />
              </div>

              {/* 4 Progressive Milestone Checkpoints (Collapsed Until Tapped) */}
              <div className="pt-1">
                <button
                  type="button"
                  aria-expanded={showMilestoneDetails}
                  onClick={() => setShowMilestoneDetails((prev) => !prev)}
                  className="w-full py-2 px-3 rounded-xl bg-slate-50 dark:bg-zinc-950/70 border border-slate-200 dark:border-zinc-800 flex items-center justify-between gap-2 text-xs font-bold text-slate-700 dark:text-zinc-300 hover:border-amber-500/40 transition-colors cursor-pointer"
                >
                  <span>
                    {pickLang(lang, {
                      ar: 'تفاصيل مراحل المكافآت (5–20 زيارة)',
                      fr: 'Détails des paliers (5–20 visites)',
                      amz: 'ⵉⴼⵔⵓⵔⵉⵜⵏ ⵏ ⵜⵙⵎⵖⵓⵔⵉⵏ (5–20)',
                      en: 'Milestone Reward Details (5–20 visits)',
                      es: 'Detalles de niveles (5–20 visitas)',
                      zh: '阶梯奖励详情（5–20 次到店）',
                      pt: 'Detalhes dos prémios (5–20 visitas)',
                      de: 'Details zu Prämien-Stufen (5–20 Besuche)',
                      hi: 'माइलस्टोन रिवॉर्ड विवरण (5–20 विज़िट)',
                    })}
                  </span>
                  <ChevronDown
                    className={`w-3.5 h-3.5 text-amber-600 dark:text-amber-400 flex-shrink-0 transition-transform duration-200 ${
                      showMilestoneDetails ? 'rotate-180' : ''
                    }`}
                  />
                </button>

                {showMilestoneDetails && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 pt-2.5">
                    {milestoneCards.map((m) => {
                      const Icon = m.icon;
                      const unlocked = verifiedVisits >= m.visits;
                      return (
                        <div
                          key={m.visits}
                          className={`p-3 rounded-xl border text-xs transition-colors ${
                            unlocked
                              ? 'bg-emerald-50 dark:bg-emerald-950/25 border-emerald-300 dark:border-emerald-500/40'
                              : 'bg-slate-50 dark:bg-zinc-950/70 border-slate-200 dark:border-zinc-800'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1 mb-1">
                            <span className="font-mono font-black text-slate-700 dark:text-zinc-300 tabular-nums">
                              {m.visits}{' '}
                              {pickLang(lang, {
                                ar: 'زيارات',
                                fr: 'visites',
                                amz: 'ⵜⵉⵔⵣⵉⵡⵉⵏ',
                                en: 'visits',
                                es: 'visitas',
                                zh: '次',
                                pt: 'visitas',
                                de: 'Besuche',
                                hi: 'विज़िट',
                              })}
                            </span>
                            {unlocked ? (
                              <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                            ) : (
                              <Icon className="w-4 h-4 text-amber-500" />
                            )}
                          </div>
                          <div className="font-bold text-slate-900 dark:text-white leading-snug">
                            {m.title}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5 tabular-nums">
                            {m.subtitle}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Integrated Live Bookings Status Notice */}
              {isIdentified && (
                <div className="pt-3 border-t border-slate-200 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-zinc-400">
                  <div className="flex items-center gap-2">
                    <CalendarClock className="w-4 h-4 text-blue-600 dark:text-blue-400 flex-shrink-0" />
                    <span>
                      {upcomingActiveBookings.length > 0
                        ? pickLang(lang, {
                            ar: `لديك ${upcomingActiveBookings.length} موعد قادم (${upcomingActiveBookings[0].date} · ${upcomingActiveBookings[0].timeSlot === 'FLEXIBLE' ? 'أقرب وقت متاح' : upcomingActiveBookings[0].timeSlot}) سيضيف +${expectedUpcomingPoints} نقطة عند تأكيد الحضور.`,
                            fr: `${upcomingActiveBookings.length} RDV à venir (${upcomingActiveBookings[0].date}) créditera +${expectedUpcomingPoints} pts après votre visite.`,
                            amz: `ⵖⵓⵔⴽ ${upcomingActiveBookings.length} ⵏ ⵓⵙⵉⵀⵍ (${upcomingActiveBookings[0].date}) ⴰⴷ ⵢⴰⵡⵉ +${expectedUpcomingPoints} ⵜⵏⵇⵇⵉⴹⵉⵏ.`,
                            en: `${upcomingActiveBookings.length} upcoming appointment(s) (${upcomingActiveBookings[0].date}) will add +${expectedUpcomingPoints} pts upon attendance.`,
                            es: `${upcomingActiveBookings.length} cita(s) próxima(s) (${upcomingActiveBookings[0].date}) sumarán +${expectedUpcomingPoints} pts al asistir.`,
                            zh: `您有 ${upcomingActiveBookings.length} 个即将到来的预约（${upcomingActiveBookings[0].date}），到店确认后将获得 +${expectedUpcomingPoints} 积分。`,
                            pt: `Tem ${upcomingActiveBookings.length} marcação(ões) (${upcomingActiveBookings[0].date}) que somará +${expectedUpcomingPoints} pts após a visita.`,
                            de: `${upcomingActiveBookings.length} bevorstehende(r) Termin(e) (${upcomingActiveBookings[0].date}) bringt +${expectedUpcomingPoints} Pkt. nach Besuch.`,
                            hi: `आपकी ${upcomingActiveBookings.length} आगामी बुकिंग (${upcomingActiveBookings[0].date}) उपस्थिति पर +${expectedUpcomingPoints} अंक जोड़ेगी।`,
                          })
                        : pickLang(lang, {
                            ar: `الزيارات المكتملة في السجل: ${completedBookingsCount} · تُحتسب النقاط حسب خدمات كل زيارة فور تأكيد الحضور بالصالون.`,
                            fr: `${completedBookingsCount} visite(s) complétée(s) · Points crédités selon vos services dès confirmation au salon.`,
                            amz: `${completedBookingsCount} ⵏ ⵜⵉⵔⵣⴰ ⵉⵎⴷⴰⵏ · ⵜⵉⵏⵇⵇⵉⴹⵉⵏ ⵜⵜⵓⵃⵙⴰⴱⵏⵜ ⴳ ⵓⵙⴰⵍⵓⵏ.`,
                            en: `${completedBookingsCount} completed visit(s) · Service points credited upon salon check-in.`,
                            es: `${completedBookingsCount} visita(s) completada(s) · Puntos por servicio al confirmar asistencia.`,
                            zh: `已完成到店记录：${completedBookingsCount} 次 · 门店签到后将按服务项目发放积分。`,
                            pt: `${completedBookingsCount} visita(s) concluída(s) · Pontos creditados por serviço na receção.`,
                            de: `${completedBookingsCount} abgeschlossene(r) Besuch(e) · Punktegutschrift beim Check-in im Salon.`,
                            hi: `${completedBookingsCount} पूर्ण विज़िट · सैलून चेक-इन पर सेवा के अनुसार अंक दिए जाते हैं।`,
                          })}
                    </span>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Right Column (5 cols): Instant Discount Tiers + CTA */}
          <div className="lg:col-span-5 p-5 sm:p-6 rounded-2xl bg-white dark:bg-zinc-900/90 border border-slate-200 dark:border-zinc-800 flex flex-col justify-between gap-5">
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2 border-b border-slate-200 dark:border-zinc-800 pb-3">
                <div className="flex items-center gap-2 min-w-0">
                  <Coins className="w-5 h-5 text-amber-500 flex-shrink-0" />
                  <h3 className="text-sm sm:text-base font-black text-slate-900 dark:text-white leading-snug">
                    {pickLang(lang, {
                      ar: 'مستويات الخصم الفوري بالنقاط',
                      fr: 'Paliers de Remise par Points',
                      amz: 'ⵜⵉⵙⵎⵖⵓⵔⵉⵏ ⵏ ⵜⵏⵇⵇⵉⴹⵉⵏ',
                      en: 'Instant Points Discount Tiers',
                      es: 'Niveles de Descuento por Puntos',
                      zh: '积分即时兑换等级',
                      pt: 'Níveis de Desconto por Pontos',
                      de: 'Sofort-Rabattstufen mit Punkten',
                      hi: 'तुरंत पॉइंट्स छूट स्तर',
                    })}
                  </h3>
                </div>
                <div className="text-end shrink-0 space-y-0.5">
                  <BidiToken className="font-mono font-black text-xs text-amber-700 dark:text-amber-300 block">
                    {pointsSummary.pointsBalance} pts
                  </BidiToken>
                  <BidiToken className="font-mono font-bold text-[10px] text-emerald-700 dark:text-emerald-400 block">
                    = {formatMADValue(computePointsCashValueMAD(pointsSummary.pointsBalance, loyaltyConfig))} MAD
                  </BidiToken>
                </div>
              </div>

              <div className="px-3 py-2 rounded-xl bg-amber-50/70 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-500/30 text-[11px] text-amber-900 dark:text-amber-200 flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5 font-bold">
                  <span>{pickLang(lang, { ar: 'الكسب:', fr: 'Gain :', en: 'Earn:' })}</span>
                  <BidiToken className="font-mono">{`1 pt / ${loyaltyConfig.madPerPoint} MAD`}</BidiToken>
                  <span aria-hidden="true">·</span>
                  <span>{pickLang(lang, { ar: 'التحويل:', fr: 'Taux :', en: 'Rate:' })}</span>
                  <BidiToken className="font-mono">{`${loyaltyConfig.pointsPerMad} pts = 1 MAD`}</BidiToken>
                </div>
                <div className="flex items-center gap-1 text-[10px]">
                  <span>{pickLang(lang, { ar: 'الحد:', fr: 'Max :', en: 'Max:' })}</span>
                  <BidiToken className="font-mono font-bold">
                    {`${loyaltyConfig.maxDiscountPerTicketMAD} MAD`}
                  </BidiToken>
                </div>
              </div>

              <div className="space-y-3">
                {effectiveTiers.map((tier) => {
                  const pct = Math.min(
                    100,
                    Math.round((pointsSummary.pointsBalance / Math.max(1, tier.pointsCost)) * 100)
                  );
                  const remaining = Math.max(0, tier.pointsCost - pointsSummary.pointsBalance);
                  const canRedeem = isIdentified && pointsSummary.pointsBalance >= tier.pointsCost;

                  const isTierExpanded = Boolean(expandedTierIds[tier.id]);

                  return (
                    <div
                      key={tier.id}
                      className={`p-3.5 rounded-xl border transition-colors space-y-2 ${
                        canRedeem
                          ? 'bg-emerald-50/80 dark:bg-emerald-950/25 border-emerald-300 dark:border-emerald-500/40'
                          : 'bg-slate-50 dark:bg-zinc-950/70 border-slate-200 dark:border-zinc-800'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <button
                          type="button"
                          aria-expanded={isTierExpanded}
                          onClick={() =>
                            setExpandedTierIds((prev) => ({
                              ...prev,
                              [tier.id]: !prev[tier.id],
                            }))
                          }
                          className="min-w-0 flex items-center gap-1.5 text-start cursor-pointer"
                        >
                          <span className="text-xs sm:text-sm font-black text-slate-900 dark:text-white truncate">
                            {pickLang(lang, tier.label)}
                          </span>
                          <ChevronDown
                            className={`w-3.5 h-3.5 text-slate-400 flex-shrink-0 transition-transform duration-200 ${
                              isTierExpanded ? 'rotate-180' : ''
                            }`}
                          />
                        </button>

                        {canRedeem ? (
                          <button
                            type="button"
                            disabled={redeemingTierId !== null}
                            onClick={() =>
                              handleRedeemTier({
                                id: tier.id,
                                pointsCost: tier.pointsCost,
                                discountMAD: tier.discountMAD,
                                rewardKind: tier.rewardKind,
                                rewardTitle: pickLang(lang, tier.label),
                              })
                            }
                            className="min-h-[36px] px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 transition-colors"
                          >
                            {redeemingTierId === tier.id
                              ? '...'
                              : pickLang(lang, {
                                  ar: `استبدال (${tier.pointsCost})`,
                                  fr: `Échanger (${tier.pointsCost})`,
                                  amz: `ⵙⵏⴼⵍ (${tier.pointsCost})`,
                                  en: `Redeem (${tier.pointsCost})`,
                                  es: `Canjear (${tier.pointsCost})`,
                                  zh: `兑换 (${tier.pointsCost})`,
                                  pt: `Resgatar (${tier.pointsCost})`,
                                  de: `Einlösen (${tier.pointsCost})`,
                                  hi: `रिडीम (${tier.pointsCost})`,
                                })}
                          </button>
                        ) : (
                          <BidiToken className="font-mono font-black text-xs text-amber-700 dark:text-amber-300 whitespace-nowrap">
                            {tier.pointsCost} pts
                          </BidiToken>
                        )}
                      </div>

                      {isTierExpanded && (
                        <div className="pt-2 border-t border-slate-200/80 dark:border-zinc-800 space-y-2">
                          <div className="text-[11px] text-slate-500 dark:text-zinc-400">
                            {pickLang(lang, tier.description)}
                          </div>

                          <div className="w-full h-1.5 rounded-full bg-slate-200 dark:bg-zinc-800 overflow-hidden">
                            <div
                              className={`h-full rounded-full transition-all duration-500 ${
                                canRedeem ? 'bg-emerald-500' : 'bg-amber-500'
                              }`}
                              style={{ width: `${pct}%` }}
                            />
                          </div>

                          <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums">
                            <span>
                              {remaining === 0
                                ? pickLang(lang, {
                                    ar: 'جاهز للاستبدال ✓',
                                    fr: 'Disponible maintenant ✓',
                                    amz: 'ⵉⵡⵊⴷ ⵖⵉⵍⴰⴷ ✓',
                                    en: 'Ready to redeem ✓',
                                    es: 'Disponible ahora ✓',
                                    zh: '立即兑换 ✓',
                                    pt: 'Disponível agora ✓',
                                    de: 'Jetzt einlösbar ✓',
                                    hi: 'अभी उपलब्ध ✓',
                                  })
                                : pickLang(lang, {
                                    ar: `متبقي ${remaining} نقطة`,
                                    fr: `Encore ${remaining} pts`,
                                    amz: `ⵉⵖⴰⵎⴰ ${remaining} pts`,
                                    en: `${remaining} pts left`,
                                    es: `Faltan ${remaining} pts`,
                                    zh: `还差 ${remaining} 积分`,
                                    pt: `Faltam ${remaining} pts`,
                                    de: `Noch ${remaining} Pkt.`,
                                    hi: `${remaining} अंक शेष`,
                                  })}
                            </span>
                            <bdi dir="ltr" className="font-mono">{pct}%</bdi>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            <button
              type="button"
              onClick={onOpenBooking}
              className="w-full min-h-[46px] py-3 px-4 rounded-xl bg-red-600 hover:bg-red-500 text-white font-black text-xs sm:text-sm inline-flex items-center justify-center gap-2 shadow-md shadow-red-600/20 active:scale-[0.99] cursor-pointer transition-all"
            >
              <Scissors className="w-4 h-4 flex-shrink-0" />
              <span className="leading-tight text-center">
                {pickLang(lang, {
                  ar: 'احجز موعدك الآن واجمع نقاط الولاء',
                  fr: 'Réserver maintenant & cumuler des points',
                  amz: 'ⵃⵊⵣ ⴰⵙⵉⵀⵍ ⵏⵏⴽ ⵙ ⵜⵏⵇⵇⵉⴹⵉⵏ',
                  en: 'Book Now & Earn Loyalty Points',
                  es: 'Reserva ahora y gana puntos',
                  zh: '立即预约并赚取会员积分',
                  pt: 'Reserve Agora e Ganhe Pontos',
                  de: 'Jetzt buchen & Treuepunkte sammeln',
                  hi: 'अभी बुक करें और लॉयल्टी अंक पाएं',
                })}
              </span>
            </button>
          </div>
        </div>

        {/* Transparent Points Earned per Service Table */}
        <div className="mt-6 p-4 sm:p-5 rounded-2xl bg-white dark:bg-zinc-900/90 border border-slate-200 dark:border-zinc-800 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
                <Coins className="w-4 h-4 text-amber-500" />
                <span>
                  {pickLang(lang, {
                    ar: 'النقط المكتسبة لكل خدمة',
                    fr: 'Points gagnés par service',
                    en: 'Points Earned per Service',
                  })}
                </span>
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-zinc-400 flex flex-wrap items-center gap-1.5 mt-0.5">
                <span>
                  {pickLang(lang, {
                    ar: 'تحويل شفاف:',
                    fr: 'Taux clair :',
                    en: 'Transparent rate:',
                  })}
                </span>
                <BidiToken className="font-mono font-bold text-slate-700 dark:text-zinc-200">
                  {`${loyaltyConfig.pointsPerMad} pts = 1 MAD`}
                </BidiToken>
                <span aria-hidden="true">·</span>
                <BidiToken className="font-mono text-emerald-700 dark:text-emerald-400 font-bold">
                  {`50 pts = ${formatMADValue(computePointsCashValueMAD(50, loyaltyConfig))} MAD`}
                </BidiToken>
                <span aria-hidden="true">·</span>
                <BidiToken className="font-mono text-emerald-700 dark:text-emerald-400 font-bold">
                  {`100 pts = ${formatMADValue(computePointsCashValueMAD(100, loyaltyConfig))} MAD`}
                </BidiToken>
              </p>
            </div>
            <span className="text-[11px] font-bold px-2.5 py-1 rounded-lg bg-stone-100 dark:bg-zinc-800 text-stone-700 dark:text-zinc-300">
              {loyaltyConfig.allowStackingMilestoneAndPoints
                ? pickLang(lang, {
                    ar: '✓ يمكن الجمع بين هدية الزيارات وخصم النقط',
                    fr: '✓ Cumul visites + points autorisé',
                    en: '✓ Visit gift + points discount can stack',
                  })
                : pickLang(lang, {
                    ar: 'مكافأة الزيارات وخصم النقط منفصلان (لا يُجمعان معاً)',
                    fr: 'Paliers visites et remise points non cumulables',
                    en: 'Visit gift & points discount do not stack',
                  })}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {visibleServices.map((srv) => {
              const realPrice = getRealServicePriceMAD(srv.id, resolvedServicePrices.priceMap);
              const pts =
                realPrice !== null
                  ? getServiceLoyaltyPoints(srv.id, realPrice, loyaltyConfig)
                  : null;
              const valMAD =
                pts !== null
                  ? formatMADValue(computePointsCashValueMAD(pts, loyaltyConfig))
                  : null;
              const redeemCostPts =
                realPrice !== null
                  ? Math.round(realPrice * Math.max(1, Number(loyaltyConfig.pointsPerMad) || 10))
                  : null;
              return (
                <div
                  key={srv.id}
                  className="px-3 py-2.5 rounded-xl bg-stone-50 dark:bg-zinc-950/70 border border-stone-200 dark:border-zinc-800 flex items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="font-bold text-slate-900 dark:text-white truncate">
                      {srv.name[lang] || srv.name.ar || srv.name.fr}
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
                      <BidiToken className="font-mono font-bold text-slate-700 dark:text-zinc-200 px-1.5 py-0.5 rounded bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800">
                        {realPrice !== null ? `${realPrice} MAD` : '—'}
                      </BidiToken>
                      {redeemCostPts !== null && (
                        <BidiToken className="font-mono text-purple-700 dark:text-purple-300 px-1.5 py-0.5 rounded bg-purple-500/10 border border-purple-500/20">
                          {`${redeemCostPts} pts`}
                        </BidiToken>
                      )}
                    </div>
                  </div>
                  <div className="flex flex-col items-end shrink-0 gap-1">
                    <BidiToken className="px-2 py-0.5 rounded-md bg-amber-500/15 border border-amber-500/30 text-amber-800 dark:text-amber-300 font-mono font-black text-[11px]">
                      {pts !== null && pts > 0 ? `+${pts} pts` : '—'}
                    </BidiToken>
                    <BidiToken className="text-[10px] font-mono text-emerald-700 dark:text-emerald-400 font-bold">
                      {valMAD !== null && pts !== null && pts > 0 ? `≈ ${valMAD} MAD` : '—'}
                    </BidiToken>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Subscribe to Push Notifications (VAPID .env) Banner */}
        <div className="mt-6 p-4 sm:p-5 rounded-2xl bg-white dark:bg-zinc-900/90 border border-slate-200 dark:border-zinc-800 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start sm:items-center gap-3.5 min-w-0">
            <div
              className={`w-11 h-11 rounded-xl border flex items-center justify-center flex-shrink-0 ${
                pushStatus.subscribed
                  ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-600 dark:text-emerald-400'
                  : 'bg-amber-500/15 border-amber-500/35 text-amber-600 dark:text-amber-400'
              }`}
            >
              {pushStatus.subscribed ? (
                <CheckCircle2 className="w-5 h-5" />
              ) : (
                <BellRing className="w-5 h-5" />
              )}
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-black text-slate-900 dark:text-white">
                {pickLang(lang, {
                  ar: 'إشعارات المواعيد وأخبار صالون بومليك',
                  fr: 'Alertes Rendez-vous & Nouveautés du Salon',
                  amz: 'ⵉⵏⵖⵎⵉⵙⵏ ⵏ ⵉⵙⵉⵀⴰⵍⵏ ⴷ ⵓⵙⴰⵍⵓⵏ',
                  en: 'Appointment Updates & Barbershop News',
                  es: 'Alertas de Citas y Novedades del Salón',
                  zh: '预约动态与理发店通知',
                  pt: 'Atualizações de Marcações e Novidades',
                  de: 'Termin-Updates & Salon-Neuigkeiten',
                  hi: 'अपॉइंटमेंट अपडेट और सैलून समाचार',
                })}
              </h3>
              <p className="text-xs text-slate-600 dark:text-zinc-400 mt-0.5 leading-relaxed">
                {pushStatus.subscribed
                  ? pickLang(lang, {
                      ar: 'جهازك مشترك حالياً في الإشعارات الفورية لتأكيد المواعيد، تغييرات التوقيت، وعروض النقاط.',
                      fr: 'Votre navigateur est abonné aux notifications pour vos rendez-vous et les actualités du salon.',
                      amz: 'ⵜⵉⵍⵉⴼⵓⵏ ⵏⵏⴽ ⵉⵣⵎⵎⴻⵎ ⵉ ⵉⵏⵖⵎⵉⵙⵏ ⵏ ⵉⵙⵉⵀⴰⵍⵏ ⴷ ⵓⵙⴰⵍⵓⵏ.',
                      en: 'Your browser is subscribed to push notifications for bookings and Salon Boumlik news.',
                      es: 'Tu navegador está suscrito a notificaciones de citas y novedades del salón.',
                      zh: '您的浏览器已订阅即时推送，接收预约确认、改期提醒与积分优惠。',
                      pt: 'O seu navegador está subscrito às notificações de marcações e ofertas do salão.',
                      de: 'Ihr Browser erhält Push-Benachrichtigungen zu Terminen und Salon-Angeboten.',
                      hi: 'आपका ब्राउज़र बुकिंग और सैलून बौमलिक समाचारों की पुश सूचनाओं के लिए सदस्यता प्राप्त है।',
                    })
                  : pickLang(lang, {
                      ar: 'فعّل إشعارات المتصفح للتوصل الفوري بتحديثات مواعيدك، أرصدة النقاط، وأحدث أخبار وعروض الصالون.',
                      fr: 'Activez les notifications push pour suivre vos rendez-vous, points et offres exclusives.',
                      amz: 'ⵙⵙⵏⵜⵉ ⵉⵏⵖⵎⵉⵙⵏ ⵏ ⵓⵎⵙⵙⵓⵜⵍ ⵉ ⵉⵙⵉⵀⴰⵍⵏ ⴷ ⵜⵏⵇⵇⵉⴹⵉⵏ ⵏⵏⴽ.',
                      en: 'Enable browser push notifications for real-time appointment updates and barbershop offers.',
                      es: 'Activa las notificaciones push para seguir tus citas, puntos y ofertas.',
                      zh: '开启浏览器推送通知，实时掌握预约状态、积分余额与独家优惠。',
                      pt: 'Ative as notificações do navegador para acompanhar marcações, pontos e ofertas.',
                      de: 'Aktivieren Sie Browser-Benachrichtigungen für Termin-Updates, Punkte & Angebote.',
                      hi: 'रीयल-टाइम अपॉइंटमेंट अपडेट, पॉइंट्स और ऑफ़र के लिए ब्राउज़र नोटिफिकेशन चालू करें।',
                    })}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleSubscribeNotifications}
            disabled={isSubscribingPush || !pushStatus.supported}
            className={`min-h-[44px] px-4 sm:px-5 py-2.5 rounded-xl font-black text-xs sm:text-sm inline-flex items-center justify-center gap-2 sm:whitespace-nowrap shrink-0 cursor-pointer transition-all disabled:opacity-60 ${
              pushStatus.subscribed
                ? 'bg-emerald-600 hover:bg-emerald-500 text-white shadow-sm'
                : 'bg-amber-500 hover:bg-amber-400 text-black shadow-md shadow-amber-500/20'
            }`}
          >
            {pushStatus.subscribed ? (
              <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
            ) : (
              <BellRing className="w-4 h-4 flex-shrink-0" />
            )}
            <span className="leading-tight text-center">
              {isSubscribingPush
                ? '...'
                : pushStatus.subscribed
                ? pickLang(lang, {
                    ar: 'تم الاشتراك ✓ (إعادة المزامنة)',
                    fr: 'Abonné ✓',
                    amz: 'ⵉⵜⵜⵓⵣⵎⵎⴻⵎ ✓',
                    en: 'Subscribed ✓',
                    es: 'Suscrito ✓',
                    zh: '已订阅 ✓',
                    pt: 'Subscrito ✓',
                    de: 'Abonniert ✓',
                    hi: 'सदस्यता सक्रिय ✓',
                  })
                : pickLang(lang, {
                    ar: 'اشترك في الإشعارات',
                    fr: 'S’abonner aux notifications',
                    amz: 'ⵣⵎⵎⴻⵎ ⵉ ⵉⵏⵖⵎⵉⵙⵏ',
                    en: 'Subscribe to Notifications',
                    es: 'Suscribirse a notificaciones',
                    zh: '订阅通知',
                    pt: 'Subscrever Notificações',
                    de: 'Benachrichtigungen abonnieren',
                    hi: 'सूचनाएं सब्सक्राइब करें',
                  })}
            </span>
          </button>
        </div>
      </div>
    </section>
  );
};
