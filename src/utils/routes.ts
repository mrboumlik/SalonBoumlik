import { Language } from '../types';
import { pickLang } from './i18n';
import type { HomepageSectionKey } from '../components/DrawerMenu';
import type { PublicInfoSection } from '../components/PublicInfoModal';

export type AppRouteKey =
  | 'home'
  | 'services'
  | 'booking'
  | 'track'
  | 'barbers'
  | 'loyalty'
  | 'reviews'
  | 'gallery'
  | 'faq'
  | 'contact'
  | 'about'
  | 'privacy'
  | 'terms'
  | 'admin';

export const CANONICAL_ORIGIN = 'https://www.salonboumlik.com';

export const ROUTE_PATHS: Record<AppRouteKey, string> = {
  home: '/',
  services: '/services',
  booking: '/booking',
  track: '/track',
  barbers: '/barbers',
  loyalty: '/loyalty',
  reviews: '/reviews',
  gallery: '/gallery',
  faq: '/faq',
  contact: '/contact',
  about: '/about',
  privacy: '/privacy',
  terms: '/terms',
  admin: '/admin',
};

export const SECTION_TO_ROUTE: Record<HomepageSectionKey, AppRouteKey> = {
  services: 'services',
  loyalty: 'loyalty',
  team: 'barbers',
  reviews: 'reviews',
  faq: 'faq',
  contact: 'contact',
};

export const INFO_TO_ROUTE: Record<PublicInfoSection, AppRouteKey> = {
  about: 'about',
  contact: 'contact',
  privacy: 'privacy',
  terms: 'terms',
};

const PATHNAME_TO_ROUTE: Record<string, AppRouteKey> = {
  '/': 'home',
  '/home': 'home',
  '/services': 'services',
  '/booking': 'booking',
  '/book': 'booking',
  '/track': 'track',
  '/barbers': 'barbers',
  '/team': 'barbers',
  '/loyalty': 'loyalty',
  '/reviews': 'reviews',
  '/gallery': 'gallery',
  '/faq': 'faq',
  '/contact': 'contact',
  '/about': 'about',
  '/privacy': 'privacy',
  '/terms': 'terms',
  '/admin': 'admin',
};

const HASH_TO_ROUTE: Record<string, AppRouteKey> = {
  '#admin': 'admin',
  '#section-services': 'services',
  '#services': 'services',
  '#booking': 'booking',
  '#track': 'track',
  '#section-team': 'barbers',
  '#team': 'barbers',
  '#barbers': 'barbers',
  '#section-loyalty': 'loyalty',
  '#loyalty': 'loyalty',
  '#section-reviews': 'reviews',
  '#reviews': 'reviews',
  '#gallery': 'gallery',
  '#section-faq': 'faq',
  '#faq': 'faq',
  '#section-contact': 'contact',
  '#contact': 'contact',
  '#about': 'about',
  '#privacy': 'privacy',
  '#terms': 'terms',
};

export function normalizePathname(pathname: string): string {
  const raw = (pathname || '/').split('?')[0].split('#')[0].trim().toLowerCase();
  if (!raw || raw === '/') return '/';
  return raw.replace(/\/+$/, '') || '/';
}

export function resolveRouteFromLocation(
  pathname: string,
  hash: string = '',
  search: string = ''
): { route: AppRouteKey; canonicalPath: string; trackQuery?: string } {
  const cleanHash = (hash || '').trim();
  const lowerHash = cleanHash.toLowerCase();

  if (lowerHash.includes('admin')) {
    return { route: 'admin', canonicalPath: ROUTE_PATHS.admin };
  }

  // Handle legacy #checkin=... or #track=... deep links
  if (lowerHash.includes('checkin=') || lowerHash.includes('track=')) {
    const keyMatch = lowerHash.includes('checkin=') ? /checkin=/i : /track=/i;
    const part = cleanHash.split(keyMatch)[1] || '';
    let ticket = '';
    try {
      ticket = decodeURIComponent(part.split('&')[0] || '').trim();
    } catch {
      ticket = (part.split('&')[0] || '').trim();
    }
    return {
      route: 'track',
      canonicalPath: ROUTE_PATHS.track,
      trackQuery: ticket || undefined,
    };
  }

  // Handle direct URL ?track=... search parameter
  if (search) {
    try {
      const params = new URLSearchParams(search);
      const qTrack = (params.get('track') || params.get('checkin') || '').trim();
      if (qTrack) {
        return {
          route: 'track',
          canonicalPath: ROUTE_PATHS.track,
          trackQuery: qTrack,
        };
      }
    } catch {
      // ignore malformed search params
    }
  }

  const normalizedPath = normalizePathname(pathname);
  const directMatch = PATHNAME_TO_ROUTE[normalizedPath];
  if (directMatch) {
    return {
      route: directMatch,
      canonicalPath: ROUTE_PATHS[directMatch],
    };
  }

  const hashMatch = HASH_TO_ROUTE[lowerHash];
  if (hashMatch) {
    return {
      route: hashMatch,
      canonicalPath: ROUTE_PATHS[hashMatch],
    };
  }

  return {
    route: 'home',
    canonicalPath: '/',
  };
}

export function getRouteLabel(route: AppRouteKey, lang: Language): string {
  switch (route) {
    case 'home':
      return pickLang(lang, {
        ar: 'الرئيسية',
        fr: 'Accueil',
        amz: 'ⴰⵙⵏⵓⴱⴳ',
        en: 'Home',
        es: 'Inicio',
      });
    case 'services':
      return pickLang(lang, {
        ar: 'الخدمات',
        fr: 'Services',
        amz: 'ⵜⵉⵏⴰⴼⵓⵜⵉⵏ',
        en: 'Services',
        es: 'Servicios',
      });
    case 'booking':
      return pickLang(lang, {
        ar: 'احجز موعد',
        fr: 'Réserver',
        amz: 'ⵃⵊⵣ',
        en: 'Book Now',
        es: 'Reservar',
      });
    case 'track':
      return pickLang(lang, {
        ar: 'تتبع الموعد',
        fr: 'Suivi',
        amz: 'ⴹⴼⵕ',
        en: 'Track',
        es: 'Seguir',
      });
    case 'barbers':
      return pickLang(lang, {
        ar: 'فريق الحلاقين',
        fr: 'Équipe de Barbiers',
        amz: 'ⵜⴰⵔⴰⴱⴱⵓⵜ ⵏ ⵉⵎⴽⵔⴰⴹⵏ',
        en: 'Barbers Team',
        es: 'Equipo de Barberos',
      });
    case 'gallery':
      return pickLang(lang, {
        ar: 'المعرض',
        fr: 'Galerie',
        amz: 'ⵜⵉⵡⵍⴰⴼⵉⵏ',
        en: 'Gallery',
        es: 'Galería',
      });
    case 'loyalty':
      return pickLang(lang, {
        ar: 'الولاء',
        fr: 'Fidélité',
        amz: 'ⵜⴰⵖⵓⵏⵉ',
        en: 'Loyalty',
        es: 'Fidelidad',
      });
    case 'reviews':
      return pickLang(lang, {
        ar: 'التقييمات',
        fr: 'Avis 5.0',
        amz: 'ⵉⵙⵓⵜⴰⴳ',
        en: 'Reviews',
        es: 'Reseñas',
      });
    case 'faq':
      return pickLang(lang, {
        ar: 'الأسئلة',
        fr: 'FAQ',
        amz: 'ⵉⵙⵇⵙⵉⵜⵏ',
        en: 'FAQ',
        es: 'FAQ',
      });
    case 'about':
      return pickLang(lang, {
        ar: 'من نحن',
        fr: 'À propos',
        amz: 'ⵖⵉⴼⵏⵖ',
        en: 'About',
        es: 'Nosotros',
      });
    case 'contact':
      return pickLang(lang, {
        ar: 'تواصل معنا',
        fr: 'Contact',
        amz: 'ⴰⵎⵢⴰⵡⴰⴹ',
        en: 'Contact',
        es: 'Contacto',
      });
    case 'privacy':
      return pickLang(lang, {
        ar: 'الخصوصية',
        fr: 'Confidentialité',
        amz: 'ⵜⵓⵙⵍⵉⴳⵜ',
        en: 'Privacy',
        es: 'Privacidad',
      });
    case 'terms':
      return pickLang(lang, {
        ar: 'الشروط',
        fr: 'Conditions',
        amz: 'ⵜⵉⴼⴰⴷⵉⵡⵉⵏ',
        en: 'Terms',
        es: 'Términos',
      });
    case 'admin':
      return pickLang(lang, {
        ar: 'الإدارة',
        fr: 'Administration',
        amz: 'ⵜⴰⵎⵙⵙⵓⴳⵓⵔⵜ',
        en: 'Admin',
        es: 'Admin',
      });
  }
}

export function getRouteSeoMeta(
  route: AppRouteKey,
  lang: Language
): { title: string; description: string; canonicalUrl: string } {
  const path = ROUTE_PATHS[route] || '/';
  const canonicalUrl = `${CANONICAL_ORIGIN}${path}`;

  switch (route) {
    case 'admin':
      return {
        title: 'فضاء الإدارة • صالون بومليك | Salon Boumlik',
        description: 'لوحة الإدارة الداخلية لصالون بومليك.',
        canonicalUrl,
      };
    case 'services':
      return {
        title: pickLang(lang, {
          ar: 'الخدمات والأثمنة | صالون بومليك تارودانت • Salon Boumlik',
          fr: 'Services & Tarifs | Salon Boumlik Taroudant',
          amz: 'ⵜⵉⵏⴰⴼⵓⵜⵉⵏ ⴷ ⵡⴰⵜⵉⴳⵏ | صالون بومليك تارودانت',
          en: 'Services & Pricing | Salon Boumlik Taroudant',
          es: 'Servicios y Tarifas | Salon Boumlik Taroudant',
        }),
        description: pickLang(lang, {
          ar: 'تصفح جميع خدمات الحلاقة الرجالية، تدريج الشعر، تشذيب اللحية، العناية بالوجه والباقات الخاصة مع الأثمنة في صالون بومليك بتارودانت.',
          fr: 'Découvrez nos prestations et tarifs pour hommes à Taroudant : coupes, dégradés, taille de barbe, soins du visage et packs.',
          amz: 'ⵥⵕ ⵎⴰⵕⵕⴰ ⵜⵉⵏⴰⴼⵓⵜⵉⵏ ⵏ ⵜⴽⵔⴹⴰ ⴷ ⵡⴰⵜⵉⴳⵏ ⴳ ⵙⴰⵍⵓⵏ ⴱⵓⵎⵍⵉⴽ ⵜⴰⵔⵓⴷⴰⵏⵜ.',
          en: 'Explore men’s haircuts, fades, beard sculpting, facial treatments, and combo packages with clear pricing at Salon Boumlik Taroudant.',
          es: 'Descubre todos los servicios de barbería masculina, degradados, barba y tratamientos con precios transparentes en Taroudant.',
        }),
        canonicalUrl,
      };
    case 'booking':
      return {
        title: pickLang(lang, {
          ar: 'حجز موعد فوري | صالون بومليك تارودانت • Salon Boumlik',
          fr: 'Réserver en ligne | Salon Boumlik Taroudant',
          amz: 'ⴰⵙⵔⵓⵙ ⵓⵙⵔⵉⴷ | صالون بومليك تارودانت',
          en: 'Online Booking | Salon Boumlik Taroudant',
          es: 'Reserva Online | Salon Boumlik Taroudant',
        }),
        description: pickLang(lang, {
          ar: 'احجز موعدك أونلاين في صالون بومليك بتارودانت واختر حلاقك المفضل والوقت المناسب واحصل على تذكرتك الفورية بدون انتظار.',
          fr: 'Réservez votre créneau en ligne chez Salon Boumlik à Taroudant : choisissez votre barbier, votre horaire et recevez votre ticket QR.',
          amz: 'ⵃⵊⵣ ⴰⵙⵉⵀⵍ ⵏⵏⴽ ⴳ ⵙⴰⵍⵓⵏ ⴱⵓⵎⵍⵉⴽ ⵜⴰⵔⵓⴷⴰⵏⵜ ⵡⴰⵔ ⴰⴳⴰⵏⵉ.',
          en: 'Book your appointment online at Salon Boumlik Taroudant: pick your barber, select a time slot, and receive an instant QR ticket.',
          es: 'Reserva tu cita online en Salon Boumlik Taroudant eligiendo tu barbero y horario con ticket QR inmediato.',
        }),
        canonicalUrl,
      };
    case 'track':
      return {
        title: pickLang(lang, {
          ar: 'تتبع الموعد والتذكرة | صالون بومليك • Salon Boumlik',
          fr: 'Suivi de Réservation & Ticket | Salon Boumlik Taroudant',
          amz: 'ⴰⴹⴼⴰⵕ ⵏ ⵓⵙⵉⵀⵍ | صالون بومليك',
          en: 'Track Appointment & Ticket | Salon Boumlik Taroudant',
          es: 'Seguimiento de Cita | Salon Boumlik Taroudant',
        }),
        description: pickLang(lang, {
          ar: 'تابع حالة موعدك وتذكرتك لحظة بلحظة في صالون بومليك، واستعرض رصيد الولاء أو سجل زياراتك برقم التذكرة أو الهاتف.',
          fr: 'Suivez votre rendez-vous en temps réel, consultez votre ticket QR et vos points de fidélité chez Salon Boumlik.',
          amz: 'ⴹⴼⵕ ⴰⵙⵉⵀⵍ ⵏⵏⴽ ⴷ ⵜⵉⴽⵉ ⵏⵏⴽ ⵙ ⵓⵙⵔⵉⴷ ⴳ ⵙⴰⵍⵓⵏ ⴱⵓⵎⵍⵉⴽ.',
          en: 'Check your live appointment status, QR arrival pass, and loyalty rewards at Salon Boumlik Taroudant.',
          es: 'Consulta en tiempo real el estado de tu cita, tu pase QR y tus puntos de fidelidad.',
        }),
        canonicalUrl,
      };
    case 'barbers':
      return {
        title: pickLang(lang, {
          ar: 'فريق الحلاقين | صالون بومليك تارودانت • Salon Boumlik',
          fr: 'Notre Équipe de Barbiers | Salon Boumlik Taroudant',
          amz: 'ⵜⴰⵔⴰⴱⴱⵓⵜ ⵏ ⵉⵎⴽⵔⴰⴹⵏ | صالون بومليك تارودانت',
          en: 'Our Barbers Team | Salon Boumlik Taroudant',
          es: 'Equipo de Barberos | Salon Boumlik Taroudant',
        }),
        description: pickLang(lang, {
          ar: 'تعرّف على فريق الحلاقين المحترفين في صالون بومليك بتارودانت: حسن ايت بومليك، أنور عريف، لحسن الهنز، وحمزة ايت بومليك.',
          fr: 'Rencontrez les maîtres barbiers de Salon Boumlik à Taroudant : Hassan Ait Boumlik, Anouar Arif, Lahcen Lhanz et l’équipe.',
          amz: 'ⵉⵙⵙⵏ ⵉⵎⴽⵔⴰⴹⵏ ⵏ ⵙⴰⵍⵓⵏ ⴱⵓⵎⵍⵉⴽ ⴳ ⵜⴰⵔⵓⴷⴰⵏⵜ ⵜⴰⵎⴰⵣⵉⵖⵜ.',
          en: 'Meet the master barbers of Salon Boumlik in Taroudant and choose your preferred barber for direct booking.',
          es: 'Conoce al equipo profesional de barberos de Salon Boumlik en Taroudant y reserva con tu favorito.',
        }),
        canonicalUrl,
      };
    case 'gallery':
      return {
        title: pickLang(lang, {
          ar: 'معرض الأعمال والصور | صالون بومليك تارودانت • Salon Boumlik',
          fr: 'Galerie & Réalisations | Salon Boumlik Taroudant',
          amz: 'ⵜⴰⵙⴽⴰⵍⴰ ⵏ ⵜⵡⵍⴰⴼⵉⵏ | صالون بومليك تارودانت',
          en: 'Work Gallery & Photos | Salon Boumlik Taroudant',
          es: 'Galería de Trabajos | Salon Boumlik Taroudant',
        }),
        description: pickLang(lang, {
          ar: 'شاهد أحدث قصات الشعر الرجالية، التدريج، تشذيب اللحية وأجواء صالون بومليك في تارودانت.',
          fr: 'Découvrez les coupes, dégradés, tailles de barbe et réalisations du Salon Boumlik à Taroudant.',
          amz: 'ⵥⵕ ⵜⵉⵡⵍⴰⴼⵉⵏ ⵏ ⵜⴽⵔⴹⵉⵡⵉⵏ ⴷ ⵉⵙⵉⵙⴼⵉⵡⵏ ⴳ ⵙⴰⵍⵓⵏ ⴱⵓⵎⵍⵉⴽ.',
          en: 'Browse recent haircuts, clean fades, beard sculpting, and lounge atmosphere at Salon Boumlik Taroudant.',
          es: 'Explora los últimos cortes, degradados y diseños de barba en Salon Boumlik Taroudant.',
        }),
        canonicalUrl,
      };
    case 'loyalty':
      return {
        title: pickLang(lang, {
          ar: 'برنامج الولاء والنقاط | صالون بومليك تارودانت',
          fr: 'Programme Fidélité & Points | Salon Boumlik Taroudant',
          amz: 'ⵜⴰⵖⵓⵏⵉ ⴷ ⵜⵏⵇⵇⵉⴹⵉⵏ | صالون بومليك',
          en: 'Loyalty Program & Rewards | Salon Boumlik Taroudant',
          es: 'Programa de Fidelidad | Salon Boumlik Taroudant',
        }),
        description: pickLang(lang, {
          ar: 'اجمع نقاط الولاء مع كل زيارة مؤكدة في صالون بومليك بتارودانت واستبدلها بتخفيضات وعلاجات مهداة.',
          fr: 'Cumulez des points de fidélité à chaque visite confirmée chez Salon Boumlik et débloquez remises et soins offerts.',
          amz: 'ⵙⵎⵓⵏ ⵜⵉⵏⵇⵇⵉⴹⵉⵏ ⴳ ⴽⵓ ⵜⵉⵔⵣⵉ ⵖⵔ ⵙⴰⵍⵓⵏ ⴱⵓⵎⵍⵉⴽ.',
          en: 'Earn points on every confirmed visit at Salon Boumlik Taroudant and redeem rewards starting from 5 visits.',
          es: 'Acumula puntos con cada visita confirmada en Salon Boumlik y canjéalos por descuentos y regalos.',
        }),
        canonicalUrl,
      };
    case 'reviews':
      return {
        title: pickLang(lang, {
          ar: 'تقييمات الزبناء 5.0 ★ | صالون بومليك تارودانت',
          fr: 'Avis Clients Google 5.0 ★ | Salon Boumlik Taroudant',
          amz: 'ⵉⵙⵓⵜⴰⴳ 5.0 ★ | صالون بومليك تارودانت',
          en: 'Client Reviews 5.0 ★ | Salon Boumlik Taroudant',
          es: 'Reseñas Google 5.0 ★ | Salon Boumlik Taroudant',
        }),
        description: pickLang(lang, {
          ar: 'اطلع على آراء وتقييمات زبناء صالون بومليك بتارودانت بتقييم 5.0 نجوم على خرائط Google.',
          fr: 'Consultez les avis clients vérifiés 5.0 ★ sur Google Maps pour Salon Boumlik à Taroudant.',
          amz: 'ⵥⵕ ⵜⴰⵏⵏⴰⵢⵉⵏ 5.0 ★ ⵏ ⵉⵎⵙⴰⵖⵏ ⵏ ⵙⴰⵍⵓⵏ ⴱⵓⵎⵍⵉⴽ.',
          en: 'Read verified 5.0 ★ client reviews for Salon Boumlik in Taroudant.',
          es: 'Lee reseñas verificadas de 5.0 ★ sobre Salon Boumlik en Taroudant.',
        }),
        canonicalUrl,
      };
    case 'faq':
      return {
        title: pickLang(lang, {
          ar: 'الأسئلة الشائعة والسياسات | صالون بومليك تارودانت',
          fr: 'FAQ & Règles du Salon | Salon Boumlik Taroudant',
          amz: 'ⵉⵙⵇⵙⵉⵜⵏ | صالون بومليك تارودانت',
          en: 'FAQ & Salon Policies | Salon Boumlik Taroudant',
          es: 'Preguntas Frecuentes | Salon Boumlik Taroudant',
        }),
        description: pickLang(lang, {
          ar: 'إجابات واضحة حول أوقات العمل، طرق الحجز، الإلغاء، التحويل البنكي CIH ومزايا صالون بومليك بتارودانت.',
          fr: 'Réponses sur les horaires, réservations en ligne, paiements CIH et politiques du Salon Boumlik à Taroudant.',
          amz: 'ⵉⵙⵇⵙⵉⵜⵏ ⵖⴼ ⵡⴰⴽⵓⴷ ⴷ ⵓⵙⵔⵓⵙ ⴳ ⵙⴰⵍⵓⵏ ⴱⵓⵎⵍⵉⴽ.',
          en: 'Answers about opening hours, booking rules, CIH transfers, and client policies at Salon Boumlik Taroudant.',
          es: 'Respuestas sobre horarios, reservas, pagos CIH y normas del salón en Taroudant.',
        }),
        canonicalUrl,
      };
    case 'contact':
      return {
        title: pickLang(lang, {
          ar: 'تواصل معنا والموقع | صالون بومليك تارودانت',
          fr: 'Contact & Localisation | Salon Boumlik Taroudant',
          amz: 'ⴰⵎⵢⴰⵡⴰⴹ ⴷ ⵓⴷⵖⴰⵔ | صالون بومليك تارودانت',
          en: 'Contact & Location | Salon Boumlik Taroudant',
          es: 'Contacto y Ubicación | Salon Boumlik Taroudant',
        }),
        description: pickLang(lang, {
          ar: 'اتصل بصالون بومليك بتارودانت عبر الهاتف أو WhatsApp، أو استخدم خرائط Google ورموز QR للوصول السريع.',
          fr: 'Contactez Salon Boumlik à Taroudant par téléphone, WhatsApp, email, QR codes ou trouvez l’itinéraire sur Google Maps.',
          amz: 'ⵏⵢⴰⵍⴽⴰⵎ ⴷ ⵙⴰⵍⵓⵏ ⴱⵓⵎⵍⵉⴽ ⴳ ⵜⴰⵔⵓⴷⴰⵏⵜ ⵙ ⵓⵜⵉⵍⵉⴼⵓⵏ ⵏⵖ WhatsApp.',
          en: 'Reach Salon Boumlik in Taroudant via phone, WhatsApp, QR codes, or Google Maps directions.',
          es: 'Contacta con Salon Boumlik en Taroudant por teléfono, WhatsApp, códigos QR o Google Maps.',
        }),
        canonicalUrl,
      };
    case 'about':
      return {
        title: pickLang(lang, {
          ar: 'من نحن | صالون بومليك تارودانت منذ 2016',
          fr: 'À propos | Salon Boumlik Taroudant depuis 2016',
          amz: 'ⵖⵉⴼⵏⵖ | صالون بومليك تارودانت',
          en: 'About Us | Salon Boumlik Taroudant Since 2016',
          es: 'Sobre Nosotros | Salon Boumlik Taroudant',
        }),
        description: pickLang(lang, {
          ar: 'تعرّف على قصة صالون بومليك بتارودانت منذ 2016، فريق الحلاقة، فضاء الانتظار، والواي فاي المجاني.',
          fr: 'Découvrez l’histoire de Salon Boumlik à Taroudant depuis 2016, notre salon climatisé, Wi-Fi fibre et accueil chaleureux.',
          amz: 'ⵉⵙⵙⵏ ⴰⵎⵣⵔⵓⵢ ⵏ ⵙⴰⵍⵓⵏ ⴱⵓⵎⵍⵉⴽ ⴳ ⵜⴰⵔⵓⴷⴰⵏⵜ ⵙⴳ 2016.',
          en: 'Discover the story of Salon Boumlik in Taroudant since 2016, our barbers, climate-controlled lounge, and hospitality.',
          es: 'Conoce la historia de Salon Boumlik en Taroudant desde 2016, nuestro equipo y servicios.',
        }),
        canonicalUrl,
      };
    case 'privacy':
      return {
        title: pickLang(lang, {
          ar: 'سياسة الخصوصية وحماية المعطيات | صالون بومليك',
          fr: 'Politique de Confidentialité (Loi 09-08) | Salon Boumlik',
          amz: 'ⵜⴰⵙⵔⵜⵉⵜ ⵏ ⵜⵓⵙⵍⵉⴳⵜ | صالون بومليك',
          en: 'Privacy Policy (Law 09-08) | Salon Boumlik',
          es: 'Política de Privacidad | Salon Boumlik',
        }),
        description: pickLang(lang, {
          ar: 'توضيح شفاف لحماية معطيات الزبناء الشخصية وحقوقهم وفق مبادئ القانون 09-08 في صالون بومليك بتارودانت.',
          fr: 'Transparence et protection de vos données personnelles selon les principes de la loi marocaine 09-08.',
          amz: 'ⴰⴼⵔⴰⴳ ⵏ ⵉⵙⴼⴽⴰ ⵏ ⵉⵎⵙⴰⵖⵏ ⵙ ⵓⵙⵍⴳⵏ 09-08.',
          en: 'How Salon Boumlik protects client personal records and honors Law 09-08 data privacy rights.',
          es: 'Transparencia y protección de tus datos personales conforme a los principios de la Ley 09-08.',
        }),
        canonicalUrl,
      };
    case 'terms':
      return {
        title: pickLang(lang, {
          ar: 'شروط الاستخدام وسياسة الحجز | صالون بومليك',
          fr: "Conditions d'Utilisation | Salon Boumlik Taroudant",
          amz: 'ⵜⵉⴼⴰⴷⵉⵡⵉⵏ ⵏ ⵓⵙⵎⵔⵙ | صالون بومليك',
          en: 'Terms of Use | Salon Boumlik Taroudant',
          es: 'Términos de Uso | Salon Boumlik Taroudant',
        }),
        description: pickLang(lang, {
          ar: 'ضوابط الحجز العادل، الالتزام بالمواعيد، الإلغاء، والخدمات الرجالية في صالون بومليك بتارودانت.',
          fr: 'Règles de réservation équitable, ponctualité, annulations et prestations exclusivement masculines.',
          amz: 'ⵉⵍⵓⴳⴰⵏ ⵏ ⵓⵙⵔⵓⵙ ⴳ ⵙⴰⵍⵓⵏ ⴱⵓⵎⵍⵉⴽ.',
          en: 'Fair booking cap, punctuality guidelines, cancellation etiquette, and men-only services at Salon Boumlik.',
          es: 'Normas de reserva justa, puntualidad, cancelaciones y servicios masculinos en Salon Boumlik.',
        }),
        canonicalUrl,
      };
    case 'home':
    default:
      return {
        title: pickLang(lang, {
          ar: 'صالون بومليك | حلاقة رجالية بتارودانت وحجز فوري • Salon Boumlik',
          fr: 'Salon Boumlik Taroudant | Coiffeur & Barbier Homme — Réservation en ligne',
          amz: 'ⵙⴰⵍⵓⵏ ⴱⵓⵎⵍⵉⴽ | ⵜⴰⴽⵔⴹⴰ ⵏ ⵉⵔⴳⴰⵣⵏ ⴳ ⵜⴰⵔⵓⴷⴰⵏⵜ • Salon Boumlik',
          en: "Salon Boumlik Taroudant | Men's Barbershop & Instant Online Booking",
          es: 'Salon Boumlik Taroudant | Barbería Masculina y Reserva Online Rápida',
        }),
        description: pickLang(lang, {
          ar: 'صالون بومليك للحلاقة الرجالية في تارودانت (شارع بئر أنزران): قصات عصرية، تشذيب اللحية، وعناية متكاملة مع حجز إلكتروني سريع وتذكرة فورية بدون انتظار.',
          fr: 'Salon Boumlik à Taroudant (Rue Bir Anzarane) : coupes homme modernes, taille de barbe soignée et réservation en ligne rapide avec ticket instantané sans attente.',
          amz: 'ⵙⴰⵍⵓⵏ ⴱⵓⵎⵍⵉⴽ ⵉ ⵜⴽⵔⴹⴰ ⵏ ⵉⵔⴳⴰⵣⵏ ⴳ ⵜⴰⵔⵓⴷⴰⵏⵜ (ⴱⵉⵔ ⴰⵏⵣⴰⵔⴰⵏ): ⵜⴰⴽⵔⴹⴰ ⵜⴰⵜⵔⴰⵔⵜ, ⵜⴰⵎⴰⵔⵜ ⴷ ⵓⵙⵉⵀⴰⵔ ⴰⵍⵉⴽⵜⵕⵓⵏⵉ ⵡⴰⵔ ⴰⴳⴰⵏⵉ.',
          en: "Salon Boumlik in Taroudant (Rue Bir Anzarane): precision men's haircuts, clean fades, beard styling, and fast online booking with instant queue tickets.",
          es: 'Salon Boumlik en Taroudant (Rue Bir Anzarane): cortes masculinos modernos, arreglo de barba y reserva online rápida con ticket inmediato sin esperas.',
        }),
        canonicalUrl: `${CANONICAL_ORIGIN}/`,
      };
  }
}

export const HEADER_NAV_ROUTES: AppRouteKey[] = [
  'home',
  'services',
  'booking',
  'track',
  'barbers',
  'gallery',
  'loyalty',
  'reviews',
  'about',
  'contact',
];
