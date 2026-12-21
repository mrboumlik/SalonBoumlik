import React from 'react';
import { Clock } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { pickLang } from '../utils/i18n';
import {
  TimeFormatMode,
  formatDateTimeDMY,
  useTimeFormatMode,
} from '../utils/dateFormat';

interface TimeFormatToggleProps {
  compact?: boolean;
}

export const TimeFormatToggle: React.FC<TimeFormatToggleProps> = ({ compact = false }) => {
  const { lang } = useLanguage();
  const [mode, setMode] = useTimeFormatMode();
  const previewSample = formatDateTimeDMY('2026-12-20T23:37:00+01:00', mode);

  const handleSelect = (next: TimeFormatMode) => {
    setMode(next);
  };

  if (compact) {
    return (
      <div className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-stone-100 dark:bg-zinc-900 border border-stone-200 dark:border-zinc-700 min-w-0">
        <Clock className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
        <span className="text-[11px] font-bold text-slate-700 dark:text-zinc-300 hidden sm:inline">
          {pickLang(lang, {
            ar: 'نظام الوقت:',
            fr: 'Heure :',
            amz: 'ⴰⴽⵓⴷ:',
            en: 'Time:',
            es: 'Hora:',
            zh: '时间制：',
            pt: 'Hora:',
            de: 'Zeit:',
            hi: 'समय:',
          })}
        </span>
        <div className="inline-flex rounded-lg bg-white dark:bg-zinc-950 border border-stone-200 dark:border-zinc-800 p-0.5">
          <button
            type="button"
            onClick={() => handleSelect('24h')}
            className={`px-2 py-0.5 rounded-md text-[11px] font-black transition-colors cursor-pointer ${
              mode === '24h'
                ? 'bg-amber-600 text-white shadow-xs'
                : 'text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            24h
          </button>
          <button
            type="button"
            onClick={() => handleSelect('12h')}
            className={`px-2 py-0.5 rounded-md text-[11px] font-black transition-colors cursor-pointer ${
              mode === '12h'
                ? 'bg-amber-600 text-white shadow-xs'
                : 'text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            12h
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="p-3 rounded-xl bg-stone-50 dark:bg-zinc-900/80 border border-stone-200 dark:border-zinc-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 min-w-0">
      <div className="flex items-start gap-2.5 min-w-0">
        <span className="w-8 h-8 rounded-lg bg-amber-100 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-500/35 flex items-center justify-center text-amber-700 dark:text-amber-300 shrink-0">
          <Clock className="w-4 h-4" />
        </span>
        <div className="min-w-0">
          <div className="text-xs font-black text-slate-900 dark:text-white">
            {pickLang(lang, {
              ar: 'تنسيق عرض التاريخ والوقت (DD/MM/YYYY)',
              fr: 'Format d’affichage Date & Heure (DD/MM/YYYY)',
              amz: 'ⵜⴰⵍⵖⴰ ⵏ ⵓⵙⴰⴽⵓⴷ ⴷ ⵡⴰⴽⵓⴷ (DD/MM/YYYY)',
              en: 'Date & Time Display Format (DD/MM/YYYY)',
              es: 'Formato de Fecha y Hora (DD/MM/YYYY)',
              zh: '日期与时间显示格式 (DD/MM/YYYY)',
              pt: 'Formato de Data e Hora (DD/MM/YYYY)',
              de: 'Datums- & Zeitformat (DD/MM/YYYY)',
              hi: 'दिनांक और समय प्रारूप (DD/MM/YYYY)',
            })}
          </div>
          <div className="text-[11px] text-stone-600 dark:text-zinc-400 mt-0.5 flex flex-wrap items-center gap-1.5">
            <span>
              {pickLang(lang, {
                ar: 'معاينة فورية (محفوظ محلياً على هذا الجهاز):',
                fr: 'Aperçu immédiat (enregistré localement) :',
                amz: 'ⴰⵙⴽⵏ ⵓⵙⵔⵉⴷ:',
                en: 'Live preview (saved locally):',
                es: 'Vista previa (guardado local):',
                zh: '实时预览（本地保存）：',
                pt: 'Pré-visualização (salvo localmente):',
                de: 'Vorschau (lokal gespeichert):',
                hi: 'लाइव पूर्वावलोकन (स्थानीय रूप से सहेजा गया):',
              })}
            </span>
            <bdi
              dir="ltr"
              className="font-mono font-bold text-amber-700 dark:text-amber-300 bg-white dark:bg-zinc-950 px-1.5 py-0.5 rounded border border-stone-200 dark:border-zinc-700 tabular-nums"
            >
              {previewSample}
            </bdi>
          </div>
        </div>
      </div>

      <div className="inline-flex items-center rounded-xl bg-white dark:bg-zinc-950 border border-stone-200 dark:border-zinc-700 p-1 shrink-0 self-start sm:self-center">
        <button
          type="button"
          onClick={() => handleSelect('24h')}
          className={`min-h-[34px] px-3 py-1 rounded-lg text-xs font-black transition-colors cursor-pointer ${
            mode === '24h'
              ? 'bg-amber-600 text-white shadow-xs'
              : 'text-slate-700 dark:text-zinc-300 hover:bg-stone-100 dark:hover:bg-zinc-800'
          }`}
        >
          24h (23:37)
        </button>
        <button
          type="button"
          onClick={() => handleSelect('12h')}
          className={`min-h-[34px] px-3 py-1 rounded-lg text-xs font-black transition-colors cursor-pointer ${
            mode === '12h'
              ? 'bg-amber-600 text-white shadow-xs'
              : 'text-slate-700 dark:text-zinc-300 hover:bg-stone-100 dark:hover:bg-zinc-800'
          }`}
        >
          12h (11:37 PM)
        </button>
      </div>
    </div>
  );
};
