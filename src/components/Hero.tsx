import React, { useMemo, useRef, useState } from 'react';
import { LiveBrandedQr } from './LiveBrandedQr';
import {
  MapPin,
  Star,
  Scissors,
  Ticket,
  MessageCircle,
  Instagram,
  Facebook,
  Phone,
  Wifi,
  ShieldCheck,
  Navigation,
  X,
  Copy,
  CheckCircle2,
  Maximize2,
  Minimize2,
  Shield,
} from 'lucide-react';
import { SALON_INFO } from '../data/barbershopData';
import { useLanguage } from '../context/LanguageContext';
import {
  useSalonProfileSettings,
  formatSalonDisplayPhone,
  normalizeSalonTelHref,
  normalizeSalonWhatsappDigits,
} from '../utils/salonSettingsStore';
import {
  getEnabledSocialLinks,
  getSectionConfigItem,
  isHomeSectionVisible,
  isSafeSectionLinkUrl,
  resolveSectionLocalizedText,
  useSiteBrandConfig,
} from '../utils/siteBrandStore';
import {
  isSafeSocialHref,
  resolveSocialIcon,
} from '../utils/socialIcons';
import { safeCopyToClipboard } from '../utils/safeBrowser';
import { pickLang } from '../utils/i18n';
import { buildWhatsAppInquiryMessage } from '../utils/whatsappAutomation';
import {
  SALON_WIFI_CONFIG,
  buildSalonWifiUri,
} from '../utils/wifiConnect';
import { ModalPortal } from './ModalPortal';
import { BrandMark } from './BrandMark';

interface HeroProps {
  onOpenBooking: () => void;
  onOpenTrackBooking?: () => void;
  onOpenAdmin?: () => void;
}

export const Hero: React.FC<HeroProps> = ({
  onOpenBooking,
  onOpenTrackBooking,
  onOpenAdmin,
}) => {
  const { lang, t, isRtl } = useLanguage();
  const salonSettings = useSalonProfileSettings();
  const siteBrand = useSiteBrandConfig();
  const [isWifiModalOpen, setIsWifiModalOpen] = useState(false);
  const [isWifiQrZoomed, setIsWifiQrZoomed] = useState(false);
  const [copiedWifi, setCopiedWifi] = useState(false);
  const [copiedSsid, setCopiedSsid] = useState(false);
  const [quickConnectHint, setQuickConnectHint] = useState(false);
  const [hoveredSocialHint, setHoveredSocialHint] = useState<string | null>(null);
  const logoTapTimestampsRef = useRef<number[]>([]);

  const effectivePhone = siteBrand.phoneDisplay || salonSettings.salonPhone;
  const effectiveWhatsapp = siteBrand.whatsappDigits || salonSettings.salonWhatsapp;
  const effectiveMapsUrl = siteBrand.mapsUrl || salonSettings.googleMapsUrl;
  const enabledSocialLinks = useMemo(() => getEnabledSocialLinks(siteBrand), [siteBrand]);
  const showSocialStrip = isHomeSectionVisible(siteBrand, 'social_strip');
  const showBookingCtas = isHomeSectionVisible(siteBrand, 'booking_ctas');
  const socialSectionCfg = getSectionConfigItem(siteBrand, 'social_strip');
  const bookingCtasCfg = getSectionConfigItem(siteBrand, 'booking_ctas');
  const bookingCtaBadge = resolveSectionLocalizedText(bookingCtasCfg, lang, 'badge', '');
  const bookingCtaSubtitle = resolveSectionLocalizedText(bookingCtasCfg, lang, 'subtitle', '');
  const bookingCtaCustomUrl =
    bookingCtasCfg.ctaUrl && isSafeSectionLinkUrl(bookingCtasCfg.ctaUrl)
      ? bookingCtasCfg.ctaUrl.trim()
      : '';
  const socialSectionSubtitle = resolveSectionLocalizedText(socialSectionCfg, lang, 'subtitle', '');

  const effectiveSlogan =
    lang === 'ar'
      ? siteBrand.sloganAr || SALON_INFO.slogan.ar
      : lang === 'fr'
      ? siteBrand.sloganFr || SALON_INFO.slogan.fr
      : SALON_INFO.slogan[lang] || siteBrand.sloganFr || SALON_INFO.slogan.fr;

  const effectiveHeroSubcopy =
    lang === 'ar'
      ? siteBrand.heroSubcopyAr
      : lang === 'fr'
      ? siteBrand.heroSubcopyFr
      : '';

  const effectiveWifiSsid = siteBrand.wifiSsid || SALON_WIFI_CONFIG.ssid;
  const effectiveWifiSecurity = siteBrand.wifiSecurity || 'WPA';
  const effectiveWifiPassword =
    effectiveWifiSecurity === 'nopass' ? '' : siteBrand.wifiPassword;
  const effectiveWifiSecurityLabel =
    effectiveWifiSecurity === 'nopass'
      ? 'Open'
      : effectiveWifiSecurity === 'WEP'
      ? 'WEP'
      : 'WPA/WPA2';

  const wifiUri = useMemo(
    () => buildSalonWifiUri(effectiveWifiSsid, effectiveWifiPassword, effectiveWifiSecurity),
    [effectiveWifiSsid, effectiveWifiPassword, effectiveWifiSecurity]
  );

  const handleBrandLogoClick = () => {
    if (!onOpenAdmin) return;
    const now = Date.now();
    const recent = logoTapTimestampsRef.current.filter((ts) => now - ts <= 700);
    recent.push(now);
    logoTapTimestampsRef.current = recent;
    if (recent.length >= 3) {
      logoTapTimestampsRef.current = [];
      onOpenAdmin();
    }
  };

  const isOpenNow = useMemo(() => {
    const now = new Date();
    const day = now.getDay();
    const hour = now.getHours();
    if (day === 5) return hour >= 15 && hour < 22;
    return (hour >= 11 && hour < 13) || (hour >= 16 && hour < 22);
  }, []);

  const handleCopyWifi = () => {
    void safeCopyToClipboard(effectiveWifiPassword);
    setCopiedWifi(true);
    setTimeout(() => setCopiedWifi(false), 2200);
  };

  const handleCopySsid = () => {
    void safeCopyToClipboard(effectiveWifiSsid);
    setCopiedSsid(true);
    setTimeout(() => setCopiedSsid(false), 2000);
  };

  const handleQuickConnectWifi = () => {
    if (effectiveWifiPassword) {
      void safeCopyToClipboard(effectiveWifiPassword);
      setCopiedWifi(true);
      setTimeout(() => setCopiedWifi(false), 2200);
    }
    setQuickConnectHint(true);
    setTimeout(() => setQuickConnectHint(false), 5000);
  };

  const heroWhatsappHref = useMemo(() => {
    const digits = normalizeSalonWhatsappDigits(effectiveWhatsapp);
    const text = buildWhatsAppInquiryMessage({
      lang,
      requestType: 'inquiry',
      includeMessagePrompt: true,
    });
    return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
  }, [lang, effectiveWhatsapp]);

  const labels = {
    bookNow: pickLang(lang, {
      ar: 'احجز موعد',
      fr: 'Réserver un rendez-vous',
      amz: 'ⵃⵊⵣ ⴰⵙⵉⵀⵍ',
      en: 'Book Appointment',
      es: 'Reservar cita',
      zh: '预约理发',
      pt: 'Agendar Horário',
      de: 'Termin buchen',
      hi: 'अपॉइंटमेंट बुक करें',
    }),
    trackBooking: pickLang(lang, {
      ar: 'تتبع الموعد',
      fr: 'Suivre mon rendez-vous',
      amz: 'ⴹⴼⵕ ⴰⵙⵉⵀⵍ',
      en: 'Track Appointment',
      es: 'Seguir mi cita',
      zh: '查询我的预约',
      pt: 'Acompanhar Horário',
      de: 'Termin verfolgen',
      hi: 'अपॉइंटमेंट ट्रैक करें',
    }),
    whatsapp: pickLang(lang, {
      ar: 'واتساب',
      fr: 'WhatsApp',
      amz: 'ⵡⴰⵜⵙⴰⴱ',
      en: 'WhatsApp',
      es: 'WhatsApp',
      zh: 'WhatsApp',
      pt: 'WhatsApp',
      de: 'WhatsApp',
      hi: 'WhatsApp',
    }),
    directions: pickLang(lang, {
      ar: 'الاتجاهات',
      fr: 'Itinéraire',
      amz: 'ⴰⵖⴰⵔⴰⵙ',
      en: 'Directions',
      es: 'Cómo llegar',
      zh: '路线导航',
      pt: 'Como chegar',
      de: 'Route',
      hi: 'दिशा-निर्देश',
    }),
    socialTitle: pickLang(lang, {
      ar: 'مواقع التواصل:',
      fr: 'Réseaux sociaux :',
      amz: 'ⵉⵥⴹⵡⴰⵏ :',
      en: 'Social Media:',
      es: 'Redes sociales:',
      zh: '社交媒体：',
      pt: 'Redes sociais:',
      de: 'Soziale Medien:',
      hi: 'सोशल मीडिया:',
    }),
    instagramLabel: pickLang(lang, {
      ar: 'إنستغرام',
      fr: 'Instagram',
      amz: 'Instagram',
      en: 'Instagram',
      es: 'Instagram',
      zh: 'Instagram',
      pt: 'Instagram',
      de: 'Instagram',
      hi: 'Instagram',
    }),
    facebookLabel: pickLang(lang, {
      ar: 'فيسبوك',
      fr: 'Facebook',
      amz: 'Facebook',
      en: 'Facebook',
      es: 'Facebook',
      zh: 'Facebook',
      pt: 'Facebook',
      de: 'Facebook',
      hi: 'Facebook',
    }),
    callLabel: pickLang(lang, {
      ar: 'اتصال',
      fr: 'Appeler',
      amz: 'ⵜⵉⵍⵉⴼⵓⵏ',
      en: 'Call',
      es: 'Llamar',
      zh: '致电',
      pt: 'Ligar',
      de: 'Anrufen',
      hi: 'कॉल करें',
    }),
    wifiBtnLabel: pickLang(lang, {
      ar: 'واي فاي مجاني',
      fr: 'Wi-Fi Gratuit',
      amz: 'Wi-Fi',
      en: 'Free Wi-Fi',
      es: 'Wi-Fi Gratis',
      zh: '免费 Wi-Fi',
      pt: 'Wi-Fi Grátis',
      de: 'Gratis WLAN',
      hi: 'मुफ़्त Wi-Fi',
    }),
    wifiTitle: pickLang(lang, {
      ar: 'واي فاي مجاني بالصالون',
      fr: 'Wi-Fi Gratuit du Salon',
      amz: 'ⵡⴰⵢ-ⴼⴰⵢ ⴼⴰⴱⵓⵕ',
      en: 'Free Salon Wi-Fi',
      es: 'Wi-Fi Gratis del Salón',
      zh: '门店免费 Wi-Fi',
      pt: 'Wi-Fi Grátis do Salão',
      de: 'Kostenloses Salon-WLAN',
      hi: 'सैलून मुफ़्त Wi-Fi',
    }),
    wifiSubtitle: pickLang(lang, {
      ar: 'امسح الباركود أو استخدم الاتصال السريع وكلمة المرور أدناه',
      fr: 'Scannez le QR ou connectez-vous directement avec les identifiants',
      amz: 'ⵙⴽⴰⵏ ⴱⴰⵔⴽⵓⴷ ⵏⵖ ⵙⵎⵔⵙ ⵜⴰⴳⵓⵔⵉ ⵏ ⵓⵣⵔⴰⵢ',
      en: 'Scan the QR code or use quick connect & credentials below',
      es: 'Escanea el QR o conéctate directamente con las credenciales',
      zh: '扫描二维码或使用下方快捷连接和密码登录',
      pt: 'Escaneie o QR ou conecte-se com os dados abaixo',
      de: 'QR-Code scannen oder direkt mit den Zugangsdaten verbinden',
      hi: 'QR कोड स्कैन करें या नीचे दिए विवरण से सीधे कनेक्ट करें',
    }),
    ssidLabel: pickLang(lang, {
      ar: 'اسم الشبكة (SSID):',
      fr: 'Réseau (SSID) :',
      amz: 'ⴰⵥⵟⵟⴰ (SSID):',
      en: 'Network (SSID):',
      es: 'Red (SSID):',
      zh: '网络名称 (SSID)：',
      pt: 'Rede (SSID):',
      de: 'Netzwerk (SSID):',
      hi: 'नेटवर्क (SSID):',
    }),
    securityLabel: pickLang(lang, {
      ar: 'الحماية:',
      fr: 'Sécurité :',
      amz: 'ⵜⴰⵏⴼⵔⵓⵜ:',
      en: 'Security:',
      es: 'Seguridad:',
      zh: '加密方式：',
      pt: 'Segurança:',
      de: 'Sicherheit:',
      hi: 'सुरक्षा:',
    }),
    passLabel: pickLang(lang, {
      ar: 'كلمة المرور:',
      fr: 'Mot de passe :',
      amz: 'ⴰⵙⴰⵔⵓⵜ:',
      en: 'Password:',
      es: 'Contraseña:',
      zh: '密码：',
      pt: 'Senha:',
      de: 'Passwort:',
      hi: 'पासवर्ड:',
    }),
    quickConnectWifi: pickLang(lang, {
      ar: 'اتصال مباشر بالواي فاي',
      fr: 'Connexion rapide Wi-Fi',
      amz: 'ⴰⵎⵢⴰⵡⴰⴹ ⵓⵙⵔⵉⴷ Wi-Fi',
      en: 'Quick-Connect Wi-Fi',
      es: 'Conexión rápida Wi-Fi',
      zh: '一键连接 Wi-Fi',
      pt: 'Conectar ao Wi-Fi',
      de: 'Schnell mit WLAN verbinden',
      hi: 'तुरंत Wi-Fi कनेक्ट करें',
    }),
    quickConnectNote: pickLang(lang, {
      ar: 'تم نسخ كلمة المرور (@SalonBoumlik). إذا لم يفتح الاتصال التلقائي على جهازك، اختر شبكة @SalonBoumlik من إعدادات الواي فاي والصق كلمة المرور.',
      fr: 'Mot de passe copié (@SalonBoumlik). Si votre appareil ne lance pas la connexion auto, sélectionnez @SalonBoumlik dans vos réglages Wi-Fi.',
      amz: 'ⵉⵜⵜⵓⵏⵖⴰⵍ ⵓⵙⴰⵔⵓⵜ (@SalonBoumlik). ⵙⵜⵢ @SalonBoumlik ⴳ Wi-Fi.',
      en: 'Password copied (@SalonBoumlik). If your device does not auto-prompt, select @SalonBoumlik in Wi-Fi settings and paste.',
      es: 'Contraseña copiada (@SalonBoumlik). Si no abre automáticamente, elige @SalonBoumlik en Wi-Fi.',
      zh: '密码已复制 (@SalonBoumlik)。若未自动连接，请在 Wi-Fi 设置中选择 @SalonBoumlik 并粘贴密码。',
      pt: 'Senha copiada (@SalonBoumlik). Se não conectar automaticamente, escolha @SalonBoumlik nas configurações de Wi-Fi.',
      de: 'Passwort kopiert (@SalonBoumlik). Falls nicht automatisch verbunden, wählen Sie @SalonBoumlik in den WLAN-Einstellungen.',
      hi: 'पासवर्ड कॉपी हो गया (@SalonBoumlik)। यदि ऑटो-कनेक्ट न हो, तो Wi-Fi सेटिंग्स में @SalonBoumlik चुनें।',
    }),
    zoomQr: pickLang(lang, {
      ar: 'تكبير الباركود',
      fr: 'Agrandir QR',
      amz: 'ⵙⵉⵎⵖⵓⵔ QR',
      en: 'Enlarge QR',
      es: 'Ampliar QR',
      zh: '放大二维码',
      pt: 'Ampliar QR',
      de: 'QR vergrößern',
      hi: 'QR बड़ा करें',
    }),
    shrinkQr: pickLang(lang, {
      ar: 'تصغير الباركود',
      fr: 'Réduire QR',
      amz: 'ⵙⵉⵎⵥⵉ QR',
      en: 'Normal Size',
      es: 'Tamaño normal',
      zh: '恢复大小',
      pt: 'Tamanho normal',
      de: 'Normale Größe',
      hi: 'सामान्य आकार',
    }),
    copyWifi: pickLang(lang, {
      ar: 'نسخ كلمة المرور',
      fr: 'Copier le mot de passe',
      amz: 'ⵏⵖⵍ ⵜⴰⴳⵓⵔⵉ ⵏ ⵓⵣⵔⴰⵢ',
      en: 'Copy Wi-Fi Password',
      es: 'Copiar contraseña',
      zh: '复制密码',
      pt: 'Copiar senha',
      de: 'Passwort kopieren',
      hi: 'पासवर्ड कॉपी करें',
    }),
    copiedWifi: pickLang(lang, {
      ar: 'تم النسخ!',
      fr: 'Mot de passe copié !',
      amz: 'ⵉⵜⵜⵓⵏⵖⴰⵍ!',
      en: 'Copied!',
      es: '¡Copiado!',
      zh: '已复制！',
      pt: 'Copiado!',
      de: 'Kopiert!',
      hi: 'कॉपी हो गया!',
    }),
    wifiAria: pickLang(lang, {
      ar: 'واي فاي الصالون',
      fr: 'Wi-Fi du salon',
      amz: 'ⵡⴰⵢ-ⴼⴰⵢ',
      en: 'Salon Wi-Fi',
      es: 'Wi-Fi del salón',
      zh: '门店 Wi-Fi',
      pt: 'Wi-Fi do salão',
      de: 'Salon-WLAN',
      hi: 'सैलून Wi-Fi',
    }),
    callAria: pickLang(lang, {
      ar: 'اتصال هاتفي',
      fr: 'Appeler le salon',
      amz: 'ⵜⵉⵍⵉⴼⵓⵏ',
      en: 'Call salon',
      es: 'Llamar al salón',
      zh: '致电门店',
      pt: 'Ligar para o salão',
      de: 'Salon anrufen',
      hi: 'सैलून को कॉल करें',
    }),
    closeLabel: pickLang(lang, {
      ar: 'إغلاق',
      fr: 'Fermer',
      amz: 'ⵇⵇⵏ',
      en: 'Close',
      es: 'Cerrar',
      zh: '关闭',
      pt: 'Fechar',
      de: 'Schließen',
      hi: 'बंद करें',
    }),
  };

  return (
    <section className="relative pt-5 pb-6 sm:pt-8 sm:pb-8 bg-[#FAF9F6] dark:bg-[#0B0C10]">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Balanced Wide Desktop Hero Card / Compact Mobile Stack */}
        <div className="rounded-3xl bg-white dark:bg-[#13151B] border border-stone-200 dark:border-zinc-800 p-5 sm:p-8 lg:p-10 shadow-xs">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-10 items-center">
            {/* Start Column: Salon Identity, Status & Quick Social/Utility Links */}
            <div className={`${showBookingCtas ? 'lg:col-span-7' : 'lg:col-span-12'} flex flex-col items-center lg:items-start text-center lg:text-start gap-4 sm:gap-5`}>
              <div className="flex flex-col items-center lg:items-start gap-2.5">
                <div onClick={handleBrandLogoClick} className="inline-flex select-none">
                  <BrandMark variant="hero" className="flex-shrink-0" />
                </div>
                <h1 className="sr-only">SALON BOUMLIK</h1>
                <p className="text-xs sm:text-sm lg:text-base font-semibold text-amber-800 dark:text-amber-300/95 leading-relaxed text-balance max-w-xl">
                  {effectiveSlogan}
                </p>
                {effectiveHeroSubcopy && effectiveHeroSubcopy !== effectiveSlogan && (
                  <p className="text-[11px] sm:text-xs text-stone-500 dark:text-zinc-400 leading-relaxed max-w-xl">
                    {effectiveHeroSubcopy}
                  </p>
                )}
              </div>

              <div className="w-full space-y-2.5 max-w-2xl flex flex-col items-center lg:items-start">
                <p className="text-xs sm:text-sm text-stone-600 dark:text-zinc-300 leading-relaxed flex items-start justify-center lg:justify-start gap-1.5 text-center lg:text-start">
                  <MapPin className="w-4 h-4 text-amber-700 dark:text-amber-400 flex-shrink-0 mt-[2px] sm:mt-[3px]" />
                  <span className="min-w-0">
                    {SALON_INFO.shortAddress[lang] || SALON_INFO.shortAddress.fr}
                  </span>
                </p>

                <div className="flex flex-wrap items-center justify-center lg:justify-start gap-x-2.5 gap-y-1.5 text-xs sm:text-sm text-stone-600 dark:text-zinc-400 leading-normal">
                  <span
                    className={`inline-flex items-center ${
                      isOpenNow
                        ? 'font-semibold text-emerald-700 dark:text-emerald-400'
                        : 'font-semibold text-amber-700 dark:text-amber-400'
                    }`}
                  >
                    {(isOpenNow ? t.openStatus : t.closedStatus)
                      .split(/(\d{1,2}:\d{2}|•)/)
                      .filter(Boolean)
                      .map((part, idx) =>
                        /^\d{1,2}:\d{2}$/.test(part) ? (
                          <bdi key={idx} dir="ltr" className="tabular-nums font-bold">
                            {part}
                          </bdi>
                        ) : part === '•' ? (
                          <span key={idx} aria-hidden="true" className="mx-1.5 opacity-60">
                            •
                          </span>
                        ) : (
                          <React.Fragment key={idx}>{part}</React.Fragment>
                        )
                      )}
                  </span>
                  <span aria-hidden="true" className="text-stone-300 dark:text-zinc-600">
                    ·
                  </span>
                  <span className="inline-flex items-center gap-1 font-semibold text-amber-700 dark:text-amber-300">
                    <Star className="w-3.5 h-3.5 fill-amber-500 text-amber-500 flex-shrink-0" />
                    <bdi dir="ltr" className="tabular-nums">
                      5.0 Google
                    </bdi>
                  </span>
                  <span aria-hidden="true" className="text-stone-300 dark:text-zinc-600">
                    ·
                  </span>
                  <span className="inline-flex items-center gap-1 min-w-0">
                    <ShieldCheck className="w-3.5 h-3.5 text-stone-400 dark:text-zinc-500 flex-shrink-0" />
                    <span>{t.mensOnly}</span>
                  </span>
                </div>
              </div>

              {/* Social Media & Utility Links: Unified Monochrome Icon Row on Mobile / Restrained Desktop Hover Links */}
              {showSocialStrip && (
              <div className="w-full pt-1 space-y-2">
                <div className="text-[11px] font-bold text-stone-500 dark:text-zinc-400">
                  {resolveSectionLocalizedText(socialSectionCfg, lang, 'title', labels.socialTitle)}
                </div>
                {socialSectionSubtitle && (
                  <p className="text-[11px] text-stone-500 dark:text-zinc-400 leading-snug">
                    {socialSectionSubtitle}
                  </p>
                )}

                {/* Mobile (< sm): Unified wrapped monochrome icon-only row synced with Site & Brand Studio */}
                <div className="flex sm:hidden flex-wrap items-center justify-center gap-2.5">
                  {enabledSocialLinks
                    .filter((item) => isSafeSocialHref(item.url))
                    .map((item) => {
                      const isWa = item.platform === 'whatsapp';
                      const href = isWa && (!item.url.trim() || /wa\.me\/\d+$/.test(item.url.trim()))
                        ? heroWhatsappHref
                        : item.url.trim();
                      const isExternal = href.startsWith('http://') || href.startsWith('https://');
                      const displayLabel =
                        item.platform === 'instagram'
                          ? labels.instagramLabel
                          : item.platform === 'facebook'
                          ? labels.facebookLabel
                          : item.platform === 'whatsapp'
                          ? labels.whatsapp
                          : item.label;
                      const hintTitle = item.handle ? `${displayLabel} ${item.handle}` : displayLabel;
                      return (
                        <a
                          key={item.id}
                          href={href}
                          target={isExternal ? '_blank' : undefined}
                          rel={isExternal ? 'noopener noreferrer' : undefined}
                          aria-label={hintTitle}
                          title={hintTitle}
                          className="w-10 h-10 rounded-full bg-stone-100 hover:bg-stone-200 dark:bg-zinc-900 dark:hover:bg-zinc-800 border border-stone-200 dark:border-zinc-800 text-slate-700 dark:text-zinc-200 inline-flex items-center justify-center transition-colors active:scale-95 shrink-0"
                        >
                          {resolveSocialIcon(item.platform, href, item.iconUrl, {
                            className: 'w-4 h-4 shrink-0',
                            label: item.label,
                          })}
                          <span className="sr-only">{displayLabel}</span>
                        </a>
                      );
                    })}

                  <a
                    href={normalizeSalonTelHref(effectivePhone)}
                    aria-label={labels.callAria}
                    title={formatSalonDisplayPhone(effectivePhone)}
                    className="w-10 h-10 rounded-full bg-stone-100 hover:bg-stone-200 dark:bg-zinc-900 dark:hover:bg-zinc-800 border border-stone-200 dark:border-zinc-800 text-slate-700 dark:text-zinc-200 inline-flex items-center justify-center transition-colors active:scale-95 shrink-0"
                  >
                    <Phone className="w-4 h-4" />
                    <span className="sr-only">{labels.callLabel}</span>
                  </a>

                  <button
                    type="button"
                    onClick={() => setIsWifiModalOpen(true)}
                    aria-label={labels.wifiAria}
                    title={labels.wifiAria}
                    className="w-10 h-10 rounded-full bg-stone-100 hover:bg-stone-200 dark:bg-zinc-900 dark:hover:bg-zinc-800 border border-stone-200 dark:border-zinc-800 text-slate-700 dark:text-zinc-200 inline-flex items-center justify-center transition-colors active:scale-95 cursor-pointer shrink-0"
                  >
                    <Wifi className="w-4 h-4" />
                    <span className="sr-only">{labels.wifiBtnLabel}</span>
                  </button>
                </div>

                {/* Desktop (sm+): Restrained monochrome styling with crisp hover feedback */}
                <div className="hidden sm:block space-y-1.5">
                  <div className="flex flex-wrap items-center justify-center lg:justify-start gap-2">
                    {enabledSocialLinks
                      .filter((item) => isSafeSocialHref(item.url))
                      .map((item) => {
                        const isWa = item.platform === 'whatsapp';
                        const href = isWa && (!item.url.trim() || /wa\.me\/\d+$/.test(item.url.trim()))
                          ? heroWhatsappHref
                          : item.url.trim();
                        const isExternal = href.startsWith('http://') || href.startsWith('https://');
                        const displayLabel =
                          item.platform === 'instagram'
                            ? labels.instagramLabel
                            : item.platform === 'facebook'
                            ? labels.facebookLabel
                            : item.platform === 'whatsapp'
                            ? labels.whatsapp
                            : item.label;
                        const hintText = item.handle
                          ? `${item.label} · ${item.handle}`
                          : isWa
                          ? `WhatsApp · ${formatSalonDisplayPhone(effectiveWhatsapp)}`
                          : item.label;
                        return (
                          <a
                            key={item.id}
                            href={href}
                            target={isExternal ? '_blank' : undefined}
                            rel={isExternal ? 'noopener noreferrer' : undefined}
                            aria-label={hintText}
                            title={hintText}
                            onMouseEnter={() => setHoveredSocialHint(hintText)}
                            onMouseLeave={() => setHoveredSocialHint(null)}
                            onFocus={() => setHoveredSocialHint(hintText)}
                            onBlur={() => setHoveredSocialHint(null)}
                            className="min-h-[38px] px-3 py-1.5 rounded-xl bg-stone-100 hover:bg-stone-200 hover:border-stone-400 dark:bg-zinc-900 dark:hover:bg-zinc-800 dark:hover:border-zinc-600 border border-stone-200 dark:border-zinc-800 text-slate-700 dark:text-zinc-200 hover:text-slate-950 dark:hover:text-white font-bold text-xs inline-flex items-center gap-1.5 transition-all duration-150 active:scale-95 min-w-0 max-w-full"
                          >
                            {resolveSocialIcon(item.platform, href, item.iconUrl, {
                              className: 'w-4 h-4 shrink-0',
                              label: item.label,
                            })}
                            <span className="truncate">{displayLabel}</span>
                          </a>
                        );
                      })}

                    <a
                      href={normalizeSalonTelHref(effectivePhone)}
                      aria-label={labels.callAria}
                      title={formatSalonDisplayPhone(effectivePhone)}
                      onMouseEnter={() =>
                        setHoveredSocialHint(formatSalonDisplayPhone(effectivePhone))
                      }
                      onMouseLeave={() => setHoveredSocialHint(null)}
                      onFocus={() =>
                        setHoveredSocialHint(formatSalonDisplayPhone(effectivePhone))
                      }
                      onBlur={() => setHoveredSocialHint(null)}
                      className="min-h-[38px] px-3 py-1.5 rounded-xl bg-stone-100 hover:bg-stone-200 hover:border-stone-400 dark:bg-zinc-900 dark:hover:bg-zinc-800 dark:hover:border-zinc-600 border border-stone-200 dark:border-zinc-800 text-slate-700 dark:text-zinc-200 hover:text-slate-950 dark:hover:text-white font-bold text-xs inline-flex items-center gap-1.5 transition-all duration-150 active:scale-95"
                    >
                      <Phone className="w-4 h-4 flex-shrink-0" />
                      <span>{labels.callLabel}</span>
                    </a>

                    <button
                      type="button"
                      onClick={() => setIsWifiModalOpen(true)}
                      aria-label={labels.wifiAria}
                      title={labels.wifiAria}
                      onMouseEnter={() =>
                        setHoveredSocialHint(`Wi-Fi · ${effectiveWifiSsid}`)
                      }
                      onMouseLeave={() => setHoveredSocialHint(null)}
                      onFocus={() =>
                        setHoveredSocialHint(`Wi-Fi · ${effectiveWifiSsid}`)
                      }
                      onBlur={() => setHoveredSocialHint(null)}
                      className="min-h-[38px] px-3 py-1.5 rounded-xl bg-stone-100 hover:bg-stone-200 hover:border-stone-400 dark:bg-zinc-900 dark:hover:bg-zinc-800 dark:hover:border-zinc-600 border border-stone-200 dark:border-zinc-800 text-slate-700 dark:text-zinc-200 hover:text-slate-950 dark:hover:text-white font-bold text-xs inline-flex items-center gap-1.5 transition-all duration-150 active:scale-95 cursor-pointer"
                    >
                      <Wifi className="w-4 h-4 flex-shrink-0" />
                      <span>{labels.wifiBtnLabel}</span>
                    </button>
                  </div>

                  <p className="min-h-[16px] text-[11px] font-mono text-stone-500 dark:text-zinc-400 transition-opacity duration-150 text-center lg:text-start">
                    <bdi dir="ltr">{hoveredSocialHint || '\u00A0'}</bdi>
                  </p>
                </div>
              </div>
              )}
            </div>

            {/* End Column: Primary Booking & Quick Action Panel */}
            {showBookingCtas && (
            <div className="lg:col-span-5 lg:p-6 lg:rounded-2xl lg:bg-stone-50 lg:dark:bg-[#181B23] lg:border lg:border-stone-200 lg:dark:border-zinc-800 space-y-2.5">
              {bookingCtaBadge && (
                <div className="text-[11px] font-black text-amber-700 dark:text-amber-400 text-center">
                  {bookingCtaBadge}
                </div>
              )}

              {/* 1. Primary Large Booking Button */}
              {bookingCtaCustomUrl && /^https?:\/\//i.test(bookingCtaCustomUrl) ? (
                <a
                  href={bookingCtaCustomUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full min-h-[54px] px-5 py-3.5 rounded-2xl bg-amber-600 hover:bg-amber-500 active:scale-[0.99] text-white font-black text-sm sm:text-base flex items-center justify-center gap-2.5 shadow-sm transition-all duration-150"
                >
                  <Scissors className="w-5 h-5 flex-shrink-0" />
                  <span className="min-w-0 leading-tight text-center">
                    {resolveSectionLocalizedText(bookingCtasCfg, lang, 'ctaLabel', labels.bookNow)}
                  </span>
                </a>
              ) : (
                <button
                  type="button"
                  onClick={onOpenBooking}
                  className="w-full min-h-[54px] px-5 py-3.5 rounded-2xl bg-amber-600 hover:bg-amber-500 active:scale-[0.99] text-white font-black text-sm sm:text-base flex items-center justify-center gap-2.5 shadow-sm transition-all duration-150 cursor-pointer"
                >
                  <Scissors className="w-5 h-5 flex-shrink-0" />
                  <span className="min-w-0 leading-tight text-center">
                    {resolveSectionLocalizedText(bookingCtasCfg, lang, 'ctaLabel', labels.bookNow)}
                  </span>
                </button>
              )}

              {/* 2. Matching-Weight Track Appointment Button directly below */}
              {onOpenTrackBooking && (
                <button
                  type="button"
                  onClick={onOpenTrackBooking}
                  className="w-full min-h-[50px] px-5 py-3 rounded-2xl bg-stone-100 hover:bg-stone-200 dark:bg-zinc-900 dark:hover:bg-zinc-800 border border-stone-200 dark:border-zinc-700 text-slate-900 dark:text-white font-bold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer active:scale-[0.99]"
                >
                  <Ticket className="w-4 h-4 text-amber-700 dark:text-amber-400 flex-shrink-0" />
                  <span className="min-w-0 leading-tight text-center">{labels.trackBooking}</span>
                </button>
              )}

              {/* 3. Side-by-Side WhatsApp + Directions Buttons */}
              <div className="grid grid-cols-2 gap-2.5">
                <a
                  href={heroWhatsappHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[46px] px-3 sm:px-4 py-2.5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 border border-emerald-700 dark:border-emerald-500 text-white font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5 sm:gap-2 transition-colors shadow-xs"
                >
                  <MessageCircle className="w-4 h-4 text-white flex-shrink-0" />
                  <span className="min-w-0 leading-tight text-center">{labels.whatsapp}</span>
                </a>

                <a
                  href={effectiveMapsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[46px] px-3 sm:px-4 py-2.5 rounded-2xl bg-white hover:bg-stone-100 dark:bg-zinc-950 dark:hover:bg-zinc-900 border border-stone-200 dark:border-zinc-800 text-slate-800 dark:text-zinc-200 font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5 sm:gap-2 transition-colors"
                >
                  <Navigation className="w-4 h-4 text-amber-700 dark:text-amber-400 flex-shrink-0" />
                  <span className="min-w-0 leading-tight text-center">{labels.directions}</span>
                </a>
              </div>

              {bookingCtaSubtitle && (
                <p className="text-[11px] text-stone-500 dark:text-zinc-400 text-center leading-snug pt-0.5">
                  {bookingCtaSubtitle}
                </p>
              )}
            </div>
            )}
          </div>
        </div>
      </div>

      {/* Compact Wi-Fi QR Popup with Direct Quick-Connect & Enlarge Option */}
      {isWifiModalOpen && (
        <ModalPortal>
          <div
            dir={isRtl ? 'rtl' : 'ltr'}
            className="fixed inset-0 z-[60] flex items-center justify-center p-4 sb-modal-backdrop"
            onClick={() => setIsWifiModalOpen(false)}
          >
            <div
              className="bg-white dark:bg-[#111318] border border-stone-200 dark:border-zinc-800 rounded-3xl p-6 max-w-sm w-full shadow-2xl relative text-center space-y-4"
              onClick={(e) => e.stopPropagation()}
            >
              <button
                type="button"
                onClick={() => setIsWifiModalOpen(false)}
                aria-label={labels.closeLabel}
                className="absolute top-3.5 end-3.5 p-2 rounded-xl text-stone-400 hover:text-slate-900 dark:hover:text-white hover:bg-stone-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>

              <div className="space-y-1 pt-1">
                <h3 className="text-base font-black text-slate-900 dark:text-white">
                  {labels.wifiTitle}
                </h3>
                <p className="text-[11px] text-stone-500 dark:text-zinc-400 leading-relaxed">
                  {labels.wifiSubtitle}
                </p>
              </div>

              <div className="space-y-2">
                <div className="p-3 bg-white rounded-2xl border border-stone-200 dark:border-zinc-700 inline-block shadow-xs">
                  <div
                    className={`${
                      isWifiQrZoomed ? 'w-60 h-60' : 'w-40 h-40'
                    } mx-auto transition-all duration-200`}
                  >
                    <LiveBrandedQr
                      payload={wifiUri}
                      kind="wifi"
                      alt="Wi-Fi QR Code"
                      pixelSize={480}
                      className="w-full h-full object-contain rounded-lg"
                    />
                  </div>
                </div>
                <div>
                  <button
                    type="button"
                    onClick={() => setIsWifiQrZoomed((prev) => !prev)}
                    className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-stone-100 hover:bg-stone-200 dark:bg-zinc-900 dark:hover:bg-zinc-800 border border-stone-200 dark:border-zinc-700 text-[11px] font-bold text-slate-700 dark:text-zinc-200 cursor-pointer transition-colors"
                  >
                    {isWifiQrZoomed ? (
                      <>
                        <Minimize2 className="w-3.5 h-3.5 flex-shrink-0" />
                        <span>{labels.shrinkQr}</span>
                      </>
                    ) : (
                      <>
                        <Maximize2 className="w-3.5 h-3.5 flex-shrink-0" />
                        <span>{labels.zoomQr}</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              <div className="p-3.5 bg-stone-100 dark:bg-zinc-900 rounded-xl border border-stone-200 dark:border-zinc-800 text-start text-xs space-y-2">
                <div className="flex justify-between items-center gap-2">
                  <span className="text-stone-500 dark:text-zinc-400 min-w-0">{labels.ssidLabel}</span>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="font-mono font-bold text-slate-900 dark:text-white" dir="ltr">
                      {effectiveWifiSsid}
                    </span>
                    <button
                      type="button"
                      onClick={handleCopySsid}
                      aria-label={labels.ssidLabel}
                      className="p-1 rounded bg-white dark:bg-zinc-800 border border-stone-200 dark:border-zinc-700 text-stone-600 dark:text-zinc-300 cursor-pointer flex-shrink-0"
                    >
                      {copiedSsid ? <CheckCircle2 className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                    </button>
                  </div>
                </div>

                <div className="flex justify-between items-center gap-2 pt-1.5 border-t border-stone-200 dark:border-zinc-800">
                  <span className="text-stone-500 dark:text-zinc-400 min-w-0">{labels.securityLabel}</span>
                  <span className="inline-flex items-center gap-1 font-mono font-bold text-emerald-700 dark:text-emerald-400 shrink-0" dir="ltr">
                    <Shield className="w-3 h-3 flex-shrink-0" />
                    <span>{effectiveWifiSecurityLabel}</span>
                  </span>
                </div>

                {effectiveWifiSecurity !== 'nopass' && effectiveWifiPassword && (
                  <div className="flex justify-between items-center gap-2 pt-1.5 border-t border-stone-200 dark:border-zinc-800">
                    <span className="text-stone-500 dark:text-zinc-400 min-w-0">{labels.passLabel}</span>
                    <span className="font-mono font-bold text-amber-700 dark:text-amber-400 shrink-0" dir="ltr">
                      {effectiveWifiPassword}
                    </span>
                  </div>
                )}
              </div>

              <div className={`grid grid-cols-1 ${effectiveWifiSecurity !== 'nopass' && effectiveWifiPassword ? 'sm:grid-cols-2' : ''} gap-2`}>
                <a
                  href={wifiUri}
                  onClick={handleQuickConnectWifi}
                  className="py-2.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer text-center leading-tight"
                >
                  <Wifi className="w-4 h-4 flex-shrink-0" />
                  <span className="min-w-0">{labels.quickConnectWifi}</span>
                </a>

                {effectiveWifiSecurity !== 'nopass' && effectiveWifiPassword && (
                  <button
                    type="button"
                    onClick={handleCopyWifi}
                    className="py-2.5 px-3 rounded-xl bg-amber-600 hover:bg-amber-500 text-white font-bold text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer text-center leading-tight"
                  >
                    {copiedWifi ? <CheckCircle2 className="w-4 h-4 flex-shrink-0" /> : <Copy className="w-4 h-4 flex-shrink-0" />}
                    <span className="min-w-0">{copiedWifi ? labels.copiedWifi : labels.copyWifi}</span>
                  </button>
                )}
              </div>

              {quickConnectHint && (
                <p className="text-[11px] leading-relaxed text-emerald-800 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-700/50 rounded-xl p-2.5 text-start">
                  {labels.quickConnectNote.replaceAll('@SalonBoumlik', effectiveWifiSsid)}
                </p>
              )}
            </div>
          </div>
        </ModalPortal>
      )}
    </section>
  );
};
