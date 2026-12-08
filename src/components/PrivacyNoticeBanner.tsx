import React from 'react';
import { ShieldCheck } from 'lucide-react';
import { Language } from '../types';
import { pickLang } from '../utils/i18n';

interface PrivacyNoticeBannerProps {
  lang: Language;
  tone?: 'adaptive' | 'dark';
  compact?: boolean;
  className?: string;
}

export const PrivacyNoticeBanner: React.FC<PrivacyNoticeBannerProps> = ({
  lang,
  tone = 'adaptive',
  compact = false,
  className = '',
}) => {
  const isDarkModal = tone === 'dark';

  const containerClass = isDarkModal
    ? 'rounded-xl bg-zinc-900/90 border border-emerald-500/25 px-3 py-2.5 text-[11px] text-zinc-300'
    : 'rounded-xl bg-emerald-50/70 dark:bg-emerald-950/25 border border-emerald-200/80 dark:border-emerald-500/25 px-3 py-2.5 text-[11px] text-slate-700 dark:text-zinc-300';

  const titleClass = isDarkModal
    ? 'font-bold text-emerald-300'
    : 'font-bold text-emerald-900 dark:text-emerald-300';

  const bodyText = compact
    ? pickLang(lang, {
        ar: 'تُجمع بياناتك (الاسم ورقم الهاتف) لتنظيم المواعيد والتذكيرات ومتابعة سجل الزبون وفق مبادئ حماية المعطيات الشخصية (القانون 09-08)، مع قياس عام ومجهول لحركة الزوار عبر GTM وGoogle Analytics وVercel Analytics. يمكنك طلب تعديل أو حذف بياناتك مباشرة من إدارة الصالون.',
        fr: 'Vos coordonnées (nom, téléphone) servent uniquement à gérer vos rendez-vous et rappels selon les principes de protection des données (Loi 09-08), avec mesure d’audience anonymisée (GTM, Google Analytics, Vercel Analytics). Vous pouvez demander la rectification ou la suppression auprès du salon.',
        amz: 'ⵉⵙⴼⴽⴰ ⵏⵏⴽ (ⵉⵙⵎ ⴷ ⵓⵜⵉⵍⵉⴼⵓⵏ) ⵜⵜⵓⵙⵎⵔⴰⵙⵏ ⵖⴰⵙ ⵉ ⵓⵙⵏⵎⴰⵍⴰ ⵏ ⵉⵙⵉⵀⴰⵔⵏ ⴷ ⵉⵙⴽⵜⵉⵜⵏ ⵙ ⵓⵣⵔⴰⴽ ⵏ ⵓⵙⵍⴳⵏ 09-08, ⴷ ⵡⴰⴽⵜⴰⵍ ⴰⵎⴰⵜⴰⵢ ⵏ ⵉⵏⴱⴳⵉⵡⵏ (GTM/GA4/Vercel). ⵜⵣⵎⵔⴷ ⴰⴷ ⵜⵜⵔⴷ ⴰⵙⵏⴼⵍ ⵏⵖ ⴰⴽⴽⴰⵙ.',
        en: 'Your name and phone number are collected solely for booking coordination, reminders, and client record follow-up in line with Law 09-08 privacy principles, alongside anonymized traffic analytics (GTM, Google Analytics, Vercel Analytics). You may ask the salon anytime to correct or delete your data.',
        es: 'Tu nombre y teléfono se usan solo para coordinar citas y recordatorios según la Ley 09-08, junto con analítica anónima de visitas (GTM, Google Analytics, Vercel Analytics). Puedes solicitar su modificación o eliminación al salón.',
      })
    : pickLang(lang, {
        ar: 'نحترم خصوصية معطياتك الشخصية (بما ينسجم مع مبادئ القانون 09-08): يُستعمل الاسم ورقم الهاتف لتنظيم المواعيد وإرسال التذكيرات ومتابعة سجل زياراتك ورصيدك بالصالون فقط، ولا يُباع أو يُشارك مع جهات إعلانية. كما نستخدم قياساً عاماً ومجهولاً لحركة الزيارات (GTM-MM52NBXL وGoogle Analytics وVercel Analytics) لتحسين جودة الموقع بدون تضمين بياناتك الخاصة. يحق لك طلب الاطلاع على معطياتك أو تعديلها أو حذفها بالتواصل المباشر مع إدارة صالون بومليك.',
        fr: 'Protection des données (principes Loi 09-08) : votre nom et numéro servent exclusivement à organiser vos rendez-vous, rappels et suivi client au salon, sans jamais être revendus. Des statistiques anonymes de fréquentation (GTM-MM52NBXL, Google Analytics, Vercel Analytics) mesurent l’audience globale sans exposer vos données personnelles. Vous pouvez à tout moment demander l’accès, la rectification ou la suppression de vos données auprès du salon.',
        amz: 'ⴰⴼⵔⴰⴳ ⵏ ⵉⵙⴼⴽⴰ (ⴰⵙⵍⴳⵏ 09-08): ⵉⵙⵎ ⴷ ⵓⵜⵉⵍⵉⴼⵓⵏ ⵜⵜⵓⵙⵎⵔⴰⵙⵏ ⵖⴰⵙ ⵉ ⵉⵙⵉⵀⴰⵔⵏ ⴷ ⵓⴹⴼⴰⵕ ⴳ ⵓⵙⴰⵍⵓⵏ, ⵓⵔ ⵜⵜⵓⵣⵏⵣⴰⵏ. ⴰⵙⵉⴹⵏ ⴰⵎⴰⵜⴰⵢ ⵏ ⵉⵏⴱⴳⵉⵡⵏ (GTM-MM52NBXL, GA4, Vercel) ⵉⵙⵙⵏ ⴰⴱⵔⵉⴷ ⵏ ⵓⵙⵎⵔⵙ ⴱⵍⴰ ⵉⵙⴼⴽⴰ ⵓⵙⵍⵉⴳⵏ. ⵜⵣⵎⵔⴷ ⴰⴷ ⵜⵜⵔⴷ ⴰⵙⵏⴼⵍ ⵏⵖ ⴰⴽⴽⴰⵙ ⵙⴳ ⵜⵎⵙⵙⵓⴳⵓⵔⵜ.',
        en: 'Data Privacy Notice (Law 09-08 aligned): your name and phone number are used strictly for appointment scheduling, reminders, loyalty, and in-salon records—never sold to third parties. We also use anonymized visitor traffic analytics (GTM-MM52NBXL, Google Analytics GA4, Vercel Analytics) to understand overall site usage without collecting personal booking details. Contact Salon Boumlik anytime to access, correct, or delete your information.',
        es: 'Aviso de privacidad (principios Ley 09-08): tu nombre y teléfono se usan solo para citas, recordatorios y tu historial en el salón, sin venta a terceros. Usamos analítica anónima de visitas (GTM-MM52NBXL, Google Analytics y Vercel Analytics) sin exponer datos personales. Puedes solicitar corregir o borrar tus datos en el salón.',
      });

  const heading = pickLang(lang, {
    ar: 'حماية المعطيات الشخصية (القانون 09-08)',
    fr: 'Protection des données personnelles (Loi 09-08)',
    amz: 'ⴰⴼⵔⴰⴳ ⵏ ⵉⵙⴼⴽⴰ ⵓⵙⵍⵉⴳⵏ (ⴰⵙⵍⴳⵏ 09-08)',
    en: 'Personal Data Protection Notice (Law 09-08)',
    es: 'Protección de datos personales (Ley 09-08)',
  });

  return (
    <div className={`${containerClass} ${className}`.trim()}>
      <div className="flex items-start gap-2">
        <ShieldCheck
          className={`w-4 h-4 flex-shrink-0 mt-0.5 ${
            isDarkModal ? 'text-emerald-400' : 'text-emerald-700 dark:text-emerald-400'
          }`}
        />
        <div className="space-y-1 min-w-0 leading-relaxed">
          <div className={titleClass}>{heading}</div>
          <p className="opacity-95">{bodyText}</p>
        </div>
      </div>
    </div>
  );
};
