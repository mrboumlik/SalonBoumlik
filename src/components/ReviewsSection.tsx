import React, { useEffect, useRef, useState } from 'react';
import {
  Star,
  MessageSquarePlus,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  X,
  QrCode,
  ExternalLink,
  Users,
  Check,
  UserX,
  Sparkles,
  AlertCircle,
} from 'lucide-react';
import confetti from 'canvas-confetti';
import { INITIAL_REVIEWS, SERVICES, SALON_INFO } from '../data/barbershopData';
import { AppointmentBooking, CustomerReview } from '../types';
import { useLanguage } from '../context/LanguageContext';
import { useSalonProfileSettings } from '../utils/salonSettingsStore';
import { getMergedBarbers, useBarberProfiles } from '../utils/barberProfileStore';
import { useBarberRoster } from '../utils/barberRosterStore';
import { submitBarberReview, useFirestoreReviews } from '../utils/reviewsStore';
import {
  getAllBookings,
  normalizeMoroccanPhoneDigits,
  subscribeToBookings,
} from '../utils/bookingStore';
import {
  getRememberedClientName,
  getRememberedTickets,
  getRememberedVerifiedPairs,
} from '../utils/clientReminderWatcher';
import { pickLang } from '../utils/i18n';
import { ModalPortal } from './ModalPortal';

function findBookingClientNameFromDevice(bookingsList: AppointmentBooking[]): {
  name: string;
  ticketNumber?: string;
} {
  const verifiedPairs = getRememberedVerifiedPairs();
  const rememberedTickets = getRememberedTickets().map((t) =>
    t.trim().toUpperCase().replace(/^#/, '')
  );

  if (bookingsList.length > 0 && (verifiedPairs.length > 0 || rememberedTickets.length > 0)) {
    const matching = bookingsList.filter((b) => {
      const bName = String(b.clientName || '').trim();
      if (!bName || bName.toLowerCase() === 'client') return false;
      const cleanTicket = String(b.ticketNumber || '')
        .trim()
        .toUpperCase()
        .replace(/^#/, '');
      const cleanPhone = normalizeMoroccanPhoneDigits(b.clientPhone || '');
      const pairMatch =
        cleanTicket.length >= 4 &&
        cleanPhone.length >= 9 &&
        verifiedPairs.some((p) => p.ticket === cleanTicket && p.phone === cleanPhone);
      const ticketMatch = cleanTicket.length >= 4 && rememberedTickets.includes(cleanTicket);
      return pairMatch || ticketMatch;
    });

    if (matching.length > 0) {
      const activePriority = matching.find(
        (b) =>
          b.status === 'confirmed' ||
          b.status === 'pending' ||
          b.status === 'flexible_pending' ||
          b.status === 'rescheduled'
      );
      const chosen = activePriority || matching[0];
      return {
        name: chosen.clientName.trim(),
        ticketNumber: chosen.ticketNumber,
      };
    }
  }

  const storedName = getRememberedClientName();
  if (storedName) {
    return { name: storedName };
  }
  return { name: '' };
}

export const ReviewsSection: React.FC = () => {
  const { lang, isRtl } = useLanguage();
  const salonSettings = useSalonProfileSettings();
  const barberRoster = useBarberRoster();
  const barberProfiles = useBarberProfiles();
  const mergedBarbers = React.useMemo(
    () => getMergedBarbers(barberProfiles, barberRoster),
    [barberProfiles, barberRoster]
  );
  const { reviews: firestoreReviews, isLoading: isReviewsLoading } = useFirestoreReviews();
  const carouselRef = useRef<HTMLDivElement>(null);
  const [activeSlideIndex, setActiveSlideIndex] = useState(0);

  const [offlineFallbackReviews, setOfflineFallbackReviews] = useState<CustomerReview[]>([]);

  const reviews: CustomerReview[] = React.useMemo(() => {
    if (!isReviewsLoading) {
      if (firestoreReviews.length > 0) {
        const syncedIds = new Set(firestoreReviews.map((r) => r.id));
        const pendingLocal = offlineFallbackReviews.filter((r) => !syncedIds.has(r.id));
        return [...pendingLocal, ...firestoreReviews];
      }
      return offlineFallbackReviews;
    }
    return [...offlineFallbackReviews, ...INITIAL_REVIEWS];
  }, [firestoreReviews, isReviewsLoading, offlineFallbackReviews]);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isQrModalOpen, setIsQrModalOpen] = useState(false);
  const [filterRating, setFilterRating] = useState<number | 'all'>('all');

  // Form states (multi-barber + optional anonymous + booking auto-fill)
  const [selectedBarberIds, setSelectedBarberIds] = useState<string[]>(() => [
    mergedBarbers[0]?.id || 'hassan',
  ]);
  const [author, setAuthor] = useState('');
  const [isAnonymous, setIsAnonymous] = useState(false);
  const [autoFilledFromBooking, setAutoFilledFromBooking] = useState<{
    name: string;
    ticketNumber?: string;
  } | null>(null);
  const userEditedAuthorRef = useRef(false);
  const [city, setCity] = useState('');
  const [serviceName] = useState('');
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [successMessage, setSuccessMessage] = useState(false);

  // Keep selectedBarberIds valid whenever roster updates
  useEffect(() => {
    if (mergedBarbers.length === 0) return;
    setSelectedBarberIds((prev) => {
      const validIds = new Set(mergedBarbers.map((b) => b.id));
      const kept = prev.filter((id) => validIds.has(id));
      return kept.length > 0 ? kept : [mergedBarbers[0].id];
    });
  }, [mergedBarbers]);

  // Auto-fill client name from active/existing booking stored on device when modal opens
  useEffect(() => {
    if (!isModalOpen) {
      userEditedAuthorRef.current = false;
      setSubmitError(null);
      return;
    }

    const applyAutoFill = (bookingsList: AppointmentBooking[]) => {
      if (userEditedAuthorRef.current || isAnonymous) return;
      const found = findBookingClientNameFromDevice(bookingsList);
      if (found.name) {
        setAutoFilledFromBooking(found);
        setAuthor((prev) => (prev.trim() ? prev : found.name));
      }
    };

    applyAutoFill(getAllBookings());

    const hasHints =
      getRememberedVerifiedPairs().length > 0 || getRememberedTickets().length > 0;
    if (!hasHints) return;

    const unsub = subscribeToBookings((live) => {
      applyAutoFill(live);
    });
    return () => {
      unsub();
    };
  }, [isModalOpen, isAnonymous]);

  const isAllBarbersSelected =
    mergedBarbers.length > 0 &&
    mergedBarbers.every((b) => selectedBarberIds.includes(b.id));

  const handleToggleAllBarbers = () => {
    if (mergedBarbers.length === 0) return;
    if (isAllBarbersSelected) {
      setSelectedBarberIds([mergedBarbers[0].id]);
    } else {
      setSelectedBarberIds(mergedBarbers.map((b) => b.id));
    }
  };

  const handleToggleBarberId = (barberId: string) => {
    setSelectedBarberIds((prev) => {
      if (prev.includes(barberId)) {
        if (prev.length <= 1) return prev;
        return prev.filter((id) => id !== barberId);
      }
      return [...prev, barberId];
    });
  };

  const handleToggleAnonymous = () => {
    setIsAnonymous((prev) => {
      const next = !prev;
      userEditedAuthorRef.current = true;
      if (next) {
        setAuthor('');
      } else if (autoFilledFromBooking?.name) {
        setAuthor(autoFilledFromBooking.name);
      }
      return next;
    });
  };

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!comment.trim() || isSubmitting) return;

    setSubmitError(null);
    setIsSubmitting(true);

    const postAsAnonymous = isAnonymous || !author.trim();

    try {
      const saved = await submitBarberReview({
        barberIds: selectedBarberIds,
        allBarbers: isAllBarbersSelected,
        isAnonymous: postAsAnonymous,
        author: postAsAnonymous ? 'بدون اسم' : author.trim(),
        city: city.trim() || 'Taroudant',
        serviceName: serviceName || SERVICES[0].name[lang] || SERVICES[0].name.fr,
        rating,
        comment: comment.trim(),
        dateLabel: pickLang(lang, {
          fr: "À l'instant",
          ar: 'الآن',
          en: 'Just now',
          amz: 'ⵖⵉⵍⴰⴷ',
          es: 'Ahora mismo',
          zh: '刚刚',
          pt: 'Agora mesmo',
          de: 'Gerade eben',
          hi: 'अभी-अभी',
        }),
      });

      setOfflineFallbackReviews((prev) => [
        saved,
        ...prev.filter((r) => r.id !== saved.id),
      ]);
      setSuccessMessage(true);

      try {
        confetti({
          particleCount: 50,
          spread: 60,
          origin: { y: 0.6 },
          colors: ['#ef4444', '#ffffff', '#2563eb', '#f59e0b'],
        });
      } catch {
        // ignore
      }

      setTimeout(() => {
        setSuccessMessage(false);
        setIsModalOpen(false);
        setAuthor('');
        setIsAnonymous(false);
        setAutoFilledFromBooking(null);
        userEditedAuthorRef.current = false;
        setComment('');
        setCity('');
      }, 1500);
    } catch (err) {
      console.error('Failed to submit review to Firestore:', err);
      setSubmitError(
        pickLang(lang, {
          ar: 'تعذر إرسال التقييم حالياً، يرجى المحاولة مرة أخرى.',
          fr: 'Impossible de publier votre avis pour le moment. Veuillez réessayer.',
          amz: 'ⵓⵔ ⵉⵣⵎⵉⵔ ⴰⴷ ⵢⴰⵣⵏ ⵜⴰⵏⵏⴰⵢⵜ ⵖⵉⵍⴰⴷ. ⴰⵔⵎ ⵜⵉⴽⴽⵍⵜ ⵢⴰⴹⵏ.',
          en: 'Unable to publish your review right now. Please try again.',
          es: 'No se pudo publicar tu reseña ahora. Inténtalo de nuevo.',
          zh: '暂时无法提交评价，请稍后重试。',
          pt: 'Não foi possível publicar a sua avaliação agora. Tente novamente.',
          de: 'Bewertung konnte derzeit nicht gesendet werden. Bitte erneut versuchen.',
          hi: 'अभी आपकी समीक्षा सबमिट नहीं हो सकी। कृपया पुनः प्रयास करें।',
        })
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const filteredReviews = reviews.filter((r) => {
    if (filterRating === 'all') return true;
    return r.rating === filterRating;
  });

  const displayedCarouselReviews = filteredReviews.slice(0, 9);

  const handleCarouselScroll = () => {
    const el = carouselRef.current;
    if (!el || displayedCarouselReviews.length === 0) return;
    const stepWidth = el.scrollWidth / displayedCarouselReviews.length;
    if (stepWidth <= 0) return;
    const rawIdx = Math.round(Math.abs(el.scrollLeft) / stepWidth);
    setActiveSlideIndex(Math.max(0, Math.min(displayedCarouselReviews.length - 1, rawIdx)));
  };

  const scrollCarouselBy = (direction: -1 | 1) => {
    const el = carouselRef.current;
    if (!el) return;
    const cardWidth = Math.max(260, el.clientWidth * 0.85);
    const delta = (isRtl ? -direction : direction) * cardWidth;
    el.scrollBy({ left: delta, behavior: 'smooth' });
  };

  const scrollToReviewSlide = (idx: number) => {
    const el = carouselRef.current;
    if (!el || displayedCarouselReviews.length === 0) return;
    const stepWidth = el.scrollWidth / displayedCarouselReviews.length;
    const targetLeft = (isRtl ? -1 : 1) * stepWidth * idx;
    el.scrollTo({ left: targetLeft, behavior: 'smooth' });
    setActiveSlideIndex(idx);
  };

  const GOOGLE_REVIEW_URL = salonSettings.googleReviewUrl;

  const ui = {
    badge: pickLang(lang, {
      fr: 'Avis Clients Vérifiés • Google Reviews',
      ar: 'تقييمات زبناء صالون بومليك على Google',
      en: 'Verified Reviews • Google 5.0 Rating',
      amz: 'ⵜⵉⵡⵍⴰⴼⵉⵏ ⵏ ⵉⵎⵣⴷⴰⵖ',
      es: 'Opiniones verificadas en Google',
      zh: 'Google 真实顾客好评 • 5.0 满分',
      pt: 'Avaliações Verificadas • Google 5.0',
      de: 'Verifizierte Bewertungen • Google 5.0',
      hi: 'सत्यापित समीक्षाएं • Google 5.0 रेटिंग',
    }),
    title: pickLang(lang, {
      fr: 'La Référence Masculine à Taroudant',
      ar: 'رأي زبنائنا وتجربتهم في الصالون',
      en: 'Rated 5.0 on Google Maps',
      amz: 'ⵜⴰⵏⵏⴰⵢⵉⵏ ⵏ ⵉⵎⵣⴷⴰⵖ',
      es: 'Valorado 5.0 en Google Maps',
      zh: '谷歌地图 5.0 满分口碑评价',
      pt: 'Classificado 5.0 no Google Maps',
      de: 'Mit 5,0 auf Google Maps bewertet',
      hi: 'Google Maps पर 5.0 रेटिंग',
    }),
    subtitle: pickLang(lang, {
      fr: 'Rejoignez plus de 200 clients satisfaits. Donnez votre avis ou scannez le QR code en salon.',
      ar: 'انضم لمئات الزبناء الراضين في تارودانت. اترك تقييمك على جوجل أو امسح رمز الاستجابة السريعة.',
      en: 'Join our community of satisfied gentlemen in Taroudant. Leave a Google Review or scan the QR Code.',
      amz: 'ⴰⵔⵎ ⵜⵉⵔⵎⵜ ⵏⵏⴽ ⴳ ⵙⴰⵍⵓⵏ ⴱⵓⵎⵍⵉⴽ ⵜⴰⵔⵓⴷⴰⵏⵜ.',
      es: 'Únete a nuestros clientes satisfechos en Taroudant. Deja tu reseña en Google o escanea el QR.',
      zh: '加入塔鲁丹特数百位满意顾客的行列，欢迎留下谷歌评价或扫码点评。',
      pt: 'Junte-se aos nossos clientes satisfeitos em Taroudant. Deixe uma avaliação no Google ou leia o QR.',
      de: 'Schließen Sie sich hunderten zufriedenen Gästen in Taroudant an. Bewerten Sie uns auf Google oder per QR.',
      hi: 'तारूदांत के संतुष्ट ग्राहकों के समुदाय से जुड़ें। Google पर समीक्षा लिखें या QR स्कैन करें।',
    }),
    btnGoogle: pickLang(lang, {
      fr: 'Laisser un Avis 5 Étoiles sur Google',
      ar: 'أضف تقييمك 5 نجوم على Google',
      en: 'Leave a 5-Star Review on Google',
      amz: 'ⴰⵔⵔⴰ ⵜⴰⵏⵏⴰⵢⵜ ⴳ ⴳⵓⴳⵍ',
      es: 'Dejar reseña 5 estrellas en Google',
      zh: '前往 Google 给予五星好评',
      pt: 'Deixar avaliação 5 estrelas no Google',
      de: '5-Sterne-Bewertung auf Google abgeben',
      hi: 'Google पर 5-स्टार समीक्षा दें',
    }),
    btnQr: pickLang(lang, {
      fr: 'Scanner le QR Code Google',
      ar: 'مسح رمز الاستجابة السريعة QR',
      en: 'Scan QR Review Code',
      amz: 'ⵙⴽⴰⵏⵉ QR Code',
      es: 'Escanear código QR de Google',
      zh: '扫描评价二维码',
      pt: 'Ler QR Code Google',
      de: 'Google-QR-Code scannen',
      hi: 'QR समीक्षा कोड स्कैन करें',
    }),
    btnLocal: pickLang(lang, {
      fr: 'Écrire un Commentaire Direct',
      ar: 'كتابة تعليق مباشر في الموقع',
      en: 'Write On-Site Review',
      amz: 'ⴰⵔⵔⴰ ⵜⴰⵏⵏⴰⵢⵜ ⴳ ⵓⵙⵉⵜ',
      es: 'Escribir reseña en la web',
      zh: '直接在网站写评价',
      pt: 'Escrever avaliação no site',
      de: 'Direkte Bewertung schreiben',
      hi: 'वेबसाइट पर सीधी समीक्षा लिखें',
    }),
  };

  const resolveReviewBarberDisplay = (rev: CustomerReview): string => {
    if (rev.allBarbers || rev.barberId === 'all') {
      return pickLang(lang, {
        ar: 'جميع الحلاقين',
        fr: 'Tous les barbiers',
        amz: 'ⴰⴽⴽⵯ ⵉⵎⴽⵔⴰⴹⵏ',
        en: 'All Barbers',
        es: 'Todos los barberos',
        zh: '全体理发师',
        pt: 'Todos os barbeiros',
        de: 'Alle Barbiere',
        hi: 'सभी नाई',
      });
    }
    if (Array.isArray(rev.barberIds) && rev.barberIds.length > 1) {
      const names = rev.barberIds.map((id, idx) => {
        const found = mergedBarbers.find((b) => b.id === id);
        if (found) return (found.name[lang] || found.name.fr).split(' ')[0];
        const fallback = rev.barberNames?.[idx] || id;
        return fallback.split(' ')[0];
      });
      return names.join(' · ');
    }
    if (rev.barberId) {
      const found = mergedBarbers.find((b) => b.id === rev.barberId);
      if (found) return (found.name[lang] || found.name.fr).split(' ')[0];
    }
    return rev.barberName ? rev.barberName.split(' ')[0] : '';
  };

  return (
    <section
      id="reviews"
      className="py-16 sm:py-24 bg-slate-50 dark:bg-black text-slate-900 dark:text-white relative border-t border-slate-200 dark:border-zinc-900 transition-colors"
    >
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Header */}
        <div className="text-center max-w-3xl mx-auto mb-12">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 text-xs font-bold text-red-600 dark:text-red-400 mb-3 shadow-2xs">
            <Star className="w-3.5 h-3.5 fill-amber-500 text-amber-500 dark:fill-amber-400 dark:text-amber-400" />
            <span>{ui.badge}</span>
          </div>

          <h2 className="text-3xl sm:text-4xl md:text-5xl font-black tracking-tight text-slate-900 dark:text-white">
            {ui.title}
          </h2>

          <p className="mt-3 text-sm sm:text-base text-slate-600 dark:text-zinc-400">
            {ui.subtitle}
          </p>
        </div>

        {/* Realistic Google Reviews Widget Showcase Card */}
        <div className="max-w-4xl mx-auto mb-12 p-6 sm:p-8 rounded-2xl bg-white dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 shadow-xl dark:shadow-2xl">
          <div className="flex flex-col md:flex-row items-center justify-between gap-6 pb-6 border-b border-slate-200 dark:border-zinc-800">
            {/* Google Rating Big Metric */}
            <div className="flex items-center gap-4 text-start">
              <div className="w-16 h-16 rounded-2xl bg-white border border-slate-200 dark:border-transparent p-2.5 flex items-center justify-center flex-shrink-0 shadow-md">
                <svg viewBox="0 0 24 24" className="w-full h-full">
                  <path
                    fill="#4285F4"
                    d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
                  />
                </svg>
              </div>

              <div>
                <div className="flex items-center gap-2">
                  <bdi dir="ltr" className="text-3xl sm:text-4xl font-black text-slate-900 dark:text-white font-mono tabular-nums">
                    5.0
                  </bdi>
                  <div className="flex text-amber-500 dark:text-amber-400">
                    {[...Array(5)].map((_, i) => (
                      <Star
                        key={i}
                        className="w-5 h-5 fill-amber-500 dark:fill-amber-400 flex-shrink-0"
                      />
                    ))}
                  </div>
                </div>
                <p className="text-xs text-slate-600 dark:text-zinc-400 font-medium mt-0.5">
                  {pickLang(lang, {
                    ar: 'التقييم الرسمي في Google Maps • صالون بومليك تارودانت',
                    fr: 'Note d’excellence sur Google Maps • Salon Boumlik Taroudant',
                    amz: 'ⵜⴰⵏⵏⴰⵢⵜ ⵜⴰⵎⴰⴷⴷⵓⴷⵜ ⴳ Google Maps • Salon Boumlik',
                    en: 'Official Google Maps Rating • Salon Boumlik Taroudant',
                    es: 'Calificación oficial en Google Maps • Salon Boumlik Taroudant',
                    zh: 'Google 地图官方评分 • 塔鲁丹特 Salon Boumlik',
                    pt: 'Classificação oficial no Google Maps • Salon Boumlik Taroudant',
                    de: 'Offizielle Google-Maps-Bewertung • Salon Boumlik Taroudant',
                    hi: 'आधिकारिक Google Maps रेटिंग • सैलून बूमलिक तारूदांत',
                  })}
                </p>
              </div>
            </div>

            {/* Quick Action Buttons for Reviews */}
            <div className="flex flex-wrap items-center justify-center md:justify-end gap-2.5">
              <a
                href={GOOGLE_REVIEW_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="py-2.5 px-4 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs flex items-center gap-2 transition-colors shadow-lg shadow-blue-600/20"
              >
                <span>{ui.btnGoogle}</span>
                <ExternalLink className="w-3.5 h-3.5 flex-shrink-0" />
              </a>

              <button
                type="button"
                onClick={() => setIsQrModalOpen(true)}
                className="py-2.5 px-3.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-zinc-900 dark:hover:bg-zinc-800 border border-slate-300 dark:border-zinc-700 text-slate-900 dark:text-white font-semibold text-xs flex items-center gap-2 transition-colors cursor-pointer"
              >
                <QrCode className="w-4 h-4 text-red-600 dark:text-red-500 flex-shrink-0" />
                <span>{ui.btnQr}</span>
              </button>

              <button
                type="button"
                onClick={() => setIsModalOpen(true)}
                className="py-2.5 px-3.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-zinc-900 dark:hover:bg-zinc-800 border border-slate-300 dark:border-zinc-700 text-slate-800 dark:text-zinc-300 hover:text-slate-950 dark:hover:text-white font-semibold text-xs flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <MessageSquarePlus className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 flex-shrink-0" />
                <span>{ui.btnLocal}</span>
              </button>
            </div>
          </div>

          {/* Rating filter pills */}
          <div className="flex items-center justify-between gap-3 pt-4 text-xs">
            <span className="text-slate-600 dark:text-zinc-400 font-medium hidden sm:inline">
              {pickLang(lang, {
                ar: 'تصفية حسب التقييم:',
                fr: 'Filtrer par note :',
                amz: 'ⵙⵜⵢ ⵙ ⵜⴰⵏⵏⴰⵢⵜ :',
                en: 'Filter by rating:',
                es: 'Filtrar por nota:',
                zh: '按评分筛选：',
                pt: 'Filtrar por avaliação:',
                de: 'Nach Bewertung filtern:',
                hi: 'रेटिंग से फ़िल्टर करें:',
              })}
            </span>
            <div className="flex items-center gap-1.5 overflow-x-auto">
              <button
                type="button"
                onClick={() => setFilterRating('all')}
                className={`px-3 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  filterRating === 'all'
                    ? 'bg-slate-900 dark:bg-zinc-800 text-white border border-slate-900 dark:border-zinc-700'
                    : 'text-slate-600 dark:text-zinc-400 hover:text-slate-950 dark:hover:text-white'
                }`}
              >
                {pickLang(lang, {
                  ar: 'الكل',
                  fr: 'Tous',
                  amz: 'ⴰⴽⴽⵯ',
                  en: 'All',
                  es: 'Todos',
                  zh: '全部',
                  pt: 'Todos',
                  de: 'Alle',
                  hi: 'सभी',
                })}{' '}
                ({reviews.length})
              </button>
              {[5, 4].map((r) => (
                <button
                  type="button"
                  key={r}
                  onClick={() => setFilterRating(r)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-semibold flex items-center gap-1 transition-colors cursor-pointer ${
                    filterRating === r
                      ? 'bg-slate-900 dark:bg-zinc-800 text-white border border-slate-900 dark:border-zinc-700'
                      : 'text-slate-600 dark:text-zinc-400 hover:text-slate-950 dark:hover:text-white'
                  }`}
                >
                  <span>{r}</span>
                  <Star className="w-3 h-3 fill-amber-500 text-amber-500 dark:fill-amber-400 dark:text-amber-400" />
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Mobile Carousel Controls */}
        {displayedCarouselReviews.length > 1 && (
          <div className="flex md:hidden items-center justify-between gap-3 max-w-6xl mx-auto mb-3 px-1">
            <span className="text-xs font-bold text-slate-600 dark:text-zinc-400">
              {pickLang(lang, {
                ar: 'اسحب لليسار أو اليمين لاستعراض الآراء',
                fr: 'Glissez pour voir les avis',
                amz: 'ⵙⵙⵓⵜⵍ ⵉ ⵜⵏⵏⴰⵢⵉⵏ',
                en: 'Swipe to browse testimonials',
                es: 'Desliza para ver opiniones',
                zh: '左右滑动查看更多评价',
                pt: 'Deslize para ver avaliações',
                de: 'Wischen für weitere Bewertungen',
                hi: 'समीक्षाएं देखने के लिए स्वाइप करें',
              })}
            </span>
            <div className="flex items-center gap-1.5" dir="ltr">
              <button
                type="button"
                onClick={() => scrollCarouselBy(-1)}
                aria-label="Previous testimonial"
                className="min-h-[38px] min-w-[38px] rounded-xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 text-slate-800 dark:text-white flex items-center justify-center shadow-2xs active:scale-95 cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="text-[11px] font-mono font-bold text-slate-700 dark:text-zinc-300 px-1.5 tabular-nums">
                {activeSlideIndex + 1}/{displayedCarouselReviews.length}
              </span>
              <button
                type="button"
                onClick={() => scrollCarouselBy(1)}
                aria-label="Next testimonial"
                className="min-h-[38px] min-w-[38px] rounded-xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 text-slate-800 dark:text-white flex items-center justify-center shadow-2xs active:scale-95 cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* Horizontal Scrollable Carousel on Mobile / Multi-Column Grid on Desktop */}
        <div
          ref={carouselRef}
          onScroll={handleCarouselScroll}
          className="flex md:grid md:grid-cols-2 lg:grid-cols-3 gap-3.5 md:gap-4 max-w-6xl mx-auto overflow-x-auto md:overflow-visible snap-x snap-mandatory scroll-smooth pb-3 md:pb-0 -mx-4 px-4 md:mx-auto md:px-0 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {displayedCarouselReviews.map((rev, idx) => {
            const isAnonReview =
              Boolean(rev.isAnonymous) || rev.author.trim() === 'بدون اسم';
            const authorName = isAnonReview
              ? pickLang(lang, {
                  ar: 'زبون (بدون اسم)',
                  fr: 'Client (Sans nom)',
                  amz: 'ⴰⵎⵣⴷⴰⵖ (ⵡⴰⵔ ⵉⵙⵎ)',
                  en: 'Client (Anonymous)',
                  es: 'Cliente (Anónimo)',
                  zh: '顾客（匿名）',
                  pt: 'Cliente (Anónimo)',
                  de: 'Kunde (Anonym)',
                  hi: 'ग्राहक (गुमनाम)',
                })
              : rev.author;
            const cityName =
              typeof rev.city === 'object' ? pickLang(lang, rev.city) : rev.city;
            const commentText =
              typeof rev.comment === 'object' ? pickLang(lang, rev.comment) : rev.comment;
            const serviceStr =
              typeof rev.serviceName === 'object'
                ? pickLang(lang, rev.serviceName)
                : rev.serviceName;
            const barberDisplay = resolveReviewBarberDisplay(rev);

            return (
              <div
                key={rev.id}
                className={`snap-start flex-shrink-0 w-[84vw] sm:w-[330px] md:w-auto p-4 sm:p-5 rounded-2xl bg-white dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 hover:border-slate-300 dark:hover:border-zinc-700 shadow-2xs transition-all flex flex-col justify-between space-y-3.5 ${
                  idx >= 6 ? 'md:hidden' : ''
                }`}
              >
                <div className="space-y-3">
                  {/* Reviewer Top Bar */}
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-8 h-8 rounded-full bg-slate-100 dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 flex items-center justify-center font-bold text-xs text-slate-900 dark:text-white flex-shrink-0">
                        {isAnonReview ? (
                          <UserX className="w-3.5 h-3.5 text-slate-500 dark:text-zinc-400" />
                        ) : (
                          authorName.charAt(0)
                        )}
                      </div>
                      <div className="min-w-0">
                        <h4 className="font-bold text-slate-900 dark:text-white text-xs truncate">
                          {authorName}
                        </h4>
                        <span className="text-[10px] text-slate-500 dark:text-zinc-400 truncate block">
                          {cityName}
                        </span>
                      </div>
                    </div>

                    <div className="flex text-amber-500 dark:text-amber-400 flex-shrink-0">
                      {[...Array(rev.rating)].map((_, i) => (
                        <Star
                          key={i}
                          className="w-3 h-3 fill-amber-500 dark:fill-amber-400"
                        />
                      ))}
                    </div>
                  </div>

                  {/* Comment */}
                  <p className="text-xs text-slate-700 dark:text-zinc-300 leading-relaxed italic line-clamp-4 md:line-clamp-none">
                    "{commentText}"
                  </p>
                </div>

                {/* Service Tag & Verification */}
                <div className="pt-2 border-t border-slate-200 dark:border-zinc-900 flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-zinc-400">
                  <span className="text-slate-700 dark:text-zinc-300 font-medium truncate">
                    {barberDisplay ? `${barberDisplay} · ` : ''}
                    {serviceStr}
                  </span>
                  <span className="flex items-center gap-1 text-emerald-700 dark:text-emerald-400 text-[10px] font-semibold flex-shrink-0">
                    <CheckCircle2 className="w-3 h-3" />
                    <span>
                      {pickLang(lang, {
                        ar: 'تقييم موثق',
                        fr: 'Avis vérifié',
                        amz: 'ⵜⴰⵏⵏⴰⵢⵜ ⵉⵜⵜⵓⵙⵙⴷⴰⵏ',
                        en: 'Verified Review',
                        es: 'Reseña verificada',
                        zh: '已验证评价',
                        pt: 'Avaliação verificada',
                        de: 'Verifizierte Bewertung',
                        hi: 'सत्यापित समीक्षा',
                      })}
                    </span>
                  </span>
                </div>
              </div>
            );
          })}
        </div>

        {/* Mobile Carousel Pagination Dots */}
        {displayedCarouselReviews.length > 1 && (
          <div
            className="flex md:hidden items-center justify-center gap-1.5 mt-3"
            aria-label="Carousel pagination"
          >
            {displayedCarouselReviews.map((rev, idx) => (
              <button
                key={rev.id}
                type="button"
                onClick={() => scrollToReviewSlide(idx)}
                aria-label={`Slide ${idx + 1}`}
                className={`h-2 rounded-full transition-all duration-200 cursor-pointer ${
                  activeSlideIndex === idx
                    ? 'w-5 bg-amber-500'
                    : 'w-2 bg-slate-300 dark:bg-zinc-700 hover:bg-slate-400'
                }`}
              />
            ))}
          </div>
        )}
      </div>

      {/* QR CODE MODAL - High Quality Google Review Code */}
      {isQrModalOpen && (
        <ModalPortal>
          <div
            dir={isRtl ? 'rtl' : 'ltr'}
            className="fixed inset-0 z-[95] overflow-y-auto flex items-center justify-center p-4 pb-24 sm:pb-6 sb-modal-backdrop"
          >
            <div className="relative w-full max-w-sm bg-white dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 rounded-3xl p-6 sm:p-8 space-y-5 text-center shadow-2xl">
              <button
                type="button"
                onClick={() => setIsQrModalOpen(false)}
                className="absolute top-4 end-4 p-1.5 rounded-lg text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-zinc-800 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>

              <div className="w-12 h-12 rounded-2xl bg-white border border-slate-200 dark:border-transparent p-2 mx-auto shadow-md">
                <svg viewBox="0 0 24 24" className="w-full h-full">
                  <path
                    fill="#4285F4"
                    d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
                  />
                </svg>
              </div>

              <div>
                <h3 className="text-lg font-black text-slate-900 dark:text-white">
                  {pickLang(lang, {
                    ar: 'امسح رمز التقييم على Google',
                    fr: 'Scannez le QR Code Google',
                    amz: 'ⵙⴽⴰⵏⵉ QR Code Google',
                    en: 'Scan the Google Review QR Code',
                    es: 'Escanea el QR de Google',
                    zh: '扫描 Google 评价二维码',
                    pt: 'Digitalize o QR Code do Google',
                    de: 'Google-Bewertungs-QR scannen',
                    hi: 'Google समीक्षा QR कोड स्कैन करें',
                  })}
                </h3>
                <p className="text-xs text-slate-600 dark:text-zinc-400 mt-1">
                  {pickLang(lang, {
                    ar: 'وجه كاميرا هاتفك مباشرة نحو الرمز لإعطاء رأيك في ثوانٍ',
                    fr: 'Ouvrez votre appareil photo pour noter Salon Boumlik en un instant',
                    amz: 'ⵕⵥⵎ ⵜⴰⴽⴰⵎⵉⵔⴰ ⵏⵏⴽ ⴰⴼⴰⴷ ⴰⴷ ⵜⴼⴽⴷ ⵜⴰⵏⵏⴰⵢⵜ ⵏⵏⴽ',
                    en: 'Point your phone camera at the code to rate Salon Boumlik in seconds',
                    es: 'Apunta tu cámara para valorar a Salon Boumlik al instante',
                    zh: '将手机摄像头对准二维码，几秒即可为 Salon Boumlik 评分',
                    pt: 'Aponte a câmara do telemóvel para avaliar o Salon Boumlik em segundos',
                    de: 'Richten Sie Ihre Kamera auf den Code, um Salon Boumlik schnell zu bewerten',
                    hi: 'कुछ ही सेकंड में Salon Boumlik को रेट करने के लिए कैमरा कोड पर रखें',
                  })}
                </p>
              </div>

              <div className="p-3 bg-white border border-slate-200 dark:border-transparent rounded-2xl mx-auto w-56 h-56 shadow-xl flex items-center justify-center">
                <img
                  src={SALON_INFO.media.qrGoogleReview}
                  alt="Google Review QR Code"
                  className="w-full h-full object-contain"
                />
              </div>

              <div className="pt-2">
                <a
                  href={GOOGLE_REVIEW_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full py-2.5 px-4 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs flex items-center justify-center gap-2 transition-colors shadow-lg"
                >
                  <span>
                    {pickLang(lang, {
                      ar: 'أو افتح الرابط المباشر',
                      fr: 'Ou Ouvrir le Lien Direct',
                      amz: 'ⵏⵖ ⵕⵥⵎ ⴰⵙⵖⵏ ⵓⵙⵔⵉⴷ',
                      en: 'Or Open Direct Link',
                      es: 'O abrir enlace directo',
                      zh: '或直接打开链接',
                      pt: 'Ou abrir ligação direta',
                      de: 'Oder direkten Link öffnen',
                      hi: 'या सीधा लिंक खोलें',
                    })}
                  </span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* LEAVE A REVIEW MODAL - Solid, Mobile Bottom-Bar Safe, Multi-Barber & Anonymous Ready */}
      {isModalOpen && (
        <ModalPortal>
          <div
            dir={isRtl ? 'rtl' : 'ltr'}
            className="fixed inset-0 z-[95] flex items-end sm:items-center justify-center p-2.5 pb-24 sm:p-6 sb-modal-backdrop"
          >
            <div className="relative w-full max-w-md max-h-[calc(100dvh-7.5rem)] sm:max-h-[90vh] bg-white dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 rounded-2xl shadow-2xl flex flex-col overflow-hidden">
              {/* Fixed Modal Header */}
              <div className="px-5 pt-4 pb-3 border-b border-slate-200 dark:border-zinc-800 flex items-start justify-between gap-3 shrink-0 bg-white dark:bg-zinc-950">
                <div className="min-w-0">
                  <h3 className="text-base sm:text-lg font-black text-slate-900 dark:text-white">
                    {pickLang(lang, {
                      ar: 'شاركنا رأيك في صالون بومليك',
                      fr: 'Donnez Votre Avis',
                      amz: 'ⴼⴽ ⵜⴰⵏⵏⴰⵢⵜ ⵏⵏⴽ ⵖⴼ ⵙⴰⵍⵓⵏ ⴱⵓⵎⵍⵉⴽ',
                      en: 'Share Your Review',
                      es: 'Deja tu reseña',
                      zh: '分享您的评价',
                      pt: 'Partilhe a sua opinião',
                      de: 'Bewertung teilen',
                      hi: 'अपनी समीक्षा साझा करें',
                    })}
                  </h3>
                  <p className="text-[11px] sm:text-xs text-slate-600 dark:text-zinc-400 mt-0.5">
                    {pickLang(lang, {
                      ar: 'رأيك يهمنا لمواصلة تقديم أفضل خدمة رجالية بتارودانت',
                      fr: 'Votre retour nous aide à perfectionner notre expérience.',
                      amz: 'ⵜⴰⵏⵏⴰⵢⵜ ⵏⵏⴽ ⵜⴰⵡⵙ ⴰⵖ ⵉ ⵓⵙⴱⵓⵖⵍⵓ ⵏ ⵜⵏⴰⴼⵓⵜ.',
                      en: 'Your feedback helps us keep delivering the best service in Taroudant.',
                      es: 'Tu opinión nos ayuda a mejorar nuestro servicio.',
                      zh: '您的反馈帮助我们在塔鲁丹特持续提供优质理发服务。',
                      pt: 'A sua opinião ajuda-nos a oferecer o melhor serviço em Taroudant.',
                      de: 'Ihr Feedback hilft uns, den besten Service in Taroudant zu bieten.',
                      hi: 'आपकी प्रतिक्रिया हमें तारूदांत में सर्वश्रेष्ठ सेवा देने में मदद करती है।',
                    })}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  aria-label="Close"
                  className="p-1.5 rounded-lg text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-zinc-800 cursor-pointer shrink-0"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {successMessage ? (
                <div className="p-8 text-center text-emerald-600 dark:text-emerald-400 space-y-2.5">
                  <CheckCircle2 className="w-11 h-11 mx-auto" />
                  <p className="font-bold text-sm">
                    {pickLang(lang, {
                      ar: 'شكراً جزيلاً على تقييمك!',
                      fr: 'Merci pour votre confiance !',
                      amz: 'ⵜⴰⵏⵎⵎⵉⵔⵜ ⵉ ⵜⵏⵏⴰⵢⵜ ⵏⵏⴽ!',
                      en: 'Thank you for your review!',
                      es: '¡Muchas gracias por tu reseña!',
                      zh: '非常感谢您的评价！',
                      pt: 'Muito obrigado pela sua avaliação!',
                      de: 'Vielen Dank für Ihre Bewertung!',
                      hi: 'आपकी समीक्षा के लिए बहुत धन्यवाद!',
                    })}
                  </p>
                </div>
              ) : (
                <form
                  onSubmit={handleSubmitReview}
                  className="flex flex-col flex-1 min-h-0"
                >
                  {/* Scrollable Form Fields */}
                  <div className="flex-1 min-h-0 overflow-y-auto px-5 py-4 space-y-4 text-xs">
                    {/* Multi-Barber Selection (1, 2, 3, or All Barbers) */}
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-1.5">
                        <label className="text-slate-700 dark:text-zinc-300 font-bold">
                          {pickLang(lang, {
                            ar: 'الحلاق المعني بالتقييم:',
                            fr: 'Barbier(s) concerné(s) :',
                            amz: 'ⴰⵎⴽⵔⴰⴹ / ⵉⵎⴽⵔⴰⴹⵏ :',
                            en: 'Barber(s) Concerned:',
                            es: 'Barbero(s):',
                            zh: '相关理发师：',
                            pt: 'Barbeiro(s):',
                            de: 'Betreffende(r) Barbier(e):',
                            hi: 'संबंधित नाई:',
                          })}
                        </label>
                        <span className="px-2 py-0.5 rounded-md bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-500/40 text-[10px] font-bold text-amber-800 dark:text-amber-300">
                          {isAllBarbersSelected
                            ? pickLang(lang, {
                                ar: 'الكل محدد',
                                fr: 'Tous sélectionnés',
                                amz: 'ⴰⴽⴽⵯ ⵉⵜⵜⵓⵙⵜⵢ',
                                en: 'All Selected',
                                es: 'Todos',
                                zh: '已全选',
                                pt: 'Todos selecionados',
                                de: 'Alle ausgewählt',
                                hi: 'सभी चयनित',
                              })
                            : pickLang(lang, {
                                ar: `${selectedBarberIds.length} من ${mergedBarbers.length}`,
                                fr: `${selectedBarberIds.length} / ${mergedBarbers.length}`,
                                amz: `${selectedBarberIds.length} / ${mergedBarbers.length}`,
                                en: `${selectedBarberIds.length} of ${mergedBarbers.length}`,
                                es: `${selectedBarberIds.length} de ${mergedBarbers.length}`,
                                zh: `${selectedBarberIds.length} / ${mergedBarbers.length}`,
                                pt: `${selectedBarberIds.length} de ${mergedBarbers.length}`,
                                de: `${selectedBarberIds.length} von ${mergedBarbers.length}`,
                                hi: `${selectedBarberIds.length} / ${mergedBarbers.length}`,
                              })}
                        </span>
                      </div>

                      {/* All Barbers ("الكل / كاملين") Button */}
                      <button
                        type="button"
                        onClick={handleToggleAllBarbers}
                        className={`w-full mb-2 px-3 py-2 rounded-xl border font-black text-xs flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                          isAllBarbersSelected
                            ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-500 text-emerald-800 dark:text-emerald-300'
                            : 'bg-slate-50 dark:bg-zinc-900 border-slate-200 dark:border-zinc-800 text-slate-700 dark:text-zinc-300 hover:border-slate-300 dark:hover:border-zinc-700'
                        }`}
                      >
                        <span className="flex items-center gap-2">
                          <Users className="w-4 h-4 shrink-0" />
                          <span>
                            {pickLang(lang, {
                              ar: 'الكل / كاملين (جميع الحلاقين)',
                              fr: 'Tous les barbiers (Salon complet)',
                              amz: 'ⴰⴽⴽⵯ ⵉⵎⴽⵔⴰⴹⵏ',
                              en: 'All Barbers (Entire Team)',
                              es: 'Todos los barberos',
                              zh: '全部理发师（整个团队）',
                              pt: 'Todos os barbeiros (Equipa completa)',
                              de: 'Alle Barbiere (Gesamtes Team)',
                              hi: 'सभी नाई (पूरी टीम)',
                            })}
                          </span>
                        </span>
                        <span
                          className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 ${
                            isAllBarbersSelected
                              ? 'bg-emerald-600 border-emerald-600 text-white'
                              : 'bg-white dark:bg-zinc-950 border-slate-300 dark:border-zinc-700'
                          }`}
                        >
                          {isAllBarbersSelected && <Check className="w-3.5 h-3.5" />}
                        </span>
                      </button>

                      {/* Individual Barber Multi-Select Grid (1, 2, 3, or All) */}
                      <div className="grid grid-cols-2 gap-1.5">
                        {mergedBarbers.map((b) => {
                          const active = selectedBarberIds.includes(b.id);
                          return (
                            <button
                              key={b.id}
                              type="button"
                              onClick={() => handleToggleBarberId(b.id)}
                              className={`px-2.5 py-2 rounded-xl border text-start font-bold flex items-center justify-between gap-1.5 transition-colors cursor-pointer ${
                                active
                                  ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-500 text-amber-900 dark:text-amber-200 shadow-2xs'
                                  : 'bg-slate-50 dark:bg-zinc-900 border-slate-200 dark:border-zinc-800 text-slate-700 dark:text-zinc-300 hover:border-slate-300 dark:hover:border-zinc-700'
                              }`}
                            >
                              <span className="flex items-center gap-2 min-w-0">
                                <img
                                  src={b.avatar}
                                  alt={b.name[lang] || b.name.fr}
                                  className="w-6 h-6 rounded-full object-cover flex-shrink-0"
                                />
                                <span className="truncate text-[11px]">
                                  {b.name[lang] || b.name.fr}
                                </span>
                              </span>
                              <span
                                className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 ${
                                  active
                                    ? 'bg-amber-500 border-amber-500 text-white'
                                    : 'bg-white dark:bg-zinc-950 border-slate-300 dark:border-zinc-700'
                                }`}
                              >
                                {active && <Check className="w-3 h-3" />}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                      <p className="text-[10px] text-slate-500 dark:text-zinc-400 mt-1">
                        {pickLang(lang, {
                          ar: 'يمكنك اختيار حلاق واحد، حلاقين، ثلاثة، أو الجميع.',
                          fr: 'Sélectionnez 1, 2, 3 barbiers ou toute l’équipe.',
                          amz: 'ⵜⵣⵎⵔⴷ ⴰⴷ ⵜⵙⵜⵉⴷ ⵢⴰⵏ, ⵙⵉⵏ, ⴽⵕⴰⴹ ⵏⵖ ⴰⴽⴽⵯ.',
                          en: 'You can select 1, 2, 3, or all barbers.',
                          es: 'Puedes elegir 1, 2, 3 o todos los barberos.',
                          zh: '您可以选择 1 位、2 位、3 位或全部理发师。',
                          pt: 'Pode selecionar 1, 2, 3 ou todos os barbeiros.',
                          de: 'Sie können 1, 2, 3 oder alle Barbiere auswählen.',
                          hi: 'आप 1, 2, 3 या सभी नाई चुन सकते हैं।',
                        })}
                      </p>
                    </div>

                    {/* Client Name (Optional + Auto-filled from booking + Anonymous Toggle) */}
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-1.5">
                        <label className="text-slate-700 dark:text-zinc-300 font-bold">
                          {pickLang(lang, {
                            ar: 'الاسم الكامل (اختياري):',
                            fr: 'Votre nom (optionnel) :',
                            amz: 'ⵉⵙⵎ ⵏⵏⴽ (ⵉⵖ ⵜⵔⵉⴷ) :',
                            en: 'Full Name (optional):',
                            es: 'Tu nombre (opcional):',
                            zh: '全名（可选）：',
                            pt: 'Nome completo (opcional):',
                            de: 'Vollständiger Name (optional):',
                            hi: 'पूरा नाम (वैकल्पिक):',
                          })}
                        </label>
                        <button
                          type="button"
                          onClick={handleToggleAnonymous}
                          className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold flex items-center gap-1.5 transition-colors cursor-pointer flex-shrink-0 ${
                            isAnonymous
                              ? 'bg-slate-900 dark:bg-zinc-100 text-white dark:text-zinc-950 border-slate-900 dark:border-zinc-100'
                              : 'bg-slate-100 dark:bg-zinc-900 text-slate-700 dark:text-zinc-300 border-slate-200 dark:border-zinc-700 hover:bg-slate-200 dark:hover:bg-zinc-800'
                          }`}
                        >
                          <UserX className="w-3.5 h-3.5 flex-shrink-0" />
                          <span>
                            {pickLang(lang, {
                              ar: 'بدون اسم',
                              fr: 'Sans nom',
                              amz: 'ⵡⴰⵔ ⵉⵙⵎ',
                              en: 'Anonymous',
                              es: 'Sin nombre',
                              zh: '匿名',
                              pt: 'Anónimo',
                              de: 'Anonym',
                              hi: 'गुमनाम',
                            })}
                          </span>
                          {isAnonymous && <Check className="w-3 h-3 flex-shrink-0" />}
                        </button>
                      </div>

                      <input
                        type="text"
                        value={author}
                        disabled={isAnonymous}
                        onChange={(e) => {
                          userEditedAuthorRef.current = true;
                          setAuthor(e.target.value);
                        }}
                        placeholder={
                          isAnonymous
                            ? pickLang(lang, {
                                ar: 'سيتم النشر بدون اسم',
                                fr: 'Publication anonyme activée',
                                amz: 'ⴰⴷ ⵉⵜⵜⵓⴼⵙⵔ ⵡⴰⵔ ⵉⵙⵎ',
                                en: 'Will be posted without a name',
                                es: 'Se publicará sin nombre',
                                zh: '将以匿名方式发布',
                                pt: 'Será publicado sem nome',
                                de: 'Wird anonym veröffentlicht',
                                hi: 'बिना नाम के प्रकाशित किया जाएगा',
                              })
                            : pickLang(lang, {
                                ar: 'اكتب اسمك أو اتركه فارغاً للنشر بدون اسم',
                                fr: 'Votre nom (ou laissez vide pour anonyme)',
                                amz: 'ⵉⵙⵎ ⵏⵏⴽ (ⵏⵖ ⴰⴷ ⵜⵜⵓⴼⵙⵔ ⵡⴰⵔ ⵉⵙⵎ)',
                                en: 'Your name (or leave blank for anonymous)',
                                es: 'Tu nombre (o déjalo vacío para anónimo)',
                                zh: '您的姓名（留空则匿名）',
                                pt: 'O seu nome (ou deixe vazio para anónimo)',
                                de: 'Ihr Name (oder leer lassen für anonym)',
                                hi: 'आपका नाम (गुमनाम के लिए खाली छोड़ें)',
                              })
                        }
                        className={`w-full border rounded-xl p-2.5 text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-zinc-500 focus:outline-none ${
                          isAnonymous
                            ? 'bg-slate-100 dark:bg-zinc-900/60 border-slate-200 dark:border-zinc-800 text-slate-500 dark:text-zinc-400 cursor-not-allowed'
                            : 'bg-slate-50 dark:bg-zinc-900 border-slate-300 dark:border-zinc-800 focus:border-red-500'
                        }`}
                      />

                      {!isAnonymous && autoFilledFromBooking && author.trim() === autoFilledFromBooking.name && (
                        <p className="mt-1 flex items-center gap-1 text-[10px] font-semibold text-emerald-700 dark:text-emerald-400">
                          <Sparkles className="w-3 h-3 shrink-0" />
                          <span>
                            {pickLang(lang, {
                              ar: 'تم ملء اسمك تلقائياً من حجزك — يمكنك تغييره أو النشر بدون اسم.',
                              fr: 'Nom pré-rempli depuis votre réservation — modifiable ou anonyme.',
                              amz: 'ⵉⵜⵜⵓⵙⴽⵔ ⵉⵙⵎ ⵏⵏⴽ ⵙⴳ ⵓⵙⵉⵀⴰⵔ ⵏⵏⴽ.',
                              en: 'Auto-filled from your booking — editable or post anonymously.',
                              es: 'Nombre completado desde tu reserva — editable o anónimo.',
                              zh: '已从您的预约自动填写——可编辑或匿名发布。',
                              pt: 'Preenchido automaticamente da sua reserva — editável ou anónimo.',
                              de: 'Aus Ihrer Buchung übernommen — bearbeitbar oder anonym.',
                              hi: 'आपकी बुकिंग से स्वतः भरा गया — संपादित करें या गुमनाम पोस्ट करें।',
                            })}
                          </span>
                        </p>
                      )}
                    </div>

                    {/* City / Area */}
                    <div>
                      <label className="block text-slate-700 dark:text-zinc-300 font-semibold mb-1">
                        {pickLang(lang, {
                          ar: 'المدينة / الحي:',
                          fr: 'Ville / Quartier :',
                          amz: 'ⵜⴰⵎⴷⵉⵏⵜ / ⴰⵙⵓⵏ :',
                          en: 'City / Area:',
                          es: 'Ciudad / Zona:',
                          zh: '城市 / 区域：',
                          pt: 'Cidade / Bairro:',
                          de: 'Stadt / Viertel:',
                          hi: 'शहर / क्षेत्र:',
                        })}
                      </label>
                      <input
                        type="text"
                        value={city}
                        onChange={(e) => setCity(e.target.value)}
                        placeholder="Taroudant"
                        className="w-full bg-slate-50 dark:bg-zinc-900 border border-slate-300 dark:border-zinc-800 rounded-xl p-2.5 text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-zinc-500 focus:outline-none focus:border-red-500"
                      />
                    </div>

                    {/* Star Rating */}
                    <div>
                      <label className="block text-slate-700 dark:text-zinc-300 font-semibold mb-1">
                        {pickLang(lang, {
                          ar: 'تقييمك بالنجوم:',
                          fr: 'Votre note :',
                          amz: 'ⵜⴰⵏⵏⴰⵢⵜ ⵙ ⵉⵜⵔⴰⵏ :',
                          en: 'Star Rating:',
                          es: 'Tu puntuación:',
                          zh: '星级评分：',
                          pt: 'Classificação:',
                          de: 'Sterne-Bewertung:',
                          hi: 'स्टार रेटिंग:',
                        })}
                      </label>
                      <div className="flex gap-1 text-amber-500 dark:text-amber-400 py-1">
                        {[1, 2, 3, 4, 5].map((star) => (
                          <button
                            key={star}
                            type="button"
                            onClick={() => setRating(star)}
                            className="p-1 text-2xl hover:scale-110 transition-transform cursor-pointer"
                          >
                            <Star
                              className={`w-6 h-6 ${
                                star <= rating
                                  ? 'fill-amber-500 text-amber-500 dark:fill-amber-400 dark:text-amber-400'
                                  : 'text-slate-300 dark:text-zinc-600'
                              }`}
                            />
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Comment Textarea */}
                    <div>
                      <label className="block text-slate-700 dark:text-zinc-300 font-semibold mb-1">
                        {pickLang(lang, {
                          ar: 'تعليقك وتجربتك:',
                          fr: 'Votre commentaire :',
                          amz: 'ⵜⴰⵏⵏⴰⵢⵜ ⵏⵏⴽ :',
                          en: 'Your comment:',
                          es: 'Tu comentario:',
                          zh: '您的评价内容：',
                          pt: 'O seu comentário:',
                          de: 'Ihr Kommentar:',
                          hi: 'आपकी टिप्पणी:',
                        })}
                      </label>
                      <textarea
                        rows={3}
                        value={comment}
                        onChange={(e) => setComment(e.target.value)}
                        required
                        placeholder={pickLang(lang, {
                          ar: 'اكتب رأيك بصراحة...',
                          fr: 'Partagez votre ressenti...',
                          amz: 'ⴰⵔⴰ ⵜⴰⵏⵏⴰⵢⵜ ⵏⵏⴽ...',
                          en: 'Share your experience...',
                          es: 'Comparte tu experiencia...',
                          zh: '分享您的理发体验...',
                          pt: 'Partilhe a sua experiência...',
                          de: 'Teilen Sie Ihre Erfahrung...',
                          hi: 'अपना अनुभव साझा करें...',
                        })}
                        className="w-full bg-slate-50 dark:bg-zinc-900 border border-slate-300 dark:border-zinc-800 rounded-xl p-2.5 text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-zinc-500 focus:outline-none focus:border-red-500"
                      />
                    </div>

                    {submitError && (
                      <div className="p-2.5 rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-500/40 text-red-700 dark:text-red-300 text-[11px] font-semibold flex items-center gap-2">
                        <AlertCircle className="w-4 h-4 shrink-0" />
                        <span>{submitError}</span>
                      </div>
                    )}
                  </div>

                  {/* Sticky Visible Action Footer Above Mobile Bottom Bar */}
                  <div className="px-5 py-3 border-t border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 shrink-0 flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setIsModalOpen(false)}
                      className="px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-zinc-900 text-slate-700 dark:text-zinc-300 hover:text-slate-950 dark:hover:text-white font-semibold cursor-pointer"
                    >
                      {pickLang(lang, {
                        ar: 'إلغاء',
                        fr: 'Annuler',
                        amz: 'ⵙⵔ',
                        en: 'Cancel',
                        es: 'Cancelar',
                        zh: '取消',
                        pt: 'Cancelar',
                        de: 'Abbrechen',
                        hi: 'रद्द करें',
                      })}
                    </button>
                    <button
                      type="submit"
                      disabled={isSubmitting || !comment.trim()}
                      className="px-5 py-2.5 rounded-xl bg-red-600 hover:bg-red-500 disabled:opacity-50 text-white font-black transition-colors cursor-pointer shadow-sm"
                    >
                      {isSubmitting
                        ? '...'
                        : pickLang(lang, {
                            ar: 'نشر التقييم',
                            fr: 'Publier',
                            amz: 'ⵙⵙⵉⴼⴹ',
                            en: 'Submit',
                            es: 'Publicar',
                            zh: '提交评价',
                            pt: 'Publicar',
                            de: 'Absenden',
                            hi: 'सबमिट करें',
                          })}
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>
        </ModalPortal>
      )}
    </section>
  );
};
