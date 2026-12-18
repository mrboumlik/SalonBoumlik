import React, { useEffect, useRef, useState } from 'react';
import { Check, Copy, QrCode, RefreshCw, X } from 'lucide-react';
import { Language } from '../types';
import {
  PaymentMethodConfig,
  resolveConfigText,
  useBookingAndTrackingConfig,
} from '../utils/bookingTrackingStore';
import { CIH_BANK_DETAILS, CIH_QR_IMAGE_SRC } from '../utils/cihReceipt';
import { pickLang } from '../utils/i18n';
import { forceHardRefreshAndClearCache, safeCopyToClipboard } from '../utils/safeBrowser';
import { CihBankLogo } from './CihBankLogo';
import { ModalPortal } from './ModalPortal';

interface CihBankTransferDetailsProps {
  lang: Language;
  compact?: boolean;
  method?: PaymentMethodConfig;
  showInstructions?: boolean;
  showQrInline?: boolean;
}

export const CihBankTransferDetails: React.FC<CihBankTransferDetailsProps> = ({
  lang,
  compact = false,
  method,
  showInstructions = false,
  showQrInline = false,
}) => {
  const config = useBookingAndTrackingConfig();
  const resolvedMethod =
    method ||
    config.paymentMethods.find((m) => m.id === 'cih_bank') ||
    config.paymentMethods.find((m) => m.visible);

  const effectiveHolderName =
    resolvedMethod?.holderName?.trim() || CIH_BANK_DETAILS.accountHolder;
  const effectiveAccountNumber =
    resolvedMethod?.accountNumber?.trim() || CIH_BANK_DETAILS.accountNumber;
  const effectiveQrImage =
    resolvedMethod?.qrImageUrl?.trim() ||
    (!resolvedMethod || resolvedMethod.id === 'cih_bank' ? CIH_QR_IMAGE_SRC : '');
  const effectiveMethodName = resolvedMethod
    ? resolveConfigText(resolvedMethod.name, lang, 'CIH Bank')
    : 'CIH Bank';
  const effectiveInstructions = resolvedMethod
    ? resolveConfigText(resolvedMethod.instructions, lang, '')
    : '';

  const [copiedHolderName, setCopiedHolderName] = useState(false);
  const [copiedAccountNumber, setCopiedAccountNumber] = useState(false);
  const [isQrModalOpen, setIsQrModalOpen] = useState(false);
  const [isHardRefreshing, setIsHardRefreshing] = useState(false);
  const holderTimerRef = useRef<number | null>(null);
  const accountTimerRef = useRef<number | null>(null);
  const isRtl = lang === 'ar';

  useEffect(() => {
    return () => {
      if (holderTimerRef.current !== null) window.clearTimeout(holderTimerRef.current);
      if (accountTimerRef.current !== null) window.clearTimeout(accountTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!isQrModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsQrModalOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isQrModalOpen]);

  const handleCopyHolderName = () => {
    void safeCopyToClipboard(effectiveHolderName);
    setCopiedHolderName(true);
    if (holderTimerRef.current !== null) window.clearTimeout(holderTimerRef.current);
    holderTimerRef.current = window.setTimeout(() => setCopiedHolderName(false), 2200);
  };

  const handleCopyAccountNumber = () => {
    void safeCopyToClipboard(effectiveAccountNumber);
    setCopiedAccountNumber(true);
    if (accountTimerRef.current !== null) window.clearTimeout(accountTimerRef.current);
    accountTimerRef.current = window.setTimeout(() => setCopiedAccountNumber(false), 2200);
  };

  const handleHardRefresh = () => {
    if (isHardRefreshing) return;
    setIsHardRefreshing(true);
    void forceHardRefreshAndClearCache();
  };

  const copyText = pickLang(lang, {
    ar: 'نسخ',
    fr: 'Copier',
    amz: 'ⵏⵖⵍ',
    en: 'Copy',
    es: 'Copiar',
    zh: '复制',
    pt: 'Copiar',
    de: 'Kopieren',
    hi: 'कॉपी',
  });

  const copiedText = pickLang(lang, {
    ar: 'تم النسخ ✓',
    fr: 'Copié ✓',
    amz: 'ⵉⵜⵜⵓⵏⵖⴰⵍ ✓',
    en: 'Copied ✓',
    es: 'Copiado ✓',
    zh: '已复制 ✓',
    pt: 'Copiado ✓',
    de: 'Kopiert ✓',
    hi: 'कॉपी हो गया ✓',
  });

  const holderLabel = pickLang(lang, {
    ar: 'صاحب الحساب :',
    fr: 'Titulaire :',
    amz: 'ⴱⴰⴱ ⵏ ⵓⵎⵉⴹⴰⵏ :',
    en: 'Account Holder :',
    es: 'Titular :',
    zh: '账户持有人：',
    pt: 'Titular da conta :',
    de: 'Kontoinhaber :',
    hi: 'खाताधारक :',
  });

  const accountLabel = pickLang(lang, {
    ar: 'رقم الحساب :',
    fr: 'N° Compte :',
    amz: 'ⵓⵟⵟⵓⵏ ⵏ ⵓⵎⵉⴹⴰⵏ :',
    en: 'Account Number :',
    es: 'N° Cuenta :',
    zh: '账号：',
    pt: 'N.º da conta :',
    de: 'Kontonummer :',
    hi: 'खाता संख्या :',
  });

  const renderDetailRows = (stacked = false) => (
    <div className="space-y-2.5 text-xs">
      {/* Account Holder Name Row */}
      {effectiveHolderName && (
        <div
          className={
            stacked
              ? 'space-y-1.5'
              : 'flex flex-wrap items-center justify-between gap-2'
          }
        >
          <span className="text-zinc-600 dark:text-zinc-400 font-semibold text-[11px] block">
            {holderLabel}
          </span>
          <div className="flex items-center justify-between gap-2 min-w-0 max-w-full">
            <span
              dir="ltr"
              className="font-black text-zinc-900 dark:text-white font-mono text-xs sm:text-[13px] select-all break-all"
            >
              {effectiveHolderName}
            </span>
            <button
              type="button"
              onClick={handleCopyHolderName}
              className={`min-h-[34px] px-3 py-1.5 rounded-lg text-[11px] font-bold flex items-center gap-1.5 transition-colors cursor-pointer shrink-0 border ${
                copiedHolderName
                  ? 'bg-emerald-600 border-emerald-600 text-white'
                  : 'bg-stone-200 hover:bg-stone-300 dark:bg-zinc-800 dark:hover:bg-zinc-700 border-stone-300/80 dark:border-zinc-700 text-zinc-900 dark:text-zinc-100'
              }`}
              aria-label="Copy Account Holder Name"
            >
              {copiedHolderName ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedHolderName ? copiedText : copyText}</span>
            </button>
          </div>
        </div>
      )}

      {/* Account Number Row */}
      {effectiveAccountNumber && (
        <div
          className={`pt-2.5 border-t border-stone-200/70 dark:border-zinc-800/80 ${
            stacked ? 'space-y-1.5' : 'flex flex-wrap items-center justify-between gap-2'
          }`}
        >
          <span className="text-zinc-600 dark:text-zinc-400 font-semibold text-[11px] block">
            {accountLabel}
          </span>
          <div className="flex items-center justify-between gap-2 min-w-0 max-w-full">
            <span
              dir="ltr"
              className="font-mono font-black text-zinc-900 dark:text-amber-300 tracking-wider text-xs sm:text-[13px] select-all"
            >
              {effectiveAccountNumber}
            </span>
            <button
              type="button"
              onClick={handleCopyAccountNumber}
              className={`min-h-[34px] px-3 py-1.5 rounded-lg text-[11px] font-bold flex items-center gap-1.5 transition-colors cursor-pointer shrink-0 border ${
                copiedAccountNumber
                  ? 'bg-emerald-600 border-emerald-600 text-white'
                  : 'bg-stone-200 hover:bg-stone-300 dark:bg-zinc-800 dark:hover:bg-zinc-700 border-stone-300/80 dark:border-zinc-700 text-zinc-900 dark:text-zinc-100'
              }`}
              aria-label="Copy Account Number"
            >
              {copiedAccountNumber ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedAccountNumber ? copiedText : copyText}</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );

  const renderCompactModalCopyRow = () => (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 w-full">
      {effectiveHolderName && (
        <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-white dark:bg-zinc-900 border border-stone-200/80 dark:border-zinc-800 min-w-0">
          <div className="min-w-0">
            <span className="block text-[10px] font-semibold text-zinc-500 dark:text-zinc-400 truncate">
              {holderLabel}
            </span>
            <span
              dir="ltr"
              className="block font-black text-zinc-900 dark:text-white font-mono text-xs select-all truncate"
            >
              {effectiveHolderName}
            </span>
          </div>
          <button
            type="button"
            onClick={handleCopyHolderName}
            className={`min-h-[32px] px-2.5 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1 transition-colors cursor-pointer shrink-0 border ${
              copiedHolderName
                ? 'bg-emerald-600 border-emerald-600 text-white'
                : 'bg-stone-200 hover:bg-stone-300 dark:bg-zinc-800 dark:hover:bg-zinc-700 border-stone-300/80 dark:border-zinc-700 text-zinc-900 dark:text-zinc-100'
            }`}
            aria-label="Copy Account Holder Name"
          >
            {copiedHolderName ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copiedHolderName ? copiedText : copyText}</span>
          </button>
        </div>
      )}

      {effectiveAccountNumber && (
        <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-white dark:bg-zinc-900 border border-stone-200/80 dark:border-zinc-800 min-w-0">
          <div className="min-w-0">
            <span className="block text-[10px] font-semibold text-zinc-500 dark:text-zinc-400 truncate">
              {accountLabel}
            </span>
            <span
              dir="ltr"
              className="block font-mono font-black text-zinc-900 dark:text-amber-300 tracking-wider text-xs select-all truncate"
            >
              {effectiveAccountNumber}
            </span>
          </div>
          <button
            type="button"
            onClick={handleCopyAccountNumber}
            className={`min-h-[32px] px-2.5 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1 transition-colors cursor-pointer shrink-0 border ${
              copiedAccountNumber
                ? 'bg-emerald-600 border-emerald-600 text-white'
                : 'bg-stone-200 hover:bg-stone-300 dark:bg-zinc-800 dark:hover:bg-zinc-700 border-stone-300/80 dark:border-zinc-700 text-zinc-900 dark:text-zinc-100'
            }`}
            aria-label="Copy Account Number"
          >
            {copiedAccountNumber ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copiedAccountNumber ? copiedText : copyText}</span>
          </button>
        </div>
      )}
    </div>
  );

  return (
    <>
      {showQrInline && effectiveQrImage ? (
        <div className="flex flex-col items-center gap-3.5 w-full">
          <div className="sb-qr-box w-[min(62vw,400px)] h-[min(62vw,400px)] min-w-[280px] min-h-[280px] mx-auto bg-white p-5 rounded-2xl border border-stone-200/90 shadow-sm flex items-center justify-center shrink-0">
            <img
              src={effectiveQrImage}
              alt={`${effectiveMethodName} QR Code - ${effectiveHolderName}`}
              decoding="async"
              draggable={false}
              className="w-full h-full object-contain sb-qr-crisp select-none"
            />
          </div>

          <div className="w-full p-3 rounded-2xl bg-stone-50 dark:bg-black/50 border border-stone-200 dark:border-zinc-800 space-y-2.5">
            {renderCompactModalCopyRow()}
            {showInstructions && effectiveInstructions && (
              <p className="text-[11px] text-zinc-600 dark:text-zinc-300 leading-relaxed pt-2 border-t border-stone-200/70 dark:border-zinc-800/80 text-center">
                {effectiveInstructions}
              </p>
            )}
          </div>
        </div>
      ) : (
        <div
          className={`${
            compact ? 'p-2.5' : 'p-3'
          } rounded-xl bg-stone-50 dark:bg-black/50 border border-stone-200 dark:border-zinc-800 space-y-2.5`}
        >
          {showInstructions && effectiveInstructions && (
            <p className="text-[11px] text-zinc-600 dark:text-zinc-300 leading-relaxed">
              {effectiveInstructions}
            </p>
          )}

          {renderDetailRows()}

          {/* On-Demand QR Code Trigger ("Hide Until Tapped") if not inline */}
          {!showQrInline && effectiveQrImage && (
            <div className="pt-2 border-t border-stone-200/70 dark:border-zinc-800/80">
              <button
                type="button"
                onClick={() => setIsQrModalOpen(true)}
                className="w-full min-h-[38px] px-3 py-2 rounded-xl bg-white hover:bg-stone-100 dark:bg-zinc-900 dark:hover:bg-zinc-800 border border-stone-300/80 dark:border-zinc-700 text-slate-800 dark:text-zinc-100 font-bold text-xs flex items-center justify-center gap-2 transition-colors cursor-pointer shadow-2xs"
              >
                <QrCode className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                <span>
                  {!resolvedMethod || resolvedMethod.id === 'cih_bank'
                    ? pickLang(lang, {
                        ar: 'عرض رمز QR للتحويل (CIH Bank)',
                        fr: 'Afficher le QR Code CIH Bank',
                        amz: 'ⵙⴽⵏ QR Code CIH Bank',
                        en: 'Show CIH Bank QR Code',
                        es: 'Ver código QR CIH Bank',
                        zh: '显示 CIH 银行转账二维码',
                        pt: 'Mostrar QR Code CIH Bank',
                        de: 'CIH Bank QR-Code anzeigen',
                        hi: 'CIH बैंक QR कोड दिखाएं',
                      })
                    : `${pickLang(lang, {
                        ar: 'عرض رمز QR — ',
                        fr: 'QR Code — ',
                        amz: 'QR Code — ',
                        en: 'Show QR — ',
                        es: 'Ver QR — ',
                        zh: '显示二维码 — ',
                        pt: 'Mostrar QR — ',
                        de: 'QR-Code — ',
                        hi: 'QR दिखाएं — ',
                      })}${effectiveMethodName}`}
                </span>
              </button>
            </div>
          )}
        </div>
      )}

      {/* Solid Non-Transparent Bank QR Modal */}
      {isQrModalOpen && effectiveQrImage && (
        <ModalPortal>
          <div
            dir={isRtl ? 'rtl' : 'ltr'}
            className="fixed inset-0 z-[115] flex items-center justify-center p-3 sm:p-5 sb-modal-backdrop"
            role="dialog"
            aria-modal="true"
            aria-labelledby="cih-qr-modal-title"
            onClick={() => setIsQrModalOpen(false)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-[92vw] max-w-[780px] max-h-[90vh] overflow-y-auto rounded-2xl bg-white dark:bg-[#141720] border border-stone-200 dark:border-zinc-800 shadow-2xl text-xs"
            >
              <div className="p-4 sm:px-5 border-b border-stone-200 dark:border-zinc-800 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <CihBankLogo className="w-9 h-9" />
                  <div className="min-w-0">
                    <h3
                      id="cih-qr-modal-title"
                      className="text-sm sm:text-base font-black text-slate-900 dark:text-white truncate"
                    >
                      {effectiveMethodName}
                    </h3>
                    <p className="text-[11px] text-stone-500 dark:text-zinc-400 truncate">
                      {pickLang(lang, {
                        ar: 'امسح الكود أو انسخ البيانات أدناه',
                        fr: 'Scannez le QR ou copiez les infos ci-dessous',
                        amz: 'ⵙⴽⴰⵏⵉ ⵏⵖ ⵏⵖⵍ ⵉⵙⴼⴽⴰ ⴷⴷⴰⵡ ⴰⴷ',
                        en: 'Scan QR or copy details below',
                        es: 'Escanea el QR o copia los datos',
                        zh: '扫描二维码或复制下方账户信息',
                        pt: 'Leia o QR ou copie os dados abaixo',
                        de: 'QR-Code scannen oder Daten unten kopieren',
                        hi: 'QR स्कैन करें या नीचे दिए गए विवरण कॉपी करें',
                      })}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={handleHardRefresh}
                    disabled={isHardRefreshing}
                    title={pickLang(lang, {
                      ar: 'مسح الكاش وإعادة التحميل',
                      fr: 'Vider le cache et recharger',
                      amz: 'ⵙⴼⴹ ⵜⴰⴽⴰⵛⵜ ⵓⵍⵙ ⴰⵙⴰⵍⵉ',
                      en: 'Clear cache & hard reload',
                      es: 'Limpiar caché y recargar',
                      zh: '清除缓存并强制刷新',
                      pt: 'Limpar cache e recarregar',
                      de: 'Cache leeren & neu laden',
                      hi: 'कैश साफ़ करें और रीलोड करें',
                    })}
                    className="min-h-[30px] px-2.5 py-1 rounded-lg bg-amber-50 hover:bg-amber-100 dark:bg-amber-500/15 dark:hover:bg-amber-500/25 border border-amber-300/80 dark:border-amber-500/40 text-amber-900 dark:text-amber-200 font-bold text-[11px] flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 shrink-0 ${isHardRefreshing ? 'animate-spin' : ''}`} />
                    <span>
                      {isHardRefreshing
                        ? pickLang(lang, {
                            ar: 'جاري التحديث...',
                            fr: 'Rechargement...',
                            amz: 'ⴰⵙⴰⵍⵉ...',
                            en: 'Reloading...',
                            es: 'Recargando...',
                            zh: '正在刷新...',
                            pt: 'Recarregando...',
                            de: 'Lädt neu...',
                            hi: 'रीलोड हो रहा है...',
                          })
                        : pickLang(lang, {
                            ar: 'تحديث قسري (Ctrl+F5)',
                            fr: 'Actualiser (Ctrl+F5)',
                            amz: 'ⴰⵙⴰⵍⵉ (Ctrl+F5)',
                            en: 'Hard Refresh (Ctrl+F5)',
                            es: 'Recarga forzada (Ctrl+F5)',
                            zh: '强制刷新 (Ctrl+F5)',
                            pt: 'Atualizar (Ctrl+F5)',
                            de: 'Neu laden (Ctrl+F5)',
                            hi: 'हार्ड रीफ्रेश (Ctrl+F5)',
                          })}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsQrModalOpen(false)}
                    aria-label="Close"
                    className="p-1.5 rounded-lg text-stone-500 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-white hover:bg-stone-100 dark:hover:bg-zinc-800 cursor-pointer shrink-0"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="p-4 sm:p-5 flex flex-col items-center gap-3.5">
                <div className="sb-qr-box w-[min(62vw,400px)] h-[min(62vw,400px)] min-w-[280px] min-h-[280px] mx-auto bg-white p-5 rounded-2xl border border-stone-200/90 shadow-sm flex items-center justify-center shrink-0">
                  <img
                    src={effectiveQrImage}
                    alt={`${effectiveMethodName} QR Code - ${effectiveHolderName}`}
                    decoding="async"
                    draggable={false}
                    className="w-full h-full object-contain sb-qr-crisp select-none"
                  />
                </div>

                <div className="w-full p-3 rounded-2xl bg-stone-50 dark:bg-zinc-950 border border-stone-200 dark:border-zinc-800">
                  {renderCompactModalCopyRow()}
                </div>

                <button
                  type="button"
                  onClick={() => setIsQrModalOpen(false)}
                  className="w-full min-h-[40px] px-4 py-2 rounded-xl bg-stone-100 hover:bg-stone-200 dark:bg-zinc-900 dark:hover:bg-zinc-800 border border-stone-200 dark:border-zinc-700 text-slate-900 dark:text-white font-black text-xs cursor-pointer"
                >
                  {pickLang(lang, {
                    ar: 'إغلاق',
                    fr: 'Fermer',
                    amz: 'ⵇⵇⵏ',
                    en: 'Close',
                    es: 'Cerrar',
                    zh: '关闭',
                    pt: 'Fechar',
                    de: 'Schließen',
                    hi: 'बंद करें',
                  })}
                </button>
              </div>
            </div>
          </div>
        </ModalPortal>
      )}
    </>
  );
};
