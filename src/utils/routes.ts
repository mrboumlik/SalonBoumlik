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
  | 'rules'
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
  rules: '/rules',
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
  '/rules': 'rules',
  '/salon-rules': 'rules',
  '/reglement': 'rules',
  '/admin': 'admin',
  '/caisse': 'admin',
  '/staff': 'admin',
  '/barber': 'admin',
  '/security': 'admin',
  '/pin': 'admin',
  '/biometric': 'admin',
  '/internal': 'admin',
  '/private': 'admin',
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
  '#rules': 'rules',
};

const MALFORMED_EXTERNAL_PATH_RE = /^\/https?(?::|\/|%3a|%2f)|^\/wa\.me(?:\/|$)/i;

export function normalizePathname(pathname: string): string {
  if (!pathname) return '/';
  if (MALFORMED_EXTERNAL_PATH_RE.test(pathname)) {
    return '/';
  }
  const raw = pathname.split('?')[0].split('#')[0].trim().toLowerCase();
  if (!raw || raw === '/') return '/';
  return raw.replace(/\/+$/, '') || '/';
}

export function resolveBarberIdFromPathOrSearch(
  pathname: string,
  search: string = ''
): string | null {
  if (search) {
    try {
      const params = new URLSearchParams(search);
      const qBarber = (params.get('qrBarber') || params.get('barber') || '').trim();
      if (qBarber && /^[a-zA-Z0-9_-]{2,64}$/.test(qBarber)) {
        return qBarber.toLowerCase();
      }
    } catch {
      // ignore malformed query string
    }
  }

  const rawPath = (pathname || '/').split('?')[0].split('#')[0].trim().replace(/\/+$/, '');
  const match = rawPath.match(/^\/(?:b|barber|book)\/([a-zA-Z0-9_-]{2,64})$/i);
  if (match?.[1]) {
    return match[1].toLowerCase();
  }
  return null;
}

export function resolveRouteFromLocation(
  pathname: string,
  hash: string = '',
  search: string = ''
): { route: AppRouteKey; canonicalPath: string; trackQuery?: string; qrBarberId?: string } {
  // If malformed /https://..., /http://..., or /wa.me/... URL, resolve safely to home
  if (MALFORMED_EXTERNAL_PATH_RE.test(pathname)) {
    return { route: 'home', canonicalPath: '/' };
  }

  const cleanHash = (hash || '').trim();
  const lowerHash = cleanHash.toLowerCase();

  if (
    lowerHash.includes('admin') ||
    /^\/(?:admin|private|internal|staff|barber|caisse|security|pin|biometric)(?:\/|$)/i.test(pathname)
  ) {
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

  // Handle per-barber QR booking deep links (/b/<barberId>, /barber/<barberId>, ?barber=<barberId>)
  const qrBarberId = resolveBarberIdFromPathOrSearch(pathname, search);
  if (qrBarberId) {
    return {
      route: 'booking',
      canonicalPath: `/b/${encodeURIComponent(qrBarberId)}`,
      qrBarberId,
    };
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
        zh: '首页',
        pt: 'Início',
        de: 'Startseite',
        hi: 'होम',
      });
    case 'services':
      return pickLang(lang, {
        ar: 'الخدمات',
        fr: 'Services',
        amz: 'ⵜⵉⵏⴰⴼⵓⵜⵉⵏ',
        en: 'Services',
        es: 'Servicios',
        zh: '服务项目',
        pt: 'Serviços',
        de: 'Leistungen',
        hi: 'सेवाएँ',
      });
    case 'booking':
      return pickLang(lang, {
        ar: 'احجز موعد',
        fr: 'Réserver',
        amz: 'ⵃⵊⵣ',
        en: 'Book Now',
        es: 'Reservar',
        zh: '立即预约',
        pt: 'Reservar',
        de: 'Jetzt buchen',
        hi: 'अभी बुक करें',
      });
    case 'track':
      return pickLang(lang, {
        ar: 'تتبع الموعد',
        fr: 'Suivi',
        amz: 'ⴹⴼⵕ',
        en: 'Track',
        es: 'Seguir',
        zh: '查询预约',
        pt: 'Acompanhar',
        de: 'Status',
        hi: 'ट्रैक करें',
      });
    case 'barbers':
      return pickLang(lang, {
        ar: 'فريق الحلاقين',
        fr: 'Équipe de Barbiers',
        amz: 'ⵜⴰⵔⴰⴱⴱⵓⵜ ⵏ ⵉⵎⴽⵔⴰⴹⵏ',
        en: 'Barbers Team',
        es: 'Equipo de Barberos',
        zh: '理发师团队',
        pt: 'Equipe de Barbeiros',
        de: 'Barbier-Team',
        hi: 'नाई टीम',
      });
    case 'gallery':
      return pickLang(lang, {
        ar: 'المعرض',
        fr: 'Galerie',
        amz: 'ⵜⵉⵡⵍⴰⴼⵉⵏ',
        en: 'Gallery',
        es: 'Galería',
        zh: '作品图库',
        pt: 'Galeria',
        de: 'Galerie',
        hi: 'गैलरी',
      });
    case 'loyalty':
      return pickLang(lang, {
        ar: 'الولاء',
        fr: 'Fidélité',
        amz: 'ⵜⴰⵖⵓⵏⵉ',
        en: 'Loyalty',
        es: 'Fidelidad',
        zh: '会员积分',
        pt: 'Fidelidade',
        de: 'Treuepunkte',
        hi: 'लॉयल्टी',
      });
    case 'reviews':
      return pickLang(lang, {
        ar: 'التقييمات',
        fr: 'Avis 5.0',
        amz: 'ⵉⵙⵓⵜⴰⴳ',
        en: 'Reviews',
        es: 'Reseñas',
        zh: '顾客评价 5.0',
        pt: 'Avaliações 5.0',
        de: 'Bewertungen 5.0',
        hi: 'समीक्षाएं 5.0',
      });
    case 'faq':
      return pickLang(lang, {
        ar: 'الأسئلة',
        fr: 'FAQ',
        amz: 'ⵉⵙⵇⵙⵉⵜⵏ',
        en: 'FAQ',
        es: 'FAQ',
        zh: '常见问题',
        pt: 'Perguntas',
        de: 'FAQ',
        hi: 'सामान्य प्रश्न',
      });
    case 'about':
      return pickLang(lang, {
        ar: 'من نحن',
        fr: 'À propos',
        amz: 'ⵖⵉⴼⵏⵖ',
        en: 'About',
        es: 'Nosotros',
        zh: '关于我们',
        pt: 'Sobre nós',
        de: 'Über uns',
        hi: 'हमारे बारे में',
      });
    case 'contact':
      return pickLang(lang, {
        ar: 'تواصل معنا',
        fr: 'Contact',
        amz: 'ⴰⵎⵢⴰⵡⴰⴹ',
        en: 'Contact',
        es: 'Contacto',
        zh: '联系我们',
        pt: 'Contato',
        de: 'Kontakt',
        hi: 'संपर्क',
      });
    case 'privacy':
      return pickLang(lang, {
        ar: 'الخصوصية',
        fr: 'Confidentialité',
        amz: 'ⵜⵓⵙⵍⵉⴳⵜ',
        en: 'Privacy',
        es: 'Privacidad',
        zh: '隐私政策',
        pt: 'Privacidade',
        de: 'Datenschutz',
        hi: 'गोपनीयता',
      });
    case 'terms':
      return pickLang(lang, {
        ar: 'الشروط',
        fr: 'Conditions',
        amz: 'ⵜⵉⴼⴰⴷⵉⵡⵉⵏ',
        en: 'Terms',
        es: 'Términos',
        zh: '服务条款',
        pt: 'Termos',
        de: 'Bedingungen',
        hi: 'नियम व शर्तें',
      });
    case 'rules':
      return pickLang(lang, {
        ar: 'قوانين المحل',
        fr: 'Règlement du Salon',
        amz: 'ⵉⵍⵓⴳⴰⵏ ⵏ ⵓⵙⴰⵍⵓⵏ',
        en: 'Salon Rules',
        es: 'Reglas del Salón',
        zh: '店内规则',
        pt: 'Regras do Salão',
        de: 'Salonregeln',
        hi: 'सैलून नियम',
      });
    case 'admin':
      return pickLang(lang, {
        ar: 'الإدارة',
        fr: 'Administration',
        amz: 'ⵜⴰⵎⵙⵙⵓⴳⵓⵔⵜ',
        en: 'Admin',
        es: 'Admin',
        zh: '管理后台',
        pt: 'Administração',
        de: 'Verwaltung',
        hi: 'एडमिन',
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
          zh: '服务与价格 | 塔鲁丹特 Salon Boumlik',
          pt: 'Serviços e Preços | Salon Boumlik Taroudant',
          de: 'Leistungen & Preise | Salon Boumlik Taroudant',
          hi: 'सेवाएँ व मूल्य | सैलून बूमलिक तारूदांत',
        }),
        description: pickLang(lang, {
          ar: 'تصفح جميع خدمات الحلاقة الرجالية، تدريج الشعر، تشذيب اللحية، العناية بالوجه والباقات الخاصة مع الأثمنة في صالون بومليك بتارودانت.',
          fr: 'Découvrez nos prestations et tarifs pour hommes à Taroudant : coupes, dégradés, taille de barbe, soins du visage et packs.',
          amz: 'ⵥⵕ ⵎⴰⵕⵕⴰ ⵜⵉⵏⴰⴼⵓⵜⵉⵏ ⵏ ⵜⴽⵔⴹⴰ ⴷ ⵡⴰⵜⵉⴳⵏ ⴳ ⵙⴰⵍⵓⵏ ⴱⵓⵎⵍⵉⴽ ⵜⴰⵔⵓⴷⴰⵏⵜ.',
          en: 'Explore men’s haircuts, fades, beard sculpting, facial treatments, and combo packages with clear pricing at Salon Boumlik Taroudant.',
          es: 'Descubre todos los servicios de barbería masculina, degradados, barba y tratamientos con precios transparentes en Taroudant.',
          zh: '探索塔鲁丹特 Salon Boumlik 男士理发、渐变修剪、胡须造型、面部护理及透明套餐价格。',
          pt: 'Descubra cortes masculinos, degradês, barba, cuidados faciais e pacotes com preços claros no Salon Boumlik em Taroudant.',
          de: 'Entdecken Sie Herrenhaarschnitte, Fades, Bartpflege, Gesichtsbehandlungen und Kombi-Pakete mit klaren Preisen im Salon Boumlik Taroudant.',
          hi: 'तारूदांत में सैलून बूमलिक (Salon Boumlik) पर पुरुषों के हेयरकट, फ़ेड्स, दाढ़ी स्टाइलिंग, फ़ेशियल और कॉम्बो पैकेज की स्पष्ट कीमतें देखें।',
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
          zh: '在线预约 | 塔鲁丹特 Salon Boumlik',
          pt: 'Agendamento Online | Salon Boumlik Taroudant',
          de: 'Online-Buchung | Salon Boumlik Taroudant',
          hi: 'ऑनलाइन बुकिंग | सैलून बूमलिक तारूदांत',
        }),
        description: pickLang(lang, {
          ar: 'احجز موعدك أونلاين في صالون بومليك بتارودانت واختر حلاقك المفضل والوقت المناسب واحصل على تذكرتك الفورية بدون انتظار.',
          fr: 'Réservez votre créneau en ligne chez Salon Boumlik à Taroudant : choisissez votre barbier, votre horaire et recevez votre ticket QR.',
          amz: 'ⵃⵊⵣ ⴰⵙⵉⵀⵍ ⵏⵏⴽ ⴳ ⵙⴰⵍⵓⵏ ⴱⵓⵎⵍⵉⴽ ⵜⴰⵔⵓⴷⴰⵏⵜ ⵡⴰⵔ ⴰⴳⴰⵏⵉ.',
          en: 'Book your appointment online at Salon Boumlik Taroudant: pick your barber, select a time slot, and receive an instant QR ticket.',
          es: 'Reserva tu cita online en Salon Boumlik Taroudant eligiendo tu barbero y horario con ticket QR inmediato.',
          zh: '在塔鲁丹特 Salon Boumlik 在线预约：自选理发师与时段，立即获取电子二维码预约券，免排队等待。',
          pt: 'Agende seu horário online no Salon Boumlik Taroudant: escolha seu barbeiro, selecione o horário e receba seu ticket QR na hora.',
          de: 'Buchen Sie Ihren Termin online im Salon Boumlik Taroudant: Barbier wählen, Uhrzeit festlegen und sofortiges QR-Ticket erhalten.',
          hi: 'सैलून बूमलिक (Salon Boumlik) तारूदांत में ऑनलाइन अपॉइंटमेंट बुक करें: अपना नाई व समय चुनें और तुरंत QR टिकट पाएं।',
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
          zh: '预约状态与电子券查询 | Salon Boumlik',
          pt: 'Acompanhar Reserva & Ticket | Salon Boumlik Taroudant',
          de: 'Termin & Ticket verfolgen | Salon Boumlik Taroudant',
          hi: 'अपॉइंटमेंट और टिकट ट्रैक | सैलून बूमलिक तारूदांत',
        }),
        description: pickLang(lang, {
          ar: 'تابع حالة موعدك وتذكرتك لحظة بلحظة في صالون بومليك، واستعرض رصيد الولاء أو سجل زياراتك برقم التذكرة أو الهاتف.',
          fr: 'Suivez votre rendez-vous en temps réel, consultez votre ticket QR et vos points de fidélité chez Salon Boumlik.',
          amz: 'ⴹⴼⵕ ⴰⵙⵉⵀⵍ ⵏⵏⴽ ⴷ ⵜⵉⴽⵉ ⵏⵏⴽ ⵙ ⵓⵙⵔⵉⴷ ⴳ ⵙⴰⵍⵓⵏ ⴱⵓⵎⵍⵉⴽ.',
          en: 'Check your live appointment status, QR arrival pass, and loyalty rewards at Salon Boumlik Taroudant.',
          es: 'Consulta en tiempo real el estado de tu cita, tu pase QR y tus puntos de fidelidad.',
          zh: '实时查看您在 Salon Boumlik 的预约进度、到店二维码通行证及会员积分余额。',
          pt: 'Acompanhe o status do seu horário em tempo real, passe QR de chegada e pontos de fidelidade no Salon Boumlik.',
          de: 'Prüfen Sie live Ihren Terminstatus, Ihren QR-Check-in-Pass und Ihre Treuepunkte im Salon Boumlik Taroudant.',
          hi: 'सैलून बूमलिक तारूदांत में अपने अपॉइंटमेंट की लाइव स्थिति, QR चेक-इन पास और लॉयल्टी रिवॉर्ड देखें।',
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
          zh: '理发师团队 | 塔鲁丹特 Salon Boumlik',
          pt: 'Nossa Equipe de Barbeiros | Salon Boumlik Taroudant',
          de: 'Unser Barbier-Team | Salon Boumlik Taroudant',
          hi: 'हमारी नाई टीम | सैलून बूमलिक तारूदांत',
        }),
        description: pickLang(lang, {
          ar: 'تعرّف على فريق الحلاقين المحترفين في صالون بومليك بتارودانت: حسن ايت بومليك، أنور عريف، لحسن الهنز، وحمزة ايت بومليك.',
          fr: 'Rencontrez les maîtres barbiers de Salon Boumlik à Taroudant : Hassan Ait Boumlik, Anouar Arif, Lahcen Lhanz et l’équipe.',
          amz: 'ⵉⵙⵙⵏ ⵉⵎⴽⵔⴰⴹⵏ ⵏ ⵙⴰⵍⵓⵏ ⴱⵓⵎⵍⵉⴽ ⴳ ⵜⴰⵔⵓⴷⴰⵏⵜ ⵜⴰⵎⴰⵣⵉⵖⵜ.',
          en: 'Meet the master barbers of Salon Boumlik in Taroudant and choose your preferred barber for direct booking.',
          es: 'Conoce al equipo profesional de barberos de Salon Boumlik en Taroudant y reserva con tu favorito.',
          zh: '认识塔鲁丹特 Salon Boumlik 的资深理发师团队，选择您心仪的理发师直接预约。',
          pt: 'Conheça os barbeiros mestres do Salon Boumlik em Taroudant e escolha seu preferido para agendar diretamente.',
          de: 'Lernen Sie die erfahrenen Barbiere des Salon Boumlik in Taroudant kennen und buchen Sie direkt Ihren Favoriten.',
          hi: 'तारूदांत में सैलून बूमलिक के अनुभवी नाइयों से मिलें और सीधी बुकिंग के लिए अपना पसंदीदा नाई चुनें।',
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
          zh: '作品与门店照片 | 塔鲁丹特 Salon Boumlik',
          pt: 'Galeria e Trabalhos | Salon Boumlik Taroudant',
          de: 'Galerie & Arbeiten | Salon Boumlik Taroudant',
          hi: 'कार्य गैलरी और फ़ोटो | सैलून बूमलिक तारूदांत',
        }),
        description: pickLang(lang, {
          ar: 'شاهد أحدث قصات الشعر الرجالية، التدريج، تشذيب اللحية وأجواء صالون بومليك في تارودانت.',
          fr: 'Découvrez les coupes, dégradés, tailles de barbe et réalisations du Salon Boumlik à Taroudant.',
          amz: 'ⵥⵕ ⵜⵉⵡⵍⴰⴼⵉⵏ ⵏ ⵜⴽⵔⴹⵉⵡⵉⵏ ⴷ ⵉⵙⵉⵙⴼⵉⵡⵏ ⴳ ⵙⴰⵍⵓⵏ ⴱⵓⵎⵍⵉⴽ.',
          en: 'Browse recent haircuts, clean fades, beard sculpting, and lounge atmosphere at Salon Boumlik Taroudant.',
          es: 'Explora los últimos cortes, degradados y diseños de barba en Salon Boumlik Taroudant.',
          zh: '浏览塔鲁丹特 Salon Boumlik 最新男士剪发、渐变发型、胡须修剪作品及门店氛围实拍。',
          pt: 'Veja os últimos cortes, degradês, acabamentos de barba e o ambiente do Salon Boumlik em Taroudant.',
          de: 'Entdecken Sie aktuelle Haarschnitte, präzise Fades, Bartstyling und das Ambiente im Salon Boumlik Taroudant.',
          hi: 'तारूदांत में सैलून बूमलिक के नवीनतम हेयरकट, फ़ेड्स, दाढ़ी स्टाइलिंग और लाउंज के माहौल की झलक देखें।',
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
          zh: '会员积分与奖励计划 | 塔鲁丹特 Salon Boumlik',
          pt: 'Programa de Fidelidade e Pontos | Salon Boumlik Taroudant',
          de: 'Treueprogramm & Prämien | Salon Boumlik Taroudant',
          hi: 'लॉयल्टी प्रोग्राम व इनाम | सैलून बूमलिक तारूदांत',
        }),
        description: pickLang(lang, {
          ar: 'اجمع نقاط الولاء مع كل زيارة مؤكدة في صالون بومليك بتارودانت واستبدلها بتخفيضات وعلاجات مهداة.',
          fr: 'Cumulez des points de fidélité à chaque visite confirmée chez Salon Boumlik et débloquez remises et soins offerts.',
          amz: 'ⵙⵎⵓⵏ ⵜⵉⵏⵇⵇⵉⴹⵉⵏ ⴳ ⴽⵓ ⵜⵉⵔⵣⵉ ⵖⵔ ⵙⴰⵍⵓⵏ ⴱⵓⵎⵍⵉⴽ.',
          en: 'Earn points on every confirmed visit at Salon Boumlik Taroudant and redeem rewards starting from 5 visits.',
          es: 'Acumula puntos con cada visita confirmada en Salon Boumlik y canjéalos por descuentos y regalos.',
          zh: '每次确认到店塔鲁丹特 Salon Boumlik 即可赚取积分，满 5 次即可兑换折扣与免费护理。',
          pt: 'Acumule pontos a cada visita confirmada no Salon Boumlik Taroudant e troque por descontos e cuidados grátis.',
          de: 'Sammeln Sie bei jedem bestätigten Besuch im Salon Boumlik Taroudant Punkte und lösen Sie ab 5 Besuchen Prämien ein.',
          hi: 'सैलून बूमलिक तारूदांत में हर पक्की विज़िट पर अंक कमाएं और 5 विज़िट से छूट व मुफ़्त सेवाएँ पाएं।',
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
          zh: '顾客好评 5.0 ★ | 塔鲁丹特 Salon Boumlik',
          pt: 'Avaliações de Clientes 5.0 ★ | Salon Boumlik Taroudant',
          de: 'Kundenbewertungen 5.0 ★ | Salon Boumlik Taroudant',
          hi: 'ग्राहक समीक्षाएं 5.0 ★ | सैलून बूमलिक तारूदांत',
        }),
        description: pickLang(lang, {
          ar: 'اطلع على آراء وتقييمات زبناء صالون بومليك بتارودانت بتقييم 5.0 نجوم على خرائط Google.',
          fr: 'Consultez les avis clients vérifiés 5.0 ★ sur Google Maps pour Salon Boumlik à Taroudant.',
          amz: 'ⵥⵕ ⵜⴰⵏⵏⴰⵢⵉⵏ 5.0 ★ ⵏ ⵉⵎⵙⴰⵖⵏ ⵏ ⵙⴰⵍⵓⵏ ⴱⵓⵎⵍⵉⴽ.',
          en: 'Read verified 5.0 ★ client reviews for Salon Boumlik in Taroudant.',
          es: 'Lee reseñas verificadas de 5.0 ★ sobre Salon Boumlik en Taroudant.',
          zh: '查看塔鲁丹特 Salon Boumlik 在 Google 地图上的 5.0 ★ 真实顾客评价。',
          pt: 'Confira as avaliações verificadas de 5.0 ★ no Google Maps para o Salon Boumlik em Taroudant.',
          de: 'Lesen Sie verifizierte 5,0 ★ Kundenbewertungen für den Salon Boumlik in Taroudant.',
          hi: 'तारूदांत में सैलून बूमलिक के लिए Google Maps पर सत्यापित 5.0 ★ ग्राहक समीक्षाएं पढ़ें।',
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
          zh: '常见问题与门店规则 | 塔鲁丹特 Salon Boumlik',
          pt: 'Perguntas Frequentes e Políticas | Salon Boumlik Taroudant',
          de: 'FAQ & Salon-Regeln | Salon Boumlik Taroudant',
          hi: 'सामान्य प्रश्न व नियम | सैलून बूमलिक तारूदांत',
        }),
        description: pickLang(lang, {
          ar: 'إجابات واضحة حول أوقات العمل، طرق الحجز، الإلغاء، التحويل البنكي CIH ومزايا صالون بومليك بتارودانت.',
          fr: 'Réponses sur les horaires, réservations en ligne, paiements CIH et politiques du Salon Boumlik à Taroudant.',
          amz: 'ⵉⵙⵇⵙⵉⵜⵏ ⵖⴼ ⵡⴰⴽⵓⴷ ⴷ ⵓⵙⵔⵓⵙ ⴳ ⵙⴰⵍⵓⵏ ⴱⵓⵎⵍⵉⴽ.',
          en: 'Answers about opening hours, booking rules, CIH transfers, and client policies at Salon Boumlik Taroudant.',
          es: 'Respuestas sobre horarios, reservas, pagos CIH y normas del salón en Taroudant.',
          zh: '了解塔鲁丹特 Salon Boumlik 营业时间、预约规则、取消政策及 CIH 银行转账方式。',
          pt: 'Respostas sobre horários, regras de agendamento, transferências CIH e políticas do Salon Boumlik Taroudant.',
          de: 'Antworten zu Öffnungszeiten, Buchungsregeln, CIH-Überweisungen und Richtlinien im Salon Boumlik Taroudant.',
          hi: 'सैलून बूमलिक तारूदांत में खुलने के समय, बुकिंग नियम, CIH बैंक ट्रांसफ़र और नीतियों के उत्तर।',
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
          zh: '联系方式与地址导航 | 塔鲁丹特 Salon Boumlik',
          pt: 'Contato e Localização | Salon Boumlik Taroudant',
          de: 'Kontakt & Standort | Salon Boumlik Taroudant',
          hi: 'संपर्क और स्थान | सैलून बूमलिक तारूदांत',
        }),
        description: pickLang(lang, {
          ar: 'اتصل بصالون بومليك بتارودانت عبر الهاتف أو WhatsApp، أو استخدم خرائط Google ورموز QR للوصول السريع.',
          fr: 'Contactez Salon Boumlik à Taroudant par téléphone, WhatsApp, email, QR codes ou trouvez l’itinéraire sur Google Maps.',
          amz: 'ⵏⵢⴰⵍⴽⴰⵎ ⴷ ⵙⴰⵍⵓⵏ ⴱⵓⵎⵍⵉⴽ ⴳ ⵜⴰⵔⵓⴷⴰⵏⵜ ⵙ ⵓⵜⵉⵍⵉⴼⵓⵏ ⵏⵖ WhatsApp.',
          en: 'Reach Salon Boumlik in Taroudant via phone, WhatsApp, QR codes, or Google Maps directions.',
          es: 'Contacta con Salon Boumlik en Taroudant por teléfono, WhatsApp, códigos QR o Google Maps.',
          zh: '通过电话、WhatsApp、二维码或 Google 地图路线联系并导航前往塔鲁丹特 Salon Boumlik。',
          pt: 'Fale com o Salon Boumlik em Taroudant por telefone, WhatsApp, QR codes ou abra a rota no Google Maps.',
          de: 'Erreichen Sie Salon Boumlik in Taroudant per Telefon, WhatsApp, QR-Code oder Google-Maps-Route.',
          hi: 'फ़ोन, व्हाट्सएप, QR कोड या Google Maps के माध्यम से तारूदांत में सैलून बूमलिक से जुड़ें।',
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
          zh: '关于我们 | 始于 2016 的塔鲁丹特 Salon Boumlik',
          pt: 'Sobre Nós | Salon Boumlik Taroudant desde 2016',
          de: 'Über uns | Salon Boumlik Taroudant seit 2016',
          hi: 'हमारे बारे में | 2016 से सैलून बूमलिक तारूदांत',
        }),
        description: pickLang(lang, {
          ar: 'تعرّف على قصة صالون بومليك بتارودانت منذ 2016، فريق الحلاقة، فضاء الانتظار، والواي فاي المجاني.',
          fr: 'Découvrez l’histoire de Salon Boumlik à Taroudant depuis 2016, notre salon climatisé, Wi-Fi fibre et accueil chaleureux.',
          amz: 'ⵉⵙⵙⵏ ⴰⵎⵣⵔⵓⵢ ⵏ ⵙⴰⵍⵓⵏ ⴱⵓⵎⵍⵉⴽ ⴳ ⵜⴰⵔⵓⴷⴰⵏⵜ ⵙⴳ 2016.',
          en: 'Discover the story of Salon Boumlik in Taroudant since 2016, our barbers, climate-controlled lounge, and hospitality.',
          es: 'Conoce la historia de Salon Boumlik en Taroudant desde 2016, nuestro equipo y servicios.',
          zh: '了解始于 2016 年的塔鲁丹特 Salon Boumlik 品牌故事、理发师团队、空调休息区及免费高速 Wi-Fi。',
          pt: 'Conheça a história do Salon Boumlik em Taroudant desde 2016, nossa equipe, ambiente climatizado e hospitalidade.',
          de: 'Entdecken Sie die Geschichte des Salon Boumlik in Taroudant seit 2016, unsere Barbiere, Lounge und Gastfreundschaft.',
          hi: '2016 से तारूदांत में सैलून बूमलिक की कहानी, हमारे नाइयों, वातानुकूलित लाउंज और आतिथ्य के बारे में जानें।',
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
          zh: '隐私与数据保护政策 (第 09-08 号法律) | Salon Boumlik',
          pt: 'Política de Privacidade (Lei 09-08) | Salon Boumlik',
          de: 'Datenschutzerklärung (Gesetz 09-08) | Salon Boumlik',
          hi: 'गोपनीयता नीति (कानून 09-08) | सैलून बूमलिक',
        }),
        description: pickLang(lang, {
          ar: 'توضيح شفاف لحماية معطيات الزبناء الشخصية وحقوقهم وفق مبادئ القانون 09-08 في صالون بومليك بتارودانت.',
          fr: 'Transparence et protection de vos données personnelles selon les principes de la loi marocaine 09-08.',
          amz: 'ⴰⴼⵔⴰⴳ ⵏ ⵉⵙⴼⴽⴰ ⵏ ⵉⵎⵙⴰⵖⵏ ⵙ ⵓⵙⵍⴳⵏ 09-08.',
          en: 'How Salon Boumlik protects client personal records and honors Law 09-08 data privacy rights.',
          es: 'Transparencia y protección de tus datos personales conforme a los principios de la Ley 09-08.',
          zh: '说明塔鲁丹特 Salon Boumlik 如何依据摩洛哥第 09-08 号法律透明保护顾客个人数据与隐私权。',
          pt: 'Como o Salon Boumlik protege os dados pessoais dos clientes conforme os princípios da Lei marroquina 09-08.',
          de: 'Wie Salon Boumlik Kundendaten schützt und die Datenschutzprinzipien des Gesetzes 09-08 einhält.',
          hi: 'सैलून बूमलिक कानून 09-08 के सिद्धांतों के अनुसार ग्राहकों के व्यक्तिगत डेटा की सुरक्षा कैसे करता है।',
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
          zh: '使用条款与预约规则 | 塔鲁丹特 Salon Boumlik',
          pt: 'Termos de Uso | Salon Boumlik Taroudant',
          de: 'Nutzungsbedingungen | Salon Boumlik Taroudant',
          hi: 'उपयोग की शर्तें | सैलून बूमलिक तारूदांत',
        }),
        description: pickLang(lang, {
          ar: 'ضوابط الحجز العادل، الالتزام بالمواعيد، الإلغاء، والخدمات الرجالية في صالون بومليك بتارودانت.',
          fr: 'Règles de réservation équitable, ponctualité, annulations et prestations exclusivement masculines.',
          amz: 'ⵉⵍⵓⴳⴰⵏ ⵏ ⵓⵙⵔⵓⵙ ⴳ ⵙⴰⵍⵓⵏ ⴱⵓⵎⵍⵉⴽ.',
          en: 'Fair booking cap, punctuality guidelines, cancellation etiquette, and men-only services at Salon Boumlik.',
          es: 'Normas de reserva justa, puntualidad, cancelaciones y servicios masculinos en Salon Boumlik.',
          zh: '了解塔鲁丹特 Salon Boumlik 公平预约上限、准时守则、取消礼仪及男士专享服务条款。',
          pt: 'Regras de reserva justa, pontualidade, cancelamentos e serviços exclusivamente masculinos no Salon Boumlik.',
          de: 'Faire Buchungsregeln, Pünktlichkeit, Stornierungshinweise und Herren-Services im Salon Boumlik.',
          hi: 'सैलून बूमलिक में उचित बुकिंग सीमा, समय की पाबंदी, रद्दीकरण और पुरुष सेवाओं से जुड़े नियम।',
        }),
        canonicalUrl,
      };
    case 'rules':
      return {
        title: pickLang(lang, {
          ar: 'قوانين المحل | صالون بومليك تارودانت',
          fr: 'Règlement du Salon | Salon Boumlik Taroudant',
          amz: 'ⵉⵍⵓⴳⴰⵏ ⵏ ⵓⵙⴰⵍⵓⵏ | صالون بومليك',
          en: 'Salon Rules | Salon Boumlik Taroudant',
          es: 'Reglas del Salón | Salon Boumlik Taroudant',
          zh: '店内规则 | 塔鲁丹特 Salon Boumlik',
          pt: 'Regras do Salão | Salon Boumlik Taroudant',
          de: 'Salonregeln | Salon Boumlik Taroudant',
          hi: 'सैलून नियम | सैलून बूमलिक तारूदांत',
        }),
        description: pickLang(lang, {
          ar: 'قوانين وآداب صالون بومليك بتارودانت للحفاظ على الراحة والنظافة وجودة الخدمة.',
          fr: 'Règles de courtoisie, hygiène et ponctualité chez Salon Boumlik à Taroudant.',
          amz: 'ⵉⵍⵓⴳⴰⵏ ⵏ ⵙⴰⵍⵓⵏ ⴱⵓⵎⵍⵉⴽ ⴳ ⵜⴰⵔⵓⴷⴰⵏⵜ.',
          en: 'Salon etiquette, hygiene, and punctuality rules at Salon Boumlik Taroudant.',
          es: 'Normas de cortesía, higiene y puntualidad en Salon Boumlik Taroudant.',
          zh: '塔鲁丹特 Salon Boumlik 舒适、卫生与准时守则。',
          pt: 'Regras de cortesia, higiene e pontualidade no Salon Boumlik Taroudant.',
          de: 'Salonregeln zu Hygiene, Pünktlichkeit und Respekt im Salon Boumlik Taroudant.',
          hi: 'सैलून बूमलिक तारूदांत में स्वच्छता, समय पालन और शिष्टाचार नियम।',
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
          zh: 'Salon Boumlik 塔鲁丹特男士理发馆 | 在线即时预约',
          pt: 'Salon Boumlik Taroudant | Barbearia Masculina e Agendamento Online',
          de: 'Salon Boumlik Taroudant | Herren-Barbershop & Sofort-Online-Buchung',
          hi: 'सैलून बूमलिक (Salon Boumlik) तारूदांत | पुरुष नाई सैलून और त्वरित ऑनलाइन बुकिंग',
        }),
        description: pickLang(lang, {
          ar: 'صالون بومليك للحلاقة الرجالية في تارودانت (شارع بئر أنزران): قصات عصرية، تشذيب اللحية، وعناية متكاملة مع حجز إلكتروني سريع وتذكرة فورية بدون انتظار.',
          fr: 'Salon Boumlik à Taroudant (Rue Bir Anzarane) : coupes homme modernes, taille de barbe soignée et réservation en ligne rapide avec ticket instantané sans attente.',
          amz: 'ⵙⴰⵍⵓⵏ ⴱⵓⵎⵍⵉⴽ ⵉ ⵜⴽⵔⴹⴰ ⵏ ⵉⵔⴳⴰⵣⵏ ⴳ ⵜⴰⵔⵓⴷⴰⵏⵜ (ⴱⵉⵔ ⴰⵏⵣⴰⵔⴰⵏ): ⵜⴰⴽⵔⴹⴰ ⵜⴰⵜⵔⴰⵔⵜ, ⵜⴰⵎⴰⵔⵜ ⴷ ⵓⵙⵉⵀⴰⵔ ⴰⵍⵉⴽⵜⵕⵓⵏⵉ ⵡⴰⵔ ⴰⴳⴰⵏⵉ.',
          en: "Salon Boumlik in Taroudant (Rue Bir Anzarane): precision men's haircuts, clean fades, beard styling, and fast online booking with instant queue tickets.",
          es: 'Salon Boumlik en Taroudant (Calle Bir Anzarane): cortes masculinos modernos, arreglo de barba y reserva online rápida con ticket inmediato sin esperas.',
          zh: '位于塔鲁丹特 比尔·安扎兰路 (Rue Bir Anzarane) 的 Salon Boumlik 男士理发馆：提供时尚男士理发、精致胡须修整与护肤服务，支持快速在线预约和即时电子排队票，无需等待。',
          pt: 'Salon Boumlik em Taroudant (Rua Bir Anzarane): cortes masculinos modernos, barba alinhada e agendamento online rápido com ticket instantâneo sem espera.',
          de: 'Salon Boumlik in Taroudant (Bir-Anzarane-Straße / Rue Bir Anzarane): präzise Herrenhaarschnitte, gepflegte Bärte und schnelle Online-Buchung mit sofortigem Ticket ohne Wartezeit.',
          hi: 'तारूदांत (बिर अनज़ारान रोड / Rue Bir Anzarane) में सैलून बूमलिक (Salon Boumlik): आधुनिक पुरुष हेयरकट, साफ़ फ़ेड्स, दाढ़ी स्टाइलिंग और बिना प्रतीक्षा के त्वरित ऑनलाइन बुकिंग व टिकट।',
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
