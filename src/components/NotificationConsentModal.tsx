import React, { useState } from 'react';
import { BellRing, CheckCircle2, ShieldCheck, X } from 'lucide-react';
import { Language } from '../types';
import { requestResilientClientNotifications } from '../utils/webPushClient';
import { showToast } from '../utils/notifications';
import { pickLang } from '../utils/i18n';
import { ModalPortal } from './ModalPortal';

interface NotificationConsentModalProps {
  isOpen: boolean;
  ticketNumber: string;
  clientName: string;
  clientPhone: string;
  lang: Language;
  onClose: () => void;
  onSubscribed?: (granted: boolean) => void;
}

export const NotificationConsentModal: React.FC<NotificationConsentModalProps> = ({
  isOpen,
  ticketNumber,
  clientName,
  clientPhone,
  lang,
  onClose,
  onSubscribed,
}) => {
  const [isProcessing, setIsProcessing] = useState(false);

  if (!isOpen) return null;

  const ui = {
    ticketBadge: pickLang(lang, {
      ar: `تم إصدار تذكرتك ${ticketNumber} بنجاح`,
      fr: `Ticket ${ticketNumber} généré`,
      amz: `ⴰⵜⵉⴽⵉ ${ticketNumber} ⵉⵜⵜⵓⵙⴽⵔ`,
      en: `Ticket ${ticketNumber} Generated`,
      es: `Ticket ${ticketNumber} generado`,
      zh: `预约凭据 ${ticketNumber} 已生成`,
      pt: `Bilhete ${ticketNumber} gerado`,
      de: `Ticket ${ticketNumber} erstellt`,
      hi: `टिकट ${ticketNumber} बन गया`,
    }),
    title: pickLang(lang, {
      ar: 'تفعيل إشعارات موافقة الحلاق',
      fr: 'Alertes d’approbation du barbier',
      amz: 'ⵉⵏⵖⵎⵉⵙⵏ ⵏ ⵓⵙⵏⵜⵎ ⵏ ⵓⵎⴽⵕⴰⴹ',
      en: 'Barber Approval Alerts',
      es: 'Alertas de aprobación del barbero',
      zh: '理发师确认通知',
      pt: 'Alertas de aprovação do barbeiro',
      de: 'Bestätigungsbenachrichtigungen',
      hi: 'नाई की स्वीकृति अलर्ट',
    }),
    description: pickLang(lang, {
      ar: 'فعّل الإشعارات ليصلك تنبيه فوري عند موافقة الحلاق على موعدك.',
      fr: 'Autorisez les notifications pour être informé dès la validation du barbier.',
      amz: 'ⵙⵙⵉⵔⴳ ⵉⵏⵖⵎⵉⵙⵏ ⴰⴼⴰⴷ ⴰⴷ ⵜⴰⵎⵥⴷ ⴰⵙⵏⵜⵎ ⵏ ⵓⵎⴽⵕⴰⴹ.',
      en: 'Allow alerts to get notified instantly when the barber approves your booking.',
      es: 'Permite las notificaciones para recibir aviso cuando el barbero apruebe tu cita.',
      zh: '开启通知以便在理发师确认您的预约时第一时间收到提醒。',
      pt: 'Permita notificações para ser avisado assim que o barbeiro aprovar a sua reserva.',
      de: 'Aktivieren Sie Benachrichtigungen, um sofort informiert zu werden, wenn der Barbier bestätigt.',
      hi: 'नाई द्वारा आपकी बुकिंग स्वीकृत होते ही तुरंत सूचना पाने के लिए अलर्ट चालू करें।',
    }),
    bullet1: pickLang(lang, {
      ar: 'تنبيه فوري فور قبول الحلاق لطلبك',
      fr: 'Alerte immédiate dès l’accord du barbier',
      amz: 'ⴰⵏⵖⵎⵉⵙ ⵓⵙⵔⵉⴷ ⵖⴼ ⵓⵙⵏⵜⵎ ⵏ ⵓⵎⴽⵕⴰⴹ',
      en: 'Instant alert as soon as your barber approves',
      es: 'Aviso inmediato cuando apruebe tu barbero',
      zh: '理发师确认后立即推送提醒',
      pt: 'Alerta imediato assim que o barbeiro aprovar',
      de: 'Sofortige Meldung nach Freigabe durch den Barbier',
      hi: 'नाई के स्वीकृत करते ही तुरंत अलर्ट',
    }),
    bullet2: pickLang(lang, {
      ar: 'متابعة التذكرة الحية تبقى متوفرة دائماً داخل هذه الصفحة',
      fr: 'Le suivi en direct du ticket reste actif sur cette page',
      amz: 'ⴰⴹⴼⴼⵓⵕ ⵓⵙⵔⵉⴷ ⵏ ⵜⴼⵔⴽⵉⵜ ⵉⵅⴷⴷⵎ ⴷⴰ',
      en: 'Live ticket tracking remains active inside this page',
      es: 'El seguimiento en vivo del ticket sigue activo aquí',
      zh: '页面内的实时预约状态跟踪始终可用',
      pt: 'O acompanhamento em tempo real continua ativo nesta página',
      de: 'Live-Ticketverfolgung bleibt direkt auf dieser Seite aktiv',
      hi: 'लाइव टिकट ट्रैकिंग इस पेज पर हमेशा सक्रिय रहती है',
    }),
    laterBtn: pickLang(lang, {
      ar: 'لاحقاً',
      fr: 'Plus tard',
      amz: 'ⴰⵔ ⴷⴼⴼⵉⵔ',
      en: 'Later',
      es: 'Más tarde',
      zh: '稍后',
      pt: 'Mais tarde',
      de: 'Später',
      hi: 'बाद में',
    }),
    allowBtn: pickLang(lang, {
      ar: 'تفعيل الإشعارات',
      fr: 'Activer',
      amz: 'ⵕⵥⵎ',
      en: 'Enable',
      es: 'Activar',
      zh: '开启通知',
      pt: 'Ativar',
      de: 'Aktivieren',
      hi: 'सक्षम करें',
    }),
    toastSuccessTitle: pickLang(lang, {
      ar: 'تم تفعيل الإشعارات بنجاح ✓',
      fr: 'Notifications activées ✓',
      amz: 'ⵉⵏⵖⵎⵉⵙⵏ ⵕⵥⵎⵏ ✓',
      en: 'Notifications Enabled ✓',
      es: 'Notificaciones activadas ✓',
      zh: '通知已成功开启 ✓',
      pt: 'Notificações ativadas ✓',
      de: 'Benachrichtigungen aktiviert ✓',
      hi: 'सूचनाएं सक्षम हो गईं ✓',
    }),
    toastSuccessBody: pickLang(lang, {
      ar: `سيصلك إشعار فوري عند موافقة الحلاق على تذكرتك (${ticketNumber}).`,
      fr: `Vous recevrez une alerte dès la validation de votre ticket ${ticketNumber}.`,
      amz: `ⴰⴷ ⵜⴰⵎⵥⴷ ⴰⵏⵖⵎⵉⵙ ⵉ ⵓⵜⵉⴽⵉ ${ticketNumber}.`,
      en: `You will receive an instant alert when ticket ${ticketNumber} is approved.`,
      es: `Recibirás un aviso cuando se apruebe el ticket ${ticketNumber}.`,
      zh: `理发师确认您的凭据 (${ticketNumber}) 后，您将立即收到提醒。`,
      pt: `Receberá um alerta assim que o bilhete ${ticketNumber} for aprovado.`,
      de: `Sie erhalten eine Sofortmeldung, sobald Ticket ${ticketNumber} bestätigt wird.`,
      hi: `टिकट ${ticketNumber} स्वीकृत होते ही आपको तुरंत सूचना मिलेगी।`,
    }),
    toastBlockedTitle: pickLang(lang, {
      ar: 'التتبع المباشر شغال داخل الصفحة',
      fr: 'Suivi en direct actif sur cette page',
      amz: 'ⴰⴹⴼⴼⵓⵕ ⵓⵙⵔⵉⴷ ⵉⵅⴷⴷⵎ ⴷⴰ',
      en: 'Live Tracking Active Here',
      es: 'Seguimiento en vivo activo',
      zh: '页面内实时跟踪已启用',
      pt: 'Acompanhamento em direto ativo aqui',
      de: 'Live-Tracking hier aktiv',
      hi: 'लाइव ट्रैकिंग यहाँ सक्रिय है',
    }),
    toastBlockedBody: pickLang(lang, {
      ar: 'يمكنك متابعة حالة حجزك مباشرة من التذكرة في أي وقت.',
      fr: 'Vous pouvez suivre le statut de votre rendez-vous directement ici.',
      amz: 'ⵜⵥⴹⴰⵕⴷ ⴰⴷ ⵜⴹⴼⵕⴷ ⴰⴷⴷⴰⴷ ⵏ ⵜⴼⵔⴽⵉⵜ ⵏⵏⴽ ⴷⴰ.',
      en: 'You can follow your booking status live right on your ticket.',
      es: 'Puedes seguir el estado de tu cita en vivo directamente aquí.',
      zh: '您可以随时在预约凭据页面直接查看实时状态。',
      pt: 'Pode acompanhar o estado da sua reserva em direto no próprio bilhete.',
      de: 'Sie können Ihren Buchungsstatus jederzeit direkt auf dem Ticket verfolgen.',
      hi: 'आप कभी भी अपने टिकट पर लाइव बुकिंग स्थिति देख सकते हैं।',
    }),
  };

  const handleAllowClick = async () => {
    if (isProcessing) return;
    setIsProcessing(true);
    try {
      const result = await requestResilientClientNotifications({
        clientPhone,
        clientName,
        lang,
        allowPrompt: true,
      });

      if (result.granted) {
        showToast(ui.toastSuccessTitle, ui.toastSuccessBody, 'success');
        onSubscribed?.(true);
      } else {
        showToast(ui.toastBlockedTitle, ui.toastBlockedBody, 'warning');
        onSubscribed?.(false);
      }
      onClose();
    } catch (err) {
      console.warn('Notification consent flow error:', err);
      onSubscribed?.(false);
      onClose();
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <ModalPortal>
      <div
        className="fixed inset-0 z-[110] flex items-center justify-center p-4 sb-modal-backdrop animate-in fade-in duration-200"
        role="dialog"
        aria-modal="true"
        aria-labelledby="notif-consent-title"
      >
        <div className="relative w-full max-w-md rounded-3xl bg-white dark:bg-[#11141D] border border-amber-300 dark:border-amber-500/45 shadow-2xl overflow-hidden text-slate-900 dark:text-white">
          <div className="h-1.5 w-full bg-gradient-to-r from-amber-500 via-emerald-500 to-amber-500" />

          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="absolute top-4 right-4 rtl:right-auto rtl:left-4 p-1.5 rounded-lg text-stone-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white hover:bg-stone-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>

          <div className="p-6 space-y-5 text-center">
            <div className="mx-auto w-14 h-14 rounded-2xl bg-amber-500/15 border border-amber-400/40 flex items-center justify-center text-amber-600 dark:text-amber-400 shadow-lg shadow-amber-500/10">
              <BellRing className="w-7 h-7" />
            </div>

            <div className="space-y-2">
              <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-[11px] font-bold">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                <span>{ui.ticketBadge}</span>
              </div>

              <h3
                id="notif-consent-title"
                className="text-base sm:text-lg font-black text-slate-900 dark:text-white leading-snug pt-1"
              >
                {ui.title}
              </h3>

              <p className="text-xs sm:text-sm text-stone-600 dark:text-zinc-200 leading-relaxed font-medium">
                {ui.description}
              </p>
            </div>

            <div className="p-3 rounded-2xl bg-stone-50 dark:bg-[#171B26] border border-stone-200 dark:border-zinc-800 text-[11px] text-stone-700 dark:text-zinc-300 space-y-1.5 text-start">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 flex-shrink-0" />
                <span>{ui.bullet1}</span>
              </div>
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 flex-shrink-0" />
                <span>{ui.bullet2}</span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5 pt-1">
              <button
                type="button"
                onClick={onClose}
                disabled={isProcessing}
                className="py-3 px-4 rounded-xl bg-stone-100 hover:bg-stone-200 dark:bg-zinc-900 dark:hover:bg-zinc-800 border border-stone-200 dark:border-zinc-700 text-slate-700 dark:text-zinc-300 font-bold text-xs sm:text-sm transition-colors cursor-pointer disabled:opacity-50"
              >
                {ui.laterBtn}
              </button>

              <button
                type="button"
                onClick={handleAllowClick}
                disabled={isProcessing}
                className="py-3 px-4 rounded-xl bg-gradient-to-r from-amber-500 to-amber-400 hover:from-amber-400 hover:to-amber-300 text-black font-black text-xs sm:text-sm shadow-lg shadow-amber-500/20 flex items-center justify-center gap-1.5 transition-all cursor-pointer disabled:opacity-60"
              >
                <BellRing className="w-4 h-4 text-black" />
                <span>{isProcessing ? '...' : ui.allowBtn}</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </ModalPortal>
  );
};
