import React from 'react';
import { Banknote, CheckCircle2, Landmark } from 'lucide-react';
import { PaymentMethod } from '../types';
import { useLanguage } from '../context/LanguageContext';
import { pickLang } from '../utils/i18n';

interface PaymentMethodToggleProps {
  value: PaymentMethod;
  onChange: (next: PaymentMethod) => void;
  compact?: boolean;
  hideHelperNote?: boolean;
  className?: string;
}

export const PaymentMethodToggle: React.FC<PaymentMethodToggleProps> = ({
  value,
  onChange,
  compact = false,
  hideHelperNote = false,
  className = '',
}) => {
  const { lang } = useLanguage();
  const isOnline = value === 'online_bank';

  return (
    <div className={`space-y-1.5 ${className}`}>
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-black text-zinc-700 dark:text-zinc-300">
          {pickLang(lang, {
            ar: 'طريقة الأداء:',
            fr: 'Mode d’encaissement :',
            amz: 'ⵜⴰⵖⴰⵔⴰⵙⵜ ⵏ ⵓⴼⵔⴰ :',
            en: 'Payment Destination:',
            es: 'Método de cobro:',
            zh: '收款方式：',
            pt: 'Método de pagamento:',
            de: 'Zahlungsziel:',
            hi: 'भुगतान माध्यम:',
          })}
        </span>
        {isOnline && (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-sky-100 dark:bg-sky-500/20 border border-sky-300 dark:border-sky-500/40 text-sky-900 dark:text-sky-200 text-[10px] font-black">
            <Landmark className="w-3 h-3 shrink-0" />
            <span>
              {pickLang(lang, {
                ar: 'لكونط حسن البنكي',
                fr: 'Compte bancaire Hassan',
                amz: 'ⵍⴽⵓⵏⵟ ⵏ ⵃⴰⵙⴰⵏ',
                en: 'To Hassan Bank Account',
                es: 'A cuenta bancaria Hassan',
                zh: '转入 Hassan 银行账户',
                pt: 'Para conta bancária Hassan',
                de: 'Auf Hassans Bankkonto',
                hi: 'हसन के बैंक खाते में',
              })}
            </span>
          </span>
        )}
      </div>

      <div className="grid grid-cols-2 gap-1.5">
        <button
          type="button"
          onClick={() => onChange('cash')}
          aria-pressed={!isOnline}
          className={`${
            compact ? 'min-h-[34px] px-2.5 py-1.5 text-[11px]' : 'min-h-[40px] px-3 py-2 text-xs'
          } rounded-xl border-2 font-black flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
            !isOnline
              ? 'bg-emerald-50 dark:bg-emerald-500/20 border-emerald-500 text-emerald-900 dark:text-emerald-200 shadow-2xs'
              : 'bg-zinc-50 dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 hover:border-zinc-300 dark:hover:border-zinc-700'
          }`}
        >
          <Banknote className="w-4 h-4 shrink-0" />
          <span className="truncate">
            {pickLang(lang, {
              ar: 'نقداً / لاكيس',
              fr: 'Espèces / Caisse',
              amz: 'ⵉⴷⵔⵉⵎⵏ / ⵍⴰⴽⵉⵙ',
              en: 'Cash / Drawer',
              es: 'Efectivo / Caja',
              zh: '现金 / 钱箱',
              pt: 'Dinheiro / Caixa',
              de: 'Bar / Kasse',
              hi: 'नकद / गल्ला',
            })}
          </span>
        </button>

        <button
          type="button"
          onClick={() => onChange('online_bank')}
          aria-pressed={isOnline}
          className={`${
            compact ? 'min-h-[34px] px-2.5 py-1.5 text-[11px]' : 'min-h-[40px] px-3 py-2 text-xs'
          } rounded-xl border-2 font-black flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
            isOnline
              ? 'bg-sky-50 dark:bg-sky-500/20 border-sky-600 text-sky-950 dark:text-sky-100 shadow-sm'
              : 'bg-zinc-50 dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 hover:border-sky-300 dark:hover:border-sky-600/50'
          }`}
        >
          <Landmark className={`w-4 h-4 shrink-0 ${isOnline ? 'text-sky-600 dark:text-sky-300' : ''}`} />
          <span className="truncate">
            {pickLang(lang, {
              ar: 'أونلاين / الكونط',
              fr: 'En ligne / Compte',
              amz: 'ⴰⵏⵜⵉⵔⵏⵉⵜ / ⵍⴽⵓⵏⵟ',
              en: 'Online / Bank',
              es: 'En línea / Cuenta',
              zh: '线上 / 银行账户',
              pt: 'Online / Banco',
              de: 'Online / Bank',
              hi: 'ऑनलाइन / बैंक',
            })}
          </span>
        </button>
      </div>

      {isOnline && !hideHelperNote && (
        <div className="px-2.5 py-1.5 rounded-lg bg-sky-50 dark:bg-sky-950/40 border border-sky-200 dark:border-sky-500/35 text-[10px] font-bold text-sky-900 dark:text-sky-200 flex items-center gap-1.5">
          <CheckCircle2 className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400 shrink-0" />
          <span>
            {pickLang(lang, {
              ar: 'يتحسب للحلاق ✓ وما يدخلش للمجر (يمشي نيشان لكونط حسن) ✓',
              fr: 'Crédité au barbier ✓ et exclu du tiroir (vers compte Hassan) ✓',
              amz: 'ⵉⵜⵜⵓⵃⵙⴰⴱ ⵉ ⵓⵎⴽⵕⴰⴹ ✓ ⵓⵔ ⵉⵜⵜⴽⵛⵉⵎ ⵖⵔ ⵍⴰⴽⵉⵙ ✓',
              en: 'Credited to barber ✓ & excluded from cash drawer (direct to Hassan bank) ✓',
              es: 'Acreditado al barbero ✓ y excluido de la caja física (cuenta Hassan) ✓',
              zh: '计入理发师业绩 ✓ 且不计入现金钱箱（直入 Hassan 银行账户）✓',
              pt: 'Creditado ao barbeiro ✓ e excluído da caixa física (direto para conta Hassan) ✓',
              de: 'Dem Barbier gutgeschrieben ✓ & nicht in der Barkasse (direkt an Hassans Konto) ✓',
              hi: 'नाई के खाते में जुड़ेगा ✓ और नकद गल्ले में नहीं (सीधे हसन के बैंक खाते में) ✓',
            })}
          </span>
        </div>
      )}
    </div>
  );
};
