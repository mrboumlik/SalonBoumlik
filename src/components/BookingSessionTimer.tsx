import React from 'react';
import { Clock, RotateCw } from 'lucide-react';
import { Language } from '../types';
import { pickLang } from '../utils/i18n';

interface BookingSessionTimerProps {
  secondsLeft: number;
  totalSeconds: number;
  lang: Language;
  onManualRefresh?: () => void;
}

export const BookingSessionTimer: React.FC<BookingSessionTimerProps> = ({
  secondsLeft,
  totalSeconds,
  lang,
  onManualRefresh,
}) => {
  const safeSeconds = Math.max(0, Math.min(totalSeconds, Math.floor(secondsLeft)));
  const minutes = Math.floor(safeSeconds / 60);
  const seconds = safeSeconds % 60;
  const formattedTime = `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
  const isWarning = safeSeconds <= 60;

  const tooltipText = pickLang(lang, {
    ar: `مدة جلسة الحجز المتبقية قبل التحديث التلقائي للمواعيد (${formattedTime}) — اضغط للتجديد`,
    fr: `Temps restant avant l’actualisation automatique de la session (${formattedTime}) — cliquer pour prolonger`,
    amz: `ⴰⴽⵓⴷ ⵉⵇⵇⵉⵎⵏ ⴷⴰⵜ ⵓⵙⵎⴰⵢⵏⵓ ⴰⵡⵓⵔⵎⴰⵏ (${formattedTime}) — ⴰⴷⵔ ⵉ ⵓⵙⵎⴰⵢⵏⵓ`,
    en: `Time remaining before session auto-refresh (${formattedTime}) — tap to extend`,
    es: `Tiempo restante antes de la actualización automática (${formattedTime}) — pulsa para renovar`,
    zh: `距预约会话自动刷新剩余时间 (${formattedTime}) — 点击延长`,
    pt: `Tempo restante antes da atualização automática (${formattedTime}) — toque para prolongar`,
    de: `Verbleibende Zeit bis zur automatischen Aktualisierung (${formattedTime}) — zum Verlängern tippen`,
    hi: `सत्र ऑटो-रीफ़्रेश होने में शेष समय (${formattedTime}) — बढ़ाने के लिए टैप करें`,
  });

  const shortLabel = pickLang(lang, {
    ar: 'الجلسة',
    fr: 'Session',
    amz: 'ⴰⴽⵓⴷ',
    en: 'Session',
    es: 'Sesión',
    zh: '会话',
    pt: 'Sessão',
    de: 'Sitzung',
    hi: 'सत्र',
  });

  return (
    <button
      type="button"
      onClick={onManualRefresh}
      title={tooltipText}
      aria-label={tooltipText}
      dir="ltr"
      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg border text-[10.5px] font-bold transition-colors cursor-pointer select-none ${
        isWarning
          ? 'bg-amber-50 dark:bg-amber-500/15 border-amber-300 dark:border-amber-500/40 text-amber-800 dark:text-amber-300'
          : 'bg-stone-100 dark:bg-zinc-800/80 border-stone-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300 hover:bg-stone-200/70 dark:hover:bg-zinc-700/70'
      }`}
    >
      <Clock className={`w-3 h-3 flex-shrink-0 ${isWarning ? 'text-amber-600 dark:text-amber-400' : 'text-zinc-500 dark:text-zinc-400'}`} />
      <span className="hidden sm:inline font-semibold">{shortLabel}</span>
      <span className="font-mono font-extrabold tabular-nums">{formattedTime}</span>
      {onManualRefresh && (
        <RotateCw className="w-2.5 h-2.5 opacity-65 flex-shrink-0" />
      )}
    </button>
  );
};
