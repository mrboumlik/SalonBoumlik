import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Cloud,
  CloudOff,
  Coins,
  Copy,
  Download,
  Gift,
  Layers,
  Plus,
  RotateCcw,
  Save,
  ShieldCheck,
  Sliders,
  Trash2,
} from 'lucide-react';
import { BASE_SERVICES } from '../utils/pricingEngine';
import { useLanguage } from '../context/LanguageContext';
import { pickLang } from '../utils/i18n';
import { resolveEffectiveServicePrices, useShopPricingConfig } from '../utils/shopPricingStore';
import {
  computePointsCashValueMAD,
  DEFAULT_LOYALTY_CONFIG,
  formatMADValue,
  getRealServicePriceMAD,
  getServiceRewardLinkedServiceId,
  getServiceRewardPointsCost,
  LOYALTY_CONFIG_COLLECTION,
  LOYALTY_CONFIG_DOC_ID,
  LOYALTY_CONFIG_SECURITY_RULE_SNIPPET,
  LoyaltyCashTier,
  LoyaltyConfig,
  resetLoyaltyConfigToDefaults,
  saveLoyaltyConfig,
  useLoyaltyConfig,
  useLoyaltyConfigSyncMeta,
} from '../utils/loyaltyConfigStore';
import { formatDateTimeDMY, useTimeFormatMode } from '../utils/dateFormat';
import { BidiToken } from './BidiToken';

interface LoyaltyConfigAdminPanelProps {
  updatedByName?: string;
}

export const LoyaltyConfigAdminPanel: React.FC<LoyaltyConfigAdminPanelProps> = ({
  updatedByName = 'master',
}) => {
  const { lang } = useLanguage();
  const [timeMode] = useTimeFormatMode();
  const liveConfig = useLoyaltyConfig();
  const syncMeta = useLoyaltyConfigSyncMeta();
  const shopPricing = useShopPricingConfig();

  const [draft, setDraft] = useState<LoyaltyConfig>(() => liveConfig);
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [ruleHintExpanded, setRuleHintExpanded] = useState(false);
  const [copiedRuleHint, setCopiedRuleHint] = useState(false);
  const [saveFeedback, setSaveFeedback] = useState<{
    kind: 'cloud' | 'error';
    message: string;
    databaseId?: string;
    docPath?: string;
    operation?: string;
    errorCode?: string;
    errorMessage?: string;
  } | null>(null);

  useEffect(() => {
    if (!dirty) {
      setDraft(liveConfig);
    }
  }, [liveConfig, dirty]);

  const priceMap = useMemo(() => {
    const resolved = resolveEffectiveServicePrices({
      dateStr: new Date().toISOString().slice(0, 10),
      shopConfig: shopPricing,
    });
    return resolved.priceMap;
  }, [shopPricing]);

  const updateField = <K extends keyof LoyaltyConfig>(key: K, value: LoyaltyConfig[K]) => {
    setDirty(true);
    setSaveFeedback(null);
    setDraft((prev) => {
      const next = { ...prev, [key]: value };
      if (key === 'pointsPerMad') {
        const rate = Math.max(1, Number(value) || 10);
        next.cashTiers = prev.cashTiers.map((t) => ({
          ...t,
          pointsCost: Math.max(1, Math.round(t.discountMAD * rate)),
        }));
        next.serviceRewards = prev.serviceRewards.map((sr) => {
          const derived = getServiceRewardPointsCost(sr, priceMap, { pointsPerMad: rate });
          return derived !== null ? { ...sr, pointsCost: derived } : sr;
        });
      }
      return next;
    });
  };

  const handleServiceOverrideChange = (serviceId: string, rawVal: string) => {
    setDirty(true);
    setSaveFeedback(null);
    setDraft((prev) => {
      const nextOverrides = { ...(prev.servicePointsOverrides || {}) };
      if (rawVal.trim() === '') {
        delete nextOverrides[serviceId];
      } else {
        const parsed = Math.max(0, Math.min(500, Math.round(Number(rawVal) || 0)));
        nextOverrides[serviceId] = parsed;
      }
      return { ...prev, servicePointsOverrides: nextOverrides };
    });
  };

  const handleResetServiceOverrides = () => {
    setDirty(true);
    setSaveFeedback(null);
    setDraft((prev) => ({ ...prev, servicePointsOverrides: {} }));
  };

  const handleUpdateCashTier = (idx: number, patch: Partial<LoyaltyCashTier>) => {
    setDirty(true);
    setSaveFeedback(null);
    setDraft((prev) => {
      const rate = Math.max(1, Number(prev.pointsPerMad) || 10);
      const next = [...prev.cashTiers];
      const merged = { ...next[idx], ...patch };
      merged.pointsCost = Math.max(1, Math.round(Math.max(1, Number(merged.discountMAD) || 1) * rate));
      next[idx] = merged;
      return { ...prev, cashTiers: next };
    });
  };

  const handleAddCashTier = () => {
    setDirty(true);
    setSaveFeedback(null);
    const rate = Math.max(1, Number(draft.pointsPerMad) || 10);
    const last = draft.cashTiers[draft.cashTiers.length - 1];
    const nextDiscount = last ? last.discountMAD + 5 : 5;
    const nextPts = Math.max(1, Math.round(nextDiscount * rate));
    setDraft((prev) => ({
      ...prev,
      cashTiers: [
        ...prev.cashTiers,
        {
          id: `tier-${Date.now().toString(36)}`,
          pointsCost: nextPts,
          discountMAD: nextDiscount,
          enabled: true,
          labelAr: `تخفيض ${nextDiscount} دراهم`,
          labelFr: `Remise ${nextDiscount} MAD`,
          labelEn: `${nextDiscount} MAD Discount`,
        },
      ],
    }));
  };

  const handleRemoveCashTier = (idx: number) => {
    if (draft.cashTiers.length <= 1) return;
    setDirty(true);
    setSaveFeedback(null);
    setDraft((prev) => ({
      ...prev,
      cashTiers: prev.cashTiers.filter((_, i) => i !== idx),
    }));
  };

  const handleUpdateServiceReward = (
    idx: number,
    patch: Partial<LoyaltyConfig['serviceRewards'][number]>
  ) => {
    setDirty(true);
    setSaveFeedback(null);
    setDraft((prev) => {
      const next = [...prev.serviceRewards];
      next[idx] = { ...next[idx], ...patch };
      return { ...prev, serviceRewards: next };
    });
  };

  const handleSave = async () => {
    setSaving(true);
    setSaveFeedback(null);
    try {
      const result = await saveLoyaltyConfig(draft, updatedByName);
      setDraft(result.config);
      setDirty(false);
      if (result.savedToCloud) {
        setRuleHintExpanded(false);
        setSaveFeedback({
          kind: 'cloud',
          databaseId: result.databaseId,
          docPath: result.docPath,
          operation: result.operation,
          message: pickLang(lang, {
            ar: 'منشور في Firestore ✓ — تم حفظ إعدادات الولاء ومزامنتها فوراً.',
            fr: 'Publié dans Firestore ✓ — Configuration fidélité synchronisée.',
            en: 'Published to Firestore ✓ — Loyalty config synced live.',
          }),
        });
      } else {
        if (result.errorCode === 'permission-denied' || result.errorCode === 'unauthenticated') {
          setRuleHintExpanded(true);
        }
        setSaveFeedback({
          kind: 'error',
          databaseId: result.databaseId,
          docPath: result.docPath,
          operation: result.operation,
          errorCode: result.errorCode || 'unknown',
          errorMessage: result.errorMessage || 'Firestore write failed',
          message: pickLang(lang, {
            ar: `فشل النشر في Firestore ✗ (${result.errorCode || 'unknown'})`,
            fr: `Échec de publication Firestore ✗ (${result.errorCode || 'unknown'})`,
            en: `Firestore publish failed ✗ (${result.errorCode || 'unknown'})`,
          }),
        });
      }
    } finally {
      setSaving(false);
    }
  };

  const handleResetAll = async () => {
    setSaving(true);
    try {
      const result = await resetLoyaltyConfigToDefaults(updatedByName);
      setDraft(result.config);
      setDirty(false);
      if (result.savedToCloud) {
        setRuleHintExpanded(false);
        setSaveFeedback({
          kind: 'cloud',
          databaseId: result.databaseId,
          docPath: result.docPath,
          operation: result.operation,
          message: pickLang(lang, {
            ar: `منشور في Firestore ✓ — تمت استعادة الإعدادات الافتراضية (1 نقطة / ${DEFAULT_LOYALTY_CONFIG.madPerPoint} MAD · 50 نقطة = 5 MAD).`,
            fr: `Publié dans Firestore ✓ — Paramètres par défaut restaurés (1 pt / ${DEFAULT_LOYALTY_CONFIG.madPerPoint} MAD · 50 pts = 5 MAD).`,
            en: `Published to Firestore ✓ — Default rules restored (1 pt / ${DEFAULT_LOYALTY_CONFIG.madPerPoint} MAD · 50 pts = 5 MAD).`,
          }),
        });
      } else {
        if (result.errorCode === 'permission-denied' || result.errorCode === 'unauthenticated') {
          setRuleHintExpanded(true);
        }
        setSaveFeedback({
          kind: 'error',
          databaseId: result.databaseId,
          docPath: result.docPath,
          operation: result.operation,
          errorCode: result.errorCode || 'unknown',
          errorMessage: result.errorMessage || 'Firestore reset failed',
          message: pickLang(lang, {
            ar: `فشل النشر في Firestore ✗ أثناء الاستعادة (${result.errorCode || 'unknown'})`,
            fr: `Échec de publication Firestore ✗ lors de la réinitialisation (${result.errorCode || 'unknown'})`,
            en: `Firestore publish failed ✗ on reset (${result.errorCode || 'unknown'})`,
          }),
        });
      }
    } finally {
      setSaving(false);
    }
  };

  const handleCopyRuleSnippet = async () => {
    try {
      await navigator.clipboard?.writeText(LOYALTY_CONFIG_SECURITY_RULE_SNIPPET);
      setCopiedRuleHint(true);
      window.setTimeout(() => setCopiedRuleHint(false), 2000);
    } catch {
      // Clipboard may be blocked in restricted contexts
    }
  };

  const handleExportJson = () => {
    try {
      const blob = new Blob([JSON.stringify(draft, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `salon-boumlik-loyalty-config-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch {
      // ignore export errors
    }
  };

  const preview50 = formatMADValue(computePointsCashValueMAD(50, draft));
  const preview100 = formatMADValue(computePointsCashValueMAD(100, draft));

  return (
    <div dir={lang === 'ar' ? 'rtl' : 'ltr'} lang={lang} className="space-y-4">
      {/* Header & Save Bar */}
      <div className="p-4 rounded-2xl bg-white dark:bg-[#111216] border border-zinc-200 dark:border-zinc-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h4 className="text-sm font-black text-zinc-900 dark:text-white flex flex-wrap items-center gap-2">
            <Sliders className="w-4 h-4 text-amber-500" />
            <span>
              {pickLang(lang, {
                ar: 'إعدادات برنامج الولاء وقواعد التحويل',
                fr: 'Configuration du programme fidélité & conversions',
                en: 'Loyalty Program Rules & Conversion Config',
              })}
            </span>
            {dirty ? (
              <span className="px-2 py-0.5 rounded-md bg-amber-100 dark:bg-amber-500/20 border border-amber-300 dark:border-amber-500/40 text-[10px] font-black text-amber-900 dark:text-amber-200 inline-flex items-center gap-1">
                <CloudOff className="w-3 h-3" />
                <span>{lang === 'fr' ? 'Non publié encore' : 'غير منشور بعد'}</span>
              </span>
            ) : syncMeta.status === 'failed' ? (
              <span className="px-2 py-0.5 rounded-md bg-rose-100 dark:bg-rose-500/20 border border-rose-300 dark:border-rose-500/40 text-[10px] font-black text-rose-800 dark:text-rose-200 inline-flex items-center gap-1">
                <CloudOff className="w-3 h-3" />
                <span>{lang === 'fr' ? 'Échec Firestore ✗' : 'فشل النشر في Firestore ✗'}</span>
              </span>
            ) : syncMeta.status === 'published' ? (
              <span className="px-2 py-0.5 rounded-md bg-emerald-100 dark:bg-emerald-500/20 border border-emerald-300 dark:border-emerald-500/40 text-[10px] font-black text-emerald-900 dark:text-emerald-200 inline-flex items-center gap-1">
                <Cloud className="w-3 h-3" />
                <span>{lang === 'fr' ? 'Publié dans Firestore ✓' : 'منشور في Firestore ✓'}</span>
              </span>
            ) : (
              <span className="px-2 py-0.5 rounded-md bg-stone-200 dark:bg-zinc-800 border border-stone-300 dark:border-zinc-700 text-[10px] font-black text-stone-700 dark:text-zinc-300 inline-flex items-center gap-1">
                <CloudOff className="w-3 h-3" />
                <span>{lang === 'fr' ? 'Local uniquement' : 'محلي فقط'}</span>
              </span>
            )}
          </h4>
          <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5 flex flex-wrap items-center gap-2">
            <span>
              {pickLang(lang, {
                ar: 'لا يغيّر السجلات السابقة للحجوزات أو لاكيس — يُطبّق على الحسابات والعروض القادمة فقط.',
                fr: 'Ne modifie pas l’historique des réservations ni de la Caisse — appliqué aux prochains tickets.',
                en: 'Does not overwrite past bookings or Caisse history — applies going forward.',
              })}
            </span>
            {liveConfig.updatedAt && (
              <BidiToken className="font-mono text-[10px] text-zinc-400">
                {formatDateTimeDMY(liveConfig.updatedAt, timeMode)}
              </BidiToken>
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportJson}
            className="px-3 py-2 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 text-xs font-bold text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>JSON</span>
          </button>
          <button
            type="button"
            onClick={handleResetAll}
            disabled={saving}
            className="px-3 py-2 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 text-xs font-bold text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>{pickLang(lang, { ar: 'افتراضي', fr: 'Défaut', en: 'Defaults' })}</span>
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={saving}
            className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-xs font-black inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 shadow-sm"
          >
            <Save className="w-3.5 h-3.5" />
            <span>
              {saving
                ? pickLang(lang, { ar: 'جاري الحفظ...', fr: 'Enregistrement...', en: 'Saving...' })
                : pickLang(lang, { ar: 'حفظ القواعد', fr: 'Enregistrer', en: 'Save Rules' })}
            </span>
          </button>
        </div>
      </div>

      {(saveFeedback || (syncMeta.status === 'failed' && syncMeta.lastErrorCode && !dirty)) && (() => {
        const isCloudSuccess = saveFeedback?.kind === 'cloud';
        const resolvedCode = saveFeedback?.errorCode || syncMeta.lastErrorCode;
        const resolvedDocPath =
          saveFeedback?.docPath ||
          syncMeta.lastErrorDocPath ||
          `${LOYALTY_CONFIG_COLLECTION}/${LOYALTY_CONFIG_DOC_ID}`;
        const resolvedOperation = saveFeedback?.operation || syncMeta.lastErrorOperation || 'setDoc';
        const resolvedDbId = saveFeedback?.databaseId || syncMeta.databaseId;
        const resolvedErrMsg = saveFeedback?.errorMessage || syncMeta.lastErrorMessage;
        const headline =
          saveFeedback?.message ||
          `فشل النشر في Firestore ✗ (${resolvedCode || 'unknown'})`;

        return (
          <div
            className={`p-3.5 rounded-xl border text-xs space-y-2 ${
              isCloudSuccess
                ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-300 dark:border-emerald-500/40 text-emerald-900 dark:text-emerald-200'
                : 'bg-rose-50 dark:bg-rose-950/30 border-rose-300 dark:border-rose-500/40 text-rose-950 dark:text-rose-100'
            }`}
          >
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="flex items-start gap-2 min-w-0 flex-1">
                {isCloudSuccess ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600 dark:text-emerald-400" />
                ) : (
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600 dark:text-rose-400" />
                )}
                <div className="space-y-1 min-w-0 flex-1">
                  <div className="font-black flex flex-wrap items-center gap-1.5">
                    <span>{headline}</span>
                    {!isCloudSuccess && resolvedCode && (
                      <span dir="ltr" className="px-1.5 py-0.5 rounded bg-rose-600 text-white text-[10px] font-mono">
                        {resolvedCode}
                      </span>
                    )}
                    {!isCloudSuccess && (
                      <span dir="ltr" className="px-1.5 py-0.5 rounded bg-white/80 dark:bg-zinc-900 border border-rose-300 dark:border-rose-500/40 text-[10px] font-mono">
                        {`${resolvedOperation} → ${resolvedDocPath}`}
                      </span>
                    )}
                    {!isCloudSuccess && resolvedDbId && (
                      <span dir="ltr" className="px-1.5 py-0.5 rounded bg-white/80 dark:bg-zinc-900 border border-rose-300 dark:border-rose-500/40 text-[10px] font-mono">
                        {`DB: ${resolvedDbId}`}
                      </span>
                    )}
                  </div>
                  {!isCloudSuccess && resolvedErrMsg && (
                    <p dir="ltr" className="text-[10px] font-mono text-rose-800 dark:text-rose-200 break-all">
                      {resolvedErrMsg}
                    </p>
                  )}
                </div>
              </div>

              {!isCloudSuccess && (
                <button
                  type="button"
                  onClick={() => setRuleHintExpanded((p) => !p)}
                  className="px-2.5 py-1 rounded-lg bg-white dark:bg-zinc-900 border border-rose-300 dark:border-rose-500/40 text-[10.5px] font-black cursor-pointer inline-flex items-center gap-1 shrink-0"
                >
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>قاعدة Firestore المطلوبة</span>
                  {ruleHintExpanded ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                </button>
              )}
            </div>

            {!isCloudSuccess && ruleHintExpanded && (
              <div className="p-2.5 rounded-lg bg-white dark:bg-zinc-950 border border-rose-200 dark:border-zinc-800 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-bold text-stone-600 dark:text-zinc-400">
                    مقتطف لإضافته داخل <BidiToken className="font-mono">match /settings/&#123;settingId&#125;</BidiToken> فقط:
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleCopyRuleSnippet()}
                    className="px-2 py-0.5 rounded bg-stone-100 dark:bg-zinc-900 border border-stone-300 dark:border-zinc-700 text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    {copiedRuleHint ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                    <span>{copiedRuleHint ? 'تم النسخ' : 'نسخ'}</span>
                  </button>
                </div>
                <pre
                  dir="ltr"
                  className="text-[10px] font-mono bg-stone-50 dark:bg-zinc-900 p-2 rounded border border-stone-200 dark:border-zinc-800 whitespace-pre-wrap break-all text-slate-800 dark:text-zinc-200"
                >
                  {LOYALTY_CONFIG_SECURITY_RULE_SNIPPET}
                </pre>
              </div>
            )}
          </div>
        );
      })()}

      {/* Earning & Conversion Rules */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="p-4 rounded-2xl bg-white dark:bg-[#111216] border border-zinc-200 dark:border-zinc-800 space-y-3">
          <div className="flex items-center gap-2 text-xs font-black text-zinc-900 dark:text-white">
            <Coins className="w-4 h-4 text-amber-500" />
            <span>
              {pickLang(lang, {
                ar: 'قواعد الكسب والتحويل النقدي',
                fr: 'Règles de gain & conversion cash',
                en: 'Earning & Cash Conversion Rules',
              })}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3 text-xs">
            <div>
              <label className="block font-bold text-zinc-700 dark:text-zinc-300 mb-1">
                {pickLang(lang, {
                  ar: 'MAD لكل نقطة واحدة',
                  fr: 'MAD par 1 point',
                  en: 'MAD per 1 point',
                })}
              </label>
              <input
                type="number"
                min={1}
                max={200}
                value={draft.madPerPoint}
                onChange={(e) => updateField('madPerPoint', Math.max(1, Number(e.target.value) || 10))}
                className="w-full px-3 py-2 rounded-xl bg-zinc-50 dark:bg-black border border-zinc-300 dark:border-zinc-700 font-mono font-bold text-zinc-900 dark:text-white"
              />
              <span className="text-[10px] text-zinc-500 flex flex-wrap items-center gap-1 mt-1">
                <span>{pickLang(lang, { ar: 'مثال:', fr: 'Ex :', en: 'Ex:' })}</span>
                <BidiToken className="font-mono font-bold">
                  1 pt / {draft.madPerPoint} MAD
                </BidiToken>
              </span>
            </div>

            <div>
              <label className="block font-bold text-zinc-700 dark:text-zinc-300 mb-1">
                {pickLang(lang, {
                  ar: 'عدد النقط لكل 1 MAD',
                  fr: 'Points par 1 MAD',
                  en: 'Points per 1 MAD',
                })}
              </label>
              <input
                type="number"
                min={1}
                max={200}
                value={draft.pointsPerMad}
                onChange={(e) => updateField('pointsPerMad', Math.max(1, Number(e.target.value) || 10))}
                className="w-full px-3 py-2 rounded-xl bg-zinc-50 dark:bg-black border border-zinc-300 dark:border-zinc-700 font-mono font-bold text-zinc-900 dark:text-white"
              />
              <div className="flex flex-wrap items-center gap-1.5 mt-1 text-[10px] text-emerald-600 dark:text-emerald-400 font-bold">
                <BidiToken className="font-mono">50 pts = {preview50} MAD</BidiToken>
                <span aria-hidden="true">·</span>
                <BidiToken className="font-mono">100 pts = {preview100} MAD</BidiToken>
              </div>
            </div>

            <div>
              <label className="block font-bold text-zinc-700 dark:text-zinc-300 mb-1">
                {pickLang(lang, {
                  ar: 'الحد الأقصى للخصم / تذكرة (MAD)',
                  fr: 'Remise max / ticket (MAD)',
                  en: 'Max discount / ticket (MAD)',
                })}
              </label>
              <input
                type="number"
                min={0}
                max={500}
                value={draft.maxDiscountPerTicketMAD}
                onChange={(e) =>
                  updateField('maxDiscountPerTicketMAD', Math.max(0, Number(e.target.value) || 0))
                }
                className="w-full px-3 py-2 rounded-xl bg-zinc-50 dark:bg-black border border-zinc-300 dark:border-zinc-700 font-mono font-bold text-zinc-900 dark:text-white"
              />
            </div>

            <div>
              <label className="block font-bold text-zinc-700 dark:text-zinc-300 mb-1">
                {pickLang(lang, {
                  ar: 'عدد الزيارات لكل عتبة هدية',
                  fr: 'Visites par palier cadeau',
                  en: 'Visits per milestone',
                })}
              </label>
              <input
                type="number"
                min={2}
                max={50}
                value={draft.visitMilestoneStep}
                onChange={(e) =>
                  updateField('visitMilestoneStep', Math.max(2, Math.round(Number(e.target.value) || 5)))
                }
                className="w-full px-3 py-2 rounded-xl bg-zinc-50 dark:bg-black border border-zinc-300 dark:border-zinc-700 font-mono font-bold text-zinc-900 dark:text-white"
              />
            </div>

            <div>
              <label className="block font-bold text-zinc-700 dark:text-zinc-300 mb-1">
                {pickLang(lang, {
                  ar: 'أدنى نقط / زيارة',
                  fr: 'Min pts / visite',
                  en: 'Min pts / visit',
                })}
              </label>
              <input
                type="number"
                min={0}
                max={50}
                value={draft.minPointsPerVisit}
                onChange={(e) =>
                  updateField('minPointsPerVisit', Math.max(0, Math.round(Number(e.target.value) || 0)))
                }
                className="w-full px-3 py-2 rounded-xl bg-zinc-50 dark:bg-black border border-zinc-300 dark:border-zinc-700 font-mono font-bold text-zinc-900 dark:text-white"
              />
            </div>

            <div>
              <label className="block font-bold text-zinc-700 dark:text-zinc-300 mb-1">
                {pickLang(lang, {
                  ar: 'أقصى نقط / زيارة',
                  fr: 'Max pts / visite',
                  en: 'Max pts / visit',
                })}
              </label>
              <input
                type="number"
                min={1}
                max={500}
                value={draft.maxPointsPerVisit}
                onChange={(e) =>
                  updateField('maxPointsPerVisit', Math.max(1, Math.round(Number(e.target.value) || 50)))
                }
                className="w-full px-3 py-2 rounded-xl bg-zinc-50 dark:bg-black border border-zinc-300 dark:border-zinc-700 font-mono font-bold text-zinc-900 dark:text-white"
              />
            </div>
          </div>

          {/* Stacking Toggle */}
          <button
            type="button"
            onClick={() =>
              updateField('allowStackingMilestoneAndPoints', !draft.allowStackingMilestoneAndPoints)
            }
            className={`w-full p-3 rounded-xl border flex items-center justify-between gap-3 text-start cursor-pointer transition-colors ${
              draft.allowStackingMilestoneAndPoints
                ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-400 text-emerald-900 dark:text-emerald-200'
                : 'bg-zinc-50 dark:bg-zinc-900 border-zinc-200 dark:border-zinc-700 text-zinc-800 dark:text-zinc-200'
            }`}
          >
            <div className="flex items-start gap-2">
              <Layers className="w-4 h-4 shrink-0 mt-0.5 text-amber-500" />
              <div>
                <div className="text-xs font-black">
                  {pickLang(lang, {
                    ar: 'السماح بدمج هدية الزيارات مع خصم النقط؟',
                    fr: 'Cumuler cadeau visite + remise points ?',
                    en: 'Allow stacking visit milestone + points discount?',
                  })}
                </div>
                <div className="text-[11px] opacity-80">
                  {draft.allowStackingMilestoneAndPoints
                    ? pickLang(lang, {
                        ar: 'مفعّل: يمكن للزبون استعمال مكافأة الزيارات وخصم النقط معاً في نفس الحجز.',
                        fr: 'Activé : cumul autorisé sur la même réservation.',
                        en: 'Enabled: both rewards can apply on the same booking.',
                      })
                    : pickLang(lang, {
                        ar: 'معطّل (موصى به): مكافأة واحدة فقط لكل حجز لحماية هامش الربح.',
                        fr: 'Désactivé (recommandé) : une seule récompense par réservation.',
                        en: 'Disabled (recommended): one reward per booking to protect margins.',
                      })}
                </div>
              </div>
            </div>
            <span
              className={`px-2.5 py-1 rounded-lg text-[10px] font-black shrink-0 ${
                draft.allowStackingMilestoneAndPoints
                  ? 'bg-emerald-600 text-white'
                  : 'bg-zinc-300 dark:bg-zinc-700 text-zinc-800 dark:text-zinc-200'
              }`}
            >
              {draft.allowStackingMilestoneAndPoints
                ? pickLang(lang, { ar: 'مسموح', fr: 'OUI', en: 'ON' })
                : pickLang(lang, { ar: 'ممنوع', fr: 'NON', en: 'OFF' })}
            </span>
          </button>
        </div>

        {/* Cash Conversion Tiers & Optional Service Rewards */}
        <div className="space-y-4">
          {/* Cash Tiers */}
          <div className="p-4 rounded-2xl bg-white dark:bg-[#111216] border border-zinc-200 dark:border-zinc-800 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs font-black text-zinc-900 dark:text-white flex items-center gap-1.5">
                <Coins className="w-4 h-4 text-emerald-500" />
                <span>
                  {pickLang(lang, {
                    ar: 'شرائح تحويل النقط إلى خصم نقدي',
                    fr: 'Paliers de conversion points → MAD',
                    en: 'Cash Discount Tiers',
                  })}
                </span>
              </div>
              <button
                type="button"
                onClick={handleAddCashTier}
                className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3 h-3" />
                <span>{pickLang(lang, { ar: 'إضافة', fr: 'Ajouter', en: 'Add' })}</span>
              </button>
            </div>

            <div className="space-y-2">
              {draft.cashTiers.map((tier, idx) => {
                const derivedPts = Math.max(
                  1,
                  Math.round(Math.max(1, Number(tier.discountMAD) || 1) * Math.max(1, Number(draft.pointsPerMad) || 10))
                );
                return (
                  <div
                    key={tier.id}
                    className="p-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-900/70 border border-zinc-200 dark:border-zinc-800 flex flex-wrap items-center gap-2 text-xs"
                  >
                    <input
                      type="checkbox"
                      checked={tier.enabled}
                      onChange={(e) => handleUpdateCashTier(idx, { enabled: e.target.checked })}
                      className="w-4 h-4 accent-emerald-600 cursor-pointer"
                    />
                    <span className="px-2 py-1 rounded-lg bg-amber-500/10 border border-amber-500/30 font-mono font-black text-amber-800 dark:text-amber-300 text-[11px]">
                      <BidiToken>{derivedPts} pts</BidiToken>
                    </span>
                    <span className="text-[11px] text-zinc-500">=</span>
                    <div className="flex items-center gap-1" dir="ltr">
                      <input
                        type="number"
                        min={1}
                        max={500}
                        value={tier.discountMAD}
                        onChange={(e) =>
                          handleUpdateCashTier(idx, {
                            discountMAD: Math.max(1, Number(e.target.value) || 5),
                          })
                        }
                        className="w-16 px-2 py-1 rounded-lg bg-white dark:bg-black border border-zinc-300 dark:border-zinc-700 font-mono font-bold text-center text-emerald-700 dark:text-emerald-300 tabular-nums"
                      />
                      <span className="text-[11px] text-zinc-500 font-mono">MAD</span>
                    </div>
                    <input
                      type="text"
                      value={lang === 'fr' ? tier.labelFr || '' : lang === 'en' ? tier.labelEn || '' : tier.labelAr || ''}
                      onChange={(e) =>
                        handleUpdateCashTier(
                          idx,
                          lang === 'fr'
                            ? { labelFr: e.target.value }
                            : lang === 'en'
                            ? { labelEn: e.target.value }
                            : { labelAr: e.target.value }
                        )
                      }
                      placeholder={pickLang(lang, {
                        ar: 'اسم العرض',
                        fr: 'Libellé',
                        en: 'Label',
                      })}
                      className="flex-1 min-w-[110px] px-2 py-1 rounded-lg bg-white dark:bg-black border border-zinc-300 dark:border-zinc-700 text-[11px] text-zinc-900 dark:text-white"
                    />
                    {draft.cashTiers.length > 1 && (
                      <button
                        type="button"
                        onClick={() => handleRemoveCashTier(idx)}
                        className="p-1.5 rounded-lg text-red-500 hover:bg-red-500/10 cursor-pointer"
                        aria-label="Remove tier"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Optional Service Rewards (strictly derived from real service price × pointsPerMad) */}
          <div className="p-4 rounded-2xl bg-white dark:bg-[#111216] border border-zinc-200 dark:border-zinc-800 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-black text-zinc-900 dark:text-white flex items-center gap-1.5">
                <Gift className="w-4 h-4 text-purple-500" />
                <span>
                  {pickLang(lang, {
                    ar: 'مكافآت الخدمات الاختيارية بالنقط',
                    fr: 'Récompenses services optionnelles (points)',
                    en: 'Optional Service Rewards (Points)',
                  })}
                </span>
              </div>
              <span className="text-[10px] font-bold text-purple-700 dark:text-purple-300">
                <BidiToken>{`price × ${draft.pointsPerMad} pts`}</BidiToken>
              </span>
            </div>

            <div className="space-y-2">
              {draft.serviceRewards.map((sr, idx) => {
                const linkedServiceId = getServiceRewardLinkedServiceId(sr);
                const realPrice = getRealServicePriceMAD(linkedServiceId, priceMap);
                const derivedCost = getServiceRewardPointsCost(sr, priceMap, draft);
                return (
                  <div
                    key={sr.id}
                    className="p-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-900/70 border border-zinc-200 dark:border-zinc-800 flex flex-wrap items-center gap-2 text-xs"
                  >
                    <input
                      type="checkbox"
                      checked={sr.enabled}
                      onChange={(e) => handleUpdateServiceReward(idx, { enabled: e.target.checked })}
                      className="w-4 h-4 accent-purple-600 cursor-pointer"
                    />
                    <div className="min-w-[120px] flex-1">
                      <div className="font-bold text-zinc-800 dark:text-zinc-200">
                        {lang === 'fr' ? sr.labelFr : lang === 'en' ? sr.labelEn : sr.labelAr}
                      </div>
                      <div className="text-[10px] text-zinc-500 dark:text-zinc-400">
                        {realPrice !== null ? (
                          <BidiToken className="font-mono">{`${realPrice} MAD × ${draft.pointsPerMad}`}</BidiToken>
                        ) : (
                          '—'
                        )}
                      </div>
                    </div>
                    <div className="px-2.5 py-1 rounded-lg bg-purple-500/10 border border-purple-500/30 text-purple-800 dark:text-purple-200 font-mono font-black text-xs ms-auto">
                      {derivedCost !== null ? <BidiToken>{derivedCost} pts</BidiToken> : '—'}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Points-per-Service Mapping */}
      <div className="p-4 rounded-2xl bg-white dark:bg-[#111216] border border-zinc-200 dark:border-zinc-800 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h5 className="text-xs font-black text-zinc-900 dark:text-white">
              {pickLang(lang, {
                ar: 'توزيع النقط لكل خدمة (اتركه فارغاً للحساب التلقائي)',
                fr: 'Points par service (laisser vide = formule automatique)',
                en: 'Points per Service Mapping (blank = auto formula)',
              })}
            </h5>
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400 flex flex-wrap items-center gap-1.5">
              <span>
                {pickLang(lang, {
                  ar: 'المعادلة التلقائية للكسب:',
                  fr: 'Formule auto gain :',
                  en: 'Auto earn formula:',
                })}
              </span>
              <BidiToken className="font-mono font-bold">{`price ÷ ${draft.madPerPoint} MAD`}</BidiToken>
              <span aria-hidden="true">·</span>
              <span>
                {pickLang(lang, {
                  ar: 'الاستبدال مجاناً:',
                  fr: 'Coût échange :',
                  en: 'Redeem cost:',
                })}
              </span>
              <BidiToken className="font-mono font-bold">{`price × ${draft.pointsPerMad} pts`}</BidiToken>
            </p>
          </div>
          {Object.keys(draft.servicePointsOverrides || {}).length > 0 && (
            <button
              type="button"
              onClick={handleResetServiceOverrides}
              className="px-2.5 py-1.5 rounded-lg border border-zinc-300 dark:border-zinc-700 text-[11px] font-bold text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
            >
              {pickLang(lang, {
                ar: 'مسح التخصيصات',
                fr: 'Réinitialiser tout',
                en: 'Clear Overrides',
              })}
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-2">
          {BASE_SERVICES.map((srv) => {
            const realPrice = getRealServicePriceMAD(srv.id, priceMap);
            const formulaPts =
              realPrice !== null
                ? Math.max(1, Math.round(realPrice / Math.max(1, draft.madPerPoint)))
                : null;
            const redeemPts =
              realPrice !== null ? Math.round(realPrice * Math.max(1, draft.pointsPerMad)) : null;
            const hasOv = Object.prototype.hasOwnProperty.call(
              draft.servicePointsOverrides || {},
              srv.id
            );
            const ovVal = hasOv ? draft.servicePointsOverrides[srv.id] : '';
            const effectivePts = hasOv ? Number(ovVal) : formulaPts;
            const serviceName = srv.name[lang] || srv.name.ar || srv.name.fr;

            return (
              <div
                key={srv.id}
                className={`p-2.5 rounded-xl border flex items-center justify-between gap-2 text-xs ${
                  hasOv
                    ? 'bg-amber-50/70 dark:bg-amber-950/20 border-amber-300 dark:border-amber-500/40'
                    : 'bg-zinc-50 dark:bg-zinc-900/60 border-zinc-200 dark:border-zinc-800'
                }`}
              >
                <div className="min-w-0">
                  <div className="font-bold text-zinc-900 dark:text-white truncate">{serviceName}</div>
                  <div className="flex flex-wrap items-center gap-1.5 mt-0.5 text-[10px] text-zinc-500 dark:text-zinc-400">
                    <BidiToken className="font-mono font-bold text-zinc-700 dark:text-zinc-200">
                      {realPrice !== null ? `${realPrice} MAD` : '—'}
                    </BidiToken>
                    <span aria-hidden="true">·</span>
                    <BidiToken className="font-mono text-amber-700 dark:text-amber-300">
                      {formulaPts !== null ? `+${formulaPts} pts` : '—'}
                    </BidiToken>
                    <span aria-hidden="true">·</span>
                    <BidiToken className="font-mono text-purple-700 dark:text-purple-300">
                      {redeemPts !== null ? `${redeemPts} pts` : '—'}
                    </BidiToken>
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0" dir="ltr">
                  <input
                    type="number"
                    min={0}
                    max={500}
                    placeholder={formulaPts !== null ? String(formulaPts) : '—'}
                    value={ovVal}
                    onChange={(e) => handleServiceOverrideChange(srv.id, e.target.value)}
                    className="w-14 px-2 py-1 rounded-lg bg-white dark:bg-black border border-zinc-300 dark:border-zinc-700 font-mono font-bold text-center text-amber-700 dark:text-amber-300 tabular-nums"
                  />
                  <BidiToken className="text-[10px] font-mono font-bold text-zinc-500 min-w-[24px] text-center">
                    {effectivePts !== null ? `=${effectivePts}` : '—'}
                  </BidiToken>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
