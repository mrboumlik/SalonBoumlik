import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, Check, ChevronLeft, Copy, Landmark, QrCode, X } from 'lucide-react';
import { Language } from '../types';
import {
  PaymentMethodConfig,
  resolveConfigText,
  useBookingAndTrackingConfig,
} from '../utils/bookingTrackingStore';
import { CIH_BANK_DETAILS, CIH_QR_IMAGE_SRC } from '../utils/cihReceipt';
import { pickLang } from '../utils/i18n';
import { safeCopyToClipboard } from '../utils/safeBrowser';
import {
  BankPaymentMethodConfig,
  getEnabledBanks,
  useSiteBrandConfig,
} from '../utils/siteBrandStore';
import { CihBankLogo } from './CihBankLogo';
import { ModalPortal } from './ModalPortal';

interface CihBankTransferDetailsProps {
  lang: Language;
  compact?: boolean;
  method?: PaymentMethodConfig;
  showInstructions?: boolean;
  showQrInline?: boolean;
}

function renderBankBadge(bank: BankPaymentMethodConfig, sizeClass = 'w-9 h-9') {
  if (bank.id === 'cih_bank') {
    return <CihBankLogo className={`${sizeClass} shrink-0`} />;
  }
  const abbr = (bank.shortLabel || bank.name.slice(0, 3)).slice(0, 4).toUpperCase();
  return (
    <div
      className={`${sizeClass} rounded-xl bg-amber-50 dark:bg-amber-500/15 border border-amber-300/80 dark:border-amber-500/40 text-amber-800 dark:text-amber-300 font-mono font-black text-[10px] flex items-center justify-center shrink-0`}
    >
      {abbr}
    </div>
  );
}

export const CihBankTransferDetails: React.FC<CihBankTransferDetailsProps> = ({
  lang,
  compact = false,
  method,
  showInstructions = false,
  showQrInline = false,
}) => {
  const config = useBookingAndTrackingConfig();
  const siteBrand = useSiteBrandConfig();
  const enabledBanks = useMemo(() => getEnabledBanks(siteBrand), [siteBrand]);
  const hasMultipleBanks = enabledBanks.length > 1;

  // Backward-compatible legacy payment method lookup for CIH instructions fallback
  const resolvedLegacyMethod =
    method ||
    config.paymentMethods.find((m) => m.id === 'cih_bank') ||
    config.paymentMethods.find((m) => m.visible);

  // In inline modal mode (Admin/Caisse) with >1 bank, start on bank picker (null).
  // With exactly 1 bank, open directly for fastest UX.
  const [selectedBankId, setSelectedBankId] = useState<string | null>(() => {
    if (showQrInline && enabledBanks.length > 1) return null;
    return enabledBanks[0]?.id || 'cih_bank';
  });
  const [modalViewMode, setModalViewMode] = useState<'picker' | 'details'>('details');
  const [copiedHolderName, setCopiedHolderName] = useState(false);
  const [copiedAccountNumber, setCopiedAccountNumber] = useState(false);
  const [isQrModalOpen, setIsQrModalOpen] = useState(false);
  const holderTimerRef = useRef<number | null>(null);
  const accountTimerRef = useRef<number | null>(null);
  const isRtl = lang === 'ar';

  // Keep selectedBankId valid if banks change live in Firestore
  useEffect(() => {
    if (enabledBanks.length === 1) {
      setSelectedBankId(enabledBanks[0].id);
      setModalViewMode('details');
      return;
    }
    if (selectedBankId && !enabledBanks.some((b) => b.id === selectedBankId)) {
      setSelectedBankId(showQrInline ? null : enabledBanks[0]?.id || null);
    } else if (!showQrInline && !selectedBankId && enabledBanks[0]) {
      setSelectedBankId(enabledBanks[0].id);
    }
  }, [enabledBanks, selectedBankId, showQrInline]);

  const activeBank: BankPaymentMethodConfig | null = useMemo(() => {
    if (selectedBankId) {
      return enabledBanks.find((b) => b.id === selectedBankId) || null;
    }
    if (hasMultipleBanks && showQrInline) return null;
    return enabledBanks[0] || null;
  }, [enabledBanks, selectedBankId, hasMultipleBanks, showQrInline]);

  const effectiveBank = activeBank || enabledBanks[0] || {
    id: 'cih_bank',
    name: 'CIH Bank',
    shortLabel: 'CIH',
    accountHolder: resolvedLegacyMethod?.holderName?.trim() || CIH_BANK_DETAILS.accountHolder,
    rib: resolvedLegacyMethod?.accountNumber?.trim() || CIH_BANK_DETAILS.accountNumber,
    qrImageUrl: resolvedLegacyMethod?.qrImageUrl?.trim() || CIH_QR_IMAGE_SRC,
    enabled: true,
  };

  const effectiveHolderName =
    effectiveBank.accountHolder?.trim() ||
    (effectiveBank.id === 'cih_bank'
      ? resolvedLegacyMethod?.holderName?.trim() || CIH_BANK_DETAILS.accountHolder
      : '');
  const effectiveAccountNumber =
    effectiveBank.rib?.trim() ||
    (effectiveBank.id === 'cih_bank'
      ? resolvedLegacyMethod?.accountNumber?.trim() || CIH_BANK_DETAILS.accountNumber
      : '');
  const effectiveQrImage =
    effectiveBank.qrImageUrl?.trim() ||
    (effectiveBank.id === 'cih_bank'
      ? resolvedLegacyMethod?.qrImageUrl?.trim() || CIH_QR_IMAGE_SRC
      : '');
  const effectiveMethodName = effectiveBank.name || 'CIH Bank';
  const effectiveInstructions =
    effectiveBank.note?.trim() ||
    (effectiveBank.id === 'cih_bank' && resolvedLegacyMethod
      ? resolveConfigText(resolvedLegacyMethod.instructions, lang, '')
      : '');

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
    if (!effectiveHolderName) return;
    void safeCopyToClipboard(effectiveHolderName);
    setCopiedHolderName(true);
    if (holderTimerRef.current !== null) window.clearTimeout(holderTimerRef.current);
    holderTimerRef.current = window.setTimeout(() => setCopiedHolderName(false), 2200);
  };

  const handleCopyAccountNumber = () => {
    if (!effectiveAccountNumber) return;
    void safeCopyToClipboard(effectiveAccountNumber);
    setCopiedAccountNumber(true);
    if (accountTimerRef.current !== null) window.clearTimeout(accountTimerRef.current);
    accountTimerRef.current = window.setTimeout(() => setCopiedAccountNumber(false), 2200);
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
    ar: 'رقم الحساب / RIB :',
    fr: 'N° Compte / RIB :',
    amz: 'ⵓⵟⵟⵓⵏ ⵏ ⵓⵎⵉⴹⴰⵏ :',
    en: 'Account / RIB :',
    es: 'N° Cuenta / RIB :',
    zh: '账号 / RIB：',
    pt: 'N.º da conta / RIB :',
    de: 'Kontonummer / RIB :',
    hi: 'खाता / RIB :',
  });

  const chooseBankTitle = pickLang(lang, {
    ar: 'اختر البنك للدفع / QR',
    fr: 'Choisissez la banque pour payer / QR',
    amz: 'ⴼⵔⵏ ⵍⴱⴰⵏⴽ ⵉ ⵓⴼⵔⴰ / QR',
    en: 'Choose Bank for Payment / QR',
    es: 'Elige el banco para pagar / QR',
    zh: '选择转账银行 / 二维码',
    pt: 'Escolha o banco para pagar / QR',
    de: 'Bank für Zahlung / QR wählen',
    hi: 'भुगतान / QR के लिए बैंक चुनें',
  });

  const changeBankLabel = pickLang(lang, {
    ar: 'تغيير البنك',
    fr: 'Changer de banque',
    amz: 'ⵙⵏⴼⵍ ⵍⴱⴰⵏⴽ',
    en: 'Change bank',
    es: 'Cambiar banco',
    zh: '更换银行',
    pt: 'Trocar banco',
    de: 'Bank wechseln',
    hi: 'बैंक बदलें',
  });

  const BackIcon = isRtl ? ArrowRight : ChevronLeft;

  const renderBankPickerGrid = (onPick: (bank: BankPaymentMethodConfig) => void) => (
    <div className="space-y-3 w-full min-w-0">
      <div className="text-center space-y-0.5">
        <div className="inline-flex items-center gap-1.5 text-sm font-black text-slate-900 dark:text-white">
          <Landmark className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
          <span>{chooseBankTitle}</span>
        </div>
        <p className="text-[11px] text-stone-500 dark:text-zinc-400">
          {pickLang(lang, {
            ar: 'اضغط على البنك لعرض رمز QR ونسخ رقم الحساب (RIB) فوراً',
            fr: 'Touchez une banque pour afficher son QR et copier le RIB',
            amz: 'ⵙⵉⵜ ⵅⴼ ⵍⴱⴰⵏⴽ ⴰⴼⴰⴷ ⴰⴷ ⵜⵥⵕⵜ QR ⴷ RIB',
            en: 'Tap a bank to show its QR code and copy the RIB',
            es: 'Toca un banco para ver su QR y copiar el RIB',
            zh: '点击银行查看二维码并一键复制账号',
            pt: 'Toque num banco para ver o QR e copiar o RIB',
            de: 'Bank antippen, um QR-Code anzuzeigen und RIB zu kopieren',
            hi: 'QR देखने और RIB कॉपी करने के लिए बैंक चुनें',
          })}
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        {enabledBanks.map((bank) => (
          <button
            key={bank.id}
            type="button"
            onClick={() => onPick(bank)}
            className="p-3 rounded-2xl bg-stone-50 hover:bg-amber-50 dark:bg-zinc-900/90 dark:hover:bg-amber-500/10 border border-stone-200 dark:border-zinc-700 hover:border-amber-400 dark:hover:border-amber-500/60 flex items-center gap-3 text-start transition-all cursor-pointer min-w-0 active:scale-[0.99]"
          >
            {renderBankBadge(bank, 'w-11 h-11')}
            <div className="min-w-0 flex-1 space-y-0.5">
              <div className="text-xs sm:text-sm font-black text-slate-900 dark:text-white truncate">
                {bank.name}
              </div>
              {bank.rib && (
                <div
                  dir="ltr"
                  className="text-[11px] font-mono text-stone-500 dark:text-zinc-400 truncate text-start"
                >
                  {bank.rib}
                </div>
              )}
              {bank.note && (
                <div className="text-[10px] text-amber-800 dark:text-amber-300/90 truncate">
                  {bank.note}
                </div>
              )}
            </div>
            <QrCode className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
          </button>
        ))}
      </div>
    </div>
  );

  const renderDetailRows = (stacked = false) => (
    <div className="space-y-2.5 text-xs">
      {effectiveHolderName && (
        <div
          className={
            stacked ? 'space-y-1.5' : 'flex flex-wrap items-center justify-between gap-2'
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
              className="font-mono font-black text-zinc-900 dark:text-amber-300 tracking-wider text-xs sm:text-[13px] select-all break-all"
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

  // Admin / Caisse inline modal mode: show picker when >1 bank and none picked yet
  if (showQrInline && hasMultipleBanks && !activeBank) {
    return renderBankPickerGrid((bank) => setSelectedBankId(bank.id));
  }

  return (
    <>
      {showQrInline ? (
        <div className="flex flex-col items-center gap-3.5 w-full min-w-0">
          {hasMultipleBanks && (
            <div className="w-full flex flex-wrap items-center justify-between gap-2 pb-1">
              <button
                type="button"
                onClick={() => setSelectedBankId(null)}
                className="min-h-[32px] px-3 py-1 rounded-xl bg-stone-100 hover:bg-stone-200 dark:bg-zinc-900 dark:hover:bg-zinc-800 border border-stone-200 dark:border-zinc-700 text-slate-800 dark:text-zinc-200 text-[11px] font-black inline-flex items-center gap-1.5 cursor-pointer"
              >
                <BackIcon className="w-3.5 h-3.5 shrink-0" />
                <span>{changeBankLabel}</span>
              </button>
              <div className="inline-flex items-center gap-2 min-w-0">
                {renderBankBadge(effectiveBank, 'w-7 h-7')}
                <span className="text-xs font-black text-slate-900 dark:text-white truncate">
                  {effectiveMethodName}
                </span>
              </div>
            </div>
          )}

          {effectiveQrImage ? (
            <div className="sb-qr-box w-[min(62vw,400px)] h-[min(62vw,400px)] min-w-[260px] min-h-[260px] mx-auto bg-white p-5 rounded-2xl border border-stone-200/90 shadow-sm flex items-center justify-center shrink-0">
              <img
                src={effectiveQrImage}
                alt={`${effectiveMethodName} QR Code - ${effectiveHolderName}`}
                decoding="async"
                draggable={false}
                className="w-full h-full object-contain sb-qr-crisp select-none"
              />
            </div>
          ) : (
            <div className="w-full p-5 rounded-2xl bg-stone-50 dark:bg-zinc-900 border border-dashed border-stone-300 dark:border-zinc-700 text-center text-xs text-stone-500 dark:text-zinc-400">
              {pickLang(lang, {
                ar: 'لم تتم إضافة صورة QR لهذا البنك بعد — يمكنك نسخ رقم الحساب (RIB) أدناه.',
                fr: 'Aucun QR configuré pour cette banque — copiez le RIB ci-dessous.',
                amz: 'ⵓⵔ ⵉⵍⵍⵉ QR — ⵏⵖⵍ RIB ⴷⴷⴰⵡ ⴰⴷ.',
                en: 'No QR image configured for this bank yet — copy the RIB below.',
                es: 'Sin imagen QR aún — copia el RIB abajo.',
                zh: '此银行暂未配置二维码 — 请复制下方 RIB。',
                pt: 'Sem QR configurado — copie o RIB abaixo.',
                de: 'Kein QR hinterlegt — bitte RIB unten kopieren.',
                hi: 'इस बैंक का QR उपलब्ध नहीं है — नीचे से RIB कॉपी करें।',
              })}
            </div>
          )}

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
          } rounded-xl bg-stone-50 dark:bg-black/50 border border-stone-200 dark:border-zinc-800 space-y-2.5 min-w-0`}
        >
          {/* Compact Inline Bank Selector when multiple banks are enabled */}
          {hasMultipleBanks && (
            <div className="space-y-1.5 pb-2 border-b border-stone-200/70 dark:border-zinc-800/80">
              <div className="text-[10.5px] font-black text-slate-700 dark:text-zinc-300 flex items-center gap-1.5">
                <Landmark className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                <span>{chooseBankTitle}</span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {enabledBanks.map((bank) => {
                  const isActive = bank.id === effectiveBank.id;
                  return (
                    <button
                      key={bank.id}
                      type="button"
                      onClick={() => setSelectedBankId(bank.id)}
                      className={`min-h-[32px] px-2.5 py-1 rounded-xl border text-[11px] font-black inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                        isActive
                          ? 'bg-amber-600 text-white border-amber-600 shadow-2xs'
                          : 'bg-white dark:bg-zinc-900 text-slate-800 dark:text-zinc-200 border-stone-200 dark:border-zinc-700 hover:border-amber-400'
                      }`}
                    >
                      <span>{bank.shortLabel || bank.name}</span>
                      {bank.name && bank.name !== bank.shortLabel && (
                        <span className="hidden sm:inline font-bold opacity-85 text-[10px]">
                          · {bank.name}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {showInstructions && effectiveInstructions && (
            <p className="text-[11px] text-zinc-600 dark:text-zinc-300 leading-relaxed">
              {effectiveInstructions}
            </p>
          )}

          {renderDetailRows()}

          {/* On-Demand Bank QR Modal Trigger */}
          {(effectiveQrImage || hasMultipleBanks) && (
            <div className="pt-2 border-t border-stone-200/70 dark:border-zinc-800/80">
              <button
                type="button"
                onClick={() => {
                  setModalViewMode(hasMultipleBanks ? 'picker' : 'details');
                  setIsQrModalOpen(true);
                }}
                className="w-full min-h-[38px] px-3 py-2 rounded-xl bg-white hover:bg-stone-100 dark:bg-zinc-900 dark:hover:bg-zinc-800 border border-stone-300/80 dark:border-zinc-700 text-slate-800 dark:text-zinc-100 font-bold text-xs flex items-center justify-center gap-2 transition-colors cursor-pointer shadow-2xs"
              >
                <QrCode className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                <span>
                  {hasMultipleBanks
                    ? pickLang(lang, {
                        ar: 'اختر البنك واعرض رمز QR للدفع',
                        fr: 'Choisir la banque & afficher le QR',
                        amz: 'ⴼⵔⵏ ⵍⴱⴰⵏⴽ ⴷ ⵙⴽⵏ QR',
                        en: 'Choose Bank & Show Payment QR',
                        es: 'Elegir banco y ver QR de pago',
                        zh: '选择银行并查看支付二维码',
                        pt: 'Escolher banco e ver QR',
                        de: 'Bank wählen & Zahlungs-QR anzeigen',
                        hi: 'बैंक चुनें और भुगतान QR देखें',
                      })
                    : effectiveBank.id === 'cih_bank'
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

      {/* Solid Non-Transparent Bank QR & Picker Modal */}
      {isQrModalOpen && (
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
                  {hasMultipleBanks && modalViewMode === 'picker' ? (
                    <div className="w-9 h-9 rounded-xl bg-amber-50 dark:bg-amber-500/15 border border-amber-300/80 dark:border-amber-500/40 flex items-center justify-center shrink-0">
                      <Landmark className="w-4 h-4 text-amber-700 dark:text-amber-300" />
                    </div>
                  ) : (
                    renderBankBadge(effectiveBank, 'w-9 h-9')
                  )}
                  <div className="min-w-0">
                    <h3
                      id="cih-qr-modal-title"
                      className="text-sm sm:text-base font-black text-slate-900 dark:text-white truncate"
                    >
                      {hasMultipleBanks && modalViewMode === 'picker'
                        ? chooseBankTitle
                        : effectiveMethodName}
                    </h3>
                    <p className="text-[11px] text-stone-500 dark:text-zinc-400 truncate">
                      {hasMultipleBanks && modalViewMode === 'picker'
                        ? pickLang(lang, {
                            ar: `${enabledBanks.length} بنوك مفعّلة للدفع السريع`,
                            fr: `${enabledBanks.length} banques disponibles`,
                            amz: `${enabledBanks.length} ⵍⴱⴰⵏⴽⴰⵜ`,
                            en: `${enabledBanks.length} banks available`,
                            es: `${enabledBanks.length} bancos disponibles`,
                            zh: `${enabledBanks.length} 家可用银行`,
                            pt: `${enabledBanks.length} bancos disponíveis`,
                            de: `${enabledBanks.length} Banken verfügbar`,
                            hi: `${enabledBanks.length} बैंक उपलब्ध`,
                          })
                        : pickLang(lang, {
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
                <button
                  type="button"
                  onClick={() => setIsQrModalOpen(false)}
                  aria-label="Close"
                  className="p-1.5 rounded-lg text-stone-500 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-white hover:bg-stone-100 dark:hover:bg-zinc-800 cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-4 sm:p-5 flex flex-col items-center gap-3.5">
                {hasMultipleBanks && modalViewMode === 'picker' ? (
                  renderBankPickerGrid((bank) => {
                    setSelectedBankId(bank.id);
                    setModalViewMode('details');
                  })
                ) : (
                  <>
                    {hasMultipleBanks && (
                      <div className="w-full flex justify-start">
                        <button
                          type="button"
                          onClick={() => setModalViewMode('picker')}
                          className="min-h-[32px] px-3 py-1 rounded-xl bg-stone-100 hover:bg-stone-200 dark:bg-zinc-900 dark:hover:bg-zinc-800 border border-stone-200 dark:border-zinc-700 text-slate-800 dark:text-zinc-200 text-[11px] font-black inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <BackIcon className="w-3.5 h-3.5 shrink-0" />
                          <span>{changeBankLabel}</span>
                        </button>
                      </div>
                    )}

                    {effectiveQrImage ? (
                      <div className="sb-qr-box w-[min(62vw,400px)] h-[min(62vw,400px)] min-w-[260px] min-h-[260px] mx-auto bg-white p-5 rounded-2xl border border-stone-200/90 shadow-sm flex items-center justify-center shrink-0">
                        <img
                          src={effectiveQrImage}
                          alt={`${effectiveMethodName} QR Code - ${effectiveHolderName}`}
                          decoding="async"
                          draggable={false}
                          className="w-full h-full object-contain sb-qr-crisp select-none"
                        />
                      </div>
                    ) : (
                      <div className="w-full p-5 rounded-2xl bg-stone-50 dark:bg-zinc-900 border border-dashed border-stone-300 dark:border-zinc-700 text-center text-xs text-stone-500 dark:text-zinc-400">
                        {pickLang(lang, {
                          ar: 'لم تتم إضافة صورة QR لهذا البنك بعد — يمكنك نسخ رقم الحساب (RIB) أدناه.',
                          fr: 'Aucun QR configuré pour cette banque — copiez le RIB ci-dessous.',
                          amz: 'ⵓⵔ ⵉⵍⵍⵉ QR — ⵏⵖⵍ RIB ⴷⴷⴰⵡ ⴰⴷ.',
                          en: 'No QR image configured for this bank yet — copy the RIB below.',
                          es: 'Sin imagen QR aún — copia el RIB abajo.',
                          zh: '此银行暂未配置二维码 — 请复制下方 RIB。',
                          pt: 'Sem QR configurado — copie o RIB abaixo.',
                          de: 'Kein QR hinterlegt — bitte RIB unten kopieren.',
                          hi: 'इस बैंक का QR उपलब्ध नहीं है — नीचे से RIB कॉपी करें।',
                        })}
                      </div>
                    )}

                    <div className="w-full p-3 rounded-2xl bg-stone-50 dark:bg-zinc-950 border border-stone-200 dark:border-zinc-800 space-y-2">
                      {renderCompactModalCopyRow()}
                      {effectiveInstructions && (
                        <p className="text-[11px] text-zinc-600 dark:text-zinc-300 text-center pt-1.5 border-t border-stone-200/70 dark:border-zinc-800">
                          {effectiveInstructions}
                        </p>
                      )}
                    </div>
                  </>
                )}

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
