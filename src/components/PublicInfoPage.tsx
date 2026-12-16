import React, { useMemo, useState } from 'react';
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
  ChevronDown,
} from 'lucide-react';
import { SALON_INFO } from '../data/barbershopData';
import { useLanguage } from '../context/LanguageContext';
import {
  useSalonProfileSettings,
  formatSalonDisplayPhone,
  normalizeSalonTelHref,
  normalizeSalonWhatsappDigits,
} from '../utils/salonSettingsStore';
import { pickLang, pickSalonHourDay, pickSalonHourNote } from '../utils/i18n';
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
  const [openPrivacyIdx, setOpenPrivacyIdx] = useState<number | null>(null);
  const [openTermsIdx, setOpenTermsIdx] = useState<number | null>(null);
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
        zh: '关于我们',
        pt: 'Sobre nós',
        de: 'Über uns',
        hi: 'हमारे बारे में',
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
        zh: '联系我们',
        pt: 'Contacto',
        de: 'Kontakt',
        hi: 'संपर्क करें',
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
        zh: '隐私政策',
        pt: 'Privacidade',
        de: 'Datenschutz',
        hi: 'गोपनीयता नीति',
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
        zh: '使用条款',
        pt: 'Termos de uso',
        de: 'Nutzungsbedingungen',
        hi: 'उपयोग की शर्तें',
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
                  zh: 'Salon Boumlik — 塔鲁丹特',
                  pt: 'Salon Boumlik — Taroudant',
                  de: 'Salon Boumlik — Taroudant',
                  hi: 'सैलून बूमलिक — तारूदांत',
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
              en: "Located in the heart of Taroudant (Rue Bir Anzarane / Bir Anzarane St.), Salon Boumlik is a dedicated men's grooming lounge led by founder and master barber Hassan Ait Boumlik since 2016—blending precision cuts, beard sculpting, and calm hospitality.",
              es: 'Ubicado en Taroudant (Calle Bir Anzarane), Salon Boumlik es una barbería masculina dirigida por Hassan Ait Boumlik desde 2016, especializada en cortes de precisión y cuidado integral.',
              zh: '位于塔鲁丹特市中心比尔·安扎兰路 (Rue Bir Anzarane) 的 Salon Boumlik 是一家由主理人 Hassan Ait Boumlik 于 2016 年创立的男士专属理容空间，提供精致剪发、修须及舒适理容体验。',
              pt: 'Situado no coração de Taroudant (Rua Bir Anzarane), o Salon Boumlik é um espaço masculino liderado por Hassan Ait Boumlik desde 2016, combinando cortes de precisão e hospitalidade.',
              de: 'Im Herzen von Taroudant (Bir-Anzarane-Straße / Rue Bir Anzarane) bietet der Salon Boumlik unter Leitung von Hassan Ait Boumlik seit 2016 präzise Herrenschnitte, Bartpflege und ruhige Atmosphäre.',
              hi: 'तारूदांत के केंद्र बिर अनज़ारान रोड (Rue Bir Anzarane) पर स्थित, सैलून बूमलिक 2016 से संस्थापक और मास्टर नाई हसन ऐत बूमलिक के नेतृत्व में पुरुषों की ग्रूमिंग और हेयरकट सेवाएं प्रदान करता है।',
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
                  zh: '立即预约',
                  pt: 'Reservar agora',
                  de: 'Jetzt Termin buchen',
                  hi: 'अभी अपॉइंटमेंट बुक करें',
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
                  zh: '查看理发师团队',
                  pt: 'Conhecer a equipa',
                  de: 'Team kennenlernen',
                  hi: 'हमारी टीम देखें',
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
                  zh: '门店理发师团队',
                  pt: 'A nossa equipa',
                  de: 'Unser Barbier-Team',
                  hi: 'हमारे नाई की टीम',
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
                              amz: 'ⴰⵎⵙⵙⵔⵙⵍ ⴷ ⵓⵎⴽⵔⴰⴹ (2016)',
                              en: 'Founder & Master Barber (since 2016)',
                              es: 'Fundador y Maestro Barbero (2016)',
                              zh: '创始人兼首席理发师（2016年创立）',
                              pt: 'Fundador & Mestre Barbeiro (2016)',
                              de: 'Gründer & Meisterbarbier (seit 2016)',
                              hi: 'संस्थापक और मास्टर नाई (2016 से)',
                            })
                          : pickLang(lang, {
                              ar: 'حلاق محترف وتدريج عصري',
                              fr: 'Barbier professionnel',
                              amz: 'ⴰⵎⴽⵔⴰⴹ ⴰⵣⵣⵓⵍⴰⵏ',
                              en: 'Professional Barber',
                              es: 'Barbero profesional',
                              zh: '专业理发师',
                              pt: 'Barbeiro profissional',
                              de: 'Professioneller Barbier',
                              hi: 'प्रोफेशनल नाई',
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
              zh: '在线免排队智能预约，支持电子二维码凭据与会员积分礼遇。',
              pt: 'Reserva online sem espera, bilhete QR e programa de fidelidade.',
              de: 'Online-Buchung ohne Wartezeit mit QR-Ticket und Treueprogramm.',
              hi: 'बिना प्रतीक्षा के ऑनलाइन बुकिंग, तुरंत QR टिकट और लॉयल्टी रिवॉर्ड्स।',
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
                  zh: '塔鲁丹特门店地址与导航',
                  pt: 'Morada & Direções em Taroudant',
                  de: 'Adresse & Anfahrt in Taroudant',
                  hi: 'तारूदांत पता और दिशा-निर्देश',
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
                    amz: 'ⴰⵙⵉⵏⴰⵙ – ⴰⵙⴰⵎⴰⵙ:',
                    en: 'Tue – Sun:',
                    es: 'Mar – Dom:',
                    zh: '周二 – 周日：',
                    pt: 'Ter – Dom:',
                    de: 'Di – So:',
                    hi: 'मंगल – रवि:',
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
                    amz: 'ⴰⵙⵉⵎⵡⴰⵙ:',
                    en: 'Friday:',
                    es: 'Viernes:',
                    zh: '周五：',
                    pt: 'Sexta:',
                    de: 'Freitag:',
                    hi: 'शुक्रवार:',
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
                    amz: 'ⴰⵢⵏⴰⵙ:',
                    en: 'Monday:',
                    es: 'Lunes:',
                    zh: '周一：',
                    pt: 'Segunda:',
                    de: 'Montag:',
                    hi: 'सोमवार:',
                  })}
                </span>
                <span className="font-bold text-rose-600 dark:text-rose-400">
                  {pickLang(lang, {
                    ar: 'عطلة أسبوعية',
                    fr: 'Fermé',
                    amz: 'ⵉⵇⵇⵏ',
                    en: 'Closed',
                    es: 'Cerrado',
                    zh: '休息',
                    pt: 'Fechado',
                    de: 'Geschlossen',
                    hi: 'बंद',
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
                zh: '在谷歌地图中打开',
                pt: 'Abrir no Google Maps',
                de: 'In Google Maps öffnen',
                hi: 'Google Maps पर खोलें',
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
                    zh: '直拨电话',
                    pt: 'Telefone direto',
                    de: 'Telefon',
                    hi: 'सीधा फ़ोन',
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
                  {pickLang(lang, { ar: 'إنستغرام', fr: 'Instagram', amz: 'Instagram', en: 'Instagram', es: 'Instagram', zh: 'Instagram', pt: 'Instagram', de: 'Instagram', hi: 'Instagram' })}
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
                  {pickLang(lang, { ar: 'فيسبوك', fr: 'Facebook', amz: 'Facebook', en: 'Facebook', es: 'Facebook', zh: 'Facebook', pt: 'Facebook', de: 'Facebook', hi: 'Facebook' })}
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
                  {pickLang(lang, { ar: 'البريد الإلكتروني', fr: 'Email', amz: 'ⵉⵎⴰⵢⵍ', en: 'Email', es: 'Correo', zh: '电子邮箱', pt: 'E-mail', de: 'E-Mail', hi: 'ईमेल' })}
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
                  zh: '备用电话：',
                  pt: 'Outros telefones:',
                  de: 'Weitere Nummern:',
                  hi: 'अतिरिक्त नंबर:',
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
                    zh: '门店地址 — 塔鲁丹特',
                    pt: 'Morada — Taroudant',
                    de: 'Adresse — Taroudant',
                    hi: 'पता — तारूदांत',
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
                  zh: '在谷歌地图中打开',
                  pt: 'Abrir no Google Maps',
                  de: 'In Google Maps öffnen',
                  hi: 'Google Maps पर खोलें',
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
                zh: '官方营业时间',
                pt: 'Horário de funcionamento',
                de: 'Öffnungszeiten',
                hi: 'खुलने का समय',
              })}
            </span>
          </div>

          <div className="divide-y divide-stone-200/80 dark:divide-zinc-800">
            {SALON_INFO.hours.map((item) => {
              const dayName = pickSalonHourDay(lang, item);
              const noteText = pickSalonHourNote(lang, item);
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
                            zh: '休息',
                            pt: 'Fechado',
                            de: 'Geschlossen',
                            hi: 'बंद',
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
          zh: '我们收集的信息',
          pt: 'Dados recolhidos',
          de: 'Erhobene Daten',
          hi: 'हम कौन-सी जानकारी एकत्र करते हैं',
        }),
        body: pickLang(lang, {
          ar: 'نجمع فقط المعلومات الضرورية لتنظيم مواعيدك بالصالون، وهي: الاسم الكامل، رقم الهاتف المغربي، سجل الحجوزات والخدمات المختارة، ورصيد النقاط أو الديون (الكريدي) المسجلة في حسابك عند الحاجة.',
          fr: 'Nous recueillons uniquement les informations nécessaires à la gestion de vos rendez-vous : nom complet, numéro de téléphone, historique des réservations et suivi transparent des points de fidélité ou éventuels crédits en salon.',
          amz: 'ⵏⵙⵙⵓⵎⵓⵏ ⵖⴰⵙ ⵉⵙⴼⴽⴰ ⵉⵅⵚⵚⴰⵏ ⵉ ⵓⵙⵉⵀⴰⵔ: ⵉⵙⵎ, ⵓⵟⵟⵓⵏ ⵏ ⵓⵜⵉⵍⵉⴼⵓⵏ, ⴰⵎⵣⵔⵓⵢ ⵏ ⵉⵙⵉⵀⴰⵔⵏ ⴷ ⵓⵙⵎⵉⴹⵏ.',
          en: 'We collect only the details strictly required to organize your salon visits: your name, phone number, appointment history, selected services, and transparent loyalty or in-salon credit balance records.',
          es: 'Solo recopilamos los datos necesarios para gestionar tus citas: nombre, número de teléfono, historial de reservas, puntos de fidelidad o saldo pendiente en el salón.',
          zh: '我们仅收集安排您到店理发所必需的信息：姓名、手机号码、预约与服务记录，以及透明的积分或店内挂账余额记录。',
          pt: 'Recolhemos apenas os dados necessários para organizar as suas visitas: nome completo, telemóvel, histórico de reservas, pontos de fidelidade ou eventuais saldos em aberto.',
          de: 'Wir erheben nur die für Ihre Termine nötigen Angaben: Name, Telefonnummer, Buchungsverlauf sowie transparente Treuepunkte oder Salon-Guthaben/Kredite.',
          hi: 'हम केवल आपकी सैलून विज़िट व्यवस्थित करने के लिए आवश्यक जानकारी एकत्र करते हैं: पूरा नाम, फ़ोन नंबर, बुकिंग इतिहास, और लॉयल्टी पॉइंट्स या क्रेडिट रिकॉर्ड।',
        }),
      },
      {
        title: pickLang(lang, {
          ar: 'الغرض الحصري من الاستخدام',
          fr: 'Usage strictement réservé au salon',
          amz: 'ⴰⵙⵎⵔⵙ ⵉ ⵜⵡⵓⵔⵉ ⵏ ⵓⵙⴰⵍⵓⵏ ⵖⴰⵙ',
          en: 'Used Solely for Salon Operations',
          es: 'Uso exclusivo para el servicio del salón',
          zh: '仅用于门店服务运营',
          pt: 'Uso exclusivo do salão',
          de: 'Ausschließlich für den Salonbetrieb',
          hi: 'केवल सैलून सेवाओं के लिए उपयोग',
        }),
        body: pickLang(lang, {
          ar: 'تُستخدم بياناتك حصرياً لتأكيد المواعيد، إرسال تذكيرات الحضور عبر التذكرة أو WhatsApp، تفعيل مزايا الولاء، وحفظ حقوق الزبون والصالون في المعاملات المالية.',
          fr: 'Vos données servent exclusivement à confirmer vos rendez-vous, envoyer des rappels de passage, valider votre fidélité et assurer la transparence des règlements et crédits.',
          amz: 'ⵉⵙⴼⴽⴰ ⵏⵏⴽ ⵜⵜⵓⵙⵎⵔⴰⵙⵏ ⵖⴰⵙ ⵉ ⵓⵙⵏⵜⵎ ⵏ ⵉⵙⵉⵀⴰⵔⵏ, ⵉⵙⴽⵜⵉⵜⵏ ⴷ ⵓⴹⴼⴰⵕ ⵏ ⵜⵖⵓⴷⴰ.',
          en: 'Your information is used strictly to confirm bookings, coordinate queue updates, verify loyalty visits, and maintain accurate billing/credit records inside Salon Boumlik.',
          es: 'Tus datos se utilizan únicamente para confirmar citas, enviar recordatorios, gestionar tu fidelidad y mantener un control transparente de pagos.',
          zh: '您的资料仅用于确认预约、发送排队提醒、验证积分礼遇及维护门店账目清晰。',
          pt: 'Os seus dados servem exclusivamente para confirmar reservas, enviar lembretes, gerir a fidelidade e manter registos financeiros transparentes.',
          de: 'Ihre Daten dienen ausschließlich zur Terminbestätigung, Warteschlangen-Info, Treueverwaltung und korrekten Abrechnung im Salon Boumlik.',
          hi: 'आपकी जानकारी का उपयोग केवल बुकिंग की पुष्टि करने, कतार अपडेट देने, लॉयल्टी विज़िट सत्यापित करने और सैलून के लेन-देन रिकॉर्ड रखने के लिए किया जाता है।',
        }),
      },
      {
        title: pickLang(lang, {
          ar: 'عدم البيع أو المشاركة مع أطراف ثالثة',
          fr: 'Aucune revente ni partage commercial',
          amz: 'ⵓⵔ ⵜⵜⵓⵣⵏⵣⴰⵏ ⵉⵙⴼⴽⴰ ⵉ ⵡⵉⵢⵢⴰⴹ',
          en: 'Never Sold to Third Parties',
          es: 'Nunca vendemos tus datos',
          zh: '绝不向第三方出售或共享',
          pt: 'Nunca vendido a terceiros',
          de: 'Keine Weitergabe an Dritte',
          hi: 'तीसरे पक्ष को कभी नहीं बेचा जाता',
        }),
        body: pickLang(lang, {
          ar: 'نلتزم التزاماً تاماً بعدم بيع أو كراء أو مشاركة بيانات الزبناء مع أي شركات إعلانية أو جهات خارجية تحت أي ظرف، ويقتصر الاطلاع عليها على إدارة وحلاقي صالون بومليك لخدمتك.',
          fr: 'Salon Boumlik ne vend, ne loue et ne partage jamais vos informations personnelles avec des tiers à des fins commerciales ou publicitaires.',
          amz: 'ⵓⵔ ⵏⵣⵣⵏⵣⴰ, ⵓⵔ ⵏⵜⵜⵓⴽⴽⴰ ⵉⵙⴼⴽⴰ ⵏ ⵉⵎⵙⴰⵖⵏ ⵉ ⵉⵎⴰⵣⵣⴰⵍⵏ ⵏ ⵓⴱⵕⵕⴰ.',
          en: 'Salon Boumlik never sells, rents, or shares your phone number or booking history with third-party marketers or external brokers.',
          es: 'Salon Boumlik nunca vende, alquila ni comparte tus datos personales con terceros.',
          zh: 'Salon Boumlik 承诺绝不向任何第三方营销机构出售、出租或共享您的手机号或预约记录。',
          pt: 'O Salon Boumlik nunca vende, aluga ou partilha os seus dados pessoais com terceiros para fins comerciais.',
          de: 'Salon Boumlik verkauft, vermietet oder teilt Ihre Telefonnummer und Buchungsdaten niemals mit Dritten.',
          hi: 'सैलून बूमलिक कभी भी आपका फ़ोन नंबर या बुकिंग इतिहास किसी तीसरे पक्ष को बेचता, किराए पर देता या साझा नहीं करता।',
        }),
      },
      {
        title: pickLang(lang, {
          ar: 'قياس الزيارات العام (GTM / GA4 / Vercel Analytics)',
          fr: 'Statistiques de fréquentation anonymisées',
          amz: 'ⴰⵙⵉⴹⵏ ⴰⵎⴰⵜⴰⵢ ⵏ ⵉⵏⴱⴳⵉⵡⵏ',
          en: 'Anonymized Visitor & Traffic Analytics',
          es: 'Analítica anónima de visitas',
          zh: '匿名访问统计分析',
          pt: 'Estatísticas anónimas de visitas',
          de: 'Anonymisierte Besuchsstatistik',
          hi: 'गुमनाम विज़िटर और ट्रैफ़िक एनालिटिक्स',
        }),
        body: pickLang(lang, {
          ar: 'نستعمل أدوات قياس تقنية عامة (Google Tag Manager GTM-MM52NBXL وGoogle Analytics وVercel Analytics) لفهم عدد الزيارات ومصادر الدخول العامة (مثل البحث، WhatsApp، Instagram أو QR) وتحسين أداء التطبيق. لا ترسل هذه الأدوات أرقام هواتفكم أو بيانات حجوزاتكم الخاصة، وتستثني تلقائياً واجهات الإدارة والأمان.',
          fr: 'Nous utilisons des outils de mesure d’audience anonymisés (Google Tag Manager GTM-MM52NBXL, Google Analytics et Vercel Analytics) pour suivre les visites générales et sources d’accès sans transmettre vos numéros ni données privées, et en excluant les pages d’administration.',
          amz: 'ⵏⵙⵙⵎⵔⴰⵙ ⵉⵎⴰⵙⵙⵏ ⵏ ⵡⴰⴽⵜⴰⵍ ⴰⵎⴰⵜⴰⵢ (GTM-MM52NBXL, Google Analytics, Vercel Analytics) ⵉ ⵓⵙⵏⵓⴱⴳ ⵏ ⵓⵎⴹⴰⵏ ⵏ ⵉⵏⴱⴳⵉⵡⵏ ⴱⵍⴰ ⴰⵙⵉⵡⴹ ⵏ ⵓⵜⵉⵍⵉⴼⵓⵏ ⵏⵖ ⵉⵙⴼⴽⴰ ⵓⵙⵍⵉⴳⵏ.',
          en: 'We use anonymized traffic analytics (Google Tag Manager GTM-MM52NBXL, Google Analytics GA4, and Vercel Analytics) to understand overall visits and referral channels without transmitting phone numbers or private booking data, while excluding admin screens.',
          es: 'Usamos herramientas anónimas de tráfico (GTM-MM52NBXL, Google Analytics y Vercel Analytics) para medir visitas generales sin enviar teléfonos ni datos privados.',
          zh: '我们使用匿名流量统计工具（GTM-MM52NBXL、GA4 与 Vercel Analytics）评估整体访问与来源渠道，不上传手机号或私人预约详情，且自动排除管理后台页面。',
          pt: 'Utilizamos métricas anónimas (GTM-MM52NBXL, GA4 e Vercel Analytics) para analisar visitas gerais sem enviar telefones nem dados privados.',
          de: 'Wir nutzen anonymisierte Traffic-Analysen (GTM-MM52NBXL, GA4, Vercel Analytics) ohne Übertragung von Telefonnummern oder privaten Buchungsdaten.',
          hi: 'हम समग्र विज़िट समझने के लिए गुमनाम एनालिटिक्स (GTM-MM52NBXL, GA4, Vercel Analytics) का उपयोग करते हैं; कोई फ़ोन नंबर या निजी डेटा नहीं भेजा जाता।',
        }),
      },
      {
        title: pickLang(lang, {
          ar: 'حماية البيانات وحق التعديل أو الحذف (مبادئ القانون 09-08)',
          fr: 'Sécurité & droits d’accès, rectification et suppression (Loi 09-08)',
          amz: 'ⴰⴼⵔⴰⴳ ⴷ ⵓⵣⵔⴼ ⵏ ⵓⵙⵏⴼⵍ ⵏⵖ ⴰⴽⴽⴰⵙ (ⴰⵙⵍⴳⵏ 09-08)',
          en: 'Security & Right to Access, Correct, or Delete (Law 09-08)',
          es: 'Seguridad y derecho de rectificación o supresión (Ley 09-08)',
          zh: '数据安全与修改/删除权（第 09-08 号法律原则）',
          pt: 'Segurança e direito de acesso/eliminação (Lei 09-08)',
          de: 'Sicherheit & Auskunfts-/Löschrecht (Gesetz 09-08)',
          hi: 'डेटा सुरक्षा और सुधार/हटाने का अधिकार (क़ानून 09-08)',
        }),
        body: pickLang(lang, {
          ar: 'تُحفظ المعطيات ضمن قواعد وصول مقيدة لحماية حسابات الزبناء، كما ننسجم مع مبادئ حماية المعطيات الشخصية (القانون المغربي 09-08). يمكنك في أي وقت طلب الاطلاع على بياناتك أو تعديلها أو حذفها بالتواصل المباشر مع إدارة صالون بومليك عبر الهاتف أو WhatsApp أو داخل الصالون.',
          fr: 'Les données sont protégées par des règles d’accès strictes dans le respect des principes de la loi marocaine 09-08. Vous pouvez demander à consulter, rectifier ou supprimer vos informations personnelles à tout moment en contactant directement Salon Boumlik.',
          amz: 'ⵉⵙⴼⴽⴰ ⵜⵜⵓⵃⴹⴰⵏ ⵙ ⵉⵍⵓⴳⴰⵏ ⵉⵅⴰⵜⴰⵔⵏ ⵙ ⵓⵣⵔⴰⴽ ⵏ ⵓⵙⵍⴳⵏ 09-08. ⵜⵣⵎⵔⴷ ⴰⴷ ⵜⵜⵔⴷ ⴰⵙⵏⴼⵍ ⵏⵖ ⴰⴽⴽⴰⵙ ⵏ ⵉⵙⴼⴽⴰ ⵏⵏⴽ ⴽⵓ ⵜⵉⵣⵉ.',
          en: 'Records are safeguarded under strict access rules aligned with Moroccan Law 09-08 principles. Contact Salon Boumlik directly by phone, WhatsApp, or in person anytime to review, update, or request deletion of your personal data.',
          es: 'Los registros están protegidos mediante controles de acceso estrictos conforme a los principios de la Ley 09-08. Puedes solicitar revisar, corregir o eliminar tus datos en cualquier momento contactando con el salón.',
          zh: '所有记录均受严格访问权限保护，遵循摩洛哥第 09-08 号个人数据保护法原则。您可随时通过电话、WhatsApp 或到店联系我们查看、修改或删除个人数据。',
          pt: 'Os registos são protegidos por regras rigorosas em linha com a Lei 09-08. Pode contactar o Salon Boumlik por telefone, WhatsApp ou presencialmente para consultar ou eliminar os seus dados.',
          de: 'Daten werden gemäß Gesetz 09-08 streng geschützt. Sie können jederzeit telefonisch, per WhatsApp oder vor Ort Einsicht, Korrektur oder Löschung verlangen.',
          hi: 'डेटा को मोरक्को के क़ानून 09-08 के अनुरूप सख्त सुरक्षा नियमों के तहत रखा जाता है। आप किसी भी समय फ़ोन, WhatsApp या सैलून में संपर्क करके अपने डेटा को देखने, सुधारने या हटाने का अनुरोध कर सकते हैं।',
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
              zh: '保护塔鲁丹特顾客的隐私是我们的首要任务。以下是我们在预约与浏览时处理您信息的方式。',
              pt: 'Proteger a privacidade dos nossos clientes em Taroudant é uma prioridade essencial.',
              de: 'Der Schutz Ihrer Privatsphäre in Taroudant hat oberste Priorität. So gehen wir mit Ihren Daten um.',
              hi: 'तारूदांत में हमारे ग्राहकों की गोपनीयता की रक्षा हमारी सर्वोच्च प्राथमिकता है।',
            })}
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-start">
          {points.map((item, idx) => {
            const isOpen = openPrivacyIdx === idx;
            return (
              <div
                key={item.title}
                className="rounded-2xl bg-white dark:bg-[#13151B] border border-stone-200 dark:border-zinc-800 shadow-2xs overflow-hidden"
              >
                <button
                  type="button"
                  aria-expanded={isOpen}
                  onClick={() => setOpenPrivacyIdx(isOpen ? null : idx)}
                  className="w-full p-4 sm:p-5 flex items-center justify-between gap-3 text-start cursor-pointer hover:bg-stone-50/70 dark:hover:bg-zinc-900/50 transition-colors"
                >
                  <span className="text-xs sm:text-sm font-black text-slate-900 dark:text-white flex items-center gap-2 min-w-0">
                    <CheckCircle2 className="w-4 h-4 text-amber-700 dark:text-amber-400 flex-shrink-0" />
                    <span>{item.title}</span>
                  </span>
                  <ChevronDown
                    className={`w-4 h-4 text-stone-400 dark:text-zinc-500 flex-shrink-0 transition-transform duration-200 ${
                      isOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>
                {isOpen && (
                  <p className="px-4 sm:px-5 pb-4 sm:pb-5 pt-2 border-t border-stone-100 dark:border-zinc-800/80 text-xs text-stone-600 dark:text-zinc-400 leading-relaxed">
                    {item.body}
                  </p>
                )}
              </div>
            );
          })}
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
          zh: '公平预约规则（最多 2 个有效预约）',
          pt: 'Limite justo (máx. 2 reservas ativas)',
          de: 'Faire Buchungsgrenze (max. 2 aktive Termine)',
          hi: 'निष्पक्ष बुकिंग सीमा (अधिकतम 2 सक्रिय बुकिंग)',
        }),
        body: pickLang(lang, {
          ar: 'حرصاً على إتاحة الأوقات لجميع الزبناء ومنع الحجوزات العشوائية أو الوهمية، يُسمح لكل جهاز أو زبون بحد أقصى لا يتجاوز حجزين قادمين نشطين في نفس الوقت. وللحالات الاستثنائية أو حجز العائلة يمكن التواصل مباشرة مع إدارة الصالون.',
          fr: 'Pour garantir l’accès aux créneaux à tous nos clients et éviter les réservations abusives, chaque appareil ou client est limité à 2 rendez-vous actifs simultanés maximum.',
          amz: 'ⵉ ⵓⴼⵔⴰⴳ ⵏ ⵡⴰⴽⵓⴷ ⵉ ⵎⴰⵕⵕⴰ ⵉⵎⵙⴰⵖⵏ, ⴽⵓ ⴰⵎⵙⴰⵖ ⵉⵣⵎⵔ ⴰⴷ ⵢⴰⵎⵥ 2 ⵉⵙⵉⵀⴰⵔⵏ ⴳ ⵓⵣⵎⵣ ⵢⵉⵡⵏ.',
          en: 'To keep chairs available for genuine clients and prevent prank/spam reservations, each device or client may hold up to 2 active upcoming bookings at a time.',
          es: 'Para evitar reservas duplicadas o falsas, cada dispositivo o cliente puede tener un máximo de 2 citas activas simultáneas.',
          zh: '为保障所有顾客的预约名额并防止恶意占座，每台设备或每位顾客最多同时持有 2 个有效预约。家庭多人预约可直接联系门店。',
          pt: 'Para garantir vagas a todos os clientes e evitar abusos, cada dispositivo ou cliente pode ter no máximo 2 marcações ativas em simultâneo.',
          de: 'Um Termine für alle Gäste freizuhalten, darf jedes Gerät bzw. jeder Gast maximal 2 aktive Buchungen gleichzeitig halten.',
          hi: 'सभी ग्राहकों के लिए स्लॉट उपलब्ध रखने हेतु प्रति डिवाइस या ग्राहक एक साथ अधिकतम 2 सक्रिय बुकिंग की अनुमति है।',
        }),
      },
      {
        title: pickLang(lang, {
          ar: 'الالتزام بالوقت والتأخر عن الحصة',
          fr: 'Ponctualité & gestion des retards',
          amz: 'ⴰⵣⵎⵣ ⴷ ⵓⵎⴰⵟⵟⵍ',
          en: 'Punctuality & Late Arrival Handling',
          es: 'Puntualidad y retrasos',
          zh: '准时到店与迟到处理',
          pt: 'Pontualidade e atrasos',
          de: 'Pünktlichkeit & Verspätung',
          hi: 'समय की पाबंदी और देरी नियम',
        }),
        body: pickLang(lang, {
          ar: 'يرجى الحضور قبل الموعد بـ 5 إلى 10 دقائق. في حال التأخر، يرجى إخبار الحلاق مبكراً ليتم تأجيل موعدك إلى أقرب وقت متاح أو تحويلك للطابور دون تعطيل دور الزبناء الآخرين.',
          fr: 'Merci de vous présenter 5 à 10 minutes avant l’heure prévue. En cas de retard, prévenez le salon au plus tôt pour décaler au prochain créneau libre ou rejoindre la file d’attente.',
          amz: 'ⵜⵜⵓⵜⵔⴰ ⵜⵉⵍⵉⵏⵜ 5 ⴰⵔ 10 ⵜⵓⵙⴷⵉⴷⵉⵏ ⴷⴰⵜ ⵏ ⵓⵙⵉⵀⴰⵔ. ⵉⵖ ⵜⵎⴰⵟⵟⵍⴷ, ⵙⵏⴼⵍ ⴰⴽⵓⴷ.',
          en: 'Please arrive 5–10 minutes before your slot. If delayed, notify the salon early so your appointment can move to the nearest open slot or waitlist without holding up other guests.',
          es: 'Por favor llega 5–10 minutos antes. Si llegas tarde, avisa para reubicar tu turno al hueco disponible más cercano.',
          zh: '请提前 5 至 10 分钟到店。如会迟到请提前通知理发师，以便调整至最近的空档或候补队列，避免影响其他顾客。',
          pt: 'Chegue 5 a 10 minutos antes. Em caso de atraso, avise cedo para reagendar para a próxima vaga disponível.',
          de: 'Bitte erscheinen Sie 5–10 Minuten vor Terminbeginn. Bei Verspätung informieren Sie den Salon frühzeitig zur Umbuchung.',
          hi: 'कृपया अपने समय से 5–10 मिनट पहले पहुंचें। देरी होने पर पहले से सूचित करें ताकि स्लॉट समायोजित किया जा सके।',
        }),
      },
      {
        title: pickLang(lang, {
          ar: 'الإلغاء والتغيب المتكرر',
          fr: 'Annulation & absences répétées',
          amz: 'ⴰⵙⵔ ⴷ ⵜⴰⵏⵖⵓⴱⴰ',
          en: 'Cancellations & No-Show Etiquette',
          es: 'Cancelaciones y ausencias',
          zh: '取消预约与爽约规定',
          pt: 'Cancelamentos e faltas',
          de: 'Stornierung & Nichterscheinen',
          hi: 'रद्दीकरण और अनुपस्थिति नियम',
        }),
        body: pickLang(lang, {
          ar: 'إذا تعذر عليك الحضور، يُرجى إشعار الصالون مسبقاً لتحرير الحصة لغيرك. تسجيل تغيّبين متتاليين دون اعتذار قد يؤدي إلى تقييد الحجز الإلكتروني مؤقتاً.',
          fr: 'Si vous ne pouvez pas venir, prévenez à l’avance pour libérer le créneau. Deux absences non justifiées peuvent restreindre la réservation en ligne.',
          amz: 'ⵉⵖ ⵓⵔ ⵜⵣⵎⵉⵔⴷ ⴰⴷ ⵜⴰⵙⴷ, ⴰⵣⵏ ⴰⵍⵖⵓ ⵣⵉⴽ. ⵙⵉⵏ ⵉⵏⵖⵓⴱⴰⵏ ⵣⵎⵔⵏ ⴰⴷ ⵙⴱⴷⴷⵏ ⴰⵙⵔⵓⵙ.',
          en: 'If plans change, cancel ahead of time so another client can use the slot. Repeated unexcused no-shows may restrict future online bookings.',
          es: 'Si no puedes asistir, avisa con antelación para liberar la hora. Las ausencias repetidas pueden restringir la reserva online.',
          zh: '如无法到店请提前通知取消，以便他人预约。连续无故爽约两次可能会暂时限制线上预约权限。',
          pt: 'Se não puder comparecer, avise com antecedência para libertar a vaga. Faltas repetidas podem limitar futuras reservas.',
          de: 'Sagen Sie bei Verhinderung rechtzeitig ab, um den Termin freizugeben. Wiederholtes unentschuldigtes Fehlen kann Online-Buchungen einschränken.',
          hi: 'यदि आप नहीं आ सकते हैं तो समय रहते रद्द करें ताकि दूसरे ग्राहक बुकिंग कर सकें। बार-बार बिना बताए अनुपस्थित रहने पर ऑनलाइन बुकिंग सीमित हो सकती है।',
        }),
      },
      {
        title: pickLang(lang, {
          ar: 'الخدمات والأسعار والمعاملات',
          fr: 'Services, tarifs & règlements',
          amz: 'ⵜⵉⵏⴰⴼⵓⵜⵉⵏ ⴷ ⵡⴰⵜⵉⴳⵏ',
          en: 'Men-Only Services & Transparent Pricing',
          es: 'Servicios y transparencia de precios',
          zh: '男士专属服务与透明定价',
          pt: 'Serviços masculinos e preços transparentes',
          de: 'Herren-Services & transparente Preise',
          hi: 'केवल पुरुषों की सेवाएं और पारदर्शी मूल्य',
        }),
        body: pickLang(lang, {
          ar: 'جميع خدمات الصالون مخصصة للرجال فقط، وتُعرض الأسعار بوضوح قبل تأكيد الحجز (بما فيها الباقات أو الأسعار الخاصة بالأيام الموسمية). الدفع يتم داخل الصالون أو عبر التحويل البنكي الموثق CIH.',
          fr: 'Le salon est exclusivement masculin. Les tarifs (y compris packs et journées spéciales) sont affichés clairement avant confirmation. Règlement sur place ou via virement CIH.',
          amz: 'ⵜⵉⵏⴰⴼⵓⵜⵉⵏ ⵉⵥⵍⵉⵏ ⵉ ⵉⵔⴳⴰⵣⵏ ⵖⴰⵙ, ⵙ ⵡⴰⵜⵉⴳⵏ ⵉⴼⴰⵡⵏ.',
          en: 'Services are exclusively for men, with clear pricing (including packs and special-day rates) displayed before confirmation. Payment is accepted in-salon or via verified CIH transfer.',
          es: 'Servicios exclusivos para hombres con precios visibles antes de confirmar.',
          zh: '本店仅面向男士提供理发与护理服务，所有价格（含套餐与节日价）在确认前均清晰公示，支持到店支付或 CIH 银行转账。',
          pt: 'Serviços exclusivos para homens com preços visíveis antes da confirmação. Pagamento no salão ou por transferência CIH.',
          de: 'Alle Leistungen richten sich ausschließlich an Herren; Preise werden vor Bestätigung klar angezeigt. Zahlung vor Ort oder per CIH-Überweisung.',
          hi: 'सभी सेवाएं केवल पुरुषों के लिए हैं और पुष्टि से पहले स्पष्ट मूल्य दिखाए जाते हैं। भुगतान सैलून में या CIH बैंक ट्रांसफर से किया जा सकता है।',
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
              zh: '使用 Salon Boumlik 在线预约系统即表示您同意以上简明准则，共同维护准时有序的服务体验。',
              pt: 'A utilização da reserva online do Salon Boumlik implica aceitar estas regras simples para um serviço pontual.',
              de: 'Mit der Nutzung der Online-Buchung stimmen Sie diesen einfachen Regeln für einen reibungslosen Ablauf zu.',
              hi: 'सैलून बूमलिक की ऑनलाइन बुकिंग का उपयोग करने का अर्थ है सभी के लिए निष्पक्ष सेवा हेतु इन नियमों से सहमति।',
            })}
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-start">
          {rules.map((rule, idx) => {
            const isOpen = openTermsIdx === idx;
            return (
              <div
                key={rule.title}
                className="rounded-2xl bg-white dark:bg-[#13151B] border border-stone-200 dark:border-zinc-800 shadow-2xs overflow-hidden"
              >
                <button
                  type="button"
                  aria-expanded={isOpen}
                  onClick={() => setOpenTermsIdx(isOpen ? null : idx)}
                  className="w-full p-4 sm:p-5 flex items-center justify-between gap-3 text-start cursor-pointer hover:bg-stone-50/70 dark:hover:bg-zinc-900/50 transition-colors"
                >
                  <span className="text-xs sm:text-sm font-black text-slate-900 dark:text-white flex items-center gap-2 min-w-0">
                    <CheckCircle2 className="w-4 h-4 text-amber-700 dark:text-amber-400 flex-shrink-0" />
                    <span>{rule.title}</span>
                  </span>
                  <ChevronDown
                    className={`w-4 h-4 text-stone-400 dark:text-zinc-500 flex-shrink-0 transition-transform duration-200 ${
                      isOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>
                {isOpen && (
                  <p className="px-4 sm:px-5 pb-4 sm:pb-5 pt-2 border-t border-stone-100 dark:border-zinc-800/80 text-xs text-stone-600 dark:text-zinc-400 leading-relaxed">
                    {rule.body}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  return (
    <section className="py-6 sm:py-10 bg-[#FAF9F6] dark:bg-[#0B0C10]">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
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
                  {SALON_INFO.name[lang] || SALON_INFO.name.fr} • {SALON_INFO.city[lang] || SALON_INFO.city.fr}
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
