import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Check,
  ChevronDown,
  ChevronUp,
  Cloud,
  CloudOff,
  Copy,
  Download,
  Edit3,
  Eye,
  EyeOff,
  Loader2,
  Moon,
  Plus,
  Printer,
  RotateCcw,
  Save,
  ShieldCheck,
  Sun,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { pickLang } from '../utils/i18n';
import { showToast } from '../utils/notifications';
import {
  SALON_RULES_SECURITY_RULE_SNIPPET,
  SALON_RULE_ICON_OPTIONS,
  SalonRuleIconKey,
  SalonRuleItem,
  SalonRulesExportPageSize,
  SalonRulesExportTheme,
  addSalonRuleItem,
  deleteSalonRuleItem,
  exportSalonRulesJson,
  importSalonRulesJson,
  moveSalonRuleItem,
  publishSalonRulesConfigToFirestore,
  resetSalonRulesConfigToDefaults,
  updateSalonRuleItem,
  useSalonRulesConfig,
  useSalonRulesSyncMeta,
} from '../utils/salonRulesConfig';
import {
  SALON_RULES_PAGE_SPECS,
  SalonRulesExportFormat,
  exportSalonRulesPoster,
} from '../utils/salonRulesExport';
import {
  formatSalonDisplayPhone,
  useSalonProfileSettings,
} from '../utils/salonSettingsStore';
import { useSiteBrandConfig } from '../utils/siteBrandStore';
import { formatDateTimeDMY, useTimeFormatMode } from '../utils/dateFormat';
import { BidiToken } from './BidiToken';
import { SalonRulesCard } from './SalonRulesCard';

interface SalonRulesAdminControlProps {
  staffName?: string;
}

export const SalonRulesAdminControl: React.FC<SalonRulesAdminControlProps> = ({
  staffName = 'Hassan',
}) => {
  const { lang } = useLanguage();
  useTimeFormatMode();
  const [config, setConfig] = useSalonRulesConfig();
  const syncMeta = useSalonRulesSyncMeta();
  const salonSettings = useSalonProfileSettings();
  const siteBrand = useSiteBrandConfig();

  const [expanded, setExpanded] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [triggerAutoPrint, setTriggerAutoPrint] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);

  // Export options (Theme, Page size, File format)
  const [exportFormat, setExportFormat] = useState<SalonRulesExportFormat>('pdf');
  const [downloading, setDownloading] = useState(false);

  // Firestore publish & rule hint state
  const [publishing, setPublishing] = useState(false);
  const [ruleHintExpanded, setRuleHintExpanded] = useState(false);
  const [copiedRuleHint, setCopiedRuleHint] = useState(false);

  // Add / Edit rule state
  const [editingRuleId, setEditingRuleId] = useState<string | null>(null);
  const [draftTitleAr, setDraftTitleAr] = useState('');
  const [draftDescAr, setDraftDescAr] = useState('');
  const [draftIcon, setDraftIcon] = useState<SalonRuleIconKey>('wait');
  const [draftIsProhibition, setDraftIsProhibition] = useState(false);
  const [formOpen, setFormOpen] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const activeTheme: SalonRulesExportTheme = config.exportTheme || 'dark_gold';
  const activePageSize: SalonRulesExportPageSize = config.exportPageSize || 'a4';
  const visibleCount = config.rules.filter((r) => r.visible).length;

  const phoneDisplay = formatSalonDisplayPhone(
    siteBrand.phoneDisplay || salonSettings.salonPhone || '+212 6 35 39 25 03'
  );
  const displayUrl = 'www.salonboumlik.com';
  const websiteFullUrl = 'https://www.salonboumlik.com/rules';
  const mapsUrl = (siteBrand.mapsUrl || salonSettings.googleMapsUrl || '').trim();

  const enabledSocials = useMemo(
    () =>
      (siteBrand.socialLinks || [])
        .filter((s) => s.enabled && (s.handle || s.url))
        .map((s) => ({
          id: s.id,
          label: s.label || s.platform,
          handle: s.handle || s.url,
          url: s.url,
        })),
    [siteBrand.socialLinks]
  );

  const openAddForm = (preset?: {
    titleAr: string;
    descAr: string;
    icon: SalonRuleIconKey;
    isProhibition: boolean;
  }) => {
    setEditingRuleId(null);
    setDraftTitleAr(preset?.titleAr || '');
    setDraftDescAr(preset?.descAr || '');
    setDraftIcon(preset?.icon || 'respect');
    setDraftIsProhibition(preset?.isProhibition ?? false);
    setFormOpen(true);
    setExpanded(true);
  };

  const openEditForm = (rule: SalonRuleItem) => {
    setEditingRuleId(rule.id);
    setDraftTitleAr(rule.titleAr);
    setDraftDescAr(rule.descAr);
    setDraftIcon(rule.icon);
    setDraftIsProhibition(rule.isProhibition);
    setFormOpen(true);
  };

  const handleSaveRuleForm = (e: React.FormEvent) => {
    e.preventDefault();
    const titleAr = draftTitleAr.trim();
    if (!titleAr) {
      showToast('أدخل نص القاعدة أولاً', '', 'warning');
      return;
    }
    if (editingRuleId) {
      updateSalonRuleItem(editingRuleId, {
        titleAr,
        descAr: draftDescAr.trim(),
        icon: draftIcon,
        isProhibition: draftIsProhibition,
      });
      showToast('تم تحديث القاعدة بنجاح', '', 'success');
    } else {
      addSalonRuleItem({
        titleAr,
        descAr: draftDescAr.trim(),
        icon: draftIcon,
        isProhibition: draftIsProhibition,
        visible: true,
        titleFr: titleAr,
        titleEn: titleAr,
      });
      showToast('تمت إضافة القاعدة الجديدة', '', 'success');
    }
    setFormOpen(false);
    setEditingRuleId(null);
    setDraftTitleAr('');
    setDraftDescAr('');
  };

  const handleDownloadExport = async () => {
    if (downloading) return;
    setDownloading(true);
    try {
      const filename = await exportSalonRulesPoster(
        {
          config,
          theme: activeTheme,
          pageSize: activePageSize,
          phoneDisplay,
          displayUrl,
          websiteFullUrl,
          mapsUrl,
          enabledSocials,
          logoUrl: siteBrand.siteLogoUrl,
        },
        exportFormat
      );
      showToast(
        pickLang(lang, {
          ar: `تم تحميل البوستر (${exportFormat.toUpperCase()} • ${activePageSize.toUpperCase()}) ✓`,
          fr: `Poster téléchargé (${exportFormat.toUpperCase()} • ${activePageSize.toUpperCase()}) ✓`,
          en: `Poster downloaded (${exportFormat.toUpperCase()} • ${activePageSize.toUpperCase()}) ✓`,
        }),
        filename,
        'success'
      );
    } catch (err) {
      showToast(
        'تعذّر تصدير البوستر',
        err instanceof Error ? err.message : '',
        'warning'
      );
    } finally {
      setDownloading(false);
    }
  };

  const handlePublishFirestore = async () => {
    if (publishing) return;
    setPublishing(true);
    try {
      const res = await publishSalonRulesConfigToFirestore(config, staffName);
      if (res.ok) {
        setRuleHintExpanded(false);
        showToast(
          pickLang(lang, {
            ar: 'منشور في Firestore ✓',
            fr: 'Publié dans Firestore ✓',
            en: 'Published to Firestore ✓',
          }),
          `${res.docPath} • DB: ${res.databaseId}`,
          'success'
        );
      } else {
        if (res.code === 'permission-denied' || res.code === 'unauthenticated') {
          setRuleHintExpanded(true);
        }
        showToast(
          pickLang(lang, {
            ar: `فشل النشر في Firestore ✗ (${res.code || 'error'})`,
            fr: `Échec Firestore ✗ (${res.code || 'erreur'})`,
            en: `Firestore publish failed ✗ (${res.code || 'error'})`,
          }),
          `${res.operation} → ${res.docPath} (DB: ${res.databaseId})${res.message ? ` — ${res.message}` : ''}`,
          'warning'
        );
      }
    } finally {
      setPublishing(false);
    }
  };

  const handleCopyRuleSnippet = async () => {
    try {
      await navigator.clipboard.writeText(SALON_RULES_SECURITY_RULE_SNIPPET);
      setCopiedRuleHint(true);
      window.setTimeout(() => setCopiedRuleHint(false), 2000);
      showToast('تم نسخ مقتطف قاعدة Firestore', '', 'success');
    } catch {
      showToast('تعذّر النسخ التلقائي', '', 'warning');
    }
  };

  const handleExportJson = () => {
    const json = exportSalonRulesJson(config);
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'salon-boumlik-rules.json';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showToast('تم تصدير نسخة JSON من قوانين المحل', '', 'success');
  };

  const handleImportJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const result = importSalonRulesJson(text);
      if (result.ok) {
        showToast('تم استيراد قوانين المحل من ملف JSON بنجاح', '', 'success');
      } else {
        showToast('ملف JSON غير صالح', result.error, 'warning');
      }
    } catch {
      showToast('تعذر قراءة الملف', '', 'warning');
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const toggleFlag = (
    key: 'showHomeButton' | 'showSocialLinks' | 'showWebsiteAndMaps' | 'showQrCodes'
  ) => {
    setConfig({ ...config, [key]: !config[key] });
  };

  const syncBadge =
    syncMeta.status === 'published'
      ? {
          label: 'منشور في Firestore ✓',
          cls: 'bg-emerald-100 dark:bg-emerald-500/15 text-emerald-900 dark:text-emerald-300 border-emerald-300 dark:border-emerald-500/40',
          icon: <Cloud className="w-3 h-3" />,
        }
      : syncMeta.status === 'failed'
      ? {
          label: 'فشل النشر في Firestore ✗',
          cls: 'bg-rose-100 dark:bg-rose-500/15 text-rose-900 dark:text-rose-200 border-rose-300 dark:border-rose-500/40',
          icon: <CloudOff className="w-3 h-3" />,
        }
      : syncMeta.status === 'dirty'
      ? {
          label: 'غير منشور بعد',
          cls: 'bg-amber-100 dark:bg-amber-500/15 text-amber-900 dark:text-amber-300 border-amber-300 dark:border-amber-500/40',
          icon: <CloudOff className="w-3 h-3" />,
        }
      : {
          label: 'محلي فقط',
          cls: 'bg-stone-200 dark:bg-zinc-800 text-stone-700 dark:text-zinc-300 border-stone-300 dark:border-zinc-700',
          icon: <CloudOff className="w-3 h-3" />,
        };

  return (
    <>
      <div className="p-3.5 sm:p-4 rounded-2xl bg-stone-50 dark:bg-zinc-900/80 border border-amber-300/70 dark:border-[#D4AF37]/40 space-y-3 min-w-0">
        {/* Header Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 min-w-0">
            <span className="w-9 h-9 rounded-lg bg-[#0B0C10] border border-[#D4AF37]/60 flex items-center justify-center text-[#F5D77A] shrink-0">
              <ShieldCheck className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <div className="text-xs font-black text-slate-900 dark:text-white flex flex-wrap items-center gap-1.5">
                <span>
                  {pickLang(lang, {
                    ar: 'مدير «قوانين المحل» والبوستر',
                    fr: 'Gestionnaire « Règlement du Salon » & Poster',
                    en: 'Salon Rules & Poster Manager',
                  })}
                </span>
                <span className="px-2 py-0.5 rounded-md text-[10px] font-black border bg-amber-100 dark:bg-amber-500/15 text-amber-900 dark:text-amber-300 border-amber-300 dark:border-amber-500/35">
                  {visibleCount} / {config.rules.length}
                </span>
                <span
                  className={`px-2 py-0.5 rounded-md text-[10px] font-black border inline-flex items-center gap-1 ${syncBadge.cls}`}
                >
                  {syncBadge.icon}
                  <span>{syncBadge.label}</span>
                </span>
              </div>
              <p className="text-[11px] text-stone-600 dark:text-zinc-400 mt-0.5 leading-relaxed">
                {pickLang(lang, {
                  ar: 'تحرير كامل للقوانين، معاينة وتصدير PDF / PNG / JPG بمقاس A4 أو A3 وبثيم أسود-ذهبي أو أبيض.',
                  fr: 'Édition complète, aperçu et export PDF / PNG / JPG (A4 / A3 • Noir-Or ou Blanc).',
                  en: 'Full rule editing, live preview & PDF / PNG / JPG export (A4 / A3 • Dark Gold or Light).',
                })}
                {config.updatedAt && (
                  <>
                    {' • '}
                    <BidiToken className="font-mono text-[10.5px]">
                      {formatDateTimeDMY(config.updatedAt)}
                    </BidiToken>
                  </>
                )}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={publishing}
              onClick={() => void handlePublishFirestore()}
              className="min-h-[34px] px-3 py-1 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white text-xs font-black inline-flex items-center gap-1.5 cursor-pointer shadow-xs"
            >
              {publishing ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Cloud className="w-3.5 h-3.5" />
              )}
              <span>حفظ ونشر في Firestore</span>
            </button>

            <button
              type="button"
              onClick={() => setExpanded((p) => !p)}
              className="min-h-[34px] px-3 py-1 rounded-xl bg-amber-500 hover:bg-amber-400 text-black text-xs font-black inline-flex items-center gap-1 cursor-pointer"
            >
              <span>{expanded ? 'طي الإدارة' : 'إدارة القوانين'}</span>
              {expanded ? (
                <ChevronUp className="w-3.5 h-3.5" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5" />
              )}
            </button>
          </div>
        </div>

        {/* Export & Print Preset Bar (Matching Barber QR / Price List experience) */}
        <div className="p-2.5 sm:p-3 rounded-xl bg-white dark:bg-zinc-950 border border-stone-200 dark:border-zinc-800 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            {/* Theme Selector */}
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-black text-slate-700 dark:text-zinc-300">
                الثيم:
              </span>
              <div className="inline-flex rounded-lg p-0.5 bg-stone-100 dark:bg-zinc-900 border border-stone-200 dark:border-zinc-700">
                <button
                  type="button"
                  onClick={() => setConfig({ ...config, exportTheme: 'dark_gold' })}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-black inline-flex items-center gap-1 cursor-pointer transition-colors ${
                    activeTheme === 'dark_gold'
                      ? 'bg-[#0B0C10] text-[#F5D77A] border border-[#D4AF37]/60'
                      : 'text-stone-600 dark:text-zinc-400'
                  }`}
                >
                  <Moon className="w-3 h-3" />
                  <span>أسود / ذهبي</span>
                </button>
                <button
                  type="button"
                  onClick={() => setConfig({ ...config, exportTheme: 'light_print' })}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-black inline-flex items-center gap-1 cursor-pointer transition-colors ${
                    activeTheme === 'light_print'
                      ? 'bg-white text-slate-900 shadow-xs border border-amber-400/70'
                      : 'text-stone-600 dark:text-zinc-400'
                  }`}
                >
                  <Sun className="w-3 h-3" />
                  <span>أبيض (طباعة موفرة)</span>
                </button>
              </div>
            </div>

            {/* Size Preset Selector (A4 / A3) */}
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-black text-slate-700 dark:text-zinc-300">
                المقاس:
              </span>
              <div className="inline-flex rounded-lg p-0.5 bg-stone-100 dark:bg-zinc-900 border border-stone-200 dark:border-zinc-700">
                {(['a4', 'a3'] as const).map((sz) => (
                  <button
                    key={sz}
                    type="button"
                    onClick={() => setConfig({ ...config, exportPageSize: sz })}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-black cursor-pointer transition-colors ${
                      activePageSize === sz
                        ? 'bg-amber-500 text-black'
                        : 'text-stone-600 dark:text-zinc-400'
                    }`}
                  >
                    <BidiToken>{`${sz.toUpperCase()} (${SALON_RULES_PAGE_SPECS[sz].dimensionsMm})`}</BidiToken>
                  </button>
                ))}
              </div>
            </div>

            {/* File Format Selector (PDF / PNG / JPG) */}
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-black text-slate-700 dark:text-zinc-300">
                الصيغة:
              </span>
              <div className="inline-flex rounded-lg p-0.5 bg-stone-100 dark:bg-zinc-900 border border-stone-200 dark:border-zinc-700">
                {(['pdf', 'png', 'jpg'] as const).map((fmt) => (
                  <button
                    key={fmt}
                    type="button"
                    onClick={() => setExportFormat(fmt)}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-black uppercase cursor-pointer transition-colors ${
                      exportFormat === fmt
                        ? 'bg-emerald-600 text-white'
                        : 'text-stone-600 dark:text-zinc-400'
                    }`}
                  >
                    {fmt}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Preview / Download / Print Buttons */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-stone-100 dark:border-zinc-800">
            <span className="text-[10.5px] text-stone-500 dark:text-zinc-400">
              جاهز للتصدير الفوري بدقة عالية (<BidiToken>{`${SALON_RULES_PAGE_SPECS[activePageSize].widthPx}×${SALON_RULES_PAGE_SPECS[activePageSize].heightPx} px`}</BidiToken>)
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setTriggerAutoPrint(false);
                  setPreviewOpen(true);
                }}
                className="min-h-[34px] px-3 py-1 rounded-xl bg-stone-100 dark:bg-zinc-900 hover:bg-stone-200 dark:hover:bg-zinc-800 border border-stone-300 dark:border-zinc-700 text-slate-800 dark:text-zinc-200 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Eye className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                <span>معاينة حية</span>
              </button>

              <button
                type="button"
                disabled={downloading}
                onClick={() => void handleDownloadExport()}
                className="min-h-[34px] px-3.5 py-1 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white text-xs font-black inline-flex items-center gap-1.5 cursor-pointer shadow-xs"
              >
                {downloading ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Download className="w-3.5 h-3.5" />
                )}
                <span>
                  تحميل <BidiToken>{`${exportFormat.toUpperCase()} ${activePageSize.toUpperCase()}`}</BidiToken>
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setTriggerAutoPrint(true);
                  setPreviewOpen(true);
                }}
                className="min-h-[34px] px-3.5 py-1 rounded-xl bg-[#0B0C10] hover:bg-zinc-900 border border-[#D4AF37] text-[#F5D77A] text-xs font-black inline-flex items-center gap-1.5 cursor-pointer shadow-xs"
              >
                <Printer className="w-3.5 h-3.5 text-[#D4AF37]" />
                <span>
                  طباعة <BidiToken>{activePageSize.toUpperCase()}</BidiToken>
                </span>
              </button>
            </div>
          </div>
        </div>

        {/* Firestore Publish Failure Diagnostic + Safe Rule Snippet */}
        {(syncMeta.status === 'failed' || syncMeta.lastErrorCode) && syncMeta.status !== 'published' && (
          <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-300 dark:border-rose-500/40 text-rose-950 dark:text-rose-100 space-y-2 text-[11px]">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="flex items-start gap-2 min-w-0 flex-1">
                <AlertTriangle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                <div className="space-y-1 min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5 font-black">
                    <span>فشل النشر في Firestore ✗ (مع السبب)</span>
                    <span dir="ltr" className="px-1.5 py-0.5 rounded bg-rose-600 text-white text-[10px] font-mono">
                      {syncMeta.lastErrorCode || 'unknown'}
                    </span>
                    <span dir="ltr" className="px-1.5 py-0.5 rounded bg-white/80 dark:bg-zinc-900 border border-rose-300 dark:border-rose-500/40 text-[10px] font-mono">
                      {`${syncMeta.lastErrorOperation || 'setDoc'} → ${syncMeta.lastErrorDocPath || 'settings/salonRulesConfig'}`}
                    </span>
                    <span dir="ltr" className="px-1.5 py-0.5 rounded bg-white/80 dark:bg-zinc-900 border border-rose-300 dark:border-rose-500/40 text-[10px] font-mono">
                      {`DB: ${syncMeta.databaseId}`}
                    </span>
                  </div>
                  {syncMeta.lastErrorMessage && (
                    <p dir="ltr" className="text-[10px] font-mono text-rose-800 dark:text-rose-200 break-all">
                      {syncMeta.lastErrorMessage}
                    </p>
                  )}
                  <p className="text-[10.5px] opacity-90">
                    تم الاحتفاظ بمسودة محلية لتفادي ضياع التعديلات، لكن هذه النسخة غير منشورة للزبناء بعد.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setRuleHintExpanded((p) => !p)}
                className="px-2.5 py-1 rounded-lg bg-white dark:bg-zinc-900 border border-rose-300 dark:border-rose-500/40 text-[10.5px] font-black cursor-pointer inline-flex items-center gap-1 shrink-0"
              >
                <span>قاعدة Firestore المطلوبة</span>
                {ruleHintExpanded ? (
                  <ChevronUp className="w-3 h-3" />
                ) : (
                  <ChevronDown className="w-3 h-3" />
                )}
              </button>
            </div>

            {ruleHintExpanded && (
              <div className="p-2.5 rounded-lg bg-white dark:bg-zinc-950 border border-amber-200 dark:border-zinc-800 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-bold text-stone-600 dark:text-zinc-400">
                    مقتطف صغير لإضافته في <BidiToken className="font-mono">match /settings/&#123;settingId&#125;</BidiToken> فقط:
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleCopyRuleSnippet()}
                    className="px-2 py-0.5 rounded bg-stone-100 dark:bg-zinc-900 border border-stone-300 dark:border-zinc-700 text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    {copiedRuleHint ? (
                      <Check className="w-3 h-3 text-emerald-600" />
                    ) : (
                      <Copy className="w-3 h-3" />
                    )}
                    <span>{copiedRuleHint ? 'تم النسخ' : 'نسخ'}</span>
                  </button>
                </div>
                <pre
                  dir="ltr"
                  className="text-[10px] font-mono bg-stone-50 dark:bg-zinc-900 p-2 rounded border border-stone-200 dark:border-zinc-800 whitespace-pre-wrap break-all text-slate-800 dark:text-zinc-200"
                >
                  {SALON_RULES_SECURITY_RULE_SNIPPET}
                </pre>
              </div>
            )}
          </div>
        )}

        {/* Display Visibility Toggles */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 pt-2 border-t border-stone-200 dark:border-zinc-800">
          {[
            { key: 'showHomeButton' as const, label: 'زر الرئيسية والحجز' },
            { key: 'showSocialLinks' as const, label: 'التواصل الاجتماعي' },
            { key: 'showWebsiteAndMaps' as const, label: 'الموقع وGoogle Maps' },
            { key: 'showQrCodes' as const, label: 'رموز QR في البوستر' },
          ].map((item) => {
            const active = config[item.key];
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => toggleFlag(item.key)}
                className={`min-h-[36px] px-2.5 py-1.5 rounded-xl border text-[11px] font-bold flex items-center justify-between gap-1.5 cursor-pointer transition-colors ${
                  active
                    ? 'bg-emerald-50 dark:bg-emerald-950/35 border-emerald-300 dark:border-emerald-500/40 text-emerald-900 dark:text-emerald-200'
                    : 'bg-white dark:bg-zinc-950 border-stone-300 dark:border-zinc-700 text-stone-500 dark:text-zinc-400'
                }`}
              >
                <span className="truncate">{item.label}</span>
                {active ? (
                  <Eye className="w-3.5 h-3.5 shrink-0" />
                ) : (
                  <EyeOff className="w-3.5 h-3.5 shrink-0" />
                )}
              </button>
            );
          })}
        </div>

        {/* Expanded Full Manager */}
        {expanded && (
          <div className="space-y-3 pt-2 border-t border-stone-200 dark:border-zinc-800">
            {/* Poster Header/Subtitle/Footer Copy */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              <label className="block space-y-1 text-[11px]">
                <span className="font-bold text-slate-700 dark:text-zinc-300">عنوان البوستر</span>
                <input
                  type="text"
                  value={config.posterTitleAr}
                  onChange={(e) => setConfig({ ...config, posterTitleAr: e.target.value })}
                  className="w-full px-3 py-1.5 rounded-lg bg-white dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700 text-xs font-bold text-slate-900 dark:text-white"
                />
              </label>
              <label className="block space-y-1 text-[11px]">
                <span className="font-bold text-slate-700 dark:text-zinc-300">رسالة أسفل البوستر</span>
                <input
                  type="text"
                  value={config.footerNoteAr}
                  onChange={(e) => setConfig({ ...config, footerNoteAr: e.target.value })}
                  className="w-full px-3 py-1.5 rounded-lg bg-white dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700 text-xs font-bold text-slate-900 dark:text-white"
                />
              </label>
              <label className="block space-y-1 text-[11px] md:col-span-2">
                <span className="font-bold text-slate-700 dark:text-zinc-300">العنوان الفرعي / التقديم</span>
                <input
                  type="text"
                  value={config.posterSubtitleAr}
                  onChange={(e) => setConfig({ ...config, posterSubtitleAr: e.target.value })}
                  className="w-full px-3 py-1.5 rounded-lg bg-white dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700 text-xs text-slate-900 dark:text-white"
                />
              </label>
            </div>

            {/* Action Toolbar: Add / Late Policy Preset / JSON Export-Import / Reset */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => openAddForm()}
                  className="min-h-[34px] px-3 py-1 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-xs font-black inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>إضافة قاعدة جديدة</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    openAddForm({
                      titleAr: 'سياسة التأخير وعدم الحضور',
                      descAr: 'يُرجى الإخبار قبل الموعد بـ 30 دقيقة في حال التأخير أو الإلغاء لتنظيم الدور.',
                      icon: 'wait',
                      isProhibition: false,
                    })
                  }
                  className="min-h-[34px] px-2.5 py-1 rounded-xl bg-white dark:bg-zinc-950 border border-amber-300 dark:border-amber-500/40 text-amber-800 dark:text-amber-300 text-[11px] font-bold cursor-pointer"
                >
                  + سياسة التأخير
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleExportJson}
                  className="min-h-[32px] px-2.5 py-1 rounded-lg bg-white dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700 text-slate-700 dark:text-zinc-200 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                >
                  <Download className="w-3 h-3" />
                  <span>تصدير JSON</span>
                </button>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="min-h-[32px] px-2.5 py-1 rounded-lg bg-white dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700 text-slate-700 dark:text-zinc-200 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                >
                  <Upload className="w-3 h-3" />
                  <span>استيراد JSON</span>
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="application/json,.json"
                  onChange={handleImportJson}
                  className="hidden"
                />
                {confirmReset ? (
                  <div className="inline-flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        resetSalonRulesConfigToDefaults();
                        setConfirmReset(false);
                        showToast('تمت استعادة القوانين الافتراضية (12 قاعدة)', '', 'info');
                      }}
                      className="min-h-[32px] px-2.5 py-1 rounded-lg bg-rose-600 text-white text-[11px] font-black cursor-pointer"
                    >
                      تأكيد الاستعادة
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmReset(false)}
                      className="min-h-[32px] px-2 py-1 rounded-lg bg-stone-200 dark:bg-zinc-800 text-xs cursor-pointer"
                    >
                      إلغاء
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmReset(true)}
                    className="min-h-[32px] px-2.5 py-1 rounded-lg bg-white dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700 text-stone-600 dark:text-zinc-400 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>افتراضي</span>
                  </button>
                )}
              </div>
            </div>

            {/* Add / Edit Rule Form */}
            {formOpen && (
              <form
                onSubmit={handleSaveRuleForm}
                className="p-3 rounded-xl bg-white dark:bg-zinc-950 border border-amber-400/60 space-y-2.5"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-black text-amber-800 dark:text-amber-300">
                    {editingRuleId ? 'تعديل القاعدة' : 'إضافة قاعدة جديدة'}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setFormOpen(false);
                      setEditingRuleId(null);
                    }}
                    className="p-1 rounded-lg hover:bg-stone-100 dark:hover:bg-zinc-800 text-zinc-500 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    type="text"
                    required
                    placeholder="عنوان القاعدة (مثال: سياسة التأخير)"
                    value={draftTitleAr}
                    onChange={(e) => setDraftTitleAr(e.target.value)}
                    className="px-3 py-1.5 rounded-lg bg-stone-50 dark:bg-zinc-900 border border-stone-300 dark:border-zinc-700 text-xs font-bold text-slate-900 dark:text-white"
                  />
                  <select
                    value={draftIcon}
                    onChange={(e) => setDraftIcon(e.target.value as SalonRuleIconKey)}
                    className="px-3 py-1.5 rounded-lg bg-stone-50 dark:bg-zinc-900 border border-stone-300 dark:border-zinc-700 text-xs font-bold text-slate-900 dark:text-white"
                  >
                    {SALON_RULE_ICON_OPTIONS.map((opt) => (
                      <option key={opt.key} value={opt.key}>
                        {opt.labelAr}
                      </option>
                    ))}
                  </select>
                </div>

                <input
                  type="text"
                  placeholder="وصف مختصر (اختياري)"
                  value={draftDescAr}
                  onChange={(e) => setDraftDescAr(e.target.value)}
                  className="w-full px-3 py-1.5 rounded-lg bg-stone-50 dark:bg-zinc-900 border border-stone-300 dark:border-zinc-700 text-xs text-slate-900 dark:text-white"
                />

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-zinc-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={draftIsProhibition}
                      onChange={(e) => setDraftIsProhibition(e.target.checked)}
                      className="rounded border-stone-300 text-rose-600"
                    />
                    <span>علامة منع حمراء (ممنوع)</span>
                  </label>
                  <button
                    type="submit"
                    className="min-h-[34px] px-4 py-1 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>{editingRuleId ? 'حفظ التعديل' : 'إضافة للقوانين'}</span>
                  </button>
                </div>
              </form>
            )}

            {/* Reorderable Rules List */}
            <div className="space-y-1.5 max-h-96 overflow-y-auto pe-1">
              {config.rules.map((rule, idx) => (
                <div
                  key={rule.id}
                  className={`p-2.5 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${
                    rule.visible
                      ? 'bg-white dark:bg-zinc-950 border-stone-200 dark:border-zinc-800'
                      : 'bg-stone-100/80 dark:bg-zinc-900/40 border-dashed border-stone-300 dark:border-zinc-700 opacity-65'
                  }`}
                >
                  <div className="flex items-start gap-2 min-w-0">
                    <BidiToken className="font-mono text-[10px] font-black px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-500/15 text-amber-900 dark:text-amber-300 shrink-0 mt-0.5">
                      {String(idx + 1).padStart(2, '0')}
                    </BidiToken>
                    <div className="min-w-0">
                      <div className="text-xs font-black text-slate-900 dark:text-white flex flex-wrap items-center gap-1.5">
                        <span>{rule.titleAr}</span>
                        {rule.isProhibition && (
                          <span className="px-1.5 py-0.2 rounded bg-rose-100 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 text-[9.5px] font-bold">
                            منع
                          </span>
                        )}
                      </div>
                      {rule.descAr && (
                        <p className="text-[10.5px] text-stone-500 dark:text-zinc-400 truncate max-w-md">
                          {rule.descAr}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0 self-end sm:self-center">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => moveSalonRuleItem(rule.id, 'up')}
                      title="تحريك للأعلى"
                      className="p-1.5 rounded-lg border border-stone-200 dark:border-zinc-700 hover:bg-stone-100 dark:hover:bg-zinc-800 disabled:opacity-35 cursor-pointer"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === config.rules.length - 1}
                      onClick={() => moveSalonRuleItem(rule.id, 'down')}
                      title="تحريك للأسفل"
                      className="p-1.5 rounded-lg border border-stone-200 dark:border-zinc-700 hover:bg-stone-100 dark:hover:bg-zinc-800 disabled:opacity-35 cursor-pointer"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => updateSalonRuleItem(rule.id, { visible: !rule.visible })}
                      title={rule.visible ? 'إخفاء القاعدة' : 'إظهار القاعدة'}
                      className={`p-1.5 rounded-lg border cursor-pointer ${
                        rule.visible
                          ? 'border-emerald-300 dark:border-emerald-500/40 text-emerald-700 dark:text-emerald-300'
                          : 'border-stone-300 dark:border-zinc-700 text-stone-500'
                      }`}
                    >
                      {rule.visible ? (
                        <Eye className="w-3.5 h-3.5" />
                      ) : (
                        <EyeOff className="w-3.5 h-3.5" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => openEditForm(rule)}
                      title="تعديل القاعدة"
                      className="p-1.5 rounded-lg border border-stone-200 dark:border-zinc-700 text-amber-700 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-950/30 cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    {confirmDeleteId === rule.id ? (
                      <button
                        type="button"
                        onClick={() => {
                          deleteSalonRuleItem(rule.id);
                          setConfirmDeleteId(null);
                          showToast('تم حذف القاعدة', '', 'info');
                        }}
                        className="px-2 py-1 rounded-lg bg-rose-600 text-white text-[10px] font-black cursor-pointer"
                      >
                        تأكيد
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(rule.id)}
                        title="حذف القاعدة"
                        className="p-1.5 rounded-lg border border-stone-200 dark:border-zinc-700 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      <SalonRulesCard
        variant="modal"
        isOpen={previewOpen}
        onClose={() => {
          setPreviewOpen(false);
          setTriggerAutoPrint(false);
        }}
        autoPrint={triggerAutoPrint}
        onAutoPrintDone={() => setTriggerAutoPrint(false)}
        configOverride={config}
        initialTheme={activeTheme}
        initialPageSize={activePageSize}
        initialFormat={exportFormat}
      />
    </>
  );
};
