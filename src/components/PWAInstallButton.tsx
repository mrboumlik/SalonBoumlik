import React, { useState, useEffect } from 'react';
import {
  Download,
  Share,
  X,
  Smartphone,
  PlusSquare,
  CheckCircle2,
  Compass,
  MoreVertical,
  Copy,
  Check,
} from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { useLanguage } from '../context/LanguageContext';
import { pickLang } from '../utils/i18n';
import { ModalPortal } from './ModalPortal';

interface PWAInstallButtonProps {
  variant?: 'navbar' | 'drawer';
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ variant = 'navbar' }) => {
  const {
    isInstallable,
    isInstalled,
    isIOS,
    isIOSSafari,
    isIOSInAppBrowser,
    isIOSNonSafari,
    promptInstall,
  } = usePWAInstall();
  const { lang, isRtl } = useLanguage();
  const [showInstallGuide, setShowInstallGuide] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);

  useEffect(() => {
    if (!showInstallGuide) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowInstallGuide(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showInstallGuide]);

  // Keep install button consistently visible across all browser views; hide only once launched as a standalone installed app
  if (isInstalled) {
    return null;
  }

  const handleCopyUrlForSafari = async () => {
    try {
      const targetUrl =
        typeof window !== 'undefined' && window.location?.href
          ? window.location.href
          : 'https://www.salonboumlik.com/';
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(targetUrl);
      } else if (typeof document !== 'undefined') {
        const input = document.createElement('input');
        input.value = targetUrl;
        document.body.appendChild(input);
        input.select();
        document.execCommand('copy');
        document.body.removeChild(input);
      }
      setCopiedUrl(true);
      setTimeout(() => setCopiedUrl(false), 2500);
    } catch {
      // Ignore clipboard permission errors silently
    }
  };

  const labels = {
    installShort: pickLang(lang, {
      ar: 'تثبيت',
      fr: 'Installer',
      amz: 'ⵙⴱⴷⴷ',
      en: 'Install',
      es: 'Instalar',
    }),
    installFull: pickLang(lang, {
      ar: 'تثبيت التطبيق',
      fr: 'Installer l’application',
      amz: 'ⵙⴱⴷⴷ ⴰⵙⵏⴰⵙ',
      en: 'Install App',
      es: 'Instalar App',
    }),
    modalTitle: isIOS
      ? pickLang(lang, {
          ar: 'تثبيت تطبيق صالون بومليك على iPhone',
          fr: 'Installer Salon Boumlik sur iPhone',
          amz: 'ⵙⴱⴷⴷ ⵙⴰⵍⵓⵏ ⴱⵓⵎⵍⵉⴽ ⵖⴼ iPhone',
          en: 'Install Salon Boumlik on iPhone',
          es: 'Instalar Salon Boumlik en iPhone',
        })
      : pickLang(lang, {
          ar: 'تثبيت تطبيق صالون بومليك',
          fr: 'Installer l’application Salon Boumlik',
          amz: 'ⵙⴱⴷⴷ ⴰⵙⵏⴰⵙ ⵏ ⵙⴰⵍⵓⵏ ⴱⵓⵎⵍⵉⴽ',
          en: 'Install Salon Boumlik App',
          es: 'Instalar la app Salon Boumlik',
        }),
    modalSubtitle: isIOS
      ? pickLang(lang, {
          ar: 'أضف أيقونة Salon Boumlik للشاشة الرئيسية للآيفون للوصول بلمسة واحدة:',
          fr: 'Ajoutez l’icône Salon Boumlik sur l’écran d’accueil de votre iPhone :',
          amz: 'ⵔⵏⵓ ⵜⴰⵎⴰⵜⴰⵔⵜ ⵏ Salon Boumlik ⵖⵔ ⵓⴳⴷⵉⵍ ⵏ iPhone :',
          en: 'Add the Salon Boumlik icon to your iPhone Home Screen in 3 quick steps:',
          es: 'Añade el icono de Salon Boumlik a tu pantalla de inicio en 3 pasos:',
        })
      : pickLang(lang, {
          ar: 'أضف التطبيق إلى الشاشة الرئيسية للوصول السريع وتلقي التذكيرات في 3 خطوات بسيطة:',
          fr: 'Ajoutez l’application à votre écran d’accueil en 3 étapes simples :',
          amz: 'ⵔⵏⵓ ⴰⵙⵏⴰⵙ ⵖⵔ ⵓⴳⴷⵉⵍ ⴰⵎⵣⵡⴰⵔⵓ ⴳ 3 ⵉⵙⵓⵔⴰⴼⵏ :',
          en: 'Add Salon Boumlik to your device in 3 quick steps:',
          es: 'Añade la app a tu pantalla de inicio en 3 simples pasos:',
        }),
    step1: isIOS
      ? pickLang(lang, {
          ar: 'في متصفح Safari، اضغط على زر «مشاركة» (Share ⎋) في الشريط، أو اضغط (⋯) ثم «مشاركة» في التحديثات الجديدة لـ iOS.',
          fr: 'Dans Safari, appuyez sur « Partager » (⎋) dans la barre, ou sur (⋯) puis « Partager » sur les versions récentes d’iOS.',
          amz: 'ⴳ Safari, ⴰⴷⵔ ⵖⴼ « Share » (⎋) ⵏⵖ ⵖⴼ (⋯) ⵉⵍⵎⵎⴰ « Share ».',
          en: 'In Safari, tap the Share button (⎋) in the bar, or tap (⋯) then Share on newer iOS Safari.',
          es: 'En Safari, pulsa Compartir (⎋) en la barra, o pulsa (⋯) y luego Compartir en versiones nuevas de iOS.',
        })
      : pickLang(lang, {
          ar: 'اضغط على قائمة المتصفح (⋮ أو ⋯) في الأعلى، أو أيقونة التثبيت في شريط العنوان على الحاسوب.',
          fr: 'Ouvrez le menu du navigateur (⋮ ou ⋯) en haut, ou l’icône d’installation dans la barre d’adresse.',
          amz: 'ⵕⵥⵎ ⴰⵎⵓⵖ ⵏ ⵓⵎⵙⵙⵓⴷⵓ (⋮) ⵏⵖ ⵜⴰⵎⴰⵜⴰⵔⵜ ⵏ ⵓⵙⴱⴷⴷ ⴳ ⵓⴼⵍⵍⴰ.',
          en: 'Open your browser menu (⋮ or ⋯) at the top, or the install icon in the address bar on desktop.',
          es: 'Abre el menú del navegador (⋮ o ⋯) arriba o el icono de instalar en la barra de direcciones.',
        }),
    step2: isIOS
      ? pickLang(lang, {
          ar: 'مرّر للأسفل واختر «إضافة إلى الشاشة الرئيسية» (Add to Home Screen).',
          fr: 'Faites défiler et choisissez « Sur l’écran d’accueil ».',
          amz: 'ⴼⵔⵏ « Add to Home Screen ».',
          en: 'Scroll down and tap “Add to Home Screen”.',
          es: 'Desliza y elige “Añadir a pantalla de inicio”.',
        })
      : pickLang(lang, {
          ar: 'اختر «تثبيت التطبيق» (Install App) أو «الإضافة إلى الشاشة الرئيسية» (Add to Home screen).',
          fr: 'Sélectionnez « Installer l’application » ou « Ajouter à l’écran d’accueil ».',
          amz: 'ⴼⵔⵏ « Install App » ⵏⵖ « Add to Home Screen ».',
          en: 'Select “Install App” or “Add to Home screen”.',
          es: 'Selecciona “Instalar aplicación” o “Añadir a pantalla de inicio”.',
        }),
    step3: isIOS
      ? pickLang(lang, {
          ar: 'اضغط «إضافة» (Add) أعلى الشاشة لتثبيت أيقونة Salon Boumlik مباشرة على الآيفون.',
          fr: 'Appuyez sur « Ajouter » en haut pour installer l’icône Salon Boumlik sur l’iPhone.',
          amz: 'ⴰⴷⵔ « Add » ⵉ ⵓⵙⵎⴷ ⵏ ⵜⵎⴰⵜⴰⵔⵜ ⵖⴼ iPhone.',
          en: 'Tap “Add” in the top corner to install the Salon Boumlik icon on your iPhone.',
          es: 'Pulsa “Añadir” arriba para guardar el icono de Salon Boumlik en tu iPhone.',
        })
      : pickLang(lang, {
          ar: 'اضغط «تثبيت» (Install) لتظهر أيقونة صالون بومليك مباشرة كتطبيق سريع على جهازك.',
          fr: 'Confirmez sur « Installer » pour lancer Salon Boumlik comme une application rapide.',
          amz: 'ⵙⵏⵜⵎ ⵙ « Install » ⵉ ⵓⵙⵎⴷ.',
          en: 'Confirm “Install” to add the Salon Boumlik icon directly on your device.',
          es: 'Confirma en “Instalar” para acceder directamente desde tu pantalla.',
        }),
    iosInAppWarning: pickLang(lang, {
      ar: 'أنت تتصفح حالياً من داخل تطبيق (واتساب/إنستغرام/Chrome). على الآيفون، افتح الموقع أولاً في متصفح Safari ليظهر خيار «إضافة إلى الشاشة الرئيسية».',
      fr: 'Vous êtes actuellement hors de Safari (WhatsApp, Instagram ou Chrome). Sur iPhone, ouvrez d’abord le lien dans Safari pour voir « Sur l’écran d’accueil ».',
      amz: 'ⵜⵍⵍⵉⴷ ⴷⴰ ⴱⵕⵕⴰ ⵏ Safari (WhatsApp/Instagram/Chrome). ⵕⵥⵎ ⴰⵙⵖⵏ ⴳ Safari ⴰⵎⵣⵡⴰⵔⵓ.',
      en: 'You are currently in Chrome or an in-app browser (WhatsApp/Instagram). On iPhone, open this link in Safari first to install.',
      es: 'Estás en Chrome o dentro de otra app (WhatsApp/Instagram). En iPhone, abre primero este enlace en Safari para instalar.',
    }),
    copyLinkBtn: copiedUrl
      ? pickLang(lang, {
          ar: 'تم نسخ الرابط ✓ افتحه في Safari',
          fr: 'Lien copié ✓ Ouvrir dans Safari',
          amz: 'ⵉⵜⵜⵓⵏⵖⵍ ⵓⵙⵖⵏ ✓',
          en: 'Link copied ✓ Open in Safari',
          es: 'Enlace copiado ✓ Abrir en Safari',
        })
      : pickLang(lang, {
          ar: 'نسخ الرابط لفتحه في Safari',
          fr: 'Copier le lien pour Safari',
          amz: 'ⵏⵖⵍ ⴰⵙⵖⵏ ⵉ Safari',
          en: 'Copy link for Safari',
          es: 'Copiar enlace para Safari',
        }),
    browserHint: pickLang(lang, {
      ar: 'ملاحظة: إذا فتحت الرابط من داخل WhatsApp أو Instagram، اختر «الفتح في Chrome / المتصفح» أولاً لتثبيت التطبيق.',
      fr: 'Astuce : si vous avez ouvert ce lien depuis WhatsApp ou Instagram, ouvrez-le dans Chrome / votre navigateur pour installer l’application.',
      amz: 'ⵜⴰⵎⴰⵜⴰⵔⵜ: ⵉⵖ ⵜⵍⵍⵉⴷ ⴳ WhatsApp ⵏⵖ Instagram, ⵕⵥⵎ ⴰⵙⵖⵏ ⴳ Chrome ⴰⵎⵣⵡⴰⵔⵓ.',
      en: 'Tip: If opened inside WhatsApp or Instagram, choose “Open in Browser / Chrome” first to install.',
      es: 'Consejo: si abriste el enlace desde WhatsApp o Instagram, elige “Abrir en Chrome / navegador” primero.',
    }),
    gotIt: pickLang(lang, {
      ar: 'فهمت',
      fr: 'Compris',
      amz: 'ⵔⵎⵙⵖ',
      en: 'Got it',
      es: 'Entendido',
    }),
    closeAria: pickLang(lang, {
      ar: 'إغلاق',
      fr: 'Fermer',
      amz: 'ⵇⵇⵏ',
      en: 'Close',
      es: 'Cerrar',
    }),
  };

  const handleClick = async () => {
    if (isInstallable) {
      await promptInstall();
      return;
    }
    setShowInstallGuide(true);
  };

  const showSafariSwitchHint = isIOS && (isIOSInAppBrowser || isIOSNonSafari || !isIOSSafari);

  return (
    <>
      {variant === 'navbar' ? (
        <button
          type="button"
          onClick={handleClick}
          aria-label={labels.installFull}
          title={labels.installFull}
          className="min-h-[34px] min-w-[34px] sm:min-h-[38px] px-2 sm:px-3 py-1.5 rounded-xl bg-amber-50 hover:bg-amber-100 dark:bg-amber-500/15 dark:hover:bg-amber-500/25 border border-amber-300 dark:border-amber-500/40 text-amber-900 dark:text-amber-300 text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 shadow-2xs active:scale-95"
        >
          <Download className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400 flex-shrink-0" />
          <span className="hidden sm:inline">{labels.installShort}</span>
        </button>
      ) : (
        <button
          type="button"
          onClick={handleClick}
          className="w-full min-h-[42px] py-2.5 px-3.5 rounded-xl bg-amber-50 hover:bg-amber-100 dark:bg-amber-500/15 dark:hover:bg-amber-500/25 border border-amber-300 dark:border-amber-500/40 text-amber-900 dark:text-amber-300 font-bold text-xs flex items-center justify-center gap-2 transition-colors cursor-pointer"
        >
          <Smartphone className="w-4 h-4 text-amber-700 dark:text-amber-400 flex-shrink-0" />
          <span>{labels.installFull}</span>
        </button>
      )}

      {showInstallGuide && (
        <ModalPortal>
          <div
            className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center p-0 sm:p-4 sb-modal-backdrop"
            role="dialog"
            aria-modal="true"
            aria-labelledby="pwa-install-guide-heading"
            onClick={() => setShowInstallGuide(false)}
          >
            <div
              dir={isRtl ? 'rtl' : 'ltr'}
              onClick={(e) => e.stopPropagation()}
              className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl bg-white dark:bg-[#13151B] border border-stone-200 dark:border-zinc-800 p-5 sm:p-6 space-y-4 shadow-2xl text-slate-900 dark:text-white max-h-[90vh] overflow-y-auto"
            >
              <div className="flex items-start justify-between gap-3 border-b border-stone-200 dark:border-zinc-800 pb-3.5">
                <div className="flex items-center gap-2.5 min-w-0">
                  <img
                    src="/apple-touch-icon.png"
                    alt="Salon Boumlik"
                    className="w-10 h-10 rounded-xl border border-amber-200 dark:border-amber-500/35 shadow-2xs shrink-0 object-cover"
                  />
                  <div className="min-w-0">
                    <h3 id="pwa-install-guide-heading" className="font-black text-sm leading-snug">
                      {labels.modalTitle}
                    </h3>
                    <p className="text-[11px] text-stone-500 dark:text-zinc-400 mt-0.5 leading-snug">
                      {labels.modalSubtitle}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setShowInstallGuide(false)}
                  aria-label={labels.closeAria}
                  className="min-w-[36px] min-h-[36px] p-1.5 rounded-xl text-stone-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white hover:bg-stone-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer flex items-center justify-center flex-shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {showSafariSwitchHint && (
                <div className="p-3 rounded-2xl bg-sky-50 dark:bg-sky-950/35 border border-sky-200 dark:border-sky-500/35 space-y-2 text-[11px] text-sky-950 dark:text-sky-200">
                  <div className="flex items-start gap-2 leading-relaxed font-semibold">
                    <Compass className="w-4 h-4 text-sky-700 dark:text-sky-400 flex-shrink-0 mt-0.5" />
                    <span>{labels.iosInAppWarning}</span>
                  </div>
                  <button
                    type="button"
                    onClick={handleCopyUrlForSafari}
                    className="w-full py-1.5 px-3 rounded-xl bg-white dark:bg-zinc-900 border border-sky-300 dark:border-sky-500/40 text-sky-800 dark:text-sky-300 font-black text-[11px] inline-flex items-center justify-center gap-1.5 hover:bg-sky-100/60 dark:hover:bg-sky-900/40 cursor-pointer"
                  >
                    {copiedUrl ? (
                      <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    <span>{labels.copyLinkBtn}</span>
                  </button>
                </div>
              )}

              <ol className="space-y-2.5 text-xs">
                <li className="flex items-start gap-3 p-3 rounded-2xl bg-stone-50 dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800">
                  <span className="w-6 h-6 rounded-lg bg-blue-600 text-white font-black text-[11px] flex items-center justify-center flex-shrink-0">
                    1
                  </span>
                  <div className="flex items-center justify-between gap-2 flex-1 min-w-0">
                    <span className="text-slate-800 dark:text-zinc-200 font-semibold leading-relaxed">
                      {labels.step1}
                    </span>
                    {isIOS ? (
                      <Share className="w-4 h-4 text-blue-600 dark:text-blue-400 flex-shrink-0" />
                    ) : (
                      <MoreVertical className="w-4 h-4 text-blue-600 dark:text-blue-400 flex-shrink-0" />
                    )}
                  </div>
                </li>

                <li className="flex items-start gap-3 p-3 rounded-2xl bg-stone-50 dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800">
                  <span className="w-6 h-6 rounded-lg bg-amber-600 text-white font-black text-[11px] flex items-center justify-center flex-shrink-0">
                    2
                  </span>
                  <div className="flex items-center justify-between gap-2 flex-1 min-w-0">
                    <span className="text-slate-800 dark:text-zinc-200 font-semibold leading-relaxed">
                      {labels.step2}
                    </span>
                    <PlusSquare className="w-4 h-4 text-amber-700 dark:text-amber-400 flex-shrink-0" />
                  </div>
                </li>

                <li className="flex items-start gap-3 p-3 rounded-2xl bg-stone-50 dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800">
                  <span className="w-6 h-6 rounded-lg bg-emerald-600 text-white font-black text-[11px] flex items-center justify-center flex-shrink-0">
                    3
                  </span>
                  <div className="flex items-center justify-between gap-2 flex-1 min-w-0">
                    <span className="text-slate-800 dark:text-zinc-200 font-semibold leading-relaxed">
                      {labels.step3}
                    </span>
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 flex-shrink-0" />
                  </div>
                </li>
              </ol>

              {!isIOS && (
                <div className="flex items-start gap-2 p-3 rounded-xl bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30 text-[11px] text-amber-900 dark:text-amber-200 leading-relaxed">
                  <Compass className="w-4 h-4 text-amber-700 dark:text-amber-400 flex-shrink-0 mt-0.5" />
                  <span>{labels.browserHint}</span>
                </div>
              )}

              <button
                type="button"
                onClick={() => setShowInstallGuide(false)}
                className="w-full min-h-[44px] py-2.5 px-4 rounded-xl bg-amber-600 hover:bg-amber-500 text-white font-black text-xs transition-colors cursor-pointer shadow-xs"
              >
                {labels.gotIt}
              </button>
            </div>
          </div>
        </ModalPortal>
      )}
    </>
  );
};
