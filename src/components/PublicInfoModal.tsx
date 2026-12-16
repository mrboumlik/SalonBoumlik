import React, { useEffect } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import {
  X,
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
import { pickLang, pickSalonHourDay, pickSalonHourNote } from '../utils/i18n';
import { buildWhatsAppInquiryMessage } from '../utils/whatsappAutomation';
import { BrandMark } from './BrandMark';

export type PublicInfoSection = 'about' | 'contact' | 'privacy' | 'terms';

interface PublicInfoModalProps {
  activeSection: PublicInfoSection | null;
  onSelectSection: (section: PublicInfoSection) => void;
  onClose: () => void;
  onOpenBooking?: () => void;
}

export const PublicInfoModal: React.FC<PublicInfoModalProps> = ({
  activeSection,
  onSelectSection,
  onClose,
  onOpenBooking,
}) => {
  const { lang, isRtl } = useLanguage();
  const salonSettings = useSalonProfileSettings();

  useEffect(() => {
    if (!activeSection) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeSection, onClose]);

  const navItems: {
    id: PublicInfoSection;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }[] = [
    {
      id: 'about',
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

  const closeAria = pickLang(lang, {
    ar: 'إغلاق النافذة',
    fr: 'Fermer la fenêtre',
    amz: 'ⵇⵇⵏ ⵜⴰⵙⴼⵉⴼⵜ',
    en: 'Close modal',
    es: 'Cerrar ventana',
    zh: '关闭弹窗',
    pt: 'Fechar janela',
    de: 'Fenster schließen',
    hi: 'विंडो बंद करें',
  });

  const renderAbout = () => (
    <div className="space-y-5">
      <div className="rounded-2xl bg-amber-50/70 dark:bg-amber-950/20 border border-amber-200/80 dark:border-amber-500/20 p-4 sm:p-5 space-y-2.5">
        <div className="flex items-center gap-2.5">
          <BrandMark variant="mark" className="w-10 h-10 flex-shrink-0" />
          <div>
            <h3 className="text-base font-black text-slate-900 dark:text-white">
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
            </h3>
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
            pt: 'Situado no coração de Taroudant (Rua Bir Anzarane), o Salon Boumlik é um espaço masculino liderado por Hassan Ait Boumlik desde 2016.',
            de: 'Im Herzen von Taroudant (Bir-Anzarane-Straße / Rue Bir Anzarane) bietet der Salon Boumlik unter Leitung von Hassan Ait Boumlik seit 2016 präzise Herrenschnitte und Pflege.',
            hi: 'तारूदांत के केंद्र बिर अनज़ारान रोड (Rue Bir Anzarane) पर स्थित सैलून बूमलिक 2016 से संस्थापक हसन ऐत बूमलिक के नेतृत्व में पुरुषों की ग्रूमिंग सेवाएं प्रदान करता है।',
          })}
        </p>
      </div>

      {/* Team Highlights */}
      <div className="rounded-2xl bg-stone-50 dark:bg-zinc-900/60 border border-stone-200 dark:border-zinc-800 p-4 space-y-3">
        <div className="flex items-center gap-2 text-xs font-black text-slate-900 dark:text-white">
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

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
          {[
            {
              name: pickLang(lang, {
                ar: 'حسن ايت بومليك',
                fr: 'Hassan Ait Boumlik',
                amz: 'ⵃⴰⵙⴰⵏ ⴰⵢⵜ ⴱⵓⵎⵍⵉⴽ',
                en: 'Hassan Ait Boumlik',
                es: 'Hassan Ait Boumlik',
                zh: '哈桑·艾特·布姆利克',
                pt: 'Hassan Ait Boumlik',
                de: 'Hassan Ait Boumlik',
                hi: 'हसन ऐत बौमलिक',
              }),
              role: pickLang(lang, {
                ar: 'المؤسس وخبير الحلاقة (منذ 2016)',
                fr: 'Fondateur & Maître Barbier (depuis 2016)',
                amz: 'ⴰⵎⵙⵙⵔⵙⵍ ⴷ ⵓⵎⴽⵔⴰⴹ (2016)',
                en: 'Founder & Master Barber (since 2016)',
                es: 'Fundador y Maestro Barbero (2016)',
                zh: '创始人兼首席理发师（2016年创立）',
                pt: 'Fundador & Mestre Barbeiro (2016)',
                de: 'Gründer & Meisterbarbier (seit 2016)',
                hi: 'संस्थापक व मास्टर नाई (2016 से)',
              }),
              dot: '#D97706',
            },
            {
              name: pickLang(lang, {
                ar: 'أنور عريف',
                fr: 'Anouar Arif',
                amz: 'ⴰⵏⵡⴰⵔ ⵄⴰⵔⵉⴼ',
                en: 'Anouar Arif',
                es: 'Anouar Arif',
                zh: '阿努阿尔·阿里夫',
                pt: 'Anouar Arif',
                de: 'Anouar Arif',
                hi: 'अनवर आरिफ',
              }),
              role: pickLang(lang, {
                ar: 'حلاق محترف وتدريج عصري',
                fr: 'Barbier professionnel & dégradés',
                amz: 'ⴰⵎⴽⵔⴰⴹ ⴰⵣⵣⵓⵍⴰⵏ',
                en: 'Senior Barber & Modern Fades',
                es: 'Barbero senior y degradados',
                zh: '资深理发师·现代渐变造型',
                pt: 'Barbeiro sénior e degradês',
                de: 'Profi-Barbier & Fades',
                hi: 'वरिष्ठ नाई और आधुनिक फ़ेड्स',
              }),
              dot: '#2563EB',
            },
            {
              name: pickLang(lang, {
                ar: 'لحسن الهنز',
                fr: 'Lahcen Lhanz',
                amz: 'ⵍⵃⵙⵏ ⵍⵀⵏⵣ',
                en: 'Lahcen Lhanz',
                es: 'Lahcen Lhanz',
                zh: '拉赫森·拉汉兹',
                pt: 'Lahcen Lhanz',
                de: 'Lahcen Lhanz',
                hi: 'लहसेन लहांज़',
              }),
              role: pickLang(lang, {
                ar: 'حلاق متمرس وعناية باللحية',
                fr: 'Barbier expert & taille de barbe',
                amz: 'ⴰⵎⴽⵔⴰⴹ ⴷ ⵜⴰⵎⴰⵔⵜ',
                en: 'Experienced Barber & Beard Care',
                es: 'Barbero experto y cuidado de barba',
                zh: '经验丰富的理发与修须师',
                pt: 'Barbeiro experiente e barba',
                de: 'Erfahrener Barbier & Bartpflege',
                hi: 'अनुभवी नाई और बियर्ड केयर',
              }),
              dot: '#059669',
            },
            {
              name: pickLang(lang, {
                ar: 'منير',
                fr: 'Mounir',
                amz: 'ⵎⵓⵏⵉⵔ',
                en: 'Mounir',
                es: 'Mounir',
                zh: '穆尼尔',
                pt: 'Mounir',
                de: 'Mounir',
                hi: 'मुनीर',
              }),
              role: pickLang(lang, {
                ar: 'قصات رجالية وعناية متكاملة',
                fr: 'Coiffure homme & soins complets',
                amz: 'ⵜⴰⴽⵔⴹⴰ ⴷ ⵓⴼⵔⴰⴳ',
                en: 'Men’s Haircuts & Grooming',
                es: 'Cortes y cuidado masculino',
                zh: '男士理发与全面护理',
                pt: 'Cortes masculinos e cuidados',
                de: 'Herrenhaarschnitte & Pflege',
                hi: 'मेन्स हेयरकट और ग्रूमिंग',
              }),
              dot: '#7C3AED',
            },
          ].map((member) => (
            <div
              key={member.name}
              className="p-3 rounded-xl bg-white dark:bg-zinc-950/70 border border-stone-200/80 dark:border-zinc-800 flex items-center gap-2.5"
            >
              <span
                className="w-2.5 h-2.5 rounded-full flex-shrink-0"
                style={{ backgroundColor: member.dot }}
              />
              <div className="min-w-0">
                <div className="font-bold text-slate-900 dark:text-white truncate">{member.name}</div>
                <div className="text-[11px] text-stone-500 dark:text-zinc-400 truncate">{member.role}</div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Online Booking Value */}
      <div className="rounded-2xl bg-white dark:bg-zinc-900/50 border border-stone-200 dark:border-zinc-800 p-4 space-y-2.5">
        <div className="flex items-center gap-2 text-xs font-black text-slate-900 dark:text-white">
          <Scissors className="w-4 h-4 text-amber-700 dark:text-amber-400" />
          <span>
            {pickLang(lang, {
              ar: 'نظام حجز إلكتروني ذكي بدون انتظار',
              fr: 'Réservation en ligne moderne sans attente',
              amz: 'ⴰⵙⵔⵓⵙ ⴰⵍⵉⴽⵜⵕⵓⵏⵉ ⵡⴰⵔ ⴰⴳⴰⵏⵉ',
              en: 'Modern Online Booking Without Waiting',
              es: 'Reserva online moderna sin esperas',
              zh: '现代智能免排队在线预约',
              pt: 'Reserva online moderna sem espera',
              de: 'Moderne Online-Buchung ohne Wartezeit',
              hi: 'बिना प्रतीक्षा के आधुनिक ऑनलाइन बुकिंग',
            })}
          </span>
        </div>
        <p className="text-xs text-stone-600 dark:text-zinc-400 leading-relaxed">
          {pickLang(lang, {
            ar: 'يتيح لك موقعنا حجز موعدك مسبقاً واختيار الحلاق المفضل والخدمات الدقيقة مع عرض الأوقات المتاحة لحظياً، واستلام تذكرة QR رقمية، وتتبع دورك ونقاط الولاء بكل سهولة.',
            fr: 'Réservez votre créneau en ligne avec le barbier de votre choix, visualisez les disponibilités en temps réel, recevez un ticket QR instantané et suivez votre fidélité.',
            amz: 'ⵙⵔⵙ ⴰⵙⵉⵀⴰⵔ ⵏⵏⴽ ⵙ ⵜⴼⵙⵙⵉ, ⵙⵜⵉ ⴰⵎⴽⵔⴰⴹ ⵏⵏⴽ ⴷ ⵜⵉⵏⴰⴼⵓⵜⵉⵏ, ⵜⴰⵎⵥⴷ ⵜⴰⵡⵔⵉⵇⵜ QR.',
            en: 'Book online in seconds with real-time barber availability, instant QR tickets, queue visibility, and verified visit loyalty rewards.',
            es: 'Reserva tu cita con tu barbero favorito en tiempo real, obtén tu ticket QR y acumula puntos de fidelidad.',
            zh: '随时在线选择您心仪的理发师与护理项目，实时查看空档时间、秒获二维码预约凭据并追踪排队进度与积分。',
            pt: 'Marque online em segundos com disponibilidade em tempo real, bilhete QR instantâneo e acompanhamento da fidelidade.',
            de: 'Buchen Sie in Sekunden online mit Echtzeit-Verfügbarkeit, sofortigem QR-Ticket und Treuepunkten.',
            hi: 'रीयल-टाइम उपलब्धता के साथ सेकंडों में ऑनलाइन बुक करें, तुरंत QR टिकट पाएं और लॉयल्टी रिवॉर्ड्स ट्रैक करें।',
          })}
        </p>
        {onOpenBooking && (
          <div className="pt-1">
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenBooking();
              }}
              className="min-h-[40px] px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-xs font-black inline-flex items-center gap-2 transition-colors cursor-pointer shadow-xs"
            >
              <Scissors className="w-3.5 h-3.5" />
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
                  hi: 'अभी बुक करें',
                })}
              </span>
            </button>
          </div>
        )}
      </div>
    </div>
  );

  const renderContact = () => (
    <div className="space-y-4">
      {/* Direct Contact Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <a
          href={normalizeSalonTelHref(salonSettings.salonPhone)}
          className="p-4 rounded-2xl bg-stone-50 hover:bg-stone-100/80 dark:bg-zinc-900/60 dark:hover:bg-zinc-900 border border-stone-200 dark:border-zinc-800 flex items-center gap-3 transition-colors"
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
          className="p-4 rounded-2xl bg-stone-50 hover:bg-emerald-50/50 dark:bg-zinc-900/60 dark:hover:bg-emerald-950/20 border border-stone-200 dark:border-zinc-800 flex items-center gap-3 transition-colors"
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
          className="p-4 rounded-2xl bg-stone-50 hover:bg-rose-50/50 dark:bg-zinc-900/60 dark:hover:bg-zinc-900 border border-stone-200 dark:border-zinc-800 flex items-center gap-3 transition-colors"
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
          className="p-4 rounded-2xl bg-stone-50 hover:bg-blue-50/50 dark:bg-zinc-900/60 dark:hover:bg-zinc-900 border border-stone-200 dark:border-zinc-800 flex items-center gap-3 transition-colors"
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
          className="sm:col-span-2 p-4 rounded-2xl bg-stone-50 hover:bg-stone-100/80 dark:bg-zinc-900/60 dark:hover:bg-zinc-900 border border-stone-200 dark:border-zinc-800 flex items-center gap-3 transition-colors"
        >
          <div className="w-10 h-10 rounded-xl bg-stone-200/70 dark:bg-zinc-800 border border-stone-300/70 dark:border-zinc-700 text-slate-700 dark:text-zinc-300 flex items-center justify-center flex-shrink-0">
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
        <div className="p-3.5 rounded-2xl bg-stone-50 dark:bg-zinc-900/60 border border-stone-200 dark:border-zinc-800 flex flex-wrap items-center gap-2">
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
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-white dark:bg-zinc-950 border border-stone-200 dark:border-zinc-700 text-xs font-mono font-bold text-slate-900 dark:text-white hover:border-amber-500/60"
            >
              <Phone className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
              <span>{formatSalonDisplayPhone(extraPhone)}</span>
            </a>
          ))}
        </div>
      )}

      {/* Address & Google Maps */}
      <div className="p-4 rounded-2xl bg-white dark:bg-zinc-900/50 border border-stone-200 dark:border-zinc-800 space-y-3">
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

      {/* Opening Hours */}
      <div className="p-4 rounded-2xl bg-stone-50 dark:bg-zinc-900/60 border border-stone-200 dark:border-zinc-800 space-y-2.5">
        <div className="flex items-center gap-2 text-xs font-black text-slate-900 dark:text-white">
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
                className="py-2 flex items-center justify-between gap-2 text-xs"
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
      <div className="space-y-3">
        <div className="p-4 rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-500/20 flex items-start gap-3">
          <ShieldCheck className="w-5 h-5 text-emerald-700 dark:text-emerald-400 flex-shrink-0 mt-0.5" />
          <p className="text-xs text-slate-700 dark:text-zinc-300 leading-relaxed">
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

        {points.map((item) => (
          <div
            key={item.title}
            className="p-4 rounded-2xl bg-white dark:bg-zinc-900/50 border border-stone-200 dark:border-zinc-800 space-y-1.5"
          >
            <h4 className="text-xs font-black text-slate-900 dark:text-white flex items-center gap-2">
              <CheckCircle2 className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400 flex-shrink-0" />
              <span>{item.title}</span>
            </h4>
            <p className="text-xs text-stone-600 dark:text-zinc-400 leading-relaxed">
              {item.body}
            </p>
          </div>
        ))}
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
      <div className="space-y-3">
        <div className="p-4 rounded-2xl bg-amber-50/70 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-500/20 flex items-start gap-3">
          <FileText className="w-5 h-5 text-amber-700 dark:text-amber-400 flex-shrink-0 mt-0.5" />
          <p className="text-xs text-slate-700 dark:text-zinc-300 leading-relaxed">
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

        {rules.map((rule) => (
          <div
            key={rule.title}
            className="p-4 rounded-2xl bg-white dark:bg-zinc-900/50 border border-stone-200 dark:border-zinc-800 space-y-1.5"
          >
            <h4 className="text-xs font-black text-slate-900 dark:text-white flex items-center gap-2">
              <CheckCircle2 className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400 flex-shrink-0" />
              <span>{rule.title}</span>
            </h4>
            <p className="text-xs text-stone-600 dark:text-zinc-400 leading-relaxed">
              {rule.body}
            </p>
          </div>
        ))}
      </div>
    );
  };

  return (
    <MotionConfig reducedMotion="user">
      <AnimatePresence>
        {activeSection && (
          <motion.div
            key="public-info-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18, ease: 'easeOut' }}
            className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center p-0 sm:p-4 sb-modal-backdrop"
            role="dialog"
            aria-modal="true"
            dir={isRtl ? 'rtl' : 'ltr'}
            onClick={onClose}
          >
            <motion.div
              key="public-info-dialog"
              initial={{ opacity: 0, y: 20, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 12, scale: 0.98 }}
              transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
              className="w-full max-w-2xl max-h-[90vh] sm:max-h-[85vh] flex flex-col rounded-t-3xl sm:rounded-3xl bg-white dark:bg-[#0D0F14] border border-stone-200 dark:border-zinc-800 shadow-2xl overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Header */}
              <div className="px-4 sm:px-5 pt-3.5 pb-3 border-b border-stone-200/80 dark:border-zinc-800 bg-stone-50/90 dark:bg-[#111318] space-y-3 flex-shrink-0">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="w-8 h-8 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-700 dark:text-amber-400 flex items-center justify-center flex-shrink-0">
                      {activeSection === 'about' && <Info className="w-4 h-4" />}
                      {activeSection === 'contact' && <Phone className="w-4 h-4" />}
                      {activeSection === 'privacy' && <ShieldCheck className="w-4 h-4" />}
                      {activeSection === 'terms' && <FileText className="w-4 h-4" />}
                    </span>
                    <div className="min-w-0">
                      <h2 className="text-sm sm:text-base font-black text-slate-900 dark:text-white truncate">
                        {navItems.find((i) => i.id === activeSection)?.label}
                      </h2>
                      <p className="text-[11px] text-stone-500 dark:text-zinc-400 truncate">
                        {SALON_INFO.name[lang] || SALON_INFO.name.fr} • {SALON_INFO.city[lang] || SALON_INFO.city.fr}
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={onClose}
                    aria-label={closeAria}
                    className="min-h-[38px] min-w-[38px] p-2 rounded-xl text-stone-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white hover:bg-stone-200/70 dark:hover:bg-zinc-800 transition-colors cursor-pointer flex items-center justify-center"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                {/* Clean 4-Tab Switcher */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                  {navItems.map((item) => {
                    const TabIcon = item.icon;
                    const active = activeSection === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => onSelectSection(item.id)}
                        className={`min-h-[36px] px-2.5 py-1.5 rounded-xl text-[11px] font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer border ${
                          active
                            ? 'bg-amber-600 dark:bg-amber-500 text-white dark:text-black border-amber-600 dark:border-amber-400 shadow-xs'
                            : 'bg-white dark:bg-zinc-900 text-stone-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white border-stone-200 dark:border-zinc-800'
                        }`}
                      >
                        <TabIcon className="w-3.5 h-3.5 flex-shrink-0" />
                        <span className="truncate">{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Scrollable Body */}
              <div className="flex-1 overflow-y-auto overscroll-contain p-4 sm:p-5 bg-[#FAF9F6] dark:bg-[#0D0F14]">
                {activeSection === 'about' && renderAbout()}
                {activeSection === 'contact' && renderContact()}
                {activeSection === 'privacy' && renderPrivacy()}
                {activeSection === 'terms' && renderTerms()}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </MotionConfig>
  );
};
