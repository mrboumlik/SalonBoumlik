import React, { useMemo } from 'react';
import {
  Info,
  Phone,
  MessageCircle,
  Instagram,
  MapPin,
  Clock,
  ShieldCheck,
  FileText,
  ExternalLink,
  Scissors,
  Users,
  CheckCircle2,
  Mail,
  Facebook,
} from 'lucide-react';
import { SALON_INFO } from '../data/barbershopData';
import { useLanguage } from '../context/LanguageContext';
import {
  useSalonProfileSettings,
  formatSalonDisplayPhone,
  normalizeSalonTelHref,
  normalizeSalonWhatsappDigits,
} from '../utils/salonSettingsStore';
import { pickLang } from '../utils/i18n';
import { buildWhatsAppInquiryMessage } from '../utils/whatsappAutomation';
import { BrandMark } from './BrandMark';
import { useBarberRoster } from '../utils/barberRosterStore';
import { getMergedBarbers, useBarberProfiles } from '../utils/barberProfileStore';
import { getBarberIdentityTokens } from '../utils/barberIdentity';
import { ContactSection } from './ContactSection';
import type { PublicInfoSection } from './PublicInfoModal';
import { AppRouteKey, INFO_TO_ROUTE, ROUTE_PATHS } from '../utils/routes';

interface PublicInfoPageProps {
  section: PublicInfoSection;
  onNavigateRoute: (route: AppRouteKey) => void;
  onOpenBooking: () => void;
}

export const PublicInfoPage: React.FC<PublicInfoPageProps> = ({
  section,
  onNavigateRoute,
  onOpenBooking,
}) => {
  const { lang } = useLanguage();
  const salonSettings = useSalonProfileSettings();
  const barberRoster = useBarberRoster();
  const barberProfiles = useBarberProfiles();
  const mergedBarbers = useMemo(
    () => getMergedBarbers(barberProfiles, barberRoster),
    [barberProfiles, barberRoster]
  );

  const navItems: {
    id: PublicInfoSection;
    route: AppRouteKey;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }[] = [
    {
      id: 'about',
      route: 'about',
      icon: Info,
      label: pickLang(lang, {
        ar: 'من نحن',
        fr: 'À propos',
        amz: 'ⵖⵉⴼⵏⵖ',
        en: 'About Us',
        es: 'Sobre nosotros',
      }),
    },
    {
      id: 'contact',
      route: 'contact',
      icon: Phone,
      label: pickLang(lang, {
        ar: 'اتصل بنا',
        fr: 'Contact',
        amz: 'ⴰⵎⵢⴰⵡⴰⴹ',
        en: 'Contact',
        es: 'Contacto',
      }),
    },
    {
      id: 'privacy',
      route: 'privacy',
      icon: ShieldCheck,
      label: pickLang(lang, {
        ar: 'سياسة الخصوصية',
        fr: 'Confidentialité',
        amz: 'ⵜⴰⵙⵔⵜⵉⵜ ⵏ ⵜⵓⵙⵍⵉⴳⵜ',
        en: 'Privacy Policy',
        es: 'Privacidad',
      }),
    },
    {
      id: 'terms',
      route: 'terms',
      icon: FileText,
      label: pickLang(lang, {
        ar: 'شروط الاستخدام',
        fr: "Conditions d'utilisation",
        amz: 'ⵜⵉⴼⴰⴷⵉⵡⵉⵏ ⵏ ⵓⵙⵎⵔⵙ',
        en: 'Terms of Use',
        es: 'Términos de uso',
      }),
    },
  ];

  const activeMeta = navItems.find((i) => i.id === section) || navItems[0];

  const renderAbout = () => (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <div className="lg:col-span-7 rounded-2xl bg-white dark:bg-[#13151B] border border-stone-200 dark:border-zinc-800 p-5 sm:p-6 space-y-4 shadow-2xs">
          <div className="flex items-center gap-3">
            <BrandMark variant="mark" className="w-11 h-11 flex-shrink-0" />
            <div>
              <h2 className="text-lg font-black text-slate-900 dark:text-white">
                {pickLang(lang, {
                  ar: 'صالون بومليك — تارودانت',
                  fr: 'Salon Boumlik — Taroudant',
                  amz: 'ⵙⴰⵍⵓⵏ ⴱⵓⵎⵍⵉⴽ — ⵜⴰⵔⵓⴷⴰⵏⵜ',
                  en: 'Salon Boumlik — Taroudant',
                  es: 'Salon Boumlik — Taroudant',
                })}
              </h2>
              <p className="text-xs font-semibold text-amber-800 dark:text-amber-300">
                {SALON_INFO.slogan[lang] || SALON_INFO.slogan.ar}
              </p>
            </div>
          </div>

          <p className="text-xs sm:text-sm text-slate-700 dark:text-zinc-300 leading-relaxed">
            {pickLang(lang, {
              ar: 'يُعد صالون بومليك فضاءً متكاملاً للحلاقة والعناية الرجالية في قلب مدينة تارودانت (شارع بئر أنزران)، تأسس تحت إشراف الخبير حسن ايت بومليك بخبرة تمتد منذ سنة 2016 لتقديم قصات دقيقة، عناية باللحية، وعلاجات عصرية في أجواء هادئة ومريحة.',
              fr: 'Situé au cœur de Taroudant (Rue Bir Anzarane), Salon Boumlik est un espace exclusivement dédié à la coiffure et aux soins masculins. Dirigé par Hassan Ait Boumlik (depuis 2016), le salon allie savoir-faire artisanal, hygiène irréprochable et accueil soigné.',
              amz: 'ⵙⴰⵍⵓⵏ ⴱⵓⵎⵍⵉⴽ ⴳ ⵜⴰⵔⵓⴷⴰⵏⵜ (ⴰⵖⴰⵔⴰⵙ ⵏ ⴱⵉⵔ ⴰⵏⵣⴰⵔⴰⵏ) ⵉⵥⵍⵉ ⵉ ⵜⴽⵔⴹⴰ ⴷ ⵓⴼⵔⴰⴳ ⵏ ⵉⵔⴳⴰⵣⵏ, ⵙ ⵓⵙⵡⵓⴷⴷⵓ ⵏ ⵃⴰⵙⴰⵏ ⴰⵢⵜ ⴱⵓⵎⵍⵉⴽ ⵙⴳ 2016.',
              en: "Located in the heart of Taroudant (Rue Bir Anzarane), Salon Boumlik is a dedicated men's grooming lounge led by founder and master barber Hassan Ait Boumlik since 2016—blending precision cuts, beard sculpting, and calm hospitality.",
              es: 'Ubicado en Taroudant (Rue Bir Anzarane), Salon Boumlik es una barbería masculina dirigida por Hassan Ait Boumlik desde 2016, especializada en cortes de precisión y cuidado integral.',
            })}
          </p>

          <div className="pt-2 flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={onOpenBooking}
              className="min-h-[42px] px-5 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-xs font-black inline-flex items-center gap-2 transition-colors cursor-pointer shadow-xs"
            >
              <Scissors className="w-4 h-4" />
              <span>
                {pickLang(lang, {
                  ar: 'احجز موعدك الآن',
                  fr: 'Réserver maintenant',
                  amz: 'ⵙⵔⵙ ⴰⵙⵉⵀⴰⵔ ⴷⵖⵉ',
                  en: 'Book an Appointment',
                  es: 'Reservar ahora',
                })}
              </span>
            </button>

            <a
              href={ROUTE_PATHS.barbers}
              onClick={(e) => {
                e.preventDefault();
                onNavigateRoute('barbers');
              }}
              className="min-h-[42px] px-4 py-2.5 rounded-xl bg-stone-100 hover:bg-stone-200 dark:bg-zinc-900 dark:hover:bg-zinc-800 border border-stone-200 dark:border-zinc-700 text-slate-900 dark:text-white text-xs font-bold inline-flex items-center gap-2 transition-colors"
            >
              <Users className="w-4 h-4 text-amber-700 dark:text-amber-400" />
              <span>
                {pickLang(lang, {
                  ar: 'استعراض فريق الحلاقين',
                  fr: "Voir l'équipe complète",
                  amz: 'ⵥⵕ ⵜⴰⵔⴰⴱⴱⵓⵜ',
                  en: 'Meet the Team',
                  es: 'Ver equipo completo',
                })}
              </span>
            </a>
          </div>
        </div>

        {/* Team Highlights Card with calm non-saturated per-barber accents */}
        <div className="lg:col-span-5 rounded-2xl bg-white dark:bg-[#13151B] border border-stone-200 dark:border-zinc-800 p-5 sm:p-6 space-y-3.5 shadow-2xs flex flex-col justify-between">
          <div className="space-y-3">
            <div className="flex items-center gap-2 text-xs sm:text-sm font-black text-slate-900 dark:text-white">
              <Users className="w-4 h-4 text-amber-700 dark:text-amber-400" />
              <span>
                {pickLang(lang, {
                  ar: 'فريق الحلاقين بالصالون',
                  fr: "L'équipe du salon",
                  amz: 'ⵜⴰⵔⴰⴱⴱⵓⵜ ⵏ ⵉⵎⴽⵔⴰⴹⵏ',
                  en: 'Our Barber Team',
                  es: 'Nuestro equipo',
                })}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-2.5 text-xs">
              {mergedBarbers.map((barber) => {
                const tone = getBarberIdentityTokens(
                  barber.id,
                  barber.name.ar,
                  barber.colorName
                );
                return (
                  <div
                    key={barber.id}
                    className={`p-3 rounded-xl bg-stone-50 dark:bg-zinc-900/70 border border-stone-200/80 dark:border-zinc-800 flex items-center gap-3 ${tone.borderLeftClass}`}
                  >
                    <img
                      src={barber.avatar}
                      alt={barber.name[lang] || barber.name.fr}
                      className="w-9 h-9 rounded-lg object-cover border border-stone-200 dark:border-zinc-700 flex-shrink-0"
                    />
                    <div className="min-w-0">
                      <div className="font-bold text-slate-900 dark:text-white truncate">
                        {barber.name[lang] || barber.name.fr}
                      </div>
                      <div className="text-[11px] text-stone-500 dark:text-zinc-400 truncate">
                        {barber.role
                          ? barber.role[lang] || barber.role.fr
                          : barber.isOwner
                          ? pickLang(lang, {
                              ar: 'المؤسس وخبير الحلاقة (منذ 2016)',
                              fr: 'Fondateur & Maître Barbier (depuis 2016)',
                              en: 'Founder & Master Barber (since 2016)',
                            })
                          : pickLang(lang, {
                              ar: 'حلاق محترف وتدريج عصري',
                              fr: 'Barbier professionnel',
                              en: 'Professional Barber',
                            })}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <p className="text-[11px] text-stone-500 dark:text-zinc-400 leading-relaxed pt-2 border-t border-stone-100 dark:border-zinc-800">
            {pickLang(lang, {
              ar: 'نظام حجز إلكتروني ذكي بدون انتظار مع تذكرة QR رقمية وبرنامج ولاء ونقاط.',
              fr: 'Réservation en ligne sans attente, ticket QR instantané et programme fidélité.',
              amz: 'ⴰⵙⵔⵓⵙ ⴰⵍⵉⴽⵜⵕⵓⵏⵉ ⵡⴰⵔ ⴰⴳⴰⵏⵉ ⵙ ⵜⵡⵔⵉⵇⵜ QR.',
              en: 'Instant online booking, QR arrival ticket, and verified visit loyalty rewards.',
              es: 'Reserva online sin esperas, ticket QR y puntos de fidelidad.',
            })}
          </p>
        </div>
      </div>

      {/* Taroudant Location & Map Embed Card */}
      <div className="rounded-2xl bg-white dark:bg-[#13151B] border border-stone-200 dark:border-zinc-800 overflow-hidden shadow-2xs grid grid-cols-1 lg:grid-cols-12">
        <div className="lg:col-span-5 p-5 sm:p-6 space-y-4 flex flex-col justify-between">
          <div className="space-y-3">
            <div className="flex items-center gap-2 text-sm font-black text-slate-900 dark:text-white">
              <MapPin className="w-4 h-4 text-amber-700 dark:text-amber-400" />
              <span>
                {pickLang(lang, {
                  ar: 'العنوان والموقع بتارودانت',
                  fr: 'Adresse & Localisation à Taroudant',
                  amz: 'ⴰⴷⵖⴰⵔ ⴳ ⵜⴰⵔⵓⴷⴰⵏⵜ',
                  en: 'Taroudant Address & Directions',
                  es: 'Ubicación en Taroudant',
                })}
              </span>
            </div>
            <p className="text-xs sm:text-sm text-stone-600 dark:text-zinc-300 leading-relaxed">
              {SALON_INFO.address[lang] || SALON_INFO.address.ar}
            </p>
            <div className="p-3.5 rounded-xl bg-stone-50 dark:bg-zinc-900/70 border border-stone-200 dark:border-zinc-800 space-y-1.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-stone-500 dark:text-zinc-400">
                  {pickLang(lang, {
                    ar: 'الثلاثاء – الأحد:',
                    fr: 'Mar – Dim :',
                    en: 'Tue – Sun:',
                  })}
                </span>
                <span dir="ltr" className="font-mono font-bold text-slate-900 dark:text-white">
                  11:00–13:00 · 16:00–22:00
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-stone-500 dark:text-zinc-400">
                  {pickLang(lang, {
                    ar: 'الجمعة:',
                    fr: 'Vendredi :',
                    en: 'Friday:',
                  })}
                </span>
                <span dir="ltr" className="font-mono font-bold text-slate-900 dark:text-white">
                  15:00 – 22:00
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-stone-500 dark:text-zinc-400">
                  {pickLang(lang, {
                    ar: 'الإثنين:',
                    fr: 'Lundi :',
                    en: 'Monday:',
                  })}
                </span>
                <span className="font-bold text-rose-600 dark:text-rose-400">
                  {pickLang(lang, {
                    ar: 'عطلة أسبوعية',
                    fr: 'Fermé',
                    amz: 'ⵉⵇⵇⵏ',
                    en: 'Closed',
                    es: 'Cerrado',
                  })}
                </span>
              </div>
            </div>
          </div>

          <a
            href={salonSettings.googleMapsUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="min-h-[42px] px-4 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-xs font-black inline-flex items-center justify-center gap-2 transition-colors shadow-xs"
          >
            <MapPin className="w-4 h-4" />
            <span>
              {pickLang(lang, {
                ar: 'فتح الموقع على خرائط Google',
                fr: 'Ouvrir sur Google Maps',
                amz: 'ⵕⵥⵎ ⴳ Google Maps',
                en: 'Open in Google Maps',
                es: 'Abrir en Google Maps',
              })}
            </span>
            <ExternalLink className="w-3.5 h-3.5 opacity-85" />
          </a>
        </div>

        <div className="lg:col-span-7 min-h-[260px] sm:min-h-[320px] bg-stone-100 dark:bg-zinc-950 border-t lg:border-t-0 lg:border-s border-stone-200 dark:border-zinc-800">
          <iframe
            title="Google Maps Location - Salon Boumlik Taroudant"
            src="https://maps.google.com/maps?q=Rue%20Bir%20Anzarane,%20Taroudant,%20Morocco&t=&z=16&ie=UTF8&iwloc=&output=embed"
            className="w-full h-full min-h-[260px] sm:min-h-[320px] border-0"
            loading="lazy"
            allowFullScreen
          />
        </div>
      </div>
    </div>
  );

  const renderContactDetails = () => (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Direct Contact Channels */}
        <div className="lg:col-span-7 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <a
              href={normalizeSalonTelHref(salonSettings.salonPhone)}
              className="p-4 rounded-2xl bg-white hover:bg-stone-50 dark:bg-[#13151B] dark:hover:bg-zinc-900 border border-stone-200 dark:border-zinc-800 flex items-center gap-3 transition-colors shadow-2xs"
            >
              <div className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/20 text-emerald-700 dark:text-emerald-400 flex items-center justify-center flex-shrink-0">
                <Phone className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="text-[11px] font-bold text-stone-500 dark:text-zinc-400">
                  {pickLang(lang, {
                    ar: 'الهاتف المباشر',
                    fr: 'Téléphone',
                    amz: 'ⴰⵜⵉⵍⵉⴼⵓⵏ',
                    en: 'Direct Phone',
                    es: 'Teléfono',
                  })}
                </div>
                <div dir="ltr" className="text-sm font-black font-mono text-slate-900 dark:text-white">
                  {formatSalonDisplayPhone(salonSettings.salonPhone)}
                </div>
              </div>
            </a>

            <a
              href={`https://wa.me/${normalizeSalonWhatsappDigits(salonSettings.salonWhatsapp)}?text=${encodeURIComponent(
                buildWhatsAppInquiryMessage({
                  lang,
                  requestType: 'inquiry',
                  includeMessagePrompt: true,
                })
              )}`}
              target="_blank"
              rel="noopener noreferrer"
              className="p-4 rounded-2xl bg-white hover:bg-emerald-50/40 dark:bg-[#13151B] dark:hover:bg-emerald-950/20 border border-stone-200 dark:border-zinc-800 flex items-center gap-3 transition-colors shadow-2xs"
            >
              <div className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/20 text-emerald-700 dark:text-emerald-400 flex items-center justify-center flex-shrink-0">
                <MessageCircle className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="text-[11px] font-bold text-stone-500 dark:text-zinc-400">
                  WhatsApp
                </div>
                <div dir="ltr" className="text-sm font-black font-mono text-slate-900 dark:text-white">
                  {formatSalonDisplayPhone(salonSettings.salonWhatsapp)}
                </div>
              </div>
            </a>

            <a
              href={SALON_INFO.social.instagram}
              target="_blank"
              rel="noopener noreferrer"
              className="p-4 rounded-2xl bg-white hover:bg-rose-50/40 dark:bg-[#13151B] dark:hover:bg-zinc-900 border border-stone-200 dark:border-zinc-800 flex items-center gap-3 transition-colors shadow-2xs"
            >
              <div className="w-10 h-10 rounded-xl bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/20 text-rose-600 dark:text-rose-400 flex items-center justify-center flex-shrink-0">
                <Instagram className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="text-[11px] font-bold text-stone-500 dark:text-zinc-400">
                  {pickLang(lang, { ar: 'إنستغرام', fr: 'Instagram', amz: 'Instagram', en: 'Instagram', es: 'Instagram' })}
                </div>
                <div dir="ltr" className="text-sm font-black font-mono text-slate-900 dark:text-white truncate">
                  @SalonBoumlik
                </div>
              </div>
            </a>

            <a
              href={SALON_INFO.social.facebook}
              target="_blank"
              rel="noopener noreferrer"
              className="p-4 rounded-2xl bg-white hover:bg-blue-50/40 dark:bg-[#13151B] dark:hover:bg-zinc-900 border border-stone-200 dark:border-zinc-800 flex items-center gap-3 transition-colors shadow-2xs"
            >
              <div className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-500/10 border border-blue-200 dark:border-blue-500/20 text-blue-600 dark:text-blue-400 flex items-center justify-center flex-shrink-0">
                <Facebook className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="text-[11px] font-bold text-stone-500 dark:text-zinc-400">
                  {pickLang(lang, { ar: 'فيسبوك', fr: 'Facebook', amz: 'Facebook', en: 'Facebook', es: 'Facebook' })}
                </div>
                <div dir="ltr" className="text-sm font-black font-mono text-slate-900 dark:text-white truncate">
                  Salon Boumlik
                </div>
              </div>
            </a>

            <a
              href={`mailto:${SALON_INFO.email}`}
              className="sm:col-span-2 p-4 rounded-2xl bg-white hover:bg-stone-50 dark:bg-[#13151B] dark:hover:bg-zinc-900 border border-stone-200 dark:border-zinc-800 flex items-center gap-3 transition-colors shadow-2xs"
            >
              <div className="w-10 h-10 rounded-xl bg-stone-100 dark:bg-zinc-800 border border-stone-200 dark:border-zinc-700 text-slate-700 dark:text-zinc-300 flex items-center justify-center flex-shrink-0">
                <Mail className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="text-[11px] font-bold text-stone-500 dark:text-zinc-400">
                  {pickLang(lang, { ar: 'البريد الإلكتروني', fr: 'Email', amz: 'ⵉⵎⴰⵢⵍ', en: 'Email', es: 'Correo' })}
                </div>
                <div dir="ltr" className="text-xs font-bold font-mono text-slate-900 dark:text-white truncate">
                  {SALON_INFO.email}
                </div>
              </div>
            </a>
          </div>

          {(salonSettings.additionalPhones || []).length > 0 && (
            <div className="p-3.5 rounded-2xl bg-white dark:bg-[#13151B] border border-stone-200 dark:border-zinc-800 flex flex-wrap items-center gap-2 shadow-2xs">
              <span className="text-[11px] font-bold text-stone-500 dark:text-zinc-400">
                {pickLang(lang, {
                  ar: 'أرقام إضافية:',
                  fr: 'Autres numéros :',
                  amz: 'ⵓⵟⵟⵓⵏⵏ ⵢⴰⴹⵏ:',
                  en: 'Additional phones:',
                  es: 'Otros teléfonos:',
                })}
              </span>
              {(salonSettings.additionalPhones || []).map((extraPhone) => (
                <a
                  key={extraPhone}
                  href={normalizeSalonTelHref(extraPhone)}
                  dir="ltr"
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-stone-50 dark:bg-zinc-950 border border-stone-200 dark:border-zinc-700 text-xs font-mono font-bold text-slate-900 dark:text-white hover:border-amber-500/60"
                >
                  <Phone className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                  <span>{formatSalonDisplayPhone(extraPhone)}</span>
                </a>
              ))}
            </div>
          )}

          {/* Address & Maps */}
          <div className="p-5 rounded-2xl bg-white dark:bg-[#13151B] border border-stone-200 dark:border-zinc-800 space-y-3 shadow-2xs">
            <div className="flex items-start gap-2.5">
              <MapPin className="w-4 h-4 text-amber-700 dark:text-amber-400 flex-shrink-0 mt-0.5" />
              <div className="space-y-1">
                <div className="text-xs font-black text-slate-900 dark:text-white">
                  {pickLang(lang, {
                    ar: 'العنوان — تارودانت',
                    fr: 'Adresse — Taroudant',
                    amz: 'ⴰⴷⵖⴰⵔ — ⵜⴰⵔⵓⴷⴰⵏⵜ',
                    en: 'Salon Address — Taroudant',
                    es: 'Dirección — Taroudant',
                  })}
                </div>
                <p className="text-xs text-stone-600 dark:text-zinc-400 leading-relaxed">
                  {SALON_INFO.address[lang] || SALON_INFO.address.ar}
                </p>
              </div>
            </div>

            <a
              href={salonSettings.googleMapsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[40px] px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-xs font-black inline-flex items-center gap-2 transition-colors shadow-xs"
            >
              <MapPin className="w-3.5 h-3.5" />
              <span>
                {pickLang(lang, {
                  ar: 'فتح الموقع على خرائط Google',
                  fr: 'Ouvrir sur Google Maps',
                  amz: 'ⵕⵥⵎ ⴳ Google Maps',
                  en: 'Open in Google Maps',
                  es: 'Abrir en Google Maps',
                })}
              </span>
              <ExternalLink className="w-3.5 h-3.5 opacity-85" />
            </a>
          </div>
        </div>

        {/* Opening Hours */}
        <div className="lg:col-span-5 p-5 rounded-2xl bg-white dark:bg-[#13151B] border border-stone-200 dark:border-zinc-800 space-y-3 shadow-2xs">
          <div className="flex items-center gap-2 text-xs sm:text-sm font-black text-slate-900 dark:text-white">
            <Clock className="w-4 h-4 text-amber-700 dark:text-amber-400" />
            <span>
              {pickLang(lang, {
                ar: 'أوقات العمل الرسمية',
                fr: "Horaires d'ouverture",
                amz: 'ⴰⴽⵓⴷ ⵏ ⵜⵡⵓⵔⵉ',
                en: 'Opening Hours',
                es: 'Horario de apertura',
              })}
            </span>
          </div>

          <div className="divide-y divide-stone-200/80 dark:divide-zinc-800">
            {SALON_INFO.hours.map((item) => {
              const dayName =
                lang === 'ar'
                  ? item.dayAr
                  : lang === 'en'
                  ? item.dayEn
                  : lang === 'amz'
                  ? item.dayAmz
                  : item.dayFr;
              const noteText =
                lang === 'ar'
                  ? item.noteAr
                  : lang === 'en'
                  ? item.noteEn
                  : lang === 'amz'
                  ? item.noteAmz
                  : item.noteFr;
              const isClosed = item.dayEn === 'Monday';

              return (
                <div
                  key={item.dayEn}
                  className="py-2.5 flex items-center justify-between gap-2 text-xs"
                >
                  <span className="font-bold text-slate-800 dark:text-zinc-200">
                    {dayName}
                  </span>
                  <div className="flex items-center gap-2">
                    {noteText && (
                      <span
                        className={`text-[11px] font-semibold ${
                          isClosed
                            ? 'text-rose-600 dark:text-rose-400'
                            : 'text-amber-700 dark:text-amber-400'
                        }`}
                      >
                        ({noteText})
                      </span>
                    )}
                    <span
                      dir="ltr"
                      className={`font-mono font-semibold ${
                        isClosed
                          ? 'text-rose-600 dark:text-rose-400'
                          : 'text-slate-700 dark:text-zinc-300'
                      }`}
                    >
                      {isClosed
                        ? pickLang(lang, {
                            ar: 'مغلق',
                            fr: 'Fermé',
                            amz: 'ⵉⵇⵇⵏ',
                            en: 'Closed',
                            es: 'Cerrado',
                          })
                        : item.hours}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Full QR Hub, Wi-Fi Connect & Direct Message Form */}
      <div className="rounded-2xl overflow-hidden border border-stone-200 dark:border-zinc-800 shadow-2xs">
        <ContactSection />
      </div>
    </div>
  );

  const renderPrivacy = () => {
    const points = [
      {
        title: pickLang(lang, {
          ar: 'البيانات التي يتم جمعها',
          fr: 'Données collectées',
          amz: 'ⵉⵙⴼⴽⴰ ⵉⵜⵜⵓⵙⵎⵓⵏⵏ',
          en: 'Information We Collect',
          es: 'Datos que recopilamos',
        }),
        body: pickLang(lang, {
          ar: 'نجمع فقط المعلومات الضرورية لتنظيم مواعيدك بالصالون، وهي: الاسم الكامل، رقم الهاتف المغربي، سجل الحجوزات والخدمات المختارة، ورصيد النقاط أو الديون (الكريدي) المسجلة في حسابك عند الحاجة.',
          fr: 'Nous recueillons uniquement les informations nécessaires à la gestion de vos rendez-vous : nom complet, numéro de téléphone, historique des réservations et suivi transparent des points de fidélité ou éventuels crédits en salon.',
          amz: 'ⵏⵙⵙⵓⵎⵓⵏ ⵖⴰⵙ ⵉⵙⴼⴽⴰ ⵉⵅⵚⵚⴰⵏ ⵉ ⵓⵙⵉⵀⴰⵔ: ⵉⵙⵎ, ⵓⵟⵟⵓⵏ ⵏ ⵓⵜⵉⵍⵉⴼⵓⵏ, ⴰⵎⵣⵔⵓⵢ ⵏ ⵉⵙⵉⵀⴰⵔⵏ ⴷ ⵓⵙⵎⵉⴹⵏ.',
          en: 'We collect only the details strictly required to organize your salon visits: your name, phone number, appointment history, selected services, and transparent loyalty or in-salon credit balance records.',
          es: 'Solo recopilamos los datos necesarios para gestionar tus citas: nombre, número de teléfono, historial de reservas, puntos de fidelidad o saldo pendiente en el salón.',
        }),
      },
      {
        title: pickLang(lang, {
          ar: 'الغرض الحصري من الاستخدام',
          fr: 'Usage strictement réservé au salon',
          amz: 'ⴰⵙⵎⵔⵙ ⵉ ⵜⵡⵓⵔⵉ ⵏ ⵓⵙⴰⵍⵓⵏ ⵖⴰⵙ',
          en: 'Used Solely for Salon Operations',
          es: 'Uso exclusivo para el servicio del salón',
        }),
        body: pickLang(lang, {
          ar: 'تُستخدم بياناتك حصرياً لتأكيد المواعيد، إرسال تذكيرات الحضور عبر التذكرة أو WhatsApp، تفعيل مزايا الولاء، وحفظ حقوق الزبون والصالون في المعاملات المالية.',
          fr: 'Vos données servent exclusivement à confirmer vos rendez-vous, envoyer des rappels de passage, valider votre fidélité et assurer la transparence des règlements et crédits.',
          amz: 'ⵉⵙⴼⴽⴰ ⵏⵏⴽ ⵜⵜⵓⵙⵎⵔⴰⵙⵏ ⵖⴰⵙ ⵉ ⵓⵙⵏⵜⵎ ⵏ ⵉⵙⵉⵀⴰⵔⵏ, ⵉⵙⴽⵜⵉⵜⵏ ⴷ ⵓⴹⴼⴰⵕ ⵏ ⵜⵖⵓⴷⴰ.',
          en: 'Your information is used strictly to confirm bookings, coordinate queue updates, verify loyalty visits, and maintain accurate billing/credit records inside Salon Boumlik.',
          es: 'Tus datos se utilizan únicamente para confirmar citas, enviar recordatorios, gestionar tu fidelidad y mantener un control transparente de pagos.',
        }),
      },
      {
        title: pickLang(lang, {
          ar: 'عدم البيع أو المشاركة مع أطراف ثالثة',
          fr: 'Aucune revente ni partage commercial',
          amz: 'ⵓⵔ ⵜⵜⵓⵣⵏⵣⴰⵏ ⵉⵙⴼⴽⴰ ⵉ ⵡⵉⵢⵢⴰⴹ',
          en: 'Never Sold to Third Parties',
          es: 'Nunca vendemos tus datos',
        }),
        body: pickLang(lang, {
          ar: 'نلتزم التزاماً تاماً بعدم بيع أو كراء أو مشاركة بيانات الزبناء مع أي شركات إعلانية أو جهات خارجية تحت أي ظرف، ويقتصر الاطلاع عليها على إدارة وحلاقي صالون بومليك لخدمتك.',
          fr: 'Salon Boumlik ne vend, ne loue et ne partage jamais vos informations personnelles avec des tiers à des fins commerciales ou publicitaires.',
          amz: 'ⵓⵔ ⵏⵣⵣⵏⵣⴰ, ⵓⵔ ⵏⵜⵜⵓⴽⴽⴰ ⵉⵙⴼⴽⴰ ⵏ ⵉⵎⵙⴰⵖⵏ ⵉ ⵉⵎⴰⵣⵣⴰⵍⵏ ⵏ ⵓⴱⵕⵕⴰ.',
          en: 'Salon Boumlik never sells, rents, or shares your phone number or booking history with third-party marketers or external brokers.',
          es: 'Salon Boumlik nunca vende, alquila ni comparte tus datos personales con terceros.',
        }),
      },
      {
        title: pickLang(lang, {
          ar: 'قياس الزيارات العام (GTM / GA4 / Vercel Analytics)',
          fr: 'Statistiques de fréquentation anonymisées',
          amz: 'ⴰⵙⵉⴹⵏ ⴰⵎⴰⵜⴰⵢ ⵏ ⵉⵏⴱⴳⵉⵡⵏ',
          en: 'Anonymized Visitor & Traffic Analytics',
          es: 'Analítica anónima de visitas',
        }),
        body: pickLang(lang, {
          ar: 'نستعمل أدوات قياس تقنية عامة (Google Tag Manager GTM-MM52NBXL وGoogle Analytics وVercel Analytics) لفهم عدد الزيارات ومصادر الدخول العامة (مثل البحث، WhatsApp، Instagram أو QR) وتحسين أداء التطبيق. لا ترسل هذه الأدوات أرقام هواتفكم أو بيانات حجوزاتكم الخاصة، وتستثني تلقائياً واجهات الإدارة والأمان.',
          fr: 'Nous utilisons des outils de mesure d’audience anonymisés (Google Tag Manager GTM-MM52NBXL, Google Analytics et Vercel Analytics) pour suivre les visites générales et sources d’accès sans transmettre vos numéros ni données privées, et en excluant les pages d’administration.',
          amz: 'ⵏⵙⵙⵎⵔⴰⵙ ⵉⵎⴰⵙⵙⵏ ⵏ ⵡⴰⴽⵜⴰⵍ ⴰⵎⴰⵜⴰⵢ (GTM-MM52NBXL, Google Analytics, Vercel Analytics) ⵉ ⵓⵙⵏⵓⴱⴳ ⵏ ⵓⵎⴹⴰⵏ ⵏ ⵉⵏⴱⴳⵉⵡⵏ ⴱⵍⴰ ⴰⵙⵉⵡⴹ ⵏ ⵓⵜⵉⵍⵉⴼⵓⵏ ⵏⵖ ⵉⵙⴼⴽⴰ ⵓⵙⵍⵉⴳⵏ.',
          en: 'We use anonymized traffic analytics (Google Tag Manager GTM-MM52NBXL, Google Analytics GA4, and Vercel Analytics) to understand overall visits and referral channels without transmitting phone numbers or private booking data, while excluding admin screens.',
          es: 'Usamos herramientas anónimas de tráfico (GTM-MM52NBXL, Google Analytics y Vercel Analytics) para medir visitas generales sin enviar teléfonos ni datos privados.',
        }),
      },
      {
        title: pickLang(lang, {
          ar: 'حماية البيانات وحق التعديل أو الحذف (مبادئ القانون 09-08)',
          fr: 'Sécurité & droits d’accès, rectification et suppression (Loi 09-08)',
          amz: 'ⴰⴼⵔⴰⴳ ⴷ ⵓⵣⵔⴼ ⵏ ⵓⵙⵏⴼⵍ ⵏⵖ ⴰⴽⴽⴰⵙ (ⴰⵙⵍⴳⵏ 09-08)',
          en: 'Security & Right to Access, Correct, or Delete (Law 09-08)',
          es: 'Seguridad y derecho de rectificación o supresión (Ley 09-08)',
        }),
        body: pickLang(lang, {
          ar: 'تُحفظ المعطيات ضمن قواعد وصول مقيدة لحماية حسابات الزبناء، كما ننسجم مع مبادئ حماية المعطيات الشخصية (القانون المغربي 09-08). يمكنك في أي وقت طلب الاطلاع على بياناتك أو تعديلها أو حذفها بالتواصل المباشر مع إدارة صالون بومليك عبر الهاتف أو WhatsApp أو داخل الصالون.',
          fr: 'Les données sont protégées par des règles d’accès strictes dans le respect des principes de la loi marocaine 09-08. Vous pouvez demander à consulter, rectifier ou supprimer vos informations personnelles à tout moment en contactant directement Salon Boumlik.',
          amz: 'ⵉⵙⴼⴽⴰ ⵜⵜⵓⵃⴹⴰⵏ ⵙ ⵉⵍⵓⴳⴰⵏ ⵉⵅⴰⵜⴰⵔⵏ ⵙ ⵓⵣⵔⴰⴽ ⵏ ⵓⵙⵍⴳⵏ 09-08. ⵜⵣⵎⵔⴷ ⴰⴷ ⵜⵜⵔⴷ ⴰⵙⵏⴼⵍ ⵏⵖ ⴰⴽⴽⴰⵙ ⵏ ⵉⵙⴼⴽⴰ ⵏⵏⴽ ⴽⵓ ⵜⵉⵣⵉ.',
          en: 'Records are safeguarded under strict access rules aligned with Moroccan Law 09-08 principles. Contact Salon Boumlik directly by phone, WhatsApp, or in person anytime to review, update, or request deletion of your personal data.',
          es: 'Los registros están protegidos mediante controles de acceso estrictos conforme a los principios de la Ley 09-08. Puedes solicitar revisar, corregir o eliminar tus datos en cualquier momento contactando con el salón.',
        }),
      },
    ];

    return (
      <div className="space-y-4">
        <div className="p-4 sm:p-5 rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-500/20 flex items-start gap-3">
          <ShieldCheck className="w-5 h-5 text-emerald-700 dark:text-emerald-400 flex-shrink-0 mt-0.5" />
          <p className="text-xs sm:text-sm text-slate-700 dark:text-zinc-300 leading-relaxed">
            {pickLang(lang, {
              ar: 'احترام خصوصية زبنائنا في تارودانت وحماية معطياتهم أولوية أساسية. إليك توضيح شفاف لكيفية التعامل مع بياناتك عند الحجز وتصفح الموقع.',
              fr: 'La confidentialité de nos clients à Taroudant est primordiale. Voici comment vos informations sont protégées.',
              amz: 'ⴰⴼⵔⴰⴳ ⵏ ⵜⵓⵙⵍⵉⴳⵜ ⵏ ⵉⵎⵙⴰⵖⵏ ⵏⵏⵖ ⵉⴳⴰ ⵜⴰⵣⵡⴰⵔⴰ.',
              en: 'Protecting our clients’ privacy in Taroudant is a core priority. Here is how your booking details are handled.',
              es: 'Proteger la privacidad de nuestros clientes es fundamental. Así gestionamos tus datos.',
            })}
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {points.map((item) => (
            <div
              key={item.title}
              className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#13151B] border border-stone-200 dark:border-zinc-800 space-y-2 shadow-2xs"
            >
              <h3 className="text-xs sm:text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-amber-700 dark:text-amber-400 flex-shrink-0" />
                <span>{item.title}</span>
              </h3>
              <p className="text-xs text-stone-600 dark:text-zinc-400 leading-relaxed">
                {item.body}
              </p>
            </div>
          ))}
        </div>
      </div>
    );
  };

  const renderTerms = () => {
    const rules = [
      {
        title: pickLang(lang, {
          ar: 'سياسة الحجز العادل (حد أقصى حجزين نشطين)',
          fr: 'Règle anti-abus (maximum 2 réservations actives)',
          amz: 'ⵜⵉⵍⵉⵙⵜ ⵏ 2 ⵉⵙⵉⵀⴰⵔⵏ',
          en: 'Fair Booking Cap (Max 2 Active Bookings)',
          es: 'Límite justo (máx. 2 citas activas)',
        }),
        body: pickLang(lang, {
          ar: 'حرصاً على إتاحة الأوقات لجميع الزبناء ومنع الحجوزات العشوائية أو الوهمية، يُسمح لكل جهاز أو زبون بحد أقصى لا يتجاوز حجزين قادمين نشطين في نفس الوقت. وللحالات الاستثنائية أو حجز العائلة يمكن التواصل مباشرة مع إدارة الصالون.',
          fr: 'Pour garantir l’accès aux créneaux à tous nos clients et éviter les réservations abusives, chaque appareil ou client est limité à 2 rendez-vous actifs simultanés maximum.',
          amz: 'ⵉ ⵓⴼⵔⴰⴳ ⵏ ⵡⴰⴽⵓⴷ ⵉ ⵎⴰⵕⵕⴰ ⵉⵎⵙⴰⵖⵏ, ⴽⵓ ⴰⵎⵙⴰⵖ ⵉⵣⵎⵔ ⴰⴷ ⵢⴰⵎⵥ 2 ⵉⵙⵉⵀⴰⵔⵏ ⴳ ⵓⵣⵎⵣ ⵢⵉⵡⵏ.',
          en: 'To keep chairs available for genuine clients and prevent prank/spam reservations, each device or client may hold up to 2 active upcoming bookings at a time.',
          es: 'Para evitar reservas duplicadas o falsas, cada dispositivo o cliente puede tener un máximo de 2 citas activas simultáneas.',
        }),
      },
      {
        title: pickLang(lang, {
          ar: 'الالتزام بالوقت والتأخر عن الحصة',
          fr: 'Ponctualité & gestion des retards',
          amz: 'ⴰⵣⵎⵣ ⴷ ⵓⵎⴰⵟⵟⵍ',
          en: 'Punctuality & Late Arrival Handling',
          es: 'Puntualidad y retrasos',
        }),
        body: pickLang(lang, {
          ar: 'يرجى الحضور قبل الموعد بـ 5 إلى 10 دقائق. في حال التأخر، يرجى إخبار الحلاق مبكراً ليتم تأجيل موعدك إلى أقرب وقت متاح أو تحويلك للطابور دون تعطيل دور الزبناء الآخرين.',
          fr: 'Merci de vous présenter 5 à 10 minutes avant l’heure prévue. En cas de retard, prévenez le salon au plus tôt pour décaler au prochain créneau libre ou rejoindre la file d’attente.',
          amz: 'ⵜⵜⵓⵜⵔⴰ ⵜⵉⵍⵉⵏⵜ 5 ⴰⵔ 10 ⵜⵓⵙⴷⵉⴷⵉⵏ ⴷⴰⵜ ⵏ ⵓⵙⵉⵀⴰⵔ. ⵉⵖ ⵜⵎⴰⵟⵟⵍⴷ, ⵙⵏⴼⵍ ⴰⴽⵓⴷ.',
          en: 'Please arrive 5–10 minutes before your slot. If delayed, notify the salon early so your appointment can move to the nearest open slot or waitlist without holding up other guests.',
          es: 'Por favor llega 5–10 minutos antes. Si llegas tarde, avisa para reubicar tu turno al hueco disponible más cercano.',
        }),
      },
      {
        title: pickLang(lang, {
          ar: 'الإلغاء والتغيب المتكرر',
          fr: 'Annulation & absences répétées',
          amz: 'ⴰⵙⵔ ⴷ ⵜⴰⵏⵖⵓⴱⴰ',
          en: 'Cancellations & No-Show Etiquette',
          es: 'Cancelaciones y ausencias',
        }),
        body: pickLang(lang, {
          ar: 'إذا تعذر عليك الحضور، يُرجى إشعار الصالون مسبقاً لتحرير الحصة لغيرك. تسجيل تغيّبين متتاليين دون اعتذار قد يؤدي إلى تقييد الحجز الإلكتروني مؤقتاً.',
          fr: 'Si vous ne pouvez pas venir, prévenez à l’avance pour libérer le créneau. Deux absences non justifiées peuvent restreindre la réservation en ligne.',
          amz: 'ⵉⵖ ⵓⵔ ⵜⵣⵎⵉⵔⴷ ⴰⴷ ⵜⴰⵙⴷ, ⴰⵣⵏ ⴰⵍⵖⵓ ⵣⵉⴽ. ⵙⵉⵏ ⵉⵏⵖⵓⴱⴰⵏ ⵣⵎⵔⵏ ⴰⴷ ⵙⴱⴷⴷⵏ ⴰⵙⵔⵓⵙ.',
          en: 'If plans change, cancel ahead of time so another client can use the slot. Repeated unexcused no-shows may restrict future online bookings.',
          es: 'Si no puedes asistir, avisa con antelación para liberar la hora. Las ausencias repetidas pueden restringir la reserva online.',
        }),
      },
      {
        title: pickLang(lang, {
          ar: 'الخدمات والأسعار والمعاملات',
          fr: 'Services, tarifs & règlements',
          amz: 'ⵜⵉⵏⴰⴼⵓⵜⵉⵏ ⴷ ⵡⴰⵜⵉⴳⵏ',
          en: 'Men-Only Services & Transparent Pricing',
          es: 'Servicios y transparencia de precios',
        }),
        body: pickLang(lang, {
          ar: 'جميع خدمات الصالون مخصصة للرجال فقط، وتُعرض الأسعار بوضوح قبل تأكيد الحجز (بما فيها الباقات أو الأسعار الخاصة بالأيام الموسمية). الدفع يتم داخل الصالون أو عبر التحويل البنكي الموثق CIH.',
          fr: 'Le salon est exclusivement masculin. Les tarifs (y compris packs et journées spéciales) sont affichés clairement avant confirmation. Règlement sur place ou via virement CIH.',
          amz: 'ⵜⵉⵏⴰⴼⵓⵜⵉⵏ ⵉⵥⵍⵉⵏ ⵉ ⵉⵔⴳⴰⵣⵏ ⵖⴰⵙ, ⵙ ⵡⴰⵜⵉⴳⵏ ⵉⴼⴰⵡⵏ.',
          en: 'Services are exclusively for men, with clear pricing (including packs and special-day rates) displayed before confirmation. Payment is accepted in-salon or via verified CIH transfer.',
          es: 'Servicios exclusivos para hombres con precios visibles antes de confirmar.',
        }),
      },
    ];

    return (
      <div className="space-y-4">
        <div className="p-4 sm:p-5 rounded-2xl bg-amber-50/70 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-500/20 flex items-start gap-3">
          <FileText className="w-5 h-5 text-amber-700 dark:text-amber-400 flex-shrink-0 mt-0.5" />
          <p className="text-xs sm:text-sm text-slate-700 dark:text-zinc-300 leading-relaxed">
            {pickLang(lang, {
              ar: 'استخدام نظام الحجز الإلكتروني في صالون بومليك يعني الموافقة على هذه الضوابط البسيطة لضمان خدمة عادلة ومنظمة للجميع.',
              fr: "L'utilisation de la réservation en ligne Salon Boumlik implique l'acceptation de ces règles simples pour un service fluide pour tous.",
              amz: 'ⴰⵙⵎⵔⵙ ⵏ ⵓⵙⵔⵓⵙ ⴳ ⵙⴰⵍⵓⵏ ⴱⵓⵎⵍⵉⴽ ⵉⵙⵙⵓⵜⵓⵔ ⴰⵣⵔⴰⴽ ⵏ ⵉⵍⵓⴳⴰⵏ ⴰⴷ.',
              en: 'Using Salon Boumlik’s online booking implies agreeing to these simple guidelines for fair, punctual service.',
              es: 'El uso de la reserva online implica aceptar estas normas para ofrecer un servicio puntual a todos.',
            })}
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {rules.map((rule) => (
            <div
              key={rule.title}
              className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#13151B] border border-stone-200 dark:border-zinc-800 space-y-2 shadow-2xs"
            >
              <h3 className="text-xs sm:text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-amber-700 dark:text-amber-400 flex-shrink-0" />
                <span>{rule.title}</span>
              </h3>
              <p className="text-xs text-stone-600 dark:text-zinc-400 leading-relaxed">
                {rule.body}
              </p>
            </div>
          ))}
        </div>
      </div>
    );
  };

  return (
    <section className="py-6 sm:py-10 bg-[#FAF9F6] dark:bg-[#0B0C10]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
        {/* Page Header & Direct Sub-Route Switcher */}
        <div className="rounded-2xl bg-white dark:bg-[#13151B] border border-stone-200 dark:border-zinc-800 p-4 sm:p-6 shadow-2xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <span className="w-10 h-10 rounded-xl bg-amber-50 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-500/30 text-amber-700 dark:text-amber-400 flex items-center justify-center flex-shrink-0">
                <activeMeta.icon className="w-5 h-5" />
              </span>
              <div className="min-w-0">
                <h1 className="text-lg sm:text-2xl font-black text-slate-900 dark:text-white truncate">
                  {activeMeta.label}
                </h1>
                <p className="text-xs text-stone-500 dark:text-zinc-400 truncate">
                  Salon Boumlik • Taroudant
                </p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {navItems.map((item) => {
              const TabIcon = item.icon;
              const active = section === item.id;
              return (
                <a
                  key={item.id}
                  href={ROUTE_PATHS[INFO_TO_ROUTE[item.id]]}
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigateRoute(item.route);
                  }}
                  aria-current={active ? 'page' : undefined}
                  className={`min-h-[40px] px-3 py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer border ${
                    active
                      ? 'bg-amber-600 dark:bg-amber-500 text-white dark:text-slate-950 border-amber-600 dark:border-amber-400 shadow-2xs'
                      : 'bg-stone-50 dark:bg-zinc-900 text-stone-700 dark:text-zinc-300 hover:text-slate-950 dark:hover:text-white border-stone-200 dark:border-zinc-800'
                  }`}
                >
                  <TabIcon className="w-4 h-4 flex-shrink-0" />
                  <span className="truncate">{item.label}</span>
                </a>
              );
            })}
          </div>
        </div>

        {/* Dedicated Page Content */}
        {section === 'about' && renderAbout()}
        {section === 'contact' && renderContactDetails()}
        {section === 'privacy' && renderPrivacy()}
        {section === 'terms' && renderTerms()}
      </div>
    </section>
  );
};
