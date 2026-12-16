import React, { useState } from 'react';
import { BellOff, BellRing, RefreshCw, ShieldCheck, Smartphone } from 'lucide-react';
import { Language } from '../types';
import { pickLang } from '../utils/i18n';
import { playNotificationSound, showToast } from '../utils/notifications';
import {
  detectNotificationEnvironment,
  requestResilientClientNotifications,
  ResilientNotificationResult,
} from '../utils/webPushClient';

interface NotificationStatusBannerProps {
  lang: Language;
  clientPhone?: string;
  clientName?: string;
  notifResult: ResilientNotificationResult | null;
  onResultChange: (res: ResilientNotificationResult) => void;
  compact?: boolean;
}

export const NotificationStatusBanner: React.FC<NotificationStatusBannerProps> = ({
  lang,
  clientPhone,
  clientName,
  notifResult,
  onResultChange,
  compact = false,
}) => {
  const [retrying, setRetrying] = useState(false);

  const env = notifResult?.env || detectNotificationEnvironment();
  const isGranted =
    Boolean(notifResult?.granted) || env.permission === 'granted';

  const isDefault = env.supported && env.isSecureContext && env.permission === 'default';
  const canRetry = env.supported && env.isSecureContext;

  const getCalmTipText = (): string => {
    if (isDefault) {
      return pickLang(lang, {
        ar: 'فعّل الإشعارات ليصلك تنبيه فوري عند موافقة الحلاق. التتبع المباشر شغال هنا.',
        fr: 'Activez les alertes pour être informé dès l’accord du barbier. Le suivi en direct reste actif ici.',
        amz: 'ⵕⵥⵎ ⵉⵏⵖⵎⵉⵙⵏ ⴰⴼⴰⴷ ⴰⴷ ⵜⴰⵎⵥⴷ ⴰⵙⵏⵜⵎ ⵏ ⵓⵎⴽⵕⴰⴹ. ⴰⴹⴼⴼⵓⵕ ⵓⵙⵔⵉⴷ ⵉⵅⴷⴷⵎ ⴷⴰ.',
        en: 'Enable alerts to get notified as soon as the barber approves. Live tracking stays active here.',
        es: 'Activa las alertas para recibir aviso al aprobar el barbero. El seguimiento en vivo sigue activo aquí.',
        zh: '开启通知以在理发师确认时立即收到提醒。页面内实时跟踪始终开启。',
        pt: 'Ative os alertas para ser avisado assim que o barbeiro aprovar. O acompanhamento ao vivo continua ativo aqui.',
        de: 'Aktivieren Sie Hinweise für sofortige Infos nach Bestätigung. Live-Tracking bleibt hier aktiv.',
        hi: 'नाई के स्वीकृत करते ही तुरंत अलर्ट पाने के लिए सूचनाएं चालू करें। लाइव ट्रैकिंग यहाँ सक्रिय है।',
      });
    }

    if (env.isIos && !env.isStandalonePwa) {
      return pickLang(lang, {
        ar: 'أضف الموقع للشاشة الرئيسية للإشعارات — المتابعة المباشرة شغالة تلقائياً هنا.',
        fr: 'Ajoutez le site à l’écran d’accueil pour les alertes — le suivi en direct reste actif ici.',
        amz: 'ⵔⵏⵓ ⴰⵙⵉⵜ ⵉ ⵜⴼⵍⵡⵉⵜ ⵜⴰⵎⵣⵡⴰⵔⵓⵜ — ⴰⴹⴼⴼⵓⵕ ⵓⵙⵔⵉⴷ ⵉⵅⴷⴷⵎ ⴷⴰ.',
        en: 'Add to Home Screen for push alerts — live in-page tracking remains active here.',
        es: 'Añade a la pantalla de inicio para alertas — el seguimiento en vivo sigue activo aquí.',
        zh: '添加到主屏幕即可接收推送通知 — 页面内实时跟踪仍将自动运行。',
        pt: 'Adicione ao ecrã inicial para alertas — o acompanhamento ao vivo continua ativo aqui.',
        de: 'Für Push-Hinweise zum Startbildschirm hinzufügen — Live-Tracking bleibt hier aktiv.',
        hi: 'पुश अलर्ट के लिए होम स्क्रीन पर जोड़ें — पेज पर लाइव ट्रैकिंग सक्रिय रहेगी।',
      });
    }

    return pickLang(lang, {
      ar: 'متابعة حالة حجزك مباشرة متوفرة تلقائياً داخل هذه الصفحة.',
      fr: 'Le suivi en direct de votre réservation reste actif automatiquement sur cette page.',
      amz: 'ⴰⴹⴼⴼⵓⵕ ⵓⵙⵔⵉⴷ ⵏ ⵓⵙⵉⵀⵍ ⵏⵏⴽ ⵉⵅⴷⴷⵎ ⵜⴰⵖⴰⵡⵙⴰ ⴰⴷ ⴷⴰ.',
      en: 'Live booking status updates continue automatically inside this page.',
      es: 'Las actualizaciones en vivo de tu cita siguen activas aquí.',
      zh: '页面内将自动为您实时更新预约状态。',
      pt: 'As atualizações ao vivo da sua reserva continuam automaticamente nesta página.',
      de: 'Live-Statusaktualisierungen laufen automatisch auf dieser Seite weiter.',
      hi: 'इस पेज पर आपकी बुकिंग के लाइव अपडेट अपने आप जारी रहेंगे।',
    });
  };

  const handleRetry = async () => {
    if (retrying) return;
    setRetrying(true);
    try {
      const res = await requestResilientClientNotifications({
        clientPhone,
        clientName,
        lang,
        allowPrompt: true,
      });
      onResultChange(res);

      if (res.granted) {
        playNotificationSound();
        showToast(
          pickLang(lang, {
            ar: 'الإشعارات مفعّلة ✓',
            fr: 'Notifications activées ✓',
            amz: 'ⵉⵏⵖⵎⵉⵙⵏ ⵕⵥⵎⵏ ✓',
            en: 'Notifications Enabled ✓',
            es: 'Notificaciones activadas ✓',
            zh: '通知已开启 ✓',
            pt: 'Notificações ativadas ✓',
            de: 'Benachrichtigungen aktiv ✓',
            hi: 'सूचनाएं चालू ✓',
          }),
          pickLang(lang, {
            ar: 'سيصلك إشعار فوري عند موافقة الحلاق على موعدك.',
            fr: 'Vous recevrez une alerte dès la validation du barbier.',
            amz: 'ⴰⴷ ⵜⴰⵎⵥⴷ ⴰⵏⵖⵎⵉⵙ ⵓⵙⵔⵉⴷ ⵖⴼ ⵓⵙⵏⵜⵎ ⵏ ⵓⵎⴽⵕⴰⴹ.',
            en: 'You will receive an instant alert once the barber approves your booking.',
            es: 'Recibirás un aviso instantáneo cuando el barbero apruebe tu cita.',
            zh: '理发师确认您的预约后，您将立即收到提醒。',
            pt: 'Receberá um alerta assim que o barbeiro aprovar a sua reserva.',
            de: 'Sie erhalten sofort eine Nachricht, sobald Ihr Termin bestätigt wird.',
            hi: 'नाई द्वारा आपकी बुकिंग स्वीकृत होते ही आपको तुरंत सूचना मिलेगी।',
          }),
          'success'
        );
      } else {
        showToast(
          pickLang(lang, {
            ar: 'التتبع المباشر شغال داخل الصفحة',
            fr: 'Suivi en direct actif ici',
            amz: 'ⴰⴹⴼⴼⵓⵕ ⵓⵙⵔⵉⴷ ⵉⵅⴷⴷⵎ ⴷⴰ',
            en: 'Live Tracking Active Here',
            es: 'Seguimiento en vivo activo',
            zh: '页面内实时跟踪运行中',
            pt: 'Acompanhamento ativo aqui',
            de: 'Live-Tracking hier aktiv',
            hi: 'लाइव ट्रैकिंग यहाँ सक्रिय है',
          }),
          getCalmTipText(),
          'info'
        );
      }
    } finally {
      setRetrying(false);
    }
  };

  if (isGranted) {
    return (
      <div
        className={`rounded-xl bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/30 text-emerald-800 dark:text-emerald-300 ${
          compact ? 'px-3 py-2 flex items-center justify-between gap-2' : 'px-3.5 py-2.5 space-y-1 text-start'
        }`}
      >
        <div className="flex items-center gap-1.5 text-[11px] font-black">
          <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
          <span>
            {pickLang(lang, {
              ar: 'إشعارات موافقة الحلاق مفعّلة ✓',
              fr: 'Alertes d’approbation activées ✓',
              amz: 'ⵉⵏⵖⵎⵉⵙⵏ ⵏ ⵓⵙⵏⵜⵎ ⵕⵥⵎⵏ ✓',
              en: 'Approval Alerts Enabled ✓',
              es: 'Alertas de aprobación activadas ✓',
              zh: '理发师确认通知已开启 ✓',
              pt: 'Alertas de aprovação ativados ✓',
              de: 'Bestätigungshinweise aktiv ✓',
              hi: 'स्वीकृति अलर्ट चालू ✓',
            })}
          </span>
        </div>
        {!compact && (
          <p className="text-[10px] font-medium text-emerald-700/90 dark:text-emerald-300/90 leading-relaxed">
            {pickLang(lang, {
              ar: 'ستصلك إشعارات فورية فور موافقة الحلاق أو تعديل الموعد.',
              fr: 'Alertes en temps réel actives pour la validation du barbier et les mises à jour.',
              amz: 'ⴰⴷ ⵜⴰⵎⵥⴷ ⵉⵏⵖⵎⵉⵙⵏ ⵓⵙⵔⵉⴷⵏ ⵏ ⵓⵙⵏⵜⵎ ⵏ ⵓⵎⴽⵕⴰⴹ.',
              en: 'Real-time alerts are active for barber approval and schedule updates.',
              es: 'Alertas en tiempo real activas para aprobación del barbero y cambios.',
              zh: '理发师确认及日程变动将实时推送通知。',
              pt: 'Alertas em tempo real ativos para aprovação do barbeiro e alterações.',
              de: 'Echtzeithinweise für Terminbestätigung und Änderungen sind aktiv.',
              hi: 'नाई की स्वीकृति और समय अपडेट के लिए रीयल-टाइम अलर्ट सक्रिय हैं।',
            })}
          </p>
        )}
      </div>
    );
  }

  return (
    <div
      className={`rounded-xl bg-amber-50/85 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-500/35 text-amber-950 dark:text-amber-100 text-start ${
        compact ? 'p-2.5 space-y-1.5' : 'p-3 space-y-1.5'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-amber-900 dark:text-amber-200">
          {isDefault ? (
            <BellRing className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
          ) : (
            <BellOff className="w-3.5 h-3.5 text-stone-500 dark:text-zinc-400 shrink-0" />
          )}
          <span>
            {isDefault
              ? pickLang(lang, {
                  ar: 'تنبيهات موافقة الحلاق',
                  fr: 'Alertes de validation du barbier',
                  amz: 'ⵉⵏⵖⵎⵉⵙⵏ ⵏ ⵓⵎⴽⵕⴰⴹ',
                  en: 'Barber Approval Alerts',
                  es: 'Alertas de aprobación',
                  zh: '理发师确认通知',
                  pt: 'Alertas de aprovação',
                  de: 'Bestätigungshinweise',
                  hi: 'नाई की स्वीकृति अलर्ट',
                })
              : pickLang(lang, {
                  ar: 'الإشعارات غير مفعّلة',
                  fr: 'Notifications désactivées',
                  amz: 'ⵉⵏⵖⵎⵉⵙⵏ ⵓⵔ ⵕⵥⵉⵎⵏ',
                  en: 'Notifications Off',
                  es: 'Notificaciones desactivadas',
                  zh: '通知未开启',
                  pt: 'Notificações desativadas',
                  de: 'Benachrichtigungen aus',
                  hi: 'सूचनाएं बंद हैं',
                })}
          </span>
        </span>

        {canRetry && (
          <button
            type="button"
            onClick={handleRetry}
            disabled={retrying}
            className="px-2.5 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-black font-black text-[10px] inline-flex items-center gap-1 shadow-xs transition-colors cursor-pointer disabled:opacity-60"
          >
            {retrying ? (
              <RefreshCw className="w-3 h-3 animate-spin" />
            ) : (
              <BellRing className="w-3 h-3" />
            )}
            <span>
              {isDefault
                ? pickLang(lang, {
                    ar: 'تفعيل الإشعارات',
                    fr: 'Activer',
                    amz: 'ⵕⵥⵎ',
                    en: 'Enable Alerts',
                    es: 'Activar',
                    zh: '开启通知',
                    pt: 'Ativar alertas',
                    de: 'Aktivieren',
                    hi: 'अलर्ट चालू करें',
                  })
                : pickLang(lang, {
                    ar: 'إعادة المحاولة',
                    fr: 'Réessayer',
                    amz: 'ⴰⵍⵙ ⵜⵉⵔⵎⵉⵜ',
                    en: 'Retry',
                    es: 'Reintentar',
                    zh: '重试',
                    pt: 'Tentar novamente',
                    de: 'Erneut versuchen',
                    hi: 'पुनः प्रयास करें',
                  })}
            </span>
          </button>
        )}
      </div>

      <p className="text-[10px] leading-relaxed text-stone-600 dark:text-zinc-300 flex items-center gap-1.5">
        <Smartphone className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
        <span>{getCalmTipText()}</span>
      </p>
    </div>
  );
};
