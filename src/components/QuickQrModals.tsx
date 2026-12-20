import React, { useState } from 'react';
import {
  Instagram,
  Wifi,
  MessageCircle,
  Star,
  X,
  Copy,
  CheckCircle2,
  ExternalLink,
  Shield,
  Maximize2,
  Minimize2,
} from 'lucide-react';
import { SALON_INFO } from '../data/barbershopData';
import { useLanguage } from '../context/LanguageContext';
import {
  useSalonProfileSettings,
  formatSalonDisplayPhone,
  normalizeSalonWhatsappDigits,
} from '../utils/salonSettingsStore';
import { pickLang } from '../utils/i18n';
import { buildWhatsAppInquiryMessage } from '../utils/whatsappAutomation';
import {
  SALON_WIFI_CONFIG,
  buildSalonWifiUri,
} from '../utils/wifiConnect';
import { useSiteBrandConfig } from '../utils/siteBrandStore';
import { safeCopyToClipboard } from '../utils/safeBrowser';
import {
  buildWhatsappQrUrl,
  normalizeSafeHttpUrl,
} from '../utils/liveQrGenerator';
import { LiveBrandedQr } from './LiveBrandedQr';

export const QuickQrModals: React.FC = () => {
  const { lang } = useLanguage();
  const salonSettings = useSalonProfileSettings();
  const siteBrand = useSiteBrandConfig();
  const [activeModal, setActiveModal] = useState<'instagram' | 'wifi' | 'whatsapp' | 'reviews' | null>(null);
  const [copiedWifi, setCopiedWifi] = useState(false);
  const [copiedSsid, setCopiedSsid] = useState(false);
  const [wifiQrZoomed, setWifiQrZoomed] = useState(false);
  const [wifiConnectFeedback, setWifiConnectFeedback] = useState(false);

  const effectiveWhatsappDigits = normalizeSalonWhatsappDigits(
    siteBrand.whatsappDigits || salonSettings.salonWhatsapp
  );
  const effectiveInstagramUrl =
    normalizeSafeHttpUrl(siteBrand.instagramUrl) || SALON_INFO.social.instagram;
  const effectiveInstagramHandle =
    siteBrand.instagramHandle || SALON_INFO.social.instagramHandle;
  const effectiveReviewUrl =
    normalizeSafeHttpUrl(siteBrand.googleReviewUrl) ||
    normalizeSafeHttpUrl(salonSettings.googleReviewUrl) ||
    SALON_INFO.social.googleReviewUrl;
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
  const effectiveWifiUri = buildSalonWifiUri(
    effectiveWifiSsid,
    effectiveWifiPassword,
    effectiveWifiSecurity
  );

  const handleCopyWifi = () => {
    void safeCopyToClipboard(effectiveWifiPassword);
    setCopiedWifi(true);
    setTimeout(() => setCopiedWifi(false), 2000);
  };

  const handleCopySsid = () => {
    void safeCopyToClipboard(effectiveWifiSsid);
    setCopiedSsid(true);
    setTimeout(() => setCopiedSsid(false), 2000);
  };

  const handleQuickConnectWifi = () => {
    if (effectiveWifiPassword) {
      void safeCopyToClipboard(effectiveWifiPassword);
    }
    setCopiedWifi(true);
    setWifiConnectFeedback(true);
    setTimeout(() => setCopiedWifi(false), 2200);
    setTimeout(() => setWifiConnectFeedback(false), 5000);
  };

  const modalTitles = {
    instagram: pickLang(lang, {
      ar: 'إنستغرام الصالون الرسمي',
      fr: 'Instagram Officiel',
      en: 'Official Instagram',
      amz: 'ⵉⵏⵙⵜⴰⴳⵔⴰⵎ ⴰⵎⴰⴷⴷⵓⴷ',
      es: 'Instagram Oficial',
      zh: '官方 Instagram',
      pt: 'Instagram Oficial',
      de: 'Offizielles Instagram',
      hi: 'आधिकारिक Instagram',
    }),
    wifi: pickLang(lang, {
      ar: 'واي فاي مجاني عالي السرعة (Wi-Fi)',
      fr: 'Wi-Fi Fibre Gratuit',
      en: 'Free High-Speed Wi-Fi',
      amz: 'ⵡⴰⵢ ⴼⴰⵢ ⴼⴰⴱⵓⵕ',
      es: 'Wi-Fi Gratuito de Alta Velocidad',
      zh: '免费高速 Wi-Fi',
      pt: 'Wi-Fi Gratuito de Alta Velocidade',
      de: 'Kostenloses Highspeed-WLAN',
      hi: 'मुफ़्त हाई-स्पीड Wi-Fi',
    }),
    whatsapp: pickLang(lang, {
      ar: 'واتساب الصالون المباشر',
      fr: 'WhatsApp Direct',
      en: 'Direct WhatsApp',
      amz: 'ⵡⴰⵜⵙⴰⴱ ⵓⵙⵔⵉⴷ',
      es: 'WhatsApp Directo',
      zh: '沙龙直连 WhatsApp',
      pt: 'WhatsApp Direto',
      de: 'Direktes WhatsApp',
      hi: 'सैलून का सीधा WhatsApp',
    }),
    reviews: pickLang(lang, {
      ar: 'تقييم 5 نجوم على Google',
      fr: 'Avis 5 Étoiles sur Google',
      en: '5-Star Google Review',
      amz: 'ⴰⵙⵓⵜⴳ 5 ⵉⵜⵔⴰⵏ ⴳ Google',
      es: 'Reseña de 5 Estrellas en Google',
      zh: 'Google 五星好评',
      pt: 'Avaliação 5 Estrelas no Google',
      de: '5-Sterne-Bewertung auf Google',
      hi: 'Google पर 5-स्टार समीक्षा',
    }),
  };

  return (
    <>
      {/* Restrained Quick QR Access Row */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 w-full">
        {/* 1. Wi-Fi */}
        <button
          type="button"
          onClick={() => setActiveModal('wifi')}
          className="p-3 rounded-2xl bg-white dark:bg-[#13151B] border border-stone-200 dark:border-zinc-800 hover:border-amber-500/60 flex items-center gap-2.5 transition-colors shadow-2xs group active:scale-[0.98] cursor-pointer"
        >
          <div className="w-8 h-8 rounded-xl bg-stone-100 dark:bg-zinc-800 text-amber-700 dark:text-amber-400 flex items-center justify-center flex-shrink-0">
            <Wifi className="w-4 h-4" />
          </div>
          <div className="text-start min-w-0">
            <span className="text-xs font-bold text-slate-900 dark:text-white block truncate">
              {pickLang(lang, {
                ar: 'واي فاي مجاني',
                fr: 'Wi-Fi Salon',
                amz: 'ⵡⴰⵢ ⴼⴰⵢ',
                en: 'Free Wi-Fi',
                es: 'Wi-Fi Gratis',
                zh: '免费 Wi-Fi',
                pt: 'Wi-Fi Grátis',
                de: 'Gratis WLAN',
                hi: 'मुफ़्त Wi-Fi',
              })}
            </span>
            <span className="text-[10px] text-stone-500 dark:text-zinc-400 font-mono block">
              QR Connect
            </span>
          </div>
        </button>

        {/* 2. WhatsApp */}
        <button
          type="button"
          onClick={() => setActiveModal('whatsapp')}
          className="p-3 rounded-2xl bg-white dark:bg-[#13151B] border border-stone-200 dark:border-zinc-800 hover:border-amber-500/60 flex items-center gap-2.5 transition-colors shadow-2xs group active:scale-[0.98] cursor-pointer"
        >
          <div className="w-8 h-8 rounded-xl bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 flex items-center justify-center flex-shrink-0">
            <MessageCircle className="w-4 h-4" />
          </div>
          <div className="text-start min-w-0">
            <span className="text-xs font-bold text-slate-900 dark:text-white block truncate">
              {pickLang(lang, {
                ar: 'واتساب مباشر',
                fr: 'WhatsApp',
                amz: 'ⵡⴰⵜⵙⴰⴱ',
                en: 'WhatsApp',
                es: 'WhatsApp',
                zh: 'WhatsApp',
                pt: 'WhatsApp',
                de: 'WhatsApp',
                hi: 'WhatsApp',
              })}
            </span>
            <span dir="ltr" className="text-[10px] text-stone-500 dark:text-zinc-400 font-mono block">
              {formatSalonDisplayPhone(salonSettings.salonWhatsapp)}
            </span>
          </div>
        </button>

        {/* 3. Instagram */}
        <button
          type="button"
          onClick={() => setActiveModal('instagram')}
          className="p-3 rounded-2xl bg-white dark:bg-[#13151B] border border-stone-200 dark:border-zinc-800 hover:border-amber-500/60 flex items-center gap-2.5 transition-colors shadow-2xs group active:scale-[0.98] cursor-pointer"
        >
          <div className="w-8 h-8 rounded-xl bg-stone-100 dark:bg-zinc-800 text-amber-700 dark:text-amber-400 flex items-center justify-center flex-shrink-0">
            <Instagram className="w-4 h-4" />
          </div>
          <div className="text-start min-w-0">
            <span className="text-xs font-bold text-slate-900 dark:text-white block truncate">
              {pickLang(lang, {
                ar: 'إنستغرام',
                fr: 'Instagram',
                amz: 'ⵉⵏⵙⵜⴰⴳⵔⴰⵎ',
                en: 'Instagram',
                es: 'Instagram',
                zh: 'Instagram',
                pt: 'Instagram',
                de: 'Instagram',
                hi: 'Instagram',
              })}
            </span>
            <span className="text-[10px] text-stone-500 dark:text-zinc-400 font-mono block truncate">
              @salonboumlik
            </span>
          </div>
        </button>

        {/* 4. Google Reviews */}
        <button
          type="button"
          onClick={() => setActiveModal('reviews')}
          className="p-3 rounded-2xl bg-white dark:bg-[#13151B] border border-stone-200 dark:border-zinc-800 hover:border-amber-500/60 flex items-center gap-2.5 transition-colors shadow-2xs group active:scale-[0.98] cursor-pointer"
        >
          <div className="w-8 h-8 rounded-xl bg-amber-50 dark:bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center flex-shrink-0">
            <Star className="w-4 h-4 fill-amber-500 text-amber-500" />
          </div>
          <div className="text-start min-w-0">
            <span className="text-xs font-bold text-slate-900 dark:text-white block truncate">
              {pickLang(lang, {
                ar: 'تقييم Google',
                fr: 'Avis Google',
                amz: 'ⴰⵙⵓⵜⴳ Google',
                en: 'Google Reviews',
                es: 'Reseñas Google',
                zh: 'Google 评价',
                pt: 'Avaliações Google',
                de: 'Google-Bewertungen',
                hi: 'Google समीक्षाएँ',
              })}
            </span>
            <span className="text-[10px] text-stone-500 dark:text-zinc-400 font-mono block">
              5.0 ★
            </span>
          </div>
        </button>
      </div>

      {/* MODAL POPUP */}
      {activeModal && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 sb-modal-backdrop">
          <div className="bg-white dark:bg-[#111318] border border-stone-200 dark:border-zinc-800 rounded-3xl p-6 sm:p-7 max-w-sm w-full shadow-2xl relative text-center space-y-4">
            <button
              type="button"
              onClick={() => setActiveModal(null)}
              className="absolute top-4 right-4 p-2 rounded-xl text-stone-400 hover:text-slate-900 dark:hover:text-white hover:bg-stone-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
              aria-label="Close"
            >
              <X className="w-5 h-5" />
            </button>

            <h3 className="text-base font-black text-slate-900 dark:text-white font-display pt-2">
              {modalTitles[activeModal]}
            </h3>

            {activeModal === 'instagram' && (
              <div className="space-y-4">
                <div className="p-4 bg-white rounded-2xl border border-stone-200 dark:border-zinc-700 inline-block">
                  <div className="w-48 h-48 mx-auto">
                    <LiveBrandedQr
                      payload={effectiveInstagramUrl}
                      kind="instagram"
                      alt="Instagram QR Code"
                      pixelSize={480}
                      className="w-full h-full object-contain rounded-lg"
                    />
                  </div>
                </div>
                <p className="text-xs text-stone-600 dark:text-zinc-400 font-medium">
                  {pickLang(lang, {
                    ar: 'امسح الكود بكاميرا هاتفك للمتابعة المباشرة',
                    fr: `Scannez pour suivre ${effectiveInstagramHandle}`,
                    amz: `ⵙⴽⴰⵏⵉ ⵉ ⵓⴹⴼⴰⵕ ⵏ ${effectiveInstagramHandle}`,
                    en: `Scan with your camera to follow ${effectiveInstagramHandle}`,
                    es: `Escanea para seguir a ${effectiveInstagramHandle}`,
                    zh: `使用手机相机扫描关注 ${effectiveInstagramHandle}`,
                    pt: `Digitalize com a câmara para seguir ${effectiveInstagramHandle}`,
                    de: `Mit der Kamera scannen, um ${effectiveInstagramHandle} zu folgen`,
                    hi: `${effectiveInstagramHandle} को फ़ॉलो करने के लिए कैमरे से स्कैन करें`,
                  })}
                </p>
                <a
                  href={effectiveInstagramUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full py-2.5 px-4 rounded-xl bg-slate-900 dark:bg-amber-500 text-white dark:text-slate-950 font-bold text-xs flex items-center justify-center gap-2 transition-colors"
                >
                  <Instagram className="w-4 h-4" />
                  <span>{effectiveInstagramHandle}</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            )}

            {activeModal === 'wifi' && (
              <div className="space-y-4">
                <div className="space-y-2">
                  <div className="p-4 bg-white rounded-2xl border border-stone-200 dark:border-zinc-700 inline-block">
                    <div
                      className={`${
                        wifiQrZoomed ? 'w-60 h-60' : 'w-44 h-44'
                      } mx-auto transition-all duration-200`}
                    >
                      <LiveBrandedQr
                        payload={effectiveWifiUri}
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
                      onClick={() => setWifiQrZoomed((prev) => !prev)}
                      className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-stone-100 hover:bg-stone-200 dark:bg-zinc-900 dark:hover:bg-zinc-800 border border-stone-200 dark:border-zinc-700 text-[11px] font-bold text-slate-700 dark:text-zinc-200 cursor-pointer"
                    >
                      {wifiQrZoomed ? (
                        <>
                          <Minimize2 className="w-3.5 h-3.5" />
                          <span>
                            {pickLang(lang, {
                              ar: 'تصغير الباركود',
                              fr: 'Réduire QR',
                              amz: 'ⵙⵉⵎⵥⵉ QR',
                              en: 'Normal Size',
                              es: 'Tamaño normal',
                              zh: '正常大小',
                              pt: 'Tamanho normal',
                              de: 'Normale Größe',
                              hi: 'सामान्य आकार',
                            })}
                          </span>
                        </>
                      ) : (
                        <>
                          <Maximize2 className="w-3.5 h-3.5" />
                          <span>
                            {pickLang(lang, {
                              ar: 'تكبير الباركود',
                              fr: 'Agrandir QR',
                              amz: 'ⵙⵉⵎⵖⵓⵔ QR',
                              en: 'Enlarge QR',
                              es: 'Ampliar QR',
                              zh: '放大二维码',
                              pt: 'Ampliar QR',
                              de: 'QR vergrößern',
                              hi: 'QR बड़ा करें',
                            })}
                          </span>
                        </>
                      )}
                    </button>
                  </div>
                </div>

                <div className="p-3 bg-stone-100 dark:bg-zinc-900 rounded-xl border border-stone-200 dark:border-zinc-800 text-start text-xs space-y-2">
                  <div className="flex justify-between items-center gap-2">
                    <span className="text-stone-500">SSID:</span>
                    <div className="flex items-center gap-1.5">
                      <span className="font-mono font-bold text-slate-900 dark:text-white" dir="ltr">
                        {effectiveWifiSsid}
                      </span>
                      <button
                        type="button"
                        onClick={handleCopySsid}
                        aria-label="Copy SSID"
                        className="p-1 rounded bg-white dark:bg-zinc-800 border border-stone-200 dark:border-zinc-700 text-stone-600 dark:text-zinc-300 cursor-pointer"
                      >
                        {copiedSsid ? <CheckCircle2 className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                      </button>
                    </div>
                  </div>
                  <div className="flex justify-between items-center gap-2 pt-1.5 border-t border-stone-200 dark:border-zinc-800">
                    <span className="text-stone-500">
                      {pickLang(lang, {
                        ar: 'الحماية:',
                        fr: 'Sécurité :',
                        amz: 'ⵜⴰⵏⴼⵔⵓⵜ:',
                        en: 'Security:',
                        es: 'Seguridad:',
                        zh: '安全类型：',
                        pt: 'Segurança:',
                        de: 'Sicherheit:',
                        hi: 'सुरक्षा:',
                      })}
                    </span>
                    <span className="inline-flex items-center gap-1 font-mono font-bold text-emerald-700 dark:text-emerald-400" dir="ltr">
                      <Shield className="w-3 h-3" />
                      <span>{effectiveWifiSecurityLabel}</span>
                    </span>
                  </div>
                  <div className="flex justify-between items-center gap-2 pt-1.5 border-t border-stone-200 dark:border-zinc-800">
                    <span className="text-stone-500">
                      {pickLang(lang, {
                        ar: 'كلمة المرور:',
                        fr: 'Mot de passe :',
                        amz: 'ⵜⴰⴳⵓⵔⵉ ⵏ ⵓⵣⵔⴰⵢ:',
                        en: 'Password:',
                        es: 'Contraseña:',
                        zh: '密码：',
                        pt: 'Palavra-passe:',
                        de: 'Passwort:',
                        hi: 'पासवर्ड:',
                      })}
                    </span>
                    <span className="font-mono font-bold text-amber-700 dark:text-amber-400" dir="ltr">
                      {effectiveWifiPassword || '—'}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <a
                    href={effectiveWifiUri}
                    onClick={handleQuickConnectWifi}
                    className="py-2.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <Wifi className="w-4 h-4 flex-shrink-0" />
                    <span>
                      {pickLang(lang, {
                        ar: 'اتصال مباشر',
                        fr: 'Connexion Wi-Fi',
                        amz: 'ⴰⵎⵢⴰⵡⴰⴹ Wi-Fi',
                        en: 'Quick Connect',
                        es: 'Conectar Wi-Fi',
                        zh: '快速连接',
                        pt: 'Ligação rápida',
                        de: 'Schnell verbinden',
                        hi: 'त्वरित कनेक्ट',
                      })}
                    </span>
                  </a>
                  <button
                    type="button"
                    onClick={handleCopyWifi}
                    className="py-2.5 px-3 rounded-xl bg-amber-600 hover:bg-amber-500 text-white font-bold text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                  >
                    {copiedWifi ? <CheckCircle2 className="w-4 h-4 flex-shrink-0" /> : <Copy className="w-4 h-4 flex-shrink-0" />}
                    <span>
                      {copiedWifi
                        ? pickLang(lang, {
                            ar: 'تم النسخ!',
                            fr: 'Copié !',
                            amz: 'ⵉⵜⵜⵓⵏⵖⵍ!',
                            en: 'Copied!',
                            es: '¡Copiado!',
                            zh: '已复制！',
                            pt: 'Copiado!',
                            de: 'Kopiert!',
                            hi: 'कॉपी हो गया!',
                          })
                        : pickLang(lang, {
                            ar: 'نسخ كلمة المرور',
                            fr: 'Copier le code',
                            amz: 'ⵏⵖⵍ ⴰⵙⴰⵔⵓⵜ',
                            en: 'Copy Password',
                            es: 'Copiar clave',
                            zh: '复制密码',
                            pt: 'Copiar palavra-passe',
                            de: 'Passwort kopieren',
                            hi: 'पासवर्ड कॉपी करें',
                          })}
                    </span>
                  </button>
                </div>

                {wifiConnectFeedback && (
                  <p className="text-[11px] leading-relaxed text-emerald-800 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-700/50 rounded-xl p-2.5 text-start">
                    {pickLang(lang, {
                      ar: 'تم نسخ كلمة المرور (@SalonBoumlik) للاتصال المباشر.',
                      fr: 'Mot de passe copié (@SalonBoumlik) pour connexion rapide.',
                      amz: 'ⵉⵜⵜⵓⵏⵖⴰⵍ ⵓⵙⴰⵔⵓⵜ (@SalonBoumlik).',
                      en: 'Password copied (@SalonBoumlik) for quick Wi-Fi connect.',
                      es: 'Contraseña copiada (@SalonBoumlik).',
                      zh: '已复制密码 (@SalonBoumlik)，可快速连接 Wi-Fi。',
                      pt: 'Palavra-passe copiada (@SalonBoumlik) para ligação rápida.',
                      de: 'Passwort kopiert (@SalonBoumlik) für schnelle WLAN-Verbindung.',
                      hi: 'त्वरित Wi-Fi कनेक्ट के लिए पासवर्ड (@SalonBoumlik) कॉपी हो गया।',
                    })}
                  </p>
                )}
              </div>
            )}

            {activeModal === 'whatsapp' && (
              <div className="space-y-4">
                <div className="p-4 bg-white rounded-2xl border border-stone-200 dark:border-zinc-700 inline-block">
                  <div className="w-48 h-48 mx-auto">
                    <LiveBrandedQr
                      payload={buildWhatsappQrUrl(effectiveWhatsappDigits)}
                      kind="whatsapp"
                      alt="WhatsApp QR Code"
                      pixelSize={480}
                      className="w-full h-full object-contain rounded-lg"
                    />
                  </div>
                </div>
                <p dir="ltr" className="text-xs text-stone-600 dark:text-zinc-400 font-mono">
                  {formatSalonDisplayPhone(effectiveWhatsappDigits)}
                </p>
                <a
                  href={`https://wa.me/${effectiveWhatsappDigits}?text=${encodeURIComponent(
                    buildWhatsAppInquiryMessage({
                      lang,
                      requestType: 'inquiry',
                      includeMessagePrompt: true,
                    })
                  )}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex items-center justify-center gap-2 transition-colors"
                >
                  <MessageCircle className="w-4 h-4" />
                  <span>
                    {pickLang(lang, {
                      ar: 'فتح محادثة واتساب الآن',
                      fr: 'Ouvrir WhatsApp',
                      amz: 'ⵕⵥⵎ ⵡⴰⵜⵙⴰⴱ ⵖⵉⵍⴰⴷ',
                      en: 'Open WhatsApp Chat',
                      es: 'Abrir WhatsApp ahora',
                      zh: '立即打开 WhatsApp 对话',
                      pt: 'Abrir conversa WhatsApp agora',
                      de: 'WhatsApp-Chat jetzt öffnen',
                      hi: 'अभी WhatsApp चैट खोलें',
                    })}
                  </span>
                </a>
              </div>
            )}

            {activeModal === 'reviews' && (
              <div className="space-y-4">
                <div className="p-4 bg-white rounded-2xl border border-stone-200 dark:border-zinc-700 inline-block">
                  <div className="w-48 h-48 mx-auto">
                    <LiveBrandedQr
                      payload={effectiveReviewUrl}
                      kind="review"
                      alt="Google Review QR Code"
                      pixelSize={480}
                      className="w-full h-full object-contain rounded-lg"
                    />
                  </div>
                </div>
                <p className="text-xs text-stone-600 dark:text-zinc-400 font-medium">
                  {pickLang(lang, {
                    ar: 'رأيكم يهمنا! اترك تقييم 5 نجوم على خرائط Google',
                    fr: 'Laissez un avis 5 étoiles sur Google !',
                    amz: 'ⵜⴰⵏⵏⴰⵢⵜ ⵏⵏⴽ ⵜⵙⵡⴰ! ⴼⴽ 5 ⵉⵜⵔⴰⵏ ⴳ Google',
                    en: 'We value your feedback! Leave a 5-star Google review',
                    es: '¡Tu opinión importa! Déjanos 5 estrellas en Google',
                    zh: '您的反馈对我们非常重要！欢迎在 Google 地图留下 5 星好评',
                    pt: 'A sua opinião é importante! Deixe uma avaliação de 5 estrelas no Google',
                    de: 'Ihr Feedback zählt! Hinterlassen Sie eine 5-Sterne-Google-Bewertung',
                    hi: 'आपकी राय महत्वपूर्ण है! Google पर 5-स्टार समीक्षा दें',
                  })}
                </p>
                <a
                  href={effectiveReviewUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full py-2.5 px-4 rounded-xl bg-amber-600 hover:bg-amber-500 text-white font-bold text-xs flex items-center justify-center gap-2 transition-colors"
                >
                  <Star className="w-4 h-4 fill-white" />
                  <span>
                    {pickLang(lang, {
                      ar: 'كتابة تقييم 5.0 الآن',
                      fr: 'Laisser un avis Google',
                      amz: 'ⴰⵔⴰ ⵜⴰⵏⵏⴰⵢⵜ 5.0 ⵖⵉⵍⴰⴷ',
                      en: 'Write 5.0 Review Now',
                      es: 'Escribir reseña 5.0',
                      zh: '立即撰写 5.0 好评',
                      pt: 'Escrever avaliação 5.0 agora',
                      de: 'Jetzt 5,0-Bewertung schreiben',
                      hi: 'अभी 5.0 समीक्षा लिखें',
                    })}
                  </span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
};
