import React, { useState, useEffect, useRef, Suspense } from 'react';
import { Analytics } from '@vercel/analytics/react';
import { LanguageProvider, useLanguage } from './context/LanguageContext';
import { ThemeProvider } from './context/ThemeContext';
import { Navbar } from './components/Navbar';
import { Hero } from './components/Hero';
import { ServicesSection } from './components/ServicesSection';
import { LoyaltyProgramSection } from './components/LoyaltyProgramSection';
import { BookingSection } from './components/BookingSection';
import { TeamSection } from './components/TeamSection';
import { GallerySection } from './components/GallerySection';
import { ReviewsSection } from './components/ReviewsSection';
import { FAQSection } from './components/FAQSection';
import { PublicInfoPage } from './components/PublicInfoPage';
import { Footer } from './components/Footer';
import { DrawerMenu, HomepageSectionKey } from './components/DrawerMenu';
import { TrackBookingModal } from './components/TrackBookingModal';
import { ToastContainer } from './components/ToastContainer';
import { OfflineIndicator } from './components/OfflineIndicator';
import { FloatingWhatsAppButton } from './components/FloatingWhatsAppButton';
import { SalonSmartAssistant } from './components/SalonSmartAssistant';
import { QuickScrollControl } from './components/QuickScrollControl';
import { SalonQuickSummaryStrip } from './components/SalonQuickSummaryStrip';
import { SalonBoumlikCrest } from './components/BrandMark';
import {
  getRememberedPhones,
  useClientAppointmentReminders,
} from './utils/clientReminderWatcher';
import { BASE_SERVICES, calculateCartPricing } from './utils/pricingEngine';
import {
  getEffectiveStandaloneNoWaitRules,
  getEffectiveUpsellConfig,
  resolveEffectiveServicePrices,
  useShopPricingConfig,
} from './utils/shopPricingStore';
import { showToast } from './utils/notifications';
import { useBarberRoster } from './utils/barberRosterStore';
import { getBarberIdentityTokens } from './utils/barberIdentity';
import { HairColorConfig } from './types';
import {
  Phone,
  Ticket,
  Scissors,
  Crown,
  Users,
  Star,
  QrCode,
  Camera,
  ArrowLeft,
  ArrowRight,
  Home,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import { pickLang } from './utils/i18n';
import {
  formatSalonDisplayPhone,
  normalizeSalonTelHref,
  useSalonProfileSettings,
} from './utils/salonSettingsStore';
import { bootstrapRealtimeSync } from './utils/bootstrapRealtimeSync';
import {
  ensureAnalyticsBootstrapped,
  isPrivateAnalyticsPath,
  shouldSendVercelAnalyticsEvent,
  trackSpaPageView,
} from './utils/analytics';
import {
  AppRouteKey,
  ROUTE_PATHS,
  SECTION_TO_ROUTE,
  resolveRouteFromLocation,
  getRouteLabel,
  getRouteSeoMeta,
} from './utils/routes';

const LazyAdminDashboard = React.lazy(() =>
  import('./components/AdminDashboard').then((m) => ({
    default: m.AdminDashboard,
  }))
);

function SalonBoumlikApp() {
  const { lang, isRtl } = useLanguage();
  const salonSettings = useSalonProfileSettings();
  const barberRoster = useBarberRoster();

  // Dedicated Multi-Page Route State (clean URLs for every website section + /admin)
  const [currentRoute, setCurrentRoute] = useState<AppRouteKey>(() => {
    if (typeof window === 'undefined') return 'home';
    return resolveRouteFromLocation(
      window.location.pathname,
      window.location.hash,
      window.location.search
    ).route;
  });

  const [trackSearchInitial, setTrackSearchInitial] = useState<string>(() => {
    if (typeof window === 'undefined') return '';
    return (
      resolveRouteFromLocation(
        window.location.pathname,
        window.location.hash,
        window.location.search
      ).trackQuery || ''
    );
  });

  // Slide-out navigation drawer & admin-only ticket modal
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [isAdminTrackOpen, setIsAdminTrackOpen] = useState(false);

  // Live Cart State for Services & Booking
  const [selectedServiceIds, setSelectedServiceIds] = useState<string[]>(['haircut', 'beard']);
  const [colorConfig, setColorConfig] = useState<HairColorConfig>({
    tone: 'grey_white',
    coverage: 'full',
  });
  const [proteinPrice, setProteinPrice] = useState<number>(200);
  const [proteinGiftServiceId, setProteinGiftServiceId] = useState<string>('haircut');
  const [noWaitRequested, setNoWaitRequested] = useState<boolean>(true);
  const proteinAutoAddedGiftRef = useRef<string | null>(null);

  // Barber state for Booking
  const [selectedBarberId, setSelectedBarberId] = useState<string>('hassan');

  // Shared client phone across BookingSection & LoyaltyProgramSection
  const [activeClientPhone, setActiveClientPhone] = useState<string>(() => {
    const phones = getRememberedPhones();
    return phones.length > 0 ? phones[phones.length - 1] : '';
  });

  const shopPricingConfig = useShopPricingConfig();
  const effectiveStandaloneNoWaitRules = getEffectiveStandaloneNoWaitRules(shopPricingConfig);
  const effectiveUpsellConfig = getEffectiveUpsellConfig(shopPricingConfig);
  const nowLocal = new Date();
  const todayLocalStr = `${nowLocal.getFullYear()}-${String(nowLocal.getMonth() + 1).padStart(
    2,
    '0'
  )}-${String(nowLocal.getDate()).padStart(2, '0')}`;
  const todayShopPricing = resolveEffectiveServicePrices({
    dateStr: todayLocalStr,
    shopConfig: shopPricingConfig,
  });

  const hiddenServiceSet = new Set(shopPricingConfig.hiddenServiceIds || []);
  const activeSelectedServiceIds = selectedServiceIds.filter((id) => !hiddenServiceSet.has(id));

  // Dynamic Pricing Calculation (live global shop prices + today's special day rules + bundles + standalone no-wait + protein gift)
  const pricingResult = calculateCartPricing({
    selectedIds: activeSelectedServiceIds,
    colorConfig,
    proteinPrice,
    lang,
    effectiveServicePrices: todayShopPricing.priceMap,
    colorTierPrices: todayShopPricing.colorTierPrices,
    hairColorLockedBySpecialRule: todayShopPricing.hairColorLockedBySpecialRule,
    specialRuleLabel: todayShopPricing.activeSpecialRuleLabels[0],
    hiddenServiceIds: shopPricingConfig.hiddenServiceIds,
    serviceBundles: shopPricingConfig.serviceBundles,
    standaloneNoWaitRules: effectiveStandaloneNoWaitRules,
    noWaitRequested,
    proteinGiftServiceId,
  });

  // Keep live PWA reminder notifications active for tracked client tickets
  useClientAppointmentReminders(lang);

  // Keep core Firestore streams warm & resilient across accounts/devices
  useEffect(() => {
    return bootstrapRealtimeSync();
  }, []);

  // Central SPA Navigation Helper (Clean Path URLs + Top Scroll + State Reset)
  const navigateToRoute = (
    route: AppRouteKey,
    options?: { trackQuery?: string; replace?: boolean; preserveScroll?: boolean }
  ) => {
    setIsDrawerOpen(false);
    setIsAdminTrackOpen(false);

    if (options?.trackQuery !== undefined) {
      setTrackSearchInitial(options.trackQuery);
    } else if (route !== 'track') {
      setTrackSearchInitial('');
    }

    const targetPath = ROUTE_PATHS[route] || '/';
    if (typeof window !== 'undefined') {
      const targetUrl =
        route === 'track' && options?.trackQuery
          ? `${targetPath}?track=${encodeURIComponent(options.trackQuery)}`
          : targetPath;
      const currentFull = `${window.location.pathname}${window.location.search}${window.location.hash}`;
      if (currentFull !== targetUrl) {
        if (options?.replace) {
          window.history.replaceState(null, '', targetUrl);
        } else {
          window.history.pushState(null, '', targetUrl);
        }
      }
    }

    setCurrentRoute(route);

    if (!options?.preserveScroll && typeof window !== 'undefined') {
      try {
        window.scrollTo({ top: 0, behavior: 'auto' });
      } catch {
        window.scrollTo(0, 0);
      }
    }
  };

  // Sync browser Back/Forward + migrate legacy hash deep links (#admin, #section-*, #checkin=*, #track=*)
  useEffect(() => {
    const syncLocation = () => {
      const resolved = resolveRouteFromLocation(
        window.location.pathname,
        window.location.hash,
        window.location.search
      );
      setCurrentRoute(resolved.route);
      if (resolved.trackQuery) {
        setTrackSearchInitial(resolved.trackQuery);
      }

      if (window.location.hash) {
        const cleanUrl = resolved.trackQuery
          ? `${resolved.canonicalPath}?track=${encodeURIComponent(resolved.trackQuery)}`
          : resolved.canonicalPath;
        window.history.replaceState(null, '', cleanUrl);
      } else if (
        window.location.pathname !== resolved.canonicalPath &&
        resolved.canonicalPath !== '/'
      ) {
        window.history.replaceState(null, '', resolved.canonicalPath);
      }
    };

    syncLocation();
    window.addEventListener('popstate', syncLocation);
    window.addEventListener('hashchange', syncLocation);
    return () => {
      window.removeEventListener('popstate', syncLocation);
      window.removeEventListener('hashchange', syncLocation);
    };
  }, []);

  useEffect(() => {
    ensureAnalyticsBootstrapped();
  }, []);

  // Per-Route Dynamic SEO Metadata, Canonical Link & Robots Tag
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const currentPath = ROUTE_PATHS[currentRoute] || '/';
    const isPrivate = currentRoute === 'admin' || isPrivateAnalyticsPath(currentPath);
    const seo = getRouteSeoMeta(currentRoute, lang);

    document.title = seo.title;

    const upsertMetaTag = (attr: 'name' | 'property', key: string, content: string) => {
      let el = document.querySelector(`meta[${attr}="${key}"]`) as HTMLMetaElement | null;
      if (!el) {
        el = document.createElement('meta');
        el.setAttribute(attr, key);
        document.head.appendChild(el);
      }
      el.content = content;
    };

    if (!isPrivate) {
      upsertMetaTag('name', 'description', seo.description);
      upsertMetaTag('property', 'og:title', seo.title);
      upsertMetaTag('property', 'og:description', seo.description);
      upsertMetaTag('property', 'og:url', seo.canonicalUrl);
      upsertMetaTag('name', 'twitter:title', seo.title);
      upsertMetaTag('name', 'twitter:description', seo.description);
    }

    let robotsMeta = document.getElementById('sb-robots-meta') as HTMLMetaElement | null;
    if (!robotsMeta) {
      robotsMeta = document.querySelector('meta[name="robots"]') as HTMLMetaElement | null;
    }
    if (!robotsMeta) {
      robotsMeta = document.createElement('meta');
      robotsMeta.id = 'sb-robots-meta';
      robotsMeta.name = 'robots';
      document.head.appendChild(robotsMeta);
    }
    robotsMeta.content = isPrivate ? 'noindex, nofollow, noarchive' : 'index, follow';

    const existingCanonical = document.getElementById('sb-canonical-link') as HTMLLinkElement | null;
    if (isPrivate) {
      if (existingCanonical && existingCanonical.parentNode) {
        existingCanonical.parentNode.removeChild(existingCanonical);
      }
    } else if (existingCanonical) {
      existingCanonical.href = seo.canonicalUrl;
    } else {
      const link = document.createElement('link');
      link.id = 'sb-canonical-link';
      link.rel = 'canonical';
      link.href = seo.canonicalUrl;
      document.head.appendChild(link);
    }
  }, [currentRoute, lang]);

  // Real-time Analytics Pageview Tracking on every public route change
  useEffect(() => {
    const currentPath = ROUTE_PATHS[currentRoute] || '/';
    if (currentRoute === 'admin' || isPrivateAnalyticsPath(currentPath)) {
      return;
    }

    trackSpaPageView({
      pathname: currentPath,
      title: document.title || 'صالون بومليك | حلاقة رجالية بتارودانت وحجز فوري • Salon Boumlik',
      lang,
      viewName: currentRoute === 'home' ? 'storefront' : currentRoute,
    });
  }, [currentRoute, lang]);

  const handleToggleServiceId = (id: string) => {
    setSelectedServiceIds((prev) => {
      const exists = prev.includes(id);
      if (id === 'protein') {
        if (!exists) {
          const next = [...prev, 'protein'];
          if (effectiveUpsellConfig.proteinFreeHaircutEnabled && !hiddenServiceSet.has('haircut')) {
            setProteinGiftServiceId('haircut');
            if (!next.includes('haircut')) {
              next.push('haircut');
              proteinAutoAddedGiftRef.current = 'haircut';
            } else {
              proteinAutoAddedGiftRef.current = null;
            }
            showToast(
              pickLang(lang, {
                ar: '🎁 تمت إضافة «حسانة مجانية (فابور — 0 MAD)» تلقائياً مع البروتين — يمكنك استبدالها أو إزالتها',
                fr: '🎁 Coupe OFFERTE (0 MAD) ajoutée automatiquement avec le soin Protéine — modifiable à tout moment',
                amz: '🎁 ⵜⴻⵜⵜⵓⵔⵏⴰ ⵜⴽⵔⴹⴰ ⴼⴰⴱⵓⵔ (0 MAD) ⴷ ⵓⴱⵔⵓⵜⵉⵏ',
                en: '🎁 Free Haircut (0 MAD) auto-added with Protein — swap or remove anytime',
                es: '🎁 Corte GRATIS (0 MAD) añadido con Proteína — cámbialo o quítalo cuando quieras',
              }),
              '',
              'success'
            );
          }
          return next;
        } else {
          const giftToStrip = proteinAutoAddedGiftRef.current;
          proteinAutoAddedGiftRef.current = null;
          setProteinGiftServiceId('haircut');
          return prev.filter((item) => item !== 'protein' && item !== giftToStrip);
        }
      }

      if (exists && prev.includes('protein') && id === proteinGiftServiceId) {
        setProteinGiftServiceId('removed');
        if (proteinAutoAddedGiftRef.current === id) {
          proteinAutoAddedGiftRef.current = null;
        }
      }

      return exists ? prev.filter((item) => item !== id) : [...prev, id];
    });
  };

  const handleSwapProteinGift = (newServiceId: string) => {
    if (!newServiceId || newServiceId === 'protein') return;
    setSelectedServiceIds((prev) => {
      const oldGiftId = proteinGiftServiceId !== 'removed' ? proteinGiftServiceId : null;
      const filtered = oldGiftId ? prev.filter((id) => id !== oldGiftId) : [...prev];
      if (!filtered.includes(newServiceId)) {
        filtered.push(newServiceId);
      }
      return filtered;
    });
    proteinAutoAddedGiftRef.current = newServiceId;
    setProteinGiftServiceId(newServiceId);
    const srv = BASE_SERVICES.find((s) => s.id === newServiceId);
    const srvLabel = srv ? srv.name[lang] || srv.name.ar : newServiceId;
    showToast(
      pickLang(lang, {
        ar: `🎁 تم تبديل هدية البروتين إلى «${srvLabel} (فابور — 0 MAD)»`,
        fr: `🎁 Cadeau Protéine changé pour « ${srvLabel} (0 MAD) »`,
        amz: `🎁 ⵉⵜⵜⵓⵙⵏⴼⵍ ⵜⵉⴽⴽⵉ ⵖⵔ «${srvLabel}»`,
        en: `🎁 Protein gift swapped to «${srvLabel} (0 MAD)»`,
        es: `🎁 Regalo cambiado a «${srvLabel} (0 MAD)»`,
      }),
      '',
      'success'
    );
  };

  const handleRemoveProteinGift = () => {
    const oldGiftId = proteinGiftServiceId !== 'removed' ? proteinGiftServiceId : null;
    if (oldGiftId) {
      setSelectedServiceIds((prev) => prev.filter((id) => id !== oldGiftId));
    }
    proteinAutoAddedGiftRef.current = null;
    setProteinGiftServiceId('removed');
  };

  const handleRestoreProteinGift = () => {
    setSelectedServiceIds((prev) => (prev.includes('haircut') ? prev : [...prev, 'haircut']));
    proteinAutoAddedGiftRef.current = 'haircut';
    setProteinGiftServiceId('haircut');
  };

  const handleSelectServiceForBooking = (id: string) => {
    if (!selectedServiceIds.includes(id)) {
      handleToggleServiceId(id);
    }
    navigateToRoute('booking');
  };

  const handleNavigateToSection = (sectionId: HomepageSectionKey) => {
    const route = SECTION_TO_ROUTE[sectionId] || 'home';
    navigateToRoute(route);
  };

  // Concise Editorial Grid of 6 Core Pages (2 cols mobile, 3 cols desktop)
  const homeShowcaseCards: {
    indexLabel: string;
    route: AppRouteKey;
    icon: React.ComponentType<{ className?: string }>;
    title: string;
    summary: string;
    metaLine: string;
    ctaLabel: string;
    showBarberTones?: boolean;
  }[] = [
    {
      indexLabel: '01',
      route: 'services',
      icon: Scissors,
      title: pickLang(lang, {
        ar: 'الخدمات والأثمنة',
        fr: 'Services & Tarifs',
        amz: 'ⵜⵉⵏⴰⴼⵓⵜⵉⵏ ⴷ ⵡⴰⵜⵉⴳⵏ',
        en: 'Services & Pricing',
        es: 'Servicios y Tarifas',
      }),
      summary: pickLang(lang, {
        ar: 'قصات رجالية، تدريج دقيق، لحية وعناية بالبشرة بأثمنة واضحة.',
        fr: 'Coupes, dégradés, taille de barbe et soins avec tarifs transparents.',
        amz: 'ⵜⴰⴽⵔⴹⴰ, ⵜⴰⵎⴰⵔⵜ ⴷ ⵓⵙⵓⵊⵊⵉ ⵙ ⵡⴰⵜⵉⴳⵏ ⵉⴼⴰⵡⵏ.',
        en: 'Clean fades, beard sculpting, and grooming packages with clear rates.',
        es: 'Cortes, degradados, barba y cuidados con tarifas claras.',
      }),
      metaLine: pickLang(lang, {
        ar: 'ابتداءً من 30 درهم',
        fr: 'À partir de 30 MAD',
        amz: 'ⵙⴳ 30 MAD',
        en: 'From 30 MAD',
        es: 'Desde 30 MAD',
      }),
      ctaLabel: pickLang(lang, {
        ar: 'تصفح اللائحة',
        fr: 'Voir les tarifs',
        amz: 'ⵥⵕ ⴰⵜⵉⴳⵏ',
        en: 'View menu',
        es: 'Ver carta',
      }),
    },
    {
      indexLabel: '02',
      route: 'barbers',
      icon: Users,
      title: pickLang(lang, {
        ar: 'فريق الحلاقين',
        fr: 'Nos Barbiers',
        amz: 'ⵉⵎⴽⵔⴰⴹⵏ ⵏⵏⵖ',
        en: 'Our Barbers',
        es: 'Nuestros Barberos',
      }),
      summary: pickLang(lang, {
        ar: '4 حلاقين محترفين يتقنون جميع الخدمات بنفس الدقة والجودة.',
        fr: '4 maîtres barbiers qualifiés pour chaque style et prestation.',
        amz: '4 ⵉⵎⴽⵔⴰⴹⵏ ⵉⵎⵙⵙⵏⵜⴰⵏ ⵉ ⵎⴰⵕⵕⴰ ⵜⵉⵡⵓⵔⵉⵡⵉⵏ.',
        en: '4 experienced barbers delivering consistent precision.',
        es: '4 barberos expertos para cada corte y estilo.',
      }),
      metaLine: '',
      showBarberTones: true,
      ctaLabel: pickLang(lang, {
        ar: 'اختيار الحلاق',
        fr: 'Voir l’équipe',
        amz: 'ⵥⵕ ⵜⴰⵔⴰⴱⴱⵓⵜ',
        en: 'Meet team',
        es: 'Ver equipo',
      }),
    },
    {
      indexLabel: '03',
      route: 'gallery',
      icon: Camera,
      title: pickLang(lang, {
        ar: 'معرض الأعمال',
        fr: 'Galerie Réalisations',
        amz: 'ⵜⴰⵙⴽⴰⵍⴰ',
        en: 'Work Gallery',
        es: 'Galería',
      }),
      summary: pickLang(lang, {
        ar: 'نماذج حقيقية لقصات التدريج وتفاصيل اللحية وأجواء الصالون.',
        fr: 'Sélection de dégradés, finitions barbe et ambiance du salon.',
        amz: 'ⵜⵉⵡⵍⴰⴼⵉⵏ ⵏ ⵜⴽⵔⴹⵉⵡⵉⵏ ⴷ ⵓⵙⴰⵍⵓⵏ.',
        en: 'Real client fades, beard line-ups, and salon atmosphere.',
        es: 'Cortes reales, perfilados de barba y salón.',
      }),
      metaLine: '@SalonBoumlik',
      ctaLabel: pickLang(lang, {
        ar: 'شاهد الصور',
        fr: 'Ouvrir galerie',
        amz: 'ⵥⵕ ⵜⵉⵡⵍⴰⴼⵉⵏ',
        en: 'View photos',
        es: 'Ver fotos',
      }),
    },
    {
      indexLabel: '04',
      route: 'loyalty',
      icon: Crown,
      title: pickLang(lang, {
        ar: 'برنامج الولاء',
        fr: 'Fidélité & Cadeaux',
        amz: 'ⵜⴰⵖⵓⵏⵉ',
        en: 'Loyalty Rewards',
        es: 'Fidelidad',
      }),
      summary: pickLang(lang, {
        ar: 'نقاط مضمونة مع كل زيارة مؤكدة ومكافآت تبدأ بعد 5 زيارات.',
        fr: 'Cumulez des points à chaque visite et profitez de remises dès 5 visites.',
        amz: 'ⵙⵎⵓⵏ ⵜⵉⵏⵇⵇⵉⴹⵉⵏ ⵉ ⵜⵙⵎⵖⵓⵔⵉⵏ ⵙⴳ 5 ⵏ ⵜⵉⵔⵣⴰ.',
        en: 'Earn points every visit and unlock rewards after 5 confirmed cuts.',
        es: 'Suma puntos en cada visita y canjea premios desde 5 citas.',
      }),
      metaLine: pickLang(lang, {
        ar: '+3 إلى +22 نقطة / زيارة',
        fr: '+3 à +22 pts / visite',
        amz: '+3–22 pts / ⵜⵉⵔⵣⵉ',
        en: '+3 to +22 pts / visit',
        es: '+3 a +22 pts / visita',
      }),
      ctaLabel: pickLang(lang, {
        ar: 'رصيد نقاطي',
        fr: 'Mes avantages',
        amz: 'ⵜⵉⵙⵎⵖⵓⵔⵉⵏ',
        en: 'Check points',
        es: 'Ver puntos',
      }),
    },
    {
      indexLabel: '05',
      route: 'reviews',
      icon: Star,
      title: pickLang(lang, {
        ar: 'آراء الزبناء',
        fr: 'Avis Google 5.0',
        amz: 'ⵉⵙⵓⵜⴰⴳ 5.0',
        en: 'Client Reviews',
        es: 'Reseñas 5.0',
      }),
      summary: pickLang(lang, {
        ar: 'تقييم 5.0 ★ على خرائط Google بفضل ثقة زبنائنا في تارودانت.',
        fr: 'Note vérifiée de 5.0 ★ sur Google Maps à Taroudant.',
        amz: 'ⵜⴰⵏⵏⴰⵢⵜ 5.0 ★ ⴳ Google Maps ⴳ ⵜⴰⵔⵓⴷⴰⵏⵜ.',
        en: 'Verified 5.0 ★ rating on Google Maps in Taroudant.',
        es: 'Valoración verificada de 5.0 ★ en Google Maps.',
      }),
      metaLine: '5.0 ★ Google',
      ctaLabel: pickLang(lang, {
        ar: 'قراءة التقييمات',
        fr: 'Lire les avis',
        amz: 'ⵖⵔ ⵉⵙⵓⵜⴰⴳ',
        en: 'Read reviews',
        es: 'Leer reseñas',
      }),
    },
    {
      indexLabel: '06',
      route: 'contact',
      icon: QrCode,
      title: pickLang(lang, {
        ar: 'التواصل والموقع',
        fr: 'Contact & Accès',
        amz: 'ⴰⵎⵢⴰⵡⴰⴹ',
        en: 'Contact & Map',
        es: 'Contacto y Mapa',
      }),
      summary: pickLang(lang, {
        ar: 'اتصال مباشر، واتساب، رموز QR وخريطة شارع بئر أنزران بتارودانت.',
        fr: 'Téléphone, WhatsApp, QR codes et accès Rue Bir Anzarane.',
        amz: 'ⵜⵉⵍⵉⴼⵓⵏ, ⵡⴰⵜⵙⴰⴱ, QR ⴷ ⵜⴽⴰⵕⴹⴰ ⵏ ⵜⴰⵔⵓⴷⴰⵏⵜ.',
        en: 'Direct call, WhatsApp, QR pass hub, and Taroudant directions.',
        es: 'Teléfono, WhatsApp, códigos QR y mapa en Taroudant.',
      }),
      metaLine: pickLang(lang, {
        ar: 'تارودانت',
        fr: 'Taroudant',
        amz: 'ⵜⴰⵔⵓⴷⴰⵏⵜ',
        en: 'Taroudant',
        es: 'Taroudant',
      }),
      ctaLabel: pickLang(lang, {
        ar: 'بيانات التواصل',
        fr: 'Nous joindre',
        amz: 'ⵏⵢⴰⵍⴽⴰⵎ',
        en: 'Get in touch',
        es: 'Contactar',
      }),
    },
  ];

  const ui = {
    mobileTrackTitle: pickLang(lang, {
      ar: 'تتبع حجزي',
      fr: 'Suivre ma réservation',
      amz: 'ⴹⴼⵕ ⴰⵙⵉⵀⵍ',
      en: 'Track Booking',
      es: 'Seguir reserva',
    }),
    mobileTrackShort: pickLang(lang, {
      ar: 'تتبّع',
      fr: 'Suivi',
      amz: 'ⴹⴼⵕ',
      en: 'Track',
      es: 'Seguir',
    }),
    mobileCallAria: pickLang(lang, {
      ar: 'اتصال بالصالون',
      fr: 'Appeler le salon',
      amz: 'ⵜⵉⵍⵉⴼⵓⵏ',
      en: 'Call salon',
      es: 'Llamar al salón',
    }),
    mobileBookLabel: pickLang(lang, {
      ar: 'احجز موعد',
      fr: 'Réserver',
      amz: 'ⵃⵊⵣ',
      en: 'Book Now',
      es: 'Reservar',
    }),
    mobileBarAria: pickLang(lang, {
      ar: 'إجراءات سريعة',
      fr: 'Actions rapides',
      amz: 'ⵉⵙⵡⵓⵔⵉⵜⵏ ⵉⵣⵔⴱⵏ',
      en: 'Quick actions',
      es: 'Acciones rápidas',
    }),
    directoryHeading: pickLang(lang, {
      ar: 'أقسام الصالون',
      fr: 'Découvrir le salon',
      amz: 'ⵉⴳⵣⵎⴰⵏ ⵏ ⵓⵙⴰⵍⵓⵏ',
      en: 'Explore the Salon',
      es: 'Explorar el salón',
    }),
    homeBackLabel: pickLang(lang, {
      ar: 'الرئيسية',
      fr: 'Accueil',
      amz: 'ⴰⵙⵏⵓⴱⴳ',
      en: 'Home',
      es: 'Inicio',
    }),
    aboutQuickLink: pickLang(lang, {
      ar: 'من نحن',
      fr: 'À propos',
      amz: 'ⵖⵉⴼⵏⵖ',
      en: 'About',
      es: 'Nosotros',
    }),
    faqQuickLink: pickLang(lang, {
      ar: 'الأسئلة الشائعة',
      fr: 'FAQ',
      amz: 'ⵉⵙⵇⵙⵉⵜⵏ',
      en: 'FAQ',
      es: 'FAQ',
    }),
    privacyQuickLink: pickLang(lang, {
      ar: 'الخصوصية',
      fr: 'Confidentialité',
      amz: 'ⵜⵓⵙⵍⵉⴳⵜ',
      en: 'Privacy',
      es: 'Privacidad',
    }),
  };

  if (currentRoute === 'admin') {
    return (
      <div
        className={`min-h-screen bg-stone-50 dark:bg-[#0B0C10] text-slate-900 dark:text-zinc-100 flex flex-col font-body selection:bg-amber-500/20 dark:selection:bg-amber-500/30 selection:text-slate-950 dark:selection:text-white transition-colors duration-200 ${
          isRtl ? 'font-arabic' : ''
        }`}
      >
        <ToastContainer />
        <OfflineIndicator />

        <Suspense
          fallback={
            <div className="min-h-screen flex items-center justify-center p-6 bg-stone-50 dark:bg-[#0B0C10]">
              <div className="rounded-2xl bg-white dark:bg-[#141720] border border-stone-200 dark:border-zinc-800 px-7 py-6 shadow-xl text-center space-y-2.5">
                <div className="w-7 h-7 rounded-full border-2 border-amber-600 border-t-transparent animate-spin mx-auto" />
                <p className="text-xs font-bold text-slate-800 dark:text-zinc-200">
                  جاري فتح فضاء الإدارة... • Chargement...
                </p>
              </div>
            </div>
          }
        >
          <LazyAdminDashboard
            isOpen
            onClose={() => navigateToRoute('home')}
            onOpenClientTracking={(ticket) => {
              setTrackSearchInitial(ticket);
              setIsAdminTrackOpen(true);
            }}
          />
        </Suspense>

        {/* Client Ticket Tracking Modal (inside Admin QR/ticket inspection) */}
        <TrackBookingModal
          isOpen={isAdminTrackOpen}
          onClose={() => setIsAdminTrackOpen(false)}
          initialSearch={trackSearchInitial}
        />
      </div>
    );
  }

  const RouteArrow = isRtl ? ArrowLeft : ArrowRight;
  const BreadcrumbSep = isRtl ? ChevronLeft : ChevronRight;

  return (
    <div
      className={`min-h-screen bg-[#FAF9F6] dark:bg-[#0B0C10] text-slate-900 dark:text-zinc-100 flex flex-col font-body selection:bg-amber-500/20 dark:selection:bg-amber-500/30 selection:text-slate-950 dark:selection:text-white overflow-x-hidden relative transition-colors duration-200 ${
        isRtl ? 'font-arabic' : ''
      }`}
    >
      {/* Subtle Brand Watermark */}
      <div
        aria-hidden="true"
        className="fixed inset-0 pointer-events-none z-0 flex items-center justify-center overflow-hidden select-none"
      >
        <SalonBoumlikCrest
          decorative
          className="w-[340px] sm:w-[460px] lg:w-[540px] h-auto opacity-[0.032] dark:opacity-[0.028] pointer-events-none"
        />
      </div>

      {/* Global Alerts & Connectivity Indicator */}
      <ToastContainer />
      <OfflineIndicator />

      {/* 1. Sleek Uncluttered Top Navigation Header */}
      <Navbar
        currentRoute={currentRoute}
        onNavigateRoute={(route) => navigateToRoute(route)}
        onOpenBooking={() => navigateToRoute('booking')}
        onOpenTrackBooking={() => navigateToRoute('track')}
        onOpenDrawerMenu={() => setIsDrawerOpen(true)}
        onNavigateHome={() => navigateToRoute('home')}
      />

      {/* 2. Main Routed Page Content */}
      <main className="flex-1 relative z-10 pb-20 sm:pb-10">
        {currentRoute !== 'home' && (
          <div className="bg-[#FAF9F6] dark:bg-[#0B0C10] border-b border-stone-200/70 dark:border-zinc-800/80">
            <nav
              aria-label="Breadcrumb"
              className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-2.5 flex items-center gap-1.5 text-xs font-semibold text-stone-500 dark:text-zinc-400"
            >
              <a
                href={ROUTE_PATHS.home}
                onClick={(e) => {
                  e.preventDefault();
                  navigateToRoute('home');
                }}
                className="inline-flex items-center gap-1.5 px-2 py-1 rounded-lg hover:bg-stone-200/60 dark:hover:bg-zinc-800 text-stone-700 dark:text-zinc-200 hover:text-amber-700 dark:hover:text-amber-400 transition-colors cursor-pointer"
              >
                <Home className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                <span>{ui.homeBackLabel}</span>
              </a>
              <BreadcrumbSep className="w-3.5 h-3.5 text-stone-400 dark:text-zinc-600 flex-shrink-0" />
              <span className="font-black text-slate-900 dark:text-white truncate">
                {getRouteLabel(currentRoute, lang)}
              </span>
            </nav>
          </div>
        )}

        {currentRoute === 'home' && (
          <>
            <Hero
              onOpenBooking={() => navigateToRoute('booking')}
              onOpenTrackBooking={() => navigateToRoute('track')}
              onOpenAdmin={() => navigateToRoute('admin')}
            />

            {/* Editorial Showcase Grid: 2 Columns Mobile, 3 Columns Desktop */}
            <section
              aria-label={ui.directoryHeading}
              className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-2 sm:pt-4 space-y-6"
            >
              {/* Clean Section Heading + Quiet Inline Utility Links */}
              <div className="flex flex-wrap items-baseline justify-between gap-3 px-0.5">
                <h2 className="text-base sm:text-xl font-black tracking-tight text-slate-900 dark:text-white font-display">
                  {ui.directoryHeading}
                </h2>
                <div className="flex items-center gap-2 text-xs font-semibold text-stone-500 dark:text-zinc-400">
                  <a
                    href={ROUTE_PATHS.about}
                    onClick={(e) => {
                      e.preventDefault();
                      navigateToRoute('about');
                    }}
                    className="hover:text-amber-700 dark:hover:text-amber-400 hover:underline underline-offset-4 transition-colors cursor-pointer"
                  >
                    {ui.aboutQuickLink}
                  </a>
                  <span aria-hidden="true">·</span>
                  <a
                    href={ROUTE_PATHS.faq}
                    onClick={(e) => {
                      e.preventDefault();
                      navigateToRoute('faq');
                    }}
                    className="hover:text-amber-700 dark:hover:text-amber-400 hover:underline underline-offset-4 transition-colors cursor-pointer"
                  >
                    {ui.faqQuickLink}
                  </a>
                  <span aria-hidden="true">·</span>
                  <a
                    href={ROUTE_PATHS.privacy}
                    onClick={(e) => {
                      e.preventDefault();
                      navigateToRoute('privacy');
                    }}
                    className="hover:text-amber-700 dark:hover:text-amber-400 hover:underline underline-offset-4 transition-colors cursor-pointer"
                  >
                    {ui.privacyQuickLink}
                  </a>
                </div>
              </div>

              {/* 6-Card Balanced Vertical Grid (2-col Mobile / 3-col Desktop) */}
              <div className="grid grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-5 items-stretch">
                {homeShowcaseCards.map((card) => {
                  const Icon = card.icon;
                  return (
                    <a
                      key={card.route}
                      href={ROUTE_PATHS[card.route]}
                      onClick={(e) => {
                        e.preventDefault();
                        navigateToRoute(card.route);
                      }}
                      className="h-full min-h-[188px] sm:min-h-[214px] group rounded-2xl p-3.5 sm:p-6 bg-white dark:bg-[#13151B] border border-stone-200 dark:border-zinc-800 hover:border-amber-400/80 dark:hover:border-amber-500/40 flex flex-col justify-between gap-3 sm:gap-4 transition-all duration-150 cursor-pointer shadow-2xs active:scale-[0.99]"
                    >
                      {/* Top Row: Editorial Index + Subtle Icon */}
                      <div className="flex items-center justify-between gap-2 flex-shrink-0">
                        <span className="font-mono text-[11px] font-bold text-stone-400 dark:text-zinc-500 tabular-nums">
                          {card.indexLabel}
                        </span>
                        <div className="w-9 h-9 rounded-xl bg-stone-50 dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 text-amber-700 dark:text-amber-400 flex items-center justify-center flex-shrink-0 group-hover:border-amber-300 dark:group-hover:border-amber-500/40 transition-colors">
                          <Icon className="w-4 h-4" />
                        </div>
                      </div>

                      {/* Title & Concise Copy */}
                      <div className="flex-1 flex flex-col justify-start space-y-1.5">
                        <h3 className="text-sm sm:text-base font-black text-slate-900 dark:text-white leading-snug group-hover:text-amber-700 dark:group-hover:text-amber-400 transition-colors">
                          {card.title}
                        </h3>
                        <p className="text-[11px] sm:text-xs text-stone-600 dark:text-zinc-400 leading-relaxed line-clamp-2 sm:line-clamp-3">
                          {card.summary}
                        </p>
                      </div>

                      {/* Footer Row: Unboxed Metadata / Barber Accent Dots + Action */}
                      <div className="pt-2.5 mt-auto border-t border-stone-100 dark:border-zinc-800/80 flex items-center justify-between gap-2 text-[11px] sm:text-xs flex-shrink-0">
                        {card.showBarberTones ? (
                          <div className="flex items-center gap-1.5 min-w-0">
                            {barberRoster.slice(0, 4).map((b) => {
                              const tone = getBarberIdentityTokens(b.id, b.nameAr, b.colorKey);
                              return (
                                <span
                                  key={b.id}
                                  title={b.nameAr}
                                  className={`w-2.5 h-2.5 rounded-full flex-shrink-0 ${tone.dotClass}`}
                                />
                              );
                            })}
                          </div>
                        ) : (
                          <span className="text-stone-500 dark:text-zinc-400 font-medium truncate tabular-nums">
                            {card.metaLine}
                          </span>
                        )}

                        <span className="inline-flex items-center gap-1 font-bold text-amber-700 dark:text-amber-400 whitespace-nowrap flex-shrink-0">
                          <span className="hidden sm:inline">{card.ctaLabel}</span>
                          <RouteArrow className="w-3.5 h-3.5 transition-transform duration-150 group-hover:translate-x-0.5 rtl:group-hover:-translate-x-0.5" />
                        </span>
                      </div>
                    </a>
                  );
                })}
              </div>

              <SalonQuickSummaryStrip
                googleMapsUrl={salonSettings.googleMapsUrl}
                onOpenBooking={() => navigateToRoute('booking')}
                onOpenTrackBooking={() => navigateToRoute('track')}
                onNavigateToSection={handleNavigateToSection}
                onNavigateRoute={(route) => navigateToRoute(route)}
              />
            </section>
          </>
        )}

        {currentRoute === 'services' && (
          <ServicesSection
            selectedIds={selectedServiceIds}
            onToggleServiceId={handleToggleServiceId}
            onSetServiceIds={setSelectedServiceIds}
            colorConfig={colorConfig}
            onChangeColorConfig={setColorConfig}
            proteinPrice={proteinPrice}
            onChangeProteinPrice={setProteinPrice}
            pricingResult={pricingResult}
            proteinGiftServiceId={proteinGiftServiceId}
            onSwapProteinGift={handleSwapProteinGift}
            onRemoveProteinGift={handleRemoveProteinGift}
            onRestoreProteinGift={handleRestoreProteinGift}
            noWaitRequested={noWaitRequested}
            onToggleNoWaitRequested={() => setNoWaitRequested((p) => !p)}
            onProceedToBooking={() => navigateToRoute('booking')}
          />
        )}

        {currentRoute === 'booking' && (
          <BookingSection
            isEmbeddedModal={false}
            onRequestClose={() => navigateToRoute('home')}
            pricingResult={pricingResult}
            colorConfig={colorConfig}
            onChangeColorConfig={setColorConfig}
            proteinPrice={proteinPrice}
            selectedBarberId={selectedBarberId}
            onSelectBarberId={setSelectedBarberId}
            selectedServiceIds={selectedServiceIds}
            onToggleServiceId={handleToggleServiceId}
            onSetServiceIds={setSelectedServiceIds}
            proteinGiftServiceId={proteinGiftServiceId}
            onSwapProteinGift={handleSwapProteinGift}
            onRemoveProteinGift={handleRemoveProteinGift}
            onRestoreProteinGift={handleRestoreProteinGift}
            noWaitRequested={noWaitRequested}
            onToggleNoWaitRequested={() => setNoWaitRequested((p) => !p)}
            onBookingConfirmed={(booking) => {
              if (booking.clientPhone) setActiveClientPhone(booking.clientPhone);
            }}
            onClientIdentified={(phone) => setActiveClientPhone(phone)}
            onOpenTrackBooking={(ticket) =>
              navigateToRoute('track', { trackQuery: ticket })
            }
          />
        )}

        {currentRoute === 'track' && (
          <TrackBookingModal
            inlinePage
            isOpen
            onClose={() => navigateToRoute('home')}
            onBookNew={() => navigateToRoute('booking')}
            initialSearch={trackSearchInitial}
          />
        )}

        {currentRoute === 'barbers' && (
          <TeamSection
            onSelectBarberToBook={(barberId) => {
              setSelectedBarberId(barberId);
              navigateToRoute('booking');
            }}
          />
        )}

        {currentRoute === 'gallery' && (
          <GallerySection onOpenBooking={() => navigateToRoute('booking')} />
        )}

        {currentRoute === 'loyalty' && (
          <LoyaltyProgramSection
            activeClientPhone={activeClientPhone}
            onClientIdentified={(phone) => setActiveClientPhone(phone)}
            onClearClient={() => setActiveClientPhone('')}
            onOpenBooking={() => navigateToRoute('booking')}
            onOpenTrackBooking={(query) =>
              navigateToRoute('track', { trackQuery: query || '' })
            }
          />
        )}

        {currentRoute === 'reviews' && <ReviewsSection />}

        {currentRoute === 'faq' && <FAQSection />}

        {(currentRoute === 'about' ||
          currentRoute === 'contact' ||
          currentRoute === 'privacy' ||
          currentRoute === 'terms') && (
          <PublicInfoPage
            section={currentRoute}
            onNavigateRoute={(route) => navigateToRoute(route)}
            onOpenBooking={() => navigateToRoute('booking')}
          />
        )}
      </main>

      {/* 3. Persistent Footer Across All Public Pages */}
      <Footer
        onOpenBooking={() => navigateToRoute('booking')}
        onOpenTrackBooking={() => navigateToRoute('track')}
        onOpenAdmin={() => navigateToRoute('admin')}
        onNavigateToSection={handleNavigateToSection}
        onNavigateRoute={(route) => navigateToRoute(route)}
      />

      {/* 4. Slide-Out Drawer Menu */}
      <DrawerMenu
        isOpen={isDrawerOpen}
        onClose={() => setIsDrawerOpen(false)}
        onOpenAdmin={() => navigateToRoute('admin')}
        onOpenBookingModal={() => navigateToRoute('booking')}
        onNavigateToSection={handleNavigateToSection}
        onNavigateRoute={(route) => navigateToRoute(route)}
        onOpenTrackBooking={() => navigateToRoute('track')}
        onSelectBarberForBooking={(barberId) => {
          setSelectedBarberId(barberId);
          navigateToRoute('booking');
        }}
        selectedServiceIds={selectedServiceIds}
        onSelectServiceForBooking={handleSelectServiceForBooking}
      />

      {/* 5. Floating Mobile Quick Action Bar */}
      <aside
        aria-label={ui.mobileBarAria}
        className="sm:hidden fixed bottom-3 inset-x-3 z-40 max-w-md mx-auto bg-white dark:bg-[#13151B] p-2 rounded-2xl border border-stone-200 dark:border-zinc-800 shadow-lg flex items-center gap-2"
      >
        <a
          href={normalizeSalonTelHref(salonSettings.salonPhone)}
          aria-label={ui.mobileCallAria}
          title={formatSalonDisplayPhone(salonSettings.salonPhone)}
          className="min-h-[44px] min-w-[44px] rounded-xl bg-stone-100 hover:bg-stone-200/80 dark:bg-zinc-900 dark:hover:bg-zinc-800 border border-stone-200 dark:border-zinc-800 text-slate-700 dark:text-zinc-200 flex items-center justify-center active:scale-95 transition-all flex-shrink-0"
        >
          <Phone className="w-4 h-4 text-amber-700 dark:text-amber-400" />
        </a>

        <a
          href={ROUTE_PATHS.track}
          onClick={(e) => {
            e.preventDefault();
            navigateToRoute('track');
          }}
          className="min-h-[44px] px-3.5 rounded-xl bg-stone-100 hover:bg-stone-200/80 dark:bg-zinc-900 dark:hover:bg-zinc-800 border border-stone-200 dark:border-zinc-800 text-slate-900 dark:text-white font-bold text-xs flex items-center justify-center gap-1.5 active:scale-95 transition-all cursor-pointer whitespace-nowrap flex-shrink-0"
          title={ui.mobileTrackTitle}
          aria-label={ui.mobileTrackTitle}
        >
          <Ticket className="w-4 h-4 text-amber-700 dark:text-amber-400 flex-shrink-0" />
          <span>{ui.mobileTrackShort}</span>
        </a>

        <a
          href={ROUTE_PATHS.booking}
          onClick={(e) => {
            e.preventDefault();
            navigateToRoute('booking');
          }}
          className="flex-1 min-h-[44px] px-4 rounded-xl bg-amber-600 hover:bg-amber-500 active:scale-[0.98] text-white font-black text-xs flex items-center justify-center gap-2 shadow-sm transition-all cursor-pointer whitespace-nowrap"
        >
          <Scissors className="w-4 h-4 flex-shrink-0" />
          <span>{ui.mobileBookLabel}</span>
        </a>
      </aside>

      {/* 6. Right-Side High-Contrast Quick Scroll Control */}
      <QuickScrollControl hidden={isDrawerOpen} />

      {/* 7. Floating WhatsApp Quick Message Button */}
      <FloatingWhatsAppButton
        pricingResult={pricingResult}
        selectedBarberId={selectedBarberId}
        hidden={isDrawerOpen}
      />

      {/* 8. Smart Customer Assistant */}
      <SalonSmartAssistant
        selectedBarberId={selectedBarberId}
        onOpenBooking={() => navigateToRoute('booking')}
        hidden={isDrawerOpen}
      />
    </div>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <LanguageProvider>
        <Analytics debug={false} beforeSend={shouldSendVercelAnalyticsEvent} />
        <SalonBoumlikApp />
      </LanguageProvider>
    </ThemeProvider>
  );
}
