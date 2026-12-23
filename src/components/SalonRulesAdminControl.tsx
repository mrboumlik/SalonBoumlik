import React, { useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  ChevronUp,
  Download,
  Edit3,
  Eye,
  EyeOff,
  Plus,
  Printer,
  RotateCcw,
  Save,
  ShieldCheck,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { pickLang } from '../utils/i18n';
import { showToast } from '../utils/notifications';
import {
  SALON_RULE_ICON_OPTIONS,
  SalonRuleIconKey,
  SalonRuleItem,
  addSalonRuleItem,
  deleteSalonRuleItem,
  exportSalonRulesJson,
  importSalonRulesJson,
  moveSalonRuleItem,
  resetSalonRulesConfigToDefaults,
  updateSalonRuleItem,
  useSalonRulesConfig,
} from '../utils/salonRulesConfig';
import { formatDateTimeDMY, useTimeFormatMode } from '../utils/dateFormat';
import { BidiToken } from './BidiToken';
import { SalonRulesCard } from './SalonRulesCard';

export const SalonRulesAdminControl: React.FC = () => {
  const { lang } = useLanguage();
  useTimeFormatMode();
  const [config, setConfig] = useSalonRulesConfig();
  const [expanded, setExpanded] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [triggerAutoPrint, setTriggerAutoPrint] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);

  // Add / Edit rule state
  const [editingRuleId, setEditingRuleId] = useState<string | null>(null);
  const [draftTitleAr, setDraftTitleAr] = useState('');
  const [draftDescAr, setDraftDescAr] = useState('');
  const [draftIcon, setDraftIcon] = useState<SalonRuleIconKey>('wait');
  const [draftIsProhibition, setDraftIsProhibition] = useState(false);
  const [formOpen, setFormOpen] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const visibleCount = config.rules.filter((r) => r.visible).length;

  const openAddForm = (preset?: { titleAr: string; descAr: string; icon: SalonRuleIconKey; isProhibition: boolean }) => {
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

  const toggleFlag = (key: 'showHomeButton' | 'showSocialLinks' | 'showWebsiteAndMaps' | 'showQrCodes') => {
    setConfig({ ...config, [key]: !config[key] });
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
                    ar: 'مدير «قوانين المحل» والبوستر A4',
                    fr: 'Gestionnaire « Règlement du Salon » & A4',
                    en: 'Salon Rules Manager & A4 Sheet',
                  })}
                </span>
                <span className="px-2 py-0.5 rounded-md text-[10px] font-black border bg-amber-100 dark:bg-amber-500/15 text-amber-900 dark:text-amber-300 border-amber-300 dark:border-amber-500/35">
                  {visibleCount} / {config.rules.length}
                </span>
              </div>
              <p className="text-[11px] text-stone-600 dark:text-zinc-400 mt-0.5 leading-relaxed">
                {pickLang(lang, {
                  ar: 'إضافة وتعديل وترتيب وإخفاء كل قاعدة مع دعم النسخ الاحتياطي JSON (محلياً بدون المساس بـ Firestore).',
                  fr: 'Créer, modifier, réordonner et exporter en JSON (local, sans modifier Firestore).',
                  en: 'Add, edit, reorder, hide rules & export JSON locally without touching Firestore.',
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
              onClick={() => {
                setTriggerAutoPrint(false);
                setPreviewOpen(true);
              }}
              className="min-h-[34px] px-3 py-1 rounded-xl bg-white dark:bg-zinc-950 hover:bg-stone-100 dark:hover:bg-zinc-800 border border-stone-300 dark:border-zinc-700 text-slate-800 dark:text-zinc-200 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Eye className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
              <span>{pickLang(lang, { ar: 'معاينة', fr: 'Aperçu', en: 'Preview' })}</span>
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
              <span>{pickLang(lang, { ar: 'طباعة A4', fr: 'Imprimer A4', en: 'Print A4' })}</span>
            </button>

            <button
              type="button"
              onClick={() => setExpanded((p) => !p)}
              className="min-h-[34px] px-3 py-1 rounded-xl bg-amber-500 hover:bg-amber-400 text-black text-xs font-black inline-flex items-center gap-1 cursor-pointer"
            >
              <span>{expanded ? 'طي الإدارة' : 'إدارة القوانين'}</span>
              {expanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            </button>
          </div>
        </div>

        {/* Display Visibility Toggles (Always Accessible) */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 pt-2 border-t border-stone-200 dark:border-zinc-800">
          {[
            { key: 'showHomeButton' as const, label: 'زر الرئيسية والحجز' },
            { key: 'showSocialLinks' as const, label: 'التواصل الاجتماعي (A4)' },
            { key: 'showWebsiteAndMaps' as const, label: 'الموقع وGoogle Maps' },
            { key: 'showQrCodes' as const, label: 'رموز QR للطباعة (A4)' },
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
                {active ? <Eye className="w-3.5 h-3.5 shrink-0" /> : <EyeOff className="w-3.5 h-3.5 shrink-0" />}
              </button>
            );
          })}
        </div>

        {/* Expanded Full Manager */}
        {expanded && (
          <div className="space-y-3 pt-2 border-t border-stone-200 dark:border-zinc-800">
            {/* Poster Header/Footer Copy */}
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
                      {rule.visible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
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
      />
    </>
  );
};
