import React, { useId, useState } from 'react';
import { ChevronDown, ShieldCheck } from 'lucide-react';
import { Language } from '../types';
import { pickLang } from '../utils/i18n';

interface PrivacyNoticeBannerProps {
  lang: Language;
  tone?: 'adaptive' | 'dark';
  compact?: boolean;
  collapsible?: boolean;
  defaultExpanded?: boolean;
  className?: string;
}

export const PrivacyNoticeBanner: React.FC<PrivacyNoticeBannerProps> = ({
  lang,
  tone = 'adaptive',
  compact = false,
  collapsible = true,
  defaultExpanded = false,
  className = '',
}) => {
  const [expanded, setExpanded] = useState<boolean>(defaultExpanded);
  const panelId = useId();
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
        zh: '您的姓名和手机号仅用于依据第 09-08 号隐私法安排预约、发送提醒及客户档案跟进，同时我们通过 GTM、Google Analytics 和 Vercel Analytics 进行匿名访问统计。您可随时联系沙龙修改或删除数据。',
        pt: 'O seu nome e telefone são usados apenas para gerir marcações, lembretes e registo de cliente em conformidade com a Lei 09-08, além de estatísticas anónimas (GTM, Google Analytics, Vercel Analytics). Pode solicitar alteração ou eliminação junto do salão.',
        de: 'Ihr Name und Ihre Telefonnummer dienen ausschließlich der Terminkoordination, Erinnerung und Kundenbetreuung gemäß Gesetz 09-08, ergänzt durch anonymisierte Besucherstatistik (GTM, Google Analytics, Vercel Analytics). Sie können jederzeit Berichtigung oder Löschung verlangen.',
        hi: 'आपका नाम और फ़ोन नंबर केवल कानून 09-08 के अनुरूप बुकिंग, रिमाइंडर और ग्राहक रिकॉर्ड के लिए उपयोग किए जाते हैं, साथ में गुमनाम विज़िटर विश्लेषण (GTM, Google Analytics, Vercel Analytics) होता है। आप कभी भी डेटा संशोधन या हटाने का अनुरोध कर सकते हैं।',
      })
    : pickLang(lang, {
        ar: 'نحترم خصوصية معطياتك الشخصية (بما ينسجم مع مبادئ القانون 09-08): يُستعمل الاسم ورقم الهاتف لتنظيم المواعيد وإرسال التذكيرات ومتابعة سجل زياراتك ورصيدك بالصالون فقط، ولا يُباع أو يُشارك مع جهات إعلانية. كما نستخدم قياساً عاماً ومجهولاً لحركة الزيارات (GTM-MM52NBXL وGoogle Analytics وVercel Analytics) لتحسين جودة الموقع بدون تضمين بياناتك الخاصة. يحق لك طلب الاطلاع على معطياتك أو تعديلها أو حذفها بالتواصل المباشر مع إدارة صالون بومليك.',
        fr: 'Protection des données (principes Loi 09-08) : votre nom et numéro servent exclusivement à organiser vos rendez-vous, rappels et suivi client au salon, sans jamais être revendus. Des statistiques anonymes de fréquentation (GTM-MM52NBXL, Google Analytics, Vercel Analytics) mesurent l’audience globale sans exposer vos données personnelles. Vous pouvez à tout moment demander l’accès, la rectification ou la suppression de vos données auprès du salon.',
        amz: 'ⴰⴼⵔⴰⴳ ⵏ ⵉⵙⴼⴽⴰ (ⴰⵙⵍⴳⵏ 09-08): ⵉⵙⵎ ⴷ ⵓⵜⵉⵍⵉⴼⵓⵏ ⵜⵜⵓⵙⵎⵔⴰⵙⵏ ⵖⴰⵙ ⵉ ⵉⵙⵉⵀⴰⵔⵏ ⴷ ⵓⴹⴼⴰⵕ ⴳ ⵓⵙⴰⵍⵓⵏ, ⵓⵔ ⵜⵜⵓⵣⵏⵣⴰⵏ. ⴰⵙⵉⴹⵏ ⴰⵎⴰⵜⴰⵢ ⵏ ⵉⵏⴱⴳⵉⵡⵏ (GTM-MM52NBXL, GA4, Vercel) ⵉⵙⵙⵏ ⴰⴱⵔⵉⴷ ⵏ ⵓⵙⵎⵔⵙ ⴱⵍⴰ ⵉⵙⴼⴽⴰ ⵓⵙⵍⵉⴳⵏ. ⵜⵣⵎⵔⴷ ⴰⴷ ⵜⵜⵔⴷ ⴰⵙⵏⴼⵍ ⵏⵖ ⴰⴽⴽⴰⵙ ⵙⴳ ⵜⵎⵙⵙⵓⴳⵓⵔⵜ.',
        en: 'Data Privacy Notice (Law 09-08 aligned): your name and phone number are used strictly for appointment scheduling, reminders, loyalty, and in-salon records—never sold to third parties. We also use anonymized visitor traffic analytics (GTM-MM52NBXL, Google Analytics GA4, Vercel Analytics) to understand overall site usage without collecting personal booking details. Contact Salon Boumlik anytime to access, correct, or delete your information.',
        es: 'Aviso de privacidad (principios Ley 09-08): tu nombre y teléfono se usan solo para citas, recordatorios y tu historial en el salón, sin venta a terceros. Usamos analítica anónima de visitas (GTM-MM52NBXL, Google Analytics y Vercel Analytics) sin exponer datos personales. Puedes solicitar corregir o borrar tus datos en el salón.',
        zh: '个人数据隐私声明（符合第 09-08 号法律原则）：您的姓名和手机号仅用于预约安排、提醒、积分与店内记录，绝不向第三方出售。我们使用匿名流量分析（GTM-MM52NBXL、Google Analytics GA4、Vercel Analytics）优化体验，不会收集个人隐私。您可随时联系 Salon Boumlik 查询、更正或删除您的信息。',
        pt: 'Aviso de Privacidade (alinhado à Lei 09-08): o seu nome e telefone são usados estritamente para agendamentos, lembretes, fidelidade e registo no salão, nunca vendidos a terceiros. Utilizamos analítica anónima (GTM-MM52NBXL, Google Analytics GA4, Vercel Analytics) sem expor dados pessoais. Contacte o Salon Boumlik para aceder, corrigir ou apagar os seus dados.',
        de: 'Datenschutzhinweis (gemäß Gesetz 09-08): Ihr Name und Ihre Telefonnummer werden ausschließlich für Terminplanung, Erinnerungen, Treuepunkte und Salon-Einträge verwendet und niemals verkauft. Anonyme Nutzungsstatistiken (GTM-MM52NBXL, Google Analytics GA4, Vercel Analytics) erfassen keine persönlichen Buchungsdaten. Kontaktieren Sie Salon Boumlik jederzeit zur Auskunft, Berichtigung oder Löschung.',
        hi: 'डेटा गोपनीयता सूचना (कानून 09-08 के अनुरूप): आपका नाम और फ़ोन नंबर केवल अपॉइंटमेंट शेड्यूलिंग, रिमाइंडर, लॉयल्टी और सैलून रिकॉर्ड के लिए उपयोग होते हैं—कभी बेचे नहीं जाते। हम समग्र साइट उपयोग समझने के लिए गुमनाम ट्रैफ़िक विश्लेषण (GTM-MM52NBXL, GA4, Vercel Analytics) का उपयोग करते हैं। जानकारी देखने, सुधारने या हटाने के लिए कभी भी Salon Boumlik से संपर्क करें।',
      });

  const heading = pickLang(lang, {
    ar: 'حماية المعطيات الشخصية (القانون 09-08)',
    fr: 'Protection des données personnelles (Loi 09-08)',
    amz: 'ⴰⴼⵔⴰⴳ ⵏ ⵉⵙⴼⴽⴰ ⵓⵙⵍⵉⴳⵏ (ⴰⵙⵍⴳⵏ 09-08)',
    en: 'Personal Data Protection Notice (Law 09-08)',
    es: 'Protección de datos personales (Ley 09-08)',
    zh: '个人数据保护声明（第 09-08 号法律）',
    pt: 'Proteção de Dados Pessoais (Lei 09-08)',
    de: 'Datenschutzhinweis (Gesetz 09-08)',
    hi: 'व्यक्तिगत डेटा सुरक्षा सूचना (कानून 09-08)',
  });

  if (!collapsible) {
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
  }

  return (
    <div className={`${containerClass} ${className}`.trim()}>
      <button
        type="button"
        aria-expanded={expanded}
        aria-controls={panelId}
        onClick={() => setExpanded((prev) => !prev)}
        className="w-full flex items-center justify-between gap-2 text-start cursor-pointer"
      >
        <span className="flex items-center gap-2 min-w-0">
          <ShieldCheck
            className={`w-4 h-4 flex-shrink-0 ${
              isDarkModal ? 'text-emerald-400' : 'text-emerald-700 dark:text-emerald-400'
            }`}
          />
          <span className={`${titleClass} truncate`}>{heading}</span>
        </span>
        <ChevronDown
          className={`w-3.5 h-3.5 flex-shrink-0 transition-transform duration-200 ${
            expanded ? 'rotate-180' : ''
          } ${isDarkModal ? 'text-emerald-300' : 'text-emerald-700 dark:text-emerald-300'}`}
        />
      </button>

      {expanded && (
        <p id={panelId} className="mt-2 pt-2 border-t border-emerald-500/20 leading-relaxed opacity-95">
          {bodyText}
        </p>
      )}
    </div>
  );
};

