import React from 'react';
import { Clock, Crown, MapPin, ArrowUpRight } from 'lucide-react';
import { SALON_INFO } from '../data/barbershopData';
import { useLanguage } from '../context/LanguageContext';
import { pickLang } from '../utils/i18n';
import type { HomepageSectionKey } from './DrawerMenu';
import { AppRouteKey, ROUTE_PATHS } from '../utils/routes';

interface SalonQuickSummaryStripProps {
  googleMapsUrl: string;
  onOpenBooking: () => void;
  onOpenTrackBooking: () => void;
  onNavigateToSection: (sectionId: HomepageSectionKey) => void;
  onNavigateRoute?: (route: AppRouteKey) => void;
  titleOverride?: string;
  subtitleOverride?: string;
  badgeOverride?: string;
  ctaLabelOverride?: string;
  ctaUrlOverride?: string;
}

export const SalonQuickSummaryStrip: React.FC<SalonQuickSummaryStripProps> = ({
  googleMapsUrl,
  onOpenBooking,
  onOpenTrackBooking,
  onNavigateToSection,
  onNavigateRoute,
  titleOverride,
  subtitleOverride,
  badgeOverride,
  ctaLabelOverride,
  ctaUrlOverride,
}) => {
  const { lang } = useLanguage();

  const copy = {
    hoursTitle: pickLang(lang, {
      ar: 'ساعات العمل الأسبوعية',
      fr: "Horaires d'ouverture",
      amz: 'ⵉⵎⵉⵔⵏ ⵏ ⵜⵡⵓⵔⵉ',
      en: 'Weekly Opening Hours',
      es: 'Horario semanal',
      zh: '每周营业时间',
      pt: 'Horário de Funcionamento',
      de: 'Öffnungszeiten',
      hi: 'साप्ताहिक खुलने का समय',
    }),
    regularHours: pickLang(lang, {
      ar: 'الثلاثاء – الأحد: 11:00 – 13:00 · 16:00 – 22:00',
      fr: 'Mar – Dim : 11:00 – 13:00 · 16:00 – 22:00',
      amz: 'ⴰⵙⵉⵏⴰⵙ – ⴰⵙⴰⵎⴰⵙ : 11:00 – 13:00 · 16:00 – 22:00',
      en: 'Tue – Sun: 11:00 – 13:00 · 16:00 – 22:00',
      es: 'Mar – Dom: 11:00 – 13:00 · 16:00 – 22:00',
      zh: '周二至周日：11:00 – 13:00 · 16:00 – 22:00',
      pt: 'Ter – Dom: 11:00 – 13:00 · 16:00 – 22:00',
      de: 'Di – So: 11:00 – 13:00 · 16:00 – 22:00',
      hi: 'मंगल – रवि: 11:00 – 13:00 · 16:00 – 22:00',
    }),
    fridayMondayHours: pickLang(lang, {
      ar: 'الجمعة: 15:00 – 22:00 · الإثنين: عطلة أسبوعية',
      fr: 'Vendredi : 15:00 – 22:00 · Lundi : Fermé',
      amz: 'ⵙⵉⵎⵡⴰⵙ : 15:00 – 22:00 · ⴰⵢⵏⴰⵙ : ⵉⵇⵇⵏ',
      en: 'Friday: 15:00 – 22:00 · Monday: Closed',
      es: 'Viernes: 15:00 – 22:00 · Lunes: Cerrado',
      zh: '周五：15:00 – 22:00 · 周一：休息',
      pt: 'Sexta: 15:00 – 22:00 · Segunda: Fechado',
      de: 'Freitag: 15:00 – 22:00 · Montag: Geschlossen',
      hi: 'शुक्रवार: 15:00 – 22:00 · सोमवार: बंद',
    }),
    bookAction: pickLang(lang, {
      ar: 'احجز موعدك الآن',
      fr: 'Réserver un créneau',
      amz: 'ⵃⵊⵣ ⴰⵙⵉⵀⵍ',
      en: 'Book a slot',
      es: 'Reservar cita',
      zh: '立即预约时段',
      pt: 'Agendar horário',
      de: 'Termin buchen',
      hi: 'स्लॉट बुक करें',
    }),
    loyaltyTitle: pickLang(lang, {
      ar: 'برنامج الولاء وتتبع الحجز',
      fr: 'Fidélité & Suivi ticket',
      amz: 'ⵜⴰⵖⵓⵏⵉ ⴷ ⵓⴹⴼⴰⵕ',
      en: 'Loyalty & Ticket Tracking',
      es: 'Fidelidad y Seguimiento',
      zh: '会员积分与预约追踪',
      pt: 'Fidelidade e Acompanhamento',
      de: 'Treueprogramm & Status',
      hi: 'लॉयल्टी और टिकट ट्रैकिंग',
    }),
    loyaltyDesc: pickLang(lang, {
      ar: 'نقاط ولاء حسب الخدمة (+3 إلى +22 نقطة/زيارة) ومكافآت متدرجة تبدأ بعد 5 زيارات مؤكدة.',
      fr: 'Points calculés selon vos prestations (+3 à +22 pts/visite) et récompenses dès 5 visites confirmées.',
      amz: 'ⵜⵉⵏⵇⵇⵉⴹⵉⵏ ⵙ ⵜⵡⵓⵔⵉ (+3–22 pts/ⵜⵉⵔⵣⵉ) ⴷ ⵜⵙⵎⵖⵓⵔⵉⵏ ⵙⴳ 5 ⵏ ⵜⵉⵔⵣⴰ.',
      en: 'Service-based points (+3 to +22 pts/visit) with progressive rewards starting after 5 confirmed visits.',
      es: 'Puntos según servicio (+3 a +22 pts/visita) con premios desde las 5 visitas confirmadas.',
      zh: '按服务项目累积积分（每次 +3 至 +22 分），确认满 5 次即可享递增奖励。',
      pt: 'Pontos por serviço (+3 a +22 pts/visita) com prêmios progressivos após 5 visitas.',
      de: 'Punkte je Leistung (+3 bis +22 Pkt./Besuch) und Prämien ab 5 bestätigten Besuchen.',
      hi: 'सेवा के अनुसार पॉइंट्स (+3 से +22/विज़िट), 5 पक्की विज़िट के बाद इनाम।',
    }),
    viewLoyaltyAction: pickLang(lang, {
      ar: 'برنامج الولاء',
      fr: 'Voir les paliers',
      amz: 'ⵜⵉⵙⵎⵖⵓⵔⵉⵏ',
      en: 'View rewards',
      es: 'Ver premios',
      zh: '查看会员奖励',
      pt: 'Ver benefícios',
      de: 'Prämien ansehen',
      hi: 'इनाम देखें',
    }),
    trackAction: pickLang(lang, {
      ar: 'تتبع التذكرة',
      fr: 'Suivi ticket',
      amz: 'ⴹⴼⵕ ⵜⴰⵡⵔⵉⵇⵜ',
      en: 'Track ticket',
      es: 'Seguir ticket',
      zh: '查询预约单',
      pt: 'Rastrear ticket',
      de: 'Ticket verfolgen',
      hi: 'टिकट ट्रैक करें',
    }),
    locationTitle: pickLang(lang, {
      ar: 'موقع الصالون بتارودانت',
      fr: 'Adresse à Taroudant',
      amz: 'ⴰⴷⵖⴰⵔ ⴳ ⵜⴰⵔⵓⴷⴰⵏⵜ',
      en: 'Taroudant Location',
      es: 'Ubicación en Taroudant',
      zh: '塔鲁丹特门店地址',
      pt: 'Localização em Taroudant',
      de: 'Standort in Taroudant',
      hi: 'तारूदांत में स्थान',
    }),
    mapsAction: pickLang(lang, {
      ar: 'فتح الاتجاهات على Maps',
      fr: 'Ouvrir dans Google Maps',
      amz: 'ⵕⵥⵎ ⴳ Google Maps',
      en: 'Open in Google Maps',
      es: 'Abrir en Google Maps',
      zh: '在 Google 地图中打开',
      pt: 'Abrir no Google Maps',
      de: 'In Google Maps öffnen',
      hi: 'Google Maps में खोलें',
    }),
  };

  return (
    <section
      aria-label={copy.hoursTitle}
      className="rounded-2xl bg-white dark:bg-[#13151B] border border-stone-200 dark:border-zinc-800 shadow-2xs overflow-hidden"
    >
      <div className="grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x md:rtl:divide-x-reverse divide-stone-200 dark:divide-zinc-800">
        {/* 1. Weekly Opening Hours */}
        <div className="p-4 sm:p-5 flex flex-col justify-between gap-2.5">
          <div className="space-y-1.5">
            {badgeOverride && (
              <div className="text-[10px] font-black text-amber-700 dark:text-amber-400">
                {badgeOverride}
              </div>
            )}
            <h3 className="text-xs sm:text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
              <Clock className="w-4 h-4 text-amber-700 dark:text-amber-400 flex-shrink-0" />
              <span className="min-w-0">{titleOverride || copy.hoursTitle}</span>
            </h3>
            <p className="text-xs text-stone-600 dark:text-zinc-300 leading-relaxed">
              {(subtitleOverride || copy.regularHours)
                .split(/(\d{1,2}:\d{2}\s*[–-]\s*\d{1,2}:\d{2})/)
                .filter(Boolean)
                .map((part, idx) =>
                  /\d{1,2}:\d{2}/.test(part) ? (
                    <bdi key={idx} dir="ltr" className="font-mono font-semibold tabular-nums">
                      {part}
                    </bdi>
                  ) : (
                    <React.Fragment key={idx}>{part}</React.Fragment>
                  )
                )}
            </p>
            <p className="text-[11px] text-stone-500 dark:text-zinc-400 leading-relaxed">
              {copy.fridayMondayHours
                .split(/(\d{1,2}:\d{2}\s*[–-]\s*\d{1,2}:\d{2})/)
                .filter(Boolean)
                .map((part, idx) =>
                  /\d{1,2}:\d{2}/.test(part) ? (
                    <bdi key={idx} dir="ltr" className="font-mono font-semibold tabular-nums">
                      {part}
                    </bdi>
                  ) : (
                    <React.Fragment key={idx}>{part}</React.Fragment>
                  )
                )}
            </p>
          </div>
          <div>
            {ctaUrlOverride && /^https?:\/\//i.test(ctaUrlOverride) ? (
              <a
                href={ctaUrlOverride}
                target="_blank"
                rel="noopener noreferrer"
                className="text-xs font-bold text-amber-700 dark:text-amber-400 hover:underline underline-offset-4 inline-flex items-center gap-1"
              >
                <span>{ctaLabelOverride || copy.bookAction}</span>
                <ArrowUpRight className="w-3.5 h-3.5 flex-shrink-0 rtl:-scale-x-100" />
              </a>
            ) : (
              <a
                href={ctaUrlOverride && ctaUrlOverride.startsWith('/') ? ctaUrlOverride : ROUTE_PATHS.booking}
                onClick={(e) => {
                  e.preventDefault();
                  if (ctaUrlOverride && ctaUrlOverride.startsWith('/')) {
                    const matched = (Object.entries(ROUTE_PATHS).find(
                      ([, path]) => path === ctaUrlOverride
                    )?.[0] || 'booking') as AppRouteKey;
                    if (onNavigateRoute) onNavigateRoute(matched);
                    else onOpenBooking();
                  } else if (onNavigateRoute) {
                    onNavigateRoute('booking');
                  } else {
                    onOpenBooking();
                  }
                }}
                className="text-xs font-bold text-amber-700 dark:text-amber-400 hover:underline underline-offset-4 cursor-pointer inline-flex items-center gap-1"
              >
                <span>{ctaLabelOverride || copy.bookAction}</span>
              </a>
            )}
          </div>
        </div>

        {/* 2. Loyalty & Ticket Tracking Overview */}
        <div className="p-4 sm:p-5 flex flex-col justify-between gap-2.5">
          <div className="space-y-1.5">
            <h3 className="text-xs sm:text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
              <Crown className="w-4 h-4 text-amber-700 dark:text-amber-400 flex-shrink-0" />
              <span className="min-w-0">{copy.loyaltyTitle}</span>
            </h3>
            <p className="text-xs text-stone-600 dark:text-zinc-300 leading-relaxed">
              {copy.loyaltyDesc}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <a
              href={ROUTE_PATHS.loyalty}
              onClick={(e) => {
                e.preventDefault();
                if (onNavigateRoute) onNavigateRoute('loyalty');
                else onNavigateToSection('loyalty');
              }}
              className="font-bold text-amber-700 dark:text-amber-400 hover:underline underline-offset-4 cursor-pointer"
            >
              {copy.viewLoyaltyAction}
            </a>
            <span aria-hidden="true" className="text-stone-300 dark:text-zinc-700">
              ·
            </span>
            <a
              href={ROUTE_PATHS.track}
              onClick={(e) => {
                e.preventDefault();
                if (onNavigateRoute) onNavigateRoute('track');
                else onOpenTrackBooking();
              }}
              className="font-bold text-slate-700 dark:text-zinc-200 hover:text-amber-700 dark:hover:text-amber-400 hover:underline underline-offset-4 cursor-pointer"
            >
              {copy.trackAction}
            </a>
          </div>
        </div>

        {/* 3. Taroudant Location & Quick Directions */}
        <div className="p-4 sm:p-5 flex flex-col justify-between gap-2.5">
          <div className="space-y-1.5">
            <h3 className="text-xs sm:text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
              <MapPin className="w-4 h-4 text-amber-700 dark:text-amber-400 flex-shrink-0" />
              <span className="min-w-0">{copy.locationTitle}</span>
            </h3>
            <p className="text-xs text-stone-600 dark:text-zinc-300 leading-relaxed">
              {SALON_INFO.shortAddress[lang] || SALON_INFO.shortAddress.fr}
            </p>
          </div>
          <div>
            <a
              href={googleMapsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="text-xs font-bold text-amber-700 dark:text-amber-400 hover:underline underline-offset-4 inline-flex items-center gap-1"
            >
              <span>{copy.mapsAction}</span>
              <ArrowUpRight className="w-3.5 h-3.5 flex-shrink-0 rtl:-scale-x-100" />
            </a>
          </div>
        </div>
      </div>
    </section>
  );
};
